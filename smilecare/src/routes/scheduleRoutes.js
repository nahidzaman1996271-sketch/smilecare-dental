const express = require('express');
const router = express.Router();
const db = require('../db/connection');
const { authenticate, requireRole, checkDoctorPasswordStatus } = require('../middleware/authMiddleware');
const { logAudit } = require('../services/auditService');

// All routes require doctor role and changed password
router.use(authenticate, requireRole('doctor'), checkDoctorPasswordStatus);

/**
 * GET /api/doctor/schedule
 * Fetch doctor's weekly schedule template (days, shift start/end, slot duration, break times)
 */
router.get('/schedule', (req, res) => {
  try {
    const doctor = db.prepare('SELECT id FROM doctors WHERE user_id = ?').get(req.user.id);
    if (!doctor) return res.status(404).json({ success: false, error: 'Doctor not found.' });

    const schedules = db.prepare(`
      SELECT id, day_of_week, shift_start, shift_end, slot_duration_mins, break_start, break_end, is_active
      FROM schedules
      WHERE doctor_id = ?
      ORDER BY day_of_week ASC
    `).all(doctor.id);

    return res.json({ success: true, schedules });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PUT /api/doctor/schedule
 * Batch update weekly working days and hours
 */
router.put('/schedule', (req, res) => {
  try {
    const doctor = db.prepare('SELECT id FROM doctors WHERE user_id = ?').get(req.user.id);
    if (!doctor) return res.status(404).json({ success: false, error: 'Doctor not found.' });

    const { schedules } = req.body;
    if (!Array.isArray(schedules)) {
      return res.status(400).json({ success: false, error: 'Schedules must be an array of daily configurations.' });
    }

    const upsert = db.prepare(`
      INSERT INTO schedules (doctor_id, day_of_week, shift_start, shift_end, slot_duration_mins, break_start, break_end, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(doctor_id, day_of_week) DO UPDATE SET
        shift_start = excluded.shift_start,
        shift_end = excluded.shift_end,
        slot_duration_mins = excluded.slot_duration_mins,
        break_start = excluded.break_start,
        break_end = excluded.break_end,
        is_active = excluded.is_active
    `);

    db.transaction(() => {
      for (const item of schedules) {
        upsert.run(
          doctor.id,
          Number(item.day_of_week),
          item.shift_start || '10:00',
          item.shift_end || '18:00',
          Number(item.slot_duration_mins) || 30,
          item.break_start || '13:00',
          item.break_end || '14:00',
          item.is_active ? 1 : 0
        );
      }
    })();

    logAudit({
      userId: req.user.id,
      action: 'update',
      entity: 'schedule',
      entityId: doctor.id,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      details: { event: 'schedule_updated', count: schedules.length }
    });

    return res.json({ success: true, message: 'Weekly schedule template updated successfully.' });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/doctor/exceptions
 * List upcoming leave / holiday exceptions
 */
router.get('/exceptions', (req, res) => {
  try {
    const doctor = db.prepare('SELECT id FROM doctors WHERE user_id = ?').get(req.user.id);
    if (!doctor) return res.status(404).json({ success: false, error: 'Doctor not found.' });

    const exceptions = db.prepare(`
      SELECT id, exception_date, exception_type, start_time, end_time, reason, created_at
      FROM schedule_exceptions
      WHERE doctor_id = ?
      ORDER BY exception_date ASC
    `).all(doctor.id);

    return res.json({ success: true, exceptions });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/doctor/exceptions
 * Add leave / emergency block for a specific date
 */
router.post('/exceptions', (req, res) => {
  try {
    const doctor = db.prepare('SELECT id FROM doctors WHERE user_id = ?').get(req.user.id);
    if (!doctor) return res.status(404).json({ success: false, error: 'Doctor not found.' });

    const { exception_date, exception_type, reason, start_time, end_time } = req.body;
    if (!exception_date || !exception_type || !reason) {
      return res.status(400).json({ success: false, error: 'Date, type (leave, holiday, emergency_block), and reason are required.' });
    }

    const insertRes = db.prepare(`
      INSERT INTO schedule_exceptions (doctor_id, exception_date, exception_type, start_time, end_time, reason)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      doctor.id,
      exception_date,
      exception_type,
      start_time || null,
      end_time || null,
      reason.trim()
    );

    logAudit({
      userId: req.user.id,
      action: 'create',
      entity: 'schedule',
      entityId: insertRes.lastInsertRowid,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      details: { exception_date, exception_type, reason }
    });

    return res.status(201).json({
      success: true,
      message: `Schedule exception registered for ${exception_date}. Slots on this date are now blocked.`,
      exceptionId: insertRes.lastInsertRowid
    });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

/**
 * DELETE /api/doctor/exceptions/:id
 */
router.delete('/exceptions/:id', (req, res) => {
  try {
    const doctor = db.prepare('SELECT id FROM doctors WHERE user_id = ?').get(req.user.id);
    if (!doctor) return res.status(404).json({ success: false, error: 'Doctor not found.' });

    const del = db.prepare('DELETE FROM schedule_exceptions WHERE id = ? AND doctor_id = ?').run(req.params.id, doctor.id);
    if (!del.changes) {
      return res.status(404).json({ success: false, error: 'Exception not found.' });
    }

    return res.json({ success: true, message: 'Schedule exception removed. Normal schedule restored.' });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
