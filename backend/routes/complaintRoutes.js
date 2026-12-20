/**
 * CivicConnect — Complaints & Staff Workflow Routes
 *
 * GET    /api/departments                     — Public list of departments
 * GET    /api/complaints                      — List/search/filter complaints
 * GET    /api/complaints/stats                — Aggregated status counts
 * GET    /api/complaints/:id                  — Single complaint detail
 * GET    /api/complaints/:id/status-history   — Chronological audit trail
 * POST   /api/complaints                      — Create complaint (+ optional photo upload)
 * PATCH  /api/complaints/:id/assign           — Admin assigns department, staff & priority
 * PATCH  /api/complaints/:id/status           — Staff (own dept) or Admin updates status (+ optional proof photo)
 * DELETE /api/complaints/:id                  — Admin deletes complaint
 * GET    /api/staff/complaints                — Staff queue (ONLY their own department)
 */

const CONFIG = require('../config');
const {
  sendJson,
  sendError,
  parseRequestBody,
  parseJsonBody,
  saveUploadedImageBuffer,
  saveUploadedImageDataUrl,
  deleteUploadedPhotoByUrl
} = require('../utils/http');
const { validateComplaintInput } = require('../utils/validators');
const { getAuthenticatedUser, requireAuth, requireRole } = require('../middleware/auth');

const COMPLAINT_SELECT = `
  SELECT
    c.id,
    c.citizen_id,
    cu.full_name AS citizen_name,
    cu.email AS citizen_email,
    c.title,
    c.category,
    c.priority,
    c.location,
    c.description,
    c.status,
    c.photo_url,
    c.resolution_photo_url,
    c.assigned_department_id,
    d.name AS department_name,
    d.code AS department_code,
    c.assigned_staff_id,
    su.full_name AS staff_name,
    su.email AS staff_email,
    c.latest_remark,
    c.created_at,
    c.updated_at
  FROM complaints c
  LEFT JOIN users cu ON cu.id = c.citizen_id
  LEFT JOIN departments d ON d.id = c.assigned_department_id
  LEFT JOIN users su ON su.id = c.assigned_staff_id
`;

function mapComplaint(row) {
  if (!row) return null;
  return {
    id: row.id,
    citizenId: row.citizen_id,
    citizenName: row.citizen_name || 'Citizen',
    citizenEmail: row.citizen_email || null,
    title: row.title,
    category: row.category,
    priority: row.priority,
    location: row.location,
    description: row.description,
    status: row.status,
    photoUrl: row.photo_url || null,
    resolutionPhotoUrl: row.resolution_photo_url || null,
    assignedDepartmentId: row.assigned_department_id || null,
    departmentName: row.department_name || null,
    departmentCode: row.department_code || null,
    assignedStaffId: row.assigned_staff_id || null,
    staffName: row.staff_name || null,
    staffEmail: row.staff_email || null,
    latestRemark: row.latest_remark || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function generateComplaintId(db) {
  const year = new Date().getFullYear();
  for (let i = 0; i < 100; i++) {
    const num = Math.floor(1000 + Math.random() * 9000);
    const id = `CC-${year}-${num}`;
    const exists = db.prepare('SELECT 1 FROM complaints WHERE id = ?').get(id);
    if (!exists) return id;
  }
  return `CC-${year}-${Date.now().toString().slice(-5)}`;
}

function computeStatsForWhere(db, whereClause, params) {
  const rows = db.prepare(`
    SELECT status, COUNT(*) AS cnt
    FROM complaints c
    ${whereClause}
    GROUP BY status
  `).all(...params);

  const stats = {
    total: 0,
    pending: 0,
    assigned: 0,
    inProgress: 0,
    resolved: 0,
    rejected: 0
  };

  for (const r of rows) {
    const cnt = Number(r.cnt);
    stats.total += cnt;
    if (r.status === 'Pending') stats.pending = cnt;
    else if (r.status === 'Assigned') stats.assigned = cnt;
    else if (r.status === 'In Progress') stats.inProgress = cnt;
    else if (r.status === 'Resolved') stats.resolved = cnt;
    else if (r.status === 'Rejected') stats.rejected = cnt;
  }
  return stats;
}

function buildFilterQuery(searchParams, extraConditions = [], extraParams = []) {
  const conditions = [...extraConditions];
  const params = [...extraParams];

  const search = (searchParams.get('search') || '').trim().toLowerCase();
  if (search) {
    const like = `%${search}%`;
    conditions.push(`(
      LOWER(c.id) LIKE ? OR
      LOWER(c.title) LIKE ? OR
      LOWER(c.category) LIKE ? OR
      LOWER(c.location) LIKE ? OR
      LOWER(c.description) LIKE ? OR
      LOWER(COALESCE(d.name, '')) LIKE ? OR
      LOWER(COALESCE(su.full_name, '')) LIKE ?
    )`);
    params.push(like, like, like, like, like, like, like);
  }

  const category = (searchParams.get('category') || '').trim();
  if (category && category !== 'All') {
    conditions.push('c.category = ?');
    params.push(category);
  }

  const status = (searchParams.get('status') || '').trim();
  if (status && status !== 'All') {
    conditions.push('c.status = ?');
    params.push(status);
  }

  const priority = (searchParams.get('priority') || '').trim();
  if (priority && priority !== 'All') {
    conditions.push('c.priority = ?');
    params.push(priority);
  }

  const deptId = searchParams.get('departmentId');
  if (deptId && deptId !== 'All') {
    if (deptId === 'unassigned') {
      conditions.push('c.assigned_department_id IS NULL');
    } else if (!Number.isNaN(Number(deptId))) {
      conditions.push('c.assigned_department_id = ?');
      params.push(Number(deptId));
    }
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  return { whereClause, params };
}

function fetchComplaintById(db, id) {
  const row = db.prepare(`${COMPLAINT_SELECT} WHERE LOWER(c.id) = LOWER(?)`).get(id);
  return mapComplaint(row);
}

function fetchStatusHistory(db, id) {
  return db.prepare(`
    SELECT id, complaint_id, changed_by_user_id, changed_by_name, changed_by_role,
           previous_status, new_status, remarks, created_at
    FROM complaint_status_logs
    WHERE LOWER(complaint_id) = LOWER(?)
    ORDER BY created_at ASC, id ASC
  `).all(id).map((r) => ({
    id: r.id,
    complaintId: r.complaint_id,
    changedByUserId: r.changed_by_user_id,
    changedByName: r.changed_by_name,
    changedByRole: r.changed_by_role,
    previousStatus: r.previous_status,
    newStatus: r.new_status,
    remarks: r.remarks,
    createdAt: r.created_at
  }));
}

async function handleComplaintRoutes(req, res, pathname, searchParams, db) {
  // GET /api/departments (public list for dropdowns & display)
  if (req.method === 'GET' && pathname === '/api/departments') {
    const departments = db.prepare(`
      SELECT d.id, d.name, d.code, d.head_officer_name, d.contact_email, d.created_at,
             (SELECT COUNT(*) FROM users u WHERE u.department_id = d.id AND u.role = 'ROLE_STAFF' AND u.is_active = 1) AS active_staff_count,
             (SELECT COUNT(*) FROM complaints c WHERE c.assigned_department_id = d.id) AS complaint_count
      FROM departments d
      ORDER BY d.name ASC
    `).all().map((d) => ({
      id: d.id,
      name: d.name,
      code: d.code,
      headOfficerName: d.head_officer_name,
      contactEmail: d.contact_email,
      activeStaffCount: Number(d.active_staff_count),
      complaintCount: Number(d.complaint_count),
      createdAt: d.created_at
    }));
    return sendJson(res, 200, { success: true, data: departments });
  }

  // GET /api/complaints/stats
  if (req.method === 'GET' && pathname === '/api/complaints/stats') {
    const extraCond = [];
    const extraParams = [];

    if (searchParams.get('mine') === 'true') {
      const user = requireAuth(req, res, db);
      if (!user) return true;
      extraCond.push('c.citizen_id = ?');
      extraParams.push(user.id);
    }

    const { whereClause, params } = buildFilterQuery(searchParams, extraCond, extraParams);
    const stats = computeStatsForWhere(db, whereClause, params);
    return sendJson(res, 200, { success: true, data: stats });
  }

  // GET /api/staff/complaints (STRICT: Staff sees only their own department!)
  if (req.method === 'GET' && pathname === '/api/staff/complaints') {
    const user = requireRole(req, res, db, [CONFIG.ROLES.STAFF, CONFIG.ROLES.ADMIN]);
    if (!user) return true;

    const extraCond = [];
    const extraParams = [];

    if (user.role === CONFIG.ROLES.STAFF) {
      if (!user.departmentId) {
        return sendJson(res, 200, {
          success: true,
          data: [],
          stats: { total: 0, pending: 0, assigned: 0, inProgress: 0, resolved: 0, rejected: 0 }
        });
      }
      extraCond.push('c.assigned_department_id = ?');
      extraParams.push(user.departmentId);
    }

    const onlyMine = searchParams.get('assignedToMe') === 'true';
    if (onlyMine) {
      extraCond.push('c.assigned_staff_id = ?');
      extraParams.push(user.id);
    }

    const { whereClause, params } = buildFilterQuery(searchParams, extraCond, extraParams);
    const rows = db.prepare(`
      ${COMPLAINT_SELECT}
      ${whereClause}
      ORDER BY
        CASE c.priority
          WHEN 'Critical' THEN 1
          WHEN 'High' THEN 2
          WHEN 'Medium' THEN 3
          ELSE 4
        END,
        c.created_at DESC
    `).all(...params);

    const deptWhere = user.role === CONFIG.ROLES.STAFF ? 'WHERE c.assigned_department_id = ?' : '';
    const deptParams = user.role === CONFIG.ROLES.STAFF ? [user.departmentId] : [];
    const stats = computeStatsForWhere(db, deptWhere, deptParams);

    return sendJson(res, 200, {
      success: true,
      data: rows.map(mapComplaint),
      stats,
      department: user.departmentId
        ? { id: user.departmentId, name: user.departmentName, code: user.departmentCode }
        : null
    });
  }

  // GET /api/complaints
  if (req.method === 'GET' && pathname === '/api/complaints') {
    const extraCond = [];
    const extraParams = [];

    if (searchParams.get('mine') === 'true') {
      const user = requireAuth(req, res, db);
      if (!user) return true;
      extraCond.push('c.citizen_id = ?');
      extraParams.push(user.id);
    }

    const { whereClause, params } = buildFilterQuery(searchParams, extraCond, extraParams);
    const rows = db.prepare(`
      ${COMPLAINT_SELECT}
      ${whereClause}
      ORDER BY c.created_at DESC
    `).all(...params);

    return sendJson(res, 200, {
      success: true,
      data: rows.map(mapComplaint),
      count: rows.length
    });
  }

  // POST /api/complaints (supports multipart/form-data AND JSON)
  if (req.method === 'POST' && pathname === '/api/complaints') {
    const user = requireRole(req, res, db, [CONFIG.ROLES.CITIZEN, CONFIG.ROLES.ADMIN]);
    if (!user) return true;

    const { fields, files } = await parseRequestBody(req);
    const check = validateComplaintInput(fields);
    if (!check.valid) {
      return sendError(res, 400, check.error);
    }

    let photoUrl = null;
    if (files.photo) {
      const uploadRes = saveUploadedImageBuffer(files.photo.buffer, files.photo.mimeType);
      if (uploadRes.error) {
        return sendError(res, 400, uploadRes.error);
      }
      photoUrl = uploadRes.url;
    } else if (fields.photoDataUrl) {
      const uploadRes = saveUploadedImageDataUrl(fields.photoDataUrl);
      if (uploadRes && uploadRes.error) {
        return sendError(res, 400, uploadRes.error);
      }
      photoUrl = uploadRes ? uploadRes.url : null;
    }

    const { title, category, location, description, priority } = check.value;
    const id = generateComplaintId(db);
    const now = new Date().toISOString();
    const initialRemark = 'Complaint submitted by citizen and awaiting Admin assignment.';

    db.prepare(`
      INSERT INTO complaints (
        id, citizen_id, title, category, priority, location, description,
        status, photo_url, latest_remark, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?, ?, ?)
    `).run(id, user.id, title, category, priority, location, description, photoUrl, initialRemark, now, now);

    db.prepare(`
      INSERT INTO complaint_status_logs (
        complaint_id, changed_by_user_id, changed_by_name, changed_by_role,
        previous_status, new_status, remarks, created_at
      ) VALUES (?, ?, ?, ?, NULL, 'Pending', ?, ?)
    `).run(id, user.id, user.fullName, user.role, 'Complaint registered via Citizen Portal.', now);

    const created = fetchComplaintById(db, id);
    return sendJson(res, 201, {
      success: true,
      message: `Complaint successfully registered! Assigned ID: ${id}`,
      data: created
    });
  }

  // GET /api/complaints/:id/status-history
  const historyMatch = pathname.match(/^\/api\/complaints\/([^/]+)\/status-history$/);
  if (req.method === 'GET' && historyMatch) {
    const id = decodeURIComponent(historyMatch[1]);
    const existing = db.prepare('SELECT id FROM complaints WHERE LOWER(id) = LOWER(?)').get(id);
    if (!existing) {
      return sendError(res, 404, 'Complaint not found.');
    }
    const history = fetchStatusHistory(db, existing.id);
    return sendJson(res, 200, { success: true, data: history });
  }

  // PATCH /api/complaints/:id/assign (Admin ONLY)
  const assignMatch = pathname.match(/^\/api\/complaints\/([^/]+)\/assign$/);
  if (req.method === 'PATCH' && assignMatch) {
    const admin = requireRole(req, res, db, [CONFIG.ROLES.ADMIN]);
    if (!admin) return true;

    const id = decodeURIComponent(assignMatch[1]);
    const complaint = db.prepare('SELECT * FROM complaints WHERE LOWER(id) = LOWER(?)').get(id);
    if (!complaint) {
      return sendError(res, 404, 'Complaint not found.');
    }

    const body = await parseJsonBody(req);
    const departmentId = Number(body.departmentId);
    if (!Number.isInteger(departmentId) || departmentId <= 0) {
      return sendError(res, 400, 'Kripya ek valid department select karein.');
    }

    const dept = db.prepare('SELECT * FROM departments WHERE id = ?').get(departmentId);
    if (!dept) {
      return sendError(res, 404, 'Selected department database me nahi mila.');
    }

    let staffId = null;
    let staffName = null;
    if (body.staffId !== undefined && body.staffId !== null && body.staffId !== '') {
      const candidateId = Number(body.staffId);
      const staff = db.prepare(`
        SELECT id, full_name, role, department_id, is_active
        FROM users WHERE id = ?
      `).get(candidateId);

      if (!staff || staff.role !== CONFIG.ROLES.STAFF) {
        return sendError(res, 400, 'Invalid staff member selected.');
      }
      if (!staff.is_active) {
        return sendError(res, 400, 'Selected staff member account disabled hai.');
      }
      if (staff.department_id !== departmentId) {
        return sendError(res, 400, 'Selected staff member us department se belong nahi karta.');
      }
      staffId = staff.id;
      staffName = staff.full_name;
    }

    const priority = body.priority && CONFIG.PRIORITIES.includes(body.priority)
      ? body.priority
      : complaint.priority;

    const newStatus = complaint.status === 'Pending' || complaint.status === 'Rejected'
      ? 'Assigned'
      : complaint.status;

    const remarks = String(body.remarks || '').trim() ||
      `Assigned to ${dept.name}${staffName ? ` (${staffName})` : ''}.`;

    const now = new Date().toISOString();
    db.prepare(`
      UPDATE complaints
      SET assigned_department_id = ?,
          assigned_staff_id = ?,
          priority = ?,
          status = ?,
          latest_remark = ?,
          updated_at = ?
      WHERE id = ?
    `).run(departmentId, staffId, priority, newStatus, remarks, now, complaint.id);

    db.prepare(`
      INSERT INTO complaint_status_logs (
        complaint_id, changed_by_user_id, changed_by_name, changed_by_role,
        previous_status, new_status, remarks, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(complaint.id, admin.id, admin.fullName, admin.role, complaint.status, newStatus, remarks, now);

    return sendJson(res, 200, {
      success: true,
      message: `Complaint ${complaint.id} assigned to ${dept.name}${staffName ? ` (${staffName})` : ''}.`,
      data: fetchComplaintById(db, complaint.id)
    });
  }

  // PATCH /api/complaints/:id/status (Staff for OWN dept OR Admin)
  const statusMatch = pathname.match(/^\/api\/complaints\/([^/]+)\/status$/);
  if (req.method === 'PATCH' && statusMatch) {
    const user = requireRole(req, res, db, [CONFIG.ROLES.STAFF, CONFIG.ROLES.ADMIN]);
    if (!user) return true;

    const id = decodeURIComponent(statusMatch[1]);
    const complaint = db.prepare('SELECT * FROM complaints WHERE LOWER(id) = LOWER(?)').get(id);
    if (!complaint) {
      return sendError(res, 404, 'Complaint not found.');
    }

    // Strict RBAC: Department Staff can ONLY update complaints assigned to THEIR department!
    if (user.role === CONFIG.ROLES.STAFF) {
      if (!user.departmentId || complaint.assigned_department_id !== user.departmentId) {
        return sendError(res, 403, 'Aap sirf apne department ko assigned complaints ka status update kar sakte hain.');
      }
    }

    const { fields, files } = await parseRequestBody(req);
    const newStatus = String(fields.status || '').trim();
    const remarks = String(fields.remarks || '').trim();

    if (!CONFIG.STATUSES.includes(newStatus)) {
      return sendError(res, 400, `Invalid status. Allowed: ${CONFIG.STATUSES.join(', ')}`);
    }

    if ((newStatus === 'Resolved' || newStatus === 'Rejected') && remarks.length < 5) {
      return sendError(res, 400, `${newStatus} mark karne ke liye kam se kam 5 characters ka remark required hai.`);
    }

    // Optional resolution proof photo
    let resolutionPhotoUrl = complaint.resolution_photo_url;
    if (files.resolutionPhoto) {
      const uploadRes = saveUploadedImageBuffer(files.resolutionPhoto.buffer, files.resolutionPhoto.mimeType);
      if (uploadRes.error) {
        return sendError(res, 400, uploadRes.error);
      }
      if (complaint.resolution_photo_url) deleteUploadedPhotoByUrl(complaint.resolution_photo_url);
      resolutionPhotoUrl = uploadRes.url;
    } else if (fields.resolutionPhotoDataUrl) {
      const uploadRes = saveUploadedImageDataUrl(fields.resolutionPhotoDataUrl);
      if (uploadRes && uploadRes.error) {
        return sendError(res, 400, uploadRes.error);
      }
      if (uploadRes) {
        if (complaint.resolution_photo_url) deleteUploadedPhotoByUrl(complaint.resolution_photo_url);
        resolutionPhotoUrl = uploadRes.url;
      }
    }

    const finalRemark = remarks || `Status changed from ${complaint.status} to ${newStatus}.`;
    const now = new Date().toISOString();

    // Auto-assign the acting staff member if department had no individual officer selected yet
    const assignedStaffId = complaint.assigned_staff_id || (user.role === CONFIG.ROLES.STAFF ? user.id : null);

    db.prepare(`
      UPDATE complaints
      SET status = ?,
          latest_remark = ?,
          resolution_photo_url = ?,
          assigned_staff_id = ?,
          updated_at = ?
      WHERE id = ?
    `).run(newStatus, finalRemark, resolutionPhotoUrl, assignedStaffId, now, complaint.id);

    db.prepare(`
      INSERT INTO complaint_status_logs (
        complaint_id, changed_by_user_id, changed_by_name, changed_by_role,
        previous_status, new_status, remarks, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(complaint.id, user.id, user.fullName, user.role, complaint.status, newStatus, finalRemark, now);

    return sendJson(res, 200, {
      success: true,
      message: `Complaint ${complaint.id} status updated to "${newStatus}".`,
      data: fetchComplaintById(db, complaint.id)
    });
  }

  // GET /api/complaints/:id
  const singleMatch = pathname.match(/^\/api\/complaints\/([^/]+)$/);
  if (singleMatch) {
    const id = decodeURIComponent(singleMatch[1]);

    if (req.method === 'GET') {
      const complaint = fetchComplaintById(db, id);
      if (!complaint) {
        return sendError(res, 404, 'Complaint not found.');
      }
      const history = fetchStatusHistory(db, complaint.id);
      return sendJson(res, 200, {
        success: true,
        data: { ...complaint, statusHistory: history }
      });
    }

    if (req.method === 'DELETE') {
      const admin = requireRole(req, res, db, [CONFIG.ROLES.ADMIN]);
      if (!admin) return true;

      const existing = db.prepare('SELECT id, photo_url, resolution_photo_url FROM complaints WHERE LOWER(id) = LOWER(?)').get(id);
      if (!existing) {
        return sendError(res, 404, 'Complaint not found.');
      }

      deleteUploadedPhotoByUrl(existing.photo_url);
      deleteUploadedPhotoByUrl(existing.resolution_photo_url);
      db.prepare('DELETE FROM complaints WHERE id = ?').run(existing.id);

      return sendJson(res, 200, {
        success: true,
        message: `Complaint ${existing.id} deleted permanently.`
      });
    }
  }

  return false;
}

module.exports = {
  handleComplaintRoutes,
  computeStatsForWhere
};
