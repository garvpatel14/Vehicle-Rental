// ============================================================
//  fleet-map.js — Admin Fleet Command Center with Geofencing
// ============================================================

let fleetMap       = null;
let vehicleMarkers = {};  // vehicleId → { marker, polyline }
let activeBookings = [];
let geofenceCircle = null;
let geofenceCenter = null;
let geofenceRadius = 5000; // meters

// ── Init ─────────────────────────────────────────────────────
(async () => {
  await requireAdmin('index.html');
  initFleetMap();
  await loadActiveFleet();
  subscribeToLocations();
})();

// ── Leaflet Map Init ──────────────────────────────────────────
function initFleetMap() {
  fleetMap = L.map('fleet-map', {
    center: [20.5937, 78.9629],
    zoom: 5
  });

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap contributors',
    maxZoom: 19
  }).addTo(fleetMap);

  // Click on map to set geofence center
  fleetMap.on('contextmenu', (e) => {
    setGeofenceAt(e.latlng.lat, e.latlng.lng);
  });
}

// ── Load Active Fleet ─────────────────────────────────────────
async function loadActiveFleet() {
  const { data: bookings } = await _supabase
    .from('bookings')
    .select('*, vehicles(id, name, type), profiles(full_name, phone)')
    .in('status', ['active', 'reserved', 'in_transit']);

  activeBookings = bookings || [];
  renderVehicleList();

  // Load latest location for each active booking
  for (const booking of activeBookings) {
    await loadLatestLocation(booking);
  }
}

async function loadLatestLocation(booking) {
  const { data: locs } = await _supabase
    .from('trip_locations')
    .select('latitude, longitude, timestamp')
    .eq('booking_id', booking.id)
    .order('timestamp', { ascending: false })
    .limit(1);

  if (!locs?.length) return;
  const loc = locs[0];
  placeOrUpdateMarker(booking, loc.latitude, loc.longitude);
}

// ── Marker ────────────────────────────────────────────────────
function placeOrUpdateMarker(booking, lat, lng) {
  const vehicleId = booking.vehicle_id || booking.vehicles?.id;
  const icon      = booking.vehicles?.type === 'bike' ? '🏍️' : '🚗';
  const name      = booking.vehicles?.name || 'Vehicle';
  const driver    = booking.profiles?.full_name || 'Unknown';

  const markerIcon = L.divIcon({
    className: '',
    html: `
      <div style="position:relative">
        <div style="
          background: var(--clr-primary, #6C63FF);
          color: #fff; border-radius: 50% 50% 50% 0;
          width: 36px; height: 36px; transform: rotate(-45deg);
          display: flex; align-items: center; justify-content: center;
          box-shadow: 0 4px 16px rgba(108,99,255,0.6);
          border: 2px solid #fff;
        ">
          <span style="transform:rotate(45deg);font-size:1rem">${icon}</span>
        </div>
        <div style="
          position:absolute; top:-28px; left:50%; transform:translateX(-50%);
          background:rgba(20,21,39,0.95); color:#fff; padding:2px 8px;
          border-radius:12px; font-size:11px; font-weight:700; white-space:nowrap;
          border:1px solid rgba(108,99,255,0.4);
        ">${name}</div>
      </div>
    `,
    iconSize: [36, 36],
    iconAnchor: [18, 36],
    popupAnchor: [0, -40]
  });

  if (vehicleMarkers[vehicleId]) {
    vehicleMarkers[vehicleId].marker.setLatLng([lat, lng]);
  } else {
    const marker = L.marker([lat, lng], { icon: markerIcon })
      .addTo(fleetMap)
      .bindPopup(`
        <div style="font-family:Inter,sans-serif;min-width:180px">
          <div style="font-weight:700;font-size:0.95rem">${icon} ${name}</div>
          <div style="font-size:0.8rem;color:#666;margin-top:0.3rem">Driver: ${driver}</div>
          <div style="font-size:0.8rem;color:#666">Phone: ${booking.profiles?.phone || '—'}</div>
          <div style="font-size:0.8rem;color:#666;margin-top:0.3rem">📍 ${lat.toFixed(5)}, ${lng.toFixed(5)}</div>
        </div>
      `);

    vehicleMarkers[vehicleId] = { marker, bookingId: booking.id };
  }

  // Geofence breach check
  if (geofenceCenter) checkGeofenceBreach(name, driver, lat, lng);
}

// ── Vehicle List Sidebar ──────────────────────────────────────
function renderVehicleList() {
  const container = document.getElementById('fleet-vehicle-list');
  if (!activeBookings.length) {
    container.innerHTML = `<div style="text-align:center;padding:2rem;color:var(--clr-text-2);font-size:0.875rem">No vehicles currently in transit.</div>`;
    return;
  }

  container.innerHTML = activeBookings.map(b => {
    const icon = b.vehicles?.type === 'bike' ? '🏍️' : '🚗';
    return `
      <div class="fleet-vehicle-item" onclick="focusVehicle('${b.vehicle_id || b.vehicles?.id}')">
        <div style="display:flex;align-items:center;gap:0.6rem;margin-bottom:0.3rem">
          <span style="font-size:1.2rem">${icon}</span>
          <div>
            <div class="fleet-vehicle-item__name">${b.vehicles?.name || '—'}</div>
            <div style="font-size:0.75rem;color:var(--clr-text-2)">${b.profiles?.full_name || '—'}</div>
          </div>
        </div>
        <div class="fleet-vehicle-item__coords" id="coords-${b.vehicle_id || b.vehicles?.id}">Waiting for GPS…</div>
        <div class="fleet-vehicle-item__status">
          <span class="badge badge--success badge--dot" style="font-size:0.7rem">In Transit</span>
        </div>
      </div>
    `;
  }).join('');
}

function focusVehicle(vehicleId) {
  const entry = vehicleMarkers[vehicleId];
  if (entry) {
    fleetMap.setView(entry.marker.getLatLng(), 15, { animate: true });
    entry.marker.openPopup();
  }
}

// ── Supabase Realtime ─────────────────────────────────────────
function subscribeToLocations() {
  _supabase.channel('fleet-locations')
    .on('postgres_changes', {
      event: 'INSERT', schema: 'public', table: 'trip_locations'
    }, (payload) => {
      const loc = payload.new;
      if (loc.is_sos) {
        handleSOSAlert(loc);
        return;
      }

      const booking = activeBookings.find(b => b.id === loc.booking_id);
      if (!booking) return;

      const vehicleId = booking.vehicle_id || booking.vehicles?.id;
      placeOrUpdateMarker(booking, loc.latitude, loc.longitude);

      // Update coords in sidebar
      const coordEl = document.getElementById(`coords-${vehicleId}`);
      if (coordEl) coordEl.textContent = `${loc.latitude.toFixed(5)}, ${loc.longitude.toFixed(5)}`;
    })
    .subscribe();
}

function handleSOSAlert(loc) {
  const booking = activeBookings.find(b => b.id === loc.booking_id);
  const name    = booking?.profiles?.full_name || 'Unknown';

  // Flash SOS marker
  L.marker([loc.latitude, loc.longitude], {
    icon: L.divIcon({
      className: '',
      html: `<div style="
        background:#FF4D6A;color:#fff;font-size:1.1rem;
        border-radius:50%;width:36px;height:36px;
        display:flex;align-items:center;justify-content:center;
        border:3px solid #fff;
        box-shadow:0 0 20px rgba(255,77,106,0.9);
        animation:glow-pulse 1s infinite;
      ">🆘</div>`,
      iconSize: [36, 36], iconAnchor: [18, 18]
    })
  }).addTo(fleetMap)
    .bindPopup(`<strong>🆘 SOS from ${name}</strong><br>
      ${loc.latitude.toFixed(5)}, ${loc.longitude.toFixed(5)}<br>
      <a href="https://maps.google.com/?q=${loc.latitude},${loc.longitude}" target="_blank">Open in Google Maps</a>`)
    .openPopup();

  fleetMap.setView([loc.latitude, loc.longitude], 15, { animate: true });
  showToast(`🆘 SOS from ${name}!`, 'error');
}

// ── Geofencing ────────────────────────────────────────────────
function setGeofenceHere() {
  fleetMap.once('click', (e) => {
    setGeofenceAt(e.latlng.lat, e.latlng.lng);
    fleetMap.off('contextmenu');
  });
  showToast('Click on the map to set geofence center', 'info');
}

function setGeofenceAt(lat, lng) {
  geofenceCenter = { lat, lng };

  if (geofenceCircle) fleetMap.removeLayer(geofenceCircle);

  geofenceCircle = L.circle([lat, lng], {
    radius: geofenceRadius,
    color: '#6C63FF', fillColor: '#6C63FF',
    fillOpacity: 0.06, weight: 2, dashArray: '8,6'
  }).addTo(fleetMap);

  document.getElementById('geofence-center').textContent = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;

  // Check all current vehicles
  for (const [vid, entry] of Object.entries(vehicleMarkers)) {
    const pos     = entry.marker.getLatLng();
    const booking = activeBookings.find(b => (b.vehicle_id || b.vehicles?.id) === vid);
    if (booking) checkGeofenceBreach(booking.vehicles?.name, booking.profiles?.full_name, pos.lat, pos.lng);
  }
}

function updateGeofenceRadius(val) {
  geofenceRadius = parseInt(val);
  document.getElementById('geofence-radius-display').textContent = `${val / 1000} km`;
  if (geofenceCenter) setGeofenceAt(geofenceCenter.lat, geofenceCenter.lng);
}

function checkGeofenceBreach(vehicleName, driverName, lat, lng) {
  if (!geofenceCenter) return;
  const dist = haversineDistance(geofenceCenter.lat, geofenceCenter.lng, lat, lng);

  if (dist > geofenceRadius) {
    const alertsEl = document.getElementById('geofence-alerts');
    const alreadyAlerted = alertsEl.querySelector(`[data-vehicle="${vehicleName}"]`);
    if (!alreadyAlerted) {
      const alertDiv = document.createElement('div');
      alertDiv.setAttribute('data-vehicle', vehicleName);
      alertDiv.style.cssText = `
        padding:0.5rem 0.75rem;background:rgba(255,77,106,0.1);
        border:1px solid rgba(255,77,106,0.3);border-radius:8px;
        font-size:0.75rem;color:#FF4D6A;margin-top:0.5rem;
        animation:slideIn 0.3s ease;
      `;
      alertDiv.textContent = `⚠️ ${vehicleName} (${driverName}) exited the geofence! Dist: ${(dist/1000).toFixed(1)}km`;
      alertsEl.appendChild(alertDiv);

      showToast(`⚠️ Geofence breach! ${vehicleName} is ${(dist/1000).toFixed(1)}km outside boundary.`, 'error');
    }
  }
}

// ── Haversine Distance (km) ───────────────────────────────────
function haversineDistance(lat1, lon1, lat2, lon2) {
  const R  = 6371000;
  const φ1 = lat1 * Math.PI / 180;
  const φ2 = lat2 * Math.PI / 180;
  const Δφ = (lat2 - lat1) * Math.PI / 180;
  const Δλ = (lon2 - lon1) * Math.PI / 180;
  const a  = Math.sin(Δφ/2)**2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}
