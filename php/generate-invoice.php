<?php
// ============================================================
//  generate-invoice.php — PDF Invoice Generator
//  Requires: composer require tecnickcom/tcpdf
//  Triggered after a booking is confirmed.
//  GET/POST: booking_id
// ============================================================

require_once __DIR__ . '/config.php';
set_cors_headers();

$bookingId = $_REQUEST['booking_id'] ?? '';
if (!$bookingId) {
    json_response(['error' => 'booking_id is required'], 400);
}

// ── Fetch Booking Details ─────────────────────────────────────
$r = supabase_request(
    'bookings?id=eq.' . urlencode($bookingId) .
    '&select=*,vehicles(name,type,fuel,hourly_rate,security_deposit),profiles(full_name,phone)',
    useService: true
);

if ($r['status'] !== 200 || empty($r['data'])) {
    json_response(['error' => 'Booking not found'], 404);
}

$booking = $r['data'][0];
$vehicle = $booking['vehicles'];
$profile = $booking['profiles'];

// ── Build Invoice HTML (no TCPDF needed if using HTML output) ──
$invoiceNo  = strtoupper(substr($bookingId, 0, 8));
$issuedAt   = date('d M Y, h:i A');
$duration   = '—';
if ($booking['start_time'] && $booking['end_time']) {
    $diff     = (strtotime($booking['end_time']) - strtotime($booking['start_time'])) / 3600;
    $duration = round($diff, 1) . ' hours';
}

$subtotal = ($vehicle['hourly_rate'] ?? 0) * (float)str_replace(' hours', '', $duration);
$deposit  = $vehicle['security_deposit'] ?? 0;
$total    = $booking['total_cost'] ?? ($subtotal + $deposit);

$html = <<<HTML
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Invoice #{$invoiceNo}</title>
  <style>
    body { font-family: 'Segoe UI', sans-serif; color: #1a1a2e; margin: 0; padding: 40px; background: #fff; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 2rem; }
    .brand { font-size: 1.5rem; font-weight: 800; color: #6C63FF; }
    .brand-sub { font-size: 0.8rem; color: #888; margin-top: 2px; }
    .invoice-title { font-size: 2rem; font-weight: 700; color: #6C63FF; text-align: right; }
    .invoice-meta { font-size: 0.8rem; color: #666; text-align: right; }
    .divider { height: 2px; background: linear-gradient(90deg, #6C63FF, #4A43D4); margin: 1.5rem 0; border-radius: 2px; }
    .two-col { display: flex; gap: 2rem; margin-bottom: 1.5rem; }
    .col { flex: 1; }
    .col-label { font-size: 0.7rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.07em; color: #888; margin-bottom: 0.4rem; }
    .col-value { font-size: 0.95rem; font-weight: 600; }
    table { width: 100%; border-collapse: collapse; margin-top: 1rem; }
    th { background: #f5f4ff; text-align: left; padding: 10px 14px; font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.05em; color: #6C63FF; }
    td { padding: 10px 14px; border-bottom: 1px solid #eee; font-size: 0.875rem; }
    .total-row td { font-weight: 700; font-size: 1rem; border-top: 2px solid #6C63FF; color: #6C63FF; }
    .footer { margin-top: 2rem; padding-top: 1rem; border-top: 1px solid #eee; font-size: 0.75rem; color: #999; text-align: center; }
    .status-badge { display: inline-block; padding: 3px 10px; background: #d0f5ea; color: #00875A; border-radius: 20px; font-size: 0.75rem; font-weight: 700; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">🚗 VehicleBook</div>
      <div class="brand-sub">Premium Vehicle Rentals</div>
    </div>
    <div>
      <div class="invoice-title">INVOICE</div>
      <div class="invoice-meta">#INV-{$invoiceNo}<br>{$issuedAt}</div>
    </div>
  </div>

  <div class="divider"></div>

  <div class="two-col">
    <div class="col">
      <div class="col-label">Billed To</div>
      <div class="col-value">{$profile['full_name']}</div>
      <div style="font-size:0.85rem;color:#666;margin-top:3px">{$profile['phone']}</div>
    </div>
    <div class="col">
      <div class="col-label">Booking Status</div>
      <span class="status-badge">✓ Confirmed</span>
    </div>
    <div class="col">
      <div class="col-label">Vehicle</div>
      <div class="col-value">{$vehicle['name']}</div>
      <div style="font-size:0.85rem;color:#666;margin-top:3px">{$vehicle['type']} · {$vehicle['fuel']}</div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>Description</th>
        <th>Duration</th>
        <th>Rate</th>
        <th>Amount</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>{$vehicle['name']} Rental</td>
        <td>{$duration}</td>
        <td>₹{$vehicle['hourly_rate']}/hr</td>
        <td>₹{$subtotal}</td>
      </tr>
      <tr>
        <td>Security Deposit <span style="color:#888;font-size:0.75rem">(Refundable on return)</span></td>
        <td>—</td>
        <td>—</td>
        <td>₹{$deposit}</td>
      </tr>
      <tr class="total-row">
        <td colspan="3">Total Amount</td>
        <td>₹{$total}</td>
      </tr>
    </tbody>
  </table>

  <div class="footer">
    Thank you for choosing VehicleBook • This is a computer-generated invoice • No signature required.<br>
    Booking ID: {$bookingId}
  </div>
</body>
</html>
HTML;

// ── Save invoice as HTML to storage or return directly ────────
// For full PDF, install TCPDF: composer require tecnickcom/tcpdf
// and replace the HTML output with TCPDF rendering.

// Option 1: Output HTML directly (for browser print-to-PDF)
header('Content-Type: text/html; charset=UTF-8');
echo $html;

// OR Option 2: Return JSON with invoice URL after uploading to storage
// (implement TCPDF PDF → upload to Supabase Storage → update booking.invoice_url)
