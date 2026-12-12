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
exports.ReactionService = void 0;
const mongoose_1 = require("mongoose");
const tsyringe_1 = require("tsyringe");
const tokens_1 = require("../../../lib/di/tokens");
const notification_service_1 = require("../../notification/service/notification.service");
const enum_1 = require("../../notification/enum");
const comment_repository_1 = require("../../comment/repository/comment.repository");
const post_repository_1 = require("../../post/repository/post.repository");
const reaction_repository_1 = require("../repository/reaction.repository");
const enum_2 = require("../enum");
const errors_1 = require("../errors");
const user_service_1 = require("../../user/service/user.service");
const errors_2 = require("../../user/errors");
let ReactionService = class ReactionService {
    reactionRepository;
    postRepository;
    commentRepository;
    userService;
    notificationService;
    constructor(reactionRepository, postRepository, commentRepository, userService, notificationService) {
        this.reactionRepository = reactionRepository;
        this.postRepository = postRepository;
        this.commentRepository = commentRepository;
        this.userService = userService;
        this.notificationService = notificationService;
    }
    setReaction = async (userId, params, dto) => {
        const target = await this.resolveTarget(userId, params);
        const current = await this.reactionRepository.findForUser(userId, params.targetId, params.targetType);
        if (current) {
            if (current.type !== dto.type)
                await this.reactionRepository.updateType(current._id.toString(), dto.type);
            return { status: current.type === dto.type ? "unchanged" : "changed", type: dto.type };
        }
        const result = await this.reactionRepository.createOrGet({
            userId: new mongoose_1.Types.ObjectId(userId),
            refId: new mongoose_1.Types.ObjectId(params.targetId),
            onModel: params.targetType,
            type: dto.type,
        });
        if (result.created) {
            await this.updateCount(params.targetType, params.targetId, 1);
            if (target.authorId !== userId) {
                try {
                    await this.notificationService.notify({
                        senderId: userId,
                        recipientIds: [target.authorId],
                        type: params.targetType === enum_2.ReactionTargetModelEnum.POST
                            ? enum_1.NotificationTypeEnum.POST_REACTED
                            : enum_1.NotificationTypeEnum.COMMENT_REACTED,
                        targetId: params.targetId,
                        targetType: params.targetType === enum_2.ReactionTargetModelEnum.POST
                            ? enum_1.NotificationTargetTypeEnum.POST
                            : enum_1.NotificationTargetTypeEnum.COMMENT,
                    });
                }
                catch (error) {
                    console.error("[ReactionService] notification failed:", error);
                }
            }
            return { status: "created", type: dto.type };
        }
        if (result.reaction.type !== dto.type)
            await this.reactionRepository.updateType(result.reaction._id.toString(), dto.type);
        return { status: result.reaction.type === dto.type ? "unchanged" : "changed", type: dto.type };
    };
    removeReaction = async (userId, params) => {
        await this.resolveTarget(userId, params);
        const removed = await this.reactionRepository.removeForUser(userId, params.targetId, params.targetType);
        if (removed)
            await this.updateCount(params.targetType, params.targetId, -1);
        return { removed };
    };
    getSummary = async (userId, params) => {
        await this.resolveTarget(userId, params);
        const [counts, mine] = await Promise.all([
            this.reactionRepository.counts(params.targetId, params.targetType),
            this.reactionRepository.findForUser(userId, params.targetId, params.targetType),
        ]);
        return { total: Object.values(counts).reduce((sum, count) => sum + count, 0), counts, myReaction: mine?.type ?? null };
    };
    resolveTarget = async (userId, params) => {
        if (params.targetType === enum_2.ReactionTargetModelEnum.POST) {
            const post = await this.postRepository.findById(params.targetId);
            if (!post)
                throw errors_1.reactionTargetNotFound;
            await this.userService.assertCanViewAuthorPosts(userId, this.getId(post.userId));
            return { authorId: this.getId(post.userId) };
        }
        const comment = await this.commentRepository.findById(params.targetId);
        if (!comment)
            throw errors_1.reactionTargetNotFound;
        const commentAuthorId = this.getId(comment.userId);
        if (commentAuthorId !== userId && await this.userService.isBlockedEitherDirection(userId, commentAuthorId))
            throw errors_2.userBlocked;
        const post = await this.postRepository.findById(this.getId(comment.postId));
        if (!post)
            throw errors_1.reactionTargetNotFound;
        await this.userService.assertCanViewAuthorPosts(userId, this.getId(post.userId));
        return { authorId: commentAuthorId };
    };
    getId(value) {
        if (value && typeof value === "object" && "_id" in value)
            return String(value._id);
        return String(value);
    }
    updateCount = async (targetType, targetId, delta) => {
        if (targetType === enum_2.ReactionTargetModelEnum.POST)
            await this.postRepository.updateReactionsCount(targetId, delta);
        else
            await this.commentRepository.updateReactionsCount(targetId, delta);
    };
};
exports.ReactionService = ReactionService;
exports.ReactionService = ReactionService = __decorate([
    (0, tsyringe_1.injectable)(),
    __param(0, (0, tsyringe_1.inject)(tokens_1.TOKENS.ReactionRepository)),
    __param(1, (0, tsyringe_1.inject)(tokens_1.TOKENS.PostRepository)),
    __param(2, (0, tsyringe_1.inject)(tokens_1.TOKENS.CommentRepository)),
    __param(3, (0, tsyringe_1.inject)(tokens_1.TOKENS.UserService)),
    __param(4, (0, tsyringe_1.inject)(tokens_1.TOKENS.NotificationService)),
    __metadata("design:paramtypes", [reaction_repository_1.ReactionRepository, post_repository_1.PostRepository, comment_repository_1.CommentRepository, user_service_1.UserService, notification_service_1.NotificationService])
], ReactionService);
