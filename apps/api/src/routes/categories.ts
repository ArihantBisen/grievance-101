import { Router } from "express";
import type { Segment, TicketType } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { asyncHandler, HttpError } from "../lib/asyncHandler";

export const categoriesRouter = Router();

// GET /api/categories — full tree, optionally segment- and ticketType-filtered.
// ticketType lets callers ask for the FOS-level grievance tree (default) or
// the lighter TM/CM request set (ADR-007) without the two blurring together.
categoriesRouter.get(
  "/categories",
  asyncHandler(async (req, res) => {
    const segment = req.query.segment as Segment | undefined;
    const ticketType = (req.query.ticketType as TicketType | undefined) ?? "GRIEVANCE";

    const departments = await prisma.department.findMany({
      include: {
        categories: {
          where: { ticketType },
          include: {
            subcategories: {
              where: segment ? { segmentVisibility: { has: segment } } : undefined,
            },
          },
        },
      },
    });

    // Drop departments/categories that end up with no visible subcategories
    // once segment-filtered, so the tree returned matches what the caller
    // should actually be able to select from.
    const filtered = departments
      .map((dept) => ({
        ...dept,
        categories: dept.categories.filter((cat) => cat.subcategories.length > 0),
      }))
      .filter((dept) => dept.categories.length > 0);

    res.json(filtered);
  })
);

// POST /api/categories — admin: create category
categoriesRouter.post(
  "/categories",
  asyncHandler(async (req, res) => {
    const { departmentId, name, defaultTatHours, escalationContactId, requiresWebForm, ticketType } =
      req.body ?? {};

    if (!departmentId || !name || typeof defaultTatHours !== "number") {
      throw new HttpError(400, "departmentId, name, and defaultTatHours are required");
    }

    const category = await prisma.category.create({
      data: {
        departmentId,
        name,
        defaultTatHours,
        escalationContactId: escalationContactId ?? null,
        requiresWebForm: requiresWebForm ?? false,
        ticketType: ticketType ?? "GRIEVANCE",
      },
    });

    res.status(201).json(category);
  })
);

// POST /api/subcategories — admin: create subcategory
categoriesRouter.post(
  "/subcategories",
  asyncHandler(async (req, res) => {
    const { categoryId, name, segmentVisibility, resolverTeamId, tatHoursOverride } = req.body ?? {};

    if (!categoryId || !name || !Array.isArray(segmentVisibility) || !resolverTeamId) {
      throw new HttpError(
        400,
        "categoryId, name, segmentVisibility (array), and resolverTeamId are required"
      );
    }

    const subcategory = await prisma.subcategory.create({
      data: {
        categoryId,
        name,
        segmentVisibility,
        resolverTeamId,
        tatHoursOverride: tatHoursOverride ?? null,
      },
    });

    res.status(201).json(subcategory);
  })
);
