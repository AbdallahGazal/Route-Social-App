import { z } from "zod";

export const VerifyAccountSchema = z.object({
  email: z.email(),
  code: z.string().regex(/^\d{6}$/),
});

export type VerifyAccountDto = z.infer<typeof VerifyAccountSchema>;
