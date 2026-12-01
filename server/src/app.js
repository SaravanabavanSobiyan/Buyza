import express from "express";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import { fileURLToPath } from "node:url";
import { env } from "./config/env.js";
import routes from "./routes/index.js";
import seoRoutes from "./routes/seo.routes.js";
import healthRoutes from "./routes/health.js";
import { apiLimiter } from "./middleware/rateLimiters.js";
import { applySecurity, finishApp, protectCookieMutations } from "./middleware/security.js";

const app = express();
applySecurity(app);
app.use("/api", apiLimiter);
app.use(cookieParser());
app.use(protectCookieMutations);
if (env.nodeEnv !== "test") {
  app.use(
    morgan(env.nodeEnv === "production" ? "combined" : "dev", {
      skip: (req) => req.path === "/api/vitals",
    }),
  );
}

app.use("/health", healthRoutes);
app.use(seoRoutes);

app.use(
  "/uploads",
  express.static(fileURLToPath(new URL("../uploads", import.meta.url)), {
    setHeaders: (res) => res.setHeader("Cross-Origin-Resource-Policy", "cross-origin"),
  })
);
app.use("/api", routes);

finishApp(app);

export default app;
