<?php
// db.php — shared database connection for all PHP files
$host = "localhost";
$user = "root";
$pass = "";           // XAMPP default has no password
$db   = "neighbornet";

$conn = new mysqli($host, $user, $pass, $db);

if ($conn->connect_error) {
  die(json_encode(["error" => "DB connection failed: " . $conn->connect_error]));
}

$conn->set_charset("utf8mb4");
?>
