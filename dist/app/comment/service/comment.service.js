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
exports.CommentService = void 0;
const tsyringe_1 = require("tsyringe");
const tokens_1 = require("../../../lib/di/tokens");
const redis_1 = require("../../../pkg/cache/redis");
const post_repository_1 = require("../../post/repository/post.repository");
const errors_1 = require("../../user/errors");
const user_service_1 = require("../../user/service/user.service");
const errors_2 = require("../errors");
const comment_repository_1 = require("../repository/comment.repository");
const notification_service_1 = require("../../notification/service/notification.service");
const enum_1 = require("../../notification/enum");
const reaction_repository_1 = require("../../reaction/repository/reaction.repository");
// post read cache keys: GET:/api/post (list) and GET:/api/post/:id (detail)
const POST_CACHE_PREFIX = "GET:/api/post";
let CommentService = class CommentService {
    commentRepository;
    postRepository;
    userService;
    cacheProvider;
    notificationService;
    reactionRepository;
    constructor(commentRepository, postRepository, userService, cacheProvider, notificationService, reactionRepository) {
        this.commentRepository = commentRepository;
        this.postRepository = postRepository;
        this.userService = userService;
        this.cacheProvider = cacheProvider;
        this.notificationService = notificationService;
        this.reactionRepository = reactionRepository;
    }
    create = async (createCommentDto, userId) => {
        const post = await this.postRepository.findById(createCommentDto.postId);
        if (!post)
            throw errors_2.postNotExist;
        if (post.allowComments === false)
            throw errors_2.commentsNotAllowed;
        // you can't comment on a post whose author you can't see
        // (blocked / private non-friend) — your own posts always pass
        const postAuthorId = this.getPostAuthorId(post);
        if (postAuthorId !== userId) {
            await this.userService.assertCanViewAuthorPosts(userId, postAuthorId);
        }
        // multi-level: the parent may be a top-level comment or a reply (any
        // depth) — it only has to exist and belong to the same post
        let parentAuthorId;
        if (createCommentDto.parentId) {
            const parent = await this.commentRepository.findById(createCommentDto.parentId);
            if (!parent)
                throw errors_2.commentNotExist;
            if (this.getPostId(parent) !== createCommentDto.postId)
                throw errors_2.invalidCommentParent;
            // you can't reply on a blocked user's comment or reply
            parentAuthorId = this.getAuthorId(parent);
            if (parentAuthorId !== userId &&
                (await this.userService.isBlockedEitherDirection(userId, parentAuthorId))) {
                throw errors_1.userBlocked;
            }
        }
        const comment = (await this.commentRepository.create({
            ...createCommentDto,
            userId: userId,
            postId: createCommentDto.postId,
            parentId: createCommentDto.parentId,
        }));
        await this.postRepository.updateCommentsCount(createCommentDto.postId, 1);
        await this.invalidatePostCache();
        const recipientIds = [postAuthorId, ...(parentAuthorId ? [parentAuthorId] : [])]
            .filter((id) => Boolean(id));
        try {
            await this.notificationService.notify({
                senderId: userId,
                recipientIds,
                type: createCommentDto.parentId
                    ? enum_1.NotificationTypeEnum.COMMENT_REPLIED
                    : enum_1.NotificationTypeEnum.POST_COMMENTED,
                targetId: createCommentDto.parentId ?? createCommentDto.postId,
                targetType: createCommentDto.parentId
                    ? enum_1.NotificationTargetTypeEnum.COMMENT
                    : enum_1.NotificationTargetTypeEnum.POST,
            });
        }
        catch (error) {
            console.error("[CommentService] comment notification failed:", error);
        }
        return comment;
    };
    update = async (commentId, userId, updateCommentDto) => {
        const comment = await this.getComment(commentId);
        if (this.getAuthorId(comment) !== userId)
            throw errors_2.notCommentOwner;
        await this.commentRepository.update({ _id: commentId }, { content: updateCommentDto.content });
        return await this.getComment(commentId);
    };
    remove = async (commentId, userId) => {
        const comment = await this.getComment(commentId);
        const postId = this.getPostId(comment);
        const commentAuthorId = this.getAuthorId(comment);
        // Both the comment author and the author of its post may remove it.
        if (commentAuthorId !== userId) {
            const post = await this.postRepository.findById(postId);
            if (!post || this.getPostAuthorId(post) !== userId) {
                throw errors_2.notCommentOwner;
            }
        }
        const { ids: deletedIds, deletedCount } = await this.commentRepository.deleteCascade(commentId);
        await this.reactionRepository.deleteForComments(deletedIds);
        await this.postRepository.updateCommentsCount(postId, -deletedCount);
        await this.invalidatePostCache();
    };
    getSingleComment = async (commentId, requesterId) => {
        const comment = await this.getComment(commentId);
        // Apply the same restrictions as the replies endpoint: comments by a
        // blocked user are not visible, and the parent post must be visible too.
        const commentAuthorId = this.getAuthorId(comment);
        if (commentAuthorId !== requesterId &&
            (await this.userService.isBlockedEitherDirection(requesterId, commentAuthorId))) {
            throw errors_1.userBlocked;
        }
        const post = await this.postRepository.findById(this.getPostId(comment));
        if (!post)
            throw errors_2.postNotExist;
        const postAuthorId = this.getPostAuthorId(post);
        if (postAuthorId !== requesterId) {
            await this.userService.assertCanViewAuthorPosts(requesterId, postAuthorId);
        }
        return comment;
    };
    getComments = async (postId, requesterId, { page, limit }) => {
        const post = await this.postRepository.findById(postId);
        if (!post)
            throw errors_2.postNotExist;
        // a private post's thread is only readable by the author's friends
        const postAuthorId = this.getPostAuthorId(post);
        if (postAuthorId !== requesterId) {
            await this.userService.assertCanViewAuthorPosts(requesterId, postAuthorId);
        }
        const safePage = page > 0 ? page : 1;
        const safeLimit = Math.min(limit > 0 ? limit : 10, 50);
        // comments of users the requester blocked (or is blocked by) are
        // hidden from the thread
        const excludeUserIds = await this.userService.getBlockedEitherDirectionIds(requesterId);
        const result = await this.commentRepository.findTopLevelByPost(postId, safePage, safeLimit, excludeUserIds);
        return { ...result, page: safePage, limit: safeLimit };
    };
    getReplies = async (commentId, requesterId, { page, limit }) => {
        const comment = await this.getComment(commentId);
        // can't view replies under a blocked user's comment/reply
        const parentAuthorId = this.getAuthorId(comment);
        if (parentAuthorId !== requesterId &&
            (await this.userService.isBlockedEitherDirection(requesterId, parentAuthorId))) {
            throw errors_1.userBlocked;
        }
        // the thread's post must be visible to the requester as well
        const post = await this.postRepository.findById(this.getPostId(comment));
        if (!post)
            throw errors_2.postNotExist;
        const postAuthorId = this.getPostAuthorId(post);
        if (postAuthorId !== requesterId) {
            await this.userService.assertCanViewAuthorPosts(requesterId, postAuthorId);
        }
        const safePage = page > 0 ? page : 1;
        const safeLimit = Math.min(limit > 0 ? limit : 10, 50);
        const excludeUserIds = await this.userService.getBlockedEitherDirectionIds(requesterId);
        const result = await this.commentRepository.findReplies(commentId, safePage, safeLimit, excludeUserIds);
        return { ...result, page: safePage, limit: safeLimit };
    };
    async getComment(commentId) {
        const comment = await this.commentRepository.findById(commentId);
        if (!comment)
            throw errors_2.commentNotExist;
        return comment;
    }
    // comment/reply writes change Post.commentsCount → post caches go stale
    async invalidatePostCache() {
        try {
            await this.cacheProvider.delByPrefix(POST_CACHE_PREFIX);
        }
        catch (error) {
            // a failed invalidation must never fail the write itself —
            // worst case the cache serves stale data until the TTL expires
            console.error("[CommentService] post cache invalidation failed:", error);
        }
    }
    // handles both populated docs and raw ObjectIds (same pattern as PostService)
    getAuthorId(comment) {
        const author = comment.userId;
        return (author && "_id" in author ? author._id : author)?.toString();
    }
    // same pattern as PostService.getAuthorId — post.userId is populated
    getPostAuthorId(post) {
        const author = post.userId;
        return (author && "_id" in author ? author._id : author)?.toString();
    }
    getPostId(comment) {
        const postId = comment.postId;
        return (postId && "_id" in postId ? postId._id : postId)?.toString();
    }
};
exports.CommentService = CommentService;
exports.CommentService = CommentService = __decorate([
    (0, tsyringe_1.injectable)(),
    __param(0, (0, tsyringe_1.inject)(tokens_1.TOKENS.CommentRepository)),
    __param(1, (0, tsyringe_1.inject)(tokens_1.TOKENS.PostRepository)),
    __param(2, (0, tsyringe_1.inject)(tokens_1.TOKENS.UserService)),
    __param(3, (0, tsyringe_1.inject)(tokens_1.TOKENS.CacheProvider)),
    __param(4, (0, tsyringe_1.inject)(tokens_1.TOKENS.NotificationService)),
    __param(5, (0, tsyringe_1.inject)(tokens_1.TOKENS.ReactionRepository)),
    __metadata("design:paramtypes", [comment_repository_1.CommentRepository, post_repository_1.PostRepository, user_service_1.UserService, redis_1.RedisCacheProvider, notification_service_1.NotificationService, reaction_repository_1.ReactionRepository])
], CommentService);
