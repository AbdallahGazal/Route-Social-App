import { z } from "zod";

export const PresignedAttachmentSchema = z.object({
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
  contentType: z.enum([
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "video/mp4",
  ]),
});

export type PresignedAttachmentDto = z.infer<typeof PresignedAttachmentSchema>;
