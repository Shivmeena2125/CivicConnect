/**
 * CivicConnect — Department Staff Portal Controller
 *
 * Connected strictly to `/api/staff/complaints` (backend enforces RBAC so a
 * Water Supply officer ONLY sees Water Supply complaints, etc.)!
 * Supports updating status (`Assigned` -> `In Progress` -> `Resolved` / `Rejected`)
 * with remarks and optional real resolution proof photo upload.
 */

import { CONFIG, getPortalUrl } from './config.js';
import { authService } from './services/authService.js';
import { complaintService } from './services/complaintService.js';
import { DashboardStats } from './modules/dashboardStats.js';
import { DetailsModal } from './modules/detailsModal.js';
import {
  escapeHtml,
  formatDate,
  getStatusBadgeClass,
  getPriorityBadgeClass,
  getCategoryIcon,
  getRoleLabel,
  getInitials,
  showToast,
  initSidebarToggle,
  compressImageToFile,
  setBackendStatusIndicator
} from './modules/uiUtils.js';

class StaffPortalApp {
  constructor() {
    this.user = null;
    this.complaints = [];
    this.assignedToMe = false;
    this.stats = new DashboardStats();
    this.detailsModal = new DetailsModal();
    this.statusTargetId = null;
    this.resolutionPhotoFile = null;
    this.resolutionPreviewUrl = null;
    this.debounceTimer = null;
  }

  async init() {
    initSidebarToggle();
    this.setupPortalLinks();

    const health = await complaintService.checkHealth();
    setBackendStatusIndicator(
      health.online,
      health.online ? 'Live API + SQLite DB' : 'Backend Offline'
    );

    const session = await authService.refreshCurrentUser();
    this.user = session.user;

    const allowed = this.user && (this.user.role === CONFIG.ROLES.STAFF || this.user.role === CONFIG.ROLES.ADMIN);
    if (!allowed) {
      this.showAuthGate(health.online);
      return;
    }

    document.getElementById('staff-auth-gate')?.classList.add('hidden');
    document.getElementById('staff-workspace')?.classList.remove('hidden');

    this.renderUserHeader();
    this.renderDeptBanner();
    this.initFilters();
    this.initStatusModal();

    document.getElementById('staff-refresh-btn')?.addEventListener('click', async () => {
      await this.loadQueue();
      showToast('Department work queue refreshed!', 'info');
    });

    await this.loadQueue();
  }

  setupPortalLinks() {
    document.querySelectorAll('[data-portal-link]').forEach((el) => {
      el.setAttribute('href', getPortalUrl(el.dataset.portalLink));
    });
  }

  showAuthGate(online) {
    document.getElementById('staff-workspace')?.classList.add('hidden');
    const gate = document.getElementById('staff-auth-gate');
    if (!gate) return;
    gate.classList.remove('hidden');

    const title = this.user
      ? `Current Account (${getRoleLabel(this.user.role)}) Staff Portal Access Nahi Rakhta`
      : 'Department Staff Sign-In Required';

    gate.innerHTML = `
      <div class="auth-gate-card">
        <div class="auth-gate-icon">👷</div>
        <h2>${escapeHtml(title)}</h2>
        <p>${online ? 'Department Staff Portal sirf `ROLE_STAFF` (ya Admin inspection) ke liye protected hai.' : 'Backend server offline hai. Kripya `node server.js` run karein.'}</p>
        <div class="demo-cred-box">
          <strong>Quick Demo Department Officers (Password: <code>Staff@123</code>):</strong>
          <div class="quick-staff-grid">
            <button type="button" class="btn btn-secondary btn-sm" data-demo-email="pwd.staff@civicconnect.local" ${online ? '' : 'disabled'}>🚧 PWD (Roads)</button>
            <button type="button" class="btn btn-secondary btn-sm" data-demo-email="garbage.staff@civicconnect.local" ${online ? '' : 'disabled'}>🗑️ Sanitation</button>
            <button type="button" class="btn btn-secondary btn-sm" data-demo-email="light.staff@civicconnect.local" ${online ? '' : 'disabled'}>💡 Electricity</button>
            <button type="button" class="btn btn-secondary btn-sm" data-demo-email="water.staff@civicconnect.local" ${online ? '' : 'disabled'}>🚰 Water Supply</button>
          </div>
        </div>
        <div class="auth-gate-actions">
          <a href="${getPortalUrl('login')}?next=staff" class="btn btn-primary">Go to Login Page</a>
          <a href="${getPortalUrl('citizen')}" class="btn btn-outline">← Citizen Dashboard</a>
        </div>
      </div>
    `;

    gate.querySelectorAll('button[data-demo-email]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const res = await authService.login(btn.dataset.demoEmail, 'Staff@123');
        if (res.success) {
          showToast(`Signed in as ${res.user.fullName}!`, 'success');
          window.location.reload();
        } else {
          showToast(res.error || 'Login failed', 'error');
        }
      });
    });
  }

  renderUserHeader() {
    const container = document.getElementById('user-header-area');
    if (!container || !this.user) return;

    container.innerHTML = `
      <div class="user-profile-badge">
        <div class="user-avatar avatar-staff">${getInitials(this.user.fullName)}</div>
        <div class="user-info">
          <span class="user-name">${escapeHtml(this.user.fullName)}</span>
          <span class="user-role">${escapeHtml(this.user.departmentCode || getRoleLabel(this.user.role))}</span>
        </div>
      </div>
      <button id="logout-btn" type="button" class="btn btn-secondary btn-sm">Logout</button>
    `;

    document.getElementById('logout-btn')?.addEventListener('click', async () => {
      await authService.logout();
      window.location.href = getPortalUrl('login');
    });
  }

  renderDeptBanner() {
    const titleEl = document.getElementById('staff-dept-title');
    const subEl = document.getElementById('staff-dept-subtitle');
    if (this.user.role === CONFIG.ROLES.ADMIN) {
      if (titleEl) titleEl.textContent = 'All Departments Work Queue (Admin View)';
      if (subEl) subEl.textContent = 'Viewing all department complaints as Municipal Admin.';
    } else {
      if (titleEl) titleEl.textContent = `${this.user.departmentName || 'Department'} — Staff Queue`;
      if (subEl) subEl.textContent = 'RBAC Active: Aapko sirf apne department ko assigned complaints dikh rahi hain.';
    }
  }

  initFilters() {
    const search = document.getElementById('staff-search-input');
    const status = document.getElementById('staff-filter-status');
    const priority = document.getElementById('staff-filter-priority');
    const clear = document.getElementById('staff-clear-filters-btn');
    const tabDept = document.getElementById('tab-dept-all');
    const tabMine = document.getElementById('tab-assigned-me');

    search?.addEventListener('input', () => {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = setTimeout(() => this.loadQueue(), 200);
    });
    [status, priority].forEach((el) => el?.addEventListener('change', () => this.loadQueue()));

    clear?.addEventListener('click', () => {
      if (search) search.value = '';
      if (status) status.value = 'All';
      if (priority) priority.value = 'All';
      this.loadQueue();
    });

    tabDept?.addEventListener('click', async () => {
      this.assignedToMe = false;
      tabDept.classList.add('active');
      tabMine?.classList.remove('active');
      await this.loadQueue();
    });

    tabMine?.addEventListener('click', async () => {
      this.assignedToMe = true;
      tabMine.classList.add('active');
      tabDept?.classList.remove('active');
      await this.loadQueue();
    });
  }

  async loadQueue() {
    const query = document.getElementById('staff-search-input')?.value.trim() || '';
    const status = document.getElementById('staff-filter-status')?.value || 'All';
    const priority = document.getElementById('staff-filter-priority')?.value || 'All';

    const res = await complaintService.getStaffComplaints({
      query,
      status,
      priority,
      assignedToMe: this.assignedToMe
    });

    if (!res.success) {
      showToast(res.error || 'Could not load staff queue', 'error');
      return;
    }

    this.complaints = res.data;
    if (res.stats) this.stats.update(res.stats);
    this.renderQueue();
  }

  renderQueue() {
    const container = document.getElementById('staff-queue-container');
    const countEl = document.getElementById('staff-results-count');
    if (countEl) countEl.textContent = `${this.complaints.length} task${this.complaints.length === 1 ? '' : 's'} in queue`;
    if (!container) return;

    if (!this.complaints.length) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">📋</div>
          <h3>Is Queue Me Koi Assigned Task Nahi Hai</h3>
          <p>Jab Admin is department ko koi complaint assign karega, woh turant yahan dikhai degi!</p>
        </div>
      `;
      return;
    }

    container.innerHTML = this.complaints.map((c) => `
      <article class="complaint-card staff-card">
        <div class="card-header">
          <div class="card-id-wrapper">
            <span class="card-id">${escapeHtml(c.id)}</span>
            <span class="badge ${getStatusBadgeClass(c.status)}">
              <span class="status-dot"></span>${escapeHtml(c.status)}
            </span>
            <span class="badge badge-priority ${getPriorityBadgeClass(c.priority)}">
              ${escapeHtml(c.priority)}
            </span>
          </div>
          <span class="card-date">${formatDate(c.createdAt)}</span>
        </div>

        <h3 class="card-title">${escapeHtml(c.title)}</h3>
        <p class="card-description">${escapeHtml(c.description)}</p>

        <div class="card-metadata">
          <span class="meta-item">${getCategoryIcon(c.category)} ${escapeHtml(c.category)}</span>
          <span class="meta-item">📍 ${escapeHtml(c.location)}</span>
          <span class="meta-item">👤 ${escapeHtml(c.citizenName || 'Citizen')}</span>
          ${c.photoUrl ? '<span class="meta-item meta-photo">📷 Evidence</span>' : ''}
          ${c.resolutionPhotoUrl ? '<span class="meta-item meta-proof">✅ Proof</span>' : ''}
        </div>

        ${c.latestRemark ? `<div class="card-remark">💬 ${escapeHtml(c.latestRemark)}</div>` : ''}

        <div class="card-footer">
          <button type="button" class="btn btn-outline btn-sm" data-staff-view="${escapeHtml(c.id)}">
            Details & Timeline
          </button>
          <button type="button" class="btn btn-primary btn-sm" data-staff-update="${escapeHtml(c.id)}">
            Update Status
          </button>
        </div>
      </article>
    `).join('');

    container.querySelectorAll('button[data-staff-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const c = this.complaints.find((item) => item.id === btn.dataset.staffView);
        if (!c) return;
        this.detailsModal.open(c, {
          renderActions: (footerEl, item, close) => {
            const upBtn = document.createElement('button');
            upBtn.type = 'button';
            upBtn.className = 'btn btn-primary';
            upBtn.textContent = 'Update Status';
            upBtn.addEventListener('click', () => {
              close();
              this.openStatusModal(item);
            });
            footerEl.appendChild(upBtn);
          }
        });
      });
    });

    container.querySelectorAll('button[data-staff-update]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const c = this.complaints.find((item) => item.id === btn.dataset.staffUpdate);
        if (c) this.openStatusModal(c);
      });
    });
  }

  initStatusModal() {
    const modal = document.getElementById('status-modal');
    const closeBtn = document.getElementById('close-status-modal');
    const cancelBtn = document.getElementById('cancel-status-btn');
    const form = document.getElementById('status-update-form');
    const photoInput = document.getElementById('resolution-photo-input');
    const removePhotoBtn = document.getElementById('remove-res-photo-btn');

    const close = () => {
      modal?.classList.add('hidden');
      document.body.classList.remove('modal-open');
      this.statusTargetId = null;
      this.clearResolutionPhoto();
    };

    closeBtn?.addEventListener('click', close);
    cancelBtn?.addEventListener('click', close);
    modal?.addEventListener('click', (e) => {
      if (e.target === modal) close();
    });

    photoInput?.addEventListener('change', async (e) => {
      const errEl = document.getElementById('res-photo-error');
      errEl.classList.add('hidden');
      const file = e.target.files?.[0];
      if (!file) return;

      if (!CONFIG.ALLOWED_IMAGE_TYPES.includes(file.type.toLowerCase())) {
        errEl.textContent = 'Invalid file type! Sirf JPG, PNG ya WebP allowed hain.';
        errEl.classList.remove('hidden');
        this.clearResolutionPhoto();
        return;
      }
      if (file.size > CONFIG.MAX_IMAGE_SIZE_BYTES) {
        errEl.textContent = 'File size 2MB se kam honi chahiye.';
        errEl.classList.remove('hidden');
        this.clearResolutionPhoto();
        return;
      }

      try {
        const optimized = await compressImageToFile(file, CONFIG.MAX_CANVAS_DIMENSION, CONFIG.CANVAS_QUALITY);
        this.resolutionPhotoFile = optimized;
        if (this.resolutionPreviewUrl) URL.revokeObjectURL(this.resolutionPreviewUrl);
        this.resolutionPreviewUrl = URL.createObjectURL(optimized);

        document.getElementById('res-photo-preview-img').src = this.resolutionPreviewUrl;
        document.getElementById('res-photo-preview-name').textContent = `${file.name} (${Math.round(optimized.size / 1024)} KB)`;
        document.getElementById('res-photo-preview-container').classList.remove('hidden');
      } catch {
        errEl.textContent = 'Photo process karne me error aaya.';
        errEl.classList.remove('hidden');
        this.clearResolutionPhoto();
      }
    });

    removePhotoBtn?.addEventListener('click', () => this.clearResolutionPhoto());

    form?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!this.statusTargetId) return;

      const status = document.getElementById('staff-new-status').value;
      const remarks = document.getElementById('staff-remarks-input').value.trim();
      const alertEl = document.getElementById('status-form-alert');
      alertEl.classList.add('hidden');

      if ((status === 'Resolved' || status === 'Rejected') && remarks.length < 5) {
        alertEl.textContent = `${status} mark karne ke liye kam se kam 5 characters ka official remark likhein.`;
        alertEl.classList.remove('hidden');
        return;
      }

      const submitBtn = document.getElementById('submit-status-btn');
      submitBtn.disabled = true;
      submitBtn.textContent = 'Saving...';

      const res = await complaintService.updateComplaintStatus(this.statusTargetId, {
        status,
        remarks,
        resolutionPhotoFile: this.resolutionPhotoFile
      });

      submitBtn.disabled = false;
      submitBtn.textContent = 'Save Status Update';

      if (res.success) {
        showToast(res.message, 'success');
        close();
        await this.loadQueue();
      } else {
        alertEl.textContent = res.error || 'Status update failed';
        alertEl.classList.remove('hidden');
      }
    });
  }

  clearResolutionPhoto() {
    this.resolutionPhotoFile = null;
    if (this.resolutionPreviewUrl) {
      URL.revokeObjectURL(this.resolutionPreviewUrl);
      this.resolutionPreviewUrl = null;
    }
    const input = document.getElementById('resolution-photo-input');
    if (input) input.value = '';
    document.getElementById('res-photo-preview-container')?.classList.add('hidden');
  }

  openStatusModal(complaint) {
    this.statusTargetId = complaint.id;
    document.getElementById('status-complaint-summary').innerHTML = `
      <span class="card-id">${escapeHtml(complaint.id)}</span>
      <strong>${escapeHtml(complaint.title)}</strong>
      <div class="table-subtext">Current Status: <strong>${escapeHtml(complaint.status)}</strong> • 📍 ${escapeHtml(complaint.location)}</div>
    `;
    const nextStatusMap = {
      Pending: 'In Progress',
      Assigned: 'In Progress',
      'In Progress': 'Resolved',
      Resolved: 'Resolved',
      Rejected: 'In Progress'
    };
    document.getElementById('staff-new-status').value = nextStatusMap[complaint.status] || 'In Progress';
    document.getElementById('staff-remarks-input').value = '';
    document.getElementById('status-form-alert').classList.add('hidden');
    this.clearResolutionPhoto();

    document.getElementById('status-modal')?.classList.remove('hidden');
    document.body.classList.add('modal-open');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new StaffPortalApp().init();
});
