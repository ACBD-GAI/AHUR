/* AHUR shared client — single-owner / customer-only architecture. */
(() => {
  'use strict';
  const cfg = window.AHUR_CONFIG || {};
  const configured = Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey);
  let client = null;
  let bootError = '';
  if (!configured) bootError = 'Supabase browser configuration is missing. Check ahr-config.js.';
  else if (!window.supabase?.createClient) bootError = 'Supabase library did not load. Check your network or CDN access.';
  else {
    try {
      client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
    } catch (error) { bootError = 'Supabase client initialization failed: ' + (error?.message || String(error)); }
  }
  const errorText = e => e?.message || String(e || 'Unknown error');
  async function getRoles(userId) {
    if (!client || !userId) return [];
    const { data, error } = await client.from('admins').select('user_id,is_active').eq('user_id', userId).eq('is_active', true).maybeSingle();
    if (error) throw error;
    return data ? ['admin'] : [];
  }
  async function getProfile(userId) {
    if (!client || !userId) return null;
    const [p, priv] = await Promise.all([
      client.from('profiles').select('id,full_name,contact_no,account_status').eq('id', userId).maybeSingle(),
      client.from('profile_private').select('email,birth_date').eq('user_id', userId).maybeSingle()
    ]);
    if (p.error) throw p.error;
    if (priv.error) throw priv.error;
    return { ...(p.data || {}), ...(priv.data || {}) };
  }
  async function post(action, payload = {}) {
    if (!client) throw new Error(bootError || 'Supabase is unavailable.');
    const { data } = await client.auth.getSession();
    const response = await fetch(cfg.appsScriptProxyUrl || '/api/ahur', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin',
      body: JSON.stringify({ action, ...payload, accessToken: data?.session?.access_token || '' })
    });
    let result;
    try { result = await response.json(); }
    catch (_) { throw new Error('The email service returned an unreadable response.'); }
    if (!response.ok || !result?.ok) throw new Error(result?.message || 'Email service request failed.');
    return result;
  }
  const statusLabels = {
    submitted:'Submitted', under_review:'Under Review', awaiting_customer_info:'Awaiting Your Details',
    quoted:'Quotation Prepared', awaiting_customer_approval:'Awaiting Your Approval', approved:'Approved',
    scheduled:'Schedule To Be Confirmed', in_progress:'In Progress', completed:'Completed',
    cancelled:'Cancelled', rejected:'Declined', disputed:'Follow-up Requested'
  };
  const statusToLabel = s => statusLabels[String(s || '').toLowerCase()] || String(s || 'Submitted');
  const labelToStatus = label => Object.entries(statusLabels).find(([,v]) => v === label)?.[0] || String(label || '').toLowerCase().replace(/\s+/g,'_');
  const requestNo = row => `ARTECHMAN-${new Date(row.created_at || Date.now()).getFullYear()}-${String(row.request_no || '').padStart(5,'0')}`;
  async function uploadRequestFile(requestId, file, kind = 'issue_photo') {
    if (!client) throw new Error('Supabase is not configured.');
    const { data: { user } } = await client.auth.getUser();
    if (!user) throw new Error('Please sign in again.');
    if (!file || !['image/jpeg','image/png','image/webp'].includes(file.type)) throw new Error('Use a JPG, PNG, or WebP image.');
    if (file.size > 10 * 1024 * 1024) throw new Error('Each image must be 10 MB or smaller.');
    const safeName = String(file.name || 'image').replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `${requestId}/${user.id}/${Date.now()}_${safeName}`;
    const { error: upErr } = await client.storage.from('service-request-files').upload(path, file, { upsert:false, contentType:file.type });
    if (upErr) throw upErr;
    const { error: metaErr } = await client.from('request_attachments').insert({
      request_id:requestId, uploaded_by:user.id, storage_bucket:'service-request-files', storage_path:path,
      original_file_name:file.name, content_type:file.type, file_size_bytes:file.size, attachment_kind:kind
    });
    if (metaErr) { await client.storage.from('service-request-files').remove([path]); throw metaErr; }
    return path;
  }
  async function signedFileUrl(path, expiresIn = 300) {
    const { data, error } = await client.storage.from('service-request-files').createSignedUrl(path, expiresIn);
    if (error) throw error; return data.signedUrl;
  }
  function formatPhilippineDate(date, slot) {
    const time = ({ morning:'08:00:00', afternoon:'13:00:00', evening:'17:00:00', anytime:'08:00:00' })[slot] || '08:00:00';
    return new Date(`${date}T${time}+08:00`).toISOString();
  }
  window.AHUR = { config:cfg, client, isConfigured:configured && !!client, bootError, getRoles, getProfile, post,
    statusToLabel, labelToStatus, requestNo, uploadRequestFile, signedFileUrl, formatPhilippineDate, errorText };
})();