import { UserRepository } from "./../repository/user.repository";
import { inject, injectable } from "tsyringe";
import { s3CloudProvider } from "../../../lib/cloud/init";
import { env } from "../../../lib/config/env";
import { ICloudProvider } from "../../../pkg/cloud/cloud.interface";
import {
  alreadyFriendsError,
  friendRequestAlreadyExists,
  friendRequestNotFoundError,
  noPictureForProvidedUserId,
  notAuthorizedToAcceptFriendRequest,
  notAuthorizedToCancelFriendRequest,
  notFriendsError,
  pictureNotProvided,
  privateProfile,
  selfBlockError,
  selfFriendRequestError,
  userAlreadyBlockedError,
  userBlocked,
  userNameAlreadyTaken,
  userNotBlockedError,
  userNotExist,
} from "../errors";
import * as fs from "node:fs";
import { TOKENS } from "../../../lib/di/tokens";
import { CreateFriendRequestDto, SuggestionQueryDto, UpdateProfileDto } from "../dto";
import { FriendRequestRepository } from "../repository/friend-request.repository";
import { FriendListRepository } from "../repository/friend-list.repository";
import { BlockListRepository } from "../repository/block-list.repository";
import { ICacheProvider } from "../../../pkg/cache/cache.interface";
import { AcceptFriendRequestDto } from "../dto/accept-friend-request.dto";
import { TUserDoc } from "../model/user.model";
import { NotificationService } from "../../notification/service/notification.service";
import { NotificationTargetTypeEnum, NotificationTypeEnum } from "../../notification/enum";

@injectable()
export class UserService {
  constructor(
    @inject(TOKENS.UserRepository)
    private readonly userRepository: UserRepository,
    @inject(TOKENS.FriendRequestRepository)
    private readonly friendRequestRepository: FriendRequestRepository,
    @inject(TOKENS.FriendListRepository)
    private readonly friendListRepository: FriendListRepository,
    @inject(TOKENS.BlockListRepository)
    private readonly blockListRepository: BlockListRepository,
    @inject(TOKENS.CacheProvider)
    private readonly cacheProvider: ICacheProvider,
    @inject(TOKENS.CloudProvider)
    private readonly cloudProvider: ICloudProvider,
    @inject(TOKENS.NotificationService)
    private readonly notificationService: NotificationService,
  ) {}
  getUserById = async (userId: string) => {
    // check if user exist and is not deleted, if not throw error
    const user = await this.userRepository.findOne({ _id: userId, isDeleted: false, isVerified: true }, { password: 0 ,FCMTokens: 0});
    if (!user) throw userNotExist;
    return user;
  };
  uploadProfilePicture = async (
    picture: Express.Multer.File,
    userId: string,
  ) => {
    if (!picture) {
      throw pictureNotProvided;
    }
    const user = await this.userRepository.findOne({ _id: userId });
    if (!user) throw userNotExist;
    if (user.profilePicUrl) {
      this.cloudProvider.deleteFile(
        user.profilePicUrl?.split(env.aws.s3.bucketName).at(-1) as string,
      );
    }
    picture.buffer = fs.readFileSync(picture.path);
    const key: string = await this.cloudProvider.uploadFile(
      picture,
      `users/${userId}`,
    );
    await this.userRepository.update(
      { _id: userId },
      {
        profilePicUrl:
          env.aws.s3.endpointUrl + "/" + env.aws.s3.bucketName + "/" + key,
      },
    );
  };
  genereatePresignedUrl = async (
    file: Partial<Express.Multer.File>,
    userId: string,
  ) => {
    return await this.cloudProvider.generatePresignedUrl(
      file,
      `users/${userId}`,
    );
  };
  deleteProfilePicture = async (userId: string) => {
    const user = await this.userRepository.findOne({ _id: userId });
    if (!user) throw userNotExist;
    if (!user.profilePicUrl) {
      throw noPictureForProvidedUserId;
    }
    const key = user.profilePicUrl
      ?.split(env.aws.s3.bucketName + "/")
      .at(-1) as string;
    await this.cloudProvider.deleteFile(key);
    await this.userRepository.update({ _id: userId }, { profilePicUrl: "" });
  };

  // ===== relationship checks (used by the post/comment modules via DI) =====

  areFriends = async (userId: string, otherId: string): Promise<boolean> => {
    // friend list rows are 2-directional (both inserted on accept),
    // so a single lookup is enough
    const row = await this.friendListRepository.findOne({
      userId,
      friendId: otherId,
    });
    return !!row;
  };

  isBlockedEitherDirection = async (
    userId: string,
    otherId: string,
  ): Promise<boolean> => {
    const block = await this.blockListRepository.findOne({
      $or: [
        { userId, blockedUserId: otherId },
        { userId: otherId, blockedUserId: userId },
      ],
    });
    return !!block;
  };

  getBlockedEitherDirectionIds = async (
    userId: string,
  ): Promise<string[]> => {
    const rows = await this.blockListRepository.find({
      $or: [{ userId }, { blockedUserId: userId }],
    });
    return (rows ?? []).map((row) =>
      row.userId.toString() === userId
        ? row.blockedUserId.toString()
        : row.userId.toString(),
    );
  };

  assertCanViewAuthorPosts = async (
    requesterId: string,
    authorId: string,
  ): Promise<void> => {
    // same existence checks as getUserById
    const author = await this.userRepository.findOne({
      _id: authorId,
      isDeleted: false,
      isVerified: true,
    });
    if (!author) throw userNotExist;
    // everyone can always view their own posts
    if (requesterId === authorId) return;
    if (await this.isBlockedEitherDirection(requesterId, authorId)) {
      throw userBlocked;
    }
    if (
      author.isPrivateProfile &&
      !(await this.areFriends(requesterId, authorId))
    ) {
      throw privateProfile;
    }
  };

  getInvisibleAuthorIds = async (requesterId: string): Promise<string[]> => {
    // blocked (either direction) + private profiles that are not friends
    const blockedIds = await this.getBlockedEitherDirectionIds(requesterId);
    const friendRows = await this.friendListRepository.find({
      userId: requesterId,
    });
    const friendIds = (friendRows ?? []).map((row) =>
      row.friendId.toString(),
    );
    const privateUsers = await this.userRepository.find({
      isPrivateProfile: true,
      isDeleted: false,
      isVerified: true,
    });
    const privateNonFriendIds = (privateUsers ?? [])
      .map((user) => user._id.toString())
      .filter((id) => id !== requesterId && !friendIds.includes(id));
    return Array.from(new Set([...blockedIds, ...privateNonFriendIds]));
  };

  // ===== profile features =====

  updateProfile = async (userId: string, dto: UpdateProfileDto) => {
    if (dto.userName !== undefined) {
      // app-level uniqueness check (same pattern as register's email check)
      const existing = await this.userRepository.findByUserName(dto.userName);
      if (existing && existing._id.toString() !== userId) {
        throw userNameAlreadyTaken;
      }
    }
    await this.userRepository.update({ _id: userId }, dto);
    // a privacy change alters what other users' cached feeds should show
    if (dto.isPrivateProfile !== undefined) {
      await this.cacheProvider.delByPrefix("GET:/api/post");
    }
    return await this.getUserById(userId);
  };

  getSuggestions = async (requesterId: string, query: SuggestionQueryDto) => {
    const limit = Math.min(query.limit > 0 ? query.limit : 10, 50);

    // direct friends of the requester
    const friendRows = await this.friendListRepository.find({
      userId: requesterId,
    });
    const friendIds = (friendRows ?? []).map((row) =>
      row.friendId.toString(),
    );

    // users with a pending friend request (either direction)
    const pendingRows = await this.friendRequestRepository.find({
      $or: [{ senderId: requesterId }, { receiverId: requesterId }],
    });
    const pendingIds = (pendingRows ?? []).map((row) =>
      row.senderId.toString() === requesterId
        ? row.receiverId.toString()
        : row.senderId.toString(),
    );

    const blockedIds = await this.getBlockedEitherDirectionIds(requesterId);

    // never suggest: self, current friends, pending requests, blocked users
    const excludeIds = Array.from(
      new Set([requesterId, ...friendIds, ...pendingIds, ...blockedIds]),
    );

    // friends-of-friends ranked by mutual-friend count
    const friendsOfFriends = friendIds.length
      ? await this.friendListRepository.findFriendsOfFriends(
          friendIds,
          excludeIds,
          limit,
        )
      : [];

    const suggestions: Record<string, unknown>[] = [];
    const suggestedIds = new Set<string>(excludeIds);
    if (friendsOfFriends.length) {
      const users = await this.userRepository.find(
        {
          _id: { $in: friendsOfFriends.map((fof) => fof._id.toString()) },
          isDeleted: false,
          isVerified: true,
        },
        { password: 0, FCMTokens: 0 },
      );
      // keep the mutual-count ranking order
      const usersById = new Map<string, TUserDoc>();
      for (const user of users ?? []) {
        usersById.set(user._id.toString(), user);
      }
      for (const fof of friendsOfFriends) {
        const user = usersById.get(fof._id.toString());
        if (user) {
          suggestions.push({
            ...user.toObject(),
            mutualFriends: fof.mutualFriends,
          });
          suggestedIds.add(fof._id.toString());
        }
      }
    }

    // backfill with the newest users when the graph results fall short
    if (suggestions.length < limit) {
      const backfill = await this.userRepository.find(
        {
          _id: { $nin: Array.from(suggestedIds) },
          isDeleted: false,
          isVerified: true,
        },
        { password: 0, FCMTokens: 0 },
        { sort: { createdAt: -1 }, limit: limit - suggestions.length },
      );
      for (const user of backfill ?? []) {
        suggestions.push({ ...user.toObject() });
      }
    }

    return { suggestions, page: 1, total: suggestions.length, limit };
  };

  createFriendRequest = async (
    senderId: string,
    createFriendRequestDto: CreateFriendRequestDto,
  ) => {
    const key = `friends:${senderId}`;
    // senderId => from token
    const { receiverId } = createFriendRequestDto;

    // check if user is sending request to himself

    if (senderId === receiverId) throw selfFriendRequestError;

    // check if one of them has blocked the other

    const blocked = await this.blockListRepository.findOne({
      $or: [
        { userId: senderId, blockedUserId: receiverId },
        { userId: receiverId, blockedUserId: senderId },
      ],
    });
    // check if they are already friends
    const isFriend = await this.cacheProvider.sIsMember(key, receiverId);

    if (isFriend) {
      throw alreadyFriendsError;
    }
    // check if receiver exist

    const receiver = await this.userRepository.findOne({ _id: receiverId });
    if (!receiver) {
      throw userNotExist;
    }

    if (blocked) {
      throw userBlocked;
    }

    // check if already sent a request

    const existingRequest = await this.friendRequestRepository.findOne({
      $or: [
        { senderId: senderId, receiverId: receiverId },
        { senderId: receiverId, receiverId: senderId },
      ],
    });
    // if the existing request is from the sender to the receiver, throw an error
    if (existingRequest && existingRequest.senderId.toString() === senderId) {
      throw friendRequestAlreadyExists;
    }
    // if the existing request is from the receiver to the sender, accept the request and add them as friends
    if (existingRequest && existingRequest.senderId.toString() === receiverId) {
      await this.addFriend(
        senderId,
        receiverId,
        existingRequest._id.toString(),
      );
      await this.sendFriendAcceptedNotification(senderId, receiverId);
      return "Friend request accepted and you are now friends.";
    }

    // create the friend request

    const request = await this.friendRequestRepository.create({
      senderId: senderId,
      receiverId: receiverId,
    });
    try {
      await this.notificationService.notify({
        senderId,
        recipientIds: [receiverId],
        type: NotificationTypeEnum.FRIEND_REQUEST_RECEIVED,
        targetId: request._id.toString(),
        targetType: NotificationTargetTypeEnum.FRIEND_REQUEST,
      });
    } catch (error) {
      console.error("[UserService] friend-request notification failed:", error);
    }
    return "Friend request sent successfully.";
  };

  acceptFriendRequest = async (userId: string, acceptFriendRequestDto: AcceptFriendRequestDto) => {
    const { requestId } = acceptFriendRequestDto;
    // check if the friend request exists and is for the current user
    const friendRequest = await this.friendRequestRepository.findOne({
      _id: requestId,
    });
    if (!friendRequest) {
      throw friendRequestNotFoundError;
    }
    if (friendRequest.receiverId.toString() !== userId) {
      throw notAuthorizedToAcceptFriendRequest;
    }

    // remove the friend request from the database and add each other to the friend list
    await this.addFriend(friendRequest.senderId.toString(), userId, requestId);
    await this.sendFriendAcceptedNotification(userId, friendRequest.senderId.toString());
  };
  declineOrCancelFriendRequest = async (userId: string, requestId: string) => {
    // check if the friend request exists and is for the current user
    const friendRequest = await this.friendRequestRepository.findOne({
      _id: requestId,
    });
    if (!friendRequest) {
      throw friendRequestNotFoundError;
    }
    if (
      friendRequest.receiverId.toString() !== userId &&
      friendRequest.senderId.toString() !== userId
    ) {
      throw notAuthorizedToCancelFriendRequest;
    }

    // remove the friend request from the database
    await this.friendRequestRepository.delete({ _id: requestId });
  };

  getFriendRequestsPaginated = async (
    userId: string,
    page: number = 1,
    limit: number = 50,
    incoming: boolean = false,
  ) => {
    const safePage = page < 1 || !page ? 1 : page;
    const rawLimit = limit < 0 || !Number.isFinite(limit) ? 50 : limit || 50;
    const limitToUse = Math.min(rawLimit, 50);
    const skip = (safePage - 1) * limitToUse;

    const filter = incoming
      ? { receiverId: userId }
      : { $or: [{ senderId: userId }, { receiverId: userId }] };

    const totalRequests = await this.friendRequestRepository.find(filter);
    const totalCount = totalRequests?.length ?? 0;
    const totalPages = totalCount > 0 ? Math.ceil(totalCount / limitToUse) : 1;

    const friendRequests = await this.friendRequestRepository.find(
      filter,
      undefined,
      {
        skip,
        limit: limitToUse,
        sort: { createdAt: -1 },
      },
    );

    return {
      page: safePage,
      limit: limitToUse,
      total: totalCount,
      totalCount,
      totalPages,
      incoming,
      friendRequests,
    };
  };
  getFriendsPaginated = async (
  userId: string,
  page: number = 1,
  limit: number = 50,
) => {
  const safePage = page < 1 || !page ? 1 : page;
  const rawLimit = limit < 0 || !Number.isFinite(limit) ? 50 : limit || 50;
  const limitToUse = Math.min(rawLimit, 50);
  const skip = (safePage - 1) * limitToUse;

  const filter = { userId };

  const totalFriends = await this.friendListRepository.find(filter);
  const totalCount = totalFriends?.length ?? 0;
  const totalPages = totalCount > 0 ? Math.ceil(totalCount / limitToUse) : 1;

  const friendRecords = await this.friendListRepository.find(
    filter,
    undefined,
    {
      skip,
      limit: limitToUse,
      sort: { createdAt: -1 },
    },
  );

  const friendIds = (friendRecords ?? []).map((record) =>
    record.friendId.toString(),
  );

  const friends = friendIds.length
    ? await this.userRepository.find({ _id: { $in: friendIds } })
    : [];

  return {
    page: safePage,
    limit: limitToUse,
    total: totalCount,
    totalCount,
    totalPages,
    friends,
  };
};
  unfriendUser = async (userId: string, friendId: string) => {
    // check if they are friends
    const areFriends = await this.friendListRepository.findOne({
      userId,
      friendId,
    });
    if (!areFriends) {
      throw notFriendsError;
    }
    // remove them from each other's friend list and cache
    await this.friendListRepository.delete({
      userId,
      friendId,
    });
    await this.friendListRepository.delete({
      userId: friendId,
      friendId: userId,
    });
    await this.cacheProvider.sRem(`friends:${userId}`, friendId);
    await this.cacheProvider.sRem(`friends:${friendId}`, userId);
  };
  blockUser = async (userId: string, blockedUserId: string) => {
    // check if the user is trying to block themselves
    if (userId === blockedUserId) {
      throw selfBlockError;
    }
    // check if blockedUserId exists
    const blockedUser = await this.userRepository.findOne({
      _id: blockedUserId,
    });
    if (!blockedUser) {
      throw userNotExist;
    }
    // check if the user has already blocked the other user
    const existingBlock = await this.blockListRepository.findOne({
      userId,
      blockedUserId,
    });
    if (existingBlock) {
      throw userAlreadyBlockedError;
    }
    // check if pending friend requests exist between the two users and delete them
    await this.friendRequestRepository.delete({
      $or: [
        { senderId: userId, receiverId: blockedUserId },
        { senderId: blockedUserId, receiverId: userId },
      ],
    });
    // check if they are friends, if yes remove them from each other's friend list and cache
    const areFriends = await this.friendListRepository.findOne({
      userId,
      friendId: blockedUserId,
    });
    if (areFriends) {
      await this.friendListRepository.delete({
        userId,
        friendId: blockedUserId,
      });
      await this.friendListRepository.delete({
        userId: blockedUserId,
        friendId: userId,
      });
      await this.cacheProvider.sRem(`friends:${userId}`, blockedUserId);
      await this.cacheProvider.sRem(`friends:${blockedUserId}`, userId);
    }
    // add the blocked user to the block list
    await this.blockListRepository.create({ userId, blockedUserId });
  };
  unblockUser = async (userId: string, blockedUserId: string) => {
    // check if the user is trying to unblock themselves
    if (userId === blockedUserId) {
      throw selfBlockError;
    }
    // check if the user is actually blocked
    const existingBlock = await this.blockListRepository.findOne({
      userId,
      blockedUserId,
    });
    if (!existingBlock) {
      throw userNotBlockedError;
    }
    // remove the blocked user from the block list
    await this.blockListRepository.delete({
      userId,
      blockedUserId,
    });
  };

  private addFriend = async (
    userAId: string,
    userBId: string,
    requestId: string,
  ) => {
    await this.friendListRepository.create({
      userId: userAId,
      friendId: userBId,
    });
    await this.friendListRepository.create({
      userId: userBId,
      friendId: userAId,
    });

    await this.friendRequestRepository.delete({ _id: requestId });

    await this.cacheProvider.sAdd(`friends:${userAId}`, userBId);
    await this.cacheProvider.sAdd(`friends:${userBId}`, userAId);
  };

  private sendFriendAcceptedNotification = async (actorId: string, originalSenderId: string) => {
    try {
      await this.notificationService.notify({
        senderId: actorId,
        recipientIds: [originalSenderId],
        type: NotificationTypeEnum.FRIEND_REQUEST_ACCEPTED,
        targetId: actorId,
        targetType: NotificationTargetTypeEnum.USER,
      });
    } catch (error) {
      console.error("[UserService] friend-accepted notification failed:", error);
    }
  };
}

// ? Front End send req to BE
// ? BE (generate link) send res with url
// ? FE requests with attachment to S3 with url
