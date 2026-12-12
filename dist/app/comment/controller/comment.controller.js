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
exports.CommentController = void 0;
const tsyringe_1 = require("tsyringe");
const tokens_1 = require("../../../lib/di/tokens");
const comment_service_1 = require("../service/comment.service");
let CommentController = class CommentController {
    commentService;
    constructor(commentService) {
        this.commentService = commentService;
    }
    createComment = async (req, res, next) => {
        try {
            const comment = await this.commentService.create(req.body, req.user?.id);
            res.status(201).json({
                message: "Comment created successfully",
                success: true,
                data: comment,
            });
        }
        catch (error) {
            next(error);
        }
    };
    updateComment = async (req, res, next) => {
        try {
            const comment = await this.commentService.update(req.params.id, req.user?.id, req.body);
            res.status(200).json({
                message: "Comment updated successfully",
                success: true,
                data: comment,
            });
        }
        catch (error) {
            next(error);
        }
    };
    deleteComment = async (req, res, next) => {
        try {
            await this.commentService.remove(req.params.id, req.user?.id);
            res.status(200).json({
                message: "Comment deleted successfully",
                success: true,
            });
        }
        catch (error) {
            next(error);
        }
    };
    getComments = async (req, res, next) => {
        try {
            const result = await this.commentService.getComments(req.params.postId, req.user?.id, req.query);
            res.status(200).json({
                message: "Comments fetched successfully",
                success: true,
                data: result,
            });
        }
        catch (error) {
            next(error);
        }
    };
    getReplies = async (req, res, next) => {
        try {
            const result = await this.commentService.getReplies(req.params.id, req.user?.id, req.query);
            res.status(200).json({
                message: "Replies fetched successfully",
                success: true,
                data: result,
            });
        }
        catch (error) {
            next(error);
        }
    };
    getComment = async (req, res, next) => {
        try {
            const comment = await this.commentService.getSingleComment(req.params.id, req.user?.id);
            res.status(200).json({
                message: "Comment fetched successfully",
                success: true,
                data: comment,
            });
        }
        catch (error) {
            next(error);
        }
    };
};
exports.CommentController = CommentController;
exports.CommentController = CommentController = __decorate([
    (0, tsyringe_1.injectable)(),
    __param(0, (0, tsyringe_1.inject)(tokens_1.TOKENS.CommentService)),
    __metadata("design:paramtypes", [comment_service_1.CommentService])
], CommentController);
