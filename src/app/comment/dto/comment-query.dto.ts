import { z } from "zod";

export const CommentQuerySchema = z.object({
  page: z.coerce.number().int().min(0).default(1),
  limit: z.coerce.number().int().min(0).default(10),
});

export type CommentQueryDto = z.infer<typeof CommentQuerySchema>;
