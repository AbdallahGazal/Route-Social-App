"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.User = void 0;
const mongoose_1 = require("mongoose");
const enum_1 = require("../../auth/enum");
const schema = new mongoose_1.Schema({
    userName: {
        type: String,
        required: true,
        trim: true,
        minlength: 2,
        maxlength: 20,
    },
    email: {
        type: String,
        required: true,
        trim: true,
        minlength: 4,
        toLowercase: true,
    },
    phoneNumber: {
        type: String,
        length: 11,
    },
    password: {
        type: String,
        required: function () {
            return this.provider === enum_1.ProviderEnum.LOCAL;
        },
        trim: true,
    },
    provider: {
        type: Number,
        default: enum_1.ProviderEnum.LOCAL,
        enum: enum_1.ProviderEnum,
    },
    gender: {
        type: Number,
        default: enum_1.GenderEnum.MALE,
        enum: enum_1.GenderEnum,
    },
    isVerified: {
        type: Boolean,
        default: false,
    },
    isDeleted: {
        type: Boolean,
        default: false,
    },
    isPrivateProfile: {
        type: Boolean,
        default: false,
    },
    twoStepVerification: {
        type: Boolean,
        default: false,
    },
    profilePicUrl: String,
    FCMTokens: {
        type: [String],
        default: [],
    },
}, {
    timestamps: true,
});
exports.User = (0, mongoose_1.model)("User", schema);
