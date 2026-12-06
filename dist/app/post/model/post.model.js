"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Post = void 0;
const mongoose_1 = require("mongoose");
const schema = new mongoose_1.Schema({
    content: {
        type: String,
        required: true,
        trim: true,
        minlength: 1,
        maxlength: 200,
    },
    userId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: "User",
        required: true,
    },
    attachments: {
        type: [String],
        default: [],
    },
    commentsCount: {
        type: Number,
        default: 0,
    },
    reactionsCount: {
        type: Number,
        default: 0,
    },
    allowComments: {
        type: Boolean,
        default: true,
    },
    isDeleted: {
        type: Boolean,
        default: false,
    },
}, {
    timestamps: true,
});
schema.index({ userId: 1, createdAt: -1 });
schema.index({ isDeleted: 1, createdAt: -1 });
exports.Post = (0, mongoose_1.model)("Post", schema);
