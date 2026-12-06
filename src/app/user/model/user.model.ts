import { HydratedDocument, Schema, model } from "mongoose";
import { ProviderEnum, GenderEnum } from "../../auth/enum";
import { IUser } from "../interface";

export type TUserDoc = HydratedDocument<IUser>;

const schema: Schema<IUser> = new Schema(
  {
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
      required: function (this) {
        return this.provider === ProviderEnum.LOCAL;
      },
      trim: true,
    },
    provider: {
      type: Number,
      default: ProviderEnum.LOCAL,
      enum: ProviderEnum,
    },
    gender: {
      type: Number,
      default: GenderEnum.MALE,
      enum: GenderEnum,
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
  },
  {
    timestamps: true,
  },
);

export const User = model("User", schema);
