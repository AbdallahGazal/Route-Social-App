import { z } from "zod";

export const PostIdParamsSchema = z.object({
  postId: z.string().regex(/^[0-9a-fA-F]{24}$/, "invalid post id"),
});

export type PostIdParamsDto = z.infer<typeof PostIdParamsSchema>;
