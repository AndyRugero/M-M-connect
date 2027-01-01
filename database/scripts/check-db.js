#!/usr/bin/env node
/**
 * M&M Connect — Neon / PostgreSQL Connectivity Check
 * Usage: npm run db:check
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', 'backend', '.env') });

const db = require('../../backend/db');

function maskDatabaseUrl(raw) {
  if (!raw) return '(not set — falling back to DB_HOST/localhost)';
  try {
    const url = new URL(raw);
    const user = url.username ? `${url.username}:***@` : '';
    return `${url.protocol}//${user}${url.host}${url.pathname}`;
  } catch {
    return '(configured)';
  }
}

async function main() {
  console.log('--- M&M Connect Database Check ---');
  console.log(`Target: ${maskDatabaseUrl(process.env.DATABASE_URL)}`);

  try {
    await db.connect();

    const meta = await db.get(
      `SELECT current_database() AS database_name,
              current_user AS db_user,
              NOW() AS server_time,
              version() AS pg_version`
    );

    const tables = await db.all(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = 'public'
       ORDER BY table_name ASC`
    );
    const tableNames = tables.map((r) => r.table_name);

    console.log(`Connected:  YES`);
    console.log(`Database:   ${meta.database_name} (user: ${meta.db_user})`);
    console.log(`PostgreSQL: ${String(meta.pg_version || '').split(',')[0]}`);
    console.log(`Server UTC: ${meta.server_time}`);
    console.log(`Tables (${tableNames.length}): ${tableNames.length ? tableNames.join(', ') : '(none yet — run npm run db:migrate)'}`);

    if (tableNames.includes('users')) {
      const counts = await db.get(
        `SELECT
           (SELECT COUNT(*) FROM users) AS users_count,
           (SELECT COUNT(*) FROM shifts) AS shifts_count`
      ).catch(async () => {
        const u = await db.get('SELECT COUNT(*) AS users_count FROM users');
        return { users_count: u.users_count, shifts_count: 0 };
      });
      console.log(`Records:    users=${counts.users_count}, shifts=${counts.shifts_count}`);
    }

    if (tableNames.includes('schema_migrations')) {
      const applied = await db.all('SELECT filename FROM schema_migrations ORDER BY filename ASC');
      console.log(`Migrations: ${applied.length ? applied.map((m) => m.filename).join(', ') : '(none recorded)'}`);
    }
  } catch (err) {
    console.error('\n[ERROR] Could not connect to PostgreSQL.');
    console.error(`Reason: ${err.message}`);
    console.error('\nNext steps:');
    console.error('  1. Open https://console.neon.tech and create a free project (Frankfurt EU region).');
    console.error('  2. Copy the PostgreSQL connection string (with ?sslmode=require).');
    console.error('  3. Set DATABASE_URL="..." inside backend/.env (local) and Vercel Environment Variables.');
    console.error('  4. Re-run: npm run db:check');
    process.exitCode = 1;
  } finally {
    await db.close().catch(() => {});
  }
}

main();
