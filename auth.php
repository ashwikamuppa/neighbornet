<?php
/**
 * auth.php — Unified authentication handler
 * Replaces: user_login.php, user_logout.php, user_register.php, user_session.php
 *
 * Usage:
 *   ?action=login     POST  { identifier, password }
 *   ?action=logout    GET/POST
 *   ?action=register  POST  { name, email, phone, password, role }
 *   ?action=session   GET   — returns current session state
 */

header("Content-Type: application/json");
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: POST, GET, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type");
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { exit(0); }

$action = trim($_GET['action'] ?? '');
if (!$action) {
    echo json_encode(["error" => "Missing ?action= parameter. Use: login, logout, register, session"]);
    exit;
}

// ── LOGIN ────────────────────────────────────────────────────
if ($action === 'login') {
    include_once "db.php";

    $raw  = file_get_contents("php://input");
    $data = json_decode($raw, true);
    if (!$data) $data = $_POST;

    $identifier = trim($data['identifier'] ?? ''); // email or phone
    $password   = trim($data['password']   ?? '');

    if ($identifier === '' || $password === '') {
        echo json_encode(["success" => false, "message" => "Email/phone and password are required."]);
        exit;
    }

    $isEmail = filter_var($identifier, FILTER_VALIDATE_EMAIL);
    $col     = $isEmail ? "email" : "phone";

    $stmt = $conn->prepare("SELECT id, name, email, phone, password_hash, role, is_active FROM users WHERE $col = ? LIMIT 1");
    $stmt->bind_param("s", $identifier);
    $stmt->execute();
    $user = $stmt->get_result()->fetch_assoc();
    $stmt->close();

    if (!$user || !password_verify($password, $user['password_hash'])) {
        echo json_encode(["success" => false, "message" => "Invalid credentials."]);
        exit;
    }
    if (!$user['is_active']) {
        echo json_encode(["success" => false, "message" => "Account deactivated. Contact support."]);
        exit;
    }

    session_start();
    session_regenerate_id(true);
    $_SESSION['user_id']   = (int)$user['id'];
    $_SESSION['user_name'] = $user['name'];
    $_SESSION['user_role'] = $user['role'];
    $_SESSION['logged_in'] = true;

    echo json_encode([
        "success" => true,
        "message" => "Login successful.",
        "user"    => [
            "id"    => (int)$user['id'],
            "name"  => $user['name'],
            "email" => $user['email'],
            "phone" => $user['phone'],
            "role"  => $user['role']
        ]
    ]);
    $conn->close();
    exit;
}

// ── LOGOUT ───────────────────────────────────────────────────
if ($action === 'logout') {
    session_start();
    $_SESSION = [];
    if (ini_get("session.use_cookies")) {
        $p = session_get_cookie_params();
        setcookie(session_name(), '', time() - 42000,
            $p['path'], $p['domain'], $p['secure'], $p['httponly']);
    }
    session_destroy();
    echo json_encode(["success" => true, "message" => "Logged out."]);
    exit;
}

// ── REGISTER ─────────────────────────────────────────────────
if ($action === 'register') {
    include_once "db.php";

    $raw  = file_get_contents("php://input");
    $data = json_decode($raw, true);
    if (!$data) $data = $_POST;

    $name     = trim($data['name']     ?? '');
    $email    = trim($data['email']    ?? '');
    $phone    = trim($data['phone']    ?? '');
    $password = trim($data['password'] ?? '');
    $role     = trim($data['role']     ?? 'customer');

    if ($name === '') { echo json_encode(["success" => false, "message" => "Name is required."]); exit; }
    if ($email === '' && $phone === '') { echo json_encode(["success" => false, "message" => "Provide at least an email or phone."]); exit; }
    if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) { echo json_encode(["success" => false, "message" => "Invalid email address."]); exit; }
    if (strlen($password) < 6) { echo json_encode(["success" => false, "message" => "Password must be at least 6 characters."]); exit; }
    if (!in_array($role, ['customer', 'worker', 'admin'])) $role = 'customer';

    // Check duplicates
    if ($email !== '') {
        $chk = $conn->prepare("SELECT id FROM users WHERE email = ?");
        $chk->bind_param("s", $email); $chk->execute(); $chk->store_result();
        if ($chk->num_rows > 0) { echo json_encode(["success" => false, "message" => "Email already registered."]); exit; }
        $chk->close();
    }
    if ($phone !== '') {
        $chk = $conn->prepare("SELECT id FROM users WHERE phone = ?");
        $chk->bind_param("s", $phone); $chk->execute(); $chk->store_result();
        if ($chk->num_rows > 0) { echo json_encode(["success" => false, "message" => "Phone already registered."]); exit; }
        $chk->close();
    }

    $hash     = password_hash($password, PASSWORD_BCRYPT);
    $emailVal = $email !== '' ? $email : null;
    $phoneVal = $phone !== '' ? $phone : null;

    $stmt = $conn->prepare("INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)");
    $stmt->bind_param("sssss", $name, $emailVal, $phoneVal, $hash, $role);

    if ($stmt->execute()) {
        $userId = $conn->insert_id;
        session_start();
        $_SESSION['user_id']   = $userId;
        $_SESSION['user_name'] = $name;
        $_SESSION['user_role'] = $role;
        $_SESSION['logged_in'] = true;
        echo json_encode([
            "success" => true,
            "message" => "Account created!",
            "user"    => ["id" => $userId, "name" => $name, "email" => $emailVal, "phone" => $phoneVal, "role" => $role]
        ]);
    } else {
        echo json_encode(["success" => false, "message" => "Registration failed: " . $stmt->error]);
    }
    $stmt->close();
    $conn->close();
    exit;
}

// ── SESSION ──────────────────────────────────────────────────
if ($action === 'session') {
    session_start();
    $loggedIn = !empty($_SESSION['logged_in']) && !empty($_SESSION['user_id']);
    echo json_encode([
        "logged_in" => $loggedIn,
        "user"      => $loggedIn ? [
            "id"   => $_SESSION['user_id'],
            "name" => $_SESSION['user_name'],
            "role" => $_SESSION['user_role']
        ] : null
    ]);
    exit;
}

// ── UNKNOWN ACTION ────────────────────────────────────────────
echo json_encode(["error" => "Unknown action '$action'. Valid: login, logout, register, session"]);
?>
