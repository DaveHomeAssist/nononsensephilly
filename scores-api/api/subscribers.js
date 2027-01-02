import { boundedHandler } from '../lib/request-budget.js';
// Staff-only subscriber view and export. Needs `Authorization: Bearer <DROP_ADMIN_TOKEN>`, the admin
// secret the day-of address release already uses. Never a static file; never cached.
//   GET /api/subscribers              JSON with full consent history
//   GET /api/subscribers?format=csv   one row per address, with what may be sent
// Legacy nn:signups entries (before topics) are read only and listed as legacy_unverified unless
// they were confirmed, and only when the address has no current record. They are never migrated.
import { cors, redis, redisReady, adminGate, csv } from '../lib/shared.js';
import { SIGNUPS, consentStatus } from '../lib/signup-consent.js';
import { SUBS, emailKey, sendableTopics, unsubscribePage, oneClickUrl } from '../lib/mailing-list.js';

const pairs = (flat) => { const out = []; for (let i = 0; i < (flat || []).length; i += 2) out.push([flat[i], JSON.parse(flat[i + 1])]); return out; };

export default boundedHandler(async function handler(req, res) {
  cors(req, res, 'GET, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return res.status(405).json({ error: 'method not allowed' });
  if (!redisReady()) return res.status(503).json({ error: 'subscribers not configured' });
  try {
    if (!(await adminGate(req, res))) return;
    const current = pairs(await redis(['HGETALL', SUBS])).map(([, r]) => {
      const last = (r.history || []).filter((h) => h.action === 'confirm').at(-1) || {};
      return {
        kind: 'current', email: r.email, status: r.status, topics: r.topics || [], sendable: sendableTopics(r),
        suppressedAll: !!r.suppressed?.all, suppressedTopics: r.suppressed?.topics || [],
        createdAt: r.createdAt, firstConfirmedAt: r.firstConfirmedAt, lastConfirmedAt: r.lastConfirmedAt, unsubscribedAt: r.unsubscribedAt || '',
        consentVersion: last.consentVersion || '', consentTextSha256: last.consentTextSha256 || '',
        lastSource: last.source ? [last.source.page, last.source.formId, last.source.referrer, last.source.utm?.source, last.source.utm?.medium, last.source.utm?.campaign, last.source.event].join('|') : '',
        ipHash: 'none', resendSync: r.resendSync?.state || '',
        unsubscribeUrl: r.unsubToken ? unsubscribePage(r.unsubToken) : '', oneClickUrl: r.unsubToken ? oneClickUrl(r.unsubToken) : '',
        history: r.history || []
      };
    });
    const known = new Set(current.map((r) => emailKey(r.email)));
    const legacy = pairs(await redis(['HGETALL', SIGNUPS])).filter(([email]) => !known.has(emailKey(email))).map(([email, r]) => ({
      kind: 'legacy', email, status: consentStatus(r), topics: [], sendable: [], suppressedAll: false, suppressedTopics: [],
      createdAt: r.first || '', firstConfirmedAt: r.confirmedAt || '', lastConfirmedAt: r.confirmedAt || '', unsubscribedAt: '',
      consentVersion: r.consentVersion || '', consentTextSha256: '', lastSource: [r.source, r.event].filter(Boolean).join('|'), ipHash: 'none',
      resendSync: r.mailingListSyncedAt ? 'subscribed' : '', unsubscribeUrl: '', oneClickUrl: '', history: []
    }));
    const rows = [...current, ...legacy].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    if (req.query && req.query.format === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="nn-subscribers.csv"');
      const flat = rows.map((r) => ({ ...r, topics: r.topics.join(' '), sendable: r.sendable.join(' '), suppressedTopics: r.suppressedTopics.join(' '), history: r.history.length }));
      return res.status(200).send(csv(flat, ['email', 'kind', 'status', 'sendable', 'topics', 'suppressedAll', 'suppressedTopics', 'createdAt', 'firstConfirmedAt', 'lastConfirmedAt', 'unsubscribedAt', 'consentVersion', 'consentTextSha256', 'lastSource', 'ipHash', 'resendSync', 'unsubscribeUrl', 'oneClickUrl', 'history']));
    }
    return res.status(200).json({ count: rows.length, sendable: rows.filter((r) => r.sendable.length).length, subscribers: rows });
  } catch (e) {
    return res.status(500).json({ error: 'subscribers unavailable' });
  }
});
