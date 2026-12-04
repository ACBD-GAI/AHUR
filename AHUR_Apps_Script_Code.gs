/**
 * Arman's Home Utility Repair — Apps Script OTP + staff provisioning backend.
 * Deploy as Web App: Execute as Me; access: Anyone.
 * Script Properties required:
 *   SUPABASE_URL            https://YOUR_PROJECT.supabase.co
 *   SUPABASE_SERVICE_ROLE_KEY  legacy JWT-format service_role key (secret; NEVER put this in HTML)
 *   OTP_HMAC_SECRET         long random secret, at least 32 characters
 *   APP_NAME                Arman's Home Utility Repair (optional)
 */
const PROP = PropertiesService.getScriptProperties();
const OTP_TTL_MINUTES = 10;
const OTP_RESEND_SECONDS = 60;
const OTP_MAX_ATTEMPTS = 6;

// Public health check for deployment verification. This does not expose secrets.
// Open the /exec URL in a browser; a healthy deployment returns JSON.
function doGet() {
  const hasSupabaseUrl = !!PROP.getProperty('SUPABASE_URL');
  const hasServiceKey = !!PROP.getProperty('SUPABASE_SERVICE_ROLE_KEY');
  const hasOtpSecret = !!PROP.getProperty('OTP_HMAC_SECRET');
  const configured = hasSupabaseUrl && hasServiceKey && hasOtpSecret;
  return json_({
    ok: configured,
    service: "Arman's Home Utility Repair OTP Backend",
    status: configured ? 'ready' : 'configuration_incomplete',
    configured: {
      supabaseUrl: hasSupabaseUrl,
      supabaseServiceRoleKey: hasServiceKey,
      otpHmacSecret: hasOtpSecret
    },
    instruction: 'Use POST through /api/ahur for OTP actions.'
  });
}

function doPost(e) {
  try {
    const body = JSON.parse(e && e.postData && e.postData.contents || '{}');
    const action = String(body.action || '');
    let result;
    if (action === 'sendOtp') result = sendOtp_(body);
    else if (action === 'verifyOtp') result = verifyOtp_(body);
    else if (action === 'createCustomer') result = createCustomer_(body);
    else if (action === 'createStaff') result = createStaff_(body);
    else throw new Error('Unsupported action.');
    return json_({ ok: true, ...result });
  } catch (err) {
    return json_({ ok: false, message: safeMessage_(err) });
  }
}

function sendOtp_(b) {
  const email = normalizeEmail_(b.email);
  if (!email) throw new Error('A valid email address is required.');
  const existing = supabase_('GET', '/rest/v1/email_otp_challenges?select=id,last_sent_at&email=eq.' + encodeURIComponent(email) + '&purpose=eq.registration&order=created_at.desc&limit=1');
  if (existing.length) {
    const last = new Date(existing[0].last_sent_at).getTime();
    if (Date.now() - last < OTP_RESEND_SECONDS * 1000) throw new Error('Please wait before requesting another verification code.');
  }
  const otpEntropy = parseInt(Utilities.getUuid().replace(/-/g, '').slice(0, 8), 16);
  const code = String((otpEntropy % 900000) + 100000);
  const secret = requiredProp_('OTP_HMAC_SECRET');
  const hash = hmacHex_(email + '|' + code, secret);
  const now = new Date();
  const expires = new Date(now.getTime() + OTP_TTL_MINUTES * 60000);
  supabase_('POST', '/rest/v1/email_otp_challenges', [{
    email, purpose: 'registration', otp_hash: hash, expires_at: expires.toISOString(),
    attempt_count: 0, last_sent_at: now.toISOString(), verified_at: null,
    verification_token_hash: null, consumed_at: null, locked_until: null
  }], { Prefer: 'return=minimal' });
  const appName = PROP.getProperty('APP_NAME') || "Arman's Home Utility Repair";
  const name = String(b.name || 'Customer').slice(0, 100);
  MailApp.sendEmail({
    to: email,
    subject: appName + ' — email verification code',
    body: 'Hello ' + name + ',\n\nYour email verification code is: ' + code + '\n\nThis code expires in ' + OTP_TTL_MINUTES + ' minutes. Do not share it with anyone.\n\nIf you did not request this, you can ignore this email.\n\n' + appName,
    htmlBody: '<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#18322e"><h2>' + html_(appName) + '</h2><p>Hello ' + html_(name) + ',</p><p>Your email verification code is:</p><div style="font-size:30px;font-weight:700;letter-spacing:8px;padding:18px;background:#eef4ef;border-radius:12px;text-align:center">' + code + '</div><p>This code expires in ' + OTP_TTL_MINUTES + ' minutes. Do not share it with anyone.</p><p>If you did not request this, ignore this email.</p></div>'
  });
  return { message: 'Verification code sent.' };
}

function verifyOtp_(b) {
  const email = normalizeEmail_(b.email);
  const code = String(b.otp || '').trim();
  if (!email || !/^\d{6}$/.test(code)) throw new Error('Enter the 6-digit code sent to your email.');
  const rows = supabase_('GET', '/rest/v1/email_otp_challenges?select=id,otp_hash,expires_at,attempt_count,locked_until,verified_at,consumed_at&email=eq.' + encodeURIComponent(email) + '&purpose=eq.registration&order=created_at.desc&limit=1');
  if (!rows.length) throw new Error('No active verification code was found. Request a new code.');
  const row = rows[0];
  if (row.consumed_at) throw new Error('This verification code has already been used.');
  if (row.verified_at) throw new Error('This verification code has already been verified. Continue registration or request a new code.');
  if (row.locked_until && new Date(row.locked_until).getTime() > Date.now()) throw new Error('Too many incorrect attempts. Request a new code later.');
  if (new Date(row.expires_at).getTime() < Date.now()) throw new Error('This verification code has expired. Request a new one.');
  const expected = hmacHex_(email + '|' + code, requiredProp_('OTP_HMAC_SECRET'));
  if (!constantTimeEqual_(expected, row.otp_hash)) {
    const count = Number(row.attempt_count || 0) + 1;
    const patch = { attempt_count: count };
    if (count >= OTP_MAX_ATTEMPTS) patch.locked_until = new Date(Date.now() + 15 * 60000).toISOString();
    supabase_('PATCH', '/rest/v1/email_otp_challenges?id=eq.' + encodeURIComponent(row.id), patch, { Prefer: 'return=minimal' });
    throw new Error(count >= OTP_MAX_ATTEMPTS ? 'Too many incorrect attempts. Request a new code in 15 minutes.' : 'Incorrect verification code. Please try again.');
  }
  const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  const tokenHash = hmacHex_(token, requiredProp_('OTP_HMAC_SECRET'));
  supabase_('PATCH', '/rest/v1/email_otp_challenges?id=eq.' + encodeURIComponent(row.id), {
    verified_at: new Date().toISOString(), verification_token_hash: tokenHash
  }, { Prefer: 'return=minimal' });
  return { verificationToken: token, message: 'Email address verified.' };
}

function createCustomer_(b) {
  const email = normalizeEmail_(b.email);
  const password = String(b.password || '');
  const token = String(b.verificationToken || '');
  const fullName = String(b.fullName || '').trim();
  const contactNo = String(b.contactNo || '').trim();
  const birthDate = String(b.birthDate || '').trim();
  if (!email || password.length < 8 || !token || !fullName || !contactNo || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) throw new Error('Registration details are incomplete or invalid.');
  const tokenHash = hmacHex_(token, requiredProp_('OTP_HMAC_SECRET'));
  const rows = supabase_('GET', '/rest/v1/email_otp_challenges?select=id,email,verified_at,expires_at,verification_token_hash,consumed_at&email=eq.' + encodeURIComponent(email) + '&purpose=eq.registration&verification_token_hash=eq.' + encodeURIComponent(tokenHash) + '&order=created_at.desc&limit=1');
  if (!rows.length || rows[0].consumed_at || !rows[0].verified_at || new Date(rows[0].expires_at).getTime() < Date.now()) throw new Error('Email verification expired or was already used. Please verify your email again.');
  const user = supabase_('POST', '/auth/v1/admin/users', {
    email, password, email_confirm: true,
    user_metadata: { full_name: fullName, contact_no: contactNo, birth_date: birthDate }
  });
  supabase_('PATCH', '/rest/v1/email_otp_challenges?id=eq.' + encodeURIComponent(rows[0].id), { consumed_at: new Date().toISOString() }, { Prefer: 'return=minimal' });
  return { userId: user.id, message: 'Customer account created. Signing you in…' };
}

function createStaff_(b) {
  const admin = verifyStaffAccess_(b.accessToken, ['admin']);
  const email = normalizeEmail_(b.email);
  const fullName = String(b.fullName || '').trim();
  const contactNo = String(b.contactNo || '').trim();
  const role = String(b.role || '');
  const specialty = String(b.specialty || 'General repair').trim();
  if (!email || !fullName || !contactNo || role !== 'technician') throw new Error('Technician details are incomplete.');
  const temporaryPassword = Utilities.getUuid() + 'aA9!';
  const user = supabase_('POST', '/auth/v1/admin/users', {
    email, password: temporaryPassword, email_confirm: true,
    user_metadata: { full_name: fullName, contact_no: contactNo }
  });
  supabase_('POST', '/rest/v1/user_roles', [{ user_id: user.id, role: 'technician' }], { Prefer: 'resolution=ignore-duplicates,return=minimal' });
  const staffCode = 'TECH-' + String(user.id).replace(/-/g, '').slice(0, 8).toUpperCase();
  supabase_('POST', '/rest/v1/technician_profiles', [{ user_id: user.id, staff_code: staffCode, specialty, is_available: true }], { Prefer: 'resolution=merge-duplicates,return=minimal' });
  const portalUrl = String(b.portalUrl || PROP.getProperty('TECHNICIAN_PORTAL_URL') || '');
  const generated = supabase_('POST', '/auth/v1/admin/generate_link', {
    type: 'recovery', email, options: portalUrl ? { redirect_to: portalUrl } : {}
  });
  const link = generated.action_link || generated.properties && generated.properties.action_link;
  if (!link) throw new Error('Technician account was created, but the password-setup link could not be generated. Generate a recovery link from Supabase Auth and send it manually.');
  const appName = PROP.getProperty('APP_NAME') || "Arman's Home Utility Repair";
  MailApp.sendEmail({
    to: email, subject: appName + ' — technician account invitation',
    htmlBody: '<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px;color:#18322e"><h2>Welcome, ' + html_(fullName) + '</h2><p>Your technician account has been created by the administrator.</p><p>Use the button below to set your own password and access your assigned repair jobs.</p><p><a href="' + html_(link) + '" style="display:inline-block;background:#173b35;color:#fff;padding:13px 20px;text-decoration:none;border-radius:8px">Set up password</a></p><p>If the button does not work, copy this link into your browser:<br>' + html_(link) + '</p><p>Do not share this invitation link.</p></div>'
  });
  return { userId: user.id, staffCode, message: 'Technician account created and password-setup email sent.' };
}

function verifyStaffAccess_(accessToken, allowedRoles) {
  if (!accessToken) throw new Error('Admin session is missing. Please sign in again.');
  const user = supabase_('GET', '/auth/v1/user', null, { Authorization: 'Bearer ' + accessToken });
  const roles = supabase_('GET', '/rest/v1/user_roles?select=role&user_id=eq.' + encodeURIComponent(user.id));
  if (!roles.some(r => allowedRoles.indexOf(r.role) >= 0)) throw new Error('Only an authorized administrator can create staff accounts.');
  return user;
}

function supabase_(method, path, body, extraHeaders) {
  const url = requiredProp_('SUPABASE_URL').replace(/\/$/, '');
  const key = requiredProp_('SUPABASE_SERVICE_ROLE_KEY');
  const headers = Object.assign({ apikey: key, Authorization: 'Bearer ' + key }, extraHeaders || {});
  const options = { method: method.toLowerCase(), headers, muteHttpExceptions: true };
  if (body !== null && body !== undefined) { options.contentType = 'application/json'; options.payload = JSON.stringify(body); }
  const response = UrlFetchApp.fetch(url + path, options);
  const status = response.getResponseCode();
  const text = response.getContentText();
  let parsed = {};
  try { parsed = text ? JSON.parse(text) : {}; } catch (_) { parsed = { message: text }; }
  if (status < 200 || status >= 300) throw new Error(parsed.msg || parsed.message || parsed.error_description || 'Supabase server request failed (' + status + ').');
  return parsed;
}
function requiredProp_(name) { const value = PROP.getProperty(name); if (!value) throw new Error('Apps Script setup is missing Script Property: ' + name); return value; }
function normalizeEmail_(value) { const email = String(value || '').trim().toLowerCase(); return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : ''; }
function hmacHex_(value, secret) { return Utilities.computeHmacSha256Signature(value, secret).map(b => ('0' + ((b + 256) % 256).toString(16)).slice(-2)).join(''); }
function constantTimeEqual_(a, b) { if (a.length !== b.length) return false; let diff = 0; for (let i=0;i<a.length;i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i); return diff === 0; }
function html_(s) { return String(s || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function safeMessage_(err) { return String(err && err.message || err || 'Unexpected server error').slice(0, 500); }
function json_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }
