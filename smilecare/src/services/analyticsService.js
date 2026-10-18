/**
 * SmileCare Dental Clinic (Bangladesh)
 * Step 7: Practice Analytics, Revenue Reports & Clinical Audit Service
 */

const db = require('../db/connection');

/**
 * 1. Executive Overview & Top-Level Clinic KPIs
 */
function getExecutiveOverview() {
  const patientCountRow = db.prepare(`
    SELECT 
      (SELECT COUNT(*) FROM patients) AS primary_patients,
      (SELECT COUNT(*) FROM family_members) AS family_dependents,
      (SELECT COUNT(*) FROM doctors d JOIN users u ON d.user_id = u.id WHERE u.is_active = 1) AS active_doctors,
      (SELECT COUNT(*) FROM doctors) AS total_doctors,
      (SELECT COUNT(*) FROM visits) AS total_visits,
      (SELECT COUNT(*) FROM appointments) AS total_appointments,
      (SELECT COUNT(*) FROM appointments WHERE appointment_date = date('now', 'localtime')) AS today_appointments,
      (SELECT COUNT(*) FROM appointments WHERE status = 'completed') AS completed_appointments,
      (SELECT COUNT(*) FROM appointments WHERE status = 'cancelled') AS cancelled_appointments
  `).get();

  const financialRow = db.prepare(`
    SELECT 
      COALESCE(SUM(total_bdt), 0.0) AS total_billed_bdt,
      COALESCE(SUM(paid_amount_bdt), 0.0) AS total_collected_bdt,
      COALESCE(SUM(due_amount_bdt), 0.0) AS total_due_bdt,
      COUNT(*) AS total_invoices,
      SUM(CASE WHEN payment_status = 'paid' THEN 1 ELSE 0 END) AS fully_paid_invoices,
      SUM(CASE WHEN payment_status = 'partially_paid' THEN 1 ELSE 0 END) AS partial_invoices,
      SUM(CASE WHEN payment_status = 'unpaid' THEN 1 ELSE 0 END) AS unpaid_invoices
    FROM invoices
  `).get();

  const totalPatients = (patientCountRow.primary_patients || 0) + (patientCountRow.family_dependents || 0);
  const totalBilled = Number(financialRow.total_billed_bdt || 0);
  const totalCollected = Number(financialRow.total_collected_bdt || 0);
  const totalDue = Number(financialRow.total_due_bdt || 0);
  const collectionRate = totalBilled > 0 ? ((totalCollected / totalBilled) * 100).toFixed(1) : '100.0';

  return {
    kpis: {
      totalPatients,
      primaryPatients: patientCountRow.primary_patients || 0,
      familyDependents: patientCountRow.family_dependents || 0,
      activeDoctors: patientCountRow.active_doctors || 0,
      totalDoctors: patientCountRow.total_doctors || 0,
      totalVisits: patientCountRow.total_visits || 0,
      totalAppointments: patientCountRow.total_appointments || 0,
      todayAppointments: patientCountRow.today_appointments || 0,
      completedAppointments: patientCountRow.completed_appointments || 0,
      cancelledAppointments: patientCountRow.cancelled_appointments || 0
    },
    finances: {
      totalBilledBdt: totalBilled,
      totalCollectedBdt: totalCollected,
      totalDueBdt: totalDue,
      collectionRatePercent: parseFloat(collectionRate),
      totalInvoices: financialRow.total_invoices || 0,
      fullyPaidInvoices: financialRow.fully_paid_invoices || 0,
      partialInvoices: financialRow.partial_invoices || 0,
      unpaidInvoices: financialRow.unpaid_invoices || 0
    }
  };
}

/**
 * 2. Financial Analytics, MFS Gateways & Turnover Timeline
 */
function getFinancialAnalytics(days = 30) {
  // Aggregate payment totals by method
  const gatewayRows = db.prepare(`
    SELECT 
      payment_method,
      COUNT(*) AS tx_count,
      COALESCE(SUM(amount_bdt), 0.0) AS total_bdt
    FROM payments
    GROUP BY payment_method
    ORDER BY total_bdt DESC
  `).all();

  const totalAllPayments = gatewayRows.reduce((acc, row) => acc + Number(row.total_bdt), 0);

  const gatewayBreakdown = gatewayRows.map(g => ({
    method: g.payment_method,
    count: g.tx_count,
    totalBdt: Number(g.total_bdt),
    percentage: totalAllPayments > 0 ? parseFloat(((Number(g.total_bdt) / totalAllPayments) * 100).toFixed(1)) : 0
  }));

  // Daily revenue timeline for past N days
  const dailyTimeline = db.prepare(`
    SELECT 
      date(paid_at) AS payment_date,
      COUNT(*) AS payment_count,
      COALESCE(SUM(amount_bdt), 0.0) AS daily_collected_bdt
    FROM payments
    WHERE date(paid_at) >= date('now', '-' || ? || ' days')
    GROUP BY date(paid_at)
    ORDER BY payment_date ASC
  `).all(days);

  // Invoicing timeline for past N days
  const dailyInvoices = db.prepare(`
    SELECT 
      date(created_at) AS invoice_date,
      COUNT(*) AS invoice_count,
      COALESCE(SUM(total_bdt), 0.0) AS daily_billed_bdt
    FROM invoices
    WHERE date(created_at) >= date('now', '-' || ? || ' days')
    GROUP BY date(created_at)
    ORDER BY invoice_date ASC
  `).all(days);

  // Recent payment transactions
  const recentPayments = db.prepare(`
    SELECT 
      p.id, p.receipt_number, p.amount_bdt, p.payment_method, p.transaction_reference, p.paid_at,
      i.invoice_number,
      pt.full_name AS patient_name,
      u.phone AS patient_phone
    FROM payments p
    JOIN invoices i ON p.invoice_id = i.id
    JOIN patients pt ON i.patient_id = pt.user_id
    JOIN users u ON pt.user_id = u.id
    ORDER BY p.paid_at DESC
    LIMIT 15
  `).all();

  return {
    timeframeDays: days,
    totalCollectedBdt: totalAllPayments,
    gatewayBreakdown,
    dailyTimeline,
    dailyInvoices,
    recentPayments
  };
}

/**
 * 3. Clinical Operatory & Dental Intelligence
 */
function getClinicalOperatoryAnalytics() {
  // Top dental procedures by volume and revenue
  const topProcedures = db.prepare(`
    SELECT 
      pr.id, pr.code, pr.name, pr.category, pr.base_price_bdt,
      COUNT(DISTINCT v.id) AS procedures_conducted,
      COALESCE(SUM(ii.total_price_bdt), COUNT(DISTINCT v.id) * pr.base_price_bdt) AS total_revenue_bdt
    FROM procedures pr
    LEFT JOIN visits v ON pr.id = v.procedure_id
    LEFT JOIN invoice_items ii ON ii.description LIKE ('%' || pr.name || '%')
    GROUP BY pr.id
    ORDER BY procedures_conducted DESC, total_revenue_bdt DESC
    LIMIT 10
  `).all();

  // Doctor productivity & caseload
  const doctorPerformance = db.prepare(`
    SELECT 
      d.id AS doctor_id, d.full_name, d.bmdc_number, d.specialty, d.consultation_fee_bdt, d.live_status,
      (SELECT COUNT(*) FROM appointments a WHERE a.doctor_id = d.id) AS total_appointments_booked,
      (SELECT COUNT(*) FROM visits v WHERE v.doctor_id = d.id) AS visits_conducted,
      (SELECT COUNT(*) FROM treatment_plans tp WHERE tp.doctor_id = d.id) AS plans_managed,
      COALESCE((
        SELECT SUM(p.amount_bdt)
        FROM payments p
        JOIN invoices i ON p.invoice_id = i.id
        JOIN visits v ON i.visit_id = v.id
        WHERE v.doctor_id = d.id
      ), 0.0) AS total_revenue_generated_bdt
    FROM doctors d
    ORDER BY visits_conducted DESC, total_revenue_generated_bdt DESC
  `).all();

  // Dental pathology prevalence from FDI dental chart entries
  const pathologyDistribution = db.prepare(`
    SELECT 
      condition,
      COUNT(*) AS occurrence_count
    FROM dental_chart_entries
    GROUP BY condition
    ORDER BY occurrence_count DESC
  `).all();

  // Multi-sitting treatment plan statistics
  const planStats = db.prepare(`
    SELECT 
      COUNT(*) AS total_plans,
      SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) AS in_progress,
      SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed,
      SUM(CASE WHEN status = 'proposed' THEN 1 ELSE 0 END) AS proposed,
      COALESCE(AVG(total_sittings), 1.0) AS avg_sittings_per_plan,
      COALESCE(SUM(total_estimated_cost_bdt), 0.0) AS total_planned_value_bdt
    FROM treatment_plans
  `).get();

  return {
    topProcedures,
    doctorPerformance,
    pathologyDistribution,
    planStats: {
      totalPlans: planStats.total_plans || 0,
      inProgress: planStats.in_progress || 0,
      completed: planStats.completed || 0,
      proposed: planStats.proposed || 0,
      avgSittingsPerPlan: parseFloat(Number(planStats.avg_sittings_per_plan || 1).toFixed(1)),
      totalPlannedValueBdt: Number(planStats.total_planned_value_bdt || 0)
    }
  };
}

/**
 * 4. Compliance & HIPAA-Style Security Audit Trail Feed
 */
function getAuditLogFeed({ limit = 50, offset = 0, action = null, entity = null, search = null }) {
  let query = `
    SELECT 
      al.id, al.user_id, al.action, al.entity, al.entity_id, 
      al.ip_address, al.user_agent, al.details_json, al.created_at,
      u.role AS user_role, u.phone AS user_phone,
      COALESCE(d.full_name, pt.full_name, u.phone) AS actor_name
    FROM audit_logs al
    LEFT JOIN users u ON al.user_id = u.id
    LEFT JOIN doctors d ON u.id = d.user_id
    LEFT JOIN patients pt ON u.id = pt.user_id
    WHERE 1=1
  `;

  const params = [];

  if (action) {
    query += ` AND al.action = ?`;
    params.push(action);
  }

  if (entity) {
    query += ` AND al.entity = ?`;
    params.push(entity);
  }

  if (search) {
    query += ` AND (al.details_json LIKE ? OR u.phone LIKE ? OR d.full_name LIKE ? OR pt.full_name LIKE ?)`;
    const s = `%${search}%`;
    params.push(s, s, s, s);
  }

  query += ` ORDER BY al.created_at DESC LIMIT ? OFFSET ?`;
  params.push(parseInt(limit, 10), parseInt(offset, 10));

  const logs = db.prepare(query).all(...params);

  // Total count
  let countQuery = `SELECT COUNT(*) AS total FROM audit_logs al LEFT JOIN users u ON al.user_id = u.id WHERE 1=1`;
  const countParams = [];
  if (action) {
    countQuery += ` AND al.action = ?`;
    countParams.push(action);
  }
  if (entity) {
    countQuery += ` AND al.entity = ?`;
    countParams.push(entity);
  }
  if (search) {
    countQuery += ` AND (al.details_json LIKE ? OR u.phone LIKE ?)`;
    const s = `%${search}%`;
    countParams.push(s, s);
  }

  const totalCount = db.prepare(countQuery).get(...countParams).total;

  // Breakdown of actions
  const actionCounts = db.prepare(`
    SELECT action, COUNT(*) AS count
    FROM audit_logs
    GROUP BY action
    ORDER BY count DESC
  `).all();

  return {
    totalCount,
    limit,
    offset,
    actionCounts,
    logs: logs.map(l => {
      let details = {};
      try {
        details = JSON.parse(l.details_json || '{}');
      } catch (e) {
        details = { raw: l.details_json };
      }
      return {
        ...l,
        details
      };
    })
  };
}

/**
 * 5. Full Exportable Clinic Practice Report (JSON)
 */
function exportPracticeReport() {
  const overview = getExecutiveOverview();
  const financial = getFinancialAnalytics(30);
  const clinical = getClinicalOperatoryAnalytics();
  const auditSummary = getAuditLogFeed({ limit: 20 });

  return {
    clinic: {
      name: 'SmileCare Dental Clinic Ltd.',
      license: 'DGHS-DNT-2024-8921',
      reportGeneratedAt: new Date().toISOString(),
      standards: 'Bangladesh Healthcare EHR & DGHS Clinical Audit Compliance'
    },
    overview,
    financial,
    clinical,
    recentAudits: auditSummary.logs
  };
}

module.exports = {
  getExecutiveOverview,
  getFinancialAnalytics,
  getClinicalOperatoryAnalytics,
  getAuditLogFeed,
  exportPracticeReport
};
