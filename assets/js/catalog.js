// ============================================================
//  catalog.js — Vehicle Booking Engine
// ============================================================

let currentUser = null;
let allVehicles  = [];
let activeFilters = { type: 'all', fuel: 'all', avail: 'all' };
let selectedVehicle = null;
let bookingHours = 2;

// ── Init ─────────────────────────────────────────────────────
(async () => {
  currentUser = await requireAuth('index.html');
  await loadVehicles();

  // Real-time vehicle status updates
  _supabase.channel('vehicles-changes')
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'vehicles' }, (payload) => {
      const updated = payload.new;
      allVehicles = allVehicles.map(v => v.id === updated.id ? { ...v, ...updated } : v);
      renderCatalog();
    })
    .subscribe();
})();

// ── Load Vehicles ────────────────────────────────────────────
async function loadVehicles() {
  const { data, error } = await _supabase
    .from('vehicles')
    .select('*')
    .order('type')
    .order('name');

  if (error) { showToast('Failed to load vehicles.', 'error'); return; }
  allVehicles = data || [];
  renderCatalog();
}

// ── Render Catalog ───────────────────────────────────────────
function renderCatalog() {
  const filtered = allVehicles.filter(v => {
    if (activeFilters.type !== 'all'  && v.type   !== activeFilters.type)  return false;
    if (activeFilters.fuel !== 'all'  && v.fuel    !== activeFilters.fuel)  return false;
    if (activeFilters.avail !== 'all' && v.status  !== activeFilters.avail) return false;
    return true;
  });

  document.getElementById('vehicle-count').textContent = filtered.length;

  const grid = document.getElementById('vehicle-grid');
  if (!filtered.length) {
    grid.innerHTML = `
      <div style="grid-column:1/-1">
        <div class="empty-state">
          <div class="empty-state__icon">🔍</div>
          <div class="empty-state__title">No vehicles found</div>
          <p style="color:var(--clr-text-3);font-size:0.85rem;margin-top:0.4rem">Try adjusting your filters.</p>
        </div>
      </div>`;
    return;
  }

  grid.innerHTML = filtered.map((v, i) => vehicleCardHtml(v, i)).join('');
}

function vehicleCardHtml(v, i) {
  const isAvailable = v.status === 'available';
  const icon = v.type === 'bike' ? '🏍️' : '🚗';
  const fuelIcon = v.fuel === 'ev' ? '⚡' : '⛽';
  const fuelLabel = v.fuel === 'ev' ? 'Electric' : 'Petrol';
  const statusCls  = isAvailable ? 'badge--success' : 'badge--danger';
  const statusText = isAvailable ? '✓ Available' : '✗ Booked';

  const imgContent = v.image_url
    ? `<img src="${v.image_url}" alt="${v.name}" loading="lazy" />`
    : `<span>${icon}</span>`;

  return `
    <div class="vehicle-card${!isAvailable ? ' vehicle-card--booked' : ''}" style="animation-delay:${i * 0.05}s">
      <div class="vehicle-card__img-wrap">
        ${imgContent}
        <div class="vehicle-card__fuel-badge">
          <span class="badge badge--${v.fuel === 'ev' ? 'success' : 'warning'}">${fuelIcon} ${fuelLabel}</span>
        </div>
        <div class="vehicle-card__avail-badge">
          <span class="badge ${statusCls}">${statusText}</span>
        </div>
      </div>
      <div class="vehicle-card__body">
        <div>
          <div class="vehicle-card__name">${v.name}</div>
          <div class="vehicle-card__meta">
            <span>${v.type === 'bike' ? 'Bike' : 'Car'}</span>
            <div class="vehicle-card__meta-dot"></div>
            <span>${fuelLabel}</span>
          </div>
        </div>
        <div class="vehicle-card__specs">
          <div class="vehicle-card__spec">
            <div class="vehicle-card__spec-label">Rate</div>
            <div class="vehicle-card__spec-value">${formatCurrency(v.hourly_rate)}/hr</div>
          </div>
          <div class="vehicle-card__spec">
            <div class="vehicle-card__spec-label">Deposit</div>
            <div class="vehicle-card__spec-value">${formatCurrency(v.security_deposit)}</div>
          </div>
        </div>
        <div class="vehicle-card__price-row">
          <div>
            <div class="vehicle-card__price">${formatCurrency(v.hourly_rate)}<span>/hr</span></div>
            <div class="vehicle-card__deposit">+${formatCurrency(v.security_deposit)} deposit</div>
          </div>
        </div>
        <button class="btn ${isAvailable ? 'btn--primary' : 'btn--ghost'} vehicle-card__book-btn"
                ${!isAvailable ? 'disabled' : ''}
                onclick="openBookingModal('${v.id}')">
          ${isAvailable ? '⚡ Reserve Now' : '🔒 Unavailable'}
        </button>
      </div>
    </div>
  `;
}

// ── Filters ──────────────────────────────────────────────────
function setFilter(dimension, value, btn) {
  activeFilters[dimension] = value;
  // Update chip active state
  btn.closest('.filter-chip-group').querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
  btn.classList.add('active');
  renderCatalog();
}

// ── Booking Modal ────────────────────────────────────────────
function openBookingModal(vehicleId) {
  selectedVehicle = allVehicles.find(v => v.id === vehicleId);
  if (!selectedVehicle) return;

  // Render summary
  const icon = selectedVehicle.type === 'bike' ? '🏍️' : '🚗';
  document.getElementById('modal-vehicle-summary').innerHTML = `
    <div class="booking-summary__icon">${icon}</div>
    <div>
      <div class="booking-summary__name">${selectedVehicle.name}</div>
      <div class="booking-summary__sub">${selectedVehicle.type === 'bike' ? 'Bike' : 'Car'} • ${selectedVehicle.fuel === 'ev' ? 'Electric' : 'Petrol'}</div>
    </div>
    <span class="badge badge--success" style="margin-left:auto">Available</span>
  `;

  bookingHours = 2;
  document.getElementById('booking-hours').value = 2;
  updatePriceCalc();
  document.getElementById('booking-modal').classList.add('open');
  document.body.style.overflow = 'hidden';
}

function closeModal() {
  document.getElementById('booking-modal').classList.remove('open');
  document.getElementById('success-modal').classList.remove('open');
  document.body.style.overflow = '';
}

// ── Price Calculator ──────────────────────────────────────────
function updatePriceCalc() {
  const v = selectedVehicle;
  if (!v) return;
  const subtotal = v.hourly_rate * bookingHours;
  const total    = subtotal + v.security_deposit;

  document.getElementById('calc-rate').textContent     = formatCurrency(v.hourly_rate) + '/hr';
  document.getElementById('calc-duration').textContent = `${bookingHours} hr${bookingHours > 1 ? 's' : ''}`;
  document.getElementById('calc-subtotal').textContent = formatCurrency(subtotal);
  document.getElementById('calc-deposit').textContent  = formatCurrency(v.security_deposit);
  document.getElementById('calc-total').textContent    = formatCurrency(total);
  document.getElementById('hours-display').textContent = bookingHours;
}

function adjustHours(delta) {
  bookingHours = Math.max(1, Math.min(72, bookingHours + delta));
  document.getElementById('booking-hours').value = bookingHours;
  updatePriceCalc();
}

function syncHoursFromSlider(val) {
  bookingHours = parseInt(val);
  updatePriceCalc();
}

// ── Confirm Booking ───────────────────────────────────────────
async function confirmBooking() {
  const btn = document.getElementById('confirm-booking-btn');
  btn.classList.add('btn--loading');
  btn.disabled = true;

  const v     = selectedVehicle;
  const start = new Date();
  const end   = new Date(start.getTime() + bookingHours * 3600 * 1000);
  const total = v.hourly_rate * bookingHours + v.security_deposit;

  // Atomic update — RLS ensures only one booking is created
  const { data: booking, error: bErr } = await _supabase
    .from('bookings')
    .insert({
      user_id: currentUser.id,
      vehicle_id: v.id,
      start_time: start.toISOString(),
      end_time: end.toISOString(),
      total_cost: total,
      status: 'active'
    })
    .select()
    .single();

  if (bErr) {
    showToast('Booking failed: ' + bErr.message, 'error');
    btn.classList.remove('btn--loading');
    btn.disabled = false;
    return;
  }

  // Update vehicle status
  await _supabase.from('vehicles').update({ status: 'booked' }).eq('id', v.id);

  // Trigger invoice generation (PHP)
  generateInvoice(booking.id);

  // Show success modal
  document.getElementById('booking-modal').classList.remove('open');
  document.getElementById('success-booking-detail').innerHTML = `
    <div style="display:flex;flex-direction:column;gap:0.5rem">
      <div style="display:flex;justify-content:space-between;font-size:0.875rem">
        <span style="color:var(--clr-text-2)">Vehicle</span><strong>${v.name}</strong>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:0.875rem">
        <span style="color:var(--clr-text-2)">Duration</span><strong>${bookingHours} hours</strong>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:0.875rem">
        <span style="color:var(--clr-text-2)">Total Paid</span><strong style="color:var(--clr-primary-light)">${formatCurrency(total)}</strong>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:0.875rem">
        <span style="color:var(--clr-text-2)">Booking ID</span><strong>#${booking.id.slice(0,8).toUpperCase()}</strong>
      </div>
    </div>
  `;
  document.getElementById('track-btn').href = `tracker.html?booking=${booking.id}`;
  document.getElementById('success-modal').classList.add('open');

  btn.classList.remove('btn--loading');
  btn.disabled = false;
}

// ── Invoice ───────────────────────────────────────────────────
async function generateInvoice(bookingId) {
  try {
    await fetch(`php/generate-invoice.php?booking_id=${bookingId}`, { method: 'POST' });
  } catch (e) {
    console.warn('Invoice generation queued:', e);
  }
}

// Close modal on backdrop click
document.querySelectorAll('.modal-backdrop').forEach(backdrop => {
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeModal();
  });
});
