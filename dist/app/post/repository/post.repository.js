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
exports.PostRepository = void 0;
const tsyringe_1 = require("tsyringe");
const abstract_repository_1 = require("../../../lib/db/abstract.repository");
const post_model_1 = require("../model/post.model");
let PostRepository = class PostRepository extends abstract_repository_1.AbstractRepository {
    constructor() {
        super(post_model_1.Post);
    }
    async findById(id) {
        return await post_model_1.Post.findOne({ _id: id, isDeleted: { $ne: true } }).populate("userId", "userName profilePicUrl");
    }
    async findMany(page, limit, excludeUserIds = []) {
        // hide authors the requester can't see (blocked / private non-friend)
        const filter = {
            isDeleted: { $ne: true },
            ...(excludeUserIds.length > 0
                ? { userId: { $nin: excludeUserIds } }
                : {}),
        };
        const [items, total] = await Promise.all([
            post_model_1.Post.find(filter)
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .populate("userId", "userName profilePicUrl"),
            post_model_1.Post.countDocuments(filter),
        ]);
        return { items, total };
    }
    // posts of one author — the caller (service) has already enforced
    // block/privacy visibility on the author before calling this
    async findByAuthor(userId, page, limit) {
        const filter = { userId, isDeleted: { $ne: true } };
        const [items, total] = await Promise.all([
            post_model_1.Post.find(filter)
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .populate("userId", "userName profilePicUrl"),
            post_model_1.Post.countDocuments(filter),
        ]);
        return { items, total };
    }
    async softDelete(id) {
        return await post_model_1.Post.findOneAndUpdate({ _id: id }, { isDeleted: true }, { new: true });
    }
    // used by the comment module to keep Post.commentsCount in sync
    async updateCommentsCount(postId, delta) {
        return await post_model_1.Post.findByIdAndUpdate(postId, { $inc: { commentsCount: delta } }, { new: true });
    }
    async updateReactionsCount(postId, delta) {
        return post_model_1.Post.findByIdAndUpdate(postId, { $inc: { reactionsCount: delta } }, { new: true });
    }
};
exports.PostRepository = PostRepository;
exports.PostRepository = PostRepository = __decorate([
    (0, tsyringe_1.injectable)(),
    __metadata("design:paramtypes", [])
], PostRepository);
