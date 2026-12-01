const process = require("node:process");
const { URL } = require("node:url");
const clean = (value) => String(value ?? "").trim();

const buildConfig = (env = process.env) => {
  const base = clean(env.LH_BASE_URL).replace(/\/+$/, "");
  let url;
  try {
    url = new URL(base);
  } catch {
    throw new Error("LH_BASE_URL must be the site address with no path, e.g. https://staging.yourshop.lk");
  }
  if (!["http:", "https:"].includes(url.protocol) || !url.hostname || url.username || url.password ||
      url.pathname !== "/" || url.search || url.hash) {
    throw new Error("LH_BASE_URL must be the site address with no path, e.g. https://staging.yourshop.lk");
  }

  const product = clean(env.LH_PRODUCT_PATH);
  if (product && (!product.startsWith("/") || product.startsWith("//") || /[?#\s]/.test(product))) {
    throw new Error("LH_PRODUCT_PATH must be a path beginning with one slash, e.g. /products/blue-hoodie");
  }

  const rawIndexable = clean(env.LH_EXPECT_INDEXABLE);
  if (rawIndexable && rawIndexable !== "true" && rawIndexable !== "false") {
    throw new Error("LH_EXPECT_INDEXABLE must be exactly true or false");
  }
  const indexable = rawIndexable === "true";

  return {
    ci: {
      collect: {
        url: ["/", "/products", ...(product ? [product] : [])].map((path) => `${url.origin}${path}`),
        numberOfRuns: 3,
      },
      assert: {
        assertions: {
          "categories:performance": ["warn", { minScore: 0.8, aggregationMethod: "median-run" }],
          "categories:accessibility": ["error", { minScore: 0.9, aggregationMethod: "median-run" }],
          "categories:best-practices": ["error", { minScore: 0.9, aggregationMethod: "median-run" }],
          "categories:seo": ["error", { minScore: 0.9, aggregationMethod: "median-run" }],
          "largest-contentful-paint": ["warn", { maxNumericValue: 2500, aggregationMethod: "median-run" }],
          "cumulative-layout-shift": ["error", { maxNumericValue: 0.1, aggregationMethod: "median-run" }],
          "total-blocking-time": ["warn", { maxNumericValue: 300, aggregationMethod: "median-run" }],
          "is-crawlable": indexable ? "error" : "off",
        },
      },
      upload: { target: "filesystem", outputDir: "./lhci-reports" },
    },
  };
};

module.exports = { buildConfig };
