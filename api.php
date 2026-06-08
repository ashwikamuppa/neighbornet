<?php
/**
 * api.php — Unified data API handler
 * Replaces: get_workers.php, get_worker_counts.php, nearby_workers.php,
 *           get_my_profile.php, save_customer.php, register_worker.php, update_worker.php
 *
 * Usage:
 *   ?action=get_workers        GET   [locality, category]
 *   ?action=worker_counts      GET   [locality]
 *   ?action=nearby_workers     GET   locality (required)
 *   ?action=my_profile         GET   (session required)
 *   ?action=save_customer      POST  { house, street, locality, lat, lng }
 *   ?action=register_worker    POST  { name, phone, category, area, aadhaar_number, ... }
 *   ?action=update_worker      POST  { availability?, phone?, photo? } (session required)
 */

header("Content-Type: application/json");
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: POST, GET, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type");
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { exit(0); }

$action = trim($_GET['action'] ?? '');
if (!$action) {
    echo json_encode(["error" => "Missing ?action= parameter."]);
    exit;
}

include_once "db.php";

// ── AUTO SET AVAILABLE (called on worker login / page load) ──
if ($action === 'auto_set_available') {
    session_start();
    if (empty($_SESSION['logged_in']) || empty($_SESSION['user_id'])) {
        echo json_encode(["success" => false, "message" => "Not logged in."]);
        exit;
    }
    $userId = (int)$_SESSION['user_id'];

    $uStmt = $conn->prepare("SELECT phone, role FROM users WHERE id = ? LIMIT 1");
    $uStmt->bind_param("i", $userId);
    $uStmt->execute();
    $uRow = $uStmt->get_result()->fetch_assoc();
    $uStmt->close();

    if (!$uRow || $uRow['role'] !== 'worker') {
        echo json_encode(["success" => false, "message" => "Not a worker account."]);
        exit;
    }

    $avStmt = $conn->prepare("UPDATE workers SET availability = 'Available' WHERE phone = ?");
    $avStmt->bind_param("s", $uRow['phone']);
    $result = $avStmt->execute();
    $avStmt->close();
    $conn->close();

    echo json_encode(["success" => $result, "availability" => "Available"]);
    exit;
}

// ── GET WORKERS ───────────────────────────────────────────────
if ($action === 'get_workers') {
    $locality = trim($_GET['locality'] ?? '');
    $category = trim($_GET['category'] ?? '');

    $conditions = []; $params = []; $types = "";
    if ($locality !== '') { $conditions[] = "LOWER(area) = LOWER(?)";     $params[] = $locality; $types .= "s"; }
    if ($category !== '') { $conditions[] = "LOWER(category) = LOWER(?)"; $params[] = $category; $types .= "s"; }

    $sql = "SELECT name, phone, gender, category, cookType, languages, house, street, area, experience, availability, photo FROM workers";
    if (!empty($conditions)) $sql .= " WHERE " . implode(" AND ", $conditions);
    $sql .= " ORDER BY created_at DESC";

    $stmt = $conn->prepare($sql);
    if (!$stmt) { echo json_encode(["error" => "Prepare failed: " . $conn->error]); exit; }
    if (!empty($params)) $stmt->bind_param($types, ...$params);
    $stmt->execute();
    $result  = $stmt->get_result();
    $workers = [];
    while ($row = $result->fetch_assoc()) { $workers[] = $row; }
    echo json_encode($workers);
    $stmt->close();
    $conn->close();
    exit;
}

// ── WORKER COUNTS ─────────────────────────────────────────────
if ($action === 'worker_counts') {
    $locality   = trim($_GET['locality'] ?? '');
    $categories = ['Electrician','Plumber','Sanitation Staff','Cook','Painter','Domestic Worker','Carpenter','Mason'];
    $counts     = [];

    foreach ($categories as $cat) {
        if ($locality !== '') {
            $stmt = $conn->prepare("SELECT COUNT(*) as cnt FROM workers WHERE LOWER(category) = LOWER(?) AND LOWER(area) = LOWER(?)");
            $stmt->bind_param("ss", $cat, $locality);
        } else {
            $stmt = $conn->prepare("SELECT COUNT(*) as cnt FROM workers WHERE LOWER(category) = LOWER(?)");
            $stmt->bind_param("s", $cat);
        }
        $stmt->execute();
        $row = $stmt->get_result()->fetch_assoc();
        $counts[$cat] = (int)($row['cnt'] ?? 0);
        $stmt->close();
    }
    echo json_encode($counts);
    $conn->close();
    exit;
}

// ── NEARBY WORKERS ────────────────────────────────────────────
if ($action === 'nearby_workers') {
    $locality = trim($_GET['locality'] ?? '');
    if ($locality === '') { echo json_encode([]); exit; }

    $stmt = $conn->prepare(
        "SELECT name, phone, gender, category, cookType, languages, house, street, area, experience, availability, photo
         FROM workers
         WHERE LOWER(area) = LOWER(?) AND availability = 'Available'
         ORDER BY created_at DESC"
    );
    if (!$stmt) { echo json_encode(["error" => "Prepare failed: " . $conn->error]); exit; }
    $stmt->bind_param("s", $locality);
    $stmt->execute();
    $result  = $stmt->get_result();
    $workers = [];
    while ($row = $result->fetch_assoc()) { $workers[] = $row; }
    echo json_encode($workers);
    $stmt->close();
    $conn->close();
    exit;
}

// ── MY PROFILE ────────────────────────────────────────────────
if ($action === 'my_profile') {
    session_start();
    if (empty($_SESSION['logged_in']) || empty($_SESSION['user_id'])) {
        echo json_encode(["success" => false, "message" => "Not logged in."]);
        exit;
    }
    $userId = (int)$_SESSION['user_id'];

    $uStmt = $conn->prepare("SELECT name, phone, role FROM users WHERE id = ? LIMIT 1");
    $uStmt->bind_param("i", $userId);
    $uStmt->execute();
    $uRow = $uStmt->get_result()->fetch_assoc();
    $uStmt->close();

    if (!$uRow) { echo json_encode(["success" => false, "message" => "User not found."]); exit; }
    if ($uRow['role'] !== 'worker') { echo json_encode(["success" => false, "message" => "Not a worker account."]); exit; }

    $wStmt = $conn->prepare("SELECT * FROM workers WHERE phone = ? LIMIT 1");
    $wStmt->bind_param("s", $uRow['phone']);
    $wStmt->execute();
    $worker = $wStmt->get_result()->fetch_assoc();
    $wStmt->close();
    $conn->close();

    if (!$worker) {
        echo json_encode(["success" => false, "message" => "No worker profile registered yet.", "role" => "worker"]);
        exit;
    }
    echo json_encode(["success" => true, "worker" => $worker]);
    exit;
}

// ── SAVE CUSTOMER ─────────────────────────────────────────────
if ($action === 'save_customer') {
    $raw  = file_get_contents("php://input");
    $data = json_decode($raw, true);
    if (!$data) { echo json_encode(["success" => false, "error" => "Invalid JSON received."]); exit; }

    $house    = trim($data['house']    ?? '');
    $street   = trim($data['street']   ?? '');
    $locality = trim($data['locality'] ?? '');
    $lat      = isset($data['lat']) ? (float)$data['lat'] : null;
    $lng      = isset($data['lng']) ? (float)$data['lng'] : null;

    if ($locality === '') { echo json_encode(["success" => false, "error" => "Locality is required."]); exit; }

    $stmt = $conn->prepare("INSERT INTO customers (house, street, locality, lat, lng) VALUES (?, ?, ?, ?, ?)");
    if (!$stmt) { echo json_encode(["success" => false, "error" => "DB prepare failed: " . $conn->error]); exit; }
    $stmt->bind_param("sssdd", $house, $street, $locality, $lat, $lng);

    if ($stmt->execute()) {
        echo json_encode(["success" => true, "id" => $conn->insert_id, "locality" => $locality, "lat" => $lat, "lng" => $lng]);
    } else {
        echo json_encode(["success" => false, "error" => $stmt->error]);
    }
    $stmt->close();
    $conn->close();
    exit;
}

// ── REGISTER WORKER ───────────────────────────────────────────
if ($action === 'register_worker') {
    $raw  = file_get_contents("php://input");
    $data = json_decode($raw, true);
    if (!$data) { echo json_encode(["success" => false, "error" => "Invalid JSON received."]); exit; }

    foreach (['name','phone','category','area'] as $f) {
        if (empty(trim($data[$f] ?? ''))) {
            echo json_encode(["success" => false, "error" => "Missing required field: $f"]);
            exit;
        }
    }

    $aadhaarNumber = preg_replace('/\s+/', '', trim($data['aadhaar_number'] ?? ''));
    if (!preg_match('/^[2-9][0-9]{11}$/', $aadhaarNumber)) {
        echo json_encode(["success" => false, "error" => "Invalid or missing Aadhaar number. Please complete verification first."]);
        exit;
    }

    $name         = trim($data['name']);
    $phone        = trim($data['phone']);
    $gender       = trim($data['gender']       ?? '');
    $category     = trim($data['category']);
    $cookType     = trim($data['cookType']     ?? '');
    $languages    = implode(",", array_map('trim', $data['languages'] ?? []));
    $house        = trim($data['house']        ?? '');
    $street       = trim($data['street']       ?? '');
    $area         = trim($data['area']);
    $experience   = (int)($data['experience']  ?? 0);
    $availability = trim($data['availability'] ?? 'Available');

    // ── Handle profile photo upload ────────────────────────────
    $photoPath = null;
    if (!empty($data['photo'])) {
        $photoData = $data['photo'];
        if (preg_match('/^data:image\/(jpeg|jpg|png|gif|webp);base64,/', $photoData, $m)) {
            $ext     = ($m[1] === 'jpg') ? 'jpeg' : $m[1];
            $imgBin  = base64_decode(preg_replace('/^data:image\/\w+;base64,/', '', $photoData));
            $dir     = "uploads/photos/";
            if (!is_dir($dir)) mkdir($dir, 0755, true);
            // Temp name using phone since worker ID not yet assigned
            $filename = "worker_" . preg_replace('/[^0-9]/', '', $phone) . "_" . time() . "." . $ext;
            if (file_put_contents($dir . $filename, $imgBin)) {
                $photoPath = $dir . $filename;
            }
        }
    }

    // Prevent duplicate Aadhaar
    $chk = $conn->prepare("SELECT id FROM workers WHERE aadhaar_number = ? LIMIT 1");
    $chk->bind_param("s", $aadhaarNumber); $chk->execute(); $chk->store_result();
    if ($chk->num_rows > 0) {
        echo json_encode(["success" => false, "error" => "This Aadhaar number is already registered with another worker account."]);
        $chk->close(); exit;
    }
    $chk->close();

    $stmt = $conn->prepare(
        "INSERT INTO workers
         (name, phone, gender, category, cookType, languages, house, street, area, experience, availability, aadhaar_number, aadhaar_verified, photo)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)"
    );
    if (!$stmt) { echo json_encode(["success" => false, "error" => "DB prepare failed: " . $conn->error]); exit; }
    $stmt->bind_param("sssssssssisss",
        $name, $phone, $gender, $category, $cookType,
        $languages, $house, $street, $area, $experience, $availability, $aadhaarNumber, $photoPath
    );

    if ($stmt->execute()) {
        $newId = $conn->insert_id;
        // Rename photo to use actual worker ID for clarity
        if ($photoPath) {
            $ext = pathinfo($photoPath, PATHINFO_EXTENSION);
            $newPath = "uploads/photos/worker_{$newId}.{$ext}";
            rename($photoPath, $newPath);
            $upStmt = $conn->prepare("UPDATE workers SET photo = ? WHERE id = ?");
            $upStmt->bind_param("si", $newPath, $newId);
            $upStmt->execute();
            $upStmt->close();
            $photoPath = $newPath;
        }
        echo json_encode(["success" => true, "id" => $newId, "photo" => $photoPath]);
    } else {
        echo json_encode(["success" => false, "error" => $stmt->error]);
    }
    $stmt->close();
    $conn->close();
    exit;
}

// ── UPDATE WORKER ─────────────────────────────────────────────
if ($action === 'update_worker') {
    session_start();
    if (empty($_SESSION['logged_in']) || empty($_SESSION['user_id'])) {
        echo json_encode(["success" => false, "message" => "Not logged in."]);
        exit;
    }
    $userId = (int)$_SESSION['user_id'];

    $userStmt = $conn->prepare("SELECT phone FROM users WHERE id = ? LIMIT 1");
    $userStmt->bind_param("i", $userId);
    $userStmt->execute();
    $userRow = $userStmt->get_result()->fetch_assoc();
    $userStmt->close();

    if (!$userRow || !$userRow['phone']) {
        echo json_encode(["success" => false, "message" => "No worker profile linked to this account."]);
        exit;
    }

    $wStmt = $conn->prepare("SELECT id FROM workers WHERE phone = ? LIMIT 1");
    $wStmt->bind_param("s", $userRow['phone']);
    $wStmt->execute();
    $workerRow = $wStmt->get_result()->fetch_assoc();
    $wStmt->close();

    if (!$workerRow) {
        echo json_encode(["success" => false, "message" => "No worker profile found. Please register as a worker first."]);
        exit;
    }
    $workerId = (int)$workerRow['id'];

    $raw  = file_get_contents("php://input");
    $data = json_decode($raw, true);
    if (!$data) { echo json_encode(["success" => false, "message" => "Invalid request."]); exit; }

    $sets   = []; $params = []; $types = "";

    if (!empty($data['availability'])) {
        $allowed = ['Available', 'Busy', 'Emergency Only', 'Offline'];
        if (!in_array($data['availability'], $allowed)) {
            echo json_encode(["success" => false, "message" => "Invalid availability value."]);
            exit;
        }
        $sets[] = "availability = ?"; $params[] = $data['availability']; $types .= "s";
    }
    if (!empty($data['phone'])) {
        $newPhone = trim($data['phone']);
        if (!preg_match('/^[0-9]{10}$/', $newPhone)) {
            echo json_encode(["success" => false, "message" => "Phone must be 10 digits."]);
            exit;
        }
        $sets[] = "phone = ?"; $params[] = $newPhone; $types .= "s";
        $uStmt = $conn->prepare("UPDATE users SET phone = ? WHERE id = ?");
        $uStmt->bind_param("si", $newPhone, $userId);
        $uStmt->execute(); $uStmt->close();
    }
    if (!empty($data['photo'])) {
        $photoData = $data['photo'];
        if (preg_match('/^data:image\/(jpeg|jpg|png|gif|webp);base64,/', $photoData, $m)) {
            $ext      = $m[1] === 'jpg' ? 'jpeg' : $m[1];
            $imgData  = base64_decode(preg_replace('/^data:image\/\w+;base64,/', '', $photoData));
            $dir      = "uploads/photos/";
            if (!is_dir($dir)) mkdir($dir, 0755, true);
            $filename = "worker_{$workerId}." . $ext;
            file_put_contents($dir . $filename, $imgData);
            $sets[] = "photo = ?"; $params[] = $dir . $filename; $types .= "s";
        }
    }

    if (empty($sets)) { echo json_encode(["success" => false, "message" => "Nothing to update."]); exit; }

    $params[] = $workerId; $types .= "i";
    $sql  = "UPDATE workers SET " . implode(", ", $sets) . " WHERE id = ?";
    $stmt = $conn->prepare($sql);
    if (!$stmt) { echo json_encode(["success" => false, "message" => "DB error: " . $conn->error]); exit; }
    $stmt->bind_param($types, ...$params);

    if ($stmt->execute()) {
        $rStmt = $conn->prepare("SELECT name, phone, category, availability, area, experience FROM workers WHERE id = ? LIMIT 1");
        $rStmt->bind_param("i", $workerId);
        $rStmt->execute();
        $updated = $rStmt->get_result()->fetch_assoc();
        $rStmt->close();
        echo json_encode(["success" => true, "message" => "Profile updated!", "worker" => $updated]);
    } else {
        echo json_encode(["success" => false, "message" => "Update failed: " . $stmt->error]);
    }
    $stmt->close();
    $conn->close();
    exit;
}

// ── UNKNOWN ACTION ────────────────────────────────────────────
echo json_encode(["error" => "Unknown action '$action'. Valid: get_workers, worker_counts, nearby_workers, my_profile, save_customer, register_worker, update_worker"]);
?>
