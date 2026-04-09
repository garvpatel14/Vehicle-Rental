// ============================================================
//  auth.js — Login, Register, Google OAuth
// ============================================================

// Check if already logged in → redirect
(async () => {
  const user = await getCurrentUser();
  if (user) window.location.href = 'dashboard.html';
})();

// ── Tab Switcher ─────────────────────────────────────────────
function switchTab(tab) {
  document.getElementById('form-login').style.display    = tab === 'login'    ? 'block' : 'none';
  document.getElementById('form-register').style.display = tab === 'register' ? 'block' : 'none';
  document.getElementById('tab-login').classList.toggle('active',    tab === 'login');
  document.getElementById('tab-register').classList.toggle('active', tab === 'register');
}

// ── Password Visibility Toggle ───────────────────────────────
function togglePwd(inputId, btn) {
  const input = document.getElementById(inputId);
  const isHidden = input.type === 'password';
  input.type = isHidden ? 'text' : 'password';
  btn.textContent = isHidden ? '🙈' : '👁️';
}

// ── Google OAuth ─────────────────────────────────────────────
async function signInWithGoogle() {
  const { error } = await _supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin + '/dashboard.html' }
  });
  if (error) showToast('Google sign-in failed: ' + error.message, 'error');
}

// ── Email Login ───────────────────────────────────────────────
async function handleLogin(e) {
  e.preventDefault();
  const btn   = document.getElementById('login-btn');
  const email = document.getElementById('login-email').value.trim();
  const pass  = document.getElementById('login-password').value;

  btn.classList.add('btn--loading');
  btn.disabled = true;

  const { data, error } = await _supabase.auth.signInWithPassword({ email, password: pass });

  if (error) {
    if (error.message.toLowerCase().includes('not confirmed')) {
      showToast('Error: Please check your email to confirm, or disable "Confirm Email" in your Supabase Auth settings!', 'error');
    } else {
      showToast(error.message, 'error');
    }
    btn.classList.remove('btn--loading');
    btn.disabled = false;
    return;
  }

  showToast('Welcome back! Redirecting…', 'success');
  setTimeout(() => {
    // Check if admin
    checkRoleAndRedirect(data.user);
  }, 800);
}

async function checkRoleAndRedirect(user) {
  const { data: profile } = await _supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();

  if (profile?.role === 'admin') {
    window.location.href = 'admin/dashboard.html';
  } else {
    window.location.href = 'dashboard.html';
  }
}

// ── Email Register ────────────────────────────────────────────
async function handleRegister(e) {
  e.preventDefault();
  const btn   = document.getElementById('register-btn');
  const name  = document.getElementById('reg-name').value.trim();
  const email = document.getElementById('reg-email').value.trim();
  const phone = document.getElementById('reg-phone').value.trim();
  const pass  = document.getElementById('reg-password').value;

  btn.classList.add('btn--loading');
  btn.disabled = true;

  // 1. Create User via Admin API (To bypass email rate limits)
  const formData = new FormData();
  formData.append('full_name', name);
  formData.append('email',     email);
  formData.append('phone',     phone);
  formData.append('password',  pass);

  try {
    const resp = await fetch('php/register-admin.php', { method: 'POST', body: formData });
    const text = await resp.text();
    console.log('Response status:', resp.status);
    console.log('Response text:', text);
    
    let resData;
    try {
      resData = JSON.parse(text);
    } catch {
      throw new Error('Server returned non-JSON: ' + text.substring(0, 200));
    }

    if (!resp.ok) {
      throw new Error(resData.error || 'Registration failed.');
    }

    showToast('Account created and auto-confirmed! Sign in now.', 'success');
  } catch (err) {
    console.error('Registration error:', err);
    showToast('Registration error: ' + err.message, 'error');
    btn.classList.remove('btn--loading');
    btn.disabled = false;
    return;
  }

  btn.classList.remove('btn--loading');
  btn.disabled = false;
  setTimeout(() => switchTab('login'), 2000);
}
