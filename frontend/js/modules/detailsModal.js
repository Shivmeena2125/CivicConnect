/**
 * CivicConnect — Complaint Details & Live Status History Modal
 *
 * Shared across Citizen, Admin, and Staff dashboards!
 * Displays:
 *   - Complaint metadata, priority, status, assigned department & staff officer
 *   - Citizen evidence photo + Staff resolution proof photo (side-by-side when both exist)
 *   - Live chronological status timeline fetched from `/api/complaints/:id/status-history`
 */

import { complaintService } from '../services/complaintService.js';
import {
  escapeHtml,
  formatDate,
  getStatusBadgeClass,
  getPriorityBadgeClass,
  getRoleLabel,
  resolveAssetUrl
} from './uiUtils.js';

export class DetailsModal {
  constructor() {
    this.modalEl = document.getElementById('details-modal');
    this.modalBodyEl = document.getElementById('details-modal-body');
    this.modalFooterActionsEl = document.getElementById('details-modal-actions');
    this.closeBtn = document.getElementById('close-details-modal');
    this.closeFooterBtn = document.getElementById('close-details-footer-btn');

    this.initEvents();
  }

  initEvents() {
    if (this.closeBtn) {
      this.closeBtn.addEventListener('click', () => this.close());
    }
    if (this.closeFooterBtn) {
      this.closeFooterBtn.addEventListener('click', () => this.close());
    }
    if (this.modalEl) {
      this.modalEl.addEventListener('click', (e) => {
        if (e.target === this.modalEl) this.close();
      });
    }
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.modalEl && !this.modalEl.classList.contains('hidden')) {
        this.close();
      }
    });
  }

  async open(complaint, options = {}) {
    if (!this.modalEl || !this.modalBodyEl || !complaint) return;

    this.renderComplaint(complaint, complaint.statusHistory || null, options);
    this.modalEl.classList.remove('hidden');
    document.body.classList.add('modal-open');

    // Always fetch latest status history from backend API so updates across dashboards appear live
    if (!complaint.statusHistory) {
      const historyRes = await complaintService.getStatusHistory(complaint.id);
      if (historyRes.success) {
        this.renderTimeline(historyRes.data);
      } else {
        this.renderTimelineError();
      }
    }
  }

  renderComplaint(complaint, history, options = {}) {
    const statusClass = getStatusBadgeClass(complaint.status);
    const priorityClass = getPriorityBadgeClass(complaint.priority);

    this.modalBodyEl.innerHTML = `
      <div class="modal-detail-header">
        <div>
          <span class="detail-id">${escapeHtml(complaint.id)}</span>
          <h2 class="detail-title">${escapeHtml(complaint.title)}</h2>
        </div>
        <div class="detail-badges">
          <span class="badge ${statusClass}">
            <span class="status-dot"></span>${escapeHtml(complaint.status)}
          </span>
          <span class="badge badge-priority ${priorityClass}">
            ${escapeHtml(complaint.priority || 'Medium')} Priority
          </span>
          <span class="badge badge-category">${escapeHtml(complaint.category)}</span>
        </div>
      </div>

      <div class="detail-grid">
        <div class="detail-item">
          <span class="detail-label">📍 Location</span>
          <span class="detail-value">${escapeHtml(complaint.location)}</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">📅 Reported On</span>
          <span class="detail-value">${formatDate(complaint.createdAt, true)}</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">🏢 Assigned Department</span>
          <span class="detail-value">${complaint.departmentName ? escapeHtml(complaint.departmentName) : '<em class="muted-text">Awaiting Admin Assignment</em>'}</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">👷 Assigned Staff Officer</span>
          <span class="detail-value">${complaint.staffName ? escapeHtml(complaint.staffName) : '<em class="muted-text">Not assigned yet</em>'}</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">👤 Reported By</span>
          <span class="detail-value">${escapeHtml(complaint.citizenName || 'Citizen')}</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">🕒 Last Updated</span>
          <span class="detail-value">${formatDate(complaint.updatedAt || complaint.createdAt, true)}</span>
        </div>
      </div>

      ${complaint.latestRemark ? `
        <div class="detail-remark-banner">
          <strong>Latest Official Remark:</strong> ${escapeHtml(complaint.latestRemark)}
        </div>
      ` : ''}

      <div class="detail-section">
        <h4 class="detail-section-heading">Detailed Description</h4>
        <p class="detail-description">${escapeHtml(complaint.description)}</p>
      </div>

      <div class="detail-section">
        <h4 class="detail-section-heading">Photographic Evidence</h4>
        <div class="detail-photos-grid ${complaint.photoUrl && complaint.resolutionPhotoUrl ? 'two-col' : ''}">
          <div class="photo-block">
            <span class="photo-block-label">Citizen Evidence Photo</span>
            ${complaint.photoUrl ? `
              <div class="detail-photo-container">
                <img src="${escapeHtml(resolveAssetUrl(complaint.photoUrl))}" alt="Citizen Complaint Evidence" class="detail-photo" />
              </div>
            ` : `
              <div class="no-photo-box">
                <span class="no-photo-icon">📷</span>
                <p>No evidence photo attached by citizen.</p>
              </div>
            `}
          </div>
          ${complaint.resolutionPhotoUrl ? `
            <div class="photo-block">
              <span class="photo-block-label photo-label-resolved">✅ Staff Resolution Proof</span>
              <div class="detail-photo-container">
                <img src="${escapeHtml(resolveAssetUrl(complaint.resolutionPhotoUrl))}" alt="Staff Resolution Proof Photo" class="detail-photo" />
              </div>
            </div>
          ` : ''}
        </div>
      </div>

      <div class="detail-section">
        <h4 class="detail-section-heading">Tracking Timeline & Audit History</h4>
        <div id="detail-timeline-container" class="timeline">
          <p class="muted-text" style="font-size:0.85rem;">Loading live status history...</p>
        </div>
      </div>
    `;

    if (this.modalFooterActionsEl) {
      this.modalFooterActionsEl.innerHTML = '';
      if (typeof options.renderActions === 'function') {
        options.renderActions(this.modalFooterActionsEl, complaint, () => this.close());
      }
    }

    if (history) {
      this.renderTimeline(history);
    }
  }

  renderTimeline(history = []) {
    const container = document.getElementById('detail-timeline-container');
    if (!container) return;

    if (!history.length) {
      container.innerHTML = `<p class="muted-text" style="font-size:0.85rem;">No status updates recorded yet.</p>`;
      return;
    }

    container.innerHTML = history.map((item) => {
      const badgeClass = getStatusBadgeClass(item.newStatus);
      return `
        <div class="timeline-item">
          <div class="timeline-dot ${badgeClass}"></div>
          <div class="timeline-content">
            <div class="timeline-header">
              <span class="badge ${badgeClass}">
                ${item.previousStatus ? `${escapeHtml(item.previousStatus)} → ` : ''}${escapeHtml(item.newStatus)}
              </span>
              <span class="timeline-time">${formatDate(item.createdAt, true)}</span>
            </div>
            ${item.remarks ? `<p class="timeline-remark">${escapeHtml(item.remarks)}</p>` : ''}
            <span class="timeline-actor">
              Updated by <strong>${escapeHtml(item.changedByName)}</strong> (${getRoleLabel(item.changedByRole)})
            </span>
          </div>
        </div>
      `;
    }).join('');
  }

  renderTimelineError() {
    const container = document.getElementById('detail-timeline-container');
    if (container) {
      container.innerHTML = `<p class="muted-text" style="font-size:0.85rem;">Could not load status history.</p>`;
    }
  }

  close() {
    if (this.modalEl) {
      this.modalEl.classList.add('hidden');
      document.body.classList.remove('modal-open');
    }
  }
}
