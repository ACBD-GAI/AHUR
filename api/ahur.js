'use strict';

// ARTECHMAN same-origin proxy for the customer registration and password OTP backend.
// Keep this file at the exact Vercel path: /api/ahur.js
// Supabase service-role credentials must remain in Apps Script Script Properties.

const PROXY_BUILD = 'ARTECHMAN-PROXY-PASSWORD-OTP-2026-12-04-V3';
const CANONICAL_ACTIONS = new Set([
  'sendOtp',
  'verifyOtp',
  'createCustomer',
  'sendPasswordOtp',
  'resetPasswordWithOtp'
]);

// Accept harmless casing / legacy client-name variants, then forward only canonical
// action names understood by the current Apps Script doPost().
const ACTION_ALIASES = Object.freeze({
  sendpasswordotp: 'sendPasswordOtp',
  requestpasswordotp: 'sendPasswordOtp',
  sendpasswordcode: 'sendPasswordOtp',
  resetpasswordwithotp: 'resetPasswordWithOtp',
  changepasswordwithotp: 'resetPasswordWithOtp',
  updatepasswordwithotp: 'resetPasswordWithOtp'
});

function normalizeAction(value) {
  const raw = String(value == null ? '' : value).trim();
  if (!raw) return '';
  if (CANONICAL_ACTIONS.has(raw)) return raw;
  return ACTION_ALIASES[raw.toLowerCase()] || '';
}

async function readPayload(req) {
  let body = req && req.body;
  if (body === undefined || body === null) body = req && req.rawBody;
  if (Buffer.isBuffer(body)) body = body.toString('utf8');
  if (typeof body === 'string') {
    if (!body.trim()) return null;
    try { body = JSON.parse(body); }
    catch (_) { throw new Error('Request body is not valid JSON.'); }
  }
  if ((body === undefined || body === null) && req && typeof req.on === 'function') {
    const chunks = [];
    for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    const raw = Buffer.concat(chunks).toString('utf8');
    if (!raw.trim()) return null;
    try { body = JSON.parse(raw); }
    catch (_) { throw new Error('Request body is not valid JSON.'); }
  }
  return body;
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  // Safe deployment check. This confirms which Vercel proxy build is live,
  // without contacting Apps Script or exposing configuration values.
  if (req.method === 'GET') {
    return res.status(200).json({
      ok: true,
      service: 'ARTECHMAN OTP proxy',
      proxyBuild: PROXY_BUILD,
      supportedActions: Array.from(CANONICAL_ACTIONS)
    });
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ ok: false, proxyBuild: PROXY_BUILD, message: 'Method not allowed. Send a POST request.' });
  }

  const target = String(process.env.AHUR_APPS_SCRIPT_URL || '').trim();
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(target)) {
    return res.status(500).json({
      ok: false,
      proxyBuild: PROXY_BUILD,
      message: 'AHUR_APPS_SCRIPT_URL is missing or is not a valid Apps Script /exec URL in Vercel.'
    });
  }

  let payload;
  try { payload = await readPayload(req); }
  catch (error) {
    return res.status(400).json({ ok: false, proxyBuild: PROXY_BUILD, message: error.message });
  }

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return res.status(400).json({
      ok: false,
      proxyBuild: PROXY_BUILD,
      receivedAction: '(no JSON action)',
      message: 'Invalid request body. Expected a JSON object containing an action.'
    });
  }

  const receivedAction = String(payload.action == null ? '' : payload.action).trim();
  const action = normalizeAction(receivedAction);
  if (!action) {
    // Echo only the action label (never the email, OTP, password, or token).
    return res.status(400).json({
      ok: false,
      proxyBuild: PROXY_BUILD,
      receivedAction: receivedAction.slice(0, 60) || '(missing)',
      message: 'Invalid or unsupported request action. Received action: ' + (receivedAction.slice(0, 60) || '(missing)') + '. Confirm that the latest index.html/admin.html and /api/ahur.js are deployed together.'
    });
  }

  // Forward only approved canonical values to Apps Script.
  const safePayload = { ...payload, action };

  try {
    let upstream = await fetch(target, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8', 'Accept': 'application/json' },
      body: JSON.stringify(safePayload),
      redirect: 'manual'
    });

    if ([301, 302, 303, 307, 308].includes(upstream.status)) {
      const location = upstream.headers.get('location');
      if (!location) {
        console.error('ARTECHMAN Apps Script redirect had no Location header. HTTP', upstream.status);
        return res.status(502).json({ ok: false, proxyBuild: PROXY_BUILD, message: 'Google Apps Script redirected the request without a response URL. Check the Web App deployment.' });
      }
      const redirectedUrl = new URL(location, target);
      if (!/(^|\.)googleusercontent\.com$/i.test(redirectedUrl.hostname)) {
        console.error('ARTECHMAN Apps Script redirect used an unexpected host:', redirectedUrl.hostname);
        return res.status(502).json({ ok: false, proxyBuild: PROXY_BUILD, message: 'Google Apps Script returned an unexpected redirect. Check the deployed Web App URL.' });
      }
      upstream = await fetch(redirectedUrl.toString(), {
        method: 'GET',
        headers: { 'Accept': 'application/json' },
        redirect: 'follow'
      });
    }

    const contentType = upstream.headers.get('content-type') || 'unknown content type';
    const raw = await upstream.text();
    let result;
    try { result = JSON.parse(raw); }
    catch (_) {
      console.error('ARTECHMAN Apps Script non-JSON response:', {
        status: upstream.status,
        contentType,
        finalHost: (() => { try { return new URL(upstream.url || target).hostname; } catch (_) { return 'unknown'; } })()
      });
      return res.status(502).json({
        ok: false,
        proxyBuild: PROXY_BUILD,
        message: 'Google Apps Script returned a non-JSON response (HTTP ' + upstream.status + ', ' + contentType + '). Check Apps Script Executions and the Web App deployment.'
      });
    }

    if (!upstream.ok) {
      return res.status(502).json({ ok: false, proxyBuild: PROXY_BUILD, message: result.message || 'Apps Script request failed (HTTP ' + upstream.status + ').' });
    }
    if (result && result.ok === false && /^Unsupported action/i.test(String(result.message || ''))) {
      return res.status(409).json({
        ...result,
        proxyBuild: PROXY_BUILD,
        message: 'The Apps Script Web App selected in Vercel is not running the current password-OTP code. Publish a NEW version in Apps Script → Deploy → Manage deployments, then verify its /exec URL returns backendBuild ARTECHMAN-PASSWORD-OTP-2026-12-04-V2. Received action: ' + (String(result.message).match(/received:\s*["']([^"']*)/i)?.[1] || 'not reported') + '.'
      });
    }
    return res.status(200).json({ ...result, proxyBuild: PROXY_BUILD });
  } catch (error) {
    console.error('ARTECHMAN Apps Script proxy error:', error && error.message);
    return res.status(502).json({ ok: false, proxyBuild: PROXY_BUILD, message: 'Could not reach the Apps Script backend. Check AHUR_APPS_SCRIPT_URL and Vercel Function logs.' });
  }
};
