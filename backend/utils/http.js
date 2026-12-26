// Shared request validation, RBAC helpers, and error formatting (mirrors CEU Football)

const parseOr400 = (schema, data, res) => {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const where = issue.path.length ? `${issue.path.join('.')}: ` : '';
  res.status(400).json({ error: `${where}${issue.message}`, issues: result.error.issues });
  return null;
};

const sendError = (res, err, fallback) => {
  if (err && err.status) return res.status(err.status).json({ error: err.message });
  console.error(fallback, err);
  return res.status(500).json({ error: fallback });
};

const PERMANENT_ADMIN_EMAILS = [
  'admin@m-m-co.at',
  'andruge70@gmail.com',
  'andyrugero@gmail.com',
  'andrun1@yahoo.com',
  'leitung@m-m.co.at',
  'leitung@mm-catering.at',
];

const currentUserId = (req) => req.user?.userId || req.user?.id;

const isAdmin = (req) => {
  if (!req.user) return false;
  if (req.user.role === 'admin') return true;
  const email = (req.user.email || '').toLowerCase().trim();
  return PERMANENT_ADMIN_EMAILS.includes(email);
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v) => typeof v === 'string' && UUID_RE.test(v);

const requireUuidParam = (name) => (req, res, next) =>
  isUuid(req.params[name]) ? next() : res.status(404).json({ error: 'Not found' });

module.exports = {
  parseOr400,
  sendError,
  currentUserId,
  isAdmin,
  isUuid,
  requireUuidParam,
  PERMANENT_ADMIN_EMAILS,
};

