import { JwtPayload } from "jsonwebtoken";
import { IUser } from "../../app/user/interface";

export interface IUserPayload extends Partial<IUser>, JwtPayload {}
