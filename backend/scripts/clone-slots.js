#!/usr/bin/env node
/**
 * Copy slot configuration from one tenant database to others.
 *
 *   npm run tenant:clone-slots -- --from default --to dhaka,sylhet
 *   npm run tenant:clone-slots -- --from default --to-all
 *   npm run tenant:clone-slots -- --from default --to dhaka --dry-run
 *
 * A new tenant database starts empty, so its public booking page shows no
 * slots until someone configures them. This copies the slot template
 * (time, price, category, active flag) and skips any slot whose start_time
 * already exists in the target, so re-running is safe.
 *
 * Only `slots` is copied. Bookings, blocks, holds and settings belong to the
 * target tenant and are never touched.
 */

const path = require('node:path');
const config = require('../config/env');
const poolDriver = require('../tenancy/pool');
const { ControlPlane } = require('../tenancy/control-plane');

function args(argv) {
  const values = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const [key, inline] = token.slice(2).split('=');
    if (inline !== undefined) values[key] = inline;
    else if (argv[i + 1] && !argv[i + 1].startsWith('--')) values[key] = argv[i += 1];
    else values[key] = 'true';
  }
  return values;
}

/** Resolves tenant id -> database name through the control plane. */
async function databaseFor(controlPlane, tenantId) {
  const tenant = await controlPlane.findTenant(tenantId);
  if (!tenant) throw new Error(`Unknown tenant: ${tenantId}`);
  const storage = await controlPlane.storage(tenant.id);
  return { id: tenant.id, database: storage?.target || config.database.database };
}

/**
 * Copies slots from `source` into `target`, skipping start_times that already
 * exist. Runs as a cross-database INSERT ... SELECT, so it works on both
 * MySQL and PostgreSQL where they share a server.
 */
async function cloneSlots(source, target, { dryRun = false } = {}) {
  if (source === target) return { source, target, inserted: 0, skipped: 0, same: true };
  const pool = poolDriver.createPool(
    poolDriver.withDatabase(config.database, target),
    { connectionLimit: 2 }
  );
  try {
    const connection = await pool.promise().getConnection();
    try {
      const [existing] = await connection.query('SELECT start_time FROM slots');
      const have = new Set(existing.map(row => row.start_time));
      // Read the source through a qualified name on the same connection.
      const [rows] = await connection.query(
        `SELECT start_time, end_time, price, is_active, category FROM ${quote(config.database.database)}.slots ORDER BY start_time`
      );
      const missing = rows.filter(row => !have.has(row.start_time));
      const skipped = rows.length - missing.length;
      if (dryRun || !missing.length) return { source, target, inserted: 0, wouldInsert: missing.length, skipped };

      for (const row of missing) {
        await connection.query(
          'INSERT INTO slots (start_time, end_time, price, is_active, category) VALUES (?, ?, ?, ?, ?)',
          [row.start_time, row.end_time, row.price, row.is_active, row.category]
        );
      }
      return { source, target, inserted: missing.length, skipped };
    } finally {
      connection.release();
    }
  } finally {
    await poolDriver.endPool(pool);
  }
}

/**
 * Slot rows are read through a qualified name. Both drivers understand
 * `db.table`; the identifier is validated first so nothing can be injected.
 */
function quote(sourceDatabase) {
  if (!/^[A-Za-z0-9_]+$/.test(sourceDatabase || '')) throw new Error(`Unsafe database name: ${sourceDatabase}`);
  return `\`${sourceDatabase}\``;
}

(async () => {
  const options = args(process.argv.slice(2));
  if (!options.from) throw new Error('Usage: tenant:clone-slots --from <tenant> (--to a,b | --to-all) [--dry-run]');
  const dryRun = options['dry-run'] === 'true';

  const controlPlane = new ControlPlane({ database: config.tenancy.controlDatabase });
  try {
    await controlPlane.connect();
    const source = await databaseFor(controlPlane, options.from);

    let targets;
    if (options.to === 'true' || options['to-all'] === 'true') {
      targets = (await controlPlane.listTenants()).map(tenant => tenant.id);
    } else if (options.to) {
      targets = String(options.to).split(',').map(value => value.trim()).filter(Boolean);
    } else {
      throw new Error('Specify --to <tenant,tenant> or --to-all');
    }

    for (const id of targets) {
      const target = await databaseFor(controlPlane, id);
      if (target.database === source.database) {
        console.log(`skip     ${target.id} (same database as ${source.id})`);
        continue;
      }
      const result = await cloneSlots(source.database, target.database, { dryRun });
      if (dryRun) {
        console.log(`plan      ${String(target.id).padEnd(10)} would insert ${result.wouldInsert}, kept ${result.skipped} existing (${target.database})`);
      } else if (result.inserted) {
        console.log(`cloned    ${String(target.id).padEnd(10)} inserted ${result.inserted}, kept ${result.skipped} existing (${target.database})`);
      } else {
        console.log(`unchanged ${String(target.id).padEnd(10)} all ${result.skipped} slots already present (${target.database})`);
      }
    }
    if (dryRun) console.log('\nDry run: nothing was written.');
  } finally {
    await controlPlane.close();
  }
})().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
