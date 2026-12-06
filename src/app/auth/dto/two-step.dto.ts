import { z } from "zod";

export const TwoStepSchema = z.object({
  email: z.email(),
  code: z.string().regex(/^\d{6}$/),
});

export type TwoStepDto = z.infer<typeof TwoStepSchema>;
