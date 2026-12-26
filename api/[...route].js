// Vercel Node.js Function entrypoint routing /api/* to the M&M Connect Express 5 backend.
const { createApp } = require('../backend/server');
const db = require('../backend/db');

const app = createApp(db);

module.exports = (req, res) => {
  // Ensure Express always sees the /api/... path even if rewritten
  if (typeof req.url === 'string' && !req.url.startsWith('/api')) {
    req.url = `/api${req.url.startsWith('/') ? '' : '/'}${req.url}`;
  }
  return app(req, res);
};
