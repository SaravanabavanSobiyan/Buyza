import { describe, expect, test } from "vitest";
import { buildResourceHints, resourceHints } from "./resourceHints.js";

const select = (tags, rel) => tags.filter((tag) => tag.attrs.rel === rel).map((tag) => tag.attrs.href);
const find = (tags, rel, href) => tags.find((tag) => tag.attrs.rel === rel && tag.attrs.href === href);

describe("resource hints", () => {
  test("preconnects to external API and image hosts without exposing credentials or paths", () => {
    const tags = buildResourceHints({
      VITE_API_URL: "https://user:secret@api.shop.lk/api?key=x",
      VITE_SITE_URL: "https://www.shop.lk",
    });
    expect(find(tags, "preconnect", "https://api.shop.lk").attrs.crossorigin).toBe(true);
    expect(select(tags, "preconnect")).toContain("https://res.cloudinary.com");
    expect(JSON.stringify(tags)).not.toMatch(/secret|user|key=x|api\.shop\.lk\/api/);
  });

  test("does not hint relative or same-origin APIs, and supports disabling the image host", () => {
    expect(select(buildResourceHints({ VITE_API_URL: "/api", VITE_IMAGE_ORIGIN: "none" }), "preconnect")).toEqual([]);
    expect(select(buildResourceHints({ VITE_API_URL: "https://shop.lk/api", VITE_SITE_URL: "https://shop.lk" }), "preconnect")).toEqual([
      "https://res.cloudinary.com",
    ]);
  });

  test("ignores invalid protocols and deduplicates hosts", () => {
    expect(buildResourceHints({ VITE_API_URL: "javascript:alert(1)", VITE_IMAGE_ORIGIN: "https://res.cloudinary.com/path" })).toHaveLength(2);
    expect(select(buildResourceHints({ VITE_API_URL: "https://res.cloudinary.com/api" }), "preconnect")).toEqual([
      "https://res.cloudinary.com",
    ]);
  });

  test("returns Vite HTML head tags", () => {
    expect(resourceHints({ env: { VITE_API_URL: "https://api.shop.lk/api" } }).transformIndexHtml.handler()).toEqual(
      buildResourceHints({ VITE_API_URL: "https://api.shop.lk/api" }),
    );
  });
});
