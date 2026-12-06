import { z } from "zod";

export const PresignedProfilePicSchema = z.object({
  fileName: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .refine(
      (name) =>
        !name.includes("/") && !name.includes("\\") && !name.includes(".."),
      "fileName must not contain path separators or '..'",
    ),
  // all common image formats; svg+xml deliberately excluded (stored-XSS
  // vector when the picture is rendered inline)
  contentType: z.enum([
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "image/avif",
    "image/bmp",
    "image/tiff",
    "image/x-icon",
  ]),
});

export type PresignedProfilePicDto = z.infer<typeof PresignedProfilePicSchema>;
