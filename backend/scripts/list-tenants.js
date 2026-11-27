#!/usr/bin/env node
/**
 * List tenants known to the control plane, with their storage target and host
 * mappings. Read-only; safe to run against production.
 *
 *   npm run tenant:list
 */

const config = require('../config/env');
const { ControlPlane } = require('../tenancy/control-plane');

(async () => {
  const controlPlane = new ControlPlane({ database: config.tenancy.controlDatabase });
  try {
    await controlPlane.connect();
    const [tenants, domains] = await Promise.all([controlPlane.listTenants(), controlPlane.domains()]);
    if (!tenants.length) {
      console.log('No tenants. Create one with: npm run tenant:create -- --id <id> --name "<name>"');
      return;
    }
    const hostsByTenant = new Map();
    for (const [host, tenantId] of domains) {
      if (!hostsByTenant.has(tenantId)) hostsByTenant.set(tenantId, []);
      hostsByTenant.get(tenantId).push(host);
    }
    for (const tenant of tenants) {
      const storage = await controlPlane.storage(tenant.id);
      console.log(`${tenant.id}  ${tenant.status.padEnd(9)}  db=${storage?.target || '(base)'}  hosts=${(hostsByTenant.get(tenant.id) || []).join(',') || '-'}  ${tenant.name}`);
    }
    console.log(`\n${tenants.length} tenant(s) in ${config.tenancy.controlDatabase}`);
  } finally {
    await controlPlane.close();
  }
})().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
