import { z } from "zod";

export const NotificationQuerySchema = z.object({
  page: z.coerce.number().int().min(0).default(1),
  limit: z.coerce.number().int().min(0).default(20),
  unreadOnly: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
});

export type NotificationQueryDto = z.infer<typeof NotificationQuerySchema>;
