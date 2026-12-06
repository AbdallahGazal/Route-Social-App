"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UpdateProfileSchema = void 0;
const zod_1 = require("zod");
const gender_enum_1 = require("../../auth/enum/gender.enum");
// email and password are intentionally not updatable here — the password
// has its own reset flow and the email is the account identity
exports.UpdateProfileSchema = zod_1.z
    .object({
    userName: zod_1.z.string().trim().min(2).max(20).optional(),
    gender: zod_1.z.nativeEnum(gender_enum_1.GenderEnum).optional(),
    phoneNumber: zod_1.z.string().trim().length(11).optional(),
    isPrivateProfile: zod_1.z.boolean().optional(),
})
    .refine((dto) => Object.values(dto).some((value) => value !== undefined), {
    message: "At least one profile field is required",
});
