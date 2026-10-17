const express = require('express');
const router = express.Router();
const db = require('../db/connection');
const { adminCreateDoctor } = require('../services/authService');
const { authenticate, requireRole } = require('../middleware/authMiddleware');

// All routes here strictly require 'admin' role
router.use(authenticate, requireRole('admin'));

/**
 * GET /api/admin/doctors
 * List all doctors with credentials and status
 */
router.get('/doctors', (req, res) => {
  try {
    const doctors = db.prepare(`
      SELECT 
        d.id, d.user_id, d.full_name, d.bmdc_number, d.degrees,
        d.specialty, d.experience_years, d.consultation_fee_bdt,
        d.live_status, d.languages,
        u.phone, u.email, u.is_active, u.must_change_password, u.created_at
      FROM doctors d
      JOIN users u ON u.id = d.user_id
      ORDER BY d.id DESC
    `).all();

    return res.json({ success: true, doctors });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/admin/doctors
 * Admin creates new Doctor account with BMDC registration number
 */
router.post('/doctors', async (req, res) => {
  try {
    const meta = { ip: req.ip, userAgent: req.headers['user-agent'] };
    const result = await adminCreateDoctor(req.body, req.user.id, meta);

    return res.status(201).json({
      success: true,
      message: 'Doctor account created successfully with initial temporary password.',
      doctor: result.doctor
    });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

/**
 * PATCH /api/admin/doctors/:id/toggle-active
 * Enable or disable a doctor user account
 */
router.patch('/doctors/:id/toggle-active', (req, res) => {
  try {
    const doctor = db.prepare('SELECT user_id FROM doctors WHERE id = ?').get(req.params.id);
    if (!doctor) {
      return res.status(404).json({ success: false, error: 'Doctor not found.' });
    }

    db.prepare('UPDATE users SET is_active = 1 - is_active WHERE id = ?').run(doctor.user_id);
    const updated = db.prepare('SELECT is_active FROM users WHERE id = ?').get(doctor.user_id);

    return res.json({
      success: true,
      isActive: Boolean(updated.is_active),
      message: updated.is_active ? 'Doctor account activated.' : 'Doctor account deactivated.'
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/admin/stats
 * Quick high-level practice analytics
 */
router.get('/stats', (req, res) => {
  try {
    const totalPatients = db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'patient'").get().c;
    const totalDoctors = db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'doctor' AND is_active = 1").get().c;
    const totalProcedures = db.prepare('SELECT COUNT(*) AS c FROM procedures WHERE is_active = 1').get().c;
    const today = new Date().toISOString().slice(0, 10);
    const todayAppts = db.prepare('SELECT COUNT(*) AS c FROM appointments WHERE appointment_date = ?').get(today).c;

    return res.json({
      success: true,
      stats: {
        totalPatients,
        totalDoctors,
        totalProcedures,
        todayAppointments: todayAppts
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
