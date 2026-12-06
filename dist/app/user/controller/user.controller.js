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
exports.UserController = void 0;
const user_service_1 = require("../service/user.service");
const tsyringe_1 = require("tsyringe");
const tokens_1 = require("../../../lib/di/tokens");
let UserController = class UserController {
    userService;
    constructor(userService) {
        this.userService = userService;
    }
    getUserById = async (req, res, next) => {
        try {
            const user = await this.userService.getUserById(req.params.userId);
            res.status(200).json({
                message: "User retrieved successfully",
                success: true,
                data: user,
            });
        }
        catch (error) {
            next(error);
        }
    };
    uploadProfilePic = async (req, res, next) => {
        try {
            await this.userService.uploadProfilePicture(req.file, req.user?.id);
            res.status(201).json({
                message: "Profile picture uploaded successfully",
                success: true,
            });
        }
        catch (error) {
            next(error);
        }
    };
    deleteProfilePic = async (req, res, next) => {
        try {
            await this.userService.deleteProfilePicture(req.user?.id);
            res.status(200).json({
                message: "Profile picture deleted successfully",
                success: true,
            });
        }
        catch (error) {
            next(error);
        }
    };
    generatePresignedUrl = async (req, res, next) => {
        try {
            const { fileName, contentType } = req.body;
            const url = await this.userService.genereatePresignedUrl({ mimetype: contentType, originalname: fileName }, req.user?.id);
            res.status(200).json({
                message: "Presigned URL generated successfully",
                success: true,
                data: { url },
            });
        }
        catch (error) {
            next(error);
        }
    };
    createFriendRequest = async (req, res, next) => {
        try {
            const friendRequestDto = {
                receiverId: req.body.receiverId,
            };
            const message = await this.userService.createFriendRequest(req.user?.id, friendRequestDto);
            res.status(201).json({
                message,
                success: true,
            });
        }
        catch (error) {
            next(error);
        }
    };
    acceptFriendRequest = async (req, res, next) => {
        try {
            await this.userService.acceptFriendRequest(req.user?.id, { requestId: req.params.requestId });
            res.status(200).json({
                message: "Friend request accepted successfully",
                success: true,
            });
        }
        catch (error) {
            next(error);
        }
    };
    declineOrCancelFriendRequest = async (req, res, next) => {
        try {
            await this.userService.declineOrCancelFriendRequest(req.user?.id, req.params.requestId);
            res.status(200).json({
                message: "Friend request declined or canceled successfully",
                success: true,
            });
        }
        catch (error) {
            next(error);
        }
    };
    getFriendRequests = async (req, res, next) => {
        try {
            const page = parseInt(req.query.page, 10) || 1;
            const limit = parseInt(req.query.limit, 10) || 50;
            const incoming = req.query.incoming === "true";
            const result = await this.userService.getFriendRequestsPaginated(req.user?.id, page, limit, incoming);
            res.status(200).json({
                message: "Friend requests retrieved successfully",
                success: true,
                data: result,
            });
        }
        catch (error) {
            next(error);
        }
    };
    blockUser = async (req, res, next) => {
        try {
            const blockedUserId = req.params.blockedUserId;
            await this.userService.blockUser(req.user?.id, blockedUserId);
            res.status(200).json({
                message: "User blocked successfully",
                success: true,
            });
        }
        catch (error) {
            next(error);
        }
    };
    unblockUser = async (req, res, next) => {
        try {
            const blockedUserId = req.params.blockedUserId;
            await this.userService.unblockUser(req.user?.id, blockedUserId);
            res.status(200).json({
                message: "User unblocked successfully",
                success: true,
            });
        }
        catch (error) {
            next(error);
        }
    };
    unfriendUser = async (req, res, next) => {
        try {
            const friendId = req.params.friendId;
            await this.userService.unfriendUser(req.user?.id, friendId);
            res.status(200).json({
                message: "User unfriended successfully",
                success: true,
            });
        }
        catch (error) {
            next(error);
        }
    };
    getFriendList = async (req, res, next) => {
        try {
            const page = parseInt(req.query.page, 10) || 1;
            const limit = parseInt(req.query.limit, 10) || 50;
            const result = await this.userService.getFriendsPaginated(req.user?.id, page, limit);
            res.status(200).json({
                message: "Friend list retrieved successfully",
                success: true,
                data: result,
            });
        }
        catch (error) {
            next(error);
        }
    };
    updateProfile = async (req, res, next) => {
        try {
            const user = await this.userService.updateProfile(req.user?.id, req.body);
            res.status(200).json({
                message: "Profile updated successfully",
                success: true,
                data: user,
            });
        }
        catch (error) {
            next(error);
        }
    };
    getSuggestions = async (req, res, next) => {
        try {
            const result = await this.userService.getSuggestions(req.user?.id, req.query);
            res.status(200).json({
                message: "Suggestions retrieved successfully",
                success: true,
                data: result,
            });
        }
        catch (error) {
            next(error);
        }
    };
};
exports.UserController = UserController;
exports.UserController = UserController = __decorate([
    (0, tsyringe_1.injectable)(),
    __param(0, (0, tsyringe_1.inject)(tokens_1.TOKENS.UserService)),
    __metadata("design:paramtypes", [user_service_1.UserService])
], UserController);
