import { z } from "zod";

export const SuggestionQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

export type SuggestionQueryDto = z.infer<typeof SuggestionQuerySchema>;
