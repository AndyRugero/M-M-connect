const express = require('express');
const crypto = require('crypto');
const { verify: verifyTotp } = require('otplib');
const { registerSchema, loginSchema } = require('@mm/shared');
const authenticateToken = require('../middleware/authGuard');
const { parseOr400, sendError, currentUserId, PERMANENT_ADMIN_EMAILS } = require('../utils/http');
const { signAuthToken, hashPassword, verifyPassword, sanitizeUser } = require('../utils/authHelper');
const { logAuditEntry } = require('../services/auditService');

module.exports = (db) => {
  const router = express.Router();

  // POST /api/auth/register
  router.post('/auth/register', async (req, res) => {
    const data = parseOr400(registerSchema, req.body, res);
    if (!data) return;

    try {
      const normalizedEmail = data.email.toLowerCase().trim();
      const normalizedUsername = data.username.toLowerCase().trim();

      const existing = await db.get(
        'SELECT id FROM users WHERE LOWER(email) = $1 OR LOWER(username) = $2',
        [normalizedEmail, normalizedUsername]
      );
      if (existing) {
        return res.status(409).json({ error: 'An account with that email or username already exists.' });
      }

      const id = crypto.randomUUID();
      const passwordHash = await hashPassword(data.password);
      const role = PERMANENT_ADMIN_EMAILS.includes(normalizedEmail) ? 'admin' : 'staff';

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
      await logAuditEntry(db, id, 'USER_REGISTERED', `Registered ${normalizedEmail} (${role})`, req.ip);

      return res.status(201).json({
        token,
        user: sanitizeUser(userRow),
      });
    } catch (err) {
      return sendError(res, err, 'Failed to register user.');
    }
  });

  // POST /api/auth/login
  router.post('/auth/login', async (req, res) => {
    const data = parseOr400(loginSchema, req.body, res);
    if (!data) return;

    try {
      const lookup = data.email.toLowerCase().trim();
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

      if (user.two_factor_enabled && user.two_factor_secret) {
        if (!data.twoFactorCode) {
          return res.status(200).json({ requires2FA: true });
        }
        const { valid } = await verifyTotp({ token: data.twoFactorCode, secret: user.two_factor_secret });
        if (!valid) {
          return res.status(401).json({ error: 'Invalid 2FA verification code.' });
        }
      }

      const effectiveRole = PERMANENT_ADMIN_EMAILS.includes(user.email.toLowerCase()) ? 'admin' : user.role;
      const userWithRole = { ...user, role: effectiveRole };
      const token = signAuthToken(userWithRole);

      await logAuditEntry(db, user.id, 'USER_LOGIN', `Login via password (${user.email})`, req.ip);

      return res.status(200).json({
        token,
        user: sanitizeUser(userWithRole),
      });
    } catch (err) {
      return sendError(res, err, 'Failed to sign in.');
    }
  });

  // GET /api/auth/me
  router.get('/auth/me', authenticateToken, async (req, res) => {
    try {
      const userId = currentUserId(req);
      const user = await db.get('SELECT * FROM users WHERE id = $1', [userId]);
      if (!user) {
        return res.status(404).json({ error: 'User not found.' });
      }
      return res.status(200).json({ user: sanitizeUser(user) });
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

