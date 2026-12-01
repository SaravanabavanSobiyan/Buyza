import { Router } from "express";
import { protect } from "../middleware/auth.js";
import { optionalAuth } from "../middleware/optionalAuth.js";
import { validate } from "../middleware/validate.js";
import { makeLimiter } from "../middleware/rateLimiters.js";
import * as orders from "../controllers/order.controller.js";
import {
  cancelOrderSchema,
  placeOrderSchema,
} from "../validators/order.validators.js";

const router = Router();
const placeOrderLimiter = makeLimiter({
  name: "place-order",
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
});

router.post(
  "/",
  placeOrderLimiter,
  optionalAuth,
  validate(placeOrderSchema),
  orders.placeOrder
);
router.get("/", protect, orders.listOrders);
router.get("/:orderNumber", protect, orders.getOrder);
router.get("/:orderNumber/invoice", protect, orders.downloadInvoice);
router.post(
  "/:orderNumber/cancel",
  protect,
  validate(cancelOrderSchema),
  orders.cancelOrder
);

export default router;
