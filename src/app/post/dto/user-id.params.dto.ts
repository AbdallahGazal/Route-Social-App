import { z } from "zod";

export const UserIdParamsSchema = z.object({
  userId: z.string().regex(/^[0-9a-fA-F]{24}$/, "invalid user id"),
});

export type UserIdParamsDto = z.infer<typeof UserIdParamsSchema>;
