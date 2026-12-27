import { z } from "zod";
import { BODY_MAX, LIST_MAX_LIMIT, TITLE_MAX } from "./notifications.constants.js";

const listNotificationsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(LIST_MAX_LIMIT).optional(),
  beforeId: z.coerce.number().int().positive().optional(),
  unreadOnly: z
    .union([z.literal("true"), z.literal("false"), z.boolean()])
    .optional()
    .transform((value) => value === true || value === "true"),
});

const notificationIdParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});

const broadcastBodySchema = z.object({
  title: z.string().trim().min(1).max(TITLE_MAX),
  body: z.string().trim().min(1).max(BODY_MAX),
  href: z.string().trim().max(255).optional().nullable(),
  unitIds: z.array(z.coerce.number().int().positive()).max(200).optional(),
  allUnits: z.boolean().optional(),
});

export { listNotificationsQuerySchema, notificationIdParamsSchema, broadcastBodySchema };
