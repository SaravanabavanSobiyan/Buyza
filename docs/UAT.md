# Buyza staging UAT

This is the execution plan for user acceptance testing. It is not evidence that
the tests have passed. Every row in [UAT_TEST_CASES.csv](./UAT_TEST_CASES.csv)
starts as `Not run`; record the tester, date, and issue link as work is done.

## Current gate

**UAT execution is blocked until staging is healthy.** On 2026-12-01,
`https://buyza-api.onrender.com/health` timed out after 120 seconds and the
Vercel `/api/health` and `/api/products` proxy endpoints returned 503. Recheck
these endpoints before starting a test round. Do not mark the environment,
checkout, or email cases as passed while the API is unavailable.

This UAT targets the existing Cash on Delivery (COD) checkout. Card payments
and payment-provider sandbox testing are out of scope until card payments are
implemented.

## Setup and safety

1. Use a staging deployment only. Confirm `NODE_ENV=production`,
   `APP_ENV=staging`, HTTPS, rate limits enabled, `ALLOW_INDEXING=false`,
   `VITE_ALLOW_INDEXING=false`, and the Vercel `/api` proxy configured to the
   staging Render service. Configure staging reCAPTCHA keys and the Vercel
   public site key. Keep staging credentials and secrets in provider
   dashboards, never in the workbook, issues, or chat.
2. Use a staging database with the same MongoDB transaction support and
   representative indexes as production. Do not copy real customer data unless
   it is irreversibly anonymized. Do not use production credentials or run
   seed/reset commands against production.
3. Configure the real staging SMTP provider and Cloudinary account. Staging
   currently supports `EMAIL_REDIRECT_TO`, which sends all queued email to one
   controlled mailbox and prefixes the original recipient in the subject.
   Functional email tests can use that mailbox. To verify delivery in several
   controlled Gmail, Outlook, or Yahoo inboxes and check SPF/DKIM/DMARC, only
   remove the redirect after confirming every test account uses an inbox the
   team controls; restore the redirect after the round.
4. Ensure staging has at least one active delivery method. The demo seeder
   checks for one but deliberately leaves shipping prices and methods unchanged.
5. From `server/`, run the staging-only catalog seeder in the staging service
   shell:

   ```sh
   npm run seed:uat -- --confirm-staging
   ```

   It requires `NODE_ENV=production`, `APP_ENV=staging`, a remote non-production
   MongoDB host/database, and the explicit confirmation flag. It upserts 32
   products under `UAT-` SKUs across three UAT categories, including variants,
   an active out-of-stock item, and a draft. It does not delete records, create
   users, or alter delivery methods. Rerunning it is safe for those UAT SKUs.
6. Create separate test accounts using controlled inboxes: customer A,
   customer B, staff, manager, admin, and a customer to block. Register customer
   accounts through the storefront; have the admin promote the staff and manager
   accounts. Block the final customer through the manager/admin customer
   workflow. Do not put passwords in the test sheet.
7. Record the deployed commit, Vercel/Render URLs, browser/device, tester, and
   date in the CSV. Use only test identities and UAT catalog data.

### Actual role rules in this codebase

Use these rules as the expected behavior; they are based on
[`permissions.js`](../server/src/constants/permissions.js) and the server route
guards. If business policy should differ, change the application permissions
and tests before treating a different result as expected.

| Role | Allowed | Must be refused |
| --- | --- | --- |
| Customer | Own profile, addresses, cart, COD orders, wishlist, and eligible reviews | Another customer's order or account data; staff/admin APIs |
| Staff | Admin entry, read orders/products/inventory, update valid order statuses, adjust inventory, mark eligible shipped/delivered COD orders paid | Cancel orders; write products/categories/brands; read/block customers; dashboard; staff roles; audit logs |
| Manager | Staff permissions plus cancel eligible orders, write products/categories/brands, read and block/unblock customers, read dashboard | Manage staff/roles; read audit logs |
| Admin | All application permissions, including staff/role management and audit logs | Change own role; demote/block the last active admin |

Customer cancellation is allowed only for `pending` and `processing` orders.
Order status progression is `pending → processing → shipped → delivered`.
Customer order lookup for another account should return 404. Revenue and average
order value exclude cancelled orders; cancelled orders remain visible in the
cancelled count.

## Bug tracking

After authenticating GitHub CLI with repository write access, run once from the
repository root:

```sh
node scripts/uat/setup-github.mjs
```

This creates or updates the `bug`, `P0`–`P3`, `area: checkout`,
`area: admin`, `area: auth`, `area: emails`, and `area: ui` labels, and creates
or reopens the `Launch` milestone. Use
`node scripts/uat/setup-github.mjs --dry-run` to preview without contacting
GitHub. The UAT issue form captures severity, area, steps, expected/actual
results, browser/device, environment, and sanitized evidence. An Actions
workflow applies the chosen severity and area labels on issue creation or edit.

Severity:

- **P0:** launch blocker; ordering, data, money, stock, or a security boundary
  is broken.
- **P1:** major customer or operator workflow is broken with no reasonable
  workaround.
- **P2:** minor behavior issue with a workaround.
- **P3:** cosmetic or low-impact issue.

Create issues for every failure. Include exact repro steps and sanitized
screenshots/logs; never include passwords, tokens, customer PII, or raw
database/provider responses. Fix every P0/P1 before sign-off. Triage P2/P3 with
the owner and schedule any deferred work.

## Test rounds

Run all cases in [UAT_TEST_CASES.csv](./UAT_TEST_CASES.csv). This is an
Excel-compatible CSV because no plan workbook was present in the repository;
import it as a new worksheet if the team has a separate workbook.

1. **Guest:** browse/search/filter/sort; inspect product pages and variants;
   verify cart persistence; complete guest COD checkout; inspect the success
   page and confirmation email; test contact, static, 404, account, and admin
   routes.
2. **Customer:** register/login/logout; test reset links and token expiry;
   edit profile and addresses; merge a guest cart; place COD orders; inspect
   order detail/invoice; cancel eligible orders and verify stock restoration;
   use wishlist; review only a delivered purchase, then edit/delete the review.
3. **Staff and manager:** test every allowed action and every refused action
   from the role table. Type restricted URLs directly and attempt the API
   operation with the lower-privilege account; a hidden button alone is not an
   access-control test.
4. **Admin:** exercise role assignment, customer block/unblock, product
   management, inventory, order processing, cash-received marking, and audit
   history. Verify self-role and last-active-admin safeguards.
5. **Blocked customer:** verify new login is refused with a clear message and
   an already authenticated session cannot continue making API requests.
6. **Edge cases:** two browsers competing for the last unit; double submit;
   network loss during checkout; expired login; browser back; Slow 3G; cart
   price change; product becoming draft; emoji/Sinhala/Tamil in names and
   addresses; duplicate email; and refresh/deep-link behavior on every major
   route.
7. **Access checks:** request another customer's order/invoice, admin routes
   as a customer, and altered customer/order/product IDs. Verify no private
   records leak and mutations are refused.
8. **Numbers:** place five COD orders and cancel two. Reconcile order totals,
   dashboard revenue/average order value, cancelled count, collected/outstanding
   amounts, and stock movement. Cancelled orders must not count as revenue;
   stock returns once, not twice.
9. **Email:** inspect every expected message in the configured controlled
   inboxes. When direct delivery to controlled provider inboxes is enabled,
   confirm SPF, DKIM, and DMARC pass and messages arrive in the inbox rather
   than spam.
10. **Devices:** repeat the core browse → cart → COD order journey on Chrome
    desktop, Firefox, Edge, iPhone Safari, Android Chrome, Samsung Internet, a
    small phone, a large phone, and a tablet. Check Gmail on desktop and mobile.
11. **Owner round:** the shop owner runs the checklist without coaching. Any
    point where they stop, need help, or cannot tell what to do becomes a bug.

### Automated checks after each fix batch

From `server/`:

```sh
npm run test:ci
npm run lint
```

From `client/`:

```sh
npm test
npm run lint
npm run build
```

After each fix batch, also repeat a quick staging purchase: browse, add one
in-stock UAT item, complete COD checkout, confirm email/order history, then
cancel an eligible order and verify stock restoration. Run all failed cases
again after their fix and repeat the complete journey for final acceptance.

## Exit gate and sign-off

Do not launch until all are true:

- No open P0 or P1 bugs; all recorded fixes have passing retests.
- Every required journey passes on the listed browser/device matrix.
- The database restore test from Part 5 has succeeded into a temporary cluster
  and its duration/count checks are recorded.
- Controlled inbox email delivery and SPF/DKIM/DMARC checks pass.
- Stock, revenue, cancellations, collected amounts, and order totals reconcile.
- The owner completes the unassisted round and signs below.

Free staging alone does not satisfy the backup-restore launch gate. Keep UAT
blocked if the chosen database plan has no backup capability or no restore has
been tested.

### Sign-off record

| Field | Record |
| --- | --- |
| Staging storefront/API | Pending healthy deployment |
| Commit/build tested | Pending |
| Test sheet | `docs/UAT_TEST_CASES.csv` |
| P0/P1 issues remaining | Pending |
| Backup restore result and duration | Pending |
| Email authentication result | Pending |
| Stock/revenue reconciliation | Pending |
| Owner name and decision | Pending |
| Sign-off date | Pending |
