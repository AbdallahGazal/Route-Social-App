import { NextFunction, Request, Response } from "express";
import { AuthService } from "../service/auth.service";
import { setCookies } from "../utils";
import { inject, injectable } from "tsyringe";
import { TOKENS } from "../../../lib/di/tokens";

@injectable()
export class AuthController {
  constructor(
    @inject(TOKENS.AuthService) private readonly authService: AuthService,
  ) {}

  register = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = await this.authService.register(req.body);
      res.status(201).json({
        message: "User created successfully",
        success: true,
        data: user,
      });
    } catch (error) {
      next(error);
    }
  };

  login = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const tokens = await this.authService.login(req.body);

      if (tokens) {
        setCookies(res, tokens.accessToken, tokens.refreshToken);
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
    } catch (error) {
      next(error);
    }
  };

  verifyAccount = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = await this.authService.verifyAccount(req.body);
      res.status(200).json({
        message: "Account verified successfully",
        success: true,
        data: user,
      });
    } catch (error) {
      next(error);
    }
  };

  sendOtp = async (req: Request, res: Response, next: NextFunction) => {
    try {
      await this.authService.sendOtp(req.body);
      res.status(200).json({
        message: "OTP sent successfully",
        success: true,
      });
    } catch (error) {
      next(error);
    }
  };

  resetPassword = async (req: Request, res: Response, next: NextFunction) => {
    try {
      await this.authService.resetPassword(req.body);
      res.status(200).json({
        message: "Password reset successfully",
        success: true,
      });
    } catch (error) {
      next(error);
    }
  };

  loginWithGoogle = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { idToken } = req.body;
      const accessToken = await this.authService.loginWithCGoogle(idToken);
      res.status(200).json({
        message: "User logged in successfully",
        success: true,
        data: { accessToken },
      });
    } catch (error) {
      next(error);
    }
  };

  refreshToken = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const token = req.cookies?.["refresh_token"] ?? req.body?.refresh_token;
      const tokens = await this.authService.refreshTokenFn(token);
      setCookies(res, tokens.accessToken, tokens.refreshToken);
      res.status(200).json({
        message: "Tokens refreshed successfully",
        success: true,
        data: tokens,
      });
    } catch (error) {
      next(error);
    }
  };

  enable2StepVerification = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ) => {
    try {
      await this.authService.enable2StepVerification(req.body.email);
      res.status(200).json({
        message: "2-step verification code sent",
        success: true,
      });
    } catch (error) {
      next(error);
    }
  };

  verify2StepActivation = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ) => {
    try {
      await this.authService.verifyCodeActiveTwoStepVerification(
        req.body.email,
        req.body.code,
      );
      res.status(200).json({
        message: "2-step verification enabled",
        success: true,
      });
    } catch (error) {
      next(error);
    }
  };

  verify2StepLogin = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ) => {
    try {
      const tokens = await this.authService.verifyCodeTwoStepVerification(
        req.body.email,
        req.body.code,
      );
      setCookies(res, tokens.accessToken, tokens.refreshToken);
      res.status(200).json({
        message: "User logged in successfully",
        success: true,
        data: tokens,
      });
    } catch (error) {
      next(error);
    }
  };
}
