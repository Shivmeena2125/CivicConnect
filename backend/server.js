/**
 * CivicConnect — Complete Full-Stack Server (Phase 1 + 2 + 3 Integrated)
 *
 * Serves:
 *   - REST API under /api/* (SQLite database + JWT Auth + RBAC + File Uploads)
 *   - Uploaded evidence & resolution photos under /uploads/*
 *   - Citizen Dashboard at / and /citizen
 *   - Admin Portal at /admin
 *   - Department Staff Portal at /staff
 *   - Login / Register Page at /login
 */

const http = require('node:http');
const CONFIG = require('./config');
const { getDb, closeDb } = require('./db/database');
const { sendJson, sendError, serveStaticFile } = require('./utils/http');
const { handleAuthRoutes } = require('./routes/authRoutes');
const { handleComplaintRoutes } = require('./routes/complaintRoutes');
const { handleAdminRoutes } = require('./routes/adminRoutes');

function setSecurityAndCorsHeaders(req, res) {
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

function createAppServer() {
  const db = getDb();

  const server = http.createServer(async (req, res) => {
    setSecurityAndCorsHeaders(req, res);

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const host = req.headers.host || `localhost:${CONFIG.PORT}`;
    let parsedUrl;
    try {
      parsedUrl = new URL(req.url, `http://${host}`);
    } catch {
      return sendError(res, 400, 'Malformed request URL');
    }

    const pathname = parsedUrl.pathname;
    const searchParams = parsedUrl.searchParams;

    try {
      // --- Health Check ---
      if (req.method === 'GET' && pathname === '/api/health') {
        const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM complaints').get();
        return sendJson(res, 200, {
          success: true,
          status: 'ok',
          app: CONFIG.APP_NAME,
          version: CONFIG.VERSION,
          database: 'sqlite (node:sqlite)',
          totalComplaints: Number(countRow.cnt),
          timestamp: new Date().toISOString()
        });
      }

      // --- API Routes ---
      if (pathname.startsWith('/api/')) {
      if (await handleAuthRoutes(req, res, pathname, db) || res.headersSent) return;
      if (await handleComplaintRoutes(req, res, pathname, searchParams, db) || res.headersSent) return;
      if (await handleAdminRoutes(req, res, pathname, db) || res.headersSent) return;
        return sendError(res, 404, `API endpoint not found: ${req.method} ${pathname}`);
      }

      // --- Uploaded Evidence & Resolution Photos ---
      if (pathname.startsWith('/uploads/')) {
        const rel = pathname.slice('/uploads/'.length);
        return serveStaticFile(res, CONFIG.UPLOADS_DIR, rel);
      }

      // --- Clean Portal Routes ---
      const cleanRoutes = {
        '/': 'index.html',
        '/index.html': 'index.html',
        '/citizen': 'index.html',
        '/citizen/': 'index.html',
        '/admin': 'admin.html',
        '/admin/': 'admin.html',
        '/admin.html': 'admin.html',
        '/staff': 'staff.html',
        '/staff/': 'staff.html',
        '/staff.html': 'staff.html',
        '/login': 'login.html',
        '/login/': 'login.html',
        '/login.html': 'login.html'
      };

      if (Object.prototype.hasOwnProperty.call(cleanRoutes, pathname)) {
        return serveStaticFile(res, CONFIG.FRONTEND_DIR, cleanRoutes[pathname]);
      }

      // Support /frontend/* paths directly (backward compatibility)
      if (pathname.startsWith('/frontend/')) {
        const rel = pathname.slice('/frontend/'.length) || 'index.html';
        return serveStaticFile(res, CONFIG.FRONTEND_DIR, rel);
      }

      // Static frontend assets (/css/*, /js/*, /assets/*)
      return serveStaticFile(res, CONFIG.FRONTEND_DIR, pathname.replace(/^\/+/, ''));
    } catch (error) {
      console.error(`[API Error] ${req.method} ${pathname}:`, error);
      const code = error.statusCode || 500;
      const msg = code === 500 ? 'Internal server error aaya.' : error.message;
      return sendError(res, code, msg);
    }
  });

  return server;
}

if (require.main === module) {
  const server = createAppServer();
  server.listen(CONFIG.PORT, CONFIG.HOST, () => {
    console.log('================================================================');
    console.log(`  CivicConnect v${CONFIG.VERSION} — Full-Stack Server Chal Raha Hai!`);
    console.log('----------------------------------------------------------------');
    console.log(`  Citizen Dashboard : http://localhost:${CONFIG.PORT}/`);
    console.log(`  Admin Portal      : http://localhost:${CONFIG.PORT}/admin`);
    console.log(`  Staff Portal      : http://localhost:${CONFIG.PORT}/staff`);
    console.log(`  Login / Register  : http://localhost:${CONFIG.PORT}/login`);
    console.log(`  Health Check API  : http://localhost:${CONFIG.PORT}/api/health`);
    console.log('----------------------------------------------------------------');
    console.log(`  Database          : ${CONFIG.DB_PATH}`);
    console.log(`  Uploads Folder    : ${CONFIG.UPLOADS_DIR}`);
    console.log('  Band karne ke liye terminal me Ctrl + C dabayein.');
    console.log('================================================================');
  });

  process.on('SIGINT', () => {
    console.log('\nStopping CivicConnect server...');
    server.close(() => {
      closeDb();
      process.exit(0);
    });
  });
}

module.exports = { createAppServer };
