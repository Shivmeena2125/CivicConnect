/**
 * CivicConnect — Complaint Cards List View Module
 */

import {
  escapeHtml,
  formatDate,
  getStatusBadgeClass,
  getPriorityBadgeClass,
  getCategoryIcon
} from './uiUtils.js';

export class ComplaintList {
  constructor() {
    this.containerEl = document.getElementById('complaint-list-container');
    this.resultsCountEl = document.getElementById('results-count');
    this.onSelectCallback = null;

    this.initEvents();
  }

  initEvents() {
    if (!this.containerEl) return;

    this.containerEl.addEventListener('click', (e) => {
      const card = e.target.closest('.complaint-card');
      if (!card) return;
      const complaintId = card.dataset.id;
      if (complaintId && this.onSelectCallback) {
        this.onSelectCallback(complaintId);
      }
    });
  }

  onSelectComplaint(callback) {
    this.onSelectCallback = callback;
  }

  render(complaints, emptyMessage = null) {
    if (!this.containerEl) return;

    if (this.resultsCountEl) {
      this.resultsCountEl.textContent = `${complaints.length} complaint${complaints.length === 1 ? '' : 's'} found`;
    }

    if (!complaints || complaints.length === 0) {
      this.containerEl.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">🔍</div>
          <h3>${escapeHtml(emptyMessage?.title || 'Koi Complaint Nahi Mili')}</h3>
          <p>${escapeHtml(emptyMessage?.subtitle || 'Aapke search query ya selected filters ke mutabik koi complaint record nahi hai.')}</p>
          <button id="empty-reset-filters-btn" class="btn btn-secondary btn-sm">Clear All Filters</button>
        </div>
      `;

      const emptyResetBtn = document.getElementById('empty-reset-filters-btn');
      if (emptyResetBtn) {
        emptyResetBtn.addEventListener('click', () => {
          const clearBtn = document.getElementById('clear-filters-btn');
          if (clearBtn) clearBtn.click();
        });
      }
      return;
    }

    this.containerEl.innerHTML = complaints.map((c) => {
      const statusClass = getStatusBadgeClass(c.status);
      const priorityClass = getPriorityBadgeClass(c.priority);
      const categoryIcon = getCategoryIcon(c.category);

      return `
        <article class="complaint-card" data-id="${escapeHtml(c.id)}">
          <div class="card-header">
            <div class="card-id-wrapper">
              <span class="card-id">${escapeHtml(c.id)}</span>
              <span class="badge ${statusClass}">
                <span class="status-dot"></span>${escapeHtml(c.status)}
              </span>
              <span class="badge badge-priority ${priorityClass}">
                ${escapeHtml(c.priority || 'Medium')}
              </span>
            </div>
            <span class="card-date">${formatDate(c.createdAt)}</span>
          </div>

          <h3 class="card-title">${escapeHtml(c.title)}</h3>
          <p class="card-description">${escapeHtml(c.description)}</p>

          <div class="card-metadata">
            <span class="meta-item">
              <span class="meta-icon">${categoryIcon}</span>
              <span class="meta-text">${escapeHtml(c.category)}</span>
            </span>
            <span class="meta-item" title="${escapeHtml(c.location)}">
              <span class="meta-icon">📍</span>
              <span class="meta-text">${escapeHtml(c.location)}</span>
            </span>
            ${c.departmentName ? `
              <span class="meta-item meta-dept" title="Assigned Department">
                <span class="meta-icon">🏢</span>
                <span class="meta-text">${escapeHtml(c.departmentCode || c.departmentName)}</span>
              </span>
            ` : ''}
            ${c.photoUrl ? `
              <span class="meta-item meta-photo" title="Evidence photo attached">
                <span class="meta-icon">📷</span>
                <span class="meta-text">Photo</span>
              </span>
            ` : ''}
            ${c.resolutionPhotoUrl ? `
              <span class="meta-item meta-proof" title="Resolution proof uploaded">
                <span class="meta-icon">✅</span>
                <span class="meta-text">Proof</span>
              </span>
            ` : ''}
          </div>

          ${c.latestRemark ? `
            <div class="card-remark">💬 ${escapeHtml(c.latestRemark)}</div>
          ` : ''}

          <div class="card-footer">
            <span class="card-assignee">
              ${c.staffName ? `Officer: <strong>${escapeHtml(c.staffName)}</strong>` : 'Awaiting Assignment'}
            </span>
            <button type="button" class="btn btn-outline btn-sm view-details-btn" data-id="${escapeHtml(c.id)}">
              Track & Details →
            </button>
          </div>
        </article>
      `;
    }).join('');
  }
}
