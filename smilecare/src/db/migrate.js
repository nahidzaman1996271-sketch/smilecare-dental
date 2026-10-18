const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const db = require('./connection');
const config = require('../config');

function runMigrations() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');

  // Execute DDL in a transaction
  db.transaction(() => {
    db.exec(schemaSql);
  })();

  // Idempotent column additions for backward compatibility
  try {
    db.exec('ALTER TABLE visits ADD COLUMN procedure_id INTEGER REFERENCES procedures(id)');
  } catch (e) {}
  try {
    db.exec('ALTER TABLE treatment_sittings ADD COLUMN invoice_id INTEGER REFERENCES invoices(id)');
  } catch (e) {}
  try {
    db.exec('ALTER TABLE invoices ADD COLUMN treatment_sitting_id INTEGER REFERENCES treatment_sittings(id)');
  } catch (e) {}

  // Step 6: Billing & Payment Gateway Tables
  db.exec(`
    CREATE TABLE IF NOT EXISTS invoice_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
      item_type TEXT NOT NULL CHECK(item_type IN ('consultation', 'procedure', 'medicine', 'xray', 'material', 'sitting', 'other')),
      description TEXT NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 1,
      unit_price_bdt REAL NOT NULL,
      total_price_bdt REAL NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice ON invoice_items(invoice_id);

    CREATE TABLE IF NOT EXISTS payment_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
      gateway TEXT NOT NULL CHECK(gateway IN ('bkash', 'nagad', 'rocket', 'card', 'cash')),
      gateway_payment_id TEXT UNIQUE NOT NULL,
      amount_bdt REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'BDT',
      status TEXT NOT NULL DEFAULT 'initiated' CHECK(status IN ('initiated', 'pending_otp', 'completed', 'failed', 'cancelled', 'refunded')),
      transaction_reference TEXT,
      customer_phone TEXT,
      merchant_invoice_number TEXT,
      created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
      completed_at TEXT,
      gateway_response_json TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_pay_tx_invoice ON payment_transactions(invoice_id);
    CREATE INDEX IF NOT EXISTS idx_pay_tx_gateway_id ON payment_transactions(gateway_payment_id);
  `);

  // Seed default admin if none exists
  const existingAdmin = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();
  if (!existingAdmin) {
    const adminHash = bcrypt.hashSync(config.ADMIN_DEFAULTS.password, 10);
    const result = db.prepare(`
      INSERT INTO users (role, phone, email, password_hash, is_active, must_change_password)
      VALUES ('admin', ?, ?, ?, 1, 0)
    `).run(config.ADMIN_DEFAULTS.phone, config.ADMIN_DEFAULTS.email, adminHash);

    console.log(`[DB] Default admin initialized: Phone: ${config.ADMIN_DEFAULTS.phone}, Email: ${config.ADMIN_DEFAULTS.email}`);
  }

  // Seed essential procedures and ensure all standard BD dental offerings exist
  const procCount = db.prepare('SELECT COUNT(*) AS c FROM procedures').get().c;
  if (true) {
    const seedProcedures = [
      {
        code: 'DNT-RCT-01',
        name: 'Root Canal Treatment (RCT)',
        category: 'Endodontics',
        description: 'Complete multi-step therapy for pulp infection with obturation.',
        default_duration_mins: 45,
        default_sittings: 3,
        base_price_bdt: 4500.00,
        anesthesia_required: 1,
        pre_op_instructions_en: 'Eat a normal meal before visit. Take regular blood pressure medicines if prescribed. Bring previous IOPA X-rays.',
        pre_op_instructions_bn: 'অ্যাপয়েন্টমেন্টের আগে স্বাভাবিক খাবার গ্রহণ করুন। নিয়মিত রক্তচাপের ওষুধ চালিয়ে যান। আগের এক্স-রে সঙ্গে রাখুন।',
        post_op_instructions_en: 'Do not chew hard foods on treated tooth until crown is placed. Mild soreness is normal for 24-48 hours.',
        post_op_instructions_bn: 'স্থায়ী ক্যাপ/ক্রাউন না বসানো পর্যন্ত শক্ত খাবার চিবাবেন না। ১-২ দিন হালকা অস্বস্তি স্বাভাবিক।'
      },
      {
        code: 'DNT-EXT-01',
        name: 'Tooth Extraction (Simple/Surgical)',
        category: 'Surgery',
        description: 'Safe extraction of decayed, broken, or impacted tooth with local anesthesia.',
        default_duration_mins: 30,
        default_sittings: 1,
        base_price_bdt: 1200.00,
        anesthesia_required: 1,
        pre_op_instructions_en: 'Eat light meal 1 hour prior. Inform doctor if on aspirin/blood thinners.',
        pre_op_instructions_bn: '১ ঘণ্টা আগে হালকা খাবার খান। এসপিরিন বা রক্ত পাতলাকারী ওষুধ খেলে চিকিৎসককে জানান।',
        post_op_instructions_en: 'Keep gauze pressed firmly for 1 hour. Do not spit, rinse, or drink hot fluids for 24 hours. Eat cold, soft diet.',
        post_op_instructions_bn: '১ ঘণ্টা তুলা/গজ শক্তভাবে চেপে রাখুন। ২৪ ঘণ্টা কুলি করবেন না, থুতু ফেলবেন না। ঠান্ডা নরম খাবার খান।'
      },
      {
        code: 'DNT-SCL-01',
        name: 'Scaling & Polishing (Full Mouth)',
        category: 'General',
        description: 'Ultrasonic removal of tartar, calculus, and plaque with fluoride polishing.',
        default_duration_mins: 30,
        default_sittings: 1,
        base_price_bdt: 1500.00,
        anesthesia_required: 0,
        pre_op_instructions_en: 'No special preparation needed. Brush teeth prior to visit.',
        pre_op_instructions_bn: 'বিশেষ প্রস্তুতির প্রয়োজন নেই। আসার আগে মুখ পরিষ্কার করুন।',
        post_op_instructions_en: 'Avoid highly staining drinks (tea, coffee) for 24 hours. Mild cold sensitivity may last 1-2 days.',
        post_op_instructions_bn: '২৪ ঘণ্টা চা, কফি বা রঙিন পানীয় পরিহার করুন। সাময়িক শিরশির ভাব স্বাভাবিক।'
      },
      {
        code: 'DNT-CMP-01',
        name: 'Composite Light-Cure Filling',
        category: 'General',
        description: 'Tooth-colored aesthetic restoration for caries or fractured tooth structure.',
        default_duration_mins: 30,
        default_sittings: 1,
        base_price_bdt: 1200.00,
        anesthesia_required: 0,
        pre_op_instructions_en: 'Brush prior to procedure.',
        pre_op_instructions_bn: 'চিকিৎসার পূর্বে দাঁত ব্রাশ করে নিন।',
        post_op_instructions_en: 'Filling is immediately set by light. Avoid chewing ice or extremely hard nuts on restored edge.',
        post_op_instructions_bn: 'ফিলিং সাথে সাথে শক্ত হয়। খুব শক্ত বাদাম বা বরফ কামড়াবেন না।'
      },
      {
        code: 'DNT-CRW-01',
        name: 'Dental Crown / Bridge (PFM / Zirconia)',
        category: 'Prosthodontics',
        description: 'High-strength anatomical prosthetic crown to protect post-RCT or structurally weak tooth.',
        default_duration_mins: 40,
        default_sittings: 2,
        base_price_bdt: 6000.00,
        anesthesia_required: 1,
        pre_op_instructions_en: 'Bring previous RCT completion slip.',
        pre_op_instructions_bn: 'আগের আরসিটি সমাপ্তির প্রেসক্রিপশন সঙ্গে রাখুন।',
        post_op_instructions_en: 'Do not eat sticky candy or chew hard bones with temporary crown.',
        post_op_instructions_bn: 'অস্থায়ী ক্যাপ থাকাকালীন আঠালো খাবার বা শক্ত হাড় চিবাবেন না।'
      },
      {
        code: 'DNT-IMP-01',
        name: 'Dental Implant (Titanium Fixture)',
        category: 'Surgery',
        description: 'Permanent surgical placement of titanium root fixture into jawbone.',
        default_duration_mins: 60,
        default_sittings: 3,
        base_price_bdt: 45000.00,
        anesthesia_required: 1,
        pre_op_instructions_en: 'Mandatory CBCT / OPG scan review. Take prophylactic antibiotic cover as prescribed. Bring attendant.',
        pre_op_instructions_bn: 'সিবিসিটি বা ওপিজি এক্স-রে নিশ্চিত করুন। পূর্বনির্ধারিত অ্যান্টিবায়োটিক শুরু করুন এবং সাথে একজন অভিভাবক আনুন।',
        post_op_instructions_en: 'Apply ice pack intermittently for 24h. Take prescribed pain relievers. Strict soft food diet.',
        post_op_instructions_bn: '২৪ ঘণ্টা বরফের সেক দিন। নির্ধারিত ওষুধ সেবন করুন এবং তরল/নরম খাবার খান।'
      },
      {
        code: 'DNT-ORT-01',
        name: 'Orthodontic Braces Alignment',
        category: 'Orthodontics',
        description: 'Fixed orthodontic appliance for alignment of maloccluded teeth and bite correction.',
        default_duration_mins: 60,
        default_sittings: 12,
        base_price_bdt: 55000.00,
        anesthesia_required: 0,
        pre_op_instructions_en: 'Full mouth scaling recommended prior to bracket bonding. Brush thoroughly.',
        pre_op_instructions_bn: 'ব্র্যাকেট বসানোর আগে স্কেলিং করিয়ে নিন। ভালোভাবে ব্রাশ করে আসুন।',
        post_op_instructions_en: 'Avoid hard, sticky foods (caramel, nuts, bones). Use orthodontic toothbrush.',
        post_op_instructions_bn: 'শক্ত ও আঠালো খাবার পরিহার করুন। অর্থোডন্টিক স্পেশাল ব্রাশ ব্যবহার করুন।'
      },
      {
        code: 'DNT-WHT-01',
        name: 'In-Office Laser Teeth Whitening',
        category: 'Cosmetic',
        description: 'Professional chairside bleaching with gingival dam and blue light activation.',
        default_duration_mins: 45,
        default_sittings: 1,
        base_price_bdt: 8000.00,
        anesthesia_required: 0,
        pre_op_instructions_en: 'Scaling should be completed within past 1 month. Avoid smoking 24h prior.',
        pre_op_instructions_bn: '১ মাসের মধ্যে স্কেলিং করা আবশ্যক। ২৪ ঘণ্টা ধূমপান করবেন না।',
        post_op_instructions_en: 'White diet for 48 hours: avoid tea, coffee, turmeric, and dark juices.',
        post_op_instructions_bn: '৪৮ ঘণ্টা সাদা খাবার খান: চা, কফি, হলুদ ও রঙিন পানীয় একদম বন্ধ।'
      },
      {
        code: 'DNT-PED-01',
        name: 'Pediatric Pulpotomy & Stainless Steel Crown',
        category: 'Pediatric',
        description: 'Pulp therapy for deep caries in deciduous primary teeth followed by preformed crown.',
        default_duration_mins: 35,
        default_sittings: 1,
        base_price_bdt: 2500.00,
        anesthesia_required: 1,
        pre_op_instructions_en: 'Accompanying parent required. Give child light meal 1 hour before.',
        pre_op_instructions_bn: 'অভিভাবকের উপস্থিতি আবশ্যক। ১ ঘণ্টা আগে শিশুকে হালকা খাবার দিন।',
        post_op_instructions_en: 'Watch child to ensure they do not chew or pinch numb lip/cheek.',
        post_op_instructions_bn: 'লক্ষ রাখুন শিশু যেন অসাড় ঠোঁট বা গালে কামড় না দেয়।'
      },
      {
        code: 'DNT-DNT-01',
        name: 'Complete / Partial Removable Denture',
        category: 'Prosthodontics',
        description: 'Custom anatomical acrylic removable prosthesis for missing teeth replacement.',
        default_duration_mins: 40,
        default_sittings: 4,
        base_price_bdt: 12000.00,
        anesthesia_required: 0,
        pre_op_instructions_en: 'Bring previous dentures if any. Clean gums before visit.',
        pre_op_instructions_bn: 'আগের নকল দাঁত থাকলে সঙ্গে আনুন। মুখ পরিষ্কার করে আসুন।',
        post_op_instructions_en: 'Remove dentures at night and submerge in water. Clean with soft brush.',
        post_op_instructions_bn: 'রাতে ঘুমানোর সময় খুলে পরিষ্কার পানিতে ভিজিয়ে রাখুন।'
      },
      {
        code: 'DNT-PER-01',
        name: 'Periodontal Flap Surgery & Curettage',
        category: 'Periodontics',
        description: 'Deep surgical debridement of infected root surfaces and alveolar bone recontouring.',
        default_duration_mins: 50,
        default_sittings: 2,
        base_price_bdt: 7500.00,
        anesthesia_required: 1,
        pre_op_instructions_en: 'Take prophylactic antibiotic if prescribed. Inform doctor of bleeding issues.',
        pre_op_instructions_bn: 'পূর্বনির্ধারিত অ্যান্টিবায়োটিক সেবন করুন। রক্তক্ষরণের সমস্যা থাকলে জানান।',
        post_op_instructions_en: 'Do not brush surgical site directly. Rinse gently with chlorhexidine mouthwash.',
        post_op_instructions_bn: 'অস্ত্রোপচারের স্থানে সরাসরি ব্রাশ করবেন না। ক্লোরহেক্সিডিন মাউথওয়াশ দিয়ে আলতো কুলকুচি করুন।'
      }
    ];

    const insertProc = db.prepare(`
      INSERT OR IGNORE INTO procedures (code, name, category, description, default_duration_mins, default_sittings, base_price_bdt, anesthesia_required, pre_op_instructions_en, pre_op_instructions_bn, post_op_instructions_en, post_op_instructions_bn)
      VALUES (@code, @name, @category, @description, @default_duration_mins, @default_sittings, @base_price_bdt, @anesthesia_required, @pre_op_instructions_en, @pre_op_instructions_bn, @post_op_instructions_en, @post_op_instructions_bn)
    `);

    const getProcByCode = db.prepare('SELECT id FROM procedures WHERE code = ?');

    const insertEquipment = db.prepare(`
      INSERT INTO procedure_equipment (procedure_id, item_name, quantity, provided_by, estimated_cost_bdt, instructions)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const equipCount = db.prepare('SELECT COUNT(*) AS c FROM procedure_equipment WHERE procedure_id = ?');

    db.transaction(() => {
      for (const p of seedProcedures) {
        insertProc.run(p);
        const row = getProcByCode.get(p.code);
        if (!row) continue;
        const procId = row.id;

        // Only insert equipment if none exists yet for this procedure
        if (equipCount.get(procId).c === 0) {
          if (p.code === 'DNT-RCT-01') {
            insertEquipment.run(procId, 'Local Anesthetic (Lignocaine 2% + Adrenaline)', '1 carpule', 'clinic', 100, 'Sterile dental syringe');
            insertEquipment.run(procId, 'Rubber Dam Kit & Clamps', '1 sheet', 'clinic', 150, 'Isolate tooth from saliva');
            insertEquipment.run(procId, 'Endodontic Rotary Files (NiTi)', '1 set', 'clinic', 400, 'Biomechanical canal preparation');
            insertEquipment.run(procId, 'Sodium Hypochlorite 3% Irrigant', '10 ml', 'clinic', 50, 'Canal disinfection');
            insertEquipment.run(procId, 'Gutta-Percha Points & Bioceramic Sealer', '1 pack', 'clinic', 250, 'Canal obturation');
            insertEquipment.run(procId, 'Digital RVG / IOPA X-ray', '2 exposures', 'clinic', 300, 'Working length & master cone check');
          } else if (p.code === 'DNT-EXT-01') {
            insertEquipment.run(procId, 'Local Anesthetic (2% Lignocaine)', '1-2 carpules', 'clinic', 120, 'Local block/infiltration');
            insertEquipment.run(procId, 'Dental Extraction Forceps & Straight Elevator', '1 set', 'clinic', 0, 'Autoclaved sterile surgical pack');
            insertEquipment.run(procId, 'Sterile Hemostatic Gauze', '2 packs', 'clinic', 30, 'Hemostasis and pressure packing');
            insertEquipment.run(procId, 'Silk / Vicryl 3-0 Suture Kit (if surgical)', '1 packet', 'patient_must_buy', 250, 'For surgical extraction closure');
          } else if (p.code === 'DNT-SCL-01') {
            insertEquipment.run(procId, 'Ultrasonic Scaler Tips & Sleeves', '1 set', 'clinic', 0, 'Sterilized tip');
            insertEquipment.run(procId, 'Prophy Cup & Fluoride Polishing Paste', '1 unit', 'clinic', 80, 'Enamel polishing');
          } else if (p.code === 'DNT-CMP-01') {
            insertEquipment.run(procId, 'Universal Etch & Dentin Bonding Agent', '0.2 ml', 'clinic', 100, 'Micro-mechanical adhesion');
            insertEquipment.run(procId, 'Nano-Hybrid Composite Syringe', '1 shade unit', 'clinic', 200, 'A2/A3 shade matching');
            insertEquipment.run(procId, 'LED Curing Light & Mylar Strips', '1 unit', 'clinic', 0, 'Polymerization');
          } else if (p.code === 'DNT-CRW-01') {
            insertEquipment.run(procId, 'Diamond Crown Preparation Burs', '1 set', 'clinic', 0, 'High speed handpiece chamfer preparation');
            insertEquipment.run(procId, 'Polyvinyl Siloxane (PVS) Impression Putty & Light Body', '1 tray set', 'clinic', 450, 'Precision margin impression');
            insertEquipment.run(procId, 'Temporary Crown Acrylic & Non-Eugenol Temp Cement', '1 unit', 'clinic', 200, 'Provisional coverage');
            insertEquipment.run(procId, 'Custom PFM / Zirconia Crown from Dental Lab', '1 crown', 'lab', 3500, 'Fabricated by certified dental laboratory');
            insertEquipment.run(procId, 'Resin-Modified Glass Ionomer Permanent Cement', '1 mix', 'clinic', 250, 'Permanent cementation');
          } else if (p.code === 'DNT-IMP-01') {
            insertEquipment.run(procId, 'Titanium Implant Fixture (CE/FDA Approved)', '1 unit', 'patient_must_buy', 25000, 'Sterile sealed vial');
            insertEquipment.run(procId, 'Surgical Implant Drill Kit & Motor', '1 session', 'clinic', 0, 'Saline chilled irrigation');
            insertEquipment.run(procId, 'Bone Graft / Membrane (if sinus lift needed)', '0.5 cc', 'patient_must_buy', 10000, 'Lab or surgical import');
            insertEquipment.run(procId, 'Suture Kit 4-0 Resorbable', '1 pack', 'clinic', 200, 'Surgical closure');
          } else if (p.code === 'DNT-ORT-01') {
            insertEquipment.run(procId, 'Roth/MBT 0.022 Orthodontic Bracket Kit', '1 full arch set', 'clinic', 2500, 'Pre-adjusted bracket prescription');
            insertEquipment.run(procId, 'Nickel-Titanium Archwires (0.012 & 0.014 NiTi)', '2 wires', 'clinic', 300, 'Initial alignment forces');
            insertEquipment.run(procId, 'Light-Cure Orthodontic Bonding Adhesive & Etch', '1 set', 'clinic', 400, 'Direct enamel bonding');
            insertEquipment.run(procId, 'Elastomeric Ligature Ties & Separators', '1 module wheel', 'clinic', 100, 'Color ties chosen by patient');
          } else if (p.code === 'DNT-WHT-01') {
            insertEquipment.run(procId, 'Light-Cure Gingival Liquid Dam Barrier', '1 syringe (1.2ml)', 'clinic', 350, 'Protects soft tissue margins');
            insertEquipment.run(procId, '35% Hydrogen Peroxide Bleaching Gel Kit', '1 patient kit', 'clinic', 2200, 'Medical grade professional bleach');
            insertEquipment.run(procId, 'Whitening Accelerator LED Lamp with Protective Goggles', '3 cycles (15m)', 'clinic', 0, '460nm blue wavelength activation');
            insertEquipment.run(procId, 'Desensitizing Potassium Nitrate Gel', '1 applicator', 'clinic', 250, 'Post-bleaching sensitivity relief');
          } else if (p.code === 'DNT-PED-01') {
            insertEquipment.run(procId, 'Topical Anesthetic Benzocaine Gel (Strawberry)', '1 swab', 'clinic', 40, 'Painless injection comfort');
            insertEquipment.run(procId, 'MTA / Formocresol Pulpotomy Medicament', '1 application', 'clinic', 300, 'Vital radicular pulp capping');
            insertEquipment.run(procId, 'Preformed Pediatric Stainless Steel Crown (3M)', '1 crown', 'clinic', 1200, 'Full anatomical pediatric coverage');
            insertEquipment.run(procId, 'Glass Ionomer Luting Cement', '1 mix', 'clinic', 150, 'Crown placement');
          } else if (p.code === 'DNT-DNT-01') {
            insertEquipment.run(procId, 'Perforated Impression Trays & Dustless Alginate', '1 double tray set', 'clinic', 250, 'Preliminary diagnostic impressions');
            insertEquipment.run(procId, 'Dental Stone Model & Custom Bite Block Rim', '1 set', 'lab', 800, 'Vertical dimension of occlusion check');
            insertEquipment.run(procId, 'High-Impact Heat-Cured Acrylic Denture with Shade-Matched Teeth', '1 arch', 'lab', 4000, 'Dental lab fabrication');
          } else if (p.code === 'DNT-PER-01') {
            insertEquipment.run(procId, 'Gracey Curettes & Kirkland Periodontal Knives', '1 sterile pack', 'clinic', 0, 'Deep subgingival root planing');
            insertEquipment.run(procId, 'Sterile Saline Irrigation & Tetracycline Slurry', '1 bottle', 'clinic', 150, 'Chemical root conditioning');
            insertEquipment.run(procId, 'Demineralized Freeze-Dried Bone Allograft (DFDBA)', '0.5 cc', 'patient_must_buy', 4500, 'Regenerative osteo-induction');
            insertEquipment.run(procId, 'Bio-Gide Collagen Membrane', '1 unit', 'patient_must_buy', 3500, 'Guided tissue regeneration');
            insertEquipment.run(procId, '4-0 Polypropylene Monofilament Suture', '1 pack', 'clinic', 250, 'Interdental papilla preservation closure');
          }
        }
      }
    })();
    console.log('[DB] Standard dental procedures & equipment catalogs seeded.');
  }

  // Seed standard medicines
  const medCount = db.prepare('SELECT COUNT(*) AS c FROM medicines').get().c;
  if (medCount === 0) {
    const seedMeds = [
      { brand_name: 'Napa Extra', generic_name: 'Paracetamol + Caffeine', strength: '500mg+65mg', dosage_form: 'Tab', manufacturer: 'Beximco Pharmaceuticals', therapeutic_class: 'Analgesic', known_allergy_triggers: '' },
      { brand_name: 'Ace Plus', generic_name: 'Paracetamol + Caffeine', strength: '500mg+65mg', dosage_form: 'Tab', manufacturer: 'Square Pharmaceuticals', therapeutic_class: 'Analgesic', known_allergy_triggers: '' },
      { brand_name: 'Moxacil', generic_name: 'Amoxicillin', strength: '500mg', dosage_form: 'Cap', manufacturer: 'Square Pharmaceuticals', therapeutic_class: 'Antibiotic (Penicillin)', known_allergy_triggers: 'penicillin' },
      { brand_name: 'Fimoxyl', generic_name: 'Amoxicillin', strength: '500mg', dosage_form: 'Cap', manufacturer: 'Beximco Pharmaceuticals', therapeutic_class: 'Antibiotic (Penicillin)', known_allergy_triggers: 'penicillin' },
      { brand_name: 'Flamyd', generic_name: 'Metronidazole', strength: '400mg', dosage_form: 'Tab', manufacturer: 'Square Pharmaceuticals', therapeutic_class: 'Antianaerobic', known_allergy_triggers: '' },
      { brand_name: 'A-Clox', generic_name: 'Cloxacillin', strength: '500mg', dosage_form: 'Cap', manufacturer: 'Square Pharmaceuticals', therapeutic_class: 'Antibiotic (Penicillin)', known_allergy_triggers: 'penicillin' },
      { brand_name: 'Ciprocin', generic_name: 'Ciprofloxacin', strength: '500mg', dosage_form: 'Tab', manufacturer: 'Square Pharmaceuticals', therapeutic_class: 'Antibiotic (Fluoroquinolone)', known_allergy_triggers: 'quinolone' },
      { brand_name: 'Torax', generic_name: 'Ketorolac Tromethamine', strength: '10mg', dosage_form: 'Tab', manufacturer: 'Square Pharmaceuticals', therapeutic_class: 'NSAID Analgesic', known_allergy_triggers: 'nsaid,aspirin' },
      { brand_name: 'Maxpro', generic_name: 'Esomeprazole', strength: '20mg', dosage_form: 'Cap', manufacturer: 'Square Pharmaceuticals', therapeutic_class: 'PPI (Gastric Protector)', known_allergy_triggers: '' },
      { brand_name: 'Hexicord', generic_name: 'Chlorhexidine Gluconate', strength: '0.2%', dosage_form: 'Mouthwash', manufacturer: 'Incepta Pharmaceuticals', therapeutic_class: 'Antiseptic Oral Rinse', known_allergy_triggers: '' }
    ];

    const insertMed = db.prepare(`
      INSERT INTO medicines (brand_name, generic_name, strength, dosage_form, manufacturer, therapeutic_class, known_allergy_triggers, is_active)
      VALUES (@brand_name, @generic_name, @strength, @dosage_form, @manufacturer, @therapeutic_class, @known_allergy_triggers, 1)
    `);

    db.transaction(() => {
      for (const m of seedMeds) {
        insertMed.run(m);
      }
    })();
    console.log('[DB] Standard dental pharmaceutical formulary seeded.');
  }

  // Seed sample doctor for testing if none exists
  const docCount = db.prepare('SELECT COUNT(*) AS c FROM doctors').get().c;
  if (docCount === 0) {
    const docHash = bcrypt.hashSync('Doctor@123', 10);
    const userRes = db.prepare(`
      INSERT INTO users (role, phone, email, password_hash, is_active, must_change_password)
      VALUES ('doctor', '01811112222', 'dr.ahmed@smilecare.bd', ?, 1, 1)
    `).run(docHash);

    const docUser = userRes.lastInsertRowid;
    const docRes = db.prepare(`
      INSERT INTO doctors (user_id, full_name, bmdc_number, degrees, specialty, experience_years, consultation_fee_bdt, languages, bio, live_status)
      VALUES (?, 'Dr. Tanvir Ahmed', 'BMDC-A-48921', 'BDS (DU), FCPS (Oral & Maxillofacial Surgery)', 'Oral & Maxillofacial Surgery', 8, 800.00, 'Bengali, English', 'Consultant Oral Surgeon with advanced training in dental implants and surgical extractions.', 'available')
    `).run(docUser);

    const doctorId = docRes.lastInsertRowid;

    // Seed default schedule (Saturday to Thursday: 10:00 - 18:00)
    const insertSchedule = db.prepare(`
      INSERT INTO schedules (doctor_id, day_of_week, shift_start, shift_end, slot_duration_mins, break_start, break_end, is_active)
      VALUES (?, ?, '10:00', '18:00', 30, '13:00', '14:00', 1)
    `);

    // 6=Saturday, 0=Sunday, 1=Monday, 2=Tuesday, 3=Wednesday, 4=Thursday
    for (const day of [6, 0, 1, 2, 3, 4]) {
      insertSchedule.run(doctorId, day);
    }

    console.log('[DB] Sample Doctor seeded: Dr. Tanvir Ahmed (BMDC-A-48921, Phone: 01811112222, Pass: Doctor@123)');
  }

  // Automatic backfill: compute missing ages from date_of_birth
  try {
    const uncalculatedPatients = db.prepare('SELECT user_id, date_of_birth FROM patients WHERE (age IS NULL OR age = 0) AND date_of_birth IS NOT NULL').all();
    const updatePatientAge = db.prepare('UPDATE patients SET age = ? WHERE user_id = ?');
    for (const p of uncalculatedPatients) {
      const dob = new Date(p.date_of_birth);
      if (!isNaN(dob.getTime())) {
        const today = new Date();
        let age = today.getFullYear() - dob.getFullYear();
        const m = today.getMonth() - dob.getMonth();
        if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age--;
        if (age >= 0) updatePatientAge.run(age, p.user_id);
      }
    }

    const uncalculatedFamily = db.prepare('SELECT id, date_of_birth FROM family_members WHERE (age IS NULL OR age = 0) AND date_of_birth IS NOT NULL').all();
    const updateFamilyAge = db.prepare('UPDATE family_members SET age = ? WHERE id = ?');
    for (const f of uncalculatedFamily) {
      const dob = new Date(f.date_of_birth);
      if (!isNaN(dob.getTime())) {
        const today = new Date();
        let age = today.getFullYear() - dob.getFullYear();
        const m = today.getMonth() - dob.getMonth();
        if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age--;
        if (age >= 0) updateFamilyAge.run(age, f.id);
      }
    }
  } catch (err) {
    // Non-fatal if schema is still initializing
  }
}

module.exports = { runMigrations };
