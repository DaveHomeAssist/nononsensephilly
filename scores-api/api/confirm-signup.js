import { boundedHandler } from '../lib/request-budget.js';
// Confirmation is an explicit POST: link previews and email security scanners cannot subscribe.
// A confirmation merges topics into the one record for the address and appends provenance history.
// A link requested before the address unsubscribed can never re-subscribe it (suppression).
import { cors, redis, redisReady, clientIp, firstIn, body, addContact } from '../lib/shared.js';
import { tokenKey, validToken, digest } from '../lib/signup-consent.js';
import { SUBS, union, minus, newSecret, unsubKey, unsubscribePage, pushHistory, sendableTopics } from '../lib/mailing-list.js';

export default boundedHandler(async function handler(req, res) {
  cors(req, res, 'POST, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'confirm using the page button' });
  if (!redisReady()) return res.status(503).json({ error: 'confirmation unavailable' });
  let lock;
  try {
    const token = body(req).token;
    if (!validToken(token)) return res.status(400).json({ error: 'invalid confirmation link' });
    if (!(await firstIn(`nn:signup:confirm-ip:${digest(clientIp(req))}`, 2))) return res.status(429).json({ error: 'please wait a moment and try again' });
    const key = tokenKey(token);
    if (!(await redis(['GET', key]))) return res.status(410).json({ error: 'this link has expired or was already used; request a new one if needed' });
    lock = `${key}:lock`;
    if (!(await firstIn(lock, 90))) { lock = null; return res.status(409).json({ error: 'confirmation is already in progress; try again shortly' }); }
    const raw = await redis(['GET', key]);
    if (!raw) return res.status(410).json({ error: 'this link has expired or was already used' });
    const pending = JSON.parse(raw);
    if (!pending.emailHash || !Array.isArray(pending.topics)) {
      // Issued by the previous version, before topics and provenance existed. Ask for a fresh link.
      await redis(['DEL', key]);
      return res.status(410).json({ error: 'this link is from an older signup form; request a new one on the site' });
    }
    const prevRaw = await redis(['HGET', SUBS, pending.emailHash]);
    const prev = prevRaw ? JSON.parse(prevRaw) : null;
    // Suppression: an unsubscribe after this link was requested wins. The link is spent.
    if (prev?.unsubscribedAt && prev.unsubscribedAt >= pending.requestedAt) {
      await redis(['DEL', key]);
      return res.status(409).json({ error: 'you unsubscribed after this link was sent, so it no longer works; request a new one to join again', suppressed: true });
    }
    const now = new Date().toISOString();
    const record = prev || { v: 1, email: pending.email, emailHash: pending.emailHash, createdAt: pending.requestedAt, topics: [], suppressed: { all: false, topics: [] }, history: [] };
    const already = (record.history || []).some((h) => h.requestId === pending.requestId); // retry after a failed contact sync
    record.topics = union(record.topics, pending.topics);
    // This explicit, newer opt-in lifts suppression only for the topics it names.
    record.suppressed = { all: false, topics: minus(record.suppressed?.topics, pending.topics) };
    record.status = 'confirmed';
    record.firstConfirmedAt ||= now;
    record.lastConfirmedAt = now;
    if (!record.unsubToken) {
      record.unsubToken = newSecret();
      await redis(['SET', unsubKey(record.unsubToken), pending.emailHash]);
    }
    if (!already) pushHistory(record, { action: 'confirm', requestId: pending.requestId, requestedAt: pending.requestedAt, confirmedAt: now, topics: pending.topics, consentVersion: pending.consentVersion, consentTextSha256: pending.consentTextSha256, source: pending.source, ipHash: 'none' });
    // Persist the consent evidence before making the address available for broadcasts.
    await redis(['HSET', SUBS, pending.emailHash, JSON.stringify(record)]);
    if (!(await addContact(pending.email))) return res.status(503).json({ error: 'confirmation recorded but mailing-list sync failed; try this button again shortly' });
    record.resendSync = { state: 'subscribed', at: new Date().toISOString() };
    await redis(['HSET', SUBS, pending.emailHash, JSON.stringify(record)]);
    await redis(['DEL', key]);
    return res.status(200).json({ ok: true, confirmed: true, topics: sendableTopics(record), unsubscribeUrl: unsubscribePage(record.unsubToken) });
  } catch (error) {
    return res.status(error.status || 500).json({ error: error.status ? error.message : 'confirmation unavailable; try again shortly' });
  } finally {
    if (lock) { try { await redis(['DEL', lock]); } catch { /* bounded lease expires without a background task */ } }
  }
});
