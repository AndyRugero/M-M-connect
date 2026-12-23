// Admin Directory, Settings, Mandatory Pop-Up Notices & Audit Logs router
const express = require('express');
const crypto = require('crypto');
const {
  adminCreateStaffSchema,
  adminUpdateStaffSchema,
  companySettingsSchema,
  createNoticeSchema,
} = require('@mm/shared');
const authenticateToken = require('../middleware/authGuard');
const requireRole = require('../middleware/roleGuard');
const { parseOr400, sendError, currentUserId, requireUuidParam } = require('../utils/http');
const { hashPassword, generateRandomPassword, sanitizeUser } = require('../utils/authHelper');
const { logAuditEntry } = require('../services/auditService');

module.exports = (db) => {
  const router = express.Router();

  // Public/staff readable company settings (logo, departments, dress codes)
  router.get('/settings', authenticateToken, async (_req, res) => {
    try {
      const row = await db.get('SELECT * FROM company_settings WHERE id = 1');
      if (!row) {
        return res.status(200).json({
          companyName: 'M&M Connect',
          hoursReportEmail: 'stunden@m-m.co.at',
          logoUrl: '/brand/MM_Connect_Logo_weiss.svg',
          departments: ['Abwasch', 'Service', 'Küchenhilfe', 'Koch', 'Logistik', 'Büro', 'Hostess', 'Garderobe'],
          dressCodeTemplates: ['Schwarze Stoffhose, weißes Hemd/Bluse, schwarze Schuhe'],
          autoSendMonthlyHours: true,
        });
      }
      return res.status(200).json({
        companyName: row.company_name,
        hoursReportEmail: row.hours_report_email,
        logoUrl: row.logo_url,
        departments: row.departments,
        dressCodeTemplates: row.dress_code_templates,
        autoSendMonthlyHours: Boolean(row.auto_send_monthly_hours),
      });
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
        `INSERT INTO company_settings (id, company_name, hours_report_email, logo_url, departments, dress_code_templates, auto_send_monthly_hours, updated_at)
         VALUES (1, $1, $2, $3, $4, $5, $6, NOW())
         ON CONFLICT (id) DO UPDATE SET
           company_name = EXCLUDED.company_name,
           hours_report_email = EXCLUDED.hours_report_email,
           logo_url = EXCLUDED.logo_url,
           departments = EXCLUDED.departments,
           dress_code_templates = EXCLUDED.dress_code_templates,
           auto_send_monthly_hours = EXCLUDED.auto_send_monthly_hours,
           updated_at = NOW()`,
        [
          data.companyName,
          data.hoursReportEmail,
          data.logoUrl,
          data.departments,
          data.dressCodeTemplates,
          data.autoSendMonthlyHours,
        ]
      );

      await logAuditEntry(db, currentUserId(req), 'SETTINGS_UPDATED', `Updated company settings (${data.hoursReportEmail})`, req.ip);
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

  // POST /api/admin/staff — Admin adds a new employee with secure random initial password
  router.post('/staff', authenticateToken, requireRole(['admin']), async (req, res) => {
    const data = parseOr400(adminCreateStaffSchema, req.body, res);
    if (!data) return;

    try {
      const normalizedEmail = data.email.toLowerCase().trim();
      const exists = await db.get('SELECT id FROM users WHERE LOWER(email) = $1', [normalizedEmail]);
      if (exists) {
        return res.status(409).json({ error: 'Employee email already exists.' });
      }

      const id = crypto.randomUUID();
      const baseUsername = normalizedEmail.split('@')[0].replace(/[^a-z0-9._-]/g, '');
      const username = `${baseUsername}.${id.slice(0, 4)}`;
      const temporaryPassword = generateRandomPassword(10);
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

      await logAuditEntry(db, currentUserId(req), 'STAFF_CREATED', `Created staff ${normalizedEmail}`, req.ip);

      return res.status(201).json({
        staff: sanitizeUser(created || { id, email: normalizedEmail, username, ...data }),
        temporaryPassword,
      });
    } catch (err) {
      return sendError(res, err, 'Failed to create employee.');
    }
  });

  // PATCH /api/admin/staff/:id — Update roles, departments, or active status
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

        const updated = await db.get(
          `UPDATE users SET
             first_name = COALESCE($1, first_name),
             last_name = COALESCE($2, last_name),
             phone = COALESCE($3, phone),
             role = COALESCE($4, role),
             departments = COALESCE($5, departments),
             preferred_language = COALESCE($6, preferred_language),
             is_active = COALESCE($7, is_active),
             updated_at = NOW()
           WHERE id = $8
           RETURNING *`,
          [
            data.firstName ?? null,
            data.lastName ?? null,
            data.phone ?? null,
            data.role ?? null,
            data.departments ?? null,
            data.preferredLanguage ?? null,
            data.isActive ?? null,
            req.params.id,
          ]
        );

        await logAuditEntry(db, currentUserId(req), 'STAFF_UPDATED', `Updated employee ${existing.email}`, req.ip);
        return res.status(200).json({ staff: sanitizeUser(updated || { ...existing, ...data }) });
      } catch (err) {
        return sendError(res, err, 'Failed to update employee.');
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
        const resDel = await db.run('DELETE FROM users WHERE id = $1', [req.params.id]);
        if (!resDel.changes) return res.status(404).json({ error: 'Employee not found.' });
        await logAuditEntry(db, currentUserId(req), 'STAFF_DELETED', `Removed employee ${req.params.id}`, req.ip);
        return res.status(200).json({ message: 'Employee removed.' });
      } catch (err) {
        return sendError(res, err, 'Failed to remove employee.');
      }
    }
  );

  // POST /api/admin/notices — Create Push / Mandatory Pop-Up company notice
  router.post('/notices', authenticateToken, requireRole(['admin']), async (req, res) => {
    const data = parseOr400(createNoticeSchema, req.body, res);
    if (!data) return;

    try {
      const id = crypto.randomUUID();
      const created = await db.get(
        `INSERT INTO company_notices (id, title, body, type, mandatory_popup, created_by)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [id, data.title, data.body, data.type, data.mandatoryPopup, currentUserId(req)]
      );

      await logAuditEntry(db, currentUserId(req), 'NOTICE_SENT', `Published notice: ${data.title}`, req.ip);
      return res.status(201).json({ notice: created || { id, ...data } });
    } catch (err) {
      return sendError(res, err, 'Failed to create company notice.');
    }
  });

  // GET /api/admin/audit-logs
  router.get('/audit-logs', authenticateToken, requireRole(['admin']), async (_req, res) => {
    try {
      const logs = await db.all('SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT 100');
      return res.status(200).json({ logs });
    } catch (err) {
      return sendError(res, err, 'Failed to load audit logs.');
    }
  });

  return router;
};

