import { GenderEnum } from "../../auth/enum/gender.enum";
import { ProviderEnum } from "../../auth/enum/provider.enum";

export interface IUser {
  userName: string;
  email: string;
  password?: string;
  provider?: ProviderEnum;
  gender?: GenderEnum;
  phoneNumber?: string;
  isVerified?: boolean;
  isDeleted?: boolean;
  isPrivateProfile?: boolean;
  twoStepVerification?: boolean;
  profilePicUrl?: string;
  FCMTokens?: string[];
}
