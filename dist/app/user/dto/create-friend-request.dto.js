"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FriendRequestSchema = void 0;
const zod_1 = require("zod");
exports.FriendRequestSchema = zod_1.z.object({
    receiverId: zod_1.z.string().trim().length(24, "Invalid receiverId length. Must be 24 characters."),
});
