/**
 * Media directories
 * -----------------
 * Uploads live under a per-tenant directory in multi-tenant mode. In
 * single-tenant mode this resolves to the historical `MEDIA_DIR`, so nothing
 * changes for the existing installation.
 */

const path = require('node:path');
const { mediaDir, tenancy } = require('../config/env');
const context = require('./context');

/** The media root for the current operation. */
function currentMediaDir() {
  if (!tenancy.enabled) return mediaDir;
  return context.requireTenant('media access').mediaDir;
}

/** The media root for one tenant, without needing an active context. */
function mediaDirFor(tenant) {
  if (!tenant || !tenant.id) throw new Error('A tenant is required');
  return path.join(mediaDir, tenant.id);
}

module.exports = { currentMediaDir, mediaDirFor, root: mediaDir };
