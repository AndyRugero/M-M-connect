const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  signAuthToken,
  signQrBadgeToken,
  verifyToken,
  hashPassword,
  verifyPassword,
  generateRandomPassword,
  sanitizeUser,
} = require('./authHelper');

describe('authHelper (JWT, bcrypt & QR badge tokens)', () => {
  const sampleUser = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'anna.service@mm-catering.at',
    username: 'anna.huber',
    first_name: 'Anna',
    last_name: 'Huber',
    role: 'staff',
    departments: ['Service', 'Hostess'],
    preferred_language: 'de',
    password_hash: 'secret-hash',
    two_factor_secret: 'TOPSECRET',
    two_factor_enabled: true,
    qr_token_version: 2,
  };

  it('signs and verifies access JWT tokens', () => {
    const token = signAuthToken(sampleUser, '1h');
    const decoded = verifyToken(token);
    assert.equal(decoded.userId, sampleUser.id);
    assert.equal(decoded.email, sampleUser.email);
    assert.equal(decoded.role, 'staff');
    assert.equal(decoded.type, 'access');
  });

  it('signs and verifies staff QR badge JWT tokens', () => {
    const qrToken = signQrBadgeToken(sampleUser, '1d');
    const decoded = verifyToken(qrToken);
    assert.equal(decoded.type, 'staff_qr');
    assert.equal(decoded.v, 2);
    assert.deepEqual(decoded.departments, ['Service', 'Hostess']);
  });

  it('hashes and verifies passwords with bcrypt', async () => {
    const pw = generateRandomPassword(10);
    assert.ok(pw.length >= 12);
    const hashed = await hashPassword(pw);
    assert.notEqual(hashed, pw);
    assert.equal(await verifyPassword(pw, hashed), true);
    assert.equal(await verifyPassword('wrong-password', hashed), false);
  });

  it('strips password_hash and two_factor_secret in sanitizeUser', () => {
    const clean = sanitizeUser(sampleUser);
    assert.equal(clean.email, sampleUser.email);
    assert.equal(clean.firstName, 'Anna');
    assert.equal(clean.twoFactorEnabled, true);
    assert.equal('password_hash' in clean, false);
    assert.equal('two_factor_secret' in clean, false);
  });
});

