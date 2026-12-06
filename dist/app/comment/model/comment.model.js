"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Comment = void 0;
const mongoose_1 = require("mongoose");
const schema = new mongoose_1.Schema({
    userId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: "User",
        required: true,
    },
    postId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: "Post",
        required: true,
    },
    content: {
        type: String,
        required: true,
        maxlength: 1000,
    },
    parentId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: "Comment",
    },
    reactionsCount: {
        type: Number,
        default: 0,
    },
}, {
    timestamps: true,
});
// covers findTopLevelByPost ({ postId, parentId: null }) and
// findReplies ({ parentId }) + their sorts
schema.index({ postId: 1, parentId: 1, createdAt: 1 });
exports.Comment = (0, mongoose_1.model)("Comment", schema);
