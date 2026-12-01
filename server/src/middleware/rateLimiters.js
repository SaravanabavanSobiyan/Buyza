import rateLimit from "express-rate-limit";
import * as erl from "express-rate-limit";
import { ApiError } from "../utils/ApiError.js";

const ipKey = (req) =>
  typeof erl.ipKeyGenerator === "function" ? erl.ipKeyGenerator(req.ip) : req.ip;
const emailOf = (req) =>
  String(req.body?.email ?? "").trim().toLowerCase().slice(0, 200);
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

export const makeLimiter = ({ name, windowMs, limit, key, ...rest }) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) =>
      req.method === "OPTIONS" ||
      process.env.DISABLE_RATE_LIMITS === "true",
    keyGenerator: (req) =>
      [
        name,
        process.env.NODE_ENV === "test" ? req.get("x-rate-test-id") : "",
        ipKey(req),
        key ? key(req) : "",
      ]
        .filter(Boolean)
        .join("|"),
    handler: (_req, _res, next) =>
      next(
        new ApiError(
          429,
          "Too many attempts. Please wait a few minutes and try again.",
          undefined,
          "RATE_LIMITED"
        )
      ),
    ...rest,
  });

export const apiLimiter = makeLimiter({
  name: "api",
  windowMs: 15 * MINUTE,
  limit: 600,
});
export const loginAccountLimiter = makeLimiter({
  name: "login-account",
  windowMs: 15 * MINUTE,
  limit: 5,
  key: emailOf,
  skipSuccessfulRequests: true,
});
export const loginIpLimiter = makeLimiter({
  name: "login-ip",
  windowMs: 15 * MINUTE,
  limit: 40,
});
export const loginLimiter = loginIpLimiter;
export const loginEmailLimiter = loginAccountLimiter;
export const registerLimiter = makeLimiter({
  name: "register",
  windowMs: HOUR,
  limit: 10,
});
export const forgotAccountLimiter = makeLimiter({
  name: "forgot-account",
  windowMs: HOUR,
  limit: 5,
  key: emailOf,
});
export const forgotIpLimiter = makeLimiter({
  name: "forgot-ip",
  windowMs: HOUR,
  limit: 20,
});
export const forgotPasswordLimiter = forgotIpLimiter;
export const resetLimiter = makeLimiter({
  name: "reset",
  windowMs: HOUR,
  limit: 10,
});
export const resetPasswordLimiter = resetLimiter;
export const refreshLimiter = makeLimiter({
  name: "refresh",
  windowMs: 15 * MINUTE,
  limit: 60,
});
