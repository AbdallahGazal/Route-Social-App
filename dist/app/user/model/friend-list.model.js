"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FriendListModel = void 0;
const mongoose_1 = require("mongoose");
const schema = new mongoose_1.Schema({
    userId: { type: mongoose_1.Schema.Types.ObjectId, ref: "User", required: true },
    friendId: { type: mongoose_1.Schema.Types.ObjectId, ref: "User", required: true },
}, {
    timestamps: { createdAt: true, updatedAt: false },
});
exports.FriendListModel = (0, mongoose_1.model)("FriendList", schema);
