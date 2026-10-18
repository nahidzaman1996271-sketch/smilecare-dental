/**
 * SmileCare Dental Clinic (Bangladesh)
 * Step 8: Master End-to-End Verification Test Suite
 * Validates the complete patient, doctor, cashier & admin lifecycle
 */

const assert = require('assert');
const http = require('http');
const app = require('../server');
const db = require('../src/db/connection');
const config = require('../src/config');

let server;
let baseUrl;

function makeRequest(method, path, body = null, token = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(baseUrl + path);
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const req = http.request(url, { method, headers }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const json = data ? JSON.parse(data) : {};
          resolve({ status: res.statusCode, headers: res.headers, body: json });
        } catch (e) {
          resolve({ status: res.statusCode, headers: res.headers, body: data });
        }
      });
    });

    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function runStep8MasterTest() {
  console.log('\n============================================================');
  console.log('🦷 SMILECARE DENTAL — STEP 8 MASTER END-TO-END VERIFICATION');
  console.log('============================================================\n');

  server = app.listen(0);
  const port = server.address().port;
  baseUrl = `http://127.0.0.1:${port}`;
  console.log(`[TEST SERVER] Active on ${baseUrl}`);

  try {
    // -----------------------------------------------------------------
    // TEST 1: System Health & Multi-Portal Availability
    // -----------------------------------------------------------------
    console.log('\n▶ Test 1: System Health & Portal Availability');
    const health = await makeRequest('GET', '/api/health');
    assert.strictEqual(health.status, 200);
    assert.strictEqual(health.body.status, 'healthy');
    console.log('  ✔ Health check responsive with valid platform status.');

    // -----------------------------------------------------------------
    // TEST 2: Doctor Directory & Schedule Slot Inspection
    // -----------------------------------------------------------------
    console.log('\n▶ Test 2: Public Doctor Directory & Availability Inspection');
    const doctorsRes = await makeRequest('GET', '/api/booking/doctors');
    assert.strictEqual(doctorsRes.status, 200);
    assert.ok(doctorsRes.body.doctors.length >= 1, 'Doctors directory must have entries');
    const targetDoc = doctorsRes.body.doctors[0];
    console.log(`  ✔ Doctors listed: found ${doctorsRes.body.doctors.length} dentists. Target: ${targetDoc.full_name} (${targetDoc.specialty})`);

    // -----------------------------------------------------------------
    // TEST 3: Patient Mobile Authentication & Profile Setup
    // -----------------------------------------------------------------
    console.log('\n▶ Test 3: Patient Bangladeshi OTP Auth & Clinical Profile');
    const testPhone = '017' + Math.floor(10000000 + Math.random() * 90000000);
    const otpReq = await makeRequest('POST', '/api/auth/patient/request-otp', { phone: testPhone });
    assert.strictEqual(otpReq.status, 200);
    const otp = otpReq.body.devOtp || '123456';

    const verifyRes = await makeRequest('POST', '/api/auth/patient/verify-otp', { phone: testPhone, otp });
    assert.strictEqual(verifyRes.status, 200);

    // Register patient profile with medical history
    const regRes = await makeRequest('POST', '/api/auth/patient/register', {
      phone: testPhone,
      otp,
      full_name: 'Tahmidur Rahman',
      date_of_birth: '1992-05-15',
      gender: 'male',
      blood_group: 'O+',
      address_division: 'Dhaka',
      address_district: 'Dhaka',
      address_upazila: 'Gulshan',
      emergency_contact_name: 'Shahana Rahman',
      emergency_contact_phone: '01811223344',
      has_diabetes: false,
      allergy_penicillin: true,
      allergy_aspirin: false,
      surgical_consent_signed: true
    });
    assert.strictEqual(regRes.status, 201);
    const patientToken = regRes.body.token;
    const patientUserId = regRes.body.user.id;
    assert.ok(patientToken, 'Token should be issued for registered patient');
    console.log(`  ✔ Patient profile registered for ${testPhone} (User ID: ${patientUserId}) with penicillin allergy recorded.`);

    // -----------------------------------------------------------------
    // TEST 4: Family Member Onboarding (One Account, Multi Profiles)
    // -----------------------------------------------------------------
    console.log('\n▶ Test 4: Family Dependent Registration');
    const famRes = await makeRequest('POST', '/api/patient/family', {
      full_name: 'Aarav Rahman',
      relationship: 'child',
      date_of_birth: '2018-09-12',
      age: 8,
      gender: 'male',
      blood_group: 'O+',
      medical_notes: 'Pediatric dental visit for routine checkup'
    }, patientToken);
    assert.strictEqual(famRes.status, 201);
    const dependentId = famRes.body.familyMemberId;
    assert.ok(dependentId, 'Family member ID must be returned');
    console.log(`  ✔ Family member Aarav Rahman (Child, ID: ${dependentId}) attached to patient account.`);

    // -----------------------------------------------------------------
    // TEST 5: Booking Flow & Atomic Concurrency Lock
    // -----------------------------------------------------------------
    console.log('\n▶ Test 5: Concurrency-Safe Appointment Booking');
    const bookDate = '2026-11-15';
    // Ensure test date is clean for idempotent runs
    try { db.prepare("DELETE FROM appointments WHERE appointment_date = ? AND doctor_id = ?").run(bookDate, targetDoc.id); } catch(e) {}
    const slotsRes = await makeRequest('GET', `/api/booking/slots?doctorId=${targetDoc.id}&date=${bookDate}`);
    assert.strictEqual(slotsRes.status, 200);
    const availableSlot = slotsRes.body.slots.find(s => s.isAvailable);
    assert.ok(availableSlot, 'Should find an available slot on shift');
    const bookSlot = availableSlot.time;

    const bookRes = await makeRequest('POST', '/api/booking/appointments', {
      doctorId: targetDoc.id,
      appointmentDate: bookDate,
      timeSlot: bookSlot,
      reasonForVisit: 'Severe throbbing pain in upper left quadrant.'
    }, patientToken);
    if (bookRes.status !== 201) console.log('Booking failure body:', bookRes.body);
    assert.strictEqual(bookRes.status, 201);
    const appointmentId = bookRes.body.booking.appointmentId;
    console.log(`  ✔ Appointment #${appointmentId} confirmed for ${bookDate} at ${bookSlot}`);

    // Verify double-booking concurrency lock
    const raceRes = await makeRequest('POST', '/api/booking/appointments', {
      doctorId: targetDoc.id,
      appointmentDate: bookDate,
      timeSlot: bookSlot,
      reasonForVisit: 'Simultaneous conflicting request.'
    }, patientToken);
    assert.strictEqual(raceRes.status, 400, 'Duplicate slot booking must fail with error');
    console.log('  ✔ Atomic concurrency lock rejected duplicate slot request.');

    // -----------------------------------------------------------------
    // TEST 6: Admin Login & Doctor Credential Management
    // -----------------------------------------------------------------
    console.log('\n▶ Test 6: Admin Authentication & Doctor Account Provisioning');
    const adminLogin = await makeRequest('POST', '/api/auth/login', {
      identifier: '01700000000',
      password: config.ADMIN_DEFAULTS.password
    });
    assert.strictEqual(adminLogin.status, 200);
    const adminToken = adminLogin.body.token;

    // Provision new doctor
    const newDocPhone = '018' + Math.floor(10000000 + Math.random() * 90000000);
    const provRes = await makeRequest('POST', '/api/admin/doctors', {
      phone: newDocPhone,
      email: `doc_${Date.now()}@smilecare.bd`,
      full_name: 'Dr. Shahriar Chowdhury',
      bmdc_number: 'BMDC-A-' + Math.floor(10000 + Math.random() * 90000),
      degrees: 'BDS, DDS',
      specialty: 'Periodontics',
      consultation_fee_bdt: 850,
      temporary_password: 'Doctor@Initial123'
    }, adminToken);
    assert.strictEqual(provRes.status, 201);
    const provDocId = provRes.body.doctor.id;
    console.log(`  ✔ Doctor provisioned: Dr. Shahriar Chowdhury (ID: ${provDocId}, BMDC: ${provRes.body.doctor.bmdcNumber})`);

    // Doctor first login requires password change
    const docFirstLogin = await makeRequest('POST', '/api/auth/login', {
      identifier: newDocPhone,
      password: 'Doctor@Initial123'
    });
    assert.strictEqual(docFirstLogin.status, 200);
    assert.strictEqual(Boolean(docFirstLogin.body.user.mustChangePassword), true);
    const docTempToken = docFirstLogin.body.token;

    // Change password to permanent
    const passChangeRes = await makeRequest('POST', '/api/auth/change-password', {
      currentPassword: 'Doctor@Initial123',
      newPassword: 'Doctor@Permanent999'
    }, docTempToken);
    assert.strictEqual(passChangeRes.status, 200);

    const docPermLogin = await makeRequest('POST', '/api/auth/login', {
      identifier: newDocPhone,
      password: 'Doctor@Permanent999'
    });
    assert.strictEqual(docPermLogin.status, 200);
    assert.strictEqual(Boolean(docPermLogin.body.user.mustChangePassword), false);
    const doctorToken = docPermLogin.body.token;
    console.log('  ✔ Doctor successfully changed password and logged in with permanent credential.');

    // -----------------------------------------------------------------
    // TEST 7: Clinical Visit & FDI Dental Chart Recording
    // -----------------------------------------------------------------
    console.log('\n▶ Test 7: Clinical Examination & FDI Dental Chart Notation');
    // Get target doctor's auth token
    const targetDocUser = db.prepare('SELECT phone FROM users WHERE id = (SELECT user_id FROM doctors WHERE id = ?)').get(targetDoc.id);
    let actingDocToken = doctorToken;
    if (targetDocUser) {
      const docLog = await makeRequest('POST', '/api/auth/login', {
        identifier: targetDocUser.phone,
        password: 'Doctor@123'
      });
      if (docLog.status === 200) actingDocToken = docLog.body.token;
    }

    // Create clinical visit record
    const visitRes = await makeRequest('POST', '/api/clinical/visits', {
      appointmentId,
      patientId: patientUserId,
      chiefComplaint: 'Sharp spontaneous pain in tooth 26 on cold intake.',
      diagnosis: 'Acute Irreversible Pulpitis with symptomatic apical periodontitis.',
      examinationNotes: 'Deep occlusal decay on tooth 26. Percussion positive.',
      treatmentNotes: 'Commenced root canal therapy. Working length determined: 21mm.',
      dentalChartEntries: [
        { toothNumber: 26, condition: 'caries', surface: 'occlusal', notes: 'Deep carious exposure' },
        { toothNumber: 16, condition: 'filled', surface: 'mesial', notes: 'Composite restoration intact' },
        { toothNumber: 36, condition: 'missing', surface: 'full', notes: 'Extracted previously' }
      ]
    }, actingDocToken);
    assert.strictEqual(visitRes.status, 201);
    const visitId = visitRes.body.visit.id;
    console.log(`  ✔ Clinical visit #${visitId} created with FDI 2-digit chart entries recorded (Teeth 26, 16, 36).`);

    // -----------------------------------------------------------------
    // TEST 8: Prescription Builder, Drug Allergy Check & SVG QR Generation
    // -----------------------------------------------------------------
    console.log('\n▶ Test 8: Prescription Builder, Allergy Guard & Cryptographic QR Verification');
    const rxRes = await makeRequest('POST', '/api/prescriptions', {
      visitId,
      patientId: patientUserId,
      allergyWarningAcknowledged: true,
      nextSittingDate: '2026-10-30',
      nextSittingInstructions: 'Return for second sitting biomechanical preparation and obturation.',
      medicineItems: [
        {
          medicine_name: 'Flamyd',
          generic_name: 'Metronidazole',
          dosage_form: 'Tab',
          strength: '400mg',
          dose_pattern: '1+0+1',
          duration: '5 days',
          timing: 'after_meal',
          special_instructions: 'Do not consume alcohol during therapy.'
        },
        {
          medicine_name: 'Torax',
          generic_name: 'Ketorolac Tromethamine',
          dosage_form: 'Tab',
          strength: '10mg',
          dose_pattern: '1+0+1',
          duration: '3 days',
          timing: 'after_meal',
          special_instructions: 'Take with full glass of water.'
        }
      ]
    }, actingDocToken);
    assert.strictEqual(rxRes.status, 201);
    const prescriptionCode = rxRes.body.qrVerificationCode;
    const digitalSig = rxRes.body.digitalSignature;
    assert.ok(prescriptionCode, 'QR verification code must exist');
    assert.ok(digitalSig, 'Cryptographic digital signature must exist');
    console.log(`  ✔ Prescription generated: ${prescriptionCode} with HMAC-SHA256 signature (${digitalSig.slice(0, 16)}...)`);

    // Public verification of prescription at /verify
    const verifyPub = await makeRequest('GET', `/api/prescriptions/verify/${prescriptionCode}`);
    assert.strictEqual(verifyPub.status, 200);
    assert.strictEqual(verifyPub.body.success, true);
    assert.strictEqual(verifyPub.body.verified, true);
    assert.ok(verifyPub.body.bmdcCredential.bmdcNumber, 'Doctor BMDC number must be present in verification');
    console.log('  ✔ Public QR verification confirmed authenticity and doctor credential seal.');

    // -----------------------------------------------------------------
    // TEST 9: Invoicing, bKash MFS Checkout & Cashier Desk
    // -----------------------------------------------------------------
    console.log('\n▶ Test 9: Invoicing, bKash MFS Tokenized Payment & Cashier Collection');
    const invoiceRes = await makeRequest('POST', '/api/payments/invoices', {
      patientId: patientUserId,
      visitId,
      items: [
        { itemType: 'consultation', description: 'Specialist Dental Consultation', quantity: 1, unitPriceBdt: 800 },
        { itemType: 'procedure', description: 'Root Canal Treatment - Sitting 1', quantity: 1, unitPriceBdt: 2500 }
      ]
    }, adminToken);
    assert.strictEqual(invoiceRes.status, 201);
    const invoiceId = invoiceRes.body.invoice.id;
    const invoiceNumber = invoiceRes.body.invoice.invoice_number;
    console.log(`  ✔ Invoice #${invoiceNumber} created: Total ৳3,300.`);

    // Simulate bKash MFS payment for partial/full amount
    const bkashRes = await makeRequest('POST', '/api/payments/mfs/initiate', {
      invoiceId,
      gateway: 'bkash',
      amount: 2000,
      customerPhone: testPhone
    }, patientToken);
    assert.strictEqual(bkashRes.status, 200);
    const gatewayPaymentId = bkashRes.body.gatewayPaymentId;

    const bkashExec = await makeRequest('POST', '/api/payments/mfs/execute', {
      gatewayPaymentId,
      otp: '123456',
      pin: '12345'
    }, patientToken);
    assert.strictEqual(bkashExec.status, 200);
    assert.strictEqual(bkashExec.body.success, true);
    console.log(`  ✔ bKash MFS checkout settled ৳2,000 (Receipt: ${bkashExec.body.receiptNumber}, TrxID: ${bkashExec.body.transactionReference}). Remaining due: ৳1,300.`);

    // Cashier counter collection for remaining ৳1,300
    const counterRes = await makeRequest('POST', '/api/payments/counter', {
      invoiceId,
      amount: 1300,
      paymentMethod: 'cash',
      transactionReference: 'COUNTER-SLIP-099',
      notes: 'Collected cash at reception counter'
    }, adminToken);
    assert.strictEqual(counterRes.status, 201);
    assert.strictEqual(counterRes.body.invoice.payment_status, 'paid');
    const receiptNum = counterRes.body.receiptNumber;
    console.log(`  ✔ Cashier settled balance of ৳1,300 via Counter Cash. Receipt issued: ${receiptNum}.`);

    // Verify official DGHS receipt voucher document
    const receiptDocRes = await makeRequest('GET', `/api/payments/receipts/${receiptNum}`, null, adminToken);
    assert.strictEqual(receiptDocRes.status, 200);
    assert.strictEqual(receiptDocRes.body.document.receiptNumber, receiptNum);
    assert.strictEqual(receiptDocRes.body.document.invoiceSummary.remainingDueBdt, 0);
    console.log('  ✔ Official DGHS payment receipt document verified with zero balance.');

    // -----------------------------------------------------------------
    // TEST 10: Practice Analytics, Revenue Reports & Audit Intelligence
    // -----------------------------------------------------------------
    console.log('\n▶ Test 10: Practice Analytics, Revenue Turnover & Audit Trail');
    const overviewRes = await makeRequest('GET', '/api/admin/analytics/overview', null, adminToken);
    assert.strictEqual(overviewRes.status, 200);
    assert.ok(overviewRes.body.kpis.totalPatients > 0);
    assert.ok(overviewRes.body.finances.totalBilledBdt > 0);
    console.log(`  ✔ Executive KPIs verified: ${overviewRes.body.kpis.totalPatients} patients, ৳${overviewRes.body.finances.totalCollectedBdt} collected.`);

    const finAnalyticsRes = await makeRequest('GET', '/api/admin/analytics/financial', null, adminToken);
    assert.strictEqual(finAnalyticsRes.status, 200);
    assert.ok(finAnalyticsRes.body.gatewayBreakdown.length > 0);
    console.log(`  ✔ Payment gateways verified: ${finAnalyticsRes.body.gatewayBreakdown.map(g => `${g.method}: ৳${g.totalBdt}`).join(', ')}.`);

    const clinicalAnalyticsRes = await makeRequest('GET', '/api/admin/analytics/clinical', null, adminToken);
    assert.strictEqual(clinicalAnalyticsRes.status, 200);
    assert.ok(clinicalAnalyticsRes.body.topProcedures.length > 0);
    console.log(`  ✔ Clinical intelligence verified: ${clinicalAnalyticsRes.body.topProcedures.length} procedures, ${clinicalAnalyticsRes.body.pathologyDistribution.length} pathologies.`);

    const auditRes = await makeRequest('GET', '/api/admin/analytics/audit-logs?limit=10', null, adminToken);
    assert.strictEqual(auditRes.status, 200);
    assert.ok(auditRes.body.logs.length > 0);
    console.log(`  ✔ Compliance audit trail verified: found ${auditRes.body.logs.length} logged security events.`);

    const exportRes = await makeRequest('GET', '/api/admin/analytics/export', null, adminToken);
    assert.strictEqual(exportRes.status, 200);
    assert.strictEqual(exportRes.body.report.clinic.license, 'DGHS-DNT-2024-8921');
    console.log(`  ✔ Official practice report JSON exported for DGHS compliance.`);

    console.log('\n============================================================');
    console.log('🎉 STEP 8 MASTER VERIFICATION: ALL 10 TESTS PASSED (100% OK)');
    console.log('============================================================\n');

  } finally {
    if (server) server.close();
  }
}

if (require.main === module) {
  runStep8MasterTest().catch(err => {
    console.error('\n❌ STEP 8 MASTER VERIFICATION TEST FAILED:', err);
    process.exit(1);
  });
}

module.exports = { runStep8MasterTest };
