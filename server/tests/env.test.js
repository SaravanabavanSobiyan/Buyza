import {
  ConfigError,
  KNOWN_VARS,
  describeEnv,
  loadEnv,
  parseEnv,
  parseEnvironment,
} from "../src/config/env.js";
import dotenv from "dotenv";

const ACCESS = "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90";
const REFRESH = "0f9e8d7c6b5a49382716f5e4d3c2b1a00f9e8d7c6b5a49382716f5e4d3c2b1a0";

const productionConfig = {
  NODE_ENV: "production",
  APP_ENV: "production",
  MONGO_URI: "mongodb+srv://shop_app:Zx9kP2mQ7vLw4Rt8@cluster.example.test/shop_production",
  CLIENT_URL: "https://shop.example.test",
  SITE_URL: "https://shop.example.test",
  API_URL: "https://api.example.test/api",
  ALLOWED_ORIGINS: "https://shop.example.test,https://admin.example.test",
  TRUST_PROXY_HOPS: "1",
  BCRYPT_ROUNDS: "12",
  JWT_ACCESS_SECRET: ACCESS,
  JWT_REFRESH_SECRET: REFRESH,
  ALLOW_INDEXING: "true",
  SMTP_HOST: "smtp.example.test",
  SMTP_USER: "buyza",
  SMTP_PASS: "mail-provider-secret-long-enough",
  EMAIL_FROM: "Buyza <orders@shop.example.test>",
  ADMIN_EMAIL: "owner@shop.example.test",
  STORE_NAME: "Buyza",
  RECAPTCHA_SECRET: "recaptcha-secret-value-abcdefghij",
  CLOUDINARY_URL: "cloudinary://123456789012345:AbCdEfGhIjKlMnOpQrStUvWxYz1@mycloud",
};

describe("environment validation", () => {
  test("accepts production config with explicit HTTPS origins and proxy hops", () => {
    const config = parseEnvironment(productionConfig);

    expect(config.allowedOrigins).toEqual([
      "https://shop.example.test",
      "https://admin.example.test",
    ]);
    expect(config.trustProxyHops).toBe(1);
  });

  test("accepts an optional HTTPS Sentry DSN and rejects an insecure production DSN", () => {
    const dsn = "https://publickey@o123.ingest.sentry.io/456";
    expect(parseEnvironment({ ...productionConfig, SENTRY_DSN: dsn }).sentryDsn).toBe(dsn);
    expect(() => parseEnvironment({ ...productionConfig, SENTRY_DSN: dsn.replace("https:", "http:") })).toThrow(
      /SENTRY_DSN/
    );
  });

  test("rejects weak secrets and insecure production URLs without printing values", () => {
    const config = {
      ...productionConfig,
      JWT_ACCESS_SECRET: "short",
      JWT_REFRESH_SECRET: "short",
      SITE_URL: "http://shop.example.test",
    };

    let message = "";
    try {
      parseEnvironment(config);
    } catch (error) {
      message = error.message;
    }

    expect(message).toContain("JWT_ACCESS_SECRET");
    expect(message).toContain("JWT_REFRESH_SECRET");
    expect(message).toContain("SITE_URL");
    expect(message).not.toContain("private-short-value");
  });

  describe("safe environment reporting", () => {
    test("validation summaries never include secret values", () => {
      const result = parseEnv(productionConfig);
      expect(result.errors).toEqual([]);
      const text = JSON.stringify([result, describeEnv(result)]);
      for (const secret of [ACCESS, REFRESH, "Zx9kP2mQ7vLw4Rt8", "mail-provider-secret-long-enough"]) {
        expect(text).not.toContain(secret);
      }
      expect(text).toContain("mongodb+srv://shop_app:***@");
    });

    test("production and staging databases cannot be mixed", () => {
      const staging = {
        ...productionConfig,
        APP_ENV: "staging",
        EMAIL_REDIRECT_TO: "qa@shop.example.test",
        ALLOW_INDEXING: "false",
        MONGO_URI: "mongodb+srv://shop_app:Zx9kP2mQ7vLw4Rt8@cluster.example.test/shop_staging",
      };
      expect(parseEnv(staging).errors).toEqual([]);
      expect(parseEnv({ ...staging, MONGO_URI: productionConfig.MONGO_URI }).errors.map((issue) => issue.name)).toContain(
        "MONGO_URI"
      );
      expect(parseEnv({ ...productionConfig, MONGO_URI: staging.MONGO_URI }).errors.map((issue) => issue.name)).toContain(
        "MONGO_URI"
      );
    });

    test("local missing secrets are randomized and test mode stays quiet", () => {
      const local = parseEnv({
        NODE_ENV: "development",
        MONGO_URI: "mongodb://127.0.0.1:27017/shop_dev",
      });
      expect(local.ok).toBe(true);
      expect(local.defaults.JWT_ACCESS_SECRET).toMatch(/^[a-f0-9]{96}$/);
      expect(local.defaults.JWT_REFRESH_SECRET).not.toBe(local.defaults.JWT_ACCESS_SECRET);
      expect(parseEnv({ NODE_ENV: "test" }).warnings).toEqual([]);
    });

    test("loadEnv rejects errors without including the invalid value", () => {
      const invalid = { ...productionConfig, JWT_ACCESS_SECRET: "SENTINEL-short" };
      expect(() => loadEnv(invalid, { log: { warn() {} } })).toThrow(ConfigError);
      try {
        loadEnv(invalid, { log: { warn() {} } });
      } catch (error) {
        expect(error.message).toContain("JWT_ACCESS_SECRET");
        expect(error.message).not.toContain("SENTINEL");
      }
    });

    test("server example documents every supported environment variable", async () => {
      const fs = await import("node:fs");
      const text = fs.readFileSync(new URL("../.env.example", import.meta.url), "utf8");
      for (const name of KNOWN_VARS) {
        expect(new RegExp(`^#?\\s*${name}=`, "m").test(text)).toBe(true);
      }
      expect(parseEnv(dotenv.parse(text)).errors).toEqual([]);
    });

    test("accepts either a Cloudinary URL or all three separate values", () => {
      const split = {
        ...productionConfig,
        CLOUDINARY_URL: undefined,
        CLOUDINARY_CLOUD_NAME: "mycloud",
        CLOUDINARY_API_KEY: "123456789012345",
        CLOUDINARY_API_SECRET: "AbCdEfGhIjKlMnOpQrStUvWxYz1",
      };
      expect(parseEnv(split).errors).toEqual([]);
      expect(parseEnv({ ...split, CLOUDINARY_API_SECRET: undefined }).errors.map((issue) => issue.name)).toContain(
        "CLOUDINARY_CLOUD_NAME"
      );
    });
  });

  test("rejects origins containing paths", () => {
    expect(() =>
      parseEnvironment({
        ...productionConfig,
        ALLOWED_ORIGINS: "https://shop.example.test/store",
      })
    ).toThrow(/ALLOWED_ORIGINS/);
  });
});
