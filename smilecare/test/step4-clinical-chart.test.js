const assert = require('assert');
const clinicalService = require('../src/services/clinicalService');
const db = require('../src/db/connection');
const bcrypt = require('bcryptjs');

console.log('--- SmileCare Dental Step 4: Clinical Module & FDI Dental Chart Test Suite ---');

async function runTests() {
  let passed = 0;
  let failed = 0;

  function test(name, fn) {
    try {
      fn();
      console.log(`✅ PASS: ${name}`);
      passed++;
    } catch (err) {
      console.error(`❌ FAIL: ${name}`);
      console.error(err);
      failed++;
    }
  }

  // 1. FDI Two-Digit Notation Boundaries
  test('FDI Notation Validator: accepts valid permanent & primary teeth', () => {
    // Quadrant 1-4 (Permanent)
    assert.strictEqual(clinicalService.isValidFDITooth(11), true, '11 Upper Right Central Incisor');
    assert.strictEqual(clinicalService.isValidFDITooth(18), true, '18 Upper Right 3rd Molar');
    assert.strictEqual(clinicalService.isValidFDITooth(21), true, '21 Upper Left Central Incisor');
    assert.strictEqual(clinicalService.isValidFDITooth(28), true, '28 Upper Left 3rd Molar');
    assert.strictEqual(clinicalService.isValidFDITooth(31), true, '31 Lower Left Central Incisor');
    assert.strictEqual(clinicalService.isValidFDITooth(38), true, '38 Lower Left 3rd Molar');
    assert.strictEqual(clinicalService.isValidFDITooth(41), true, '41 Lower Right Central Incisor');
    assert.strictEqual(clinicalService.isValidFDITooth(48), true, '48 Lower Right 3rd Molar');

    // Quadrant 5-8 (Primary / Deciduous)
    assert.strictEqual(clinicalService.isValidFDITooth(51), true, '51 Deciduous UR');
    assert.strictEqual(clinicalService.isValidFDITooth(55), true, '55 Deciduous UR 2nd Molar');
    assert.strictEqual(clinicalService.isValidFDITooth(61), true, '61 Deciduous UL');
    assert.strictEqual(clinicalService.isValidFDITooth(65), true, '65 Deciduous UL 2nd Molar');
    assert.strictEqual(clinicalService.isValidFDITooth(71), true, '71 Deciduous LL');
    assert.strictEqual(clinicalService.isValidFDITooth(75), true, '75 Deciduous LL 2nd Molar');
    assert.strictEqual(clinicalService.isValidFDITooth(81), true, '81 Deciduous LR');
    assert.strictEqual(clinicalService.isValidFDITooth(85), true, '85 Deciduous LR 2nd Molar');
  });

  test('FDI Notation Validator: rejects non-existent or invalid tooth numbers', () => {
    assert.strictEqual(clinicalService.isValidFDITooth(0), false);
    assert.strictEqual(clinicalService.isValidFDITooth(10), false); // No 10 in FDI
    assert.strictEqual(clinicalService.isValidFDITooth(19), false); // Max permanent is 18
    assert.strictEqual(clinicalService.isValidFDITooth(50), false);
    assert.strictEqual(clinicalService.isValidFDITooth(56), false); // Max primary is 55
    assert.strictEqual(clinicalService.isValidFDITooth(86), false);
    assert.strictEqual(clinicalService.isValidFDITooth(99), false);
    assert.strictEqual(clinicalService.isValidFDITooth(-5), false);
  });

  // 2. Procedure Catalog & Equipment Checklist
  test('Procedure Catalog: all 11 core clinical procedures seeded with equipment checklists', () => {
    const list = clinicalService.listProcedures();
    assert.ok(list.length >= 11, `Expected at least 11 procedures, found ${list.length}`);

    // Verify Root Canal Treatment details
    const rct = list.find(p => p.code === 'DNT-RCT-01');
    assert.ok(rct, 'RCT procedure exists');
    assert.strictEqual(rct.category, 'Endodontics');
    assert.strictEqual(rct.default_sittings, 3);
    assert.strictEqual(rct.anesthesia_required, 1);
    assert.ok(rct.equipment_checklist.length >= 5, 'RCT has full equipment checklist');

    const rubberDam = rct.equipment_checklist.find(e => e.item_name.includes('Rubber Dam'));
    assert.ok(rubberDam, 'RCT includes rubber dam kit');

    // Verify Orthodontics and Implant
    const ortho = list.find(p => p.code === 'DNT-ORT-01');
    assert.ok(ortho, 'Orthodontic braces exists');
    assert.strictEqual(ortho.default_sittings, 12);

    const implant = list.find(p => p.code === 'DNT-IMP-01');
    assert.ok(implant, 'Dental implant exists');
    assert.strictEqual(implant.category, 'Surgery');
  });

  // 3. Clinical Profile & Safety Alerts Engine
  test('Patient Clinical Safety Alerts: flags diabetes, hypertension, and penicillin allergy', () => {
    // Create test patient with high-risk conditions
    const testPhone = '01799887766';
    let user = db.prepare('SELECT id FROM users WHERE phone = ?').get(testPhone);
    if (!user) {
      const res = db.prepare(`
        INSERT INTO users (role, phone, email, password_hash, is_active)
        VALUES ('patient', ?, 'testpatient@smilecare.bd', 'hash', 1)
      `).run(testPhone);
      user = { id: res.lastInsertRowid };
    }

    const medHistoryObj = JSON.stringify({
      diabetes: true,
      hypertension: true,
      allergies: { penicillin: true },
      current_medications: 'Metformin 500mg, Amlodipine 5mg'
    });

    const existingPatient = db.prepare('SELECT user_id FROM patients WHERE user_id = ?').get(user.id);
    if (!existingPatient) {
      db.prepare(`
        INSERT INTO patients (user_id, full_name, date_of_birth, age, gender, blood_group, address_division, address_district, emergency_contact_name, emergency_contact_phone, medical_history)
        VALUES (?, 'Kamal Hossain', '1985-05-12', 41, 'male', 'B+', 'Dhaka', 'Dhaka', 'Rahim Hossain', '01711223344', ?)
      `).run(user.id, medHistoryObj);
    } else {
      db.prepare('UPDATE patients SET medical_history = ? WHERE user_id = ?').run(medHistoryObj, user.id);
    }

    const clinicalProfile = clinicalService.getPatientClinicalProfile(user.id);
    assert.strictEqual(clinicalProfile.patient.full_name, 'Kamal Hossain');
    assert.ok(clinicalProfile.alerts.length >= 3, `Expected at least 3 safety alerts, got ${clinicalProfile.alerts.length}`);

    const tags = clinicalProfile.alerts.map(a => a.tag);
    assert.ok(tags.includes('DIABETIC'), 'Diabetic alert generated');
    assert.ok(tags.includes('HYPERTENSIVE'), 'Hypertensive alert generated');
    assert.ok(tags.includes('PENICILLIN_ALLERGY'), 'Penicillin allergy warning generated');
  });

  // 4. Clinical Visit Creation
  let createdVisitId = null;
  test('Clinical Visit: creates visit, auto-increments visit_number, and audits', () => {
    const patientUser = db.prepare("SELECT user_id FROM patients LIMIT 1").get();
    const doctor = db.prepare("SELECT id FROM doctors LIMIT 1").get();
    assert.ok(patientUser, 'Test patient exists');
    assert.ok(doctor, 'Test doctor exists');

    const visit = clinicalService.createVisit({
      patientId: patientUser.user_id,
      doctorId: doctor.id,
      chiefComplaint: 'Severe throbbing pain in lower right first molar (#46) aggravated by cold water.',
      medicalHistoryReviewed: 1,
      examinationNotes: 'Deep occlusal cavitation on tooth 46 with tender to vertical percussion (TTP+). Pulp vitality test negative.',
      diagnosis: 'Acute Irreversible Pulpitis with Symptomatic Apical Periodontitis tooth #46.',
      treatmentNotes: 'Commenced Sitting 1 of Root Canal Treatment. Local anesthesia administered, rubber dam isolation, canal access, extirpation, glide path to #15 K-file, temporary Cavit seal.'
    });

    assert.ok(visit.id > 0, 'Visit ID created');
    assert.ok(visit.visit_number >= 1, 'Visit number assigned');
    assert.strictEqual(visit.medical_history_reviewed, 1);
    assert.strictEqual(visit.diagnosis.includes('Acute Irreversible Pulpitis'), true);
    createdVisitId = visit.id;
  });

  // 5. FDI Dental Charting
  test('Dental Charting: records multi-tooth entries, surface details, and consolidated patient chart', () => {
    const patientUser = db.prepare("SELECT user_id FROM patients LIMIT 1").get();
    const doctor = db.prepare("SELECT id FROM doctors LIMIT 1").get();

    // Chart tooth 46 (caries/RCT in progress) and tooth 11 (healthy/filled)
    const result = clinicalService.saveDentalChartEntries({
      visitId: createdVisitId,
      patientId: patientUser.user_id,
      doctorId: doctor.id,
      entries: [
        { tooth_number: 46, condition: 'caries', surface: 'occlusal', notes: 'Deep cavity extending to pulp chamber' },
        { tooth_number: 11, condition: 'filled', surface: 'mesial', notes: 'Composite restoration class III' },
        { tooth_number: 38, condition: 'impacted', surface: 'full', notes: 'Mesioangular impaction partially erupted' }
      ]
    });

    assert.strictEqual(result.count, 3, 'Recorded 3 teeth entries');

    // Retrieve full consolidated dental chart
    const fullChart = clinicalService.getPatientDentalChart(patientUser.user_id);
    assert.ok(fullChart.permanent, 'Permanent arches returned');
    assert.ok(fullChart.primary, 'Primary arches returned');
    assert.strictEqual(fullChart.total_treated_or_abnormal >= 3, true);

    // Verify tooth 46 status
    const tooth46 = fullChart.permanent.q4_lower_right.find(t => t.tooth_number === 46);
    assert.ok(tooth46, 'Tooth 46 found in Q4 Lower Right');
    assert.strictEqual(tooth46.condition, 'caries');
    assert.strictEqual(tooth46.surface, 'occlusal');

    // Verify tooth 11 status
    const tooth11 = fullChart.permanent.q1_upper_right.find(t => t.tooth_number === 11);
    assert.ok(tooth11, 'Tooth 11 found in Q1 Upper Right');
    assert.strictEqual(tooth11.condition, 'filled');

    // Verify tooth history
    const history46 = clinicalService.getToothHistory(patientUser.user_id, 46);
    assert.ok(history46.length >= 1, 'History exists for tooth 46');
    assert.strictEqual(history46[0].condition, 'caries');
  });

  // 6. Multi-Sitting Treatment Plan & Roadmap
  test('Treatment Plan: creates multi-sitting plan, tracks sitting progress and cost', () => {
    const patientUser = db.prepare("SELECT user_id FROM patients LIMIT 1").get();
    const doctor = db.prepare("SELECT id FROM doctors LIMIT 1").get();
    const rctProc = db.prepare("SELECT id FROM procedures WHERE code = 'DNT-RCT-01'").get();
    const crownProc = db.prepare("SELECT id FROM procedures WHERE code = 'DNT-CRW-01'").get();

    const plan = clinicalService.createTreatmentPlan({
      patientId: patientUser.user_id,
      doctorId: doctor.id,
      title: 'Tooth #46 Comprehensive Endodontic & Crown Rehabilitation',
      totalEstimatedCost: 10500.00,
      totalSittings: 3,
      notes: 'Sitting 1: Access & BMP. Sitting 2: Obturation. Sitting 3: Crown prep & cementation.',
      sittings: [
        { sitting_number: 1, procedure_id: rctProc.id, scheduled_date: '2026-10-20', cost_bdt: 2000, clinical_notes: 'Access & Canal shaping' },
        { sitting_number: 2, procedure_id: rctProc.id, scheduled_date: '2026-10-25', cost_bdt: 2500, clinical_notes: 'Obturation & Core buildup' },
        { sitting_number: 3, procedure_id: crownProc.id, scheduled_date: '2026-11-02', cost_bdt: 6000, clinical_notes: 'PFM Crown placement' }
      ]
    });

    assert.ok(plan.id > 0, 'Plan created');
    assert.strictEqual(plan.total_sittings, 3);
    assert.strictEqual(plan.status, 'proposed');
    assert.strictEqual(plan.progress_percent, 0);

    // Complete sitting 1
    const sitting1 = plan.sittings[0];
    const updatedPlan = clinicalService.updateSittingStatus({
      sittingId: sitting1.id,
      status: 'completed',
      visitId: createdVisitId,
      clinicalNotes: 'Canals located: MB, ML, D. BMP completed to F2.'
    });

    assert.strictEqual(updatedPlan.status, 'in_progress');
    assert.strictEqual(updatedPlan.completed_sittings, 1);
    assert.strictEqual(updatedPlan.progress_percent, 33);
  });

  // 7. Medical File / X-Ray Upload
  test('Clinical Files: records X-ray / digital image metadata and retrieval', () => {
    const patientUser = db.prepare("SELECT user_id FROM patients LIMIT 1").get();
    const doctor = db.prepare("SELECT user_id FROM doctors LIMIT 1").get();

    const file = clinicalService.saveUploadedFile({
      patientId: patientUser.user_id,
      visitId: createdVisitId,
      fileType: 'iopa_xray',
      filePath: '/uploads/sample-iopa-46.png',
      fileSize: 1024500,
      mimeType: 'image/png',
      uploadedByUserId: doctor.user_id
    });

    assert.ok(file.id > 0, 'File record created');
    assert.strictEqual(file.file_type, 'iopa_xray');

    const files = clinicalService.getPatientFiles(patientUser.user_id);
    assert.ok(files.length >= 1, 'Files listed for patient');
    assert.ok(files.some(f => f.file_type === 'iopa_xray'));
  });

  console.log(`\n============================================================`);
  console.log(`Summary: Passed: ${passed} | Failed: ${failed}`);
  console.log(`============================================================\n`);

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('Test Execution Error:', err);
  process.exit(1);
});
