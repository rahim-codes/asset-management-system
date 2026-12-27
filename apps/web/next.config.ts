import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const API_URL = process.env.API_URL ?? 'http://localhost:4000';

const securityHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()',
};

const config: NextConfig = {
  poweredByHeader: false,
  agentRules: false,
  // The browser talks only to this site, so the session cookies stay first-party.
  rewrites: async () => [{ source: '/api/:path*', destination: `${API_URL}/api/:path*` }],
  headers: async () => [
    {
      source: '/:path*',
      headers: Object.entries(securityHeaders).map(([key, value]) => ({ key, value })),
    },
  ],
};

export default createNextIntlPlugin('./src/i18n/request.ts')(config);
