import { z } from "zod";
import { GenderEnum } from "../../auth/enum/gender.enum";

// email and password are intentionally not updatable here — the password
// has its own reset flow and the email is the account identity
export const UpdateProfileSchema = z
  .object({
    userName: z.string().trim().min(2).max(20).optional(),
    gender: z.nativeEnum(GenderEnum).optional(),
    phoneNumber: z.string().trim().length(11).optional(),
    isPrivateProfile: z.boolean().optional(),
  })
  .refine((dto) => Object.values(dto).some((value) => value !== undefined), {
    message: "At least one profile field is required",
  });

export type UpdateProfileDto = z.infer<typeof UpdateProfileSchema>;
