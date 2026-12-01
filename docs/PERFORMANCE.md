# Performance

## Targets

| Measure | Target | Check |
|---|---:|---|
| Lighthouse performance | 80+ (aim for 90) | Weekly workflow and before launch |
| Accessibility, best practices, SEO | 90+ | Weekly workflow |
| Largest Contentful Paint | Under 2.5 s | Lighthouse and real visits |
| Cumulative Layout Shift | Under 0.1 | Lighthouse and real visits |
| Interaction to Next Paint | Under 200 ms | Real visits |
| First-load JavaScript | Under 170 KB gzip | Every build |

## Build and inspect

- `cd client; npm run build` prints `[perf]` sizes and fails on page-only chart or CAPTCHA libraries in first-load code. `PERF_BUDGET=error` also makes the 230 KB JavaScript and 60 KB CSS hard limits fail the build.
- `cd client; npm run analyze` builds a treemap at `client/stats/bundle.html` and opens it. Confirm Recharts remains in an admin/lazy chunk. Vite 8 uses Rolldown, so this project deliberately does not use the older `manualChunks` configuration; Vite's normal dynamic-import splitting is retained.
- Set `PERF_BUDGET=error` for Vercel Production and Preview. CI already uses error mode.
- Before and after a substantial change, compare the `[perf]` report. The initial-load calculation includes every statically imported chunk and excludes dynamic imports.

## Delivery checks

- Vercel serves hashed `/assets/` files with a one-year immutable cache policy, and named public images/icons with one-day caching. `index.html` remains revalidated on each visit so new deployments appear promptly.
- API and Cloudinary preconnect hints are generated from `VITE_API_URL` and `VITE_IMAGE_ORIGIN`. `VITE_IMAGE_ORIGIN=none` disables the image hint. The app uses system fonts and makes no Google Fonts request.
- Product pages preload on product-card hover, focus, or touch. Reviews load when their reserved section approaches the viewport; `/products/:slug#reviews` reveals the section immediately.
- The browser compresses supported JPG, PNG, and WebP uploads before sending them. The server independently applies Cloudinary dimension limits; it does not trust browser resizing.

## Real-user measurements

The client sends only LCP, CLS, INP, FCP, TTFB, a normalized page label, and an allow-listed navigation/connection type. It sends no account identifier or URL query/token, omits cookies, skips admin pages, and respects Do Not Track and Global Privacy Control. Disable it with `VITE_VITALS=false`; choose a sample between 0 and 1 with `VITE_VITALS_SAMPLE`.

The API writes one sanitized JSON log line per accepted measurement and skips access logging for `/api/vitals`. After real traffic, copy the `"level":"vitals"` lines into a local file and run:

```powershell
node server/scripts/summarize-vitals.js < vitals.log
```

The report groups by page and shows the 75th percentile. A page needs roughly 100 visits before its numbers are useful.

## Lighthouse

The GitHub Actions workflow runs weekly against `LIGHTHOUSE_URL` and optionally `LIGHTHOUSE_PRODUCT_PATH` repository variables. Set `LIGHTHOUSE_INDEXABLE=true` only for production. You can also run it from Actions → Lighthouse → Run workflow, supplying a staging URL and leaving indexability false. Lighthouse reports are kept as downloadable artifacts for 30 days.

The mobile run uses three visits and the median. Performance and LCP are warnings to account for lab variability; accessibility, best practices, SEO, and CLS are blocking checks. Staging is intentionally non-indexable, so its crawlability check is disabled.

## When a metric gets worse

| Symptom | Likely cause | Next step |
|---|---|---|
| First-load JavaScript grew | A new static import in a common route | Find it in the treemap and lazy-load page-only code |
| LCP is slow | Main image is lazy or too large | Prioritize the top image and verify Cloudinary resizing |
| CLS is high | Image dimensions missing or late content | Reserve layout space |
| Blocking time is high | Large library or list rendering at once | Paginate, memoize, or lazy-load |
| INP is slow | Slow click handlers or broad rerenders | Profile the interaction in Chrome DevTools |
