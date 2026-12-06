import { z } from "zod";

export const CreateCommentSchema = z.object({
  postId: z.string().regex(/^[0-9a-fA-F]{24}$/, "invalid post id"),
  content: z.string().trim().min(1).max(1000),
  parentId: z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, "invalid parent comment id")
    .optional(),
});

export type CreateCommentDto = z.infer<typeof CreateCommentSchema>;
