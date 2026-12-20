# CivicConnect v2.0 — Complete Learning Guide (Hinglish)

> Yeh guide tumhe pura full-stack code (Backend + SQLite DB + 3 Connected Dashboards) easily samjhane aur college viva mein confidently answer dene ke liye hai.

---

## 1. Pura System Flow (Ek Nazar Mein)

```text
Citizen Dashboard (/)      Admin Portal (/admin)      Staff Portal (/staff)
         │                          │                         │
         └──────────────┬───────────┴─────────────────────────┘
                        ▼
        Frontend Service Layer (apiClient.js, authService.js, complaintService.js)
                        │  HTTP fetch() + JWT Bearer Token + FormData Photos
                        ▼
        Backend REST API (backend/server.js + routes/*.js + middleware/auth.js)
                        │
           ┌────────────┴────────────┐
           ▼                         ▼
SQLite Database                backend/uploads/
(backend/db/civicconnect.db)   (Actual Image Files)
```

---

## 2. Backend Files Ka Simple Explanation

### `backend/server.js`
- Pure app ka main server hai (zero external packages, sirf Node.js built-in `node:http`).
- Do kaam karta hai:
  1. `/api/*` requests ko `authRoutes`, `complaintRoutes`, `adminRoutes` par bhejta hai.
  2. Frontend pages (`/`, `/admin`, `/staff`, `/login`) aur uploaded photos (`/uploads/*`) serve karta hai.

### `backend/db/database.js`
- Node 24 ka built-in **SQLite** database (`node:sqlite`) banata hai.
- 4 normalized relational tables create karta hai:
  - `departments` — PWD, SAN, ELEC, WATER
  - `users` — Citizens, Staff, Admin (password hashed!)
  - `complaints` — Main grievances + FK to citizen, dept, staff + photo URLs
  - `complaint_status_logs` — Audit trail (har status change ki history!)
- First launch par automatic sample seed data daal deta hai.

### `backend/middleware/auth.js`
- **`hashPassword()` & `verifyPassword()`**: Password ko plain text mein store karne ke bajay `scrypt` + random salt se hash karta hai aur `timingSafeEqual` se verify karta hai.
- **`signJwt()` & `verifyJwt()`**: Stateless HMAC-SHA256 JWT token banata aur verify karta hai.
- **`requireAuth()` & `requireRole()`**: Protected routes par 401/403 check karta hai.

### `backend/utils/http.js`
- **`parseMultipartBody()`**: Bina `multer` package ke standard `multipart/form-data` photo uploads parse karta hai.
- **`detectImageType()`**: Sirf extension ya MIME type nahi, balki file ke **magic bytes** (`FF D8 FF` JPEG, `89 50 4E 47` PNG, `RIFF..WEBP` WebP) check karta hai — fake HTML/EXE files block ho jati hain!

### `backend/routes/complaintRoutes.js`
- Citizen complaint create (`POST /api/complaints`)
- Admin assignment (`PATCH /api/complaints/:id/assign`) — status `Assigned` karta hai + log entry banata hai.
- Staff status update (`PATCH /api/complaints/:id/status`) — **strict check**: agar Water staff PWD ki complaint update kare toh `403 Forbidden`!
- Staff queue (`GET /api/staff/complaints`) — server side par sirf us staff ke department ki complaints filter karta hai.

### `backend/routes/adminRoutes.js`
- Strictly `ROLE_ADMIN` routes: city analytics, department CRUD, staff creation & enable/disable toggle, recent audit trail, aur demo database reset.

---

## 3. Extra Viva Cross-Questions (Phase 2 & 3 Backend + 3 Portals)

1. **Q: Photo ko SQLite/MySQL database mein BLOB kyun nahi store kiya?**
   - **Ans:** Binary images DB mein rakhne se DB size bahut bada aur slow ho jata hai. Humne files `backend/uploads/` disk folder mein save ki hain aur DB mein sirf path URL (`/uploads/cc-xxx.png`) store kiya hai — production mein yahi jagah AWS S3/Cloud Storage leta hai.

2. **Q: JWT aur Session mein kya difference hai?**
   - **Ans:** Session mein server ko har logged-in user memory/DB mein yaad rakhna padta hai. JWT stateless hota hai — server `HMAC-SHA256` signature verify karke user identity jaan leta hai.

3. **Q: Agar koi Citizen register karte waqt body mein `role: "ROLE_ADMIN"` bhej de toh?**
   - **Ans:** Humara backend client se `role` field ignore karta hai aur hamesha `ROLE_CITIZEN` force karta hai — privilege escalation blocked!

4. **Q: Water department staff agar PWD complaint ko API se update karne ki koshish kare toh?**
   - **Ans:** `complaintRoutes.js` check karta hai `complaint.assigned_department_id !== user.departmentId` aur turant **`403 Forbidden`** return karta hai!

5. **Q: Password hashing ke liye plain MD5/SHA256 kyun nahi use kiya?**
   - **Ans:** MD5/SHA256 fast hote hain aur brute-force ke liye weak hain. Humne slow memory-hard **`scrypt`** + per-user random salt + constant-time comparison (`timingSafeEqual`) use kiya hai.

6. **Q: Fake `.png` file (HTML code renamed to `.png`) upload karne par kya hoga?**
   - **Ans:** Server `detectImageType()` mein binary magic bytes check karta hai — invalid file `400 Bad Request` ke saath reject ho jati hai.

7. **Q: Status History Audit Trail kaise kaam karta hai?**
   - **Ans:** Har status change (`Pending → Assigned → In Progress → Resolved`) par `complaint_status_logs` table mein ek nayi row insert hoti hai (kisne change kiya, role kya tha, previous status, new status, remark, timestamp).

8. **Q: Agar kal ko backend Spring Boot + MySQL mein migrate karna ho toh kitna change hoga?**
   - **Ans:** Frontend UI unchanged rahega! Sirf `database/schema.mysql.sql` MySQL mein import karke same REST endpoints Spring Boot mein banane honge, kyunki Service Layer Pattern (`apiClient.js` + `complaintService.js`) pehle se decoupled hai.

---

## 4. 3-Minute Full-Stack Live Demo Flow (Presentation ke liye!)

1. **Citizen Dashboard (`/`)** kholo -> Login as `citizen@civicconnect.local` / `Citizen@123`.
2. **`+ Report an Issue`** dabao -> Title, Category (`Road Damage`), High Priority, Location, Description, aur ek real photo select karke submit karo -> Note karo naya ID (e.g. `CC-2026-XXXX`).
3. **Admin Portal (`/admin`)** kholo -> Login as `admin@civicconnect.local` / `Admin@123`.
4. **Overview** mein dekho Unassigned +1 aur Audit Trail mein nayi entry!
5. **Manage Complaints** tab -> us complaint par **Assign** dabao -> PWD + Rajesh Sharma + remark daal kar Confirm karo (Status becomes **Assigned**!).
6. **Staff Portal (`/staff`)** kholo -> Login as `pwd.staff@civicconnect.local` / `Staff@123`.
7. **Queue** mein wohi complaint turant dikhegi -> **Update Status** -> `In Progress` -> remark save karo. Phir dubara **Update Status** -> `Resolved` + remark + resolution proof photo upload karo!
8. Wapas **Citizen Dashboard (`/`)** par jao -> **Refresh Live Data** dabao -> us complaint par click karo -> **Dono photos (Citizen Evidence + Staff Proof)** aur poora **4-step timeline (`Pending → Assigned → In Progress → Resolved`)** live dikhao!
