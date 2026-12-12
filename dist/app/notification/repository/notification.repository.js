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
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotificationRepository = void 0;
const tsyringe_1 = require("tsyringe");
const abstract_repository_1 = require("../../../lib/db/abstract.repository");
const notification_model_1 = require("../model/notification.model");
let NotificationRepository = class NotificationRepository extends abstract_repository_1.AbstractRepository {
    constructor() {
        super(notification_model_1.Notification);
    }
    async listForRecipient(recipientId, page, limit, unreadOnly) {
        const filter = { recipientId, ...(unreadOnly ? { isRead: false } : {}) };
        const [items, total] = await Promise.all([
            notification_model_1.Notification.find(filter)
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .populate("senderId", "userName profilePicUrl"),
            notification_model_1.Notification.countDocuments(filter),
        ]);
        return { items, total, page, limit };
    }
    unreadCount(recipientId) {
        return notification_model_1.Notification.countDocuments({ recipientId, isRead: false });
    }
    async markRead(recipientId, id) {
        return notification_model_1.Notification.findOneAndUpdate({ _id: id, recipientId }, { $set: { isRead: true, readAt: new Date() } }, { new: true });
    }
    async markAllRead(recipientId) {
        const result = await notification_model_1.Notification.updateMany({ recipientId, isRead: false }, { $set: { isRead: true, readAt: new Date() } });
        return result.modifiedCount;
    }
};
exports.NotificationRepository = NotificationRepository;
exports.NotificationRepository = NotificationRepository = __decorate([
    (0, tsyringe_1.injectable)(),
    __metadata("design:paramtypes", [])
], NotificationRepository);
