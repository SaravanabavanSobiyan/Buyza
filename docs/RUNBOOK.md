# Deployment and operations runbook

The approved staging direction is a Render API with a Vercel frontend, using
free tiers and no custom domain. Keep browser requests same-origin by proxying
`/api` through the Vercel frontend to Render; calling the Render hostname
directly would make the refresh cookie cross-site. This setup is for staging
only: free services can sleep, and the free database tier does not provide the
production backup guarantees required for go-live. The production domain is
not yet supplied. Do not enable production HSTS or indexing until HTTPS and
the live domain are verified.

The official pricing pages checked for this run list Render's smallest
always-on web service at $7/month, MongoDB Atlas Flex at $0.011/hour (up to
$30/month) and Dedicated starting at $56.94/month, and Resend's free
transactional tier at 3,000 emails/month with a 100/day limit. AWS S3 is
usage-priced. Vercel Hobby is $0/month but restricted to personal or
non-commercial use; a commercial storefront requires an eligible paid plan
(Pro was listed at $20/month when checked). Verify current terms, prices, and
usage limits before production.
Verify current region-specific totals, taxes, and backup availability in
provider dashboards before provisioning:
[Vercel](https://vercel.com/pricing),
[Vercel Hobby terms](https://vercel.com/legal/terms#hobby-plan),
[Render](https://render.com/pricing),
[Atlas](https://www.mongodb.com/pricing),
[Resend](https://resend.com/pricing),
[S3](https://aws.amazon.com/s3/pricing/).

## Pre-deploy

- Provision separate staging and production services and secret sets.
- Use a paid, always-on API service in a region near Sri Lanka. Confirm current
  provider pricing and outbound-IP behavior before provisioning.
- Use MongoDB Atlas Flex or M10+ for production backups. Give the API a
  least-privilege database user, TLS, and the smallest practical network
  allowlist.
- Configure `NODE_ENV=production`, an explicit `APP_ENV`, a named environment-
  specific `MONGO_URI`, distinct 32+ character JWT secrets, HTTPS `SITE_URL`,
  `CLIENT_URL`, `API_URL`, exact `ALLOWED_ORIGINS`, and the correct proxy hops.
  The API refuses production startup if SMTP, sender/admin email, reCAPTCHA, or
  Cloudinary settings are missing. Set `ENABLE_HSTS=true` only after HTTPS is
  confirmed.
- For a staging service use `APP_ENV=staging`, a `shop_staging` database,
  `EMAIL_REDIRECT_TO` set to a mailbox you control, and
  `ALLOW_INDEXING=false`. Production must not set `EMAIL_REDIRECT_TO`.
- Build the client with `VITE_API_URL`, `VITE_SITE_URL`, and
  `VITE_ALLOW_INDEXING`. VITE variables are public and require a rebuild when
  changed.
- For production Vercel, use root directory `client`, set `BUYZA_API_ORIGIN`
  to the Render API origin with no `/api` suffix, and set `VITE_API_URL`,
  `VITE_SITE_URL`, and `VITE_ALLOW_INDEXING=true` in the Production build
  environment. Set `VITE_ALLOW_INDEXING=false` for Preview. Redeploy after
  changing any `VITE_` variable. The checked-in `client/vercel.json` proxies
  `/api/*`, routes sitemap and robots to the API, enforces CSP, keeps hashed
  assets immutable, and sends product links to the API metadata route only
  for recognized social/link-preview user agents.
- Configure production SMTP with Resend (`smtp.resend.com`, port `465`, user
  `resend`, and the provider API key as `SMTP_PASS`). Set `EMAIL_FROM` only to
  a sender on a verified domain. Keep `EMAIL_REDIRECT_TO` staging-only.
- Add `SENTRY_DSN` to Render and `VITE_SENTRY_DSN` to Vercel Production and
  Preview build environments only after creating the corresponding Sentry
  projects. Reporting remains off when either DSN is absent.
- Create the GitHub `production` environment and configure the encrypted S3
  backup variables and secret described in
  [BACKUP_RESTORE.md](./BACKUP_RESTORE.md). Configure an S3 lifecycle expiry
  policy and perform a restore test into a temporary Atlas cluster before
  go-live.

## Deploy and verify

1. Create the Render staging service from the repository's root `render.yaml`.
   The blueprint deploys `server` with `npm ci` and `node src/server.js`, creates
   distinct JWT secrets, and asks for the staging Atlas `MONGO_URI` and
   `EMAIL_REDIRECT_TO`. Use a database dedicated to staging. The current
   storefront origin is `https://buyza-pi.vercel.app`; verify that value is
   present in `SITE_URL`, `CLIENT_URL`, and `ALLOWED_ORIGINS`. `API_URL` should
   be the Render service URL ending in `/api`. Do not paste credentials into
   source control or chat.
2. Set `BUYZA_API_ORIGIN` in the Vercel project's server-side environment
   variables to the Render service origin (for example,
   `https://buyza-api.onrender.com`), with no path or trailing slash. The
   `client/api/[...path].js` function forwards `/api/*` requests through the
   Vercel origin so auth cookies remain same-origin. Set the Vercel project
   root directory to `client`; the SPA fallback must exclude `/api/*` so it
   does not serve `index.html` for backend requests. This free deployment is
   staging: set `VITE_ALLOW_INDEXING=false` in Vercel, including its Production
   scope, until a separate production storefront is approved.
3. Configure the Render health probe to `GET /health`; it returns success only
   after a MongoDB ping succeeds and does not expose database details.
4. Deploy the client with `npm ci` and `npm run build`. Keep Vercel's SPA
   fallback and configure security/cache headers appropriate to the selected
   host.
5. Verify HTTPS, CORS, cookies, login/refresh/logout, a guest COD order, email
   delivery, uploads, sitemap, robots, and the CI status.
6. Keep one API instance until hosting, database, and worker behavior have been
   validated. Graceful shutdown stops accepting requests, stops the email
   scheduler, waits for an active worker tick, and closes MongoDB.

## Domain, email, and monitoring

- The custom domain has not been supplied yet. After purchase, add the exact
  `www` and optional API records shown by Vercel and Render, redirect the apex
  domain to `www`, and wait for DNS and automatic certificates to finish.
  Keep the Vercel `/api` proxy unless the API subdomain has been configured
  with exact CORS origins and verified same-site cookies.
- Set `SITE_URL`, `CLIENT_URL`, and `ALLOWED_ORIGINS` to the verified
  production storefront origin. `TRUST_PROXY` must match the host's proxy
  depth. Force HTTPS on both hosts; only then set `ENABLE_HSTS=true`.
- In Resend, verify the sender domain and publish the exact SPF, DKIM, and
  DMARC records Resend supplies. Start DMARC at monitoring (`p=none`), inspect
  reports, then tighten policy after legitimate senders pass. Use a domain
  mailbox in `EMAIL_FROM`; never use a personal Gmail From address.
- Add an UptimeRobot (or equivalent) monitor for each deployed API's
  `/health`, at five-minute intervals, with both down and recovery email
  alerts. Sentry projects can use the free Developer plan; monitor quota and
  alert settings in its dashboard.

## Staging acceptance before production

1. Keep Vercel Preview indexing false and Render `APP_ENV=staging`,
   `ALLOW_INDEXING=false`, a separate staging database, and
   `EMAIL_REDIRECT_TO` pointed at a controlled mailbox.
2. Verify `/health` is 200 with the staging database available; temporarily
   break staging DB connectivity only if you can restore it immediately, then
   confirm `/health` is a generic 503 without connection details.
3. Check HTTPS, security headers, login/refresh/logout after a reload,
   product/cart/order deep-link refresh, uploads, `sitemap.xml`, and
   `robots.txt`. Confirm staging robots disallow indexing.
4. Verify `/assets/*` cache for a year and HTML does not remain cached across
   deployments. Use a social crawler User-Agent on a published product URL and
   check the returned Open Graph tags; a normal browser User-Agent must still
   receive the SPA.
5. Place only test orders and confirm all staging email is redirected. Run a
   test error through Sentry, trigger the uptime monitor, and verify both down
   and recovery notifications.
6. Only after every staging check passes, repeat with isolated production
   secrets and database. Do not deliberately break the live production
   environment or credentials to test rollback.

## Initial administrator

Do not create a default admin password or store one in environment variables.
Run `npm run create-admin -- --email owner@example.com --name "Shop Owner"` in
the server directory from a real terminal with the target `MONGO_URI` set
privately. The script prints a redacted target, asks you to confirm the
database name, and reads the password without echoing it. Use the script only
to create the first administrator; promote existing users through the admin
role-management page.

## Rollback

1. Record the current deployment and database migration/seed state.
2. Roll the API and client back to the last known-good commit using the host's
   deployment history.
3. Do not restore an older database snapshot over live orders without owner
   approval. If data recovery is needed, restore to a temporary cluster first.
4. Verify `/health`, a read-only catalog request, and the order flow after
   rollback; notify the owner and record the incident.

## Backups and restore

- Enable Atlas automated backups on the selected paid tier.
- Configure and manually run the weekly encrypted S3 workflow in
  [BACKUP_RESTORE.md](./BACKUP_RESTORE.md). Keep its Atlas user read-only,
  storage private, and AWS permissions prefix-limited.
- Restore a recent backup into a temporary cluster before launch and
  periodically thereafter. Compare product, user, and order counts, verify
  representative records, and record restore duration.
- Keep backup credentials separate from the API database user.

## Incident checks

- If `/health` fails, inspect API logs and Atlas connectivity/availability.
- If login fails, check environment configuration, secret changes, cookies,
  CORS origins, and proxy-hop configuration without logging secret values.
- Request handling rejects MongoDB operators, dotted keys, and prototype keys
  before route handlers; input schemas keep database filters application-owned.
  Do not enable global Mongoose `sanitizeFilter` without reworking trusted
  query operators and rerunning the full suite.
- If emails fail, check the outbox state, SMTP provider status, sender-domain
  authentication, and provider credentials.
- If uploads fail, check Cloudinary credentials, provider status, and upload
  limits.
- Rotate exposed credentials immediately and invalidate JWT sessions when
  either JWT secret is changed.

Keep the provider dashboard, deployment URLs, DNS records, secret locations,
on-call contact, and rollback commit in the private operations record.
