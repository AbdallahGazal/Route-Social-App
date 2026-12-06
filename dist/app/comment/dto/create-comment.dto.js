"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CreateCommentSchema = void 0;
const zod_1 = require("zod");
exports.CreateCommentSchema = zod_1.z.object({
    postId: zod_1.z.string().regex(/^[0-9a-fA-F]{24}$/, "invalid post id"),
    content: zod_1.z.string().trim().min(1).max(1000),
    parentId: zod_1.z
        .string()
        .regex(/^[0-9a-fA-F]{24}$/, "invalid parent comment id")
        .optional(),
});
