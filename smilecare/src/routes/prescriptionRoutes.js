const express = require('express');
const prescriptionService = require('../services/prescriptionService');
const { authenticate, requireRole } = require('../middleware/authMiddleware');

const router = express.Router();

// ====================================================
// PUBLIC ENDPOINT: QR Code Digital Verification
// ====================================================
router.get('/verify/:qrCode', (req, res) => {
  try {
    const result = prescriptionService.verifyPrescription(req.params.qrCode);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// All following routes require authentication
router.use(authenticate);

// ====================================================
// 1. Pharmaceutical Master Formulary
// ====================================================
router.get('/medicines', requireRole('doctor', 'admin', 'patient'), (req, res) => {
  try {
    const search = req.query.search || '';
    const medicines = prescriptionService.getMedicines({ search });
    res.json({ success: true, medicines });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ====================================================
// 2. Real-Time Drug-Allergy Warning Check (Doctor)
// ====================================================
router.post('/check-allergies', requireRole('doctor', 'admin'), (req, res) => {
  try {
    const { patientId, medicineItems } = req.body;
    if (!patientId || !medicineItems) {
      return res.status(400).json({ success: false, error: 'patientId and medicineItems are required.' });
    }

    const check = prescriptionService.checkDrugAllergies(patientId, medicineItems);
    res.json({ success: true, ...check });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// ====================================================
// 3. Issue / Version Prescription & Visit Receipt (Doctor)
// ====================================================
router.post('/', requireRole('doctor', 'admin'), (req, res) => {
  try {
    const {
      visitId,
      patientId,
      medicineItems,
      allergyWarningAcknowledged,
      overrideReason,
      nextSittingDate,
      nextSittingInstructions,
      billingData
    } = req.body;

    if (!visitId || !patientId) {
      return res.status(400).json({ success: false, error: 'visitId and patientId are required.' });
    }

    const result = prescriptionService.issuePrescription({
      doctorUserId: req.user.id,
      visitId,
      patientId,
      medicineItems: medicineItems || [],
      allergyWarningAcknowledged: !!allergyWarningAcknowledged,
      overrideReason: overrideReason || '',
      nextSittingDate,
      nextSittingInstructions,
      billingData: billingData || {}
    });

    res.status(201).json({
      success: true,
      message: `Prescription & visit receipt successfully issued (v${result.version}).`,
      ...result
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// ====================================================
// 4. Get Unified Visit Document & Digital Receipt
// ====================================================
router.get('/:id/document', (req, res) => {
  try {
    const document = prescriptionService.getUnifiedVisitDocument(req.params.id);

    // Security check: if patient, must be their own record
    if (req.user.role === 'patient' && req.user.id !== document.patient.id) {
      return res.status(403).json({ success: false, error: 'Unauthorized to view another patient document.' });
    }

    res.json({ success: true, document });
  } catch (err) {
    res.status(404).json({ success: false, error: err.message });
  }
});

// ====================================================
// 5. Get Prescriptions for Patient (My Records EHR)
// ====================================================
router.get('/patient/:patientId', (req, res) => {
  try {
    const patientId = Number(req.params.patientId);

    // Patient can only view their own records
    if (req.user.role === 'patient' && req.user.id !== patientId) {
      return res.status(403).json({ success: false, error: 'Unauthorized access to EHR records.' });
    }

    const prescriptions = prescriptionService.getPrescriptionsForPatient(patientId);
    res.json({ success: true, prescriptions });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ====================================================
// 6. Version History Audit Trail for Visit
// ====================================================
router.get('/visit/:visitId/versions', requireRole('doctor', 'admin'), (req, res) => {
  try {
    const versions = prescriptionService.getPrescriptionVersions(req.params.visitId);
    res.json({ success: true, versions });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
