const db = require('../db/connection');

/**
 * Log audit events for compliance, security, and medical traceability.
 */
function logAudit({ userId = null, action, entity, entityId = null, ipAddress = null, userAgent = null, details = {} }) {
  try {
    let resolvedUserId = userId;
    if (resolvedUserId) {
      const u = db.prepare('SELECT id FROM users WHERE id = ?').get(resolvedUserId);
      if (!u) {
        const d = db.prepare('SELECT user_id FROM doctors WHERE id = ?').get(resolvedUserId);
        resolvedUserId = d ? d.user_id : null;
      }
    }
    const detailsJson = typeof details === 'string' ? details : JSON.stringify(details);
    db.prepare(`
      INSERT INTO audit_logs (user_id, action, entity, entity_id, ip_address, user_agent, details_json)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(resolvedUserId, action, entity, entityId, ipAddress, userAgent, detailsJson);
  } catch (err) {
    console.error('[Audit Log Error]', err.message);
  }
}

module.exports = { logAudit, log: logAudit };
