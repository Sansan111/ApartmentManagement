import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import type { IncomingMessage } from 'http';

const BACKEND = 'http://localhost:3000';

// Routes that are both React SPA routes AND API prefixes.
// For browser navigations (Accept: text/html), serve the SPA.
// For API calls (XHR/fetch), proxy to the backend.
const SPA_AND_API: string[] = [
  '/contracts', '/invoices', '/payments', '/maintenance',
  '/buildings', '/announcements', '/parcels', '/staff',
  '/settlements', '/reports',
];

// Routes that are API-only (no matching SPA route)
const API_ONLY: string[] = [
  '/auth', '/orgs', '/meter-readings', '/chat',
  '/notifications', '/uploads', '/units',
];

function bypass(req: IncomingMessage): string | undefined {
  const accept = req.headers['accept'] ?? '';
  if (accept.includes('text/html')) return '/index.html';
  return undefined;
}

const spaAndApiProxies = Object.fromEntries(
  SPA_AND_API.map((path) => [path, { target: BACKEND, bypass }]),
);

const apiOnlyProxies = Object.fromEntries(
  API_ONLY.map((path) => [path, BACKEND]),
);

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      ...spaAndApiProxies,
      ...apiOnlyProxies,
    },
  },
});
