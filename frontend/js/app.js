/**
 * CivicConnect — Citizen Dashboard Controller (Connected to Backend API + SQLite)
 */

import { CONFIG, getPortalUrl } from './config.js';
import { authService } from './services/authService.js';
import { complaintService } from './services/complaintService.js';
import { DashboardStats } from './modules/dashboardStats.js';
import { DetailsModal } from './modules/detailsModal.js';
import { ComplaintList } from './modules/complaintList.js';
import { ComplaintForm } from './modules/complaintForm.js';
import { ComplaintFilters } from './modules/complaintFilters.js';
import {
  showToast,
  initSidebarToggle,
  getInitials,
  getRoleLabel,
  setBackendStatusIndicator
} from './modules/uiUtils.js';

class CitizenDashboardApp {
  constructor() {
    this.user = null;
    this.viewMode = 'all'; // 'all' | 'mine'
    this.complaintsCache = [];
    this.stats = new DashboardStats();
    this.detailsModal = new DetailsModal();
    this.complaintList = new ComplaintList();
    this.filters = null;
    this.complaintForm = null;
  }

  async init() {
    initSidebarToggle();
    this.setupPortalLinks();

    // Check backend health first
    const health = await complaintService.checkHealth();
    setBackendStatusIndicator(
      health.online,
      health.online ? 'Live API + SQLite DB' : 'Backend Offline'
    );
    this.toggleOfflineBanner(!health.online);

    // Verify JWT session if present
    const session = await authService.refreshCurrentUser();
    this.user = session.user;
    this.renderUserHeader();

    // Wire complaint card click -> full tracking timeline modal
    this.complaintList.onSelectComplaint(async (id) => {
      const local = this.complaintsCache.find((c) => c.id === id);
      if (local) {
        this.detailsModal.open(local);
      } else {
        const res = await complaintService.getComplaintById(id);
        if (res.success) this.detailsModal.open(res.data);
      }
    });

    // Wire Report Issue form (requires login as Citizen/Admin)
    this.complaintForm = new ComplaintForm({
      beforeOpen: () => {
        if (!this.user) {
          showToast('Complaint submit karne ke liye pehle login ya register karein.', 'warning');
          window.location.href = `${getPortalUrl('login')}?next=citizen&report=1`;
          return false;
        }
        if (this.user.role === CONFIG.ROLES.STAFF) {
          showToast('Department Staff account se naye complaints submit nahi kiye ja sakte. Citizen login karein.', 'warning');
          return false;
        }
        return true;
      },
      onSubmitSuccess: async () => {
        await this.refreshDashboard();
      }
    });

    // Wire search & filters
    this.filters = new ComplaintFilters({
      onFilterChange: () => this.loadComplaints()
    });

    // Wire "All Public Issues" vs "My Complaints" tabs
    this.initTabs();

    // Manual Refresh button
    const refreshBtn = document.getElementById('refresh-data-btn');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', async () => {
        await this.refreshDashboard();
        showToast('Latest status & complaints database se refresh ho gaye!', 'info');
      });
    }

    // Load initial data
    await this.refreshDashboard();

    // Auto-open report modal if redirected from login with ?report=1
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('report') === '1' && this.user && this.user.role !== CONFIG.ROLES.STAFF) {
      this.complaintForm.openModal();
      window.history.replaceState({}, '', window.location.pathname);
    }
  }

  setupPortalLinks() {
    document.querySelectorAll('[data-portal-link]').forEach((el) => {
      el.setAttribute('href', getPortalUrl(el.dataset.portalLink));
    });
  }

  toggleOfflineBanner(show) {
    const banner = document.getElementById('offline-banner');
    if (banner) banner.classList.toggle('hidden', !show);
  }

  renderUserHeader() {
    const container = document.getElementById('user-header-area');
    if (!container) return;

    if (!this.user) {
      container.innerHTML = `
        <a href="${getPortalUrl('login')}" class="btn btn-secondary btn-sm">Sign In / Register</a>
      `;
      return;
    }

    container.innerHTML = `
      <div class="user-profile-badge">
        <div class="user-avatar">${getInitials(this.user.fullName)}</div>
        <div class="user-info">
          <span class="user-name">${this.escape(this.user.fullName)}</span>
          <span class="user-role">${getRoleLabel(this.user.role)}</span>
        </div>
      </div>
      <button id="logout-btn" type="button" class="btn btn-secondary btn-sm" title="Sign out">Logout</button>
    `;

    const logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', async () => {
        await authService.logout();
        this.user = null;
        this.viewMode = 'all';
        this.renderUserHeader();
        this.updateTabUi();
        await this.refreshDashboard();
        showToast('Successfully logged out.', 'info');
      });
    }
  }

  initTabs() {
    const tabAll = document.getElementById('tab-all-complaints');
    const tabMine = document.getElementById('tab-my-complaints');

    if (tabAll) {
      tabAll.addEventListener('click', async () => {
        this.viewMode = 'all';
        this.updateTabUi();
        await this.refreshDashboard();
      });
    }

    if (tabMine) {
      tabMine.addEventListener('click', async () => {
        if (!this.user) {
          showToast('Apni complaints dekhne ke liye login karein.', 'warning');
          window.location.href = `${getPortalUrl('login')}?next=citizen`;
          return;
        }
        this.viewMode = 'mine';
        this.updateTabUi();
        await this.refreshDashboard();
      });
    }
  }

  updateTabUi() {
    const tabAll = document.getElementById('tab-all-complaints');
    const tabMine = document.getElementById('tab-my-complaints');
    if (tabAll) tabAll.classList.toggle('active', this.viewMode === 'all');
    if (tabMine) tabMine.classList.toggle('active', this.viewMode === 'mine');
  }

  async refreshDashboard() {
    const statsRes = await complaintService.getDashboardStats({
      mine: this.viewMode === 'mine' && Boolean(this.user)
    });
    if (statsRes.success) {
      this.stats.update(statsRes.data);
    }
    await this.loadComplaints();
  }

  async loadComplaints() {
    const currentFilters = this.filters ? this.filters.getFilters() : {};
    const res = await complaintService.getComplaints({
      ...currentFilters,
      mine: this.viewMode === 'mine' && Boolean(this.user)
    });

    if (!res.success) {
      this.complaintsCache = [];
      this.complaintList.render([], {
        title: 'Backend Server Offline',
        subtitle: res.error || 'Please run `node server.js` or `start-civicconnect.bat`.'
      });
      return;
    }

    this.complaintsCache = res.data;
    const emptyMsg = this.viewMode === 'mine'
      ? {
          title: 'Abhi Koi Complaint Submitted Nahi Hai',
          subtitle: 'Upar "+ Report an Issue" button se apni pehli public issue complaint darj karein!'
        }
      : null;

    this.complaintList.render(this.complaintsCache, emptyMsg);
  }

  escape(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new CitizenDashboardApp().init();
});
