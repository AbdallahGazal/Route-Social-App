"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UserIdParamsSchema = void 0;
const zod_1 = require("zod");
exports.UserIdParamsSchema = zod_1.z.object({
    userId: zod_1.z.string().regex(/^[0-9a-fA-F]{24}$/, "invalid user id"),
});
