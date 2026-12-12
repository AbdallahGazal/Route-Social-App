import { AppError } from "../../../lib/error/error";
import {
  userAlreadyExist,
  userAlreadyVerified,
  userNotExist,
  userNotVerified,
} from "../../user/errors";
import { UserRepository } from "../../user/repository/user.repository";
import { RegisterDto, LoginDto, SendOtpDto, VerifyAccountDto } from "../dto";
import { generateOTP } from "../../../lib/utils/otp";
import {
  comparePassword,
  generateAccessToken,
  generateRefreshToken,
  hashPassword,
} from "../utils";
import { toSeconds } from "../../../pkg/utils/time";
import { INotificationProvider } from "../../../pkg/notification/notification.interface";
import { IUser } from "../../user/interface";
import {
  invalidCode,
  invalidGoogleToken,
  invalidPassword,
  otpExpired,
} from "../errors";
import { TUserDoc } from "../../user/model/user.model";
import { ResetPasswordDto } from "../dto/reset-password.dto";
import { verifyGoogleToken } from "../../../lib/utils/google-auth";
import { ProviderEnum } from "../enum";
import jwt from "jsonwebtoken";
import { env } from "../../../lib/config/env";
import { IUserPayload } from "../../../lib/interface/userPayload.interface";
import { inject, injectable } from "tsyringe";
import { TOKENS } from "../../../lib/di/tokens";
import { RedisCacheProvider } from "../../../pkg/cache/redis";
import { FirebaseProvider } from "../../../pkg/notification/firebase";

@injectable()
export class AuthService {
  private twoStepVerificationKey = "2-step-verification:";
  private sendOtpKey = "otp:";

  // private readonly mailProvider: INotificationProvider; // !TODO

  constructor(
    @inject(TOKENS.UserRepository)
    private readonly userRepository: UserRepository,
    @inject(TOKENS.MailjetProvider)
    private readonly mailProvider: INotificationProvider,
    @inject(TOKENS.CacheProvider)
    private readonly cacheProvider: RedisCacheProvider,
    @inject(TOKENS.FirebaseProvider)
    private readonly firebaseProvider: FirebaseProvider,
  ) {}

  // contract register >> registerDTO
  register = async (registerDto: RegisterDto): Promise<IUser> => {
    // const x = 10;
    // x = 12;//  throw Error('Assignment to constant variable');
    // 1. check user existence
    const userExist = await this.userRepository.findByEmail(registerDto.email);
    // 2. if yes, throw an error.
    if (userExist) throw userAlreadyExist;
    // 3. prepare data [hash-password]
    registerDto.password = await hashPassword(registerDto.password);
    // 4. save user into DB -> isVerified: false
    const createdUser = await this.userRepository.create(registerDto); // role: doctor
    // 5.generate and save otp into DB
    const code = generateOTP();

    // logger.info(code);
    // await otpRepository.createOTP({
    //   code: code,
    //   email: userData.email,
    //   expiresAt: new Date(Date.now() + toMs(5, 'minutes')),
    // });
    await this.cacheProvider.set(
      `${this.sendOtpKey}${createdUser._id.toString()}`,
      code,
      toSeconds(3, "minutes"),
    );
    // 6. send email verification OTP
    await this.mailProvider.send(
      registerDto.email,
      "verification code",
      `<h1>Your verification code is ${code} </h1>`,
    );
    return createdUser;
  };

  verifyAccount = async (
    verifyAccountDto: VerifyAccountDto,
  ): Promise<IUser> => {
    // 1. check user existence
    const user: TUserDoc | null = await this.userRepository.findByEmail(
      verifyAccountDto.email,
    ); // {} | null
    // 1.1 if you don't exist >> error "User not exist."
    if (!user) throw userNotExist;
    // 1.2 if isVerified = true >> error "You already verified"
    if (user["isVerified"] === true) throw userAlreadyVerified;
    // 2. check otp validation
    // const otp = await otpRepository.getOtpByEmail(email);// {code,email} | null
    const cacheCode = await this.cacheProvider.get(
      `${this.sendOtpKey}${user._id.toString()}`,
    );
    // 2.1 not exist into DB >> error >> "otp expired" >> resend otp
    if (!cacheCode) throw otpExpired;
    // 2.2 otp stored into DB >> code not equal code stored >> error >> 'Invalid otp'
    if (cacheCode !== verifyAccountDto.code) throw invalidCode;
    // 3. Switch your isVerified to true [update user]
    const updatedUser: TUserDoc = (await this.userRepository.update(
      { email: verifyAccountDto.email },
      {
        isVerified: true,
      },
      { returnDocument: "after" },
    )) as TUserDoc;
    // 4. delete otp from DB
    // await otpRepository.deleteOTPsByEmail(email);
    await this.cacheProvider.del(`${this.sendOtpKey}${user._id.toString()}`);

    return updatedUser;
  };

  // to enable 2 step verification
  enable2StepVerification = async (email: string) => {
    const code = generateOTP();
    await this.cacheProvider.set(
      `${this.twoStepVerificationKey}${email}`,
      code,
      toSeconds(3, "minutes"),
    );
    await this.mailProvider.send(
      email,
      "2 step verification code",
      `your 2 step verification code is ${code}`,
    );
  };

  verifyCodeActiveTwoStepVerification = async (email: string, code: string) => {
    // 1. check user existence
    const user = await this.userRepository.findOne({ email }); // {} | null
    // 1.1 if you don't exist >> error "User not exist."
    if (!user) throw userNotExist;
    console.log(`${this.twoStepVerificationKey}${email}`);

    // 2. check otp validation
    // const otp = await otpRepository.getOtpByEmail(email);// {code,email} | null
    const cacheCode = await this.cacheProvider.get(
      `${this.twoStepVerificationKey}${email}`,
    );
    console.log(cacheCode);

    // 2.1 not exist into DB >> error >> "otp expired" >> resend otp
    if (!cacheCode) throw otpExpired;
    // 2.2 otp stored into DB >> code not equal code stored >> error >> 'Invalid otp'
    if (cacheCode !== code) throw invalidCode;

    // 3. generate access Token
    await this.userRepository.update(
      { email },
      {
        twoStepVerification: true,
      },
    );
    // 4. delete otp from DB
    // await otpRepository.deleteOTPsByEmail(email);
    await this.cacheProvider.del(`${this.twoStepVerificationKey}${email}`);
  };

  login = async (loginDto: LoginDto) => {
    const loginAttemptKey = `${loginDto.email}:login`;
    const cachedAttempt = await this.cacheProvider.get(loginAttemptKey);
    const attempts = Number(cachedAttempt ?? 0);
    if (attempts >= 5) throw new AppError("you reached the maximum login attempts", 429);

    const recordFailedAttempt = async () => {
      const ttlRemaining = await this.cacheProvider.ttl(loginAttemptKey);
      const ttl = ttlRemaining > 0 ? ttlRemaining : toSeconds(3, "minutes");
      await this.cacheProvider.set(loginAttemptKey, String(attempts + 1), ttl);
    };
    // 1. check user existence
    const user: TUserDoc | null = await this.userRepository.findByEmail(
      loginDto.email,
    ); // {} | null

    // 1.1 not exist
    if (!user) {
      await recordFailedAttempt();
      throw userNotExist;
    }
    // 1.2 not verified
    if (user["isVerified"] === false) throw userNotVerified;
    // 2. compare password
    const match = await comparePassword(loginDto.password, user["password"]!);
    if (!match) {
      await recordFailedAttempt();
      throw invalidPassword;
    }

    // Reset the consecutive-failure counter after valid credentials.
    await this.cacheProvider.del(loginAttemptKey);

    if (user.twoStepVerification == true) {
      const code = generateOTP();
      await this.cacheProvider.set(
        `${this.twoStepVerificationKey}${loginDto.email}`,
        code,
        toSeconds(1, "minutes"),
      );
      await this.mailProvider.send(
        loginDto.email,
        "2 step verification code",
        `<h3>your code is ${code}</h3>`,
      );
      return;
    }
    // save fcm token to user
    if (loginDto.fcmToken)
      await this.userRepository.update(
        { _id: user._id },
        { $addToSet: { FCMTokens: loginDto.fcmToken } },
      );

    // 3. generate access Token
    const accessToken = generateAccessToken({
      id: user._id,
      name: user.userName,
    });
    const refreshToken = generateRefreshToken({
      id: user._id,
      name: user.userName,
    });

    try {
    if (loginDto.fcmToken)
      await this.firebaseProvider.send(
        loginDto.fcmToken,
        "Login Successful",
        "Welcome back to our app! You have successfully logged in.",
      );
    } catch (error) {
      console.error("Error sending FCM notification:", error);
    }

    return {
      accessToken,
      refreshToken,
    };
  };

  verifyCodeTwoStepVerification = async (email: string, code: string) => {
    // 1. check user existence
    const user = await this.userRepository.findByEmail(email); // {} | null
    // 1.1 if you don't exist >> error "User not exist."
    if (!user) throw userNotExist;
    // 2. check otp validation
    // const otp = await otpRepository.getOtpByEmail(email);// {code,email} | null

    const cacheCode = await this.cacheProvider.get(
      `${this.twoStepVerificationKey}${email}`,
    );

    // 2.1 not exist into DB >> error >> "otp expired" >> resend otp
    if (!cacheCode) throw otpExpired;
    // 2.2 otp stored into DB >> code not equal code stored >> error >> 'Invalid otp'
    if (cacheCode !== code) throw invalidCode;

    // 3. generate access Token
    const accessToken = generateAccessToken({
      id: user._id,
      name: user.userName,
    });
    const refreshToken = generateRefreshToken({
      id: user._id,
      name: user.userName,
    });
    // 4. delete otp from DB
    // await otpRepository.deleteOTPsByEmail(email);
    await this.cacheProvider.del(`${this.twoStepVerificationKey}${email}`);

    return { accessToken, refreshToken };
  };

  sendOtp = async (sendOtpDto: SendOtpDto) => {
    // 1. check user existence
    const user = await this.userRepository.findByEmail(sendOtpDto.email); // {} | null
    if (!user) throw userNotExist;
    // 2. delete all old OTPs
    // await otpRepository.deleteOTPsByEmail(email);
    // 3. generate OTP and save it into DB
    const code = generateOTP();
    // await otpRepository.createOTP({
    //   code: code,
    //   email: email,
    //   expiresAt: Date.now() + toMs(3, 'minutes')
    // });
    await this.cacheProvider.set(
      `${this.sendOtpKey}${user._id.toString()}`,
      code,
      toSeconds(3, "minutes"),
    );
    // 4. send otp email
    await this.mailProvider.send(
      sendOtpDto.email,
      "new otp",
      `<p>your new otp is ${code}</p>`,
    );
  };

  resetPassword = async (resetPasswordDto: ResetPasswordDto) => {
    // get user data.
    const user = await this.userRepository.findByEmail(resetPasswordDto.email);
    // 1. verify otp code
    // const otp = await otpRepository.getOtpByEmail(email);// {} | null
    if (!user) throw userNotExist;
    const otp = await this.cacheProvider.get(
      `${this.sendOtpKey}${user._id.toString()}`,
    );
    if (!otp) throw otpExpired;
    if (otp !== resetPasswordDto.code) throw invalidCode;
    // 2. hashPassword
    const hashedPassword = await hashPassword(resetPasswordDto.newPassword);
    // 3. update user password
    await this.userRepository.update(
      { email: resetPasswordDto.email },
      {
        password: hashedPassword,
      },
    );
    // 4. delete otp
    // await otpRepository.deleteOTPsByEmail(email);
    await this.cacheProvider.del(`${this.sendOtpKey}${user._id.toString()}`);
  };

  loginWithCGoogle = async (idToken: string) => {
    // 1. verify idToken >> eofnasijdbgnuvseijdfbcgvhsiejfdbjebsfduhcgijbsehfijdcbgiseodbc
    const payload = await verifyGoogleToken(idToken);
    // 2. check user exists
    if (!payload) throw invalidGoogleToken;
    const user = await this.userRepository.findByEmail(payload.email as string);
    // 3. if exists >> generate token
    if (user) {
      return generateAccessToken({
        id: user._id,
        email: user.email,
      });
    }
    // 4. if not exist create user >> generate Token
    const createdUser = await this.userRepository.create({
      // _id: payload.id,
      userName: payload.name as string,
      email: payload.email as string,
      provider: ProviderEnum.GOOGLE,
      isVerified: true,
    }); // 30%
    return generateAccessToken({
      id: createdUser._id,
      email: createdUser.email,
    });
  };

  /**
   *
   * @param {*} token   -> refreshToken
   * @returns
   */
  refreshTokenFn = async (token: string) => {
    // a missing/invalid refresh token is the client's problem, not a server
    // error — previously jwt.verify threw non-operationally → 500
    if (!token) throw new AppError("invalid refresh token", 401, true);
    let payload: IUserPayload;
    try {
      payload = jwt.verify(token, env.jwt.refreshSecret, {
        algorithms: ["HS256"],
      }) as IUserPayload;
    } catch {
      throw new AppError("invalid refresh token", 401, true);
    }
    if (typeof payload.id !== "string" || !payload.id || typeof payload.name !== "string" || !payload.name) {
      throw new AppError("invalid refresh token", 401, true);
    }
    // re-sign from the claims the tokens actually carry ({ id, name }) — the
    // old sub/userName mapping produced tokens with no `id`, breaking every
    // req.user.id-dependent write route
    const accessToken = generateAccessToken({
      id: payload.id,
      name: payload.name,
    });
    // genreate refresh token
    const refreshToken = generateRefreshToken({
      id: payload.id,
      name: payload.name,
    });
    return {
      accessToken,
      refreshToken,
    };
  };
}
