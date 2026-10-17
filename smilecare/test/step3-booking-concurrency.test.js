const assert = require('assert');
const http = require('http');
const app = require('../server');
const db = require('../src/db/connection');
const { getDoctorAvailableSlots, bookAppointment, cancelAppointment } = require('../src/services/bookingService');

let server;
let baseUrl;

function makeRequest(method, path, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, baseUrl);
    const options = {
      method,
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      headers: {
        'Content-Type': 'application/json',
        ...headers
      }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(data); } catch(e) {}
        resolve({
          status: res.statusCode,
          headers: res.headers,
          data: json || data
        });
      });
    });

    req.on('error', reject);
    if (body) {
      req.write(typeof body === 'string' ? body : JSON.stringify(body));
    }
    req.end();
  });
}

function extractCookie(headers) {
  const setCookie = headers['set-cookie'];
  if (!setCookie) return null;
  const cookieStr = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  return cookieStr.split(';')[0];
}

async function runStep3Tests() {
  console.log('\n============================================================');
  console.log('🧪 RUNNING SMILECARE DENTAL STEP 3: SCHEDULES & CONCURRENCY');
  console.log('============================================================\n');

  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const port = server.address().port;
      baseUrl = `http://127.0.0.1:${port}`;
      console.log(`[TEST SERVER] Running on ${baseUrl}`);
      resolve();
    });
  });

  try {
    // -------------------------------------------------------------
    // Test 1: Fetch Doctor Available Slots & Break Time Exclusion
    // -------------------------------------------------------------
    console.log('▶ Test 1: Weekly Schedule Slot Generation & Break Time Exclusion');
    const doctor = db.prepare('SELECT id, full_name FROM doctors LIMIT 1').get();
    assert.ok(doctor, 'Seeded doctor must exist');

    // Pick upcoming Saturday (2026-10-24 is a Saturday)
    const testDate = '2026-10-24';
    const slotsRes = await makeRequest('GET', `/api/booking/slots?doctorId=${doctor.id}&date=${testDate}`);
    assert.strictEqual(slotsRes.status, 200);
    assert.strictEqual(slotsRes.data.success, true);
    assert.ok(slotsRes.data.slots.length > 0, 'Doctor should have generated slots');

    // Verify 10:00 exists, and 13:00 / 13:30 (break time) does NOT exist in slots
    const times = slotsRes.data.slots.map(s => s.time);
    assert.ok(times.includes('10:00'), '10:00 AM slot must be available');
    assert.ok(times.includes('10:30'), '10:30 AM slot must be available');
    assert.strictEqual(times.includes('13:00'), false, '13:00 break slot must be excluded');
    assert.strictEqual(times.includes('13:30'), false, '13:30 break slot must be excluded');
    console.log(`  ✔ Generated ${slotsRes.data.slots.length} consultation slots; lunch/sterilization break (13:00 - 14:00) strictly excluded.`);

    // -------------------------------------------------------------
    // Test 2: Schedule Exception (Doctor on Leave)
    // -------------------------------------------------------------
    console.log('\n▶ Test 2: Schedule Exception Handling (Leaves / Holidays)');
    const leaveDate = '2026-10-25';
    db.prepare(`
      INSERT OR REPLACE INTO schedule_exceptions (doctor_id, exception_date, exception_type, reason)
      VALUES (?, ?, 'leave', 'Attending BD Dental Association Conference')
    `).run(doctor.id, leaveDate);

    const leaveRes = await makeRequest('GET', `/api/booking/slots?doctorId=${doctor.id}&date=${leaveDate}`);
    assert.strictEqual(leaveRes.status, 200);
    assert.strictEqual(leaveRes.data.isBlocked, true);
    assert.strictEqual(leaveRes.data.slots.length, 0);
    console.log(`  ✔ Doctor leave exception on ${leaveDate} blocks all appointments with reason.`);

    // -------------------------------------------------------------
    // Test 3: Patient Booking Flow & Serial Number Increment
    // -------------------------------------------------------------
    console.log('\n▶ Test 3: Patient Booking Flow & Serial Assignment');
    // Register test patient
    const patientPhone = '017' + Math.floor(10000000 + Math.random() * 90000000);
    const otpRes = await makeRequest('POST', '/api/auth/patient/request-otp', { phone: patientPhone });
    const regRes = await makeRequest('POST', '/api/auth/patient/register', {
      phone: patientPhone,
      otp: otpRes.data.devOtp,
      full_name: 'Anisul Huq',
      date_of_birth: '1988-04-12',
      gender: 'male',
      address_division: 'Dhaka',
      address_district: 'Dhaka',
      emergency_contact_name: 'Rumana Huq',
      emergency_contact_phone: '01899887766',
      surgical_consent_signed: true
    });
    const patientCookie = extractCookie(regRes.headers);

    const bookingDate = '2026-10-26';
    // Clean test date for reproducible idempotency
    db.prepare('DELETE FROM appointments WHERE appointment_date = ?').run(bookingDate);
    const bookRes = await makeRequest('POST', '/api/booking/appointments', {
      doctorId: doctor.id,
      appointmentDate: bookingDate,
      timeSlot: '10:00',
      reasonForVisit: 'Severe molar toothache'
    }, { Cookie: patientCookie });

    assert.strictEqual(bookRes.status, 201);
    assert.strictEqual(bookRes.data.success, true);
    assert.strictEqual(bookRes.data.booking.serialNumber, 1, 'First booking of the day must be Serial #1');
    assert.strictEqual(bookRes.data.booking.timeSlot, '10:00');
    console.log(`  ✔ Appointment booked: Serial #${bookRes.data.booking.serialNumber} at ${bookRes.data.booking.timeSlot} on ${bookingDate}.`);

    // Verify slot 10:00 is now marked as NOT available
    const afterBookSlots = await makeRequest('GET', `/api/booking/slots?doctorId=${doctor.id}&date=${bookingDate}`);
    const slot10 = afterBookSlots.data.slots.find(s => s.time === '10:00');
    assert.strictEqual(slot10.isAvailable, false, 'Booked slot must now be marked isAvailable: false');
    console.log('  ✔ Slot 10:00 is now accurately flagged as booked.');

    // -------------------------------------------------------------
    // Test 4: Concurrency & Double-Booking Prevention
    // -------------------------------------------------------------
    console.log('\n▶ Test 4: Concurrency Lock & Double-Booking Prevention');
    // Register second test patient
    const patient2Phone = '019' + Math.floor(10000000 + Math.random() * 90000000);
    const otp2 = await makeRequest('POST', '/api/auth/patient/request-otp', { phone: patient2Phone });
    const reg2 = await makeRequest('POST', '/api/auth/patient/register', {
      phone: patient2Phone,
      otp: otp2.data.devOtp,
      full_name: 'Kamal Hossain',
      date_of_birth: '1995-09-20',
      gender: 'male',
      address_division: 'Dhaka',
      address_district: 'Dhaka',
      emergency_contact_name: 'Brother',
      emergency_contact_phone: '01900001111',
      surgical_consent_signed: true
    });
    const patient2Cookie = extractCookie(reg2.headers);

    // Both patients simultaneously try to book the exact same slot: 11:00 on 2026-10-26
    const targetConflictSlot = '11:00';
    const [raceRes1, raceRes2] = await Promise.all([
      makeRequest('POST', '/api/booking/appointments', {
        doctorId: doctor.id,
        appointmentDate: bookingDate,
        timeSlot: targetConflictSlot,
        reasonForVisit: 'Cleaning & Scaling'
      }, { Cookie: patientCookie }),

      makeRequest('POST', '/api/booking/appointments', {
        doctorId: doctor.id,
        appointmentDate: bookingDate,
        timeSlot: targetConflictSlot,
        reasonForVisit: 'Filling restoration'
      }, { Cookie: patient2Cookie })
    ]);

    // Exactly one must succeed (201) and one must be safely rejected (400)
    const successCount = (raceRes1.status === 201 ? 1 : 0) + (raceRes2.status === 201 ? 1 : 0);
    const rejectedCount = (raceRes1.status === 400 ? 1 : 0) + (raceRes2.status === 400 ? 1 : 0);

    assert.strictEqual(successCount, 1, 'Exactly one concurrent booking must succeed');
    assert.strictEqual(rejectedCount, 1, 'The conflicting concurrent booking must be cleanly rejected');

    const rejectedRes = raceRes1.status === 400 ? raceRes1 : raceRes2;
    assert.ok(
      rejectedRes.data.error.includes('already reserved') || rejectedRes.data.error.includes('just booked'),
      'Rejected response must have informative concurrency message'
    );

    // Check database count for that slot
    const dbCount = db.prepare(`
      SELECT COUNT(*) AS c 
      FROM appointments 
      WHERE doctor_id = ? AND appointment_date = ? AND time_slot = ? AND status != 'cancelled'
    `).get(doctor.id, bookingDate, targetConflictSlot).c;

    assert.strictEqual(dbCount, 1, 'Database must have exactly 1 record for this slot');
    console.log(`  ✔ Concurrency Test PASSED: Out of 2 simultaneous requests for ${targetConflictSlot}, exactly 1 succeeded and 1 was cleanly rejected. Zero double-booking.`);

    // -------------------------------------------------------------
    // Test 5: Booking for a Family Member
    // -------------------------------------------------------------
    console.log('\n▶ Test 5: Booking for a Family Member (Child Profile)');
    const addFam = await makeRequest('POST', '/api/patient/family', {
      full_name: 'Tahmid Huq (Son)',
      relationship: 'child',
      age: 7,
      gender: 'male',
      medical_notes: 'Pain in milk molar'
    }, { Cookie: patientCookie });

    const familyMemberId = addFam.data.familyMemberId;

    const famBookRes = await makeRequest('POST', '/api/booking/appointments', {
      doctorId: doctor.id,
      familyMemberId,
      appointmentDate: bookingDate,
      timeSlot: '11:30',
      reasonForVisit: 'Pediatric checkup for son'
    }, { Cookie: patientCookie });

    assert.strictEqual(famBookRes.status, 201);
    assert.strictEqual(famBookRes.data.booking.serialNumber, 3);
    console.log(`  ✔ Family member booking confirmed: Serial #${famBookRes.data.booking.serialNumber} for ${famBookRes.data.booking.attendeeName}.`);

    // -------------------------------------------------------------
    // Test 6: Patient Retrieves Appointments & Cancellation Releases Slot
    // -------------------------------------------------------------
    console.log('\n▶ Test 6: Patient My-Appointments & Slot Release upon Cancellation');
    const myApptsRes = await makeRequest('GET', '/api/booking/my-appointments', null, { Cookie: patientCookie });
    assert.strictEqual(myApptsRes.status, 200);
    assert.ok(myApptsRes.data.upcoming.length >= 2, 'Patient should have upcoming bookings');
    console.log(`  ✔ Patient retrieved ${myApptsRes.data.upcoming.length} active upcoming appointments.`);

    // Cancel appointment #1 (slot 10:00)
    const apptToCancel = bookRes.data.booking.appointmentId;
    const cancelRes = await makeRequest('POST', `/api/booking/appointments/${apptToCancel}/cancel`, {
      reason: 'Work schedule conflict'
    }, { Cookie: patientCookie });

    assert.strictEqual(cancelRes.status, 200);
    assert.strictEqual(cancelRes.data.success, true);
    console.log(`  ✔ Appointment #${apptToCancel} cancelled.`);

    // Verify slot 10:00 is immediately released and bookable again
    const finalSlots = await makeRequest('GET', `/api/booking/slots?doctorId=${doctor.id}&date=${bookingDate}`);
    const releasedSlot = finalSlots.data.slots.find(s => s.time === '10:00');
    assert.strictEqual(releasedSlot.isAvailable, true, 'Cancelled slot must be immediately released and available');
    console.log('  ✔ Slot 10:00 is now released and available for other patients.');

    console.log('\n============================================================');
    console.log('🎉 ALL STEP 3 SCHEDULE & CONCURRENCY TESTS PASSED (100% OK)');
    console.log('============================================================\n');

  } finally {
    if (server) {
      server.close();
    }
  }
}

if (require.main === module) {
  runStep3Tests().catch((err) => {
    console.error('❌ Test Failure:', err);
    process.exit(1);
  });
}

module.exports = { runStep3Tests };
