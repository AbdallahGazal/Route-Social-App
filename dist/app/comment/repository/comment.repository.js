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
exports.CommentRepository = void 0;
const tsyringe_1 = require("tsyringe");
const abstract_repository_1 = require("../../../lib/db/abstract.repository");
const comment_model_1 = require("../model/comment.model");
let CommentRepository = class CommentRepository extends abstract_repository_1.AbstractRepository {
    constructor() {
        super(comment_model_1.Comment);
    }
    async findById(id) {
        return await comment_model_1.Comment.findOne({ _id: id }).populate("userId", "userName profilePicUrl");
    }
    // top-level comments of a post (parentId null/missing), newest first;
    // excludeUserIds hides comments of users the requester can't see
    async findTopLevelByPost(postId, page, limit, excludeUserIds = []) {
        const filter = {
            postId,
            parentId: null,
            ...(excludeUserIds.length > 0
                ? { userId: { $nin: excludeUserIds } }
                : {}),
        };
        const [items, total] = await Promise.all([
            comment_model_1.Comment.find(filter)
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .populate("userId", "userName profilePicUrl"),
            comment_model_1.Comment.countDocuments(filter),
        ]);
        return { items, total };
    }
    // direct children of any comment (works at every nesting depth),
    // oldest first — the FE expands deeper levels with the same endpoint;
    // excludeUserIds hides replies of users the requester can't see
    async findReplies(parentId, page, limit, excludeUserIds = []) {
        const filter = {
            parentId,
            ...(excludeUserIds.length > 0
                ? { userId: { $nin: excludeUserIds } }
                : {}),
        };
        const [items, total] = await Promise.all([
            comment_model_1.Comment.find(filter)
                .sort({ createdAt: 1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .populate("userId", "userName profilePicUrl"),
            comment_model_1.Comment.countDocuments(filter),
        ]);
        return { items, total };
    }
    // hard delete the comment + ALL descendants at any depth (multi-level
    // replies): BFS over parentId, then a single deleteMany
    async deleteCascade(commentId) {
        const descendantIds = [];
        let frontier = [commentId];
        while (frontier.length > 0) {
            const children = await comment_model_1.Comment.find({ parentId: { $in: frontier } })
                .select("_id")
                .lean();
            frontier = children.map((child) => String(child._id));
            descendantIds.push(...frontier);
        }
        const ids = [commentId, ...descendantIds];
        const result = await comment_model_1.Comment.deleteMany({ _id: { $in: ids } });
        return { ids, deletedCount: result.deletedCount ?? 0 };
    }
    async updateReactionsCount(commentId, delta) {
        return comment_model_1.Comment.findByIdAndUpdate(commentId, { $inc: { reactionsCount: delta } }, { new: true });
    }
};
exports.CommentRepository = CommentRepository;
exports.CommentRepository = CommentRepository = __decorate([
    (0, tsyringe_1.injectable)(),
    __metadata("design:paramtypes", [])
], CommentRepository);
