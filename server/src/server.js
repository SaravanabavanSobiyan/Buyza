import "./config/bootstrap.js";
import app from "./app.js";
import mongoose from "mongoose";
import { env } from "./config/env.js";
import { connectDB } from "./config/db.js";
import { startEmailWorker, stopEmailWorker } from "./jobs/emailWorker.js";
import { assertSeoConfig } from "./config/site.js";
import { assertSecurityConfig } from "./config/security.js";
import { closeSentry } from "./config/sentry.js";

async function start() {
  assertSecurityConfig();
  assertSeoConfig();
  await connectDB();
  startEmailWorker();
  const server = app.listen(env.port, () => console.log(`API running on port ${env.port}`));
  let shuttingDown = false;

  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[server] received ${signal}; shutting down`);

    const cleanup = async (label, operation) => {
      try {
        await operation();
      } catch (error) {
        process.exitCode = 1;
        console.error(`[server] ${label} cleanup failed:`, error.message);
      }
    };

    await cleanup(
      "HTTP server",
      () =>
        new Promise((resolve, reject) => {
          server.close((error) => (error ? reject(error) : resolve()));
          server.closeIdleConnections?.();
        })
    );
    await cleanup("email worker", stopEmailWorker);
    await cleanup("MongoDB", () => mongoose.disconnect());
    await cleanup("Sentry", closeSentry);
  };

  process.once("SIGTERM", () => void shutdown("SIGTERM"));
  process.once("SIGINT", () => void shutdown("SIGINT"));
}

start().catch((err) => {
  console.error("Failed to start server:", err.message);
  process.exit(1);
});
