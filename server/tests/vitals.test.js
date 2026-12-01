import { afterEach, jest, test, describe, expect } from "@jest/globals";
import request from "supertest";
import app from "../src/app.js";

const ORIGIN = "https://shop.test";
const valid = { name: "LCP", value: 2100, rating: "good", path: "/products/:slug", nav: "navigate", conn: "4g" };
const post = (body) => request(app).post("/api/vitals").set("Origin", ORIGIN).send(body);
const lines = (spy) => spy.mock.calls.map(([line]) => line).filter((line) => typeof line === "string" && line.includes('"level":"vitals"'));

afterEach(() => {
  jest.restoreAllMocks();
  process.env.DISABLE_RATE_LIMITS = "true";
});

describe("POST /api/vitals", () => {
  test("accepts a safe measurement and logs only its allow-listed fields", async () => {
    const log = jest.spyOn(console, "log").mockImplementation(() => {});
    const response = await post(valid);
    expect(response.status).toBe(204);
    expect(response.text).toBe("");
    expect(lines(log)).toHaveLength(1);
    expect(JSON.parse(lines(log)[0])).toMatchObject({
      level: "vitals", name: "LCP", value: 2100, path: "/products/:slug", nav: "navigate", conn: "4g",
    });
  });

  test.each([
    ["unknown metric", { ...valid, name: "FID" }],
    ["negative value", { ...valid, value: -1 }],
    ["impossible value", { ...valid, value: 700_000 }],
    ["string value", { ...valid, value: "2100" }],
    ["query string", { ...valid, path: "/products?private=x" }],
    ["log injection", { ...valid, path: "/a\n{\"level\":\"error\"}" }],
    ["unknown field", { ...valid, userId: "private" }],
  ])("rejects %s without logging", async (_label, payload) => {
    const log = jest.spyOn(console, "log").mockImplementation(() => {});
    expect((await post(payload)).status).toBe(400);
    expect(lines(log)).toHaveLength(0);
  });

  test("rejects disallowed origins and non-JSON bodies", async () => {
    expect((await request(app).post("/api/vitals").set("Origin", "https://evil.test").send(valid)).status).toBe(403);
    expect((await request(app).post("/api/vitals").set("Origin", ORIGIN).type("text/plain").send(JSON.stringify(valid))).status).toBe(415);
  });

  test("advertises a limit of 150 measurements per 15 minutes", async () => {
    jest.spyOn(console, "log").mockImplementation(() => {});
    process.env.DISABLE_RATE_LIMITS = "false";
    const send = () => request(app).post("/api/vitals").set("Origin", ORIGIN).set("x-rate-test-id", "vitals-limit").send(valid);
    const response = await send();
    expect(response.status).toBe(204);
    expect(response.headers["ratelimit-limit"]).toBe("150");
  });
});
