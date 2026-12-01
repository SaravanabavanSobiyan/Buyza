import fs from "node:fs";
import path from "node:path";
import { Console } from "node:console";
import process from "node:process";
import { scanText } from "./bundleScan.js";
import { SECRET_NAME } from "./secretPatterns.js";

const output = new Console({ stdout: process.stdout, stderr: process.stderr });
const dist = path.resolve(process.cwd(), "dist");
const textExtensions = new Set([".js", ".mjs", ".css", ".html", ".json", ".txt", ".map", ".svg"]);
const literals = Object.entries(process.env)
  .filter(([name, value]) => !name.startsWith("VITE_") && SECRET_NAME.test(name) && value)
  .map(([name, value]) => ({ name, value }));

const walk = (directory) =>
  fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(fullPath) : [fullPath];
  });

if (!fs.existsSync(dist)) {
  output.error("[bundle] No dist folder to scan: run the build first.");
  process.exit(1);
}

const problems = [];
const maps = [];
for (const file of walk(dist)) {
  const extension = path.extname(file).toLowerCase();
  if (extension === ".map") maps.push(path.relative(dist, file));
  if (!textExtensions.has(extension)) continue;
  const contents = fs.readFileSync(file, "utf8");
  for (const finding of scanText(contents, { literals })) {
    problems.push(`${path.relative(dist, file)}: ${finding}`);
  }
}

if (maps.length) {
  output.warn(`[bundle] warning: ${maps.length} source map file(s) are public; disable build.sourcemap unless needed.`);
}
if (problems.length) {
  output.error("[bundle] ERROR: build output contains secret-like material:");
  for (const problem of problems) output.error(`  - ${problem}`);
  output.error("\n[bundle] Remove the secret, rotate it if exposed, and build again.\n");
  process.exit(1);
}
output.log("[bundle] no secrets found in the build output");
