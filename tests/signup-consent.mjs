// Double opt-in contract for the mailing list. Run: node --test tests/signup-consent.mjs
// Mocked Redis and Resend (tests/lib/mock-scores.mjs); synthetic example.test addresses only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mock, reset, invoke, mails, contactCalls, tokenFromMail } from './lib/mock-scores.mjs';
const { default: signup } = await import('../scores-api/api/signup.js');
const { default: confirm } = await import('../scores-api/api/confirm-signup.js');
const { tokenKey, SIGNUPS } = await import('../scores-api/lib/signup-consent.js');
const { SUBS, emailKey, CURRENT_CONSENT } = await import('../scores-api/lib/mailing-list.js');
const { csv } = await import('../scores-api/lib/shared.js');
const ADDR = 'consent-test@example.test';
const form = (extra = {}) => ({ email: ADDR, topics: ['shows'], consentVersion: CURRENT_CONSENT, page: '/', formId: 'news-form', source: 'test', ...extra });
const record = () => JSON.parse(mock.state.get(SUBS).get(emailKey(ADDR)));

test('a signup only mails a confirmation; explicit POST creates consent and a contact once', async () => {
  reset();
  const result = await invoke(signup, form());
  assert.equal(result.code, 200); assert.equal(result.value.pending, true);
  assert.equal(mock.state.has(SUBS), false); assert.equal(contactCalls().length, 0);
  const token = tokenFromMail();
  const pendingSet = mock.calls.find((c) => c.payload[0] === 'SET' && c.payload[1] === tokenKey(token));
  assert.deepEqual(pendingSet.payload.slice(-2), ['EX', '86400']);
  assert.ok(![...mock.state.keys()].some((k) => k.includes(token)), 'raw token is not a Redis key');
  assert.equal((await invoke(confirm, { token }, 'GET')).code, 405);
  assert.equal(contactCalls().length, 0);
  const confirmation = await invoke(confirm, { token });
  assert.equal(confirmation.code, 200); assert.equal(confirmation.value.confirmed, true);
  const r = record();
  assert.equal(r.status, 'confirmed'); assert.ok(r.firstConfirmedAt); assert.equal(r.resendSync.state, 'subscribed');
  assert.equal(mock.state.has(tokenKey(token)), false);
  const count = contactCalls().length;
  assert.equal((await invoke(confirm, { token }, 'POST', 'other-ip')).code, 410);
  assert.equal(contactCalls().length, count);
});

test('per-address cooldown blocks repeated unsolicited email from different IPs', async () => {
  reset(); await invoke(signup, form());
  await invoke(signup, form(), 'POST', 'other-ip');
  assert.equal(mails().length, 1);
  assert.equal(contactCalls().length, 0);
});

test('mail failure leaves no subscribable record; malformed, expired and honeypot requests cannot subscribe', async () => {
  reset(); mock.failMail = true;
  assert.equal((await invoke(signup, form())).code, 503);
  assert.equal(mock.state.has(SUBS), false); assert.equal([...mock.state.keys()].filter((k) => k.startsWith('nn:signup:confirm:')).length, 0);
  assert.equal((await invoke(signup, '{')).code, 400);
  assert.equal((await invoke(signup, 'null')).code, 400);
  assert.equal((await invoke(confirm, { token: 'bad' })).code, 400);
  assert.equal((await invoke(confirm, { token: 'a'.repeat(64) })).code, 410);
  assert.equal((await invoke(signup, { email: 'bot@example.test', website: 'bot' })).code, 200);
  assert.equal(contactCalls().length, 0);
});

test('legacy nn:signups entries stay untouched; failed contact sync can retry without duplicate history', async () => {
  reset();
  const legacy = JSON.stringify({ source: 'legacy', first: '2020-01-01', count: 1 });
  mock.state.set(SIGNUPS, new Map([[ADDR, legacy]]));
  await invoke(signup, form());
  const token = tokenFromMail(); mock.failContact = true;
  assert.equal((await invoke(confirm, { token })).code, 503);
  assert.equal(mock.state.has(tokenKey(token)), true);
  assert.equal(record().resendSync, undefined);
  mock.failContact = false; mock.existingContact = true;
  assert.equal((await invoke(confirm, { token }, 'POST', 'retry-ip')).code, 200);
  assert.equal(record().resendSync.state, 'subscribed');
  assert.equal(record().history.length, 1, 'a retried confirmation is one consent event');
  assert.equal(mock.state.get(SIGNUPS).get(ADDR), legacy, 'legacy record is never migrated or rewritten');
});

test('a confirmation link from the old form cannot subscribe without topics or provenance', async () => {
  reset();
  const token = 'c'.repeat(64);
  mock.state.set(tokenKey(token), JSON.stringify({ email: ADDR, source: 'direct', event: '', requestedAt: new Date().toISOString() }));
  const res = await invoke(confirm, { token });
  assert.equal(res.code, 410); assert.equal(mock.state.has(SUBS), false); assert.equal(contactCalls().length, 0);
});

test('confirmation lock blocks concurrent mutation and Redis errors do not masquerade as success', async () => {
  reset(); await invoke(signup, form()); const token = tokenFromMail(); mock.state.set(`${tokenKey(token)}:lock`, '1');
  assert.equal((await invoke(confirm, { token })).code, 409); assert.equal(contactCalls().length, 0); assert.equal(mock.state.has(`${tokenKey(token)}:lock`), true);
  reset(); mock.redisError = true; const result = await invoke(signup, form()); assert.equal(result.code, 500); assert.equal(JSON.stringify(result.value).includes('sensitive'), false);
});

test('CSV treats formulas including leading whitespace as text and quotes carriage returns', () => {
  const output = csv([{ v: '=SUM(1,2)' }, { v: ' \t+1' }, { v: '@cmd' }, { v: 'x\ry' }, { v: 'plain' }], ['v']);
  assert.ok(output.includes('"\'=SUM(1,2)"')); assert.ok(output.includes("' \t+1")); assert.ok(output.includes("'@cmd")); assert.ok(output.includes('"x\ry"')); assert.ok(output.endsWith('plain\n'));
});

test('platform response contract ends method, disabled and timeout paths without hanging', async () => {
  reset();
  assert.equal((await invoke(signup, {}, 'PUT')).code, 405);
  assert.equal((await invoke(confirm, {}, 'OPTIONS')).code, 204);
  delete process.env.RESEND_API_KEY;
  const off = await invoke(signup, form());
  assert.equal(off.code, 503); assert.equal(off.value.code, 'mail_unconfigured');
  process.env.RESEND_API_KEY = 'mock-only';
  const previousFetch = globalThis.fetch;
  try {
    globalThis.fetch = (_url, options) => new Promise((resolve, reject) => {
      const keepAlive = setTimeout(() => reject(new Error('upstream failed to time out')), 5000);
      options.signal.addEventListener('abort', () => { clearTimeout(keepAlive); reject(options.signal.reason); }, { once: true });
    });
    const start = Date.now(); const result = await invoke(signup, form());
    assert.equal(result.code, 500); assert.ok(Date.now() - start < 4500);
  } finally { globalThis.fetch = previousFetch; }
});
