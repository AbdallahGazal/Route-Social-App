"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SetReactionSchema = void 0;
const zod_1 = require("zod");
const enum_1 = require("../enum");
exports.SetReactionSchema = zod_1.z.object({
    type: zod_1.z.enum([enum_1.ReactionTypeEnum.LIKE, enum_1.ReactionTypeEnum.LOVE, enum_1.ReactionTypeEnum.CARE, enum_1.ReactionTypeEnum.ANGRY]),
});
