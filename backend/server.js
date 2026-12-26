// M&M Connect Express 5 API Server (mirrors CEU Football architecture, no Docker/K8s)
const path = require('path');
const Module = require('module');

// Fallback module resolution for @mm/shared
const originalRequire = Module.prototype.require;
Module.prototype.require = function (id) {
  if (id === '@mm/shared') {
    return originalRequire.call(this, path.join(__dirname, '..', 'shared', 'dist', 'index.js'));
  }
  return originalRequire.call(this, id);
};

require('dotenv').config({ path: path.join(__dirname, '.env') });
const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const db = require('./db');
const { runMigrations, runDevSeed } = require('./utils/migrate');
const { syncConfiguredAdminsToDb } = require('./config/adminAccounts');
const { getJwtSecret } = require('./utils/authHelper');

const PORT = process.env.PORT || 5002;

const rateLimitKey = (req) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (token) {
    try {
      const { userId } = jwt.verify(token, getJwtSecret());
      if (userId) return `user:${userId}`;
    } catch {
      // fall back to IP
    }
  }
  return `ip:${ipKeyGenerator(req.ip ?? '')}`;
};

/** Build Express app on a connected (or mocked) database. */
const createApp = (database) => {
  const app = express();

  // Security headers (HSTS, NoSniff, Frameguard, XSS)
  app.use((_req, res, next) => {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  const allowedOrigins = [
    process.env.FRONTEND_PUBLIC_URL || 'http://localhost:3300',
    'http://localhost:3300',
    'http://localhost:5173',
    'http://localhost:3000',
    'http://127.0.0.1:3300',
    'http://localhost:5002',
  ];

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin) || (typeof origin === 'string' && origin.endsWith('.vercel.app'))) {
          callback(null, true);
        } else {
          callback(new Error('CORS access blocked by security policy'));
        }
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ limit: '10mb', extended: true }));

  if (process.env.TRUST_PROXY) {
    const hops = Number(process.env.TRUST_PROXY);
    app.set('trust proxy', Number.isNaN(hops) ? process.env.TRUST_PROXY : hops);
  } else if (process.env.VERCEL) {
    app.set('trust proxy', 1);
  }

  // No restrictive screen-wake / session-resume rate limits (stays logged in like WhatsApp / IG)
  const globalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10000,
    keyGenerator: rateLimitKey,
    message: { error: 'Too many requests. Please wait a moment and try again.' },
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) =>
      process.env.NODE_ENV === 'test' ||
      req.path === '/auth/me' ||
      req.path === '/settings/public' ||
      req.path === '/health',
  });

  const adminAuthLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    message: { error: 'Too many admin login attempts. Please wait a few minutes and try again.' },
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === 'test',
  });

  app.use('/api', globalLimiter);
  app.use('/api/auth/admin/login', adminAuthLimiter);

  app.get('/api/health', async (_req, res) => {
    let dbStatus = 'connected';
    try {
      await database.get('SELECT 1 AS ok');
    } catch (err) {
      dbStatus = `disconnected (${err.message})`;
    }
    res.status(dbStatus === 'connected' ? 200 : 503).json({
      service: 'mm-connect-api',
      status: dbStatus === 'connected' ? 'UP' : 'DEGRADED',
      database: dbStatus,
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api', require('./routes/auth')(database));
  const twoFactorRouter = require('./routes/twoFactor')(database);
  app.use('/api', twoFactorRouter);
  app.use('/api/auth', twoFactorRouter);
  app.use('/api', require('./routes/qr')(database));
  app.use('/api/admin', require('./routes/admin')(database));
  app.use('/api', require('./routes/operations')(database));

  return app;
};

const start = async () => {
  try {
    await db.connect();
    await runMigrations(db);
    if (process.env.NODE_ENV !== 'production') await runDevSeed(db);
    await syncConfiguredAdminsToDb(db);
  } catch (dbErr) {
    console.warn('[PostgreSQL Startup Notice]:', dbErr.message);
  }
  const app = createApp(db);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`M&M Connect Backend API running on http://0.0.0.0:${PORT}`);
  });
};

if (require.main === module) {
  start().catch((err) => {
    console.error('Failed to start M&M Connect server:', err.message);
    process.exit(1);
  });
}

module.exports = { createApp, rateLimitKey };

