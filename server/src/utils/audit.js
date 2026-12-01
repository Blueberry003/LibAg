const db = require("../config/db");

async function logAudit(userId, action, entity, entityId, details) {
  try {
    await db.query(
      `INSERT INTO audit_logs (user_id, action, entity, entity_id, details)
       VALUES (?, ?, ?, ?, ?)`,
      [userId || null, action, entity, entityId || null, details || null]
    );
  } catch (error) {
    console.error("Audit log failed:", error);
  }
}

module.exports = { logAudit };