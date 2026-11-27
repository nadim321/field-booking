# Multitenant roadmap — option B (database-per-tenant)

Status: **Phase 0, 1 (partial) and 2 complete** — see §16 for what shipped.
Target: SaaS where each turf owner gets an isolated database.
Companion context: [architecture](../ARCHITECTURE.md), [deployment](DEPLOYMENT.md), [tenant onboarding runbook](TENANT_ONBOARDING.md).

## 1. Why option B

We compared three shapes in the earlier design discussion:

| | A: `venue_id` in one database | **B: one database per tenant** | C: one deployment per tenant |
| --- | --- | --- | --- |
| Schema changes to existing tables | ~25 tables + every unique key | **none** | none |
| Files needing edits | ~43 with raw SQL (238 tenant-scoped statements) | **one chokepoint** (`backend/database.js`) | none |
| Ops cost per added tenant | near zero | migrate + backup + pool per tenant | VPS + domain + env per tenant |
| Cross-tenant reporting | one query | via control-plane rollups | impossible |
| Platform admin / billing | natural | natural, with a control plane | impossible |

B wins on implementation cost because the whole backend already funnels database access
through one module: **45 files call `require('../database')`**, and `database.js` creates
the pool inside a closure (`let pool`, `backend/database.js:5`). Nothing else knows a
database exists.

The measured API surface we must keep working unchanged:

| API | call sites (excl. tests) |
| --- | --- |
| `db.promiseConnection()` | 29 |
| `db.get()` | 8 |
| `db.run()` | 15 |
| `db.all()` | 13 |
| `db.getConnection()` | 6 |
| `db.initialize()` / `db.close()` | 8 / 11 |
| `db.cancellationReady` checks | 13 |

**B also removes work A would have required.** Because each tenant owns a database,
`users.username`, `customers.phone_e164`, `uq_slot_date`, `uq_notification_event`,
`uq_refund_payment` and the single-row `app_settings.branding_lock` all become
per-tenant automatically. No composite unique keys, no backfill of `venue_id`, no
migration 014 over 26 tables.

**The price of B is operations, not code.** That price is the subject of this plan.

## 2. Decision gates (resolve in Phase 0, before writing provisioning code)

1. **Hosting driver.** Can the production database server run `CREATE DATABASE`?
   - VPS / self-managed Postgres or MySQL → true database-per-tenant.
   - Supabase or another managed Postgres → usually **no**. Fall back to
     **schema-per-tenant** (one schema per tenant, `search_path` per connection).
   - Mitigation: the roadmap targets an abstract **Data Plane** interface (§3) so the
     routing, control plane, workers, media, backup and tests are identical for both.
     Only `provision()`, `deprovision()` and connection acquisition differ.
2. **Tenant address.** Subdomain (`dhaka.example.com`), custom domain, or path
   (`/t/dhaka`)? Recommendation: **subdomain**, with custom domains later. This
   determines the host → tenant resolver and the cookie/token audience.
3. **Connection budget.** Each tenant gets its own pool. Postgres pool is hardcoded
   `max: 10` (`backend/database/postgres.js:127`); MySQL is `connectionLimit: 10`
   (`backend/database.js:13`). At 10 per tenant, 30 tenants = 300 connections, which
   most managed Postgres tiers will not grant. Plan: **per-tenant pool max 4–5, idle
   eviction, and a global ceiling** (§6).
4. **Is the existing customer the first tenant?** Recommendation: yes — migration path
   is "existing database becomes tenant `default`", zero data movement (§7).

## 3. Architecture

```
                     ┌──────────────────────────────┐
   Browser ─── Host ─▶│ tenant-resolver middleware   │
                     │ host/token → tenant id       │
                     └──────────────┬───────────────┘
                                    │ AsyncLocalStorage
                     ┌──────────────▼───────────────┐
                     │ backend/database.js          │  ← the only chokepoint
                     │ pool registry (LRU)          │
                     └──────────────┬───────────────┘
                                    │
        ┌───────────────────────────┼────────────────────────────┐
        │                           │                            │
  ┌─────▼──────┐          ┌─────────▼────────┐          ┌────────▼────────┐
  │ tenant A DB│          │   tenant B DB    │          │  control plane  │
  │ 26 tables  │          │    26 tables     │          │ tenants, plans, │
  │ (unchanged)│          │   (unchanged)    │          │ sub, rollups    │
  └────────────┘          └──────────────────┘          └─────────────────┘
```

New backend module layout:

```
backend/tenancy/
  control-plane.js     # pool for the control plane DB, schema + queries
  registry.js          # tenant lookup by host/id, cached with TTL
  context.js           # AsyncLocalStorage: current tenant, pool, mediaDir
  data-plane.js        # interface: provision/deprovision/connect/migrate
  database-plane.js    # B driver: separate databases
  schema-plane.js      # B' driver: separate Postgres schemas
  bootstrap.js         # create tenant DB → migrate → seed → owner admin → media dir
  router.js            # Express middleware: resolve tenant per request
  host.js              # host → subdomain parsing, custom-domain lookup
```

`backend/database.js` keeps its exact exported surface but resolves its pool from
`context.js`. Every one of the 45 importers keeps working untouched. Startup
initialisation becomes: load control plane → ensure schema → warm resolver cache.

## 4. Phase 0 — foundation and decision gate

**Goal: the existing single-tenant app runs byte-for-byte unchanged as tenant `default`.**

Deliverables

- Control plane database (`PLATFORM_DB_NAME`, separate from tenant databases):
  `tenants (id, slug, name, status, created_at)`, `tenant_domains (host, tenant_id)`,
  `tenant_data_plane (tenant_id, driver, target, credentials_ref)`,
  `tenant_schema_state (tenant_id, migration, applied_at)`.
- `tenancy/context.js` with `AsyncLocalStorage`; `tenancy/registry.js` with TTL cache.
- `database.js` refactor to a pool registry with these guarantees: an operation with no
  tenant context throws (never silently uses another tenant's database); pools are
  created lazily; `db.initialize()` still accepts `{ migrate }`.
- `data-plane.js` interface + `database-plane.js` implementation.
- `npm run tenant:migrate-all` — idempotent, bounded concurrency, emits a per-tenant
  report and non-zero exit on drift.
- Isolation test harness: existing tests create/drop databases already
  (`backend/tests/e2e-server.js:39`, `tests/integration/*.test.js`), so reuse that
  pattern to create two tenants and assert cross-tenant reads fail.

Acceptance

- `npm test`, `npm run check`, `npm run test:integration` with `RUN_DB_TESTS=1` pass.
- The e2e suite passes pointed at a tenant created by the bootstrap script.
- A test proving tenant A's token cannot read tenant B's booking, slot, setting or PDF.

Effort: 3–5 dev-days. **Gate:** hosting driver decided (§2.1); if schema-per-tenant is
required, `schema-plane.js` lands here instead of `database-plane.js`.

## 5. Phase 1 — provisioning, routing and identity

Deliverables

- `tenant:create` CLI and `tenancy/bootstrap.js`: create database → run all 13
  migrations (`backend/migrations/runner.js` already takes a `pool`, and its advisory
  lock is `DATABASE()`/`current_database()` scoped, so per-tenant locking works without
  change) → seed `app_settings` defaults → create the owner admin → create
  `MEDIA_DIR/<tenant>/` → register in control plane.
- Host resolution middleware ahead of `requestLog` in `backend/app.js`: resolve by
  custom host, then subdomain; reject unknown hosts with a clean 404; expose
  `req.tenant` and bind the async context.
- Admin identity: add the tenant to the JWT payload in `controllers/auth.controller.js`
  and verify it in `middleware/auth.js`. The token must not be able to name a tenant by
  request body. `auth_version` revocation keeps working per tenant database.
- Platform admin surface (separate role, control-plane only): list tenants, create,
  suspend, resume, deprovision-with-export.
- Drift detection: compare every tenant against `migrations` checksums; alert on
  mismatch instead of failing traffic.

Acceptance

- Create two tenants from CLI; both serve independent bookings, slots, branding and
  admins; a third unknown host returns 404.
- Suspending a tenant returns a maintenance response and does not affect the other.
- Deprovision produces a verifiable dump before dropping anything.

Effort: 4–6 dev-days.

## 6. Phase 2 — media, workers, background jobs

Deliverables

- Media: `MEDIA_DIR/<tenant>/` with the path derived from context. `media.service.js`
  already builds paths from `config.mediaDir` (`services/media.service.js:9,23`); make
  that base tenant-aware. Cross-tenant media reads must 404.
- Scheduler: run `recurring-booking.scheduler` per tenant inside the tenant context
  (`server.js:17` currently starts one global loop). Bound the loop so one slow tenant
  cannot starve the rest.
- Notification worker and refund worker: same per-tenant loop. Their DB leases are
  per-database, so correctness is free; fairness is not — cap per-tenant work per tick.
- Per-tenant observability: add `tenant` to the structured log fields in
  `middleware/observability.js` and to the Sentry tag allowlist.
- Connection budget enforcement: per-tenant pool max, LRU eviction of idle pools, global
  ceiling, and a `/health/ready` extension that reports pool pressure.

Acceptance

- Season occurrences generate for tenant A only when A is processed.
- Reminder jobs for A never read B's bookings; a synthetic 20-tenant run shows bounded
  pool count and bounded tick duration.

Effort: 3–4 dev-days.

## 7. Phase 3 — backup, restore, operations

Deliverables

- Per-tenant backup: `scripts/backup.js` is currently MySQL-only (`mysqldump`,
  `scripts/mysql-tools.js`). Add a Postgres path (`pg_dump`/`pg_restore`) and a
  tenant-loop wrapper; keep the checksum manifest and the "restore target must be empty"
  rule from `scripts/restore.js`.
- Restore drill runbook: restore tenant B into a scratch database and verify with
  `migrate:check` plus a smoke booking.
- Monitoring: per-tenant error rate and job lag, tenant-list dashboard, alert on
  migration drift and on pool saturation.
- Ops runbook: create / suspend / export / delete a tenant; rotate a tenant credential;
  move a tenant to another server.

Acceptance

- A documented, executed restore of one tenant while others keep serving.
- `backup --tenant X` and `backup --all` both verified by checksum and by re-import.

Effort: 3–5 dev-days.

## 8. Phase 4 — signup, onboarding, billing

Deliverables

- Self-serve signup: owner identity, venue name, subdomain choice, plan selection.
- Setup wizard: branding → slot template → advance percentage → invite staff. Reuses
  existing admin endpoints; no new domain logic.
- Plans and subscription in the control plane: trial (e.g. 14 days), grace period,
  read-only mode when unpaid, explicit in-app banner before restriction.
- Billing: invoice records first, gateway recurring later. Separate the two so invoicing
  ships without merchant-account dependencies.
- Hard limits per plan (slots, staff accounts, SMS volume) enforced server-side.
- Tenant lifecycle emails.

Acceptance

- A new owner goes from signup to a paid-able booking without operator involvement.
- Trial expiry degrades to read-only, not data loss; paying restores service.

Effort: 7–10 dev-days.

## 9. Phase 5 — frontend multitenancy

Deliverables

- API base resolution: prefer same-origin relative URLs over the absolute
  `apiBaseUrl` (`frontend/src/app/services/api-base-url.ts`) so one build serves every
  subdomain. Keep the absolute-URL mode for the split-deployment case.
- `runtime-config.js` becomes tenant-aware (branding, release, SENTRY DSN) — currently
  served statically (`backend/app.js:23`).
- Branding/SEO per tenant: `share-metadata.js` already renders per-request metadata from
  settings; verify canonical URL, OG image and sitemap derive from the tenant host.
- Host-based tenant awareness in the Angular shell: title, logo, FAQ, contact links.
- Marketing site split: `/` landing + `/book` portal (tracked separately in the sales
  readiness work).

Acceptance

- Two subdomains load the same build with different branding, canonical tags and slots,
  and a browser session on one never authenticates against the other.

Effort: 4–6 dev-days.

## 10. Phase 6 — hardening and scale

Deliverables

- Cross-tenant isolation suite as a required CI job: for each tenant-scoped route, prove
  tenant A's credentials cannot reach B (read, write, PDF, media, export).
- Rate limits per tenant and per IP; login lockout (still missing today).
- CORS allowlist per host instead of the current open `cors()` (`backend/app.js:19`).
- Security headers (`helmet`), then re-run the isolation suite.
- Load test: 20–30 tenants, mixed traffic; record pool count, p95, worker lag.
- Chaos checks: kill a worker mid-lease; one tenant's slow query must not fail others.

Acceptance

- Isolation suite green with zero findings.
- Load report within an agreed budget; failure of one tenant contained.

Effort: 4–6 dev-days.

## 11. Phase 7 — pilot and cutover

Deliverables

- Make the current production database tenant `default` in place — no dump/restore.
- Onboard 2–3 pilot owners; wire their domains.
- Update [ARCHITECTURE.md](../ARCHITECTURE.md), [DEPLOYMENT.md](DEPLOYMENT.md) and the
  README for the multitenant topology.
- Sales demo uses an isolated demo tenant with a seeded dataset, never a pilot tenant.
  The current demo admin hardcodes `admin`/`admin123`
  (`backend/services/auth/demo-admin.js:1-2`) and must be refused at startup when
  `NODE_ENV=production` and the flag is on.
- Rollback plan: keep the single-tenant entry point working until the pilot proves out.

Acceptance

- Existing customer unaffected for 7 consecutive days post-cutover.
- Three pilots running with independent data, backups and billing records.

Effort: 5–8 dev-days.

## 12. Total estimate

| Phase | Dev-days |
| --- | --- |
| 0 Foundation | 3–5 |
| 1 Provisioning + routing | 4–6 |
| 2 Media + workers | 3–4 |
| 3 Backup + ops | 3–5 |
| 4 Signup + billing | 7–10 |
| 5 Frontend | 4–6 |
| 6 Hardening | 4–6 |
| 7 Pilot | 5–8 |
| **Total** | **33–50** |

Phases 0–3 (13–20 days) are the minimum for "two real tenants running safely".
Phases 4–7 are what makes it self-serve SaaS.

## 13. Risks and mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| A query runs without tenant context | Data leak between owners — the only fatal failure mode | Context throws by default; isolation suite in CI; no fallback to "default" |
| Pool explosion | Database refuses connections at ~N tenants | Per-tenant max 4–5, LRU eviction, global ceiling, readycheck reports pressure |
| Migration drift across tenants | Some tenants on old code | `migrate-all` with checksum report, drift alert, migrations run before traffic |
| Managed Postgres forbids `CREATE DATABASE` | B impossible on the chosen host | Phase-0 gate; `schema-plane.js` shares everything except provision/connect |
| Backup is MySQL-only today | No verified restore for Postgres tenants | Phase 3 adds `pg_dump` parity before any paid tenant |
| Domain/subdomain expiry or SSL per tenant | Outage for one owner | Wildcard certificate, custom domain on the control plane, expiry monitoring |
| A tenant's slow query degrades others | Shared blast radius | Per-tenant pool (B's advantage), statement timeouts, per-tenant rate limits |
| Secrets in git | `backend/.env` is tracked despite `.gitignore` | Untrack and rotate before Phase 1; per-tenant credentials now come from a secret store |

## 14. Explicitly out of scope

- Moving existing tables to a `venue_id` shape (that is option A; not needed here).
- Cross-tenant customer identity (one phone number across multiple owners). Each tenant
  keeps its own `customers` table; a shared identity layer would be a separate project.
- Cross-tenant analytics beyond the control-plane rollup.
- Automatic gateway refunds per tenant; refund behaviour is unchanged.

## 15. Open decisions

1. Self-hosted VPS vs managed Postgres (blocks Phase 0).
2. Subdomain-only first, or custom domains from day one.
3. Separate database server per tenant, or one server hosting many tenant databases
   (recommended: one server, database-per-tenant, migrate off when limited).
4. Whether a platform-admin UI ships in v1 or the control plane stays CLI + SQL until
   the first ten tenants.

## 16. Progress log

### Phase 0 — foundation (done)

- `backend/tenancy/context.js`: `AsyncLocalStorage` context; fails closed with `TENANT_CONTEXT_MISSING`.
- `backend/tenancy/host.js`: Host normalisation, custom domain, subdomain and localhost resolution.
- `backend/tenancy/pool.js`: per-target pool factory, server-level pool for provisioning, `endPool` for both drivers, `DATABASE_URL` database rewriting.
- `backend/tenancy/control-plane.js`: auto-created platform schema (tenants, tenant domains, tenant storage).
- `backend/database.js`: same exports as before; single/multi mode; `forEachTenant`.
- Tests: `tenancy-context`, `tenancy-host`, `tenancy-registry`, `tenancy-router` (all DB-free).

### Phase 1 — provisioning and routing (done)

- `backend/tenancy/router.js` + wiring in `app.js` (after health/runtime-config, before routes and audit).
- `backend/tenancy/bootstrap.js`: database → migrations → settings → owner → media dir → control-plane row.
- `backend/tenancy/register-default.js`: adopts the existing database as tenant `default` in place.
- CLI: `tenant:create`, `tenant:admin`, `tenant:clone-slots`, `tenant:migrate` (with `--check`), `tenant:list`, `tenant:register-default`.
- Isolation test `tests/integration/tenancy-isolation.test.js` (real MySQL, `RUN_DB_TESTS=1`): separate databases, per-tenant bookings/slots/settings/users, no cross-tenant read, fail-closed outside a context.
- End-to-end HTTP smoke (manual, not committed): resolver → tenant DB → owner login → admin bookings; unknown host 404; same token on an unprovisioned host 404.

### Phase 2 — media and workers (done)

- `backend/tenancy/media.js` + `media.service.js` now write/read `MEDIA_DIR/<tenant>/`.
- `db.forEachTenant` + per-tenant loops in the season scheduler, notification worker and refund worker; one tenant's failure is logged and does not stop the rest.

### Still open

- Frontend host awareness and same-origin API base (Phase 5).
- Per-tenant backup/restore (`backup.js` is MySQL-only today) — Phase 3.
- Signup, onboarding, plans and billing — Phase 4.
- Rate limiting, CORS allowlist, security headers, isolation suite in CI — Phase 6.
- JWT tenant claim is *not* required with database-per-tenant (the token carries `users.id`, and that row only exists in one tenant database); revisit only if a shared identity layer is added.
