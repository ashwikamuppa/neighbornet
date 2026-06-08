-- Run this in phpMyAdmin → SQL tab
-- Safe to run even if tables already exist

CREATE DATABASE IF NOT EXISTS neighbornet;
USE neighbornet;

-- ── Workers table ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS workers (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  name             VARCHAR(100)  NOT NULL,
  phone            VARCHAR(20)   NOT NULL,
  gender           VARCHAR(10)   DEFAULT '',
  category         VARCHAR(50)   NOT NULL,
  cookType         VARCHAR(20)   DEFAULT '',
  languages        VARCHAR(200)  DEFAULT '',
  house            VARCHAR(50)   DEFAULT '',
  street           VARCHAR(100)  DEFAULT '',
  area             VARCHAR(100)  NOT NULL,
  experience       INT           DEFAULT 0,
  availability     VARCHAR(30)   DEFAULT 'Available',
  aadhaar_number   VARCHAR(12)   DEFAULT NULL,
  aadhaar_verified TINYINT(1)    DEFAULT 0,
  photo            VARCHAR(300)  DEFAULT NULL,
  created_at       TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_aadhaar (aadhaar_number)
);

-- Add Aadhaar columns if workers table already exists
ALTER TABLE workers ADD COLUMN IF NOT EXISTS aadhaar_number   VARCHAR(12)  DEFAULT NULL;
ALTER TABLE workers ADD COLUMN IF NOT EXISTS aadhaar_verified TINYINT(1)   DEFAULT 0;
ALTER TABLE workers ADD COLUMN IF NOT EXISTS photo            VARCHAR(300) DEFAULT NULL;
ALTER TABLE workers ADD UNIQUE INDEX IF NOT EXISTS uq_aadhaar (aadhaar_number);

-- ── Customers table ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS customers (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  house      VARCHAR(50)   DEFAULT '',
  street     VARCHAR(100)  DEFAULT '',
  locality   VARCHAR(100)  NOT NULL,
  lat        DECIMAL(10,8) DEFAULT NULL,
  lng        DECIMAL(11,8) DEFAULT NULL,
  created_at TIMESTAMP     DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE customers ADD COLUMN IF NOT EXISTS lat DECIMAL(10,8) DEFAULT NULL;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS lng DECIMAL(11,8) DEFAULT NULL;

-- ── Users table ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id            INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(150) DEFAULT NULL,
  phone         VARCHAR(15)  DEFAULT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role          ENUM('customer','worker','admin') NOT NULL DEFAULT 'customer',
  is_active     TINYINT(1)   NOT NULL DEFAULT 1,
  created_at    TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_email (email),
  UNIQUE KEY uq_phone (phone)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
