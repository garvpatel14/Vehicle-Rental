<?php
// ============================================================
//  upload-docs.php — Document Upload Handler (PHP fallback)
//  Used when Supabase Storage JS SDK is unavailable.
//  Accepts: POST multipart/form-data
//  Fields: user_id, doc_type (driving_license|aadhar_card), file
// ============================================================

require_once __DIR__ . '/config.php';
set_cors_headers();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['error' => 'Method not allowed'], 405);
}

// ── Validate Inputs ───────────────────────────────────────────
$userId  = trim($_POST['user_id']  ?? '');
$docType = trim($_POST['doc_type'] ?? '');

if (!$userId || !$docType) {
    json_response(['error' => 'user_id and doc_type are required'], 400);
}

$validTypes = ['driving_license', 'aadhar_card'];
if (!in_array($docType, $validTypes)) {
    json_response(['error' => 'Invalid doc_type. Must be: ' . implode(' or ', $validTypes)], 400);
}

if (!isset($_FILES['file']) || $_FILES['file']['error'] !== UPLOAD_ERR_OK) {
    json_response(['error' => 'No file uploaded or upload error'], 400);
}

// ── File Validation ───────────────────────────────────────────
$file     = $_FILES['file'];
$maxSize  = 5 * 1024 * 1024; // 5MB
$allowed  = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

if ($file['size'] > $maxSize) {
    json_response(['error' => 'File too large. Maximum 5MB allowed.'], 400);
}

$finfo    = finfo_open(FILEINFO_MIME_TYPE);
$mimeType = finfo_file($finfo, $file['tmp_name']);
finfo_close($finfo);

if (!in_array($mimeType, $allowed)) {
    json_response(['error' => 'Invalid file type. Allowed: JPG, PNG, WebP, PDF'], 400);
}

// ── Upload to Supabase Storage via REST ───────────────────────
$ext      = pathinfo($file['name'], PATHINFO_EXTENSION);
$filename = $userId . '/' . $docType . '_' . time() . '.' . $ext;
$bucket   = 'kyc-documents';

$uploadUrl = SUPABASE_URL . '/storage/v1/object/' . $bucket . '/' . $filename;

$fileContent = file_get_contents($file['tmp_name']);

$ch = curl_init($uploadUrl);
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_CUSTOMREQUEST  => 'POST',
    CURLOPT_POSTFIELDS     => $fileContent,
    CURLOPT_SSL_VERIFYPEER => false,
    CURLOPT_SSL_VERIFYHOST => false,
    CURLOPT_HTTPHEADER     => [
        'apikey: '         . SUPABASE_SERVICE_KEY,
        'Authorization: Bearer ' . SUPABASE_SERVICE_KEY,
        'Content-Type: '   . $mimeType,
        'x-upsert: true'
    ]
]);
$storageResponse = curl_exec($ch);
$storageCode     = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

if ($storageCode < 200 || $storageCode >= 300) {
    json_response(['error' => 'Storage upload failed', 'detail' => $storageResponse], 500);
}

// ── Build Public URL ──────────────────────────────────────────
$publicUrl = SUPABASE_URL . '/storage/v1/object/public/' . $bucket . '/' . $filename;

// ── Save Document Record ──────────────────────────────────────
$result = supabase_request('documents', 'POST', [
    'user_id'     => $userId,
    'type'        => $docType,
    'file_url'    => $publicUrl,
    'uploaded_at' => date('c')
], useService: true);

if ($result['status'] >= 400) {
    json_response(['error' => 'Failed to save document record', 'detail' => $result['data']], 500);
}

json_response([
    'success'    => true,
    'file_url'   => $publicUrl,
    'doc_type'   => $docType,
    'message'    => 'Document uploaded successfully. Awaiting admin review.'
]);
