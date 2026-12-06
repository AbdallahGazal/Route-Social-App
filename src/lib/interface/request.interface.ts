import { JwtPayload } from "jsonwebtoken";
import { IUser } from "../../app/user/interface";

declare module "express-serve-static-core" {
  export interface Request {
    user?: Partial<IUser> & JwtPayload;
  }
}
