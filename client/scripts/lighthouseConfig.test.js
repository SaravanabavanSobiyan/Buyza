import { createRequire } from "node:module";
import { describe, expect, test } from "vitest";

const { buildConfig } = createRequire(import.meta.url)("./lighthouseConfig.cjs");
const urls = (config) => config.ci.collect.url;
const assertions = (config) => config.ci.assert.assertions;

describe("Lighthouse configuration", () => {
  test("collects home, listing and an optional product for three median runs", () => {
    const config = buildConfig({ LH_BASE_URL: "https://shop.test///", LH_PRODUCT_PATH: "/products/blue-hoodie" });
    expect(urls(config)).toEqual([
      "https://shop.test/",
      "https://shop.test/products",
      "https://shop.test/products/blue-hoodie",
    ]);
    expect(config.ci.collect.numberOfRuns).toBe(3);
    expect(config.ci.upload.target).toBe("filesystem");
  });

  test.each(["", "shop.test", "ftp://shop.test", "https://shop.test/path", "https://u:p@shop.test"])(
    "rejects unsafe or invalid site address %s",
    (base) => expect(() => buildConfig({ LH_BASE_URL: base })).toThrow(/LH_BASE_URL/),
  );

  test.each(["products/x", "//evil.test/x", "/products/x?token=private"])(
    "rejects invalid product path %s",
    (path) => expect(() => buildConfig({ LH_BASE_URL: "https://shop.test", LH_PRODUCT_PATH: path })).toThrow(/LH_PRODUCT_PATH/),
  );

  test("requires indexability only when explicitly testing production", () => {
    expect(assertions(buildConfig({ LH_BASE_URL: "https://shop.test" }))["is-crawlable"]).toBe("off");
    expect(assertions(buildConfig({ LH_BASE_URL: "https://shop.test", LH_EXPECT_INDEXABLE: "true" }))["is-crawlable"]).toBe("error");
    expect(() => buildConfig({ LH_BASE_URL: "https://shop.test", LH_EXPECT_INDEXABLE: "yes" })).toThrow(/LH_EXPECT_INDEXABLE/);
    expect(assertions(buildConfig({ LH_BASE_URL: "https://shop.test" }))["cumulative-layout-shift"][0]).toBe("error");
  });
});
