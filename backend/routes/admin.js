// Admin Directory, Settings, Mandatory Pop-Up Notices, QR Check-Ins & Audit Logs router
const express = require('express');
const crypto = require('crypto');
const {
  adminCreateStaffSchema,
  adminUpdateStaffSchema,
  adminResetPasswordSchema,
  companySettingsSchema,
  createNoticeSchema,
} = require('@mm/shared');
const authenticateToken = require('../middleware/authGuard');
const requireRole = require('../middleware/roleGuard');
const { parseOr400, sendError, currentUserId, requireUuidParam } = require('../utils/http');
const { hashPassword, generateNumericPassword, sanitizeUser } = require('../utils/authHelper');
const { logAuditEntry } = require('../services/auditService');

const formatSettingsRow = (row) => {
  if (!row) {
    return {
      companyName: 'M&M Connect',
      hoursReportEmail: 'personal@m-m.co.at',
      logoUrl: '/brand/MM_Connect_Logo_weiss.svg',
      departments: ['Abwasch', 'Service', 'Küchenhilfe', 'Koch', 'Logistik', 'Büro', 'Garderobe'],
      dressCodeTemplates: ['Schwarze Stoffhose, weißes Hemd/Bluse, schwarze Schuhe'],
      autoSendMonthlyHours: true,
      allowSelfRegistration: false,
      availabilityLocked: false,
      availabilityCutoffDay: 4,
      availabilityCutoffTime: '14:30',
    };
  }
  return {
    companyName: row.company_name,
    hoursReportEmail: row.hours_report_email,
    logoUrl: row.logo_url,
    departments: row.departments,
    dressCodeTemplates: row.dress_code_templates,
    autoSendMonthlyHours: Boolean(row.auto_send_monthly_hours),
    allowSelfRegistration: Boolean(row.allow_self_registration ?? false),
    availabilityLocked: Boolean(row.availability_locked ?? false),
    availabilityCutoffDay: Number(row.availability_cutoff_day ?? 4),
    availabilityCutoffTime: row.availability_cutoff_time || '14:30',
  };
};

module.exports = (db) => {
  const router = express.Router();

  // Public/staff readable company settings (logo, departments, dress codes, cutoff rules)
  router.get('/settings', authenticateToken, async (_req, res) => {
    try {
      const row = await db.get('SELECT * FROM company_settings WHERE id = 1');
      return res.status(200).json(formatSettingsRow(row));
    } catch (err) {
      return sendError(res, err, 'Failed to load company settings.');
    }
  });

  // PUT /api/admin/settings — Admin updates company settings
  router.put('/settings', authenticateToken, requireRole(['admin']), async (req, res) => {
    const data = parseOr400(companySettingsSchema, req.body, res);
    if (!data) return;

    try {
      await db.run(
        `INSERT INTO company_settings (
           id, company_name, hours_report_email, logo_url, departments, dress_code_templates,
           auto_send_monthly_hours, allow_self_registration, availability_locked, availability_cutoff_day, availability_cutoff_time, updated_at
         )
         VALUES (1, $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())
         ON CONFLICT (id) DO UPDATE SET
           company_name = EXCLUDED.company_name,
           hours_report_email = EXCLUDED.hours_report_email,
           logo_url = EXCLUDED.logo_url,
           departments = EXCLUDED.departments,
           dress_code_templates = EXCLUDED.dress_code_templates,
           auto_send_monthly_hours = EXCLUDED.auto_send_monthly_hours,
           allow_self_registration = EXCLUDED.allow_self_registration,
           availability_locked = EXCLUDED.availability_locked,
           availability_cutoff_day = EXCLUDED.availability_cutoff_day,
           availability_cutoff_time = EXCLUDED.availability_cutoff_time,
           updated_at = NOW()`,
        [
          data.companyName,
          data.hoursReportEmail,
          data.logoUrl,
          data.departments,
          data.dressCodeTemplates,
          data.autoSendMonthlyHours,
          data.allowSelfRegistration,
          Boolean(data.availabilityLocked),
          data.availabilityCutoffDay,
          data.availabilityCutoffTime,
        ]
      );

      await logAuditEntry(
        db,
        currentUserId(req),
        'SETTINGS_UPDATED',
        `Updated company settings (${data.hoursReportEmail}, selfReg=${data.allowSelfRegistration})`,
        req.ip
      );
      return res.status(200).json(data);
    } catch (err) {
      return sendError(res, err, 'Failed to save company settings.');
    }
  });

  // GET /api/admin/staff — List all employees
  router.get('/staff', authenticateToken, requireRole(['admin']), async (_req, res) => {
    try {
      const rows = await db.all('SELECT * FROM users ORDER BY created_at DESC');
      return res.status(200).json({ staff: rows.map(sanitizeUser) });
    } catch (err) {
      return sendError(res, err, 'Failed to list employees.');
    }
  });

  // POST /api/admin/staff — Admin adds a new employee with short username & numeric password
  router.post('/staff', authenticateToken, requireRole(['admin']), async (req, res) => {
    const data = parseOr400(adminCreateStaffSchema, req.body, res);
    if (!data) return;

    try {
      const id = crypto.randomUUID();
      const rawBase = (
        data.username ||
        (data.email ? data.email.split('@')[0] : `${data.firstName}.${data.lastName}`)
      )
        .toLowerCase()
        .replace(/[^a-z0-9._-]/g, '')
        .slice(0, 20);
      const username = rawBase.length >= 2 ? rawBase : `u${id.slice(0, 5)}`;
      const normalizedEmail = (data.email || `${username}@m-m.co.at`).toLowerCase().trim();

      const exists = await db.get(
        'SELECT id FROM users WHERE LOWER(email) = $1 OR LOWER(username) = $2',
        [normalizedEmail, username]
      );
      if (exists) {
        return res.status(409).json({ error: 'Employee username or email already exists.' });
      }

      const temporaryPassword = data.password || generateNumericPassword(6);
      const passwordHash = await hashPassword(temporaryPassword);

      const created = await db.get(
        `INSERT INTO users (id, email, username, first_name, last_name, phone, password_hash, role, departments, preferred_language)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING *`,
        [
          id,
          normalizedEmail,
          username,
          data.firstName,
          data.lastName,
          data.phone || '',
          passwordHash,
          data.role || 'staff',
          data.departments,
          data.preferredLanguage || 'de',
        ]
      );

      await logAuditEntry(db, currentUserId(req), 'STAFF_CREATED', `Created staff ${username} (${normalizedEmail})`, req.ip);

      return res.status(201).json({
        staff: sanitizeUser(created || { id, email: normalizedEmail, username, ...data }),
        temporaryPassword,
      });
    } catch (err) {
      return sendError(res, err, 'Failed to create employee.');
    }
  });

  // PATCH /api/admin/staff/:id — Update name, email, phone, username, roles, departments, or active status
  router.patch(
    '/staff/:id',
    authenticateToken,
    requireRole(['admin']),
    requireUuidParam('id'),
    async (req, res) => {
      const data = parseOr400(adminUpdateStaffSchema, req.body, res);
      if (!data) return;

      try {
        const existing = await db.get('SELECT * FROM users WHERE id = $1', [req.params.id]);
        if (!existing) return res.status(404).json({ error: 'Employee not found.' });

        const normalizedEmail = data.email ? data.email.toLowerCase().trim() : null;
        const normalizedUsername = data.username ? data.username.toLowerCase().trim() : null;

        if (normalizedEmail || normalizedUsername) {
          const conflict = await db.get(
            `SELECT id FROM users
             WHERE id <> $1
               AND (
                 ($2::text IS NOT NULL AND LOWER(email) = $2)
                 OR ($3::text IS NOT NULL AND LOWER(username) = $3)
               )`,
            [req.params.id, normalizedEmail, normalizedUsername]
          );
          if (conflict) {
            return res.status(409).json({ error: 'Username or email is already used by another employee.' });
          }
        }

        const isLockedCeo = Boolean(existing.role_locked);
        const safeRole = isLockedCeo ? existing.role : (data.role ?? null);
        const safeIsActive = isLockedCeo ? true : (data.isActive ?? null);

        const updated = await db.get(
          `UPDATE users SET
             first_name = COALESCE($1, first_name),
             last_name = COALESCE($2, last_name),
             phone = COALESCE($3, phone),
             role = COALESCE($4, role),
             departments = COALESCE($5, departments),
             preferred_language = COALESCE($6, preferred_language),
             is_active = COALESCE($7, is_active),
             username = COALESCE($8, username),
             email = COALESCE($9, email),
             updated_at = NOW()
           WHERE id = $10
           RETURNING *`,
          [
            data.firstName ?? null,
            data.lastName ?? null,
            data.phone ?? null,
            safeRole,
            data.departments ?? null,
            data.preferredLanguage ?? null,
            safeIsActive,
            normalizedUsername,
            normalizedEmail,
            req.params.id,
          ]
        );

        await logAuditEntry(db, currentUserId(req), 'STAFF_UPDATED', `Updated employee ${existing.username || existing.email}`, req.ip);
        return res.status(200).json({ staff: sanitizeUser(updated || { ...existing, ...data }) });
      } catch (err) {
        return sendError(res, err, 'Failed to update employee.');
      }
    }
  );

  // POST /api/admin/staff/:id/reset-password — Admin resets an employee's numeric PIN/password
  router.post(
    '/staff/:id/reset-password',
    authenticateToken,
    requireRole(['admin']),
    requireUuidParam('id'),
    async (req, res) => {
      const data = parseOr400(adminResetPasswordSchema, req.body || {}, res);
      if (!data) return;

      try {
        const existing = await db.get('SELECT * FROM users WHERE id = $1', [req.params.id]);
        if (!existing) return res.status(404).json({ error: 'Employee not found.' });

        const temporaryPassword = data.password || generateNumericPassword(6);
        const passwordHash = await hashPassword(temporaryPassword);
        await db.run('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [
          passwordHash,
          req.params.id,
        ]);

        await logAuditEntry(
          db,
          currentUserId(req),
          'STAFF_PASSWORD_RESET',
          `Reset numeric password for ${existing.username || existing.email}`,
          req.ip
        );
        return res.status(200).json({ temporaryPassword, staff: sanitizeUser(existing) });
      } catch (err) {
        return sendError(res, err, 'Failed to reset employee password.');
      }
    }
  );

  // POST /api/admin/staff/:id/reset-2fa — Admin resets locked-out 2FA
  router.post(
    '/staff/:id/reset-2fa',
    authenticateToken,
    requireRole(['admin']),
    requireUuidParam('id'),
    async (req, res) => {
      try {
        const existing = await db.get('SELECT * FROM users WHERE id = $1', [req.params.id]);
        if (!existing) return res.status(404).json({ error: 'Employee not found.' });

        await db.run(
          'UPDATE users SET two_factor_enabled = FALSE, two_factor_secret = NULL, updated_at = NOW() WHERE id = $1',
          [req.params.id]
        );
        await logAuditEntry(db, currentUserId(req), 'STAFF_2FA_RESET', `Reset 2FA for ${existing.username}`, req.ip);
        return res.status(200).json({ message: '2FA reset successfully.' });
      } catch (err) {
        return sendError(res, err, 'Failed to reset 2FA.');
      }
    }
  );

  // DELETE /api/admin/staff/:id
  router.delete(
    '/staff/:id',
    authenticateToken,
    requireRole(['admin']),
    requireUuidParam('id'),
    async (req, res) => {
      try {
        if (req.params.id === currentUserId(req)) {
          return res.status(400).json({ error: 'You cannot delete your own admin account.' });
        }
        const existing = await db.get('SELECT id, role_locked FROM users WHERE id = $1', [req.params.id]);
        if (!existing) return res.status(404).json({ error: 'Employee not found.' });
        if (existing.role_locked) {
          return res.status(403).json({ error: 'Geschäftsführer account is locked and cannot be deleted.' });
        }
        const resDel = await db.run('DELETE FROM users WHERE id = $1', [req.params.id]);
        if (!resDel.changes) return res.status(404).json({ error: 'Employee not found.' });
        await logAuditEntry(db, currentUserId(req), 'STAFF_DELETED', `Removed employee ${req.params.id}`, req.ip);
        return res.status(200).json({ message: 'Employee removed.' });
      } catch (err) {
        return sendError(res, err, 'Failed to remove employee.');
      }
    }
  );

  // GET /api/admin/notices — List all notices with read-receipts
  router.get('/notices', authenticateToken, requireRole(['admin']), async (_req, res) => {
    try {
      const rows = await db.all('SELECT * FROM company_notices ORDER BY created_at DESC');
      const acks = await db.all('SELECT notice_id, user_id FROM notice_acknowledgements');
      const ackMap = new Map();
      for (const a of acks) {
        const list = ackMap.get(a.notice_id) || [];
        list.push(a.user_id);
        ackMap.set(a.notice_id, list);
      }
      const notices = rows.map((n) => ({
        id: n.id,
        company: n.company && n.company !== 'all' ? n.company : undefined,
        title: n.title,
        body: n.body,
        type: n.type,
        mandatoryPopup: Boolean(n.mandatory_popup),
        targetScope: n.target_scope || 'all',
        targetUserIds: Array.isArray(n.target_user_ids) ? n.target_user_ids : [],
        targetDepartments: Array.isArray(n.target_departments) ? n.target_departments : [],
        createdBy: n.created_by || '',
        createdAt: n.created_at,
        acknowledgedByIds: ackMap.get(n.id) || [],
      }));
      return res.status(200).json({ notices });
    } catch (err) {
      return sendError(res, err, 'Failed to load company notices.');
    }
  });

  // POST /api/admin/notices — Create Push / Mandatory Pop-Up company notice
  router.post('/notices', authenticateToken, requireRole(['admin']), async (req, res) => {
    const data = parseOr400(createNoticeSchema, req.body, res);
    if (!data) return;

    try {
      const id = crypto.randomUUID();
      const created = await db.get(
        `INSERT INTO company_notices (
           id, company, title, body, type, mandatory_popup, target_scope, target_user_ids, target_departments, created_by
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING *`,
        [
          id,
          data.company || 'all',
          data.title,
          data.body,
          data.type,
          data.mandatoryPopup,
          data.targetScope || 'all',
          data.targetUserIds || [],
          data.targetDepartments || [],
          currentUserId(req),
        ]
      );

      await logAuditEntry(
        db,
        currentUserId(req),
        'NOTICE_SENT',
        `Published ${data.type} (${data.targetScope || 'all'}): ${data.title}`,
        req.ip
      );
      return res.status(201).json({
        notice: {
          id: created?.id || id,
          company: data.company !== 'all' ? data.company : undefined,
          title: created?.title || data.title,
          body: created?.body || data.body,
          type: created?.type || data.type,
          mandatoryPopup: Boolean(created?.mandatory_popup ?? data.mandatoryPopup),
          targetScope: created?.target_scope || data.targetScope || 'all',
          targetUserIds: Array.isArray(created?.target_user_ids) ? created.target_user_ids : data.targetUserIds || [],
          targetDepartments: Array.isArray(created?.target_departments)
            ? created.target_departments
            : data.targetDepartments || [],
          createdBy: currentUserId(req),
          createdAt: created?.created_at || new Date().toISOString(),
          acknowledgedByIds: [],
        },
      });
    } catch (err) {
      return sendError(res, err, 'Failed to create company notice.');
    }
  });

  // DELETE /api/admin/notices/:id
  router.delete(
    '/notices/:id',
    authenticateToken,
    requireRole(['admin']),
    requireUuidParam('id'),
    async (req, res) => {
      try {
        const resDel = await db.run('DELETE FROM company_notices WHERE id = $1', [req.params.id]);
        if (!resDel.changes) return res.status(404).json({ error: 'Notice not found.' });
        await logAuditEntry(db, currentUserId(req), 'NOTICE_DELETED', `Deleted notice ${req.params.id}`, req.ip);
        return res.status(200).json({ message: 'Notice deleted.' });
      } catch (err) {
        return sendError(res, err, 'Failed to delete notice.');
      }
    }
  );

  // GET /api/admin/audit-logs
  router.get('/audit-logs', authenticateToken, requireRole(['admin']), async (_req, res) => {
    try {
      const logs = await db.all('SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT 150');
      return res.status(200).json({ logs });
    } catch (err) {
      return sendError(res, err, 'Failed to load audit logs.');
    }
  });

  // GET /api/admin/checkins
  router.get('/checkins', authenticateToken, requireRole(['admin']), async (_req, res) => {
    try {
      const rows = await db.all(
        `SELECT c.id, c.user_id, c.shift_id, c.verified_by, c.verified_at,
                u.first_name, u.last_name, u.username, u.departments
         FROM qr_checkins c
         LEFT JOIN users u ON u.id = c.user_id
         ORDER BY c.verified_at DESC
         LIMIT 100`
      );
      return res.status(200).json({ checkins: rows });
    } catch (err) {
      return sendError(res, err, 'Failed to load QR check-ins.');
    }
  });

  return router;
};
