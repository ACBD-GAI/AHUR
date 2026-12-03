/* Shared Supabase and Apps Script connector for all AHUR portals. */
(() => {
  'use strict';
  const cfg = window.AHUR_CONFIG || {};
  const configured = Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey);
  let client = null;
  let bootError = '';
  if (!configured) {
    bootError = 'Supabase configuration is missing. Check that ahr-config.js is present in the repository root.';
  } else if (!window.supabase?.createClient) {
    bootError = 'The Supabase JavaScript library did not load from either jsDelivr or unpkg. Check the network/CDN access.';
    console.error(bootError);
  } else {
    try {
      client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
    } catch (error) {
      bootError = 'Supabase client creation failed: ' + (error?.message || String(error));
      console.error(bootError, error);
    }
  }
  const errText = e => e?.message || String(e || 'Unknown error');
  // Staff access is determined by separate membership tables.
  // Customers have neither an admins row nor a technician_profiles row.
  async function getRoles(userId) {
    if (!client || !userId) return [];
    const [adminResult, technicianResult] = await Promise.all([
      client.from('admins').select('user_id').eq('user_id', userId).eq('is_active', true).maybeSingle(),
      client.from('technician_profiles').select('user_id').eq('user_id', userId).maybeSingle()
    ]);
    if (adminResult.error) throw adminResult.error;
    if (technicianResult.error) throw technicianResult.error;
    const roles = [];
    if (adminResult.data) roles.push('admin');
    if (technicianResult.data) roles.push('technician');
    return roles;
  }
  async function getProfile(userId) {
    if (!client || !userId) return null;
    const [p, priv, tech] = await Promise.all([
      client.from('profiles').select('id,full_name,contact_no,account_status').eq('id', userId).maybeSingle(),
      client.from('profile_private').select('email,birth_date').eq('user_id', userId).maybeSingle(),
      client.from('technician_profiles').select('specialty,is_available,staff_code').eq('user_id', userId).maybeSingle()
    ]);
    if (p.error) throw p.error;
    if (priv.error) throw priv.error;
    // Technician profile can be absent for customers; the table may not be created until schema v2 is run.
    if (tech.error && !/technician_profiles/i.test(tech.error.message || '')) throw tech.error;
    return { ...(p.data || {}), ...(priv.data || {}), technician: tech.data || null };
  }
  async function post(action, payload = {}) {
    let accessToken = '';
    if (client) {
      const { data } = await client.auth.getSession();
      accessToken = data?.session?.access_token || '';
    }
    const response = await fetch(cfg.appsScriptProxyUrl || '/api/ahur', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ action, ...payload, accessToken })
    });
    let result;
    try { result = await response.json(); } catch (_) { throw new Error('Apps Script returned an unreadable response. Check that the web app is deployed for access.'); }
    if (!response.ok || !result?.ok) throw new Error(result?.message || 'Apps Script request failed.');
    return result;
  }
  const statusToLabel = status => ({
    submitted:'New', under_review:'Under Review', awaiting_customer_info:'Awaiting Customer Info',
    quoted:'Quoted', awaiting_customer_approval:'Awaiting Approval', approved:'Approved',
    scheduled:'Scheduled', assigned:'Assigned', accepted:'Accepted', en_route:'En Route',
    arrived:'Arrived', in_progress:'In Progress', waiting_for_parts:'Waiting for Parts',
    awaiting_customer_confirmation:'Awaiting Confirmation', completed:'Completed',
    cancelled:'Cancelled', rejected:'Rejected', disputed:'Disputed'
  }[String(status || '').toLowerCase()] || String(status || 'New'));
  const labelToStatus = label => ({
    'New':'submitted','Submitted':'submitted','Under Review':'under_review',
    'Awaiting Customer Info':'awaiting_customer_info','Quoted':'quoted',
    'Awaiting Approval':'awaiting_customer_approval','Approved':'approved',
    'Scheduled':'scheduled','Assigned':'assigned','Accepted':'accepted','En Route':'en_route',
    'Arrived':'arrived','In Progress':'in_progress','Waiting for Parts':'waiting_for_parts',
    'Awaiting Confirmation':'awaiting_customer_confirmation','Completed':'completed',
    'Cancelled':'cancelled','Rejected':'rejected','Disputed':'disputed'
  }[String(label || '')] || String(label || '').toLowerCase().replace(/\s+/g,'_'));
  const requestNo = row => `AR-${new Date(row.created_at || Date.now()).getFullYear()}-${String(row.request_no || '').padStart(4,'0')}`;
  async function uploadRequestFile(requestId, file, kind = 'other') {
    if (!client) throw new Error('Supabase is not configured.');
    const { data: { user } } = await client.auth.getUser();
    if (!user) throw new Error('Please sign in again.');
    if (!file || !['image/jpeg','image/png','image/webp'].includes(file.type)) throw new Error('Use a JPG, PNG, or WebP image.');
    if (file.size > 10 * 1024 * 1024) throw new Error('Each image must be 10 MB or smaller.');
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `${requestId}/${user.id}/${Date.now()}_${safeName}`;
    const { error: upErr } = await client.storage.from('service-request-files').upload(path, file, { upsert:false, contentType:file.type });
    if (upErr) throw upErr;
    const { error: metaErr } = await client.from('request_attachments').insert({
      request_id: requestId, uploaded_by:user.id, storage_bucket:'service-request-files',
      storage_path:path, original_file_name:file.name, content_type:file.type,
      file_size_bytes:file.size, attachment_kind:kind
    });
    if (metaErr) {
      await client.storage.from('service-request-files').remove([path]);
      throw metaErr;
    }
    return path;
  }
  async function signedFileUrl(path, expiresIn = 300) {
    const { data, error } = await client.storage.from('service-request-files').createSignedUrl(path, expiresIn);
    if (error) throw error;
    return data.signedUrl;
  }
  function formatPhilippineDate(date, time) {
    const slot = { morning:'08:00:00', afternoon:'13:00:00', evening:'17:00:00', anytime:'08:00:00' }[time] || '08:00:00';
    return new Date(`${date}T${slot}+08:00`).toISOString();
  }
  function showPasswordSetup() {
    if (document.getElementById('ahurPasswordSetup')) return;
    const overlay = document.createElement('div');
    overlay.id = 'ahurPasswordSetup';
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(10,25,23,.65);z-index:99999;display:grid;place-items:center;padding:18px;font-family:Arial,sans-serif';
    overlay.innerHTML = '<form style="width:min(100%,420px);background:#fff;border-radius:16px;padding:24px;color:#18322e;box-shadow:0 20px 60px rgba(0,0,0,.25)"><h2 style="margin:0 0 8px">Set your password</h2><p style="font-size:13px;color:#63736d;line-height:1.5">Choose a new password to activate your Arman&#39;s Home Utility Repair staff account.</p><label style="display:block;font-size:12px;font-weight:bold;margin:14px 0 6px">New password</label><input id="ahurNewPassword" type="password" minlength="8" autocomplete="new-password" required style="width:100%;box-sizing:border-box;padding:12px;border:1px solid #ccd8d0;border-radius:9px"><label style="display:block;font-size:12px;font-weight:bold;margin:14px 0 6px">Confirm password</label><input id="ahurConfirmPassword" type="password" minlength="8" autocomplete="new-password" required style="width:100%;box-sizing:border-box;padding:12px;border:1px solid #ccd8d0;border-radius:9px"><div id="ahurPasswordError" style="min-height:18px;color:#b84a43;font-size:12px;margin-top:8px"></div><button type="submit" style="width:100%;margin-top:12px;padding:13px;border:0;border-radius:9px;background:#1e7565;color:white;font-weight:bold">Save password</button></form>';
    document.body.appendChild(overlay);
    overlay.querySelector('form').addEventListener('submit', async e => {
      e.preventDefault();
      const a = overlay.querySelector('#ahurNewPassword').value;
      const b = overlay.querySelector('#ahurConfirmPassword').value;
      const error = overlay.querySelector('#ahurPasswordError');
      if (a.length < 8) { error.textContent = 'Use at least 8 characters.'; return; }
      if (a !== b) { error.textContent = 'The passwords do not match.'; return; }
      const button = overlay.querySelector('button'); button.disabled = true; button.textContent = 'Saving…';
      const { error: updateError } = await client.auth.updateUser({ password: a });
      if (updateError) { error.textContent = updateError.message; button.disabled = false; button.textContent = 'Save password'; return; }
      overlay.remove(); alert('Your password has been updated. You can now use your staff account.');
    });
  }
  if (client) client.auth.onAuthStateChange(event => { if (event === 'PASSWORD_RECOVERY') setTimeout(showPasswordSetup, 0); });
  window.AHUR = {
    config: cfg, client, isConfigured: configured && !!client, bootError, getRoles, getProfile, post,
    statusToLabel, labelToStatus, requestNo, uploadRequestFile, signedFileUrl,
    formatPhilippineDate, errorText: errText
  };
})();
