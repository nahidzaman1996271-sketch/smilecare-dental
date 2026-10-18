const jwt = require('jsonwebtoken');
const config = require('../config');
const db = require('../db/connection');

/**
 * Extracts and verifies JWT from cookie or Bearer header
 */
function authenticate(req, res, next) {
  let token = null;

  // 1. Check Authorization header FIRST (explicit token from client portal)
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.slice(7).trim();
  }

  // 2. Fall back to HttpOnly cookie if no Bearer header is present
  if (!token) {
    if (req.cookies && req.cookies.tok) {
      token = req.cookies.tok;
    } else if (req.headers.cookie) {
      const match = req.headers.cookie.split(/;\s*/).find(c => c.startsWith('tok='));
      if (match) token = match.split('=')[1];
    }
  }

  if (!token) {
    req.user = null;
    return next();
  }

  try {
    const decoded = jwt.verify(token, config.JWT_SECRET);
    const user = db.prepare(`
      SELECT id, role, phone, email, is_active, must_change_password 
      FROM users 
      WHERE id = ?
    `).get(decoded.id);

    if (user && user.is_active) {
      req.user = user;
    } else {
      req.user = null;
    }
  } catch (err) {
    req.user = null;
  }

  next();
}

/**
 * Strict Role-Based Access Control Guard
 */
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required. Please log in to access this portal.'
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: `Access denied. Portal requires ${allowedRoles.join(' or ')} privileges.`
      });
    }

    next();
  };
}

/**
 * Checks if doctor must change temporary password before accessing clinical tools
 */
function checkDoctorPasswordStatus(req, res, next) {
  if (req.user && req.user.role === 'doctor' && req.user.must_change_password) {
    return res.status(403).json({
      success: false,
      code: 'PASSWORD_CHANGE_REQUIRED',
      error: 'First-time doctor login requires setting a permanent secure password before accessing clinical charts.'
    });
  }
  next();
}

/**
 * Helper to set session cookie on response
 */
function setAuthCookie(res, token) {
  const isProd = config.NODE_ENV === 'production';
  res.cookie('tok', token, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
  });
}

/**
 * Helper to clear session cookie
 */
function clearAuthCookie(res) {
  res.clearCookie('tok', {
    httpOnly: true,
    path: '/'
  });
}

module.exports = {
  authenticate,
  requireRole,
  checkDoctorPasswordStatus,
  setAuthCookie,
  clearAuthCookie
};
