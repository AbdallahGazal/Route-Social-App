import { AppError } from "../../lib/error/error.js";

export const userNotExist = new AppError("User Not Exists.", 404); // 404
export const userAlreadyExist = new AppError("User Already Exists.", 409); // 409
export const userAlreadyVerified = new AppError("User Already Verified.", 400); // 400
export const userNotVerified = new AppError("user Not Verified", 403); // 403

export const pictureNotProvided = new AppError("No picture provided", 400); // 400
export const noPictureForProvidedUserId = new AppError("This user has no profile picture", 400); // 400
export const selfFriendRequestError = new AppError("You cannot send a friend request to yourself.", 400); // 400

export const userBlocked = new AppError("One of the users has blocked the other.", 403); // 403

export const friendRequestAlreadyExists = new AppError("Friend request already exists.", 409); // 409

export const alreadyFriendsError = new AppError("You are already friends with this user.", 400);

export const friendRequestNotFoundError = new AppError("Friend request not found.", 404);

export const notAuthorizedToAcceptFriendRequest = new AppError("You are not authorized to accept this friend request.", 403);

export const notAuthorizedToCancelFriendRequest = new AppError("You are not authorized to cancel this friend request.", 403);

export const selfBlockError = new AppError("You cannot block yourself.", 400);

export const userAlreadyBlockedError = new AppError("User is already blocked.", 400);

export const userNotBlockedError = new AppError("User is not blocked.", 400);

export const notFriendsError = new AppError("You are not friends with this user.", 400);

export const privateProfile = new AppError("This profile is private. Only friends can view their posts.", 403); // 403

export const userNameAlreadyTaken = new AppError("This userName is already taken.", 409); // 409