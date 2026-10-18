const db = require('../db/connection');
const auditService = require('./auditService');
const { calculateAge } = require('../utils/dateUtils');

// FDI Two-Digit Notation Specification:
// Permanent: 11-18 (UR), 21-28 (UL), 31-38 (LL), 41-48 (LR)
// Primary:   51-55 (UR), 61-65 (UL), 71-75 (LL), 81-85 (LR)
const PERMANENT_TEETH = [
  18, 17, 16, 15, 14, 13, 12, 11, // Q1: Upper Right
  21, 22, 23, 24, 25, 26, 27, 28, // Q2: Upper Left
  31, 32, 33, 34, 35, 36, 37, 38, // Q3: Lower Left
  48, 47, 46, 45, 44, 43, 42, 41  // Q4: Lower Right
];

const PRIMARY_TEETH = [
  55, 54, 53, 52, 51, // Q5: Upper Right
  61, 62, 63, 64, 65, // Q6: Upper Left
  71, 72, 73, 74, 75, // Q7: Lower Left
  85, 84, 83, 82, 81  // Q8: Lower Right
];

const ALL_FDI_TEETH = new Set([...PERMANENT_TEETH, ...PRIMARY_TEETH]);

const ALLOWED_CONDITIONS = new Set([
  'healthy', 'caries', 'filled', 'root_canal_treated',
  'crowned', 'missing', 'impacted', 'implant', 'mobile'
]);

const ALLOWED_SURFACES = new Set([
  'full', 'occlusal', 'mesial', 'distal', 'buccal', 'lingual', 'incisal'
]);

/**
 * Validates whether a tooth number complies with FDI 2-digit international dental notation.
 */
function isValidFDITooth(toothNumber) {
  const num = parseInt(toothNumber, 10);
  return ALL_FDI_TEETH.has(num);
}

/**
 * Validates dental condition
 */
function isValidCondition(condition) {
  return ALLOWED_CONDITIONS.has(condition);
}

/**
 * Validates dental surface
 */
function isValidSurface(surface) {
  return ALLOWED_SURFACES.has(surface);
}

/**
 * Get Patient Clinical Profile with Safety Alerts (Crucial for BD Dental Safety)
 */
function getPatientClinicalProfile(patientId) {
  const patient = db.prepare(`
    SELECT p.*, u.phone, u.email
    FROM patients p
    JOIN users u ON p.user_id = u.id
    WHERE p.user_id = ?
  `).get(patientId);

  if (!patient) {
    throw new Error('Patient not found');
  }

  // Auto-calculate age if missing or 0
  if ((patient.age === null || patient.age === undefined || patient.age === '' || patient.age === 0) && patient.date_of_birth) {
    const computedAge = calculateAge(patient.date_of_birth);
    if (computedAge !== null) {
      patient.age = computedAge;
      try {
        db.prepare('UPDATE patients SET age = ? WHERE user_id = ?').run(computedAge, patient.user_id);
      } catch (_) {}
    }
  }

  // Parse safety alerts from structured JSON or text
  const alerts = [];
  let parsedHistory = {};
  try {
    parsedHistory = typeof patient.medical_history === 'string'
      ? JSON.parse(patient.medical_history)
      : (patient.medical_history || {});
  } catch (e) {
    parsedHistory = {};
  }

  const rawHistoryStr = (typeof patient.medical_history === 'string' ? patient.medical_history : JSON.stringify(patient.medical_history || {})).toLowerCase();

  // Diabetes Check
  if (parsedHistory.diabetes || rawHistoryStr.includes('diabet') || rawHistoryStr.includes('sugar')) {
    alerts.push({ type: 'danger', tag: 'DIABETIC', message: 'Patient has reported diabetes. Check fasting/random blood glucose before invasive procedures and monitor wound healing.' });
  }

  // Hypertension Check
  if (parsedHistory.hypertension || rawHistoryStr.includes('hypertens') || rawHistoryStr.includes('bp') || rawHistoryStr.includes('pressure')) {
    alerts.push({ type: 'warning', tag: 'HYPERTENSIVE', message: 'Hypertension reported. Use local anesthetic with vasoconstrictor cautiously and measure baseline BP.' });
  }

  // Bleeding disorders
  if (parsedHistory.bleeding_disorders || rawHistoryStr.includes('bleed') || rawHistoryStr.includes('aspirin') || rawHistoryStr.includes('clopidogrel') || rawHistoryStr.includes('warfarin')) {
    alerts.push({ type: 'danger', tag: 'BLEEDING_RISK', message: 'Bleeding risk or anticoagulant therapy flagged. Extra caution with extractions and surgeries.' });
  }

  // Pregnancy
  if (parsedHistory.pregnancy_status || rawHistoryStr.includes('pregnan')) {
    alerts.push({ type: 'warning', tag: 'PREGNANCY', message: 'Patient may be pregnant. Avoid radiography (RVG/OPG) without abdominal lead apron; avoid contraindicated medications.' });
  }

  // Cardiac
  if (parsedHistory.cardiac_disease || rawHistoryStr.includes('heart') || rawHistoryStr.includes('cardiac') || rawHistoryStr.includes('stent')) {
    alerts.push({ type: 'danger', tag: 'CARDIAC', message: 'Cardiac history reported. Consider antibiotic prophylaxis for infective endocarditis if indicated.' });
  }

  // Drug allergies
  const allergies = parsedHistory.allergies || {};
  if (allergies.penicillin || rawHistoryStr.includes('penicillin') || rawHistoryStr.includes('amoxicillin')) {
    alerts.push({ type: 'danger', tag: 'PENICILLIN_ALLERGY', message: 'ALLERGY WARNING: Allergic to Penicillin/Amoxicillin! DO NOT PRESCRIBE Moxacil/Fimoxyl/A-Clox.' });
  }
  if (allergies.anesthetics || rawHistoryStr.includes('anesthe') || rawHistoryStr.includes('lignocaine') || rawHistoryStr.includes('lidocaine')) {
    alerts.push({ type: 'danger', tag: 'ANESTHETIC_ALLERGY', message: 'CRITICAL: Adverse reaction or allergy to local dental anesthetics reported!' });
  }
  if (allergies.aspirin || rawHistoryStr.includes('nsaid') || rawHistoryStr.includes('aspirin') || rawHistoryStr.includes('ketorolac')) {
    alerts.push({ type: 'warning', tag: 'NSAID_ALLERGY', message: 'NSAID/Aspirin sensitivity reported. Avoid Ketorolac (Torax) or Ibuprofen.' });
  }

  // Count past visits
  const visitStats = db.prepare(`
    SELECT COUNT(*) AS total_visits, MAX(created_at) AS last_visit_at
    FROM visits
    WHERE patient_id = ?
  `).get(patientId);

  return {
    patient,
    medical_history_details: parsedHistory,
    alerts,
    stats: visitStats
  };
}

/**
 * Create a new clinical visit record
 */
function createVisit({
  appointmentId = null,
  patientId,
  doctorId,
  chiefComplaint,
  medicalHistoryReviewed = 1,
  examinationNotes = '',
  diagnosis,
  treatmentNotes = '',
  procedureId = null,
  ipAddress = '',
  userAgent = ''
}) {
  if (!patientId || !doctorId || !chiefComplaint || !diagnosis) {
    throw new Error('Patient ID, Doctor ID, Chief Complaint, and Diagnosis are required.');
  }

  return db.transaction(() => {
    // 1. Calculate patient visit sequence number
    const countRow = db.prepare('SELECT COUNT(*) AS count FROM visits WHERE patient_id = ?').get(patientId);
    const visitNumber = countRow.count + 1;

    // 2. Insert visit
    const insertVisit = db.prepare(`
      INSERT INTO visits (
        appointment_id, patient_id, doctor_id, visit_number,
        chief_complaint, medical_history_reviewed, examination_notes,
        diagnosis, treatment_notes, procedure_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const result = insertVisit.run(
      appointmentId || null,
      patientId,
      doctorId,
      visitNumber,
      chiefComplaint,
      medicalHistoryReviewed ? 1 : 0,
      examinationNotes,
      diagnosis,
      treatmentNotes,
      procedureId || null
    );

    const visitId = result.lastInsertRowid;

    // 3. If an appointment was linked, mark it completed
    if (appointmentId) {
      db.prepare(`
        UPDATE appointments
        SET status = 'completed', updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND doctor_id = ?
      `).run(appointmentId, doctorId);
    }

    // 4. Audit log
    auditService.logAudit({
      userId: doctorId,
      action: 'create',
      entity: 'patient_record',
      entityId: visitId,
      ipAddress,
      userAgent,
      details: { visitNumber, patientId, diagnosis }
    });

    return getVisitById(visitId);
  })();
}

/**
 * Get visit by ID with complete clinical context
 */
function getVisitById(visitId) {
  const visit = db.prepare(`
    SELECT v.*,
           p.full_name AS patient_name, p.gender AS patient_gender,
           p.blood_group, p.date_of_birth, p.medical_history,
           d.full_name AS doctor_name, d.bmdc_number, d.specialty, d.degrees,
           a.appointment_date, a.time_slot, a.reason_for_visit
    FROM visits v
    JOIN patients p ON v.patient_id = p.user_id
    JOIN doctors d ON v.doctor_id = d.id
    LEFT JOIN appointments a ON v.appointment_id = a.id
    WHERE v.id = ?
  `).get(visitId);

  if (!visit) {
    return null;
  }

  // Dental chart entries recorded in this visit
  const chartEntries = db.prepare(`
    SELECT * FROM dental_chart_entries
    WHERE visit_id = ?
    ORDER BY tooth_number ASC
  `).all(visitId);

  // Files attached
  const files = db.prepare(`
    SELECT id, file_type, file_path, file_size, mime_type, uploaded_at
    FROM files
    WHERE visit_id = ?
    ORDER BY uploaded_at DESC
  `).all(visitId);

  // Treatment sittings linked to this visit
  const sittings = db.prepare(`
    SELECT ts.*, tp.title AS plan_title, pr.name AS procedure_name
    FROM treatment_sittings ts
    JOIN treatment_plans tp ON ts.treatment_plan_id = tp.id
    JOIN procedures pr ON ts.procedure_id = pr.id
    WHERE ts.visit_id = ?
  `).all(visitId);

  // Prescription if exists
  const prescription = db.prepare(`
    SELECT id, version, is_current, qr_verification_code, digital_signature, created_at
    FROM prescriptions
    WHERE visit_id = ? AND is_current = 1
  `).get(visitId);

  return {
    ...visit,
    chart_entries: chartEntries,
    files,
    treatment_sittings: sittings,
    prescription: prescription || null
  };
}

/**
 * Get all visits for a patient
 */
function getPatientVisits(patientId) {
  return db.prepare(`
    SELECT v.*,
           d.full_name AS doctor_name, d.specialty AS doctor_specialty,
           (SELECT COUNT(*) FROM dental_chart_entries WHERE visit_id = v.id) AS charted_teeth_count,
           (SELECT COUNT(*) FROM files WHERE visit_id = v.id) AS file_count
    FROM visits v
    JOIN doctors d ON v.doctor_id = d.id
    WHERE v.patient_id = ?
    ORDER BY v.created_at DESC
  `).all(patientId);
}

/**
 * Save dental chart entries for a patient / visit
 * Validates FDI notation and creates state records.
 */
function saveDentalChartEntries({
  visitId = null,
  patientId,
  doctorId,
  entries = [],
  ipAddress = '',
  userAgent = ''
}) {
  if (!patientId || !Array.isArray(entries) || entries.length === 0) {
    throw new Error('Patient ID and at least one dental chart entry are required.');
  }

  // Pre-validate all entries to guarantee atomic consistency
  for (const item of entries) {
    const toothNum = item.tooth_number !== undefined ? item.tooth_number : item.toothNumber;
    if (!isValidFDITooth(toothNum)) {
      throw new Error(`Invalid tooth number [${toothNum}]. Must be valid FDI two-digit notation (11-48 permanent, 51-85 primary).`);
    }
    if (!isValidCondition(item.condition)) {
      throw new Error(`Invalid condition [${item.condition}] for tooth ${toothNum}.`);
    }
    const surface = item.surface || 'full';
    if (!isValidSurface(surface)) {
      throw new Error(`Invalid surface [${surface}] for tooth ${toothNum}.`);
    }
  }

  return db.transaction(() => {
    const insertEntry = db.prepare(`
      INSERT INTO dental_chart_entries (visit_id, patient_id, tooth_number, condition, surface, notes)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const inserted = [];
    for (const item of entries) {
      const toothNum = item.tooth_number !== undefined ? item.tooth_number : item.toothNumber;
      const res = insertEntry.run(
        visitId || null,
        patientId,
        toothNum,
        item.condition,
        item.surface || 'full',
        item.notes || ''
      );
      inserted.push({ id: res.lastInsertRowid, ...item, tooth_number: toothNum });
    }

    auditService.log({
      userId: doctorId,
      action: 'create',
      entity: 'dental_chart',
      entityId: visitId || patientId,
      ipAddress,
      userAgent,
      details: { patientId, count: entries.length, teeth: entries.map(e => e.tooth_number) }
    });

    return {
      success: true,
      count: inserted.length,
      entries: inserted
    };
  })();
}

/**
 * Get the consolidated current state of all teeth for a patient
 * Returns active condition for each tooth (latest entry or default healthy)
 */
function getPatientDentalChart(patientId) {
  // Fetch latest entry per tooth for this patient
  const latestEntries = db.prepare(`
    SELECT dce.*
    FROM dental_chart_entries dce
    INNER JOIN (
      SELECT patient_id, tooth_number, MAX(id) AS max_id
      FROM dental_chart_entries
      WHERE patient_id = ?
      GROUP BY tooth_number
    ) latest ON dce.id = latest.max_id
  `).all(patientId);

  const entryMap = new Map();
  for (const entry of latestEntries) {
    entryMap.set(entry.tooth_number, entry);
  }

  // Build complete tooth representation
  const formatTooth = (num) => {
    const entry = entryMap.get(num);
    return {
      tooth_number: num,
      condition: entry ? entry.condition : 'healthy',
      surface: entry ? entry.surface : 'full',
      notes: entry ? entry.notes : '',
      last_updated: entry ? entry.updated_at : null,
      visit_id: entry ? entry.visit_id : null
    };
  };

  return {
    permanent: {
      q1_upper_right: [18, 17, 16, 15, 14, 13, 12, 11].map(formatTooth),
      q2_upper_left:  [21, 22, 23, 24, 25, 26, 27, 28].map(formatTooth),
      q3_lower_left:  [31, 32, 33, 34, 35, 36, 37, 38].map(formatTooth),
      q4_lower_right: [48, 47, 46, 45, 44, 43, 42, 41].map(formatTooth)
    },
    primary: {
      q5_upper_right: [55, 54, 53, 52, 51].map(formatTooth),
      q6_upper_left:  [61, 62, 63, 64, 65].map(formatTooth),
      q7_lower_left:  [71, 72, 73, 74, 75].map(formatTooth),
      q8_lower_right: [85, 84, 83, 82, 81].map(formatTooth)
    },
    total_treated_or_abnormal: latestEntries.filter(e => e.condition !== 'healthy').length
  };
}

/**
 * Get historical record of a single tooth
 */
function getToothHistory(patientId, toothNumber) {
  if (!isValidFDITooth(toothNumber)) {
    throw new Error(`Invalid tooth number [${toothNumber}].`);
  }

  return db.prepare(`
    SELECT dce.*, v.created_at AS visit_date, d.full_name AS doctor_name, v.diagnosis
    FROM dental_chart_entries dce
    LEFT JOIN visits v ON dce.visit_id = v.id
    LEFT JOIN doctors d ON v.doctor_id = d.id
    WHERE dce.patient_id = ? AND dce.tooth_number = ?
    ORDER BY dce.id DESC
  `).all(patientId, toothNumber);
}

/**
 * Get all historical dental chart notations and modifications for a patient
 */
function getPatientDentalHistory(patientId) {
  return db.prepare(`
    SELECT dce.*, v.visit_number, v.created_at AS visit_date, d.full_name AS doctor_name, d.specialty AS doctor_specialty, v.diagnosis
    FROM dental_chart_entries dce
    LEFT JOIN visits v ON dce.visit_id = v.id
    LEFT JOIN doctors d ON v.doctor_id = d.id
    WHERE dce.patient_id = ?
    ORDER BY dce.id DESC
  `).all(patientId);
}

/**
 * List procedures with their equipment checklist
 */
function listProcedures({ category = null, search = '' } = {}) {
  let query = 'SELECT * FROM procedures WHERE is_active = 1';
  const params = [];

  if (category) {
    query += ' AND category = ?';
    params.push(category);
  }

  if (search) {
    query += ' AND (name LIKE ? OR code LIKE ? OR description LIKE ?)';
    const s = `%${search}%`;
    params.push(s, s, s);
  }

  query += ' ORDER BY category, name ASC';
  const procedures = db.prepare(query).all(...params);

  // Attach equipment items
  const getEquipment = db.prepare(`
    SELECT * FROM procedure_equipment
    WHERE procedure_id = ?
    ORDER BY id ASC
  `);

  return procedures.map(proc => ({
    ...proc,
    equipment_checklist: getEquipment.all(proc.id)
  }));
}

/**
 * Get single procedure with full equipment checklist & preparation instructions
 */
function getProcedureById(procedureId) {
  const proc = db.prepare('SELECT * FROM procedures WHERE id = ?').get(procedureId);
  if (!proc) {
    throw new Error('Procedure not found.');
  }

  const equipment = db.prepare(`
    SELECT * FROM procedure_equipment
    WHERE procedure_id = ?
    ORDER BY provided_by, id ASC
  `).all(procedureId);

  return {
    ...proc,
    equipment_checklist: equipment
  };
}

/**
 * Create multi-sitting treatment plan
 */
function createTreatmentPlan({
  patientId,
  doctorId,
  title,
  totalEstimatedCost = 0,
  totalSittings = 1,
  notes = '',
  sittings = [],
  ipAddress = '',
  userAgent = ''
}) {
  if (!patientId || !doctorId || !title) {
    throw new Error('Patient ID, Doctor ID, and Plan Title are required.');
  }

  return db.transaction(() => {
    const insertPlan = db.prepare(`
      INSERT INTO treatment_plans (
        patient_id, doctor_id, title, total_estimated_cost_bdt,
        total_sittings, current_sitting, status, notes
      ) VALUES (?, ?, ?, ?, ?, 1, 'proposed', ?)
    `);

    const result = insertPlan.run(
      patientId,
      doctorId,
      title,
      totalEstimatedCost,
      totalSittings,
      notes
    );

    const planId = result.lastInsertRowid;

    if (Array.isArray(sittings) && sittings.length > 0) {
      const insertSitting = db.prepare(`
        INSERT INTO treatment_sittings (
          treatment_plan_id, sitting_number, procedure_id,
          scheduled_date, status, cost_bdt, clinical_notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `);

      for (let i = 0; i < sittings.length; i++) {
        const s = sittings[i];
        insertSitting.run(
          planId,
          s.sitting_number || (i + 1),
          s.procedure_id,
          s.scheduled_date || null,
          s.status || 'pending',
          s.cost_bdt || 0,
          s.clinical_notes || ''
        );
      }
    }

    auditService.log({
      userId: doctorId,
      action: 'create',
      entity: 'patient_record',
      entityId: planId,
      ipAddress,
      userAgent,
      details: { patientId, title, totalSittings }
    });

    return getTreatmentPlanById(planId);
  })();
}

/**
 * Get treatment plan with all sittings and completion metrics
 */
function getTreatmentPlanById(planId) {
  const plan = db.prepare(`
    SELECT tp.*,
           p.full_name AS patient_name,
           d.full_name AS doctor_name, d.specialty
    FROM treatment_plans tp
    JOIN patients p ON tp.patient_id = p.user_id
    JOIN doctors d ON tp.doctor_id = d.id
    WHERE tp.id = ?
  `).get(planId);

  if (!plan) return null;

  const sittings = db.prepare(`
    SELECT ts.*, pr.name AS procedure_name, pr.category AS procedure_category
    FROM treatment_sittings ts
    JOIN procedures pr ON ts.procedure_id = pr.id
    WHERE ts.treatment_plan_id = ?
    ORDER BY ts.sitting_number ASC
  `).all(planId);

  const completedCount = sittings.filter(s => s.status === 'completed').length;
  const progressPercent = sittings.length > 0 ? Math.round((completedCount / sittings.length) * 100) : 0;

  return {
    ...plan,
    completed_sittings: completedCount,
    progress_percent: progressPercent,
    sittings
  };
}

/**
 * Get all treatment plans for a patient
 */
function getPatientTreatmentPlans(patientId) {
  const plans = db.prepare(`
    SELECT tp.*,
           d.full_name AS doctor_name, d.specialty
    FROM treatment_plans tp
    JOIN doctors d ON tp.doctor_id = d.id
    WHERE tp.patient_id = ?
    ORDER BY tp.created_at DESC
  `).all(patientId);

  const getSittings = db.prepare(`
    SELECT ts.*, pr.name AS procedure_name
    FROM treatment_sittings ts
    JOIN procedures pr ON ts.procedure_id = pr.id
    WHERE ts.treatment_plan_id = ?
    ORDER BY ts.sitting_number ASC
  `);

  return plans.map(p => {
    const sittings = getSittings.all(p.id);
    const completed = sittings.filter(s => s.status === 'completed').length;
    return {
      ...p,
      completed_sittings: completed,
      progress_percent: sittings.length > 0 ? Math.round((completed / sittings.length) * 100) : 0,
      sittings
    };
  });
}

/**
 * Update sitting status (e.g. mark sitting as completed during a visit)
 */
function updateSittingStatus({ sittingId, status, visitId = null, clinicalNotes = '', costBdt = null }) {
  const sitting = db.prepare('SELECT * FROM treatment_sittings WHERE id = ?').get(sittingId);
  if (!sitting) throw new Error('Sitting not found.');

  return db.transaction(() => {
    db.prepare(`
      UPDATE treatment_sittings
      SET status = ?,
          visit_id = COALESCE(?, visit_id),
          clinical_notes = CASE WHEN ? != '' THEN ? ELSE clinical_notes END,
          cost_bdt = COALESCE(?, cost_bdt)
      WHERE id = ?
    `).run(status, visitId, clinicalNotes, clinicalNotes, costBdt, sittingId);

    // Update parent plan status and sitting index
    const allSittings = db.prepare('SELECT status, sitting_number FROM treatment_sittings WHERE treatment_plan_id = ? ORDER BY sitting_number ASC').all(sitting.treatment_plan_id);
    const allCompleted = allSittings.every(s => s.status === 'completed');
    const hasStarted = allSittings.some(s => s.status === 'completed');

    let planStatus = 'proposed';
    if (allCompleted) planStatus = 'completed';
    else if (hasStarted) planStatus = 'in_progress';

    // Next pending sitting
    const nextPending = allSittings.find(s => s.status === 'pending');
    const currentSittingNum = nextPending ? nextPending.sitting_number : allSittings.length;

    db.prepare(`
      UPDATE treatment_plans
      SET status = ?, current_sitting = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(planStatus, currentSittingNum, sitting.treatment_plan_id);

    return getTreatmentPlanById(sitting.treatment_plan_id);
  })();
}

/**
 * Save record of medical file / X-ray upload
 */
function saveUploadedFile({
  patientId,
  visitId = null,
  fileType,
  filePath,
  fileSize,
  mimeType,
  uploadedByUserId
}) {
  const validTypes = ['iopa_xray', 'opg_xray', 'intraoral_photo', 'prescription_pdf', 'receipt_pdf', 'consent_doc'];
  if (!validTypes.includes(fileType)) {
    throw new Error(`Invalid file type [${fileType}]. Valid types: ${validTypes.join(', ')}`);
  }

  const res = db.prepare(`
    INSERT INTO files (
      patient_id, visit_id, file_type, file_path, file_size, mime_type, uploaded_by_user_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(patientId, visitId || null, fileType, filePath, fileSize, mimeType, uploadedByUserId);

  return db.prepare('SELECT * FROM files WHERE id = ?').get(res.lastInsertRowid);
}

/**
 * Get files for a patient
 */
function getPatientFiles(patientId, fileType = null) {
  let query = 'SELECT * FROM files WHERE patient_id = ?';
  const params = [patientId];

  if (fileType) {
    query += ' AND file_type = ?';
    params.push(fileType);
  }

  query += ' ORDER BY uploaded_at DESC';
  return db.prepare(query).all(...params);
}

module.exports = {
  isValidFDITooth,
  isValidCondition,
  isValidSurface,
  getPatientClinicalProfile,
  createVisit,
  getVisitById,
  getPatientVisits,
  saveDentalChartEntries,
  getPatientDentalChart,
  getToothHistory,
  getPatientDentalHistory,
  listProcedures,
  getProcedureById,
  createTreatmentPlan,
  getTreatmentPlanById,
  getPatientTreatmentPlans,
  updateSittingStatus,
  saveUploadedFile,
  getPatientFiles,
  PERMANENT_TEETH,
  PRIMARY_TEETH
};
