# NeighborNet

A web-based community service directory that connects users with verified local service providers in their neighborhoods. Customers can search for workers by profession and locality; workers register with Aadhaar verification to ensure authenticity.

---

## Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Database Setup](#database-setup)
- [Installation](#installation)
- [API Reference](#api-reference)
- [Aadhaar Verification Flow](#aadhaar-verification-flow)
- [Roles & Permissions](#roles--permissions)

---

## Features

- **Role-based accounts** — customers and workers have separate dashboards
- **Worker registration** with Aadhaar identity verification (OCR-based, no external API required)
- **Search by profession & locality** — filter workers by category and area
- **Availability management** — workers can toggle their availability status
- **Worker profile photos** — optional profile picture support
- **Session-based auth** — secure login/logout with PHP sessions and bcrypt password hashing
- **Multilingual UI** — language support built into the frontend

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | HTML, CSS, JavaScript (Vanilla) |
| Maps | Leaflet.js |
| OCR (Aadhaar) | Tesseract.js (in-browser) |
| Backend | PHP 7.4+ |
| Database | MySQL (via MySQLi) |
| Local Server | XAMPP (Apache + MySQL) |

---

## Project Structure

```
neighbornet/
├── index.html            # Landing page — login / customer address entry
├── register.html         # Worker registration + Aadhaar verification
├── dashboard.html        # Customer dashboard — search workers
├── worker_profile.html   # Worker dashboard — view/edit own profile
├── style.css             # Global styles
├── script.js             # Shared frontend logic
├── api.php               # Unified data API (workers, customers, profiles)
├── auth.php              # Authentication API (login, logout, register, session)
├── db.php                # Shared MySQL connection
├── verify_aadhaar.php    # Server-side Aadhaar cross-check
├── setup_database.sql    # Full database schema (run once)
└── add_photo_column.sql  # Migration — adds photo column to workers table
```

---

## Database Setup

1. Open **phpMyAdmin** and go to the **SQL** tab.
2. Run `setup_database.sql` to create the `neighbornet` database and all tables.
3. If upgrading an existing installation, also run `add_photo_column.sql`.

The script creates three tables:

- **`users`** — login accounts with roles (`customer`, `worker`, `admin`)
- **`workers`** — worker profiles, linked to a user account via phone number
- **`customers`** — customer addresses and optional geo-coordinates

---

## Installation

### Prerequisites

- [XAMPP](https://www.apachefriends.org/) (or any Apache + MySQL + PHP stack)
- PHP 7.4 or higher
- A modern browser (for Tesseract.js OCR)

### Steps

1. Clone or copy the project folder into your XAMPP `htdocs` directory:
   ```
   C:\xampp\htdocs\neighbornet\
   ```

2. Start **Apache** and **MySQL** from the XAMPP Control Panel.

3. Open phpMyAdmin (`http://localhost/phpmyadmin`) and run `setup_database.sql`.

4. Open the app in your browser:
   ```
   http://localhost/neighbornet/
   ```

### Database credentials

Edit `db.php` if your MySQL credentials differ from the XAMPP defaults:

```php
$host = "localhost";
$user = "root";
$pass = "";           // XAMPP default — no password
$db   = "neighbornet";
```

---

## API Reference

### `auth.php` — Authentication

| Action | Method | Parameters | Description |
|---|---|---|---|
| `?action=register` | POST | `name`, `email`, `phone`, `password`, `role` | Create a new account |
| `?action=login` | POST | `identifier` (email or phone), `password` | Log in |
| `?action=logout` | GET/POST | — | Destroy session |
| `?action=session` | GET | — | Return current session state |

### `api.php` — Data

| Action | Method | Parameters | Description |
|---|---|---|---|
| `?action=get_workers` | GET | `locality`, `category` (optional) | List workers with optional filters |
| `?action=worker_counts` | GET | `locality` (optional) | Count workers per category |
| `?action=nearby_workers` | GET | `locality` (required) | Workers in a given area |
| `?action=my_profile` | GET | *(session required)* | Fetch the logged-in worker's profile |
| `?action=save_customer` | POST | `house`, `street`, `locality`, `lat`, `lng` | Save customer address |
| `?action=register_worker` | POST | `name`, `phone`, `category`, `area`, `aadhaar_number`, … | Register a new worker |
| `?action=update_worker` | POST | `availability`, `phone`, `photo` *(any subset)* | Update worker profile |
| `?action=auto_set_available` | POST | *(session required)* | Set worker status to Available on login |

### `verify_aadhaar.php` — Aadhaar Verification

Accepts a JSON body. Two modes:

| Mode | Key | Description |
|---|---|---|
| Precheck | `precheck_only: true`, `ocr_text` | Checks if the uploaded image looks like an Aadhaar card |
| Full verify | `aadhaar_number`, `ocr_numbers[]`, `ocr_text` | Cross-checks the entered number against OCR-extracted numbers |

---

## Aadhaar Verification Flow

Verification runs entirely without a third-party API:

1. The worker uploads a photo of their Aadhaar card in the browser.
2. **Tesseract.js** (running in the browser) performs OCR on the image and extracts text and 12-digit number candidates.
3. The extracted data is sent to `verify_aadhaar.php` for a **precheck** — confirming the image resembles an Aadhaar card.
4. The worker enters their 12-digit Aadhaar number manually.
5. A **full verify** request cross-checks the entered number against the OCR-extracted candidates.
6. On success, the verified number is stored with the worker profile (`aadhaar_verified = 1`).

---

## Roles & Permissions

| Role | Access |
|---|---|
| **Customer** | Search workers by profession/locality, save home address |
| **Worker** | Register profile, upload Aadhaar, manage availability and photo |
| **Admin** | Reserved for future administrative features |

Passwords are hashed with **bcrypt** (`PASSWORD_BCRYPT`). Sessions are regenerated on login to prevent fixation attacks.
