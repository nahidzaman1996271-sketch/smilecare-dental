const express = require('express');
const router = express.Router();
const db = require('../db/connection');
const { generateAndSendOtp } = require('../services/smsGateway');
const {
  patientLoginWithOtp,
  registerPatientWithOtp,
  loginWithCredentials,
  changePassword
} = require('../services/authService');
const { authenticate, setAuthCookie, clearAuthCookie } = require('../middleware/authMiddleware');
const { rateLimiter } = require('../middleware/rateLimiter');

const otpLimiter = rateLimiter({
  windowMs: 10 * 60 * 1000,
  maxRequests: 6,
  message: 'Too many OTP requests from this connection. Please wait 10 minutes.'
});

const loginLimiter = rateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 15,
  message: 'Too many login attempts. Please wait 15 minutes before trying again.'
});

/**
 * POST /api/auth/patient/request-otp
 * Step 1: Request OTP code to Bangladeshi mobile number
 */
router.post('/patient/request-otp', otpLimiter, async (req, res) => {
  try {
    const { phone } = req.body;
    if (!phone) {
      return res.status(400).json({ success: false, error: 'Phone number is required.' });
    }

    const result = await generateAndSendOtp(phone);
    return res.json({
      success: true,
      message: `OTP sent successfully to ${result.phone}`,
      phone: result.phone,
      expiresAt: result.expiresAt,
      // For local development & testing ease:
      devOtp: result.devOtp
    });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/auth/patient/verify-otp
 * Step 2: Verify OTP for existing registered patient or check if registration form needed
 */
router.post('/patient/verify-otp', async (req, res) => {
  try {
    const { phone, otp } = req.body;
    if (!phone || !otp) {
      return res.status(400).json({ success: false, error: 'Both phone and OTP code are required.' });
    }

    const meta = { ip: req.ip, userAgent: req.headers['user-agent'] };
    const result = await patientLoginWithOtp(phone, otp, meta);

    if (!result.isRegistered) {
      return res.json({
        success: true,
        isRegistered: false,
        phone: result.phone,
        message: 'Mobile verified. Please complete patient dental profile.'
      });
    }

    setAuthCookie(res, result.token);
    return res.json({
      success: true,
      isRegistered: true,
      token: result.token,
      user: result.user
    });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/auth/patient/register
 * Step 3: Complete registration with full dental medical history
 */
router.post('/patient/register', async (req, res) => {
  try {
    const meta = { ip: req.ip, userAgent: req.headers['user-agent'] };
    const result = await registerPatientWithOtp(req.body, meta);

    setAuthCookie(res, result.token);
    return res.status(201).json({
      success: true,
      token: result.token,
      user: result.user,
      message: 'Patient profile registered successfully.'
    });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/auth/login
 * Unified Login for All Roles (Phone/Email + Password)
 */
router.post('/login', loginLimiter, async (req, res) => {
  try {
    const { identifier, password } = req.body;
    const meta = { ip: req.ip, userAgent: req.headers['user-agent'] };
    const result = await loginWithCredentials(identifier, password, meta);

    setAuthCookie(res, result.token);
    return res.json({
      success: true,
      token: result.token,
      user: result.user,
      doctorProfile: result.doctorProfile,
      patientProfile: result.patientProfile
    });
  } catch (err) {
    return res.status(401).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/auth/logout
 */
router.post('/logout', (req, res) => {
  clearAuthCookie(res);
  return res.json({ success: true, message: 'Logged out successfully.' });
});

/**
 * GET /api/auth/me
 * Check current session & return active role details
 */
router.get('/me', authenticate, (req, res) => {
  if (!req.user) {
    return res.json({ success: true, authenticated: false, user: null });
  }

  let profile = null;
  if (req.user.role === 'patient') {
    profile = db.prepare('SELECT * FROM patients WHERE user_id = ?').get(req.user.id);
  } else if (req.user.role === 'doctor') {
    profile = db.prepare('SELECT * FROM doctors WHERE user_id = ?').get(req.user.id);
  }

  return res.json({
    success: true,
    authenticated: true,
    user: {
      id: req.user.id,
      role: req.user.role,
      phone: req.user.phone,
      email: req.user.email,
      mustChangePassword: Boolean(req.user.must_change_password)
    },
    profile
  });
});

/**
 * POST /api/auth/change-password
 * Mandatory password change for newly provisioned doctors / staff
 */
router.post('/change-password', authenticate, async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, error: 'Authentication required.' });
    }

    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, error: 'Current and new password are required.' });
    }

    const meta = { ip: req.ip, userAgent: req.headers['user-agent'] };
    await changePassword(req.user.id, currentPassword, newPassword, meta);

    return res.json({
      success: true,
      message: 'Password updated successfully. You may now proceed.'
    });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

module.exports = router;
