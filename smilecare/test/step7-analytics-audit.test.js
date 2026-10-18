/**
 * SmileCare Dental Clinic (Bangladesh)
 * Step 7: Practice Analytics, Revenue Reports & Clinical Audit Test Suite
 */

const assert = require('assert');
const express = require('express');
const cookieParser = require('cookie-parser');
const db = require('../src/db/connection');
const { runMigrations } = require('../src/db/migrate');

// Route modules
const authRoutes = require('../src/routes/authRoutes');
const adminRoutes = require('../src/routes/adminRoutes');
const patientRoutes = require('../src/routes/patientRoutes');
const doctorRoutes = require('../src/routes/doctorRoutes');
const clinicalRoutes = require('../src/routes/clinicalRoutes');
const paymentRoutes = require('../src/routes/paymentRoutes');
const analyticsRoutes = require('../src/routes/analyticsRoutes');

runMigrations();

const app = express();
app.use(express.json());
app.use(cookieParser());

app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/admin/analytics', analyticsRoutes);
app.use('/api/patient', patientRoutes);
app.use('/api/doctor', doctorRoutes);
app.use('/api/clinical', clinicalRoutes);
app.use('/api/payments', paymentRoutes);

let server;
let baseUrl;

async function startServer() {
  return new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      baseUrl = `http://127.0.0.1:${port}`;
      console.log(`[TEST SERVER] Running on ${baseUrl}`);
      resolve();
    });
  });
}

async function closeServer() {
  return new Promise((resolve) => {
    server.close(resolve);
  });
}

function req(endpoint, options = {}) {
  const url = `${baseUrl}${endpoint}`;
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  return fetch(url, { ...options, headers });
}

async function runTests() {
  console.log('\n============================================================');
  console.log('🧪 RUNNING SMILECARE DENTAL STEP 7: PRACTICE ANALYTICS & AUDIT');
  console.log('============================================================\n');

  await startServer();

  try {
    // ----------------------------------------------------
    // SETUP: Provision Admin, Doctor, and Patient tokens
    // ----------------------------------------------------
    // 1. Admin login
    const adminLoginRes = await req('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier: '01700000000', password: 'Admin@123456' })
    });
    const adminLoginData = await adminLoginRes.json();
    assert.strictEqual(adminLoginData.success, true, 'Admin login failed');
    const adminToken = adminLoginData.token;

    // 2. Doctor login
    const docLoginRes = await req('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier: '01811112222', password: 'Doctor@123' })
    });
    const docLoginData = await docLoginRes.json();
    assert.strictEqual(docLoginData.success, true, 'Doctor login failed');
    const docToken = docLoginData.token;

    // 3. Patient login via OTP
    const testPhone = '017' + Math.floor(10000000 + Math.random() * 90000000);
    const otpReq = await req('/api/auth/patient/request-otp', {
      method: 'POST',
      body: JSON.stringify({ phone: testPhone })
    });
    const otpData = await otpReq.json();
    const otpVerify = await req('/api/auth/patient/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ phone: testPhone, otp: otpData.devOtp })
    });
    const regRes = await req('/api/auth/patient/register', {
      method: 'POST',
      body: JSON.stringify({
        phone: testPhone,
        otp: otpData.devOtp,
        full_name: 'Analytics Test Patient',
        date_of_birth: '1992-05-14',
        gender: 'female',
        address_division: 'Dhaka',
        address_district: 'Dhaka',
        emergency_contact_name: 'Parent',
        emergency_contact_phone: '01800000000'
      })
    });
    const regData = await regRes.json();
    assert.strictEqual(regData.success, true, 'Patient registration failed');
    const patientToken = regData.token;
    const patientId = regData.user.id;

    // Create invoice and counter payment to guarantee fresh analytics data
    const invRes = await req('/api/payments/invoices', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        patientId,
        items: [
          { description: 'Full Mouth Scaling & Polishing', item_name: 'Full Mouth Scaling & Polishing', item_type: 'procedure', quantity: 1, unit_price_bdt: 1500 }
        ],
        discountBdt: 0
      })
    });
    const invData = await invRes.json();
    if (!invData.success) console.error('Invoice error:', invData);
    assert.strictEqual(invData.success, true, 'Invoice creation failed');
    const invoiceId = invData.invoice.id;

    // Record cash counter payment
    const payRes = await req('/api/payments/counter', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        invoiceId,
        amount: 1500,
        paymentMethod: 'cash',
        transactionReference: 'ANALYTICS-CASH-001',
        notes: 'Test counter cash collection'
      })
    });
    const payData = await payRes.json();
    assert.strictEqual(payData.success, true, 'Counter payment failed');

    // ----------------------------------------------------
    // TEST 1: Executive KPI Overview Aggregation
    // ----------------------------------------------------
    console.log('▶ Test 1: Executive Overview & Practice KPIs');
    const ovRes = await req('/api/admin/analytics/overview', {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const ovText = await ovRes.text();
    if (ovRes.status !== 200) console.error('Overview error:', ovText);
    assert.strictEqual(ovRes.status, 200, 'Expected HTTP 200 for overview');
    const ovData = JSON.parse(ovText);
    assert.strictEqual(ovData.success, true);
    assert(ovData.kpis.totalPatients >= 1, 'Total patients should be >= 1');
    assert(ovData.kpis.totalDoctors >= 1, 'Total doctors should be >= 1');
    assert(ovData.finances.totalBilledBdt >= 1500, 'Total billed should include fresh invoice');
    assert(ovData.finances.totalCollectedBdt >= 1500, 'Total collected should include fresh payment');
    assert(typeof ovData.finances.collectionRatePercent === 'number', 'Collection rate should be a valid number');
    console.log(`  ✔ KPIs verified: Patients: ${ovData.kpis.totalPatients}, Doctors: ${ovData.kpis.totalDoctors}, Billed: ৳${ovData.finances.totalBilledBdt}, Collected: ৳${ovData.finances.totalCollectedBdt} (${ovData.finances.collectionRatePercent}%)`);

    // ----------------------------------------------------
    // TEST 2: Financial Analytics & MFS Gateway Breakdown
    // ----------------------------------------------------
    console.log('\n▶ Test 2: Financial Turnover & Payment Gateway Distribution');
    const finRes = await req('/api/admin/analytics/financial?days=30', {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.strictEqual(finRes.status, 200);
    const finData = await finRes.json();
    assert.strictEqual(finData.success, true);
    assert(Array.isArray(finData.gatewayBreakdown), 'Gateway breakdown should be an array');
    assert(finData.totalCollectedBdt >= 1500, 'Collected turnover should be positive');
    
    // Verify cash gateway exists in breakdown
    const cashEntry = finData.gatewayBreakdown.find(g => g.method === 'cash');
    assert(cashEntry, 'Cash payment should exist in gateway breakdown');
    assert(cashEntry.totalBdt >= 1500, 'Cash total should be >= 1500');
    console.log(`  ✔ Payment gateways analyzed: ${finData.gatewayBreakdown.map(g => `${g.method.toUpperCase()} (৳${g.totalBdt}, ${g.percentage}%)`).join(', ')}`);

    // ----------------------------------------------------
    // TEST 3: Daily Revenue Timeline & Recent Payments
    // ----------------------------------------------------
    console.log('\n▶ Test 3: Revenue Timeline & Transaction Ledger');
    assert(Array.isArray(finData.dailyTimeline), 'dailyTimeline should be an array');
    assert(Array.isArray(finData.recentPayments), 'recentPayments should be an array');
    assert(finData.recentPayments.length >= 1, 'recentPayments should have at least 1 record');
    const latestTx = finData.recentPayments[0];
    assert(latestTx.receipt_number, 'Latest payment should have receipt number');
    console.log(`  ✔ Latest transaction: ${latestTx.receipt_number} (৳${latestTx.amount_bdt} via ${latestTx.payment_method.toUpperCase()}) for ${latestTx.patient_name}`);

    // ----------------------------------------------------
    // TEST 4: Clinical Intelligence & Procedure Performance
    // ----------------------------------------------------
    console.log('\n▶ Test 4: Clinical Procedure Intelligence & Top Volume Ranking');
    const clinRes = await req('/api/admin/analytics/clinical', {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.strictEqual(clinRes.status, 200);
    const clinData = await clinRes.json();
    assert.strictEqual(clinData.success, true);
    assert(Array.isArray(clinData.topProcedures), 'topProcedures should be an array');
    assert(clinData.topProcedures.length > 0, 'topProcedures should have procedures');
    const topProc = clinData.topProcedures[0];
    console.log(`  ✔ Top procedure analyzed: [${topProc.code}] ${topProc.name} (Base Fee: ৳${topProc.base_price_bdt}, Category: ${topProc.category})`);

    // ----------------------------------------------------
    // TEST 5: Doctor Caseload & Operatory Productivity
    // ----------------------------------------------------
    console.log('\n▶ Test 5: Doctor Productivity & Operatory Utilization');
    assert(Array.isArray(clinData.doctorPerformance), 'doctorPerformance should be an array');
    assert(clinData.doctorPerformance.length >= 1, 'Should list at least 1 doctor');
    const leadDoc = clinData.doctorPerformance[0];
    assert(leadDoc.bmdc_number, 'Doctor should have BMDC registration number');
    console.log(`  ✔ Doctor productivity tracked: ${leadDoc.full_name} (${leadDoc.bmdc_number}) • Specialty: ${leadDoc.specialty} • Revenue: ৳${leadDoc.total_revenue_generated_bdt}`);

    // ----------------------------------------------------
    // TEST 6: Dental Pathology Distribution & Treatment Plans
    // ----------------------------------------------------
    console.log('\n▶ Test 6: Dental Pathology Distribution & Multi-Sitting Metrics');
    assert(Array.isArray(clinData.pathologyDistribution), 'pathologyDistribution should be an array');
    assert(typeof clinData.planStats.totalPlans === 'number', 'planStats.totalPlans should be numeric');
    console.log(`  ✔ Pathology distribution tracked (${clinData.pathologyDistribution.length} distinct conditions). Active treatment plans: ${clinData.planStats.totalPlans}`);

    // ----------------------------------------------------
    // TEST 7: Compliance Audit Log Feed & Event Capture
    // ----------------------------------------------------
    console.log('\n▶ Test 7: Compliance & HIPAA-Style Security Audit Logs');
    const auditRes = await req('/api/admin/analytics/audit-logs?limit=10', {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.strictEqual(auditRes.status, 200);
    const auditData = await auditRes.json();
    assert.strictEqual(auditData.success, true);
    assert(auditData.totalCount >= 1, 'Audit log should record system events');
    assert(Array.isArray(auditData.logs), 'Audit logs should be an array');
    const sampleLog = auditData.logs[0];
    assert(sampleLog.action, 'Log must contain action');
    assert(sampleLog.entity, 'Log must contain entity');
    console.log(`  ✔ Audit log verified: [${sampleLog.action.toUpperCase()}] on [${sampleLog.entity}] by ${sampleLog.actor_name || 'System'} at ${sampleLog.created_at}`);

    // ----------------------------------------------------
    // TEST 8: Full Exportable Practice Report
    // ----------------------------------------------------
    console.log('\n▶ Test 8: Exportable Practice Report Compilation');
    const exportRes = await req('/api/admin/analytics/export', {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.strictEqual(exportRes.status, 200);
    const exportData = await exportRes.json();
    assert.strictEqual(exportData.success, true);
    assert.strictEqual(exportData.report.clinic.license, 'DGHS-DNT-2024-8921');
    assert(exportData.report.overview, 'Report must contain executive overview');
    assert(exportData.report.financial, 'Report must contain financial section');
    assert(exportData.report.clinical, 'Report must contain clinical section');
    console.log(`  ✔ Official practice report compiled for ${exportData.report.clinic.name} under DGHS License: ${exportData.report.clinic.license}`);

    // ----------------------------------------------------
    // TEST 9: Strict RBAC Boundary Enforcement
    // ----------------------------------------------------
    console.log('\n▶ Test 9: Strict RBAC Analytics Security Boundaries');
    
    // Patient attempting admin analytics
    const ptBlocked = await req('/api/admin/analytics/overview', {
      headers: { Authorization: `Bearer ${patientToken}` }
    });
    assert.strictEqual(ptBlocked.status, 403, 'Patient must receive HTTP 403 Forbidden');
    console.log('  ✔ Guard 1: Patient access to financial analytics blocked (HTTP 403)');

    // Doctor attempting admin analytics
    const docBlocked = await req('/api/admin/analytics/financial', {
      headers: { Authorization: `Bearer ${docToken}` }
    });
    assert.strictEqual(docBlocked.status, 403, 'Doctor must receive HTTP 403 Forbidden');
    console.log('  ✔ Guard 2: Doctor access to practice revenue reports blocked (HTTP 403)');

    // Anonymous request blocked
    const anonBlocked = await req('/api/admin/analytics/audit-logs');
    assert.strictEqual(anonBlocked.status, 401, 'Anonymous request must receive HTTP 401 Unauthorized');
    console.log('  ✔ Guard 3: Unauthenticated request blocked from compliance logs (HTTP 401)');

    console.log('\n============================================================');
    console.log('🎉 ALL STEP 7 PRACTICE ANALYTICS & AUDIT TESTS PASSED (100% OK)');
    console.log('============================================================\n');

  } finally {
    await closeServer();
  }
}

runTests().catch((err) => {
  console.error('\n❌ STEP 7 TEST FAILED:', err);
  if (server) server.close();
  process.exit(1);
});
