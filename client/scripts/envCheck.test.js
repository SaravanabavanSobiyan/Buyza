import { describe, expect, test } from "vitest";
import { checkClientEnv, privateEnvNames } from "./envCheck.js";
import { scanText } from "./bundleScan.js";

const names = (result) => result.errors.map((issue) => issue.name);
const production = (overrides = {}) =>
  checkClientEnv(
    {
      VITE_API_URL: "https://api.shop.lk/api",
      VITE_SITE_URL: "https://www.shop.lk",
      VITE_ALLOW_INDEXING: "true",
      VITE_RECAPTCHA_SITE_KEY: "6LabcdefGhIjKlMnOpQrStUvWxYz",
      ...overrides,
    },
    { vercelEnv: "production" }
  );

describe("public client environment", () => {
  test.each(["VITE_JWT_SECRET", "VITE_DB_PASSWORD", "VITE_MONGO_URL", "VITE_ADMIN_TOKEN", "VITE_SMTP_HOST"])(
    "rejects secret-looking variable name %s",
    (name) => {
      expect(names(checkClientEnv({ [name]: "value" }))).toContain(name);
    }
  );

  test("allows the public reCAPTCHA site key", () => {
    expect(checkClientEnv({ VITE_RECAPTCHA_SITE_KEY: "6Labcdef" }).errors).toEqual([]);
  });

  test.each([
    ["database connection string", "mongodb+srv://shop:Sup3rSecret@cluster.example/db"],
    ["private key", "-----BEGIN RSA PRIVATE KEY-----"],
    ["Cloudinary secret", "cloudinary://123456789:abcdefSECRET@mycloud"],
    ["GitHub token", `ghp_${"a".repeat(36)}`],
  ])("rejects a %s value without repeating it", (label, value) => {
    const result = checkClientEnv({ VITE_VALUE: value });
    expect(names(result)).toContain("VITE_VALUE");
    expect(JSON.stringify(result)).not.toContain(value);
  });

  test("does not mistake server-only variables for public variables", () => {
    expect(checkClientEnv({ JWT_ACCESS_SECRET: "server-side-only-value" }).errors).toEqual([]);
    expect(privateEnvNames({ JWT_SECRET: "secret", MONGO_URI: "uri", VITE_RECAPTCHA_SITE_KEY: "public" })).toEqual([
      "JWT_SECRET",
      "MONGO_URI",
    ]);
  });
});

describe("production deployment settings", () => {
  test("requires HTTPS API and site addresses", () => {
    expect(names(production({ VITE_API_URL: undefined }))).toContain("VITE_API_URL");
    expect(names(production({ VITE_SITE_URL: "http://www.shop.lk" }))).toContain("VITE_SITE_URL");
    expect(names(production({ VITE_API_URL: "http://api.shop.lk/api" }))).toContain("VITE_API_URL");
  });

  test("allows the same-origin API proxy and rejects protocol-relative URLs", () => {
    expect(production({ VITE_API_URL: "/api" }).errors).toEqual([]);
    expect(names(production({ VITE_API_URL: "//evil.example/api" }))).toContain("VITE_API_URL");
  });

  test("previews cannot be indexed", () => {
    expect(names(checkClientEnv({ VITE_ALLOW_INDEXING: "true" }, { vercelEnv: "preview" }))).toContain(
      "VITE_ALLOW_INDEXING"
    );
  });

  test("validates Web Vitals settings and the public image origin", () => {
    expect(names(checkClientEnv({ VITE_VITALS: "sometimes" }))).toContain("VITE_VITALS");
    expect(names(checkClientEnv({ VITE_VITALS_SAMPLE: "1.5" }))).toContain("VITE_VITALS_SAMPLE");
    expect(names(checkClientEnv({ VITE_IMAGE_ORIGIN: "https://images.shop.lk/photos" }))).toContain("VITE_IMAGE_ORIGIN");
    expect(checkClientEnv({ VITE_VITALS: "false", VITE_VITALS_SAMPLE: "0.25", VITE_IMAGE_ORIGIN: "none" }).errors).toEqual([]);
  });
});

describe("finished bundle scanning", () => {
  test("reports secret shapes and exact server secret values by label only", () => {
    const secret = "a1b2c3d4e5f60718293a4b5c6d7e8f90";
    const findings = scanText(
      'const db="mongodb+srv://shop:Sup3rSecret@cluster.example/db"; const key="-----BEGIN PRIVATE KEY-----";',
      { literals: [{ name: "JWT_ACCESS_SECRET", value: secret }] }
    );
    expect(findings).toEqual([
      "a database connection string with a password",
      "a private key",
    ]);
    expect(scanText(`const token="${secret}"`, { literals: [{ name: "JWT_ACCESS_SECRET", value: secret }] })).toEqual([
      "the value of JWT_ACCESS_SECRET",
    ]);
    expect(JSON.stringify(findings)).not.toContain("Sup3rSecret");
  });
});
