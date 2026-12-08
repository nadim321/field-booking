# Deployment steps for the current release (shared hosting / cPanel)

This is the short, host-side checklist for the release built on 2026-12-06.
See [DEPLOYMENT.md](DEPLOYMENT.md) for the full reference and
[MOBILE_MULTITENANT.md](MOBILE_MULTITENANT.md) for multi-tenant setup.

## Release artifact

`artifacts/booking-2026-12-06T04-14-40-559Z.zip` (442 KB).

It contains the backend source, the built Angular frontend in `backend/public`,
`.env.example`, and migrations **012**, **013** and **014**. It does **not**
contain a private `.env`, `node_modules`, or secrets. The multi-tenant module
(`backend/tenancy/`) is included but inactive while `MULTITENANT=false`.

Current live verification (after deployment): `/health/live`, `/health/ready`,
`api/admin/daily-summary`, `api/admin/cancellation-requests`,
`api/admin/daily-closings`, `api/admin/audit-log` and `api/mobile/config` all
return **200**.

## Before you start

```bash
mysqldump -u <db_user> -p <db_name> > backup_before_release.sql
cp -a <current_release_dir> <current_release_dir>_old   # rollback copy
cp -a /home/dreamscr/turf-media /home/dreamscr/turf-media-backup
```

Requirements: **Node.js 22+** (`node -v`), MySQL client tools, and a DB user
with **CREATE / ALTER / INDEX / REFERENCES** privileges (needed by migrations).

## 1. Upload and extract

Upload the ZIP to a new directory on the server (for example `~/booking-new/`)
and extract it. The archive contains a `backend/` folder.

## 2. Environment

Copy the existing private `.env` into the new `backend/` directory. Keep all
current values (DB, email, SSLCommerz, URLs, MEDIA_DIR) unchanged. Add/verify
this block:

```ini
NODE_ENV=production
PORT=5000
RUN_MIGRATIONS=true
SCHEDULER_ENABLED=true
NOTIFICATION_WORKER_ENABLED=true
REFUND_WORKER_ENABLED=true
EXPO_PUSH_ENABLED=false
MULTITENANT=false
BOOKING_SMS_PROVIDER=mock
HOLD_EXPIRY_MINUTES=7
EMAIL_SECURE=true
```

Notes:

- `NODE_ENV=production` is required; without it the app runs in development mode.
- `RUN_MIGRATIONS=true` applies 012/013/014 at startup. Do **not** use
  `RUN_MIGRATIONS=false` unless you run `npm run migrate` yourself and then
  `npm run migrate:check`.
- `MULTITENANT=false` keeps the existing single-turf behaviour. See below if you
  want to enable it.
- `DB_CLIENT` is harmless/legacy, but `SSLCOMMERZ_STORE_ID`,
  `SSLCOMMERZ_STORE_PASSWORD` and `SSLCOMMERZ_IS_LIVE` must stay in `.env`
  (they are now documented in `.env.example`).

For production also set:

```ini
DEMO_ADMIN_LOGIN_ENABLED=false
MY_BOOKINGS_DEMO_CODE_ENABLED=false
OTP_LOG_CODE=false
SSLCOMMERZ_IS_LIVE=true   # only with real/live credentials
```

## 3. Install and migrate

```bash
cd ~/booking-new/backend
npm ci --omit=dev
npm run migrate
npm run migrate:check
```

`npm run migrate:check` must exit cleanly. A mismatch means the deployed code and
database are out of sync — stop and investigate before switching traffic.

## 4. Restart and verify

Restart with the cPanel Node.js application manager / process supervisor.
`NODE_ENV=production` and `MEDIA_DIR` must point outside the release directory.

```bash
curl -s https://booking.dreamscraftbd.com/health/ready
```

Then verify the previously missing endpoints with a valid admin token:

```bash
TOKEN=$(curl -s -X POST https://booking.dreamscraftbd.com/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"<admin>","password":"<password>"}' \
  | python3 -c 'import sys,json;print(json.load(sys.stdin)["token"])')

for p in admin/daily-summary admin/cancellation-requests \
         admin/daily-closings admin/audit-log mobile/config; do
  printf '%-30s ' "$p"
  curl -s -o /dev/null -w 'HTTP %{http_code}\n' \
    -H "Authorization: Bearer $TOKEN" \
    "https://booking.dreamscraftbd.com/api/$p"
done
```

All should be **200** (`admin/expenses` needs `?start=YYYY-MM-DD&end=YYYY-MM-DD`).

## If you see 503 instead of 200

503 means the Node process did not start; it is not a route problem.

```bash
cd ~/booking-new/backend
node -v                       # must be >= 22
node -e "require('./config/env').validate(); console.log('config OK')"
node server.js                # foreground: print the real startup error
```

Common causes:

- Old Node version — select Node 22 in the cPanel Node.js selector.
- DB user lacks CREATE/ALTER/INDEX — grant privileges or run migrations as a
  privileged user once.
- `MEDIA_DIR` inside the release directory — it must be an absolute path
  outside it (for example `/home/dreamscr/turf-media`).
- `NODE_ENV=production` added but the new ZIP was not uploaded.

Temporary rollback: point the web app back at `<current_release_dir>_old` and
restore the SQL backup if a migration partially applied. Data is not lost by
extracting the new release into a separate directory.

## Multi-tenant mode and the mobile app

`MULTITENANT=false` (current state): nothing changes for the app. The directory
returns one turf on the current host.

To turn it on, follow [MOBILE_MULTITENANT.md](MOBILE_MULTITENANT.md): set
`MULTITENANT=true`, `CONTROL_DB_NAME`, `TENANT_ROOT_DOMAIN`, then run
`npm run tenant:register-default` and `npm run tenant:create -- ...`.

How one APK serves many turfs:

1. The app first calls `GET /api/directory/turfs` on the central host
   (`EXPO_PUBLIC_API_ORIGIN`, bundled at build time). This route works without a
   tenant context.
2. The customer picks a turf; its host is stored in SecureStore and used for all
   later `/api/*` calls.
3. Login tokens carry a `tenant` claim. A token from turf A used on turf B is
   rejected with `403 TENANT_TOKEN_MISMATCH`.
4. Changing turf signs the user out. Payment callbacks use the host that started
   the payment, so each tenant's data and money stay separate.
5. QR/deep link `kickoffarena://app/turf/<id>` selects a tenant directly.

No per-tenant APK is needed.

## Security after any credential exposure

Rotate every credential that was pasted into chat: the Expo token
(`EXPO_TOKEN`), `JWT_SECRET`, DB password, email password and SSLCommerz
credentials. Revoke the Expo token at <https://expo.dev/settings/access-tokens>
and issue a new one for future builds. Keep secrets out of Git.
