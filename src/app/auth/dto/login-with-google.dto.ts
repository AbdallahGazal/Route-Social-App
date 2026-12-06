import { z } from "zod";

export const LoginWithGoogleSchema = z.object({
  idToken: z.string().min(1),
});

export type LoginWithGoogleDto = z.infer<typeof LoginWithGoogleSchema>;
