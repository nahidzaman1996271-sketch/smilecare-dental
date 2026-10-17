const express = require('express');
const router = express.Router();
const db = require('../db/connection');
const { getDoctorAvailableSlots, bookAppointment, cancelAppointment, getPatientAppointments } = require('../services/bookingService');
const { authenticate, requireRole } = require('../middleware/authMiddleware');

/**
 * GET /api/booking/doctors
 * Public / Patient search for doctors with today's live status and available slots count
 */
router.get('/doctors', (req, res) => {
  try {
    const { specialty, date } = req.query;
    const targetDate = date || new Date().toISOString().slice(0, 10);

    let query = `
      SELECT 
        d.id, d.full_name, d.bmdc_number, d.degrees, d.specialty,
        d.experience_years, d.consultation_fee_bdt, d.languages,
        d.bio, d.live_status
      FROM doctors d
      JOIN users u ON u.id = d.user_id
      WHERE u.is_active = 1
    `;
    const params = [];

    if (specialty && specialty !== 'all') {
      query += ` AND d.specialty LIKE ?`;
      params.push(`%${specialty}%`);
    }

    query += ` ORDER BY d.full_name ASC`;
    const doctors = db.prepare(query).all(...params);

    // Enrich each doctor with today's slot metrics
    const enriched = doctors.map(doc => {
      try {
        const slotData = getDoctorAvailableSlots(doc.id, targetDate);
        return {
          ...doc,
          todayTotalSlots: slotData.totalSlots || 0,
          todayAvailableSlots: slotData.availableSlots || 0,
          isBlockedToday: Boolean(slotData.isBlocked),
          blockReason: slotData.blockReason || null
        };
      } catch (e) {
        return {
          ...doc,
          todayTotalSlots: 0,
          todayAvailableSlots: 0,
          isBlockedToday: true,
          blockReason: 'Schedule not set'
        };
      }
    });

    return res.json({ success: true, date: targetDate, doctors: enriched });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/booking/slots
 * Fetch all slots for a doctor on a specific date (isAvailable: true/false)
 */
router.get('/slots', (req, res) => {
  try {
    const { doctorId, date } = req.query;
    if (!doctorId || !date) {
      return res.status(400).json({ success: false, error: 'Both doctorId and date query parameters are required.' });
    }

    const slotData = getDoctorAvailableSlots(Number(doctorId), date);
    return res.json({ success: true, ...slotData });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/booking/appointments
 * Patient books appointment (for self or family member)
 */
router.post('/appointments', authenticate, requireRole('patient'), (req, res) => {
  try {
    const { doctorId, appointmentDate, timeSlot, reasonForVisit, familyMemberId } = req.body;
    const meta = { ip: req.ip, userAgent: req.headers['user-agent'] };

    const booking = bookAppointment({
      patientUserId: req.user.id,
      familyMemberId: familyMemberId ? Number(familyMemberId) : null,
      doctorId: Number(doctorId),
      appointmentDate,
      timeSlot,
      reasonForVisit,
      reqMeta: meta
    });

    return res.status(201).json({
      success: true,
      message: `Appointment confirmed with ${booking.doctorName}. Serial: #${booking.serialNumber}.`,
      booking
    });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/booking/my-appointments
 * Patient retrieves all their upcoming and historical bookings
 */
router.get('/my-appointments', authenticate, requireRole('patient'), (req, res) => {
  try {
    const result = getPatientAppointments(req.user.id);
    return res.json({ success: true, ...result });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/booking/appointments/:id/cancel
 * Patient cancels their appointment
 */
router.post('/appointments/:id/cancel', authenticate, requireRole('patient'), (req, res) => {
  try {
    const appointmentId = Number(req.params.id);
    const { reason } = req.body;
    const meta = { ip: req.ip, userAgent: req.headers['user-agent'] };

    const result = cancelAppointment(appointmentId, req.user.id, 'patient', reason, meta);
    return res.json(result);
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

module.exports = router;
