const path = require('path');
const crypto = require('crypto');

const NODE_ENV = process.env.NODE_ENV || 'development';
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'smilecare-bd-dental-production-secret-2026';
const DB_PATH = process.env.DB_PATH || path.join(__dirname, '../../data/dental.db');
const SMS_PROVIDER = process.env.SMS_PROVIDER || 'mock'; // 'mock' | 'ssl_wireless' | 'bulksmsbd' | 'twilio'
const TURSO_DATABASE_URL = process.env.TURSO_DATABASE_URL || 'libsql://smilecare-db-nahidzaman1996271-sketch.aws-ap-south-1.turso.io';
const TURSO_AUTH_TOKEN = process.env.TURSO_AUTH_TOKEN || 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJhIjoicnciLCJpYXQiOjE3OTIzMDY3MzYsImlkIjoiMDFhMTRkY2QtNjkwMS03NzVkLTg5NWEtZmE0MWRjYWExM2FhIiwia2lkIjoiZlBuc2JBTnZ2NWNOeHJkWkgtT0d6ZnBNbldhUjZPNXlqWldoRWNQdkpYQSIsInJpZCI6ImUzZjQ1ZWNhLWUzM2QtNGRhNS05OGI0LTJmYTVjY2QxYmJiNyJ9.4j0a3vO8bVdw2g0daDmuZCGoJqJkY2IEypdmbJIHep_Td-pR-cz3DDKIrfdY8mL0m8qq4FtQDuDkY5SESbkACA';

module.exports = {
  NODE_ENV,
  PORT,
  JWT_SECRET,
  DB_PATH,
  SMS_PROVIDER,
  TURSO_DATABASE_URL,
  TURSO_AUTH_TOKEN,
  ADMIN_DEFAULTS: {
    name: 'Clinic Administrator',
    phone: '01700000000',
    email: 'admin@smilecare.bd',
    password: process.env.ADMIN_INITIAL_PASSWORD || 'Admin@123456'
  }
};
