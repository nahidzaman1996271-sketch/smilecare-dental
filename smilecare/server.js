const express = require('express');
const cookieParser = require('cookie-parser');
const path = require('path');
const config = require('./src/config');
const { runMigrations } = require('./src/db/migrate');
const { pullFromTurso, pushToTurso, triggerCloudSync } = require('./src/db/tursoClient');

// Initialize database schema and base seed
try {
  runMigrations();
  console.log('[SmileCare] Database initialized and verified successfully.');
  
  // Auto-seed rich demonstration clinical records if fresh deployment
  const db = require('./src/db/connection');
  const patientCount = db.prepare('SELECT COUNT(*) AS c FROM patients').get().c;
  if (patientCount === 0) {
    const { seedDemoData } = require('./src/db/seedDemoData');
    seedDemoData();
    console.log('[SmileCare] Initial demonstration clinical records seeded.');
  }

  // Restore latest persistent records from Turso Cloud if available
  pullFromTurso().catch(e => console.warn('[Turso Sync Notice]', e.message));
} catch (err) {
  console.error('[SmileCare DB Error]', err);
  process.exit(1);
}

const app = express();
app.set('trust proxy', 1);

// Auto-sync write operations to Turso Cloud for permanent persistence across deployments
app.use((req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && req.path.startsWith('/api/')) {
    res.on('finish', () => {
      if (res.statusCode >= 200 && res.statusCode < 300) {
        const isCritical = req.path.includes('/auth/patient/register') || req.path.includes('/payments') || req.path.includes('/booking/appointments');
        triggerCloudSync(isCritical);
      }
    });
  }
  next();
});

// Standard HTTP middleware
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Static assets
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'data/uploads')));

// API Routes
const authRoutes = require('./src/routes/authRoutes');
const adminRoutes = require('./src/routes/adminRoutes');
const patientRoutes = require('./src/routes/patientRoutes');
const doctorRoutes = require('./src/routes/doctorRoutes');
const { router: rosterRoutes } = require('./src/routes/rosterRoutes');
const bookingRoutes = require('./src/routes/bookingRoutes');
const scheduleRoutes = require('./src/routes/scheduleRoutes');
const clinicalRoutes = require('./src/routes/clinicalRoutes');
const prescriptionRoutes = require('./src/routes/prescriptionRoutes');
const paymentRoutes = require('./src/routes/paymentRoutes');
const analyticsRoutes = require('./src/routes/analyticsRoutes');

app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/admin/analytics', analyticsRoutes);
app.use('/api/patient', patientRoutes);
app.use('/api/doctor', doctorRoutes);
app.use('/api/doctor', scheduleRoutes);
app.use('/api/roster', rosterRoutes);
app.use('/api/booking', bookingRoutes);
app.use('/api/clinical', clinicalRoutes);
app.use('/api/prescriptions', prescriptionRoutes);
app.use('/api/payments', paymentRoutes);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'healthy',
    platform: 'SmileCare Dental BD',
    time: new Date().toISOString()
  });
});

// Portal HTML routing
app.get(/^\/patient/, (req, res) => {
  res.sendFile(path.join(__dirname, 'public/patient.html'));
});

app.get(/^\/doctor/, (req, res) => {
  res.sendFile(path.join(__dirname, 'public/doctor.html'));
});

app.get(/^\/admin/, (req, res) => {
  res.sendFile(path.join(__dirname, 'public/admin.html'));
});

app.get(/^\/verify/, (req, res) => {
  res.sendFile(path.join(__dirname, 'public/verify.html'));
});

app.get(/^\/(?!api).*/, (req, res) => {
  res.sendFile(path.join(__dirname, 'public/index.html'));
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('[Unhandled Server Error]', err);
  res.status(500).json({
    success: false,
    error: 'An unexpected internal error occurred. Please try again.'
  });
});

// Start server
if (require.main === module) {
  const server = app.listen(config.PORT, () => {
    console.log(`\n============================================================`);
    console.log(`🦷 SmileCare Dental (Bangladesh) Server Running`);
    console.log(`🌐 Public Landing & Login:   http://localhost:${config.PORT}/`);
    console.log(`📱 Patient Portal:           http://localhost:${config.PORT}/patient`);
    console.log(`👨‍⚕️ Doctor Portal:            http://localhost:${config.PORT}/doctor`);
    console.log(`⚙️ Practice Admin:           http://localhost:${config.PORT}/admin`);
    console.log(`============================================================\n`);
  });

  // Periodic safety sync every 5 minutes
  setInterval(() => {
    pushToTurso().catch(e => console.warn('[Turso Periodic Sync Notice]', e.message));
  }, 5 * 60 * 1000);

  // Graceful shutdown: guarantee full push to Turso before container terminates
  const gracefulShutdown = async (signal) => {
    console.log(`[Server] Received ${signal}. Performing final Turso Cloud sync...`);
    try {
      await pushToTurso();
      console.log('[Server] Final sync complete. Shutting down cleanly.');
    } catch (e) {
      console.error('[Server] Final sync error:', e.message);
    }
    server.close(() => process.exit(0));
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
}

module.exports = app;
