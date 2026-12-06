"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.invalidCommentParent = exports.commentsNotAllowed = exports.notCommentOwner = exports.commentNotExist = exports.postNotExist = void 0;
const error_1 = require("../../lib/error/error");
// reused from the post module instead of duplicated
var errors_1 = require("../post/errors");
Object.defineProperty(exports, "postNotExist", { enumerable: true, get: function () { return errors_1.postNotExist; } });
exports.commentNotExist = new error_1.AppError("Comment not found", 404);
exports.notCommentOwner = new error_1.AppError("You are not allowed to modify this comment", 403);
exports.commentsNotAllowed = new error_1.AppError("Comments are disabled for this post", 403);
exports.invalidCommentParent = new error_1.AppError("Parent comment must belong to the same post", 400);
