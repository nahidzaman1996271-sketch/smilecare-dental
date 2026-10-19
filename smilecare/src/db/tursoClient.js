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
const BASE_TABLES = [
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
  'medicines',
  'prescriptions',
  'prescription_items',
  'files',
  'audit_logs'
];

/**
 * Initializes the remote Turso database schema and applies missing column migrations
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
    }

    // Ensure all backward-compatible migration columns exist in Turso
    try {
      await tursoClient.execute('ALTER TABLE visits ADD COLUMN procedure_id INTEGER REFERENCES procedures(id)');
    } catch (e) {}
    try {
      await tursoClient.execute('ALTER TABLE treatment_sittings ADD COLUMN invoice_id INTEGER REFERENCES invoices(id)');
    } catch (e) {}
    try {
      await tursoClient.execute('ALTER TABLE invoices ADD COLUMN treatment_sitting_id INTEGER REFERENCES treatment_sittings(id)');
    } catch (e) {}

    // Ensure billing tables exist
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
    
    const ALL_TABLES = [
      ...BASE_TABLES,
      'treatment_sittings',
      'invoices',
      'invoice_items',
      'payments',
      'payment_transactions'
    ];

    db.pragma('foreign_keys = OFF');
    const importTx = db.transaction(() => {
      for (const table of ALL_TABLES) {
        try {
          db.prepare(`DELETE FROM ${table}`).run();
        } catch (e) {}
      }
    });
    importTx();

    for (const table of ALL_TABLES) {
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
 * Helper to build UPSERT statement preserving foreign keys
 */
function buildUpsertSql(table, cols) {
  const placeholders = cols.map(() => '?').join(', ');

  if (table === 'appointments') {
    const updateClauses = cols
      .filter(c => c !== 'doctor_id' && c !== 'appointment_date' && c !== 'time_slot')
      .map(c => `${c} = excluded.${c}`)
      .join(', ');
    return `INSERT INTO appointments (${cols.join(', ')}) VALUES (${placeholders}) ON CONFLICT(doctor_id, appointment_date, time_slot) DO UPDATE SET ${updateClauses || 'id = excluded.id'}`;
  }

  const pk = table === 'patients' ? 'user_id' : 'id';
  const updateClauses = cols
    .filter(c => c !== pk)
    .map(c => `${c} = excluded.${c}`)
    .join(', ');

  return `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${placeholders}) ON CONFLICT(${pk}) DO UPDATE SET ${updateClauses || `${pk} = excluded.${pk}`}`;
}

/**
 * Sync local SQLite changes to Turso cloud using UPSERT to prevent foreign key errors
 */
async function pushToTurso() {
  if (!tursoClient) return false;
  try {
    await initTursoSchema();

    // 1. Push base tables with UPSERT
    for (const table of BASE_TABLES) {
      try {
        const localRows = db.prepare(`SELECT * FROM ${table}`).all();
        if (localRows.length === 0) continue;

        const cols = Object.keys(localRows[0]);
        const sql = buildUpsertSql(table, cols);

        // Batch in chunks of 50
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
        console.warn(`[Turso Push Warning] Table ${table}:`, tableErr.message);
      }
    }

    // 2. Resolve circular FK between treatment_sittings and invoices
    try {
      const sittings = db.prepare('SELECT * FROM treatment_sittings').all();
      if (sittings.length > 0) {
        const sCols = Object.keys(sittings[0]);
        const sSql = buildUpsertSql('treatment_sittings', sCols);
        
        // Pass 1: Insert sittings with null invoice_id
        for (let i = 0; i < sittings.length; i += 50) {
          const chunk = sittings.slice(i, i + 50);
          const batchStmts = chunk.map(s => ({
            sql: sSql,
            args: sCols.map(c => c === 'invoice_id' ? null : (s[c] === undefined ? null : s[c]))
          }));
          await tursoClient.batch(batchStmts, 'write');
        }
      }

      const invoices = db.prepare('SELECT * FROM invoices').all();
      if (invoices.length > 0) {
        const iCols = Object.keys(invoices[0]);
        const iSql = buildUpsertSql('invoices', iCols);

        for (let i = 0; i < invoices.length; i += 50) {
          const chunk = invoices.slice(i, i + 50);
          const batchStmts = chunk.map(inv => ({
            sql: iSql,
            args: iCols.map(c => inv[c] === undefined ? null : inv[c])
          }));
          await tursoClient.batch(batchStmts, 'write');
        }
      }

      // Pass 2: Re-link sittings invoice_id
      if (sittings.length > 0) {
        const linkedSittings = sittings.filter(s => s.invoice_id);
        for (const s of linkedSittings) {
          await tursoClient.execute({
            sql: 'UPDATE treatment_sittings SET invoice_id = ? WHERE id = ?',
            args: [s.invoice_id, s.id]
          });
        }
      }

      // 3. Dependent financial tables
      for (const table of ['invoice_items', 'payments', 'payment_transactions']) {
        const localRows = db.prepare(`SELECT * FROM ${table}`).all();
        if (localRows.length === 0) continue;

        const cols = Object.keys(localRows[0]);
        const sql = buildUpsertSql(table, cols);

        for (let i = 0; i < localRows.length; i += 50) {
          const chunk = localRows.slice(i, i + 50);
          const batchStmts = chunk.map(row => ({
            sql,
            args: cols.map(c => row[c] === undefined ? null : row[c])
          }));
          await tursoClient.batch(batchStmts, 'write');
        }
      }
    } catch (finErr) {
      console.warn('[Turso Push Warning] Financial tables:', finErr.message);
    }

    return true;
  } catch (err) {
    console.error('[Turso Push Error]', err.message);
    return false;
  }
}

// Background auto-sync with debouncing
let syncDebounceTimer = null;
let isSyncing = false;

function triggerCloudSync(immediate = false) {
  if (!tursoClient) return;
  clearTimeout(syncDebounceTimer);

  const delay = immediate ? 0 : 500;
  syncDebounceTimer = setTimeout(async () => {
    if (isSyncing) return;
    isSyncing = true;
    try {
      await pushToTurso();
      console.log('[Turso] Cloud database synced successfully.');
    } catch (err) {
      console.warn('[Turso Sync Notice]', err.message);
    } finally {
      isSyncing = false;
    }
  }, delay);
}

module.exports = {
  tursoClient,
  initTursoSchema,
  pullFromTurso,
  pushToTurso,
  triggerCloudSync
};
