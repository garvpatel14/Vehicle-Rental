// ============================================================
//  dashboard.js — User Dashboard Logic
// ============================================================

let currentUser = null;
let allBookings = [];

(async () => {
  currentUser = await requireAuth('index.html');
  const profile = await getProfile(currentUser.id);
  renderUserInfo(profile);
  await loadDashboardData(profile);
})();

// ── User Info ────────────────────────────────────────────────
function renderUserInfo(profile) {
  if (!profile) return;
  const name = profile.full_name || currentUser.email.split('@')[0];
  const initials = name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);

  document.getElementById('user-display-name').textContent = name.split(' ')[0];
  document.getElementById('greeting-name').textContent = name.split(' ')[0];
  document.getElementById('user-avatar-initials').textContent = initials;
  document.getElementById('dropdown-name').textContent = name;
  document.getElementById('dropdown-email').textContent = currentUser.email;

  // Verification status badge
  const statusBadge = document.getElementById('dropdown-status');
  const s = profile.verification_status;
  const cfg = {
    verified: ['badge--success', '✓ Verified'],
    pending:  ['badge--warning', '⏳ Pending Verification'],
    rejected: ['badge--danger',  '✗ Verification Failed']
  }[s] || ['badge--info', '? Unknown'];
  statusBadge.innerHTML = `<span class="badge ${cfg[0]}">${cfg[1]}</span>`;

  // Show verify alert if not yet verified
  if (s !== 'verified') {
    document.getElementById('verify-alert').style.display = 'flex';
  }

  // Credits
  document.getElementById('stat-credits').textContent = formatCurrency(profile.rental_credits || 0);
}

// ── Load All Dashboard Data ──────────────────────────────────
async function loadDashboardData(profile) {
  const { data: bookings, error } = await _supabase
    .from('bookings')
    .select(`
      *,
      vehicles (name, type, fuel, image_url)
    `)
    .eq('user_id', currentUser.id)
    .order('created_at', { ascending: false });

  if (error) { console.error(error); return; }

  allBookings = bookings || [];
  renderStats(allBookings);
  renderActiveBooking(allBookings);
  renderBookingTable(allBookings);
}

// ── Stats ────────────────────────────────────────────────────
function renderStats(bookings) {
  const active    = bookings.find(b => b.status === 'active');
  const completed = bookings.filter(b => b.status === 'completed');
  const totalSpent = completed.reduce((s, b) => s + (b.total_cost || 0), 0);

  document.getElementById('stat-total').textContent = bookings.length;
  document.getElementById('stat-spent').textContent = formatCurrency(totalSpent);

  if (active) {
    document.getElementById('stat-active').textContent = active.vehicles?.name || 'Vehicle';
    document.getElementById('stat-active-sub').textContent = 'Trip in progress';
  }
}

// ── Active Booking Card ──────────────────────────────────────
function renderActiveBooking(bookings) {
  const active = bookings.find(b => b.status === 'active' || b.status === 'reserved');
  const container = document.getElementById('active-booking-content');
  const badge = document.getElementById('active-booking-badge');

  if (!active) return; // empty state already shown

  badge.style.display = 'flex';
  const v = active.vehicles;
  const icon = v?.type === 'bike' ? '🏍️' : '🚗';
  const elapsed = active.start_time
    ? msToHrMin(Date.now() - new Date(active.start_time).getTime())
    : '—';

  container.innerHTML = `
    <div class="active-booking-details">
      <div class="booking-vehicle-row">
        <div class="booking-vehicle-icon">${icon}</div>
        <div>
          <div class="booking-vehicle-name">${v?.name || 'Vehicle'}</div>
          <div class="booking-vehicle-sub">${capitalize(v?.type||'')} • ${capitalize(v?.fuel||'')} • <span class="badge badge--primary" style="font-size:0.7rem">#${active.id.slice(0,8).toUpperCase()}</span></div>
        </div>
      </div>
      <div class="booking-info-row">
        <div class="booking-info-cell">
          <div class="booking-info-cell__label">Started</div>
          <div class="booking-info-cell__value">${active.start_time ? formatDate(active.start_time) : '—'}</div>
        </div>
        <div class="booking-info-cell">
          <div class="booking-info-cell__label">Duration</div>
          <div class="booking-info-cell__value">${elapsed}</div>
        </div>
        <div class="booking-info-cell">
          <div class="booking-info-cell__label">Amount</div>
          <div class="booking-info-cell__value">${formatCurrency(active.total_cost || 0)}</div>
        </div>
        <div class="booking-info-cell">
          <div class="booking-info-cell__label">Status</div>
          <div class="booking-info-cell__value">${statusBadgeHtml(active.status)}</div>
        </div>
      </div>
      <div class="booking-actions">
        <a href="tracker.html?booking=${active.id}" class="btn btn--primary" style="flex:1">
          📍 Track Live
        </a>
        ${active.status === 'active' ? `<button class="btn btn--danger" onclick="endTrip('${active.id}','${active.vehicle_id}')">🏁 End Trip</button>` : ''}
      </div>
    </div>
  `;
}

// ── Booking History Table ────────────────────────────────────
function renderBookingTable(bookings) {
  const tbody = document.getElementById('bookings-tbody');
  if (!bookings.length) {
    tbody.innerHTML = `<tr><td colspan="6">
      <div class="empty-state">
        <div class="empty-state__icon">📭</div>
        <div class="empty-state__title">No bookings yet</div>
        <p style="color:var(--clr-text-3);font-size:0.85rem;margin-top:0.4rem">Your rides will appear here.</p>
      </div>
    </td></tr>`;
    return;
  }

  tbody.innerHTML = bookings.map(b => {
    const v = b.vehicles || {};
    const icon = v.type === 'bike' ? '🏍️' : '🚗';
    const dur = b.start_time && b.end_time
      ? msToHrMin(new Date(b.end_time) - new Date(b.start_time))
      : '—';
    return `
      <tr>
        <td style="display:flex;align-items:center;gap:0.75rem">
          <span style="font-size:1.3rem">${icon}</span>
          <span style="font-weight:600">${v.name || '—'}</span>
        </td>
        <td><span class="badge badge--info">${capitalize(v.type||'')}</span></td>
        <td>${dur}</td>
        <td style="font-weight:600">${formatCurrency(b.total_cost || 0)}</td>
        <td>${statusBadgeHtml(b.status)}</td>
        <td>${b.invoice_url
          ? `<a href="${b.invoice_url}" target="_blank" class="btn btn--ghost btn--sm">⬇ PDF</a>`
          : `<span style="color:var(--clr-text-3);font-size:0.8rem">—</span>`
        }</td>
      </tr>
    `;
  }).join('');
}

// ── Filter History ───────────────────────────────────────────
function filterHistory(status, btn) {
  document.querySelectorAll('.filter-tab').forEach(t => t.classList.remove('active'));
  btn.classList.add('active');
  const filtered = status === 'all' ? allBookings : allBookings.filter(b => b.status === status);
  renderBookingTable(filtered);
}

// ── End Trip ─────────────────────────────────────────────────
async function endTrip(bookingId, vehicleId) {
  if (!confirm('End this trip now?')) return;

  // Update booking
  await _supabase.from('bookings').update({
    status: 'completed',
    end_time: new Date().toISOString()
  }).eq('id', bookingId);

  // Reset vehicle status
  await _supabase.from('vehicles').update({ status: 'available' }).eq('id', vehicleId);

  showToast('Trip ended. Thank you for riding with VehicleBook!', 'success');
  setTimeout(() => location.reload(), 1500);
}

// ── SOS ──────────────────────────────────────────────────────
async function sendSOS() {
  const activeBooking = allBookings.find(b => b.status === 'active');
  if (!activeBooking) {
    showToast('No active trip to send SOS for.', 'error'); return;
  }

  navigator.geolocation.getCurrentPosition(async (pos) => {
    await _supabase.from('trip_locations').insert({
      booking_id: activeBooking.id,
      latitude: pos.coords.latitude,
      longitude: pos.coords.longitude,
      is_sos: true,
      timestamp: new Date().toISOString()
    });
    showToast('🆘 SOS sent to admin! Help is on the way.', 'error');
  }, () => {
    showToast('Could not get location for SOS.', 'error');
  });
}

// ── User Dropdown Toggle ─────────────────────────────────────
function toggleUserMenu() {
  document.getElementById('user-dropdown').classList.toggle('open');
}
document.addEventListener('click', (e) => {
  if (!e.target.closest('.user-avatar-btn') && !e.target.closest('.user-dropdown')) {
    document.getElementById('user-dropdown')?.classList.remove('open');
  }
});

// ── Helpers ──────────────────────────────────────────────────
function capitalize(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }

function msToHrMin(ms) {
  if (ms <= 0) return '< 1 min';
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function statusBadgeHtml(status) {
  const map = {
    reserved:  ['badge--primary', 'Reserved'],
    active:    ['badge--success badge--dot', 'Active'],
    completed: ['badge--info',    'Completed'],
    cancelled: ['badge--danger',  'Cancelled']
  };
  const [cls, label] = map[status] || ['badge--info', status];
  return `<span class="badge ${cls}">${label}</span>`;
}
