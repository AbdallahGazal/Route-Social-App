import { z } from "zod";

export const UpdateCommentSchema = z.object({
  content: z.string().trim().min(1).max(1000),
});

export type UpdateCommentDto = z.infer<typeof UpdateCommentSchema>;
