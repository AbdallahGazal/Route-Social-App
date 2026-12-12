// resolver function takes 3 positional arguments: parent, args, context
// parent is the result of the previous resolver in the resolver chain (for nested resolvers)
// args combine {body, query, params} data are passed in args

import container from "../../../lib/di/container";
import { TOKENS } from "../../../lib/di/tokens";
import { CreatePostDto } from "../dto";
import { PostService } from "../service/post.service";

// context >> metadata - headers
const postService = container.resolve<PostService>(TOKENS.PostService);

export async function addPostResolver(_parent: any, args: CreatePostDto, context: any) {
  // implement
  // call the postService.addPost method with the args and context
  const post = await postService.create(args, "123456123456123456123456");
  return post;
}
