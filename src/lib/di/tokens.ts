export const TOKENS = {

  AuthController: Symbol("AuthController"),
  AuthService: Symbol("AuthService"),

  UserController: Symbol("UserController"),
  UserService: Symbol("UserService"),
  UserRepository: Symbol("UserRepository"),

  CommentController: Symbol("CommentController"),
  CommentService: Symbol("CommentService"),
  CommentRepository: Symbol("CommentRepository"),

  PostController: Symbol("PostController"),
  PostService: Symbol("PostService"),
  PostRepository: Symbol("PostRepository"),

  NotificationController: Symbol("NotificationController"),
  NotificationService: Symbol("NotificationService"),
  NotificationRepository: Symbol("NotificationRepository"),

  ReactionController: Symbol("ReactionController"),
  ReactionService: Symbol("ReactionService"),
  ReactionRepository: Symbol("ReactionRepository"),

  FriendRequestRepository: Symbol("FriendRequestRepository"),
  FriendListRepository: Symbol("FriendListRepository"),
  BlockListRepository: Symbol("BlockListRepository"),

  CloudProvider: Symbol("CloudProvider"),
  CacheProvider: Symbol("CacheProvider"),
  NodeMailerProvider: Symbol("NodeMailerProvider"),
  MailjetProvider: Symbol("MailjetProvider"),
  FirebaseProvider: Symbol("FirebaseProvider"),
};
