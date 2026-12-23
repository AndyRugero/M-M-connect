process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-mm-connect-secret-key';

const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { generate } = require('otplib');
const { createApp } = require('../server');

/**
 * Lightweight in-memory mock DB for fast, zero-Docker backend unit tests
 * covering Auth, JWT, 2FA QR, Staff Badge QR, Admin RBAC, Settings, and Notices.
 */
function createMockDb() {
  const users = new Map();
  const auditLogs = [];
  const notices = [];
  let settings = {
    id: 1,
    company_name: 'M&M Connect',
    hours_report_email: 'stunden@m-m.co.at',
    logo_url: '/brand/MM_Connect_Logo_weiss.svg',
    departments: ['Abwasch', 'Service', 'Küchenhilfe', 'Koch', 'Logistik', 'Büro', 'Hostess', 'Garderobe'],
    dress_code_templates: ['Schwarze Stoffhose, weißes Hemd/Bluse, schwarze Schuhe'],
    auto_send_monthly_hours: true,
  };

  return {
    users,
    auditLogs,
    notices,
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
        const [firstName, lastName, phone, role, departments, preferredLanguage, isActive] = params;
        if (firstName !== null) u.first_name = firstName;
        if (lastName !== null) u.last_name = lastName;
        if (phone !== null) u.phone = phone;
        if (role !== null) u.role = role;
        if (departments !== null) u.departments = departments;
        if (preferredLanguage !== null) u.preferred_language = preferredLanguage;
        if (isActive !== null) u.is_active = isActive;
        return u;
      }

      if (q.includes('from company_settings')) {
        return settings;
      }

      if (q.startsWith('insert into company_notices')) {
        const [id, title, body, type, mandatory_popup, created_by] = params;
        const row = { id, title, body, type, mandatory_popup, created_by, created_at: new Date().toISOString() };
        notices.unshift(row);
        return row;
      }

      return null;
    },

    async all(sql) {
      const q = sql.trim().toLowerCase();
      if (q.includes('from users')) return Array.from(users.values());
      if (q.includes('from audit_logs')) return auditLogs;
      return [];
    },

    async run(sql, params = []) {
      const q = sql.trim().toLowerCase();
      if (q.startsWith('insert into audit_logs')) {
        auditLogs.unshift({ id: params[0], user_id: params[1], action: params[2], details: params[3], ip_address: params[4], timestamp: params[5] });
        return { changes: 1, rows: [] };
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
      if (q.startsWith('insert into company_settings')) {
        settings = {
          id: 1,
          company_name: params[0],
          hours_report_email: params[1],
          logo_url: params[2],
          departments: params[3],
          dress_code_templates: params[4],
          auto_send_monthly_hours: params[5],
        };
        return { changes: 1, rows: [settings] };
      }
      return { changes: 0, rows: [] };
    },
  };
}

describe('M&M Connect Backend API (Auth, JWT, 2FA QR, Staff QR & Admin RBAC)', () => {
  let db;
  let app;

  beforeEach(() => {
    db = createMockDb();
    app = createApp(db);
  });

  it('GET /api/health returns UP', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'UP');
    assert.equal(res.body.service, 'mm-connect-api');
  });

  it('registers, logs in with JWT, and fetches /api/auth/me', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      email: 'anna@mm-catering.at',
      username: 'anna.huber',
      password: 'password123',
      firstName: 'Anna',
      lastName: 'Huber',
      departments: ['Service', 'Hostess'],
    });
    assert.equal(reg.status, 201);
    assert.ok(reg.body.token);
    assert.equal(reg.body.user.role, 'staff');

    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${reg.body.token}`);
    assert.equal(me.status, 200);
    assert.equal(me.body.user.email, 'anna@mm-catering.at');

    const login = await request(app).post('/api/auth/login').send({
      email: 'anna@mm-catering.at',
      password: 'password123',
    });
    assert.equal(login.status, 200);
    assert.ok(login.body.token);
  });

  it('enforces admin RBAC and allows permanent admin to manage staff & settings', async () => {
    const staffReg = await request(app).post('/api/auth/register').send({
      email: 'staff@mm-catering.at',
      username: 'staff1',
      password: 'password123',
      firstName: 'Max',
      lastName: 'Muster',
    });

    // Staff must be blocked from /api/admin/staff
    const forbidden = await request(app)
      .get('/api/admin/staff')
      .set('Authorization', `Bearer ${staffReg.body.token}`);
    assert.equal(forbidden.status, 403);

    // Permanent admin email receives admin role automatically
    const adminReg = await request(app).post('/api/auth/register').send({
      email: 'andruge70@gmail.com',
      username: 'andy.admin',
      password: 'password123',
      firstName: 'Andy',
      lastName: 'Rugero',
    });
    assert.equal(adminReg.body.user.role, 'admin');

    const list = await request(app)
      .get('/api/admin/staff')
      .set('Authorization', `Bearer ${adminReg.body.token}`);
    assert.equal(list.status, 200);
    assert.equal(list.body.staff.length, 2);

    // Admin creates a new catering employee with random password
    const created = await request(app)
      .post('/api/admin/staff')
      .set('Authorization', `Bearer ${adminReg.body.token}`)
      .send({
        email: 'koch@mm-catering.at',
        firstName: 'Lukas',
        lastName: 'Berger',
        departments: ['Koch', 'Küchenhilfe'],
      });
    assert.equal(created.status, 201);
    assert.ok(created.body.temporaryPassword.length >= 10);
  });

  it('generates and verifies 2FA TOTP QR code and Staff JWT QR badge with rotation', async () => {
    const adminReg = await request(app).post('/api/auth/register').send({
      email: 'leitung@mm-catering.at',
      username: 'leitung',
      password: 'password123',
      firstName: 'Miriam',
      lastName: 'Maier',
    });
    const adminToken = adminReg.body.token;

    // 1. 2FA QR Setup + Verify
    const setup2fa = await request(app)
      .post('/api/2fa/setup')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(setup2fa.status, 200);
    assert.ok(setup2fa.body.qrCodeUrl.startsWith('data:image/png;base64,'));
    assert.ok(setup2fa.body.secret);

    const code = await generate({ secret: setup2fa.body.secret });
    const verify2fa = await request(app)
      .post('/api/2fa/verify')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ code });
    assert.equal(verify2fa.status, 200);

    // 2. Staff JWT QR Badge generation, verification & revocation via rotate
    const badge = await request(app)
      .get('/api/qr/badge')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(badge.status, 200);
    assert.ok(badge.body.qrCodeUrl.startsWith('data:image/png;base64,'));

    const scanOk = await request(app)
      .post('/api/qr/verify')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ token: badge.body.token });
    assert.equal(scanOk.status, 200);
    assert.equal(scanOk.body.valid, true);

    // Rotate invalidates previous QR code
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
});

