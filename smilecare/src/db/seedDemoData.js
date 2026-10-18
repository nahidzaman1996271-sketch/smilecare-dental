/**
 * SmileCare Dental Clinic (Bangladesh)
 * Comprehensive Demo Seed Script
 * Pre-populates realistic clinical, dental chart, prescription, billing & audit data
 */

const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const db = require('./connection');
const config = require('../config');
const { generateQrSvg } = require('../utils/qrCodeGenerator');

function seedDemoData() {
  console.log('[Seed] Seeding realistic Bangladesh dental clinical data...');

  const passwordHash = bcrypt.hashSync('Doctor@123', 10);
  const patientHash = bcrypt.hashSync('Patient@123', 10);
  const adminUser = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();
  const adminId = adminUser ? adminUser.id : 1;

  db.transaction(() => {
    // -------------------------------------------------------------
    // 1. DOCTORS & CREDENTIALS
    // -------------------------------------------------------------
    const doctorsData = [
      {
        phone: '01811112222',
        email: 'dr.tanvir@smilecare.bd',
        name: 'Dr. Tanvir Ahmed',
        bmdc: 'BMDC-A-48921',
        degrees: 'BDS (DU), FCPS (Oral & Maxillofacial Surgery)',
        specialty: 'Oral & Maxillofacial Surgery',
        exp: 9,
        fee: 800.00,
        bio: 'Senior Consultant Oral & Maxillofacial Surgeon specializing in surgical extractions, impactions, and dental implants.',
        live_status: 'available'
      },
      {
        phone: '01722223333',
        email: 'dr.nusrat@smilecare.bd',
        name: 'Dr. Nusrat Jahan',
        bmdc: 'BMDC-A-51204',
        degrees: 'BDS (CU), MS (Orthodontics & Dentofacial Orthopedics)',
        specialty: 'Orthodontics',
        exp: 7,
        fee: 1000.00,
        bio: 'Orthodontic Specialist focusing on clear aligners, ceramic self-ligating braces, and smile aesthetics.',
        live_status: 'available'
      },
      {
        phone: '01933334444',
        email: 'dr.arifur@smilecare.bd',
        name: 'Dr. Arifur Rahman',
        bmdc: 'BMDC-A-39844',
        degrees: 'BDS (BSMMU), FCPS (Conservative Dentistry & Endodontics)',
        specialty: 'Endodontics',
        exp: 11,
        fee: 900.00,
        bio: 'Chief Endodontist with mastery in microscopic single-visit root canal therapy and aesthetic composite restorations.',
        live_status: 'available'
      }
    ];

    const doctorIds = [];
    const doctorUserIds = [];

    for (const d of doctorsData) {
      let user = db.prepare('SELECT id FROM users WHERE phone = ?').get(d.phone);
      let userId;
      if (!user) {
        const uRes = db.prepare(`
          INSERT INTO users (role, phone, email, password_hash, is_active, must_change_password)
          VALUES ('doctor', ?, ?, ?, 1, 0)
        `).run(d.phone, d.email, passwordHash);
        userId = uRes.lastInsertRowid;
      } else {
        userId = user.id;
        db.prepare('UPDATE users SET is_active = 1, must_change_password = 0 WHERE id = ?').run(userId);
      }

      let doc = db.prepare('SELECT id FROM doctors WHERE user_id = ?').get(userId);
      let docId;
      if (!doc) {
        const dRes = db.prepare(`
          INSERT INTO doctors (user_id, full_name, bmdc_number, degrees, specialty, experience_years, consultation_fee_bdt, languages, bio, live_status)
          VALUES (?, ?, ?, ?, ?, ?, ?, 'Bengali, English', ?, ?)
        `).run(userId, d.name, d.bmdc, d.degrees, d.specialty, d.exp, d.fee, d.bio, d.live_status);
        docId = dRes.lastInsertRowid;
      } else {
        docId = doc.id;
      }
      doctorIds.push(docId);
      doctorUserIds.push(userId);

      // Seed weekly schedules (Sat to Thu: 10:00 to 18:00, lunch break 13:00 to 14:00)
      const insertSched = db.prepare(`
        INSERT OR IGNORE INTO schedules (doctor_id, day_of_week, shift_start, shift_end, slot_duration_mins, break_start, break_end, is_active)
        VALUES (?, ?, '10:00', '18:00', 30, '13:00', '14:00', 1)
      `);
      for (const day of [6, 0, 1, 2, 3, 4]) {
        insertSched.run(docId, day);
      }
    }

    // -------------------------------------------------------------
    // 2. PATIENTS & FAMILY DEPENDENTS
    // -------------------------------------------------------------
    const patientsData = [
      {
        phone: '01712345678',
        email: 'kamal.hossain@gmail.com',
        name: 'Md. Kamal Hossain',
        dob: '1986-04-12',
        age: 38,
        gender: 'male',
        blood: 'B+',
        division: 'Dhaka',
        district: 'Dhaka',
        upazila: 'Banani',
        details: 'House 42, Road 11, Block D, Banani',
        emName: 'Salma Hossain',
        emPhone: '01711998877',
        history: {
          diabetes: true,
          hypertension: false,
          bleeding_disorders: false,
          allergies: { penicillin: true, aspirin: false, anesthetics: false },
          current_medications: 'Metformin 500mg daily for glucose regulation'
        },
        dependents: [
          { name: 'Mrs. Salma Hossain', rel: 'spouse', dob: '1990-08-20', age: 34, gender: 'female', blood: 'A+', notes: 'No known allergies' },
          { name: 'Master Aayan Hossain', rel: 'child', dob: '2015-02-14', age: 9, gender: 'male', blood: 'B+', notes: 'Pediatric patient, slight dental anxiety' }
        ]
      },
      {
        phone: '01898765432',
        email: 'fatima.begum@yahoo.com',
        name: 'Fatima Begum',
        dob: '1995-11-03',
        age: 29,
        gender: 'female',
        blood: 'O+',
        division: 'Dhaka',
        district: 'Dhaka',
        upazila: 'Gulshan',
        details: 'Flat 4B, Gulshan Avenue 2',
        emName: 'Dr. Tariqul Islam',
        emPhone: '01819554433',
        history: {
          diabetes: false,
          hypertension: false,
          bleeding_disorders: false,
          allergies: { penicillin: false, aspirin: false, anesthetics: false },
          current_medications: 'None'
        },
        dependents: [
          { name: 'Mrs. Rokeya Begum', rel: 'parent', dob: '1960-06-18', age: 64, gender: 'female', blood: 'O+', notes: 'Hypertensive, takes Amlodipine 5mg' }
        ]
      },
      {
        phone: '01911223344',
        email: 'shahriar.kabir@outlook.com',
        name: 'Shahriar Kabir',
        dob: '1982-01-25',
        age: 42,
        gender: 'male',
        blood: 'A+',
        division: 'Dhaka',
        district: 'Dhaka',
        upazila: 'Dhanmondi',
        details: 'House 18, Road 7A, Dhanmondi',
        emName: 'Nasreen Kabir',
        emPhone: '01922334455',
        history: {
          diabetes: false,
          hypertension: true,
          bleeding_disorders: false,
          allergies: { penicillin: false, aspirin: true, anesthetics: false },
          current_medications: 'Losartan Potassium 50mg'
        },
        dependents: []
      }
    ];

    const patientUserIds = [];
    const dependentIds = [];

    for (const p of patientsData) {
      let user = db.prepare('SELECT id FROM users WHERE phone = ?').get(p.phone);
      let pUserId;
      if (!user) {
        const uRes = db.prepare(`
          INSERT INTO users (role, phone, email, password_hash, is_active, must_change_password)
          VALUES ('patient', ?, ?, ?, 1, 0)
        `).run(p.phone, p.email, patientHash);
        pUserId = uRes.lastInsertRowid;
      } else {
        pUserId = user.id;
      }
      patientUserIds.push(pUserId);

      db.prepare(`
        INSERT OR REPLACE INTO patients (
          user_id, full_name, date_of_birth, age, gender, blood_group,
          address_division, address_district, address_upazila, address_details,
          emergency_contact_name, emergency_contact_phone, medical_history,
          surgical_consent_signed, consent_signed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, CURRENT_TIMESTAMP)
      `).run(
        pUserId, p.name, p.dob, p.age, p.gender, p.blood,
        p.division, p.district, p.upazila, p.details,
        p.emName, p.emPhone, JSON.stringify(p.history)
      );

      // Seed family members
      for (const dep of p.dependents) {
        let existingDep = db.prepare('SELECT id FROM family_members WHERE primary_patient_id = ? AND full_name = ?').get(pUserId, dep.name);
        if (!existingDep) {
          const depRes = db.prepare(`
            INSERT INTO family_members (primary_patient_id, full_name, relationship, date_of_birth, age, gender, blood_group, medical_notes)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `).run(pUserId, dep.name, dep.rel, dep.dob, dep.age, dep.gender, dep.blood, dep.notes);
          dependentIds.push(depRes.lastInsertRowid);
        } else {
          dependentIds.push(existingDep.id);
        }
      }
    }

    // -------------------------------------------------------------
    // 3. CLINICAL APPOINTMENTS, VISITS & FDI DENTAL CHARTS
    // -------------------------------------------------------------
    const rctProc = db.prepare("SELECT id, base_price_bdt FROM procedures WHERE code = 'DNT-RCT-01'").get();
    const extProc = db.prepare("SELECT id, base_price_bdt FROM procedures WHERE code = 'DNT-EXT-01'").get();
    const scaProc = db.prepare("SELECT id, base_price_bdt FROM procedures WHERE code = 'DNT-SCA-01'").get();

    const todayDate = new Date().toISOString().slice(0, 10);
    const pastDate1 = new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10);
    const pastDate2 = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);

    // Appointment 1: Kamal Hossain with Dr. Arifur Rahman (Past - Completed RCT)
    let appt1 = db.prepare('SELECT id FROM appointments WHERE doctor_id = ? AND appointment_date = ? AND time_slot = ?')
      .get(doctorIds[2], pastDate2, '10:30');
    let appt1Id;
    if (!appt1) {
      const aRes = db.prepare(`
        INSERT INTO appointments (serial_number, patient_id, doctor_id, appointment_date, time_slot, reason_for_visit, status)
        VALUES (1, ?, ?, ?, '10:30', 'Severe toothache in lower right molar (Tooth 46) radiating to ear.', 'completed')
      `).run(patientUserIds[0], doctorIds[2], pastDate2);
      appt1Id = aRes.lastInsertRowid;
    } else {
      appt1Id = appt1.id;
    }

    // Clinical Visit for Appt 1
    let visit1 = db.prepare('SELECT id FROM visits WHERE appointment_id = ?').get(appt1Id);
    let visit1Id;
    if (!visit1) {
      const vRes = db.prepare(`
        INSERT INTO visits (appointment_id, patient_id, doctor_id, procedure_id, visit_number, chief_complaint, medical_history_reviewed, examination_notes, diagnosis, treatment_notes)
        VALUES (?, ?, ?, ?, 1, 'Severe throbbing pain in lower right tooth, tender to vertical percussion.', 1, 'Deep disto-occlusal carious lesion on Tooth 46, pulp exposure positive.', 'Irreversible Acute Pulpitis (Tooth 46)', 'Initiated root canal therapy. Working length determined: MB 21mm, ML 21mm, D 21.5mm. Biomechanical preparation completed under 2% Lidocaine.')
      `).run(appt1Id, patientUserIds[0], doctorIds[2], rctProc ? rctProc.id : null);
      visit1Id = vRes.lastInsertRowid;
    } else {
      visit1Id = visit1.id;
    }

    // FDI Chart Entries for Kamal
    const kamalChart = [
      { tooth: 46, condition: 'root_canal_treated', surface: 'full', notes: 'Obturation completed, temp Cavit seal placed' },
      { tooth: 16, condition: 'caries', surface: 'occlusal', notes: 'Enamel-dentin caries, requires composite filling' },
      { tooth: 21, condition: 'filled', surface: 'mesial', notes: 'Old composite restoration intact' },
      { tooth: 36, condition: 'missing', surface: 'full', notes: 'Extracted 5 years ago, bridge or implant recommended' }
    ];
    for (const c of kamalChart) {
      db.prepare(`
        INSERT OR REPLACE INTO dental_chart_entries (visit_id, patient_id, tooth_number, condition, surface, notes)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(visit1Id, patientUserIds[0], c.tooth, c.condition, c.surface, c.notes);
    }

    // Prescription for Visit 1 (Dr. Arifur to Kamal - Penicillin Allergy checked -> Moxacil avoided, Flamyd & Torax prescribed)
    let presc1 = db.prepare('SELECT id FROM prescriptions WHERE visit_id = ?').get(visit1Id);
    let presc1Id;
    const qrCode1 = `RX-2026-${String(visit1Id).padStart(4, '0')}-V1`;
    const hmacSig1 = crypto.createHmac('sha256', config.JWT_SECRET).update(`${qrCode1}:${visit1Id}:${patientUserIds[0]}:${doctorIds[2]}`).digest('hex');

    if (!presc1) {
      const pRes = db.prepare(`
        INSERT INTO prescriptions (visit_id, patient_id, doctor_id, version, is_current, allergy_warning_flagged, allergy_warning_acknowledged, digital_signature, qr_verification_code, next_sitting_date, next_sitting_instructions)
        VALUES (?, ?, ?, 1, 1, 1, 1, ?, ?, ?, 'Return for second sitting: obturation check and permanent core buildup.')
      `).run(visit1Id, patientUserIds[0], doctorIds[2], hmacSig1, qrCode1, pastDate1);
      presc1Id = pRes.lastInsertRowid;

      // Rx Items (Using non-penicillin regimen due to allergy flag)
      db.prepare(`
        INSERT INTO prescription_items (prescription_id, medicine_name, generic_name, dosage_form, strength, dose_pattern, duration, timing, special_instructions)
        VALUES 
          (?, 'Flamyd', 'Metronidazole', 'Tab', '400mg', '1+0+1', '5 days', 'after_meal', 'Do not consume alcohol. Complete full course.'),
          (?, 'Torax', 'Ketorolac Tromethamine', 'Tab', '10mg', '1+0+1', '3 days', 'after_meal', 'Take with omeprazole gastric protector.'),
          (?, 'Hexicord', 'Chlorhexidine Gluconate', 'Mouthwash', '0.2%', '10ml rinse', '7 days', 'after_meal', 'Gargle and hold for 60 seconds twice daily.')
      `).run(presc1Id, presc1Id, presc1Id);
    }

    // Appointment 2: Fatima Begum with Dr. Tanvir Ahmed (Past - Surgical Extraction)
    let appt2 = db.prepare('SELECT id FROM appointments WHERE doctor_id = ? AND appointment_date = ? AND time_slot = ?')
      .get(doctorIds[0], pastDate1, '11:00');
    let appt2Id;
    if (!appt2) {
      const aRes = db.prepare(`
        INSERT INTO appointments (serial_number, patient_id, doctor_id, appointment_date, time_slot, reason_for_visit, status)
        VALUES (2, ?, ?, ?, '11:00', 'Recurrent pericoronitis in lower right wisdom tooth.', 'completed')
      `).run(patientUserIds[1], doctorIds[0], pastDate1);
      appt2Id = aRes.lastInsertRowid;
    } else {
      appt2Id = appt2.id;
    }

    let visit2 = db.prepare('SELECT id FROM visits WHERE appointment_id = ?').get(appt2Id);
    let visit2Id;
    if (!visit2) {
      const vRes = db.prepare(`
        INSERT INTO visits (appointment_id, patient_id, doctor_id, procedure_id, visit_number, chief_complaint, medical_history_reviewed, examination_notes, diagnosis, treatment_notes)
        VALUES (?, ?, ?, ?, 1, 'Swelling and pain around right lower jaw.', 1, 'Operculum inflamed over partially erupted Tooth 48. OPG shows mesioangular impaction.', 'Pericoronitis secondary to Impacted Third Molar (Tooth 48)', 'Surgical extraction under inferior alveolar nerve block. 3-0 silk sutures placed.')
      `).run(appt2Id, patientUserIds[1], doctorIds[0], extProc ? extProc.id : null);
      visit2Id = vRes.lastInsertRowid;
    } else {
      visit2Id = visit2.id;
    }

    // FDI Chart Entries for Fatima
    const fatimaChart = [
      { tooth: 48, condition: 'missing', surface: 'full', notes: 'Surgically extracted due to impaction' },
      { tooth: 11, condition: 'crowned', surface: 'full', notes: 'Zirconia crown placed 2 years ago' },
      { tooth: 24, condition: 'caries', surface: 'mesial', notes: 'Incipient proximal caries' },
      { tooth: 38, condition: 'impacted', surface: 'full', notes: 'Asymptomatic vertical impaction' }
    ];
    for (const c of fatimaChart) {
      db.prepare(`
        INSERT OR REPLACE INTO dental_chart_entries (visit_id, patient_id, tooth_number, condition, surface, notes)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(visit2Id, patientUserIds[1], c.tooth, c.condition, c.surface, c.notes);
    }

    // Appointment 3: Shahriar Kabir with Dr. Nusrat Jahan (Today - Scaling & Consultation)
    let appt3 = db.prepare('SELECT id FROM appointments WHERE doctor_id = ? AND appointment_date = ? AND time_slot = ?')
      .get(doctorIds[1], todayDate, '15:00');
    if (!appt3) {
      db.prepare(`
        INSERT INTO appointments (serial_number, patient_id, doctor_id, appointment_date, time_slot, reason_for_visit, status)
        VALUES (3, ?, ?, ?, '15:00', 'Routine annual scaling, tartar removal, and orthodontic consult.', 'confirmed')
      `).run(patientUserIds[2], doctorIds[1], todayDate);
    }

    // -------------------------------------------------------------
    // 4. MULTI-SITTING TREATMENT PLANS
    // -------------------------------------------------------------
    let plan1 = db.prepare('SELECT id FROM treatment_plans WHERE patient_id = ?').get(patientUserIds[0]);
    let plan1Id;
    if (!plan1) {
      const pRes = db.prepare(`
        INSERT INTO treatment_plans (patient_id, doctor_id, title, total_estimated_cost_bdt, total_sittings, current_sitting, status, notes)
        VALUES (?, ?, 'Complete Endodontic Rehabilitation & PFM Crown (Tooth 46)', 7500.00, 3, 2, 'in_progress', 'Sitting 1: Biomechanical prep (Done). Sitting 2: Obturation & post space (Done). Sitting 3: Crown cementation.')
      `).run(patientUserIds[0], doctorIds[2]);
      plan1Id = pRes.lastInsertRowid;

      db.prepare(`
        INSERT INTO treatment_sittings (treatment_plan_id, sitting_number, procedure_id, scheduled_date, status, cost_bdt, clinical_notes)
        VALUES 
          (?, 1, ?, ?, 'completed', 3000.00, 'Canal debridement and calcium hydroxide medication.'),
          (?, 2, ?, ?, 'completed', 2500.00, 'Obturation with Gutta-Percha and composite core.'),
          (?, 3, ?, ?, 'pending', 2000.00, 'PFM porcelain fused to metal crown seating.')
      `).run(plan1Id, rctProc ? rctProc.id : 1, pastDate2, plan1Id, rctProc ? rctProc.id : 1, pastDate1, plan1Id, rctProc ? rctProc.id : 1, todayDate);
    }

    // -------------------------------------------------------------
    // 5. INVOICES, MFS PAYMENTS & DGHS MONEY RECEIPTS
    // -------------------------------------------------------------
    const adminUser = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();
    const adminId = adminUser ? adminUser.id : 1;

    // Invoice 1: Kamal Hossain (Sitting 1 & 2 - Total ৳5,500, Paid ৳5,500 via bKash & Cash)
    let inv1 = db.prepare('SELECT id FROM invoices WHERE patient_id = ? AND visit_id = ?').get(patientUserIds[0], visit1Id);
    let inv1Id;
    if (!inv1) {
      const iRes = db.prepare(`
        INSERT INTO invoices (invoice_number, visit_id, patient_id, subtotal_bdt, discount_bdt, vat_bdt, total_bdt, paid_amount_bdt, due_amount_bdt, payment_status, created_at)
        VALUES ('INV-2026-0001', ?, ?, 5500.00, 0.00, 0.00, 5500.00, 5500.00, 0.00, 'paid', ?)
      `).run(visit1Id, patientUserIds[0], pastDate2);
      inv1Id = iRes.lastInsertRowid;

      db.prepare(`
        INSERT INTO invoice_items (invoice_id, item_type, description, quantity, unit_price_bdt, total_price_bdt)
        VALUES 
          (?, 'procedure', 'Root Canal Therapy - Biomechanical Preparation (Tooth 46)', 1, 3000.00, 3000.00),
          (?, 'procedure', 'Canal Obturation & Composite Core Buildup', 1, 2500.00, 2500.00)
      `).run(inv1Id, inv1Id);

      // Payment 1: bKash MFS Tokenized Checkout (৳3,000)
      db.prepare(`
        INSERT INTO payments (invoice_id, receipt_number, amount_bdt, payment_method, transaction_reference, collected_by_user_id, notes, paid_at)
        VALUES (?, 'REC-2026-0001', 3000.00, 'bkash', 'BKASH9A82K7L1', ?, 'Online bKash tokenized gateway checkout', ?)
      `).run(inv1Id, adminId, pastDate2);

      // Payment 2: Cash Counter Settlement for remainder (৳2,500)
      db.prepare(`
        INSERT INTO payments (invoice_id, receipt_number, amount_bdt, payment_method, transaction_reference, collected_by_user_id, notes, paid_at)
        VALUES (?, 'REC-2026-0002', 2500.00, 'cash', 'CASH-VOUCHER-089', ?, 'Received at Banani reception desk', ?)
      `).run(inv1Id, adminId, pastDate1);
    }

    // Invoice 2: Fatima Begum (Surgical Extraction - Total ৳2,000, Paid ৳2,000 via Nagad MFS)
    let inv2 = db.prepare('SELECT id FROM invoices WHERE patient_id = ? AND visit_id = ?').get(patientUserIds[1], visit2Id);
    let inv2Id;
    if (!inv2) {
      const iRes = db.prepare(`
        INSERT INTO invoices (invoice_number, visit_id, patient_id, subtotal_bdt, discount_bdt, vat_bdt, total_bdt, paid_amount_bdt, due_amount_bdt, payment_status, created_at)
        VALUES ('INV-2026-0002', ?, ?, 2000.00, 0.00, 0.00, 2000.00, 2000.00, 0.00, 'paid', ?)
      `).run(visit2Id, patientUserIds[1], pastDate1);
      inv2Id = iRes.lastInsertRowid;

      db.prepare(`
        INSERT INTO invoice_items (invoice_id, item_type, description, quantity, unit_price_bdt, total_price_bdt)
        VALUES 
          (?, 'procedure', 'Surgical Extraction of Impacted Wisdom Tooth (Tooth 48)', 1, 1500.00, 1500.00),
          (?, 'other', 'Local Anesthesia & Surgical Suture Pack', 1, 500.00, 500.00)
      `).run(inv2Id, inv2Id);

      // Payment: Nagad MFS Merchant Checkout
      db.prepare(`
        INSERT INTO payments (invoice_id, receipt_number, amount_bdt, payment_method, transaction_reference, collected_by_user_id, notes, paid_at)
        VALUES (?, 'REC-2026-0003', 2000.00, 'nagad', 'NAGAD77B41X90', ?, 'Nagad merchant instant checkout', ?)
      `).run(inv2Id, adminId, pastDate1);
    }

    // -------------------------------------------------------------
    // 6. COMPLIANCE & SECURITY AUDIT LOGS
    // -------------------------------------------------------------
    const sampleAuditLogs = [
      { user_id: adminId, action: 'create', entity: 'doctor_account', id: doctorIds[0], ip: '127.0.0.1', details: { doctor: 'Dr. Tanvir Ahmed', bmdc: 'BMDC-A-48921' } },
      { user_id: adminId, action: 'create', entity: 'doctor_account', id: doctorIds[1], ip: '127.0.0.1', details: { doctor: 'Dr. Nusrat Jahan', bmdc: 'BMDC-A-51204' } },
      { user_id: adminId, action: 'create', entity: 'doctor_account', id: doctorIds[2], ip: '127.0.0.1', details: { doctor: 'Dr. Arifur Rahman', bmdc: 'BMDC-A-39844' } },
      { user_id: doctorUserIds[2] || adminId, action: 'create', entity: 'dental_chart', id: visit1Id, ip: '192.168.1.104', details: { teeth_recorded: 4, patient_phone: '01712345678' } },
      { user_id: doctorUserIds[2] || adminId, action: 'create', entity: 'prescription', id: presc1Id || 1, ip: '192.168.1.104', details: { qr: qrCode1, allergy_override_acknowledged: true } },
      { user_id: adminId, action: 'create', entity: 'invoice', id: inv1Id || 1, ip: '127.0.0.1', details: { invoice_number: 'INV-2026-0001', amount: 5500 } },
      { user_id: adminId, action: 'update', entity: 'invoice', id: inv1Id || 1, ip: '127.0.0.1', details: { payment: 'paid', settled_via: ['bkash', 'cash'] } }
    ];

    for (const a of sampleAuditLogs) {
      db.prepare(`
        INSERT INTO audit_logs (user_id, action, entity, entity_id, ip_address, user_agent, details_json)
        VALUES (?, ?, ?, ?, ?, 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) SmileCare Clinical Engine', ?)
      `).run(a.user_id, a.action, a.entity, a.id, a.ip, JSON.stringify(a.details));
    }

  })();

  console.log('[Seed] Bangladesh realistic clinical demo data successfully seeded!');
}

if (require.main === module) {
  seedDemoData();
}

module.exports = { seedDemoData };
