/**
 * SmileCare Dental Clinic (Bangladesh)
 * Step 7: Practice Analytics & Audit Log API Routes
 */

const express = require('express');
const router = express.Router();
const { authenticate, requireRole } = require('../middleware/authMiddleware');
const analyticsService = require('../services/analyticsService');

// All analytics routes require Practice Administrator role
router.use(authenticate, requireRole('admin'));

/**
 * 1. Executive Overview & Practice KPIs
 * GET /api/admin/analytics/overview
 */
router.get('/overview', (req, res) => {
  try {
    const data = analyticsService.getExecutiveOverview();
    res.json({ success: true, ...data });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 2. Financial Analytics & MFS Breakdown
 * GET /api/admin/analytics/financial
 */
router.get('/financial', (req, res) => {
  try {
    const days = req.query.days ? parseInt(req.query.days, 10) : 30;
    const data = analyticsService.getFinancialAnalytics(days);
    res.json({ success: true, ...data });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 3. Clinical Operatory & Dental Intelligence
 * GET /api/admin/analytics/clinical
 */
router.get('/clinical', (req, res) => {
  try {
    const data = analyticsService.getClinicalOperatoryAnalytics();
    res.json({ success: true, ...data });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 4. Compliance & HIPAA-Style Security Audit Logs
 * GET /api/admin/analytics/audit-logs
 */
router.get('/audit-logs', (req, res) => {
  try {
    const { limit, offset, action, entity, search } = req.query;
    const data = analyticsService.getAuditLogFeed({
      limit: limit ? parseInt(limit, 10) : 50,
      offset: offset ? parseInt(offset, 10) : 0,
      action: action || null,
      entity: entity || null,
      search: search || null
    });
    res.json({ success: true, ...data });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 5. Full Exportable Clinic Practice Report
 * GET /api/admin/analytics/export
 */
router.get('/export', (req, res) => {
  try {
    const report = analyticsService.exportPracticeReport();
    res.json({ success: true, report });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
