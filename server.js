/**
 * CivicConnect — Root Server Entrypoint
 *
 * Delegates directly to `./backend/server.js` so `node server.js` and
 * `start-civicconnect.bat` launch the full Backend API + SQLite DB +
 * all 3 connected dashboards (Citizen, Admin, Department Staff).
 */

const CONFIG = require('./backend/config');
const { createAppServer } = require('./backend/server');
const { closeDb } = require('./backend/db/database');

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
