"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.postRouter = void 0;
const express_1 = __importDefault(require("express"));
const auth_guard_1 = require("../../lib/auth/auth.guard");
const validate_1 = require("../../lib/validation/validate");
const withCache_1 = require("../../lib/cache/withCache");
const container_1 = __importDefault(require("../../lib/di/container"));
const tokens_1 = require("../../lib/di/tokens");
const dto_1 = require("./dto");
exports.postRouter = (0, express_1.default)();
const postController = container_1.default.resolve(tokens_1.TOKENS.PostController);
exports.postRouter.post("/", auth_guard_1.authGuard, (0, validate_1.validate)({ body: dto_1.CreatePostSchema }), postController.createPost);
exports.postRouter.post("/:id/attachments/presigned-url", auth_guard_1.authGuard, (0, validate_1.validate)({ params: dto_1.PostIdParamsSchema, body: dto_1.PresignedAttachmentSchema }), postController.generateAttachmentPresignedUrl);
// feeds are visibility-filtered per user (block/privacy) — cached per user
exports.postRouter.get("/", auth_guard_1.authGuard, (0, withCache_1.withCache)(60, { varyByUser: true }), (0, validate_1.validate)({ query: dto_1.PostQuerySchema }), postController.getPosts);
// must be declared before GET /:id — "user" isn't a 24-hex id, but Express
// matches in declaration order so the wrong order would shadow this route
exports.postRouter.get("/user/:userId", auth_guard_1.authGuard, (0, withCache_1.withCache)(60, { varyByUser: true }), (0, validate_1.validate)({ params: dto_1.UserIdParamsSchema, query: dto_1.PostQuerySchema }), postController.getUserPosts);
// Current user's own posts; declared before GET /:id so "me" isn't parsed as
// a post id. The cache varies by authenticated user to prevent cross-user data.
exports.postRouter.get("/me", auth_guard_1.authGuard, (0, withCache_1.withCache)(60, { varyByUser: true }), (0, validate_1.validate)({ query: dto_1.PostQuerySchema }), postController.getMyPosts);
exports.postRouter.get("/:id", auth_guard_1.authGuard, (0, withCache_1.withCache)(60, { varyByUser: true }), (0, validate_1.validate)({ params: dto_1.PostIdParamsSchema }), postController.getPost);
exports.postRouter.patch("/:id", auth_guard_1.authGuard, (0, validate_1.validate)({ params: dto_1.PostIdParamsSchema, body: dto_1.UpdatePostSchema }), postController.updatePost);
exports.postRouter.delete("/:id", auth_guard_1.authGuard, (0, validate_1.validate)({ params: dto_1.PostIdParamsSchema }), postController.deletePost);
