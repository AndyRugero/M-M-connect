// Operational Routes: Shifts, Availability Plans, Time Entries (Hours), Vacations & Staff Notices
const express = require('express');
const crypto = require('crypto');
const {
  shiftSchema,
  availabilityPlanSchema,
  timeEntrySchema,
  adminUpdateTimeEntrySchema,
  vacationRequestSchema,
  vacationDecisionSchema,
  workerMessageSchema,
  calculateNetMinutes,
  minutesToDecimalHours,
} = require('@mm/shared');
const authenticateToken = require('../middleware/authGuard');
const requireRole = require('../middleware/roleGuard');
const { parseOr400, sendError, currentUserId, isAdmin, requireUuidParam } = require('../utils/http');
const { logAuditEntry } = require('../services/auditService');
const { sendCompanyEmail } = require('../services/emailService');

const isoDate = (v) => {
  if (!v) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).slice(0, 10);
};

module.exports = (db) => {
  const router = express.Router();

  // ==================== SHIFTS ====================
  const mapShiftRow = (row, assignedStaffIds = []) => ({
    id: row.id,
    company: row.company || 'catering',
    date: isoDate(row.shift_date),
    startTime: row.start_time,
    endTimeApprox: row.end_time_approx,
    client: row.client,
    location: row.location,
    mapsUrl: row.maps_url || `https://maps.google.com/?q=${encodeURIComponent(row.location || '')}`,
    contactPerson: row.contact_person || '',
    contactPhone: row.contact_phone || '',
    contactEmail: row.contact_email || '',
    dressCode: row.dress_code || '',
    department: row.department || 'Service',
    specialTask: row.special_task || '',
    warningNote: row.warning_note || '',
    assignedStaffIds,
    notes: row.notes || '',
    updatedAt: row.updated_at || row.created_at || new Date().toISOString(),
  });

  router.get('/shifts', authenticateToken, async (req, res) => {
    try {
      const rows = await db.all('SELECT * FROM shifts ORDER BY shift_date ASC, start_time ASC');
      const links = await db.all('SELECT shift_id, user_id FROM shift_assignments');
      const byShift = new Map();
      for (const l of links) {
        const arr = byShift.get(l.shift_id) || [];
        arr.push(l.user_id);
        byShift.set(l.shift_id, arr);
      }
      const uid = currentUserId(req);
      const admin = isAdmin(req);
      const shifts = rows
        .map((r) => mapShiftRow(r, byShift.get(r.id) || []))
        .filter((s) => admin || s.assignedStaffIds.includes(uid));
      return res.status(200).json({ shifts });
    } catch (err) {
      return sendError(res, err, 'Failed to load shifts.');
    }
  });

  router.post('/admin/shifts', authenticateToken, requireRole(['admin']), async (req, res) => {
    const data = parseOr400(shiftSchema, req.body, res);
    if (!data) return;
    try {
      const id = data.id || crypto.randomUUID();
      const mapsUrl = data.mapsUrl || `https://maps.google.com/?q=${encodeURIComponent(data.location)}`;
      const created = await db.get(
        `INSERT INTO shifts (
           id, company, shift_date, start_time, end_time_approx, client, location, maps_url,
           contact_person, contact_phone, contact_email, dress_code, department, special_task, warning_note, notes, created_by
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
         RETURNING *`,
        [
          id,
          data.company,
          data.date,
          data.startTime,
          data.endTimeApprox,
          data.client,
          data.location,
          mapsUrl,
          data.contactPerson,
          data.contactPhone,
          data.contactEmail,
          data.dressCode,
          data.department,
          data.specialTask || '',
          data.warningNote || '',
          data.notes,
          currentUserId(req),
        ]
      );

      for (const staffId of data.assignedStaffIds) {
        await db.run(
          'INSERT INTO shift_assignments (shift_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
          [id, staffId]
        );
      }

      if (data.notifyTeam) {
        const noticeId = crypto.randomUUID();
        await db.run(
          `INSERT INTO company_notices (id, company, title, body, type, mandatory_popup, created_by)
           VALUES ($1, $2, $3, $4, 'shift_change', TRUE, $5)`,
          [
            noticeId,
            data.company,
            `Neuer Dienst: ${data.client} am ${data.date} ab ${data.startTime}`,
            `Standort: ${data.location}. Bereich: ${data.department}. Kleidung: ${data.dressCode || 'Standard'}.`,
            currentUserId(req),
          ]
        );
      }

      await logAuditEntry(db, currentUserId(req), 'SHIFT_CREATED', `Created shift ${data.client} (${data.date})`, req.ip);
      return res.status(201).json({ shift: mapShiftRow(created || { id, shift_date: data.date, ...data }, data.assignedStaffIds) });
    } catch (err) {
      return sendError(res, err, 'Failed to create shift.');
    }
  });

  router.patch(
    '/admin/shifts/:id',
    authenticateToken,
    requireRole(['admin']),
    requireUuidParam('id'),
    async (req, res) => {
      const data = parseOr400(shiftSchema.partial(), req.body, res);
      if (!data) return;
      try {
        const existing = await db.get('SELECT * FROM shifts WHERE id = $1', [req.params.id]);
        if (!existing) return res.status(404).json({ error: 'Shift not found.' });

        const updated = await db.get(
          `UPDATE shifts SET
             company = COALESCE($1, company),
             shift_date = COALESCE($2, shift_date),
             start_time = COALESCE($3, start_time),
             end_time_approx = COALESCE($4, end_time_approx),
             client = COALESCE($5, client),
             location = COALESCE($6, location),
             maps_url = COALESCE($7, maps_url),
             contact_person = COALESCE($8, contact_person),
             contact_phone = COALESCE($9, contact_phone),
             contact_email = COALESCE($10, contact_email),
             dress_code = COALESCE($11, dress_code),
             department = COALESCE($12, department),
             special_task = COALESCE($13, special_task),
             warning_note = COALESCE($14, warning_note),
             notes = COALESCE($15, notes),
             updated_at = NOW()
           WHERE id = $16
           RETURNING *`,
          [
            data.company ?? null,
            data.date ?? null,
            data.startTime ?? null,
            data.endTimeApprox ?? null,
            data.client ?? null,
            data.location ?? null,
            data.mapsUrl ?? null,
            data.contactPerson ?? null,
            data.contactPhone ?? null,
            data.contactEmail ?? null,
            data.dressCode ?? null,
            data.department ?? null,
            data.specialTask ?? null,
            data.warningNote ?? null,
            data.notes ?? null,
            req.params.id,
          ]
        );

        let staffIds;
        if (Array.isArray(data.assignedStaffIds)) {
          await db.run('DELETE FROM shift_assignments WHERE shift_id = $1', [req.params.id]);
          for (const staffId of data.assignedStaffIds) {
            await db.run(
              'INSERT INTO shift_assignments (shift_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
              [req.params.id, staffId]
            );
          }
          staffIds = data.assignedStaffIds;
        } else {
          const rows = await db.all('SELECT user_id FROM shift_assignments WHERE shift_id = $1', [req.params.id]);
          staffIds = rows.map((r) => r.user_id);
        }

        await logAuditEntry(db, currentUserId(req), 'SHIFT_UPDATED', `Updated shift ${req.params.id}`, req.ip);
        return res.status(200).json({ shift: mapShiftRow(updated || existing, staffIds) });
      } catch (err) {
        return sendError(res, err, 'Failed to update shift.');
      }
    }
  );

  router.delete(
    '/admin/shifts/:id',
    authenticateToken,
    requireRole(['admin']),
    requireUuidParam('id'),
    async (req, res) => {
      try {
        const resDel = await db.run('DELETE FROM shifts WHERE id = $1', [req.params.id]);
        if (!resDel.changes) return res.status(404).json({ error: 'Shift not found.' });
        await logAuditEntry(db, currentUserId(req), 'SHIFT_DELETED', `Deleted shift ${req.params.id}`, req.ip);
        return res.status(200).json({ message: 'Shift deleted.' });
      } catch (err) {
        return sendError(res, err, 'Failed to delete shift.');
      }
    }
  );

  // ==================== AVAILABILITY ====================
  const mapAvail = (row) => ({
    id: row.id,
    userId: row.user_id,
    weekStart: isoDate(row.week_start),
    availableDates: Array.isArray(row.available_dates) ? row.available_dates.map(isoDate) : [],
    notes: row.notes || '',
    adminUnlocked: Boolean(row.admin_unlocked),
    updatedAt: row.updated_at || new Date().toISOString(),
  });

  router.get('/availability', authenticateToken, async (req, res) => {
    try {
      const rows = await db.all(
        'SELECT * FROM availability_plans WHERE user_id = $1 ORDER BY week_start DESC',
        [currentUserId(req)]
      );
      return res.status(200).json({ plans: rows.map(mapAvail) });
    } catch (err) {
      return sendError(res, err, 'Failed to load availability plans.');
    }
  });

  router.put('/availability', authenticateToken, async (req, res) => {
    const data = parseOr400(availabilityPlanSchema, req.body, res);
    if (!data) return;
    try {
      const id = crypto.randomUUID();
      const row = await db.get(
        `INSERT INTO availability_plans (id, user_id, week_start, available_dates, notes, updated_at)
         VALUES ($1, $2, $3, $4, $5, NOW())
         ON CONFLICT (user_id, week_start) DO UPDATE SET
           available_dates = EXCLUDED.available_dates,
           notes = EXCLUDED.notes,
           updated_at = NOW()
         RETURNING *`,
        [id, currentUserId(req), data.weekStart, data.availableDates, data.notes]
      );
      return res.status(200).json({ plan: mapAvail(row || { id, user_id: currentUserId(req), week_start: data.weekStart, available_dates: data.availableDates, notes: data.notes }) });
    } catch (err) {
      return sendError(res, err, 'Failed to save availability plan.');
    }
  });

  router.get('/admin/availability', authenticateToken, requireRole(['admin']), async (req, res) => {
    try {
      const weekStart = typeof req.query.weekStart === 'string' ? req.query.weekStart : null;
      const rows = weekStart
        ? await db.all('SELECT * FROM availability_plans WHERE week_start = $1 ORDER BY updated_at DESC', [weekStart])
        : await db.all('SELECT * FROM availability_plans ORDER BY week_start DESC, updated_at DESC');
      return res.status(200).json({ plans: rows.map(mapAvail) });
    } catch (err) {
      return sendError(res, err, 'Failed to load team availability.');
    }
  });

  router.patch(
    '/admin/availability/:userId',
    authenticateToken,
    requireRole(['admin']),
    requireUuidParam('userId'),
    async (req, res) => {
      const data = parseOr400(availabilityPlanSchema, req.body, res);
      if (!data) return;
      try {
        const id = crypto.randomUUID();
        const row = await db.get(
          `INSERT INTO availability_plans (id, user_id, week_start, available_dates, notes, admin_unlocked, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, NOW())
           ON CONFLICT (user_id, week_start) DO UPDATE SET
             available_dates = EXCLUDED.available_dates,
             notes = EXCLUDED.notes,
             admin_unlocked = COALESCE($6, availability_plans.admin_unlocked),
             updated_at = NOW()
           RETURNING *`,
          [id, req.params.userId, data.weekStart, data.availableDates, data.notes, Boolean(data.adminUnlocked)]
        );
        await logAuditEntry(
          db,
          currentUserId(req),
          'AVAILABILITY_OVERRIDE',
          `Admin updated availability for ${req.params.userId} (week ${data.weekStart})`,
          req.ip
        );
        return res.status(200).json({ plan: mapAvail(row || { id, user_id: req.params.userId, week_start: data.weekStart, available_dates: data.availableDates, notes: data.notes, admin_unlocked: Boolean(data.adminUnlocked) }) });
      } catch (err) {
        return sendError(res, err, 'Failed to override availability.');
      }
    }
  );

  // ==================== HOURS (TIME ENTRIES) ====================
  const mapHours = (row) => ({
    id: row.id,
    company: row.company || undefined,
    companyName: row.company_name || '',
    userId: row.user_id,
    staffName: row.staff_name || `${row.first_name || ''} ${row.last_name || ''}`.trim() || row.username || '',
    department: row.department || 'Service',
    date: isoDate(row.work_date),
    startTime: row.start_time,
    breakMinutes: Number(row.break_minutes || 0),
    endTime: row.end_time,
    location: row.location || '',
    notes: row.notes || '',
    status: row.status || (row.sent_to_company ? 'submitted' : 'draft'),
    sentToCompany: Boolean(row.sent_to_company),
    sentAt: row.sent_at || undefined,
    approvedAt: row.approved_at || undefined,
  });

  router.get('/hours', authenticateToken, async (req, res) => {
    try {
      const rows = await db.all(
        `SELECT t.*, u.first_name, u.last_name, u.username
         FROM time_entries t
         LEFT JOIN users u ON u.id = t.user_id
         WHERE t.user_id = $1
         ORDER BY t.work_date DESC, t.created_at DESC`,
        [currentUserId(req)]
      );
      return res.status(200).json({ hours: rows.map(mapHours) });
    } catch (err) {
      return sendError(res, err, 'Failed to load hours.');
    }
  });

  router.post('/hours', authenticateToken, async (req, res) => {
    const data = parseOr400(timeEntrySchema, req.body, res);
    if (!data) return;
    try {
      const id = crypto.randomUUID();
      const row = await db.get(
        `INSERT INTO time_entries (id, user_id, company, company_name, department, work_date, start_time, end_time, break_minutes, location, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         RETURNING *`,
        [
          id,
          currentUserId(req),
          data.company || null,
          data.companyName || '',
          data.department,
          data.date,
          data.startTime,
          data.endTime,
          data.breakMinutes,
          data.location || '',
          data.notes || '',
        ]
      );
      return res.status(201).json({ entry: mapHours(row || { id, user_id: currentUserId(req), work_date: data.date, ...data }) });
    } catch (err) {
      return sendError(res, err, 'Failed to log hours.');
    }
  });

  router.post('/hours/send', authenticateToken, async (req, res) => {
    try {
      const uid = currentUserId(req);
      await db.run(
        `UPDATE time_entries
         SET sent_to_company = TRUE, status = CASE WHEN status = 'draft' THEN 'submitted' ELSE status END, sent_at = NOW(), updated_at = NOW()
         WHERE user_id = $1 AND sent_to_company = FALSE`,
        [uid]
      );
      return res.status(200).json({ message: 'Hours submitted to company.' });
    } catch (err) {
      return sendError(res, err, 'Failed to send hours.');
    }
  });

  router.get('/admin/hours', authenticateToken, requireRole(['admin']), async (_req, res) => {
    try {
      const rows = await db.all(
        `SELECT t.*, u.first_name, u.last_name, u.username
         FROM time_entries t
         LEFT JOIN users u ON u.id = t.user_id
         ORDER BY t.work_date DESC, t.created_at DESC`
      );
      return res.status(200).json({ hours: rows.map(mapHours) });
    } catch (err) {
      return sendError(res, err, 'Failed to load all hours.');
    }
  });

  router.patch(
    '/admin/hours/:id',
    authenticateToken,
    requireRole(['admin']),
    requireUuidParam('id'),
    async (req, res) => {
      const data = parseOr400(adminUpdateTimeEntrySchema, req.body, res);
      if (!data) return;
      try {
        const existing = await db.get('SELECT * FROM time_entries WHERE id = $1', [req.params.id]);
        if (!existing) return res.status(404).json({ error: 'Time entry not found.' });

        const approving = data.status === 'approved';
        const updated = await db.get(
          `UPDATE time_entries SET
             company = COALESCE($1, company),
             company_name = COALESCE($2, company_name),
             department = COALESCE($3, department),
             work_date = COALESCE($4, work_date),
             start_time = COALESCE($5, start_time),
             end_time = COALESCE($6, end_time),
             break_minutes = COALESCE($7, break_minutes),
             location = COALESCE($8, location),
             notes = COALESCE($9, notes),
             status = COALESCE($10, status),
             sent_to_company = COALESCE($11, sent_to_company),
             approved_by = CASE WHEN $12 THEN $13 ELSE approved_by END,
             approved_at = CASE WHEN $12 THEN NOW() ELSE approved_at END,
             updated_at = NOW()
           WHERE id = $14
           RETURNING *`,
          [
            data.company ?? null,
            data.companyName ?? null,
            data.department ?? null,
            data.date ?? null,
            data.startTime ?? null,
            data.endTime ?? null,
            data.breakMinutes ?? null,
            data.location ?? null,
            data.notes ?? null,
            data.status ?? null,
            data.sentToCompany ?? null,
            approving,
            currentUserId(req),
            req.params.id,
          ]
        );

        await logAuditEntry(
          db,
          currentUserId(req),
          approving ? 'HOURS_APPROVED' : 'HOURS_EDITED',
          `Updated time entry ${req.params.id} (status=${data.status || existing.status})`,
          req.ip
        );
        return res.status(200).json({ entry: mapHours(updated || existing) });
      } catch (err) {
        return sendError(res, err, 'Failed to update time entry.');
      }
    }
  );

  router.post('/admin/hours/send-email', authenticateToken, requireRole(['admin']), async (req, res) => {
    try {
      const settingsRow = await db.get('SELECT * FROM company_settings WHERE id = 1');
      const to = settingsRow?.hours_report_email || 'personal@m-m.co.at';
      const rows = await db.all(
        `SELECT t.*, u.first_name, u.last_name, u.username
         FROM time_entries t
         LEFT JOIN users u ON u.id = t.user_id
         ORDER BY t.work_date DESC`
      );
      const totalMins = rows.reduce(
        (sum, r) => sum + calculateNetMinutes(r.start_time, r.end_time, Number(r.break_minutes || 0)),
        0
      );
      await sendCompanyEmail({
        to,
        subject: `M&M Connect Stundenbericht (${rows.length} Einträge · ${minutesToDecimalHours(totalMins)} h)`,
        text: `Gesamtsumme: ${minutesToDecimalHours(totalMins)} Stunden aus ${rows.length} Einträgen.`,
      });
      await logAuditEntry(db, currentUserId(req), 'HOURS_EMAIL_SENT', `Sent hours report to ${to}`, req.ip);
      return res.status(200).json({ message: `Hours report sent to ${to}`, to, entriesCount: rows.length });
    } catch (err) {
      return sendError(res, err, 'Failed to dispatch hours report email.');
    }
  });

  // ==================== VACATIONS ====================
  const mapVac = (row) => ({
    id: row.id,
    userId: row.user_id,
    staffName: row.staff_name || `${row.first_name || ''} ${row.last_name || ''}`.trim() || row.username || '',
    startDate: isoDate(row.start_date),
    endDate: isoDate(row.end_date),
    days: Number(row.days || 1),
    reason: row.reason || '',
    status: row.status || 'pending',
    decisionNote: row.decision_note || '',
    createdAt: row.created_at || new Date().toISOString(),
  });

  router.get('/vacations', authenticateToken, async (req, res) => {
    try {
      const rows = await db.all(
        `SELECT v.*, u.first_name, u.last_name, u.username
         FROM vacation_requests v
         LEFT JOIN users u ON u.id = v.user_id
         WHERE v.user_id = $1
         ORDER BY v.created_at DESC`,
        [currentUserId(req)]
      );
      return res.status(200).json({ vacations: rows.map(mapVac) });
    } catch (err) {
      return sendError(res, err, 'Failed to load vacation requests.');
    }
  });

  router.post('/vacations', authenticateToken, async (req, res) => {
    const data = parseOr400(vacationRequestSchema, req.body, res);
    if (!data) return;
    try {
      const id = crypto.randomUUID();
      const row = await db.get(
        `INSERT INTO vacation_requests (id, user_id, start_date, end_date, days, reason)
         VALUES ($1,$2,$3,$4,$5,$6)
         RETURNING *`,
        [id, currentUserId(req), data.startDate, data.endDate, data.days, data.reason]
      );
      return res.status(201).json({ vacation: mapVac(row || { id, user_id: currentUserId(req), start_date: data.startDate, end_date: data.endDate, ...data }) });
    } catch (err) {
      return sendError(res, err, 'Failed to submit vacation request.');
    }
  });

  router.get('/admin/vacations', authenticateToken, requireRole(['admin']), async (_req, res) => {
    try {
      const rows = await db.all(
        `SELECT v.*, u.first_name, u.last_name, u.username
         FROM vacation_requests v
         LEFT JOIN users u ON u.id = v.user_id
         ORDER BY v.created_at DESC`
      );
      return res.status(200).json({ vacations: rows.map(mapVac) });
    } catch (err) {
      return sendError(res, err, 'Failed to load vacation requests.');
    }
  });

  router.patch(
    '/admin/vacations/:id',
    authenticateToken,
    requireRole(['admin']),
    requireUuidParam('id'),
    async (req, res) => {
      const data = parseOr400(vacationDecisionSchema, req.body, res);
      if (!data) return;
      try {
        const updated = await db.get(
          `UPDATE vacation_requests
           SET status = $1, decision_note = $2, decided_by = $3, decided_at = NOW()
           WHERE id = $4
           RETURNING *`,
          [data.status, data.decisionNote || '', currentUserId(req), req.params.id]
        );
        if (!updated) return res.status(404).json({ error: 'Vacation request not found.' });
        await logAuditEntry(
          db,
          currentUserId(req),
          data.status === 'approved' ? 'VACATION_APPROVED' : 'VACATION_REJECTED',
          `Vacation ${req.params.id} -> ${data.status}`,
          req.ip
        );
        return res.status(200).json({ vacation: mapVac(updated) });
      } catch (err) {
        return sendError(res, err, 'Failed to decide vacation request.');
      }
    }
  );

  // ==================== STAFF NOTICES ====================
  router.get('/notices', authenticateToken, async (req, res) => {
    try {
      const uid = currentUserId(req);
      const admin = isAdmin(req);
      const userRow = admin ? null : await db.get('SELECT departments FROM users WHERE id = $1', [uid]);
      const userDepts = Array.isArray(userRow?.departments) ? userRow.departments : [];

      const rows = await db.all('SELECT * FROM company_notices ORDER BY created_at DESC');
      const acks = await db.all('SELECT notice_id, user_id FROM notice_acknowledgements');
      const ackMap = new Map();
      for (const a of acks) {
        const list = ackMap.get(a.notice_id) || [];
        list.push(a.user_id);
        ackMap.set(a.notice_id, list);
      }

      const mapped = rows
        .map((n) => ({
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
        }))
        .filter((n) => {
          if (admin) return true;
          if (n.targetScope === 'staff') {
            return n.targetUserIds.length === 0 || n.targetUserIds.includes(uid);
          }
          if (n.targetScope === 'department') {
            return n.targetDepartments.length === 0 || userDepts.some((d) => n.targetDepartments.includes(d));
          }
          return true;
        });

      return res.status(200).json({ notices: mapped });
    } catch (err) {
      return sendError(res, err, 'Failed to load notices.');
    }
  });

  router.post('/notices/:id/ack', authenticateToken, requireUuidParam('id'), async (req, res) => {
    try {
      await db.run(
        `INSERT INTO notice_acknowledgements (notice_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [req.params.id, currentUserId(req)]
      );
      return res.status(200).json({ acknowledged: true });
    } catch (err) {
      return sendError(res, err, 'Failed to acknowledge notice.');
    }
  });

  // ==================== WORKER -> ADMIN NOTES / MESSAGES ====================
  const mapWorkerMsg = (row) => ({
    id: row.id,
    userId: row.user_id,
    staffName: row.staff_name || `${row.first_name || ''} ${row.last_name || ''}`.trim() || row.username || '',
    username: row.username || '',
    category: row.category || 'note',
    subject: row.subject || '',
    body: row.body,
    readByAdmin: Boolean(row.read_by_admin),
    readAt: row.read_at || undefined,
    createdAt: row.created_at || new Date().toISOString(),
  });

  router.get('/worker-messages', authenticateToken, async (req, res) => {
    try {
      const uid = currentUserId(req);
      const admin = isAdmin(req);
      const rows = admin
        ? await db.all(
            `SELECT m.*, u.first_name, u.last_name, u.username
             FROM worker_messages m
             LEFT JOIN users u ON u.id = m.user_id
             ORDER BY m.created_at DESC
             LIMIT 150`
          )
        : await db.all(
            `SELECT m.*, u.first_name, u.last_name, u.username
             FROM worker_messages m
             LEFT JOIN users u ON u.id = m.user_id
             WHERE m.user_id = $1
             ORDER BY m.created_at DESC
             LIMIT 100`,
            [uid]
          );
      return res.status(200).json({ messages: rows.map(mapWorkerMsg) });
    } catch (err) {
      return sendError(res, err, 'Failed to load worker messages.');
    }
  });

  router.post('/worker-messages', authenticateToken, async (req, res) => {
    const data = parseOr400(workerMessageSchema, req.body, res);
    if (!data) return;
    try {
      const id = crypto.randomUUID();
      const uid = currentUserId(req);
      const created = await db.get(
        `INSERT INTO worker_messages (id, user_id, category, subject, body)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [id, uid, data.category, data.subject, data.body]
      );
      await logAuditEntry(db, uid, 'WORKER_NOTE_SENT', `Worker sent note (${data.category})`, req.ip);
      return res.status(201).json({
        message: mapWorkerMsg(created || { id, user_id: uid, ...data, read_by_admin: false }),
      });
    } catch (err) {
      return sendError(res, err, 'Failed to send note to administration.');
    }
  });

  router.patch(
    '/admin/worker-messages/:id/read',
    authenticateToken,
    requireRole(['admin']),
    requireUuidParam('id'),
    async (req, res) => {
      try {
        const updated = await db.get(
          `UPDATE worker_messages SET read_by_admin = TRUE, read_at = NOW() WHERE id = $1 RETURNING *`,
          [req.params.id]
        );
        if (!updated) return res.status(404).json({ error: 'Worker message not found.' });
        return res.status(200).json({ message: mapWorkerMsg(updated) });
      } catch (err) {
        return sendError(res, err, 'Failed to mark worker note as read.');
      }
    }
  );

  router.delete(
    '/admin/worker-messages/:id',
    authenticateToken,
    requireRole(['admin']),
    requireUuidParam('id'),
    async (req, res) => {
      try {
        const del = await db.run('DELETE FROM worker_messages WHERE id = $1', [req.params.id]);
        if (!del.changes) return res.status(404).json({ error: 'Worker message not found.' });
        return res.status(200).json({ deleted: true });
      } catch (err) {
        return sendError(res, err, 'Failed to delete worker message.');
      }
    }
  );

  return router;
};
