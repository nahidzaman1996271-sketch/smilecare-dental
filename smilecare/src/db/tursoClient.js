const { createClient } = require('@libsql/client');
const config = require('../config');
const db = require('./connection');

const TURSO_URL = process.env.NODE_ENV === 'test' ? null : (process.env.TURSO_DATABASE_URL || config.TURSO_DATABASE_URL);
const TURSO_TOKEN = process.env.NODE_ENV === 'test' ? null : (process.env.TURSO_AUTH_TOKEN || config.TURSO_AUTH_TOKEN);

let tursoClient = null;
if (TURSO_URL && TURSO_TOKEN) {
  try {
    tursoClient = createClient({
      url: TURSO_URL,
      authToken: TURSO_TOKEN
    });
    console.log('[Turso] Cloud client initialized for:', TURSO_URL.split('@')[0]);
  } catch (err) {
    console.error('[Turso Init Error]', err.message);
  }
}

// All application tables in dependency order
const TABLES = [
  'users',
  'patients',
  'family_members',
  'doctors',
  'schedules',
  'schedule_exceptions',
  'appointments',
  'procedures',
  'procedure_equipment',
  'visits',
  'dental_chart_entries',
  'treatment_plans',
  'treatment_sittings',
  'medicines',
  'prescriptions',
  'prescription_items',
  'invoices',
  'invoice_items',
  'payments',
  'payment_transactions',
  'files',
  'audit_logs'
];

/**
 * Initializes the remote Turso database schema if empty
 */
async function initTursoSchema() {
  if (!tursoClient) return false;
  try {
    const existing = await tursoClient.execute(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='users'"
    );
    if (existing.rows.length === 0) {
      console.log('[Turso] Initializing schema on remote cloud database...');
      const fs = require('fs');
      const path = require('path');
      const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
      
      const stmts = schemaSql
        .split(';')
        .map(s => s.trim())
        .filter(s => s.length > 0 && !s.startsWith('--'));

      for (const sql of stmts) {
        try {
          await tursoClient.execute(sql);
        } catch (e) {
          // ignore already existing or minor syntax variations
        }
      }

      // Add extra table schemas
      try {
        await tursoClient.execute(`
          CREATE TABLE IF NOT EXISTS invoice_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
            item_type TEXT NOT NULL,
            description TEXT NOT NULL,
            quantity INTEGER NOT NULL DEFAULT 1,
            unit_price_bdt REAL NOT NULL,
            total_price_bdt REAL NOT NULL
          );
        `);
        await tursoClient.execute(`
          CREATE TABLE IF NOT EXISTS payment_transactions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
            gateway TEXT NOT NULL,
            gateway_payment_id TEXT UNIQUE NOT NULL,
            amount_bdt REAL NOT NULL,
            currency TEXT NOT NULL DEFAULT 'BDT',
            status TEXT NOT NULL DEFAULT 'initiated',
            transaction_reference TEXT,
            customer_phone TEXT,
            merchant_invoice_number TEXT,
            created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
            completed_at TEXT,
            gateway_response_json TEXT
          );
        `);
      } catch (e) {}

      console.log('[Turso] Cloud schema initialized successfully.');
    }
    return true;
  } catch (err) {
    console.error('[Turso Schema Error]', err.message);
    return false;
  }
}

/**
 * Sync from Turso cloud to local SQLite database file
 * Used on container startup after a new deployment or wake-from-sleep
 */
async function pullFromTurso() {
  if (!tursoClient) return false;
  try {
    await initTursoSchema();
    
    // Check if cloud has patients data
    const cloudCheck = await tursoClient.execute("SELECT COUNT(*) as c FROM patients");
    const cloudPatients = Number(cloudCheck.rows[0]?.c || 0);

    if (cloudPatients === 0) {
      console.log('[Turso] Cloud database is fresh. Pushing initial seeded data to Turso...');
      await pushToTurso();
      return true;
    }

    console.log(`[Turso] Restoring persistent data from cloud (${cloudPatients} patients found)...`);
    
    db.pragma('foreign_keys = OFF');
    const importTx = db.transaction(() => {
      for (const table of TABLES) {
        try {
          // Clear local table to match cloud source of truth
          db.prepare(`DELETE FROM ${table}`).run();
        } catch (e) {}
      }
    });
    importTx();

    for (const table of TABLES) {
      try {
        const result = await tursoClient.execute(`SELECT * FROM ${table}`);
        if (!result.rows || result.rows.length === 0) continue;

        const cols = Object.keys(result.rows[0]);
        const placeholders = cols.map(() => '?').join(', ');
        const insertStmt = db.prepare(
          `INSERT OR REPLACE INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`
        );

        const insertMany = db.transaction((rows) => {
          for (const row of rows) {
            const vals = cols.map(c => row[c]);
            insertStmt.run(...vals);
          }
        });
        insertMany(result.rows);
      } catch (err) {
        // Table might not exist or be empty
      }
    }

    db.pragma('foreign_keys = ON');
    console.log('[Turso] All records successfully synced from cloud into local runtime.');
    return true;
  } catch (err) {
    console.error('[Turso Pull Error]', err.message);
    db.pragma('foreign_keys = ON');
    return false;
  }
}

/**
 * Sync local SQLite changes to Turso cloud
 * Used when modifications happen or on interval
 */
async function pushToTurso() {
  if (!tursoClient) return false;
  try {
    await initTursoSchema();
    console.log('[Turso] Synchronizing local records to cloud database...');

    for (const table of TABLES) {
      try {
        const localRows = db.prepare(`SELECT * FROM ${table}`).all();
        if (localRows.length === 0) continue;

        const cols = Object.keys(localRows[0]);
        const placeholders = cols.map(() => '?').join(', ');
        const sql = `INSERT OR REPLACE INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`;

        // Batch in chunks of 50 to avoid network limits
        const chunkSize = 50;
        for (let i = 0; i < localRows.length; i += chunkSize) {
          const chunk = localRows.slice(i, i + chunkSize);
          const batchStmts = chunk.map(row => ({
            sql,
            args: cols.map(c => row[c] === undefined ? null : row[c])
          }));
          await tursoClient.batch(batchStmts, 'write');
        }
      } catch (tableErr) {
        // Continue with other tables
      }
    }

    console.log('[Turso] Cloud database updated with all latest records.');
    return true;
  } catch (err) {
    console.error('[Turso Push Error]', err.message);
    return false;
  }
}

// Background auto-sync debounce
let syncDebounceTimer = null;
function triggerCloudSync() {
  if (!tursoClient) return;
  clearTimeout(syncDebounceTimer);
  syncDebounceTimer = setTimeout(() => {
    pushToTurso().catch(() => {});
  }, 2000); // Sync to cloud 2 seconds after latest write
}

module.exports = {
  tursoClient,
  initTursoSchema,
  pullFromTurso,
  pushToTurso,
  triggerCloudSync
};
