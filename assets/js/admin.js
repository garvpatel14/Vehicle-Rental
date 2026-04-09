// ============================================================
//  admin.js — Admin Dashboard Logic
// ============================================================

let adminUser = null;

(async () => {
  adminUser = await requireAdmin('index.html');
  setAdminName();
  startClock();
  await Promise.all([loadFleetStats(), loadSOS(), loadActiveBookings(), loadRevenue()]);
  subscribeRealtime();
})();

function setAdminName() {
  document.getElementById('admin-name').textContent = adminUser.email.split('@')[0];
}

function startClock() {
  const el = document.getElementById('admin-time');
  const tick = () => { if (el) el.textContent = new Date().toLocaleTimeString('en-IN'); };
  tick();
  setInterval(tick, 1000);
}

// ── Fleet Stats ───────────────────────────────────────────────
async function loadFleetStats() {
  const { data: vehicles } = await _supabase.from('vehicles').select('status');
  if (!vehicles) return;

  const total     = vehicles.length;
  const available = vehicles.filter(v => v.status === 'available').length;
  const transit   = vehicles.filter(v => v.status === 'in_transit').length;

  document.getElementById('stat-fleet').textContent     = total;
  document.getElementById('stat-available').textContent = available;
  document.getElementById('stat-transit').textContent   = transit;

  // Pending KYC
  const { count } = await _supabase.from('profiles')
    .select('*', { count: 'exact', head: true })
    .eq('verification_status', 'pending');
  document.getElementById('stat-pending').textContent = count ?? 0;

  // Update nav badge
  if (count > 0) {
    const badge = document.getElementById('pending-count-badge');
    if (badge) { badge.textContent = count; badge.style.display = 'flex'; }
  }
}

// ── SOS Alerts ────────────────────────────────────────────────
async function loadSOS() {
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { data: alerts } = await _supabase
    .from('trip_locations')
    .select('*, bookings(user_id, profiles(full_name, phone))')
    .eq('is_sos', true)
    .gte('timestamp', since)
    .order('timestamp', { ascending: false })
    .limit(10);

  const container = document.getElementById('sos-list');

  if (!alerts?.length) {
    container.innerHTML = `<div class="empty-state" style="padding:2rem">
      <div class="empty-state__icon">✅</div>
      <div class="empty-state__title">No active SOS alerts</div>
    </div>`;
    document.getElementById('sos-live-badge').style.display = 'none';
    return;
  }

  document.getElementById('sos-live-badge').style.display = 'flex';
  container.innerHTML = alerts.map(a => {
    const profile = a.bookings?.profiles;
    const name    = profile?.full_name || 'Unknown User';
    const phone   = profile?.phone || '—';
    return `
      <div class="sos-alert-item">
        <div class="sos-alert-item__icon">🆘</div>
        <div class="sos-alert-item__info">
          <div class="sos-alert-item__name">${name}</div>
          <div class="sos-alert-item__meta">📞 ${phone} • 📍 ${a.latitude.toFixed(4)}, ${a.longitude.toFixed(4)}</div>
          <div class="sos-alert-item__time">${formatDate(a.timestamp)}</div>
        </div>
        <a href="https://maps.google.com/?q=${a.latitude},${a.longitude}" target="_blank"
           class="btn btn--danger btn--sm">📍 View</a>
      </div>
    `;
  }).join('');
}

// ── Active Bookings ───────────────────────────────────────────
async function loadActiveBookings() {
  const { data } = await _supabase
    .from('bookings')
    .select('*, vehicles(name,type), profiles(full_name)')
    .in('status', ['active', 'in_transit'])
    .order('start_time', { ascending: false })
    .limit(8);

  const container = document.getElementById('active-bookings-list');

  if (!data?.length) {
    container.innerHTML = `<div style="text-align:center;padding:1.5rem;color:var(--clr-text-2);font-size:0.875rem">No active bookings right now.</div>`;
    return;
  }

  container.innerHTML = data.map(b => {
    const icon = b.vehicles?.type === 'bike' ? '🏍️' : '🚗';
    const elapsed = b.start_time ? msToHrMin(Date.now() - new Date(b.start_time).getTime()) : '—';
    return `
      <div class="active-booking-item">
        <div class="active-booking-item__icon">${icon}</div>
        <div style="flex:1">
          <div class="active-booking-item__name">${b.vehicles?.name || '—'} — ${b.profiles?.full_name || '—'}</div>
          <div class="active-booking-item__sub">Started ${elapsed} ago • ${formatCurrency(b.total_cost)}</div>
        </div>
        <span class="badge badge--success badge--dot">Active</span>
      </div>
    `;
  }).join('');
}

// ── Revenue ───────────────────────────────────────────────────
async function loadRevenue() {
  const { data } = await _supabase
    .from('bookings')
    .select('total_cost, created_at, status')
    .eq('status', 'completed');

  if (!data) return;

  const now   = Date.now();
  const d7    = data.filter(b => now - new Date(b.created_at).getTime() < 7  * 86400000);
  const d30   = data.filter(b => now - new Date(b.created_at).getTime() < 30 * 86400000);
  const total = data;

  const sum = arr => arr.reduce((s, b) => s + (b.total_cost || 0), 0);

  document.getElementById('revenue-stats').innerHTML = `
    <div class="stat-card">
      <div class="stat-card__label">Last 7 Days</div>
      <div class="stat-card__value">${formatCurrency(sum(d7))}</div>
      <div class="stat-card__sub">${d7.length} rides</div>
    </div>
    <div class="stat-card">
      <div class="stat-card__label">Last 30 Days</div>
      <div class="stat-card__value">${formatCurrency(sum(d30))}</div>
      <div class="stat-card__sub">${d30.length} rides</div>
    </div>
    <div class="stat-card">
      <div class="stat-card__label">All Time</div>
      <div class="stat-card__value">${formatCurrency(sum(total))}</div>
      <div class="stat-card__sub">${total.length} rides</div>
    </div>
  `;
}

// ── Realtime SOS listener ─────────────────────────────────────
function subscribeRealtime() {
  _supabase.channel('sos-alerts')
    .on('postgres_changes', {
      event: 'INSERT', schema: 'public', table: 'trip_locations',
      filter: 'is_sos=eq.true'
    }, () => {
      showToast('🆘 New SOS Alert received!', 'error');
      loadSOS();
    })
    .subscribe();
}

// ── Helpers ───────────────────────────────────────────────────
function msToHrMin(ms) {
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}
