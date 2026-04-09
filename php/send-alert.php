<?php
// ============================================================
//  send-alert.php — Admin SOS Alert Handler
//  POST: { booking_id, latitude, longitude, message? }
// ============================================================

require_once __DIR__ . '/config.php';
set_cors_headers();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['error' => 'POST required'], 405);
}

$input = json_decode(file_get_contents('php://input'), true) ?? $_POST;

$bookingId = trim($input['booking_id'] ?? '');
$lat       = (float)($input['latitude']  ?? 0);
$lng       = (float)($input['longitude'] ?? 0);
$message   = trim($input['message'] ?? 'SOS emergency alert triggered by user.');

if (!$bookingId || !$lat || !$lng) {
    json_response(['error' => 'booking_id, latitude, longitude are required'], 400);
}

// ── Insert SOS location ping ──────────────────────────────────
$result = supabase_request('trip_locations', 'POST', [
    'booking_id' => $bookingId,
    'latitude'   => $lat,
    'longitude'  => $lng,
    'is_sos'     => true,
    'timestamp'  => date('c')
], useService: true);

if ($result['status'] >= 400) {
    json_response(['error' => 'Failed to record SOS', 'detail' => $result['data']], 500);
}

// ── Fetch booking + user info for notification ────────────────
$bResult = supabase_request(
    'bookings?id=eq.' . urlencode($bookingId) .
    '&select=*,profiles(full_name,phone)',
    useService: true
);

$booking = $bResult['data'][0] ?? null;
$profile = $booking['profiles'] ?? [];
$userName  = $profile['full_name'] ?? 'Unknown User';
$userPhone = $profile['phone']     ?? '—';

// ── Optional: Send email/webhook to admin ─────────────────────
$webhookUrl = getenv('ALERT_WEBHOOK') ?: '';
if ($webhookUrl) {
    $payload = json_encode([
        'text' => "🆘 *EMERGENCY SOS ALERT*\n" .
                  "Rider: {$userName} ({$userPhone})\n" .
                  "Location: https://maps.google.com/?q={$lat},{$lng}\n" .
                  "Message: {$message}\n" .
                  "Booking: {$bookingId}"
    ]);

    $ch = curl_init($webhookUrl);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POST           => true,
        CURLOPT_POSTFIELDS     => $payload,
        CURLOPT_HTTPHEADER     => ['Content-Type: application/json'],
        CURLOPT_SSL_VERIFYPEER => false,
        CURLOPT_SSL_VERIFYHOST => false,
        CURLOPT_TIMEOUT        => 5
    ]);
    curl_exec($ch);
    curl_close($ch);
}

// ── Log to PHP error log too ──────────────────────────────────
error_log("[VehicleBook SOS] {$userName} ({$userPhone}) @ LAT:{$lat},LNG:{$lng} | Booking:{$bookingId}");

json_response([
    'success'  => true,
    'message'  => 'SOS alert delivered to admin.',
    'location' => "https://maps.google.com/?q={$lat},{$lng}"
]);
