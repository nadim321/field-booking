const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const { createTenantMiddleware } = require('../tenancy/router');
const context = require('../tenancy/context');

function fakeRegistry(tenants = {}) {
  return {
    async byId(id) { return tenants[id] || null; },
    async resolveHostName(host) {
      return Object.values(tenants).find(t => t.host === host) || null;
    }
  };
}

/** fetch() treats Host as a forbidden header, so tests speak HTTP directly. */
function request(port, host) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: '/api/probe', headers: host ? { Host: host } : {} }, res => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        let body = null;
        try { body = JSON.parse(data); } catch { /* plain text response */ }
        resolve({ status: res.statusCode, body, headers: res.headers });
      });
    });
    req.on('error', reject);
    req.end();
  });
}

async function withServer(middleware, handler, host) {
  const app = express();
  app.use(middleware);
  app.get('/api/probe', handler);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  try {
    return await request(server.address().port, host);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
}

const dhaka = { id: 'dhaka', slug: 'dhaka', name: 'Dhaka', status: 'active', host: 'dhaka.example.com', database: 'turf_dhaka' };
const sylhet = { id: 'sylhet', slug: 'sylhet', name: 'Sylhet', status: 'suspended', host: 'sylhet.example.com', database: 'turf_sylhet' };

test('an active host binds exactly that tenant to the request context', async () => {
  const middleware = createTenantMiddleware({
    registry: () => fakeRegistry({ dhaka, sylhet }), enabled: true, rootDomain: 'example.com', defaultTenant: 'dhaka'
  });
  const result = await withServer(middleware, (req, res) => res.json({
    tenant: context.current()?.id || null, header: req.tenant?.id || null
  }), 'dhaka.example.com');
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { tenant: 'dhaka', header: 'dhaka' });
  assert.equal(result.headers['x-tenant'], 'dhaka');
});

test('a non-active host never gets the default tenant', async () => {
  const middleware = createTenantMiddleware({
    registry: () => fakeRegistry({ dhaka, sylhet }), enabled: true, rootDomain: 'example.com', defaultTenant: 'dhaka'
  });
  let bound = 'unset';
  const result = await withServer(middleware, (req, res) => { bound = context.current()?.id ?? null; res.json({}); }, 'sylhet.example.com');
  assert.equal(result.status, 503);
  assert.equal(bound, 'unset', 'the handler never ran');
});

test('an unknown host is refused instead of falling back to another tenant', async () => {
  const middleware = createTenantMiddleware({ registry: () => fakeRegistry({ dhaka }), enabled: true, rootDomain: 'example.com', defaultTenant: 'dhaka' });
  const result = await withServer(middleware, (req, res) => res.json({ tenant: context.current()?.id || null }), 'nope.example.com');
  assert.equal(result.status, 404);
  assert.equal(result.body.code, 'TENANT_NOT_FOUND');
});

test('a request cannot choose its tenant through a header', async () => {
  const middleware = createTenantMiddleware({ registry: () => fakeRegistry({ dhaka }), enabled: true, rootDomain: 'example.com' });
  const app = express();
  app.use(middleware);
  app.get('/api/probe', (req, res) => res.json({ tenant: context.current()?.id || null }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  try {
    const result = await new Promise((resolve, reject) => {
      const req = http.request({
        host: '127.0.0.1', port: server.address().port, path: '/api/probe',
        headers: { Host: 'unknown.example.com', 'X-Tenant': 'dhaka', 'X-Tenant-Id': 'dhaka' }
      }, res => { res.resume(); resolve({ status: res.statusCode }); });
      req.on('error', reject);
      req.end();
    });
    assert.equal(result.status, 404);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});

test('a *.localhost host resolves to the tenant with that id', async () => {
  const middleware = createTenantMiddleware({
    registry: () => fakeRegistry({ dhaka, sylhet }), enabled: true, rootDomain: ['example.com']
  });
  const result = await withServer(middleware, (req, res) => res.json({ tenant: context.current()?.id || null }), 'dhaka.localhost');
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { tenant: 'dhaka' });
});

test('several root domains can be configured at once', async () => {
  // Uses the real registry so root-domain matching itself is under test.
  const { TenantRegistry } = require('../tenancy/registry');
  const tenants = [
    { id: 'dhaka', slug: 'dhaka', name: 'Dhaka', status: 'active' },
    { id: 'sylhet', slug: 'sylhet', name: 'Sylhet', status: 'active' }
  ];
  const registry = new TenantRegistry({
    base: { driver: 'mysql', database: 'turf_booking' },
    mediaRoot: '/tmp/tenancy-router-media',
    verifyOnUse: false,
    controlPlane: {
      async findTenant(id) { return tenants.find(t => t.id === id) || null; },
      async storage() { return null; },
      async domains() { return new Map(); }
    }
  });
  const middleware = createTenantMiddleware({ registry: () => registry, enabled: true, rootDomain: ['example.com', 'turf.test'] });
  for (const [host, expected] of [['dhaka.example.com', 'dhaka'], ['sylhet.turf.test', 'sylhet']]) {
    const result = await withServer(middleware, (req, res) => res.json({ tenant: context.current()?.id || null }), host);
    assert.equal(result.status, 200, host);
    assert.equal(result.body.tenant, expected);
  }
});

test('an unknown *.localhost name is still refused', async () => {
  const middleware = createTenantMiddleware({ registry: () => fakeRegistry({ dhaka }), enabled: true, rootDomain: ['example.com'] });
  const result = await withServer(middleware, (req, res) => res.json({ tenant: context.current()?.id || null }), 'nope.localhost');
  assert.equal(result.status, 404);
});

test('single-tenant mode leaves requests untouched', async () => {
  const middleware = createTenantMiddleware({ enabled: false });
  const result = await withServer(middleware, (req, res) => res.json({ bound: context.has() }), 'anything.test');
  assert.equal(result.status, 200);
  assert.equal(result.body.bound, false);
});

test('an explicit tenant id (used by background jobs) takes precedence over the host', async () => {
  const middleware = createTenantMiddleware({
    registry: () => fakeRegistry({ dhaka }), enabled: true, rootDomain: 'example.com',
    autoBind: () => 'dhaka'
  });
  const result = await withServer(middleware, (req, res) => res.json({ tenant: context.current()?.id || null }), 'unrelated.test');
  assert.equal(result.status, 200);
  assert.equal(result.body.tenant, 'dhaka');
});
