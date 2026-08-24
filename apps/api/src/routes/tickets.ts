import { Router } from "express";
import type { TicketStatus, TicketType } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { asyncHandler, HttpError } from "../lib/asyncHandler";

export const ticketsRouter = Router();

const REQUEST_ELIGIBLE_ROLES = new Set(["TM", "CM"]);

const TICKET_DETAIL_INCLUDE = {
  identity: true,
  category: true,
  subcategory: true,
  team: true,
  resolver: true,
  messages: { orderBy: { sentAt: "asc" as const } },
  attachments: true,
} as const;

// POST /api/tickets — create ticket (channel: whatsapp | web,
// ticketType: grievance | request — request requires caller role TM/CM, per ADR-007)
ticketsRouter.post(
  "/tickets",
  asyncHandler(async (req, res) => {
    const {
      identityId,
      categoryId,
      subcategoryId,
      channel,
      ticketType,
      referenceNote,
      priority,
      isConfidential,
      initialMessage,
    } = req.body ?? {};

    if (!identityId || !categoryId || !subcategoryId || !channel) {
      throw new HttpError(400, "identityId, categoryId, subcategoryId, and channel are required");
    }

    const requestedType: TicketType = ticketType === "REQUEST" ? "REQUEST" : "GRIEVANCE";

    const identity = await prisma.identity.findUnique({ where: { id: identityId } });
    if (!identity) throw new HttpError(404, "Identity not found");

    if (requestedType === "REQUEST" && !REQUEST_ELIGIBLE_ROLES.has(identity.role)) {
      throw new HttpError(403, "Only TM/CM-designated identities can raise a REQUEST ticket");
    }

    const subcategory = await prisma.subcategory.findUnique({
      where: { id: subcategoryId },
      include: { category: true },
    });
    if (!subcategory || subcategory.categoryId !== categoryId) {
      throw new HttpError(400, "subcategoryId must belong to categoryId");
    }
    if (subcategory.category.ticketType !== requestedType) {
      throw new HttpError(
        400,
        `Category "${subcategory.category.name}" is not part of the ${requestedType} category set`
      );
    }

    const tatHours = subcategory.tatHoursOverride ?? subcategory.category.defaultTatHours;
    const tatDueAt = new Date(Date.now() + tatHours * 60 * 60 * 1000);

    const ticket = await prisma.$transaction(async (tx) => {
      const created = await tx.ticket.create({
        data: {
          identityId,
          departmentId: subcategory.category.departmentId,
          categoryId,
          subcategoryId,
          teamId: subcategory.resolverTeamId,
          ticketType: requestedType,
          referenceNote: referenceNote ?? null,
          priority: priority ?? "standard",
          channel,
          isConfidential: isConfidential ?? false,
          tatDueAt,
        },
      });

      if (initialMessage) {
        await tx.message.create({
          data: {
            ticketId: created.id,
            senderType: "user",
            body: initialMessage,
            channelType: "freetext",
          },
        });
      }

      await tx.auditLog.create({
        data: {
          ticketId: created.id,
          actor: `identity:${identityId}`,
          action: "TICKET_CREATED",
          toValue: created.status,
        },
      });

      return created;
    });

    res.status(201).json(ticket);
  })
);

// GET /api/tickets — list. NOTE: true multi-tenant RLS scoping arrives with
// JWT auth (Part E step 5); until then, callers filter explicitly via query
// params rather than the server inferring scope from a session.
ticketsRouter.get(
  "/tickets",
  asyncHandler(async (req, res) => {
    const { teamId, status, ticketType, identityId } = req.query as Record<string, string | undefined>;

    const tickets = await prisma.ticket.findMany({
      where: {
        teamId: teamId || undefined,
        status: (status as TicketStatus) || undefined,
        ticketType: (ticketType as TicketType) || undefined,
        identityId: identityId || undefined,
      },
      orderBy: { createdAt: "desc" },
      include: { category: true, subcategory: true, team: true, resolver: true },
    });

    res.json(tickets);
  })
);

// GET /api/tickets/:id — ticket detail + thread
ticketsRouter.get(
  "/tickets/:id",
  asyncHandler(async (req, res) => {
    const ticket = await prisma.ticket.findUnique({
      where: { id: req.params.id },
      include: TICKET_DETAIL_INCLUDE,
    });
    if (!ticket) throw new HttpError(404, "Ticket not found");
    res.json(ticket);
  })
);

// PATCH /api/tickets/:id — update (status, teamId for reassignment, priority)
ticketsRouter.patch(
  "/tickets/:id",
  asyncHandler(async (req, res) => {
    const { status, teamId, resolverId, priority, actor } = req.body ?? {};
    if (!actor) throw new HttpError(400, "actor is required for the audit log");

    const existing = await prisma.ticket.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new HttpError(404, "Ticket not found");

    const data: Record<string, unknown> = {};
    const auditEntries: { action: string; fromValue: string | null; toValue: string | null }[] = [];

    if (status && status !== existing.status) {
      data.status = status;
      if (status === "RESOLVED" || status === "CLOSED") data.resolvedAt = new Date();
      auditEntries.push({ action: "STATUS_CHANGED", fromValue: existing.status, toValue: status });
    }
    if (teamId && teamId !== existing.teamId) {
      data.teamId = teamId;
      data.status = existing.status === "NEW" ? existing.status : "REASSIGNED";
      auditEntries.push({ action: "TEAM_REASSIGNED", fromValue: existing.teamId, toValue: teamId });
    }
    if (resolverId !== undefined && resolverId !== existing.resolverId) {
      data.resolverId = resolverId;
      auditEntries.push({
        action: "RESOLVER_CLAIMED",
        fromValue: existing.resolverId,
        toValue: resolverId,
      });
    }
    if (priority && priority !== existing.priority) {
      data.priority = priority;
      auditEntries.push({ action: "PRIORITY_CHANGED", fromValue: existing.priority, toValue: priority });
    }

    if (Object.keys(data).length === 0) {
      res.json(existing);
      return;
    }

    const ticket = await prisma.$transaction(async (tx) => {
      const updated = await tx.ticket.update({ where: { id: existing.id }, data });
      if (auditEntries.length > 0) {
        await tx.auditLog.createMany({
          data: auditEntries.map((entry) => ({ ticketId: existing.id, actor, ...entry })),
        });
      }
      return updated;
    });

    res.json(ticket);
  })
);

// POST /api/tickets/:id/reply — resolver reply
ticketsRouter.post(
  "/tickets/:id/reply",
  asyncHandler(async (req, res) => {
    const { senderType, body, channelType } = req.body ?? {};
    if (!senderType || !body) throw new HttpError(400, "senderType and body are required");

    const ticket = await prisma.ticket.findUnique({ where: { id: req.params.id } });
    if (!ticket) throw new HttpError(404, "Ticket not found");

    const message = await prisma.$transaction(async (tx) => {
      const created = await tx.message.create({
        data: {
          ticketId: ticket.id,
          senderType,
          body,
          channelType: channelType ?? "freetext",
        },
      });

      if (senderType === "resolver" && (ticket.status === "NEW" || ticket.status === "ASSIGNED")) {
        await tx.ticket.update({ where: { id: ticket.id }, data: { status: "IN_PROGRESS" } });
        await tx.auditLog.create({
          data: {
            ticketId: ticket.id,
            actor: "resolver",
            action: "STATUS_CHANGED",
            fromValue: ticket.status,
            toValue: "IN_PROGRESS",
          },
        });
      } else if (senderType === "user" && ticket.status === "AWAITING_CUSTOMER") {
        await tx.ticket.update({ where: { id: ticket.id }, data: { status: "NEEDS_RESOLVER_INPUT" } });
        await tx.auditLog.create({
          data: {
            ticketId: ticket.id,
            actor: "user",
            action: "STATUS_CHANGED",
            fromValue: ticket.status,
            toValue: "NEEDS_RESOLVER_INPUT",
          },
        });
      }

      return created;
    });

    res.status(201).json(message);
  })
);

// POST /api/tickets/:id/escalate — manual escalation
ticketsRouter.post(
  "/tickets/:id/escalate",
  asyncHandler(async (req, res) => {
    const { actor, reason } = req.body ?? {};
    if (!actor) throw new HttpError(400, "actor is required");

    const ticket = await prisma.ticket.findUnique({ where: { id: req.params.id } });
    if (!ticket) throw new HttpError(404, "Ticket not found");

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.ticket.update({
        where: { id: ticket.id },
        data: { status: "ESCALATED" },
      });
      await tx.auditLog.create({
        data: {
          ticketId: ticket.id,
          actor,
          action: "ESCALATED",
          fromValue: ticket.status,
          toValue: reason ? `ESCALATED: ${reason}` : "ESCALATED",
        },
      });
      return result;
    });

    res.json(updated);
  })
);

// POST /api/tickets/:id/attachments — attach file (assumes upload already
// landed in object storage; this records the resulting URL against the ticket)
ticketsRouter.post(
  "/tickets/:id/attachments",
  asyncHandler(async (req, res) => {
    const { fileUrl, uploadedBy, messageId } = req.body ?? {};
    if (!fileUrl || !uploadedBy) throw new HttpError(400, "fileUrl and uploadedBy are required");

    const ticket = await prisma.ticket.findUnique({ where: { id: req.params.id } });
    if (!ticket) throw new HttpError(404, "Ticket not found");

    const attachment = await prisma.attachment.create({
      data: {
        ticketId: ticket.id,
        messageId: messageId ?? null,
        fileUrl,
        uploadedBy,
      },
    });

    res.status(201).json(attachment);
  })
);
