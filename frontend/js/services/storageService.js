import { CONFIG } from '../config.js';

class StorageService {
  constructor() {
    this.storageKey = CONFIG.STORAGE_KEY;
  }

  isStorageAvailable() {
    try {
      const testKey = '__civic_storage_test__';
      localStorage.setItem(testKey, testKey);
      localStorage.removeItem(testKey);
      return true;
    } catch (e) {
      console.warn('localStorage is not available in this environment:', e);
      return false;
    }
  }

  loadComplaints() {
    if (!this.isStorageAvailable()) {
      return JSON.parse(JSON.stringify(CONFIG.SAMPLE_COMPLAINTS));
    }

    try {
      const rawData = localStorage.getItem(this.storageKey);
      if (!rawData) {
        this.saveComplaints(CONFIG.SAMPLE_COMPLAINTS);
        return JSON.parse(JSON.stringify(CONFIG.SAMPLE_COMPLAINTS));
      }

      const parsed = JSON.parse(rawData);
      if (!Array.isArray(parsed)) {
        throw new Error('Stored data is not a valid array');
      }

      return parsed;
    } catch (error) {
      console.error('Failed to parse stored complaints data. Re-seeding sample data.', error);
      this.saveComplaints(CONFIG.SAMPLE_COMPLAINTS);
      return JSON.parse(JSON.stringify(CONFIG.SAMPLE_COMPLAINTS));
    }
  }

  saveComplaints(complaints) {
    if (!this.isStorageAvailable()) {
      return { success: false, error: 'Browser localStorage is not available.' };
    }

    try {
      const serialized = JSON.stringify(complaints);
      localStorage.setItem(this.storageKey, serialized);
      return { success: true };
    } catch (error) {
      console.error('Error saving to localStorage:', error);

      const isQuotaError = 
        error.name === 'QuotaExceededError' || 
        error.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
        error.code === 22;

      if (isQuotaError) {
        return {
          success: false,
          error: 'Browser demo storage full ho gaya hai! Large photos remove karein ya Demo Data reset karein.'
        };
      }

      return {
        success: false,
        error: 'Data save karte waqt unknown error aaya: ' + (error.message || 'Storage error')
      };
    }
  }

  resetToSampleData() {
    const freshSampleData = JSON.parse(JSON.stringify(CONFIG.SAMPLE_COMPLAINTS));
    this.saveComplaints(freshSampleData);
    return freshSampleData;
  }
}

export const storageService = new StorageService();
