import request from "supertest";
import app from "../src/app.js";
import { makeProduct, startDb, stopDb } from "./helpers.js";

beforeAll(startDb);
afterAll(stopDb);

describe("product share metadata", () => {
  const previousSiteUrl = process.env.SITE_URL;
  const previousIndexing = process.env.ALLOW_INDEXING;

  beforeEach(() => {
    process.env.SITE_URL = "https://shop.example.test";
    process.env.ALLOW_INDEXING = "false";
  });

  afterAll(() => {
    if (previousSiteUrl === undefined) delete process.env.SITE_URL;
    else process.env.SITE_URL = previousSiteUrl;
    if (previousIndexing === undefined) delete process.env.ALLOW_INDEXING;
    else process.env.ALLOW_INDEXING = previousIndexing;
  });

  test("renders escaped metadata for an active, published product", async () => {
    await makeProduct({
      slug: "summer-mug",
      name: "Summer & Sun Mug",
      description: "<p>Lightweight, handmade & durable.</p>",
      images: [{ url: "https://res.cloudinary.com/buyza/image/upload/mug.jpg" }],
      seo: { title: 'Summer "Sun" Mug', description: "A & B <strong>handmade</strong>" },
    });

    const response = await request(app).get("/api/products/summer-mug/share");

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toMatch(/text\/html/);
    expect(response.headers["cache-control"]).toContain("max-age=300");
    expect(response.headers.vary).toBe("User-Agent");
    expect(response.text).toContain("<title>Summer &quot;Sun&quot; Mug</title>");
    expect(response.text).toContain('name="robots" content="noindex,nofollow"');
    expect(response.text).toContain("A &amp; B handmade");
    expect(response.text).toContain("https://res.cloudinary.com/buyza/image/upload/mug.jpg");
    expect(response.text).toContain('content="https://shop.example.test/products/summer-mug"');
    expect(response.text).not.toContain("<strong>");
  });

  test.each([
    ["draft", { isActive: false, isDeleted: false }],
    ["deleted", { isActive: true, isDeleted: true }],
  ])("does not share %s products", async (slug, state) => {
    await makeProduct({ slug: `private-${slug}`, ...state });

    const response = await request(app).get(`/api/products/private-${slug}/share`);

    expect(response.status).toBe(404);
    expect(response.text).not.toContain("<meta");
  });
});
