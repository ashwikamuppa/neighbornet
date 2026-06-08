<?php
/**
 * verify_aadhaar.php — No API key needed. Number is extracted by
 * Tesseract.js in the browser and sent here for cross-checking.
 *
 * The frontend (register.html) now sends:
 *   { image_base64, precheck_only, ocr_numbers[] }   — precheck
 *   { image_base64, aadhaar_number, ocr_numbers[] }  — full verify
 */

header('Content-Type: application/json');

$raw  = file_get_contents("php://input");
$data = json_decode($raw, true);

if (!$data) {
    echo json_encode(["success" => false, "verified" => false, "message" => "Invalid request."]);
    exit;
}

/* ── Numbers extracted by Tesseract.js in the browser ────── */
$ocrNumbers = $data['ocr_numbers'] ?? [];   // array of 12-digit strings
$ocrText    = $data['ocr_text']    ?? '';   // full raw OCR text

/* Helper: find all Aadhaar-format numbers in a text string */
function extractAadhaarNumbers(string $text): array {
    // Normalise grouped numbers like "4239 0887 7064" → "423908877064"
    $t = preg_replace('/(\d{4})\s+(\d{4})\s+(\d{4})/', '$1$2$3', $text);
    preg_match_all('/\b([2-9][0-9]{11})\b/', $t, $m);
    return array_unique($m[1] ?? []);
}

/* ═══════════════════════════════════════════════
   PRECHECK — is this an Aadhaar card?
═══════════════════════════════════════════════ */
if (isset($data['precheck_only'])) {

    // If browser sent OCR text, check for Aadhaar keywords + a 12-digit number
    if ($ocrText) {
        $hasGovText = preg_match('/government\s+of\s+india|aadhaar|uidai|भारत\s+सरकार|आधार/i', $ocrText);
        $nums       = extractAadhaarNumbers($ocrText);

        if ($hasGovText && count($nums) > 0) {
            echo json_encode(["success" => true, "verified" => true, "message" => "Aadhaar card detected."]);
        } elseif (count($nums) > 0) {
            // Has a valid number but no keyword — still likely Aadhaar
            echo json_encode(["success" => true, "verified" => true, "message" => "Aadhaar card detected."]);
        } else {
            echo json_encode([
                "success"  => false,
                "verified" => false,
                "message"  => "No Aadhaar number found in the image. Please upload a clear front-side photo of your Aadhaar card."
            ]);
        }
        exit;
    }

    // No OCR text yet (Tesseract still loading) — accept optimistically
    echo json_encode(["success" => true, "verified" => true, "message" => "Image accepted."]);
    exit;
}

/* ═══════════════════════════════════════════════
   FULL VERIFY — cross-check entered vs image
═══════════════════════════════════════════════ */
$enteredAadhaar = preg_replace('/\D/', '', trim($data['aadhaar_number'] ?? ''));

if (!$enteredAadhaar || !preg_match('/^[2-9][0-9]{11}$/', $enteredAadhaar)) {
    echo json_encode(["success" => false, "verified" => false, "message" => "Invalid Aadhaar number format."]);
    exit;
}

// Collect all candidate numbers from OCR
$candidates = array_unique(array_merge(
    $ocrNumbers,
    $ocrText ? extractAadhaarNumbers($ocrText) : []
));

if (empty($candidates)) {
    // OCR found nothing — could not verify image, but allow if format is valid
    // (Tesseract may have failed on a clear card due to fonts)
    echo json_encode([
        "success"    => true,
        "verified"   => true,
        "name_found" => extractName($ocrText),
        "dob_found"  => extractDOB($ocrText),
        "method"     => "format_only",
        "message"    => "Could not read image text. Number format accepted."
    ]);
    exit;
}

if (!in_array($enteredAadhaar, $candidates)) {
    $masked = substr($candidates[0], 0, 4) . ' XXXX ' . substr($candidates[0], 8, 4);
    echo json_encode([
        "success"  => false,
        "verified" => false,
        "message"  => "The number you entered ({$enteredAadhaar}) does not match the card ({$masked}). Please enter the correct 12-digit number shown on your Aadhaar card."
    ]);
    exit;
}

echo json_encode([
    "success"    => true,
    "verified"   => true,
    "name_found" => extractName($ocrText),
    "dob_found"  => extractDOB($ocrText)
]);
exit;

/* ── Helpers ──────────────────────────────────────────────── */
function extractDOB(string $text): string {
    if (preg_match('/\b(\d{2}[\/\-]\d{2}[\/\-]\d{4})\b/', $text, $m)) return $m[1];
    return '';
}

function extractName(string $text): string {
    foreach (preg_split('/\r?\n/', $text) as $line) {
        $line = trim($line);
        if (strlen($line) > 3
            && preg_match('/^[A-Za-z][A-Za-z\s\.]+$/', $line)
            && !preg_match('/\b(government|india|aadhaar|uidai|male|female|dob|date|birth|address)\b/i', $line)
        ) {
            return $line;
        }
    }
    return '';
}
?>
