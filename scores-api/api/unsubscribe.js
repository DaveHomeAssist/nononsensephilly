import { boundedHandler } from '../lib/request-budget.js';
// Tokenized unsubscribe. The token is the record's unsubToken (random, 256-bit); Redis keeps only its hash
// as the lookup key. Unsubscribing keeps the record as suppression so nothing can re-add it silently.
//
//   GET  /api/unsubscribe?t=<token>                     no change; 303 to the unsubscribe page
//   POST /api/unsubscribe?t=<token>  List-Unsubscribe=One-Click   RFC 8058 one-click: everything
//   POST /api/unsubscribe  {t, action:'status'}          topics still on, for the page
//   POST /api/unsubscribe  {t, action:'unsubscribe', topic:'shows'|'onsale'|'locations'|'all'}
import { cors, redis, redisReady, clientIp, firstIn, removeContact } from '../lib/shared.js';
import { digest } from '../lib/signup-consent.js';
import { SUBS, TOPIC_IDS, TOPICS, API_BASE, unsubKey, validSecret, union, minus, pushHistory, sendableTopics } from '../lib/mailing-list.js';

function parse(req) {
  const b = req.body;
  if (b && typeof b === 'object' && !Array.isArray(b)) return b;
  if (typeof b === 'string' && b.trim()) {
    try { const v = JSON.parse(b); if (v && typeof v === 'object') return v; } catch { /* form-encoded */ }
    return Object.fromEntries(new URLSearchParams(b));
  }
  return {};
}
const hint = (email) => { const [u, d] = String(email).split('@'); return `${u.slice(0, 1)}•••@${d || ''}`; };

export default boundedHandler(async function handler(req, res) {
  cors(req, res, 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(204).end();
  const q = req.query || {};
  if (req.method === 'GET') {
    // Mail clients and link scanners issue GETs. They never change anything.
    const t = validSecret(q.t) ? q.t : '';
    res.setHeader('Location', `${API_BASE}/unsubscribe.html${t ? '#' + t : ''}`);
    return res.status(303).end();
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'method not allowed' });
  if (!redisReady()) return res.status(503).json({ error: 'unsubscribe unavailable; reply to any email and we will remove you' });
  try {
    const b = parse(req);
    const token = String(b.t || q.t || '');
    if (!validSecret(token)) return res.status(400).json({ error: 'invalid unsubscribe link' });
    const oneClick = b['List-Unsubscribe'] === 'One-Click';
    const action = oneClick ? 'unsubscribe' : String(b.action || 'status');
    const topic = oneClick ? 'all' : String(b.topic || 'all');
    if (!['status', 'unsubscribe'].includes(action)) return res.status(400).json({ error: 'unknown action' });
    if (action === 'unsubscribe' && topic !== 'all' && !TOPIC_IDS.includes(topic)) return res.status(400).json({ error: 'unknown topic' });

    const hash = await redis(['GET', unsubKey(token)]);
    if (!hash) {
      if (!(await firstIn(`nn:ml:unsub-fail:${digest(clientIp(req))}`, 2))) return res.status(429).json({ error: 'slow down' });
      return res.status(404).json({ error: 'this unsubscribe link is not recognized; reply to any email and we will remove you' });
    }
    const raw = await redis(['HGET', SUBS, hash]);
    if (!raw) return res.status(404).json({ error: 'this unsubscribe link is not recognized' });
    const record = JSON.parse(raw);
    const view = () => ({ ok: true, status: record.status, email: hint(record.email), topics: sendableTopics(record), labels: TOPICS });
    if (action === 'status') return res.status(200).json(view());

    const now = new Date().toISOString();
    const drop = topic === 'all' ? TOPIC_IDS : [topic];
    record.topics = minus(record.topics, drop);
    record.suppressed = { all: !!record.suppressed?.all, topics: union(record.suppressed?.topics, drop) };
    if (topic === 'all' || !record.topics.length) { record.status = 'unsubscribed'; record.suppressed.all = true; record.topics = []; }
    record.unsubscribedAt = now;
    pushHistory(record, { action: 'unsubscribe', at: now, topics: drop, via: oneClick ? 'one-click' : 'page', ipHash: 'none' });
    await redis(['HSET', SUBS, hash, JSON.stringify(record)]);
    if (record.status === 'unsubscribed') {
      // Best effort: mirror suppression to the email provider. Our record stays the source of truth.
      record.resendSync = { state: (await removeContact(record.email)) ? 'unsubscribed' : 'unsubscribe-pending', at: new Date().toISOString() };
      await redis(['HSET', SUBS, hash, JSON.stringify(record)]);
    }
    return res.status(200).json(view());
  } catch (e) {
    return res.status(e.status || 500).json({ error: 'unsubscribe unavailable; reply to any email and we will remove you' });
  }
});
