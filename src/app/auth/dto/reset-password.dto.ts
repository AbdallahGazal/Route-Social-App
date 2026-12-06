import { z } from "zod";

export const ResetPasswordSchema = z.object({
  email: z.email(),
  code: z.string().regex(/^\d{6}$/),
  newPassword: z.string().min(8),
});

export type ResetPasswordDto = z.infer<typeof ResetPasswordSchema>;
