const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const db = require('../db/connection');
const clinicalService = require('../services/clinicalService');
const { authenticate, requireRole, checkDoctorPasswordStatus } = require('../middleware/authMiddleware');

// Ensure uploads folder exists
const uploadDir = path.join(__dirname, '../../data/uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Multer storage config
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `dental-${uniqueSuffix}${ext}`);
  }
});

const fileFilter = (req, file, cb) => {
  const allowedMime = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
  if (allowedMime.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file format. Only JPEG, PNG, WEBP images and PDF documents are allowed.'), false);
  }
};

const upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 }, // 15MB
  fileFilter
});

// Helper to resolve doctor ID from user ID
function getDoctorIdFromUserId(userId) {
  const doc = db.prepare('SELECT id FROM doctors WHERE user_id = ?').get(userId);
  return doc ? doc.id : null;
}

// ==========================================
// 1. PROCEDURES & EQUIPMENT CATALOG ROUTES
// ==========================================

/**
 * GET /api/clinical/procedures
 * List procedures with attached equipment checklist
 */
router.get('/procedures', (req, res) => {
  try {
    const { category, search } = req.query;
    const procedures = clinicalService.listProcedures({ category, search });
    res.json({
      success: true,
      count: procedures.length,
      procedures
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/clinical/procedures/:id
 * Single procedure with full equipment & preparation instructions
 */
router.get('/procedures/:id', (req, res) => {
  try {
    const procedure = clinicalService.getProcedureById(req.params.id);
    res.json({ success: true, procedure });
  } catch (err) {
    res.status(404).json({ success: false, error: err.message });
  }
});

// ==========================================
// 2. PATIENT CLINICAL SAFETY & DENTAL CHART
// ==========================================

/**
 * GET /api/clinical/patients/:patientId/profile
 * Safety Profile: Demographics, medical history, allergies, and warning alerts
 */
router.get('/patients/:patientId/profile', authenticate, (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, error: 'Authentication required.' });
    }

    const patientId = parseInt(req.params.patientId, 10);

    // Patients can only view their own profile; Doctors & Admins can view any patient
    if (req.user.role === 'patient' && req.user.id !== patientId) {
      return res.status(403).json({ success: false, error: 'Forbidden. You may only access your own clinical records.' });
    }

    const profile = clinicalService.getPatientClinicalProfile(patientId);
    res.json({ success: true, ...profile });
  } catch (err) {
    res.status(404).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/clinical/patients/:patientId/dental-chart
 * Returns the current consolidated FDI dental chart for all 52 teeth
 */
router.get('/patients/:patientId/dental-chart', authenticate, (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, error: 'Authentication required.' });
    }

    const patientId = parseInt(req.params.patientId, 10);
    if (req.user.role === 'patient' && req.user.id !== patientId) {
      return res.status(403).json({ success: false, error: 'Forbidden.' });
    }

    const chart = clinicalService.getPatientDentalChart(patientId);
    res.json({ success: true, patient_id: patientId, chart });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/clinical/dental-chart
 * Doctor updates one or more teeth in dental chart
 */
router.post('/dental-chart', authenticate, requireRole('doctor'), checkDoctorPasswordStatus, (req, res) => {
  try {
    const doctorId = getDoctorIdFromUserId(req.user.id);
    if (!doctorId) {
      return res.status(400).json({ success: false, error: 'Doctor record not found for active user.' });
    }

    const { visitId, patientId, entries } = req.body;
    if (!patientId || !entries) {
      return res.status(400).json({ success: false, error: 'patientId and entries array are required.' });
    }

    const result = clinicalService.saveDentalChartEntries({
      visitId: visitId || null,
      patientId: parseInt(patientId, 10),
      doctorId,
      entries,
      ipAddress: req.ip,
      userAgent: req.get('user-agent')
    });

    res.json(result);
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/clinical/patients/:patientId/dental-chart/tooth/:toothNumber
 * History of a single tooth across visits
 */
router.get('/patients/:patientId/dental-chart/tooth/:toothNumber', authenticate, (req, res) => {
  try {
    const patientId = parseInt(req.params.patientId, 10);
    const toothNumber = parseInt(req.params.toothNumber, 10);

    if (req.user.role === 'patient' && req.user.id !== patientId) {
      return res.status(403).json({ success: false, error: 'Forbidden.' });
    }

    const history = clinicalService.getToothHistory(patientId, toothNumber);
    res.json({ success: true, patient_id: patientId, tooth_number: toothNumber, history });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/clinical/patients/:patientId/dental-chart/history
 * Complete chronological history/audit trail of all dental chart modifications for a patient
 */
router.get('/patients/:patientId/dental-chart/history', authenticate, (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, error: 'Authentication required.' });
    }

    const patientId = parseInt(req.params.patientId, 10);
    if (req.user.role === 'patient' && req.user.id !== patientId) {
      return res.status(403).json({ success: false, error: 'Forbidden.' });
    }

    const history = clinicalService.getPatientDentalHistory(patientId);
    res.json({ success: true, patient_id: patientId, count: history.length, history });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 3. CLINICAL VISITS ROUTES
// ==========================================

/**
 * POST /api/clinical/visits
 * Doctor records a clinical visit
 */
router.post('/visits', authenticate, requireRole('doctor'), checkDoctorPasswordStatus, (req, res) => {
  try {
    const doctorId = getDoctorIdFromUserId(req.user.id);
    if (!doctorId) {
      return res.status(400).json({ success: false, error: 'Doctor record not found for active user.' });
    }

    const {
      appointmentId,
      patientId,
      chiefComplaint,
      medicalHistoryReviewed,
      examinationNotes,
      diagnosis,
      treatmentNotes,
      dentalChartEntries
    } = req.body;

    const visit = clinicalService.createVisit({
      appointmentId: appointmentId ? parseInt(appointmentId, 10) : null,
      patientId: parseInt(patientId, 10),
      doctorId,
      chiefComplaint,
      medicalHistoryReviewed: medicalHistoryReviewed ? 1 : 0,
      examinationNotes,
      diagnosis,
      treatmentNotes,
      ipAddress: req.ip,
      userAgent: req.get('user-agent')
    });

    // If dental chart entries are submitted together with visit
    if (Array.isArray(dentalChartEntries) && dentalChartEntries.length > 0) {
      clinicalService.saveDentalChartEntries({
        visitId: visit.id,
        patientId: parseInt(patientId, 10),
        doctorId,
        entries: dentalChartEntries,
        ipAddress: req.ip,
        userAgent: req.get('user-agent')
      });
    }

    const fullVisit = clinicalService.getVisitById(visit.id);
    res.status(201).json({ success: true, visit: fullVisit });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/clinical/visits/:id
 * Get single visit record with comprehensive clinical detail
 */
router.get('/visits/:id', authenticate, (req, res) => {
  try {
    const visit = clinicalService.getVisitById(parseInt(req.params.id, 10));
    if (!visit) {
      return res.status(404).json({ success: false, error: 'Visit record not found.' });
    }

    // Role check
    if (req.user.role === 'patient' && req.user.id !== visit.patient_id) {
      return res.status(403).json({ success: false, error: 'Forbidden.' });
    }

    res.json({ success: true, visit });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/clinical/patients/:patientId/visits
 * All visits for a patient
 */
router.get('/patients/:patientId/visits', authenticate, (req, res) => {
  try {
    const patientId = parseInt(req.params.patientId, 10);
    if (req.user.role === 'patient' && req.user.id !== patientId) {
      return res.status(403).json({ success: false, error: 'Forbidden.' });
    }

    const visits = clinicalService.getPatientVisits(patientId);
    res.json({ success: true, visits });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 4. MULTI-SITTING TREATMENT PLANS
// ==========================================

/**
 * POST /api/clinical/treatment-plans
 * Doctor initiates a multi-sitting treatment plan
 */
router.post('/treatment-plans', authenticate, requireRole('doctor'), checkDoctorPasswordStatus, (req, res) => {
  try {
    const doctorId = getDoctorIdFromUserId(req.user.id);
    if (!doctorId) {
      return res.status(400).json({ success: false, error: 'Doctor profile missing.' });
    }

    const {
      patientId,
      title,
      totalEstimatedCost,
      totalSittings,
      notes,
      sittings
    } = req.body;

    const plan = clinicalService.createTreatmentPlan({
      patientId: parseInt(patientId, 10),
      doctorId,
      title,
      totalEstimatedCost: parseFloat(totalEstimatedCost) || 0,
      totalSittings: parseInt(totalSittings, 10) || 1,
      notes,
      sittings: Array.isArray(sittings) ? sittings : [],
      ipAddress: req.ip,
      userAgent: req.get('user-agent')
    });

    res.status(201).json({ success: true, treatment_plan: plan });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/clinical/patients/:patientId/treatment-plans
 * Get all treatment plans for a patient
 */
router.get('/patients/:patientId/treatment-plans', authenticate, (req, res) => {
  try {
    const patientId = parseInt(req.params.patientId, 10);
    if (req.user.role === 'patient' && req.user.id !== patientId) {
      return res.status(403).json({ success: false, error: 'Forbidden.' });
    }

    const plans = clinicalService.getPatientTreatmentPlans(patientId);
    res.json({ success: true, treatment_plans: plans });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PATCH /api/clinical/treatment-sittings/:sittingId
 * Update sitting status (e.g. mark sitting as completed)
 */
router.patch('/treatment-sittings/:sittingId', authenticate, requireRole('doctor', 'admin'), checkDoctorPasswordStatus, (req, res) => {
  try {
    const { status, visitId, clinicalNotes, costBdt } = req.body;
    const plan = clinicalService.updateSittingStatus({
      sittingId: parseInt(req.params.sittingId, 10),
      status,
      visitId: visitId ? parseInt(visitId, 10) : null,
      clinicalNotes,
      costBdt: costBdt ? parseFloat(costBdt) : null
    });

    res.json({ success: true, treatment_plan: plan });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// ==========================================
// 5. CLINICAL X-RAY & FILE UPLOADS
// ==========================================

/**
 * POST /api/clinical/patients/:patientId/files
 * Doctor/Staff uploads IOPA, OPG, or intraoral photos
 */
router.post('/patients/:patientId/files', authenticate, requireRole('doctor', 'admin', 'receptionist'), upload.single('file'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'No file uploaded.' });
    }

    const patientId = parseInt(req.params.patientId, 10);
    const { fileType, visitId } = req.body;

    const saved = clinicalService.saveUploadedFile({
      patientId,
      visitId: visitId ? parseInt(visitId, 10) : null,
      fileType: fileType || 'intraoral_photo',
      filePath: `/uploads/${req.file.filename}`,
      fileSize: req.file.size,
      mimeType: req.file.mimetype,
      uploadedByUserId: req.user.id
    });

    res.status(201).json({ success: true, file: saved });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/clinical/patients/:patientId/files
 * List all X-rays and medical records for a patient
 */
router.get('/patients/:patientId/files', authenticate, (req, res) => {
  try {
    const patientId = parseInt(req.params.patientId, 10);
    if (req.user.role === 'patient' && req.user.id !== patientId) {
      return res.status(403).json({ success: false, error: 'Forbidden.' });
    }

    const files = clinicalService.getPatientFiles(patientId, req.query.fileType || null);
    res.json({ success: true, files });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
