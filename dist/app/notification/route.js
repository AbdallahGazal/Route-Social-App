"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.notificationRouter = void 0;
const express_1 = __importDefault(require("express"));
const auth_guard_1 = require("../../lib/auth/auth.guard");
const tokens_1 = require("../../lib/di/tokens");
const container_1 = __importDefault(require("../../lib/di/container"));
const validate_1 = require("../../lib/validation/validate");
const dto_1 = require("./dto");
exports.notificationRouter = (0, express_1.default)();
const controller = container_1.default.resolve(tokens_1.TOKENS.NotificationController);
exports.notificationRouter.get("/unread-count", auth_guard_1.authGuard, controller.unreadCount);
exports.notificationRouter.patch("/read-all", auth_guard_1.authGuard, controller.markAllRead);
exports.notificationRouter.get("/", auth_guard_1.authGuard, (0, validate_1.validate)({ query: dto_1.NotificationQuerySchema }), controller.list);
exports.notificationRouter.patch("/:id/read", auth_guard_1.authGuard, (0, validate_1.validate)({ params: dto_1.NotificationIdParamsSchema }), controller.markRead);
