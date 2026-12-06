import { z } from "zod";

export const SendOtpSchema = z.object({
  email: z.email(),
});

export type SendOtpDto = z.infer<typeof SendOtpSchema>;
