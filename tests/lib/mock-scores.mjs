// Test double for the scores-api: an in-memory Redis over the Upstash REST shape and a mocked Resend.
// Nothing leaves the process; any other outbound request throws. Synthetic addresses only (example.test).
import assert from 'node:assert/strict';
process.env.KV_REST_API_URL = 'https://redis.invalid';
process.env.KV_REST_API_TOKEN = 'mock-only';
process.env.RESEND_API_KEY = 'mock-only';
process.env.DROP_ADMIN_TOKEN = 'test-admin-secret-not-real-0000000000';

export const mock = { state: new Map(), calls: [], failMail: false, failContact: false, existingContact: false, redisError: false };
export function reset() { Object.assign(mock, { state: new Map(), calls: [], failMail: false, failContact: false, existingContact: false, redisError: false }); }
const response = (status, value) => ({ status, ok: status >= 200 && status < 300, json: async () => value });

export async function mockFetch(url, options) {
  const payload = JSON.parse(options.body);
  mock.calls.push({ url, method: options.method, payload });
  if (url === 'https://redis.invalid') {
    if (mock.redisError) return response(200, { error: 'sensitive backend detail' });
    const [command, key, field, value] = payload;
    const s = mock.state;
    let result;
    switch (command) {
      case 'SET':
        if (payload.includes('NX') && s.has(key)) result = null;
        else { s.set(key, field); result = 'OK'; }
        break;
      case 'GET': result = s.get(key) ?? null; break;
      case 'DEL': payload.slice(1).forEach((k) => s.delete(k)); result = 1; break;
      case 'HGET': result = s.get(key)?.get(field) ?? null; break;
      case 'HSET': if (!s.has(key)) s.set(key, new Map()); s.get(key).set(field, value); result = 1; break;
      case 'HGETALL': result = [...(s.get(key) || new Map())].flat(); break;
      default: throw new Error(`Unexpected command ${command}`);
    }
    return response(200, { result });
  }
  if (url === 'https://api.resend.com/emails') return response(mock.failMail ? 503 : 200, {});
  if (url.startsWith('https://api.resend.com/contacts')) {
    if (mock.failContact) return response(503, {});
    if (options.method === 'PATCH' && !mock.existingContact) return response(404, {});
    mock.existingContact = true;
    return response(200, {});
  }
  throw new Error('Unexpected external request');
}
globalThis.fetch = mockFetch;

export async function invoke(handler, value, method = 'POST', ip = 'test-ip', { query, headers } = {}) {
  const req = { method, query: query || {}, headers: { 'x-real-ip': ip, origin: 'https://nononsensephilly.com', ...(headers || {}) }, body: value };
  const res = { code: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(n) { this.code = n; return this; }, json(v) { this.value = v; this.ended = true; return this; }, send(v) { this.text = v; this.ended = true; return this; }, end() { this.ended = true; return this; } };
  await handler(req, res);
  assert.equal(res.ended, true, 'Every response path must end');
  return res;
}
export const mails = () => mock.calls.filter((c) => c.url.endsWith('/emails'));
export const contactCalls = () => mock.calls.filter((c) => c.url.includes('/contacts'));
export function tokenFromMail(i = -1) {
  const mail = mails().at(i);
  return mail.payload.text.match(/confirm\.html#([a-f0-9]{64})/)[1];
}
/** Clears per-address and per-IP throttles so a test can make a second, later request. */
export function clearThrottles() { for (const k of [...mock.state.keys()]) if (/^nn:(signup:(email|rl|confirm-ip)|admin:fail|ml:unsub-fail):/.test(k)) mock.state.delete(k); }

/** Captures everything written to the console while fn runs. */
export async function captureConsole(fn) {
  const out = []; const saved = {};
  for (const k of ['log', 'info', 'warn', 'error', 'debug']) { saved[k] = console[k]; console[k] = (...a) => out.push(a.map(String).join(' ')); }
  try { await fn(); } finally { Object.assign(console, saved); }
  return out.join('\n');
}
