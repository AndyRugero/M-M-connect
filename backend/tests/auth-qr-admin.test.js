process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-mm-connect-secret-key';
process.env.ADMIN_EMAIL = 'test.admin@m-m-co.at';
process.env.ADMIN_PASSWORD = 'test-only-admin-pass-999';
process.env.ADMIN_FIRST_NAME = 'Andy';
process.env.ADMIN_LAST_NAME = 'Rugero';

const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { generate } = require('otplib');
const { createApp } = require('../server');

/**
 * Lightweight in-memory mock DB for fast, zero-Docker backend unit tests
 * covering Auth, persistent JWT, numeric PINs, Admin-only registration lock,
 * 2FA QR, Staff Badge QR, Admin RBAC, Settings, Shifts, and Notices.
 */
function createMockDb() {
  const users = new Map();
  const auditLogs = [];
  const notices = [];
  const shifts = new Map();
  const shiftAssignments = [];
  let settings = {
    id: 1,
    company_name: 'M&M Connect',
    hours_report_email: 'personal@m-m.co.at',
    logo_url: '/brand/MM_Connect_Logo_weiss.svg',
    departments: ['Abwasch', 'Service', 'Küchenhilfe', 'Koch', 'Logistik', 'Büro', 'Garderobe'],
    dress_code_templates: ['Schwarze Stoffhose, weißes Hemd/Bluse, schwarze Schuhe'],
    auto_send_monthly_hours: true,
    allow_self_registration: false,
    availability_cutoff_day: 4,
    availability_cutoff_time: '14:30',
  };

  return {
    users,
    auditLogs,
    notices,
    shifts,
    async get(sql, params = []) {
      const q = sql.trim().toLowerCase();
      if (q.startsWith('select 1')) return { ok: 1 };

      if (q.includes('from users where lower(email) = $1 or lower(username) = $2')) {
        const [email, username] = params;
        for (const u of users.values()) {
          if (u.email.toLowerCase() === email || u.username.toLowerCase() === username) return u;
        }
        return null;
      }

      if (q.includes('from users where lower(email) = $1 or lower(username) = $1')) {
        const [lookup] = params;
        for (const u of users.values()) {
          if (u.email.toLowerCase() === lookup || u.username.toLowerCase() === lookup) return u;
        }
        return null;
      }

      if (q.includes('from users where lower(email) = $1')) {
        const [email] = params;
        for (const u of users.values()) {
          if (u.email.toLowerCase() === email) return u;
        }
        return null;
      }

      if (q.includes('from users where id = $1')) {
        return users.get(params[0]) || null;
      }

      if (q.startsWith('insert into users')) {
        const [id, email, username, first_name, last_name, phone, password_hash, role, departments, preferred_language] = params;
        const row = {
          id,
          email,
          username,
          first_name,
          last_name,
          phone,
          password_hash,
          role,
          departments,
          preferred_language,
          is_active: true,
          two_factor_secret: null,
          two_factor_enabled: false,
          qr_token_version: 1,
          created_at: new Date().toISOString(),
        };
        users.set(id, row);
        return row;
      }

      if (q.includes('update users set qr_token_version')) {
        const u = users.get(params[0]);
        if (!u) return null;
        u.qr_token_version = (u.qr_token_version || 1) + 1;
        return u;
      }

      if (q.startsWith('update users set')) {
        const id = params[params.length - 1];
        const u = users.get(id);
        if (!u) return null;
        const [firstName, lastName, phone, role, departments, preferredLanguage, isActive, username] = params;
        if (firstName !== null) u.first_name = firstName;
        if (lastName !== null) u.last_name = lastName;
        if (phone !== null) u.phone = phone;
        if (role !== null) u.role = role;
        if (departments !== null) u.departments = departments;
        if (preferredLanguage !== null) u.preferred_language = preferredLanguage;
        if (isActive !== null) u.is_active = isActive;
        if (username !== null && username !== undefined) u.username = username;
        return u;
      }

      if (q.includes('from company_settings')) {
        return settings;
      }

      if (q.startsWith('insert into company_notices')) {
        const [id, company, title, body, type, mandatory_popup, created_by] = params;
        const row = { id, company, title, body, type, mandatory_popup, created_by, created_at: new Date().toISOString() };
        notices.unshift(row);
        return row;
      }

      if (q.startsWith('insert into shifts')) {
        const [
          id,
          company,
          shift_date,
          start_time,
          end_time_approx,
          client,
          location,
          maps_url,
          contact_person,
          contact_phone,
          contact_email,
          dress_code,
          department,
          special_task,
          warning_note,
          notes,
          created_by,
        ] = params;
        const row = {
          id,
          company,
          shift_date,
          start_time,
          end_time_approx,
          client,
          location,
          maps_url,
          contact_person,
          contact_phone,
          contact_email,
          dress_code,
          department,
          special_task,
          warning_note,
          notes,
          created_by,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        shifts.set(id, row);
        return row;
      }

      return null;
    },

    async all(sql) {
      const q = sql.trim().toLowerCase();
      if (q.includes('from users')) return Array.from(users.values());
      if (q.includes('from audit_logs')) return auditLogs;
      if (q.includes('from company_notices')) return notices;
      if (q.includes('from shifts')) return Array.from(shifts.values());
      if (q.includes('from shift_assignments')) return shiftAssignments;
      return [];
    },

    async run(sql, params = []) {
      const q = sql.trim().toLowerCase();
      if (q.startsWith('insert into audit_logs')) {
        auditLogs.unshift({
          id: params[0],
          user_id: params[1],
          action: params[2],
          details: params[3],
          ip_address: params[4],
          timestamp: params[5],
        });
        return { changes: 1, rows: [] };
      }
      if (q.includes('update users set password_hash = $1')) {
        const u = users.get(params[1]);
        if (u) u.password_hash = params[0];
        return { changes: u ? 1 : 0, rows: [] };
      }
      if (q.includes('update users set two_factor_secret = $1 where id = $2')) {
        const u = users.get(params[1]);
        if (u) u.two_factor_secret = params[0];
        return { changes: u ? 1 : 0, rows: [] };
      }
      if (q.includes('update users set two_factor_enabled = true')) {
        const u = users.get(params[0]);
        if (u) u.two_factor_enabled = true;
        return { changes: u ? 1 : 0, rows: [] };
      }
      if (q.includes('update users set two_factor_enabled = false')) {
        const u = users.get(params[0]);
        if (u) {
          u.two_factor_enabled = false;
          u.two_factor_secret = null;
        }
        return { changes: u ? 1 : 0, rows: [] };
      }
      if (q.includes('update users set preferred_language')) {
        const u = users.get(params[1]);
        if (u) u.preferred_language = params[0];
        return { changes: u ? 1 : 0, rows: [] };
      }
      if (q.startsWith('delete from users where id = $1')) {
        const deleted = users.delete(params[0]);
        return { changes: deleted ? 1 : 0, rows: [] };
      }
      if (q.startsWith('insert into shift_assignments')) {
        shiftAssignments.push({ shift_id: params[0], user_id: params[1] });
        return { changes: 1, rows: [] };
      }
      if (q.startsWith('insert into company_notices')) {
        notices.unshift({
          id: params[0],
          company: params[1],
          title: params[2],
          body: params[3],
          type: 'shift_change',
          mandatory_popup: true,
          created_by: params[4],
          created_at: new Date().toISOString(),
        });
        return { changes: 1, rows: [] };
      }
      if (q.startsWith('insert into company_settings')) {
        settings = {
          id: 1,
          company_name: params[0],
          hours_report_email: params[1],
          logo_url: params[2],
          departments: params[3],
          dress_code_templates: params[4],
          auto_send_monthly_hours: params[5],
          allow_self_registration: params[6],
          availability_cutoff_day: params[7],
          availability_cutoff_time: params[8],
        };
        return { changes: 1, rows: [settings] };
      }
      return { changes: 0, rows: [] };
    },
  };
}

describe('M&M Connect Backend API (Admin-Only Lock, Short Username + Numeric PIN, QR & Operations)', () => {
  let db;
  let app;

  beforeEach(() => {
    db = createMockDb();
    app = createApp(db);
  });

  it('GET /api/health and /api/settings/public work without auth', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'UP');

    const pub = await request(app).get('/api/settings/public');
    assert.equal(pub.status, 200);
    assert.equal(pub.body.allowSelfRegistration, false);
    assert.equal(pub.body.availabilityCutoffTime, '14:30');
  });

  it('enforces Admin-only account creation, short username + numeric PIN login, and Administration portal guard', async () => {
    // 1. Bootstrap permanent admin with short username & numeric PIN
    const adminReg = await request(app).post('/api/auth/register').send({
      email: 'andruge70@gmail.com',
      username: 'andy',
      password: '123456',
      firstName: 'Andy',
      lastName: 'Rugero',
    });
    assert.equal(adminReg.status, 201);
    assert.equal(adminReg.body.user.role, 'admin');
    const adminToken = adminReg.body.token;

    // 2. Public self-registration must be blocked while allow_self_registration = false
    const blockedSelfReg = await request(app).post('/api/auth/register').send({
      username: 'randomuser',
      password: '654321',
      firstName: 'Max',
      lastName: 'Muster',
    });
    assert.equal(blockedSelfReg.status, 403);

    // 3. Admin creates a new employee with short username and auto-generated numeric PIN
    const created = await request(app)
      .post('/api/admin/staff')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        username: 'lukas',
        firstName: 'Lukas',
        lastName: 'Steindl',
        departments: ['Service', 'Koch'],
      });
    assert.equal(created.status, 201);
    assert.equal(created.body.staff.username, 'lukas');
    assert.match(created.body.temporaryPassword, /^\d{6}$/);

    // 4. Employee logs in with short username + numeric PIN on Staff portal
    const staffLogin = await request(app).post('/api/auth/login').send({
      email: 'lukas',
      password: created.body.temporaryPassword,
      portal: 'staff',
    });
    assert.equal(staffLogin.status, 200);
    assert.ok(staffLogin.body.token);

    // 5. Employee MUST be blocked from Administration portal and /api/admin/staff
    const adminPortalBlocked = await request(app).post('/api/auth/login').send({
      email: 'lukas',
      password: created.body.temporaryPassword,
      portal: 'admin',
    });
    assert.equal(adminPortalBlocked.status, 403);

    const forbidden = await request(app)
      .get('/api/admin/staff')
      .set('Authorization', `Bearer ${staffLogin.body.token}`);
    assert.equal(forbidden.status, 403);

    // 6. Admin resets employee PIN to a new 6-digit number
    const resetPin = await request(app)
      .post(`/api/admin/staff/${created.body.staff.id}/reset-password`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    assert.equal(resetPin.status, 200);
    assert.match(resetPin.body.temporaryPassword, /^\d{6}$/);
  });

  it('allows Admin to create shifts and automatically notifies team', async () => {
    const adminReg = await request(app).post('/api/auth/register').send({
      email: 'andruge70@gmail.com',
      username: 'andy',
      password: '123456',
      firstName: 'Andy',
      lastName: 'Rugero',
    });
    const adminToken = adminReg.body.token;

    const shiftRes = await request(app)
      .post('/api/admin/shifts')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        company: 'catering',
        date: '2027-01-15',
        startTime: '15:00',
        endTimeApprox: '23:00',
        client: 'DON Catering',
        location: 'Marktstraße 5, 2331 Vösendorf',
        department: 'Service',
        assignedStaffIds: [adminReg.body.user.id],
        notifyTeam: true,
      });
    assert.equal(shiftRes.status, 201);
    assert.equal(shiftRes.body.shift.client, 'DON Catering');
    assert.equal(db.notices.length, 1);
  });

  it('generates and verifies 2FA TOTP QR code and Staff JWT QR badge with rotation', async () => {
    const adminReg = await request(app).post('/api/auth/register').send({
      email: 'leitung@mm-catering.at',
      username: 'andy',
      password: '123456',
      firstName: 'Andy',
      lastName: 'Rugero',
    });
    const adminToken = adminReg.body.token;

    const setup2fa = await request(app)
      .post('/api/2fa/setup')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(setup2fa.status, 200);
    assert.ok(setup2fa.body.qrCodeUrl.startsWith('data:image/png;base64,'));

    const code = await generate({ secret: setup2fa.body.secret });
    const verify2fa = await request(app)
      .post('/api/2fa/verify')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ code });
    assert.equal(verify2fa.status, 200);

    const badge = await request(app)
      .get('/api/qr/badge')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(badge.status, 200);

    const scanOk = await request(app)
      .post('/api/qr/verify')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ token: badge.body.token });
    assert.equal(scanOk.status, 200);
    assert.equal(scanOk.body.valid, true);

    const rotated = await request(app)
      .post('/api/qr/rotate')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(rotated.status, 200);

    const scanRevoked = await request(app)
      .post('/api/qr/verify')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ token: badge.body.token });
    assert.equal(scanRevoked.status, 403);
    assert.equal(scanRevoked.body.valid, false);
  });

  it('requires exact backend admin email + password at /api/auth/admin/login and blocks self-registration', async () => {
    // Public registration must block configured admin email
    const regBlocked = await request(app).post('/api/auth/register').send({
      email: 'test.admin@m-m-co.at',
      username: 'fakeadmin',
      password: '123456',
      firstName: 'Fake',
      lastName: 'Admin',
    });
    assert.equal(regBlocked.status, 403);

    // Wrong password rejected with 401
    const wrongPass = await request(app).post('/api/auth/admin/login').send({
      email: 'test.admin@m-m-co.at',
      password: 'wrongpassword',
    });
    assert.equal(wrongPass.status, 401);

    // Wrong email rejected with 401
    const wrongEmail = await request(app).post('/api/auth/admin/login').send({
      email: 'someone@m-m-co.at',
      password: 'test-only-admin-pass-999',
    });
    assert.equal(wrongEmail.status, 401);

    // Exact configured credentials succeed and issue valid admin JWT
    const okLogin = await request(app).post('/api/auth/admin/login').send({
      email: 'test.admin@m-m-co.at',
      password: 'test-only-admin-pass-999',
    });
    assert.equal(okLogin.status, 200);
    assert.ok(okLogin.body.token);
    assert.equal(okLogin.body.user.role, 'admin');
    assert.equal(okLogin.body.user.email, 'test.admin@m-m-co.at');

    const staffList = await request(app)
      .get('/api/admin/staff')
      .set('Authorization', `Bearer ${okLogin.body.token}`);
    assert.equal(staffList.status, 200);
  });

  it('verifies fixed backend admin credentials even when PostgreSQL is offline', async () => {
    const offlineDb = {
      async get() {
        throw new Error('Database not connected');
      },
      async all() {
        throw new Error('Database not connected');
      },
      async run() {
        throw new Error('Database not connected');
      },
    };
    const offlineApp = createApp(offlineDb);

    const bad = await request(offlineApp).post('/api/auth/admin/login').send({
      email: 'test.admin@m-m-co.at',
      password: 'not-the-password',
    });
    assert.equal(bad.status, 401);

    const ok = await request(offlineApp).post('/api/auth/admin/login').send({
      email: 'test.admin@m-m-co.at',
      password: 'test-only-admin-pass-999',
    });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.user.role, 'admin');
    assert.equal(ok.body.user.email, 'test.admin@m-m-co.at');

    const me = await request(offlineApp)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${ok.body.token}`);
    assert.equal(me.status, 200);
    assert.equal(me.body.user.role, 'admin');
    assert.equal(me.body.user.email, 'test.admin@m-m-co.at');
  });
});
