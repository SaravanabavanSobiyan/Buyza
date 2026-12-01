import { env } from "./env.js";
import { sessionCookieOptions } from "../utils/cookies.js";

export const isProd = () => env.isProd;

export const allowedOrigins = () => {
  if (env.allowedOrigins.length === 0) {
    throw new Error("ALLOWED_ORIGINS must set at least one exact origin");
  }
  if (env.allowedOrigins.includes("*")) {
    throw new Error('ALLOWED_ORIGINS must list exact addresses: "*" is not allowed');
  }
  return env.allowedOrigins;
};

export const isAllowedOrigin = (origin) => {
  try {
    const normalized = new URL(String(origin).trim()).origin.toLowerCase();
    return allowedOrigins().includes(normalized);
  } catch {
    return false;
  }
};

export const trustProxyHops = () => env.trustProxyHops;

export const assertSecurityConfig = () => {
  const origins = allowedOrigins();
  if (env.isProd && origins.length === 0) {
    throw new Error("ALLOWED_ORIGINS must be set in production");
  }
  if (env.isProd && origins.some((origin) => origin.startsWith("http://"))) {
    throw new Error("ALLOWED_ORIGINS must use https:// in production");
  }
  sessionCookieOptions();
  return origins;
};
