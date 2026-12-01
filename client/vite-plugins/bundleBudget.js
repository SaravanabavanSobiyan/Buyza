import { Buffer } from "node:buffer";
import { gzipSync } from "node:zlib";

export const DEFAULT_BUDGET = {
  targetInitialGzipKb: 170,
  maxInitialGzipKb: 230,
  cssWarningGzipKb: 30,
  maxCssGzipKb: 60,
  maxLazyChunkGzipKb: 230,
  forbiddenInitial: ["recharts", "d3", "chart.js", "react-google-recaptcha"],
};

const bytesOf = (value) => (typeof value === "string" ? Buffer.from(value) : Buffer.from(value ?? ""));
const kb = (bytes) => Math.round((bytes / 1024) * 10) / 10;

export const packageOf = (id) => {
  if (typeof id !== "string" || !id) return null;
  const normalized = id.replace(/\\/g, "/").replace(/^\0/, "");
  const marker = "/node_modules/";
  const index = normalized.lastIndexOf(marker);
  if (index < 0) return null;
  const parts = normalized.slice(index + marker.length).split("/");
  return parts[0]?.startsWith("@") ? `${parts[0]}/${parts[1]}` : parts[0] || null;
};

export const analyzeBundle = (bundle, { mode = "warn", budget = DEFAULT_BUDGET, gzip = (value) => gzipSync(bytesOf(value)).length } = {}) => {
  const files = Object.values(bundle ?? {}).filter((item) => item?.type === "chunk");
  const chunks = new Map(files.map((item) => [item.fileName, item]));
  const initial = new Set();
  const visit = (name) => {
    if (initial.has(name)) return;
    const chunk = chunks.get(name);
    if (!chunk) return;
    initial.add(name);
    chunk.imports.forEach(visit);
  };
  files.filter((chunk) => chunk.isEntry).forEach((chunk) => visit(chunk.fileName));

  const chunkSize = (chunk) => gzip(chunk.code ?? "");
  const initialBytes = [...initial].reduce((sum, name) => sum + chunkSize(chunks.get(name)), 0);
  const lazyChunks = files.filter((chunk) => !initial.has(chunk.fileName));
  const cssBytes = Object.values(bundle ?? {})
    .filter((item) => item?.type === "asset" && item.fileName.endsWith(".css"))
    .reduce((sum, item) => sum + gzip(item.source ?? ""), 0);
  const packages = new Set();
  const moduleSizes = new Map();

  for (const name of initial) {
    const chunk = chunks.get(name);
    for (const [id, info] of Object.entries(chunk.modules ?? {})) {
      const pkg = packageOf(id);
      if (pkg) packages.add(pkg);
      const label = pkg ?? "(your code)";
      moduleSizes.set(label, (moduleSizes.get(label) ?? 0) + (info.renderedLength ?? 0));
    }
  }

  const initialGzipKb = kb(initialBytes);
  const cssGzipKb = kb(cssBytes);
  const largestLazy = lazyChunks
    .map((chunk) => ({ file: chunk.fileName, kb: kb(chunkSize(chunk)), bytes: chunkSize(chunk) }))
    .sort((a, b) => b.kb - a.kb)
    .slice(0, 5);
  const report = {
    initialFiles: [...initial].sort(),
    initialGzipKb,
    totalJsGzipKb: kb(files.reduce((sum, chunk) => sum + chunkSize(chunk), 0)),
    cssGzipKb,
    largestLazy: largestLazy.map(({ file, kb: size }) => ({ file, kb: size })),
    heaviest: [...moduleSizes]
      .map(([name, bytes]) => ({ name, kb: Math.round((bytes / 1024) * 10) / 10 }))
      .sort((a, b) => b.kb - a.kb)
      .slice(0, 5),
  };
  const warnings = [];
  const errors = [];

  if (initialBytes > budget.targetInitialGzipKb * 1024) {
    const message = `First-load JavaScript is ${initialGzipKb} KB gzip, above the ${budget.targetInitialGzipKb} KB target.`;
    if (initialBytes > budget.maxInitialGzipKb * 1024) {
      const overLimit = `${message} It exceeds the ${budget.maxInitialGzipKb} KB limit.`;
      if (mode === "error") errors.push(overLimit);
      else warnings.push(overLimit);
    } else {
      warnings.push(message);
    }
  }
  if (cssBytes > budget.cssWarningGzipKb * 1024) {
    const message = `CSS is ${cssGzipKb} KB gzip, above the ${budget.cssWarningGzipKb} KB target.`;
    if (cssBytes > budget.maxCssGzipKb * 1024 && mode === "error") errors.push(`${message} ${budget.maxCssGzipKb} KB limit.`);
    else warnings.push(message);
  }
  for (const chunk of lazyChunks) {
    const chunkBytes = chunkSize(chunk);
    if (chunkBytes > budget.maxLazyChunkGzipKb * 1024) {
      const message = `Lazy chunk ${chunk.fileName} is ${kb(chunkBytes)} KB gzip, above the ${budget.maxLazyChunkGzipKb} KB limit.`;
      if (mode === "error") errors.push(message);
      else warnings.push(message);
    }
  }
  for (const name of budget.forbiddenInitial) {
    if (packages.has(name) || (name === "d3" && [...packages].some((pkg) => pkg.startsWith("d3-")))) {
      errors.push(`"${name}" is in the code every visitor downloads.`);
    }
  }

  return { report, warnings, errors };
};

export const formatReport = ({ report, warnings, errors }) => [
  `[perf] First-load JavaScript: ${report.initialGzipKb} KB gzip (target ${DEFAULT_BUDGET.targetInitialGzipKb} KB, limit ${DEFAULT_BUDGET.maxInitialGzipKb} KB)`,
  `[perf] CSS: ${report.cssGzipKb} KB gzip`,
  `[perf] Heaviest first-load modules: ${report.heaviest.map((item) => `${item.name} ${item.kb} KB`).join(", ") || "none"}`,
  `[perf] Largest lazy chunks: ${report.largestLazy.map((item) => `${item.file} ${item.kb} KB`).join(", ") || "none"}`,
  ...warnings.map((message) => `[perf] WARNING: ${message}`),
  ...errors.map((message) => `[perf] ERROR: ${message}`),
];

export const performanceBudget = ({ mode = "warn" } = {}) => ({
  name: "buyza-performance-budget",
  generateBundle(_options, bundle) {
    const result = analyzeBundle(bundle, { mode });
    for (const line of formatReport(result)) console.log(line);
    if (result.errors.length) this.error(`Performance budget failed:\n${result.errors.join("\n")}`);
  },
});
