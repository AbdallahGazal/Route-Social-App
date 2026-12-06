import { z } from "zod";

export const CreatePostSchema = z.object({
  content: z.string().trim().min(1).max(200),
  attachments: z.array(z.string().url()).max(10).optional(),
  allowComments: z.boolean().optional(),
});

export type CreatePostDto = z.infer<typeof CreatePostSchema>;
