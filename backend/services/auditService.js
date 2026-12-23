const crypto = require('crypto');

const logAuditEntry = async (db, userId, action, details, ipAddress = '') => {
  try {
    const logId = crypto.randomUUID();
    const timestamp = new Date().toISOString();
    await db.run(
      `INSERT INTO audit_logs (id, user_id, action, details, ip_address, timestamp)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [logId, userId || null, action, details, ipAddress || '', timestamp]
    );
  } catch (err) {
    // Non-fatal in case audit table is not yet initialized
    console.warn('[AuditLog Warning]:', err.message);
  }
};

module.exports = { logAuditEntry };

