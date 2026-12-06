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
exports.FriendListRepository = void 0;
const mongoose_1 = require("mongoose");
const tsyringe_1 = require("tsyringe");
const abstract_repository_1 = require("../../../lib/db/abstract.repository");
const friend_list_model_1 = require("../model/friend-list.model");
let FriendListRepository = class FriendListRepository extends abstract_repository_1.AbstractRepository {
    constructor() {
        super(friend_list_model_1.FriendListModel);
    }
    // friends of the given friends (excluding `excludeIds`: self, existing
    // friends, blocked users, pending requests), ranked by mutual-friend count
    async findFriendsOfFriends(friendIds, excludeIds, limit) {
        if (friendIds.length === 0)
            return [];
        // aggregation pipelines don't cast — build the ObjectIds explicitly
        const friendObjectIds = friendIds.map((id) => new mongoose_1.Types.ObjectId(id));
        const excludeObjectIds = excludeIds.map((id) => new mongoose_1.Types.ObjectId(id));
        return (await friend_list_model_1.FriendListModel.aggregate([
            {
                $match: {
                    userId: { $in: friendObjectIds },
                    friendId: { $nin: excludeObjectIds },
                },
            },
            {
                $group: {
                    _id: "$friendId",
                    mutualFriends: { $sum: 1 },
                },
            },
            { $sort: { mutualFriends: -1 } },
            { $limit: limit },
        ]));
    }
};
exports.FriendListRepository = FriendListRepository;
exports.FriendListRepository = FriendListRepository = __decorate([
    (0, tsyringe_1.injectable)(),
    __metadata("design:paramtypes", [])
], FriendListRepository);
