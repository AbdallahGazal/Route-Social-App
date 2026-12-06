"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.notPostOwner = exports.postNotExist = void 0;
const error_1 = require("../../lib/error/error");
exports.postNotExist = new error_1.AppError("Post not found", 404);
exports.notPostOwner = new error_1.AppError("You are not allowed to modify this post", 403);
