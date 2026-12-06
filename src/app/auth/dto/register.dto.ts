import { z } from "zod";
import { GenderEnum } from "../enum/gender.enum";

export const RegisterSchema = z.object({
  userName: z.string().trim().min(2).max(20),
  email: z.email(),
  password: z.string().min(8),
  phoneNumber: z.string().length(11).optional(),
  gender: z.nativeEnum(GenderEnum).optional(),
});

export type RegisterDto = z.infer<typeof RegisterSchema>;
