export const environment = {
  // Release builds are copied into backend/public and served by Express on the
  // same origin, so a relative path keeps the tenant's Host header intact.
  apiBaseUrl: '/api'
} as const;
