// Private mailing list: provenance, dedupe, unsubscribe, suppression, staff-only export, no addresses
// in logs. Run: node --test tests/mailing-list.mjs. Mocked Redis and Resend; example.test addresses only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mock, reset, invoke, mails, contactCalls, tokenFromMail, clearThrottles, captureConsole } from './lib/mock-scores.mjs';
const { default: signup } = await import('../scores-api/api/signup.js');
const { default: confirm } = await import('../scores-api/api/confirm-signup.js');
const { default: unsubscribe } = await import('../scores-api/api/unsubscribe.js');
const { default: subscribers } = await import('../scores-api/api/subscribers.js');
const { SIGNUPS } = await import('../scores-api/lib/signup-consent.js');
const ML = await import('../scores-api/lib/mailing-list.js');
const { SUBS, emailKey, CURRENT_CONSENT, CONSENT, TOPICS, TOPIC_IDS, consentHash } = ML;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ADMIN = { authorization: 'Bearer ' + process.env.DROP_ADMIN_TOKEN };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rec = (addr) => JSON.parse(mock.state.get(SUBS).get(emailKey(addr)));
const form = (email, extra = {}) => ({ email, topics: ['shows', 'onsale'], consentVersion: CURRENT_CONSENT, page: '/', formId: 'news-form', source: 'instagram', utm: { source: 'ig', medium: 'story', campaign: 'afterjinx' }, ...extra });
async function join(email, extra, ip = 'ip-a') { clearThrottles(); const s = await invoke(signup, form(email, extra), 'POST', ip); assert.equal(s.code, 200); const c = await invoke(confirm, { token: tokenFromMail() }, 'POST', ip); return c; }
const unsubToken = (addr) => rec(addr).unsubToken;

test('the form shows the exact consent text and topic labels the API stores', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const form = html.match(/<form id="news-form"[\s\S]*?<\/form>/)[0];
  assert.equal(form.match(/data-consent="([^"]+)"/)[1], CURRENT_CONSENT);
  assert.ok(form.includes(`<p class="news-consent" id="n-consent">${CONSENT[CURRENT_CONSENT]}</p>`), 'consent text matches the stored version');
  const boxes = [...form.matchAll(/<input type="checkbox" name="topic" value="([a-z]+)"> ([^<]+)<\/label>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(boxes, TOPIC_IDS.map((t) => [t, TOPICS[t]]));
  assert.ok(!/<input type="checkbox"[^>]*checked/.test(form), 'no topic is pre-ticked');
  assert.ok(html.includes('Join the mailing list') && !/get the drop/i.test(form));
});

test('subscribe: validates topics and consent version, stores provenance in the pending request only', async () => {
  reset();
  assert.equal((await invoke(signup, form('a@example.test', { topics: [] }))).code, 400);
  assert.equal((await invoke(signup, form('a@example.test', { topics: ['sms'] }))).code, 400);
  assert.equal((await invoke(signup, form('a@example.test', { consentVersion: 'made-up' }))).code, 400);
  const ok = await invoke(signup, form('  A@Example.TEST '));
  assert.equal(ok.code, 200);
  assert.equal(mock.state.has(SUBS), false, 'nothing is subscribed before Confirm');
  assert.equal(mails().length, 1); assert.deepEqual(mails()[0].payload.to, ['a@example.test']);
  assert.match(mails()[0].payload.text, /Show announcements, On-sale alerts/);
  const pending = JSON.parse([...mock.state].find(([k]) => k.startsWith('nn:signup:confirm:'))[1]);
  assert.equal(pending.email, 'a@example.test'); assert.equal(pending.ipHash, 'none');
  assert.deepEqual(pending.source, { page: '/', formId: 'news-form', utm: { source: 'ig', medium: 'story', campaign: 'afterjinx' }, referrer: 'instagram', event: '' });
  assert.equal(pending.consentTextSha256, consentHash(CURRENT_CONSENT));
  assert.ok(![...mock.state.keys()].some((k) => k.includes('test-ip') || k.includes('@')), 'no raw IP or address in key names');
});

test('cached pages from before topics get the legacy consent text and its two topics', async () => {
  reset();
  await invoke(signup, { email: 'old@example.test', source: 'direct' });
  const c = await invoke(confirm, { token: tokenFromMail() });
  assert.equal(c.code, 200);
  const r = rec('old@example.test');
  assert.deepEqual(r.topics, ['shows', 'onsale']);
  assert.equal(r.history[0].consentVersion, 'legacy-modal-v1');
  assert.equal(r.history[0].consentTextSha256, consentHash('legacy-modal-v1'));
});

test('confirm: one record with status, topics, timestamps, consent provenance and ipHash none', async () => {
  reset();
  const c = await join('b@example.test', { event: 'afterjinx-2026', page: '/events/afterjinx-2026/' });
  assert.equal(c.code, 200); assert.deepEqual(c.value.topics, ['shows', 'onsale']);
  assert.match(c.value.unsubscribeUrl, /^https:\/\/nononsense-scores\.vercel\.app\/unsubscribe\.html#[a-f0-9]{64}$/);
  const r = rec('b@example.test');
  assert.equal(r.status, 'confirmed'); assert.equal(r.email, 'b@example.test'); assert.equal(r.emailHash, emailKey('b@example.test'));
  assert.ok(r.createdAt && r.firstConfirmedAt && r.lastConfirmedAt);
  const h = r.history[0];
  assert.equal(h.action, 'confirm'); assert.ok(h.requestedAt <= h.confirmedAt);
  assert.equal(h.consentVersion, CURRENT_CONSENT); assert.equal(h.ipHash, 'none');
  assert.equal(h.source.page, '/events/afterjinx-2026/'); assert.equal(h.source.event, 'afterjinx-2026');
  assert.ok(mock.state.has('nn:ml:unsub:' + ML.sha256(r.unsubToken)), 'unsubscribe lookup keyed by token hash');
});

test('duplicate merge: normalized address, topics unioned, provenance history kept', async () => {
  reset();
  await join('  Dup@Example.TEST', { topics: ['shows'], source: 'instagram' });
  const first = rec('dup@example.test');
  await sleep(2);
  await join('dup@example.test', { topics: ['locations'], source: 'linktree', utm: {} }, 'ip-b');
  const r = rec('dup@example.test');
  assert.equal(mock.state.get(SUBS).size, 1, 'one record per address');
  assert.deepEqual(r.topics, ['shows', 'locations']);
  assert.equal(r.history.length, 2);
  assert.deepEqual(r.history.map((h) => h.source.referrer), ['instagram', 'linktree']);
  assert.equal(r.createdAt, first.createdAt); assert.equal(r.firstConfirmedAt, first.firstConfirmedAt);
  assert.equal(r.unsubToken, first.unsubToken, 'unsubscribe link stays stable');
});

test('unsubscribe per topic, then all; GET never changes anything; one-click works', async () => {
  reset();
  await join('u@example.test', { topics: ['shows', 'onsale', 'locations'] });
  const t = unsubToken('u@example.test');
  const get = await invoke(unsubscribe, undefined, 'GET', 'ip', { query: { t } });
  assert.equal(get.code, 303); assert.match(get.headers.Location, /\/unsubscribe\.html#[a-f0-9]{64}$/);
  const status = await invoke(unsubscribe, { t, action: 'status' });
  assert.deepEqual(status.value.topics, ['shows', 'onsale', 'locations']); assert.equal(status.value.email, 'u•••@example.test');
  assert.equal((await invoke(unsubscribe, { t, action: 'unsubscribe', topic: 'sms' })).code, 400);
  assert.equal((await invoke(unsubscribe, { t: 'nope', action: 'status' })).code, 400);
  assert.equal((await invoke(unsubscribe, { t: 'd'.repeat(64), action: 'status' })).code, 404);
  const one = await invoke(unsubscribe, { t, action: 'unsubscribe', topic: 'onsale' });
  assert.equal(one.code, 200); assert.deepEqual(one.value.topics, ['shows', 'locations']);
  let r = rec('u@example.test');
  assert.equal(r.status, 'confirmed'); assert.deepEqual(r.suppressed.topics, ['onsale']);
  assert.equal(r.history.at(-1).action, 'unsubscribe');
  const all = await invoke(unsubscribe, 'List-Unsubscribe=One-Click', 'POST', 'mail-provider', { query: { t } });
  assert.equal(all.code, 200); assert.deepEqual(all.value.topics, []); assert.equal(all.value.status, 'unsubscribed');
  r = rec('u@example.test');
  assert.equal(r.suppressed.all, true); assert.deepEqual(r.suppressed.topics, TOPIC_IDS); assert.equal(r.history.at(-1).via, 'one-click');
  assert.ok(contactCalls().some((c) => c.method === 'PATCH' && c.payload.unsubscribed === true), 'provider contact marked unsubscribed');
  assert.equal(r.resendSync.state, 'unsubscribed');
  const again = await invoke(unsubscribe, { t, action: 'unsubscribe', topic: 'all' });
  assert.equal(again.code, 200, 'unsubscribing twice is harmless');
});

test('suppression: a link requested before unsubscribing cannot re-add; only a newer explicit opt-in can', async () => {
  reset();
  await join('s@example.test', { topics: ['shows', 'onsale'] });
  clearThrottles();
  await invoke(signup, form('s@example.test', { topics: ['shows', 'onsale', 'locations'] }), 'POST', 'ip-c');
  const staleToken = tokenFromMail();
  await sleep(2);
  await invoke(unsubscribe, { t: unsubToken('s@example.test'), action: 'unsubscribe', topic: 'all' });
  const patchesBefore = contactCalls().filter((c) => c.payload.unsubscribed === false).length;
  const stale = await invoke(confirm, { token: staleToken }, 'POST', 'ip-d');
  assert.equal(stale.code, 409); assert.equal(stale.value.suppressed, true);
  let r = rec('s@example.test');
  assert.equal(r.status, 'unsubscribed'); assert.deepEqual(r.topics, []);
  assert.equal(contactCalls().filter((c) => c.payload.unsubscribed === false).length, patchesBefore, 'provider contact not re-subscribed');
  assert.equal((await invoke(confirm, { token: staleToken }, 'POST', 'ip-e')).code, 410, 'stale link is spent');
  let list = await invoke(subscribers, undefined, 'GET', 'staff', { headers: ADMIN });
  assert.deepEqual(list.value.subscribers[0].sendable, []); assert.equal(list.value.sendable, 0);
  await sleep(2);
  const back = await join('s@example.test', { topics: ['locations'] }, 'ip-f');
  assert.equal(back.code, 200);
  r = rec('s@example.test');
  assert.deepEqual(r.topics, ['locations']); assert.equal(r.suppressed.all, false); assert.deepEqual(r.suppressed.topics, ['shows', 'onsale']);
  assert.deepEqual(ML.sendableTopics(r), ['locations'], 'only the newly confirmed topic is sendable');
});

test('staff-only export: no auth and bad auth are rejected; the admin secret returns JSON and CSV', async () => {
  reset();
  await join('x@example.test');
  mock.state.set(SIGNUPS, new Map([['legacy@example.test', JSON.stringify({ source: 'legacy', first: '2026-10-01', count: 1 })]]));
  const none = await invoke(subscribers, undefined, 'GET', 'ip-1');
  assert.equal(none.code, 401); assert.equal(JSON.stringify(none.value).includes('example.test'), false);
  const bad = await invoke(subscribers, undefined, 'GET', 'ip-2', { headers: { authorization: 'Bearer wrong-secret' } });
  assert.equal(bad.code, 401);
  const near = await invoke(subscribers, undefined, 'GET', 'ip-3', { headers: { authorization: 'Bearer ' + process.env.DROP_ADMIN_TOKEN.slice(0, -1) + 'x' } });
  assert.equal(near.code, 401);
  const burst = await invoke(subscribers, undefined, 'GET', 'ip-3', { headers: { authorization: 'Bearer wrong' } });
  assert.equal(burst.code, 429, 'repeated wrong guesses are throttled');
  assert.equal((await invoke(subscribers, undefined, 'POST', 'staff', { headers: ADMIN })).code, 405);
  const okJson = await invoke(subscribers, undefined, 'GET', 'staff', { headers: ADMIN });
  assert.equal(okJson.code, 200); assert.equal(okJson.headers['Cache-Control'], 'no-store');
  const byEmail = Object.fromEntries(okJson.value.subscribers.map((s) => [s.email, s]));
  assert.equal(byEmail['x@example.test'].status, 'confirmed'); assert.equal(byEmail['x@example.test'].ipHash, 'none');
  assert.equal(byEmail['legacy@example.test'].status, 'legacy_unverified'); assert.deepEqual(byEmail['legacy@example.test'].sendable, []);
  const okCsv = await invoke(subscribers, undefined, 'GET', 'staff', { headers: ADMIN, query: { format: 'csv' } });
  assert.equal(okCsv.code, 200); assert.match(okCsv.text.split('\n')[0], /^email,kind,status,sendable,topics/);
  assert.ok(okCsv.text.includes('legacy@example.test,legacy,legacy_unverified'));
  assert.ok(!fs.existsSync(path.join(ROOT, 'scores-api', 'subscribers.csv')) && !fs.readdirSync(path.join(ROOT, 'scores-api')).some((f) => /subscriber|export/i.test(f) && !f.endsWith('.js')), 'no static export file');
});

test('without RESEND_API_KEY signup fails safely with a clear 503 and stores nothing', async () => {
  reset();
  delete process.env.RESEND_API_KEY;
  try {
    const res = await invoke(signup, form('nokey@example.test'));
    assert.equal(res.code, 503); assert.equal(res.value.code, 'mail_unconfigured');
    assert.equal(mock.state.size, 0); assert.equal(mails().length, 0);
  } finally { process.env.RESEND_API_KEY = 'mock-only'; }
});

test('no address reaches logs: the full flow writes nothing to the console, and the API has no console calls', async () => {
  reset();
  const out = await captureConsole(async () => {
    await join('logs@example.test', { topics: ['shows'] });
    await invoke(unsubscribe, { t: unsubToken('logs@example.test'), action: 'unsubscribe', topic: 'all' });
    await invoke(subscribers, undefined, 'GET', 'ip-z');
    mock.redisError = true; await invoke(signup, form('logs2@example.test'), 'POST', 'ip-y'); mock.redisError = false;
  });
  assert.equal(out.includes('example.test'), false);
  assert.equal(out.includes('@'), false);
  const dir = path.join(ROOT, 'scores-api');
  const sources = [...fs.readdirSync(path.join(dir, 'api')).map((f) => path.join(dir, 'api', f)), ...fs.readdirSync(path.join(dir, 'lib')).map((f) => path.join(dir, 'lib', f))];
  for (const f of sources) assert.equal(/console\.(log|info|warn|error|debug)/.test(fs.readFileSync(f, 'utf8')), false, f + ' must not log');
  assert.equal(ML.redact('logs@example.test').includes('@'), false);
});
