# Deployment, monitoring and recovery

Venue branding additionally requires migration **005** and production **MEDIA_DIR** outside the release directory. Follow the [venue media deployment and backup guide](VENUE_BRANDING.md). Backups now include a `.sql.gz.media/` directory and per-file checksums: retain it with the SQL and manifest, and stop writers/uploads/cleanup during the combined backup.

Booking price snapshots require migration **004**, followed by venue migration **005**. Follow the [booking price rollout](BOOKING_PRICES.md#rollout): stop old writers and schedulers, back up, migrate, verify, then start the new release. Pre-004 writers are incompatible with the required snapshot columns.

## Prerequisites

Use Node.js 22 or 24, MySQL 8, npm, `zip`/`unzip`, and matching MySQL client tools (`mysql`, `mysqldump`). The database must already exist. The migration user needs CREATE/ALTER/INDEX/REFERENCES privileges; runtime users need the normal application CRUD privileges. Copy `backend/.env.example` to a private `backend/.env` and populate existing database/payment/email settings. Set `PUBLIC_SITE_URL` to the canonical public HTTPS origin in production; server-rendered booking/season titles and social share URLs use this value. No service credentials belong in Git.

PostgreSQL is also supported by setting `DB_DRIVER=postgres`; MySQL remains the default. For Supabase, set `DATABASE_URL` to the server-side PostgreSQL connection URI from the Supabase dashboard and enable TLS with `DB_SSL=true` when required by that URI. The application uses its own PostgreSQL schema migrations and does not convert or copy data from an existing MySQL database. Use the PostgreSQL connection pooler for serverless hosts and a direct/session connection for a persistent backend. Keep the URI private and never expose it to the Angular frontend.

The backend now resolves `.env` relative to its own directory, so commands work from either the repository root or `backend`. Application startup no longer creates demo admins or slots. Existing data remains intact.

## Verify and package

### Static frontend on cPanel

Set the production API address in `frontend/src/environments/environment.production.ts` (`apiBaseUrl`). A static cPanel site cannot read a server environment variable in the browser, so changing a cPanel environment setting will not change this value. Build the production frontend with `npm run build --prefix frontend`, then upload the **contents** of `frontend/dist/frontend/browser/` to the cPanel document root (commonly `public_html`). Rebuild and upload again whenever the API address changes. Local development uses `frontend/src/environments/environment.ts`.

```bash
npm ci --prefix backend
npm ci --prefix frontend
npm run check --prefix backend
npm test --prefix backend
npm test --prefix frontend -- --watch=false --browsers=ChromeHeadless
npm run build --prefix frontend
npm run release --prefix backend
```

`release` builds Angular and creates a timestamped `artifacts/booking-*.zip` using a runtime file allowlist. It embeds the current frontend build into `backend/public`, includes the observability runtime, writes a `release.json` identifier, and removes source maps from the ZIP. Release IDs permit letters, digits, underscores and hyphens (maximum 120 characters); an existing archive is never overwritten. It does not modify the deployed `backend/public`, upload, restart a remote server or include private `.env`, node_modules, backup data or development tests. Use the source checkout for CI/testing; install runtime dependencies in the release with `npm ci --omit=dev`.

For production releases, run the **Build release** GitHub Actions workflow. Store `SENTRY_AUTH_TOKEN` as a repository secret and `SENTRY_ORG` and `SENTRY_PROJECT` as repository variables. The workflow first runs the reusable checks workflow: backend/Angular tests, real MySQL integration and backup/restore, Playwright browser scenarios, production build and extracted-release startup verification. It then uploads private source maps, creates the production ZIP and repeats startup verification on that exact archive before publishing it. It fails if any Sentry setting is missing. `SENTRY_AUTH_TOKEN` never appears in the ZIP or runtime configuration. A local release without those values still packages correctly but warns that browser source maps were not uploaded.

To run the browser suite after building, install Playwright Chromium and run:

```bash
cd frontend
npx --no-install playwright install chromium
npm run test:e2e
```

Or set `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/google-chrome` to use installed Chrome. The suite serves the real Angular build and backend on port 5055, creates a unique temporary MySQL database, and overrides the gateway/notifications only inside an excluded test executable. No real payment or message is sent. It requires a DB account with CREATE/DROP DATABASE privileges. The test server must not share its port with a running app.

Check a specific release from the repository root (replace the filename):

```bash
npm run test:release --prefix backend -- ../artifacts/booking-RELEASE.zip
```

This verifies ZIP contents, extracts into a temporary directory, runs `npm ci --omit=dev`, starts the packaged production server against a unique temporary database, then checks readiness, runtime configuration, admin rejection and frontend assets. It cleans up its test database and files. Source maps are also excluded from the ordinary frontend CI artifact.

To test MySQL logic, set `RUN_DB_TESTS=1` and run `npm run test:integration --prefix backend`. The configured user must be allowed to create/drop temporary databases. Optional `RUN_BACKUP_TESTS=1` adds an actual dump/restore exercise. Tests use uniquely named databases, never the application's configured database. Optional `MYSQL_BIN` and `MYSQLDUMP_BIN` specify absolute paths to client binaries.

## Migration and rollout

1. Create a database backup before the rollout; verify a restore into an empty staging database.
2. Extract the release in a new server directory. Restore the private environment configuration and install runtime dependencies.
3. Run `npm run migrate`. This adopts the existing unversioned schema without resetting existing tables. `schema_migrations` records applied migrations and their checksums. Migration 003 adds payment initialization state, saved gateway session metadata, verified terminal status and booking-scoped idempotency keys. Migration 004 captures booking prices and marks migration-time backfills as legacy estimates. Migration 005 extends settings and adds venue media metadata. Migration 009 adds indexes for the admin booking search and date/status/payment filters. Migration 012 adds administrator activity history, expense records and customer cancellation requests; owner/manager/staff access uses the existing user role field. Old failed/cancelled payment records remain unverified until reconciled. MySQL DDL is not transactional: a partial failure is retried safely, never marked complete prematurely. Do not edit an applied migration; add the next numbered file to the runner's list.
4. Run `npm run migrate:check`. Set `RUN_MIGRATIONS=false` if deployments run migrations separately; startup then verifies all known migrations have matching checksums. The compatibility default `RUN_MIGRATIONS=true` applies pending migrations before listening.
5. Use `NODE_ENV=production`, a strong `JWT_SECRET`, the correct HTTPS frontend/gateway callback URLs, and `SCHEDULER_ENABLED=true` in only one process. Restart via the existing cPanel Node application manager/process supervisor.
6. Verify `/health/ready`, admin login, slot availability, a staging hold/confirm and gateway sandbox callbacks before switching production traffic. Signal handling stops the scheduler, drains HTTP connections and closes the pool.

For a new environment, run `npm run admin:create` with `ADMIN_USERNAME` and `ADMIN_PASSWORD` supplied through the process environment/secret manager. Password length must be at least 12; existing accounts are never overwritten. Configure slots and turf settings through the admin UI. `npm run seed:dev` optionally inserts demo slots/settings and an admin only when `SEED_ADMIN_PASSWORD` is provided; it refuses `NODE_ENV=production`.

Admin Management supports owner, manager and staff accounts. Existing `admin` accounts keep owner-level access. Staff can view operations, update booking status and record payments; managers can manage venue operations; only owners can manage team accounts. Admin → Expenses & Activity records expense entries, cancellation requests and successful administrator write actions. Expense corrections are voided with a reason; recorded collections minus expenses is an operations summary, not profit or accounting advice.

### Isolated hosted demo admin

Run a separate backend service with its own empty demo database; never point the demo service at production data. Set `DEMO_ADMIN_LOGIN_ENABLED=true` only on that service, then run `npm run seed:demo --prefix backend` once to create the read-only `admin` / `admin123` account and synthetic booking examples. The admin login page autofills these credentials while demo mode is enabled. Demo admin tokens can only use read-only admin GET endpoints; write requests are rejected. Keep `DEMO_ADMIN_LOGIN_ENABLED=false` on every production service, use sandbox payment credentials (`SSLCOMMERZ_IS_LIVE=false`), and disable background scheduler/refund/notification workers unless the demo configuration specifically needs them.

### Multi-tenant (SaaS) deployment

Leave `MULTITENANT=false` for a single-turf installation; behaviour is unchanged. To serve several turf owners from one deployment, each owner gets its own database and a shared control-plane database lists them.

1. Set `MULTITENANT=true`, `CONTROL_DB_NAME` (must differ from `DB_NAME`), and `TENANT_ROOT_DOMAIN` (e.g. `example.com` resolves `dhaka.example.com` to tenant `dhaka`). In production `TENANT_ROOT_DOMAIN` is required.
2. Adopt the existing installation as tenant `default`: `npm run tenant:register-default`. No data moves; the tenant points at the current `DB_NAME`.
3. Create each new owner: `npm run tenant:create -- --id <id> --name "<Turf name>" --host <id>.example.com --owner-username <name>`, supplying the password via `TENANT_OWNER_PASSWORD` so it never lands in shell history. This creates the database, applies all migrations, seeds settings, creates the owner account and its media directory.
4. Apply schema changes with `npm run tenant:migrate` (every tenant) or `npm run tenant:migrate -- --id <id>`; use `-- --check` to report drift only. The command exits non-zero when any tenant fails, so a release pipeline stops rather than shipping against a stale schema.
5. Give every tenant database and the control plane the same server credentials; tenant databases are selected per request. A tenant whose schema is behind is refused with `503 TENANT_SCHEMA_PENDING` instead of serving stale rows.
6. Size the pools: `TENANT_POOL_LIMIT` (default 5) per tenant and `TENANT_MAX_POOLS` (default 50) open pools overall, evicted least-recently-used. A 20-tenant deployment therefore needs at most ~100 connections, not 200.
7. DNS: point a wildcard record at the service and install a wildcard certificate. Unknown hosts return `404 TENANT_NOT_FOUND`; they never fall back to another owner's data.
8. Workers and the scheduler are tenant-aware automatically (`db.forEachTenant`); still run them in only one process. `npm run tenant:list` shows every tenant, its storage target and its hosts.

Tenant media is written under `MEDIA_DIR/<tenant>/`; back it up together with the tenant databases. Suspend a tenant with `tenants.status` in the control plane: their requests return `503` while other tenants keep serving.

## Monitoring

Collect process stdout/stderr with the host supervisor. Filter structured JSON records by `level=error` and correlate requests using `X-Request-ID`. Request logs omit bodies, query strings and authorization headers; keep log access restricted because older notification adapters still log delivery details. Monitor 5xx rate, readiness failures and unexpected process exits in the hosting provider's existing alert system.

Configure `SENTRY_DSN` for backend incidents and `SENTRY_FRONTEND_DSN` for browser incidents. A browser DSN is public by design; the Sentry auth token is not. Set `SENTRY_ENVIRONMENT=production` in the deployed private environment. Keep tracing and session replay disabled unless a separate privacy/performance review approves them. Alerts, owners, and retention are configured in the Sentry project, not in this repository. Events retain error stack locations, release and request ID; arbitrary messages, request payloads, headers, cookies, query/hash values and breadcrumbs are omitted. Error text is deliberately generalized, so correlate the stack location and request ID. Shutdown allows up to two seconds to flush pending events.

```bash
MONITOR_BASE_URL=https://your-booking-domain.example npm run monitor --prefix backend
```

The monitor exits nonzero for unavailable/unready servers, with a five-second timeout. Schedule it every minute using cron/your monitoring service and route nonzero exits to your chosen alert destination. Monitor backup command failures too. Ensure the process supervisor restarts crashed workers; an uncaught fatal error should not leave an unmonitored process offline.

## Backup

```bash
BACKUP_DIR=/private/booking-backups npm run backup --prefix backend
```

The script uses an InnoDB consistent snapshot, streams gzip output, writes files with owner-only permissions and adds a SHA-256 manifest. Passwords are supplied through a temporary mode-0600 MySQL option file, not command-line arguments. Both client tools use explicit TCP with the same host/port as the application, including when DB_HOST is localhost. The SQL archive, `.json` manifest and accompanying `.sql.gz.media/` directory must be retained together. Stop application writers, uploads and cleanup throughout combined backup. It excludes MySQL routines/events because this app uses application-side scheduling; if custom database routines are introduced, extend the backup procedure first. Avoid schema migrations while a dump is running.

Schedule daily backups and a backup before every migration; keep at least 7 daily and 4 weekly restore points. Copy them to encrypted storage outside the application host using your established storage tooling. This repository does not automatically upload or prune backups. A checksum detects accidental corruption, not malicious replacement; restrict access to both files.

## Restore and rollback

Create a new empty target database with the same charset/collation as the source, using your DB administration tool. Restore only trusted backups:

```bash
MEDIA_DIR=/var/lib/booking/restored-media npm run restore --prefix backend -- /private/booking-backups/example.sql.gz booking_restore --confirm=booking_restore
```

The checksum is verified first. The script refuses any target that already contains tables/views and never drops or overwrites an existing database. If import fails after partial DDL, discard that temporary target and retry in a new empty database after resolving the cause.

Point a staging backend at the restored database, run `migrate:check` (or migrate for an older backup), compare booking/payment/refund counts and test admin login/slot availability. Perform a restore drill monthly. Before promoting the restored database, put booking/payment writes in maintenance, stop the old workers, switch the DB configuration and verify readiness; account for payments received since the snapshot before reopening bookings.

Prefer rolling application code back to the previous release while keeping compatible additive schema changes. These migrations have no automatic destructive down operation. A database rollback requires the verified backup, a maintenance window and payment reconciliation; never restore over live customer data as an automatic deployment step.

## Payment retries and reconciliation

`POST /api/payments/initiate` accepts an optional `Idempotency-Key` (8–128 ASCII letters, digits, underscores or hyphens). The browser persists one key per booking attempt in session storage. Repeating a key returns the same attempt; different keys also reuse any unresolved attempt for that booking. New sessions are created only after a verified terminal outcome. Database locks are released before contacting the gateway.

Responses add `state`: `ready` includes the existing gateway URL/amount, `initializing` returns HTTP 202 with `Retry-After: 3`, `paid` requires refreshing the booking result, and verified `failed`/`cancelled`/`expired` allows a fresh key. `verification_needed` blocks new charges after an ambiguous timeout or crash. Gateway calls have a 20-second response deadline; timeout is not proof that the provider failed to create a session.

The result endpoint adds a limited `payment_attempt` summary. The UI does not treat redirect query parameters or admin approval as evidence of a verified online payment. It polls up to ten times, three seconds apart, with an eight-second timeout per result request; unresolved results offer a manual check. Only the booking ID and payment attempt keys persist in session storage, never a trusted success state.

For an unresolved transaction, authorized staff can run this on the backend host:

```bash
npm run payment:reconcile -- --transaction TRANSACTION_ID
```

Use the existing transaction ID from the payment records/provider dashboard. This command checks migrations without applying them, queries SSLCommerz server-to-server and records only matching verified outcomes. A valid result follows the existing transactional credit/refund logic. It never creates a payment session, transfers a refund, or blindly marks an unknown attempt failed. Output excludes customer data and gateway session URLs. Exit 0 means a verified terminal result, 2 means unresolved (inspect the merchant dashboard), and 1 means the command failed. Missing/ambiguous provider results stay blocked; do not manually clear them to enable another charge.

Customer result/PDF access remains as before. The cancellation percentages and staff-managed refund policy are unchanged. Take a backup and apply migrations through 008 before running this release; stage-test real gateway callbacks and configured Sentry delivery separately.

### Mock booking notifications

Apply migrations through 009 with the normal migration runner. Migration 007 enables
manual Send now/Resend before kickoff while preserving future automatic reminders. The server starts the SMS
simulation worker by default; `NOTIFICATION_WORKER_ENABLED=false` pauses it after
restart. No SMS gateway credentials are required and no real SMS is sent. Review
queued, failed and simulated jobs under Admin → Notifications. Database backups
include job and attempt history; pause the worker while verifying a restore.
See [notification operations](NOTIFICATIONS.md) for reminder eligibility, retry
limits, recovery behavior and verification steps.

### Staff collections and reversals

Migration 008 creates a per-receipt ledger and backfills each current booking balance as a legacy opening entry. Those entries preserve totals but have no known receipt date, method or receiver; they are excluded from daily collections. Verified gateway callbacks add a ledger entry once. Staff cash/transfers are recorded under the authenticated admin. Booking balances and the ledger update transactionally. Manual corrections append a full reversal with a reason; they do not issue refunds or reopen/undo approval. Cancelled bookings cannot be manually collected or corrected through this flow.

Open **Admin → Collections** for the Dhaka-date report, method/staff filters and CSV export, or open payment history from a booking/calendar entry. The report labels refunds separately because historical refund methods are not recorded. Backup and restore must include `booking_collections` and `collection_requests`; migration startup applies schema changes automatically unless `RUN_MIGRATIONS=false`. Use `RUN_DB_TESTS=1 node --test backend/tests/integration/collections.test.js` for the disposable-DB ledger/report tests. Browser coverage runs with the normal frontend Playwright suite.

### Admin booking search and export

The Bookings view searches phone/team text and exact numeric booking IDs, filters by booking date, booking status and payment status, and paginates 25 rows at a time. **Export CSV** uses the same active filters and exports all matching rows, independent of the current page. Migration 009 adds the booking date/status/payment indexes. Verify with `RUN_DB_TESTS=1 node --test backend/tests/integration/admin-booking-search.test.js` and the booking list Playwright case.

### Customer pages and social previews

The public booking page has Dhaka Today/Tomorrow shortcuts and an available-only filter. The season request page uses the same saved English/Bangla language preference and both customer pages include the shared bilingual FAQ. Admin → Field Configuration can publish a dedicated wide social image; server-rendered Open Graph/Twitter previews use it, falling back to the first venue photo. Without either image the page still has valid title, description and canonical metadata, but no image card. Set `PUBLIC_SITE_URL` to the site's HTTPS origin before production deployment so crawlers receive the correct canonical and absolute image URLs. Preview `/` and `/season-booking` with a social-card debugger after publishing changes; social platforms may cache old previews.
