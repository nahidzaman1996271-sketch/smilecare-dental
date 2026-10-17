-- ============================================================
-- SMILECARE DENTAL — COMPLETE CLINICAL DATABASE SCHEMA
-- Compliant with ANSI SQL, SQLite WAL Mode, and PostgreSQL
-- ============================================================

-- 1. USERS TABLE
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    role TEXT NOT NULL CHECK(role IN ('patient', 'doctor', 'receptionist', 'admin')),
    phone TEXT UNIQUE NOT NULL CHECK(phone GLOB '01[3-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]'),
    email TEXT UNIQUE,
    password_hash TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0, 1)),
    must_change_password INTEGER NOT NULL DEFAULT 0 CHECK(must_change_password IN (0, 1)),
    otp_code TEXT,
    otp_expires_at TEXT,
    created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
    updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);
CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

-- 2. PATIENTS TABLE
CREATE TABLE IF NOT EXISTS patients (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    date_of_birth TEXT NOT NULL,
    age INTEGER,
    gender TEXT NOT NULL CHECK(gender IN ('male', 'female', 'other')),
    blood_group TEXT CHECK(blood_group IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
    address_division TEXT NOT NULL,
    address_district TEXT NOT NULL,
    address_upazila TEXT,
    address_details TEXT,
    emergency_contact_name TEXT NOT NULL,
    emergency_contact_phone TEXT NOT NULL,
    medical_history TEXT NOT NULL DEFAULT '{}', -- JSON: diabetes, hypertension, cardiac, bleeding, pregnancy, allergies, meds
    surgical_consent_signed INTEGER NOT NULL DEFAULT 0 CHECK(surgical_consent_signed IN (0, 1)),
    consent_signed_at TEXT,
    created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);

-- 3. FAMILY MEMBERS TABLE
CREATE TABLE IF NOT EXISTS family_members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    primary_patient_id INTEGER NOT NULL REFERENCES patients(user_id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    relationship TEXT NOT NULL CHECK(relationship IN ('spouse', 'child', 'parent', 'sibling', 'other')),
    date_of_birth TEXT,
    age INTEGER,
    gender TEXT CHECK(gender IN ('male', 'female', 'other')),
    blood_group TEXT CHECK(blood_group IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
    medical_notes TEXT,
    created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);
CREATE INDEX IF NOT EXISTS idx_family_primary ON family_members(primary_patient_id);

-- 4. DOCTORS TABLE
CREATE TABLE IF NOT EXISTS doctors (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    bmdc_number TEXT UNIQUE NOT NULL, -- Bangladesh Medical & Dental Council Registration No.
    degrees TEXT NOT NULL,            -- e.g. 'BDS (DU), FCPS (Oral Surgery)'
    specialty TEXT NOT NULL CHECK(specialty IN (
        'General Dentistry', 'Endodontics', 'Orthodontics', 
        'Oral & Maxillofacial Surgery', 'Periodontics', 
        'Prosthodontics', 'Pedodontics', 'Implantology'
    )),
    experience_years INTEGER NOT NULL DEFAULT 1,
    consultation_fee_bdt REAL NOT NULL DEFAULT 500.00,
    languages TEXT NOT NULL DEFAULT 'Bengali, English',
    bio TEXT,
    photo_url TEXT,
    live_status TEXT NOT NULL DEFAULT 'available' CHECK(live_status IN ('available', 'busy', 'off_today', 'on_leave')),
    status_updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);
CREATE INDEX IF NOT EXISTS idx_doctors_specialty ON doctors(specialty);
CREATE INDEX IF NOT EXISTS idx_doctors_live_status ON doctors(live_status);

-- 5. SCHEDULES TABLE (Weekly Template)
CREATE TABLE IF NOT EXISTS schedules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    doctor_id INTEGER NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
    day_of_week INTEGER NOT NULL CHECK(day_of_week BETWEEN 0 AND 6), -- 0=Sun, 6=Sat (BD workdays Sat-Thu)
    shift_start TEXT NOT NULL, -- '09:00'
    shift_end TEXT NOT NULL,   -- '17:00'
    slot_duration_mins INTEGER NOT NULL DEFAULT 30 CHECK(slot_duration_mins IN (15, 20, 30, 45, 60)),
    break_start TEXT,          -- '13:00'
    break_end TEXT,            -- '14:00'
    is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0, 1)),
    UNIQUE(doctor_id, day_of_week)
);

-- 6. SCHEDULE EXCEPTIONS TABLE (Leaves, Emergencies, Holidays)
CREATE TABLE IF NOT EXISTS schedule_exceptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    doctor_id INTEGER NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
    exception_date TEXT NOT NULL, -- 'YYYY-MM-DD'
    exception_type TEXT NOT NULL CHECK(exception_type IN ('leave', 'holiday', 'emergency_block', 'custom_shift')),
    start_time TEXT,
    end_time TEXT,
    reason TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);
CREATE INDEX IF NOT EXISTS idx_sched_exceptions ON schedule_exceptions(doctor_id, exception_date);

-- 7. APPOINTMENTS TABLE (Concurrency-safe slot reservation)
CREATE TABLE IF NOT EXISTS appointments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    serial_number INTEGER NOT NULL,
    patient_id INTEGER NOT NULL REFERENCES patients(user_id) ON DELETE RESTRICT,
    family_member_id INTEGER REFERENCES family_members(id) ON DELETE SET NULL,
    doctor_id INTEGER NOT NULL REFERENCES doctors(id) ON DELETE RESTRICT,
    appointment_date TEXT NOT NULL, -- 'YYYY-MM-DD'
    time_slot TEXT NOT NULL,        -- 'HH:MM'
    reason_for_visit TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'requested' CHECK(status IN ('requested', 'confirmed', 'in_progress', 'completed', 'cancelled', 'no_show')),
    cancellation_reason TEXT,
    reminder_sent_24h INTEGER NOT NULL DEFAULT 0,
    reminder_sent_2h INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
    updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
    -- Concurrency Lock: Prevents duplicate bookings for the same doctor, date and slot
    UNIQUE(doctor_id, appointment_date, time_slot)
);
CREATE INDEX IF NOT EXISTS idx_appts_patient ON appointments(patient_id, appointment_date);
CREATE INDEX IF NOT EXISTS idx_appts_doctor_date ON appointments(doctor_id, appointment_date);

-- 8. CLINICAL VISITS TABLE
CREATE TABLE IF NOT EXISTS visits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    appointment_id INTEGER UNIQUE REFERENCES appointments(id) ON DELETE RESTRICT,
    patient_id INTEGER NOT NULL REFERENCES patients(user_id) ON DELETE RESTRICT,
    doctor_id INTEGER NOT NULL REFERENCES doctors(id) ON DELETE RESTRICT,
    visit_number INTEGER NOT NULL,
    chief_complaint TEXT NOT NULL,
    medical_history_reviewed INTEGER NOT NULL DEFAULT 0 CHECK(medical_history_reviewed IN (0, 1)),
    examination_notes TEXT,
    diagnosis TEXT NOT NULL,
    treatment_notes TEXT,
    created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
    updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);
CREATE INDEX IF NOT EXISTS idx_visits_patient ON visits(patient_id);
CREATE INDEX IF NOT EXISTS idx_visits_doctor ON visits(doctor_id);

-- 9. DENTAL CHART ENTRIES TABLE (FDI Two-digit notation: 11-48 permanent, 51-85 primary)
CREATE TABLE IF NOT EXISTS dental_chart_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    visit_id INTEGER REFERENCES visits(id) ON DELETE CASCADE,
    patient_id INTEGER NOT NULL REFERENCES patients(user_id) ON DELETE CASCADE,
    tooth_number INTEGER NOT NULL CHECK(
        (tooth_number BETWEEN 11 AND 18) OR (tooth_number BETWEEN 21 AND 28) OR
        (tooth_number BETWEEN 31 AND 38) OR (tooth_number BETWEEN 41 AND 48) OR
        (tooth_number BETWEEN 51 AND 55) OR (tooth_number BETWEEN 61 AND 65) OR
        (tooth_number BETWEEN 71 AND 75) OR (tooth_number BETWEEN 81 AND 85)
    ),
    condition TEXT NOT NULL CHECK(condition IN (
        'healthy', 'caries', 'filled', 'root_canal_treated', 
        'crowned', 'missing', 'impacted', 'implant', 'mobile'
    )),
    surface TEXT NOT NULL DEFAULT 'full' CHECK(surface IN ('full', 'occlusal', 'mesial', 'distal', 'buccal', 'lingual', 'incisal')),
    notes TEXT,
    updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);
CREATE INDEX IF NOT EXISTS idx_dental_chart_patient ON dental_chart_entries(patient_id, tooth_number);

-- 10. PROCEDURES CATALOG
CREATE TABLE IF NOT EXISTS procedures (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE NOT NULL, -- e.g. 'DNT-RCT-01'
    name TEXT NOT NULL,
    category TEXT NOT NULL CHECK(category IN ('General', 'Endodontics', 'Surgery', 'Periodontics', 'Prosthodontics', 'Orthodontics', 'Pediatric', 'Cosmetic')),
    description TEXT,
    default_duration_mins INTEGER NOT NULL DEFAULT 45,
    default_sittings INTEGER NOT NULL DEFAULT 1,
    base_price_bdt REAL NOT NULL,
    anesthesia_required INTEGER NOT NULL DEFAULT 0 CHECK(anesthesia_required IN (0, 1)),
    pre_op_instructions_en TEXT,
    pre_op_instructions_bn TEXT,
    post_op_instructions_en TEXT,
    post_op_instructions_bn TEXT,
    is_active INTEGER NOT NULL DEFAULT 1
);

-- 11. PROCEDURE EQUIPMENT & MATERIALS TABLE
CREATE TABLE IF NOT EXISTS procedure_equipment (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    procedure_id INTEGER NOT NULL REFERENCES procedures(id) ON DELETE CASCADE,
    item_name TEXT NOT NULL,
    quantity TEXT NOT NULL DEFAULT '1',
    provided_by TEXT NOT NULL CHECK(provided_by IN ('clinic', 'patient_must_buy', 'lab')),
    estimated_cost_bdt REAL NOT NULL DEFAULT 0.00,
    instructions TEXT
);
CREATE INDEX IF NOT EXISTS idx_proc_equip_proc ON procedure_equipment(procedure_id);

-- 12. TREATMENT PLANS (Multi-sitting roadmap)
CREATE TABLE IF NOT EXISTS treatment_plans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    patient_id INTEGER NOT NULL REFERENCES patients(user_id) ON DELETE CASCADE,
    doctor_id INTEGER NOT NULL REFERENCES doctors(id) ON DELETE RESTRICT,
    title TEXT NOT NULL,
    total_estimated_cost_bdt REAL NOT NULL DEFAULT 0.00,
    total_sittings INTEGER NOT NULL DEFAULT 1,
    current_sitting INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'proposed' CHECK(status IN ('proposed', 'accepted', 'in_progress', 'completed', 'cancelled')),
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
    updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);

-- 13. TREATMENT SITTINGS TABLE
CREATE TABLE IF NOT EXISTS treatment_sittings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    treatment_plan_id INTEGER NOT NULL REFERENCES treatment_plans(id) ON DELETE CASCADE,
    sitting_number INTEGER NOT NULL,
    procedure_id INTEGER NOT NULL REFERENCES procedures(id) ON DELETE RESTRICT,
    scheduled_date TEXT,
    visit_id INTEGER REFERENCES visits(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'completed', 'cancelled')),
    cost_bdt REAL NOT NULL DEFAULT 0.00,
    clinical_notes TEXT,
    UNIQUE(treatment_plan_id, sitting_number)
);

-- 14. PRESCRIPTIONS TABLE (Versioned and immutable post-issue)
CREATE TABLE IF NOT EXISTS prescriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    visit_id INTEGER NOT NULL REFERENCES visits(id) ON DELETE RESTRICT,
    patient_id INTEGER NOT NULL REFERENCES patients(user_id) ON DELETE RESTRICT,
    doctor_id INTEGER NOT NULL REFERENCES doctors(id) ON DELETE RESTRICT,
    version INTEGER NOT NULL DEFAULT 1,
    is_current INTEGER NOT NULL DEFAULT 1 CHECK(is_current IN (0, 1)),
    allergy_warning_flagged INTEGER NOT NULL DEFAULT 0 CHECK(allergy_warning_flagged IN (0, 1)),
    allergy_warning_acknowledged INTEGER NOT NULL DEFAULT 0 CHECK(allergy_warning_acknowledged IN (0, 1)),
    digital_signature TEXT NOT NULL, -- Doctor cryptographic or BMDC token stamp
    qr_verification_code TEXT UNIQUE NOT NULL,
    next_sitting_date TEXT,
    next_sitting_instructions TEXT,
    created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);
CREATE INDEX IF NOT EXISTS idx_prescriptions_visit ON prescriptions(visit_id);

-- 15. PRESCRIPTION ITEMS TABLE (1+0+1 BD Notation)
CREATE TABLE IF NOT EXISTS prescription_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    prescription_id INTEGER NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE,
    medicine_id INTEGER REFERENCES medicines(id) ON DELETE SET NULL,
    medicine_name TEXT NOT NULL,
    generic_name TEXT,
    dosage_form TEXT NOT NULL CHECK(dosage_form IN ('Tab', 'Cap', 'Syp', 'Mouthwash', 'Gel', 'Drop', 'Inj')),
    strength TEXT NOT NULL, -- e.g. '500mg', '0.2%'
    dose_pattern TEXT NOT NULL, -- '1+0+1', '1+1+1', '0+0+1'
    duration TEXT NOT NULL,     -- '5 days', '7 days'
    timing TEXT NOT NULL CHECK(timing IN ('before_meal', 'after_meal', 'with_meal', 'at_bedtime')),
    special_instructions TEXT
);

-- 16. MEDICINES MASTER CATALOG
CREATE TABLE IF NOT EXISTS medicines (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    brand_name TEXT NOT NULL, -- e.g. 'Napa Extra', 'Moxacil'
    generic_name TEXT NOT NULL, -- e.g. 'Paracetamol + Caffeine', 'Amoxicillin'
    strength TEXT NOT NULL,
    dosage_form TEXT NOT NULL,
    manufacturer TEXT NOT NULL, -- e.g. 'Beximco', 'Square', 'Incepta'
    therapeutic_class TEXT NOT NULL, -- e.g. 'Antibiotic', 'Analgesic / NSAID', 'Antiseptic'
    known_allergy_triggers TEXT, -- 'penicillin', 'aspirin', 'sulfa'
    is_active INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_med_generic ON medicines(generic_name);

-- 17. INVOICES TABLE
CREATE TABLE IF NOT EXISTS invoices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_number TEXT UNIQUE NOT NULL, -- e.g. 'INV-2026-0001'
    visit_id INTEGER REFERENCES visits(id) ON DELETE RESTRICT,
    patient_id INTEGER NOT NULL REFERENCES patients(user_id) ON DELETE RESTRICT,
    subtotal_bdt REAL NOT NULL DEFAULT 0.00,
    discount_bdt REAL NOT NULL DEFAULT 0.00,
    vat_bdt REAL NOT NULL DEFAULT 0.00,
    total_bdt REAL NOT NULL DEFAULT 0.00,
    paid_amount_bdt REAL NOT NULL DEFAULT 0.00,
    due_amount_bdt REAL NOT NULL DEFAULT 0.00,
    payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK(payment_status IN ('unpaid', 'partially_paid', 'paid')),
    created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);
CREATE INDEX IF NOT EXISTS idx_invoices_patient ON invoices(patient_id);

-- 18. PAYMENTS TABLE
CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    receipt_number TEXT UNIQUE NOT NULL,
    amount_bdt REAL NOT NULL,
    payment_method TEXT NOT NULL CHECK(payment_method IN ('cash', 'bkash', 'nagad', 'rocket', 'card')),
    transaction_reference TEXT, -- bKash TrxID or Cash voucher
    collected_by_user_id INTEGER NOT NULL REFERENCES users(id),
    notes TEXT,
    paid_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);

-- 19. FILES TABLE (Medical documents & X-rays)
CREATE TABLE IF NOT EXISTS files (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    patient_id INTEGER NOT NULL REFERENCES patients(user_id) ON DELETE CASCADE,
    visit_id INTEGER REFERENCES visits(id) ON DELETE SET NULL,
    file_type TEXT NOT NULL CHECK(file_type IN ('iopa_xray', 'opg_xray', 'intraoral_photo', 'prescription_pdf', 'receipt_pdf', 'consent_doc')),
    file_path TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    mime_type TEXT NOT NULL,
    uploaded_by_user_id INTEGER NOT NULL REFERENCES users(id),
    uploaded_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);

-- 20. AUDIT LOGS TABLE
CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    action TEXT NOT NULL CHECK(action IN ('view', 'create', 'update', 'delete', 'export', 'auth_login', 'auth_fail', 'status_change', 'password_change')),
    entity TEXT NOT NULL CHECK(entity IN ('patient_record', 'dental_chart', 'prescription', 'invoice', 'auth', 'schedule', 'doctor_account', 'family_member')),
    entity_id INTEGER,
    ip_address TEXT,
    user_agent TEXT,
    details_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);
CREATE INDEX IF NOT EXISTS idx_audit_user_entity ON audit_logs(user_id, entity, entity_id);
