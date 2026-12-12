import { z } from "zod";

export const SuggestionQuerySchema = z.object({
  limit: z.coerce.number().int().min(0).default(10),
});

export type SuggestionQueryDto = z.infer<typeof SuggestionQuerySchema>;
