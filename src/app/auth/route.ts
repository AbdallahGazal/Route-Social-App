import { Router } from "express";
import container from "../../lib/di/container";
import { TOKENS } from "../../lib/di/tokens";
import { AuthController } from "./controller/auth.controller";
import { validate } from "../../lib/validation/validate";
import {
  LoginSchema,
  LoginWithGoogleSchema,
  RegisterSchema,
  ResetPasswordSchema,
  SendOtpSchema,
  TwoStepSchema,
  VerifyAccountSchema,
} from "./dto";

const authRouter: Router = Router();

const authController = container.resolve<AuthController>(TOKENS.AuthController);

authRouter.post("/register", validate(RegisterSchema), authController.register);
authRouter.post("/login", validate(LoginSchema), authController.login);
authRouter.post("/verify-account", validate(VerifyAccountSchema), authController.verifyAccount);
authRouter.post("/send-otp", validate(SendOtpSchema), authController.sendOtp);
authRouter.post("/reset-password", validate(ResetPasswordSchema), authController.resetPassword);
authRouter.post("/login-with-google", validate(LoginWithGoogleSchema), authController.loginWithGoogle);
authRouter.post("/refresh-token", authController.refreshToken);
authRouter.post("/enable-2-step-verification", validate(SendOtpSchema), authController.enable2StepVerification);
authRouter.post("/verify-2-step-activation", validate(TwoStepSchema), authController.verify2StepActivation);
authRouter.post("/verify-2-step-login", validate(TwoStepSchema), authController.verify2StepLogin);

export default authRouter;
