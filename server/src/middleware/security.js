import { ApiError } from "../utils/ApiError.js";
import crypto from "node:crypto";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import { allowedOrigins, isAllowedOrigin, isProd, trustProxyHops } from "../config/security.js";
import { notFound } from "./notFound.js";
import { errorHandler } from "./errorHandler.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const BODY_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export const requestId = (req, res, next) => {
  const incoming = req.get("x-request-id") || "";
  req.id = /^[\w-]{8,64}$/.test(incoming) ? incoming : crypto.randomUUID();
  res.set("X-Request-Id", req.id);
  next();
};

export const originGuard = (req, res, next) => {
  const origin = req.get("origin");
  if (!origin || SAFE_METHODS.has(req.method) || isAllowedOrigin(origin)) return next();
  return next(new ApiError(403, "Request origin not allowed", undefined, "ORIGIN_NOT_ALLOWED"));
};

export const requireJsonBody = (req, res, next) => {
  if (!BODY_METHODS.has(req.method)) return next();
  const hasBody =
    Number(req.get("content-length") || 0) > 0 ||
    Boolean(req.get("transfer-encoding"));
  if (hasBody && !req.is(["application/json", "multipart/form-data"])) {
    return next(
      new ApiError(
        415,
        "Unsupported content type. Please send JSON.",
        undefined,
        "UNSUPPORTED_MEDIA_TYPE"
      )
    );
  }
  return next();
};

export const noStore = (req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
};

export function applySecurity(app) {
  allowedOrigins();
  app.disable("x-powered-by");
  app.set("trust proxy", trustProxyHops());
  app.use(requestId);
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'none'"],
          formAction: ["'none'"],
        },
      },
      strictTransportSecurity: isProd()
        ? { maxAge: 15_552_000, includeSubDomains: true }
        : false,
      referrerPolicy: { policy: "no-referrer" },
    })
  );
  app.use(
    cors({
      origin: (origin, callback) =>
        callback(null, !origin || isAllowedOrigin(origin)),
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key", "X-Requested-With"],
      exposedHeaders: ["X-Request-Id", "Retry-After"],
      maxAge: 600,
      optionsSuccessStatus: 204,
    })
  );
  app.use(originGuard);
  app.use(requireJsonBody);
  app.use(express.json({ limit: "100kb", strict: true }));
  app.use(rejectMongoOperators);
  app.use("/api", noStore);
}

export function finishApp(app) {
  app.use(notFound);
  app.use(errorHandler);
}

const containsUnsafeKey = (value, depth = 0) => {
  if (depth > 20) return true;
  if (!value || typeof value !== "object") return false;
  if (Array.isArray(value)) return value.some((entry) => containsUnsafeKey(entry, depth + 1));

  return Object.entries(value).some(
    ([key, entry]) =>
      key.includes("$") ||
      key.includes(".") ||
      ["__proto__", "constructor", "prototype"].includes(key) ||
      containsUnsafeKey(entry, depth + 1)
  );
};

export const rejectMongoOperators = (req, res, next) => {
  if ([req.body, req.query, req.params].some((value) => containsUnsafeKey(value))) {
    return next(new ApiError(400, "Invalid request field"));
  }
  return next();
};

const isMutation = (method) => !["GET", "HEAD", "OPTIONS"].includes(method);

export const protectCookieMutations = (req, res, next) => {
  if (!isMutation(req.method) || !req.cookies?.refreshToken) return next();

  const isJson = req.is("application/json");
  const hasRequestedWithHeader = req.get("X-Requested-With") === "XMLHttpRequest";
  const isAuthenticatedUpload =
    req.is("multipart/form-data") && req.get("authorization")?.startsWith("Bearer ");

  if (isJson || hasRequestedWithHeader || isAuthenticatedUpload) return next();
  return next(new ApiError(403, "Invalid request type"));
};
