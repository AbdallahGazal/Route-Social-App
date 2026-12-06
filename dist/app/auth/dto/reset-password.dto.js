"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ResetPasswordSchema = void 0;
const zod_1 = require("zod");
exports.ResetPasswordSchema = zod_1.z.object({
    email: zod_1.z.email(),
    code: zod_1.z.string().regex(/^\d{6}$/),
    newPassword: zod_1.z.string().min(8),
});
