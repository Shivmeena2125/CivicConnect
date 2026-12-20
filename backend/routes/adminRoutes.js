/**
 * CivicConnect — Admin Management & Analytics Routes (ROLE_ADMIN ONLY)
 *
 * GET   /api/admin/overview       — Aggregated analytics (status, category, dept, resolution rate, recent logs)
 * GET   /api/admin/users          — List staff & citizen accounts (password hashes excluded)
 * POST  /api/admin/departments    — Create a new municipal department
 * POST  /api/admin/staff          — Create a new department staff account
 * PATCH /api/admin/staff/:id      — Activate/deactivate or reassign staff department
 * POST  /api/admin/reset-demo     — Reset database & uploads back to fresh demo seed state
 */

const CONFIG = require('../config');
const { sendJson, sendError, parseJsonBody } = require('../utils/http');
const { validateDepartmentInput, validateCreateStaffInput } = require('../utils/validators');
const { hashPassword, requireRole } = require('../middleware/auth');
const { resetDemoDatabase } = require('../db/database');
const { computeStatsForWhere } = require('./complaintRoutes');

async function handleAdminRoutes(req, res, pathname, db) {
  if (!pathname.startsWith('/api/admin/')) return false;

  const admin = requireRole(req, res, db, [CONFIG.ROLES.ADMIN]);
  if (!admin) return true;

  // GET /api/admin/overview
  if (req.method === 'GET' && pathname === '/api/admin/overview') {
    const stats = computeStatsForWhere(db, '', []);
    const activeDenom = stats.total - stats.rejected;
    const resolutionRate = activeDenom > 0
      ? Math.round((stats.resolved / activeDenom) * 100)
      : 0;

    const unassignedCount = Number(
      db.prepare(`SELECT COUNT(*) AS cnt FROM complaints WHERE assigned_department_id IS NULL AND status != 'Rejected'`).get().cnt
    );

    const byCategory = db.prepare(`
      SELECT category, COUNT(*) AS cnt
      FROM complaints
      GROUP BY category
      ORDER BY cnt DESC
    `).all().map((r) => ({ category: r.category, count: Number(r.cnt) }));

    const byDepartment = db.prepare(`
      SELECT d.id, d.name, d.code,
             COUNT(c.id) AS total,
             SUM(CASE WHEN c.status = 'Resolved' THEN 1 ELSE 0 END) AS resolved,
             SUM(CASE WHEN c.status IN ('Assigned', 'In Progress') THEN 1 ELSE 0 END) AS active
      FROM departments d
      LEFT JOIN complaints c ON c.assigned_department_id = d.id
      GROUP BY d.id
      ORDER BY total DESC, d.name ASC
    `).all().map((r) => ({
      id: r.id,
      name: r.name,
      code: r.code,
      total: Number(r.total || 0),
      resolved: Number(r.resolved || 0),
      active: Number(r.active || 0)
    }));

    const userCounts = db.prepare(`
      SELECT role, COUNT(*) AS cnt FROM users WHERE is_active = 1 GROUP BY role
    `).all();
    const citizensCount = Number(userCounts.find((u) => u.role === CONFIG.ROLES.CITIZEN)?.cnt || 0);
    const staffCount = Number(userCounts.find((u) => u.role === CONFIG.ROLES.STAFF)?.cnt || 0);

    const recentLogs = db.prepare(`
      SELECT l.id, l.complaint_id, l.changed_by_name, l.changed_by_role,
             l.previous_status, l.new_status, l.remarks, l.created_at,
             c.title AS complaint_title
      FROM complaint_status_logs l
      LEFT JOIN complaints c ON c.id = l.complaint_id
      ORDER BY l.created_at DESC, l.id DESC
      LIMIT 12
    `).all().map((l) => ({
      id: l.id,
      complaintId: l.complaint_id,
      complaintTitle: l.complaint_title || '',
      changedByName: l.changed_by_name,
      changedByRole: l.changed_by_role,
      previousStatus: l.previous_status,
      newStatus: l.new_status,
      remarks: l.remarks,
      createdAt: l.created_at
    }));

    return sendJson(res, 200, {
      success: true,
      data: {
        stats: { ...stats, unassigned: unassignedCount, resolutionRate },
        users: { citizens: citizensCount, staff: staffCount },
        byCategory,
        byDepartment,
        recentLogs
      }
    });
  }

  // GET /api/admin/users
  if (req.method === 'GET' && pathname === '/api/admin/users') {
    const users = db.prepare(`
      SELECT u.id, u.full_name, u.email, u.phone_number, u.role, u.department_id,
             u.is_active, u.created_at,
             d.name AS department_name, d.code AS department_code,
             (SELECT COUNT(*) FROM complaints c WHERE c.assigned_staff_id = u.id AND c.status IN ('Assigned', 'In Progress')) AS active_tasks,
             (SELECT COUNT(*) FROM complaints c WHERE c.assigned_staff_id = u.id AND c.status = 'Resolved') AS resolved_tasks,
             (SELECT COUNT(*) FROM complaints c WHERE c.citizen_id = u.id) AS submitted_complaints
      FROM users u
      LEFT JOIN departments d ON d.id = u.department_id
      ORDER BY
        CASE u.role
          WHEN 'ROLE_ADMIN' THEN 1
          WHEN 'ROLE_STAFF' THEN 2
          ELSE 3
        END,
        u.full_name ASC
    `).all().map((u) => ({
      id: u.id,
      fullName: u.full_name,
      email: u.email,
      phone: u.phone_number,
      role: u.role,
      departmentId: u.department_id,
      departmentName: u.department_name || null,
      departmentCode: u.department_code || null,
      isActive: Boolean(u.is_active),
      activeTasks: Number(u.active_tasks || 0),
      resolvedTasks: Number(u.resolved_tasks || 0),
      submittedComplaints: Number(u.submitted_complaints || 0),
      createdAt: u.created_at
    }));

    return sendJson(res, 200, { success: true, data: users });
  }

  // POST /api/admin/departments
  if (req.method === 'POST' && pathname === '/api/admin/departments') {
    const body = await parseJsonBody(req);
    const check = validateDepartmentInput(body);
    if (!check.valid) return sendError(res, 400, check.error);

    const { name, code, headOfficerName, contactEmail } = check.value;
    const dup = db.prepare('SELECT id FROM departments WHERE LOWER(name) = LOWER(?) OR code = ?').get(name, code);
    if (dup) {
      return sendError(res, 409, 'Is naam ya code ka department pehle se exist karta hai.');
    }

    const now = new Date().toISOString();
    const resInsert = db.prepare(`
      INSERT INTO departments (name, code, head_officer_name, contact_email, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(name, code, headOfficerName, contactEmail, now);

    return sendJson(res, 201, {
      success: true,
      message: `Department "${name}" created.`,
      data: {
        id: Number(resInsert.lastInsertRowid),
        name,
        code,
        headOfficerName,
        contactEmail,
        createdAt: now
      }
    });
  }

  // POST /api/admin/staff
  if (req.method === 'POST' && pathname === '/api/admin/staff') {
    const body = await parseJsonBody(req);
    const check = validateCreateStaffInput(body);
    if (!check.valid) return sendError(res, 400, check.error);

    const { fullName, email, phone, password, departmentId } = check.value;
    const dept = db.prepare('SELECT id, name, code FROM departments WHERE id = ?').get(departmentId);
    if (!dept) {
      return sendError(res, 404, 'Selected department exist nahi karta.');
    }

    const dup = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (dup) {
      return sendError(res, 409, 'Is email address se user pehle se registered hai.');
    }

    const now = new Date().toISOString();
    const result = db.prepare(`
      INSERT INTO users (full_name, email, phone_number, password_hash, role, department_id, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
    `).run(fullName, email, phone, hashPassword(password), CONFIG.ROLES.STAFF, departmentId, now, now);

    return sendJson(res, 201, {
      success: true,
      message: `Staff member "${fullName}" added to ${dept.name}.`,
      data: {
        id: Number(result.lastInsertRowid),
        fullName,
        email,
        phone,
        role: CONFIG.ROLES.STAFF,
        departmentId,
        departmentName: dept.name,
        departmentCode: dept.code,
        isActive: true,
        createdAt: now
      }
    });
  }

  // PATCH /api/admin/staff/:id
  const staffMatch = pathname.match(/^\/api\/admin\/staff\/(\d+)$/);
  if (req.method === 'PATCH' && staffMatch) {
    const staffId = Number(staffMatch[1]);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(staffId);
    if (!user || user.role !== CONFIG.ROLES.STAFF) {
      return sendError(res, 404, 'Staff member not found.');
    }

    const body = await parseJsonBody(req);
    const isActive = typeof body.isActive === 'boolean' ? (body.isActive ? 1 : 0) : user.is_active;
    let deptId = user.department_id;
    if (body.departmentId !== undefined) {
      const candidateDept = db.prepare('SELECT id FROM departments WHERE id = ?').get(Number(body.departmentId));
      if (!candidateDept) {
        return sendError(res, 404, 'Selected department not found.');
      }
      deptId = candidateDept.id;
    }

    const now = new Date().toISOString();
    db.prepare(`
      UPDATE users SET is_active = ?, department_id = ?, updated_at = ? WHERE id = ?
    `).run(isActive, deptId, now, staffId);

    return sendJson(res, 200, {
      success: true,
      message: `Staff account updated (${isActive ? 'Active' : 'Disabled'}).`
    });
  }

  // POST /api/admin/reset-demo
  if (req.method === 'POST' && pathname === '/api/admin/reset-demo') {
    resetDemoDatabase(db);
    return sendJson(res, 200, {
      success: true,
      message: 'Database fresh demo data par reset ho gaya hai.'
    });
  }

  return false;
}

module.exports = { handleAdminRoutes };
