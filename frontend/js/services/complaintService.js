/**
 * CivicConnect — Complaint, Department, Staff & Admin API Service
 *
 * Service Layer Pattern in action!
 * Phase 1 talked to localStorage; Phase 2/3 cleanly swapped this exact layer
 * to talk to the live REST API + SQLite database without coupling UI modules.
 */

import { apiRequest } from './apiClient.js';

function toQueryString(params = {}) {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '' && v !== 'All') {
      sp.set(k, String(v));
    }
  });
  const str = sp.toString();
  return str ? `?${str}` : '';
}

class ComplaintService {
  async checkHealth() {
    const res = await apiRequest('/health');
    return res.ok ? { online: true, info: res.data } : { online: false, error: res.error };
  }

  async getDepartments() {
    const res = await apiRequest('/departments');
    if (!res.ok) return { success: false, error: res.error, data: [] };
    return { success: true, data: res.data.data || [] };
  }

  async getComplaints(filters = {}) {
    const qs = toQueryString({
      search: filters.query || filters.search || '',
      category: filters.category || 'All',
      status: filters.status || 'All',
      priority: filters.priority || 'All',
      departmentId: filters.departmentId || 'All',
      mine: filters.mine ? 'true' : ''
    });
    const res = await apiRequest(`/complaints${qs}`);
    if (!res.ok) return { success: false, error: res.error, offline: res.offline, data: [] };
    return { success: true, data: res.data.data || [] };
  }

  async getDashboardStats(filters = {}) {
    const qs = toQueryString({
      mine: filters.mine ? 'true' : '',
      departmentId: filters.departmentId || 'All'
    });
    const res = await apiRequest(`/complaints/stats${qs}`);
    if (!res.ok) {
      return {
        success: false,
        error: res.error,
        data: { total: 0, pending: 0, assigned: 0, inProgress: 0, resolved: 0, rejected: 0 }
      };
    }
    return { success: true, data: res.data.data };
  }

  async getComplaintById(id) {
    const res = await apiRequest(`/complaints/${encodeURIComponent(id)}`);
    if (!res.ok) return { success: false, error: res.error, data: null };
    return { success: true, data: res.data.data };
  }

  async getStatusHistory(id) {
    const res = await apiRequest(`/complaints/${encodeURIComponent(id)}/status-history`);
    if (!res.ok) return { success: false, error: res.error, data: [] };
    return { success: true, data: res.data.data || [] };
  }

  /**
   * Creates a complaint using multipart/form-data when an image file is attached.
   */
  async createComplaint({ title, category, priority, location, description, photoFile }) {
    let body;
    if (photoFile) {
      body = new FormData();
      body.append('title', title);
      body.append('category', category);
      body.append('priority', priority || 'Medium');
      body.append('location', location);
      body.append('description', description);
      body.append('photo', photoFile, photoFile.name || 'evidence.jpg');
    } else {
      body = { title, category, priority: priority || 'Medium', location, description };
    }

    const res = await apiRequest('/complaints', {
      method: 'POST',
      body
    });
    if (!res.ok) {
      return { success: false, status: res.status, error: res.error };
    }
    return { success: true, complaint: res.data.data, message: res.data.message };
  }

  async assignComplaint(id, { departmentId, staffId, priority, remarks }) {
    const res = await apiRequest(`/complaints/${encodeURIComponent(id)}/assign`, {
      method: 'PATCH',
      body: { departmentId, staffId: staffId || null, priority, remarks }
    });
    if (!res.ok) return { success: false, error: res.error };
    return { success: true, complaint: res.data.data, message: res.data.message };
  }

  async updateComplaintStatus(id, { status, remarks, resolutionPhotoFile }) {
    let body;
    if (resolutionPhotoFile) {
      body = new FormData();
      body.append('status', status);
      body.append('remarks', remarks || '');
      body.append('resolutionPhoto', resolutionPhotoFile, resolutionPhotoFile.name || 'resolution.jpg');
    } else {
      body = { status, remarks: remarks || '' };
    }

    const res = await apiRequest(`/complaints/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body
    });
    if (!res.ok) return { success: false, error: res.error };
    return { success: true, complaint: res.data.data, message: res.data.message };
  }

  async deleteComplaint(id) {
    const res = await apiRequest(`/complaints/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
    if (!res.ok) return { success: false, error: res.error };
    return { success: true, message: res.data.message };
  }

  // --- Staff Queue ---
  async getStaffComplaints(filters = {}) {
    const qs = toQueryString({
      search: filters.query || '',
      status: filters.status || 'All',
      priority: filters.priority || 'All',
      assignedToMe: filters.assignedToMe ? 'true' : ''
    });
    const res = await apiRequest(`/staff/complaints${qs}`);
    if (!res.ok) return { success: false, error: res.error, status: res.status, data: [] };
    return {
      success: true,
      data: res.data.data || [],
      stats: res.data.stats,
      department: res.data.department
    };
  }

  // --- Admin Endpoints ---
  async getAdminOverview() {
    const res = await apiRequest('/admin/overview');
    if (!res.ok) return { success: false, error: res.error, status: res.status };
    return { success: true, data: res.data.data };
  }

  async getAdminUsers() {
    const res = await apiRequest('/admin/users');
    if (!res.ok) return { success: false, error: res.error };
    return { success: true, data: res.data.data || [] };
  }

  async createDepartment(payload) {
    const res = await apiRequest('/admin/departments', {
      method: 'POST',
      body: payload
    });
    if (!res.ok) return { success: false, error: res.error };
    return { success: true, data: res.data.data, message: res.data.message };
  }

  async createStaff(payload) {
    const res = await apiRequest('/admin/staff', {
      method: 'POST',
      body: payload
    });
    if (!res.ok) return { success: false, error: res.error };
    return { success: true, data: res.data.data, message: res.data.message };
  }

  async updateStaff(staffId, payload) {
    const res = await apiRequest(`/admin/staff/${staffId}`, {
      method: 'PATCH',
      body: payload
    });
    if (!res.ok) return { success: false, error: res.error };
    return { success: true, message: res.data.message };
  }

  async resetDemoData() {
    const res = await apiRequest('/admin/reset-demo', { method: 'POST' });
    if (!res.ok) return { success: false, error: res.error };
    return { success: true, message: res.data.message };
  }
}

export const complaintService = new ComplaintService();
