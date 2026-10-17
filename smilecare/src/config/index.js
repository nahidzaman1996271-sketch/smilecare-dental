const path = require('path');
const crypto = require('crypto');

const NODE_ENV = process.env.NODE_ENV || 'development';
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'smilecare-bd-dental-production-secret-2026';
const DB_PATH = process.env.DB_PATH || path.join(__dirname, '../../data/dental.db');
const SMS_PROVIDER = process.env.SMS_PROVIDER || 'mock'; // 'mock' | 'ssl_wireless' | 'bulksmsbd' | 'twilio'

module.exports = {
  NODE_ENV,
  PORT,
  JWT_SECRET,
  DB_PATH,
  SMS_PROVIDER,
  ADMIN_DEFAULTS: {
    name: 'Clinic Administrator',
    phone: '01700000000',
    email: 'admin@smilecare.bd',
    password: process.env.ADMIN_INITIAL_PASSWORD || 'Admin@123456'
  }
};
