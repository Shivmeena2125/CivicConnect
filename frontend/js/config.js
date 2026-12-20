/**
 * CivicConnect — Frontend Configuration
 *
 * Automatically connects to the Node.js REST API on the same origin
 * (`http://localhost:3000/api`) when served by the backend server.
 */

export const CONFIG = {
  APP_NAME: 'CivicConnect',
  VERSION: '2.0.0',
  STORAGE_KEY: 'civicconnect_complaints_v1',
  TOKEN_KEY: 'civicconnect_jwt_token',
  USER_KEY: 'civicconnect_current_user',

  // API base path (same origin works seamlessly on localhost:3000 or deployed domain)
  API_BASE_URL: '/api',

  // Image handling limits (must match backend/config.js)
  MAX_IMAGE_SIZE_BYTES: 2 * 1024 * 1024, // 2MB
  ALLOWED_IMAGE_TYPES: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'],
  MAX_CANVAS_DIMENSION: 1200,
  CANVAS_QUALITY: 0.8,

  CATEGORIES: [
    'Road Damage',
    'Garbage',
    'Streetlight',
    'Water Leakage',
    'Other'
  ],

  PRIORITIES: ['Low', 'Medium', 'High', 'Critical'],

  STATUSES: {
    PENDING: 'Pending',
    ASSIGNED: 'Assigned',
    IN_PROGRESS: 'In Progress',
    RESOLVED: 'Resolved',
    REJECTED: 'Rejected'
  },

  ROLES: {
    CITIZEN: 'ROLE_CITIZEN',
    STAFF: 'ROLE_STAFF',
    ADMIN: 'ROLE_ADMIN'
  },

  // Helpful category -> department code mapping for Admin assignment UX
  CATEGORY_DEPT_CODE_MAP: {
    'Road Damage': 'PWD',
    'Garbage': 'SAN',
    'Streetlight': 'ELEC',
    'Water Leakage': 'WATER',
    'Other': 'PWD'
  }
};

/**
 * Helper to resolve clean page links regardless of whether the user opened
 * `/` (`/admin`, `/staff`, `/login`) OR `/frontend/index.html`.
 */
export function getPortalUrl(portal) {
  const inFrontendDir = window.location.pathname.includes('/frontend/');
  if (inFrontendDir) {
    const map = {
      citizen: './index.html',
      admin: './admin.html',
      staff: './staff.html',
      login: './login.html'
    };
    return map[portal] || './index.html';
  }
  const map = {
    citizen: '/',
    admin: '/admin',
    staff: '/staff',
    login: '/login'
  };
  return map[portal] || '/';
}
