import { container } from "tsyringe";
import { UserService } from "../../app/user/service/user.service";
import { UserController } from "../../app/user/controller/user.controller";
import { UserRepository } from "../../app/user/repository/user.repository";
import { PostController } from "../../app/post/controller/post.controller";
import { PostService } from "../../app/post/service/post.service";
import { PostRepository } from "../../app/post/repository/post.repository";
import { CommentController } from "../../app/comment/controller/comment.controller";
import { CommentService } from "../../app/comment/service/comment.service";
import { CommentRepository } from "../../app/comment/repository/comment.repository";
import { TOKENS } from "./tokens";
import { AuthController } from "../../app/auth/controller/auth.controller";
import { AuthService } from "../../app/auth/service/auth.service";
import { cacheProvider } from "../cache/init";
import { s3CloudProvider } from "../cloud/init";
import { firebaseProvider, mailjetProvider, nodemailerProvider } from "../notification/init";
import { RedisCacheProvider } from "../../pkg/cache/redis";
import { S3CloudProvider } from "../../pkg/cloud/s3.cloud";
import { NodemailerProvider } from "../../pkg/notification/nodemailer";
import { MailjetProvider } from "../../pkg/notification/mailjet";
import { FirebaseProvider } from "../../pkg/notification/firebase";
import { FriendRequestRepository } from "../../app/user/repository/friend-request.repository";
import { FriendListRepository } from "../../app/user/repository/friend-list.repository";
import { BlockListRepository } from "../../app/user/repository/block-list.repository";

// Controllers
container.registerSingleton<UserController>(TOKENS.UserController, UserController);
container.registerSingleton<PostController>(TOKENS.PostController, PostController);
container.registerSingleton<CommentController>(TOKENS.CommentController, CommentController);
container.registerSingleton<AuthController>(TOKENS.AuthController, AuthController);

// Services

container.registerSingleton<UserService>(TOKENS.UserService, UserService);
container.registerSingleton<PostService>(TOKENS.PostService, PostService);
container.registerSingleton<CommentService>(TOKENS.CommentService, CommentService);
container.registerSingleton<AuthService>(TOKENS.AuthService, AuthService);

// Repositories

container.registerSingleton<UserRepository>(TOKENS.UserRepository, UserRepository);
container.registerSingleton<PostRepository>(TOKENS.PostRepository, PostRepository);
container.registerSingleton<CommentRepository>(TOKENS.CommentRepository, CommentRepository);
container.registerSingleton<FriendRequestRepository>(TOKENS.FriendRequestRepository, FriendRequestRepository);
container.registerSingleton<FriendListRepository>(TOKENS.FriendListRepository, FriendListRepository);
container.registerSingleton<BlockListRepository>(TOKENS.BlockListRepository, BlockListRepository);

// Providers

container.registerInstance<RedisCacheProvider>(TOKENS.CacheProvider, cacheProvider);
container.registerInstance<S3CloudProvider>(TOKENS.CloudProvider, s3CloudProvider);
container.registerInstance<NodemailerProvider>(TOKENS.NodeMailerProvider, nodemailerProvider);
container.registerInstance<MailjetProvider>(TOKENS.MailjetProvider, mailjetProvider);
container.registerInstance<FirebaseProvider>(TOKENS.FirebaseProvider, firebaseProvider);

export default container;
