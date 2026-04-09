<?php
error_reporting(0);
if (php_sapi_name() !== 'cli') {
    ob_start();
}

// ============================================================
//  config.php — Supabase REST API Configuration
// ============================================================

define('SUPABASE_URL',     'https://sjvvgimtvdpcnmiggmtn.supabase.co');
define('SUPABASE_ANON_KEY','eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNqdnZnaW10dmRwY25taWdnbXRuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUyMTUwODQsImV4cCI6MjA5MDc5MTA4NH0.XfAHfdMCjv2dHRC6y6CwDtt0S8bf3Nbi9AWB4YxfpKc');
define('SUPABASE_SERVICE_KEY', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNqdnZnaW10dmRwY25taWdnbXRuIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3NTIxNTA4NCwiZXhwIjoyMDkwNzkxMDg0fQ.IySbWRcJJg-_BX4j3Vs_RNEXu3ULmPlzkpShHPWW2yg'); // For admin ops

// ── cURL Helper for Supabase REST ────────────────────────────
function supabase_request(string $path, string $method = 'GET', array $body = [], bool $useService = false): array {
    $url = SUPABASE_URL . '/rest/v1/' . $path;
    $key = $useService ? SUPABASE_SERVICE_KEY : SUPABASE_ANON_KEY;

    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CUSTOMREQUEST  => $method,
        CURLOPT_SSL_VERIFYPEER => false,
        CURLOPT_SSL_VERIFYHOST => false,
        CURLOPT_HTTPHEADER     => [
            'apikey: ' . $key,
            'Authorization: Bearer ' . $key,
            'Content-Type: application/json',
            'Prefer: return=representation'
        ],
    ]);

    if (!empty($body)) {
        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body));
    }

    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    return ['status' => $httpCode, 'data' => json_decode($response, true)];
}

// ── CORS Headers ─────────────────────────────────────────────
function set_cors_headers(): void {
    header('Access-Control-Allow-Origin: *');
    header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, Authorization');
    if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
        http_response_code(204);
        exit;
    }
}

// ── JSON Response ─────────────────────────────────────────────
function json_response(array $data, int $code = 200): void {
    if (php_sapi_name() !== 'cli') {
        ob_end_clean();
    }
    http_response_code($code);
    header('Content-Type: application/json');
    echo json_encode($data);
    exit;
}
