const express = require('express');
const router = express.Router();
const db = require('../db/connection');
const { authenticate, requireRole, checkDoctorPasswordStatus } = require('../middleware/authMiddleware');
const { logAudit } = require('../services/auditService');
const { broadcastDoctorStatus } = require('./rosterRoutes');

// All endpoints require 'doctor' role
router.use(authenticate, requireRole('doctor'));

/**
 * GET /api/doctor/profile
 * Returns doctor credentials, BMDC registration, specialty, consultation fee
 */
router.get('/profile', (req, res) => {
  try {
    const doctor = db.prepare(`
      SELECT 
        d.*, u.phone, u.email, u.must_change_password
      FROM doctors d
      JOIN users u ON u.id = d.user_id
      WHERE d.user_id = ?
    `).get(req.user.id);

    if (!doctor) {
      return res.status(404).json({ success: false, error: 'Doctor record not found.' });
    }

    const schedules = db.prepare(`
      SELECT day_of_week, shift_start, shift_end, slot_duration_mins, break_start, break_end, is_active
      FROM schedules
      WHERE doctor_id = ?
      ORDER BY day_of_week ASC
    `).all(doctor.id);

    return res.json({
      success: true,
      doctor: {
        ...doctor,
        mustChangePassword: Boolean(doctor.must_change_password),
        schedules
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PATCH /api/doctor/status
 * Doctor toggles live availability: 'available' | 'busy' | 'off_today' | 'on_leave'
 */
router.patch('/status', (req, res) => {
  try {
    const { status } = req.body;
    const validStatuses = ['available', 'busy', 'off_today', 'on_leave'];

    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        error: `Invalid status. Must be one of: ${validStatuses.join(', ')}`
      });
    }

    const doctor = db.prepare('SELECT id FROM doctors WHERE user_id = ?').get(req.user.id);
    if (!doctor) {
      return res.status(404).json({ success: false, error: 'Doctor not found.' });
    }

    db.prepare(`
      UPDATE doctors 
      SET live_status = ?, status_updated_at = CURRENT_TIMESTAMP 
      WHERE id = ?
    `).run(status, doctor.id);

    broadcastDoctorStatus(doctor.id, status);

    logAudit({
      userId: req.user.id,
      action: 'status_change',
      entity: 'doctor_account',
      entityId: doctor.id,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      details: { newStatus: status }
    });

    return res.json({
      success: true,
      live_status: status,
      message: `Doctor status updated to ${status}.`
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/doctor/queue
 * Doctor's consultation queue with patient allergy alerts
 * Supports query params:
 *   - filter: 'upcoming' | 'today' | 'tomorrow' | 'all'
 *   - date: 'YYYY-MM-DD'
 */
router.get('/queue', checkDoctorPasswordStatus, (req, res) => {
  try {
    const doctor = db.prepare('SELECT id FROM doctors WHERE user_id = ?').get(req.user.id);
    if (!doctor) {
      return res.status(404).json({ success: false, error: 'Doctor not found.' });
    }

    const today = new Date().toISOString().slice(0, 10);
    const tomorrowDate = new Date();
    tomorrowDate.setDate(tomorrowDate.getDate() + 1);
    const tomorrow = tomorrowDate.toISOString().slice(0, 10);

    const filter = (req.query.filter || '').trim().toLowerCase();
    const date = (req.query.date || '').trim();

    // Calculate queue counts for doctor
    const todayCount = db.prepare(
      `SELECT COUNT(*) as count FROM appointments WHERE doctor_id = ? AND appointment_date = ? AND status != 'cancelled'`
    ).get(doctor.id, today).count;

    const tomorrowCount = db.prepare(
      `SELECT COUNT(*) as count FROM appointments WHERE doctor_id = ? AND appointment_date = ? AND status != 'cancelled'`
    ).get(doctor.id, tomorrow).count;

    const upcomingCount = db.prepare(
      `SELECT COUNT(*) as count FROM appointments WHERE doctor_id = ? AND appointment_date >= ? AND status != 'cancelled'`
    ).get(doctor.id, today).count;

    const allCount = db.prepare(
      `SELECT COUNT(*) as count FROM appointments WHERE doctor_id = ?`
    ).get(doctor.id).count;

    let querySql = `
      SELECT 
        a.id AS appointment_id,
        a.appointment_date,
        a.serial_number,
        a.time_slot,
        a.reason_for_visit,
        a.status,
        p.user_id AS patient_id,
        p.full_name AS patient_name,
        p.age AS patient_age,
        p.gender AS patient_gender,
        p.blood_group,
        p.medical_history,
        u.phone AS patient_phone
      FROM appointments a
      JOIN patients p ON p.user_id = a.patient_id
      JOIN users u ON u.id = p.user_id
    `;
    let params = [];
    let activeFilter = 'today';
    let queryDate = today;

    if (date) {
      activeFilter = 'date';
      queryDate = date;
      querySql += ` WHERE a.doctor_id = ? AND a.appointment_date = ? ORDER BY a.serial_number ASC, a.time_slot ASC`;
      params = [doctor.id, date];
    } else if (filter === 'upcoming') {
      activeFilter = 'upcoming';
      querySql += ` WHERE a.doctor_id = ? AND a.appointment_date >= ? AND a.status != 'cancelled' ORDER BY a.appointment_date ASC, a.serial_number ASC, a.time_slot ASC`;
      params = [doctor.id, today];
    } else if (filter === 'tomorrow') {
      activeFilter = 'tomorrow';
      queryDate = tomorrow;
      querySql += ` WHERE a.doctor_id = ? AND a.appointment_date = ? AND a.status != 'cancelled' ORDER BY a.serial_number ASC, a.time_slot ASC`;
      params = [doctor.id, tomorrow];
    } else if (filter === 'all') {
      activeFilter = 'all';
      querySql += ` WHERE a.doctor_id = ? ORDER BY a.appointment_date DESC, a.serial_number ASC`;
      params = [doctor.id];
    } else if (filter === 'today') {
      activeFilter = 'today';
      queryDate = today;
      querySql += ` WHERE a.doctor_id = ? AND a.appointment_date = ? ORDER BY a.serial_number ASC, a.time_slot ASC`;
      params = [doctor.id, today];
    } else {
      // Default: If today has 0 patients but upcoming has appointments, default to upcoming
      if (todayCount === 0 && upcomingCount > 0) {
        activeFilter = 'upcoming';
        querySql += ` WHERE a.doctor_id = ? AND a.appointment_date >= ? AND a.status != 'cancelled' ORDER BY a.appointment_date ASC, a.serial_number ASC, a.time_slot ASC`;
        params = [doctor.id, today];
      } else {
        activeFilter = 'today';
        queryDate = today;
        querySql += ` WHERE a.doctor_id = ? AND a.appointment_date = ? ORDER BY a.serial_number ASC, a.time_slot ASC`;
        params = [doctor.id, today];
      }
    }

    const queue = db.prepare(querySql).all(...params);

    // Parse medical history to extract instant allergy alerts for doctor screen
    const enriched = queue.map(item => {
      let history = {};
      try { history = JSON.parse(item.medical_history || '{}'); } catch(e) {}
      
      const allergies = [];
      if (history.allergies?.penicillin) allergies.push('Penicillin');
      if (history.allergies?.anesthetics) allergies.push('Local Anesthetic');
      if (history.allergies?.aspirin) allergies.push('Aspirin/NSAID');
      if (history.allergies?.other) allergies.push(history.allergies.other);

      const conditions = [];
      if (history.diabetes) conditions.push('Diabetes');
      if (history.hypertension) conditions.push('Hypertension');
      if (history.bleeding_disorders) conditions.push('Bleeding Disorder');
      if (history.pregnancy_status) conditions.push('Pregnancy');

      return {
        ...item,
        allergies,
        highRiskConditions: conditions
      };
    });

    return res.json({
      success: true,
      activeFilter,
      date: queryDate,
      counts: {
        today: todayCount,
        tomorrow: tomorrowCount,
        upcoming: upcomingCount,
        all: allCount
      },
      queue: enriched
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/doctor/patients
 * Search patients by name or phone for clinical examination
 */
router.get('/patients', checkDoctorPasswordStatus, (req, res) => {
  try {
    const search = req.query.search ? req.query.search.trim() : '';
    let query = `
      SELECT p.user_id, p.full_name, p.gender, p.age, p.date_of_birth, p.blood_group,
             u.phone, u.email, p.medical_history,
             (SELECT COUNT(*) FROM visits WHERE patient_id = p.user_id) AS total_visits
      FROM patients p
      JOIN users u ON p.user_id = u.id
      WHERE u.is_active = 1
    `;
    const params = [];

    if (search) {
      query += ` AND (p.full_name LIKE ? OR u.phone LIKE ?)`;
      params.push(`%${search}%`, `%${search}%`);
    }

    query += ` ORDER BY p.full_name ASC LIMIT 30`;
    const patients = db.prepare(query).all(...params);

    return res.json({ success: true, count: patients.length, patients });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;

