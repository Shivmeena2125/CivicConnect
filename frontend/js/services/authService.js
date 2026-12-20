/**
 * CivicConnect — Authentication & Session Service
 *
 * Manages JWT login, citizen registration, logout, and verifying the current
 * session against `GET /api/auth/me`.
 */

import { CONFIG, getPortalUrl } from '../config.js';
import { apiRequest, getStoredToken, setStoredToken } from './apiClient.js';

class AuthService {
  getToken() {
    return getStoredToken();
  }

  getCachedUser() {
    try {
      const raw = localStorage.getItem(CONFIG.USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  saveSession(token, user) {
    setStoredToken(token);
    try {
      if (user) localStorage.setItem(CONFIG.USER_KEY, JSON.stringify(user));
      else localStorage.removeItem(CONFIG.USER_KEY);
    } catch {
      // ignore
    }
  }

  clearSession() {
    setStoredToken(null);
    try {
      localStorage.removeItem(CONFIG.USER_KEY);
    } catch {
      // ignore
    }
  }

  async login(email, password) {
    const res = await apiRequest('/auth/login', {
      method: 'POST',
      body: { email, password }
    });
    if (!res.ok) {
      return { success: false, error: res.error, offline: res.offline };
    }
    this.saveSession(res.data.token, res.data.user);
    return { success: true, user: res.data.user, token: res.data.token };
  }

  async register({ fullName, email, phone, password }) {
    const res = await apiRequest('/auth/register', {
      method: 'POST',
      body: { fullName, email, phone, password }
    });
    if (!res.ok) {
      return { success: false, error: res.error, offline: res.offline };
    }
    this.saveSession(res.data.token, res.data.user);
    return { success: true, user: res.data.user, token: res.data.token };
  }

  async refreshCurrentUser() {
    if (!this.getToken()) {
      this.clearSession();
      return { user: null, offline: false };
    }
    const res = await apiRequest('/auth/me');
    if (res.offline) {
      return { user: this.getCachedUser(), offline: true };
    }
    if (!res.ok) {
      this.clearSession();
      return { user: null, offline: false };
    }
    this.saveSession(this.getToken(), res.data.user);
    return { user: res.data.user, offline: false };
  }

  async logout() {
    await apiRequest('/auth/logout', { method: 'POST' });
    this.clearSession();
  }

  getHomeUrlForRole(role) {
    if (role === CONFIG.ROLES.ADMIN) return getPortalUrl('admin');
    if (role === CONFIG.ROLES.STAFF) return getPortalUrl('staff');
    return getPortalUrl('citizen');
  }

  formatRoleLabel(role) {
    if (role === CONFIG.ROLES.ADMIN) return 'Municipal Admin';
    if (role === CONFIG.ROLES.STAFF) return 'Department Staff';
    return 'Citizen';
  }
}

export const authService = new AuthService();
