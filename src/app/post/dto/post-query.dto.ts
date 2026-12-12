import { z } from "zod";

export const PostQuerySchema = z.object({
  page: z.coerce.number().int().min(0).default(1),
  limit: z.coerce.number().int().min(0).default(10),
});

export type PostQueryDto = z.infer<typeof PostQuerySchema>;
