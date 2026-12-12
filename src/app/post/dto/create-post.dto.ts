import { z } from "zod";

export const CreatePostSchema = z.object({
  content: z.string().trim().min(1).max(2000),
  allowComments: z.boolean().optional(),
});

export type CreatePostDto = z.infer<typeof CreatePostSchema>;
