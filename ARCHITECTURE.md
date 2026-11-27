# KICKOFF ARENA architecture

The app uses Angular 18, Node.js/Express 4 and MySQL 8. Production serves the Angular build from `backend/public`; development can run Angular separately on port 4200. Existing API URLs are preserved by the refactor.

## Runtime structure

```mermaid
flowchart TD
    Customer[Customer booking UI] --> API[Express app.js]
    Admin[Admin UI] --> Guard[Angular adminGuard]
    Guard --> API
    API --> Routes[Domain route modules]
    Routes --> Auth[Backend JWT and admin role checks]
    Routes --> Controllers[HTTP controllers]
    Auth --> Controllers
    Controllers --> Services[Booking / payment / cancellation services]
    Controllers --> DB[database.js connection pool]
    Services --> DB
    DB --> MySQL[(MySQL)]
    Services --> Gateway[SSLCommerz validation]
    Services --> Notifications[Email / SMS adapters]
```

- `backend/server.js`: validates startup configuration, awaits migrations/readiness, starts HTTP and optionally the recurring scheduler, handles shutdown.
- `backend/app.js`: constructs Express without opening sockets or connecting to the database. Installs request logging, error handling, health checks, routers, static files and SPA fallback.
- `backend/routes/*.routes.js`: URL/method registration, authentication, policy acceptance and async rejection forwarding. Modules cover auth, bookings, admin bookings, calendar, slots, slot blocks, recurring, payments, settings and stats.
- `backend/controllers/*.controller.js`: request parsing, response/status mapping and notifications. Reporting/configuration queries remain close to their HTTP handlers; transactional booking/payment/cancellation rules are in services.
- `backend/services/bookings/booking.service.js`: hold ownership, conflict checks and confirmation in a transaction. Locks the slot to serialize concurrent hold/confirm requests. A valid owned hold is consumed in the same transaction that creates the booking.
- `backend/services/bookings/calendar.service.js`: reads an authenticated 1–7-day calendar snapshot in a consistent MySQL transaction and projects booking/block/season/hold availability without writes. The standalone Angular admin calendar is the default dashboard tab, with Week/Day views, read-only details and visibility-aware 30-second refresh. See [calendar behavior and API](docs/ADMIN_CALENDAR.md).
- `backend/services/bookings/cancellation.service.js`: cancellation preview/commit, refund records and validated payment crediting, sharing booking row locks. Refund settlement is manual; this service records completed transfers.
- `backend/services/payments/attempt.service.js`: reserves one unresolved attempt per booking under a booking row lock, maps idempotency keys to attempts, persists gateway session metadata, and reconciles server-verified terminal outcomes. Network calls run outside database transactions. Unknown timeouts/crashes remain blocked for reconciliation.
- `backend/services/payments/payment.service.js`: computes advance requirements, verifies gateway response amount/currency/status, then delegates transactional crediting. `sslcommerz.provider.js` owns gateway communication.
- `backend/services/bookings/cancellation-policy.js`: versioned bilingual refund policy (48+ hours 100%, 24–48 hours 50%, under 24 hours before kickoff 25%, at/after kickoff 0%). See its adjacent policy document for legacy behavior.
- `backend/database.js`: explicit pool lifecycle and callback compatibility for older reporting/services. Importing it has no database side effects.
- `backend/migrations/runner.js`: ordered, checksummed migrations with a database advisory lock and a `schema_migrations` ledger.

## Data and state

Core tables: `users`, `slots`, `slot_holds`, `slot_blocks`, `recurring_bookings`, `bookings`, `payment_transactions`, `payment_attempt_keys`, `app_settings`, `booking_cancellations`, `refund_settlements`, `schema_migrations`.

An individual booking moves from `pending` to `approved` or `cancelled`. Payment statuses are `unpaid`, `partially_paid`, `paid`; refund entitlement and returned money are recorded separately. Active slot/date uniqueness uses a generated column that becomes NULL for cancelled bookings, retaining their history while allowing rebooking. A late validated payment cannot reopen a cancelled booking and creates an additional refund entitlement.

Season templates move between `pending_approval`, `active`, `paused`, `cancelled`, `expired`. The scheduler generates individual occurrences for a rolling window. Run it in only one process (`SCHEDULER_ENABLED=true`); other HTTP workers must disable it. Pause/cancel an active season template before cancelling an individual occurrence. Cancelling a template does not automatically refund all generated bookings.

## Access and observability

`frontend/src/app/guards/admin.guard.ts` guards `/admin/dashboard`, sending missing/expired/non-admin browser sessions to `/admin/login`. Browser token checks are navigation UX only. Every admin API independently verifies the JWT signature, expiry and admin role. Production requires a configured JWT secret of at least 32 characters.

`/health/live` reports the HTTP process is alive. `/health/ready` verifies initialization and executes a database ping. Unknown `/api/*` paths return JSON 404 rather than Angular HTML. Requests have generated `X-Request-ID` values; structured logs record route templates, status and duration. Central error responses omit raw SQL/provider errors.

When `SENTRY_DSN` is configured, unexpected controller exceptions reach one centralized handler, retaining the original stack and request ID without duplicate capture. Expected validation/conflict errors preserve their status. `SENTRY_FRONTEND_DSN` is exposed only through the uncached `/runtime-config.js` endpoint and enables Angular exception reporting. DSNs are disabled when unset. Sentry events allowlist stack locations, release/environment and request correlation tags; arbitrary messages, request data, breadcrumbs and context are omitted; tracing and session replay are off. `release.json` in a release archive supplies the common release identifier for backend events, browser events and uploaded source maps.

## Testing and delivery

GitHub Actions runs backend syntax, policy/workflow/HTTP/gateway/observability tests, isolated MySQL concurrency/migration/backup-restore tests, Angular browser tests and the production build. `RUN_DB_TESTS=1` enables integration tests; they create and drop only uniquely named temporary databases. They never cancel a real customer's booking or call the payment gateway. Playwright tests exercise the real frontend/backend using isolated MySQL databases and a test-only gateway/notification adapter. A manually dispatched release workflow waits for these checks, requires Sentry settings, uploads private browser source maps, strips them from the deployable ZIP, verifies startup from the extracted production archive, and only then publishes it.

Production builds disable build-time remote font inlining; runtime font styling retains the existing browser fallback. Release packaging copies an allowlist of runtime files and the new Angular build into an archive, excluding private `.env`, dependencies and data. See [deployment and backup procedures](docs/DEPLOYMENT.md).

Customer phone OTP verification is available and rate-limited. Automatic gateway refund transfers remain provider-dependent; the app records and queues supported payouts. Existing public result/PDF/payment endpoints should receive a separate customer-authorization review before exposing additional personal data.

Admin users can be owners, managers or staff; legacy `admin` accounts retain owner access. The authorization middleware applies role-specific write permissions. Successful admin mutations record method, route template, actor and status in `admin_audit_log` without storing request bodies. `venue_expenses` is a reasoned-void ledger; the operations report compares collected receipts with active expenses and does not label the result profit. Customers can submit cancellation requests for their own future bookings; an owner or manager reviews and approves/rejects them through the existing cancellation workflow.

Daily closing (migration 013, owner/manager only): `services/operations/daily-closing.service.js` computes one Asia/Dhaka day's cash vs online collections, cash expenses, completed refunds and expected drawer cash, and checks that each booking touched that day still has ledger entries equal to `bookings.amount_paid`. Staff enter counted cash; a difference needs a note. A correction supersedes the earlier row, so history is never overwritten. Money is handled in integer paisa. The app records the count; it does not know what physically happened to refunds paid in cash.

SMS delivery receipts arrive at `POST /api/webhooks/sms-delivery` (bearer `SMS_WEBHOOK_SECRET`) and update `notification_jobs.delivery_status` and `sms_usage_log`. `sms_usage_log` stores no phone numbers or message text; estimated cost uses `SMS_UNIT_COST_BDT`. See [notification operations](docs/NOTIFICATIONS.md).

Booking SMS remains mock by default. `BOOKING_SMS_PROVIDER=json` opts into the HTTPS relay contract documented in [notification operations](docs/NOTIFICATIONS.md). Provider acceptance is tracked separately from mock simulation; delivery is confirmed only by a provider receipt.

The booking result view derives payment messages from a server summary of verified transactions, not redirect query parameters. It distinguishes staff approval from online payment, polls boundedly for delayed callbacks, and restores the last booking ID on a same-tab refresh. Dialogs trap focus, restore it on close, and protect an in-progress submission/navigation from accidental dismissal. Migration 003 introduces attempt metadata; staff use `npm run payment:reconcile -- --transaction ID` for uncertain attempts. See the deployment guide for response states and recovery.
## Multi-tenant mode (SaaS)

`MULTITENANT=false` (the default) keeps the original topology: one process, one pool, one database. Setting it to `true` turns the same binary into a database-per-tenant service.

- `backend/tenancy/context.js` binds the tenant to an `AsyncLocalStorage`. With tenancy on, a database call outside a tenant context throws `TENANT_CONTEXT_MISSING` instead of silently using a default database.
- `backend/database.js` keeps its historical exports (`get/run/all/promiseConnection/initialize/close`) and resolves the pool from the context. The 45 modules that import it are unchanged.
- `backend/tenancy/registry.js` maps a tenant to its pool and media directory. Pools are created lazily, capped by `TENANT_POOL_LIMIT`, and evicted least-recently-used past `TENANT_MAX_POOLS`. A tenant whose migrations are not current is refused (`503 TENANT_SCHEMA_PENDING`).
- `backend/tenancy/router.js` resolves the request's Host (custom domain, then subdomain of `TENANT_ROOT_DOMAIN`) to a tenant before any route runs. The tenant is never read from a header, body or query parameter. Health and runtime-config stay host-agnostic.
- `backend/tenancy/control-plane.js` owns the platform database (`tenants`, `tenant_domains`, `tenant_storage`). It is created automatically and holds no booking data. `register-default.js` adopts an existing install as tenant `default` without moving data.
- `backend/tenancy/bootstrap.js` provisions a tenant: create database, run migrations, seed settings, create the owner, create the media directory, register the tenant.
- `backend/tenancy/media.js` resolves `MEDIA_DIR/<tenant>`. `db.forEachTenant` runs the season scheduler, notification worker and refund worker once per active tenant, sequentially, isolating one tenant's failure.

Because each tenant has its own database, `users.username`, `customers.phone_e164`, slot/date uniqueness and the single-row `app_settings` branding lock become per-tenant without composite keys or a `venue_id` column. The trade-off is operational: migrations, backups and pool budgets scale with the number of tenants. See [adding a new tenant](docs/TENANT_ONBOARDING.md), [the multitenant roadmap](docs/MULTITENANT_ROADMAP.md) and [deployment](docs/DEPLOYMENT.md#multi-tenant-saas-deployment).

## Booking price snapshots

Confirmation and each recurring occurrence persist the server-side rate in `bookings.booking_price`. Slot edits never reprice an existing booking. All booking financial consumers use this snapshot; availability continues to use the template rate. Migration 004 labels backfilled prices as legacy estimates. The stats service reads received amounts, balances and completed refund settlements in a consistent transaction. See [financial definitions and rollout](docs/BOOKING_PRICES.md).

## Venue branding and media

`venue.service` validates and atomically saves settings, exposes a public allowlist, and resolves image IDs. `media.service` decodes/re-encodes admin uploads into persistent MEDIA_DIR; a shared database lock serializes setting references with media removal. Angular's BrandingService supplies reusable header, footer and venue components; PDF and notification services read the same venue settings. Migration 005 adds media metadata and extended settings storage. See [venue branding, persistence and backup/restore](docs/VENUE_BRANDING.md).

## Admin configuration pages

The dashboard shares its sidebar and header with two lazy-loaded, admin-guarded child routes: `/admin/dashboard/field-configuration` renders the venue branding editor; `/admin/dashboard/slot-setup` renders a standalone slot editor with its own modal/state and advance-payment form. Field saves explicitly allowlist branding fields; advance saves send only `advance_payment_percentage` to the existing settings API. This separation requires no API or schema changes.

### Phone staff workflow

Below 768px the admin bookings table renders each booking as a card (`bookings-table` with `data-label` cells), so Approve, Cancel and Receive Payment stay on screen without sideways scrolling; touch targets are at least 44px. Grid panels on Daily Closing and Expenses use `minmax(0,1fr)` so wide tables scroll inside their own wrapper. `npm run test:e2e:mobile --prefix frontend` checks the calendar, booking search, payment entry and both report pages at 360px and 390px against the production build with a mocked API (no database needed). It is a layout check, not a slow-network test.

### Booking search and export

The admin bookings endpoint applies phone/team/booking-ID search, booking-date and booking/payment-status filters in MySQL, and returns a bounded page plus a total count. `admin-list.service.js` shares filter validation and predicates between the paginated list and a streamed CSV export, so export includes every matching row rather than only the visible page. Migration 009 adds filter/order indexes. Both endpoints require admin authentication.

`/admin/dashboard` defaults to Booking Calendar. Other existing dashboard views use `?tab=overview`, `bookings`, `season` or `blocking`; navigation state follows the router for reload and Back/Forward support. The active child route takes precedence over query parameters. Returning to Bulk Blocking reloads slot data so edits made on Slot Setup are reflected there.

### Durable mock booking SMS

Booking mutations write notification jobs through
`services/notifications/outbox.service.js` in the same transaction. The
`notification.worker.js` worker claims database leases, simulates attempts and
schedules two-hour reminders. Admin-only `/api/admin/notifications` endpoints
support status/history and audited retry; the lazy
`/admin/dashboard/notifications` route uses the admin auth guard. Email remains
on its existing path. See [notification operations](docs/NOTIFICATIONS.md) for
migration 006, backfill, retry timing and mock delivery semantics.

Manual notification sends use migration 007 request receipts and linked jobs. The
admin resend endpoint enforces current kickoff and booking relevance; future
automatic reminders keep their schedule when a separate manual send is queued.

### Collection ledger

Migration 008 creates the append-only `booking_collections` ledger. Manual cash and transfer receipts, verified gateway payments, legacy opening balances and reasoned reversals are stored with an authenticated actor where available. Ledger writes and the compatibility `bookings.amount_paid` balance share a transaction. The admin Collections report groups recorded receipts by Dhaka date, method and staff; refund settlements are reported separately because older refund channels were not captured. See [deployment and collection operations](docs/DEPLOYMENT.md).

### Public customer flow and social metadata

The booking page uses Dhaka Today/Tomorrow shortcuts, an available-only filter and a shared bilingual FAQ. Season booking shares the saved customer language preference and FAQ. `BrandingService` updates the in-browser title, description and Open Graph/Twitter tags; Express also renders route-specific title, description, canonical URL and share-image tags into `/` and `/season-booking` HTML for crawlers that do not execute Angular. `PUBLIC_SITE_URL` is the canonical production origin. Admin → Field Configuration stores an optional dedicated social image; public previews fall back to the first field photo and omit the image tag if no image exists. See [customer metadata deployment notes](docs/DEPLOYMENT.md#customer-pages-and-social-previews).
