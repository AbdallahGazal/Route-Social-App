import { Types } from "mongoose";

export interface IPost {
  content: string;
  userId: Types.ObjectId;
  attachments?: string[];
  commentsCount?: number;
  reactionsCount?: number;
  allowComments?: boolean;
  isDeleted?: boolean;
}
