"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.userRouter = void 0;
const express_1 = __importDefault(require("express"));
const multer_1 = require("../../lib/media/multer");
const auth_guard_1 = require("../../lib/auth/auth.guard");
const validate_1 = require("../../lib/validation/validate");
const container_1 = __importDefault(require("../../lib/di/container"));
const tokens_1 = require("../../lib/di/tokens");
const dto_1 = require("./dto");
const zod_1 = __importDefault(require("zod"));
const accept_friend_request_dto_1 = require("./dto/accept-friend-request.dto");
exports.userRouter = (0, express_1.default)();
const userController = container_1.default.resolve(tokens_1.TOKENS.UserController);
exports.userRouter.post("/upload-profile-picture", auth_guard_1.authGuard, (0, multer_1.multerUploadSingle)("pp"), userController.uploadProfilePic);
exports.userRouter.delete("/delete-profile-picture", auth_guard_1.authGuard, userController.deleteProfilePic);
exports.userRouter.post("/generate-presigned-url", auth_guard_1.authGuard, (0, validate_1.validate)({ body: dto_1.PresignedProfilePicSchema }), userController.generatePresignedUrl);
exports.userRouter.post("/create-friend-request", auth_guard_1.authGuard, (0, validate_1.validate)({ body: dto_1.FriendRequestSchema }), userController.createFriendRequest);
exports.userRouter.post("/accept-friend-request/:requestId", auth_guard_1.authGuard, (0, validate_1.validate)({ params: accept_friend_request_dto_1.AcceptFriendRequestSchema }), userController.acceptFriendRequest);
exports.userRouter.delete("/decline-or-cancel-friend-request/:requestId", auth_guard_1.authGuard, (0, validate_1.validate)({
    params: zod_1.default.object({
        requestId: zod_1.default
            .string()
            .trim()
            .length(24, "Invalid requestId length. Must be 24 characters."),
    }),
}), userController.declineOrCancelFriendRequest);
exports.userRouter.get("/friend-requests", auth_guard_1.authGuard, (0, validate_1.validate)({
    query: zod_1.default.object({
        page: zod_1.default.coerce.number().int().min(0).optional(),
        limit: zod_1.default.coerce.number().int().min(0).optional(),
        incoming: zod_1.default.string().optional(),
    }),
}), userController.getFriendRequests);
exports.userRouter.post("/block-user/:blockedUserId", auth_guard_1.authGuard, (0, validate_1.validate)({
    params: zod_1.default.object({
        blockedUserId: zod_1.default
            .string()
            .trim()
            .length(24, "Invalid blockedUserId length. Must be 24 characters."),
    }),
}), userController.blockUser);
exports.userRouter.post("/unblock-user/:blockedUserId", auth_guard_1.authGuard, (0, validate_1.validate)({
    params: zod_1.default.object({
        blockedUserId: zod_1.default
            .string()
            .trim()
            .length(24, "Invalid blockedUserId length. Must be 24 characters."),
    }),
}), userController.unblockUser);
exports.userRouter.post("/unfriend-user/:friendId", auth_guard_1.authGuard, (0, validate_1.validate)({
    params: zod_1.default.object({
        friendId: zod_1.default
            .string()
            .trim()
            .length(24, "Invalid friendId length. Must be 24 characters."),
    }),
}), userController.unfriendUser);
exports.userRouter.get("/friend-list", auth_guard_1.authGuard, (0, validate_1.validate)({
    query: zod_1.default.object({
        page: zod_1.default.coerce.number().int().min(0).optional(),
        limit: zod_1.default.coerce.number().int().min(0).optional(),
    }),
}), userController.getFriendList);
exports.userRouter.patch("/profile", auth_guard_1.authGuard, (0, validate_1.validate)({ body: dto_1.UpdateProfileSchema }), userController.updateProfile);
exports.userRouter.get("/suggestions", auth_guard_1.authGuard, (0, validate_1.validate)({ query: dto_1.SuggestionQuerySchema }), userController.getSuggestions);
// always keep this route at the end to avoid conflicts with other routes
exports.userRouter.get("/:userId", (0, validate_1.validate)({
    params: zod_1.default.object({
        userId: zod_1.default
            .string()
            .trim()
            .length(24, "Invalid userId length. Must be 24 characters."),
    }),
}), auth_guard_1.authGuard, userController.getUserById);
