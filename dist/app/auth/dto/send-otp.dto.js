"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SendOtpSchema = void 0;
const zod_1 = require("zod");
exports.SendOtpSchema = zod_1.z.object({
    email: zod_1.z.email(),
});
