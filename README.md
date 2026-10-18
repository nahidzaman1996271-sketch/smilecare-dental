# 🦷 SmileCare Dental — Digital Clinic Operating System & Patient Portal (Bangladesh)

<div align="center">

![SmileCare Dental Banner](https://img.shields.io/badge/SmileCare-Dental%20Clinic%20Platform-00BCD4?style=for-the-badge&logo=medscape&logoColor=white)

[![Live Demo](https://img.shields.io/badge/Live%20Demo-HTTPS%20Online-0d9488?style=for-the-badge&logo=google-chrome&logoColor=white)](https://smilecare-dental-cot0.onrender.com/)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B%20%7C%2022%20%7C%2024-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![Express](https://img.shields.io/badge/Framework-Express%205-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com)
[![Database](https://img.shields.io/badge/Database-Better--SQLite3%20WAL%20%2B%20Postgres%20Ready-003B57?style=for-the-badge&logo=sqlite&logoColor=white)](https://sqlite.org)
[![Security](https://img.shields.io/badge/Auth-Mobile%20OTP%20%2B%20RBAC%20%2B%20JWT-E91E63?style=for-the-badge)]()
[![Market](https://img.shields.io/badge/Ecosystem-Bangladesh%20BMDC%20Standards-10b981?style=for-the-badge&logo=bangladesh&logoColor=white)]()

<br/>

**A production-grade, multi-portal dental clinic management platform and patient care ecosystem engineered for the Bangladesh healthcare market.**  
*Featuring mobile OTP authentication (01XXXXXXXXX), BMDC doctor credentialing, live Server-Sent Events (SSE) operatory status, atomic double-booking prevention, FDI two-digit dental charting, tamper-evident versioned prescriptions with QR verification, and bilingual (English + বাংলা) visit receipts.*

[🌐 Live Demo](#-live-cloud-demo--access-urls) • [✨ System Portals](#-system-portals--role-based-access) • [🏛️ Architecture](#️-system-architecture) • [📊 Database Model](#-20-table-database-model) • [⚡ Quick Start](#-quick-start) • [🧪 Automated Tests](#-automated-testing--verification)

---

</div>

## 🌐 Live Cloud Demo & Access URLs

The application is deployed live and can be tested from any desktop, tablet, or smartphone without localhost:

- 🏠 **Public Landing & Live Doctor Roster:** [https://smilecare-dental-cot0.onrender.com/](https://smilecare-dental-cot0.onrender.com/)
- 📱 **Patient Portal & Booking:** [https://smilecare-dental-cot0.onrender.com/patient](https://smilecare-dental-cot0.onrender.com/patient) *(includes 1-click Demo Patient button)*
- 👨‍⚕️ **Doctor Clinical Workspace:** [https://smilecare-dental-cot0.onrender.com/doctor](https://smilecare-dental-cot0.onrender.com/doctor) *(includes 1-click Demo Doctor button)*
- ⚙️ **Practice Administration:** [https://smilecare-dental-cot0.onrender.com/admin](https://smilecare-dental-cot0.onrender.com/admin) *(includes 1-click Demo Admin button)*
- 🔍 **Public QR Verification Portal:** [https://smilecare-dental-cot0.onrender.com/verify](https://smilecare-dental-cot0.onrender.com/verify) *(scannable via mobile camera)*

### 🔑 Pre-Seeded Demonstration Credentials

| Role / Portal | URL Path | Login Method & Test Credentials | Role Capabilities |
| :--- | :--- | :--- | :--- |
| **Patient** | `/patient` | **Phone:** Enter any BD number (e.g. `01712345678`)<br/>**OTP:** Displayed on-screen via local sandbox banner | Self-service registration, family accounts (manage children/spouse), interactive booking wizard, clinical allergy alerts, view appointments & dues. |
| **Doctor** | `/doctor` | **Phone / Email:** `01811112222` / `dr.ahmed@smilecare.bd`<br/>**Password:** `Doctor@123` | BMDC verified operatory (`BMDC-A-48921`), mandatory password change on 1st login, 4-state live availability switcher with SSE broadcast, patient queue with allergy alerts, schedule & leave manager. |
| **Practice Admin** | `/admin` | **Phone / Email:** `01700000000` / `admin@smilecare.bd`<br/>**Password:** `Admin@123456` | Onboard licensed dentists with BMDC registration numbers, toggle account states, manage pricing, view practice analytics. |

---

## ✨ Key Product Features (Bangladesh Healthcare Standard)

### 1. 📱 Bangladesh Mobile Auth & Family Accounts
- **01XXXXXXXXX Validation:** Strict E.164 verification for all major telecom operators (Grameenphone, Robi, Banglalink, Teletalk).
- **Pluggable SMS Gateway:** Abstracted provider supporting `SSL Wireless`, `BulkSMSBD`, `Twilio`, and a built-in development sandbox with instant on-screen OTP preview.
- **Family Accounts:** One mobile login allows managing multiple dependents (children, spouse, elderly parents) with discrete dental records and allergies.

### 2. 🛡️ Clinical Dental Safety Profile
- Patient profiles enforce mandatory dental risk screening: **Diabetes**, **Hypertension**, **Cardiac Disease**, **Bleeding Disorders**, **Pregnancy**, and **Drug Allergies (Penicillin, Local Anesthetics, Aspirin/NSAID, Latex)**.
- **Allergy Cross-Check:** System warns doctors before administering or prescribing medicines that conflict with patient sensitivities.
- Digital informed surgical consent declaration prior to invasive procedures.

### 3. 👨‍⚕️ Doctor Schedules, BMDC Credentialing & Live Status
- **BMDC Registration Verification:** Doctors are provisioned exclusively by Practice Admins with mandatory Bangladesh Medical & Dental Council (BMDC) registration numbers.
- **Weekly Schedule Templates:** Shift start/end times (e.g. Saturday–Thursday 10:00–18:00), 30-minute consultation slots, and automatic exclusion of lunch/sterilization breaks (13:00–14:00).
- **Schedule Exceptions:** Doctors can declare single-day leaves, emergency surgical blocks, or holidays, which immediately removes slots from the public booking directory.
- **Real-Time Live Operatory Status:** Real-time Server-Sent Events (SSE) broadcast 4 live states:
  - 🟢 **Available Now**
  - 🟡 **Busy (In Procedure)**
  - ⚪ **Off Today**
  - 🔴 **On Leave**

### 4. ⚡ Atomic Concurrency Slot Lock (No Double-Booking)
- All appointment reservations execute within atomic SQLite transactions.
- Database-level composite `UNIQUE(doctor_id, appointment_date, time_slot)` constraints guarantee zero duplicate bookings under concurrent traffic.
- Automatic daily serial queue counter (`serial_number: 1, 2, 3...`) per doctor per date.
- 2-hour cancellation rule frees slots immediately for waitlisted patients.

### 5. 🦷 Interactive FDI Dental Charting & Procedure Catalog
- **FDI Two-Digit Notation:** Full support for permanent dentition (11–48) and pediatric primary dentition (51–85).
- **Surface-Level Pathologies:** Occlusal (O), Mesial (M), Distal (D), Buccal (B), Lingual (L), Incisal (I).
- **Condition Taxonomy:** Healthy, Caries, Filled Restoration, Root Canal Treated (RCT), Crowned (PFM/Zirconia), Missing, Impacted, Implant, Mobile.
- **11 Pre-Seeded Standard Procedures:** RCT, Extractions, Scaling & Polishing, Composite Restorations, Dental Implants, Crowns, Braces, Whitening, Dentures, etc.
- **Required Equipment & Materials Checklist:** Auto-attached to clinical visits, itemizing whether materials are supplied by clinic, patient, or dental lab.
- **Multi-Sitting Treatment Plans:** Tracks sitting progress, clinical objectives, and sitting fees.

### 6. 📜 Digital Visit Receipt, BD Dose Pattern & QR Verification
- **Bangladesh Standard Dose Format:** Prescribes medications using BD clinical standard notation (`1+0+1`, `1+1+1`, `0+0+1`), duration, and meal relation (`before_meal`, `after_meal`).
- **Master Pharmaceutical Formulary:** Searchable database with generic and brand names (Amoxicillin, Cefuroxime, Metronidazole, Ketorolac, Napa Extra, Chlorhexidine mouthwash).
- **Clinical Safety & Drug Allergy Engine:** Automatically cross-checks patient health history (Penicillin allergy, NSAID bleeding risk, pregnancy, diabetes) against prescribed drugs. Issuance is strictly blocked unless the doctor provides an explicit override justification.
- **Tamper-Evident Versioning:** Edits create immutable version increments (`v1 -> v2`) with an audit trail.
- **Unified 9-Section Visit Document:** Combines clinic header, BMDC doctor credentials, patient vitals, diagnosis, treated teeth, Rx table, required equipment, bilingual instructions, and itemized billing.
- **Zero-Dependency SVG QR Verification:** High-density ISO/IEC 18004 QR code generated in pure JavaScript and scannable via any smartphone camera to view verified records at `/verify/:qrCode`.
- **Bilingual Instructions:** Instant toggle between English and Bengali (বাংলা) post-operative care advice.
- **A4 / Half-A4 (A5) Print Layout:** One-click medical-grade print stylesheets and WhatsApp sharing.

### 7. 💳 bKash & Nagad MFS Gateway, Multi-Sitting Dues & Money Receipts
- **bKash & Nagad Tokenized Checkout:** Native simulated MFS checkout gateway adhering to Bangladesh Bank Mobile Financial Services compliance, featuring branded modal workflows, SMS OTP (`123456`) and PIN (`1234`) authorization.
- **Multi-Sitting Treatment Plan Dues Roadmap:** Seamless tracking of phased surgical procedures (e.g., Root Canal Sitting 1, Sitting 2, Crown Prosthetics) with per-sitting billing and settlement.
- **Receptionist Cashier Collection Desk:** Integrated counter ledger allowing clinic receptionists to record in-person cash payments, swipe POS debit/credit cards, and generate sequential official money receipt vouchers (`REC-YYYY-XXXXX`).
- **Official DGHS-Compliant Money Receipts:** Itemized printable financial vouchers with DGHS registration numbers, cashier digital signatures, transaction references (TrxID), and 1-click WhatsApp receipt dispatch.

---

## 🏛️ System Architecture

```mermaid
flowchart TD
    subgraph Clients["Client Web Layer (Mobile-First / Tailwind / Responsive)"]
        P["📱 Patient Portal (/patient)<br/>- Bangla/English Support<br/>- Mobile OTP Login<br/>- Family Profiles<br/>- Booking Wizard & Dues"]
        D["👨‍⚕️ Doctor Workspace (/doctor)<br/>- Live Status Switcher<br/>- Patient Triaging Queue<br/>- Schedule & Leave Blocks<br/>- Allergy Warnings"]
        A["⚙️ Practice Admin (/admin)<br/>- BMDC Doctor Credentialing<br/>- Practice Metrics<br/>- Procedure & Medicine Masters"]
        L["🌐 Public Landing (/)<br/>- Motion Graphics Canvas<br/>- Live SSE Doctor Roster<br/>- Transparent BDT Pricing"]
    end

    subgraph Security["Security & Access Gateway"]
        Auth["RBAC Engine & Session Controller<br/>- JWT in HttpOnly Secure Cookies<br/>- Mobile OTP Rate Limiter<br/>- Strict Role Isolation (Patient / Doctor / Admin)"]
        Audit["HIPAA-Style Audit Logger<br/>- Tracks all clinical record reads & writes"]
    end

    subgraph Services["Core Application Layer (Modular Node.js / Express 5)"]
        AuthSvc["Auth & Profile Service (Family Accounts & Dental History)"]
        BookSvc["Transactional Booking Engine (Atomic Slot Lock, Serial Generator)"]
        RosterSvc["Roster & SSE Live Stream Engine"]
        SchedSvc["Schedule & Leave Exception Manager"]
        SmsSvc["Abstracted BD SMS Gateway (SSL Wireless / BulkSMSBD / Mock)"]
    end

    subgraph Database["Persistent Storage Layer"]
        DB[("Better-SQLite3 WAL Mode Engine<br/>20 Normalized Relational Tables<br/>Foreign Keys & Concurrency Constraints")]
        Files["Medical Document Store (X-Rays, Generated PDFs)"]
    end

    Clients --> Security
    Security --> Services
    Services --> DB
    Services --> Files
```

---

## 📊 20-Table Database Model

The database is built on a clean relational architecture operating in high-concurrency WAL mode (`better-sqlite3`), 100% compatible with PostgreSQL:

1. `users`: Core credentials, roles (`patient`, `doctor`, `admin`), phone, password hash, status.
2. `patients`: Detailed demographics, division/district/upazila, emergency contact, blood group, medical history JSON, surgical consent.
3. `family_members`: Dependents (children, spouse, parents) linked to primary patient account.
4. `doctors`: BMDC registration number, qualifications (BDS, FCPS), specialty, fee in BDT, live status.
5. `schedules`: Weekly practicing shifts (day of week, shift start/end, slot duration, break times).
6. `schedule_exceptions`: Date-specific leaves, holidays, and emergency blocks.
7. `appointments`: Atomic reservations with serial numbers and `UNIQUE(doctor_id, appointment_date, time_slot)` lock.
8. `visits`: Clinical records, chief complaint, examination notes, and diagnosis.
9. `dental_chart_entries`: FDI two-digit notation (11–48 permanent, 51–85 primary teeth) with tooth conditions and surfaces.
10. `procedures`: Admin-editable catalog with base prices in BDT, anesthesia requirements, and bilingual instructions.
11. `procedure_equipment`: Required equipment and materials checklist per procedure flagged by provider (clinic / patient / lab).
12. `treatment_plans`: Multi-sitting treatment roadmap and estimated total cost.
13. `treatment_sittings`: Individual sitting tracker with clinical notes and cost breakdown.
14. `prescriptions`: Tamper-evident, versioned clinical prescriptions with QR verification code.
15. `prescription_items`: Medicine list formatted in standard Bangladesh notation (`1+0+1`, `1+1+1`).
16. `medicines`: Pharmaceutical formulary with therapeutic classes and known allergy triggers.
17. `invoices`: Itemized financial invoices with subtotal, discounts, VAT, and due balance.
18. `payments`: Payment receipts tracking cash, bKash, Nagad, and Rocket transactions.
19. `files`: Encrypted medical attachments, IOPA/OPG X-rays, and visit PDFs.
20. `audit_logs`: Traceability log recording user actions, IP addresses, and timestamps.

---

## ⚡ Quick Start

### 1. Prerequisites
- **Node.js** v18+ (tested up to Node v24)
- **Git**

### 2. Clone & Install
```bash
git clone https://github.com/nahidzaman1996271-sketch/smilecare-dental.git
cd smilecare-dental/smilecare

npm install
```

### 3. Run Automated Tests
```bash
# Verify Auth & Role-Based Access Control:
node test/step2-auth-rbac.test.js

# Verify Booking Flow & Concurrency Double-Booking Lock:
node test/step3-booking-concurrency.test.js

# Verify FDI Dental Charting, Procedures & Safety Checks:
node test/step4-clinical-chart.test.js

# Verify Prescriptions, Allergies, QR Codes & Versioned Receipts:
node test/step5-prescription-receipt.test.js
```

### 4. Start Local Development Server
```bash
npm start
```
The server will initialize the database, seed default clinical data, and listen on **`http://localhost:3000`**.

---

## 🧪 Automated Testing & Verification

The repository includes comprehensive automated integration test suites:

- **`test/step2-auth-rbac.test.js`**:
  - Validates Bangladeshi mobile regex (`013–019` prefix, 11 digits).
  - Tests patient OTP dispatch, verification, and registration with clinical allergy recording.
  - Tests admin provisioning of doctor accounts with mandatory temporary password change enforcement.
  - Verifies cross-portal RBAC: Patient token blocked from doctor APIs (HTTP 403), doctor token blocked from admin APIs (HTTP 403), unauthenticated requests blocked (HTTP 401).

- **`test/step3-booking-concurrency.test.js`**:
  - Validates weekly shift slot generation (30 min duration) and break time exclusion (13:00–14:00 lunch/sterilization break has 0 slots).
  - Tests doctor leave exceptions blocking dates on the booking calendar.
  - Tests simultaneous race conditions: two patients concurrently requesting the same time slot -> exactly one succeeds, the other is cleanly rejected with zero double-booking.
  - Tests booking for family members and appointment cancellation releasing slots.

- **`test/step4-clinical-chart.test.js`**:
  - Validates FDI two-digit notation across all 4 permanent quadrants (11–48) and pediatric quadrants (51–85).
  - Tests clinical visit recording, Chief Complaint, medical history verification, and examination findings.
  - Tests multi-tooth condition tracking, surface involvement, and patient-wide consolidated dental chart compilation.
  - Tests multi-sitting treatment plans and diagnostic file/X-ray attachment metadata.

- **`test/step5-prescription-receipt.test.js`**:
  - Validates pharmaceutical formulary search across Bangladeshi brands and generics.
  - Tests drug-allergy & bleeding safety cross-check engine against patient medical history.
  - Tests strict enforcement of doctor clinical override guard before issuing prescriptions with active allergy conflicts.
  - Verifies compilation of the Unified 9-Section Visit Document.
  - Tests tamper-evident immutable versioning (`v1 -> v2`) and audit logging.
  - Tests zero-dependency SVG QR Code generation and public digital verification (`/api/prescriptions/verify/:code`).
  - Tests patient EHR retrieval of official prescriptions and payment receipts.

- **`test/step6-billing-payments.test.js`**:
  - Tests itemized invoice creation with multi-procedure lines, VAT and discounts.
  - Tests simulated bKash and Nagad MFS tokenized mobile checkout.
  - Tests multi-sitting treatment plan installment tracking and partial dues recalculation.
  - Tests counter payment collection desk (Cash voucher and POS Card swipe).
  - Tests DGHS-compliant official printable money receipt document builder (`REC-YYYY-XXXX`).
  - Tests strict overpayment prevention and financial RBAC guards.

- **`test/step7-analytics-audit.test.js`**:
  - Tests executive overview calculation (primary patients, dependents, active BMDC dentists, clinical visits, today's appointments, billed vs collected turnover).
  - Tests financial analytics with MFS gateway distribution (bKash, Nagad, Cash, Card totals, counts, percentages) and daily timelines.
  - Tests clinical operatory analytics (top procedures ranked by volume and revenue, doctor caseload and chair productivity).
  - Tests dental pathology distribution across FDI chart records and multi-sitting plan stats.
  - Tests filterable compliance audit trail logging with actor attribution and IP tracking.
  - Tests one-click DGHS practice report export (`DGHS-DNT-2024-8921`).

- **`test/step8-e2e-verification.test.js`**:
  - Master end-to-end integration test validating the complete patient, doctor, cashier, and admin clinical journey in a single automated lifecycle.
  - Verifies 10 core milestones: Health check -> Directory discovery -> Patient OTP registration -> Dependent family account -> Concurrency-safe booking -> Admin doctor onboarding & password change -> Clinical visit & FDI charting -> Digitally signed prescription with SVG QR -> Multi-channel billing (bKash + Counter Cash) -> Executive practice analytics.

---

## 📁 Repository Structure

```plaintext
smilecare-dental/
├── render.yaml                      # One-click Render.com cloud deployment config
├── README.md                        # Master documentation & architecture guide
└── smilecare/                       # Main application workspace
    ├── public/                      # Responsive client portals
    │   ├── index.html               # Public landing, motion graphics & auth gate
    │   ├── patient.html             # Patient portal, family accounts, booking & receipts
    │   ├── doctor.html              # Doctor clinical workspace, dental chart & Rx builder
    │   ├── admin.html               # Practice administration, analytics & cashier desk
    │   └── verify.html              # Public QR verification page for scanned receipts
    ├── src/
    │   ├── config/                  # Environment variables & JWT secrets
    │   ├── db/
    │   │   ├── connection.js        # SQLite WAL mode connection with FK enforcement
    │   │   ├── schema.sql           # Complete 20-table clinical database DDL
    │   │   ├── migrate.js           # Idempotent migration runner & base catalogs
    │   │   └── seedDemoData.js      # Rich realistic Bangladesh clinical demo dataset
    │   ├── middleware/
    │   │   ├── authMiddleware.js    # Strict RBAC guard & doctor password checker
    │   │   └── rateLimiter.js       # IP sliding-window rate limiter for OTP/login
    │   ├── routes/
    │   │   ├── authRoutes.js        # Mobile OTP, registration & credential auth
    │   │   ├── adminRoutes.js       # Doctor provisioning & clinic metrics
    │   │   ├── analyticsRoutes.js   # Practice analytics, financial reports & audit feed
    │   │   ├── patientRoutes.js     # Patient profile & family account management
    │   │   ├── doctorRoutes.js      # Doctor live status & consultation queue
    │   │   ├── rosterRoutes.js      # Public directory & Server-Sent Events (SSE)
    │   │   ├── bookingRoutes.js     # Slot inspection, booking & cancellations
    │   │   ├── scheduleRoutes.js    # Weekly shift templates & leave exceptions
    │   │   ├── clinicalRoutes.js    # FDI dental charting, visits & treatment plans
    │   │   ├── prescriptionRoutes.js# Formulary, Rx builder, versioning & QR verification
    │   │   └── paymentRoutes.js     # Invoicing, bKash/Nagad checkout & cashier counter
    │   ├── services/
    │   │   ├── authService.js       # Core authentication & role logic
    │   │   ├── bookingService.js    # Atomic booking & concurrency lock engine
    │   │   ├── clinicalService.js   # Dental chart engine & procedure catalog
    │   │   ├── prescriptionService.js# Drug allergy safety engine & visit document compiler
    │   │   ├── paymentGateway.js    # bKash/Nagad MFS engine, dues breakdown & receipts
    │   │   ├── analyticsService.js  # Executive KPIs, financial analytics & audit logs
    │   │   ├── smsGateway.js        # Abstracted BD SMS gateway & OTP store
    │   │   └── auditService.js      # Compliance & security audit logger
    │   └── utils/
    │       └── qrCodeGenerator.js   # Pure JS ISO/IEC 18004 QR Code SVG generator
    ├── test/
    │   ├── step2-auth-rbac.test.js  # Auth & RBAC integration tests
    │   ├── step3-booking-concurrency.test.js # Concurrency & booking tests
    │   ├── step4-clinical-chart.test.js      # FDI charting & clinical procedures
    │   ├── step5-prescription-receipt.test.js# Prescriptions, allergy checks & QR receipts
    │   ├── step6-billing-payments.test.js   # Invoicing, bKash/Nagad MFS & money receipts
    │   ├── step7-analytics-audit.test.js     # Practice analytics, turnover & audit trail
    │   └── step8-e2e-verification.test.js   # Master end-to-end verification
    ├── Dockerfile                   # Multi-stage production container build
    ├── package.json                 # Node.js dependencies & scripts
    └── server.js                    # Express 5 entrypoint & route orchestrator
```

---

## 📄 License & Medical Disclaimer

- **License:** Open-source under the [ISC License](smilecare/package.json).
- **Clinical Notice:** All clinical procedures, dental charts, drug dosages, and surgical consent terms must be reviewed and signed off by a licensed BMDC practitioner prior to clinical deployment in a healthcare facility.

---

<div align="center">
  <sub>Engineered by <a href="https://github.com/nahidzaman1996271-sketch">Nahid Zaman</a> for the Bangladesh Dental Healthcare Ecosystem.</sub>
</div>
