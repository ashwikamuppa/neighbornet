-- Run this once in phpMyAdmin → SQL tab
USE neighbornet;
ALTER TABLE workers ADD COLUMN IF NOT EXISTS photo VARCHAR(300) DEFAULT NULL;
