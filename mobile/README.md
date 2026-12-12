# KICKOFF ARENA — Mobile App

Expo (React Native + TypeScript) app for Android and iOS. **Single app with role switch** (customer / staff); switching roles signs out and requires re-login. Web code in `../frontend/` is unchanged — both clients use the same backend API.

## Requirements
- Node **22.13+** (SDK 58 requirement; `nvm use 22`)
- Backend running from `../backend` (see root README)
- Android emulator / iOS simulator or a physical device with Expo Go / development build

## Setup

```bash
cd mobile
npm install
cp .env.example .env        # set EXPO_PUBLIC_API_ORIGIN for your machine/device
npx expo start
```

`EXPO_PUBLIC_API_ORIGIN` is the backend origin **without** `/api`:
- Android emulator: `http://10.0.2.2:5000`
- iOS simulator: `http://localhost:5000`
- Physical device: your machine's LAN IP, e.g. `http://192.168.1.5:5000`

Defaults in `src/lib/config.ts` already cover the two simulator cases.

## Troubleshooting
- **`TypeError: Promise.withResolvers is not a function`** — you are on Node 20; SDK 58 / Metro needs Node **22.13+**. Run `nvm use` (`.nvmrc` pins 22) before `npx expo start --clear`.
- **"Network error" on web** — the backend must be running on port 5000, and web uses `EXPO_PUBLIC_API_ORIGIN_WEB` (default `http://localhost:5000`). Do not use the Android emulator alias `10.0.2.2` in a desktop browser.
- **Buttons appear but login fails** — check the backend log: `DB_DRIVER` must match the actual server (`mysql` for MySQL on 3306), and credentials must be valid.
- **No SMS on dev** — set `OTP_DEBUG_CODE=true` in `backend/.env`: the 6-digit code is returned in the API response and shown on the OTP screen (also logged when `OTP_LOG_CODE=true`). Demo mode (`MY_BOOKINGS_DEMO_CODE_ENABLED=true`) uses the fixed code `123456`. Disable both in production.

## Structure

```
src/
  app/            Expo Router routes (root layout, welcome, logins, customer/, staff/)
  api/            customer.ts / staff.ts / system.ts + types (mobile-owned)
  auth/           session (SecureStore), AuthProvider, role switch
  i18n/           বাংলা / English
  theme/          design tokens
  shared/         UI kit, WebView payment, push handlers
```

## Staff features (web parity)

Bottom tabs: **Search · Operations · More · Profile**. The **More** hub exposes:

| Screen | Endpoint(s) | Access |
|---|---|---|
| Dashboard (stats + season requests) | `GET /api/admin/stats`, `/api/admin/recurring-bookings` | any staff |
| Collections report + reversal | `GET /api/admin/collections`, `POST /api/admin/collections/:id/reverse` | any staff |
| Collection history (per booking) | `GET/POST /api/admin/bookings/:id/collections` | any staff |
| Notifications (filters, detail, resend/retry) | `/api/admin/notifications*` | any staff |
| Calendar (week grid) | `GET /api/admin/calendar` | any staff |
| Field configuration | `GET/PUT /api/admin/settings` | manager+ |
| Slot setup (price/category/active) | `/api/admin/slots` | manager+ |
| Team access (accounts CRUD) | `/api/admin/admins` | owner/admin |
| Change password | `POST /api/auth/change-password` | non-demo staff |

## Backend endpoints used
Existing: `/api/customer/auth/*`, `/api/slots/available`, `/api/slots/hold`, `/api/slots/confirm`, `/api/bookings/:id/result`, `/api/bookings/:id/pdf`, `/api/customer/bookings`, `/api/payments/*`, `/api/auth/login`, `/api/admin/bookings`, `/api/admin/collections`, `/api/admin/daily-summary`, `/api/admin/daily-closings`, `/api/booking-policy`, `/api/settings/public`.
Added for mobile: `GET /api/mobile/config`, `POST /api/mobile/device-token` (migration 014 `mobile_device_tokens`).

Staff parity additions live in `src/api/admin.ts` (collections report/reversal, notifications, team access, settings, slots, calendar, recurring, stats).

## Push notifications
Push is optional and **off by default**. Set `EXPO_PUSH_ENABLED=true` on the backend and configure EAS project credentials; the app registers an Expo push token after login and sends it to `/api/mobile/device-token`. Booking, verified-payment and cancellation events notify staff devices.

## Checks

```bash
npm run typecheck
npx expo-doctor
npx expo export --platform android
npx expo export --platform ios
npx expo export --platform web   # optional preview (react-native-web + react-dom installed)
```

`npm run web` (`expo start --web`) also works and is handy for quick UI checks; the app still targets Android/iOS for release. Web resolves `notifications.web.ts` (push is Android/iOS-only) and uses `localStorage` instead of `SecureStore` via `src/lib/storage.ts`.

## Builds (EAS)

```bash
npx eas-cli@latest build --platform android --profile preview
npx eas-cli@latest build --platform ios --profile preview
```

Configure `extra.eas.projectId` in `app.json` after linking the project to your Expo account.
