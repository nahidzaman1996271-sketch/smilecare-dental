const express = require('express');
const router = express.Router();
const db = require('../db/connection');

// Connected SSE clients for live availability updates
const sseClients = new Set();

function broadcastDoctorStatus(doctorId, liveStatus) {
  const payload = `data: ${JSON.stringify({ type: 'STATUS_UPDATE', doctorId, liveStatus, timestamp: new Date().toISOString() })}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(payload);
    } catch (e) {
      sseClients.delete(client);
    }
  }
}

/**
 * GET /api/roster/doctors
 * Public / Patient view of doctors, their specialties, consultation fees, and real-time availability
 */
router.get('/doctors', (req, res) => {
  try {
    const doctors = db.prepare(`
      SELECT 
        d.id, d.full_name, d.bmdc_number, d.degrees, d.specialty,
        d.experience_years, d.consultation_fee_bdt, d.languages,
        d.bio, d.live_status, d.status_updated_at
      FROM doctors d
      JOIN users u ON u.id = d.user_id
      WHERE u.is_active = 1
      ORDER BY d.full_name ASC
    `).all();

    return res.json({ success: true, doctors });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/roster/live-stream
 * Server-Sent Events (SSE) for instant live status changes
 */
router.get('/live-stream', (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive'
  });

  res.write(': connected\n\n');
  sseClients.add(res);

  req.on('close', () => {
    sseClients.delete(res);
  });
});

module.exports = {
  router,
  broadcastDoctorStatus
};
