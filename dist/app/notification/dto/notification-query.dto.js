"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotificationQuerySchema = void 0;
const zod_1 = require("zod");
exports.NotificationQuerySchema = zod_1.z.object({
    page: zod_1.z.coerce.number().int().min(0).default(1),
    limit: zod_1.z.coerce.number().int().min(0).default(20),
    unreadOnly: zod_1.z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
});
