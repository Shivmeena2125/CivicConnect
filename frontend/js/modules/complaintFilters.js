import { complaintService } from '../services/complaintService.js';

export class ComplaintFilters {
  constructor(options = {}) {
    this.searchInput = document.getElementById('search-input');
    this.categorySelect = document.getElementById('filter-category');
    this.statusSelect = document.getElementById('filter-status');
    this.clearBtn = document.getElementById('clear-filters-btn');

    this.onFilterChange = options.onFilterChange || null;
    this.debounceTimer = null;

    this.initEvents();
  }

  initEvents() {
    if (this.searchInput) {
      this.searchInput.addEventListener('input', () => {
        clearTimeout(this.debounceTimer);
        this.debounceTimer = setTimeout(() => {
          this.applyFilters();
        }, 150);
      });
    }

    if (this.categorySelect) {
      this.categorySelect.addEventListener('change', () => this.applyFilters());
    }

    if (this.statusSelect) {
      this.statusSelect.addEventListener('change', () => this.applyFilters());
    }

    if (this.clearBtn) {
      this.clearBtn.addEventListener('click', () => this.resetFilters());
    }
  }

  applyFilters() {
    const query = this.searchInput ? this.searchInput.value : '';
    const category = this.categorySelect ? this.categorySelect.value : 'All';
    const status = this.statusSelect ? this.statusSelect.value : 'All';

    const filtered = complaintService.filterComplaints({
      query,
      category,
      status
    });

    if (this.onFilterChange) {
      this.onFilterChange(filtered);
    }
  }

  resetFilters() {
    if (this.searchInput) this.searchInput.value = '';
    if (this.categorySelect) this.categorySelect.value = 'All';
    if (this.statusSelect) this.statusSelect.value = 'All';

    this.applyFilters();
  }
}
