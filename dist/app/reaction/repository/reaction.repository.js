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
exports.ReactionRepository = void 0;
const tsyringe_1 = require("tsyringe");
const mongoose_1 = require("mongoose");
const abstract_repository_1 = require("../../../lib/db/abstract.repository");
const reaction_model_1 = require("../model/reaction.model");
const enum_1 = require("../enum");
let ReactionRepository = class ReactionRepository extends abstract_repository_1.AbstractRepository {
    constructor() { super(reaction_model_1.Reaction); }
    findForUser(userId, refId, onModel) {
        return reaction_model_1.Reaction.findOne({ userId, refId, onModel });
    }
    async createOrGet(data) {
        try {
            const reaction = await reaction_model_1.Reaction.create(data);
            return { reaction, created: true };
        }
        catch (error) {
            if (error?.code !== 11000)
                throw error;
            const reaction = await reaction_model_1.Reaction.findOne({ userId: data.userId, refId: data.refId, onModel: data.onModel });
            if (!reaction)
                throw error;
            return { reaction, created: false };
        }
    }
    async updateType(id, type) {
        return reaction_model_1.Reaction.findByIdAndUpdate(id, { $set: { type } }, { new: true });
    }
    async removeForUser(userId, refId, onModel) {
        const result = await reaction_model_1.Reaction.deleteOne({ userId, refId, onModel });
        return result.deletedCount > 0;
    }
    async counts(refId, onModel) {
        const rows = await reaction_model_1.Reaction.aggregate([
            { $match: { refId: new mongoose_1.Types.ObjectId(refId), onModel } },
            { $group: { _id: "$type", count: { $sum: 1 } } },
        ]);
        const result = Object.fromEntries(Object.values(enum_1.ReactionTypeEnum).map((type) => [type, 0]));
        for (const row of rows)
            result[row._id] = row.count;
        return result;
    }
    deleteForComments(ids) {
        return reaction_model_1.Reaction.deleteMany({ onModel: enum_1.ReactionTargetModelEnum.COMMENT, refId: { $in: ids } });
    }
};
exports.ReactionRepository = ReactionRepository;
exports.ReactionRepository = ReactionRepository = __decorate([
    (0, tsyringe_1.injectable)(),
    __metadata("design:paramtypes", [])
], ReactionRepository);
