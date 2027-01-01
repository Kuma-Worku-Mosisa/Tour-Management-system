-- Group 9 Tour Management System
-- MySQL 8.x / InnoDB
-- Authoritative principal tables: Appendix D

CREATE DATABASE IF NOT EXISTS tour_management
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE tour_management;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE IF NOT EXISTS users (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    full_name VARCHAR(150) NOT NULL,
    email VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    phone VARCHAR(50) NULL,
    country VARCHAR(100) NULL,
    role ENUM('Admin', 'Manager', 'Customer') NOT NULL,
    status ENUM('Active', 'Deactivated') NOT NULL DEFAULT 'Active',
    failed_login_attempts SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    lockout_until DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_users_email (email),
    INDEX idx_users_role_status (role, status),
    INDEX idx_users_name (full_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS guide_profiles (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id BIGINT UNSIGNED NOT NULL,
    license_number VARCHAR(100) NOT NULL,
    languages VARCHAR(255) NOT NULL,
    experience_years SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    specialization VARCHAR(255) NULL,
    biography TEXT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_guide_profiles_user (user_id),
    UNIQUE KEY uq_guide_profiles_license (license_number),
    CONSTRAINT fk_guide_profiles_user
        FOREIGN KEY (user_id) REFERENCES users(id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS api_tokens (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id BIGINT UNSIGNED NOT NULL,
    token_hash CHAR(64) NOT NULL,
    expires_at DATETIME NOT NULL,
    revoked_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_api_tokens_hash (token_hash),
    INDEX idx_api_tokens_user_expiry (user_id, expires_at),
    CONSTRAINT fk_api_tokens_user
        FOREIGN KEY (user_id) REFERENCES users(id)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS places (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    name VARCHAR(150) NOT NULL,
    country VARCHAR(100) NOT NULL,
    city VARCHAR(100) NOT NULL,
    category VARCHAR(100) NOT NULL,
    short_description VARCHAR(500) NULL,
    description TEXT NULL,
    image_url VARCHAR(1000) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    INDEX idx_places_country_city_category (country, city, category),
    INDEX idx_places_name (name),
    FULLTEXT KEY ft_places_search (name, description)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tour_plans (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    owner_id BIGINT UNSIGNED NOT NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT NULL,
    itinerary_summary TEXT NULL,
    duration_days SMALLINT UNSIGNED NOT NULL,
    price DECIMAL(12,2) UNSIGNED NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'USD',
    max_participants SMALLINT UNSIGNED NOT NULL,
    inclusions JSON NULL,
    status ENUM('Draft', 'Published') NOT NULL DEFAULT 'Draft',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    INDEX idx_tour_plans_owner_status (owner_id, status),
    INDEX idx_tour_plans_search (status, duration_days, price),
    CONSTRAINT chk_tour_plans_duration CHECK (duration_days >= 1),
    CONSTRAINT chk_tour_plans_max CHECK (max_participants >= 1),
    CONSTRAINT chk_tour_plans_price CHECK (price >= 0),
    CONSTRAINT fk_tour_plans_owner
        FOREIGN KEY (owner_id) REFERENCES users(id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tour_plan_places (
    tour_plan_id BIGINT UNSIGNED NOT NULL,
    place_id BIGINT UNSIGNED NOT NULL,
    visit_order SMALLINT UNSIGNED NOT NULL,
    PRIMARY KEY (tour_plan_id, place_id),
    UNIQUE KEY uq_tour_plan_visit_order (tour_plan_id, visit_order),
    INDEX idx_tour_plan_places_place (place_id),
    CONSTRAINT chk_tour_plan_places_order CHECK (visit_order >= 1),
    CONSTRAINT fk_tpp_plan
        FOREIGN KEY (tour_plan_id) REFERENCES tour_plans(id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_tpp_place
        FOREIGN KEY (place_id) REFERENCES places(id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS schedules (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    tour_plan_id BIGINT UNSIGNED NOT NULL,
    guide_id BIGINT UNSIGNED NOT NULL,
    start_datetime DATETIME NOT NULL,
    end_datetime DATETIME NOT NULL,
    meeting_point VARCHAR(255) NOT NULL,
    total_seats SMALLINT UNSIGNED NOT NULL,
    available_seats SMALLINT UNSIGNED NOT NULL,
    status ENUM('Scheduled', 'Cancelled') NOT NULL DEFAULT 'Scheduled',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    INDEX idx_schedules_plan_status_start (tour_plan_id, status, start_datetime),
    INDEX idx_schedules_guide_start (guide_id, start_datetime),
    CONSTRAINT chk_schedules_dates CHECK (end_datetime >= start_datetime),
    CONSTRAINT chk_schedules_seats CHECK (total_seats >= 1 AND available_seats <= total_seats),
    CONSTRAINT fk_schedules_plan
        FOREIGN KEY (tour_plan_id) REFERENCES tour_plans(id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_schedules_guide
        FOREIGN KEY (guide_id) REFERENCES users(id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bookings (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    booking_reference VARCHAR(40) NOT NULL,
    schedule_id BIGINT UNSIGNED NOT NULL,
    customer_id BIGINT UNSIGNED NOT NULL,
    participant_count SMALLINT UNSIGNED NOT NULL,
    participant_names JSON NOT NULL,
    contact_phone VARCHAR(50) NOT NULL,
    total_price DECIMAL(12,2) UNSIGNED NOT NULL,
    currency CHAR(3) NOT NULL,
    status ENUM('Confirmed', 'Cancelled') NOT NULL DEFAULT 'Confirmed',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_bookings_reference (booking_reference),
    UNIQUE KEY uq_bookings_customer_schedule (customer_id, schedule_id, status),
    INDEX idx_bookings_schedule_status (schedule_id, status),
    INDEX idx_bookings_customer (customer_id),
    CONSTRAINT chk_bookings_participants CHECK (participant_count >= 1),
    CONSTRAINT chk_bookings_total CHECK (total_price >= 0),
    CONSTRAINT fk_bookings_schedule
        FOREIGN KEY (schedule_id) REFERENCES schedules(id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_bookings_customer
        FOREIGN KEY (customer_id) REFERENCES users(id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS partner_services (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    service_type ENUM('Hotel', 'Restaurant', 'Taxi', 'Tour') NOT NULL,
    provider_group VARCHAR(100) NULL,
    base_url VARCHAR(1000) NOT NULL,
    priority SMALLINT UNSIGNED NOT NULL DEFAULT 100,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    adapter_name VARCHAR(100) NOT NULL,
    contract_status ENUM('Configured', 'Mock', 'Pending') NOT NULL DEFAULT 'Pending',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    INDEX idx_partner_services_type_priority (service_type, priority),
    INDEX idx_partner_services_active (active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS external_bookings (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    customer_id BIGINT UNSIGNED NOT NULL,
    partner_service_id BIGINT UNSIGNED NOT NULL,
    service_type ENUM('Hotel', 'Restaurant', 'Taxi', 'Tour') NOT NULL,
    provider_group VARCHAR(100) NULL,
    external_reference VARCHAR(255) NULL,
    status VARCHAR(50) NOT NULL,
    request_payload JSON NULL,
    provider_response JSON NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    INDEX idx_external_bookings_customer_created (customer_id, created_at),
    INDEX idx_external_bookings_partner (partner_service_id),
    INDEX idx_external_bookings_reference (external_reference),
    CONSTRAINT fk_external_bookings_customer
        FOREIGN KEY (customer_id) REFERENCES users(id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_external_bookings_partner
        FOREIGN KEY (partner_service_id) REFERENCES partner_services(id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS api_logs (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    http_method VARCHAR(10) NOT NULL,
    path VARCHAR(2048) NOT NULL,
    user_id BIGINT UNSIGNED NULL,
    response_status SMALLINT UNSIGNED NOT NULL,
    response_time_ms INT UNSIGNED NULL,
    ip_address VARCHAR(45) NULL,
    user_agent VARCHAR(500) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    INDEX idx_api_logs_user_created (user_id, created_at),
    INDEX idx_api_logs_path_created (path(255), created_at),
    INDEX idx_api_logs_status_created (response_status, created_at),
    CONSTRAINT fk_api_logs_user
        FOREIGN KEY (user_id) REFERENCES users(id)
        ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
