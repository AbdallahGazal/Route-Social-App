import { z } from "zod";

export const CommentIdParamsSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, "invalid comment id"),
});

export type CommentIdParamsDto = z.infer<typeof CommentIdParamsSchema>;
