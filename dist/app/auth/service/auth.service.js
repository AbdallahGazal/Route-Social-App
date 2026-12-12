"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthService = void 0;
const error_1 = require("../../../lib/error/error");
const errors_1 = require("../../user/errors");
const user_repository_1 = require("../../user/repository/user.repository");
const otp_1 = require("../../../lib/utils/otp");
const utils_1 = require("../utils");
const time_1 = require("../../../pkg/utils/time");
const errors_2 = require("../errors");
const google_auth_1 = require("../../../lib/utils/google-auth");
const enum_1 = require("../enum");
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const env_1 = require("../../../lib/config/env");
const tsyringe_1 = require("tsyringe");
const tokens_1 = require("../../../lib/di/tokens");
const redis_1 = require("../../../pkg/cache/redis");
const firebase_1 = require("../../../pkg/notification/firebase");
let AuthService = class AuthService {
    userRepository;
    mailProvider;
    cacheProvider;
    firebaseProvider;
    twoStepVerificationKey = "2-step-verification:";
    sendOtpKey = "otp:";
    // private readonly mailProvider: INotificationProvider; // !TODO
    constructor(userRepository, mailProvider, cacheProvider, firebaseProvider) {
        this.userRepository = userRepository;
        this.mailProvider = mailProvider;
        this.cacheProvider = cacheProvider;
        this.firebaseProvider = firebaseProvider;
    }
    // contract register >> registerDTO
    register = async (registerDto) => {
        // const x = 10;
        // x = 12;//  throw Error('Assignment to constant variable');
        // 1. check user existence
        const userExist = await this.userRepository.findByEmail(registerDto.email);
        // 2. if yes, throw an error.
        if (userExist)
            throw errors_1.userAlreadyExist;
        // 3. prepare data [hash-password]
        registerDto.password = await (0, utils_1.hashPassword)(registerDto.password);
        // 4. save user into DB -> isVerified: false
        const createdUser = await this.userRepository.create(registerDto); // role: doctor
        // 5.generate and save otp into DB
        const code = (0, otp_1.generateOTP)();
        // logger.info(code);
        // await otpRepository.createOTP({
        //   code: code,
        //   email: userData.email,
        //   expiresAt: new Date(Date.now() + toMs(5, 'minutes')),
        // });
        await this.cacheProvider.set(`${this.sendOtpKey}${createdUser._id.toString()}`, code, (0, time_1.toSeconds)(3, "minutes"));
        // 6. send email verification OTP
        await this.mailProvider.send(registerDto.email, "verification code", `<h1>Your verification code is ${code} </h1>`);
        return createdUser;
    };
    verifyAccount = async (verifyAccountDto) => {
        // 1. check user existence
        const user = await this.userRepository.findByEmail(verifyAccountDto.email); // {} | null
        // 1.1 if you don't exist >> error "User not exist."
        if (!user)
            throw errors_1.userNotExist;
        // 1.2 if isVerified = true >> error "You already verified"
        if (user["isVerified"] === true)
            throw errors_1.userAlreadyVerified;
        // 2. check otp validation
        // const otp = await otpRepository.getOtpByEmail(email);// {code,email} | null
        const cacheCode = await this.cacheProvider.get(`${this.sendOtpKey}${user._id.toString()}`);
        // 2.1 not exist into DB >> error >> "otp expired" >> resend otp
        if (!cacheCode)
            throw errors_2.otpExpired;
        // 2.2 otp stored into DB >> code not equal code stored >> error >> 'Invalid otp'
        if (cacheCode !== verifyAccountDto.code)
            throw errors_2.invalidCode;
        // 3. Switch your isVerified to true [update user]
        const updatedUser = (await this.userRepository.update({ email: verifyAccountDto.email }, {
            isVerified: true,
        }, { returnDocument: "after" }));
        // 4. delete otp from DB
        // await otpRepository.deleteOTPsByEmail(email);
        await this.cacheProvider.del(`${this.sendOtpKey}${user._id.toString()}`);
        return updatedUser;
    };
    // to enable 2 step verification
    enable2StepVerification = async (email) => {
        const code = (0, otp_1.generateOTP)();
        await this.cacheProvider.set(`${this.twoStepVerificationKey}${email}`, code, (0, time_1.toSeconds)(3, "minutes"));
        await this.mailProvider.send(email, "2 step verification code", `your 2 step verification code is ${code}`);
    };
    verifyCodeActiveTwoStepVerification = async (email, code) => {
        // 1. check user existence
        const user = await this.userRepository.findOne({ email }); // {} | null
        // 1.1 if you don't exist >> error "User not exist."
        if (!user)
            throw errors_1.userNotExist;
        console.log(`${this.twoStepVerificationKey}${email}`);
        // 2. check otp validation
        // const otp = await otpRepository.getOtpByEmail(email);// {code,email} | null
        const cacheCode = await this.cacheProvider.get(`${this.twoStepVerificationKey}${email}`);
        console.log(cacheCode);
        // 2.1 not exist into DB >> error >> "otp expired" >> resend otp
        if (!cacheCode)
            throw errors_2.otpExpired;
        // 2.2 otp stored into DB >> code not equal code stored >> error >> 'Invalid otp'
        if (cacheCode !== code)
            throw errors_2.invalidCode;
        // 3. generate access Token
        await this.userRepository.update({ email }, {
            twoStepVerification: true,
        });
        // 4. delete otp from DB
        // await otpRepository.deleteOTPsByEmail(email);
        await this.cacheProvider.del(`${this.twoStepVerificationKey}${email}`);
    };
    login = async (loginDto) => {
        const loginAttemptKey = `${loginDto.email}:login`;
        const cachedAttempt = await this.cacheProvider.get(loginAttemptKey);
        const attempts = Number(cachedAttempt ?? 0);
        if (attempts >= 5)
            throw new error_1.AppError("you reached the maximum login attempts", 429);
        const recordFailedAttempt = async () => {
            const ttlRemaining = await this.cacheProvider.ttl(loginAttemptKey);
            const ttl = ttlRemaining > 0 ? ttlRemaining : (0, time_1.toSeconds)(3, "minutes");
            await this.cacheProvider.set(loginAttemptKey, String(attempts + 1), ttl);
        };
        // 1. check user existence
        const user = await this.userRepository.findByEmail(loginDto.email); // {} | null
        // 1.1 not exist
        if (!user) {
            await recordFailedAttempt();
            throw errors_1.userNotExist;
        }
        // 1.2 not verified
        if (user["isVerified"] === false)
            throw errors_1.userNotVerified;
        // 2. compare password
        const match = await (0, utils_1.comparePassword)(loginDto.password, user["password"]);
        if (!match) {
            await recordFailedAttempt();
            throw errors_2.invalidPassword;
        }
        // Reset the consecutive-failure counter after valid credentials.
        await this.cacheProvider.del(loginAttemptKey);
        if (user.twoStepVerification == true) {
            const code = (0, otp_1.generateOTP)();
            await this.cacheProvider.set(`${this.twoStepVerificationKey}${loginDto.email}`, code, (0, time_1.toSeconds)(1, "minutes"));
            await this.mailProvider.send(loginDto.email, "2 step verification code", `<h3>your code is ${code}</h3>`);
            return;
        }
        // save fcm token to user
        if (loginDto.fcmToken)
            await this.userRepository.update({ _id: user._id }, { $addToSet: { FCMTokens: loginDto.fcmToken } });
        // 3. generate access Token
        const accessToken = (0, utils_1.generateAccessToken)({
            id: user._id,
            name: user.userName,
        });
        const refreshToken = (0, utils_1.generateRefreshToken)({
            id: user._id,
            name: user.userName,
        });
        try {
            if (loginDto.fcmToken)
                await this.firebaseProvider.send(loginDto.fcmToken, "Login Successful", "Welcome back to our app! You have successfully logged in.");
        }
        catch (error) {
            console.error("Error sending FCM notification:", error);
        }
        return {
            accessToken,
            refreshToken,
        };
    };
    verifyCodeTwoStepVerification = async (email, code) => {
        // 1. check user existence
        const user = await this.userRepository.findByEmail(email); // {} | null
        // 1.1 if you don't exist >> error "User not exist."
        if (!user)
            throw errors_1.userNotExist;
        // 2. check otp validation
        // const otp = await otpRepository.getOtpByEmail(email);// {code,email} | null
        const cacheCode = await this.cacheProvider.get(`${this.twoStepVerificationKey}${email}`);
        // 2.1 not exist into DB >> error >> "otp expired" >> resend otp
        if (!cacheCode)
            throw errors_2.otpExpired;
        // 2.2 otp stored into DB >> code not equal code stored >> error >> 'Invalid otp'
        if (cacheCode !== code)
            throw errors_2.invalidCode;
        // 3. generate access Token
        const accessToken = (0, utils_1.generateAccessToken)({
            id: user._id,
            name: user.userName,
        });
        const refreshToken = (0, utils_1.generateRefreshToken)({
            id: user._id,
            name: user.userName,
        });
        // 4. delete otp from DB
        // await otpRepository.deleteOTPsByEmail(email);
        await this.cacheProvider.del(`${this.twoStepVerificationKey}${email}`);
        return { accessToken, refreshToken };
    };
    sendOtp = async (sendOtpDto) => {
        // 1. check user existence
        const user = await this.userRepository.findByEmail(sendOtpDto.email); // {} | null
        if (!user)
            throw errors_1.userNotExist;
        // 2. delete all old OTPs
        // await otpRepository.deleteOTPsByEmail(email);
        // 3. generate OTP and save it into DB
        const code = (0, otp_1.generateOTP)();
        // await otpRepository.createOTP({
        //   code: code,
        //   email: email,
        //   expiresAt: Date.now() + toMs(3, 'minutes')
        // });
        await this.cacheProvider.set(`${this.sendOtpKey}${user._id.toString()}`, code, (0, time_1.toSeconds)(3, "minutes"));
        // 4. send otp email
        await this.mailProvider.send(sendOtpDto.email, "new otp", `<p>your new otp is ${code}</p>`);
    };
    resetPassword = async (resetPasswordDto) => {
        // get user data.
        const user = await this.userRepository.findByEmail(resetPasswordDto.email);
        // 1. verify otp code
        // const otp = await otpRepository.getOtpByEmail(email);// {} | null
        if (!user)
            throw errors_1.userNotExist;
        const otp = await this.cacheProvider.get(`${this.sendOtpKey}${user._id.toString()}`);
        if (!otp)
            throw errors_2.otpExpired;
        if (otp !== resetPasswordDto.code)
            throw errors_2.invalidCode;
        // 2. hashPassword
        const hashedPassword = await (0, utils_1.hashPassword)(resetPasswordDto.newPassword);
        // 3. update user password
        await this.userRepository.update({ email: resetPasswordDto.email }, {
            password: hashedPassword,
        });
        // 4. delete otp
        // await otpRepository.deleteOTPsByEmail(email);
        await this.cacheProvider.del(`${this.sendOtpKey}${user._id.toString()}`);
    };
    loginWithCGoogle = async (idToken) => {
        // 1. verify idToken >> eofnasijdbgnuvseijdfbcgvhsiejfdbjebsfduhcgijbsehfijdcbgiseodbc
        const payload = await (0, google_auth_1.verifyGoogleToken)(idToken);
        // 2. check user exists
        if (!payload)
            throw errors_2.invalidGoogleToken;
        const user = await this.userRepository.findByEmail(payload.email);
        // 3. if exists >> generate token
        if (user) {
            return (0, utils_1.generateAccessToken)({
                id: user._id,
                email: user.email,
            });
        }
        // 4. if not exist create user >> generate Token
        const createdUser = await this.userRepository.create({
            // _id: payload.id,
            userName: payload.name,
            email: payload.email,
            provider: enum_1.ProviderEnum.GOOGLE,
            isVerified: true,
        }); // 30%
        return (0, utils_1.generateAccessToken)({
            id: createdUser._id,
            email: createdUser.email,
        });
    };
    /**
     *
     * @param {*} token   -> refreshToken
     * @returns
     */
    refreshTokenFn = async (token) => {
        // a missing/invalid refresh token is the client's problem, not a server
        // error — previously jwt.verify threw non-operationally → 500
        if (!token)
            throw new error_1.AppError("invalid refresh token", 401, true);
        let payload;
        try {
            payload = jsonwebtoken_1.default.verify(token, env_1.env.jwt.refreshSecret, {
                algorithms: ["HS256"],
            });
        }
        catch {
            throw new error_1.AppError("invalid refresh token", 401, true);
        }
        if (typeof payload.id !== "string" || !payload.id || typeof payload.name !== "string" || !payload.name) {
            throw new error_1.AppError("invalid refresh token", 401, true);
        }
        // re-sign from the claims the tokens actually carry ({ id, name }) — the
        // old sub/userName mapping produced tokens with no `id`, breaking every
        // req.user.id-dependent write route
        const accessToken = (0, utils_1.generateAccessToken)({
            id: payload.id,
            name: payload.name,
        });
        // genreate refresh token
        const refreshToken = (0, utils_1.generateRefreshToken)({
            id: payload.id,
            name: payload.name,
        });
        return {
            accessToken,
            refreshToken,
        };
    };
};
exports.AuthService = AuthService;
exports.AuthService = AuthService = __decorate([
    (0, tsyringe_1.injectable)(),
    __param(0, (0, tsyringe_1.inject)(tokens_1.TOKENS.UserRepository)),
    __param(1, (0, tsyringe_1.inject)(tokens_1.TOKENS.MailjetProvider)),
    __param(2, (0, tsyringe_1.inject)(tokens_1.TOKENS.CacheProvider)),
    __param(3, (0, tsyringe_1.inject)(tokens_1.TOKENS.FirebaseProvider)),
    __metadata("design:paramtypes", [user_repository_1.UserRepository, Object, redis_1.RedisCacheProvider, firebase_1.FirebaseProvider])
], AuthService);
