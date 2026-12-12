"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.reactionRouter = void 0;
const express_1 = __importDefault(require("express"));
const auth_guard_1 = require("../../lib/auth/auth.guard");
const tokens_1 = require("../../lib/di/tokens");
const container_1 = __importDefault(require("../../lib/di/container"));
const validate_1 = require("../../lib/validation/validate");
const dto_1 = require("./dto");
exports.reactionRouter = (0, express_1.default)();
const controller = container_1.default.resolve(tokens_1.TOKENS.ReactionController);
exports.reactionRouter.get("/:targetType/:targetId", auth_guard_1.authGuard, (0, validate_1.validate)({ params: dto_1.ReactionParamsSchema }), controller.summary);
exports.reactionRouter.put("/:targetType/:targetId", auth_guard_1.authGuard, (0, validate_1.validate)({ params: dto_1.ReactionParamsSchema, body: dto_1.SetReactionSchema }), controller.set);
exports.reactionRouter.delete("/:targetType/:targetId", auth_guard_1.authGuard, (0, validate_1.validate)({ params: dto_1.ReactionParamsSchema }), controller.remove);
