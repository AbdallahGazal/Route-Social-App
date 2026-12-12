"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ReactionParamsSchema = void 0;
const zod_1 = require("zod");
const enum_1 = require("../enum");
exports.ReactionParamsSchema = zod_1.z.object({
    targetType: zod_1.z.enum([enum_1.ReactionTargetModelEnum.POST, enum_1.ReactionTargetModelEnum.COMMENT]),
    targetId: zod_1.z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid target ID"),
});
