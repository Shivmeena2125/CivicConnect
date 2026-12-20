/**
 * CivicConnect — Server-Side Input Validators
 */

const CONFIG = require('../config');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[0-9+\-\s]{7,15}$/;

function validateRegisterInput(data) {
  const fullName = String(data.fullName || '').trim();
  const email = String(data.email || '').trim().toLowerCase();
  const phone = String(data.phone || '').trim();
  const password = String(data.password || '');

  if (fullName.length < 3 || fullName.length > 80) {
    return { valid: false, error: 'Full name 3 se 80 characters ke beech hona chahiye.' };
  }
  if (!EMAIL_REGEX.test(email)) {
    return { valid: false, error: 'Kripya ek valid email address enter karein.' };
  }
  if (phone && !PHONE_REGEX.test(phone)) {
    return { valid: false, error: 'Kripya valid phone number enter karein.' };
  }
  if (password.length < 6 || password.length > 72) {
    return { valid: false, error: 'Password kam se kam 6 characters ka hona chahiye.' };
  }
  return { valid: true, value: { fullName, email, phone: phone || null, password } };
}

function validateLoginInput(data) {
  const email = String(data.email || '').trim().toLowerCase();
  const password = String(data.password || '');

  if (!EMAIL_REGEX.test(email)) {
    return { valid: false, error: 'Kripya valid email address enter karein.' };
  }
  if (!password) {
    return { valid: false, error: 'Password required hai.' };
  }
  return { valid: true, value: { email, password } };
}

function validateComplaintInput(data) {
  const title = String(data.title || '').trim();
  const category = String(data.category || '').trim();
  const location = String(data.location || '').trim();
  const description = String(data.description || '').trim();
  const priority = String(data.priority || 'Medium').trim();

  if (title.length < 5 || title.length > 100) {
    return { valid: false, error: 'Complaint title 5 se 100 characters ke beech hona chahiye.' };
  }
  if (!CONFIG.CATEGORIES.includes(category)) {
    return { valid: false, error: 'Kripya ek valid category select karein.' };
  }
  if (location.length < 5 || location.length > 150) {
    return { valid: false, error: 'Location 5 se 150 characters ke beech honi chahiye.' };
  }
  if (description.length < 10 || description.length > 1000) {
    return { valid: false, error: 'Description 10 se 1000 characters ke beech honi chahiye.' };
  }
  if (!CONFIG.PRIORITIES.includes(priority)) {
    return { valid: false, error: 'Invalid priority value.' };
  }

  return {
    valid: true,
    value: { title, category, location, description, priority }
  };
}

function validateDepartmentInput(data) {
  const name = String(data.name || '').trim();
  const code = String(data.code || '').trim().toUpperCase().replace(/[^A-Z0-9_]/g, '');
  const headOfficerName = String(data.headOfficerName || '').trim();
  const contactEmail = String(data.contactEmail || '').trim().toLowerCase();

  if (name.length < 3 || name.length > 100) {
    return { valid: false, error: 'Department name 3 se 100 characters ka hona chahiye.' };
  }
  if (code.length < 2 || code.length > 15) {
    return { valid: false, error: 'Department code 2 se 15 characters (A-Z, 0-9) ka hona chahiye.' };
  }
  if (contactEmail && !EMAIL_REGEX.test(contactEmail)) {
    return { valid: false, error: 'Valid contact email enter karein.' };
  }
  return {
    valid: true,
    value: {
      name,
      code,
      headOfficerName: headOfficerName || null,
      contactEmail: contactEmail || null
    }
  };
}

function validateCreateStaffInput(data) {
  const base = validateRegisterInput(data);
  if (!base.valid) return base;
  const departmentId = Number(data.departmentId);
  if (!Number.isInteger(departmentId) || departmentId <= 0) {
    return { valid: false, error: 'Kripya ek valid department select karein.' };
  }
  return {
    valid: true,
    value: { ...base.value, departmentId }
  };
}

module.exports = {
  validateRegisterInput,
  validateLoginInput,
  validateComplaintInput,
  validateDepartmentInput,
  validateCreateStaffInput
};
