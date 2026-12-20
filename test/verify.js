/**
 * CivicConnect v2.0 — Complete End-to-End Verification & Integration Test Suite
 *
 * Tests:
 *   1. Unit tests (password hashing, JWT sign/verify, validators, file presence)
 *   2. Full HTTP + SQLite + Multipart File Upload + RBAC integration tests
 *      across Citizen -> Admin -> Department Staff -> Citizen timeline!
 */

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

// Use isolated temp DB so tests never disturb the user's real database!
const tmpDbPath = path.join(os.tmpdir(), `civicconnect-test-${Date.now()}.db`);
process.env.DB_PATH = tmpDbPath;

const CONFIG = require('../backend/config');
const { hashPassword, verifyPassword, signJwt, verifyJwt } = require('../backend/middleware/auth');
const { validateComplaintInput, validateRegisterInput } = require('../backend/utils/validators');
const { closeDb } = require('../backend/db/database');
const { createAppServer } = require('../backend/server');

// Minimal valid 1x1 PNG buffer (passes magic-byte detection)
const VALID_PNG_BUFFER = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489' +
  '0000000d49444154789c6360f8cf801f00000401010018dd8db40000000049454e44ae426082',
  'hex'
);

let passed = 0;
let failed = 0;

function assert(cond, label, detail = '') {
  if (cond) {
    console.log(`  ✅ PASS: ${label}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${label}${detail ? ` — ${detail}` : ''}`);
    failed++;
  }
}

async function runTests() {
  console.log('================================================================');
  console.log('🧪 CivicConnect v2.0 — Complete E2E Verification Suite');
  console.log('================================================================\n');

  // --- 1. File Structure & Frontend Presence ---
  console.log('--- 1. Verifying All Project Files ---');
  const requiredFiles = [
    'backend/server.js',
    'backend/config.js',
    'backend/db/database.js',
    'backend/middleware/auth.js',
    'backend/routes/authRoutes.js',
    'backend/routes/complaintRoutes.js',
    'backend/routes/adminRoutes.js',
    'backend/utils/http.js',
    'backend/utils/validators.js',
    'database/schema.mysql.sql',
    'frontend/index.html',
    'frontend/admin.html',
    'frontend/staff.html',
    'frontend/login.html',
    'frontend/css/styles.css',
    'frontend/js/config.js',
    'frontend/js/app.js',
    'frontend/js/adminApp.js',
    'frontend/js/staffApp.js',
    'frontend/js/loginApp.js',
    'frontend/js/services/apiClient.js',
    'frontend/js/services/authService.js',
    'frontend/js/services/complaintService.js',
    'frontend/js/modules/uiUtils.js',
    'frontend/js/modules/detailsModal.js',
    'frontend/js/modules/complaintForm.js',
    'frontend/js/modules/complaintList.js',
    'frontend/js/modules/complaintFilters.js',
    'frontend/js/modules/dashboardStats.js',
    'server.js',
    'start-civicconnect.bat'
  ];
  for (const rel of requiredFiles) {
    assert(fs.existsSync(path.join(CONFIG.ROOT_DIR, rel)), `File exists: ${rel}`);
  }

  // --- 2. Security & Validation Unit Tests ---
  console.log('\n--- 2. Unit Tests: scrypt Password Hashing, JWT & Validators ---');
  const hash = hashPassword('StrongPass@123');
  assert(hash.includes(':') && hash !== 'StrongPass@123', 'Password is salted scrypt hash');
  assert(verifyPassword('StrongPass@123', hash) === true, 'verifyPassword accepts correct password');
  assert(verifyPassword('WrongPass', hash) === false, 'verifyPassword rejects wrong password');

  const jwt = signJwt({ sub: 42, role: 'ROLE_CITIZEN', email: 'test@example.com' });
  const decoded = verifyJwt(jwt);
  assert(decoded && decoded.sub === 42 && decoded.role === 'ROLE_CITIZEN', 'JWT signs and verifies payload');
  assert(verifyJwt(jwt + 'tampered') === null, 'JWT rejects tampered signature');

  assert(validateComplaintInput({ title: 'Hi', category: 'Garbage', location: 'MG Road', description: 'Short' }).valid === false, 'Rejects invalid short complaint');
  assert(validateComplaintInput({ title: 'Broken Road Near School', category: 'Road Damage', location: 'MG Road Sector 5', description: 'Huge pothole causing daily accidents.', priority: 'High' }).valid === true, 'Accepts valid complaint input');
  assert(validateRegisterInput({ fullName: 'Test User', email: 'bad-email', password: 'password123' }).valid === false, 'Rejects invalid registration email');

  // --- 3. Full HTTP + SQLite + Multipart + RBAC E2E Flow ---
  console.log('\n--- 3. Live HTTP Server & 3-Portal Connected E2E Tests ---');
  const server = createAppServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 3.1 Health & Static Portals
    const healthRes = await fetch(`${baseUrl}/api/health`);
    const health = await healthRes.json();
    assert(healthRes.status === 200 && health.status === 'ok', 'GET /api/health returns 200 ok');

    for (const pagePath of ['/', '/admin', '/staff', '/login', '/css/styles.css', '/js/app.js', '/js/adminApp.js', '/js/staffApp.js']) {
      const r = await fetch(`${baseUrl}${pagePath}`);
      assert(r.status === 200, `Serves ${pagePath} (200 OK)`);
    }

    // 3.2 Public Seed Feed
    const listRes = await fetch(`${baseUrl}/api/complaints`);
    const listJson = await listRes.json();
    assert(listRes.status === 200 && listJson.data.length === 6, `Seeded 6 sample complaints (got ${listJson.data?.length})`);

    const statsRes = await fetch(`${baseUrl}/api/complaints/stats`);
    const statsJson = await statsRes.json();
    assert(statsJson.data.total === 6 && statsJson.data.resolved === 1 && statsJson.data.inProgress === 1, 'Stats aggregation accurate');

    // 3.3 Auth Enforcement (401)
    const unauthCreate = await fetch(`${baseUrl}/api/complaints`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Should fail', category: 'Garbage', location: 'Sector 1', description: 'Unauthenticated attempt' })
    });
    assert(unauthCreate.status === 401, 'Unauthenticated POST /api/complaints returns 401');

    // 3.4 Citizen Registration (role spoofing prevented!)
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Karan Mehta',
        email: 'karan.test@example.com',
        phone: '9988776655',
        password: 'Password@123',
        role: 'ROLE_ADMIN' // Attempted privilege escalation!
      })
    });
    const regJson = await regRes.json();
    assert(regRes.status === 201 && regJson.user.role === 'ROLE_CITIZEN', 'Register forces ROLE_CITIZEN (blocks role spoofing)');
    const citizenToken = regJson.token;

    const dupReg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName: 'Karan', email: 'karan.test@example.com', password: 'Password@123' })
    });
    assert(dupReg.status === 409, 'Duplicate email registration returns 409 Conflict');

    // 3.5 Login validation
    const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@civicconnect.local', password: 'wrong' })
    });
    assert(badLogin.status === 401, 'Wrong password returns 401');

    // 3.6 RBAC: Citizen blocked from Admin & Staff actions
    const citizenAdminAttempt = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${citizenToken}` }
    });
    assert(citizenAdminAttempt.status === 403, 'Citizen blocked from /api/admin/overview (403)');

    const citizenAssignAttempt = await fetch(`${baseUrl}/api/complaints/CC-2026-1001/assign`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${citizenToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ departmentId: 1 })
    });
    assert(citizenAssignAttempt.status === 403, 'Citizen blocked from assigning complaints (403)');

    // 3.7 Citizen uploads fake image -> rejected
    const badForm = new FormData();
    badForm.append('title', 'Fake Image Complaint Test');
    badForm.append('category', 'Road Damage');
    badForm.append('location', 'Test Road Sector 9');
    badForm.append('description', 'Uploading a fake HTML file renamed as PNG.');
    badForm.append('photo', new Blob(['<html>fake</html>'], { type: 'image/png' }), 'evil.png');
    const badUploadRes = await fetch(`${baseUrl}/api/complaints`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${citizenToken}` },
      body: badForm
    });
    assert(badUploadRes.status === 400, 'Server magic-byte check rejects disguised non-image file (400)');

    // 3.8 Citizen creates REAL complaint WITH multipart PNG upload!
    const goodForm = new FormData();
    goodForm.append('title', 'Major Pothole Outside Engineering College');
    goodForm.append('category', 'Road Damage');
    goodForm.append('priority', 'High');
    goodForm.append('location', 'College Main Gate, Ring Road');
    goodForm.append('description', 'Large waterlogged pothole causing two-wheeler slips every morning.');
    goodForm.append('photo', new Blob([VALID_PNG_BUFFER], { type: 'image/png' }), 'pothole.png');

    const createRes = await fetch(`${baseUrl}/api/complaints`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${citizenToken}` },
      body: goodForm
    });
    const createJson = await createRes.json();
    const newId = createJson.data?.id;
    const evidencePhotoUrl = createJson.data?.photoUrl;
    assert(createRes.status === 201 && newId?.startsWith('CC-'), `Citizen created complaint ${newId} (201 Created)`);
    assert(Boolean(evidencePhotoUrl && evidencePhotoUrl.startsWith('/uploads/')), `Photo saved to disk: ${evidencePhotoUrl}`);

    const photoFetch = await fetch(`${baseUrl}${evidencePhotoUrl}`);
    assert(photoFetch.status === 200 && (photoFetch.headers.get('content-type') || '').includes('image/png'), 'Uploaded evidence PNG is served live from /uploads/');

    // 3.9 Citizen sees it under ?mine=true
    const mineRes = await fetch(`${baseUrl}/api/complaints?mine=true`, {
      headers: { Authorization: `Bearer ${citizenToken}` }
    });
    const mineJson = await mineRes.json();
    assert(mineJson.data.length === 1 && mineJson.data[0].id === newId, 'GET /api/complaints?mine=true returns citizen own complaint');

    // 3.10 Admin Login + Overview + Create Dept + Create Staff + Assign Complaint
    const adminLogin = await (await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@civicconnect.local', password: 'Admin@123' })
    })).json();
    const adminToken = adminLogin.token;
    assert(adminLogin.success && adminLogin.user.role === 'ROLE_ADMIN', 'Admin login successful');

    const overviewRes = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const overviewJson = await overviewRes.json();
    assert(overviewRes.status === 200 && overviewJson.data.stats.total === 7, 'Admin overview sees newly created complaint (total=7)');

    const deptRes = await fetch(`${baseUrl}/api/departments`);
    const deptJson = await deptRes.json();
    const pwdDept = deptJson.data.find((d) => d.code === 'PWD');

    const newDeptRes = await fetch(`${baseUrl}/api/admin/departments`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Drainage & Flood Control', code: 'DRAIN', headOfficerName: 'Er. Rao' })
    });
    const newDeptJson = await newDeptRes.json();
    assert(newDeptRes.status === 201 && newDeptJson.data.code === 'DRAIN', 'Admin created new department DRAIN');

    const newStaffRes = await fetch(`${baseUrl}/api/admin/staff`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Deepak Singh',
        email: 'deepak.drain@civicconnect.local',
        password: 'Staff@123',
        departmentId: newDeptJson.data.id
      })
    });
    assert(newStaffRes.status === 201, 'Admin created new department staff account');

    const assignRes = await fetch(`${baseUrl}/api/complaints/${newId}/assign`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        departmentId: pwdDept.id,
        priority: 'Critical',
        remarks: 'Escalated to PWD road repair team for immediate patching.'
      })
    });
    const assignJson = await assignRes.json();
    assert(assignRes.status === 200 && assignJson.data.status === 'Assigned' && assignJson.data.priority === 'Critical', 'Admin assigned complaint to PWD & moved status to Assigned');

    // 3.11 Wrong-department Staff RBAC isolation check
    const waterLogin = await (await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'water.staff@civicconnect.local', password: 'Staff@123' })
    })).json();
    const waterQueue = await (await fetch(`${baseUrl}/api/staff/complaints`, {
      headers: { Authorization: `Bearer ${waterLogin.token}` }
    })).json();
    assert(!waterQueue.data.some((c) => c.id === newId), 'Water staff queue isolates away PWD complaint');

    const waterTamper = await fetch(`${baseUrl}/api/complaints/${newId}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${waterLogin.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'In Progress', remarks: 'Trying unauthorized dept update' })
    });
    assert(waterTamper.status === 403, 'Water staff blocked from updating PWD complaint (403)');

    // 3.12 Right-department Staff (PWD) sees it -> In Progress -> Resolved w/ Proof Photo!
    const pwdLogin = await (await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'pwd.staff@civicconnect.local', password: 'Staff@123' })
    })).json();
    const pwdQueue = await (await fetch(`${baseUrl}/api/staff/complaints`, {
      headers: { Authorization: `Bearer ${pwdLogin.token}` }
    })).json();
    assert(pwdQueue.data.some((c) => c.id === newId), 'PWD staff sees newly assigned complaint in work queue');

    const inProgRes = await fetch(`${baseUrl}/api/complaints/${newId}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${pwdLogin.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'In Progress', remarks: 'Asphalt repair crew dispatched on site.' })
    });
    assert(inProgRes.status === 200, 'PWD staff moved complaint to In Progress');

    const noRemarkResolve = await fetch(`${baseUrl}/api/complaints/${newId}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${pwdLogin.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Resolved', remarks: '' })
    });
    assert(noRemarkResolve.status === 400, 'Resolved without remark rejected (400)');

    const resolveForm = new FormData();
    resolveForm.append('status', 'Resolved');
    resolveForm.append('remarks', 'Pothole completely filled and compacted with hot-mix asphalt.');
    resolveForm.append('resolutionPhoto', new Blob([VALID_PNG_BUFFER], { type: 'image/png' }), 'fixed.png');

    const resolveRes = await fetch(`${baseUrl}/api/complaints/${newId}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${pwdLogin.token}` },
      body: resolveForm
    });
    const resolveJson = await resolveRes.json();
    const proofUrl = resolveJson.data?.resolutionPhotoUrl;
    assert(resolveRes.status === 200 && resolveJson.data.status === 'Resolved' && Boolean(proofUrl), 'PWD staff resolved complaint with resolution proof photo');

    // 3.13 Citizen sees COMPLETE live status timeline + both photos!
    const historyJson = await (await fetch(`${baseUrl}/api/complaints/${newId}/status-history`)).json();
    const statuses = historyJson.data.map((h) => h.newStatus);
    assert(
      statuses.length === 4 &&
      statuses[0] === 'Pending' &&
      statuses[1] === 'Assigned' &&
      statuses[2] === 'In Progress' &&
      statuses[3] === 'Resolved',
      `Full 4-step audit trail verified: ${statuses.join(' → ')}`
    );

    // 3.14 Admin deletes complaint & cleans uploaded files
    const delRes = await fetch(`${baseUrl}/api/complaints/${newId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert(delRes.status === 200, 'Admin deleted test complaint');

    const afterDel = await fetch(`${baseUrl}/api/complaints/${newId}`);
    assert(afterDel.status === 404, 'Deleted complaint returns 404');

    const evidenceFileOnDisk = path.join(CONFIG.UPLOADS_DIR, path.basename(evidencePhotoUrl));
    const proofFileOnDisk = path.join(CONFIG.UPLOADS_DIR, path.basename(proofUrl));
    assert(!fs.existsSync(evidenceFileOnDisk) && !fs.existsSync(proofFileOnDisk), 'Uploaded evidence & proof files cleaned from disk on delete');

    // 3.15 Admin resets demo database
    const resetRes = await fetch(`${baseUrl}/api/admin/reset-demo`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert(resetRes.status === 200, 'Admin reset demo database succeeded');
    const postResetList = await (await fetch(`${baseUrl}/api/complaints`)).json();
    assert(postResetList.data.length === 6, 'Database restored to exact 6 seeded complaints');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    closeDb();
    try {
      if (fs.existsSync(tmpDbPath)) fs.unlinkSync(tmpDbPath);
    } catch {
      // ignore temp cleanup warning
    }
  }

  console.log('\n================================================================');
  console.log(`🏁 FINAL TEST RESULTS: ${passed} Passed, ${failed} Failed`);
  console.log('================================================================\n');

  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error('Fatal test error:', err);
  closeDb();
  try {
    if (fs.existsSync(tmpDbPath)) fs.unlinkSync(tmpDbPath);
  } catch {
    // ignore
  }
  process.exit(1);
});
