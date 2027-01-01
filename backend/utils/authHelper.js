const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

const getJwtSecret = () => {
  if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET must be configured in production');
  }
  return process.env.JWT_SECRET || 'mm-connect-dev-jwt-secret-change-in-production';
};

// Persistent session token by default (10 years): stays logged in across screen lock / reopen until explicit logout
const signAuthToken = (user, expiresIn = process.env.JWT_EXPIRES_IN || '3650d') => {
  return jwt.sign(
    {
      userId: user.id,
      email: user.email,
      username: user.username,
      role: user.role || 'staff',
      type: 'access',
    },
    getJwtSecret(),
    { expiresIn }
  );
};

const signQrBadgeToken = (user, expiresIn = '365d') => {
  return jwt.sign(
    {
      userId: user.id,
      email: user.email,
      username: user.username,
      role: user.role || 'staff',
      departments: user.departments || [],
      v: user.qr_token_version || 1,
      type: 'staff_qr',
    },
    getJwtSecret(),
    { expiresIn }
  );
};

const verifyToken = (token) => jwt.verify(token, getJwtSecret());

const hashPassword = async (plain) => bcrypt.hash(plain, 10);
const verifyPassword = async (plain, hash) => bcrypt.compare(plain, hash);

const generateRandomPassword = (bytes = 12) => crypto.randomBytes(bytes).toString('base64url');

// Numeric PIN/password generator (digits 0-9) for short username + numeric password flow
const generateNumericPassword = (digits = 6) => {
  let out = '';
  for (let i = 0; i < digits; i += 1) {
    out += String(crypto.randomInt(0, 10));
  }
  return out;
};

const sanitizeUser = (u) => {
  if (!u) return null;
  return {
    id: u.id,
    email: u.email,
    username: u.username,
    firstName: u.first_name ?? u.firstName ?? '',
    lastName: u.last_name ?? u.lastName ?? '',
    phone: u.phone ?? '',
    role: u.role ?? 'staff',
    title: u.title ?? '',
    roleLocked: Boolean(u.role_locked ?? u.roleLocked),
    departments: Array.isArray(u.departments) ? u.departments : ['Service'],
    preferredLanguage: u.preferred_language ?? u.preferredLanguage ?? 'de',
    isActive: u.is_active !== undefined ? Boolean(u.is_active) : true,
    twoFactorEnabled: Boolean(u.two_factor_enabled),
    createdAt: u.created_at ?? null,
  };
};

module.exports = {
  getJwtSecret,
  signAuthToken,
  signQrBadgeToken,
  verifyToken,
  hashPassword,
  verifyPassword,
  generateRandomPassword,
  generateNumericPassword,
  sanitizeUser,
};
