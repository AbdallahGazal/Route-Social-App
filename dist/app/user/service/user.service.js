"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.UserService = void 0;
const user_repository_1 = require("./../repository/user.repository");
const tsyringe_1 = require("tsyringe");
const env_1 = require("../../../lib/config/env");
const errors_1 = require("../errors");
const fs = __importStar(require("node:fs"));
const tokens_1 = require("../../../lib/di/tokens");
const friend_request_repository_1 = require("../repository/friend-request.repository");
const friend_list_repository_1 = require("../repository/friend-list.repository");
const block_list_repository_1 = require("../repository/block-list.repository");
const notification_service_1 = require("../../notification/service/notification.service");
const enum_1 = require("../../notification/enum");
let UserService = class UserService {
    userRepository;
    friendRequestRepository;
    friendListRepository;
    blockListRepository;
    cacheProvider;
    cloudProvider;
    notificationService;
    constructor(userRepository, friendRequestRepository, friendListRepository, blockListRepository, cacheProvider, cloudProvider, notificationService) {
        this.userRepository = userRepository;
        this.friendRequestRepository = friendRequestRepository;
        this.friendListRepository = friendListRepository;
        this.blockListRepository = blockListRepository;
        this.cacheProvider = cacheProvider;
        this.cloudProvider = cloudProvider;
        this.notificationService = notificationService;
    }
    getUserById = async (userId) => {
        // check if user exist and is not deleted, if not throw error
        const user = await this.userRepository.findOne({ _id: userId, isDeleted: false, isVerified: true }, { password: 0, FCMTokens: 0 });
        if (!user)
            throw errors_1.userNotExist;
        return user;
    };
    uploadProfilePicture = async (picture, userId) => {
        if (!picture) {
            throw errors_1.pictureNotProvided;
        }
        const user = await this.userRepository.findOne({ _id: userId });
        if (!user)
            throw errors_1.userNotExist;
        if (user.profilePicUrl) {
            this.cloudProvider.deleteFile(user.profilePicUrl?.split(env_1.env.aws.s3.bucketName).at(-1));
        }
        picture.buffer = fs.readFileSync(picture.path);
        const key = await this.cloudProvider.uploadFile(picture, `users/${userId}`);
        await this.userRepository.update({ _id: userId }, {
            profilePicUrl: env_1.env.aws.s3.endpointUrl + "/" + env_1.env.aws.s3.bucketName + "/" + key,
        });
    };
    genereatePresignedUrl = async (file, userId) => {
        return await this.cloudProvider.generatePresignedUrl(file, `users/${userId}`);
    };
    deleteProfilePicture = async (userId) => {
        const user = await this.userRepository.findOne({ _id: userId });
        if (!user)
            throw errors_1.userNotExist;
        if (!user.profilePicUrl) {
            throw errors_1.noPictureForProvidedUserId;
        }
        const key = user.profilePicUrl
            ?.split(env_1.env.aws.s3.bucketName + "/")
            .at(-1);
        await this.cloudProvider.deleteFile(key);
        await this.userRepository.update({ _id: userId }, { profilePicUrl: "" });
    };
    // ===== relationship checks (used by the post/comment modules via DI) =====
    areFriends = async (userId, otherId) => {
        // friend list rows are 2-directional (both inserted on accept),
        // so a single lookup is enough
        const row = await this.friendListRepository.findOne({
            userId,
            friendId: otherId,
        });
        return !!row;
    };
    isBlockedEitherDirection = async (userId, otherId) => {
        const block = await this.blockListRepository.findOne({
            $or: [
                { userId, blockedUserId: otherId },
                { userId: otherId, blockedUserId: userId },
            ],
        });
        return !!block;
    };
    getBlockedEitherDirectionIds = async (userId) => {
        const rows = await this.blockListRepository.find({
            $or: [{ userId }, { blockedUserId: userId }],
        });
        return (rows ?? []).map((row) => row.userId.toString() === userId
            ? row.blockedUserId.toString()
            : row.userId.toString());
    };
    assertCanViewAuthorPosts = async (requesterId, authorId) => {
        // same existence checks as getUserById
        const author = await this.userRepository.findOne({
            _id: authorId,
            isDeleted: false,
            isVerified: true,
        });
        if (!author)
            throw errors_1.userNotExist;
        // everyone can always view their own posts
        if (requesterId === authorId)
            return;
        if (await this.isBlockedEitherDirection(requesterId, authorId)) {
            throw errors_1.userBlocked;
        }
        if (author.isPrivateProfile &&
            !(await this.areFriends(requesterId, authorId))) {
            throw errors_1.privateProfile;
        }
    };
    getInvisibleAuthorIds = async (requesterId) => {
        // blocked (either direction) + private profiles that are not friends
        const blockedIds = await this.getBlockedEitherDirectionIds(requesterId);
        const friendRows = await this.friendListRepository.find({
            userId: requesterId,
        });
        const friendIds = (friendRows ?? []).map((row) => row.friendId.toString());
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
    updateProfile = async (userId, dto) => {
        if (dto.userName !== undefined) {
            // app-level uniqueness check (same pattern as register's email check)
            const existing = await this.userRepository.findByUserName(dto.userName);
            if (existing && existing._id.toString() !== userId) {
                throw errors_1.userNameAlreadyTaken;
            }
        }
        await this.userRepository.update({ _id: userId }, dto);
        // a privacy change alters what other users' cached feeds should show
        if (dto.isPrivateProfile !== undefined) {
            await this.cacheProvider.delByPrefix("GET:/api/post");
        }
        return await this.getUserById(userId);
    };
    getSuggestions = async (requesterId, query) => {
        const limit = Math.min(query.limit > 0 ? query.limit : 10, 50);
        // direct friends of the requester
        const friendRows = await this.friendListRepository.find({
            userId: requesterId,
        });
        const friendIds = (friendRows ?? []).map((row) => row.friendId.toString());
        // users with a pending friend request (either direction)
        const pendingRows = await this.friendRequestRepository.find({
            $or: [{ senderId: requesterId }, { receiverId: requesterId }],
        });
        const pendingIds = (pendingRows ?? []).map((row) => row.senderId.toString() === requesterId
            ? row.receiverId.toString()
            : row.senderId.toString());
        const blockedIds = await this.getBlockedEitherDirectionIds(requesterId);
        // never suggest: self, current friends, pending requests, blocked users
        const excludeIds = Array.from(new Set([requesterId, ...friendIds, ...pendingIds, ...blockedIds]));
        // friends-of-friends ranked by mutual-friend count
        const friendsOfFriends = friendIds.length
            ? await this.friendListRepository.findFriendsOfFriends(friendIds, excludeIds, limit)
            : [];
        const suggestions = [];
        const suggestedIds = new Set(excludeIds);
        if (friendsOfFriends.length) {
            const users = await this.userRepository.find({
                _id: { $in: friendsOfFriends.map((fof) => fof._id.toString()) },
                isDeleted: false,
                isVerified: true,
            }, { password: 0, FCMTokens: 0 });
            // keep the mutual-count ranking order
            const usersById = new Map();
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
            const backfill = await this.userRepository.find({
                _id: { $nin: Array.from(suggestedIds) },
                isDeleted: false,
                isVerified: true,
            }, { password: 0, FCMTokens: 0 }, { sort: { createdAt: -1 }, limit: limit - suggestions.length });
            for (const user of backfill ?? []) {
                suggestions.push({ ...user.toObject() });
            }
        }
        return { suggestions, page: 1, total: suggestions.length, limit };
    };
    createFriendRequest = async (senderId, createFriendRequestDto) => {
        const key = `friends:${senderId}`;
        // senderId => from token
        const { receiverId } = createFriendRequestDto;
        // check if user is sending request to himself
        if (senderId === receiverId)
            throw errors_1.selfFriendRequestError;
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
            throw errors_1.alreadyFriendsError;
        }
        // check if receiver exist
        const receiver = await this.userRepository.findOne({ _id: receiverId });
        if (!receiver) {
            throw errors_1.userNotExist;
        }
        if (blocked) {
            throw errors_1.userBlocked;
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
            throw errors_1.friendRequestAlreadyExists;
        }
        // if the existing request is from the receiver to the sender, accept the request and add them as friends
        if (existingRequest && existingRequest.senderId.toString() === receiverId) {
            await this.addFriend(senderId, receiverId, existingRequest._id.toString());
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
                type: enum_1.NotificationTypeEnum.FRIEND_REQUEST_RECEIVED,
                targetId: request._id.toString(),
                targetType: enum_1.NotificationTargetTypeEnum.FRIEND_REQUEST,
            });
        }
        catch (error) {
            console.error("[UserService] friend-request notification failed:", error);
        }
        return "Friend request sent successfully.";
    };
    acceptFriendRequest = async (userId, acceptFriendRequestDto) => {
        const { requestId } = acceptFriendRequestDto;
        // check if the friend request exists and is for the current user
        const friendRequest = await this.friendRequestRepository.findOne({
            _id: requestId,
        });
        if (!friendRequest) {
            throw errors_1.friendRequestNotFoundError;
        }
        if (friendRequest.receiverId.toString() !== userId) {
            throw errors_1.notAuthorizedToAcceptFriendRequest;
        }
        // remove the friend request from the database and add each other to the friend list
        await this.addFriend(friendRequest.senderId.toString(), userId, requestId);
        await this.sendFriendAcceptedNotification(userId, friendRequest.senderId.toString());
    };
    declineOrCancelFriendRequest = async (userId, requestId) => {
        // check if the friend request exists and is for the current user
        const friendRequest = await this.friendRequestRepository.findOne({
            _id: requestId,
        });
        if (!friendRequest) {
            throw errors_1.friendRequestNotFoundError;
        }
        if (friendRequest.receiverId.toString() !== userId &&
            friendRequest.senderId.toString() !== userId) {
            throw errors_1.notAuthorizedToCancelFriendRequest;
        }
        // remove the friend request from the database
        await this.friendRequestRepository.delete({ _id: requestId });
    };
    getFriendRequestsPaginated = async (userId, page = 1, limit = 50, incoming = false) => {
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
        const friendRequests = await this.friendRequestRepository.find(filter, undefined, {
            skip,
            limit: limitToUse,
            sort: { createdAt: -1 },
        });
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
    getFriendsPaginated = async (userId, page = 1, limit = 50) => {
        const safePage = page < 1 || !page ? 1 : page;
        const rawLimit = limit < 0 || !Number.isFinite(limit) ? 50 : limit || 50;
        const limitToUse = Math.min(rawLimit, 50);
        const skip = (safePage - 1) * limitToUse;
        const filter = { userId };
        const totalFriends = await this.friendListRepository.find(filter);
        const totalCount = totalFriends?.length ?? 0;
        const totalPages = totalCount > 0 ? Math.ceil(totalCount / limitToUse) : 1;
        const friendRecords = await this.friendListRepository.find(filter, undefined, {
            skip,
            limit: limitToUse,
            sort: { createdAt: -1 },
        });
        const friendIds = (friendRecords ?? []).map((record) => record.friendId.toString());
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
    unfriendUser = async (userId, friendId) => {
        // check if they are friends
        const areFriends = await this.friendListRepository.findOne({
            userId,
            friendId,
        });
        if (!areFriends) {
            throw errors_1.notFriendsError;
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
    blockUser = async (userId, blockedUserId) => {
        // check if the user is trying to block themselves
        if (userId === blockedUserId) {
            throw errors_1.selfBlockError;
        }
        // check if blockedUserId exists
        const blockedUser = await this.userRepository.findOne({
            _id: blockedUserId,
        });
        if (!blockedUser) {
            throw errors_1.userNotExist;
        }
        // check if the user has already blocked the other user
        const existingBlock = await this.blockListRepository.findOne({
            userId,
            blockedUserId,
        });
        if (existingBlock) {
            throw errors_1.userAlreadyBlockedError;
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
    unblockUser = async (userId, blockedUserId) => {
        // check if the user is trying to unblock themselves
        if (userId === blockedUserId) {
            throw errors_1.selfBlockError;
        }
        // check if the user is actually blocked
        const existingBlock = await this.blockListRepository.findOne({
            userId,
            blockedUserId,
        });
        if (!existingBlock) {
            throw errors_1.userNotBlockedError;
        }
        // remove the blocked user from the block list
        await this.blockListRepository.delete({
            userId,
            blockedUserId,
        });
    };
    addFriend = async (userAId, userBId, requestId) => {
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
    sendFriendAcceptedNotification = async (actorId, originalSenderId) => {
        try {
            await this.notificationService.notify({
                senderId: actorId,
                recipientIds: [originalSenderId],
                type: enum_1.NotificationTypeEnum.FRIEND_REQUEST_ACCEPTED,
                targetId: actorId,
                targetType: enum_1.NotificationTargetTypeEnum.USER,
            });
        }
        catch (error) {
            console.error("[UserService] friend-accepted notification failed:", error);
        }
    };
};
exports.UserService = UserService;
exports.UserService = UserService = __decorate([
    (0, tsyringe_1.injectable)(),
    __param(0, (0, tsyringe_1.inject)(tokens_1.TOKENS.UserRepository)),
    __param(1, (0, tsyringe_1.inject)(tokens_1.TOKENS.FriendRequestRepository)),
    __param(2, (0, tsyringe_1.inject)(tokens_1.TOKENS.FriendListRepository)),
    __param(3, (0, tsyringe_1.inject)(tokens_1.TOKENS.BlockListRepository)),
    __param(4, (0, tsyringe_1.inject)(tokens_1.TOKENS.CacheProvider)),
    __param(5, (0, tsyringe_1.inject)(tokens_1.TOKENS.CloudProvider)),
    __param(6, (0, tsyringe_1.inject)(tokens_1.TOKENS.NotificationService)),
    __metadata("design:paramtypes", [user_repository_1.UserRepository, friend_request_repository_1.FriendRequestRepository, friend_list_repository_1.FriendListRepository, block_list_repository_1.BlockListRepository, Object, Object, notification_service_1.NotificationService])
], UserService);
// ? Front End send req to BE
// ? BE (generate link) send res with url
// ? FE requests with attachment to S3 with url
