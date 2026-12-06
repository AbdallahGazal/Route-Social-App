"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PresignedAttachmentSchema = void 0;
const zod_1 = require("zod");
exports.PresignedAttachmentSchema = zod_1.z.object({
    fileName: zod_1.z
        .string()
        .trim()
        .min(1)
        .max(200)
        .refine((name) => !name.includes("/") && !name.includes("\\") && !name.includes(".."), "fileName must not contain path separators or '..'"),
    contentType: zod_1.z.enum([
        "image/jpeg",
        "image/png",
        "image/webp",
        "image/gif",
        "video/mp4",
    ]),
});
