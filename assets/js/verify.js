// ============================================================
//  verify.js — Document Upload Portal
// ============================================================

let currentUser = null;
const selectedFiles = { license: null, aadhar: null };

(async () => {
  currentUser = await requireAuth('index.html');
  await loadVerificationStatus();
})();

// ── Load Current Status ──────────────────────────────────────
async function loadVerificationStatus() {
  const profile = await getProfile(currentUser.id);
  if (!profile) return;

  const s = profile.verification_status;
  const cfg = {
    verified: { icon:'✅', title:'Account Verified!', sub:'Your identity has been confirmed. You can book any vehicle.', badge:'badge--success', badgeText:'Verified' },
    pending:  { icon:'⏳', title:'Pending Review',    sub:'Your documents have been submitted and are under review.', badge:'badge--warning', badgeText:'Pending' },
    rejected: { icon:'❌', title:'Verification Failed', sub:'Your documents were rejected. Please re-upload clear copies.', badge:'badge--danger', badgeText:'Rejected' }
  }[s] || { icon:'📋', title:'Not Submitted', sub:'Upload your documents to begin verification.', badge:'badge--info', badgeText:'Not Started' };

  document.getElementById('status-icon').textContent  = cfg.icon;
  document.getElementById('status-title').textContent = cfg.title;
  document.getElementById('status-sub').textContent   = cfg.sub;
  const badgeEl = document.getElementById('status-badge');
  badgeEl.className = `badge ${cfg.badge}`;
  badgeEl.textContent = cfg.badgeText;

  // Load existing documents
  const { data: docs } = await _supabase
    .from('documents')
    .select('*')
    .eq('user_id', currentUser.id);

  let licUploaded = false, aadUploaded = false;
  (docs || []).forEach(doc => {
    if (doc.type === 'driving_license') { markUploaded('license', doc.file_url); licUploaded = true; }
    if (doc.type === 'aadhar_card')     { markUploaded('aadhar',  doc.file_url); aadUploaded = true; }
  });

  // Update steps
  updateSteps(licUploaded, aadUploaded, s);
}

function updateSteps(lic, aad, status) {
  const steps = [
    document.getElementById('step-1'),
    document.getElementById('step-2'),
    document.getElementById('step-3'),
    document.getElementById('step-4')
  ];

  if (lic)                        steps[0].classList.add('done');
  if (aad)                        steps[1].classList.add('done');
  if (lic && aad)                 steps[2].classList.add(status === 'pending' ? 'active' : 'done');
  if (status === 'verified')      steps[3].classList.add('done');
  if (!lic)                       steps[0].classList.add('active');
  else if (!aad)                  steps[1].classList.add('active');
}

function markUploaded(type, url) {
  const card   = document.getElementById(`upload-card-${type}`);
  const status = document.getElementById(`${type}-status`);
  const btn    = document.getElementById(`btn-upload-${type}`);
  card.classList.add('uploaded');
  status.className = 'upload-file-status success';
  status.textContent = '✓ Document already uploaded';
  btn.style.display = 'none';

  // Show preview if image
  if (url && !url.endsWith('.pdf')) {
    const preview = document.getElementById(`preview-${type}`);
    preview.innerHTML = `<img src="${url}" style="width:100%;max-height:120px;object-fit:cover;border-radius:8px;margin-top:0.5rem" />`;
    preview.style.display = 'block';
  }
}

// ── File Selection ───────────────────────────────────────────
function handleFile(input, type) {
  const file = input.files[0];
  if (!file) return;
  processFile(file, type);
}

function processFile(file, type) {
  if (file.size > 5 * 1024 * 1024) {
    showToast('File too large. Max 5MB allowed.', 'error'); return;
  }
  selectedFiles[type] = file;

  const status = document.getElementById(`${type}-status`);
  status.className = 'upload-file-status';
  status.textContent = `📎 ${file.name} (${(file.size/1024).toFixed(1)} KB)`;

  // Show image preview
  if (file.type.startsWith('image/')) {
    const reader = new FileReader();
    reader.onload = (e) => {
      const preview = document.getElementById(`preview-${type}`);
      preview.innerHTML = `<img src="${e.target.result}" style="width:100%;max-height:120px;object-fit:cover;border-radius:8px" />`;
      preview.style.display = 'block';
    };
    reader.readAsDataURL(file);
  }

  document.getElementById(`btn-upload-${type}`).style.display = 'flex';
}

// ── Upload Document ───────────────────────────────────────────
async function uploadDocument(type) {
  const file = selectedFiles[type];
  if (!file) { showToast('Please select a file first.', 'error'); return; }

  const btn = document.getElementById(`btn-upload-${type}`);
  btn.classList.add('btn--loading');
  btn.disabled = true;

  const ext = file.name.split('.').pop();
  const path = `${currentUser.id}/${type}_${Date.now()}.${ext}`;

  // Upload to Supabase Storage (Attempt 1: JS SDK)
  let publicUrl = null;
  const { data: uploadData, error: uploadErr } = await _supabase.storage
    .from('kyc-documents')
    .upload(path, file, { upsert: true });

  if (uploadErr) {
    console.warn("JS SDK upload failed. Trying PHP fallback...", uploadErr.message);
    
    // Attempt 2: PHP Fallback (bypasses RLS utilizing Service Key)
    const formData = new FormData();
    formData.append('user_id', currentUser.id);
    formData.append('doc_type', type === 'license' ? 'driving_license' : 'aadhar_card');
    formData.append('file', file);
    
    try {
      const resp = await fetch('php/upload-docs.php', { method: 'POST', body: formData });
      const phpData = await resp.json();
      
      if (!resp.ok) throw new Error(phpData.error || 'PHP Fallback upload failed.');
      
      publicUrl = phpData.file_url;
      showToast(`${type === 'license' ? 'Driving License' : 'Aadhar Card'} uploaded successfully!`, 'success');
      btn.classList.remove('btn--loading');
      markUploaded(type, publicUrl);
      return; // Stop here; PHP script implicitly handled database insertion.
      
    } catch(err) {
      showToast('Upload failed: ' + err.message, 'error');
      btn.classList.remove('btn--loading');
      btn.disabled = false;
      return;
    }
  } else {
    // If JS SDK succeeds
    const { data } = _supabase.storage.from('kyc-documents').getPublicUrl(path);
    publicUrl = data.publicUrl;
  }

  // Upsert document record (Only triggers if JS SDK succeeded)
  const docType = type === 'license' ? 'driving_license' : 'aadhar_card';
  await _supabase.from('documents').upsert({
    user_id: currentUser.id,
    type: docType,
    file_url: publicUrl,
    uploaded_at: new Date().toISOString()
  }, { onConflict: 'user_id,type' });

  showToast(`${type === 'license' ? 'Driving License' : 'Aadhar Card'} uploaded successfully!`, 'success');
  btn.classList.remove('btn--loading');
  markUploaded(type, publicUrl);
}

// ── Drag & Drop ───────────────────────────────────────────────
function onDragOver(e) {
  e.preventDefault();
  e.currentTarget.classList.add('drag-over');
}
function onDragLeave(e) {
  e.currentTarget.classList.remove('drag-over');
}
function onDrop(e, type) {
  e.preventDefault();
  e.currentTarget.classList.remove('drag-over');
  const file = e.dataTransfer.files[0];
  if (file) processFile(file, type);
}
