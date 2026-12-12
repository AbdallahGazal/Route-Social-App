import jwt, { JwtPayload } from "jsonwebtoken";
import { AppError } from "../error/error";
import { env } from "../config/env";
import { NextFunction, Request, Response } from "express";



export function authGuard(req: Request, res: Response, next: NextFunction) {
  const token = req.cookies?.["access_token"];
  if (!token) return next(new AppError("no token provided", 403));

  try {
    req.user = jwt.verify(token, env.jwt.accessSecret, {
      algorithms: ["HS256"],
    }) as JwtPayload;
    next();
  } catch {
    next(new AppError("invalid or expired access token", 401));
  }
}
