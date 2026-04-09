// ============================================================
//  VEHICLEBOOK — Supabase Client Configuration
//  Replace SUPABASE_URL and SUPABASE_ANON_KEY with your own
// ============================================================

const SUPABASE_URL = 'https://sjvvgimtvdpcnmiggmtn.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNqdnZnaW10dmRwY25taWdnbXRuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUyMTUwODQsImV4cCI6MjA5MDc5MTA4NH0.XfAHfdMCjv2dHRC6y6CwDtt0S8bf3Nbi9AWB4YxfpKc';

// Import Supabase from CDN (loaded via <script> tag in HTML)
const { createClient } = supabase;
const _supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ── Auth Helpers ─────────────────────────────────────────────
async function getSession() {
  const { data: { session } } = await _supabase.auth.getSession();
  return session;
}

async function getCurrentUser() {
  const session = await getSession();
  return session?.user ?? null;
}

async function requireAuth(redirectTo = '/index.html') {
  const user = await getCurrentUser();
  if (!user) window.location.href = redirectTo;
  return user;
}

async function requireAdmin(redirectTo = '/index.html') {
  const user = await requireAuth(redirectTo);
  const { data: profile } = await _supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();
  if (profile?.role !== 'admin') window.location.href = redirectTo;
  return user;
}

async function signOut() {
  await _supabase.auth.signOut();
  window.location.href = '/index.html';
}

// ── Profile Helpers ──────────────────────────────────────────
async function getProfile(userId) {
  const { data, error } = await _supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single();
  if (error) console.error('Profile fetch error:', error);
  return data;
}

// ── Toast Notification ───────────────────────────────────────
function showToast(message, type = 'info') {
  const existing = document.querySelector('.vb-toast');
  if (existing) existing.remove();

  const toast = document.createElement('div');
  toast.className = `vb-toast vb-toast--${type}`;
  toast.innerHTML = `
    <span class="vb-toast__icon">${type === 'success' ? '✓' : type === 'error' ? '✗' : 'ℹ'}</span>
    <span>${message}</span>
  `;
  document.body.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('vb-toast--show'));
  setTimeout(() => {
    toast.classList.remove('vb-toast--show');
    setTimeout(() => toast.remove(), 400);
  }, 3500);
}

// ── Format Helpers ───────────────────────────────────────────
function formatCurrency(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency', currency: 'INR', maximumFractionDigits: 0
  }).format(amount);
}

function formatDate(dateStr) {
  return new Date(dateStr).toLocaleDateString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
  });
}
