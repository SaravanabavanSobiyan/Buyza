import Product from "../models/Product.js";
import { indexingAllowed, getSiteUrl } from "../config/site.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const escapeHtml = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });

const plainText = (value, limit) =>
  String(value ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, limit);

const safeImageUrl = (value) => {
  if (!value) return null;
  try {
    const image = new URL(value);
    if (image.protocol !== "https:" || image.username || image.password) return null;
    return image.href;
  } catch {
    return null;
  }
};

export const shareProduct = asyncHandler(async (req, res) => {
  const product = await Product.findOne({
    slug: req.params.slug,
    isActive: true,
    isDeleted: false,
  })
    .select("name slug description images seo")
    .lean();

  if (!product) throw new ApiError(404, "Product not found");

  const siteUrl = getSiteUrl();
  const canonicalUrl = new URL(
    `/products/${encodeURIComponent(product.slug)}`,
    `${siteUrl}/`
  ).href;
  const title = plainText(product.seo?.title || product.name, 160);
  const description = plainText(product.seo?.description || product.description, 240);
  const imageUrl = safeImageUrl(product.images?.[0]?.url);
  const escapedTitle = escapeHtml(title);
  const escapedDescription = escapeHtml(description);
  const escapedCanonicalUrl = escapeHtml(canonicalUrl);
  const escapedImageUrl = imageUrl ? escapeHtml(imageUrl) : null;
  const indexing = indexingAllowed() ? "index,follow" : "noindex,nofollow";

  res
    .set("Cache-Control", "public, max-age=300, stale-while-revalidate=600")
    .set("Vary", "User-Agent")
    .type("html").send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="${indexing}">
    <title>${escapedTitle}</title>
    <meta name="description" content="${escapedDescription}">
    <link rel="canonical" href="${escapedCanonicalUrl}">
    <meta property="og:type" content="product">
    <meta property="og:title" content="${escapedTitle}">
    <meta property="og:description" content="${escapedDescription}">
    <meta property="og:url" content="${escapedCanonicalUrl}">
    ${escapedImageUrl ? `<meta property="og:image" content="${escapedImageUrl}">` : ""}
    <meta name="twitter:card" content="${escapedImageUrl ? "summary_large_image" : "summary"}">
    <meta name="twitter:title" content="${escapedTitle}">
    <meta name="twitter:description" content="${escapedDescription}">
    ${escapedImageUrl ? `<meta name="twitter:image" content="${escapedImageUrl}">` : ""}
  </head>
  <body><p>${escapedTitle}</p></body>
</html>`);
});
