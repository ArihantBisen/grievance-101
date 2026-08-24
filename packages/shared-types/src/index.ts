// Types shared across apps (API, consoles, website). Kept independent of
// @prisma/client so non-API apps (e.g. React consoles) don't need Prisma as
// a dependency just to share request/response shapes.

export type Segment = "ON_ROLL" | "OFF_ROLL" | "HR_PARTNER" | "SBI";

export type IdentityRole = "FOS" | "TEAM_LEAD" | "TM" | "CM" | "OTHER";

export type TicketType = "GRIEVANCE" | "REQUEST";

export type TicketStatus =
  | "NEW"
  | "ASSIGNED"
  | "IN_PROGRESS"
  | "AWAITING_CUSTOMER"
  | "NEEDS_RESOLVER_INPUT"
  | "ESCALATED"
  | "REASSIGNED"
  | "RESOLVED"
  | "CLOSED";

export type Channel = "whatsapp" | "web";

export interface CreateTicketRequest {
  identityId: string;
  categoryId: string;
  subcategoryId: string;
  channel: Channel;
  ticketType?: TicketType;
  referenceNote?: string;
  priority?: string;
  isConfidential?: boolean;
  initialMessage?: string;
}

export interface UpdateTicketRequest {
  status?: TicketStatus;
  teamId?: string;
  resolverId?: string | null;
  priority?: string;
}

export interface ReplyRequest {
  senderType: "user" | "resolver" | "system";
  body: string;
  channelType?: "freetext" | "template";
}

export interface EscalateRequest {
  actor: string;
  reason?: string;
}
