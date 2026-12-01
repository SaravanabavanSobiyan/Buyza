import { afterEach, describe, expect, test, vi } from "vitest";
import {
  buildPayload,
  defaultEndpoint,
  defaultSampleRate,
  initVitals,
  normalizeVitalsPath,
  postVital,
  privacyOptOut,
  rateMetric,
} from "./vitals.js";

afterEach(() => vi.unstubAllGlobals());

describe("normalizeVitalsPath", () => {
  test.each([
    ["/", "/"],
    ["/products?category=x", "/products"],
    ["/products/blue-hoodie#reviews", "/products/:slug"],
    ["/orders/ORD-2026-123", "/orders/:id"],
    ["/reset-password/SECRET-TOKEN", "/reset-password/:token"],
    ["/admin/customers/1", "/admin"],
    ["//products//x/", "/products/:slug"],
    ["/unknown/SECRET", "/other"],
  ])("%s becomes %s", (path, expected) => expect(normalizeVitalsPath(path)).toBe(expected));

  test("never includes query strings, tokens or order numbers", () => {
    const values = ["/reset-password/SECRET", "/orders/ORD-SECRET", "/products/SECRET?token=x"].map(normalizeVitalsPath);
    expect(values.join(" ")).not.toContain("SECRET");
  });
});

describe("payload, thresholds and privacy", () => {
  test.each([
    ["LCP", 2500, "good"],
    ["LCP", 2501, "needs-improvement"],
    ["INP", 501, "poor"],
    ["CLS", 0.1, "good"],
  ])("%s at %s has the expected rating", (name, value, rating) => expect(rateMetric(name, value)).toBe(rating));

  test("sends only an allow-listed metric and normalized page name", () => {
    expect(buildPayload(
      { name: "LCP", value: 2431.7, rating: "good", navigationType: "navigate", id: "private" },
      { path: "/products/item?secret=x", connection: "4g" },
    )).toEqual({ name: "LCP", value: 2432, rating: "good", path: "/products/:slug", nav: "navigate", conn: "4g" });
    expect(buildPayload({ name: "FID", value: 1 }, { path: "/" })).toBeNull();
    expect(buildPayload({ name: "CLS", value: Infinity }, { path: "/" })).toBeNull();
  });

  test("respects DNT and GPC", () => {
    expect(privacyOptOut({ doNotTrack: "1" })).toBe(true);
    expect(privacyOptOut({ globalPrivacyControl: true })).toBe(true);
    expect(privacyOptOut({})).toBe(false);
  });

  test("uses explicit setting or API path and validates sampling defaults", () => {
    expect(defaultEndpoint({ VITE_API_URL: "https://api.shop.lk/api/" })).toBe("https://api.shop.lk/api/vitals");
    expect(defaultEndpoint({ VITE_VITALS: "false", VITE_API_URL: "/api" })).toBeNull();
    expect(defaultEndpoint({ VITE_VITALS_URL: "/vitals" })).toBe("/vitals");
    expect(defaultSampleRate({ VITE_VITALS_SAMPLE: "0.25" })).toBe(0.25);
    expect(defaultSampleRate({ VITE_VITALS_SAMPLE: "2" })).toBe(1);
  });
});

describe("postVital and initVitals", () => {
  const fakeLib = () => {
    const handlers = {};
    const register = (name) => (callback) => { handlers[name] = callback; };
    return {
      handlers,
      lib: { onCLS: register("CLS"), onFCP: register("FCP"), onINP: register("INP"), onLCP: register("LCP"), onTTFB: register("TTFB") },
    };
  };

  test("posts without cookies and keeps the request alive", async () => {
    const fetchMock = vi.fn().mockResolvedValue({});
    vi.stubGlobal("fetch", fetchMock);
    await postVital("/api/vitals", { name: "LCP" });
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: "POST", keepalive: true, credentials: "omit" });
  });

  test("registers measurements but never loads on opt-out, no endpoint, or an admin page", async () => {
    const load = vi.fn().mockResolvedValue(fakeLib().lib);
    expect(await initVitals({ endpoint: null, load })).toBe(false);
    expect(await initVitals({ endpoint: "/api/vitals", nav: { doNotTrack: "1" }, load })).toBe(false);
    expect(await initVitals({ endpoint: "/api/vitals", getPath: () => "/admin/orders", load })).toBe(false);
    expect(load).not.toHaveBeenCalled();
  });

  test("reports allow-listed values and skips admin navigation", async () => {
    const { handlers, lib } = fakeLib();
    const send = vi.fn().mockResolvedValue(undefined);
    let path = "/products/hoodie?token=private";
    await expect(initVitals({
      endpoint: "/api/vitals",
      sampleRate: 1,
      random: () => 0,
      nav: { connection: { effectiveType: "4g" } },
      getPath: () => path,
      send,
      load: async () => lib,
    })).resolves.toBe(true);
    handlers.LCP({ name: "LCP", value: 1800, rating: "good" });
    expect(send).toHaveBeenCalledWith("/api/vitals", { name: "LCP", value: 1800, rating: "good", path: "/products/:slug", conn: "4g" });
    path = "/admin";
    handlers.INP({ name: "INP", value: 100 });
    expect(send).toHaveBeenCalledOnce();
    expect(JSON.stringify(send.mock.calls)).not.toContain("private");
  });
});
