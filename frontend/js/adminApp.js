/**
 * CivicConnect — Admin Portal Controller
 *
 * Full municipal oversight powered by live SQLite REST APIs:
 *   - Overview analytics (status counts, resolution rate, category & dept workload bars, recent audit trail)
 *   - Complaints management table (search, filter, view details/timeline, Assign Dept/Staff/Priority, Update Status, Delete)
 *   - Departments management (view & add new departments)
 *   - Staff & Users directory (view workload, add new department staff, activate/deactivate accounts)
 *   - Reset Demo Database (with confirmation modal)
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
  getRoleLabel,
  getInitials,
  showToast,
  initSidebarToggle,
  setBackendStatusIndicator
} from './modules/uiUtils.js';

class AdminPortalApp {
  constructor() {
    this.user = null;
    this.activeTab = 'overview';
    this.departments = [];
    this.users = [];
    this.complaints = [];
    this.stats = new DashboardStats();
    this.detailsModal = new DetailsModal();
    this.assignTargetId = null;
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

    if (!this.user || this.user.role !== CONFIG.ROLES.ADMIN) {
      this.showAuthGate(health.online);
      return;
    }

    document.getElementById('admin-auth-gate')?.classList.add('hidden');
    document.getElementById('admin-workspace')?.classList.remove('hidden');

    this.renderUserHeader();
    this.initTabs();
    this.initComplaintFilters();
    this.initAssignModal();
    this.initDepartmentForm();
    this.initStaffForm();
    this.initResetDemoModal();

    const refreshBtn = document.getElementById('admin-refresh-btn');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', async () => {
        await this.loadAll();
        showToast('Admin dashboard refreshed!', 'info');
      });
    }

    await this.loadAll();
  }

  setupPortalLinks() {
    document.querySelectorAll('[data-portal-link]').forEach((el) => {
      el.setAttribute('href', getPortalUrl(el.dataset.portalLink));
    });
  }

  showAuthGate(online) {
    document.getElementById('admin-workspace')?.classList.add('hidden');
    const gate = document.getElementById('admin-auth-gate');
    if (!gate) return;
    gate.classList.remove('hidden');

    const title = this.user
      ? `Current Account (${getRoleLabel(this.user.role)}) ko Admin Access Nahi Hai`
      : 'Admin Portal Sign-In Required';
    const desc = online
      ? 'RBAC security active hai! Admin Portal sirf `ROLE_ADMIN` account se hi open hota hai.'
      : 'Backend server offline hai. Kripya `node server.js` run karein.';

    gate.innerHTML = `
      <div class="auth-gate-card">
        <div class="auth-gate-icon">🛡️</div>
        <h2>${escapeHtml(title)}</h2>
        <p>${escapeHtml(desc)}</p>
        <div class="demo-cred-box">
          <strong>Demo Admin Credentials:</strong><br>
          Email: <code>admin@civicconnect.local</code><br>
          Password: <code>Admin@123</code>
        </div>
        <div class="auth-gate-actions">
          <a href="${getPortalUrl('login')}?next=admin" class="btn btn-primary">Go to Login Page</a>
          <button id="quick-demo-admin-btn" class="btn btn-secondary" ${online ? '' : 'disabled'}>
            ⚡ Sign In as Demo Admin
          </button>
          <a href="${getPortalUrl('citizen')}" class="btn btn-outline">← Citizen Dashboard</a>
        </div>
      </div>
    `;

    document.getElementById('quick-demo-admin-btn')?.addEventListener('click', async () => {
      const res = await authService.login('admin@civicconnect.local', 'Admin@123');
      if (res.success) {
        showToast('Logged in as Municipal Admin!', 'success');
        window.location.reload();
      } else {
        showToast(res.error || 'Login failed', 'error');
      }
    });
  }

  renderUserHeader() {
    const container = document.getElementById('user-header-area');
    if (!container || !this.user) return;

    container.innerHTML = `
      <div class="user-profile-badge">
        <div class="user-avatar avatar-admin">${getInitials(this.user.fullName)}</div>
        <div class="user-info">
          <span class="user-name">${escapeHtml(this.user.fullName)}</span>
          <span class="user-role">Municipal Admin</span>
        </div>
      </div>
      <button id="logout-btn" type="button" class="btn btn-secondary btn-sm">Logout</button>
    `;

    document.getElementById('logout-btn')?.addEventListener('click', async () => {
      await authService.logout();
      window.location.href = getPortalUrl('login');
    });
  }

  initTabs() {
    document.querySelectorAll('[data-admin-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.adminTab;
        this.switchTab(tab);
      });
    });
  }

  switchTab(tab) {
    this.activeTab = tab;
    document.querySelectorAll('[data-admin-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.adminTab === tab);
    });
    document.querySelectorAll('[data-admin-panel]').forEach((panel) => {
      panel.classList.toggle('hidden', panel.dataset.adminPanel !== tab);
    });
  }

  async loadAll() {
    const [deptRes, overviewRes, usersRes] = await Promise.all([
      complaintService.getDepartments(),
      complaintService.getAdminOverview(),
      complaintService.getAdminUsers()
    ]);

    if (deptRes.success) {
      this.departments = deptRes.data;
      this.populateDepartmentDropdowns();
      this.renderDepartmentsTable();
    }

    if (usersRes.success) {
      this.users = usersRes.data;
      this.renderUsersTables();
    }

    if (overviewRes.success) {
      this.renderOverview(overviewRes.data);
    }

    await this.loadComplaints();
  }

  renderOverview(overview) {
    this.stats.update(overview.stats);

    const rateEl = document.getElementById('stat-resolution-rate');
    if (rateEl) rateEl.textContent = `${overview.stats.resolutionRate}%`;
    const unassignedEl = document.getElementById('stat-unassigned');
    if (unassignedEl) unassignedEl.textContent = overview.stats.unassigned;

    // Category Breakdown Bars
    const catContainer = document.getElementById('chart-by-category');
    if (catContainer) {
      const maxVal = Math.max(1, ...overview.byCategory.map((c) => c.count));
      catContainer.innerHTML = overview.byCategory.length
        ? overview.byCategory.map((c) => `
            <div class="bar-row">
              <div class="bar-label">${escapeHtml(c.category)}</div>
              <div class="bar-track">
                <div class="bar-fill bar-fill-blue" style="width:${Math.round((c.count / maxVal) * 100)}%"></div>
              </div>
              <div class="bar-value">${c.count}</div>
            </div>
          `).join('')
        : '<p class="muted-text">No complaints yet.</p>';
    }

    // Department Workload Bars
    const deptContainer = document.getElementById('chart-by-department');
    if (deptContainer) {
      const maxVal = Math.max(1, ...overview.byDepartment.map((d) => d.total));
      deptContainer.innerHTML = overview.byDepartment.length
        ? overview.byDepartment.map((d) => `
            <div class="bar-row">
              <div class="bar-label">${escapeHtml(d.code)} <small class="muted-text">(${d.resolved}/${d.total})</small></div>
              <div class="bar-track">
                <div class="bar-fill bar-fill-green" style="width:${Math.round((d.total / maxVal) * 100)}%"></div>
              </div>
              <div class="bar-value">${d.total}</div>
            </div>
          `).join('')
        : '<p class="muted-text">No departments found.</p>';
    }

    // Recent Audit Trail Logs
    const logsContainer = document.getElementById('admin-recent-logs');
    if (logsContainer) {
      logsContainer.innerHTML = overview.recentLogs.length
        ? overview.recentLogs.map((l) => `
            <div class="audit-log-item">
              <div class="audit-log-top">
                <span class="card-id">${escapeHtml(l.complaintId)}</span>
                <span class="badge ${getStatusBadgeClass(l.newStatus)}">${escapeHtml(l.newStatus)}</span>
                <span class="audit-log-time">${formatDate(l.createdAt, true)}</span>
              </div>
              <p class="audit-log-text">${escapeHtml(l.remarks || '')}</p>
              <small class="muted-text">By <strong>${escapeHtml(l.changedByName)}</strong> (${getRoleLabel(l.changedByRole)})</small>
            </div>
          `).join('')
        : '<p class="muted-text">No activity logs yet.</p>';
    }
  }

  initComplaintFilters() {
    const search = document.getElementById('admin-search-input');
    const cat = document.getElementById('admin-filter-category');
    const status = document.getElementById('admin-filter-status');
    const dept = document.getElementById('admin-filter-dept');
    const clear = document.getElementById('admin-clear-filters-btn');

    if (search) {
      search.addEventListener('input', () => {
        clearTimeout(this.debounceTimer);
        this.debounceTimer = setTimeout(() => this.loadComplaints(), 200);
      });
    }
    [cat, status, dept].forEach((el) => {
      if (el) el.addEventListener('change', () => this.loadComplaints());
    });
    if (clear) {
      clear.addEventListener('click', () => {
        if (search) search.value = '';
        if (cat) cat.value = 'All';
        if (status) status.value = 'All';
        if (dept) dept.value = 'All';
        this.loadComplaints();
      });
    }
  }

  async loadComplaints() {
    const query = document.getElementById('admin-search-input')?.value.trim() || '';
    const category = document.getElementById('admin-filter-category')?.value || 'All';
    const status = document.getElementById('admin-filter-status')?.value || 'All';
    const departmentId = document.getElementById('admin-filter-dept')?.value || 'All';

    const res = await complaintService.getComplaints({ query, category, status, departmentId });
    if (!res.success) {
      showToast(res.error || 'Failed to load complaints', 'error');
      return;
    }
    this.complaints = res.data;
    this.renderComplaintsTable();
  }

  renderComplaintsTable() {
    const tbody = document.getElementById('admin-complaints-tbody');
    const countEl = document.getElementById('admin-complaints-count');
    if (countEl) countEl.textContent = `${this.complaints.length} complaints`;
    if (!tbody) return;

    if (!this.complaints.length) {
      tbody.innerHTML = `
        <tr><td colspan="7" class="table-empty">Koi matching complaint nahi mili.</td></tr>
      `;
      return;
    }

    tbody.innerHTML = this.complaints.map((c) => `
      <tr>
        <td>
          <span class="card-id">${escapeHtml(c.id)}</span>
          <div class="table-subtext">${formatDate(c.createdAt)}</div>
        </td>
        <td>
          <div class="table-title">${escapeHtml(c.title)}</div>
          <div class="table-subtext">📍 ${escapeHtml(c.location)}</div>
        </td>
        <td>
          <span class="badge badge-category">${escapeHtml(c.category)}</span>
          <div class="table-subtext"><span class="badge badge-priority ${getPriorityBadgeClass(c.priority)}">${escapeHtml(c.priority)}</span></div>
        </td>
        <td>
          <span class="badge ${getStatusBadgeClass(c.status)}">
            <span class="status-dot"></span>${escapeHtml(c.status)}
          </span>
        </td>
        <td>
          ${c.departmentName
            ? `<div><strong>${escapeHtml(c.departmentCode || c.departmentName)}</strong></div>
               <div class="table-subtext">${escapeHtml(c.staffName || 'No officer selected')}</div>`
            : `<span class="muted-text">Unassigned</span>`
          }
        </td>
        <td>${escapeHtml(c.citizenName || 'Citizen')}</td>
        <td>
          <div class="table-actions">
            <button type="button" class="btn btn-primary btn-xs" data-action="assign" data-id="${escapeHtml(c.id)}">Assign</button>
            <button type="button" class="btn btn-outline btn-xs" data-action="view" data-id="${escapeHtml(c.id)}">View</button>
            <button type="button" class="btn btn-danger btn-xs" data-action="delete" data-id="${escapeHtml(c.id)}">Delete</button>
          </div>
        </td>
      </tr>
    `).join('');

    tbody.querySelectorAll('button[data-action]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.id;
        const action = btn.dataset.action;
        const complaint = this.complaints.find((c) => c.id === id);
        if (!complaint) return;

        if (action === 'assign') {
          this.openAssignModal(complaint);
        } else if (action === 'view') {
          this.detailsModal.open(complaint, {
            renderActions: (container, c, close) => {
              const assignBtn = document.createElement('button');
              assignBtn.type = 'button';
              assignBtn.className = 'btn btn-primary';
              assignBtn.textContent = 'Assign Dept / Staff';
              assignBtn.addEventListener('click', () => {
                close();
                this.openAssignModal(c);
              });
              container.appendChild(assignBtn);
            }
          });
        } else if (action === 'delete') {
          if (!window.confirm(`Complaint ${id} ko permanently delete karna chahte hain?`)) return;
          const del = await complaintService.deleteComplaint(id);
          if (del.success) {
            showToast(del.message, 'info');
            await this.loadAll();
          } else {
            showToast(del.error || 'Delete failed', 'error');
          }
        }
      });
    });
  }

  populateDepartmentDropdowns() {
    const filterDept = document.getElementById('admin-filter-dept');
    if (filterDept) {
      const current = filterDept.value || 'All';
      filterDept.innerHTML = `
        <option value="All">All Departments</option>
        <option value="unassigned">⚠️ Unassigned Only</option>
        ${this.departments.map((d) => `<option value="${d.id}">${escapeHtml(d.name)}</option>`).join('')}
      `;
      filterDept.value = current;
    }

    const assignDept = document.getElementById('assign-dept-select');
    if (assignDept) {
      assignDept.innerHTML = `
        <option value="">-- Select Department --</option>
        ${this.departments.map((d) => `<option value="${d.id}">${escapeHtml(d.name)} (${escapeHtml(d.code)})</option>`).join('')}
      `;
    }

    const newStaffDept = document.getElementById('staff-dept-select');
    if (newStaffDept) {
      newStaffDept.innerHTML = `
        <option value="">-- Select Department --</option>
        ${this.departments.map((d) => `<option value="${d.id}">${escapeHtml(d.name)} (${escapeHtml(d.code)})</option>`).join('')}
      `;
    }
  }

  initAssignModal() {
    const modal = document.getElementById('assign-modal');
    const closeBtn = document.getElementById('close-assign-modal');
    const cancelBtn = document.getElementById('cancel-assign-btn');
    const form = document.getElementById('assign-form');
    const deptSelect = document.getElementById('assign-dept-select');

    const close = () => {
      modal?.classList.add('hidden');
      document.body.classList.remove('modal-open');
      this.assignTargetId = null;
    };

    closeBtn?.addEventListener('click', close);
    cancelBtn?.addEventListener('click', close);
    modal?.addEventListener('click', (e) => {
      if (e.target === modal) close();
    });

    deptSelect?.addEventListener('change', () => {
      this.populateAssignStaffDropdown(Number(deptSelect.value));
    });

    form?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!this.assignTargetId) return;

      const departmentId = Number(document.getElementById('assign-dept-select').value);
      const staffId = document.getElementById('assign-staff-select').value;
      const priority = document.getElementById('assign-priority-select').value;
      const remarks = document.getElementById('assign-remarks-input').value.trim();

      if (!departmentId) {
        showToast('Kripya ek department select karein.', 'warning');
        return;
      }

      const res = await complaintService.assignComplaint(this.assignTargetId, {
        departmentId,
        staffId: staffId ? Number(staffId) : null,
        priority,
        remarks
      });

      if (res.success) {
        showToast(res.message, 'success');
        close();
        await this.loadAll();
      } else {
        showToast(res.error || 'Assignment failed', 'error');
      }
    });
  }

  populateAssignStaffDropdown(departmentId, selectedStaffId = '') {
    const staffSelect = document.getElementById('assign-staff-select');
    if (!staffSelect) return;

    const deptStaff = this.users.filter(
      (u) => u.role === CONFIG.ROLES.STAFF && u.isActive && u.departmentId === departmentId
    );

    staffSelect.innerHTML = `
      <option value="">-- Any Officer in Department (Optional) --</option>
      ${deptStaff.map((s) => `<option value="${s.id}">${escapeHtml(s.fullName)} (${escapeHtml(s.email)})</option>`).join('')}
    `;

    if (selectedStaffId) {
      staffSelect.value = String(selectedStaffId);
    } else if (deptStaff.length === 1) {
      staffSelect.value = String(deptStaff[0].id);
    }
  }

  openAssignModal(complaint) {
    this.assignTargetId = complaint.id;
    const modal = document.getElementById('assign-modal');
    document.getElementById('assign-complaint-summary').innerHTML = `
      <span class="card-id">${escapeHtml(complaint.id)}</span>
      <strong>${escapeHtml(complaint.title)}</strong>
      <div class="table-subtext">${escapeHtml(complaint.category)} • 📍 ${escapeHtml(complaint.location)}</div>
    `;

    const deptSelect = document.getElementById('assign-dept-select');
    const suggestedCode = CONFIG.CATEGORY_DEPT_CODE_MAP[complaint.category];
    const suggestedDept = this.departments.find((d) => d.code === suggestedCode);
    const defaultDeptId = complaint.assignedDepartmentId || suggestedDept?.id || '';

    deptSelect.value = defaultDeptId ? String(defaultDeptId) : '';
    this.populateAssignStaffDropdown(Number(defaultDeptId), complaint.assignedStaffId || '');

    document.getElementById('assign-priority-select').value = complaint.priority || 'Medium';
    document.getElementById('assign-remarks-input').value = '';

    modal?.classList.remove('hidden');
    document.body.classList.add('modal-open');
  }

  renderDepartmentsTable() {
    const tbody = document.getElementById('admin-departments-tbody');
    if (!tbody) return;
    tbody.innerHTML = this.departments.map((d) => `
      <tr>
        <td><span class="card-id">${escapeHtml(d.code)}</span></td>
        <td><strong>${escapeHtml(d.name)}</strong></td>
        <td>${escapeHtml(d.headOfficerName || '—')}</td>
        <td>${escapeHtml(d.contactEmail || '—')}</td>
        <td>${d.activeStaffCount}</td>
        <td>${d.complaintCount}</td>
      </tr>
    `).join('');
  }

  initDepartmentForm() {
    const form = document.getElementById('add-department-form');
    form?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('dept-name-input').value.trim();
      const code = document.getElementById('dept-code-input').value.trim();
      const headOfficerName = document.getElementById('dept-head-input').value.trim();
      const contactEmail = document.getElementById('dept-email-input').value.trim();

      const res = await complaintService.createDepartment({ name, code, headOfficerName, contactEmail });
      if (res.success) {
        showToast(res.message, 'success');
        form.reset();
        await this.loadAll();
      } else {
        showToast(res.error || 'Failed to add department', 'error');
      }
    });
  }

  renderUsersTables() {
    const staffTbody = document.getElementById('admin-staff-tbody');
    const citizensTbody = document.getElementById('admin-citizens-tbody');

    const staff = this.users.filter((u) => u.role === CONFIG.ROLES.STAFF);
    const citizens = this.users.filter((u) => u.role === CONFIG.ROLES.CITIZEN);

    if (staffTbody) {
      staffTbody.innerHTML = staff.length
        ? staff.map((s) => `
            <tr>
              <td>
                <strong>${escapeHtml(s.fullName)}</strong>
                <div class="table-subtext">${escapeHtml(s.email)}</div>
              </td>
              <td>${escapeHtml(s.departmentName || 'Unassigned')}</td>
              <td>${s.activeTasks} active / ${s.resolvedTasks} resolved</td>
              <td>
                <span class="badge ${s.isActive ? 'badge-resolved' : 'badge-rejected'}">
                  ${s.isActive ? 'Active' : 'Disabled'}
                </span>
              </td>
              <td>
                <button type="button" class="btn btn-outline btn-xs" data-toggle-staff="${s.id}" data-active="${s.isActive ? '1' : '0'}">
                  ${s.isActive ? 'Disable' : 'Activate'}
                </button>
              </td>
            </tr>
          `).join('')
        : '<tr><td colspan="5" class="table-empty">No staff accounts found.</td></tr>';

      staffTbody.querySelectorAll('button[data-toggle-staff]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const staffId = Number(btn.dataset.toggleStaff);
          const currentlyActive = btn.dataset.active === '1';
          const res = await complaintService.updateStaff(staffId, { isActive: !currentlyActive });
          if (res.success) {
            showToast(res.message, 'info');
            await this.loadAll();
          } else {
            showToast(res.error || 'Update failed', 'error');
          }
        });
      });
    }

    if (citizensTbody) {
      citizensTbody.innerHTML = citizens.length
        ? citizens.map((c) => `
            <tr>
              <td><strong>${escapeHtml(c.fullName)}</strong></td>
              <td>${escapeHtml(c.email)}</td>
              <td>${escapeHtml(c.phone || '—')}</td>
              <td>${c.submittedComplaints}</td>
              <td>${formatDate(c.createdAt)}</td>
            </tr>
          `).join('')
        : '<tr><td colspan="5" class="table-empty">No citizens registered yet.</td></tr>';
    }
  }

  initStaffForm() {
    const form = document.getElementById('add-staff-form');
    form?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fullName = document.getElementById('staff-name-input').value.trim();
      const email = document.getElementById('staff-email-input').value.trim();
      const phone = document.getElementById('staff-phone-input').value.trim();
      const password = document.getElementById('staff-password-input').value;
      const departmentId = Number(document.getElementById('staff-dept-select').value);

      const res = await complaintService.createStaff({ fullName, email, phone, password, departmentId });
      if (res.success) {
        showToast(res.message, 'success');
        form.reset();
        await this.loadAll();
      } else {
        showToast(res.error || 'Failed to add staff member', 'error');
      }
    });
  }

  initResetDemoModal() {
    const trigger = document.getElementById('reset-demo-btn');
    const modal = document.getElementById('reset-confirm-modal');
    const closeBtn = document.getElementById('close-reset-modal');
    const cancelBtn = document.getElementById('cancel-reset-btn');
    const confirmBtn = document.getElementById('confirm-reset-btn');

    const close = () => {
      modal?.classList.add('hidden');
      document.body.classList.remove('modal-open');
    };

    trigger?.addEventListener('click', () => {
      modal?.classList.remove('hidden');
      document.body.classList.add('modal-open');
    });
    closeBtn?.addEventListener('click', close);
    cancelBtn?.addEventListener('click', close);
    modal?.addEventListener('click', (e) => {
      if (e.target === modal) close();
    });

    confirmBtn?.addEventListener('click', async () => {
      const res = await complaintService.resetDemoData();
      close();
      if (res.success) {
        showToast(res.message, 'info');
        await this.loadAll();
      } else {
        showToast(res.error || 'Reset failed', 'error');
      }
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new AdminPortalApp().init();
});
