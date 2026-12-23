// Applies database/migrations/*.sql once each, tracked in schema_migrations.
const fs = require('fs');
const path = require('path');

const candidateDirs = [
  path.join(__dirname, '..', '..', 'database', 'migrations'),
  path.join(__dirname, '..', 'database', 'migrations'),
  path.join(process.cwd(), 'database', 'migrations'),
];
const MIGRATIONS_DIR = candidateDirs.find((d) => fs.existsSync(d)) || candidateDirs[0];

const candidateSeedDirs = [
  path.join(__dirname, '..', '..', 'database', 'seeds'),
  path.join(__dirname, '..', 'database', 'seeds'),
  path.join(process.cwd(), 'database', 'seeds'),
];
const SEEDS_DIR = candidateSeedDirs.find((d) => fs.existsSync(d)) || candidateSeedDirs[0];

const runMigrations = async (db, { dir = MIGRATIONS_DIR } = {}) => {
  if (!fs.existsSync(dir)) {
    console.warn(`[Migrations] Directory not found: ${dir}`);
    return;
  }
  await db.run(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
  const applied = new Set((await db.all('SELECT name FROM schema_migrations')).map((r) => r.name));
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();

  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(dir, file), 'utf8');
    await db.transaction(async (tx) => {
      await tx.exec(sql);
      await tx.run('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
    });
    console.log(`[Migrations] Applied ${file}`);
  }
};

const runDevSeed = async (db) => {
  const row = await db.get('SELECT COUNT(*)::int AS n FROM users');
  if (row && row.n > 0) return;
  const seedFile = path.join(SEEDS_DIR, 'dev.sql');
  if (!fs.existsSync(seedFile)) return;
  const sql = fs.readFileSync(seedFile, 'utf8');
  await db.exec(sql);
  console.log('[Seeds] Loaded database/seeds/dev.sql');
};

module.exports = { runMigrations, runDevSeed };

