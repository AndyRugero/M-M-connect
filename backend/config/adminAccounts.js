// Fixed backend Admin credentials loader (no public Admin self-registration).
// Credentials are stored in backend/.env (local, git-ignored) or Vercel Secret env vars (production).
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { hashPassword } = require('../utils/authHelper');

const PRIMARY_ADMIN_ID = '11111111-1111-4111-8111-111111111111';

const sha256Digest = (value) => crypto.createHash('sha256').update(String(value)).digest();

const safeSecretEqual = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string' || !a.length || !b.length) return false;
  return crypto.timingSafeEqual(sha256Digest(a), sha256Digest(b));
};

const isBcryptHash = (value) => typeof value === 'string' && /^\$2[aby]\$\d{2}\$/.test(value);

const deterministicAdminId = (email, index) => {
  if (index === 0) return PRIMARY_ADMIN_ID;
  const hex = crypto.createHash('sha256').update(`mm-connect-admin:${email}`).digest('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `4${hex.slice(13, 16)}`,
    `8${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join('-');
};

const normalizeAdminEntry = (entry, index) => {
  const email = typeof entry.email === 'string' ? entry.email.trim().toLowerCase() : '';
  const password = typeof entry.password === 'string' ? entry.password : '';
  const passwordHash = typeof entry.passwordHash === 'string' ? entry.passwordHash.trim() : '';

  if (!email || (!password && !passwordHash)) return null;

  const username = (
    typeof entry.username === 'string' && entry.username.trim()
      ? entry.username.trim()
      : `${email.split('@')[0].replace(/[^a-z0-9._-]/gi, '') || 'admin'}`
  ).toLowerCase();

  return {
    id: typeof entry.id === 'string' && entry.id.trim() ? entry.id.trim() : deterministicAdminId(email, index),
    email,
    username,
    first_name: (entry.firstName || entry.first_name || 'Maximillian').trim(),
    last_name: (entry.lastName || entry.last_name || 'Assmann').trim(),
    phone: (entry.phone || '').trim(),
    role: 'admin',
    departments: Array.isArray(entry.departments) && entry.departments.length ? entry.departments : ['Büro', 'Service', 'Logistik'],
    preferred_language: entry.preferredLanguage === 'en' ? 'en' : 'de',
    is_active: true,
    two_factor_enabled: false,
    qr_token_version: 1,
    password,
    passwordHash,
  };
};

const getConfiguredAdmins = () => {
  const list = [];

  if (process.env.ADMIN_ACCOUNTS) {
    try {
      const parsed = JSON.parse(process.env.ADMIN_ACCOUNTS);
      if (Array.isArray(parsed)) {
        parsed.forEach((item, idx) => {
          const normalized = normalizeAdminEntry(item, idx);
          if (normalized) list.push(normalized);
        });
      }
    } catch (err) {
      console.warn('[AdminConfig] Invalid ADMIN_ACCOUNTS JSON:', err.message);
    }
  }

  const singleEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const singlePassword = process.env.ADMIN_PASSWORD || '';
  const singleHash = process.env.ADMIN_PASSWORD_HASH || '';

  if (singleEmail && (singlePassword || singleHash)) {
    const alreadyExists = list.some((a) => a.email === singleEmail);
    if (!alreadyExists) {
      const primary = normalizeAdminEntry(
        {
          id: PRIMARY_ADMIN_ID,
          email: singleEmail,
          username: process.env.ADMIN_USERNAME || 'max',
          firstName: process.env.ADMIN_FIRST_NAME || 'Maximillian',
          lastName: process.env.ADMIN_LAST_NAME || 'Assmann',
          phone: process.env.ADMIN_PHONE || '+43 660 5057356',
          password: singlePassword,
          passwordHash: singleHash,
        },
        0
      );
      if (primary) list.unshift(primary);
    }
  }

  return list;
};

const stripSecrets = (admin) => {
  if (!admin) return null;
  const { password: _password, passwordHash: _passwordHash, ...safeAdmin } = admin;
  return safeAdmin;
};

const isConfiguredAdminEmail = (email) => {
  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized) return false;
  return getConfiguredAdmins().some((a) => a.email === normalized);
};

const findConfiguredAdminByEmail = (email) => {
  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized) return null;
  const match = getConfiguredAdmins().find((a) => a.email === normalized || a.username === normalized);
  return stripSecrets(match);
};

const findConfiguredAdminById = (id) => {
  if (!id) return null;
  const match = getConfiguredAdmins().find((a) => a.id === id);
  return stripSecrets(match);
};

/**
 * Verify email + password against backend configured admin accounts.
 * Requires exact email match (case-insensitive) and exact password match.
 */
const verifyConfiguredAdmin = async (emailInput, password) => {
  const lookup = String(emailInput || '').trim().toLowerCase();
  if (!lookup || typeof password !== 'string' || !password.length) return null;

  const admins = getConfiguredAdmins();
  const account = admins.find((a) => a.email === lookup);
  if (!account) return null;

  let valid = false;
  if (account.passwordHash && isBcryptHash(account.passwordHash)) {
    valid = await bcrypt.compare(password, account.passwordHash);
  } else if (account.password) {
    valid = safeSecretEqual(password, account.password);
  }

  return valid ? stripSecrets(account) : null;
};

const syncConfiguredAdminsToDb = async (db) => {
  const admins = getConfiguredAdmins();
  if (!admins.length) return;

  for (const admin of admins) {
    const passwordHash =
      admin.passwordHash && isBcryptHash(admin.passwordHash)
        ? admin.passwordHash
        : await hashPassword(admin.password);

    try {
      const existing = await db.get('SELECT id, role FROM users WHERE LOWER(email) = $1', [admin.email]);
      if (existing) {
        await db.run(
          `UPDATE users
             SET password_hash = $1,
                 role = 'admin',
                 is_active = TRUE,
                 updated_at = NOW()
           WHERE id = $2`,
          [passwordHash, existing.id]
        );
      } else {
        await db.run(
          `INSERT INTO users (id, email, username, first_name, last_name, phone, password_hash, role, departments, preferred_language, is_active)
           VALUES ($1, $2, $3, $4, $5, $6, $7, 'admin', $8, $9, TRUE)
           ON CONFLICT (email) DO NOTHING`,
          [
            admin.id,
            admin.email,
            admin.username,
            admin.first_name,
            admin.last_name,
            admin.phone,
            passwordHash,
            admin.departments,
            admin.preferred_language,
          ]
        );
      }
    } catch (err) {
      console.warn(`[AdminConfig] Could not sync ${admin.email} to PostgreSQL:`, err.message);
    }
  }
};

module.exports = {
  PRIMARY_ADMIN_ID,
  getConfiguredAdmins,
  isConfiguredAdminEmail,
  findConfiguredAdminByEmail,
  findConfiguredAdminById,
  verifyConfiguredAdmin,
  syncConfiguredAdminsToDb,
};
