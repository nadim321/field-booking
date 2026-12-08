require('./config/env');
const express = require('express');
const cors = require('cors');
const path = require('node:path');
const fs = require('node:fs');
const db = require('./database');
const { requestLog, errorHandler } = require('./middleware/observability');
const asyncHandler = require('./middleware/async-handler');
const config = require('./config/env');
const sentry = require('./observability/sentry');
const { serializeRuntimeConfig } = require('./config/runtime-config');
const shareMetadata = require('./services/share-metadata');
const adminAudit = require('./middleware/admin-audit');

function createApp({ publicPath = path.join(__dirname, 'public'), frontendUrl = process.env.FRONTEND_URL, configure = () => {} } = {}) {
  sentry.initialize();
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(requestLog);
  app.use(cors());
  app.use(express.json({ limit: '100kb' }));
  // Health and runtime configuration are host-agnostic; tenant resolution
  // starts after them so an unprovisioned domain still answers probes.
  app.get('/runtime-config.js', (req, res) => {
    res.set({ 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
    res.send(serializeRuntimeConfig({ sentryDsn: config.sentryFrontendDsn, release: config.release, environment: config.sentryEnvironment }));
  });
  // The turf picker runs before a tenant is known, so this route must be
  // registered above the tenant middleware. It reads only the control plane.
  app.get('/api/directory/turfs', asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'no-store').json(
      await require('./services/turf-directory').listForRequest(req)
    );
  }));
  app.get('/health/live', (req, res) => res.json({ status: 'ok' }));
  app.get('/health/ready', async (req, res, next) => {
    try {
      if (!db.cancellationReady) return res.status(503).json({ status: 'not_ready' });
      await db.ping();
      res.json({ status: 'ready' });
    } catch (error) { next(error); }
  });

  // Everything below belongs to a turf. In single-tenant mode this is a no-op.
  if (config.tenancy.enabled) {
    app.use(require('./tenancy/router').createTenantMiddleware({
      registry: () => db.tenancy().registry
    }));
  }
  app.use('/api', adminAudit);
  configure(app);
  require('./routes')(app);
  app.use('/api', (req, res) => res.status(404).json({ message: 'API route not found' }));
  const hasBundledFrontend = fs.existsSync(path.join(publicPath, 'index.html'));
  if (hasBundledFrontend) {
    app.get(['/', '/season-booking'], async (req, res, next) => {
      try {
        const [html, settings] = await Promise.all([
          fs.promises.readFile(path.join(publicPath, 'index.html'), 'utf8'),
          db.cancellationReady ? require('./services/venue.service').read().catch(() => ({})) : Promise.resolve({})
        ]);
        const baseUrl = config.publicSiteUrl || `${req.protocol}://${req.get('host')}`;
        const metadata = shareMetadata.pageMetadata(req.path, settings, baseUrl);
        const response = shareMetadata.renderMetadata(html, metadata);
        res.set({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' }).send(response);
      } catch (error) { next(error); }
    });
    app.use(express.static(publicPath));
    app.get('*', (req, res) => res.sendFile(path.join(publicPath, 'index.html')));
  } else {
    app.get('/', (req, res) => res.json({ service: 'booking-api', status: 'ok' }));
    app.get('/season-booking', (req, res) => {
      if (!frontendUrl) return res.status(404).json({ message: 'Frontend service is not configured' });
      try {
        const target = new URL('/season-booking', frontendUrl);
        if (!['http:', 'https:'].includes(target.protocol)) throw new Error('Invalid frontend URL');
        res.redirect(302, target.toString());
      } catch {
        res.status(500).json({ message: 'Frontend service URL is invalid' });
      }
    });
    app.use((req, res) => res.status(404).json({ message: 'Route not found' }));
  }
  app.use(errorHandler);
  return app;
}
module.exports = { createApp };
