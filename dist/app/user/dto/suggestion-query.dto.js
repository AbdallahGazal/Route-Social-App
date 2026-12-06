"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SuggestionQuerySchema = void 0;
const zod_1 = require("zod");
exports.SuggestionQuerySchema = zod_1.z.object({
    limit: zod_1.z.coerce.number().int().min(1).max(50).default(10),
});
