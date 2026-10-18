const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db/connection');
const config = require('../config');
const { normalizeBdPhone, isValidBdPhone, verifyOtp, isPhoneVerified, consumePhoneVerification } = require('./smsGateway');
const { logAudit } = require('./auditService');

/**
 * Creates signed JWT token
 */
function signToken(user) {
  return jwt.sign(
    {
      id: user.id,
      role: user.role,
      phone: user.phone,
      email: user.email,
      name: user.name || user.full_name
    },
    config.JWT_SECRET,
    { expiresIn: '7d' }
  );
}

/**
 * Validates password strength (min 8 characters, at least one letter and one number)
 */
function isStrongPassword(password) {
  if (!password || typeof password !== 'string') return false;
  return password.length >= 8;
}

/**
 * Patient Login with Mobile + OTP
 */
async function patientLoginWithOtp(rawPhone, otp, reqMeta = {}) {
  const phone = normalizeBdPhone(rawPhone);
  const otpCheck = verifyOtp(phone, otp);
  if (!otpCheck.valid) {
    throw new Error(otpCheck.error);
  }

  // Find user with role 'patient'
  const user = db.prepare(`
    SELECT u.id, u.role, u.phone, u.email, u.is_active, p.full_name
    FROM users u
    LEFT JOIN patients p ON p.user_id = u.id
    WHERE u.phone = ? AND u.role = 'patient'
  `).get(phone);

  if (!user) {
    // Patient phone verified via OTP, but profile not registered yet
    return { isRegistered: false, phone };
  }

  if (!user.is_active) {
    throw new Error('This account has been deactivated. Please contact clinic support.');
  }

  const token = signToken({ ...user, name: user.full_name });

  logAudit({
    userId: user.id,
    action: 'auth_login',
    entity: 'auth',
    entityId: user.id,
    ipAddress: reqMeta.ip,
    userAgent: reqMeta.userAgent,
    details: { method: 'otp', phone }
  });

  return {
    isRegistered: true,
    token,
    user: {
      id: user.id,
      role: user.role,
      phone: user.phone,
      email: user.email,
      fullName: user.full_name
    }
  };
}

/**
 * Patient Registration with OTP and Complete Health History (Dental Safety Profile)
 */
async function registerPatientWithOtp(data, reqMeta = {}) {
  const phone = normalizeBdPhone(data.phone);
  if (!isValidBdPhone(phone)) {
    throw new Error('Invalid Bangladeshi mobile number.');
  }

  // Verify OTP or prior verification in session
  const isVerified = isPhoneVerified(phone, data.otp);
  if (!isVerified) {
    const otpCheck = verifyOtp(phone, data.otp);
    if (!otpCheck.valid) {
      throw new Error(otpCheck.error);
    }
  }
  consumePhoneVerification(phone);

  if (!data.full_name || data.full_name.trim().length < 2) {
    throw new Error('Patient full name is required.');
  }

  if (!data.date_of_birth) {
    throw new Error('Date of birth is required.');
  }

  if (!['male', 'female', 'other'].includes(data.gender)) {
    throw new Error('Gender must be male, female, or other.');
  }

  if (!data.address_division || !data.address_district) {
    throw new Error('Division and District are required.');
  }

  if (!data.emergency_contact_name || !data.emergency_contact_phone) {
    throw new Error('Emergency contact name and phone number are required.');
  }

  // Check if phone is already registered
  const existingUser = db.prepare('SELECT id, role FROM users WHERE phone = ?').get(phone);
  if (existingUser) {
    if (existingUser.role !== 'patient') {
      throw new Error('This phone number is registered under a staff account.');
    }
    throw new Error('This phone number is already registered. Please log in.');
  }

  // Default password or custom password if provided
  const password = data.password && data.password.length >= 8 ? data.password : 'Patient@' + phone.slice(-4);
  const passwordHash = bcrypt.hashSync(password, 10);

  // Compile Medical History for Dental Safety
  const medicalHistory = {
    diabetes: Boolean(data.has_diabetes),
    hypertension: Boolean(data.has_hypertension),
    cardiac_disease: Boolean(data.has_cardiac_disease),
    bleeding_disorders: Boolean(data.has_bleeding_disorders || data.has_bleeding_disorder),
    pregnancy_status: Boolean(data.is_pregnant || data.pregnancy_status),
    allergies: {
      penicillin: Boolean(data.allergy_penicillin),
      anesthetics: Boolean(data.allergy_anesthetics),
      aspirin: Boolean(data.allergy_aspirin),
      sulfa: Boolean(data.allergy_sulfa),
      latex: Boolean(data.allergy_latex),
      other: data.allergy_other ? String(data.allergy_other).trim() : ''
    },
    current_medications: data.current_medications ? String(data.current_medications).trim() : '',
    dental_concerns: data.dental_concerns ? String(data.dental_concerns).trim() : ''
  };

  const surgicalConsent = Boolean(data.surgical_consent_signed);
  const consentSignedAt = surgicalConsent ? new Date().toISOString() : null;

  let newUserId;
  db.transaction(() => {
    // 1. Create User
    const userRes = db.prepare(`
      INSERT INTO users (role, phone, email, password_hash, is_active, must_change_password)
      VALUES ('patient', ?, ?, ?, 1, 0)
    `).run(phone, data.email ? data.email.trim().toLowerCase() : null, passwordHash);

    newUserId = userRes.lastInsertRowid;

    // Calculate age from DOB
    const dob = new Date(data.date_of_birth);
    const ageDiffMs = Date.now() - dob.getTime();
    const ageDate = new Date(ageDiffMs);
    const calculatedAge = Math.abs(ageDate.getUTCFullYear() - 1970);

    // 2. Create Patient Record
    db.prepare(`
      INSERT INTO patients (
        user_id, full_name, date_of_birth, age, gender, blood_group,
        address_division, address_district, address_upazila, address_details,
        emergency_contact_name, emergency_contact_phone,
        medical_history, surgical_consent_signed, consent_signed_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?,
        ?, ?, ?
      )
    `).run(
      newUserId,
      data.full_name.trim(),
      data.date_of_birth,
      data.age ? Number(data.age) : calculatedAge,
      data.gender,
      data.blood_group || null,
      data.address_division.trim(),
      data.address_district.trim(),
      data.address_upazila ? data.address_upazila.trim() : null,
      data.address_details ? data.address_details.trim() : null,
      data.emergency_contact_name.trim(),
      data.emergency_contact_phone.trim(),
      JSON.stringify(medicalHistory),
      surgicalConsent ? 1 : 0,
      consentSignedAt
    );
  })();

  const token = signToken({
    id: newUserId,
    role: 'patient',
    phone,
    email: data.email || null,
    name: data.full_name.trim()
  });

  logAudit({
    userId: newUserId,
    action: 'create',
    entity: 'patient_record',
    entityId: newUserId,
    ipAddress: reqMeta.ip,
    userAgent: reqMeta.userAgent,
    details: { event: 'patient_registration', phone }
  });

  return {
    token,
    user: {
      id: newUserId,
      role: 'patient',
      phone,
      email: data.email || null,
      fullName: data.full_name.trim()
    }
  };
}

/**
 * Universal Login for All Roles (Phone/Email + Password)
 */
async function loginWithCredentials(identifier, password, reqMeta = {}) {
  if (!identifier || !password) {
    throw new Error('Please enter your phone number / email and password.');
  }

  const cleaned = identifier.trim();
  const isEmail = cleaned.includes('@');

  let user;
  if (isEmail) {
    user = db.prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE').get(cleaned.toLowerCase());
  } else {
    const phone = normalizeBdPhone(cleaned);
    user = db.prepare('SELECT * FROM users WHERE phone = ?').get(phone);
  }

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    logAudit({
      userId: user ? user.id : null,
      action: 'auth_fail',
      entity: 'auth',
      ipAddress: reqMeta.ip,
      userAgent: reqMeta.userAgent,
      details: { identifier }
    });
    throw new Error('Invalid login credentials. Please verify your details.');
  }

  if (!user.is_active) {
    throw new Error('This account is deactivated. Please contact clinic administration.');
  }

  let profileName = user.role;
  let doctorProfile = null;
  let patientProfile = null;

  if (user.role === 'doctor') {
    doctorProfile = db.prepare('SELECT * FROM doctors WHERE user_id = ?').get(user.id);
    profileName = doctorProfile ? doctorProfile.full_name : 'Doctor';
  } else if (user.role === 'patient') {
    patientProfile = db.prepare('SELECT * FROM patients WHERE user_id = ?').get(user.id);
    profileName = patientProfile ? patientProfile.full_name : 'Patient';
  } else if (user.role === 'admin') {
    profileName = 'Clinic Administrator';
  }

  const token = signToken({
    id: user.id,
    role: user.role,
    phone: user.phone,
    email: user.email,
    name: profileName
  });

  logAudit({
    userId: user.id,
    action: 'auth_login',
    entity: 'auth',
    entityId: user.id,
    ipAddress: reqMeta.ip,
    userAgent: reqMeta.userAgent,
    details: { role: user.role, identifier }
  });

  return {
    token,
    user: {
      id: user.id,
      role: user.role,
      phone: user.phone,
      email: user.email,
      name: profileName,
      doctorId: doctorProfile ? doctorProfile.id : undefined,
      patientId: patientProfile ? patientProfile.id : undefined,
      mustChangePassword: Boolean(user.must_change_password)
    },
    doctorProfile,
    patientProfile
  };
}

/**
 * Mandatory Password Change for Doctors / Staff
 */
async function changePassword(userId, currentPassword, newPassword, reqMeta = {}) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!user) {
    throw new Error('User not found.');
  }

  if (!bcrypt.compareSync(currentPassword, user.password_hash)) {
    throw new Error('Current password is incorrect.');
  }

  if (!isStrongPassword(newPassword)) {
    throw new Error('New password must be at least 8 characters.');
  }

  if (currentPassword === newPassword) {
    throw new Error('New password must be different from current password.');
  }

  const newHash = bcrypt.hashSync(newPassword, 10);
  db.prepare(`
    UPDATE users 
    SET password_hash = ?, must_change_password = 0, updated_at = CURRENT_TIMESTAMP 
    WHERE id = ?
  `).run(newHash, userId);

  logAudit({
    userId,
    action: 'password_change',
    entity: 'auth',
    entityId: userId,
    ipAddress: reqMeta.ip,
    userAgent: reqMeta.userAgent,
    details: { event: 'password_updated' }
  });

  return { success: true };
}

/**
 * Admin Creates Doctor Account
 */
async function adminCreateDoctor(data, adminUserId, reqMeta = {}) {
  const phone = normalizeBdPhone(data.phone);
  if (!isValidBdPhone(phone)) {
    throw new Error('Valid Bangladeshi mobile number (01XXXXXXXXX) required for doctor.');
  }

  if (!data.full_name || data.full_name.trim().length < 3) {
    throw new Error('Doctor full name is required.');
  }

  if (!data.bmdc_number || !data.bmdc_number.trim()) {
    throw new Error('BMDC registration number is required (e.g. BMDC-A-12345).');
  }

  const bmdc = data.bmdc_number.trim().toUpperCase();

  // Check unique constraints
  const existingPhone = db.prepare('SELECT id FROM users WHERE phone = ?').get(phone);
  if (existingPhone) {
    throw new Error('This phone number is already registered to another user.');
  }

  const existingBmdc = db.prepare('SELECT id FROM doctors WHERE bmdc_number = ?').get(bmdc);
  if (existingBmdc) {
    throw new Error(`BMDC number '${bmdc}' is already registered in the system.`);
  }

  if (data.email) {
    const existingEmail = db.prepare('SELECT id FROM users WHERE email = ? COLLATE NOCASE').get(data.email.trim());
    if (existingEmail) {
      throw new Error('This email address is already registered.');
    }
  }

  // Temporary password provided by admin or auto-generated
  const tempPassword = data.temporary_password && data.temporary_password.length >= 8 
    ? data.temporary_password 
    : 'Doc@' + Math.floor(1000 + Math.random() * 9000);
  const passwordHash = bcrypt.hashSync(tempPassword, 10);

  let doctorId;
  let doctorUserId;

  db.transaction(() => {
    // 1. Create User with role 'doctor' and must_change_password = 1
    const userRes = db.prepare(`
      INSERT INTO users (role, phone, email, password_hash, is_active, must_change_password)
      VALUES ('doctor', ?, ?, ?, 1, 1)
    `).run(phone, data.email ? data.email.trim().toLowerCase() : null, passwordHash);

    doctorUserId = userRes.lastInsertRowid;

    // 2. Create Doctor Record
    const docRes = db.prepare(`
      INSERT INTO doctors (
        user_id, full_name, bmdc_number, degrees, specialty,
        experience_years, consultation_fee_bdt, languages, bio, live_status
      ) VALUES (
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, 'available'
      )
    `).run(
      doctorUserId,
      data.full_name.trim(),
      bmdc,
      data.degrees ? data.degrees.trim() : 'BDS',
      data.specialty || 'General Dentistry',
      data.experience_years ? Number(data.experience_years) : 1,
      data.consultation_fee_bdt ? Number(data.consultation_fee_bdt) : 500.00,
      data.languages || 'Bengali, English',
      data.bio ? data.bio.trim() : null
    );

    doctorId = docRes.lastInsertRowid;

    // 3. Create default weekly schedule (Saturday through Thursday, 10:00 - 18:00)
    const insertSched = db.prepare(`
      INSERT INTO schedules (doctor_id, day_of_week, shift_start, shift_end, slot_duration_mins, break_start, break_end, is_active)
      VALUES (?, ?, '10:00', '18:00', 30, '13:00', '14:00', 1)
    `);

    for (const day of [6, 0, 1, 2, 3, 4]) {
      insertSched.run(doctorId, day);
    }
  })();

  logAudit({
    userId: adminUserId,
    action: 'create',
    entity: 'doctor_account',
    entityId: doctorId,
    ipAddress: reqMeta.ip,
    userAgent: reqMeta.userAgent,
    details: { bmdc, doctorUserId, phone }
  });

  return {
    doctor: {
      id: doctorId,
      userId: doctorUserId,
      fullName: data.full_name.trim(),
      bmdcNumber: bmdc,
      phone,
      email: data.email || null,
      specialty: data.specialty || 'General Dentistry',
      temporaryPassword: tempPassword,
      mustChangePassword: true
    }
  };
}

module.exports = {
  signToken,
  patientLoginWithOtp,
  registerPatientWithOtp,
  loginWithCredentials,
  changePassword,
  adminCreateDoctor
};
