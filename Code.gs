/**
 * Arman's Home Utility Repair — single-owner customer OTP backend.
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
const AHUR_BACKEND_BUILD = 'ARTECHMAN-PASSWORD-OTP-2026-12-04-V1';

// Public health check for deployment verification. This does not expose secrets.
// Open the /exec URL in a browser; a healthy deployment returns JSON.
function doGet() {
  const hasSupabaseUrl = !!PROP.getProperty('SUPABASE_URL');
  const hasServiceKey = !!PROP.getProperty('SUPABASE_SERVICE_ROLE_KEY');
  const hasOtpSecret = !!PROP.getProperty('OTP_HMAC_SECRET');
  const configured = hasSupabaseUrl && hasServiceKey && hasOtpSecret;
  return json_({
    ok: configured,
    service: "ARTECHMAN Customer OTP Backend",
    build: AHUR_BACKEND_BUILD,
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
    else if (action === 'sendPasswordOtp') result = sendPasswordOtp_(body);
    else if (action === 'resetPasswordWithOtp') result = resetPasswordWithOtp_(body);
    else if (action === 'createStaff') throw new Error('Staff accounts are disabled. ARTECHMAN is managed by one owner; customers can create inquiry accounts only.');
    else throw new Error('Unsupported action.');
    return json_({ ok: true, backendBuild: AHUR_BACKEND_BUILD, ...result });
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

// Password recovery/change is verified only on this server. The service-role key
// remains in Script Properties; the browser sends only email, OTP and new password.
function sendPasswordOtp_(b) {
  const email = normalizeEmail_(b.email);
  const genericMessage = 'If an ARTECHMAN account uses that email address, a verification code has been sent.';
  if (!email) throw new Error('Enter a valid email address.');

  // Return the same response whether the address exists or not, to avoid account enumeration.
  const account = supabase_('GET', '/rest/v1/profile_private?select=user_id&email=eq.' + encodeURIComponent(email) + '&limit=1');
  if (!account.length) return { message: genericMessage };

  const previous = supabase_('GET', '/rest/v1/email_otp_challenges?select=id,last_sent_at&email=eq.' + encodeURIComponent(email) + '&purpose=eq.password_reset&order=created_at.desc&limit=1');
  if (previous.length) {
    const lastSent = new Date(previous[0].last_sent_at).getTime();
    if (Date.now() - lastSent < OTP_RESEND_SECONDS * 1000) return { message: genericMessage };
  }

  const entropy = parseInt(Utilities.getUuid().replace(/-/g, '').slice(0, 8), 16);
  const code = String((entropy % 900000) + 100000);
  const now = new Date();
  const expires = new Date(now.getTime() + OTP_TTL_MINUTES * 60000);
  const hash = hmacHex_(email + '|' + code, requiredProp_('OTP_HMAC_SECRET'));
  supabase_('POST', '/rest/v1/email_otp_challenges', [{
    email: email, purpose: 'password_reset', otp_hash: hash, expires_at: expires.toISOString(),
    attempt_count: 0, last_sent_at: now.toISOString(), verified_at: null,
    verification_token_hash: null, consumed_at: null, locked_until: null
  }], { Prefer: 'return=minimal' });

  const appName = 'ARTECHMAN';
  MailApp.sendEmail({
    to: email,
    subject: appName + ' — password recovery code',
    body: 'Your ARTECHMAN password recovery code is: ' + code + '\n\nThis code expires in ' + OTP_TTL_MINUTES + ' minutes and can be used only once. Do not share it with anyone. If you did not request a password change, you can ignore this email.',
    htmlBody: '<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#183331"><h2>ARTECHMAN</h2><p>Your password recovery / change code is:</p><div style="font-size:30px;font-weight:700;letter-spacing:8px;padding:18px;background:#eef4ef;border-radius:12px;text-align:center">' + code + '</div><p>This code expires in ' + OTP_TTL_MINUTES + ' minutes and can be used only once.</p><p>Do not share this code. If you did not request a password change, ignore this email.</p></div>'
  });
  return { message: genericMessage };
}

function resetPasswordWithOtp_(b) {
  const email = normalizeEmail_(b.email);
  const code = String(b.otp || '').trim();
  const newPassword = String(b.newPassword || '');
  if (!email || !/^\d{6}$/.test(code)) throw new Error('Enter the 6-digit code sent to your email.');
  if (newPassword.length < 8 || newPassword.length > 128) throw new Error('Your new password must contain 8 to 128 characters.');

  // Prevent two simultaneous requests from using the same one-time code.
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Password update is busy. Please try again.');
  try {
    const rows = supabase_('GET', '/rest/v1/email_otp_challenges?select=id,otp_hash,expires_at,attempt_count,locked_until,consumed_at&email=eq.' + encodeURIComponent(email) + '&purpose=eq.password_reset&order=created_at.desc&limit=1');
    if (!rows.length) throw new Error('The code is invalid or expired. Request a new code.');
    const row = rows[0];
    if (row.consumed_at) throw new Error('This code has already been used. Request a new code.');
    if (row.locked_until && new Date(row.locked_until).getTime() > Date.now()) throw new Error('Too many incorrect attempts. Request a new code later.');
    if (new Date(row.expires_at).getTime() < Date.now()) throw new Error('This code has expired. Request a new one.');

    const expected = hmacHex_(email + '|' + code, requiredProp_('OTP_HMAC_SECRET'));
    if (!constantTimeEqual_(expected, row.otp_hash)) {
      const count = Number(row.attempt_count || 0) + 1;
      const patch = { attempt_count: count };
      if (count >= OTP_MAX_ATTEMPTS) patch.locked_until = new Date(Date.now() + 15 * 60000).toISOString();
      supabase_('PATCH', '/rest/v1/email_otp_challenges?id=eq.' + encodeURIComponent(row.id), patch, { Prefer: 'return=minimal' });
      throw new Error(count >= OTP_MAX_ATTEMPTS ? 'Too many incorrect attempts. Request a new code in 15 minutes.' : 'Incorrect verification code. Please try again.');
    }

    const account = supabase_('GET', '/rest/v1/profile_private?select=user_id&email=eq.' + encodeURIComponent(email) + '&limit=1');
    if (!account.length || !account[0].user_id) throw new Error('The code is invalid or expired. Request a new code.');

    // Supabase Auth Admin API; no service-role credential is ever sent to the browser.
    supabase_('PUT', '/auth/v1/admin/users/' + encodeURIComponent(account[0].user_id), { password: newPassword });
    const now = new Date().toISOString();
    supabase_('PATCH', '/rest/v1/email_otp_challenges?id=eq.' + encodeURIComponent(row.id), {
      verified_at: now, consumed_at: now
    }, { Prefer: 'return=minimal' });
    return { message: 'Password updated successfully. Please sign in with your new password.' };
  } finally {
    lock.releaseLock();
  }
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
