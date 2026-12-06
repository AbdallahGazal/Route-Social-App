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
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthController = void 0;
const auth_service_1 = require("../service/auth.service");
const utils_1 = require("../utils");
const tsyringe_1 = require("tsyringe");
const tokens_1 = require("../../../lib/di/tokens");
let AuthController = class AuthController {
    authService;
    constructor(authService) {
        this.authService = authService;
    }
    register = async (req, res, next) => {
        try {
            const user = await this.authService.register(req.body);
            res.status(201).json({
                message: "User created successfully",
                success: true,
                data: user,
            });
        }
        catch (error) {
            next(error);
        }
    };
    login = async (req, res, next) => {
        try {
            const tokens = await this.authService.login(req.body);
            if (tokens) {
                (0, utils_1.setCookies)(res, tokens.accessToken, tokens.refreshToken);
                return res.status(200).json({
                    message: "User logged in successfully",
                    success: true,
                    data: tokens,
                });
            }
            res.status(200).json({
                message: "2-step verification code sent to your email",
                success: true,
            });
        }
        catch (error) {
            next(error);
        }
    };
    verifyAccount = async (req, res, next) => {
        try {
            const user = await this.authService.verifyAccount(req.body);
            res.status(200).json({
                message: "Account verified successfully",
                success: true,
                data: user,
            });
        }
        catch (error) {
            next(error);
        }
    };
    sendOtp = async (req, res, next) => {
        try {
            await this.authService.sendOtp(req.body);
            res.status(200).json({
                message: "OTP sent successfully",
                success: true,
            });
        }
        catch (error) {
            next(error);
        }
    };
    resetPassword = async (req, res, next) => {
        try {
            await this.authService.resetPassword(req.body);
            res.status(200).json({
                message: "Password reset successfully",
                success: true,
            });
        }
        catch (error) {
            next(error);
        }
    };
    loginWithGoogle = async (req, res, next) => {
        try {
            const { idToken } = req.body;
            const accessToken = await this.authService.loginWithCGoogle(idToken);
            res.status(200).json({
                message: "User logged in successfully",
                success: true,
                data: { accessToken },
            });
        }
        catch (error) {
            next(error);
        }
    };
    refreshToken = async (req, res, next) => {
        try {
            const token = req.cookies?.["refresh_token"] ?? req.body?.refresh_token;
            const tokens = await this.authService.refreshTokenFn(token);
            (0, utils_1.setCookies)(res, tokens.accessToken, tokens.refreshToken);
            res.status(200).json({
                message: "Tokens refreshed successfully",
                success: true,
                data: tokens,
            });
        }
        catch (error) {
            next(error);
        }
    };
    enable2StepVerification = async (req, res, next) => {
        try {
            await this.authService.enable2StepVerification(req.body.email);
            res.status(200).json({
                message: "2-step verification code sent",
                success: true,
            });
        }
        catch (error) {
            next(error);
        }
    };
    verify2StepActivation = async (req, res, next) => {
        try {
            await this.authService.verifyCodeActiveTwoStepVerification(req.body.email, req.body.code);
            res.status(200).json({
                message: "2-step verification enabled",
                success: true,
            });
        }
        catch (error) {
            next(error);
        }
    };
    verify2StepLogin = async (req, res, next) => {
        try {
            const tokens = await this.authService.verifyCodeTwoStepVerification(req.body.email, req.body.code);
            (0, utils_1.setCookies)(res, tokens.accessToken, tokens.refreshToken);
            res.status(200).json({
                message: "User logged in successfully",
                success: true,
                data: tokens,
            });
        }
        catch (error) {
            next(error);
        }
    };
};
exports.AuthController = AuthController;
exports.AuthController = AuthController = __decorate([
    (0, tsyringe_1.injectable)(),
    __param(0, (0, tsyringe_1.inject)(tokens_1.TOKENS.AuthService)),
    __metadata("design:paramtypes", [auth_service_1.AuthService])
], AuthController);
