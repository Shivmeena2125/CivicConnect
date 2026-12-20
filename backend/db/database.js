/**
 * CivicConnect — SQLite Database Layer & Seed Manager
 *
 * Uses Node.js 24 built-in `node:sqlite` (`DatabaseSync`) so the database
 * works immediately out of the box with zero external DB setup.
 * Schema mirrors `database/schema.mysql.sql` 1-to-1 for future MySQL migration.
 */

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const CONFIG = require('../config');
const { hashPassword } = require('../middleware/auth');

const SAMPLE_SVGS = {
  'sample-road.svg': `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="360" viewBox="0 0 600 360">
    <rect width="600" height="360" fill="#1e293b"/>
    <rect y="140" width="600" height="120" fill="#334155"/>
    <line x1="20" y1="200" x2="120" y2="200" stroke="#fbbf24" stroke-width="8" stroke-dasharray="28,22"/>
    <line x1="190" y1="200" x2="360" y2="200" stroke="#fbbf24" stroke-width="8" stroke-dasharray="28,22"/>
    <line x1="430" y1="200" x2="580" y2="200" stroke="#fbbf24" stroke-width="8" stroke-dasharray="28,22"/>
    <ellipse cx="300" cy="215" rx="90" ry="32" fill="#0f172a"/>
    <ellipse cx="300" cy="220" rx="68" ry="18" fill="#1e1b4b"/>
    <text x="300" y="70" fill="#e2e8f0" font-size="22" font-family="Segoe UI, sans-serif" text-anchor="middle" font-weight="bold">Road Damage Evidence Photo</text>
    <text x="300" y="315" fill="#94a3b8" font-size="16" font-family="Segoe UI, sans-serif" text-anchor="middle">MG Road, Near City Hospital Gate 2</text>
  </svg>`,

  'sample-garbage.svg': `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="360" viewBox="0 0 600 360">
    <rect width="600" height="360" fill="#0f172a"/>
    <rect x="210" y="105" width="180" height="170" rx="12" fill="#059669"/>
    <rect x="195" y="92" width="210" height="22" rx="6" fill="#10b981"/>
    <circle cx="255" cy="82" r="18" fill="#cbd5e1" opacity="0.85"/>
    <circle cx="300" cy="76" r="22" fill="#94a3b8" opacity="0.85"/>
    <circle cx="345" cy="84" r="16" fill="#e2e8f0" opacity="0.85"/>
    <rect x="255" y="155" width="90" height="70" rx="6" fill="#064e3b" opacity="0.5"/>
    <text x="300" y="320" fill="#e2e8f0" font-size="20" font-family="Segoe UI, sans-serif" text-anchor="middle" font-weight="bold">Overflowing Garbage Bin Evidence</text>
  </svg>`,

  'sample-streetlight-before.svg': `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="360" viewBox="0 0 600 360">
    <rect width="600" height="360" fill="#020617"/>
    <rect x="285" y="90" width="16" height="220" fill="#475569"/>
    <path d="M293 95 Q293 65 340 65 L370 65" fill="none" stroke="#64748b" stroke-width="12" stroke-linecap="round"/>
    <rect x="355" y="65" width="44" height="18" rx="6" fill="#334155"/>
    <text x="300" y="325" fill="#94a3b8" font-size="18" font-family="Segoe UI, sans-serif" text-anchor="middle" font-weight="bold">Dark Streetlight Stretch (Before Repair)</text>
  </svg>`,

  'sample-streetlight-fixed.svg': `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="360" viewBox="0 0 600 360">
    <rect width="600" height="360" fill="#0f172a"/>
    <polygon points="377,84 220,310 534,310" fill="#fef08a" opacity="0.22"/>
    <rect x="285" y="90" width="16" height="220" fill="#64748b"/>
    <path d="M293 95 Q293 65 340 65 L370 65" fill="none" stroke="#94a3b8" stroke-width="12" stroke-linecap="round"/>
    <rect x="355" y="65" width="44" height="18" rx="6" fill="#fef08a"/>
    <circle cx="377" cy="83" r="14" fill="#fde047"/>
    <text x="300" y="330" fill="#dcfce7" font-size="19" font-family="Segoe UI, sans-serif" text-anchor="middle" font-weight="bold">Streetlights Restored — Resolution Proof</text>
  </svg>`,

  'sample-water.svg': `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="360" viewBox="0 0 600 360">
    <rect width="600" height="360" fill="#1e293b"/>
    <rect x="80" y="130" width="440" height="44" rx="8" fill="#64748b"/>
    <rect x="278" y="122" width="44" height="60" rx="6" fill="#475569"/>
    <path d="M300 182 Q285 225 265 260 Q300 285 335 260 Q315 225 300 182 Z" fill="#38bdf8" opacity="0.9"/>
    <ellipse cx="300" cy="272" rx="145" ry="28" fill="#0ea5e9" opacity="0.55"/>
    <text x="300" y="75" fill="#e2e8f0" font-size="22" font-family="Segoe UI, sans-serif" text-anchor="middle" font-weight="bold">Water Pipeline Leakage Evidence</text>
    <text x="300" y="330" fill="#bae6fd" font-size="16" font-family="Segoe UI, sans-serif" text-anchor="middle">Block B Residential Park, Water Tank Road</text>
  </svg>`
};

function ensureSampleImages() {
  fs.mkdirSync(CONFIG.UPLOADS_DIR, { recursive: true });
  for (const [filename, content] of Object.entries(SAMPLE_SVGS)) {
    const filePath = path.join(CONFIG.UPLOADS_DIR, filename);
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, content, 'utf8');
    }
  }
}

let dbInstance = null;

function createSchema(db) {
  db.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS departments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      code TEXT NOT NULL UNIQUE,
      head_officer_name TEXT,
      contact_email TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone_number TEXT,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('ROLE_CITIZEN', 'ROLE_STAFF', 'ROLE_ADMIN')),
      department_id INTEGER NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS complaints (
      id TEXT PRIMARY KEY,
      citizen_id INTEGER NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('Road Damage', 'Garbage', 'Streetlight', 'Water Leakage', 'Other')),
      priority TEXT NOT NULL DEFAULT 'Medium' CHECK(priority IN ('Low', 'Medium', 'High', 'Critical')),
      location TEXT NOT NULL,
      description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending', 'Assigned', 'In Progress', 'Resolved', 'Rejected')),
      photo_url TEXT NULL,
      resolution_photo_url TEXT NULL,
      assigned_department_id INTEGER NULL,
      assigned_staff_id INTEGER NULL,
      latest_remark TEXT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (citizen_id) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (assigned_department_id) REFERENCES departments(id) ON DELETE SET NULL,
      FOREIGN KEY (assigned_staff_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS complaint_status_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      complaint_id TEXT NOT NULL,
      changed_by_user_id INTEGER NULL,
      changed_by_name TEXT NOT NULL,
      changed_by_role TEXT NOT NULL,
      previous_status TEXT NULL,
      new_status TEXT NOT NULL,
      remarks TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE,
      FOREIGN KEY (changed_by_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints(status);
    CREATE INDEX IF NOT EXISTS idx_complaints_category ON complaints(category);
    CREATE INDEX IF NOT EXISTS idx_complaints_dept ON complaints(assigned_department_id);
    CREATE INDEX IF NOT EXISTS idx_complaints_citizen ON complaints(citizen_id);
    CREATE INDEX IF NOT EXISTS idx_logs_complaint ON complaint_status_logs(complaint_id);
  `);
}

function seedDemoData(db) {
  ensureSampleImages();
  const now = new Date().toISOString();

  // 1. Departments
  const insertDept = db.prepare(`
    INSERT INTO departments (name, code, head_officer_name, contact_email, created_at)
    VALUES (?, ?, ?, ?, ?)
  `);

  const deptPwdId = Number(insertDept.run(
    'Public Works Department (PWD)', 'PWD', 'Er. Anil Kulkarni', 'pwd@civicconnect.local', now
  ).lastInsertRowid);
  const deptSanId = Number(insertDept.run(
    'Sanitation & Waste Management', 'SAN', 'Mrs. Kavita Joshi', 'sanitation@civicconnect.local', now
  ).lastInsertRowid);
  const deptElecId = Number(insertDept.run(
    'Electrical & Streetlight Dept', 'ELEC', 'Er. Suresh Nair', 'electrical@civicconnect.local', now
  ).lastInsertRowid);
  const deptWaterId = Number(insertDept.run(
    'Water Supply & Sewerage Board', 'WATER', 'Er. Ramesh Rao', 'water@civicconnect.local', now
  ).lastInsertRowid);

  // 2. Users (real scrypt-hashed passwords)
  const insertUser = db.prepare(`
    INSERT INTO users (full_name, email, phone_number, password_hash, role, department_id, is_active, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
  `);

  const adminId = Number(insertUser.run(
    'Municipal Commissioner (Admin)', 'admin@civicconnect.local', '9876543210',
    hashPassword('Admin@123'), CONFIG.ROLES.ADMIN, null, now, now
  ).lastInsertRowid);

  const staffPwdId = Number(insertUser.run(
    'Rajesh Sharma', 'pwd.staff@civicconnect.local', '9811112201',
    hashPassword('Staff@123'), CONFIG.ROLES.STAFF, deptPwdId, now, now
  ).lastInsertRowid);

  const staffSanId = Number(insertUser.run(
    'Sunita Devi', 'garbage.staff@civicconnect.local', '9811112202',
    hashPassword('Staff@123'), CONFIG.ROLES.STAFF, deptSanId, now, now
  ).lastInsertRowid);

  const staffElecId = Number(insertUser.run(
    'Vikram Patel', 'light.staff@civicconnect.local', '9811112203',
    hashPassword('Staff@123'), CONFIG.ROLES.STAFF, deptElecId, now, now
  ).lastInsertRowid);

  const staffWaterId = Number(insertUser.run(
    'Meena Kumari', 'water.staff@civicconnect.local', '9811112204',
    hashPassword('Staff@123'), CONFIG.ROLES.STAFF, deptWaterId, now, now
  ).lastInsertRowid);

  const citizen1Id = Number(insertUser.run(
    'Aarav Verma', 'citizen@civicconnect.local', '9899001122',
    hashPassword('Citizen@123'), CONFIG.ROLES.CITIZEN, null, now, now
  ).lastInsertRowid);

  const citizen2Id = Number(insertUser.run(
    'Priya Nair', 'priya@civicconnect.local', '9899003344',
    hashPassword('Citizen@123'), CONFIG.ROLES.CITIZEN, null, now, now
  ).lastInsertRowid);

  // 3. Complaints spanning all statuses
  const insertComplaint = db.prepare(`
    INSERT INTO complaints (
      id, citizen_id, title, category, priority, location, description,
      status, photo_url, resolution_photo_url, assigned_department_id,
      assigned_staff_id, latest_remark, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertLog = db.prepare(`
    INSERT INTO complaint_status_logs (
      complaint_id, changed_by_user_id, changed_by_name, changed_by_role,
      previous_status, new_status, remarks, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const seedComplaints = [
    {
      id: 'CC-2026-1001',
      citizenId: citizen1Id,
      title: 'Deep Pothole near City Hospital Gate 2',
      category: 'Road Damage',
      priority: 'High',
      location: 'MG Road, Near City Civil Hospital',
      description: 'A deep pothole has formed in the middle of the road causing severe traffic slowdown and multiple two-wheeler skids. Needs urgent asphalt patching.',
      status: 'Pending',
      photoUrl: '/uploads/sample-road.svg',
      resolutionPhotoUrl: null,
      deptId: null,
      staffId: null,
      latestRemark: 'Complaint registered and awaiting Admin assignment.',
      createdAt: '2026-12-16T09:30:00.000Z',
      updatedAt: '2026-12-16T09:30:00.000Z',
      logs: [
        [citizen1Id, 'Aarav Verma', 'ROLE_CITIZEN', null, 'Pending', 'Complaint submitted by citizen.', '2026-12-16T09:30:00.000Z']
      ]
    },
    {
      id: 'CC-2026-1002',
      citizenId: citizen1Id,
      title: 'Overflowing Community Garbage Dumpster',
      category: 'Garbage',
      priority: 'High',
      location: 'Sector 4 Central Market, Opp. Post Office',
      description: 'Municipal garbage bin has not been cleared for over 4 days. Waste is overflowing onto the pedestrian pathway creating health hazards and bad odor.',
      status: 'In Progress',
      photoUrl: '/uploads/sample-garbage.svg',
      resolutionPhotoUrl: null,
      deptId: deptSanId,
      staffId: staffSanId,
      latestRemark: 'Sanitation truck dispatched to Sector 4 market.',
      createdAt: '2026-12-14T10:15:00.000Z',
      updatedAt: '2026-12-17T11:20:00.000Z',
      logs: [
        [citizen1Id, 'Aarav Verma', 'ROLE_CITIZEN', null, 'Pending', 'Complaint submitted by citizen.', '2026-12-14T10:15:00.000Z'],
        [adminId, 'Municipal Commissioner (Admin)', 'ROLE_ADMIN', 'Pending', 'Assigned', 'Assigned to Sanitation & Waste Management (Sunita Devi).', '2026-12-15T08:45:00.000Z'],
        [staffSanId, 'Sunita Devi', 'ROLE_STAFF', 'Assigned', 'In Progress', 'Sanitation truck dispatched to Sector 4 market.', '2026-12-17T11:20:00.000Z']
      ]
    },
    {
      id: 'CC-2026-1003',
      citizenId: citizen2Id,
      title: 'Non-Functional Streetlights on Main Crossing',
      category: 'Streetlight',
      priority: 'Medium',
      location: 'Ring Road Crossing 7, Near Metro Pillar 142',
      description: 'Three consecutive street lights have been broken for a week. The stretch is completely dark at night and risky for pedestrians and vehicles.',
      status: 'Resolved',
      photoUrl: '/uploads/sample-streetlight-before.svg',
      resolutionPhotoUrl: '/uploads/sample-streetlight-fixed.svg',
      deptId: deptElecId,
      staffId: staffElecId,
      latestRemark: 'All 3 LED fixtures replaced and power supply restored.',
      createdAt: '2026-12-10T18:45:00.000Z',
      updatedAt: '2026-12-13T16:10:00.000Z',
      logs: [
        [citizen2Id, 'Priya Nair', 'ROLE_CITIZEN', null, 'Pending', 'Complaint submitted by citizen.', '2026-12-10T18:45:00.000Z'],
        [adminId, 'Municipal Commissioner (Admin)', 'ROLE_ADMIN', 'Pending', 'Assigned', 'Assigned to Electrical & Streetlight Dept (Vikram Patel).', '2026-12-11T09:10:00.000Z'],
        [staffElecId, 'Vikram Patel', 'ROLE_STAFF', 'Assigned', 'In Progress', 'Electrician team inspecting underground cable fault.', '2026-12-12T10:00:00.000Z'],
        [staffElecId, 'Vikram Patel', 'ROLE_STAFF', 'In Progress', 'Resolved', 'All 3 LED fixtures replaced and power supply restored.', '2026-12-13T16:10:00.000Z']
      ]
    },
    {
      id: 'CC-2026-1004',
      citizenId: citizen2Id,
      title: 'Clean Water Main Pipeline Leakage',
      category: 'Water Leakage',
      priority: 'Critical',
      location: 'Block B Residential Park, Water Tank Road',
      description: 'Fresh drinking water is leaking from the underground main supply valve since yesterday morning. Thousands of liters of water are getting wasted continuously.',
      status: 'Assigned',
      photoUrl: '/uploads/sample-water.svg',
      resolutionPhotoUrl: null,
      deptId: deptWaterId,
      staffId: staffWaterId,
      latestRemark: 'Escalated as Critical. Water valve crew notified.',
      createdAt: '2026-12-17T08:00:00.000Z',
      updatedAt: '2026-12-18T09:00:00.000Z',
      logs: [
        [citizen2Id, 'Priya Nair', 'ROLE_CITIZEN', null, 'Pending', 'Complaint submitted by citizen.', '2026-12-17T08:00:00.000Z'],
        [adminId, 'Municipal Commissioner (Admin)', 'ROLE_ADMIN', 'Pending', 'Assigned', 'Escalated as Critical. Water valve crew notified.', '2026-12-18T09:00:00.000Z']
      ]
    },
    {
      id: 'CC-2026-1005',
      citizenId: citizen1Id,
      title: 'Broken Footpath Tiles Outside Library',
      category: 'Road Damage',
      priority: 'Medium',
      location: 'Central Public Library Road, Ward 9',
      description: 'Multiple concrete pavement tiles near the library staircase are cracked and loose, causing senior citizens to trip.',
      status: 'Assigned',
      photoUrl: null,
      resolutionPhotoUrl: null,
      deptId: deptPwdId,
      staffId: staffPwdId,
      latestRemark: 'Assigned to PWD maintenance wing for site inspection.',
      createdAt: '2026-12-15T12:20:00.000Z',
      updatedAt: '2026-12-16T14:00:00.000Z',
      logs: [
        [citizen1Id, 'Aarav Verma', 'ROLE_CITIZEN', null, 'Pending', 'Complaint submitted by citizen.', '2026-12-15T12:20:00.000Z'],
        [adminId, 'Municipal Commissioner (Admin)', 'ROLE_ADMIN', 'Pending', 'Assigned', 'Assigned to PWD maintenance wing for site inspection.', '2026-12-16T14:00:00.000Z']
      ]
    },
    {
      id: 'CC-2026-1006',
      citizenId: citizen2Id,
      title: 'Duplicate Test Entry for Park Bench',
      category: 'Other',
      priority: 'Low',
      location: 'City Park West Gate, Sector 2',
      description: 'Duplicate submission regarding the already repaired park bench near the west jogging track.',
      status: 'Rejected',
      photoUrl: null,
      resolutionPhotoUrl: null,
      deptId: deptPwdId,
      staffId: staffPwdId,
      latestRemark: 'Marked as duplicate of an earlier completed work order.',
      createdAt: '2026-12-11T11:00:00.000Z',
      updatedAt: '2026-12-12T09:15:00.000Z',
      logs: [
        [citizen2Id, 'Priya Nair', 'ROLE_CITIZEN', null, 'Pending', 'Complaint submitted by citizen.', '2026-12-11T11:00:00.000Z'],
        [adminId, 'Municipal Commissioner (Admin)', 'ROLE_ADMIN', 'Pending', 'Rejected', 'Marked as duplicate of an earlier completed work order.', '2026-12-12T09:15:00.000Z']
      ]
    }
  ];

  for (const c of seedComplaints) {
    insertComplaint.run(
      c.id, c.citizenId, c.title, c.category, c.priority, c.location, c.description,
      c.status, c.photoUrl, c.resolutionPhotoUrl, c.deptId, c.staffId,
      c.latestRemark, c.createdAt, c.updatedAt
    );
    for (const log of c.logs) {
      insertLog.run(c.id, log[0], log[1], log[2], log[3], log[4], log[5], log[6]);
    }
  }
}

function getDb() {
  if (dbInstance) return dbInstance;
  fs.mkdirSync(CONFIG.DB_DIR, { recursive: true });
  dbInstance = new DatabaseSync(CONFIG.DB_PATH);
  createSchema(dbInstance);

  const countRow = dbInstance.prepare('SELECT COUNT(*) AS cnt FROM departments').get();
  if (!countRow || countRow.cnt === 0) {
    seedDemoData(dbInstance);
  } else {
    ensureSampleImages();
  }
  return dbInstance;
}

function resetDemoDatabase(db) {
  db.exec(`
    PRAGMA foreign_keys = OFF;
    DELETE FROM complaint_status_logs;
    DELETE FROM complaints;
    DELETE FROM users;
    DELETE FROM departments;
    DELETE FROM sqlite_sequence WHERE name IN ('complaint_status_logs', 'users', 'departments');
    PRAGMA foreign_keys = ON;
  `);

  // Clean non-sample uploaded photos
  try {
    for (const file of fs.readdirSync(CONFIG.UPLOADS_DIR)) {
      if (!file.startsWith('sample-')) {
        fs.unlinkSync(path.join(CONFIG.UPLOADS_DIR, file));
      }
    }
  } catch (err) {
    console.warn('Could not clean uploads folder:', err.message);
  }

  seedDemoData(db);
}

function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

module.exports = {
  getDb,
  resetDemoDatabase,
  closeDb
};
