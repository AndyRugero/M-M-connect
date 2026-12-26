const express = require('express');
const crypto = require('crypto');
const { registerSchema, loginSchema } = require('@mm/shared');
const authenticateToken = require('../middleware/authGuard');

let otplibPromise = null;
const verifyTotp = async (opts) => {
  if (!otplibPromise) otplibPromise = import('otplib');
  const { verify } = await otplibPromise;
  return verify(opts);
};
const { parseOr400, sendError, currentUserId, PERMANENT_ADMIN_EMAILS } = require('../utils/http');
const { signAuthToken, hashPassword, verifyPassword, sanitizeUser } = require('../utils/authHelper');
const {
  getConfiguredAdmins,
  isConfiguredAdminEmail,
  findConfiguredAdminById,
  findConfiguredAdminByEmail,
  verifyConfiguredAdmin,
} = require('../config/adminAccounts');
const { logAuditEntry } = require('../services/auditService');

module.exports = (db) => {
  const router = express.Router();

  const resolveOrSyncAdminRow = async (configuredAdmin) => {
    try {
      const existing = await db.get(
        'SELECT * FROM users WHERE LOWER(email) = $1',
        [configuredAdmin.email]
      );
      if (existing) {
        return { ...existing, role: 'admin', is_active: true };
      }

      const placeholderHash = await hashPassword(crypto.randomBytes(24).toString('hex'));
      const inserted = await db.get(
        `INSERT INTO users (id, email, username, first_name, last_name, phone, password_hash, role, departments, preferred_language)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING *`,
        [
          configuredAdmin.id,
          configuredAdmin.email,
          configuredAdmin.username,
          configuredAdmin.first_name,
          configuredAdmin.last_name,
          configuredAdmin.phone,
          placeholderHash,
          'admin',
          configuredAdmin.departments,
          configuredAdmin.preferred_language,
        ]
      );
      return inserted || configuredAdmin;
    } catch {
      return configuredAdmin;
    }
  };

  // GET /api/settings/public — non-sensitive portal flags (logo, company name, self-registration lock)
  router.get('/settings/public', async (_req, res) => {
    try {
      const row = await db.get('SELECT * FROM company_settings WHERE id = 1');
      return res.status(200).json({
        companyName: row?.company_name || 'M&M Connect',
        logoUrl: row?.logo_url || '/brand/MM_Connect_Logo_weiss.svg',
        allowSelfRegistration: Boolean(row?.allow_self_registration ?? false),
        availabilityCutoffDay: Number(row?.availability_cutoff_day ?? 4),
        availabilityCutoffTime: row?.availability_cutoff_time || '14:30',
      });
    } catch (err) {
      return sendError(res, err, 'Failed to load public settings.');
    }
  });

  // POST /api/auth/register — Short username + numeric password; gated by Admin-only lock unless enabled or bootstrapping
  router.post('/auth/register', async (req, res) => {
    const data = parseOr400(registerSchema, req.body, res);
    if (!data) return;

    try {
      const normalizedUsername = data.username.toLowerCase().trim();
      const normalizedEmail = (data.email || `${normalizedUsername}@m-m.co.at`).toLowerCase().trim();

      if (isConfiguredAdminEmail(normalizedEmail)) {
        return res.status(403).json({
          error: 'Admin accounts cannot be self-registered. Please sign in with Admin Login.',
        });
      }

      const isPermanentAdmin = PERMANENT_ADMIN_EMAILS.includes(normalizedEmail);

      // Enforce Admin-only account creation when allow_self_registration is false
      const settingsRow = await db.get('SELECT * FROM company_settings WHERE id = 1');
      const allowSelfReg = Boolean(settingsRow?.allow_self_registration ?? false);
      if (!allowSelfReg && !isPermanentAdmin) {
        const allUsers = await db.all('SELECT id FROM users');
        if (Array.isArray(allUsers) && allUsers.length > 0) {
          return res.status(403).json({
            error: 'Registration is managed exclusively by the Administration. Please contact the office.',
          });
        }
      }

      const existing = await db.get(
        'SELECT id FROM users WHERE LOWER(email) = $1 OR LOWER(username) = $2',
        [normalizedEmail, normalizedUsername]
      );
      if (existing) {
        return res.status(409).json({ error: 'An account with that username or email already exists.' });
      }

      const id = crypto.randomUUID();
      const passwordHash = await hashPassword(data.password);
      const role = isPermanentAdmin ? 'admin' : 'staff';

      const created = await db.get(
        `INSERT INTO users (id, email, username, first_name, last_name, phone, password_hash, role, departments, preferred_language)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING *`,
        [
          id,
          normalizedEmail,
          normalizedUsername,
          data.firstName,
          data.lastName,
          data.phone || '',
          passwordHash,
          role,
          data.departments,
          data.preferredLanguage || 'de',
        ]
      );

      const userRow = created || {
        id,
        email: normalizedEmail,
        username: normalizedUsername,
        first_name: data.firstName,
        last_name: data.lastName,
        phone: data.phone || '',
        role,
        departments: data.departments,
        preferred_language: data.preferredLanguage || 'de',
        is_active: true,
        two_factor_enabled: false,
      };

      const token = signAuthToken(userRow);
      await logAuditEntry(db, id, 'USER_REGISTERED', `Registered ${normalizedUsername} (${role})`, req.ip);

      return res.status(201).json({
        token,
        user: sanitizeUser(userRow),
      });
    } catch (err) {
      return sendError(res, err, 'Failed to register user.');
    }
  });

  // POST /api/auth/admin/login — Fixed backend Admin login (strictly requires exact configured email + password)
  router.post('/auth/admin/login', async (req, res) => {
    const data = parseOr400(loginSchema, req.body, res);
    if (!data) return;

    try {
      const lookup = data.email.toLowerCase().trim();

      // 1. Check backend-configured admin credentials (.env / Vercel Secret env vars)
      const configuredAdmin = await verifyConfiguredAdmin(lookup, data.password);
      if (configuredAdmin) {
        const adminRow = await resolveOrSyncAdminRow(configuredAdmin);

        if (adminRow.two_factor_enabled && adminRow.two_factor_secret) {
          if (!data.twoFactorCode) {
            return res.status(200).json({ requires2FA: true });
          }
          const { valid } = await verifyTotp({ token: data.twoFactorCode, secret: adminRow.two_factor_secret });
          if (!valid) {
            return res.status(401).json({ error: 'Invalid 2FA verification code.' });
          }
        }

        const userWithRole = { ...adminRow, role: 'admin' };
        const token = signAuthToken(userWithRole);

        await logAuditEntry(db, userWithRole.id, 'ADMIN_LOGIN', `Admin login (${userWithRole.email})`, req.ip);

        return res.status(200).json({
          token,
          user: sanitizeUser(userWithRole),
        });
      }

      // 2. Fallback: verify active DB admin user if PostgreSQL is connected
      let user = null;
      try {
        user = await db.get(
          'SELECT * FROM users WHERE LOWER(email) = $1 OR LOWER(username) = $1',
          [lookup]
        );
      } catch {
        if (process.env.NODE_ENV === 'production' && getConfiguredAdmins().length === 0) {
          return res.status(503).json({ error: 'Admin authentication is not configured on the server.' });
        }
        return res.status(401).json({ error: 'Invalid admin email or password.' });
      }

      if (!user || user.is_active === false) {
        return res.status(401).json({ error: 'Invalid admin email or password.' });
      }

      const effectiveRole = PERMANENT_ADMIN_EMAILS.includes(user.email.toLowerCase()) ? 'admin' : user.role;
      if (effectiveRole !== 'admin') {
        return res.status(401).json({ error: 'Invalid admin email or password.' });
      }

      const validPassword = await verifyPassword(data.password, user.password_hash);
      if (!validPassword) {
        return res.status(401).json({ error: 'Invalid admin email or password.' });
      }

      if (user.two_factor_enabled && user.two_factor_secret) {
        if (!data.twoFactorCode) {
          return res.status(200).json({ requires2FA: true });
        }
        const { valid } = await verifyTotp({ token: data.twoFactorCode, secret: user.two_factor_secret });
        if (!valid) {
          return res.status(401).json({ error: 'Invalid 2FA verification code.' });
        }
      }

      const userWithRole = { ...user, role: 'admin' };
      const token = signAuthToken(userWithRole);

      await logAuditEntry(db, user.id, 'ADMIN_LOGIN', `Admin login via DB (${user.email})`, req.ip);

      return res.status(200).json({
        token,
        user: sanitizeUser(userWithRole),
      });
    } catch (err) {
      return sendError(res, err, 'Failed to sign in as admin.');
    }
  });

  // POST /api/auth/login — Accepts short username or email + password; stays logged in until explicit logout
  router.post('/auth/login', async (req, res) => {
    const data = parseOr400(loginSchema, req.body, res);
    if (!data) return;

    try {
      const lookup = data.email.toLowerCase().trim();

      const configuredAdmin = await verifyConfiguredAdmin(lookup, data.password);
      if (configuredAdmin) {
        const adminRow = await resolveOrSyncAdminRow(configuredAdmin);
        if (adminRow.two_factor_enabled && adminRow.two_factor_secret) {
          if (!data.twoFactorCode) {
            return res.status(200).json({ requires2FA: true });
          }
          const { valid } = await verifyTotp({ token: data.twoFactorCode, secret: adminRow.two_factor_secret });
          if (!valid) {
            return res.status(401).json({ error: 'Invalid 2FA verification code.' });
          }
        }
        const userWithRole = { ...adminRow, role: 'admin' };
        const token = signAuthToken(userWithRole);
        await logAuditEntry(db, userWithRole.id, 'USER_LOGIN', `Admin login (${userWithRole.email})`, req.ip);
        return res.status(200).json({
          token,
          user: sanitizeUser(userWithRole),
        });
      }

      const user = await db.get(
        'SELECT * FROM users WHERE LOWER(email) = $1 OR LOWER(username) = $1',
        [lookup]
      );

      if (!user) {
        return res.status(401).json({ error: 'Invalid credentials.' });
      }

      if (user.is_active === false) {
        return res.status(403).json({ error: 'This account has been deactivated by an administrator.' });
      }

      const validPassword = await verifyPassword(data.password, user.password_hash);
      if (!validPassword) {
        return res.status(401).json({ error: 'Invalid credentials.' });
      }

      const effectiveRole = PERMANENT_ADMIN_EMAILS.includes(user.email.toLowerCase()) ? 'admin' : user.role;

      if (data.portal === 'admin' && effectiveRole !== 'admin') {
        return res.status(403).json({ error: 'Only administrators can sign in to the Administration portal.' });
      }

      if (user.two_factor_enabled && user.two_factor_secret) {
        if (!data.twoFactorCode) {
          return res.status(200).json({ requires2FA: true });
        }
        const { valid } = await verifyTotp({ token: data.twoFactorCode, secret: user.two_factor_secret });
        if (!valid) {
          return res.status(401).json({ error: 'Invalid 2FA verification code.' });
        }
      }

      const userWithRole = { ...user, role: effectiveRole };
      const token = signAuthToken(userWithRole);

      await logAuditEntry(db, user.id, 'USER_LOGIN', `Login via password (${user.username})`, req.ip);

      return res.status(200).json({
        token,
        user: sanitizeUser(userWithRole),
      });
    } catch (err) {
      return sendError(res, err, 'Failed to sign in.');
    }
  });

  // GET /api/auth/me — Always-on session sync without rate limiting
  router.get('/auth/me', authenticateToken, async (req, res) => {
    try {
      const userId = currentUserId(req);
      let user = null;
      try {
        user = await db.get('SELECT * FROM users WHERE id = $1', [userId]);
      } catch {
        user = null;
      }
      if (!user) {
        const configuredAdmin = findConfiguredAdminById(userId) || findConfiguredAdminByEmail(req.user?.email);
        if (configuredAdmin) {
          return res.status(200).json({ user: sanitizeUser(configuredAdmin) });
        }
        return res.status(404).json({ error: 'User not found.' });
      }
      if (user.is_active === false) {
        return res.status(403).json({ error: 'This account has been deactivated by an administrator.' });
      }
      const effectiveRole = PERMANENT_ADMIN_EMAILS.includes(user.email.toLowerCase()) ? 'admin' : user.role;
      return res.status(200).json({ user: sanitizeUser({ ...user, role: effectiveRole }) });
    } catch (err) {
      return sendError(res, err, 'Failed to load profile.');
    }
  });

  // PATCH /api/auth/language
  router.patch('/auth/language', authenticateToken, async (req, res) => {
    const lang = req.body?.language;
    if (lang !== 'de' && lang !== 'en') {
      return res.status(400).json({ error: 'Language must be "de" or "en".' });
    }
    try {
      const userId = currentUserId(req);
      await db.run('UPDATE users SET preferred_language = $1, updated_at = NOW() WHERE id = $2', [lang, userId]);
      return res.status(200).json({ preferredLanguage: lang });
    } catch (err) {
      return sendError(res, err, 'Failed to update language preference.');
    }
  });

  return router;
};
