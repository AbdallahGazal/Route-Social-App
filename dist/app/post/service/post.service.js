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
exports.PostService = void 0;
const tsyringe_1 = require("tsyringe");
const tokens_1 = require("../../../lib/di/tokens");
const errors_1 = require("../errors");
const post_repository_1 = require("../repository/post.repository");
const user_service_1 = require("../../user/service/user.service");
const redis_1 = require("../../../pkg/cache/redis");
const s3_cloud_1 = require("../../../pkg/cloud/s3.cloud");
const notification_service_1 = require("../../notification/service/notification.service");
// post read cache keys: GET:/api/post (list) and GET:/api/post/:id (detail)
const POST_CACHE_PREFIX = "GET:/api/post";
let PostService = class PostService {
    postRepository;
    userService;
    cacheProvider;
    cloudProvider;
    notificationService;
    constructor(postRepository, userService, cacheProvider, cloudProvider, notificationService) {
        this.postRepository = postRepository;
        this.userService = userService;
        this.cacheProvider = cacheProvider;
        this.cloudProvider = cloudProvider;
        this.notificationService = notificationService;
    }
    create = async (createPostDto, userId) => {
        const post = (await this.postRepository.create({
            ...createPostDto,
            userId: userId,
        }));
        await this.invalidatePostCache();
        try {
            await this.notificationService.notifyPostToFriends(userId, post._id.toString());
        }
        catch (error) {
            console.error("[PostService] friend-post notification failed:", error);
        }
        return post;
    };
    update = async (postId, userId, updatePostDto) => {
        const post = await this.getPost(postId);
        if (this.getAuthorId(post) !== userId)
            throw errors_1.notPostOwner;
        const updated = (await this.postRepository.update({ _id: postId }, updatePostDto));
        await this.invalidatePostCache();
        return updated;
    };
    delete = async (postId, userId) => {
        const post = await this.getPost(postId);
        if (this.getAuthorId(post) !== userId)
            throw errors_1.notPostOwner;
        await this.postRepository.softDelete(postId);
        await this.invalidatePostCache();
    };
    getPost = async (postId, requesterId) => {
        const post = await this.postRepository.findById(postId);
        if (!post)
            throw errors_1.postNotExist;
        // block/privacy guard — only applies when the requester isn't the author
        // (internal update/delete/presigned calls omit requesterId entirely)
        const authorId = this.getAuthorId(post);
        if (requesterId !== undefined && authorId !== requesterId) {
            await this.userService.assertCanViewAuthorPosts(requesterId, authorId);
        }
        return post;
    };
    getPosts = async ({ page, limit }, requesterId) => {
        const safePage = page > 0 ? page : 1;
        const safeLimit = Math.min(limit > 0 ? limit : 10, 50);
        // blocked (either direction) + private non-friend authors are filtered
        // out of the feed silently; no requester → unfiltered
        const excludeUserIds = requesterId
            ? await this.userService.getInvisibleAuthorIds(requesterId)
            : [];
        const result = await this.postRepository.findMany(safePage, safeLimit, excludeUserIds);
        return { ...result, page: safePage, limit: safeLimit };
    };
    // posts of one specific user (GET /post/user/:userId) — explicit errors:
    // unknown author → 404, blocked → 403, private non-friend → 403
    getUserPosts = async (targetUserId, requesterId, { page, limit }) => {
        const safePage = page > 0 ? page : 1;
        const safeLimit = Math.min(limit > 0 ? limit : 10, 50);
        await this.userService.assertCanViewAuthorPosts(requesterId, targetUserId);
        const result = await this.postRepository.findByAuthor(targetUserId, safePage, safeLimit);
        return { ...result, page: safePage, limit: safeLimit };
    };
    // posts authored by the authenticated user (GET /post/me)
    getMyPosts = async (userId, { page, limit }) => {
        const safePage = page > 0 ? page : 1;
        const safeLimit = Math.min(limit > 0 ? limit : 10, 50);
        const result = await this.postRepository.findByAuthor(userId, safePage, safeLimit);
        return { ...result, page: safePage, limit: safeLimit };
    };
    // post-first attachment flow: FE PUTs the file to S3 with this URL, then the
    // lambda pushes the final URL into the post's attachments array
    generateAttachmentPresignedUrl = async (postId, userId, { fileName, contentType }) => {
        const post = await this.getPost(postId);
        if (this.getAuthorId(post) !== userId)
            throw errors_1.notPostOwner;
        const url = await this.cloudProvider.generatePresignedUrl({ mimetype: contentType, originalname: fileName }, `posts/${postId}`);
        return { url };
    };
    // reads must not serve stale data after writes; the comment module
    // invalidates the same prefix when commentsCount changes
    async invalidatePostCache() {
        try {
            await this.cacheProvider.delByPrefix(POST_CACHE_PREFIX);
        }
        catch (error) {
            // a failed invalidation must never fail the write itself —
            // worst case the cache serves stale data until the TTL expires
            console.error("[PostService] post cache invalidation failed:", error);
        }
    }
    getAuthorId(post) {
        const author = post.userId;
        return (author && "_id" in author ? author._id : author)?.toString();
    }
};
exports.PostService = PostService;
exports.PostService = PostService = __decorate([
    (0, tsyringe_1.injectable)(),
    __param(0, (0, tsyringe_1.inject)(tokens_1.TOKENS.PostRepository)),
    __param(1, (0, tsyringe_1.inject)(tokens_1.TOKENS.UserService)),
    __param(2, (0, tsyringe_1.inject)(tokens_1.TOKENS.CacheProvider)),
    __param(3, (0, tsyringe_1.inject)(tokens_1.TOKENS.CloudProvider)),
    __param(4, (0, tsyringe_1.inject)(tokens_1.TOKENS.NotificationService)),
    __metadata("design:paramtypes", [post_repository_1.PostRepository, user_service_1.UserService, redis_1.RedisCacheProvider, s3_cloud_1.S3CloudProvider, notification_service_1.NotificationService])
], PostService);
