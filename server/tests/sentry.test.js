import { scrubSentryEvent } from "../src/config/sentry.js";

describe("Sentry event privacy", () => {
  test("removes query strings, cookies, request bodies, auth headers, and user data", () => {
    const event = {
      request: {
        url: "https://customer:private@shop.example.test/orders?token=private#receipt",
        headers: {
          authorization: "Bearer private",
          Cookie: "refreshToken=private",
          Accept: "application/json",
        },
        cookies: { refreshToken: "private" },
        data: { email: "customer@example.test" },
      },
      user: { id: "customer-id", email: "customer@example.test" },
    };

    expect(scrubSentryEvent(event)).toEqual({
      request: {
        url: "https://shop.example.test/orders",
        headers: { Accept: "application/json" },
      },
    });
  });
});
