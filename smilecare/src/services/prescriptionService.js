const crypto = require('crypto');
const db = require('../db/connection');
const auditService = require('./auditService');
const { generateQrSvg } = require('../utils/qrCodeGenerator');

class PrescriptionService {

  /**
   * Search / list pharmaceutical master formulary
   */
  getMedicines({ search, limit = 50 }) {
    if (search && search.trim()) {
      const q = `%${search.trim()}%`;
      return db.prepare(`
        SELECT * FROM medicines 
        WHERE is_active = 1 
          AND (brand_name LIKE ? OR generic_name LIKE ? OR therapeutic_class LIKE ?)
        ORDER BY brand_name ASC 
        LIMIT ?
      `).all(q, q, q, limit);
    }

    return db.prepare(`
      SELECT * FROM medicines 
      WHERE is_active = 1 
      ORDER BY brand_name ASC 
      LIMIT ?
    `).all(limit);
  }

  /**
   * Cross-check patient clinical medical history & drug allergies against medicines
   */
  checkDrugAllergies(patientId, medicineList = []) {
    const patientRow = db.prepare(`
      SELECT p.*, u.phone 
      FROM patients p 
      JOIN users u ON p.user_id = u.id 
      WHERE p.user_id = ?
    `).get(patientId);

    if (!patientRow) {
      throw new Error('Patient record not found.');
    }

    let medHistory = {};
    try {
      medHistory = typeof patientRow.medical_history === 'string' 
        ? JSON.parse(patientRow.medical_history || '{}') 
        : (patientRow.medical_history || {});
    } catch (e) {
      medHistory = {};
    }

    const patientAllergies = medHistory.allergies || {};
    const hasPenicillinAllergy = !!patientAllergies.penicillin;
    const hasAspirinAllergy = !!patientAllergies.aspirin;
    const hasAnestheticAllergy = !!patientAllergies.anesthetics;
    const hasBleedingDisorder = !!medHistory.bleeding_disorders;
    const isPregnant = !!medHistory.pregnancy_status;

    const warnings = [];

    for (const med of medicineList) {
      const name = (med.brand_name || med.medicine_name || '').toLowerCase();
      const generic = (med.generic_name || '').toLowerCase();
      const triggers = (med.known_allergy_triggers || '').toLowerCase();

      // Penicillin cross-check
      const isPenicillinFamily = triggers.includes('penicillin') || 
        generic.includes('amoxicillin') || 
        generic.includes('ampicillin') || 
        generic.includes('cloxacillin') || 
        generic.includes('penicillin') || 
        name.includes('moxacil') || 
        name.includes('fimoxyl') || 
        name.includes('a-clox') || 
        name.includes('augmentin');

      if (hasPenicillinAllergy && isPenicillinFamily) {
        warnings.push({
          severity: 'high',
          allergen: 'Penicillin Hypersensitivity',
          medicineName: med.brand_name || med.medicine_name,
          genericName: med.generic_name || 'Penicillin Family Antibiotic',
          message: 'CRITICAL: Patient has documented Penicillin allergy. Risk of severe anaphylaxis/angioedema. Suggest Clindamycin, Azithromycin, or Ciprofloxacin instead.'
        });
      }

      // Aspirin / NSAID cross-check
      const isNsaidFamily = triggers.includes('nsaid') || 
        triggers.includes('aspirin') || 
        generic.includes('ketorolac') || 
        generic.includes('ibuprofen') || 
        generic.includes('diclofenac') || 
        generic.includes('naproxen') || 
        name.includes('torax');

      if (hasAspirinAllergy && isNsaidFamily) {
        warnings.push({
          severity: 'high',
          allergen: 'Aspirin / NSAID Hypersensitivity',
          medicineName: med.brand_name || med.medicine_name,
          genericName: med.generic_name || 'NSAID Analgesic',
          message: 'WARNING: Patient is allergic to Aspirin/NSAIDs. Ketorolac/NSAIDs can trigger bronchospasm. Suggest Paracetamol or Tramadol.'
        });
      }

      // Bleeding disorder vs NSAID check
      if (hasBleedingDisorder && isNsaidFamily) {
        warnings.push({
          severity: 'medium',
          allergen: 'Bleeding Risk / Platelet Dysfunction',
          medicineName: med.brand_name || med.medicine_name,
          genericName: med.generic_name || 'NSAID',
          message: 'CAUTION: Patient has documented bleeding disorders. NSAIDs inhibit platelet aggregation and increase post-extraction hemorrhage risk.'
        });
      }

      // Pregnancy check
      if (isPregnant && (isNsaidFamily || generic.includes('ciprofloxacin') || generic.includes('metronidazole'))) {
        warnings.push({
          severity: 'medium',
          allergen: 'Pregnancy Safety Warning',
          medicineName: med.brand_name || med.medicine_name,
          genericName: med.generic_name,
          message: 'NOTICE: Patient is pregnant. Verify FDA pregnancy category for dental antibiotics/analgesics.'
        });
      }
    }

    return {
      hasWarning: warnings.length > 0,
      hasCritical: warnings.some(w => w.severity === 'high'),
      warnings
    };
  }

  /**
   * Issue a versioned clinical prescription and visit invoice receipt
   */
  issuePrescription({
    doctorUserId,
    visitId,
    patientId,
    medicineItems = [],
    allergyWarningAcknowledged = false,
    overrideReason = '',
    nextSittingDate = null,
    nextSittingInstructions = '',
    billingData = {}
  }) {
    // 1. Verify doctor
    const doctor = db.prepare('SELECT * FROM doctors WHERE user_id = ?').get(doctorUserId);
    if (!doctor) {
      throw new Error('Authorized doctor record required to issue prescriptions.');
    }

    // 2. Verify visit
    const visit = db.prepare('SELECT * FROM visits WHERE id = ?').get(visitId);
    if (!visit) {
      throw new Error('Visit record not found.');
    }
    if (visit.patient_id !== Number(patientId)) {
      throw new Error('Visit does not belong to specified patient.');
    }

    // 3. Drug allergy safety check
    const allergyCheck = this.checkDrugAllergies(patientId, medicineItems);
    if (allergyCheck.hasCritical && !allergyWarningAcknowledged) {
      const conflictNames = allergyCheck.warnings.map(w => w.medicineName).join(', ');
      throw new Error(`CRITICAL DRUG ALLERGY WARNING: Prescribed medicine(s) [${conflictNames}] conflict with patient allergies. Explicit clinical acknowledgement required.`);
    }

    // 4. Handle Versioning (Immutable audit history)
    const existingRx = db.prepare(`
      SELECT id, version FROM prescriptions 
      WHERE visit_id = ? AND is_current = 1
    `).get(visitId);

    let nextVersion = 1;
    if (existingRx) {
      const maxVer = db.prepare('SELECT MAX(version) AS max_v FROM prescriptions WHERE visit_id = ?').get(visitId);
      nextVersion = (maxVer.max_v || 1) + 1;
    }

    // Generate unique verification code & digital signature
    const qrCode = `SCD-RX-${crypto.randomBytes(3).toString('hex').toUpperCase()}-${Date.now().toString(36).slice(-5).toUpperCase()}`;
    const digitalSignature = `BMDC-SEAL-${doctor.bmdc_number}-${crypto.createHmac('sha256', process.env.JWT_SECRET || 'smilecare-secret').update(`${visitId}:${patientId}:${nextVersion}:${qrCode}`).digest('hex').slice(0, 16).toUpperCase()}`;

    // Database transaction
    let newPrescriptionId;
    let invoiceRecord;

    db.transaction(() => {
      // If updating, set previous active versions to is_current = 0
      if (existingRx) {
        db.prepare('UPDATE prescriptions SET is_current = 0 WHERE visit_id = ?').run(visitId);
      }

      // Insert Prescription
      const rxInsert = db.prepare(`
        INSERT INTO prescriptions (
          visit_id, patient_id, doctor_id, version, is_current, 
          allergy_warning_flagged, allergy_warning_acknowledged, 
          digital_signature, qr_verification_code, 
          next_sitting_date, next_sitting_instructions
        ) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)
      `).run(
        visitId,
        patientId,
        doctor.id,
        nextVersion,
        allergyCheck.hasWarning ? 1 : 0,
        allergyWarningAcknowledged ? 1 : 0,
        digitalSignature,
        qrCode,
        nextSittingDate || null,
        nextSittingInstructions || null
      );

      newPrescriptionId = rxInsert.lastInsertRowid;

      // Insert Prescription Items (BD 1+0+1 notation)
      const itemInsert = db.prepare(`
        INSERT INTO prescription_items (
          prescription_id, medicine_id, medicine_name, generic_name, 
          dosage_form, strength, dose_pattern, duration, timing, special_instructions
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const item of medicineItems) {
        itemInsert.run(
          newPrescriptionId,
          item.medicine_id || null,
          item.medicine_name || item.brand_name,
          item.generic_name || null,
          item.dosage_form || 'Tab',
          item.strength || '500mg',
          item.dose_pattern || '1+0+1',
          item.duration || '5 days',
          item.timing || 'after_meal',
          item.special_instructions || null
        );
      }

      // Handle Billing Invoice & Payment Receipt
      const existingInv = db.prepare('SELECT * FROM invoices WHERE visit_id = ?').get(visitId);
      const consultationFee = Number(doctor.consultation_fee_bdt || 0);
      const procedureFee = Number(billingData.procedureFee || 0);
      const subtotal = Number(billingData.subtotalBdt !== undefined ? billingData.subtotalBdt : (consultationFee + procedureFee));
      const discount = Number(billingData.discountBdt || 0);
      const vat = Number(billingData.vatBdt || 0);
      const total = Math.max(0, subtotal - discount + vat);
      const paid = Math.min(total, Number(billingData.paidAmountBdt || total));
      const due = Math.max(0, total - paid);
      const paymentStatus = due <= 0 ? 'paid' : (paid > 0 ? 'partially_paid' : 'unpaid');

      let invoiceId;
      if (existingInv) {
        db.prepare(`
          UPDATE invoices SET 
            subtotal_bdt = ?, discount_bdt = ?, vat_bdt = ?, 
            total_bdt = ?, paid_amount_bdt = ?, due_amount_bdt = ?, 
            payment_status = ? 
          WHERE id = ?
        `).run(subtotal, discount, vat, total, paid, due, paymentStatus, existingInv.id);
        invoiceId = existingInv.id;
        invoiceRecord = { ...existingInv, subtotal_bdt: subtotal, discount_bdt: discount, total_bdt: total, paid_amount_bdt: paid, due_amount_bdt: due, payment_status: paymentStatus };
      } else {
        const invCount = db.prepare('SELECT COUNT(*) AS c FROM invoices').get().c;
        const invoiceNumber = `INV-${new Date().getFullYear()}-${String(invCount + 1).padStart(5, '0')}`;
        const invRes = db.prepare(`
          INSERT INTO invoices (
            invoice_number, visit_id, patient_id, subtotal_bdt, 
            discount_bdt, vat_bdt, total_bdt, paid_amount_bdt, 
            due_amount_bdt, payment_status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(invoiceNumber, visitId, patientId, subtotal, discount, vat, total, paid, due, paymentStatus);
        invoiceId = invRes.lastInsertRowid;
        invoiceRecord = { id: invoiceId, invoice_number: invoiceNumber, total_bdt: total, paid_amount_bdt: paid, due_amount_bdt: due, payment_status: paymentStatus };
      }

      // Record Payment if paid > 0
      if (paid > 0 && billingData.paymentMethod) {
        const payCount = db.prepare('SELECT COUNT(*) AS c FROM payments').get().c;
        const receiptNumber = `REC-${new Date().getFullYear()}-${String(payCount + 1).padStart(5, '0')}`;
        db.prepare(`
          INSERT INTO payments (
            invoice_id, receipt_number, amount_bdt, payment_method, 
            transaction_reference, collected_by_user_id, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(
          invoiceId,
          receiptNumber,
          paid,
          billingData.paymentMethod || 'cash',
          billingData.transactionReference || null,
          doctorUserId,
          `Payment for visit #${visit.visit_number}`
        );
        invoiceRecord.receipt_number = receiptNumber;
      }

      // Audit Log
      auditService.log({
        userId: doctorUserId,
        action: existingRx ? 'update' : 'create',
        entity: 'prescription',
        entityId: newPrescriptionId,
        details: {
          visitId,
          patientId,
          version: nextVersion,
          qrCode,
          digitalSignature,
          allergyWarningFlagged: allergyCheck.hasWarning,
          allergyWarningAcknowledged,
          overrideReason: overrideReason || null,
          medicineCount: medicineItems.length,
          totalBdt: total,
          paidBdt: paid
        }
      });
    })();

    return {
      success: true,
      prescriptionId: newPrescriptionId,
      version: nextVersion,
      qrVerificationCode: qrCode,
      digitalSignature,
      invoice: invoiceRecord
    };
  }

  /**
   * Compile the complete Unified Visit Document & Digital Receipt
   */
  getUnifiedVisitDocument(identifier) {
    // Identifier can be numeric prescription ID or QR verification code string
    let rx;
    if (typeof identifier === 'number' || /^\d+$/.test(identifier)) {
      rx = db.prepare('SELECT * FROM prescriptions WHERE id = ?').get(identifier);
    } else {
      rx = db.prepare('SELECT * FROM prescriptions WHERE qr_verification_code = ?').get(identifier);
    }

    if (!rx) {
      throw new Error('Prescription record not found.');
    }

    // 1. Doctor & BMDC Details
    const doctor = db.prepare(`
      SELECT d.*, u.phone AS doctor_phone, u.email AS doctor_email 
      FROM doctors d 
      JOIN users u ON d.user_id = u.id 
      WHERE d.id = ?
    `).get(rx.doctor_id);

    // 2. Patient Details & Medical History
    const patient = db.prepare(`
      SELECT p.*, u.phone AS patient_phone, u.email AS patient_email 
      FROM patients p 
      JOIN users u ON p.user_id = u.id 
      WHERE p.user_id = ?
    `).get(rx.patient_id);

    let medHistory = {};
    try {
      medHistory = typeof patient.medical_history === 'string' 
        ? JSON.parse(patient.medical_history || '{}') 
        : (patient.medical_history || {});
    } catch (e) {
      medHistory = {};
    }

    // 3. Clinical Visit Details
    const visit = db.prepare(`
      SELECT v.*, p.name AS procedure_name, p.code AS procedure_code, 
             p.pre_op_instructions_en, p.pre_op_instructions_bn,
             p.post_op_instructions_en, p.post_op_instructions_bn,
             p.base_price_bdt, p.anesthesia_required
      FROM visits v 
      LEFT JOIN procedures p ON v.procedure_id = p.id 
      WHERE v.id = ?
    `).get(rx.visit_id);

    // 4. Prescription Items
    const items = db.prepare(`
      SELECT * FROM prescription_items 
      WHERE prescription_id = ? 
      ORDER BY id ASC
    `).all(rx.id);

    // 5. Dental Chart Entries for this visit / patient
    const chartEntries = db.prepare(`
      SELECT * FROM dental_chart_entries 
      WHERE patient_id = ? AND (visit_id = ? OR visit_id IS NULL)
      ORDER BY tooth_number ASC
    `).all(rx.patient_id, rx.visit_id);

    // 6. Procedure Equipment & Checklist
    let equipment = [];
    if (visit && visit.procedure_id) {
      equipment = db.prepare(`
        SELECT * FROM procedure_equipment 
        WHERE procedure_id = ? 
        ORDER BY id ASC
      `).all(visit.procedure_id);
    }

    // 7. Invoice & Payments
    const invoice = db.prepare(`
      SELECT * FROM invoices 
      WHERE visit_id = ? 
      ORDER BY id DESC LIMIT 1
    `).get(rx.visit_id);

    let payments = [];
    if (invoice) {
      payments = db.prepare(`
        SELECT * FROM payments 
        WHERE invoice_id = ? 
        ORDER BY paid_at DESC
      `).all(invoice.id);
    }

    // 8. Generate SVG QR Code for verification link
    const verificationUrl = `https://smilecare.bd/verify/${rx.qr_verification_code}`;
    const qrSvg = generateQrSvg(verificationUrl, { size: 130, margin: 2 });

    // 9. All versions for audit trail
    const allVersions = db.prepare(`
      SELECT id, version, is_current, digital_signature, qr_verification_code, created_at 
      FROM prescriptions 
      WHERE visit_id = ? 
      ORDER BY version DESC
    `).all(rx.visit_id);

    return {
      clinic: {
        name: 'SmileCare Dental Clinic Ltd.',
        motto: 'Advanced Dental Surgery & Comprehensive Oral Healthcare',
        address: 'House 42, Road 11, Block D, Banani, Dhaka-1213, Bangladesh',
        phone: '+880 1811-112222 / +880 2-9876543',
        email: 'care@smilecare.bd',
        license: 'DGHS-DNT-2024-8921',
        branches: ['Dhaka (Banani)', 'Dhaka (Dhanmondi)', 'Chittagong (GEC)']
      },
      doctor: {
        id: doctor.id,
        name: doctor.full_name,
        bmdcNumber: doctor.bmdc_number,
        degrees: doctor.degrees,
        specialty: doctor.specialty,
        phone: doctor.doctor_phone,
        email: doctor.doctor_email
      },
      patient: {
        id: patient.user_id,
        name: patient.full_name,
        phone: patient.patient_phone,
        dateOfBirth: patient.date_of_birth,
        age: patient.age || 30,
        gender: patient.gender,
        bloodGroup: patient.blood_group,
        address: `${patient.address_district || 'Dhaka'}, ${patient.address_division || 'Dhaka'}`,
        emergencyContact: `${patient.emergency_contact_name} (${patient.emergency_contact_phone})`,
        allergies: medHistory.allergies || {},
        medicalHistory: medHistory
      },
      visit: {
        id: visit.id,
        visitNumber: visit.visit_number,
        visitDate: visit.created_at,
        chiefComplaint: visit.chief_complaint,
        examinationNotes: visit.examination_notes,
        diagnosis: visit.diagnosis,
        procedureName: visit.procedure_name,
        procedureCode: visit.procedure_code,
        anesthesiaRequired: visit.anesthesia_required === 1,
        preOpInstructions: {
          en: visit.pre_op_instructions_en,
          bn: visit.pre_op_instructions_bn
        },
        postOpInstructions: {
          en: visit.post_op_instructions_en,
          bn: visit.post_op_instructions_bn
        }
      },
      prescription: {
        id: rx.id,
        version: rx.version,
        isCurrent: rx.is_current === 1,
        allergyWarningFlagged: rx.allergy_warning_flagged === 1,
        allergyWarningAcknowledged: rx.allergy_warning_acknowledged === 1,
        digitalSignature: rx.digital_signature,
        qrVerificationCode: rx.qr_verification_code,
        qrSvg,
        verificationUrl,
        nextSittingDate: rx.next_sitting_date,
        nextSittingInstructions: rx.next_sitting_instructions,
        issuedAt: rx.created_at,
        items: items.map(it => ({
          id: it.id,
          medicineName: it.medicine_name,
          genericName: it.generic_name,
          dosageForm: it.dosage_form,
          strength: it.strength,
          dosePattern: it.dose_pattern, // e.g. 1+0+1
          duration: it.duration,         // e.g. 5 days
          timing: it.timing,             // before_meal, after_meal
          specialInstructions: it.special_instructions
        }))
      },
      dentalChart: chartEntries,
      equipment,
      billing: invoice ? {
        invoiceNumber: invoice.invoice_number,
        subtotalBdt: invoice.subtotal_bdt,
        discountBdt: invoice.discount_bdt,
        vatBdt: invoice.vat_bdt,
        totalBdt: invoice.total_bdt,
        paidBdt: invoice.paid_amount_bdt,
        dueBdt: invoice.due_amount_bdt,
        paymentStatus: invoice.payment_status,
        payments: payments.map(p => ({
          receiptNumber: p.receipt_number,
          amountBdt: p.amount_bdt,
          method: p.payment_method,
          transactionRef: p.transaction_reference,
          paidAt: p.paid_at
        }))
      } : null,
      versionHistory: allVersions
    };
  }

  /**
   * Public QR verification endpoint logic
   */
  verifyPrescription(qrCode) {
    const rx = db.prepare(`
      SELECT p.id, p.version, p.is_current, p.digital_signature, p.created_at,
             d.full_name AS doctor_name, d.bmdc_number, d.specialty, d.degrees,
             pt.full_name AS patient_name, pt.gender AS patient_gender,
             v.visit_number, v.diagnosis, v.chief_complaint
      FROM prescriptions p
      JOIN doctors d ON p.doctor_id = d.id
      JOIN patients pt ON p.patient_id = pt.user_id
      JOIN visits v ON p.visit_id = v.id
      WHERE p.qr_verification_code = ?
    `).get(qrCode);

    if (!rx) {
      return {
        verified: false,
        message: 'Invalid or unrecognized SmileCare verification code.'
      };
    }

    const items = db.prepare(`
      SELECT medicine_name, generic_name, dosage_form, strength, dose_pattern, duration, timing 
      FROM prescription_items 
      WHERE prescription_id = ?
    `).all(rx.id);

    return {
      verified: true,
      authenticity: 'AUTHENTIC & DIGITALLY VERIFIED',
      clinic: 'SmileCare Dental Clinic Ltd. (Dhaka, Bangladesh)',
      bmdcCredential: {
        doctorName: rx.doctor_name,
        bmdcNumber: rx.bmdc_number,
        specialty: rx.specialty,
        degrees: rx.degrees
      },
      patientInitials: rx.patient_name.replace(/\b(\w)\w+/g, '$1.'),
      gender: rx.patient_gender,
      visitNumber: rx.visit_number,
      diagnosis: rx.diagnosis,
      issuedAt: rx.created_at,
      version: `v${rx.version}`,
      isCurrentVersion: rx.is_current === 1,
      digitalSeal: rx.digital_signature,
      prescribedMedicines: items
    };
  }

  /**
   * Get all prescriptions & receipts for patient EHR passport
   */
  getPrescriptionsForPatient(patientId) {
    const rxList = db.prepare(`
      SELECT p.id, p.visit_id, p.version, p.is_current, p.digital_signature, 
             p.qr_verification_code, p.next_sitting_date, p.created_at,
             d.full_name AS doctor_name, d.bmdc_number, d.specialty,
             v.visit_number, v.chief_complaint, v.diagnosis,
             i.invoice_number, i.total_bdt, i.paid_amount_bdt, i.due_amount_bdt, i.payment_status
      FROM prescriptions p
      JOIN doctors d ON p.doctor_id = d.id
      JOIN visits v ON p.visit_id = v.id
      LEFT JOIN invoices i ON v.id = i.visit_id
      WHERE p.patient_id = ? AND p.is_current = 1
      ORDER BY p.created_at DESC
    `).all(patientId);

    return rxList.map(rx => {
      const items = db.prepare(`
        SELECT medicine_name, generic_name, dosage_form, strength, dose_pattern, duration, timing 
        FROM prescription_items 
        WHERE prescription_id = ?
      `).all(rx.id);
      return { ...rx, items };
    });
  }

  /**
   * Version history for a visit's prescription
   */
  getPrescriptionVersions(visitId) {
    return db.prepare(`
      SELECT p.id, p.version, p.is_current, p.allergy_warning_flagged, 
             p.allergy_warning_acknowledged, p.digital_signature, 
             p.qr_verification_code, p.created_at,
             d.full_name AS doctor_name, d.bmdc_number
      FROM prescriptions p
      JOIN doctors d ON p.doctor_id = d.id
      WHERE p.visit_id = ?
      ORDER BY p.version DESC
    `).all(visitId);
  }
}

module.exports = new PrescriptionService();
