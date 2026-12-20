/**
 * CivicConnect — Authentication Routes
 *
 * POST /api/auth/register  — Register new Citizen account (always ROLE_CITIZEN)
 * POST /api/auth/login     — Login for Citizen, Staff, or Admin (returns JWT)
 * GET  /api/auth/me        — Verify token & return current user profile
 */

const CONFIG = require('../config');
const { sendJson, sendError, parseJsonBody } = require('../utils/http');
const { validateRegisterInput, validateLoginInput } = require('../utils/validators');
const { hashPassword, verifyPassword, signJwt, requireAuth } = require('../middleware/auth');

function formatUserRow(user) {
  return {
    id: user.id,
    fullName: user.full_name,
    email: user.email,
    phone: user.phone_number,
    role: user.role,
    departmentId: user.department_id,
    departmentName: user.department_name || null,
    departmentCode: user.department_code || null,
    createdAt: user.created_at
  };
}

async function handleAuthRoutes(req, res, pathname, db) {
  // POST /api/auth/register
  if (req.method === 'POST' && pathname === '/api/auth/register') {
    const body = await parseJsonBody(req);
    const check = validateRegisterInput(body);
    if (!check.valid) {
      return sendError(res, 400, check.error);
    }

    const { fullName, email, phone, password } = check.value;
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      return sendError(res, 409, 'Is email address se account pehle se registered hai.');
    }

    const now = new Date().toISOString();
    const passwordHash = hashPassword(password);

    // Public registration ALWAYS assigns ROLE_CITIZEN for security
    const result = db.prepare(`
      INSERT INTO users (full_name, email, phone_number, password_hash, role, department_id, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, NULL, 1, ?, ?)
    `).run(fullName, email, phone, passwordHash, CONFIG.ROLES.CITIZEN, now, now);

    const newUser = db.prepare(`
      SELECT u.*, d.name AS department_name, d.code AS department_code
      FROM users u
      LEFT JOIN departments d ON d.id = u.department_id
      WHERE u.id = ?
    `).get(Number(result.lastInsertRowid));

    const token = signJwt({ sub: newUser.id, role: newUser.role, email: newUser.email });
    return sendJson(res, 201, {
      success: true,
      message: 'Account successfully created!',
      token,
      user: formatUserRow(newUser)
    });
  }

  // POST /api/auth/login
  if (req.method === 'POST' && pathname === '/api/auth/login') {
    const body = await parseJsonBody(req);
    const check = validateLoginInput(body);
    if (!check.valid) {
      return sendError(res, 400, check.error);
    }

    const { email, password } = check.value;
    const user = db.prepare(`
      SELECT u.*, d.name AS department_name, d.code AS department_code
      FROM users u
      LEFT JOIN departments d ON d.id = u.department_id
      WHERE u.email = ?
    `).get(email);

    if (!user || !verifyPassword(password, user.password_hash)) {
      return sendError(res, 401, 'Invalid email ya password. Kripya dobara check karein.');
    }

    if (!user.is_active) {
      return sendError(res, 403, 'Yeh account disabled hai. Admin se contact karein.');
    }

    const token = signJwt({ sub: user.id, role: user.role, email: user.email });
    return sendJson(res, 200, {
      success: true,
      message: 'Login successful!',
      token,
      user: formatUserRow(user)
    });
  }

  // GET /api/auth/me
  if (req.method === 'GET' && pathname === '/api/auth/me') {
    const user = requireAuth(req, res, db);
    if (!user) return true;
    return sendJson(res, 200, { success: true, user });
  }

  // POST /api/auth/logout (stateless JWT — client clears token)
  if (req.method === 'POST' && pathname === '/api/auth/logout') {
    return sendJson(res, 200, { success: true, message: 'Logged out successfully.' });
  }

  return false;
}

module.exports = { handleAuthRoutes };
