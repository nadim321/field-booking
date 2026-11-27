# নতুন টার্ফ (tenant) যোগ করার পূর্ণ নির্দেশিকা

এই ডকুমেন্টে ধাপে ধাপে আছে: নতুন মালিককে সিস্টেমে যুক্ত করা, তার নিজস্ব ডেটাবেস তৈরি,
স্লট সেট করা, ডোমেইন চালু করা, এবং পরে দেখাশোনা করা।

সম্পর্কিত: [multi-tenant architecture](../ARCHITECTURE.md#multi-tenant-mode-saas),
[deployment](DEPLOYMENT.md#multi-tenant-saas-deployment),
[roadmap](MULTITENANT_ROADMAP.md)।

---

## ০. ধারণাটা একবার বুঝে নিন

প্রতিটি টার্ফ মালিকের জন্য আলাদা **database** থাকে। একটাই অ্যাপ প্রসেস সবাইকে সার্ভিস দেয়,
আর কোন request কার, সেটা ঠিক হয় **Host header** দিয়ে (যেমন `dhaka.example.com`)।

```
একটাই কোড + একটাই প্রসেস
├── booking_control        ← control plane: কোন tenant, কোন ডোমেইন, কোন ডেটাবেস
├── turf_booking           ← tenant "default" (আপনার বর্তমান ইনস্টল)
├── turf_dhaka             ← tenant "dhaka"
├── turf_sylhet            ← tenant "sylhet"
└── turf_<নতুন>            ← প্রতিটি নতুন tenant
```

| জিনিস | কার Owned |
| --- | --- |
| bookings, slots, users, settings, expenses | প্রতি tenant-এর আলাদা (আলাদা DB) |
| ছবি/লোগো | `MEDIA_DIR/<tenant-id>/` |
| tenant list, ডোমেইন ম্যাপিং | `booking_control` |
| কোড, `.env`, SSL certificate | সবাই একসাথে |

**গুরুত্বপূর্ণ:** tenant আলাদা DB পায়, তাই `customers.phone_e164`, `users.username`,
slot/date uniqueness সবই স্বয়ংক্রিয়ভাবে per-tenant। একই ফোন নম্বর দুটো টার্ফে
আলাদা customer হিসেবে থাকবে।

---

## ১. আগে যাচাই করুন: multitenant চালু আছে?

```bash
cd ~/Project/Booking/backend
grep -E '^(MULTITENANT|CONTROL_DB_NAME|TENANT_ROOT_DOMAIN|DB_NAME|MEDIA_DIR)=' .env
```

প্রয়োজনীয় মান:

```dotenv
MULTITENANT=true
CONTROL_DB_NAME=booking_control          # DB_NAME থেকে আলাদা হতে হবে
TENANT_ROOT_DOMAIN=example.com,localhost  # কমা দিয়ে একাধিক
DB_NAME=turf_booking                      # tenant "default"-এর ডেটাবেস
MEDIA_DIR=/var/lib/booking/media          # production-এ absolute, release-এর বাইরে
```

> `MEDIA_DIR` না থাকলে বা লিখার অনুমতি না থাকলে tenant তৈরি **শেষ ধাপে** ব্যর্থ হবে —
> মাঝপথে DB তৈরি হয়ে যাবে, কিন্তু registration হবে না। তাই আগে নিশ্চিত করুন:
> `mkdir -p "$(grep '^MEDIA_DIR=' .env | cut -d= -f2)"`

**তারপর একবার সার্ভার চালু করুন** — `booking_control` ডেটাবেস ও তার তিনটা টেবিল
(`tenants`, `tenant_domains`, `tenant_storage`) নিজে থেকেই তৈরি হবে:

```bash
npm start                    # backend ডিরেক্টরি থেকে
npm run tenant:list          # খালি তালিকা দেখালে control plane ঠিক আছে
```

> এটা migration নয়। control plane প্রথম ব্যবহারেই নিজে তৈরি হয়
> (`backend/tenancy/control-plane.js`)। তাই `DB_USER`-এর `CREATE DATABASE` ও
> `CREATE TABLE` permission থাকা দরকার। না থাকলে DBA দিয়ে control ডেটাবেসটা
> আগে বানিয়ে নিন — ভেতরের টেবিল app নিজেই বানাবে।

### পুরোনো ইনস্টলেশনকে tenant "default" বানানো

আগে থেকেই এক টার্ফ চললে (আমাদের ক্ষেত্রে সত্যি), সেটাকে প্রথম tenant হিসেবে নিবন্ধন করুন।
**কোনো ডেটা সরানো লাগে না:**

```bash
npm run tenant:register-default
npm run tenant:list
# default  active  db=turf_booking  hosts=-  Default Turf
```

`localhost`/`127.0.0.1`-এ আসা সব request tenant `default`-এ যায় (`DEFAULT_TENANT`)।

---

## ২. নতুন tenant তৈরি করা

### ২.১ মালিকের তথ্য ঠিক করুন

| কী | নিয়ম |
| --- | --- |
| tenant id | `dhaka`, `mirpur-2` — ছোট হাতের অক্ষর/সংখ্যা/হাইফেন, সর্বোচ্চ ৪০, শুরু-শেষ alphanumeric |
| নাম | যেকোনো লেখা (ড্যাশবোর্ডে দেখাবে) |
| ডোমেইন | `<id>.example.com` হলে id-ই যথেষ্ট; custom ডোমেইন আলাদা (§৫) |
| ডেটাবেস | না দিলে স্বয়ংক্রিয়ভাবে `turf_<id>` (হাইফেন → `_`) |
| owner password | **কমপক্ষে ৮ অক্ষর** |

### ২.২ এক কমান্ডে সব

```bash
cd ~/Project/Booking/backend
TENANT_OWNER_PASSWORD='এক-টা-শক্ত-পাসওয়ার্ড' \
npm run tenant:create -- \
  --id dhaka \
  --name "Dhaka Turf" \
  --host dhaka.example.com \
  --owner-username dhakaowner
```

এই এক কমান্ডে যা হয়:

1. `turf_dhaka` ডেটাবেস তৈরি (না থাকলে)
2. ১৩টা migration চালানো → সব টেবিল
3. ডিফল্ট settings বসানো (advance %, turf_name ইত্যাদি)
4. owner অ্যাকাউন্ট তৈরি (`role='owner'`, bcrypt hash)
5. `MEDIA_DIR/dhaka/` ফোল্ডার
6. `booking_control`-এ tenant + ডোমেইন + storage row

সফল আউটপুট:

```
Tenant dhaka provisioned
  database : turf_dhaka
  media    : /var/lib/booking/media/dhaka
  host     : dhaka.example.com
  owner    : created
```

> **পাসওয়ার্ড কেন env দিয়ে?** `--owner-password` দিলে সেটা shell history ও
> `ps` output-এ থেকে যায়। `TENANT_OWNER_PASSWORD` নিরাপদ।

### ২.৩ owner ছাড়া tenant (অপশনাল)

```bash
npm run tenant:create -- --id khulna --name "Khulna Turf" --host khulna.example.com
```

পরে অ্যাকাউন্ট বানাতে চাইলে:

```bash
TENANT_OWNER_PASSWORD='...' npm run tenant:admin -- \
  --tenant khulna --username khulnaowner

# ভিন্ন role:
TENANT_OWNER_PASSWORD='...' npm run tenant:admin -- \
  --tenant khulna --username khulnastaff --role staff
```

> ⚠️ multitenant mode-এ পুরোনো `npm run admin:create` **কাজ করে না** — সে tenant
> context ছাড়া ডেটাবেসে যায় এবং `TENANT_CONTEXT_MISSING` দেয়। সবসময়
> `tenant:admin` ব্যবহার করুন; এটা control plane থেকে সঠিক ডেটাবেস বের করে।

### ২.৪ একই সাথে দুই tenant হলে `--database` আলাদা করুন

```bash
npm run tenant:create -- --id gulshan --name "Gulshan Turf" --host gulshan.example.com --database turf_gulshan
```

---

## ৩. স্লট সেট করা (বাধ্যতামূলক)

নতুন tenant-এর ডেটাবেস খালি — তাই customer-facing পেজে দেখা যাবে
**"No active slots available for this date"**। এটা বাগ নয়।

দুটো উপায়:

### ক. অন্য tenant থেকে কপি (দ্রুত)

```bash
# আগে দেখে নিন কী হবে
npm run tenant:clone-slots -- --from default --to dhaka --dry-run

# সত্যিই কপি করুন
npm run tenant:clone-slots -- --from default --to dhaka

# একসাথে সব tenant-এ
npm run tenant:clone-slots -- --from default --to-all
```

কী কপি হয়: `start_time`, `end_time`, `price`, `is_active`, `category`।
যে সময় আগে থেকেই আছে সেটা **হাত দেওয়া হয় না** — তাই বারবার চালানো নিরাপদ।
bookings/blocks/holds/settings কখনো কপি হয় না।

### খ. অ্যাডমিন প্যানেল থেকে হাতে

`https://<tenant-host>/admin/login` → owner দিয়ে ঢুকুন → **Slot Setup** →
সময়, দাম, category দিন। সময়-ভিত্তিক দাম আলাদা হলে এটাই সঠিক উপায়।

### তারপর branding

**Field Configuration** পেজে turf name, ফোন, WhatsApp, ঠিকানা, ম্যাপ লিংক,
লোগো ও ৮টা পর্যন্ত ছবি। এগুলো সেই tenant-এর DB-তেই থাকে।

---

## ৪. যাচাই

### ৪.১ API দিয়ে (প্রোডাকশনে সবচেয়ে সহজ)

```bash
# কোন tenant কোন ডেটাবেসে
npm run tenant:list

# ওই tenant-এর branding
curl -s -H "Host: dhaka.example.com" https://your-domain.com/api/settings/public | head -c 300

# স্লট আছে কি না
curl -s -H "Host: dhaka.example.com" "https://your-domain.com/api/slots/available?date=$(date -d '+1 day' +%F)"
```

প্রত্যাশিত: `200`, `X-Tenant: dhaka`, `slots` array-তে ভরা ডেটা।
অচেনা host হলে: `404` + `TENANT_NOT_FOUND`।

### ৪.২ ব্রাউজারে

1. `https://dhaka.example.com/` → ওই tenant-এর নাম/লোগো দেখা যাবে
2. `/admin/login` → owner username + পাসওয়ার্ড
3. একটি টেস্ট বুকিং করে দেখুন বুকিং ওই tenant-এর ড্যাশবোর্ডে আসছে
4. অন্য tenant-এর ড্যাশবোর্ডে **ঢোকার চেষ্টা করুন** — 403 পাওয়া উচিত
   (`TENANT_TOKEN_MISMATCH`), কারণ token tenant-এ bound

### ৪.৩ লোকাল ডেভেলপমেন্টে

`*.localhost` সরাসরি কাজ করে, `/etc/hosts` edit লাগে না:

```
http://dhaka.localhost:4200
http://sylhet.localhost:4200
http://localhost:4200      → tenant "default"
```

`example.com` ধরনের নাম লাগলে `/etc/hosts`-এ যোগ করুন:

```bash
sudo sh -c 'echo "127.0.0.1 dhaka.example.com sylhet.example.com" >> /etc/hosts'
```

---

## ৫. ডোমেইন ও SSL (প্রোডাকশন)

### ৫.১ সাবডোমেইন দিয়ে (সহজ, সুপারিশকৃত)

1. DNS-এ wildcard রেকর্ড:
   ```
   *.example.com    A       <সার্ভারের IP>
   ```
2. wildcard certificate (Let's Encrypt):
   ```bash
   sudo certbot certonly --dns-cloudflare -d 'example.com' -d '*.example.com'
   ```
3. `TENANT_ROOT_DOMAIN=example.com` — ব্যস। `dhaka.example.com` স্বয়ংক্রিয়ভাবে
   tenant `dhaka`-তে যাবে, আলাদা কোনো registration লাগে না।

> সাবডোমেইন হলে `tenant_domains`-এ row দরকার নেই। কিন্তু `tenant:create --host` দিলে
> row-টা তৈরি হয় — ক্ষতি নেই, exact match আগে চেক হয়।

### ৫.২ নিজের ডোমেইন (custom domain)

মালিকের নিজের ডোমেইন যেমন `royalturf.com` চাইলে:

1. মালিকের DNS-এ `royalturf.com → A <সার্ভারের IP>`
2. SSL তুলুন (`certbot certonly -d royalturf.com`)
3. `tenant_domains`-এ ম্যাপিং যোগ করুন (এখনো CLI নেই):

   ```sql
   -- booking_control ডেটাবেসে
   INSERT INTO tenant_domains (host, tenant_id) VALUES ('royalturf.com', 'dhaka');
   ```

4. সার্ভার restart **লাগে না** — কিন্তু cache ৩০ সেকেন্ড (নিচে §৯ দেখুন)।

প্রতিটি custom ডোমেইনের জন্য আলাদা certificate লাগবে। অনেক ডোমেইন হলে
একটা reverse proxy (Caddy/Nginx) দিয়ে SSL অটোমেশন ভালো।

### ৫.৩ `PUBLIC_SITE_URL`

SEO/canonical/OG tag-এর ডিফল্ট। Tenant ভেদে host থেকে নিজেই তৈরি হয়
(`shareMetadata`), তাই tenant-দের জন্য এটা বদলাতে হবে না।

---

## ৬. কোড আপডেটের পর migration

প্রতিটি tenant-এর আলাদা DB, তাই schema বদলালে **সব tenant-এ** চালাতে হবে:

```bash
# আগে দেখুন কে পিছিয়ে আছে (কিছু বদলায় না)
npm run tenant:migrate -- --check

# সব tenant-এ চালান
npm run tenant:migrate

# শুধু একজনকে
npm run tenant:migrate -- --id dhaka
```

একজনও ব্যর্থ হলে কমান্ড **non-zero exit** দেয় — CI/deploy থামিয়ে দেবে, ঠিক আছে।

> যে tenant পিছিয়ে আছে, তার request `503 TENANT_SCHEMA_PENDING` পাবে।
> এটা ইচ্ছাকৃত: পুরোনো schema-তে সার্ভিস দিয়ে ভুল ডেটা লেখার চেয়ে বন্ধ থাকা ভালো।

**নতুন tenant বানানোর আগে** সবসময় নিশ্চিত করুন migration list আপডেট:
`backend/migrations/runner.js`-এর array-তে নতুন ফাইল যোগ করতে হয়, নাহলে
নতুন tenant-এ সেটা যাবে না।

---

## ৭. suspend / resume / মুছে ফেলা

### suspend (টাকা বাকি, চুক্তি শেষ — ডেটা রেখে বন্ধ)

```sql
-- booking_control
UPDATE tenants SET status = 'suspended', updated_at = CURRENT_TIMESTAMP WHERE id = 'dhaka';
```

ফলাফল: ওই tenant-এর সব request `503 TENANT_UNAVAILABLE`। অন্য tenant অক্ষত।
কতক্ষণে কার্যকর: **সর্বোচ্চ ৩০ সেকেন্ড** (registry cache TTL), নতুন request-এ সাথে সাথে।

আবার চালু:

```sql
UPDATE tenants SET status = 'active', updated_at = CURRENT_TIMESTAMP WHERE id = 'dhaka';
```

### tenant সম্পূর্ণ মুছে ফেলা (অপরিবর্তনীয়!)

⚠️ আগে ব্যাকআপ নিন, তারপর:

```sql
-- ১. control plane থেকে সরান (ডোমেইন/storage row নিজেই cascade হবে না, হাতে সরান)
DELETE FROM tenant_domains WHERE tenant_id = 'dhaka';
DELETE FROM tenant_storage WHERE tenant_id = 'dhaka';
DELETE FROM tenants        WHERE id = 'dhaka';
```

```bash
# ২. ডেটাবেস ফেলে দিন
mysql -u <user> -p -e 'DROP DATABASE turf_dhaka;'

# ৩. ওই tenant-এর মিডিয়া সরান  ← শুধু ওই সাবফোল্ডার
rm -rf /var/lib/booking/media/dhaka
```

মুছে ফেলা **পূর্বাবস্থায় ফেরানো যায় না**। তাই প্রথমে suspend করাই নিরাপদ।

---

## ৮. ব্যাকআপ

- **প্রতি tenant আলাদা dump** (`backup.js` এখনো single-DB; MySQL-only):
  ```bash
  DB_NAME=turf_dhaka npm run backup
  ```
- `booking_control`-ও ব্যাকআপ করুন — এটাই tenant ↔ ডেটাবেস ম্যাপিং।
- `MEDIA_DIR/<tenant>/` আলাদা করে ব্যাকআপ করুন।
- **restore drill** করুন: অন্য নামে restore করে `npm run tenant:migrate -- --id <tenant> --check`।

> সীমাবদ্ধতা: `backup.js`/`restore.js` এখনো MySQL-only এবং এক ডেটাবেস ধরে লেখা।
> প্রতি tenant-এ আলাদা করে চালাতে হবে। PostgreSQL-এ `pg_dump` path এখনো যোগ হয়নি
> ([roadmap](MULTITENANT_ROADMAP.md) §Phase 3)।

---

## ৯. লোকাল ডেভেলপে multitenant চালানো

```bash
cd ~/Project/Booking
npm start --prefix backend     # :5000
npm start --prefix frontend    # :4200  (proxy.conf.json /api → :5000)
```

| Host | Tenant |
| --- | --- |
| `localhost:4200`, `127.0.0.1:4200` | `default` |
| `dhaka.localhost:4200` | `dhaka` |
| `sylhet.localhost:4200` | `sylhet` |
| অজানা কিছু | `404 TENANT_NOT_FOUND` |

### ⚠️ `npm run dev` (node --watch) ব্যবহার করবেন না

টেস্টের সময় এটা পুরোনো কোড ধরে রাখে এবং বিভ্রান্তিকর ফল দেয় (আজ এতে অনেক সময়
নষ্ট হয়েছে)। multitenant যাচাইয়ের সময় সাধারণ `npm start` ব্যবহার করুন, কোড বদলালে
হাতে restart করুন।

### cache
tenant resolution **৩০ সেকেন্ড** cache হয় (`TENANT_CACHE_TTL_MS`)।
নতুন tenant / নতুন ডোমেইন যোগ করার পর সাথে সাথে না দেখলে ৩০s অপেক্ষা করুন বা
backend restart দিন।

---

## ১০. সীমাবদ্ধতা (এখনো নেই)

এগুলো এখনো নেই — গ্রাহককে প্রতিশ্রুতি দেওয়ার আগে জেনে রাখুন:

| নেই | প্রভাব |
| --- | --- |
| self-signup / স্বয়ংক্রিয় onboarding | প্রতিটি tenant আপনাকে CLI দিয়ে বানাতে হবে |
| plan / trial / billing | সাবস্ক্রিপশন, invoice, বকেয়া — কিছুই নেই; suspend হাতে |
| প্রতি tenant আলাদা DB credential | সব tenant একই server user ব্যবহার করে |
| custom domain যোগ করার CLI | `tenant_domains`-এ সরাসরি SQL |
| per-tenant backup/restore এক কমান্ডে | প্রতি tenant আলাদা চালাতে হবে |
| প্রশাসনিক ড্যাশবোর্ড (সব tenant দেখা) | `tenant:list` CLI-ই একমাত্র উপায় |
| rate limiting / CORS allowlist / helmet | এখনো সাধারণ সেটআপ |

---

## ১১. সমস্যা হলে (আজ যেগুলো ঠেকেছে)

| উপসর্গ | কারণ | সমাধান |
| --- | --- | --- |
| সব tenant একই ডেটা দেখায় | frontend hardcoded `localhost:5000` | `apiBaseUrl` এখন `/api`; `frontend/proxy.conf.json` আছে কি দেখুন |
| `Could not load slots` অথচ API 200 | host চেনা যায়নি (404) | `TENANT_ROOT_DOMAIN`-এ ওই root আছে কি দেখুন |
| `dhaka.localhost` → 404 | root domain-এ `localhost` ছিল না | `TENANT_ROOT_DOMAIN=example.com,localhost` (এখন `.localhost` নিজেই কাজ করে) |
| `No active slots available` | খালি tenant DB | §৩ — `tenant:clone-slots` |
| `503 TENANT_SCHEMA_PENDING` | ওই tenant পিছিয়ে | `npm run tenant:migrate -- --id <id>` |
| `503 TENANT_UNAVAILABLE` | status active নয় | §৭ suspend দেখুন |
| `EADDRINUSE` | পুরোনো সার্ভার চলছে | `ss -ltnp \| grep -E ':(5000\|4200)'` দিয়ে pid বের করে বন্ধ করুন |
| অন্য tenant-এর token দিয়ে 403 | সঠিক আচরণ | tenant-এ token bound (`TENANT_TOKEN_MISMATCH`) |
| `mkdir '/home/user' permission denied` | `MEDIA_DIR` ভুল/অনুপস্থিত | `.env`-এ সঠিক absolute path দিন |
| `Duplicate key name 'ix_otp_phone_created'` | পুরোনো DB-তে migration 010 আরেকবার | এটা পরিচিত purge-পূর্ব সমস্যা; স্থায়ী সমাধান আলাদা কাজ |

---

## ১২. CLI রেফারেন্স

সব কমান্ড `backend/` থেকে (`--prefix backend` দিয়েও চলে):

| কমান্ড | কাজ |
| --- | --- |
| `npm run tenant:list` | সব tenant, তাদের ডেটাবেস ও ডোমেইন |
| `npm run tenant:register-default` | বর্তমান ইনস্টলকে tenant `default` হিসেবে নিবন্ধন |
| `npm run tenant:create -- --id <id> --name "<নাম>" [--host] [--database] [--owner-username]` | নতুন tenant + DB + migration + settings + owner |
| `npm run tenant:admin -- --tenant <id> --username <name> [--role owner\|manager\|staff]` | ওই tenant-এ অ্যাকাউন্ট তৈরি |
| `npm run tenant:clone-slots -- --from <tenant> (--to a,b \| --to-all) [--dry-run]` | স্লট গ্রিড কপি |
| `npm run tenant:migrate [-- --id <tenant>] [-- --check]` | migration চালানো/যাচাই |

পাসওয়ার্ড `TENANT_OWNER_PASSWORD` env দিয়ে দিন — `--password` দিলে shell history-তে থাকে।

---

## ১৩. এক নজরে চেকলিস্ট

```
[ ] MULTITENANT=true, CONTROL_DB_NAME আলাদা, TENANT_ROOT_DOMAIN সেট
[ ] MEDIA_DIR লেখা-যায় এমন path
[ ] backend চালু করে `npm run tenant:list` — control plane ঠিক
[ ] (একবার) `npm run tenant:register-default`
[ ] `TENANT_OWNER_PASSWORD=... npm run tenant:create -- --id <id> --name "<নাম>" --host <host> --owner-username <owner>`
[ ] owner দেরিতে বানাতে হলে: `npm run tenant:admin -- --tenant <id> --username <owner>`
[ ] `npm run tenant:clone-slots -- --from default --to <id> --dry-run` তারপর আসল কপি
[ ] branding: Field Configuration (নাম, ফোন, ছবি)
[ ] DNS + SSL (wildcard subdomain হলে সহজ)
[ ] curl/ব্রাউজার দিয়ে যাচাই (§৪)
[ ] backup job-এ নতুন DB + media folder যোগ করুন
[ ] গ্রাহককে জানান: নিজের টার্ফের বুকিং লিংক = https://<host>/
```
