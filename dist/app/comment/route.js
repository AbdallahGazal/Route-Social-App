"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.commentRouter = void 0;
const express_1 = __importDefault(require("express"));
const auth_guard_1 = require("../../lib/auth/auth.guard");
const validate_1 = require("../../lib/validation/validate");
const container_1 = __importDefault(require("../../lib/di/container"));
const tokens_1 = require("../../lib/di/tokens");
const dto_1 = require("./dto");
exports.commentRouter = (0, express_1.default)();
const commentController = container_1.default.resolve(tokens_1.TOKENS.CommentController);
exports.commentRouter.post("/", auth_guard_1.authGuard, (0, validate_1.validate)({ body: dto_1.CreateCommentSchema }), commentController.createComment);
exports.commentRouter.get("/post/:postId", auth_guard_1.authGuard, (0, validate_1.validate)({ params: dto_1.PostIdParamsSchema, query: dto_1.CommentQuerySchema }), commentController.getComments);
exports.commentRouter.get("/:id/replies", auth_guard_1.authGuard, (0, validate_1.validate)({ params: dto_1.CommentIdParamsSchema, query: dto_1.CommentQuerySchema }), commentController.getReplies);
exports.commentRouter.patch("/:id", auth_guard_1.authGuard, (0, validate_1.validate)({ params: dto_1.CommentIdParamsSchema, body: dto_1.UpdateCommentSchema }), commentController.updateComment);
exports.commentRouter.delete("/:id", auth_guard_1.authGuard, (0, validate_1.validate)({ params: dto_1.CommentIdParamsSchema }), commentController.deleteComment);
