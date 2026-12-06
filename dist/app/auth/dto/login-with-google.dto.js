"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LoginWithGoogleSchema = void 0;
const zod_1 = require("zod");
exports.LoginWithGoogleSchema = zod_1.z.object({
    idToken: zod_1.z.string().min(1),
});
