"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.router = void 0;
const express_1 = require("express");
const route_1 = __importDefault(require("./app/auth/route"));
const route_2 = require("./app/user/route");
const route_3 = require("./app/post/route");
const route_4 = require("./app/comment/route");
const graphql_1 = require("./graphql");
exports.router = (0, express_1.Router)();
exports.router.use("/auth", route_1.default);
exports.router.use("/user", route_2.userRouter);
exports.router.use("/post", route_3.postRouter);
exports.router.use("/comment", route_4.commentRouter);
exports.router.all("/graphql", graphql_1.GQLHandler);
// app.use('/reaction',reactionRouter);
