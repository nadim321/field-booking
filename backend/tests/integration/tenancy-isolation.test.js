const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const path = require('node:path');
const fs = require('node:fs/promises');
const os = require('node:os');

/**
 * Proves the two guarantees that make database-per-tenant safe:
 *   1. each tenant's data lives in its own database;
 *   2. a query issued inside tenant A's context can never read tenant B's row.
 *
 * Requires MySQL privileges to create and drop databases, so it runs only
 * with RUN_DB_TESTS=1 — the same gate as the other integration suites.
 */
test('tenant databases are isolated from each other', { skip: process.env.RUN_DB_TESTS !== '1' }, async t => {
  const config = require('../../config/env');
  const mysql = require('mysql2/promise');
  const admin = await mysql.createConnection({ ...config.database, database: undefined });
  const suffix = randomBytes(5).toString('hex');
  // Logical identifiers are DNS-style; database names use underscores.
  const names = [`ta-${suffix}`, `tb-${suffix}`, `ctl-${suffix}`];
  const dbName = name => name.replace(/-/g, '_');
  const mediaRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'tenancy-iso-'));
  const { driver, connectionString, ...serverConfig } = config.database;
  const base = { ...serverConfig, driver, connectionString: undefined };
  const context = require('../../tenancy/context');
  const { ControlPlane } = require('../../tenancy/control-plane');
  const { provisionTenant } = require('../../tenancy/bootstrap');
  const { TenantRegistry } = require('../../tenancy/registry');

  let controlPlane;
  let registry;
  try {
    for (const name of names) await admin.query(`CREATE DATABASE \`${name.replace(/-/g, '_')}\``);
    controlPlane = new ControlPlane({ base, database: dbName(names[2]), connectionLimit: 2 });
    await controlPlane.connect();
    const runner = require('../../migrations/runner');

    for (const [id, database] of [['dhaka', names[0]], ['sylhet', names[1]]]) {
      await provisionTenant({
        controlPlane, base, mediaRoot,
        tenant: { id, slug: id, name: id, database },
        migrate: pool => runner.run(pool),
        seed: true
      });
    }

    registry = new TenantRegistry({ controlPlane, base, mediaRoot, verifyOnUse: true, poolLimit: 2 });
    const dhaka = await registry.byId('dhaka');
    const sylhet = await registry.byId('sylhet');
    assert.equal(dhaka.database, dbName(names[0]));
    assert.equal(sylhet.database, dbName(names[1]));
    assert.notEqual(dhaka.database, sylhet.database);

    const bookingRow = (name, date, price) => [1, date, name, '01700000000', price, 'captured'];

    await context.run(dhaka, async () => {
      const pool = await registry.poolForCurrent();
      await pool.promise().query(
        'INSERT INTO slots (id,start_time,end_time,price) VALUES (1,?,?,?)',
        ['18:00', '19:00', 2000]
      );
      await pool.promise().query(
        'INSERT INTO bookings (slot_id,booking_date,customer_name,customer_phone,booking_price,price_source) VALUES (?,?,?,?,?,?)',
        bookingRow('Dhaka Only', '2099-12-01', 2000)
      );
      await pool.promise().query(
        "INSERT INTO app_settings (setting_key,setting_value) VALUES ('turf_name','Dhaka Turf') ON DUPLICATE KEY UPDATE setting_value='Dhaka Turf'"
      );
    });

    await context.run(sylhet, async () => {
      const pool = await registry.poolForCurrent();
      await pool.promise().query(
        'INSERT INTO slots (id,start_time,end_time,price) VALUES (1,?,?,?)',
        ['20:00', '21:00', 3000]
      );
      await pool.promise().query(
        'INSERT INTO bookings (slot_id,booking_date,customer_name,customer_phone,booking_price,price_source) VALUES (?,?,?,?,?,?)',
        bookingRow('Sylhet Only', '2099-12-02', 3000)
      );
    });

    await t.test('each tenant sees only its own booking', async () => {
      const readNames = tenant => context.run(tenant, async () => {
        const pool = await registry.poolForCurrent();
        const [rows] = await pool.promise().query('SELECT customer_name FROM bookings');
        return rows.map(row => row.customer_name);
      });
      assert.deepEqual(await readNames(dhaka), ['Dhaka Only']);
      assert.deepEqual(await readNames(sylhet), ['Sylhet Only']);
    });

    await t.test('a like-named slot keeps its own tenant price', async () => {
      const price = tenant => context.run(tenant, async () => {
        const pool = await registry.poolForCurrent();
        const [rows] = await pool.promise().query('SELECT price FROM slots WHERE id = 1');
        return Number(rows[0].price);
      });
      assert.equal(await price(dhaka), 2000);
      assert.equal(await price(sylhet), 3000);
    });

    await t.test('settings, customers and users are per-tenant', async () => {
      const setting = tenant => context.run(tenant, async () => {
        const pool = await registry.poolForCurrent();
        const [rows] = await pool.promise().query("SELECT setting_value FROM app_settings WHERE setting_key='turf_name'");
        return rows[0]?.setting_value ?? null;
      });
      assert.equal(await setting(dhaka), 'Dhaka Turf');
      assert.equal(await setting(sylhet), ''); // seeded blank, not dhaka's value

      // The same username may exist in both tenants; neither conflicts.
      for (const tenant of [dhaka, sylhet]) {
        await context.run(tenant, async () => {
          const pool = await registry.poolForCurrent();
          await pool.promise().query("INSERT INTO users (username,password,role) VALUES ('owner','hash','owner')");
        });
      }
    });

    await t.test('queries outside a tenant context fail closed', async () => {
      await assert.rejects(registry.poolForCurrent(), error => error.code === 'TENANT_CONTEXT_MISSING');
    });

    await t.test('media directories are per tenant', async () => {
      assert.equal(dhaka.mediaDir, path.join(mediaRoot, 'dhaka'));
      assert.equal(sylhet.mediaDir, path.join(mediaRoot, 'sylhet'));
      const stats = await fs.stat(dhaka.mediaDir);
      assert.ok(stats.isDirectory());
    });
  } finally {
    if (registry) await registry.close();
    if (controlPlane) await controlPlane.close();
    for (const name of names) await admin.query(`DROP DATABASE IF EXISTS \`${name.replace(/-/g, '_')}\``).catch(() => {});
    await admin.end().catch(() => {});
    await fs.rm(mediaRoot, { recursive: true, force: true }).catch(() => {});
  }
});
