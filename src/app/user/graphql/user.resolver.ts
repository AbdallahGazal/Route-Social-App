import container from "../../../lib/di/container";
import { TOKENS } from "../../../lib/di/tokens";
import { UserService } from "../service/user.service";
const userService = container.resolve<UserService>(TOKENS.UserService);

export const userResolver = async function (parent: any, args: { id: string }) {
  const userId = args.id;
  return await userService.getUserById(userId);
};
