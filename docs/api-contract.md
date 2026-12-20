# CivicConnect v2.0 — Implemented REST API Contract

All endpoints below are **LIVE and implemented** in `backend/routes/*.js` and served on `http://localhost:3000/api/*`.

---

## 1. Health & Public Metadata

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/health` | Public | Server & SQLite database health check |
| `GET` | `/api/departments` | Public | List departments with active staff & complaint counts |

---

## 2. Authentication (`/api/auth/*`)

| Method | Endpoint | Access | Body | Response |
|---|---|---|---|---|
| `POST` | `/api/auth/register` | Public | `{ fullName, email, phone?, password }` | `201 Created` `{ token, user }` *(Always `ROLE_CITIZEN`)* |
| `POST` | `/api/auth/login` | Public | `{ email, password }` | `200 OK` `{ token, user }` |
| `GET` | `/api/auth/me` | Authenticated | Header: `Authorization: Bearer <token>` | `200 OK` `{ user }` |
| `POST` | `/api/auth/logout` | Public | — | `200 OK` *(Client clears token)* |

---

## 3. Complaints & Workflow (`/api/complaints/*`, `/api/staff/*`)

| Method | Endpoint | Access (RBAC) | Notes |
|---|---|---|---|
| `GET` | `/api/complaints` | Public (or Auth for `?mine=true`) | Query filters: `search`, `category`, `status`, `priority`, `departmentId`, `mine` |
| `GET` | `/api/complaints/stats` | Public (or Auth for `?mine=true`) | Returns `{ total, pending, assigned, inProgress, resolved, rejected }` |
| `GET` | `/api/complaints/:id` | Public | Single complaint + joined dept/staff/citizen names + `statusHistory` |
| `GET` | `/api/complaints/:id/status-history` | Public | Chronological audit log array |
| `POST` | `/api/complaints` | `ROLE_CITIZEN` or `ROLE_ADMIN` | Accepts `multipart/form-data` (with optional `photo` file) OR JSON |
| `PATCH` | `/api/complaints/:id/assign` | **`ROLE_ADMIN` only** | Body: `{ departmentId, staffId?, priority?, remarks? }` — moves `Pending` → `Assigned` |
| `PATCH` | `/api/complaints/:id/status` | **`ROLE_STAFF` (own dept)** or `ROLE_ADMIN` | Accepts `multipart/form-data` (optional `resolutionPhoto`) OR JSON; requires `remarks` (≥5 chars) for `Resolved`/`Rejected` |
| `DELETE` | `/api/complaints/:id` | **`ROLE_ADMIN` only** | Deletes DB record and removes uploaded photo files from disk |
| `GET` | `/api/staff/complaints` | **`ROLE_STAFF`** or `ROLE_ADMIN` | Server enforces department isolation for staff; supports `search`, `status`, `priority`, `assignedToMe=true` |

---

## 4. Admin Management & Analytics (`/api/admin/*`) — **`ROLE_ADMIN` ONLY**

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/admin/overview` | Status counts, unassigned count, resolution rate %, category breakdown, dept workload, last 12 audit logs |
| `GET` | `/api/admin/users` | All staff officers (with active/resolved task counts) & citizens (password hashes NEVER returned) |
| `POST` | `/api/admin/departments` | Create a new department `{ name, code, headOfficerName?, contactEmail? }` |
| `POST` | `/api/admin/staff` | Create new `ROLE_STAFF` officer `{ fullName, email, phone?, departmentId, password }` |
| `PATCH` | `/api/admin/staff/:id` | Update staff `{ isActive?, departmentId? }` |
| `POST` | `/api/admin/reset-demo` | Resets SQLite DB & cleans uploaded test photos back to fresh seeded state |

---

## 5. Uploaded Media Files

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/uploads/<filename>` | Safely serves evidence & resolution proof photos from `backend/uploads/` |

---

## 6. Error Status Codes

- `200 OK` — Successful read/update/delete
- `201 Created` — Resource created (user, complaint, department, staff)
- `400 Bad Request` — Validation error or invalid/disguised image upload
- `401 Unauthorized` — Missing, expired, or invalid JWT token / wrong login credentials
- `403 Forbidden` — Authenticated user lacks required role or department ownership
- `404 Not Found` — Complaint, department, staff member, or endpoint does not exist
- `409 Conflict` — Duplicate email or department name/code
- `413 Payload Too Large` — Request body exceeded upload safety limit
- `500 Internal Server Error` — Unexpected server error
