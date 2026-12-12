"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Reaction = void 0;
const mongoose_1 = require("mongoose");
const enum_1 = require("../enum");
const schema = new mongoose_1.Schema({
    userId: { type: mongoose_1.Schema.Types.ObjectId, ref: "User", required: true },
    refId: { type: mongoose_1.Schema.Types.ObjectId, required: true },
    onModel: { type: String, enum: Object.values(enum_1.ReactionTargetModelEnum), required: true },
    type: { type: String, enum: Object.values(enum_1.ReactionTypeEnum), required: true },
}, { timestamps: true });
schema.index({ userId: 1, refId: 1, onModel: 1 }, { unique: true });
schema.index({ onModel: 1, refId: 1 });
exports.Reaction = (0, mongoose_1.model)("Reaction", schema);
