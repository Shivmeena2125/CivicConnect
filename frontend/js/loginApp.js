/**
 * CivicConnect — Login & Citizen Registration Controller
 */

import { getPortalUrl } from './config.js';
import { authService } from './services/authService.js';
import { complaintService } from './services/complaintService.js';
import { showToast, setBackendStatusIndicator } from './modules/uiUtils.js';

function getNextRedirect(user) {
  const sp = new URLSearchParams(window.location.search);
  const next = sp.get('next');
  const report = sp.get('report');

  if (next === 'admin' && user.role === 'ROLE_ADMIN') return getPortalUrl('admin');
  if (next === 'staff' && (user.role === 'ROLE_STAFF' || user.role === 'ROLE_ADMIN')) return getPortalUrl('staff');
  if (next === 'citizen') return getPortalUrl('citizen') + (report === '1' ? '?report=1' : '');

  return authService.getHomeUrlForRole(user.role);
}

document.addEventListener('DOMContentLoaded', async () => {
  document.querySelectorAll('[data-portal-link]').forEach((el) => {
    el.setAttribute('href', getPortalUrl(el.dataset.portalLink));
  });

  const health = await complaintService.checkHealth();
  setBackendStatusIndicator(
    health.online,
    health.online ? 'Backend API Connected' : 'Backend Offline'
  );
  if (!health.online) {
    const alert = document.getElementById('auth-alert');
    if (alert) {
      alert.textContent = 'Backend server offline hai! Run `start-civicconnect.bat` or `node server.js`.';
      alert.classList.remove('hidden');
    }
  }

  // Tab switch: Sign In vs Register
  const tabLogin = document.getElementById('tab-login');
  const tabRegister = document.getElementById('tab-register');
  const loginForm = document.getElementById('login-form');
  const registerForm = document.getElementById('register-form');
  const alertEl = document.getElementById('auth-alert');

  const showAlert = (msg) => {
    alertEl.textContent = msg;
    alertEl.classList.toggle('hidden', !msg);
  };

  tabLogin?.addEventListener('click', () => {
    tabLogin.classList.add('active');
    tabRegister.classList.remove('active');
    loginForm.classList.remove('hidden');
    registerForm.classList.add('hidden');
    showAlert('');
  });

  tabRegister?.addEventListener('click', () => {
    tabRegister.classList.add('active');
    tabLogin.classList.remove('active');
    registerForm.classList.remove('hidden');
    loginForm.classList.add('hidden');
    showAlert('');
  });

  // Login submit
  loginForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    showAlert('');

    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
    const btn = document.getElementById('login-submit-btn');

    btn.disabled = true;
    btn.textContent = 'Signing in...';
    const res = await authService.login(email, password);
    btn.disabled = false;
    btn.textContent = 'Sign In';

    if (res.success) {
      showToast(`Welcome, ${res.user.fullName}!`, 'success');
      window.location.href = getNextRedirect(res.user);
    } else {
      showAlert(res.error || 'Login failed');
    }
  });

  // Register submit (always creates ROLE_CITIZEN)
  registerForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    showAlert('');

    const fullName = document.getElementById('reg-name').value.trim();
    const email = document.getElementById('reg-email').value.trim();
    const phone = document.getElementById('reg-phone').value.trim();
    const password = document.getElementById('reg-password').value;
    const btn = document.getElementById('reg-submit-btn');

    btn.disabled = true;
    btn.textContent = 'Creating account...';
    const res = await authService.register({ fullName, email, phone, password });
    btn.disabled = false;
    btn.textContent = 'Create Citizen Account';

    if (res.success) {
      showToast('Account created! Redirecting to Citizen Dashboard...', 'success');
      window.location.href = getNextRedirect(res.user);
    } else {
      showAlert(res.error || 'Registration failed');
    }
  });

  // Quick-fill demo credential buttons
  document.querySelectorAll('[data-fill-email]').forEach((btn) => {
    btn.addEventListener('click', () => {
      tabLogin.click();
      document.getElementById('login-email').value = btn.dataset.fillEmail;
      document.getElementById('login-password').value = btn.dataset.fillPassword;
      document.getElementById('login-email').focus();
    });
  });
});
