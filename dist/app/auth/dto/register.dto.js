"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RegisterSchema = void 0;
const zod_1 = require("zod");
const gender_enum_1 = require("../enum/gender.enum");
exports.RegisterSchema = zod_1.z.object({
    userName: zod_1.z.string().trim().min(2).max(20),
    email: zod_1.z.email(),
    password: zod_1.z.string().min(8),
    phoneNumber: zod_1.z.string().length(11).optional(),
    gender: zod_1.z.nativeEnum(gender_enum_1.GenderEnum).optional(),
});
