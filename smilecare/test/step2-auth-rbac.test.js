const assert = require('assert');
const http = require('http');
const app = require('../server');
const db = require('../src/db/connection');
const { isValidBdPhone } = require('../src/services/smsGateway');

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

async function runStep2Tests() {
  console.log('\n============================================================');
  console.log('🧪 RUNNING SMILECARE DENTAL STEP 2: AUTH & RBAC VERIFICATION');
  console.log('============================================================\n');

  // Start test server on random port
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
    // Test 1: Bangladeshi Mobile Number Format Validation
    // -------------------------------------------------------------
    console.log('▶ Test 1: Bangladeshi Mobile Phone (01XXXXXXXXX) Validation');
    assert.strictEqual(isValidBdPhone('01712345678'), true, 'Valid GP number should pass');
    assert.strictEqual(isValidBdPhone('01899998888'), true, 'Valid Robi number should pass');
    assert.strictEqual(isValidBdPhone('01955554444'), true, 'Valid Banglalink number should pass');
    assert.strictEqual(isValidBdPhone('01500000000'), true, 'Valid Teletalk number should pass');
    assert.strictEqual(isValidBdPhone('01212345678'), false, 'Invalid prefix 012 should fail');
    assert.strictEqual(isValidBdPhone('017123456'), false, 'Short number should fail');
    assert.strictEqual(isValidBdPhone('+1234567890'), false, 'Foreign number should fail');
    console.log('  ✔ BD Mobile Regex correctly enforces 11 digits starting with 013-019.');

    // -------------------------------------------------------------
    // Test 2: Patient OTP Request & Registration Flow
    // -------------------------------------------------------------
    console.log('\n▶ Test 2: Patient OTP Request & Registration Flow');
    const testPatientPhone = '017' + Math.floor(10000000 + Math.random() * 90000000);

    const otpRes = await makeRequest('POST', '/api/auth/patient/request-otp', { phone: testPatientPhone });
    assert.strictEqual(otpRes.status, 200, 'OTP request should succeed');
    assert.strictEqual(otpRes.data.success, true);
    assert.ok(otpRes.data.devOtp, 'Development mode should provide OTP for automated test');
    const patientOtp = otpRes.data.devOtp;
    console.log(`  ✔ OTP generated for ${testPatientPhone}: [${patientOtp}]`);

    // Verify OTP (unregistered patient)
    const verifyRes = await makeRequest('POST', '/api/auth/patient/verify-otp', {
      phone: testPatientPhone,
      otp: patientOtp
    });
    assert.strictEqual(verifyRes.status, 200);
    assert.strictEqual(verifyRes.data.isRegistered, false, 'Unregistered user correctly flagged for profile completion');
    console.log('  ✔ OTP successfully verified, prompts patient profile completion.');

    // Register Patient Profile with Clinical Safety Details
    const regRes = await makeRequest('POST', '/api/auth/patient/register', {
      phone: testPatientPhone,
      otp: patientOtp,
      full_name: 'Tareq Rahman',
      date_of_birth: '1992-06-15',
      gender: 'male',
      blood_group: 'B+',
      address_division: 'Dhaka',
      address_district: 'Dhaka',
      address_upazila: 'Mirpur',
      emergency_contact_name: 'Fatema Begum (Spouse)',
      emergency_contact_phone: '01811112222',
      has_diabetes: true,
      allergy_penicillin: true,
      allergy_anesthetics: false,
      surgical_consent_signed: true
    });

    assert.strictEqual(regRes.status, 201, 'Registration should return 201 Created');
    assert.strictEqual(regRes.data.success, true);
    assert.strictEqual(regRes.data.user.role, 'patient');
    const patientCookie = extractCookie(regRes.headers);
    assert.ok(patientCookie, 'Patient should receive secure auth cookie');
    console.log('  ✔ Patient registered with Diabetes & Penicillin allergy flags recorded.');

    // -------------------------------------------------------------
    // Test 3: Patient Profile & Family Member Creation
    // -------------------------------------------------------------
    console.log('\n▶ Test 3: Patient Profile & Family Management (One Account, Multi Profile)');
    const profRes = await makeRequest('GET', '/api/patient/profile', null, { Cookie: patientCookie });
    assert.strictEqual(profRes.status, 200);
    assert.strictEqual(profRes.data.patient.full_name, 'Tareq Rahman');
    assert.strictEqual(profRes.data.patient.medical_history.diabetes, true);
    assert.strictEqual(profRes.data.patient.medical_history.allergies.penicillin, true);
    console.log('  ✔ Clinical medical history correctly parsed from JSON.');

    const addFamilyRes = await makeRequest('POST', '/api/patient/family', {
      full_name: 'Rafi Rahman (Son)',
      relationship: 'child',
      age: 6,
      gender: 'male',
      blood_group: 'B+',
      medical_notes: 'Caries on milk molars'
    }, { Cookie: patientCookie });

    assert.strictEqual(addFamilyRes.status, 201);
    assert.strictEqual(addFamilyRes.data.success, true);
    console.log('  ✔ Child family member profile created under parent account.');

    // -------------------------------------------------------------
    // Test 4: Admin Credentials & Doctor Provisioning
    // -------------------------------------------------------------
    console.log('\n▶ Test 4: Practice Admin Login & Doctor Account Provisioning');
    const adminLoginRes = await makeRequest('POST', '/api/auth/login', {
      identifier: '01700000000',
      password: 'Admin@123456'
    });
    assert.strictEqual(adminLoginRes.status, 200);
    assert.strictEqual(adminLoginRes.data.user.role, 'admin');
    const adminCookie = extractCookie(adminLoginRes.headers);
    console.log('  ✔ Admin logged in successfully.');

    // Admin provisions new doctor
    const testDocPhone = '018' + Math.floor(10000000 + Math.random() * 90000000);
    const testBmdc = 'BMDC-A-' + Math.floor(10000 + Math.random() * 90000);

    const createDocRes = await makeRequest('POST', '/api/admin/doctors', {
      full_name: 'Dr. Shahana Parveen',
      bmdc_number: testBmdc,
      specialty: 'Endodontics',
      degrees: 'BDS, FCPS (Endodontics)',
      phone: testDocPhone,
      email: `dr.${testBmdc.toLowerCase()}@smilecare.bd`,
      consultation_fee_bdt: 1000.00,
      temporary_password: 'Doctor@Initial123'
    }, { Cookie: adminCookie });

    assert.strictEqual(createDocRes.status, 201);
    assert.strictEqual(createDocRes.data.doctor.mustChangePassword, true);
    console.log(`  ✔ Doctor provisioned: ${testBmdc} with mustChangePassword = true.`);

    // -------------------------------------------------------------
    // Test 5: Doctor Login & Mandatory Password Change
    // -------------------------------------------------------------
    console.log('\n▶ Test 5: Doctor First Login & Mandatory Password Change Enforcement');
    const docLoginRes = await makeRequest('POST', '/api/auth/login', {
      identifier: testDocPhone,
      password: 'Doctor@Initial123'
    });
    assert.strictEqual(docLoginRes.status, 200);
    assert.strictEqual(docLoginRes.data.user.role, 'doctor');
    assert.strictEqual(docLoginRes.data.user.mustChangePassword, true);
    const docCookie = extractCookie(docLoginRes.headers);

    // Doctor attempts to access patient queue before changing password
    const queueBlockedRes = await makeRequest('GET', '/api/doctor/queue', null, { Cookie: docCookie });
    assert.strictEqual(queueBlockedRes.status, 403, 'Queue should be blocked when must_change_password is true');
    assert.strictEqual(queueBlockedRes.data.code, 'PASSWORD_CHANGE_REQUIRED');
    console.log('  ✔ Access to clinical queue blocked until temporary password is changed.');

    // Doctor updates password to permanent secure password
    const changePassRes = await makeRequest('POST', '/api/auth/change-password', {
      currentPassword: 'Doctor@Initial123',
      newPassword: 'Doctor@Permanent999'
    }, { Cookie: docCookie });
    assert.strictEqual(changePassRes.status, 200);
    assert.strictEqual(changePassRes.data.success, true);
    console.log('  ✔ Doctor updated password successfully.');

    // Queue now unlocked
    const queueUnlockedRes = await makeRequest('GET', '/api/doctor/queue', null, { Cookie: docCookie });
    assert.strictEqual(queueUnlockedRes.status, 200, 'Queue unlocked after password change');
    console.log('  ✔ Clinical queue now unlocked.');

    // Doctor updates live availability status
    const statusRes = await makeRequest('PATCH', '/api/doctor/status', { status: 'busy' }, { Cookie: docCookie });
    assert.strictEqual(statusRes.status, 200);
    assert.strictEqual(statusRes.data.live_status, 'busy');
    console.log('  ✔ Doctor live status successfully toggled to "busy".');

    // -------------------------------------------------------------
    // Test 6: Role-Based Access Control (RBAC) Enforcement
    // -------------------------------------------------------------
    console.log('\n▶ Test 6: Strict RBAC Cross-Portal Boundary Verification');
    
    // A) Patient token tries to access Doctor clinical workspace
    const pTryDoc = await makeRequest('GET', '/api/doctor/profile', null, { Cookie: patientCookie });
    assert.strictEqual(pTryDoc.status, 403, 'Patient calling Doctor API must receive 403 Forbidden');
    console.log('  ✔ RBAC Guard: Patient cannot access Doctor API (HTTP 403).');

    // B) Patient token tries to access Admin provisioning
    const pTryAdmin = await makeRequest('GET', '/api/admin/doctors', null, { Cookie: patientCookie });
    assert.strictEqual(pTryAdmin.status, 403, 'Patient calling Admin API must receive 403 Forbidden');
    console.log('  ✔ RBAC Guard: Patient cannot access Admin API (HTTP 403).');

    // C) Doctor token tries to access Admin doctor provisioning
    const dTryAdmin = await makeRequest('POST', '/api/admin/doctors', {}, { Cookie: docCookie });
    assert.strictEqual(dTryAdmin.status, 403, 'Doctor calling Admin API must receive 403 Forbidden');
    console.log('  ✔ RBAC Guard: Doctor cannot access Admin provisioning (HTTP 403).');

    // D) Doctor token tries to manage patient family account
    const dTryPatient = await makeRequest('POST', '/api/patient/family', {}, { Cookie: docCookie });
    assert.strictEqual(dTryPatient.status, 403, 'Doctor calling Patient Family API must receive 403 Forbidden');
    console.log('  ✔ RBAC Guard: Doctor cannot manage Patient family profiles (HTTP 403).');

    // E) Anonymous request without credentials
    const anonTry = await makeRequest('GET', '/api/patient/profile');
    assert.strictEqual(anonTry.status, 401, 'Unauthenticated request must receive 401 Unauthorized');
    console.log('  ✔ RBAC Guard: Anonymous request blocked (HTTP 401).');

    console.log('\n============================================================');
    console.log('🎉 ALL STEP 2 AUTOMATED INTEGRATION TESTS PASSED (100% OK)');
    console.log('============================================================\n');

  } finally {
    if (server) {
      server.close();
    }
  }
}

if (require.main === module) {
  runStep2Tests().catch((err) => {
    console.error('❌ Test Failure:', err);
    process.exit(1);
  });
}

module.exports = { runStep2Tests };
