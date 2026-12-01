import dotenv from "dotenv";

if (process.env.NODE_ENV !== "production") dotenv.config();

try {
  const { describeEnv, startupConfig } = await import("./env.js");
  if (process.env.NODE_ENV !== "test") {
    for (const line of describeEnv(startupConfig)) console.log(`[config] ${line}`);
  }
} catch (error) {
  if (error.name !== "ConfigError") throw error;
  console.error(`\n[config] ${error.message}\n`);
  process.exit(1);
}
