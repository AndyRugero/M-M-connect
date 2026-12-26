// Isolated 2FA TOTP + QR code security router (matches CEU Football)
const express = require('express');
const qrcode = require('qrcode');
const authenticateToken = require('../middleware/authGuard');
const { currentUserId } = require('../utils/http');
const { logAuditEntry } = require('../services/auditService');

let otplibPromise = null;
const loadOtplib = () => {
  if (!otplibPromise) otplibPromise = import('otplib');
  return otplibPromise;
};

module.exports = (db) => {
  const router = express.Router();

  // GET /api/2fa/status
  router.get('/2fa/status', authenticateToken, async (req, res) => {
    try {
      const userId = currentUserId(req);
      const user = await db.get('SELECT two_factor_enabled FROM users WHERE id = $1', [userId]);
      return res.status(200).json({ enabled: user ? Boolean(user.two_factor_enabled) : false });
    } catch (error) {
      console.error('2FA status error:', error);
      return res.status(500).json({ error: 'Failed to retrieve 2FA status.' });
    }
  });

  // POST /api/2fa/setup — generates TOTP secret & QR code Data URL
  router.post('/2fa/setup', authenticateToken, async (req, res) => {
    try {
      const { generateSecret, generateURI } = await loadOtplib();
      const secret = generateSecret();
      const labelUser = (req.user && (req.user.username || req.user.email)) || 'Staff';
      const otpauth = generateURI({ secret, label: labelUser, issuer: 'M&M Connect' });
      const qrCodeUrl = await qrcode.toDataURL(otpauth, {
        width: 240,
        margin: 2,
        color: { dark: '#202328', light: '#ffffff' },
      });

      const userId = currentUserId(req);
      await db.run('UPDATE users SET two_factor_secret = $1 WHERE id = $2', [secret, userId]);

      return res.status(200).json({ qrCodeUrl, secret, otpauth });
    } catch (error) {
      console.error('2FA setup error:', error);
      return res.status(500).json({ error: 'Failed to generate 2FA QR key.' });
    }
  });

  // POST /api/2fa/verify — verifies 6-digit TOTP code and enables 2FA
  router.post('/2fa/verify', authenticateToken, async (req, res) => {
    try {
      const { code } = req.body || {};
      if (!code || typeof code !== 'string') {
        return res.status(400).json({ error: '6-digit verification code required.' });
      }
      const userId = currentUserId(req);
      const user = await db.get('SELECT two_factor_secret FROM users WHERE id = $1', [userId]);

      if (!user || !user.two_factor_secret) {
        return res.status(400).json({ error: '2FA has not been initialized for this account.' });
      }

      const { verify } = await loadOtplib();
      const { valid: isValid } = await verify({ token: code.trim(), secret: user.two_factor_secret });
      if (!isValid) {
        return res.status(400).json({ error: 'Invalid authentication code.' });
      }

      await db.run('UPDATE users SET two_factor_enabled = TRUE WHERE id = $1', [userId]);
      await logAuditEntry(db, userId, '2FA_ENABLED', `2FA enabled for ${req.user.username || userId}`, req.ip);

      return res.status(200).json({ message: 'Two-factor authentication enabled successfully.' });
    } catch (error) {
      console.error('2FA verify error:', error);
      return res.status(500).json({ error: 'Failed to verify 2FA code.' });
    }
  });

  // POST /api/2fa/disable
  router.post('/2fa/disable', authenticateToken, async (req, res) => {
    try {
      const userId = currentUserId(req);
      await db.run(
        'UPDATE users SET two_factor_enabled = FALSE, two_factor_secret = NULL WHERE id = $1',
        [userId]
      );
      await logAuditEntry(db, userId, '2FA_DISABLED', `2FA disabled for ${req.user.username || userId}`, req.ip);

      return res.status(200).json({ message: 'Two-factor authentication disabled successfully.' });
    } catch (error) {
      console.error('2FA disable error:', error);
      return res.status(500).json({ error: 'Failed to disable 2FA.' });
    }
  });

  return router;
};

