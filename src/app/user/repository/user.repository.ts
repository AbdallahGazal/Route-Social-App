import { IUser } from "../interface";
import { TUserDoc, User } from "../model/user.model";
import { AbstractRepository } from "../../../lib/db/abstract.repository";
import { injectable } from "tsyringe";

@injectable() 
export class UserRepository extends AbstractRepository<IUser> {
  constructor() {
    super(User);
  }

  async findByEmail(email: string): Promise<TUserDoc | null> {
    return await User.findOne({ email });
  }

  async findByUserName(userName: string): Promise<TUserDoc | null> {
    return await User.findOne({ userName });
  }
}
