const express = require('express');
const router = express.Router();
const { authenticate, requireRole } = require('../middleware/authMiddleware');
const paymentGateway = require('../services/paymentGateway');
const db = require('../db/connection');

// All payment routes require authentication
router.use(authenticate);

/**
 * 1. Create itemized invoice (Staff / Doctor / Admin)
 */
router.post('/invoices', requireRole('doctor', 'receptionist', 'admin'), (req, res) => {
  try {
    const { patientId, visitId, treatmentSittingId, items, discountBdt, vatPercent } = req.body;
    if (!patientId || !items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, error: 'Patient ID and at least one line item are required.' });
    }

    const invoice = paymentGateway.createInvoice({
      patientId: parseInt(patientId, 10),
      visitId: visitId ? parseInt(visitId, 10) : null,
      treatmentSittingId: treatmentSittingId ? parseInt(treatmentSittingId, 10) : null,
      items,
      discountBdt,
      vatPercent
    });

    res.status(201).json({ success: true, invoice });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

/**
 * 2. Get Single Invoice by ID
 */
router.get('/invoices/:id', (req, res) => {
  try {
    const invoice = paymentGateway.getInvoiceById(parseInt(req.params.id, 10));
    if (!invoice) {
      return res.status(404).json({ success: false, error: 'Invoice not found.' });
    }

    // Role check: patients can only access their own invoices
    if (req.user.role === 'patient' && invoice.patient_id !== req.user.id) {
      return res.status(403).json({ success: false, error: 'Access denied to this invoice.' });
    }

    res.json({ success: true, invoice });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 3. Initiate Online MFS Payment (bKash / Nagad / Rocket)
 */
router.post('/mfs/initiate', (req, res) => {
  try {
    const { invoiceId, gateway, amount, customerPhone, returnUrl } = req.body;
    if (!invoiceId || !gateway || !amount) {
      return res.status(400).json({ success: false, error: 'invoiceId, gateway, and amount are required.' });
    }

    const invoice = paymentGateway.getInvoiceById(parseInt(invoiceId, 10));
    if (!invoice) {
      return res.status(404).json({ success: false, error: 'Invoice not found.' });
    }

    if (req.user.role === 'patient' && invoice.patient_id !== req.user.id) {
      return res.status(403).json({ success: false, error: 'Access denied.' });
    }

    const session = paymentGateway.initiateMfsPayment({
      invoiceId: parseInt(invoiceId, 10),
      gateway,
      amount: parseFloat(amount),
      customerPhone: customerPhone || req.user.phone,
      returnUrl
    });

    res.json(session);
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

/**
 * 4. Execute Online MFS Payment (Verify OTP & PIN)
 */
router.post('/mfs/execute', (req, res) => {
  try {
    const { gatewayPaymentId, otp, pin } = req.body;
    if (!gatewayPaymentId || !otp || !pin) {
      return res.status(400).json({ success: false, error: 'gatewayPaymentId, otp, and pin are required.' });
    }

    const result = paymentGateway.executeMfsPayment({
      gatewayPaymentId,
      otp,
      pin,
      collectedByUserId: req.user.id
    });

    res.json(result);
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

/**
 * 5. Record Counter Payment (Receptionist / Cashier Collection)
 */
router.post('/counter', requireRole('receptionist', 'admin', 'doctor'), (req, res) => {
  try {
    const { invoiceId, amount, paymentMethod, transactionReference, notes } = req.body;
    if (!invoiceId || !amount || !paymentMethod) {
      return res.status(400).json({ success: false, error: 'invoiceId, amount, and paymentMethod are required.' });
    }

    const result = paymentGateway.recordCounterPayment({
      invoiceId: parseInt(invoiceId, 10),
      amount: parseFloat(amount),
      paymentMethod,
      transactionReference,
      collectedByUserId: req.user.id,
      notes
    });

    res.status(201).json(result);
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

/**
 * 6. Get Patient Dues Breakdown & Invoices
 */
router.get('/dues/patient/:patientId', (req, res) => {
  try {
    const targetPatientId = parseInt(req.params.patientId, 10);
    if (req.user.role === 'patient' && targetPatientId !== req.user.id) {
      return res.status(403).json({ success: false, error: 'Access denied.' });
    }

    const summary = paymentGateway.getPatientDuesSummary(targetPatientId);
    res.json({ success: true, ...summary });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 7. Get Official Printable Receipt Document
 */
router.get('/receipts/:receiptNumber', (req, res) => {
  try {
    const receiptDoc = paymentGateway.getReceiptDocument(req.params.receiptNumber);
    if (!receiptDoc) {
      return res.status(404).json({ success: false, error: 'Payment receipt not found.' });
    }

    res.json({ success: true, document: receiptDoc });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 8. List Recent Clinic Invoices (Billing Reception Desk)
 */
router.get('/all-invoices', requireRole('admin', 'receptionist'), (req, res) => {
  try {
    const invoices = db.prepare(`
      SELECT i.*, p.full_name AS patient_name, u.phone AS patient_phone
      FROM invoices i
      JOIN patients p ON i.patient_id = p.user_id
      JOIN users u ON p.user_id = u.id
      ORDER BY i.created_at DESC
      LIMIT 100
    `).all();

    res.json({ success: true, invoices });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
