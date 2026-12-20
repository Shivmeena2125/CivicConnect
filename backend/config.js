/**
 * CivicConnect — Backend Configuration
 *
 * Zero-dependency configuration using Node.js built-in modules.
 * Database uses Node 24 built-in SQLite (`node:sqlite`) so the project runs
 * immediately without needing external MySQL or Maven installation.
 */

const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');

const ROOT_DIR = path.resolve(__dirname, '..');
const FRONTEND_DIR = path.join(ROOT_DIR, 'frontend');
const DB_DIR = path.join(__dirname, 'db');
const DB_PATH = process.env.DB_PATH || path.join(DB_DIR, 'civicconnect.db');
const UPLOADS_DIR = path.join(__dirname, 'uploads');
const SECRET_FILE = path.join(DB_DIR, '.jwt-secret');

// Ensure required runtime directories exist
fs.mkdirSync(DB_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

function loadOrCreateJwtSecret() {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 16) {
    return process.env.JWT_SECRET;
  }
  try {
    if (fs.existsSync(SECRET_FILE)) {
      const existing = fs.readFileSync(SECRET_FILE, 'utf8').trim();
      if (existing.length >= 32) return existing;
    }
    const generated = crypto.randomBytes(48).toString('hex');
    fs.writeFileSync(SECRET_FILE, generated, { encoding: 'utf8', mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(48).toString('hex');
  }
}

const CONFIG = {
  APP_NAME: 'CivicConnect',
  VERSION: '2.0.0',
  PORT: Number(process.env.PORT || 3000),
  HOST: process.env.HOST || '0.0.0.0',
  ROOT_DIR,
  FRONTEND_DIR,
  DB_DIR,
  DB_PATH,
  UPLOADS_DIR,
  JWT_SECRET: loadOrCreateJwtSecret(),
  JWT_EXPIRES_IN_SECONDS: 24 * 60 * 60, // 24 hours
  MAX_JSON_BODY_BYTES: 5 * 1024 * 1024, // 5MB
  MAX_UPLOAD_BYTES: 2 * 1024 * 1024, // 2MB image limit
  ALLOWED_IMAGE_MIMES: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'],
  CATEGORIES: [
    'Road Damage',
    'Garbage',
    'Streetlight',
    'Water Leakage',
    'Other'
  ],
  STATUSES: ['Pending', 'Assigned', 'In Progress', 'Resolved', 'Rejected'],
  PRIORITIES: ['Low', 'Medium', 'High', 'Critical'],
  ROLES: {
    CITIZEN: 'ROLE_CITIZEN',
    STAFF: 'ROLE_STAFF',
    ADMIN: 'ROLE_ADMIN'
  },
  // Suggested default department mapping by category (used by Admin UI as quick suggestion)
  CATEGORY_DEPT_CODE_MAP: {
    'Road Damage': 'PWD',
    'Garbage': 'SAN',
    'Streetlight': 'ELEC',
    'Water Leakage': 'WATER',
    'Other': 'PWD'
  }
};

module.exports = CONFIG;
