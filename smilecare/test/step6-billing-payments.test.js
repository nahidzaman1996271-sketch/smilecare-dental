const assert = require('assert');
const http = require('http');
const express = require('express');
const cookieParser = require('cookie-parser');
const db = require('../src/db/connection');
const { runMigrations } = require('../src/db/migrate');
const paymentGateway = require('../src/services/paymentGateway');
const authRoutes = require('../src/routes/authRoutes');
const paymentRoutes = require('../src/routes/paymentRoutes');
const clinicalRoutes = require('../src/routes/clinicalRoutes');
const { signToken } = require('../src/services/authService');

async function runStep6Tests() {
  console.log('\n============================================================');
  console.log('🧪 RUNNING SMILECARE DENTAL STEP 6: BILLING & PAYMENTS');
  console.log('============================================================\n');

  runMigrations();

  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/auth', authRoutes);
  app.use('/api/clinical', clinicalRoutes);
  app.use('/api/payments', paymentRoutes);

  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;
  console.log(`[TEST SERVER] Running on ${baseUrl}\n`);

  try {
    // -------------------------------------------------------------------------
    // Setup Test Actors: Patient A, Patient B (for RBAC), Doctor, and Admin
    // -------------------------------------------------------------------------
    let patientUser = db.prepare("SELECT u.id, u.phone, p.full_name FROM users u JOIN patients p ON u.id = p.user_id WHERE u.role = 'patient' LIMIT 1").get();
    if (!patientUser) {
      const uRes = db.prepare("INSERT INTO users (role, phone, password_hash, is_active) VALUES ('patient', '01711223344', 'hash', 1)").run();
      const pId = uRes.lastInsertRowid;
      db.prepare("INSERT INTO patients (user_id, full_name, gender, date_of_birth, address_division, address_district, emergency_contact_name, emergency_contact_phone) VALUES (?, 'Test Patient 6', 'male', '1992-05-15', 'Dhaka', 'Dhaka', 'Contact', '01700000000')").run(pId);
      patientUser = { id: pId, phone: '01711223344', full_name: 'Test Patient 6' };
    }

    const testPatientId = patientUser.id;
    const testPatientToken = signToken({ id: patientUser.id, role: 'patient', phone: patientUser.phone });

    // Patient B for RBAC check
    const otherPhone = '019' + Math.floor(10000000 + Math.random() * 90000000);
    const otherUser = db.prepare("INSERT INTO users (role, phone, password_hash, is_active) VALUES ('patient', ?, 'hash', 1)").run(otherPhone);
    db.prepare("INSERT INTO patients (user_id, full_name, gender, date_of_birth, address_division, address_district, emergency_contact_name, emergency_contact_phone) VALUES (?, 'Other Patient', 'female', '1995-01-01', 'Dhaka', 'Dhaka', 'Other Contact', '01700000000')").run(otherUser.lastInsertRowid);
    const otherPatientToken = signToken({ id: otherUser.lastInsertRowid, role: 'patient', phone: otherPhone });

    // Admin & Doctor tokens
    const admin = db.prepare("SELECT id, phone FROM users WHERE role = 'admin' LIMIT 1").get();
    const testAdminToken = signToken({ id: admin.id, role: 'admin', phone: admin.phone });

    const doctor = db.prepare("SELECT u.id, u.phone FROM users u WHERE u.role = 'doctor' LIMIT 1").get();
    const testDoctorToken = signToken({ id: doctor.id, role: 'doctor', phone: doctor.phone });

    // =========================================================================
    // Test 1: Itemized Invoice Creation & Price Breakdown
    // =========================================================================
    console.log('▶ Test 1: Master Invoice Creation & Itemized Line Calculation');
    const invoicePayload = {
      patientId: testPatientId,
      items: [
        { item_type: 'consultation', description: 'Consultant Examination & Triage', quantity: 1, unit_price_bdt: 800 },
        { item_type: 'procedure', description: 'Root Canal Treatment (Sitting 1: Biomechanical Prep)', quantity: 1, unit_price_bdt: 2000 }
      ],
      discountBdt: 300,
      vatPercent: 0
    };

    const invRes = await fetch(`${baseUrl}/api/payments/invoices`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${testDoctorToken}` },
      body: JSON.stringify(invoicePayload)
    });
    const invData = await invRes.json();

    assert.strictEqual(invRes.status, 201);
    assert.strictEqual(invData.success, true);
    assert.ok(invData.invoice.invoice_number.startsWith('INV-'));
    assert.strictEqual(invData.invoice.subtotal_bdt, 2800);
    assert.strictEqual(invData.invoice.discount_bdt, 300);
    assert.strictEqual(invData.invoice.total_bdt, 2500);
    assert.strictEqual(invData.invoice.paid_amount_bdt, 0);
    assert.strictEqual(invData.invoice.due_amount_bdt, 2500);
    assert.strictEqual(invData.invoice.payment_status, 'unpaid');
    assert.strictEqual(invData.invoice.items.length, 2);

    const createdInvoiceId = invData.invoice.id;
    console.log(`  ✔ Invoice created: [${invData.invoice.invoice_number}] Total: ৳${invData.invoice.total_bdt}, Due: ৳${invData.invoice.due_amount_bdt}`);

    // =========================================================================
    // Test 2: bKash MFS Tokenized Payment Initiation
    // =========================================================================
    console.log('\n▶ Test 2: bKash MFS Payment Initiation (Sandbox Tokenized Checkout)');
    const bkashInitRes = await fetch(`${baseUrl}/api/payments/mfs/initiate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${testPatientToken}` },
      body: JSON.stringify({
        invoiceId: createdInvoiceId,
        gateway: 'bkash',
        amount: 1000,
        customerPhone: '01711223344'
      })
    });
    const bkashInitData = await bkashInitRes.json();

    assert.strictEqual(bkashInitRes.status, 200);
    assert.strictEqual(bkashInitData.success, true);
    assert.strictEqual(bkashInitData.gateway, 'bkash');
    assert.ok(bkashInitData.gatewayPaymentId.startsWith('BKASH_PAY_'));
    assert.strictEqual(bkashInitData.amount, 1000);
    assert.strictEqual(bkashInitData.currency, 'BDT');
    assert.strictEqual(bkashInitData.devSandboxOtp, '123456');
    assert.strictEqual(bkashInitData.devSandboxPin, '1234');

    const bKashPaymentId = bkashInitData.gatewayPaymentId;
    console.log(`  ✔ bKash Session Initiated: [${bKashPaymentId}] Amount: ৳1,000 (Sandbox OTP: 123456, PIN: 1234)`);

    // =========================================================================
    // Test 3: bKash Payment Execution (Partial Advance Deposit)
    // =========================================================================
    console.log('\n▶ Test 3: bKash Payment Execution & Partial Due Recalculation');
    const bkashExecRes = await fetch(`${baseUrl}/api/payments/mfs/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${testPatientToken}` },
      body: JSON.stringify({
        gatewayPaymentId: bKashPaymentId,
        otp: '123456',
        pin: '1234'
      })
    });
    const bkashExecData = await bkashExecRes.json();

    assert.strictEqual(bkashExecRes.status, 200);
    assert.strictEqual(bkashExecData.success, true);
    assert.ok(bkashExecData.receiptNumber.startsWith('REC-'));
    assert.ok(bkashExecData.transactionReference.startsWith('BK9X'));
    assert.strictEqual(bkashExecData.invoice.paid_amount_bdt, 1000);
    assert.strictEqual(bkashExecData.invoice.due_amount_bdt, 1500);
    assert.strictEqual(bkashExecData.invoice.payment_status, 'partially_paid');

    const bKashReceiptNumber = bkashExecData.receiptNumber;
    console.log(`  ✔ bKash TrxID [${bkashExecData.transactionReference}] issued Receipt #${bKashReceiptNumber}`);
    console.log(`  ✔ Invoice status: ${bkashExecData.invoice.payment_status} (Paid: ৳${bkashExecData.invoice.paid_amount_bdt}, Due: ৳${bkashExecData.invoice.due_amount_bdt})`);

    // =========================================================================
    // Test 4: Nagad MFS Payment for Remaining Balance (৳1,500)
    // =========================================================================
    console.log('\n▶ Test 4: Nagad MFS Payment for Remaining Balance (৳1,500)');
    const nagadInitRes = await fetch(`${baseUrl}/api/payments/mfs/initiate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${testPatientToken}` },
      body: JSON.stringify({
        invoiceId: createdInvoiceId,
        gateway: 'nagad',
        amount: 1500
      })
    });
    const nagadInitData = await nagadInitRes.json();

    assert.strictEqual(nagadInitRes.status, 200);
    assert.strictEqual(nagadInitData.gateway, 'nagad');
    assert.ok(nagadInitData.gatewayPaymentId.startsWith('NAGAD_PAY_'));

    const nagadExecRes = await fetch(`${baseUrl}/api/payments/mfs/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${testPatientToken}` },
      body: JSON.stringify({
        gatewayPaymentId: nagadInitData.gatewayPaymentId,
        otp: '123456',
        pin: '1234'
      })
    });
    const nagadExecData = await nagadExecRes.json();

    assert.strictEqual(nagadExecRes.status, 200);
    assert.strictEqual(nagadExecData.success, true);
    assert.ok(nagadExecData.transactionReference.startsWith('NG7D'));
    assert.strictEqual(nagadExecData.invoice.paid_amount_bdt, 2500);
    assert.strictEqual(nagadExecData.invoice.due_amount_bdt, 0);
    assert.strictEqual(nagadExecData.invoice.payment_status, 'paid');

    const nagadReceiptNumber = nagadExecData.receiptNumber;
    console.log(`  ✔ Nagad TrxID [${nagadExecData.transactionReference}] issued Receipt #${nagadReceiptNumber}`);
    console.log(`  ✔ Invoice status resolved to: ${nagadExecData.invoice.payment_status} (Zero Due)`);

    // =========================================================================
    // Test 5: Reception Desk Cash Voucher Collection
    // =========================================================================
    console.log('\n▶ Test 5: Reception Desk Cash Voucher Collection');
    const extractInvRes = await fetch(`${baseUrl}/api/payments/invoices`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${testDoctorToken}` },
      body: JSON.stringify({
        patientId: testPatientId,
        items: [{ item_type: 'procedure', description: 'Simple Tooth Extraction #48', quantity: 1, unit_price_bdt: 1200 }],
        discountBdt: 0
      })
    });
    const extractInvData = await extractInvRes.json();
    const extractionInvId = extractInvData.invoice.id;

    const cashRes = await fetch(`${baseUrl}/api/payments/counter`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${testAdminToken}` },
      body: JSON.stringify({
        invoiceId: extractionInvId,
        amount: 1200,
        paymentMethod: 'cash',
        notes: 'Cash received at main Banani reception counter'
      })
    });
    const cashData = await cashRes.json();

    assert.strictEqual(cashRes.status, 201);
    assert.strictEqual(cashData.success, true);
    assert.ok(cashData.receiptNumber.startsWith('REC-'));
    assert.strictEqual(cashData.receipt.payment_method, 'cash');
    assert.ok(cashData.receipt.transaction_reference.startsWith('CASH-VOUCHER-'));
    assert.strictEqual(cashData.invoice.payment_status, 'paid');
    console.log(`  ✔ Counter Cash voucher issued: #${cashData.receiptNumber} for ৳1,200 (Paid in Full)`);

    // =========================================================================
    // Test 6: Multi-Sitting Treatment Plan Dues Breakdown
    // =========================================================================
    console.log('\n▶ Test 6: Multi-Sitting Treatment Plan Dues Breakdown');
    const docRow = db.prepare("SELECT id FROM doctors LIMIT 1").get();
    const procRow = db.prepare("SELECT id FROM procedures LIMIT 1").get();
    const testDocId = docRow ? docRow.id : 1;
    const testProcId = procRow ? procRow.id : 1;

    const planRes = db.prepare(`
      INSERT INTO treatment_plans (patient_id, doctor_id, title, total_estimated_cost_bdt, total_sittings, current_sitting, status)
      VALUES (?, ?, 'Endodontic Therapy - Mandibular Molar', 4500.00, 3, 2, 'in_progress')
    `).run(testPatientId, testDocId);
    const planId = planRes.lastInsertRowid;

    const sit1 = db.prepare(`
      INSERT INTO treatment_sittings (treatment_plan_id, sitting_number, procedure_id, status, cost_bdt, clinical_notes)
      VALUES (?, 1, ?, 'completed', 2000.00, 'Canal extirpation')
    `).run(planId, testProcId);

    const sit2 = db.prepare(`
      INSERT INTO treatment_sittings (treatment_plan_id, sitting_number, procedure_id, status, cost_bdt, clinical_notes)
      VALUES (?, 2, ?, 'pending', 1500.00, 'Canal obturation')
    `).run(planId, testProcId);

    paymentGateway.createInvoice({
      patientId: testPatientId,
      treatmentSittingId: sit2.lastInsertRowid,
      items: [{ item_type: 'sitting', description: 'Sitting 2: Canal Obturation', quantity: 1, unit_price_bdt: 1500 }]
    });

    const duesRes = await fetch(`${baseUrl}/api/payments/dues/patient/${testPatientId}`, {
      headers: { 'Authorization': `Bearer ${testPatientToken}` }
    });
    const duesData = await duesRes.json();

    assert.strictEqual(duesRes.status, 200);
    assert.strictEqual(duesData.success, true);
    assert.ok(duesData.totalOutstandingDueBdt >= 1500);
    assert.ok(duesData.treatmentSittings.length >= 2);

    const sitting2Due = duesData.treatmentSittings.find(s => s.treatment_plan_id === planId && s.sitting_number === 2);
    assert.ok(sitting2Due);
    assert.strictEqual(sitting2Due.cost_bdt, 1500);
    console.log(`  ✔ Patient retrieved multi-sitting dues: Sitting 2 due = ৳${sitting2Due.cost_bdt}`);

    // =========================================================================
    // Test 7: Official Printable Payment Receipt Document Compilation
    // =========================================================================
    console.log('\n▶ Test 7: Official Printable Receipt Document Compilation');
    const receiptDocRes = await fetch(`${baseUrl}/api/payments/receipts/${bKashReceiptNumber}`, {
      headers: { 'Authorization': `Bearer ${testPatientToken}` }
    });
    const receiptDocData = await receiptDocRes.json();

    assert.strictEqual(receiptDocRes.status, 200);
    assert.strictEqual(receiptDocData.success, true);
    const doc = receiptDocData.document;

    assert.strictEqual(doc.receiptNumber, bKashReceiptNumber);
    assert.strictEqual(doc.clinic.name, 'SmileCare Dental Clinic Ltd.');
    assert.strictEqual(doc.clinic.dghsReg, 'DGHS-DNT-2024-8921');
    assert.strictEqual(doc.payment.method, 'BKASH');
    assert.strictEqual(doc.payment.amountBdt, 1000);
    assert.ok(doc.payment.transactionReference.startsWith('BK9X'));

    console.log(`  ✔ Printable receipt compiled: Clinic DGHS Reg [${doc.clinic.dghsReg}], Method [${doc.payment.method}], TrxID [${doc.payment.transactionReference}]`);

    // =========================================================================
    // Test 8: Strict RBAC & Financial Integrity Enforcement
    // =========================================================================
    console.log('\n▶ Test 8: Strict RBAC & Financial Integrity Enforcement');

    // 1. Patient cannot access another patient's invoice
    const rbacRes = await fetch(`${baseUrl}/api/payments/invoices/${createdInvoiceId}`, {
      headers: { 'Authorization': `Bearer ${otherPatientToken}` }
    });
    assert.strictEqual(rbacRes.status, 403);
    console.log('  ✔ Guard 1: Cross-patient invoice snooping blocked (HTTP 403)');

    // 2. Patient cannot record counter cash payments
    const counterRes = await fetch(`${baseUrl}/api/payments/counter`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${testPatientToken}` },
      body: JSON.stringify({
        invoiceId: createdInvoiceId,
        amount: 500,
        paymentMethod: 'cash'
      })
    });
    assert.strictEqual(counterRes.status, 403);
    console.log('  ✔ Guard 2: Patient blocked from unauthorized counter collections (HTTP 403)');

    // 3. Overpayment beyond outstanding balance blocked
    const overpayRes = await fetch(`${baseUrl}/api/payments/mfs/initiate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${testPatientToken}` },
      body: JSON.stringify({
        invoiceId: createdInvoiceId,
        gateway: 'bkash',
        amount: 99999
      })
    });
    assert.strictEqual(overpayRes.status, 400);
    console.log('  ✔ Guard 3: Overpayment beyond outstanding due balance cleanly rejected');

    console.log('\n============================================================');
    console.log('🎉 ALL STEP 6 BILLING & PAYMENT GATEWAY TESTS PASSED (100% OK)');
    console.log('============================================================\n');

  } finally {
    server.close();
  }
}

if (require.main === module) {
  runStep6Tests().catch(err => {
    console.error('\n❌ STEP 6 TEST SUITE FAILED:', err);
    process.exit(1);
  });
}

module.exports = { runStep6Tests };
