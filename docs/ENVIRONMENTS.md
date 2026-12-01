# Environments

| | Development | Staging | Production |
|---|---|---|---|
| `APP_ENV` / `NODE_ENV` | development / development | staging / production | production / production |
| Purpose | local development | full copy for testing | live shop |
| Frontend | `http://localhost:5173` | `https://buyza-pi.vercel.app` (staging storefront) | production domain not configured |
| API | `http://localhost:5000` | `https://buyza-api.onrender.com` (free Render service) | production API not configured |
| Database | `shop_dev` | `shop_staging`, own user | `shop_production`, own user |
| Email | Ethereal test inbox | all messages redirected | customer delivery |
| Indexing | blocked | blocked | enable only after launch approval |

## Rules enforced by the API at startup

- Deployed environments require a MongoDB URI, access and refresh JWT keys, HTTPS site/client/API addresses, exact allowed origins, SMTP, sender/admin email, reCAPTCHA, and Cloudinary configuration.
- JWT and provider secrets must be long, non-placeholder, and unique. Access keys use `JWT_ACCESS_SECRET`; `JWT_SECRET` is accepted only as a migration alias.
- Production may not use a database name containing `dev`, `test`, `stage`, `local` or `qa`; staging may not use a production-named database.
- `DISABLE_RATE_LIMITS` and `DISABLE_CONTACT_LIMIT` cannot be true on a deployed site.
- Staging requires `EMAIL_REDIRECT_TO` and `ALLOW_INDEXING=false`. Production refuses `EMAIL_REDIRECT_TO`.
- Startup diagnostics show redacted database details and secret lengths, never secret contents.

## Changing settings

1. Add the name and validation to `KNOWN_VARS` and `server/src/config/env.js`.
2. Document it in `server/.env.example`; a server test checks that every known variable is listed.
3. Configure the staging host first, then production, before deploying code that requires it.
4. Keep each environment on separate database credentials, JWT secrets, email credentials, Cloudinary credentials, and reCAPTCHA keys.

Buyza's current free Render/Vercel blueprint is staging only. Production hosting, a custom domain, and paid database backups are not configured. The actual host values remain private dashboard settings; do not put them in Git or chat.
