import { Router } from "express";
import { protect } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { handleReviewUpload } from "../utils/reviewUpload.js";
import * as reviews from "../controllers/review.controller.js";
import { reviewSchema } from "./review.validation.js";
import { makeLimiter } from "../middleware/rateLimiters.js";

const router = Router({ mergeParams: true });

const writeLimiter = makeLimiter({
  name: "review-write",
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  key: (req) => String(req.user?._id || ""),
});

router.get("/", reviews.list);
router.get("/eligibility", protect, reviews.eligibility);
router.post("/", protect, writeLimiter, handleReviewUpload, validate(reviewSchema), reviews.create);
router.patch("/:reviewId", protect, writeLimiter, handleReviewUpload, validate(reviewSchema), reviews.update);
router.delete("/:reviewId", protect, reviews.remove);

export default router;
