"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotificationService = void 0;
const mongoose_1 = require("mongoose");
const tsyringe_1 = require("tsyringe");
const tokens_1 = require("../../../lib/di/tokens");
const firebase_1 = require("../../../pkg/notification/firebase");
const block_list_repository_1 = require("../../user/repository/block-list.repository");
const friend_list_repository_1 = require("../../user/repository/friend-list.repository");
const user_repository_1 = require("../../user/repository/user.repository");
const enum_1 = require("../enum");
const notification_repository_1 = require("../repository/notification.repository");
const errors_1 = require("../errors");
const COPY = {
    [enum_1.NotificationTypeEnum.FRIEND_REQUEST_RECEIVED]: { title: "New friend request", body: "Someone sent you a friend request." },
    [enum_1.NotificationTypeEnum.FRIEND_REQUEST_ACCEPTED]: { title: "Friend request accepted", body: "Your friend request was accepted." },
    [enum_1.NotificationTypeEnum.FRIEND_POST_CREATED]: { title: "New post", body: "A friend shared a new post." },
    [enum_1.NotificationTypeEnum.POST_COMMENTED]: { title: "New comment", body: "Someone commented on your post." },
    [enum_1.NotificationTypeEnum.COMMENT_REPLIED]: { title: "New reply", body: "Someone replied to a comment." },
    [enum_1.NotificationTypeEnum.POST_REACTED]: { title: "Post reaction", body: "Someone reacted to your post." },
    [enum_1.NotificationTypeEnum.COMMENT_REACTED]: { title: "Comment reaction", body: "Someone reacted to your comment." },
};
let NotificationService = class NotificationService {
    notificationRepository;
    userRepository;
    friendListRepository;
    blockListRepository;
    firebaseProvider;
    constructor(notificationRepository, userRepository, friendListRepository, blockListRepository, firebaseProvider) {
        this.notificationRepository = notificationRepository;
        this.userRepository = userRepository;
        this.friendListRepository = friendListRepository;
        this.blockListRepository = blockListRepository;
        this.firebaseProvider = firebaseProvider;
    }
    notify = async (event) => {
        const senderId = event.senderId.toString();
        const recipientIds = [...new Set(event.recipientIds.map(String))]
            .filter((id) => id !== senderId && mongoose_1.Types.ObjectId.isValid(id));
        if (!recipientIds.length)
            return;
        const sender = await this.userRepository.findOne({ _id: senderId, isDeleted: false });
        if (!sender)
            return;
        const recipients = await this.userRepository.find({ _id: { $in: recipientIds }, isDeleted: false }, { FCMTokens: 1 });
        const eligibleRecipients = recipients ?? [];
        const eligibleIds = new Set(eligibleRecipients.map((user) => user._id.toString()));
        const activeRecipientIds = recipientIds.filter((id) => eligibleIds.has(id));
        if (!activeRecipientIds.length)
            return;
        // In-app persistence is authoritative. Never let an FCM failure undo it.
        const records = await Promise.all(activeRecipientIds.map((recipientId) => this.notificationRepository.create({
            senderId: new mongoose_1.Types.ObjectId(senderId),
            recipientId: new mongoose_1.Types.ObjectId(recipientId),
            type: event.type,
            targetId: new mongoose_1.Types.ObjectId(event.targetId),
            targetType: event.targetType,
            isRead: false,
        })));
        const tokens = [...new Set(eligibleRecipients.flatMap((user) => user.FCMTokens ?? []))];
        if (!tokens.length)
            return;
        const copy = COPY[event.type];
        try {
            // Send one notification per token so each device can deep-link to its
            // corresponding persisted notification record.
            const recipientNotification = new Map(records.map((record) => [record.recipientId.toString(), record._id.toString()]));
            for (const recipient of eligibleRecipients) {
                const recipientId = recipient._id.toString();
                const recipientTokens = [...new Set(recipient.FCMTokens ?? [])];
                const notificationId = recipientNotification.get(recipientId);
                if (recipientTokens.length && notificationId) {
                    await this.firebaseProvider.sendMany(recipientTokens, copy.title, copy.body, {
                        notificationId,
                        type: event.type,
                        targetId: event.targetId,
                        targetType: event.targetType,
                    });
                }
            }
        }
        catch (error) {
            console.error("[NotificationService] FCM delivery failed:", error);
        }
    };
    notifyPostToFriends = async (senderId, postId) => {
        const friendRows = await this.friendListRepository.find({ userId: senderId });
        const friendIds = [...new Set((friendRows ?? []).map((row) => row.friendId.toString()))]
            .filter((id) => id !== senderId);
        if (!friendIds.length)
            return;
        const blocks = await this.blockListRepository.find({
            $or: [
                { userId: senderId, blockedUserId: { $in: friendIds } },
                { userId: { $in: friendIds }, blockedUserId: senderId },
            ],
        });
        const blockedIds = new Set((blocks ?? []).flatMap((block) => [
            block.userId.toString() === senderId ? block.blockedUserId.toString() : block.userId.toString(),
        ]));
        await this.notify({
            senderId,
            recipientIds: friendIds.filter((id) => !blockedIds.has(id)),
            type: enum_1.NotificationTypeEnum.FRIEND_POST_CREATED,
            targetId: postId,
            targetType: enum_1.NotificationTargetTypeEnum.POST,
        });
    };
    list = (userId, page, limit, unreadOnly) => {
        const safePage = page > 0 ? page : 1;
        const safeLimit = Math.min(limit > 0 ? limit : 20, 50);
        return this.notificationRepository.listForRecipient(userId, safePage, safeLimit, unreadOnly);
    };
    unreadCount = (userId) => this.notificationRepository.unreadCount(userId);
    markRead = async (userId, notificationId) => {
        const updated = await this.notificationRepository.markRead(userId, notificationId);
        if (!updated) {
            // Distinguish not found from an already-read notification while preserving
            // idempotency for records owned by this user.
            const existing = await this.notificationRepository.findOne({ _id: notificationId, recipientId: userId });
            if (!existing)
                throw errors_1.notificationNotFound;
        }
    };
    markAllRead = (userId) => this.notificationRepository.markAllRead(userId);
};
exports.NotificationService = NotificationService;
exports.NotificationService = NotificationService = __decorate([
    (0, tsyringe_1.injectable)(),
    __param(0, (0, tsyringe_1.inject)(tokens_1.TOKENS.NotificationRepository)),
    __param(1, (0, tsyringe_1.inject)(tokens_1.TOKENS.UserRepository)),
    __param(2, (0, tsyringe_1.inject)(tokens_1.TOKENS.FriendListRepository)),
    __param(3, (0, tsyringe_1.inject)(tokens_1.TOKENS.BlockListRepository)),
    __param(4, (0, tsyringe_1.inject)(tokens_1.TOKENS.FirebaseProvider)),
    __metadata("design:paramtypes", [notification_repository_1.NotificationRepository, user_repository_1.UserRepository, friend_list_repository_1.FriendListRepository, block_list_repository_1.BlockListRepository, firebase_1.FirebaseProvider])
], NotificationService);
