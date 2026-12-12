// import bcrypt from "bcrypt";
import argon2 from "argon2";
import jwt from "jsonwebtoken";
import { env } from "../../lib/config/env.js";
import { toMs, toSeconds } from "../../pkg/utils/time.js";
import { Response } from "express";
import { IUserPayload } from "../../lib/interface/userPayload.interface.js";

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password);
}

export async function comparePassword(
  password: string,
  hashedPassword: string,
): Promise<boolean> {
  return argon2.verify(hashedPassword, password);
}

export function generateAccessToken(payload: IUserPayload) : string {
  return jwt.sign(payload, env.jwt.accessSecret, {
    expiresIn: toSeconds(1, "hours"),
    algorithm: "HS256",
  });
}

export function generateRefreshToken(payload: IUserPayload) : string {
  return jwt.sign(payload, env.jwt.refreshSecret, {
    expiresIn: toSeconds(7, "days"),
    algorithm: "HS256",
  });
}

export function setCookies(res: Response, accessToken: string, refreshToken: string) : void {
  res.cookie("access_token", accessToken, {
    httpOnly: true,
    maxAge: toMs(1, "hours"),
  });
  res.cookie("refresh_token", refreshToken, {
    httpOnly: true,
    maxAge: toMs(7, "days"),
    path: "/api/auth/refresh-token",
  });
}
