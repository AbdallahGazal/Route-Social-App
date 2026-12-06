"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UpdateCommentSchema = void 0;
const zod_1 = require("zod");
exports.UpdateCommentSchema = zod_1.z.object({
    content: zod_1.z.string().trim().min(1).max(1000),
});
