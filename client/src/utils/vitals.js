const NAMES = new Set(["CLS", "FCP", "INP", "LCP", "TTFB"]);
const RATINGS = new Set(["good", "needs-improvement", "poor"]);
const NAVS = new Set(["navigate", "reload", "back-forward", "back-forward-cache", "prerender", "restore"]);
const CONNECTIONS = new Set(["slow-2g", "2g", "3g", "4g"]);
const THRESHOLDS = { LCP: [2500, 4000], INP: [200, 500], CLS: [0.1, 0.25], FCP: [1800, 3000], TTFB: [800, 1800] };
const KNOWN_PAGES = new Set([
  "/", "/products", "/cart", "/checkout", "/checkout/payment", "/checkout/review", "/order-success",
  "/orders", "/wishlist", "/profile", "/login", "/register", "/forgot-password", "/contact",
  "/about", "/faq", "/shipping", "/returns", "/terms", "/privacy",
]);
const PATTERNS = [
  [/^\/products\/[^/]+$/, "/products/:slug"],
  [/^\/orders\/[^/]+$/, "/orders/:id"],
  [/^\/reset-password\/[^/]+$/, "/reset-password/:token"],
];

export const normalizeVitalsPath = (pathname) => {
  const path = String(pathname ?? "/").split(/[?#]/)[0].replace(/\/{2,}/g, "/").replace(/(.)\/+$/, "$1") || "/";
  if (path === "/admin" || path.startsWith("/admin/")) return "/admin";
  if (KNOWN_PAGES.has(path)) return path;
  for (const [pattern, label] of PATTERNS) if (pattern.test(path)) return label;
  return "/other";
};

export const rateMetric = (name, value) => {
  const thresholds = THRESHOLDS[name];
  if (!thresholds) return null;
  const [good, poor] = thresholds;
  return value <= good ? "good" : value <= poor ? "needs-improvement" : "poor";
};

export const buildPayload = (metric, { path, connection } = {}) => {
  if (!metric || !NAMES.has(metric.name) || !Number.isFinite(metric.value) || metric.value < 0) return null;
  const value = metric.name === "CLS" ? Math.round(metric.value * 10000) / 10000 : Math.round(metric.value);
  const payload = {
    name: metric.name,
    value,
    rating: RATINGS.has(metric.rating) ? metric.rating : rateMetric(metric.name, value),
    path: normalizeVitalsPath(path),
  };
  if (NAVS.has(metric.navigationType)) payload.nav = metric.navigationType;
  if (CONNECTIONS.has(connection)) payload.conn = connection;
  return payload;
};

export const privacyOptOut = (nav = {}) =>
  nav.doNotTrack === "1" ||
  (typeof window !== "undefined" && window.doNotTrack === "1") ||
  nav.globalPrivacyControl === true;

export const defaultEndpoint = (env = import.meta.env) => {
  if (env.VITE_VITALS === "false") return null;
  if (env.VITE_VITALS_URL) return env.VITE_VITALS_URL;
  const api = String(env.VITE_API_URL ?? "").trim().replace(/\/+$/, "");
  return api ? `${api}/vitals` : null;
};

export const defaultSampleRate = (env = import.meta.env) => {
  const raw = env.VITE_VITALS_SAMPLE;
  if (raw === undefined || raw === "") return 1;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 && value <= 1 ? value : 1;
};

export const postVital = (endpoint, payload) =>
  fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    keepalive: true,
    credentials: "omit",
  }).catch(() => {});

export const initVitals = async ({
  endpoint = defaultEndpoint(),
  sampleRate = defaultSampleRate(),
  random = Math.random,
  nav = typeof navigator === "undefined" ? {} : navigator,
  getPath = () => window.location.pathname,
  send = postVital,
  load = () => import("web-vitals"),
} = {}) => {
  if (!endpoint || privacyOptOut(nav)) return false;
  if (!Number.isFinite(sampleRate) || sampleRate < 0 || sampleRate > 1 || !(random() < sampleRate)) return false;
  try {
    if (normalizeVitalsPath(getPath()) === "/admin") return false;
  } catch {
    return false;
  }

  let lib;
  try {
    lib = await load();
  } catch {
    return false;
  }

  const report = (metric) => {
    try {
      const path = normalizeVitalsPath(getPath());
      if (path === "/admin") return;
      const payload = buildPayload(metric, { path, connection: nav.connection?.effectiveType });
      if (payload) Promise.resolve(send(endpoint, payload)).catch(() => {});
    } catch {
      // Measurement must never be able to break the shop.
    }
  };

  [lib.onCLS, lib.onFCP, lib.onINP, lib.onLCP, lib.onTTFB].forEach((register) => register?.(report));
  return true;
};
