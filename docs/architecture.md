# CivicConnect v2.0 — Complete Full-Stack Architecture

## 1. System Overview

**CivicConnect** is a complete end-to-end **Smart Public Issue Reporting & Resolution System** connecting three live portals to one shared backend server and relational database:

1. **Citizen Dashboard (`/`)** — Public issue feed, personal complaints view, new complaint form with photo evidence upload, priority selection, live search/filters, and chronological tracking timeline.
2. **Admin Portal (`/admin`)** — City-wide analytics & resolution rate, recent audit trail, complaints table, assignment of Department + Staff Officer + Priority, department CRUD, staff CRUD + account toggle, complaint deletion, and demo DB reset.
3. **Department Staff Portal (`/staff`)** — Department-isolated work queue (enforced by server-side RBAC), priority sorting, status transitions (`Assigned` → `In Progress` → `Resolved` / `Rejected`), mandatory remarks on resolve/reject, and optional resolution proof photo upload.
4. **Authentication Page (`/login`)** — Citizen registration (forced `ROLE_CITIZEN`), login for all roles, and clearly labeled quick-fill demo accounts for testing.

---

## 2. Full-Stack Architecture Diagram

```mermaid
flowchart TD
    subgraph Client["Frontend Layer (HTML5 + CSS3 + Vanilla JS ES Modules)"]
        CitizenUI["Citizen Dashboard\n(frontend/index.html + app.js)"]
        AdminUI["Admin Portal\n(frontend/admin.html + adminApp.js)"]
        StaffUI["Staff Portal\n(frontend/staff.html + staffApp.js)"]
        LoginUI["Login / Register\n(frontend/login.html + loginApp.js)"]
        Services["Service Layer\n(apiClient.js, authService.js, complaintService.js)"]
    end

    subgraph Backend["Backend Layer (Node.js v24 Zero-Dependency REST Server)"]
        Server["HTTP Router & Static Server\n(backend/server.js)"]
        AuthMW["JWT + scrypt + RBAC Middleware\n(backend/middleware/auth.js)"]
        AuthR["Auth Routes\n(authRoutes.js)"]
        CompR["Complaint & Staff Routes\n(complaintRoutes.js)"]
        AdminR["Admin & Analytics Routes\n(adminRoutes.js)"]
        UploadUtil["Multipart Parser & Magic-Byte Validator\n(backend/utils/http.js)"]
    end

    subgraph Storage["Persistence Layer"]
        DB["SQLite Relational Database\n(backend/db/civicconnect.db via node:sqlite)"]
        Disk["Photo Storage on Disk\n(backend/uploads/)"]
    end

    CitizenUI --> Services
    AdminUI --> Services
    StaffUI --> Services
    LoginUI --> Services

    Services -->|"fetch() + Bearer JWT / FormData"| Server
    Server --> AuthMW
    Server --> AuthR
    Server --> CompR
    Server --> AdminR
    CompR --> UploadUtil

    AuthR --> DB
    CompR --> DB
    AdminR --> DB
    UploadUtil --> Disk
```

---

## 3. Connected End-to-End Complaint Lifecycle

```mermaid
sequenceDiagram
    autonumber
    actor Citizen
    participant API as Backend REST API
    participant DB as SQLite DB
    participant Disk as backend/uploads/
    actor Admin
    actor Staff

    Citizen->>API: POST /api/complaints (FormData + Evidence Photo)
    API->>Disk: Validate magic bytes & save photo
    API->>DB: INSERT complaint (status: Pending) + status_log
    API-->>Citizen: 201 Created (CC-2026-XXXX)

    Admin->>API: PATCH /api/complaints/:id/assign (dept + staff + priority)
    API->>DB: UPDATE complaint (status: Assigned) + status_log
    API-->>Admin: 200 OK

    Staff->>API: GET /api/staff/complaints (Own Department Only)
    API-->>Staff: Shows assigned complaint (sorted by priority)

    Staff->>API: PATCH /api/complaints/:id/status (In Progress + remark)
    API->>DB: UPDATE status + status_log

    Staff->>API: PATCH /api/complaints/:id/status (Resolved + remark + Proof Photo)
    API->>Disk: Save resolution proof photo
    API->>DB: UPDATE complaint (status: Resolved, resolution_photo_url) + status_log

    Citizen->>API: GET /api/complaints/:id/status-history
    API-->>Citizen: Full timeline (Pending → Assigned → In Progress → Resolved) + both photos
```

---

## 4. Security Architecture

| Layer | Implementation |
|---|---|
| **Password Hashing** | Node `crypto.scryptSync` with random 16-byte per-user salt, verified using `crypto.timingSafeEqual` |
| **Authentication** | Stateless HMAC-SHA256 JWT tokens (`24h` expiry), secret stored outside source control in `backend/db/.jwt-secret` |
| **Privilege Escalation Prevention** | `POST /api/auth/register` always assigns `ROLE_CITIZEN` regardless of request payload |
| **Role-Based Access Control (RBAC)** | Admin endpoints require `ROLE_ADMIN`; assignment requires `ROLE_ADMIN`; staff status updates enforce department ownership server-side |
| **File Upload Validation** | Checks MIME type, 2MB size limit, AND binary **magic bytes** (`JPEG`, `PNG`, `WebP`) to block disguised executables/HTML files |
| **Path Traversal Protection** | Static & upload serving normalizes paths and validates they stay inside the allowed base directory |
| **XSS Protection** | All dynamic user strings are HTML-escaped via `escapeHtml()` before DOM insertion |

---

## 5. Why SQLite Now & Ready for MySQL Later

- **Why `node:sqlite` right now?** Node.js v24 is already installed and includes built-in SQLite — so the entire full-stack system runs with **zero external installs** (`start-civicconnect.bat` or `node server.js`).
- **Ready for MySQL / Spring Boot?** Every table (`departments`, `users`, `complaints`, `complaint_status_logs`) mirrors `database/schema.mysql.sql` 1-to-1, and uploaded photos live on disk (`/uploads/<filename>`) with only URL paths stored in SQL — matching production cloud object-storage best practices.
