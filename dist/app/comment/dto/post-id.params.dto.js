"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PostIdParamsSchema = void 0;
const zod_1 = require("zod");
exports.PostIdParamsSchema = zod_1.z.object({
    postId: zod_1.z.string().regex(/^[0-9a-fA-F]{24}$/, "invalid post id"),
});
