# Secrets: inventory and rotation

Keep secrets in a password manager and private host dashboards only. Never put them in Git, chat, email, screenshots, or tickets. Enable two-step login for GitHub, Vercel, Render, MongoDB Atlas, Cloudinary, the email provider, and the domain registrar. Rotate credentials every 6–12 months, when access changes, and immediately after a suspected leak.

## Inventory

| Secret | Used by | Stored in | Effect of rotation |
|---|---|---|---|
| `MONGO_URI` | API | Render dashboard | Use a replacement Atlas user to avoid downtime |
| `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` | API sessions | Render dashboard | Previous-key settings allow a gradual rotation |
| `SMTP_PASS` | API email | Render dashboard | Email delivery pauses until redeploy |
| `RECAPTCHA_SECRET` and `VITE_RECAPTCHA_SITE_KEY` | Contact form | Render and Vercel | Update both and rebuild the client |
| `CLOUDINARY_API_SECRET` or `CLOUDINARY_URL` | Image uploads | Render dashboard | Uploads pause until redeploy |
| OAuth client secrets | Social sign-in | Render dashboard | Provider sign-in pauses until redeploy |
| GitHub/Vercel/Render/Atlas accounts | Operators | Password manager | Revoke access and rotate when a person leaves |

Record each actual owner, storage location, and last rotation date in your private password manager. Do not write secret values in this file.

## Rotation

### MongoDB

1. Add a new Atlas database user with `readWrite` access only to the matching Buyza database.
2. Update `MONGO_URI` privately in the API host and redeploy.
3. Verify `/health`, login, and a test order; then remove the old Atlas user.

### JWT keys

1. Generate distinct values with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.
2. Set `JWT_ACCESS_SECRET_PREVIOUS` to the old access key and `JWT_ACCESS_SECRET` to the new one. Do likewise for `JWT_REFRESH_SECRET_PREVIOUS` and `JWT_REFRESH_SECRET`. Redeploy.
3. Existing tokens remain valid during the overlap; new tokens use current keys.
4. After the longest token lifetime, remove both previous-key variables and redeploy.

If a JWT key may have leaked, do not set its previous-key variable; rotate immediately and invalidate existing sessions.

### Other providers

Create a replacement provider key, set it in the appropriate private dashboard, redeploy, and verify the feature before revoking the old key. For reCAPTCHA, update the public site key in Vercel and the server secret in Render together.

## If a secret leaks

1. Rotate it immediately; deleting a value from the latest commit does not remove it from history.
2. For database or JWT credentials, review Atlas access and recent admin activity.
3. Identify how it leaked and close that path. Record incident details privately.
4. Use Git history cleanup only after rotation and coordination with collaborators; force-pushing history requires explicit approval.

## Git safeguards

- Run `bash scripts/install-hooks.sh` once per development machine. Install
  Gitleaks locally to scan staged changes; the hook also blocks real `.env`
  files from being committed.
- The `Secret scan` GitHub Actions workflow scans pull requests and the full
  history on pushes to `main` and `develop`. Its output is configured to redact
  detected values.
- In GitHub repository settings, enable Secret scanning and push protection
  when the plan supports them. These account-level settings cannot be enabled
  by a repository commit.

## Offboarding

Remove access from GitHub, Vercel, Render, Atlas, Cloudinary, the email provider, and domain registrar on the person's last day. Rotate every secret they could access.
