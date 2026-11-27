const { test } = require('node:test');
const assert = require('node:assert/strict');
const { normalizeHost, subdomainOf, resolveHost, isLocalHost } = require('../tenancy/host');

test('host normalisation strips ports, brackets and trailing dots', () => {
  assert.equal(normalizeHost('Dhaka.Example.COM:8080'), 'dhaka.example.com');
  assert.equal(normalizeHost('example.com.'), 'example.com');
  assert.equal(normalizeHost('[::1]:5000'), '[::1]');
  assert.equal(normalizeHost(''), null);
  assert.equal(normalizeHost('bad host'), null);
  assert.equal(normalizeHost(undefined), null);
});

test('subdomainOf resolves one label and rejects deeper hosts', () => {
  assert.equal(subdomainOf('dhaka.example.com', 'example.com'), 'dhaka');
  assert.equal(subdomainOf('example.com', 'example.com'), null);
  assert.equal(subdomainOf('a.b.example.com', 'example.com'), undefined);
  assert.equal(subdomainOf('example.org', 'example.com'), undefined);
});

test('resolveHost distinguishes local, custom and subdomain hosts', () => {
  assert.deepEqual(resolveHost({ host: 'localhost:5000' }), { kind: 'local', slug: null, host: 'localhost' });
  const custom = resolveHost({ host: 'turf.mycustom.com', rootDomain: 'example.com', customDomains: new Map([['turf.mycustom.com', 'dhaka']]) });
  assert.deepEqual(custom, { kind: 'custom', slug: 'dhaka', host: 'turf.mycustom.com' });
  assert.equal(resolveHost({ host: 'dhaka.example.com', rootDomain: 'example.com' }).kind, 'subdomain');
  assert.equal(resolveHost({ host: 'unknown.example.com', rootDomain: 'example.com' }).slug, 'unknown');
  assert.equal(resolveHost({ host: 'elsewhere.test', rootDomain: 'example.com' }), null);
  assert.equal(isLocalHost('127.0.0.1'), true);
});
