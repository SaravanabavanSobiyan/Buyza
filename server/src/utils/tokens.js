import jwt from "jsonwebtoken";
import crypto from "crypto";
import { env } from "../config/env.js";

export const signAccessToken = (user) =>
  jwt.sign({ sub: user._id.toString(), role: user.role }, env.jwtAccessSecret, {
    algorithm: "HS256",
    expiresIn: env.accessExpires,
  });

// rememberMe -> 30 day refresh token, otherwise 1 day (session cookie)
export const signRefreshToken = (user, rememberMe) =>
  jwt.sign({ sub: user._id.toString(), rm: !!rememberMe, jti: crypto.randomUUID() }, env.jwtRefreshSecret, {
    algorithm: "HS256",
    expiresIn: rememberMe ? "30d" : "1d",
  });

export const verifyWithRotation = (token, secrets) => {
  const candidates = secrets.filter(Boolean);
  if (candidates.length === 0) throw new jwt.JsonWebTokenError("no signing secret is configured");

  let lastError;
  for (const secret of candidates) {
    try {
      return jwt.verify(token, secret, { algorithms: ["HS256"] });
    } catch (error) {
      if (error instanceof jwt.TokenExpiredError || error instanceof jwt.NotBeforeError) throw error;
      lastError = error;
    }
  }
  throw lastError;
};

const accessKeys = () => [
  process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET || env.jwtAccessSecret,
  process.env.JWT_ACCESS_SECRET_PREVIOUS || process.env.JWT_SECRET_PREVIOUS || env.jwtAccessSecretPrevious,
];
const refreshKeys = () => [
  process.env.JWT_REFRESH_SECRET || env.jwtRefreshSecret,
  process.env.JWT_REFRESH_SECRET_PREVIOUS || env.jwtRefreshSecretPrevious,
];

export const verifyAccessToken = (token) => verifyWithRotation(token, accessKeys());
export const verifyRefreshToken = (token) => verifyWithRotation(token, refreshKeys());

export const sha256 = (value) => crypto.createHash("sha256").update(value).digest("hex");
export const randomToken = () => crypto.randomBytes(32).toString("hex");
