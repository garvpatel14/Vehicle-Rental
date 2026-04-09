// ============================================================
//  tracker.js — GPS-less Real-Time Tracking Module
// ============================================================

let currentUser    = null;
let activeBooking  = null;
let watchId        = null;
let map            = null;
let userMarker     = null;
let routePolyline  = null;
let routeCoords    = [];
let pingCount      = 0;
let isTracking     = false;

const SYNC_INTERVAL_MS = 15000; // sync to Supabase every 15s
let lastSyncTime = 0;

// ── Init ─────────────────────────────────────────────────────
(async () => {
  currentUser = await requireAuth('index.html');
  initMap();
  await loadActiveBooking();
  await loadExistingRoute();
})();

// ── Leaflet Map ───────────────────────────────────────────────
function initMap() {
  map = L.map('map', {
    center: [20.5937, 78.9629], // India center
    zoom: 5,
    zoomControl: true
  });

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap contributors'
  }).addTo(map);

  // Custom icons
  userMarker = L.marker([20.5937, 78.9629], {
    icon: L.divIcon({
      className: '',
      html: `<div style="
        width:24px;height:24px;border-radius:50%;
        background:#6C63FF;border:3px solid #fff;
        box-shadow:0 2px 12px rgba(108,99,255,0.8);
        animation:glow-pulse 2s infinite;
      "></div>`,
      iconSize: [24, 24],
      iconAnchor: [12, 12]
    })
  });

  routePolyline = L.polyline([], {
    color: '#6C63FF',
    weight: 4,
    opacity: 0.85,
    dashArray: null
  }).addTo(map);
}

// ── Active Booking ────────────────────────────────────────────
async function loadActiveBooking() {
  // Check URL param first
  const params = new URLSearchParams(window.location.search);
  const bookingId = params.get('booking');

  let query = _supabase.from('bookings')
    .select('*, vehicles(name, type)')
    .eq('user_id', currentUser.id)
    .in('status', ['active', 'reserved']);

  if (bookingId) query = query.eq('id', bookingId);
  else           query = query.limit(1);

  const { data } = await query.single();
  activeBooking = data;

  if (activeBooking) {
    document.getElementById('no-booking-msg').style.display   = 'none';
    document.getElementById('booking-trip-info').style.display = 'block';
    document.getElementById('trip-vehicle-name').textContent =
      activeBooking.vehicles?.name || 'Your Vehicle';
    document.getElementById('sos-btn').disabled = false;
  }
}

// ── Load Existing Route ───────────────────────────────────────
async function loadExistingRoute() {
  if (!activeBooking) return;

  const { data: locs } = await _supabase
    .from('trip_locations')
    .select('latitude, longitude, timestamp')
    .eq('booking_id', activeBooking.id)
    .order('timestamp');

  if (!locs?.length) return;

  routeCoords = locs.map(l => [l.latitude, l.longitude]);
  routePolyline.setLatLngs(routeCoords);

  const last = routeCoords[routeCoords.length - 1];
  userMarker.setLatLng(last).addTo(map);
  map.setView(last, 15);

  // Populate log
  locs.slice(-10).reverse().forEach(l => addLogEntry(l.latitude, l.longitude, l.timestamp));
}

// ── Start Trip ────────────────────────────────────────────────
function startTrip() {
  if (!activeBooking) { showToast('No active booking found.', 'error'); return; }
  if (!navigator.geolocation) { showToast('Geolocation not supported by your browser.', 'error'); return; }

  isTracking = true;
  document.getElementById('start-btn').disabled   = true;
  document.getElementById('end-btn').disabled     = false;
  document.getElementById('gps-dot').classList.add('active');
  document.getElementById('gps-label').textContent = 'Live';

  // Update booking status
  _supabase.from('bookings').update({ status: 'active' }).eq('id', activeBooking.id);
  _supabase.from('vehicles').update({ status: 'in_transit' }).eq('id', activeBooking.vehicle_id);

  watchId = navigator.geolocation.watchPosition(onPositionUpdate, onPositionError, {
    enableHighAccuracy: true,
    timeout: 10000,
    maximumAge: 0
  });
}

// ── Position Update ───────────────────────────────────────────
async function onPositionUpdate(pos) {
  const { latitude: lat, longitude: lng, speed, accuracy } = pos.coords;
  const now = Date.now();

  // Update map marker and route
  routeCoords.push([lat, lng]);
  routePolyline.setLatLngs(routeCoords);
  userMarker.setLatLng([lat, lng]).addTo(map);
  map.panTo([lat, lng], { animate: true });

  // Update stats
  pingCount++;
  document.getElementById('stat-updates').textContent   = pingCount;
  document.getElementById('stat-speed').textContent     = speed  ? `${(speed * 3.6).toFixed(0)} km/h` : '—';
  document.getElementById('stat-accuracy').textContent  = accuracy ? `±${accuracy.toFixed(0)}m` : '—';

  // Log entry
  addLogEntry(lat, lng, new Date().toISOString());
  document.getElementById('log-count').textContent = `${pingCount} pings`;

  // Sync to Supabase every SYNC_INTERVAL_MS
  if (now - lastSyncTime >= SYNC_INTERVAL_MS) {
    lastSyncTime = now;
    await syncToSupabase(lat, lng);
  }
}

async function syncToSupabase(lat, lng) {
  await _supabase.from('trip_locations').insert({
    booking_id: activeBooking.id,
    latitude: lat,
    longitude: lng,
    is_sos: false,
    timestamp: new Date().toISOString()
  });
}

function onPositionError(err) {
  showToast('GPS error: ' + err.message, 'error');
  document.getElementById('gps-label').textContent = 'Error';
}

// ── End Trip ──────────────────────────────────────────────────
async function endTrip() {
  if (!confirm('End this trip? GPS tracking will stop.')) return;

  if (watchId !== null) {
    navigator.geolocation.clearWatch(watchId);
    watchId = null;
  }

  isTracking = false;
  document.getElementById('start-btn').disabled   = false;
  document.getElementById('end-btn').disabled     = true;
  document.getElementById('gps-dot').classList.remove('active');
  document.getElementById('gps-label').textContent = 'Stopped';
  document.getElementById('sos-btn').disabled = true;

  // Update booking and vehicle
  await _supabase.from('bookings').update({
    status: 'completed',
    end_time: new Date().toISOString()
  }).eq('id', activeBooking.id);

  await _supabase.from('vehicles').update({ status: 'available' }).eq('id', activeBooking.vehicle_id);

  showToast('Trip ended. Vehicle status reset to Available. 🏁', 'success');
  setTimeout(() => window.location.href = 'dashboard.html', 2500);
}

// ── SOS ──────────────────────────────────────────────────────
async function sendSOS() {
  if (!activeBooking) return;
  navigator.geolocation.getCurrentPosition(async (pos) => {
    await _supabase.from('trip_locations').insert({
      booking_id: activeBooking.id,
      latitude: pos.coords.latitude,
      longitude: pos.coords.longitude,
      is_sos: true,
      timestamp: new Date().toISOString()
    });

    // Flash SOS marker on map
    L.marker([pos.coords.latitude, pos.coords.longitude], {
      icon: L.divIcon({
        className: '',
        html: `<div style="background:#FF4D6A;color:#fff;font-size:1.2rem;
          border-radius:50%;width:32px;height:32px;
          display:flex;align-items:center;justify-content:center;
          border:3px solid #fff;box-shadow:0 0 20px rgba(255,77,106,0.8)">🆘</div>`,
        iconSize: [32, 32], iconAnchor: [16, 16]
      })
    }).addTo(map).bindPopup('SOS sent from here!').openPopup();

    showToast('🆘 SOS sent to admin! Help is on the way.', 'error');
  }, () => showToast('Could not get location for SOS.', 'error'));
}

// ── Log Entry ─────────────────────────────────────────────────
function addLogEntry(lat, lng, timestamp) {
  const log = document.getElementById('coord-log');
  const entry = document.createElement('div');
  entry.className = 'coord-log-item';
  entry.innerHTML = `
    <div class="coord-log-item__dot"></div>
    <div>
      <div>${lat.toFixed(5)}, ${lng.toFixed(5)}</div>
      <div style="color:var(--clr-text-3);font-size:0.7rem">${new Date(timestamp).toLocaleTimeString()}</div>
    </div>
  `;
  // Remove placeholder text
  const placeholder = log.querySelector('[style*="text-align:center"]');
  if (placeholder) placeholder.remove();

  log.insertBefore(entry, log.firstChild);
  if (log.children.length > 20) log.lastChild.remove();
}
