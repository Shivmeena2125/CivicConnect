-- CivicConnect — MySQL 8+ Relational Database Schema
-- Matches the live SQLite schema in backend/db/database.js 1-to-1
-- Ready for future Java Spring Boot + Spring Data JPA + MySQL deployment

CREATE DATABASE IF NOT EXISTS civic_connect_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE civic_connect_db;

-- 1. Municipal Departments
CREATE TABLE departments (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    code VARCHAR(20) NOT NULL UNIQUE,
    head_officer_name VARCHAR(100) NULL,
    contact_email VARCHAR(120) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 2. Users (Citizens, Department Staff, Admins)
CREATE TABLE users (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(120) NOT NULL UNIQUE,
    phone_number VARCHAR(20) NULL,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('ROLE_CITIZEN', 'ROLE_STAFF', 'ROLE_ADMIN') NOT NULL DEFAULT 'ROLE_CITIZEN',
    department_id BIGINT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_users_department
        FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 3. Public Complaints / Grievances
CREATE TABLE complaints (
    id VARCHAR(20) PRIMARY KEY,
    citizen_id BIGINT NULL,
    title VARCHAR(100) NOT NULL,
    category ENUM('Road Damage', 'Garbage', 'Streetlight', 'Water Leakage', 'Other') NOT NULL,
    priority ENUM('Low', 'Medium', 'High', 'Critical') NOT NULL DEFAULT 'Medium',
    location VARCHAR(150) NOT NULL,
    description TEXT NOT NULL,
    status ENUM('Pending', 'Assigned', 'In Progress', 'Resolved', 'Rejected') NOT NULL DEFAULT 'Pending',
    photo_url VARCHAR(500) NULL,
    resolution_photo_url VARCHAR(500) NULL,
    assigned_department_id BIGINT NULL,
    assigned_staff_id BIGINT NULL,
    latest_remark TEXT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_complaints_status (status),
    INDEX idx_complaints_category (category),
    INDEX idx_complaints_dept (assigned_department_id),
    INDEX idx_complaints_citizen (citizen_id),
    CONSTRAINT fk_complaints_citizen
        FOREIGN KEY (citizen_id) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT fk_complaints_department
        FOREIGN KEY (assigned_department_id) REFERENCES departments(id) ON DELETE SET NULL,
    CONSTRAINT fk_complaints_staff
        FOREIGN KEY (assigned_staff_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 4. Complaint Status History & Audit Trail
CREATE TABLE complaint_status_logs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    complaint_id VARCHAR(20) NOT NULL,
    changed_by_user_id BIGINT NULL,
    changed_by_name VARCHAR(100) NOT NULL,
    changed_by_role VARCHAR(30) NOT NULL,
    previous_status VARCHAR(30) NULL,
    new_status VARCHAR(30) NOT NULL,
    remarks TEXT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_logs_complaint (complaint_id),
    CONSTRAINT fk_logs_complaint
        FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE,
    CONSTRAINT fk_logs_user
        FOREIGN KEY (changed_by_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;
