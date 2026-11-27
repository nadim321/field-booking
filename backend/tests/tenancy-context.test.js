const { test } = require('node:test');
const assert = require('node:assert/strict');
const context = require('../tenancy/context');

test('the tenant context is unavailable outside a bound scope', async () => {
  assert.equal(context.current(), null);
  assert.equal(context.has(), false);
  assert.throws(() => context.requireTenant(), error => error.code === 'TENANT_CONTEXT_MISSING' && error.status === 503);
});

test('a bound context is visible across the whole async tree and does not leak out', async () => {
  const tenant = { id: 'dhaka' };
  await context.run(tenant, async () => {
    assert.equal(context.current().id, 'dhaka');
    await new Promise(resolve => setTimeout(resolve, 1));
    assert.equal(context.current().id, 'dhaka');
    const value = await Promise.all([1, 2].map(async () => context.requireTenant().id));
    assert.deepEqual(value, ['dhaka', 'dhaka']);
  });
  assert.equal(context.current(), null);
});

test('concurrent contexts stay isolated', async () => {
  const seen = [];
  await Promise.all(['a', 'b', 'c'].map(id => context.run({ id }, async () => {
    await new Promise(resolve => setTimeout(resolve, id === 'a' ? 5 : 1));
    seen.push(context.current().id);
  })));
  assert.equal(seen.length, 3);
  assert.deepEqual([...seen].sort(), ['a', 'b', 'c']);
});

test('bind keeps driver callbacks inside their tenant', async () => {
  await context.run({ id: 'dhaka' }, async () => {
    const callback = context.bind(() => context.current().id);
    await new Promise(resolve => setTimeout(resolve, 1));
    context.run({ id: 'sylhet' }, () => assert.equal(callback(), 'dhaka'));
  });
});

test('a tenant without an id is rejected instead of silently unbound', () => {
  assert.throws(() => context.run({}, () => {}), /tenant with an id/);
});
