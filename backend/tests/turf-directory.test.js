const { test } = require('node:test');
const assert = require('node:assert/strict');
const { listForRequest, originFor } = require('../services/turf-directory');

function req(host = 'booking.dreamscraftbd.com', protocol = 'https') {
  return { protocol, get: name => (name === 'host' ? host : undefined) };
}

function fakeControlPlane(tenants, domains) {
  return {
    async listTenants() { return tenants; },
    async domains() { return new Map(domains); },
  };
}

test('single-tenant installs expose one turf on the current host', async () => {
  const result = await listForRequest(req('localhost:5000', 'http'), { tenancy: null });
  assert.deepEqual(result, [{ id: 'default', name: 'Kickoff Arena', host: 'http://localhost:5000' }]);
});

test('only active tenants are listed, with no database or storage fields', async () => {
  const tenancy = {
    controlPlane: fakeControlPlane(
      [
        { id: 'default', slug: 'default', name: 'Kickoff Arena', status: 'active', plan: 'pro', database: 'turf_booking' },
        { id: 'dhaka', slug: 'dhaka', name: 'Dhaka Turf', status: 'active' },
        { id: 'sylhet', slug: 'sylhet', name: 'Sylhet Turf', status: 'suspended' },
      ],
      [['dhaka.booking.dreamscraftbd.com', 'dhaka']]
    ),
  };
  const result = await listForRequest(req(), {
    tenancy,
    rootDomains: ['booking.dreamscraftbd.com'],
    publicSiteUrl: 'https://booking.dreamscraftbd.com',
  });

  assert.deepEqual(result, [
    { id: 'default', name: 'Kickoff Arena', host: 'https://booking.dreamscraftbd.com' },
    { id: 'dhaka', name: 'Dhaka Turf', host: 'https://dhaka.booking.dreamscraftbd.com' },
  ]);
  for (const turf of result) {
    assert.deepEqual(Object.keys(turf).sort(), ['host', 'id', 'name']);
    assert.match(turf.host, /^https:\/\//);
  }
});

test('a tenant without a custom domain falls back to its subdomain', async () => {
  const tenancy = {
    controlPlane: fakeControlPlane(
      [{ id: 'khulna', slug: 'khulna', name: 'Khulna Turf', status: 'active' }],
      []
    ),
  };
  const result = await listForRequest(req(), {
    tenancy,
    rootDomains: ['booking.dreamscraftbd.com'],
    publicSiteUrl: 'https://booking.dreamscraftbd.com',
  });
  assert.deepEqual(result, [{ id: 'khulna', name: 'Khulna Turf', host: 'https://khulna.booking.dreamscraftbd.com' }]);
});

test('local development hosts keep http', async () => {
  assert.equal(originFor('localhost:5000'), 'http://localhost:5000');
  assert.equal(originFor('127.0.0.1:5000'), 'http://127.0.0.1:5000');
  assert.equal(originFor('dhaka.booking.dreamscraftbd.com'), 'https://dhaka.booking.dreamscraftbd.com');
});
