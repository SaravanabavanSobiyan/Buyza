import { Router } from "express";
import { validate } from "../middleware/validate.js";
import {
  forgotAccountLimiter,
  forgotIpLimiter,
  loginAccountLimiter,
  loginIpLimiter,
  refreshLimiter,
  registerLimiter,
  resetLimiter,
} from "../middleware/rateLimiters.js";
import {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from "../validators/auth.validators.js";
import {
  register,
  login,
  refresh,
  logout,
  forgotPassword,
  resetPassword,
  startOAuth,
  finishOAuth,
} from "../controllers/auth.controller.js";

const router = Router();

router.post("/register", registerLimiter, validate(registerSchema), register);
router.post("/login", loginIpLimiter, loginAccountLimiter, validate(loginSchema), login);
router.post("/refresh", refreshLimiter, refresh);
router.post("/logout", refreshLimiter, logout);
router.post("/forgot-password", forgotIpLimiter, forgotAccountLimiter, validate(forgotPasswordSchema), forgotPassword);
router.post("/reset-password/:token", resetLimiter, validate(resetPasswordSchema), resetPassword);
router.get("/:provider", startOAuth);
router.get("/:provider/callback", finishOAuth);

export default router;
