# 🦷 SmileCare Dental — Clinic Management & Appointment System

<div align="center">

![SmileCare Dental Banner](https://img.shields.io/badge/SmileCare-Dental%20Clinic%20Platform-00BCD4?style=for-the-badge&logo=medscape&logoColor=white)

[![Node.js](https://img.shields.io/badge/Node.js-18%2B%20%7C%2022-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![Express](https://img.shields.io/badge/Framework-Express%205-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com)
[![SQLite](https://img.shields.io/badge/Database-Better--SQLite3%20WAL-003B57?style=for-the-badge&logo=sqlite&logoColor=white)](https://sqlite.org)
[![Security](https://img.shields.io/badge/Auth-JWT%20HttpOnly%20%2B%20Bcrypt-E91E63?style=for-the-badge)]()
[![Docker](https://img.shields.io/badge/Container-Docker%20Ready-2496ED?style=for-the-badge&logo=docker&logoColor=white)](smilecare/Dockerfile)

<br/>

**A complete clinic operating system and patient appointment portal with role-based access control for Admins, Doctors, and Patients.**  
*Features automated serial queue assignment, public guest booking, doctor schedule management, and instant SQLite WAL-mode persistence.*

[✨ Portals & Roles](#-portals--role-based-features) • [🏛️ Architecture](#️-system-architecture) • [🔌 API Reference](#-api-endpoints) • [⚡ Quick Start](#-quick-start) • [🐳 Docker & Cloud](#-docker--production-deployment)

---

</div>

## 📖 Overview

**SmileCare Dental** is a full-featured clinical management and scheduling platform engineered to digitize dental clinic workflows. It unifies public patient self-service appointments, doctor consultation rosters, and administrative practice analytics into a fast, lightweight Node.js service.

---

## ✨ Portals & Role-Based Features

### 1. 🏥 Patient Portal & Public Guest Booking
- **Instant Guest Booking:** New patients can request an appointment with their symptoms, preferred date, and doctor without prior registration.
- **Self-Service Patient Accounts:** Registered patients can view upcoming appointments, track serial numbers in real time, and cancel reservations if needed.
- **Appointment History:** Comprehensive log of previous diagnoses and visit timestamps.

### 2. 👨‍⚕️ Doctor Portal
- **Consultation Roster:** Real-time schedule of assigned patients categorized by date and status (`Requested`, `Confirmed`, `Completed`, `Declined`).
- **Availability Management:** Set weekly working days (e.g., *Sat–Thu*) and consultation hours (e.g., *10:00 – 18:00*).
- **Patient Notes & Serial Numbers:** Review patient complaints, add internal clinical notes, and manage sequence queues.

### 3. 👔 Practice Administrator Portal
- **Clinic Metrics Dashboard:** Real-time counts of active patients, registered doctors, pending requests, and confirmed visits for today.
- **Doctor Onboarding:** Create and provision doctor accounts with specialties and practice hours.
- **Roster & Schedule Oversight:** Reassign appointments across doctors, adjust appointment time slots, and toggle user active states.

---

## 🏛️ System Architecture

```mermaid
flowchart TD
    subgraph Client["Client Web Interfaces (Vanilla JS / CSS)"]
        A[Public Landing & Guest Appointment Modal]
        B[Patient Portal & Booking History]
        C[Doctor Schedule & Clinical Queue]
        D[Admin Control Center & Analytics Dashboard]
    end

    subgraph Security["Security & Middleware"]
        E[IP Rate Limiter: 15 req / 15 min]
        F[JWT Cookie Parser: HttpOnly & SameSite Lax]
        G[Role Guard: need 'patient', 'doctor', 'admin']
    end

    subgraph Server["Express 5 REST API"]
        H["/api/public-request & /api/appts"]
        I["/api/login, /api/register & /api/me"]
        J["/api/doctors & /api/users"]
        K["/api/stats (Live Queue Counter)"]
    end

    subgraph Database["Persistent Storage Layer"]
        L[Better-SQLite3 Database Engine]
        M[(dental.db in WAL Mode)]
        L --> M
    end

    Client --> Security
    Security --> Server
    Server --> L
```

---

## 🔒 Security & Performance Highlights

- **JWT in `HttpOnly` Cookies:** Auth tokens cannot be stolen via Client-Side XSS.
- **Bcrypt Password Hashing:** Salted rounds protect doctor, admin, and patient credentials.
- **IP Rate Limiting:** Brute-force and spam request mitigation on registration and public booking endpoints.
- **High-Concurrency SQLite WAL:** Uses Write-Ahead Logging (`PRAGMA journal_mode=WAL`) and foreign key constraints for fast concurrent reads and ACID writes.
- **Serial Queue Engine:** Concurrency-safe automatic incrementing of daily doctor queue numbers (`serial`).

---

## 🔌 API Endpoints Summary

| Method | Endpoint | Access | Description |
|:---:|:---|:---:|:---|
| `POST` | `/api/public-request` | Public | Submit guest appointment request |
| `POST` | `/api/register` | Public | Register new patient account |
| `POST` | `/api/login` | Public | Authenticate and issue secure JWT cookie |
| `POST` | `/api/logout` | Authenticated | Invalidate session cookie |
| `GET` | `/api/doctors` | Public | List active doctors, specialties & practice hours |
| `GET` | `/api/appts` | Patient / Doctor / Admin | Filtered appointments based on user role |
| `POST` | `/api/appts` | Patient | Request new appointment |
| `PATCH` | `/api/appts/:id` | Doctor / Admin | Confirm, assign doctor/time, update status |
| `POST` | `/api/appts/:id/cancel` | Patient | Cancel pending/confirmed booking |
| `PATCH` | `/api/me/availability` | Doctor | Update available days and hours |
| `GET` | `/api/stats` | Admin | Real-time overview of clinic statistics |
| `GET` | `/api/users` | Admin | List all registered doctors and patients |
| `POST` | `/api/doctors` | Admin | Provision doctor profile |

---

## 📁 Repository Structure

```plaintext
smilecare-dental/
├── smilecare/
│   ├── public/              # Frontend static web application (HTML, CSS, JS)
│   ├── data/                # SQLite persistent database directory
│   ├── server.js            # Express API server, SQLite schema, JWT middleware
│   ├── package.json         # Node.js dependencies
│   ├── Dockerfile           # Multi-stage production container build
│   └── README.md            # Service execution notes
├── .gitattributes           # Line ending & git configurations
└── README.md                # Main repository documentation & guide
```

---

## ⚡ Quick Start

### 1. Clone & Install
```bash
git clone https://github.com/nahidzaman1996271-sketch/smilecare-dental.git
cd smilecare-dental/smilecare

npm install
```

### 2. Configure Environment (Optional)
Create a `.env` file or export environment variables:
```bash
# Windows PowerShell:
$env:PORT = "3000"
$env:ADMIN_EMAIL = "admin@clinic.local"
$env:ADMIN_PASSWORD = "ChangeMe123!"
$env:JWT_SECRET = "super-secret-random-key"

# Linux / macOS:
export PORT=3000
export ADMIN_EMAIL="admin@clinic.local"
export ADMIN_PASSWORD="ChangeMe123!"
export JWT_SECRET="super-secret-random-key"
```

### 3. Launch Development Server
```bash
npm start
```
Open **`http://localhost:3000`** in your browser.

On initial launch, the system automatically initializes `dental.db` and provisions the administrator account with your configured credentials.

---

## 🐳 Docker & Production Deployment

A production-ready `Dockerfile` is included. To run with Docker and a persistent volume for the SQLite database:

```bash
cd smilecare

# Build Docker image
docker build -t smilecare-app .

# Run with persistent data volume
docker run -d -p 3000:3000 -v smilecare_data:/app/data --name smilecare-container smilecare-app
```

Can be deployed instantly on **Render**, **Railway**, or **Fly.io** with persistent disk mounts attached to `/app/data`.

---

## 📄 License

This project is open-source under the [ISC License](smilecare/package.json).

---

<div align="center">
  <sub>Developed by <a href="https://github.com/nahidzaman1996271-sketch">Nahid Zaman</a></sub>
</div>
