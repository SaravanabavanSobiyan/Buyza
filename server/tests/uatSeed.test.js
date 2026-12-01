import { assertUatSeedTarget, UAT_PRODUCTS } from "../scripts/seed-uat.js";

const validTarget = {
  nodeEnv: "production",
  appEnv: "staging",
  mongoUri: "mongodb+srv://uat:example@staging.example.test/buyza_staging",
  confirmStaging: true,
};

describe("UAT demo seed safeguards", () => {
  test("allows only an explicitly confirmed staging target", () => {
    expect(() => assertUatSeedTarget(validTarget)).not.toThrow();
    expect(() =>
      assertUatSeedTarget({ ...validTarget, appEnv: "production" })
    ).toThrow(/only run with NODE_ENV=production and APP_ENV=staging/);
    expect(() =>
      assertUatSeedTarget({ ...validTarget, confirmStaging: false })
    ).toThrow(/Pass --confirm-staging/);
  });

  test("rejects production-named database hosts and databases", () => {
    expect(() =>
      assertUatSeedTarget({
        ...validTarget,
        mongoUri: "mongodb+srv://uat:example@buyza-prod.example.test/buyza_staging",
      })
    ).toThrow(/Refusing to seed/);
    expect(() =>
      assertUatSeedTarget({
        ...validTarget,
        mongoUri: "mongodb+srv://uat:example@staging.example.test/buyza_production",
      })
    ).toThrow(/Refusing to seed/);
  });

  test("requires TLS for the staging database connection", () => {
    expect(() =>
      assertUatSeedTarget({
        ...validTarget,
        mongoUri: "mongodb://uat:example@staging.example.test/buyza_staging",
      })
    ).toThrow(/must use MongoDB TLS/);
  });

  test("rejects local database addresses", () => {
    expect(() =>
      assertUatSeedTarget({
        ...validTarget,
        mongoUri: "mongodb://uat:example@127.0.0.1/buyza_staging?tls=true",
      })
    ).toThrow(/requires a remote staging MongoDB host/);
  });

  test("provides 30-plus products, variants, out-of-stock, and draft samples", () => {
    expect(UAT_PRODUCTS.length).toBeGreaterThanOrEqual(30);
    expect(new Set(UAT_PRODUCTS.map((product) => product.category)).size).toBeGreaterThan(1);
    expect(UAT_PRODUCTS.some((product) => product.variants?.length > 0)).toBe(true);
    expect(UAT_PRODUCTS.some((product) => product.stock === 0)).toBe(true);
    expect(UAT_PRODUCTS.some((product) => product.isActive === false)).toBe(true);
  });
});
