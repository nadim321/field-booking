# Mobile app + multi-tenant (Play Store, single app)

This runbook explains how **one** Play Store app serves many turfs.

## How it works

1. On first launch the app calls `GET /api/directory/turfs` on the **central** host
   (`EXPO_PUBLIC_API_ORIGIN`). This route is registered before tenant resolution,
   so it works with no tenant context and on any host.
2. The customer picks a turf. The app stores that turf's host in SecureStore
   (`kickoff.tenant.host.v1`) and uses it for **every** later `/api/*` call.
3. Login tokens are stamped with a `tenant` claim (`backend/tenancy/token.js`).
   A token from turf A is rejected on turf B with `403 TENANT_TOKEN_MISMATCH`.
4. Changing turf signs the user out. Payment redirect/IPN URLs use the host that
   started the payment, so the callback lands in the right tenant database.

In single-tenant mode (`MULTITENANT=false`) the directory returns one turf on the
current host, so the same app build works before multi-tenancy is switched on.

## Server setup (once)

```bash
cd backend
# .env
MULTITENANT=true
CONTROL_DB_NAME=booking_control       # must differ from DB_NAME
TENANT_ROOT_DOMAIN=booking.dreamscraftbd.com,localhost
DEFAULT_TENANT=default
RUN_MIGRATIONS=true

npm run migrate
npm run tenant:register-default        # existing install becomes tenant "default"
npm run tenant:list
```

Map the apex host to the existing install so it resolves to `default`:

```sql
INSERT INTO tenant_domains (host, tenant_id)
VALUES ('booking.dreamscraftbd.com', 'default');
```

For every new turf, add a DNS record + wildcard certificate for
`*.booking.dreamscraftbd.com`, then:

```bash
TENANT_OWNER_PASSWORD='strong-password' npm run tenant:create -- \
  --id dhaka --name "Dhaka Turf" \
  --host dhaka.booking.dreamscraftbd.com \
  --owner-username dhakaowner
npm run tenant:clone-slots -- --from default --to dhaka
npm run tenant:migrate -- --check
```

`tenant:create` creates the database, runs migrations, seeds settings, creates the
owner account, prepares `MEDIA_DIR/<tenant>/` and registers the control-plane rows.

Verify:

```bash
curl -s https://booking.dreamscraftbd.com/api/directory/turfs
curl -s -D- https://dhaka.booking.dreamscraftbd.com/api/settings/public | grep -i x-tenant
```

## App build

`EXPO_PUBLIC_API_ORIGIN` remains the central directory host (build-time). No
per-tenant APK is needed. Build and publish one bundle:

```bash
cd mobile
npx expo lint
npx tsc --noEmit
npx expo export --platform android
npx eas-cli@latest build --profile production --platform android
```

If you use Bun and `bun.lock` is present, use `bunx` in place of `npx`.

## Customer onboarding with QR

Each turf owner can print a QR containing:

```
kickoffarena://app/turf/<tenant-id>
```

Example: `kickoffarena://app/turf/dhaka`. Expo Router maps this to the
`/turf/[id]` screen, which resolves the tenant through the directory, selects it,
signs out any previous session and opens the welcome screen.

Android App Links / iOS Universal Links can be added later from
`docs/DEPLOYMENT.md`; the custom scheme is enough for QR use today.

## Verification matrix

| Check | Expected |
| --- | --- |
| `MULTITENANT=false`, fresh install | directory returns 1 turf, OTP + bookings work |
| `MULTITENANT=true`, apex host | `X-Tenant: default` on API responses |
| Pick `dhaka`, sign in | `X-Tenant: dhaka`, only Dhaka data visible |
| Default token on Dhaka host | `403 TENANT_TOKEN_MISMATCH` |
| Change turf in app | signed out, must sign in again |
| Payment started on Dhaka | `*_url` values are `https://dhaka.booking.../api/payments/*` |
| Suspended tenant | absent from directory; direct host returns `503 TENANT_UNAVAILABLE` |

## Production reminders

- `DEMO_ADMIN_LOGIN_ENABLED=false`, `OTP_LOG_CODE=false`, `MY_BOOKINGS_DEMO_CODE_ENABLED=false`.
- Use live SSLCommerz credentials (`SSLCOMMERZ_IS_LIVE=true`) before charging real money.
- Rotate any credential that was pasted into chat.
- The public directory exposes only `id`, `name` and `host` — never database or storage details.
