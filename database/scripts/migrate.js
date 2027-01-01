#!/usr/bin/env node
/**
 * M&M Connect — Idempotent PostgreSQL Migration Runner (Neon & Local)
 * Usage:
 *   npm run db:migrate            (apply all pending SQL migrations)
 *   node database/scripts/migrate.js --status   (show applied/pending status)
 */
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', 'backend', '.env') });

const db = require('../../backend/db');

const MIGRATIONS_DIR = path.join(__dirname, '..', 'migrations');

async function main() {
  const statusOnly = process.argv.includes('--status');

  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort((a, b) => a.localeCompare(b));

  if (files.length === 0) {
    console.log('No SQL migration files found in database/migrations/.');
    return;
  }

  console.log(`--- M&M Connect Database Migrations (${files.length} files) ---`);

  try {
    await db.connect();

    await db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    const appliedRows = await db.all('SELECT filename, applied_at FROM schema_migrations ORDER BY filename ASC');
    const appliedSet = new Set(appliedRows.map((r) => r.filename));

    if (statusOnly) {
      for (const file of files) {
        const mark = appliedSet.has(file) ? '[APPLIED]' : '[PENDING]';
        console.log(`  ${mark} ${file}`);
      }
      return;
    }

    let appliedCount = 0;
    for (const file of files) {
      if (appliedSet.has(file)) {
        console.log(`  [SKIP]    ${file} (already applied)`);
        continue;
      }

      const fullPath = path.join(MIGRATIONS_DIR, file);
      const sql = fs.readFileSync(fullPath, 'utf8');

      console.log(`  [APPLY]   ${file} ...`);
      await db.transaction(async (tx) => {
        await tx.exec(sql);
        await tx.run(
          'INSERT INTO schema_migrations (filename) VALUES ($1) ON CONFLICT (filename) DO NOTHING',
          [file]
        );
      });
      appliedCount += 1;
      console.log(`  [OK]      ${file}`);
    }

    console.log(`\nDone. Newly applied: ${appliedCount}, total migrations: ${files.length}.`);
  } catch (err) {
    console.error(`\n[ERROR] Migration failed: ${err.message}`);
    process.exitCode = 1;
  } finally {
    await db.close().catch(() => {});
  }
}

main();
