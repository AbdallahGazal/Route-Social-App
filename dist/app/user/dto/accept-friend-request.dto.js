"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AcceptFriendRequestSchema = void 0;
const zod_1 = require("zod");
exports.AcceptFriendRequestSchema = zod_1.z.object({
    requestId: zod_1.z
        .string()
        .trim()
        .length(24, "Invalid requestId length. Must be 24 characters."),
});
