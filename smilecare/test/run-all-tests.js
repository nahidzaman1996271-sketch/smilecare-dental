/**
 * SmileCare Dental - Master Test Runner
 * Sets NODE_ENV=test to isolate automated unit tests from production cloud sync
 */
process.env.NODE_ENV = 'test';

const { spawnSync } = require('child_process');
const path = require('path');

const testFiles = [
  'step2-auth-rbac.test.js',
  'step3-booking-concurrency.test.js',
  'step4-clinical-chart.test.js',
  'step5-prescription-receipt.test.js',
  'step6-billing-payments.test.js',
  'step7-analytics-audit.test.js',
  'step8-e2e-verification.test.js'
];

console.log('🧪 Starting SmileCare Dental Master Test Suite (NODE_ENV=test)...\n');

for (const file of testFiles) {
  const filePath = path.join(__dirname, file);
  console.log(`\n============================================================`);
  console.log(`▶ Executing: ${file}`);
  console.log(`============================================================\n`);

  const result = spawnSync(process.execPath, [filePath], {
    stdio: 'inherit',
    env: { ...process.env, NODE_ENV: 'test' }
  });

  if (result.status !== 0) {
    console.error(`\n❌ Test suite failed in: ${file}`);
    process.exit(result.status || 1);
  }
}

console.log('\n============================================================');
console.log('🎉 ALL 7 TEST SUITES PASSED CLEANLY (100% OK)');
console.log('============================================================\n');
