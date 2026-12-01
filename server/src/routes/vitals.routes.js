import { Router } from "express";
import { z } from "zod";
import { makeLimiter } from "../middleware/rateLimiters.js";
import { validate } from "../middleware/validate.js";

const vitalSchema = z.object({
  name: z.enum(["CLS", "FCP", "INP", "LCP", "TTFB"]),
  value: z.number().finite().min(0).max(600_000),
  rating: z.enum(["good", "needs-improvement", "poor"]),
  path: z.string().max(100).regex(/^\/[A-Za-z0-9\-/:._]*$/),
  nav: z.enum(["navigate", "reload", "back-forward", "back-forward-cache", "prerender", "restore"]).optional(),
  conn: z.enum(["slow-2g", "2g", "3g", "4g"]).optional(),
}).strict();

const limiter = makeLimiter({ name: "vitals", windowMs: 15 * 60_000, limit: 150 });
const router = Router();

router.post("/", limiter, validate(vitalSchema), (req, res) => {
  console.log(JSON.stringify({ level: "vitals", ...req.body, at: new Date().toISOString() }));
  res.status(204).end();
});

export default router;
