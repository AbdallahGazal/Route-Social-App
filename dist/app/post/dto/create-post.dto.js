"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CreatePostSchema = void 0;
const zod_1 = require("zod");
exports.CreatePostSchema = zod_1.z.object({
    content: zod_1.z.string().trim().min(1).max(200),
    attachments: zod_1.z.array(zod_1.z.string().url()).max(10).optional(),
    allowComments: zod_1.z.boolean().optional(),
});
