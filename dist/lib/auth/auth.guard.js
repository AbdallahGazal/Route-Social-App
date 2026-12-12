"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.authGuard = authGuard;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const error_1 = require("../error/error");
const env_1 = require("../config/env");
function authGuard(req, res, next) {
    const token = req.cookies?.["access_token"];
    if (!token)
        return next(new error_1.AppError("no token provided", 403));
    try {
        req.user = jsonwebtoken_1.default.verify(token, env_1.env.jwt.accessSecret, {
            algorithms: ["HS256"],
        });
        next();
    }
    catch {
        next(new error_1.AppError("invalid or expired access token", 401));
    }
}
