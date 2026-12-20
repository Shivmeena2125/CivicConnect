## Live Demo

[Open CivicConnect Website](https://civicconnect-e6lg.onrender.com)
# 🏛️ CivicConnect v2.0 — Smart Public Issue Reporting & Resolution System
**Complete Full-Stack Project: Citizen Dashboard + Admin Portal + Department Staff Portal + Live REST API Backend + SQLite Database + Disk Photo Uploads + JWT Auth & RBAC**

Zero external npm installs required — runs out of the box using **Node.js v24 built-in modules** (`node:http`, `node:sqlite`, `node:crypto`, `node:fs`) and **HTML5 / CSS3 / Vanilla JavaScript ES6+ Modules**.

---

## ✨ What Is Included (All 3 Connected Dashboards + Backend)

### 1. 📊 Citizen Dashboard (`/`)
- View all public civic grievances with live dynamic counters (`Total`, `Pending`, `Assigned`, `In Progress`, `Resolved`).
- Switch between **All Public Grievances** and **My Submitted Complaints**.
- Report new complaints with **Title, Category, Priority, Location, Description, and optional Photo Evidence** (client-side validated + Canvas resized + real `multipart/form-data` disk upload!).
- Real-time debounced search across ID, title, category, location, department, and officer name + Category / Status / Priority filters.
- Click any complaint card to open the **Tracking & Audit Timeline Modal** showing assigned department/staff, latest official remark, **Citizen Evidence Photo + Staff Resolution Proof Photo**, and chronological status history.

### 2. 🛡️ Municipal Admin Portal (`/admin`) — *Protected (`ROLE_ADMIN`)*
- **Overview & Analytics**: Total, Unassigned, Assigned, In Progress, Resolved, Resolution Rate %, Category breakdown bars, Department workload bars, and live Recent Audit Trail.
- **Manage & Assign Complaints**: Search/filter across all departments, assign complaints to a Department + Staff Officer + Priority with instructions, view timeline, or delete spam entries (also cleans uploaded photos from disk!).
- **Departments Management**: View active departments & workloads and add new departments.
- **Staff & Citizens Directory**: Create new Department Staff logins, activate/deactivate staff accounts, and inspect citizen/staff task counts.
- **Reset Demo Database**: Safely restore fresh seeded sample data with confirmation modal.

### 3. 👷 Department Staff Portal (`/staff`) — *Protected (`ROLE_STAFF` / `ROLE_ADMIN`)*
- **Strict Department Isolation (RBAC)**: A Water Supply officer ONLY sees Water Supply complaints; backend blocks (`403 Forbidden`) updating any other department's complaint.
- Toggle between **All Department Tasks** and **Directly Assigned to Me**, sorted by priority (`Critical → Low`).
- **Update Status Modal**: Transition status (`Assigned` → `In Progress` → `Resolved` / `Rejected`) with remarks (mandatory for `Resolved` / `Rejected`) and optional **Resolution Proof Photo upload**.

### 4. 🔐 Login & Citizen Registration (`/login`)
- Real **JWT (`HMAC-SHA256`)** authentication + **`scrypt` salted password hashing**.
- Public registration always forces `ROLE_CITIZEN` (prevents privilege escalation).
- Quick-fill Demo Account buttons on the login page for effortless testing and viva demonstration.

---

## 🔑 Demo Login Credentials (Pre-Seeded in SQLite)

| Role | Email | Password | Department |
|---|---|---|---|
| **Municipal Admin** | `admin@civicconnect.local` | `Admin@123` | All Departments |
| **Citizen (Aarav)** | `citizen@civicconnect.local` | `Citizen@123` | — |
| **Citizen (Priya)** | `priya@civicconnect.local` | `Citizen@123` | — |
| **Staff — Roads** | `pwd.staff@civicconnect.local` | `Staff@123` | Public Works Department (PWD) |
| **Staff — Garbage** | `garbage.staff@civicconnect.local` | `Staff@123` | Sanitation & Waste Management (SAN) |
| **Staff — Lights** | `light.staff@civicconnect.local` | `Staff@123` | Electrical & Streetlight Dept (ELEC) |
| **Staff — Water** | `water.staff@civicconnect.local` | `Staff@123` | Water Supply & Sewerage Board (WATER) |

> ⚠️ Demo credentials above are strictly for local college demonstration and testing.

---

## 🚀 How to Run on Windows (1-Click Setup!)

**No `npm install`, no MySQL setup, no Maven needed!**

### Option 1: Double-Click (Easiest)
Double-click **`start-civicconnect.bat`** in the `CivicConnect` folder.

### Option 2: Terminal
```powershell
cd C:\Users\shivm\.gemini\antigravity\scratch\CivicConnect
node server.js
```

Then open in your browser:
- **Citizen Dashboard:** `http://localhost:3000/`
- **Admin Portal:** `http://localhost:3000/admin`
- **Staff Portal:** `http://localhost:3000/staff`
- **Login / Register:** `http://localhost:3000/login`
- **Backend Health Check:** `http://localhost:3000/api/health`

*(On first launch, `backend/db/civicconnect.db` and `backend/uploads/sample-*.svg` are created & seeded automatically!)*

---

## 📁 Complete Project Folder Structure

```text
CivicConnect/
├── backend/
│   ├── server.js                      # Full HTTP server (REST API + uploads + clean portal routes)
│   ├── config.js                      # Port, JWT secret loader, limits, categories, roles
│   ├── db/
│   │   ├── database.js                # SQLite schema (node:sqlite) + seed + reset helpers
│   │   └── civicconnect.db            # Auto-created SQLite DB (gitignored)
│   ├── middleware/
│   │   └── auth.js                    # scrypt hashing, HMAC-SHA256 JWT, RBAC middleware
│   ├── routes/
│   │   ├── authRoutes.js              # Register, login, me, logout
│   │   ├── complaintRoutes.js         # CRUD, stats, filter, assign, status, history, staff queue
│   │   └── adminRoutes.js             # Overview analytics, users, depts, staff CRUD, reset-demo
│   ├── utils/
│   │   ├── http.js                    # JSON & multipart/form-data parser, magic-byte photo validator
│   │   └── validators.js              # Server-side input validation
│   └── uploads/                       # Disk photo storage (sample-*.svg + uploaded images)
├── database/
│   └── schema.mysql.sql               # MySQL 8+ DDL mirroring the live SQLite schema 1-to-1
├── frontend/
│   ├── index.html                     # Citizen Dashboard
│   ├── admin.html                     # Admin Portal
│   ├── staff.html                     # Department Staff Portal
│   ├── login.html                     # Login & Citizen Registration Page
│   ├── css/
│   │   └── styles.css                 # Unified responsive CSS design system
│   └── js/
│       ├── config.js                  # API base URL, constants, portal URL resolver
│       ├── app.js                     # Citizen Dashboard controller
│       ├── adminApp.js                # Admin Portal controller
│       ├── staffApp.js                # Staff Portal controller
│       ├── loginApp.js                # Login/Register controller
│       ├── services/
│       │   ├── apiClient.js           # Shared fetch() + Bearer JWT wrapper
│       │   ├── authService.js         # Session & auth API service
│       │   ├── complaintService.js    # Complete API service layer (complaints/staff/admin)
│       │   └── storageService.js      # Legacy Phase 1 localStorage helper (kept for reference)
│       └── modules/
│           ├── uiUtils.js             # Shared toast, escapeHtml, formatDate, image compression
│           ├── detailsModal.js        # Shared modal with photos + live audit timeline
│           ├── dashboardStats.js      # Dynamic counter cards updater
│           ├── complaintList.js       # Complaint cards renderer
│           ├── complaintFilters.js    # Debounced search & filter controls
│           └── complaintForm.js       # Report form + preview + real FormData upload
├── docs/
│   ├── architecture.md                # Full-stack architecture & Mermaid sequence diagrams
│   ├── api-contract.md                # Complete implemented REST API documentation
│   ├── learning-guide.md              # Hinglish backend walkthrough + Phase 2/3 viva Q&A
│   └── VIVA_AND_PRESENTATION_MASTER_GUIDE.md
├── test/
│   └── verify.js                      # 78-check automated unit + live HTTP E2E integration suite
├── index.html                         # Root redirect for static hosting (GitHub Pages)
├── server.js                          # Root launcher delegating to ./backend/server.js
├── start-civicconnect.bat             # 1-Click Windows launcher
├── .nojekyll
├── .gitignore
└── README.md
```

---

## 🧪 Automated Testing Results

Run the full automated unit + HTTP E2E integration test suite anytime:
```powershell
node test/verify.js
```

**Latest Verified Run:** **`78 Passed, 0 Failed`**
- ✅ All 31 required backend, frontend & database files exist
- ✅ All 15 frontend ES modules passed `node --check` syntax validation
- ✅ `scrypt` password hashing, `timingSafeEqual`, JWT signing & tamper rejection
- ✅ Public feed, stats, search/filters, and static portal serving (`/`, `/admin`, `/staff`, `/login`)
- ✅ Unauthenticated `POST /api/complaints` returns `401`
- ✅ Citizen registration forces `ROLE_CITIZEN` (role spoofing blocked) & duplicate email returns `409`
- ✅ Disguised non-image file rejected via binary magic-byte check (`400`)
- ✅ Real multipart PNG upload saved to `backend/uploads/` and served at `/uploads/*`
- ✅ Admin login, overview analytics, create department, create staff, assign complaint
- ✅ RBAC department isolation: Water staff blocked (`403`) from seeing or updating PWD complaint
- ✅ PWD staff updates `Assigned → In Progress → Resolved` with mandatory remark & proof photo upload
- ✅ Citizen verifies complete 4-step audit trail (`Pending → Assigned → In Progress → Resolved`)
- ✅ Admin delete removes complaint AND cleans uploaded image files from disk
- ✅ Admin reset demo DB restores exact 6 seeded complaints

*(Note: Manual browser clicking/visual inspection on your own monitor should be performed when you launch `start-civicconnect.bat` — automated tests verified all API endpoints, HTML serving, JS syntax, auth, RBAC, DB persistence, and file uploads.)*

---

## 🔗 Full Workflow to Test All 3 Dashboards Live

1. Open `http://localhost:3000/` and sign in as **Citizen** (`citizen@civicconnect.local` / `Citizen@123`).
2. Click **`+ Report an Issue`**, fill details, attach a photo, and click **Submit** → note the new ID (`CC-2026-XXXX`).
3. Open `http://localhost:3000/admin` and sign in as **Admin** (`admin@civicconnect.local` / `Admin@123`).
4. Go to **Manage Complaints** → click **Assign** on your new complaint → choose department (e.g., `PWD`) & officer (`Rajesh Sharma`) → **Confirm Assignment**.
5. Open `http://localhost:3000/staff` and sign in as that department's **Staff Officer** (`pwd.staff@civicconnect.local` / `Staff@123`).
6. See your assigned complaint at the top → click **Update Status** → set **`In Progress`** with remark → then set **`Resolved`** with remark + optional **Resolution Proof Photo**.
7. Return to **Citizen Dashboard** (`http://localhost:3000/`), click **Refresh Live Data**, click the complaint card → see **both photos** and the complete **`Pending → Assigned → In Progress → Resolved`** audit timeline!

---

## 📌 Important Notes: Local Full-Stack vs GitHub Pages

- **GitHub Pages** only hosts static HTML/CSS/JS files — it **cannot run** the Node.js backend, SQLite database, or accept file uploads. That is why opening the live app on `github.io` will show the honest **"Backend Server Offline"** notice.
- To run the **complete working full-stack app** (all 3 portals + API + DB + uploads), run `start-civicconnect.bat` or `node server.js` locally (or deploy to a Node host like Render/Railway/VPS).
- For **future Java Spring Boot + MySQL migration**, import `database/schema.mysql.sql` into MySQL 8+ and implement the exact same endpoints documented in `docs/api-contract.md` — the entire frontend will connect unchanged!

---

## 📚 Additional Documentation
- [`docs/architecture.md`](docs/architecture.md) — Architecture, sequence & security diagrams
- [`docs/api-contract.md`](docs/api-contract.md) — Complete implemented REST API contract
- [`docs/learning-guide.md`](docs/learning-guide.md) — Beginner-friendly Hinglish code walkthrough & viva Q&A
- [`docs/VIVA_AND_PRESENTATION_MASTER_GUIDE.md`](docs/VIVA_AND_PRESENTATION_MASTER_GUIDE.md) — Original presentation script & 40+ questions
