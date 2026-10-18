const assert = require('assert');
const http = require('http');
const express = require('express');
const cookieParser = require('cookie-parser');
const db = require('../src/db/connection');
const { runMigrations } = require('../src/db/migrate');
const prescriptionService = require('../src/services/prescriptionService');
const clinicalService = require('../src/services/clinicalService');
const authService = require('../src/services/authService');
const authRoutes = require('../src/routes/authRoutes');
const prescriptionRoutes = require('../src/routes/prescriptionRoutes');
const clinicalRoutes = require('../src/routes/clinicalRoutes');

async function runStep5Tests() {
  console.log('\n============================================================');
  console.log('🧪 RUNNING SMILECARE DENTAL STEP 5: PRESCRIPTIONS & RECEIPTS');
  console.log('============================================================\n');

  runMigrations();

  // Spin up test server
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/auth', authRoutes);
  app.use('/api/clinical', clinicalRoutes);
  app.use('/api/prescriptions', prescriptionRoutes);

  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;
  console.log(`[TEST SERVER] Running on ${baseUrl}`);

  try {
    // -------------------------------------------------------------------------
    // Setup Test Actors: Doctor with BMDC & Patient with Penicillin Allergy
    // -------------------------------------------------------------------------
    const docLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: '01811112222', password: 'Doctor@123' })
    });
    const docLogin = await docLoginRes.json();
    const docToken = docLogin.token;
    const docUserId = docLogin.user.id;

    // Create a patient with documented Penicillin & Aspirin allergy
    const patientPhone = `017${Math.floor(10000000 + Math.random() * 90000000)}`;
    const otpRes = await fetch(`${baseUrl}/api/auth/patient/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: patientPhone })
    }).then(r => r.json());
    const devOtp = otpRes.devOtp;

    await fetch(`${baseUrl}/api/auth/patient/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: patientPhone, otp: devOtp })
    });

    const regRes = await fetch(`${baseUrl}/api/auth/patient/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone: patientPhone,
        otp: devOtp,
        full_name: 'Rafiqul Islam',
        date_of_birth: '1985-06-15',
        gender: 'male',
        blood_group: 'B+',
        address_division: 'Dhaka',
        address_district: 'Dhaka',
        emergency_contact_name: 'Nasrin Sultana',
        emergency_contact_phone: '01899887766',
        has_diabetes: true,
        has_bleeding_disorder: true,
        allergy_penicillin: true,
        allergy_aspirin: true,
        surgical_consent_signed: true
      })
    }).then(r => r.json());

    const patientUserId = regRes.user.id;
    const patientToken = regRes.token;

    // Create a clinical visit for this patient
    const proc = clinicalService.listProcedures()[0]; // Root Canal Treatment
    const docId = docLogin.doctorProfile?.id || docLogin.user?.doctorId || 1;
    const visit = clinicalService.createVisit({
      doctorId: docId,
      patientId: patientUserId,
      chiefComplaint: 'Severe spontaneous throbbing pain in lower left molar',
      examinationNotes: 'Deep occlusal dentinal caries, non-vital on electric pulp test',
      diagnosis: 'Irreversible Pulpitis tooth #36',
      procedureId: proc.id
    });
    const visitId = visit.id;

    // -------------------------------------------------------------------------
    // TEST 1: Pharmaceutical Formulary Lookup
    // -------------------------------------------------------------------------
    console.log('▶ Test 1: Master Pharmaceutical Formulary Listing & Search');
    const medsRes = await fetch(`${baseUrl}/api/prescriptions/medicines?search=amox`, {
      headers: { 'Authorization': `Bearer ${docToken}` }
    });
    const medsData = await medsRes.json();
    assert.strictEqual(medsData.success, true);
    assert.ok(medsData.medicines.length > 0, 'Should find Amoxicillin based medicines');
    assert.ok(medsData.medicines.some(m => m.brand_name === 'Moxacil' || m.brand_name === 'Fimoxyl'));
    console.log('  ✔ Successfully retrieved formulary medicines matching query.');

    // -------------------------------------------------------------------------
    // TEST 2: Drug Allergy Safety Warning Engine (Penicillin + Aspirin + Bleeding)
    // -------------------------------------------------------------------------
    console.log('▶ Test 2: Drug Allergy & Bleeding Risk Cross-Check Engine');
    const checkRes = await fetch(`${baseUrl}/api/prescriptions/check-allergies`, {
      method: 'POST',
      headers: { 
        'Authorization': `Bearer ${docToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        patientId: patientUserId,
        medicineItems: [
          { brand_name: 'Moxacil', generic_name: 'Amoxicillin', known_allergy_triggers: 'penicillin' },
          { brand_name: 'Torax', generic_name: 'Ketorolac Tromethamine', known_allergy_triggers: 'nsaid,aspirin' }
        ]
      })
    });
    const checkData = await checkRes.json();
    assert.strictEqual(checkData.success, true);
    assert.strictEqual(checkData.hasWarning, true);
    assert.strictEqual(checkData.hasCritical, true);
    assert.ok(checkData.warnings.some(w => w.allergen.includes('Penicillin')), 'Should flag Penicillin allergy');
    assert.ok(checkData.warnings.some(w => w.allergen.includes('Aspirin')), 'Should flag Aspirin/NSAID allergy');
    assert.ok(checkData.warnings.some(w => w.allergen.includes('Bleeding')), 'Should flag Bleeding risk for NSAID');
    console.log(`  ✔ Cross-check accurately flagged ${checkData.warnings.length} critical safety conflicts.`);

    // -------------------------------------------------------------------------
    // TEST 3: Prescription Creation with BD Dose Pattern & Strict Override Enforcement
    // -------------------------------------------------------------------------
    console.log('▶ Test 3: Prescription Issue with BD Dose Pattern & Override Enforcement');
    // Attempting to issue conflicting meds without acknowledging must fail
    const unacknowledgedRes = await fetch(`${baseUrl}/api/prescriptions`, {
      method: 'POST',
      headers: { 
        'Authorization': `Bearer ${docToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        visitId,
        patientId: patientUserId,
        medicineItems: [
          { medicine_name: 'Moxacil', generic_name: 'Amoxicillin', dosage_form: 'Cap', strength: '500mg', dose_pattern: '1+0+1', duration: '5 days', timing: 'after_meal' }
        ],
        allergyWarningAcknowledged: false
      })
    });
    const unackData = await unacknowledgedRes.json();
    assert.strictEqual(unackData.success, false);
    assert.ok(unackData.error.includes('ALLERGY WARNING'), 'Should reject without doctor override acknowledgement');
    console.log('  ✔ Blocked unauthorized prescription issuance with active drug allergy conflict.');

    // Now issue safely with safe dental medications (Ace Plus + Flamyd + Hexicord)
    const safeRxRes = await fetch(`${baseUrl}/api/prescriptions`, {
      method: 'POST',
      headers: { 
        'Authorization': `Bearer ${docToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        visitId,
        patientId: patientUserId,
        medicineItems: [
          { medicine_name: 'Ace Plus', generic_name: 'Paracetamol + Caffeine', dosage_form: 'Tab', strength: '500mg+65mg', dose_pattern: '1+0+1', duration: '3 days', timing: 'after_meal', special_instructions: 'Take for pain' },
          { medicine_name: 'Flamyd', generic_name: 'Metronidazole', dosage_form: 'Tab', strength: '400mg', dose_pattern: '1+1+1', duration: '5 days', timing: 'after_meal', special_instructions: 'Avoid alcohol' },
          { medicine_name: 'Hexicord', generic_name: 'Chlorhexidine 0.2%', dosage_form: 'Mouthwash', strength: '0.2%', dose_pattern: '0+0+1', duration: '7 days', timing: 'at_bedtime', special_instructions: 'Rinse for 60 seconds' }
        ],
        allergyWarningAcknowledged: true,
        nextSittingDate: '2026-10-25',
        nextSittingInstructions: 'Come for Root Canal Sitting #2 (Obturation). Eat meal beforehand.',
        billingData: {
          procedureFee: 3500,
          discountBdt: 300,
          paidAmountBdt: 4000,
          paymentMethod: 'bkash',
          transactionReference: 'TRX99887766'
        }
      })
    });
    const safeRxData = await safeRxRes.json();
    assert.strictEqual(safeRxData.success, true);
    assert.strictEqual(safeRxData.version, 1);
    assert.ok(safeRxData.qrVerificationCode.startsWith('SCD-RX-'));
    assert.ok(safeRxData.digitalSignature.startsWith('BMDC-SEAL-'));
    assert.strictEqual(safeRxData.invoice.paid_amount_bdt, 4000);
    const rxId = safeRxData.prescriptionId;
    console.log(`  ✔ Prescription & visit invoice v1 issued successfully. QR Code: [${safeRxData.qrVerificationCode}]`);

    // -------------------------------------------------------------------------
    // TEST 4: Unified Visit Document Compilation & Bilingual Instructions
    // -------------------------------------------------------------------------
    console.log('▶ Test 4: Unified Visit Document Compilation & Bilingual Instructions');
    const docRes = await fetch(`${baseUrl}/api/prescriptions/${rxId}/document`, {
      headers: { 'Authorization': `Bearer ${docToken}` }
    });
    const docData = await docRes.json();
    assert.strictEqual(docData.success, true);
    const d = docData.document;

    // Verify all 9 required sections
    assert.ok(d.clinic.name.includes('SmileCare Dental'), 'Section 1: Clinic Header');
    assert.ok(d.doctor.bmdcNumber.startsWith('BMDC-'), 'Section 1: Doctor BMDC Reg');
    assert.strictEqual(d.patient.name, 'Rafiqul Islam', 'Section 2: Patient Details');
    assert.ok(d.visit.chiefComplaint && d.visit.diagnosis, 'Section 3: Chief Complaint & Diagnosis');
    assert.strictEqual(d.prescription.items.length, 3, 'Section 4: Rx Items List');
    assert.strictEqual(d.prescription.items[0].dosePattern, '1+0+1', 'BD Dose Pattern 1+0+1');
    assert.strictEqual(d.prescription.nextSittingDate, '2026-10-25', 'Section 5: Next Sitting Date');
    assert.ok(d.equipment.length > 0, 'Section 6: Required Equipment Checklist');
    assert.ok(d.visit.preOpInstructions.bn && d.visit.postOpInstructions.bn, 'Section 7: Bangla Instructions');
    assert.ok(d.billing.invoiceNumber.startsWith('INV-'), 'Section 8: Itemized Billing Invoice');
    assert.ok(d.prescription.qrSvg.includes('<svg'), 'Section 9: Embedded SVG QR Code');
    console.log('  ✔ All 9 mandatory clinical & billing sections verified in Unified Visit Document.');

    // -------------------------------------------------------------------------
    // TEST 5: Immutable Versioning (v1 -> v2 Audit Trail)
    // -------------------------------------------------------------------------
    console.log('▶ Test 5: Prescription Versioning & Audit Trail (v1 -> v2)');
    const v2Res = await fetch(`${baseUrl}/api/prescriptions`, {
      method: 'POST',
      headers: { 
        'Authorization': `Bearer ${docToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        visitId,
        patientId: patientUserId,
        medicineItems: [
          { medicine_name: 'Ace Plus', generic_name: 'Paracetamol', dosage_form: 'Tab', strength: '500mg', dose_pattern: '1+1+1', duration: '5 days', timing: 'after_meal' }
        ],
        allergyWarningAcknowledged: true,
        overrideReason: 'Extended analgesics due to lingering sensitivity',
        billingData: {
          procedureFee: 3500,
          discountBdt: 300,
          paidAmountBdt: 4000
        }
      })
    });
    const v2Data = await v2Res.json();
    assert.strictEqual(v2Data.success, true);
    assert.strictEqual(v2Data.version, 2, 'Version should increment to 2');

    // Check version history endpoint
    const historyRes = await fetch(`${baseUrl}/api/prescriptions/visit/${visitId}/versions`, {
      headers: { 'Authorization': `Bearer ${docToken}` }
    });
    const historyData = await historyRes.json();
    assert.strictEqual(historyData.success, true);
    assert.strictEqual(historyData.versions.length, 2, 'Should have exactly 2 versions');
    assert.strictEqual(historyData.versions[0].version, 2);
    assert.strictEqual(historyData.versions[0].is_current, 1);
    assert.strictEqual(historyData.versions[1].version, 1);
    assert.strictEqual(historyData.versions[1].is_current, 0, 'Previous version must be marked inactive');
    console.log('  ✔ Prescription versioning verified: v1 safely archived, v2 published with full audit.');

    // -------------------------------------------------------------------------
    // TEST 6: Public Unauthenticated QR Code Digital Verification
    // -------------------------------------------------------------------------
    console.log('▶ Test 6: Public QR Code Digital Verification Endpoint');
    const verifyPubRes = await fetch(`${baseUrl}/api/prescriptions/verify/${v2Data.qrVerificationCode}`);
    const verifyPubData = await verifyPubRes.json();
    assert.strictEqual(verifyPubData.success, true);
    assert.strictEqual(verifyPubData.verified, true);
    assert.ok(verifyPubData.bmdcCredential.doctorName.includes('Dr.'));
    assert.ok(verifyPubData.bmdcCredential.bmdcNumber.startsWith('BMDC-'));
    assert.strictEqual(verifyPubData.version, 'v2');
    console.log('  ✔ Public QR Verification returned authenticated doctor credential and prescription status.');

    // -------------------------------------------------------------------------
    // TEST 7: Patient Portal "My Records" EHR Integration
    // -------------------------------------------------------------------------
    console.log('▶ Test 7: Patient Portal "My Records" EHR Prescription Retrieval');
    const ptRxRes = await fetch(`${baseUrl}/api/prescriptions/patient/${patientUserId}`, {
      headers: { 'Authorization': `Bearer ${patientToken}` }
    });
    const ptRxData = await ptRxRes.json();
    assert.strictEqual(ptRxData.success, true);
    assert.strictEqual(ptRxData.prescriptions.length, 1);
    assert.strictEqual(ptRxData.prescriptions[0].version, 2);
    assert.strictEqual(ptRxData.prescriptions[0].items.length, 1);
    console.log('  ✔ Patient retrieved authentic EHR prescription and invoice records.');

    console.log('\n============================================================');
    console.log('🎉 ALL STEP 5 PRESCRIPTION & RECEIPT TESTS PASSED (100% OK)');
    console.log('============================================================\n');

  } finally {
    server.close();
  }
}

runStep5Tests().catch(err => {
  console.error('\n❌ STEP 5 TEST RUNNER FAILED:', err);
  process.exit(1);
});
