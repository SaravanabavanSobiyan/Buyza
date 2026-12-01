import { loadEnv } from "vite";
import { Console } from "node:console";
import process from "node:process";
import { checkClientEnv, privateEnvNames } from "./envCheck.js";

const output = new Console({ stdout: process.stdout, stderr: process.stderr });
const mode = process.env.MODE || "production";
const fromFiles = loadEnv(mode, process.cwd(), "");
const fromProcess = Object.fromEntries(Object.entries(process.env));
const combined = { ...fromFiles, ...fromProcess };
const { errors, warnings } = checkClientEnv(combined, { vercelEnv: process.env.VERCEL_ENV });

for (const name of privateEnvNames(fromFiles)) {
  errors.push({ name, message: "is a private server setting in the client environment; remove it from client/.env." });
}
for (const warning of warnings) output.warn(`[env] warning  ${warning.name}: ${warning.message}`);
for (const issue of errors) output.error(`[env] ERROR    ${issue.name}: ${issue.message}`);

if (errors.length) {
  output.error(`\n[env] Build stopped: ${errors.length} environment problem(s). Values are never printed.\n`);
  process.exit(1);
}
output.log("[env] environment variables look fine");
