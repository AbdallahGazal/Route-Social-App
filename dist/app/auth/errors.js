"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.invalidGoogleToken = exports.invalidPassword = exports.invalidCode = exports.otpExpired = void 0;
const error_1 = require("../../lib/error/error");
exports.otpExpired = new error_1.AppError('OTP expired, please resend OTP', 404); // 404
exports.invalidCode = new error_1.AppError('invalid code', 400); // 400
exports.invalidPassword = new error_1.AppError('invalid password', 403); // 403
exports.invalidGoogleToken = new error_1.AppError('invalid google token', 400); // 403
