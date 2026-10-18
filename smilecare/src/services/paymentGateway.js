const crypto = require('crypto');
const db = require('../db/connection');
const { sendSms } = require('./smsGateway');
const { logAudit } = require('./auditService');

/**
 * SmileCare Dental — Abstracted Bangladesh MFS & Payment Gateway Service
 * Supports bKash, Nagad, Rocket, POS Card, and Counter Cash payments.
 */

// Generate sequential or collision-resistant financial identifiers
function generateInvoiceNumber() {
  const year = new Date().getFullYear();
  const countRow = db.prepare('SELECT COUNT(*) AS c FROM invoices').get();
  const nextNum = (countRow ? countRow.c : 0) + 1;
  const randSuffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `INV-${year}-${String(nextNum).padStart(4, '0')}-${randSuffix}`;
}

function generateReceiptNumber() {
  const year = new Date().getFullYear();
  const countRow = db.prepare('SELECT COUNT(*) AS c FROM payments').get();
  const nextNum = (countRow ? countRow.c : 0) + 1;
  const randSuffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `REC-${year}-${String(nextNum).padStart(4, '0')}-${randSuffix}`;
}

function generateMfsTrxId(gateway) {
  const prefix = gateway === 'bkash' ? 'BK9X' : gateway === 'nagad' ? 'NG7D' : gateway === 'rocket' ? 'RK3M' : 'TX';
  return `${prefix}${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

/**
 * 1. Create or ensure itemized invoice
 */
function createInvoice({ patientId, visitId = null, treatmentSittingId = null, items = [], discountBdt = 0, vatPercent = 0 }) {
  if (!patientId) {
    throw new Error('Patient ID is mandatory to create an invoice.');
  }

  // Calculate financials
  let subtotal = 0;
  items.forEach(it => {
    const qty = it.quantity || 1;
    const unitPrice = parseFloat(it.unit_price_bdt !== undefined ? it.unit_price_bdt : it.unitPriceBdt) || 0;
    subtotal += qty * unitPrice;
  });

  const discount = Math.min(subtotal, Math.max(0, parseFloat(discountBdt) || 0));
  const taxable = subtotal - discount;
  const vat = taxable > 0 ? (taxable * (parseFloat(vatPercent) || 0)) / 100 : 0;
  const total = taxable + vat;

  const invoiceNumber = generateInvoiceNumber();

  let invoiceId;
  db.transaction(() => {
    const res = db.prepare(`
      INSERT INTO invoices (
        invoice_number, visit_id, patient_id, treatment_sitting_id,
        subtotal_bdt, discount_bdt, vat_bdt, total_bdt,
        paid_amount_bdt, due_amount_bdt, payment_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0.00, ?, 'unpaid')
    `).run(invoiceNumber, visitId, patientId, treatmentSittingId, subtotal, discount, vat, total, total);

    invoiceId = res.lastInsertRowid;

    // Insert itemized lines
    const insertItem = db.prepare(`
      INSERT INTO invoice_items (invoice_id, item_type, description, quantity, unit_price_bdt, total_price_bdt)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    for (const it of items) {
      const qty = it.quantity || 1;
      const unit = parseFloat(it.unit_price_bdt !== undefined ? it.unit_price_bdt : it.unitPriceBdt) || 0;
      const itemTotal = qty * unit;
      insertItem.run(invoiceId, it.item_type || it.itemType || 'other', it.description || it.item_name || 'Clinical service', qty, unit, itemTotal);
    }

    if (treatmentSittingId) {
      db.prepare('UPDATE treatment_sittings SET invoice_id = ? WHERE id = ?').run(invoiceId, treatmentSittingId);
    }
  })();

  return getInvoiceById(invoiceId);
}

/**
 * 2. Get Invoice by ID with line items and payment transactions
 */
function getInvoiceById(invoiceId) {
  const inv = db.prepare(`
    SELECT i.*, p.full_name AS patient_name, u.phone AS patient_phone
    FROM invoices i
    JOIN patients p ON i.patient_id = p.user_id
    JOIN users u ON p.user_id = u.id
    WHERE i.id = ?
  `).get(invoiceId);

  if (!inv) return null;

  const items = db.prepare('SELECT * FROM invoice_items WHERE invoice_id = ?').all(invoiceId);
  const payments = db.prepare(`
    SELECT pay.*, u.role AS collected_by_role
    FROM payments pay
    LEFT JOIN users u ON pay.collected_by_user_id = u.id
    WHERE pay.invoice_id = ?
    ORDER BY pay.paid_at DESC
  `).all(invoiceId);

  return {
    ...inv,
    items,
    payments
  };
}

/**
 * 3. Initiate Online MFS Payment (bKash / Nagad Tokenized Checkout)
 */
function initiateMfsPayment({ invoiceId, gateway, amount, customerPhone, returnUrl = '' }) {
  const normalizedGateway = (gateway || '').toLowerCase();
  if (!['bkash', 'nagad', 'rocket'].includes(normalizedGateway)) {
    throw new Error('Supported MFS gateways are bkash, nagad, and rocket.');
  }

  const invoice = getInvoiceById(invoiceId);
  if (!invoice) {
    throw new Error('Invoice not found.');
  }

  if (invoice.payment_status === 'paid' || invoice.due_amount_bdt <= 0) {
    throw new Error('This invoice is already fully paid.');
  }

  const payAmount = parseFloat(amount);
  if (isNaN(payAmount) || payAmount <= 0) {
    throw new Error('Payment amount must be greater than zero.');
  }

  if (payAmount > invoice.due_amount_bdt + 0.01) {
    throw new Error(`Amount ৳${payAmount} exceeds outstanding balance of ৳${invoice.due_amount_bdt}.`);
  }

  // Generate unique MFS gateway payment reference
  const gatewayPaymentId = `${normalizedGateway.toUpperCase()}_PAY_${Date.now()}_${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  const res = db.prepare(`
    INSERT INTO payment_transactions (
      invoice_id, gateway, gateway_payment_id, amount_bdt,
      currency, status, customer_phone, merchant_invoice_number, gateway_response_json
    ) VALUES (?, ?, ?, ?, 'BDT', 'pending_otp', ?, ?, ?)
  `).run(
    invoiceId,
    normalizedGateway,
    gatewayPaymentId,
    payAmount,
    customerPhone || invoice.patient_phone,
    invoice.invoice_number,
    JSON.stringify({
      merchant: 'SmileCare Dental Clinic Ltd.',
      merchantShortCode: '01811112222',
      intent: 'sale',
      sandbox: true,
      returnUrl
    })
  );

  return {
    success: true,
    gateway: normalizedGateway,
    gatewayPaymentId,
    amount: payAmount,
    currency: 'BDT',
    invoiceNumber: invoice.invoice_number,
    merchantName: 'SmileCare Dental Clinic Ltd.',
    customerPhone: customerPhone || invoice.patient_phone,
    devSandboxOtp: '123456',
    devSandboxPin: '1234',
    instructions: `Enter OTP (Sandbox default: 123456) and PIN (Sandbox default: 1234) to authorize ৳${payAmount} charge.`
  };
}

/**
 * 4. Execute MFS Payment (Verify OTP & PIN in Sandbox)
 */
function executeMfsPayment({ gatewayPaymentId, otp, pin, collectedByUserId = null }) {
  const tx = db.prepare('SELECT * FROM payment_transactions WHERE gateway_payment_id = ?').get(gatewayPaymentId);
  if (!tx) {
    throw new Error('Invalid or expired payment transaction reference.');
  }

  if (tx.status === 'completed') {
    throw new Error('This payment transaction has already been executed.');
  }

  // Sandbox OTP verification
  if (String(otp).trim() !== '123456' && String(otp).trim().length !== 6) {
    throw new Error('Invalid OTP code. For sandbox testing, use 123456.');
  }

  // Sandbox PIN verification
  if (!pin || String(pin).trim().length < 4) {
    throw new Error('Please enter a valid 4-digit or 5-digit MFS PIN.');
  }

  const invoice = getInvoiceById(tx.invoice_id);
  if (!invoice) {
    throw new Error('Linked invoice not found.');
  }

  const trxId = generateMfsTrxId(tx.gateway);
  const receiptNumber = generateReceiptNumber();

  // Find system user or reception user for collection credit
  let collectorId = collectedByUserId;
  if (!collectorId) {
    const adminUser = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();
    collectorId = adminUser ? adminUser.id : 1;
  }

  let paymentRecord;
  let updatedInvoice;

  db.transaction(() => {
    // 1. Insert Payment
    const payRes = db.prepare(`
      INSERT INTO payments (
        invoice_id, receipt_number, amount_bdt, payment_method,
        transaction_reference, collected_by_user_id, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      tx.invoice_id,
      receiptNumber,
      tx.amount_bdt,
      tx.gateway,
      trxId,
      collectorId,
      `Authorized via ${tx.gateway.toUpperCase()} Gateway (TrxID: ${trxId})`
    );

    const paymentId = payRes.lastInsertRowid;

    // 2. Recalculate invoice dues
    const newPaid = Number(invoice.paid_amount_bdt) + Number(tx.amount_bdt);
    const newDue = Math.max(0, Number(invoice.total_bdt) - newPaid);
    const newStatus = newDue <= 0.01 ? 'paid' : 'partially_paid';

    db.prepare(`
      UPDATE invoices
      SET paid_amount_bdt = ?, due_amount_bdt = ?, payment_status = ?
      WHERE id = ?
    `).run(newPaid, newDue, newStatus, tx.invoice_id);

    // 3. If invoice is linked to a treatment plan sitting, update sitting status if fully paid
    if (invoice.treatment_sitting_id && newDue <= 0.01) {
      db.prepare(`
        UPDATE treatment_sittings
        SET status = 'completed'
        WHERE id = ?
      `).run(invoice.treatment_sitting_id);
    }

    // 4. Update payment transaction record
    db.prepare(`
      UPDATE payment_transactions
      SET status = 'completed',
          transaction_reference = ?,
          completed_at = CURRENT_TIMESTAMP,
          gateway_response_json = ?
      WHERE id = ?
    `).run(
      trxId,
      JSON.stringify({
        trxId,
        receiptNumber,
        executedAt: new Date().toISOString(),
        verified: true
      }),
      tx.id
    );

    // 5. Audit Log
    logAudit({
      userId: invoice.patient_id,
      action: 'create',
      entity: 'invoice',
      entityId: paymentId,
      details: {
        eventType: 'PAYMENT_COMPLETED',
        receiptNumber,
        gateway: tx.gateway,
        trxId,
        amountBdt: tx.amount_bdt,
        remainingDue: newDue
      }
    });

    paymentRecord = db.prepare('SELECT * FROM payments WHERE id = ?').get(paymentId);
  })();

  // 6. Dispatch SMS confirmation
  try {
    sendSms(
      tx.customer_phone || invoice.patient_phone,
      `SmileCare: Payment of ৳${tx.amount_bdt} received via ${tx.gateway.toUpperCase()} (TrxID: ${trxId}). Receipt #${receiptNumber}. Remaining Due: ৳${Math.max(0, invoice.total_bdt - (invoice.paid_amount_bdt + tx.amount_bdt))}. Thank you.`
    );
  } catch (e) {}

  updatedInvoice = getInvoiceById(tx.invoice_id);

  return {
    success: true,
    receipt: paymentRecord,
    invoice: updatedInvoice,
    receiptNumber,
    transactionReference: trxId,
    message: `Payment of ৳${tx.amount_bdt} successfully authorized and recorded.`
  };
}

/**
 * 5. Record Counter Payment (Receptionist / Cashier Collection)
 */
function recordCounterPayment({ invoiceId, amount, paymentMethod, transactionReference = null, collectedByUserId, notes = '' }) {
  const invoice = getInvoiceById(invoiceId);
  if (!invoice) {
    throw new Error('Invoice not found.');
  }

  const payAmount = parseFloat(amount);
  if (isNaN(payAmount) || payAmount <= 0) {
    throw new Error('Payment amount must be greater than zero.');
  }

  if (payAmount > invoice.due_amount_bdt + 0.01) {
    throw new Error(`Amount ৳${payAmount} exceeds remaining due balance of ৳${invoice.due_amount_bdt}.`);
  }

  const validMethods = ['cash', 'bkash', 'nagad', 'rocket', 'card'];
  const method = (paymentMethod || 'cash').toLowerCase();
  if (!validMethods.includes(method)) {
    throw new Error(`Invalid payment method: ${paymentMethod}`);
  }

  const receiptNumber = generateReceiptNumber();
  const trxRef = transactionReference || (method === 'cash' ? `CASH-VOUCHER-${receiptNumber}` : generateMfsTrxId(method));

  let paymentRecord;
  let updatedInvoice;

  db.transaction(() => {
    const payRes = db.prepare(`
      INSERT INTO payments (
        invoice_id, receipt_number, amount_bdt, payment_method,
        transaction_reference, collected_by_user_id, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(invoiceId, receiptNumber, payAmount, method, trxRef, collectedByUserId, notes);

    const paymentId = payRes.lastInsertRowid;

    const newPaid = Number(invoice.paid_amount_bdt) + payAmount;
    const newDue = Math.max(0, Number(invoice.total_bdt) - newPaid);
    const newStatus = newDue <= 0.01 ? 'paid' : 'partially_paid';

    db.prepare(`
      UPDATE invoices
      SET paid_amount_bdt = ?, due_amount_bdt = ?, payment_status = ?
      WHERE id = ?
    `).run(newPaid, newDue, newStatus, invoiceId);

    if (invoice.treatment_sitting_id && newDue <= 0.01) {
      db.prepare(`
        UPDATE treatment_sittings
        SET status = 'completed'
        WHERE id = ?
      `).run(invoice.treatment_sitting_id);
    }

    logAudit({
      userId: collectedByUserId,
      action: 'create',
      entity: 'invoice',
      entityId: paymentId,
      details: {
        eventType: 'COUNTER_PAYMENT_COLLECTED',
        receiptNumber,
        method,
        amountBdt: payAmount,
        invoiceNumber: invoice.invoice_number,
        remainingDue: newDue
      }
    });

    paymentRecord = db.prepare('SELECT * FROM payments WHERE id = ?').get(paymentId);
  })();

  try {
    sendSms(
      invoice.patient_phone,
      `SmileCare: Received ৳${payAmount} via ${method.toUpperCase()} for Inv #${invoice.invoice_number}. Receipt: #${receiptNumber}. Outstanding Due: ৳${Math.max(0, invoice.total_bdt - (invoice.paid_amount_bdt + payAmount))}.`
    );
  } catch (e) {}

  updatedInvoice = getInvoiceById(invoiceId);

  return {
    success: true,
    receipt: paymentRecord,
    invoice: updatedInvoice,
    receiptNumber
  };
}

/**
 * 6. Get Patient Dues & Invoices Breakdown
 */
function getPatientDuesSummary(patientId) {
  const invoices = db.prepare(`
    SELECT i.*, 
      v.diagnosis, v.visit_number,
      p.name AS procedure_name
    FROM invoices i
    LEFT JOIN visits v ON i.visit_id = v.id
    LEFT JOIN procedures p ON v.procedure_id = p.id
    WHERE i.patient_id = ?
    ORDER BY i.created_at DESC
  `).all(patientId);

  let totalBilled = 0;
  let totalPaid = 0;
  let totalDue = 0;

  const invoiceList = invoices.map(inv => {
    totalBilled += Number(inv.total_bdt || 0);
    totalPaid += Number(inv.paid_amount_bdt || 0);
    totalDue += Number(inv.due_amount_bdt || 0);

    const items = db.prepare('SELECT * FROM invoice_items WHERE invoice_id = ?').all(inv.id);
    const payments = db.prepare('SELECT * FROM payments WHERE invoice_id = ? ORDER BY paid_at DESC').all(inv.id);

    return {
      ...inv,
      items,
      payments
    };
  });

  // Treatment plan sittings tracking
  const sittings = db.prepare(`
    SELECT ts.*, tp.title AS plan_title, p.name AS procedure_name,
           inv.invoice_number, inv.payment_status AS invoice_payment_status,
           inv.due_amount_bdt AS sitting_due
    FROM treatment_sittings ts
    JOIN treatment_plans tp ON ts.treatment_plan_id = tp.id
    JOIN procedures p ON ts.procedure_id = p.id
    LEFT JOIN invoices inv ON ts.invoice_id = inv.id
    WHERE tp.patient_id = ?
    ORDER BY tp.id ASC, ts.sitting_number ASC
  `).all(patientId);

  return {
    patientId,
    totalBilledBdt: totalBilled,
    totalPaidBdt: totalPaid,
    totalOutstandingDueBdt: totalDue,
    invoices: invoiceList,
    treatmentSittings: sittings
  };
}

/**
 * 7. Get Printable Official Payment Receipt Details
 */
function getReceiptDocument(receiptNumber) {
  const pay = db.prepare(`
    SELECT p.*, 
      i.invoice_number, i.total_bdt, i.paid_amount_bdt, i.due_amount_bdt, i.payment_status,
      pt.full_name AS patient_name, u_pt.phone AS patient_phone, pt.age AS patient_age, pt.gender AS patient_gender,
      u.full_name AS collector_name, u.role AS collector_role
    FROM payments p
    JOIN invoices i ON p.invoice_id = i.id
    JOIN patients pt ON i.patient_id = pt.user_id
    JOIN users u_pt ON pt.user_id = u_pt.id
    LEFT JOIN (
      SELECT u.id, u.role, 
             COALESCE(d.full_name, pt_u.full_name, 'Billing Reception') AS full_name
      FROM users u
      LEFT JOIN doctors d ON u.id = d.user_id
      LEFT JOIN patients pt_u ON u.id = pt_u.user_id
    ) u ON p.collected_by_user_id = u.id
    WHERE p.receipt_number = ?
  `).get(receiptNumber);

  if (!pay) return null;

  const items = db.prepare('SELECT * FROM invoice_items WHERE invoice_id = ?').all(pay.invoice_id);

  return {
    clinic: {
      name: 'SmileCare Dental Clinic Ltd.',
      subtitle: 'Advanced Dental Surgery & Comprehensive Oral Healthcare',
      dghsReg: 'DGHS-DNT-2024-8921',
      address: 'House #42, Road #11, Block-D, Banani, Dhaka-1213, Bangladesh',
      phone: '+880 1811-112222 / 02-9876543',
      branches: 'Banani • Dhanmondi • GEC Chittagong'
    },
    receiptNumber: pay.receipt_number,
    invoiceNumber: pay.invoice_number,
    paymentDate: pay.paid_at,
    patient: {
      name: pay.patient_name,
      phone: pay.patient_phone,
      age: pay.patient_age,
      gender: pay.patient_gender
    },
    payment: {
      amountBdt: pay.amount_bdt,
      method: pay.payment_method.toUpperCase(),
      transactionReference: pay.transaction_reference,
      notes: pay.notes
    },
    invoiceSummary: {
      totalBdt: pay.total_bdt,
      totalPaidBdt: pay.paid_amount_bdt,
      remainingDueBdt: pay.due_amount_bdt,
      paymentStatus: pay.payment_status.toUpperCase(),
      items
    },
    collector: {
      name: pay.collector_name || 'Accounts Desk',
      role: (pay.collector_role || 'staff').toUpperCase()
    }
  };
}

module.exports = {
  createInvoice,
  getInvoiceById,
  initiateMfsPayment,
  executeMfsPayment,
  recordCounterPayment,
  getPatientDuesSummary,
  getReceiptDocument,
  generateInvoiceNumber,
  generateReceiptNumber
};
