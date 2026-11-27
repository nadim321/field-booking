const { test } = require('node:test');
const assert = require('node:assert/strict');

/**
 * DB-per-tenant isolates data, but without a tenant claim two tenants could
 * each own `users.id = 1` and accept each other's tokens. These tests pin the
 * binding so that can never regress.
 */
test('tokens are bound to the tenant that issued them', async t => {
  const env = require('../config/env');
  const context = require('../tenancy/context');
  const token = require('../tenancy/token');
  const original = env.tenancy.enabled;

  await t.test('single-tenant mode leaves tokens untouched', () => {
    env.tenancy.enabled = false;
    try {
      assert.deepEqual(token.stamp({ id: 1, role: 'owner' }), { id: 1, role: 'owner' });
      assert.equal(token.assertMatches({ id: 1, role: 'owner' }), null);
      assert.equal(token.assertMatches({ id: 1, role: 'owner' }), null);
    } finally { env.tenancy.enabled = original; }
  });

  await t.test('multi-tenant mode stamps the current tenant', async () => {
    env.tenancy.enabled = true;
    try {
      await context.run({ id: 'dhaka' }, () => {
        assert.deepEqual(token.stamp({ id: 1, role: 'owner' }), { id: 1, role: 'owner', tenant: 'dhaka' });
      });
      assert.throws(() => token.stamp({ id: 1, role: 'owner' }), error => error.code === 'TENANT_CONTEXT_MISSING');
    } finally { env.tenancy.enabled = original; }
  });

  await t.test('a token from another tenant is rejected', async () => {
    env.tenancy.enabled = true;
    try {
      await context.run({ id: 'sylhet' }, () => {
        assert.equal(token.assertMatches({ id: 1, role: 'owner', tenant: 'dhaka' }), 'Token belongs to a different turf');
        assert.equal(token.assertMatches({ id: 1, role: 'owner', tenant: 'sylhet' }), null);
      });
    } finally { env.tenancy.enabled = original; }
  });

  await t.test('a token without a tenant claim cannot cross into a tenant', async () => {
    env.tenancy.enabled = true;
    try {
      await context.run({ id: 'dhaka' }, () => {
        assert.equal(token.assertMatches({ id: 1, role: 'owner' }), 'Token is not bound to a tenant');
        assert.equal(token.assertMatches(null), 'Token is not bound to a tenant');
      });
    } finally { env.tenancy.enabled = original; }
  });

  await t.test('a missing request tenant is rejected', () => {
    env.tenancy.enabled = true;
    try {
      assert.equal(token.assertMatches({ tenant: 'dhaka' }), 'Tenant context is missing');
    } finally { env.tenancy.enabled = original; }
  });
});
