"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Notification = void 0;
const mongoose_1 = require("mongoose");
const enum_1 = require("../enum");
const schema = new mongoose_1.Schema({
    senderId: { type: mongoose_1.Schema.Types.ObjectId, ref: "User", required: true },
    recipientId: { type: mongoose_1.Schema.Types.ObjectId, ref: "User", required: true },
    type: { type: String, enum: Object.values(enum_1.NotificationTypeEnum), required: true },
    targetId: { type: mongoose_1.Schema.Types.ObjectId, required: true },
    targetType: { type: String, enum: Object.values(enum_1.NotificationTargetTypeEnum), required: true },
    isRead: { type: Boolean, default: false },
    readAt: Date,
}, { timestamps: true });
schema.index({ recipientId: 1, createdAt: -1 });
schema.index({ recipientId: 1, isRead: 1, createdAt: -1 });
exports.Notification = (0, mongoose_1.model)("Notification", schema);
