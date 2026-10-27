const path = require('path');
const fs = require('fs');

let testsPassed = 0;
let testsFailed = 0;

function assert(condition, testName) {
  if (condition) {
    console.log(`  ✅ PASS: ${testName}`);
    testsPassed++;
  } else {
    console.error(`  ❌ FAIL: ${testName}`);
    testsFailed++;
  }
}

async function runTestSuite() {
  console.log('========================================================');
  console.log('🧪 Starting CivicConnect Automated Verification Suite...');
  console.log('========================================================\n');

  // --- 1. CONFIG & SEED DATA ---
  console.log('--- 1. Testing Config & Seed Data Integrity ---');
  const configPath = path.join(__dirname, '../frontend/js/config.js');
  const configContent = fs.readFileSync(configPath, 'utf8');

  assert(configContent.includes('APP_NAME'), 'Config defines APP_NAME');
  assert(configContent.includes('STORAGE_KEY'), 'Config defines STORAGE_KEY');
  assert(configContent.includes('SAMPLE_COMPLAINTS'), 'Config contains SAMPLE_COMPLAINTS');
  assert(configContent.includes('Road Damage'), 'Config has Road Damage category');
  assert(configContent.includes('Garbage'), 'Config has Garbage category');
  assert(configContent.includes('Streetlight'), 'Config has Streetlight category');
  assert(configContent.includes('Water Leakage'), 'Config has Water Leakage category');

  // --- 2. STORAGE & BUSINESS LOGIC ---
  console.log('\n--- 2. Testing Business Logic & Service Algorithms ---');
  const mockStorage = {};
  const mockLocalStorage = {
    getItem: (key) => mockStorage[key] || null,
    setItem: (key, val) => {
      if (val.length > 10 * 1024 * 1024) {
        const err = new Error('Quota exceeded');
        err.name = 'QuotaExceededError';
        throw err;
      }
      mockStorage[key] = val;
    },
    removeItem: (key) => delete mockStorage[key],
    clear: () => { Object.keys(mockStorage).forEach(k => delete mockStorage[k]); }
  };
  global.localStorage = mockLocalStorage;

  const { CONFIG } = await import(`file://${path.join(__dirname, '../frontend/js/config.js')}`);
  const { storageService } = await import(`file://${path.join(__dirname, '../frontend/js/services/storageService.js')}`);
  const { complaintService } = await import(`file://${path.join(__dirname, '../frontend/js/services/complaintService.js')}`);

  const initialComplaints = complaintService.getAllComplaints();
  assert(Array.isArray(initialComplaints), 'getAllComplaints returns an array');
  assert(initialComplaints.length === 4, `Sample complaints seeded (expected 4, got ${initialComplaints.length})`);

  const initialStats = complaintService.getDashboardStats();
  assert(initialStats.total === 4, `Total complaints stat is 4 (got ${initialStats.total})`);
  assert(initialStats.pending === 2, `Pending complaints stat is 2 (got ${initialStats.pending})`);
  assert(initialStats.inProgress === 1, `In Progress complaints stat is 1 (got ${initialStats.inProgress})`);
  assert(initialStats.resolved === 1, `Resolved complaints stat is 1 (got ${initialStats.resolved})`);

  const generatedId = complaintService.generateComplaintId();
  assert(generatedId.startsWith('CC-2026-'), `Generated ID has correct prefix CC-2026- (got ${generatedId})`);

  // Validation
  const emptyTitleResult = complaintService.createComplaint({
    title: '',
    category: 'Road Damage',
    location: 'Main Road',
    description: 'This is a test description'
  });
  assert(emptyTitleResult.success === false, 'Rejects empty title');

  const shortTitleResult = complaintService.createComplaint({
    title: 'Poth',
    category: 'Road Damage',
    location: 'Main Road',
    description: 'This is a test description'
  });
  assert(shortTitleResult.success === false, 'Rejects title shorter than 5 chars');

  const invalidCatResult = complaintService.createComplaint({
    title: 'Valid Complaint Title',
    category: 'InvalidCategory123',
    location: 'Main Road',
    description: 'This is a test description'
  });
  assert(invalidCatResult.success === false, 'Rejects invalid category');

  const shortDescResult = complaintService.createComplaint({
    title: 'Valid Complaint Title',
    category: 'Road Damage',
    location: 'Main Road',
    description: 'Short'
  });
  assert(shortDescResult.success === false, 'Rejects description shorter than 10 chars');

  const validCreateResult = complaintService.createComplaint({
    title: 'New Water Pipe Burst Near Park',
    category: 'Water Leakage',
    location: 'Green Valley Sector 9',
    description: 'Pipeline is leaking huge volume of water onto the sidewalk since early morning.',
    photoUrl: null
  });
  assert(validCreateResult.success === true, 'Successfully creates valid complaint');
  assert(validCreateResult.complaint && validCreateResult.complaint.id.startsWith('CC-2026-'), 'Assigns valid complaint ID');
  assert(validCreateResult.complaint.status === 'Pending', 'Initial status is Pending');

  const updatedStats = complaintService.getDashboardStats();
  assert(updatedStats.total === 5, `Total count incremented to 5 (got ${updatedStats.total})`);
  assert(updatedStats.pending === 3, `Pending count incremented to 3 (got ${updatedStats.pending})`);

  const searchById = complaintService.filterComplaints({ query: validCreateResult.complaint.id });
  assert(searchById.length === 1 && searchById[0].id === validCreateResult.complaint.id, 'Search by Complaint ID works');

  const searchByTitle = complaintService.filterComplaints({ query: 'Pipe Burst' });
  assert(searchByTitle.length >= 1, 'Search by title keyword works');

  const searchByLoc = complaintService.filterComplaints({ query: 'Green Valley' });
  assert(searchByLoc.length === 1, 'Search by location keyword works');

  const garbageFilter = complaintService.filterComplaints({ category: 'Garbage' });
  assert(garbageFilter.every(c => c.category === 'Garbage'), 'Category filter strictly matches Garbage');

  const resolvedFilter = complaintService.filterComplaints({ status: 'Resolved' });
  assert(resolvedFilter.every(c => c.status === 'Resolved'), 'Status filter strictly matches Resolved');

  const noMatch = complaintService.filterComplaints({ query: 'NonExistentGibberish12345' });
  assert(noMatch.length === 0, 'Non-matching search returns empty array');

  const resetComplaints = complaintService.resetDemoData();
  assert(resetComplaints.length === 4, 'Reset demo data restores exactly 4 sample complaints');
  const resetStats = complaintService.getDashboardStats();
  assert(resetStats.total === 4, 'Stats reset back to 4');

  // --- 3. ROOT & GITHUB PAGES COMPATIBILITY ---
  console.log('\n--- 3. Testing Root index.html & GitHub Pages Compatibility ---');
  const rootIndex = path.join(__dirname, '../index.html');
  const frontendIndex = path.join(__dirname, '../frontend/index.html');
  const nojekyllFile = path.join(__dirname, '../.nojekyll');

  assert(fs.existsSync(nojekyllFile), '.nojekyll exists to bypass Jekyll theme overrides');
  assert(fs.existsSync(rootIndex), 'root index.html exists for direct GitHub Pages entrypoint');
  assert(fs.existsSync(frontendIndex), 'frontend/index.html is preserved and untouched');

  const rootHtml = fs.readFileSync(rootIndex, 'utf8');
  assert(rootHtml.includes('id="stat-total"'), 'root index.html contains live Dashboard stat cards');
  assert(rootHtml.includes('id="complaint-form"'), 'root index.html contains report form');
  assert(rootHtml.includes('id="details-modal"'), 'root index.html contains details modal');
  assert(rootHtml.includes('href="./frontend/css/styles.css"'), 'root index.html links to ./frontend/css/styles.css');
  assert(rootHtml.includes('src="./frontend/js/app.js"'), 'root index.html imports ./frontend/js/app.js');

  // Verify paths exist
  const cssPath = path.join(__dirname, '../frontend/css/styles.css');
  const appJsPath = path.join(__dirname, '../frontend/js/app.js');
  assert(fs.existsSync(cssPath), 'Target CSS file exists at ./frontend/css/styles.css');
  assert(fs.existsSync(appJsPath), 'Target JS file exists at ./frontend/js/app.js');

  console.log('\n========================================================');
  console.log(`🏁 TEST RESULTS: ${testsPassed} Passed, ${testsFailed} Failed`);
  console.log('========================================================\n');

  if (testsFailed > 0) process.exit(1);
}

runTestSuite().catch(err => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
