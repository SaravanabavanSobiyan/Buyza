import { SECRET_NAME, SECRET_PATTERNS } from "./secretPatterns.js";

const LOCAL_HOST = /^(localhost|127(?:\.\d{1,3}){3}|0\.0\.0\.0|\[?::1\]?)$/i;

export const privateEnvNames = (env) =>
  Object.keys(env).filter((name) => !name.startsWith("VITE_") && SECRET_NAME.test(name));

export const checkClientEnv = (env, { vercelEnv } = {}) => {
  const errors = [];
  const warnings = [];
  const error = (name, message) => errors.push({ name, message });

  for (const [name, value] of Object.entries(env)) {
    if (!name.startsWith("VITE_")) continue;
    if (SECRET_NAME.test(name)) {
      error(name, "looks like a secret; VITE_ variables are public and end up in the browser.");
    }
    for (const [label, pattern] of SECRET_PATTERNS) {
      if (pattern.test(String(value ?? ""))) error(name, `contains ${label}; VITE_ variables are public.`);
    }
  }

  const production = vercelEnv === "production";
  const get = (name) => {
    const value = env[name];
    return value === undefined || String(value).trim() === "" ? undefined : String(value).trim();
  };
  const web = (name, value, { needHttps }) => {
    let url;
    try {
      url = new URL(value);
    } catch {
      error(name, "must be a full web address such as https://www.yourshop.lk");
      return undefined;
    }
    if (!["http:", "https:"].includes(url.protocol)) error(name, "must start with http:// or https://");
    if (needHttps && url.protocol !== "https:") error(name, "must use https:// in production");
    if (needHttps && LOCAL_HOST.test(url.hostname)) error(name, "must not point at localhost in production");
    return url;
  };

  const api = get("VITE_API_URL");
  if (api === undefined) {
    if (production) error("VITE_API_URL", "is required for a production build");
  } else if (api.startsWith("/") && !api.startsWith("//")) {
    // Same-origin proxy paths do not expose the API host to the browser.
  } else {
    web("VITE_API_URL", api, { needHttps: production });
  }

  const site = get("VITE_SITE_URL");
  if (site === undefined) {
    if (production) error("VITE_SITE_URL", "is required for a production build");
  } else {
    const url = web("VITE_SITE_URL", site, { needHttps: production });
    if (url && (url.pathname !== "/" || url.search || url.hash)) {
      error("VITE_SITE_URL", "must be just the address, with no path, query or fragment");
    }
    if (url && production && url.hostname.endsWith(".vercel.app")) {
      warnings.push({ name: "VITE_SITE_URL", message: "is a vercel.app address: use your own domain when available" });
    }
  }

  const indexing = get("VITE_ALLOW_INDEXING");
  if (indexing !== undefined && indexing !== "true" && indexing !== "false") {
    error("VITE_ALLOW_INDEXING", "must be exactly true or false");
  } else if (indexing === "true" && vercelEnv && !production) {
    error("VITE_ALLOW_INDEXING", "must not be true outside Production; preview copies could be indexed");
  } else if (production && indexing !== "true") {
    warnings.push({ name: "VITE_ALLOW_INDEXING", message: 'is not "true": this production build will ask search engines not to index' });
  }

  if (production && get("VITE_RECAPTCHA_SITE_KEY") === undefined) {
    warnings.push({ name: "VITE_RECAPTCHA_SITE_KEY", message: "is empty: the contact form will not show reCAPTCHA" });
  }

  const vitals = get("VITE_VITALS");
  if (vitals !== undefined && vitals !== "true" && vitals !== "false") {
    error("VITE_VITALS", "must be exactly true or false");
  }
  const sample = get("VITE_VITALS_SAMPLE");
  if (sample !== undefined && (!Number.isFinite(Number(sample)) || Number(sample) < 0 || Number(sample) > 1)) {
    error("VITE_VITALS_SAMPLE", "must be a number from 0 to 1");
  }
  const imageOrigin = get("VITE_IMAGE_ORIGIN");
  if (imageOrigin && imageOrigin.toLowerCase() !== "none") {
    const url = web("VITE_IMAGE_ORIGIN", imageOrigin, { needHttps: production });
    if (url && (url.pathname !== "/" || url.search || url.hash)) {
      error("VITE_IMAGE_ORIGIN", "must be just the host address, with no path, query or fragment");
    }
  }

  return { errors, warnings };
};
