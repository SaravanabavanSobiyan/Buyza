import crypto from "node:crypto";
import { parseMongoUri, redactMongoUri } from "./mongoUri.js";

export { parseMongoUri, redactMongoUri };

export const APP_ENVS = ["development", "test", "staging", "production"];

export const KNOWN_VARS = [
  "NODE_ENV", "APP_ENV", "PORT", "MONGO_URI",
  "JWT_ACCESS_SECRET", "JWT_ACCESS_SECRET_PREVIOUS", "JWT_SECRET", "JWT_SECRET_PREVIOUS",
  "JWT_REFRESH_SECRET", "JWT_REFRESH_SECRET_PREVIOUS", "JWT_ACCESS_EXPIRES",
  "SITE_URL", "CLIENT_URL", "ALLOWED_ORIGINS", "TRUST_PROXY", "TRUST_PROXY_HOPS",
  "BCRYPT_ROUNDS", "COOKIE_SAMESITE", "COOKIE_DOMAIN", "ENABLE_HSTS", "ALLOW_INDEXING",
  "API_URL", "SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "EMAIL_FROM", "EMAIL_REDIRECT_TO",
  "ADMIN_EMAIL", "STORE_NAME", "RECAPTCHA_SECRET", "CLOUDINARY_URL", "CLOUDINARY_CLOUD_NAME",
  "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET",
  "FACEBOOK_APP_ID", "FACEBOOK_APP_SECRET", "LOW_STOCK_THRESHOLD",
  "DISABLE_RATE_LIMITS", "DISABLE_CONTACT_LIMIT", "SENTRY_DSN",
];

const SECRET_VARS = [
  "JWT_ACCESS_SECRET", "JWT_ACCESS_SECRET_PREVIOUS", "JWT_SECRET", "JWT_SECRET_PREVIOUS",
  "JWT_REFRESH_SECRET", "JWT_REFRESH_SECRET_PREVIOUS", "SMTP_PASS", "RECAPTCHA_SECRET",
  "CLOUDINARY_URL", "CLOUDINARY_API_SECRET", "GOOGLE_CLIENT_SECRET", "FACEBOOK_APP_SECRET",
];
const PLACEHOLDER = /(change.?me|replace.?me|your[-_ ]|example|placeholder|todo|xxxx|secret.?here|insert|paste|^<.*>$|^secret$|^password$|^test)/i;
const LOCAL_HOST = /^(localhost|127(?:\.\d{1,3}){3}|0\.0\.0\.0|\[?::1\]?|.+\.local)$/i;
const PROD_NAME = /(^|[^a-z0-9])(prod|production)([^a-z0-9]|$)/i;
const NONPROD_NAME = /(^|[^a-z0-9])(dev|development|test|testing|stage|staging|local|qa)([^a-z0-9]|$)/i;
const RESERVED_DB = new Set(["test", "admin", "local", "config"]);
const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

export const redactCloudinaryUrl = (url) =>
  String(url ?? "").replace(/^(cloudinary:\/\/[^:@/]+):[^@]+@/i, "$1:***@");

const checkUrl = (value, { httpsOnly = false, publicHost = false, allowPath = false } = {}) => {
  let url;
  try {
    url = new URL(value);
  } catch {
    return { error: "must be a full web address such as https://www.yourshop.lk" };
  }
  if (!["http:", "https:"].includes(url.protocol)) return { error: "must start with http:// or https://" };
  if (httpsOnly && url.protocol !== "https:") return { error: "must use https:// on a deployed site" };
  if (!allowPath && (url.pathname !== "/" || url.search || url.hash)) {
    return { error: "must be just the address, with no path, query or fragment" };
  }
  if (publicHost && LOCAL_HOST.test(url.hostname)) return { error: "must be a public address, not localhost" };
  return { origin: url.origin, url };
};

export const parseEnv = (source = process.env) => {
  const errors = [];
  const warnings = [];
  const defaults = {};
  const values = {};
  const raw = (name) => {
    const value = source[name];
    if (value === undefined || value === null) return undefined;
    const normalized = String(value).trim();
    return normalized || undefined;
  };
  const bad = (name, message) => errors.push({ name, message });
  const warn = (name, message) => {
    if (!isTest) warnings.push({ name, message });
  };

  const nodeEnv = raw("NODE_ENV") ?? "development";
  if (!["development", "test", "production"].includes(nodeEnv)) {
    bad("NODE_ENV", "must be development, test or production");
  }
  let appEnv = raw("APP_ENV");
  if (appEnv !== undefined && !APP_ENVS.includes(appEnv)) {
    bad("APP_ENV", "must be development, test, staging or production");
    appEnv = undefined;
  }
  if (appEnv === undefined) appEnv = nodeEnv === "production" ? "production" : nodeEnv === "test" ? "test" : "development";
  const deployed = appEnv === "staging" || appEnv === "production";
  const strict = deployed;
  const isTest = appEnv === "test" || nodeEnv === "test";
  if (deployed && nodeEnv !== "production") bad("NODE_ENV", 'must be "production" when APP_ENV is staging or production');
  if (!deployed && nodeEnv === "production") bad("APP_ENV", 'must be staging or production when NODE_ENV is "production"');
  if (appEnv === "staging" && raw("APP_ENV") === undefined) bad("APP_ENV", "must be explicitly set to staging");

  const int = (name, { min, max, fallback }) => {
    const value = raw(name);
    if (value === undefined) {
      if (fallback !== undefined) defaults[name] = String(fallback);
      return fallback;
    }
    if (!/^-?\d+$/.test(value)) {
      bad(name, "must be a whole number");
      return fallback;
    }
    const number = Number(value);
    if (number < min || number > max) {
      bad(name, `must be between ${min} and ${max}`);
      return fallback;
    }
    return number;
  };
  const bool = (name, fallback) => {
    const value = raw(name);
    if (value === undefined) return fallback;
    if (value !== "true" && value !== "false") {
      bad(name, "must be exactly true or false");
      return fallback;
    }
    return value === "true";
  };
  const needed = (name) => {
    const value = raw(name);
    if (value === undefined && strict) bad(name, "is required on a deployed site");
    return value;
  };
  const secret = (name, value, { required = false, minLength = 32 } = {}) => {
    if (value === undefined) {
      if (required) bad(name, "is required on a deployed site");
      return undefined;
    }
    if (strict) {
      if (value.length < minLength) bad(name, `must be at least ${minLength} characters long`);
      else if (PLACEHOLDER.test(value)) bad(name, "still has a placeholder value: generate a real secret");
      else if (new Set(value).size < 10) bad(name, "is too repetitive to be a real secret");
    } else if (!isTest && value.length < minLength) {
      warn(name, `is shorter than ${minLength} characters (fine locally, not for a deployed site)`);
    }
    return value;
  };
  const url = (name, value, options) => {
    if (value === undefined) return undefined;
    const result = checkUrl(value, options);
    if (result.error) {
      bad(name, result.error);
      return undefined;
    }
    return result.url;
  };

  values.appEnv = appEnv;
  values.nodeEnv = nodeEnv;
  values.strict = strict;
  values.port = int("PORT", { min: 1, max: 65535, fallback: 5000 });
  values.bcryptRounds = int("BCRYPT_ROUNDS", { min: strict ? 12 : 4, max: 15, fallback: 12 });
  values.lowStockThreshold = int("LOW_STOCK_THRESHOLD", { min: 0, max: 100000, fallback: 5 });
  values.trustProxyHops = int("TRUST_PROXY", { min: 0, max: 5, fallback: raw("TRUST_PROXY_HOPS") === undefined ? (strict ? 1 : 0) : undefined });
  if (values.trustProxyHops === undefined && raw("TRUST_PROXY") === undefined && raw("TRUST_PROXY_HOPS") !== undefined) {
    values.trustProxyHops = int("TRUST_PROXY_HOPS", { min: 0, max: 10, fallback: strict ? 1 : 0 });
  }
  if (strict && values.trustProxyHops === 0) warn("TRUST_PROXY", "is 0: behind a host proxy, visitors may share rate-limit buckets");

  const mongoRaw = raw("MONGO_URI");
  if (!mongoRaw && !isTest) {
    if (strict) bad("MONGO_URI", "is required on a deployed site");
    else bad("MONGO_URI", "is required to connect to the database");
  }
  if (mongoRaw) {
    const parsed = parseMongoUri(mongoRaw);
    if (!parsed) bad("MONGO_URI", "must start with mongodb:// or mongodb+srv://");
    else {
      values.mongo = redactMongoUri(mongoRaw);
      if (strict && LOCAL_HOST.test(parsed.host)) bad("MONGO_URI", "points at this computer: a deployed site needs a hosted database");
      if (strict) {
        if (!parsed.user || parsed.password === undefined) bad("MONGO_URI", "must include a database username and password");
        else if (parsed.password.length < 12) bad("MONGO_URI", "the database password is too short (12+ characters)");
        else if (PLACEHOLDER.test(parsed.password)) bad("MONGO_URI", "the database password is a placeholder");
        if (!parsed.database) bad("MONGO_URI", "must name the database explicitly");
        else if (RESERVED_DB.has(parsed.database.toLowerCase())) bad("MONGO_URI", "uses a reserved database name");
      }
      if (appEnv === "production" && NONPROD_NAME.test(parsed.database)) {
        bad("MONGO_URI", "the database name looks like a dev, test or staging database");
      }
      if (appEnv === "staging" && PROD_NAME.test(parsed.database)) {
        bad("MONGO_URI", "the database name looks like the PRODUCTION database: staging must never use it");
      }
      if (appEnv === "development" && PROD_NAME.test(parsed.database)) {
        bad("MONGO_URI", "development is pointed at a database whose name looks like production");
      }
    }
  }

  const accessCurrent = raw("JWT_ACCESS_SECRET");
  const accessAlias = raw("JWT_SECRET");
  if (accessCurrent && accessAlias && accessCurrent !== accessAlias) {
    bad("JWT_SECRET", "must match JWT_ACCESS_SECRET when both names are set");
  }
  const accessPrevious = raw("JWT_ACCESS_SECRET_PREVIOUS");
  const accessPreviousAlias = raw("JWT_SECRET_PREVIOUS");
  if (accessPrevious && accessPreviousAlias && accessPrevious !== accessPreviousAlias) {
    bad("JWT_SECRET_PREVIOUS", "must match JWT_ACCESS_SECRET_PREVIOUS when both names are set");
  }
  let jwtAccessSecret = secret("JWT_ACCESS_SECRET", accessCurrent ?? accessAlias, { required: strict });
  const jwtAccessSecretPrevious = secret("JWT_ACCESS_SECRET_PREVIOUS", accessPrevious ?? accessPreviousAlias);
  let jwtRefreshSecret = secret("JWT_REFRESH_SECRET", raw("JWT_REFRESH_SECRET"), { required: strict });
  const jwtRefreshSecretPrevious = secret("JWT_REFRESH_SECRET_PREVIOUS", raw("JWT_REFRESH_SECRET_PREVIOUS"));
  const accessExpires = raw("JWT_ACCESS_EXPIRES") ?? "15m";
  if (!/^\d+(?:s|m|h|d)$/.test(accessExpires)) {
    bad("JWT_ACCESS_EXPIRES", "must be a duration such as 15m, 1h or 1d");
  }
  if (!strict && !isTest) {
    if (jwtAccessSecret === undefined) {
      jwtAccessSecret = crypto.randomBytes(48).toString("hex");
      defaults.JWT_ACCESS_SECRET = jwtAccessSecret;
      warn("JWT_ACCESS_SECRET", "is not set: using a random one for this run (users are logged out on restart)");
    }
    if (jwtRefreshSecret === undefined) {
      jwtRefreshSecret = crypto.randomBytes(48).toString("hex");
      defaults.JWT_REFRESH_SECRET = jwtRefreshSecret;
      warn("JWT_REFRESH_SECRET", "is not set: using a random one for this run");
    }
  }
  const loginSecrets = [
    ["JWT_ACCESS_SECRET", jwtAccessSecret],
    ["JWT_ACCESS_SECRET_PREVIOUS", jwtAccessSecretPrevious],
    ["JWT_REFRESH_SECRET", jwtRefreshSecret],
    ["JWT_REFRESH_SECRET_PREVIOUS", jwtRefreshSecretPrevious],
  ].filter(([, value]) => value !== undefined);
  loginSecrets.forEach(([name, value], index) => {
    const duplicate = loginSecrets.slice(0, index).find(([, other]) => other === value);
    if (duplicate) bad(name, `must be different from ${duplicate[0]}`);
  });
  values.accessSecretConfigured = jwtAccessSecret !== undefined;
  values.refreshSecretConfigured = jwtRefreshSecret !== undefined;
  values.accessExpires = accessExpires;

  const siteUrl = url("SITE_URL", needed("SITE_URL"), { httpsOnly: strict, publicHost: strict });
  const clientUrl = url("CLIENT_URL", needed("CLIENT_URL"), { httpsOnly: strict, publicHost: strict });
  values.siteUrl = siteUrl?.origin;
  values.clientUrl = clientUrl?.origin;
  const originsRaw = needed("ALLOWED_ORIGINS");
  let allowedOrigins;
  if (originsRaw !== undefined) {
    allowedOrigins = [];
    for (const entry of originsRaw.split(",").map((part) => part.trim()).filter(Boolean)) {
      if (entry === "*") {
        bad("ALLOWED_ORIGINS", '"*" is not allowed; list exact addresses');
        continue;
      }
      const checked = checkUrl(entry, { httpsOnly: strict });
      if (checked.error) bad("ALLOWED_ORIGINS", `has an invalid entry: ${checked.error}`);
      else if (checked.url.pathname !== "/" || checked.url.search || checked.url.hash) {
        bad("ALLOWED_ORIGINS", "entries must be origins without paths, queries or fragments");
      } else if (!allowedOrigins.includes(checked.origin)) allowedOrigins.push(checked.origin);
    }
    if (strict && values.clientUrl && !allowedOrigins.includes(values.clientUrl)) {
      bad("ALLOWED_ORIGINS", "must include the CLIENT_URL address");
    }
  } else {
    allowedOrigins = [new URL(values.clientUrl || "http://localhost:5173").origin];
  }
  values.allowedOrigins = allowedOrigins;

  values.enableHsts = bool("ENABLE_HSTS", false);
  if (values.enableHsts && strict && (!siteUrl || siteUrl.protocol !== "https:")) {
    bad("ENABLE_HSTS", "requires SITE_URL to use HTTPS");
  }
  const configuredApiUrl = needed("API_URL");
  values.apiUrl = configuredApiUrl ?? "http://localhost:5000/api";
  if (configuredApiUrl !== undefined) {
    const apiUrl = checkUrl(configuredApiUrl, { httpsOnly: strict, publicHost: strict, allowPath: true });
    if (apiUrl.error) bad("API_URL", apiUrl.error);
    else if (strict && (apiUrl.url.search || apiUrl.url.hash)) bad("API_URL", "must not include a query or fragment");
    else if (strict && !apiUrl.url.pathname.replace(/\/+$/, "").endsWith("/api")) {
      bad("API_URL", "must end in /api on a deployed site");
    }
  }

  const allowIndexing = bool("ALLOW_INDEXING", false);
  values.allowIndexing = allowIndexing;
  if (appEnv === "staging" && allowIndexing) bad("ALLOW_INDEXING", "must be false on staging");
  if (appEnv === "production" && strict && !allowIndexing) {
    warn("ALLOW_INDEXING", 'is not "true": search engines will be asked not to index the site');
  }
  if (raw("ALLOW_INDEXING") === undefined) defaults.ALLOW_INDEXING = "false";

  const cookieSameSite = (raw("COOKIE_SAMESITE") ?? "lax").toLowerCase();
  if (!["lax", "strict", "none"].includes(cookieSameSite)) bad("COOKIE_SAMESITE", "must be lax, strict or none");
  if (raw("COOKIE_SAMESITE") === undefined) defaults.COOKIE_SAMESITE = "lax";
  const cookieDomain = raw("COOKIE_DOMAIN");
  if (cookieDomain && !/^\.?([a-z0-9-]+\.)+[a-z]{2,}$/i.test(cookieDomain)) {
    bad("COOKIE_DOMAIN", "must be a domain such as .yourshop.lk, with no scheme or port");
  }
  values.cookieSameSite = cookieSameSite;
  values.cookieDomain = cookieDomain;

  const smtpHost = needed("SMTP_HOST");
  const smtpUser = needed("SMTP_USER");
  const smtpPass = secret("SMTP_PASS", needed("SMTP_PASS"), { minLength: 8 });
  const smtpPort = int("SMTP_PORT", { min: 1, max: 65535, fallback: 587 });
  const emailFrom = needed("EMAIL_FROM");
  if (emailFrom && !/[^\s<>"@]+@[^\s<>"@]+\.[^\s<>"@]+/.test(emailFrom)) {
    bad("EMAIL_FROM", "must contain a valid sender email address");
  }
  if (!strict && smtpHost && (!smtpUser || !smtpPass)) warn("SMTP_USER", "SMTP_HOST is set but SMTP_USER or SMTP_PASS is missing");
  const emailRedirect = raw("EMAIL_REDIRECT_TO");
  if (emailRedirect && !EMAIL.test(emailRedirect)) bad("EMAIL_REDIRECT_TO", "must be a valid email address");
  if (appEnv === "staging" && !emailRedirect) bad("EMAIL_REDIRECT_TO", "is required on staging to prevent mail reaching customers");
  if (appEnv === "production" && emailRedirect) bad("EMAIL_REDIRECT_TO", "must not be set in production");
  values.smtp = { host: smtpHost, port: smtpPort, user: smtpUser, from: emailFrom };
  values.smtpPasswordConfigured = Boolean(smtpPass);
  values.emailRedirect = Boolean(emailRedirect);
  values.emailRedirectTo = emailRedirect;

  const adminEmail = needed("ADMIN_EMAIL");
  if (adminEmail && !EMAIL.test(adminEmail)) bad("ADMIN_EMAIL", "must be a valid email address");
  const storeName = needed("STORE_NAME");
  if (storeName && storeName.length > 60) bad("STORE_NAME", "must be 60 characters or fewer");
  values.adminEmail = adminEmail;
  values.storeName = storeName ?? "My Store";
  if (!strict && !storeName) defaults.STORE_NAME = "My Store";

  const recaptchaSecret = secret("RECAPTCHA_SECRET", needed("RECAPTCHA_SECRET"), { minLength: 20 });
  if (strict && recaptchaSecret && recaptchaSecret.length < 20) bad("RECAPTCHA_SECRET", "looks too short to be a real reCAPTCHA secret");
  values.recaptchaConfigured = Boolean(recaptchaSecret);

  const cloudUrl = raw("CLOUDINARY_URL");
  const cloudUrlParts = cloudUrl ? /^cloudinary:\/\/(\d+):([^@\s]+)@([\w.-]+)$/i.exec(cloudUrl) : null;
  const cloudName = raw("CLOUDINARY_CLOUD_NAME");
  const cloudKey = raw("CLOUDINARY_API_KEY");
  const cloudSecret = secret("CLOUDINARY_API_SECRET", raw("CLOUDINARY_API_SECRET"), { minLength: 12 });
  const cloudParts = [cloudName, cloudKey, cloudSecret];
  if (cloudUrl && !cloudUrlParts) {
    bad("CLOUDINARY_URL", "must be a Cloudinary connection URL");
  }
  if (cloudUrlParts) secret("CLOUDINARY_URL", cloudUrlParts[2], { minLength: 12 });
  if (cloudUrl && cloudParts.some(Boolean)) bad("CLOUDINARY_URL", "use either CLOUDINARY_URL or the three CLOUDINARY_* values, not both");
  if (!cloudUrl && cloudParts.some(Boolean) && !cloudParts.every(Boolean)) {
    bad("CLOUDINARY_CLOUD_NAME", "set all three CLOUDINARY_* values, or use CLOUDINARY_URL");
  }
  if (!cloudUrl && !cloudParts.some(Boolean)) {
    if (strict) bad("CLOUDINARY_URL", "is required (or set all three CLOUDINARY_* values)");
    else warn("CLOUDINARY_URL", "is not set: image uploads will not work locally");
  }
  values.cloudinary = {
    cloudName,
    apiKey: cloudKey,
    url: cloudUrl ? redactCloudinaryUrl(cloudUrl) : undefined,
  };

  const oauth = {
    google: { clientId: raw("GOOGLE_CLIENT_ID"), configured: Boolean(raw("GOOGLE_CLIENT_ID") && raw("GOOGLE_CLIENT_SECRET")) },
    facebook: { clientId: raw("FACEBOOK_APP_ID"), configured: Boolean(raw("FACEBOOK_APP_ID") && raw("FACEBOOK_APP_SECRET")) },
  };
  for (const [provider, credentials] of Object.entries(oauth)) {
    if (Boolean(credentials.clientId) !== credentials.configured) {
      bad(provider === "google" ? "GOOGLE_CLIENT_SECRET" : "FACEBOOK_APP_SECRET", "must be set together with its client ID");
    }
  }
  values.oauth = oauth;

  const sentryDsn = raw("SENTRY_DSN");
  if (sentryDsn) {
    const checkedDsn = url("SENTRY_DSN", sentryDsn, {
      httpsOnly: strict,
      publicHost: strict,
      allowPath: true,
    });
    if (checkedDsn && (checkedDsn.search || checkedDsn.hash || checkedDsn.pathname === "/")) {
      bad("SENTRY_DSN", "must be an HTTPS project DSN without a query or fragment");
    }
  }
  values.sentryDsn = sentryDsn;

  for (const flag of ["DISABLE_RATE_LIMITS", "DISABLE_CONTACT_LIMIT"]) {
    if (bool(flag, false) && strict) bad(flag, "must not be true on a deployed site");
  }

  values.secrets = Object.fromEntries(
    SECRET_VARS.filter((name) => raw(name) !== undefined).map((name) => [name, raw(name).length])
  );
  values.nodeEnv = nodeEnv;
  return { ok: errors.length === 0, errors, warnings, defaults, values, appEnv, strict };
};

export class ConfigError extends Error {
  constructor(errors) {
    const details = errors.map(({ name, message }) => `  - ${name}: ${message}`).join("\n");
    super(
      `Configuration is invalid (${errors.length} problem${errors.length === 1 ? "" : "s"}):\n${details}\n\n` +
        'Fix the named settings in your environment and restart. Values are never printed.\n' +
        'Generate a strong secret with: node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"'
    );
    this.name = "ConfigError";
    this.issues = errors;
  }
}

export const loadEnv = (source = process.env, { log = console, target = source } = {}) => {
  const result = parseEnv(source);
  for (const warning of result.warnings) log.warn(`[config] ${warning.name}: ${warning.message}`);
  if (!result.ok) throw new ConfigError(result.errors);
  for (const [name, value] of Object.entries(result.defaults)) {
    if (target[name] === undefined || String(target[name]).trim() === "") target[name] = value;
  }
  return result;
};

export const describeEnv = ({ values }) => {
  const secretNames = Object.entries(values.secrets).map(([name, length]) => `${name} (${length} chars)`);
  return [
    `environment: ${values.appEnv} (NODE_ENV=${values.nodeEnv})`,
    `database: ${values.mongo ?? "not set"}`,
    `site: ${values.siteUrl ?? "not set"}, allowed origins: ${values.allowedOrigins?.join(", ") ?? "not set"}`,
    `search engines: ${values.allowIndexing ? "allowed to index" : "blocked (noindex)"}`,
    `email: ${values.smtp?.host ? `via ${values.smtp.host}` : "test inbox (Ethereal)"}${values.emailRedirect ? ", all mail redirected to a test inbox" : ""}`,
    `images: ${values.cloudinary?.url ?? (values.cloudinary?.cloudName ? `Cloudinary ${values.cloudinary.cloudName}` : "not set")}`,
    `secrets set: ${secretNames.join(", ") || "none"}`,
  ];
};

export const parseEnvironment = (source = process.env) => {
  const result = parseEnv(source);
  if (!result.ok) throw new ConfigError(result.errors);
  const { values } = result;
  const configured = (...names) => {
    for (const name of names) {
      const value = String(source[name] ?? "").trim();
      if (value) return value;
    }
    return undefined;
  };
  const cloudUrl = configured("CLOUDINARY_URL");
  const cloudParts = cloudUrl ? /^cloudinary:\/\/(\d+):([^@\s]+)@([\w.-]+)$/i.exec(cloudUrl) : null;
  return {
    nodeEnv: values.nodeEnv,
    appEnv: values.appEnv,
    isProd: values.nodeEnv === "production",
    port: values.port,
    mongoUri: configured("MONGO_URI"),
    clientUrl: values.clientUrl,
    allowedOrigins: values.allowedOrigins,
    trustProxyHops: values.trustProxyHops,
    enableHsts: values.enableHsts,
    apiUrl: values.apiUrl,
    siteUrl: values.siteUrl,
    allowIndexing: values.allowIndexing,
    jwtAccessSecret: configured("JWT_ACCESS_SECRET", "JWT_SECRET") ?? result.defaults.JWT_ACCESS_SECRET,
    jwtAccessSecretPrevious: configured("JWT_ACCESS_SECRET_PREVIOUS", "JWT_SECRET_PREVIOUS"),
    jwtRefreshSecret: configured("JWT_REFRESH_SECRET") ?? result.defaults.JWT_REFRESH_SECRET,
    jwtRefreshSecretPrevious: configured("JWT_REFRESH_SECRET_PREVIOUS"),
    accessExpires: values.accessExpires,
    bcryptRounds: values.bcryptRounds,
    cookieSameSite: values.cookieSameSite,
    cookieDomain: values.cookieDomain,
    smtp: {
      ...values.smtp,
      pass: String(source.SMTP_PASS ?? "").trim() || undefined,
    },
    emailRedirectTo: values.emailRedirectTo,
    adminEmail: values.adminEmail,
    storeName: values.storeName,
    recaptchaSecret: String(source.RECAPTCHA_SECRET ?? "").trim() || undefined,
    lowStockThreshold: values.lowStockThreshold,
    cloudinary: {
      cloudName: values.cloudinary.cloudName ?? cloudParts?.[3],
      apiKey: values.cloudinary.apiKey ?? cloudParts?.[1],
      apiSecret: configured("CLOUDINARY_API_SECRET") ?? cloudParts?.[2],
    },
    oauth: {
      google: {
        clientId: String(source.GOOGLE_CLIENT_ID ?? "").trim() || undefined,
        clientSecret: String(source.GOOGLE_CLIENT_SECRET ?? "").trim() || undefined,
      },
      facebook: {
        clientId: String(source.FACEBOOK_APP_ID ?? "").trim() || undefined,
        clientSecret: String(source.FACEBOOK_APP_SECRET ?? "").trim() || undefined,
      },
    },
    sentryDsn: values.sentryDsn,
  };
};

export const startupConfig = loadEnv();
export const env = parseEnvironment(process.env);
