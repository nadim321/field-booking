const jwt = require('jsonwebtoken');
const { jwtSecret } = require('../config/env');

const STAFF_ROLES = ['admin', 'owner', 'manager', 'staff', 'demo_admin'];

/** Accept either a customer token or an admin token for device registration. */
module.exports = (req, res, next) => {
  const token = /^Bearer\s+(.+)$/i.exec(req.headers.authorization || '')?.[1];
  if (!token) return res.status(401).json({ message: 'Login is required' });
  try {
    const decoded = jwt.verify(token, jwtSecret);
    const type = decoded.role === 'customer' ? 'customer' : STAFF_ROLES.includes(decoded.role) ? 'staff' : null;
    if (!type || !Number.isSafeInteger(Number(decoded.id))) {
      return res.status(403).json({ message: 'Unsupported account type' });
    }
    const tenantError = require('../tenancy/token').assertMatches(decoded);
    if (tenantError) return res.status(403).json({ code: 'TENANT_TOKEN_MISMATCH', message: tenantError });
    req.mobileSubject = { type, id: Number(decoded.id) };
    next();
  } catch {
    res.status(401).json({ message: 'Login expired. Sign in again.' });
  }
};
