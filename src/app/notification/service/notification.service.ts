import { Types } from "mongoose";
import { inject, injectable } from "tsyringe";
import { TOKENS } from "../../../lib/di/tokens";
import { FirebaseProvider } from "../../../pkg/notification/firebase";
import { BlockListRepository } from "../../user/repository/block-list.repository";
import { FriendListRepository } from "../../user/repository/friend-list.repository";
import { UserRepository } from "../../user/repository/user.repository";
import { NotificationTargetTypeEnum, NotificationTypeEnum } from "../enum";
import { NotificationRepository } from "../repository/notification.repository";
import { notificationNotFound } from "../errors";

interface NotificationEvent {
  senderId: string;
  recipientIds: string[];
  type: NotificationTypeEnum;
  targetId: string;
  targetType: NotificationTargetTypeEnum;
}

const COPY: Record<NotificationTypeEnum, { title: string; body: string }> = {
  [NotificationTypeEnum.FRIEND_REQUEST_RECEIVED]: { title: "New friend request", body: "Someone sent you a friend request." },
  [NotificationTypeEnum.FRIEND_REQUEST_ACCEPTED]: { title: "Friend request accepted", body: "Your friend request was accepted." },
  [NotificationTypeEnum.FRIEND_POST_CREATED]: { title: "New post", body: "A friend shared a new post." },
  [NotificationTypeEnum.POST_COMMENTED]: { title: "New comment", body: "Someone commented on your post." },
  [NotificationTypeEnum.COMMENT_REPLIED]: { title: "New reply", body: "Someone replied to a comment." },
  [NotificationTypeEnum.POST_REACTED]: { title: "Post reaction", body: "Someone reacted to your post." },
  [NotificationTypeEnum.COMMENT_REACTED]: { title: "Comment reaction", body: "Someone reacted to your comment." },
};

@injectable()
export class NotificationService {
  constructor(
    @inject(TOKENS.NotificationRepository)
    private readonly notificationRepository: NotificationRepository,
    @inject(TOKENS.UserRepository)
    private readonly userRepository: UserRepository,
    @inject(TOKENS.FriendListRepository)
    private readonly friendListRepository: FriendListRepository,
    @inject(TOKENS.BlockListRepository)
    private readonly blockListRepository: BlockListRepository,
    @inject(TOKENS.FirebaseProvider)
    private readonly firebaseProvider: FirebaseProvider,
  ) {}

  notify = async (event: NotificationEvent): Promise<void> => {
    const senderId = event.senderId.toString();
    const recipientIds = [...new Set(event.recipientIds.map(String))]
      .filter((id) => id !== senderId && Types.ObjectId.isValid(id));
    if (!recipientIds.length) return;

    const sender = await this.userRepository.findOne({ _id: senderId, isDeleted: false });
    if (!sender) return;
    const recipients = await this.userRepository.find(
      { _id: { $in: recipientIds }, isDeleted: false },
      { FCMTokens: 1 },
    );
    const eligibleRecipients = recipients ?? [];
    const eligibleIds = new Set(eligibleRecipients.map((user) => user._id.toString()));
    const activeRecipientIds = recipientIds.filter((id) => eligibleIds.has(id));
    if (!activeRecipientIds.length) return;

    // In-app persistence is authoritative. Never let an FCM failure undo it.
    const records = await Promise.all(activeRecipientIds.map((recipientId) =>
      this.notificationRepository.create({
        senderId: new Types.ObjectId(senderId),
        recipientId: new Types.ObjectId(recipientId),
        type: event.type,
        targetId: new Types.ObjectId(event.targetId),
        targetType: event.targetType,
        isRead: false,
      }),
    ));

    const tokens = [...new Set(eligibleRecipients.flatMap((user) => user.FCMTokens ?? []))];
    if (!tokens.length) return;

    const copy = COPY[event.type];
    try {
      // Send one notification per token so each device can deep-link to its
      // corresponding persisted notification record.
      const recipientNotification = new Map(
        records.map((record) => [record.recipientId.toString(), record._id.toString()]),
      );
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
    } catch (error) {
      console.error("[NotificationService] FCM delivery failed:", error);
    }
  };

  notifyPostToFriends = async (senderId: string, postId: string): Promise<void> => {
    const friendRows = await this.friendListRepository.find({ userId: senderId });
    const friendIds = [...new Set((friendRows ?? []).map((row) => row.friendId.toString()))]
      .filter((id) => id !== senderId);
    if (!friendIds.length) return;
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
      type: NotificationTypeEnum.FRIEND_POST_CREATED,
      targetId: postId,
      targetType: NotificationTargetTypeEnum.POST,
    });
  };

  list = (userId: string, page: number, limit: number, unreadOnly: boolean) => {
    const safePage = page > 0 ? page : 1;
    const safeLimit = Math.min(limit > 0 ? limit : 20, 50);
    return this.notificationRepository.listForRecipient(userId, safePage, safeLimit, unreadOnly);
  };

  unreadCount = (userId: string) => this.notificationRepository.unreadCount(userId);

  markRead = async (userId: string, notificationId: string): Promise<void> => {
    const updated = await this.notificationRepository.markRead(userId, notificationId);
    if (!updated) {
      // Distinguish not found from an already-read notification while preserving
      // idempotency for records owned by this user.
      const existing = await this.notificationRepository.findOne({ _id: notificationId, recipientId: userId });
      if (!existing) throw notificationNotFound;
    }
  };

  markAllRead = (userId: string) => this.notificationRepository.markAllRead(userId);
}
