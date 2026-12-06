"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UpdatePostSchema = void 0;
const create_post_dto_1 = require("./create-post.dto");
exports.UpdatePostSchema = create_post_dto_1.CreatePostSchema.partial();
