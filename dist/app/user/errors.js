"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.userNameAlreadyTaken = exports.privateProfile = exports.notFriendsError = exports.userNotBlockedError = exports.userAlreadyBlockedError = exports.selfBlockError = exports.notAuthorizedToCancelFriendRequest = exports.notAuthorizedToAcceptFriendRequest = exports.friendRequestNotFoundError = exports.alreadyFriendsError = exports.friendRequestAlreadyExists = exports.userBlocked = exports.selfFriendRequestError = exports.noPictureForProvidedUserId = exports.pictureNotProvided = exports.userNotVerified = exports.userAlreadyVerified = exports.userAlreadyExist = exports.userNotExist = void 0;
const error_js_1 = require("../../lib/error/error.js");
exports.userNotExist = new error_js_1.AppError("User Not Exists.", 404); // 404
exports.userAlreadyExist = new error_js_1.AppError("User Already Exists.", 409); // 409
exports.userAlreadyVerified = new error_js_1.AppError("User Already Verified.", 400); // 400
exports.userNotVerified = new error_js_1.AppError("user Not Verified", 403); // 403
exports.pictureNotProvided = new error_js_1.AppError("No picture provided", 400); // 400
exports.noPictureForProvidedUserId = new error_js_1.AppError("This user has no profile picture", 400); // 400
exports.selfFriendRequestError = new error_js_1.AppError("You cannot send a friend request to yourself.", 400); // 400
exports.userBlocked = new error_js_1.AppError("One of the users has blocked the other.", 403); // 403
exports.friendRequestAlreadyExists = new error_js_1.AppError("Friend request already exists.", 409); // 409
exports.alreadyFriendsError = new error_js_1.AppError("You are already friends with this user.", 400);
exports.friendRequestNotFoundError = new error_js_1.AppError("Friend request not found.", 404);
exports.notAuthorizedToAcceptFriendRequest = new error_js_1.AppError("You are not authorized to accept this friend request.", 403);
exports.notAuthorizedToCancelFriendRequest = new error_js_1.AppError("You are not authorized to cancel this friend request.", 403);
exports.selfBlockError = new error_js_1.AppError("You cannot block yourself.", 400);
exports.userAlreadyBlockedError = new error_js_1.AppError("User is already blocked.", 400);
exports.userNotBlockedError = new error_js_1.AppError("User is not blocked.", 400);
exports.notFriendsError = new error_js_1.AppError("You are not friends with this user.", 400);
exports.privateProfile = new error_js_1.AppError("This profile is private. Only friends can view their posts.", 403); // 403
exports.userNameAlreadyTaken = new error_js_1.AppError("This userName is already taken.", 409); // 409
