const express = require('express');
const router = express.Router();
const db = require('../db/connection');
const { authenticate, requireRole } = require('../middleware/authMiddleware');
const { logAudit } = require('../services/auditService');
const { calculateAge } = require('../utils/dateUtils');

// All endpoints in this router strictly require 'patient' role
router.use(authenticate, requireRole('patient'));

/**
 * GET /api/patient/profile
 * Returns patient profile, medical history, allergies, and emergency contact
 */
router.get('/profile', (req, res) => {
  try {
    const patient = db.prepare(`
      SELECT 
        p.*, u.phone, u.email, u.created_at as member_since
      FROM patients p
      JOIN users u ON u.id = p.user_id
      WHERE p.user_id = ?
    `).get(req.user.id);

    if (!patient) {
      return res.status(404).json({ success: false, error: 'Patient profile not found.' });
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

    let medicalHistory = {};
    try {
      medicalHistory = JSON.parse(patient.medical_history || '{}');
    } catch (e) {
      medicalHistory = {};
    }

    const familyCount = db.prepare('SELECT COUNT(*) AS c FROM family_members WHERE primary_patient_id = ?').get(req.user.id).c;

    return res.json({
      success: true,
      patient: {
        ...patient,
        medical_history: medicalHistory,
        familyCount
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PUT /api/patient/profile
 * Update address, emergency contact, or medical history
 */
router.put('/profile', (req, res) => {
  try {
    const {
      address_division, address_district, address_upazila, address_details,
      emergency_contact_name, emergency_contact_phone,
      blood_group, medical_history
    } = req.body;

    const patient = db.prepare('SELECT user_id, medical_history FROM patients WHERE user_id = ?').get(req.user.id);
    if (!patient) {
      return res.status(404).json({ success: false, error: 'Patient record not found.' });
    }

    const medHistoryJson = medical_history 
      ? (typeof medical_history === 'string' ? medical_history : JSON.stringify(medical_history))
      : patient.medical_history;

    db.prepare(`
      UPDATE patients SET
        address_division = COALESCE(?, address_division),
        address_district = COALESCE(?, address_district),
        address_upazila = COALESCE(?, address_upazila),
        address_details = COALESCE(?, address_details),
        emergency_contact_name = COALESCE(?, emergency_contact_name),
        emergency_contact_phone = COALESCE(?, emergency_contact_phone),
        blood_group = COALESCE(?, blood_group),
        medical_history = ?
      WHERE user_id = ?
    `).run(
      address_division, address_district, address_upazila, address_details,
      emergency_contact_name, emergency_contact_phone,
      blood_group, medHistoryJson, req.user.id
    );

    logAudit({
      userId: req.user.id,
      action: 'update',
      entity: 'patient_record',
      entityId: req.user.id,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      details: { event: 'profile_updated' }
    });

    return res.json({ success: true, message: 'Profile updated successfully.' });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/patient/family
 * List all family members attached to this primary patient account
 */
router.get('/family', (req, res) => {
  try {
    const family = db.prepare(`
      SELECT id, full_name, relationship, date_of_birth, age, gender, blood_group, medical_notes, created_at
      FROM family_members
      WHERE primary_patient_id = ?
      ORDER BY id ASC
    `).all(req.user.id);

    const enrichedFamily = family.map(f => {
      if ((f.age === null || f.age === undefined || f.age === '' || f.age === 0) && f.date_of_birth) {
        f.age = calculateAge(f.date_of_birth);
      }
      return f;
    });

    return res.json({ success: true, family: enrichedFamily });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/patient/family
 * Add a family member (child, parent, spouse)
 */
router.post('/family', (req, res) => {
  try {
    const { full_name, relationship, date_of_birth, age, gender, blood_group, medical_notes } = req.body;

    if (!full_name || full_name.trim().length < 2) {
      return res.status(400).json({ success: false, error: 'Full name is required.' });
    }

    if (!['spouse', 'child', 'parent', 'sibling', 'other'].includes(relationship)) {
      return res.status(400).json({ success: false, error: 'Valid relationship (spouse, child, parent, sibling, other) is required.' });
    }

    const calculatedAge = age ? Number(age) : (date_of_birth ? calculateAge(date_of_birth) : null);

    const resDb = db.prepare(`
      INSERT INTO family_members (
        primary_patient_id, full_name, relationship, date_of_birth, age, gender, blood_group, medical_notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      req.user.id,
      full_name.trim(),
      relationship,
      date_of_birth || null,
      calculatedAge,
      gender || null,
      blood_group || null,
      medical_notes ? medical_notes.trim() : null
    );

    logAudit({
      userId: req.user.id,
      action: 'create',
      entity: 'family_member',
      entityId: resDb.lastInsertRowid,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      details: { relationship, full_name }
    });

    return res.status(201).json({
      success: true,
      message: 'Family member profile created successfully.',
      familyMemberId: resDb.lastInsertRowid
    });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

/**
 * DELETE /api/patient/family/:id
 */
router.delete('/family/:id', (req, res) => {
  try {
    const member = db.prepare('SELECT id FROM family_members WHERE id = ? AND primary_patient_id = ?').get(req.params.id, req.user.id);
    if (!member) {
      return res.status(404).json({ success: false, error: 'Family member not found.' });
    }

    db.prepare('DELETE FROM family_members WHERE id = ?').run(member.id);

    return res.json({ success: true, message: 'Family member profile removed.' });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
