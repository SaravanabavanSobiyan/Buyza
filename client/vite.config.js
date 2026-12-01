import { defineConfig, loadEnv } from "vite";
import process from "node:process";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { visualizer } from "rollup-plugin-visualizer";
import { performanceBudget } from "./vite-plugins/bundleBudget.js";
import { resourceHints } from "./vite-plugins/resourceHints.js";

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), "VITE_"), ...process.env };
  const analyze = mode === "analyze";
  const budgetMode = process.env.PERF_BUDGET === "error" ? "error" : "warn";

  return {
    plugins: [
      react(),
      tailwindcss(),
      resourceHints({ env }),
      performanceBudget({ mode: budgetMode }),
      analyze && visualizer({ filename: "stats/bundle.html", template: "treemap", gzipSize: true, brotliSize: true, open: true }),
    ].filter(Boolean),
    build: {
      sourcemap: false,
      reportCompressedSize: false,
      cssCodeSplit: true,
      chunkSizeWarningLimit: 600,
    },
    test: {
      environment: "jsdom",
      globals: true,
      setupFiles: "./src/test/setup.js",
      css: false,
    },
    server: {
      port: 5173,
      proxy: {
        "/api": "http://localhost:5000",
        "/sitemap.xml": "http://localhost:5000",
        "/robots.txt": "http://localhost:5000",
      },
    },
  };
});
