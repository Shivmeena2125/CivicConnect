/**
 * CivicConnect — Dashboard Stats Module
 */

export class DashboardStats {
  constructor() {
    this.totalEl = document.getElementById('stat-total');
    this.pendingEl = document.getElementById('stat-pending');
    this.assignedEl = document.getElementById('stat-assigned');
    this.inProgressEl = document.getElementById('stat-inprogress');
    this.resolvedEl = document.getElementById('stat-resolved');
    this.rejectedEl = document.getElementById('stat-rejected');
  }

  update(stats = {}) {
    if (this.totalEl) this.totalEl.textContent = stats.total ?? 0;
    if (this.pendingEl) this.pendingEl.textContent = stats.pending ?? 0;
    if (this.assignedEl) this.assignedEl.textContent = stats.assigned ?? 0;
    if (this.inProgressEl) this.inProgressEl.textContent = stats.inProgress ?? 0;
    if (this.resolvedEl) this.resolvedEl.textContent = stats.resolved ?? 0;
    if (this.rejectedEl) this.rejectedEl.textContent = stats.rejected ?? 0;
  }
}
