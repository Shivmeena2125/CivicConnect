/**
 * CivicConnect — Shared UI Utilities
 */

export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function formatDate(isoString, includeTime = false) {
  if (!isoString) return '—';
  try {
    const d = new Date(isoString);
    const opts = {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    };
    if (includeTime) {
      opts.hour = '2-digit';
      opts.minute = '2-digit';
      opts.hour12 = true;
    }
    return d.toLocaleDateString('en-IN', opts);
  } catch {
    return isoString;
  }
}

export function getStatusBadgeClass(status) {
  switch (status) {
    case 'Pending':
      return 'badge-pending';
    case 'Assigned':
      return 'badge-assigned';
    case 'In Progress':
      return 'badge-inprogress';
    case 'Resolved':
      return 'badge-resolved';
    case 'Rejected':
      return 'badge-rejected';
    default:
      return 'badge-default';
  }
}

export function getPriorityBadgeClass(priority) {
  switch (priority) {
    case 'Critical':
      return 'priority-critical';
    case 'High':
      return 'priority-high';
    case 'Medium':
      return 'priority-medium';
    case 'Low':
      return 'priority-low';
    default:
      return 'priority-medium';
  }
}

export function getCategoryIcon(category) {
  switch (category) {
    case 'Road Damage':
      return '🚧';
    case 'Garbage':
      return '🗑️';
    case 'Streetlight':
      return '💡';
    case 'Water Leakage':
      return '🚰';
    default:
      return '📌';
  }
}

export function getRoleLabel(role) {
  if (role === 'ROLE_ADMIN') return 'Admin';
  if (role === 'ROLE_STAFF') return 'Staff';
  return 'Citizen';
}

export function getInitials(name) {
  if (!name) return 'U';
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || 'U';
}

export function showToast(message, type = 'info') {
  const toastContainer = document.getElementById('toast-container');
  if (!toastContainer) return;

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;

  const iconMap = {
    success: '✅',
    error: '❌',
    info: 'ℹ️',
    warning: '⚠️'
  };

  toast.innerHTML = `
    <span class="toast-icon">${iconMap[type] || '🔔'}</span>
    <span class="toast-message">${escapeHtml(message)}</span>
    <button class="toast-close" aria-label="Close notification">&times;</button>
  `;

  toast.querySelector('.toast-close').addEventListener('click', () => toast.remove());
  toastContainer.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('toast-fadeout');
    setTimeout(() => toast.remove(), 300);
  }, 4500);
}

export function initSidebarToggle() {
  const sidebarToggle = document.getElementById('sidebar-toggle');
  const sidebar = document.getElementById('app-sidebar');
  const overlay = document.getElementById('sidebar-overlay');

  if (sidebarToggle) {
    sidebarToggle.addEventListener('click', () => {
      if (sidebar) sidebar.classList.toggle('open');
      if (overlay) overlay.classList.toggle('show');
    });
  }
  if (overlay) {
    overlay.addEventListener('click', () => {
      if (sidebar) sidebar.classList.remove('open');
      overlay.classList.remove('show');
    });
  }
}

export function resolveAssetUrl(url) {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
    return url;
  }
  return url;
}

/**
 * Compresses large images on client side via Canvas and returns a File object
 * suitable for `FormData` multipart upload (still preserving genuine binary upload!).
 */
export function compressImageToFile(file, maxDim = 1200, quality = 0.8) {
  return new Promise((resolve, reject) => {
    if (file.size <= 350 * 1024) {
      resolve(file); // Already lightweight — upload as-is
      return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;
        if (width > height && width > maxDim) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else if (height >= width && height > maxDim) {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);

        canvas.toBlob(
          (blob) => {
            if (!blob) return reject(new Error('Image compression failed'));
            const baseName = (file.name || 'photo').replace(/\.[^.]+$/, '');
            const compressed = new File([blob], `${baseName}.jpg`, {
              type: 'image/jpeg',
              lastModified: Date.now()
            });
            resolve(compressed.size < file.size ? compressed : file);
          },
          'image/jpeg',
          quality
        );
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = ev.target.result;
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

export function setBackendStatusIndicator(online, detailText = '') {
  const dot = document.getElementById('backend-status-dot');
  const label = document.getElementById('backend-status-text');
  if (dot) {
    dot.className = online ? 'pulsing-dot' : 'offline-dot';
  }
  if (label) {
    label.textContent = detailText || (online ? 'Live API + SQLite DB' : 'Backend Offline');
  }
}
