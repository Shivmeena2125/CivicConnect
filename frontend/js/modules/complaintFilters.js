/**
 * CivicConnect — Complaint Search & Filters Module
 */

export class ComplaintFilters {
  constructor(options = {}) {
    this.searchInput = document.getElementById('search-input');
    this.categorySelect = document.getElementById('filter-category');
    this.statusSelect = document.getElementById('filter-status');
    this.prioritySelect = document.getElementById('filter-priority');
    this.clearBtn = document.getElementById('clear-filters-btn');
    this.onFilterChange = options.onFilterChange || null;
    this.debounceTimer = null;

    this.initEvents();
  }

  initEvents() {
    if (this.searchInput) {
      this.searchInput.addEventListener('input', () => {
        clearTimeout(this.debounceTimer);
        this.debounceTimer = setTimeout(() => this.emitChange(), 200);
      });
    }

    [this.categorySelect, this.statusSelect, this.prioritySelect].forEach((sel) => {
      if (sel) sel.addEventListener('change', () => this.emitChange());
    });

    if (this.clearBtn) {
      this.clearBtn.addEventListener('click', () => this.resetFilters());
    }
  }

  getFilters() {
    return {
      query: this.searchInput ? this.searchInput.value.trim() : '',
      category: this.categorySelect ? this.categorySelect.value : 'All',
      status: this.statusSelect ? this.statusSelect.value : 'All',
      priority: this.prioritySelect ? this.prioritySelect.value : 'All'
    };
  }

  emitChange() {
    if (this.onFilterChange) {
      this.onFilterChange(this.getFilters());
    }
  }

  resetFilters() {
    if (this.searchInput) this.searchInput.value = '';
    if (this.categorySelect) this.categorySelect.value = 'All';
    if (this.statusSelect) this.statusSelect.value = 'All';
    if (this.prioritySelect) this.prioritySelect.value = 'All';
    this.emitChange();
  }
}
