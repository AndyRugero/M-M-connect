const { Pool, types } = require('pg');

// BIGINT as numbers
types.setTypeParser(20, (v) => parseInt(v, 10));

let pool = null;
let lastConnectError = null;

const wrap = (runner) => ({
  async get(query, ...params) {
    const result = await runner.query(query, params.flat());
    return result.rows[0] || null;
  },

  async all(query, ...params) {
    const result = await runner.query(query, params.flat());
    return result.rows;
  },

  async run(query, ...params) {
    const result = await runner.query(query, params.flat());
    return { changes: result.rowCount, rows: result.rows };
  },

  async exec(query) {
    return runner.query(query);
  },
});

const ensurePool = async () => {
  if (!pool) {
    try {
      await dbWrapper.connect();
    } catch (_err) {
      // stored in lastConnectError
    }
  }
  if (!pool) {
    throw new Error(lastConnectError || 'Database not connected');
  }
  return pool;
};

const dbWrapper = {
  async get(query, ...params) {
    const p = await ensurePool();
    const result = await p.query(query, params.flat());
    return result.rows[0] || null;
  },

  async all(query, ...params) {
    const p = await ensurePool();
    const result = await p.query(query, params.flat());
    return result.rows;
  },

  async run(query, ...params) {
    const p = await ensurePool();
    const result = await p.query(query, params.flat());
    return { changes: result.rowCount, rows: result.rows };
  },

  async exec(query) {
    const p = await ensurePool();
    return p.query(query);
  },

  async connect(config = {}) {
    if (pool) return this;

    const buildConfig = (useSsl) => {
      if (process.env.DATABASE_URL) {
        return {
          connectionString: process.env.DATABASE_URL,
          ssl: useSsl ? { rejectUnauthorized: false } : false,
          connectionTimeoutMillis: 10000,
          keepAlive: true,
        };
      }
      return {
        host: config.host || process.env.DB_HOST || 'localhost',
        port: config.port || parseInt(process.env.DB_PORT || '5432', 10),
        user: config.user || process.env.DB_USER || 'postgres',
        password: config.password || process.env.DB_PASSWORD || 'postgrespassword',
        database: config.database || process.env.DB_NAME || 'mm_connect',
        ssl: useSsl ? { rejectUnauthorized: false } : false,
        connectionTimeoutMillis: 10000,
        keepAlive: true,
      };
    };

    const tryConnect = async (useSsl) => {
      const p = new Pool(buildConfig(useSsl));
      p.on('error', (err) => console.error('[PostgreSQL Pool Error]', err.message));
      const client = await p.connect();
      client.release();
      return p;
    };

    const dbUrl = process.env.DATABASE_URL || '';
    const dbHost = config.host || process.env.DB_HOST || '';
    const isLocal =
      dbUrl.includes('localhost') ||
      dbUrl.includes('127.0.0.1') ||
      dbHost === 'localhost' ||
      dbHost === '127.0.0.1';
    const prefersSsl =
      process.env.DB_SSL === 'true' ||
      dbUrl.includes('sslmode=require') ||
      (Boolean(dbUrl || dbHost) && !isLocal);

    let candidate;
    let connectError;
    try {
      candidate = await tryConnect(prefersSsl);
    } catch (firstErr) {
      connectError = firstErr;
      try {
        candidate = await tryConnect(!prefersSsl);
        connectError = null;
      } catch (secondErr) {
        connectError = secondErr;
      }
    }

    if (!candidate) {
      lastConnectError = `Could not connect (${connectError ? connectError.message : 'Unknown'})`;
      throw new Error(lastConnectError);
    }

    lastConnectError = null;
    pool = candidate;
    Object.assign(this, wrap(pool));
    console.log('[PostgreSQL] Connected to M&M Connect database!');
    return this;
  },

  async transaction(fn) {
    const p = await ensurePool();
    const client = await p.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(wrap(client));
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  },

  async close() {
    if (pool) await pool.end();
    pool = null;
  },
};

module.exports = dbWrapper;

