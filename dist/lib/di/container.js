"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const tsyringe_1 = require("tsyringe");
const user_service_1 = require("../../app/user/service/user.service");
const user_controller_1 = require("../../app/user/controller/user.controller");
const user_repository_1 = require("../../app/user/repository/user.repository");
const post_controller_1 = require("../../app/post/controller/post.controller");
const post_service_1 = require("../../app/post/service/post.service");
const post_repository_1 = require("../../app/post/repository/post.repository");
const comment_controller_1 = require("../../app/comment/controller/comment.controller");
const comment_service_1 = require("../../app/comment/service/comment.service");
const comment_repository_1 = require("../../app/comment/repository/comment.repository");
const tokens_1 = require("./tokens");
const auth_controller_1 = require("../../app/auth/controller/auth.controller");
const auth_service_1 = require("../../app/auth/service/auth.service");
const init_1 = require("../cache/init");
const init_2 = require("../cloud/init");
const init_3 = require("../notification/init");
const friend_request_repository_1 = require("../../app/user/repository/friend-request.repository");
const friend_list_repository_1 = require("../../app/user/repository/friend-list.repository");
const block_list_repository_1 = require("../../app/user/repository/block-list.repository");
// Controllers
tsyringe_1.container.registerSingleton(tokens_1.TOKENS.UserController, user_controller_1.UserController);
tsyringe_1.container.registerSingleton(tokens_1.TOKENS.PostController, post_controller_1.PostController);
tsyringe_1.container.registerSingleton(tokens_1.TOKENS.CommentController, comment_controller_1.CommentController);
tsyringe_1.container.registerSingleton(tokens_1.TOKENS.AuthController, auth_controller_1.AuthController);
// Services
tsyringe_1.container.registerSingleton(tokens_1.TOKENS.UserService, user_service_1.UserService);
tsyringe_1.container.registerSingleton(tokens_1.TOKENS.PostService, post_service_1.PostService);
tsyringe_1.container.registerSingleton(tokens_1.TOKENS.CommentService, comment_service_1.CommentService);
tsyringe_1.container.registerSingleton(tokens_1.TOKENS.AuthService, auth_service_1.AuthService);
// Repositories
tsyringe_1.container.registerSingleton(tokens_1.TOKENS.UserRepository, user_repository_1.UserRepository);
tsyringe_1.container.registerSingleton(tokens_1.TOKENS.PostRepository, post_repository_1.PostRepository);
tsyringe_1.container.registerSingleton(tokens_1.TOKENS.CommentRepository, comment_repository_1.CommentRepository);
tsyringe_1.container.registerSingleton(tokens_1.TOKENS.FriendRequestRepository, friend_request_repository_1.FriendRequestRepository);
tsyringe_1.container.registerSingleton(tokens_1.TOKENS.FriendListRepository, friend_list_repository_1.FriendListRepository);
tsyringe_1.container.registerSingleton(tokens_1.TOKENS.BlockListRepository, block_list_repository_1.BlockListRepository);
// Providers
tsyringe_1.container.registerInstance(tokens_1.TOKENS.CacheProvider, init_1.cacheProvider);
tsyringe_1.container.registerInstance(tokens_1.TOKENS.CloudProvider, init_2.s3CloudProvider);
tsyringe_1.container.registerInstance(tokens_1.TOKENS.NodeMailerProvider, init_3.nodemailerProvider);
tsyringe_1.container.registerInstance(tokens_1.TOKENS.MailjetProvider, init_3.mailjetProvider);
tsyringe_1.container.registerInstance(tokens_1.TOKENS.FirebaseProvider, init_3.firebaseProvider);
exports.default = tsyringe_1.container;
