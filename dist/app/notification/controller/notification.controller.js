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
exports.NotificationController = void 0;
const tsyringe_1 = require("tsyringe");
const tokens_1 = require("../../../lib/di/tokens");
const notification_service_1 = require("../service/notification.service");
let NotificationController = class NotificationController {
    notificationService;
    constructor(notificationService) {
        this.notificationService = notificationService;
    }
    list = async (req, res, next) => {
        try {
            const { page, limit, unreadOnly } = req.query;
            const data = await this.notificationService.list(req.user?.id, page, limit, unreadOnly);
            res.status(200).json({ message: "Notifications fetched successfully", success: true, data });
        }
        catch (error) {
            next(error);
        }
    };
    unreadCount = async (req, res, next) => {
        try {
            const count = await this.notificationService.unreadCount(req.user?.id);
            res.status(200).json({ message: "Unread notifications counted successfully", success: true, data: { count } });
        }
        catch (error) {
            next(error);
        }
    };
    markRead = async (req, res, next) => {
        try {
            await this.notificationService.markRead(req.user?.id, req.params.id);
            res.status(200).json({ message: "Notification marked as read", success: true });
        }
        catch (error) {
            next(error);
        }
    };
    markAllRead = async (req, res, next) => {
        try {
            const modifiedCount = await this.notificationService.markAllRead(req.user?.id);
            res.status(200).json({ message: "Notifications marked as read", success: true, data: { modifiedCount } });
        }
        catch (error) {
            next(error);
        }
    };
};
exports.NotificationController = NotificationController;
exports.NotificationController = NotificationController = __decorate([
    (0, tsyringe_1.injectable)(),
    __param(0, (0, tsyringe_1.inject)(tokens_1.TOKENS.NotificationService)),
    __metadata("design:paramtypes", [notification_service_1.NotificationService])
], NotificationController);
