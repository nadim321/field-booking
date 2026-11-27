export const environment = {
  // Relative so the browser keeps its own Host header; the dev-server proxy
  // (frontend/proxy.conf.json) forwards /api to the backend on :5000. This is
  // what lets dhaka.example.com and sylhet.example.com resolve to different
  // tenants instead of both landing on localhost.
  apiBaseUrl: '/api'
} as const;
