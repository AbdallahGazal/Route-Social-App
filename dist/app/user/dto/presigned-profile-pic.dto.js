"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PresignedProfilePicSchema = void 0;
const zod_1 = require("zod");
exports.PresignedProfilePicSchema = zod_1.z.object({
    fileName: zod_1.z
        .string()
        .trim()
        .min(1)
        .max(200)
        .refine((name) => !name.includes("/") && !name.includes("\\") && !name.includes(".."), "fileName must not contain path separators or '..'"),
    // all common image formats; svg+xml deliberately excluded (stored-XSS
    // vector when the picture is rendered inline)
    contentType: zod_1.z.enum([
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
