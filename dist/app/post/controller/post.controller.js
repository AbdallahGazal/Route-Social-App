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
exports.PostController = void 0;
const tsyringe_1 = require("tsyringe");
const tokens_1 = require("../../../lib/di/tokens");
const post_service_1 = require("../service/post.service");
let PostController = class PostController {
    postService;
    constructor(postService) {
        this.postService = postService;
    }
    createPost = async (req, res, next) => {
        try {
            const post = await this.postService.create(req.body, req.user?.id);
            res.status(201).json({
                message: "Post created successfully",
                success: true,
                data: post,
            });
        }
        catch (error) {
            next(error);
        }
    };
    updatePost = async (req, res, next) => {
        try {
            const post = await this.postService.update(req.params.id, req.user?.id, req.body);
            res.status(200).json({
                message: "Post updated successfully",
                success: true,
                data: post,
            });
        }
        catch (error) {
            next(error);
        }
    };
    deletePost = async (req, res, next) => {
        try {
            await this.postService.delete(req.params.id, req.user?.id);
            res.status(200).json({
                message: "Post deleted successfully",
                success: true,
            });
        }
        catch (error) {
            next(error);
        }
    };
    getPost = async (req, res, next) => {
        try {
            const post = await this.postService.getPost(req.params.id, req.user?.id);
            res.status(200).json({
                message: "Post fetched successfully",
                success: true,
                data: post,
            });
        }
        catch (error) {
            next(error);
        }
    };
    getPosts = async (req, res, next) => {
        try {
            const result = await this.postService.getPosts(req.query, req.user?.id);
            res.status(200).json({
                message: "Posts fetched successfully",
                success: true,
                data: result,
            });
        }
        catch (error) {
            next(error);
        }
    };
    getUserPosts = async (req, res, next) => {
        try {
            const result = await this.postService.getUserPosts(req.params.userId, req.user?.id, req.query);
            res.status(200).json({
                message: "User posts fetched successfully",
                success: true,
                data: result,
            });
        }
        catch (error) {
            next(error);
        }
    };
    getMyPosts = async (req, res, next) => {
        try {
            const result = await this.postService.getMyPosts(req.user?.id, req.query);
            res.status(200).json({
                message: "Your posts fetched successfully",
                success: true,
                data: result,
            });
        }
        catch (error) {
            next(error);
        }
    };
    generateAttachmentPresignedUrl = async (req, res, next) => {
        try {
            const { url } = await this.postService.generateAttachmentPresignedUrl(req.params.id, req.user?.id, req.body);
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
};
exports.PostController = PostController;
exports.PostController = PostController = __decorate([
    (0, tsyringe_1.injectable)(),
    __param(0, (0, tsyringe_1.inject)(tokens_1.TOKENS.PostService)),
    __metadata("design:paramtypes", [post_service_1.PostService])
], PostController);
