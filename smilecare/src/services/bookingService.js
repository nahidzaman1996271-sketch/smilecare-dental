const db = require('../db/connection');
const { logAudit } = require('./auditService');
const { normalizeBdPhone } = require('./smsGateway');

/**
 * Generates discrete time slots array between start and end (format: "HH:MM")
 */
function generateTimeSlots(startTime, endTime, durationMins, breakStart = null, breakEnd = null) {
  const slots = [];
  const [startH, startM] = startTime.split(':').map(Number);
  const [endH, endM] = endTime.split(':').map(Number);

  let currentMinutes = startH * 60 + startM;
  const endMinutes = endH * 60 + endM;

  let breakStartMinutes = -1;
  let breakEndMinutes = -1;
  if (breakStart && breakEnd) {
    const [bsh, bsm] = breakStart.split(':').map(Number);
    const [beh, bem] = breakEnd.split(':').map(Number);
    breakStartMinutes = bsh * 60 + bsm;
    breakEndMinutes = beh * 60 + bem;
  }

  while (currentMinutes + durationMins <= endMinutes) {
    // Check if slot overlaps with break time
    const slotEnd = currentMinutes + durationMins;
    const isBreak = breakStartMinutes !== -1 && (
      (currentMinutes >= breakStartMinutes && currentMinutes < breakEndMinutes) ||
      (slotEnd > breakStartMinutes && slotEnd <= breakEndMinutes)
    );

    if (!isBreak) {
      const h = Math.floor(currentMinutes / 60).toString().padStart(2, '0');
      const m = (currentMinutes % 60).toString().padStart(2, '0');
      slots.push(`${h}:${m}`);
    }

    currentMinutes += durationMins;
  }

  return slots;
}

/**
 * Calculates doctor available slots for a given date (accounting for schedules, exceptions, and existing bookings)
 */
function getDoctorAvailableSlots(doctorId, dateString) {
  if (!doctorId || !dateString) {
    throw new Error('Doctor ID and appointment date are required.');
  }

  const doctor = db.prepare('SELECT id, full_name, specialty, consultation_fee_bdt, live_status FROM doctors WHERE id = ?').get(doctorId);
  if (!doctor) {
    throw new Error('Doctor not found.');
  }

  // 1. Check for schedule exceptions (Leaves, Holidays, Emergency Blocks)
  const exception = db.prepare(`
    SELECT exception_type, reason, start_time, end_time 
    FROM schedule_exceptions 
    WHERE doctor_id = ? AND exception_date = ?
  `).get(doctorId, dateString);

  if (exception) {
    if (exception.exception_type === 'leave' || exception.exception_type === 'holiday') {
      return {
        doctorId,
        doctorName: doctor.full_name,
        date: dateString,
        isBlocked: true,
        blockReason: `Doctor is on ${exception.exception_type}: ${exception.reason}`,
        slots: []
      };
    }
  }

  // 2. Determine Day of Week (0 = Sunday, 1 = Monday, ..., 6 = Saturday)
  const dateObj = new Date(dateString + 'T00:00:00Z');
  const dayOfWeek = dateObj.getUTCDay();

  // 3. Fetch weekly schedule template for this day
  const schedule = db.prepare(`
    SELECT shift_start, shift_end, slot_duration_mins, break_start, break_end, is_active
    FROM schedules
    WHERE doctor_id = ? AND day_of_week = ?
  `).get(doctorId, dayOfWeek);

  if (!schedule || !schedule.is_active) {
    return {
      doctorId,
      doctorName: doctor.full_name,
      date: dateString,
      isBlocked: true,
      blockReason: 'Doctor does not practice on this day of the week.',
      slots: []
    };
  }

  // 4. Generate all discrete slots for the shift
  const allSlots = generateTimeSlots(
    schedule.shift_start,
    schedule.shift_end,
    schedule.slot_duration_mins,
    schedule.break_start,
    schedule.break_end
  );

  // 5. Fetch all booked non-cancelled appointments for this doctor on this date
  const bookedAppointments = db.prepare(`
    SELECT time_slot 
    FROM appointments 
    WHERE doctor_id = ? AND appointment_date = ? AND status != 'cancelled'
  `).all(doctorId, dateString);

  const bookedSet = new Set(bookedAppointments.map(a => a.time_slot));

  // 6. Map slots with availability status
  const slots = allSlots.map(time => ({
    time,
    isAvailable: !bookedSet.has(time)
  }));

  const availableCount = slots.filter(s => s.isAvailable).length;

  return {
    doctorId,
    doctorName: doctor.full_name,
    specialty: doctor.specialty,
    consultationFee: doctor.consultation_fee_bdt,
    date: dateString,
    isBlocked: false,
    shift: `${schedule.shift_start} - ${schedule.shift_end}`,
    slotDurationMins: schedule.slot_duration_mins,
    totalSlots: slots.length,
    availableSlots: availableCount,
    slots
  };
}

/**
 * Concurrency-safe atomic appointment booking with double-booking prevention
 */
function bookAppointment({ patientUserId, familyMemberId = null, doctorId, appointmentDate, timeSlot, reasonForVisit, reqMeta = {} }) {
  if (!patientUserId || !doctorId || !appointmentDate || !timeSlot || !reasonForVisit) {
    throw new Error('All booking fields (doctor, date, time slot, reason) are required.');
  }

  // Validate date is not in the past
  const today = new Date().toISOString().slice(0, 10);
  if (appointmentDate < today) {
    throw new Error('Cannot book appointments for past dates.');
  }

  // Verify patient exists
  const patient = db.prepare(`
    SELECT p.user_id, p.full_name, u.phone, u.email 
    FROM patients p 
    JOIN users u ON u.id = p.user_id 
    WHERE p.user_id = ?
  `).get(patientUserId);

  if (!patient) {
    throw new Error('Patient profile not found. Please complete profile registration first.');
  }

  // If booking for family member, verify family member belongs to this patient
  let attendeeName = patient.full_name;
  if (familyMemberId) {
    const familyMember = db.prepare(`
      SELECT id, full_name, relationship 
      FROM family_members 
      WHERE id = ? AND primary_patient_id = ?
    `).get(familyMemberId, patientUserId);

    if (!familyMember) {
      throw new Error('Selected family member profile does not belong to your account.');
    }
    attendeeName = `${familyMember.full_name} (${familyMember.relationship})`;
  }

  // Verify doctor exists and is active
  const doctor = db.prepare(`
    SELECT d.id, d.full_name, d.specialty, d.consultation_fee_bdt, u.is_active 
    FROM doctors d 
    JOIN users u ON u.id = d.user_id 
    WHERE d.id = ?
  `).get(doctorId);

  if (!doctor || !doctor.is_active) {
    throw new Error('Selected doctor is currently unavailable for booking.');
  }

  let appointmentId;
  let serialNumber;

  // Execute booking atomically inside a database transaction
  const executeBooking = db.transaction(() => {
    // 1. Check if slot is already reserved (pre-check inside transaction)
    const existing = db.prepare(`
      SELECT id FROM appointments 
      WHERE doctor_id = ? AND appointment_date = ? AND time_slot = ? AND status != 'cancelled'
    `).get(doctorId, appointmentDate, timeSlot);

    if (existing) {
      throw new Error(`This time slot (${timeSlot}) was just booked by another patient. Please choose another available slot.`);
    }

    // 2. Calculate next daily serial number for this doctor on this date
    const maxSerial = db.prepare(`
      SELECT COALESCE(MAX(serial_number), 0) AS max_s 
      FROM appointments 
      WHERE doctor_id = ? AND appointment_date = ?
    `).get(doctorId, appointmentDate).max_s;

    serialNumber = maxSerial + 1;

    // 3. Insert appointment record (Database-level UNIQUE constraint prevents double-booking)
    try {
      const insertRes = db.prepare(`
        INSERT INTO appointments (
          serial_number, patient_id, family_member_id, doctor_id, 
          appointment_date, time_slot, reason_for_visit, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'confirmed')
      `).run(
        serialNumber,
        patientUserId,
        familyMemberId || null,
        doctorId,
        appointmentDate,
        timeSlot,
        reasonForVisit.trim()
      );

      appointmentId = insertRes.lastInsertRowid;
    } catch (dbErr) {
      if (dbErr.message.includes('UNIQUE constraint failed')) {
        throw new Error(`This time slot (${timeSlot}) is already reserved. Please select a different slot.`);
      }
      throw dbErr;
    }
  });

  executeBooking();

  // Audit log
  logAudit({
    userId: patientUserId,
    action: 'create',
    entity: 'schedule',
    entityId: appointmentId,
    ipAddress: reqMeta.ip,
    userAgent: reqMeta.userAgent,
    details: { doctorId, appointmentDate, timeSlot, serialNumber, attendeeName }
  });

  // SMS Confirmation simulation
  console.log(`[SMS DISPATCH] To: ${patient.phone} | "Appointment confirmed with ${doctor.full_name} on ${appointmentDate} at ${timeSlot}. Serial: #${serialNumber}. SmileCare Dental"`);

  return {
    appointmentId,
    serialNumber,
    doctorName: doctor.full_name,
    specialty: doctor.specialty,
    consultationFee: doctor.consultation_fee_bdt,
    appointmentDate,
    timeSlot,
    attendeeName,
    status: 'confirmed'
  };
}

/**
 * Patient or Doctor cancels appointment
 */
function cancelAppointment(appointmentId, userId, userRole, reason = 'Patient requested cancellation', reqMeta = {}) {
  const appointment = db.prepare(`
    SELECT a.*, d.full_name as doctor_name 
    FROM appointments a 
    JOIN doctors d ON d.id = a.doctor_id 
    WHERE a.id = ?
  `).get(appointmentId);

  if (!appointment) {
    throw new Error('Appointment not found.');
  }

  // Authorization check
  if (userRole === 'patient' && appointment.patient_id !== userId) {
    throw new Error('You can only cancel your own appointments.');
  }

  if (appointment.status === 'cancelled') {
    throw new Error('This appointment is already cancelled.');
  }

  if (appointment.status === 'completed') {
    throw new Error('Cannot cancel a completed visit.');
  }

  // Rule: cancellations must be at least 2 hours before appointment time for patients
  if (userRole === 'patient') {
    const apptDateTime = new Date(`${appointment.appointment_date}T${appointment.time_slot}:00`);
    const now = new Date();
    const diffHours = (apptDateTime - now) / (1000 * 60 * 60);

    if (diffHours < 2 && appointment.appointment_date === now.toISOString().slice(0, 10)) {
      throw new Error('Online cancellations are permitted up to 2 hours before scheduled time. Please call reception directly.');
    }
  }

  db.prepare(`
    UPDATE appointments 
    SET status = 'cancelled', cancellation_reason = ?, updated_at = CURRENT_TIMESTAMP 
    WHERE id = ?
  `).run(reason, appointmentId);

  logAudit({
    userId,
    action: 'update',
    entity: 'schedule',
    entityId: appointmentId,
    ipAddress: reqMeta.ip,
    userAgent: reqMeta.userAgent,
    details: { event: 'cancelled', reason }
  });

  return { success: true, message: 'Appointment cancelled successfully. Time slot has been released.' };
}

/**
 * Fetch patient's upcoming and historical appointments
 */
function getPatientAppointments(patientUserId) {
  const appointments = db.prepare(`
    SELECT 
      a.id,
      a.serial_number,
      a.appointment_date,
      a.time_slot,
      a.reason_for_visit,
      a.status,
      a.cancellation_reason,
      a.created_at,
      d.id AS doctor_id,
      d.full_name AS doctor_name,
      d.specialty AS doctor_specialty,
      d.bmdc_number,
      d.consultation_fee_bdt,
      f.id AS family_member_id,
      f.full_name AS family_member_name,
      f.relationship AS family_relationship,
      v.id AS visit_id
    FROM appointments a
    JOIN doctors d ON d.id = a.doctor_id
    LEFT JOIN family_members f ON f.id = a.family_member_id
    LEFT JOIN visits v ON v.appointment_id = a.id
    WHERE a.patient_id = ?
    ORDER BY a.appointment_date DESC, a.time_slot DESC
  `).all(patientUserId);

  const today = new Date().toISOString().slice(0, 10);
  const upcoming = appointments.filter(a => a.appointment_date >= today && a.status !== 'cancelled' && a.status !== 'completed');
  const past = appointments.filter(a => a.appointment_date < today || a.status === 'completed' || a.status === 'cancelled');

  return { upcoming, past, all: appointments };
}

module.exports = {
  generateTimeSlots,
  getDoctorAvailableSlots,
  bookAppointment,
  cancelAppointment,
  getPatientAppointments
};
