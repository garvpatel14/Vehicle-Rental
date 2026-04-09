<?php
error_reporting(0);

if (php_sapi_name() !== 'cli') {
    ob_start();
}

// ============================================================
//  register-admin.php — Admin Registration (Fixed SSL)
// ============================================================

require_once __DIR__ . '/config.php';
set_cors_headers();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['error' => 'Method not allowed'], 405);
}

$name  = trim($_POST['full_name'] ?? '');
$email = trim($_POST['email']     ?? '');
$phone = trim($_POST['phone']     ?? '');
$pass  = trim($_POST['password']  ?? '');

if (!$email || !$pass) {
    json_response(['error' => 'Email and Password are required'], 400);
}

// 1. Create User via Auth Admin API
$adminUrl = SUPABASE_URL . '/auth/v1/admin/users';

$payload = [
    'email'         => $email,
    'password'      => $pass,
    'email_confirm' => true,
    'user_metadata' => [
        'full_name' => $name,
        'phone'     => $phone
    ]
];

$ch = curl_init($adminUrl);
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_CUSTOMREQUEST  => 'POST',
    CURLOPT_POSTFIELDS     => json_encode($payload),
    CURLOPT_SSL_VERIFYPEER => false, // Bypass SSL for local dev
    CURLOPT_SSL_VERIFYHOST => false, 
    CURLOPT_HTTPHEADER     => [
        'apikey: '         . SUPABASE_SERVICE_KEY,
        'Authorization: Bearer ' . SUPABASE_SERVICE_KEY,
        'Content-Type: application/json'
    ]
]);
$resp = curl_exec($ch);
$code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
$curlErr = curl_error($ch);
curl_close($ch);

$data = json_decode($resp, true);

if ($code >= 400 || !$data || isset($data['error']) || $code === 0) {
    $msg = $data['msg'] ?? $data['error_description'] ?? $data['error'] ?? 'Registration failed';
    if ($code === 0) { $msg = "Network Error: " . ($curlErr ?: "Could not reach Supabase"); }
    
    json_response([
        'error'  => $msg,
        'detail' => $data,
        'code'   => $code,
        'curl'   => $curlErr
    ], $code ?: 500);
}

// 2. Profile creation via REST
$userId = $data['id'];
$p = supabase_request('profiles', 'POST', [
    'id'        => $userId,
    'full_name' => $name,
    'phone'     => $phone,
    'role'      => 'customer'
], true);

json_response([
    'success' => true,
    'message' => 'Account created and confirmed successfully!',
    'user'    => $data
]);
