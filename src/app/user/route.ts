import Router from "express";
import { multerUploadSingle } from "../../lib/media/multer";
import { authGuard } from "../../lib/auth/auth.guard";
import { validate } from "../../lib/validation/validate";
import { UserController } from "./controller/user.controller";
import container from "../../lib/di/container";
import { TOKENS } from "../../lib/di/tokens";
import { FriendRequestSchema, PresignedProfilePicSchema, SuggestionQuerySchema, UpdateProfileSchema } from "./dto";
import z from "zod";
import { AcceptFriendRequestSchema } from "./dto/accept-friend-request.dto";

export const userRouter = Router();
const userController: UserController = container.resolve<UserController>(
  TOKENS.UserController,
);


userRouter.post(
  "/upload-profile-picture",
  authGuard,
  multerUploadSingle("pp"),
  userController.uploadProfilePic,
);
userRouter.delete(
  "/delete-profile-picture",
  authGuard,
  userController.deleteProfilePic,
);
userRouter.post(
  "/generate-presigned-url",
  authGuard,
  validate({ body: PresignedProfilePicSchema }),
  userController.generatePresignedUrl,
);
userRouter.post(
  "/create-friend-request",
  authGuard,
  validate({ body: FriendRequestSchema }),
  userController.createFriendRequest,
);
userRouter.post(
  "/accept-friend-request/:requestId",
  authGuard,
  validate({ params: AcceptFriendRequestSchema }),
  userController.acceptFriendRequest,
);

userRouter.delete(
  "/decline-or-cancel-friend-request/:requestId",
  authGuard,
  validate({
    params: z.object({
      requestId: z
        .string()
        .trim()
        .length(24, "Invalid requestId length. Must be 24 characters."),
    }),
  }),
  userController.declineOrCancelFriendRequest,
);
userRouter.get(
  "/friend-requests",
  authGuard,
  validate({
    query: z.object({
      page: z.coerce.number().int().min(0).optional(),
      limit: z.coerce.number().int().min(0).optional(),
      incoming: z.string().optional(),
    }),
  }),
  userController.getFriendRequests,
);
userRouter.post(
  "/block-user/:blockedUserId",
  authGuard,
  validate({
    params: z.object({
      blockedUserId: z
        .string()
        .trim()
        .length(24, "Invalid blockedUserId length. Must be 24 characters."),
    }),
  }),
  userController.blockUser,
);
userRouter.post(
  "/unblock-user/:blockedUserId",
  authGuard,
  validate({
    params: z.object({
      blockedUserId: z
        .string()
        .trim()
        .length(24, "Invalid blockedUserId length. Must be 24 characters."),
    }),
  }),
  userController.unblockUser,
);
userRouter.post(
  "/unfriend-user/:friendId",
  authGuard,
  validate({
    params: z.object({
      friendId: z
        .string()
        .trim()
        .length(24, "Invalid friendId length. Must be 24 characters."),
    }),
  }),
  userController.unfriendUser,
);
userRouter.get(
  "/friend-list",
  authGuard,
  validate({
    query: z.object({
      page: z.coerce.number().int().min(0).optional(),
      limit: z.coerce.number().int().min(0).optional(),
    }),
  }),
  userController.getFriendList,
);

userRouter.patch(
  "/profile",
  authGuard,
  validate({ body: UpdateProfileSchema }),
  userController.updateProfile,
);

userRouter.get(
  "/suggestions",
  authGuard,
  validate({ query: SuggestionQuerySchema }),
  userController.getSuggestions,
);


// always keep this route at the end to avoid conflicts with other routes
userRouter.get(
  "/:userId",
  validate({
    params: z.object({
      userId: z
        .string()
        .trim()
        .length(24, "Invalid userId length. Must be 24 characters."),
    }),
  }),
  authGuard,
  userController.getUserById,
);
