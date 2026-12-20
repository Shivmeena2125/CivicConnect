/**
 * CivicConnect — Shared REST API Client
 *
 * Wraps `fetch()` with:
 *   - Automatic JWT `Authorization: Bearer <token>` header
 *   - Support for both JSON bodies and multipart/form-data (`FormData`)
 *   - Consistent `{ ok, status, data, error }` return format
 */

import { CONFIG } from '../config.js';

export function getStoredToken() {
  try {
    return localStorage.getItem(CONFIG.TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token) {
  try {
    if (token) localStorage.setItem(CONFIG.TOKEN_KEY, token);
    else localStorage.removeItem(CONFIG.TOKEN_KEY);
  } catch {
    // Ignore storage restriction errors
  }
}

export async function apiRequest(endpoint, options = {}) {
  const url = `${CONFIG.API_BASE_URL}${endpoint}`;
  const headers = { ...(options.headers || {}) };

  const token = getStoredToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  let body = options.body;
  if (body && !(body instanceof FormData) && typeof body === 'object') {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }

  try {
    const response = await fetch(url, {
      method: options.method || 'GET',
      headers,
      body
    });

    let json = null;
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      json = await response.json();
    } else {
      const text = await response.text();
      json = { success: response.ok, message: text };
    }

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        error: json?.error || json?.message || `Request failed (${response.status})`,
        data: json
      };
    }

    return {
      ok: true,
      status: response.status,
      data: json
    };
  } catch (networkError) {
    return {
      ok: false,
      status: 0,
      offline: true,
      error: 'Backend server se connection nahi ho paya. Kripya check karein ki `node server.js` chal raha hai.'
    };
  }
}
