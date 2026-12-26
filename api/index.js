// Vercel Node.js Function entrypoint routing /api/* to the M&M Connect Express 5 backend.
const { createApp } = require('../backend/server');
const db = require('../backend/db');

const app = createApp(db);

module.exports = (req, res) => {
  try {
    const parsed = new URL(req.url || '/', 'http://localhost');
    const forwardedPath = parsed.searchParams.get('__path');
    if (forwardedPath !== null) {
      parsed.searchParams.delete('__path');
      const qs = parsed.searchParams.toString();
      const cleaned = forwardedPath.replace(/^\/+/, '');
      req.url = `/api${cleaned ? `/${cleaned}` : ''}${qs ? `?${qs}` : ''}`;
    } else if (parsed.pathname === '/api/index' || parsed.pathname === '/api/index.js') {
      req.url = '/api';
    }
  } catch {
    // keep original req.url
  }

  return app(req, res);
};
