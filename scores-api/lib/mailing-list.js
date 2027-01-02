import { createHash, randomBytes } from 'node:crypto';
import { clip, tag } from './shared.js';
// Private mailing list: one record per normalized address, keyed by its SHA-256 in one Redis hash.
// Records hold consent provenance (source, consent text version and hash, topics, timestamps) and
// suppression. Nothing here logs. Raw IPs are never stored: ipHash is always 'none'.

export const SUBS = 'nn:ml:subs';
export const API_BASE = 'https://nononsense-scores.vercel.app';
export const HISTORY_MAX = 50;

/** Topic ids are stored; labels are what the form shows. Keep both explicit. */
export const TOPICS = { shows: 'Show announcements', onsale: 'On-sale alerts', locations: 'Venue and location updates' };
export const TOPIC_IDS = Object.keys(TOPICS);

/** Exact consent text per version. The form shows the current text verbatim; tests check they match. */
export const CONSENT = {
  'ml-2027-01-01': 'Email only about the topics I picked. I confirm by the link we send, and every email has an unsubscribe link.',
  // What the pre-topic modal said. Old cached pages send no version and get this one.
  'legacy-modal-v1': 'Show announcements and on-sale alerts. Sent only when there is a show to announce.'
};
export const CURRENT_CONSENT = 'ml-2027-01-01';
export const LEGACY_TOPICS = ['shows', 'onsale'];

export const sha256 = (v) => createHash('sha256').update(String(v)).digest('hex');
export const normalizeEmail = (v) => clip(v, 200).toLowerCase();
export const emailKey = (email) => sha256(normalizeEmail(email));
export const consentHash = (version) => sha256(CONSENT[version]);
export const newSecret = () => randomBytes(32).toString('hex');
export const unsubKey = (token) => `nn:ml:unsub:${sha256(token)}`;
export const validSecret = (t) => typeof t === 'string' && /^[a-f0-9]{64}$/.test(t);
export const unsubscribePage = (token) => `${API_BASE}/unsubscribe.html#${token}`;
/** RFC 8058 one-click target for a List-Unsubscribe header (POST List-Unsubscribe=One-Click). */
export const oneClickUrl = (token) => `${API_BASE}/api/unsubscribe?t=${token}`;

/** Log-safe form of an address: never the address itself. */
export const redact = (email) => `sub_${emailKey(email).slice(0, 12)}`;

/** Topics from the form. Unknown ids are an error, not silently dropped. */
export function parseTopics(value, fallback) {
  if (value == null) return fallback ? [...fallback] : null;
  if (!Array.isArray(value)) return null;
  const ids = [...new Set(value.map((t) => String(t)))];
  if (!ids.length || ids.some((t) => !TOPIC_IDS.includes(t))) return null;
  return TOPIC_IDS.filter((t) => ids.includes(t));
}

/** Where the signup came from: page path, form id, UTM tags, referrer tag and event slug. No IP. */
export function provenance(b) {
  const utm = b && typeof b.utm === 'object' && b.utm ? b.utm : {};
  const path = clip(b.page, 120);
  return {
    page: /^\/[\w\-./#]*$/.test(path) ? path : '/',
    formId: tag(b.formId || 'news-form'),
    utm: { source: utmTag(utm.source), medium: utmTag(utm.medium), campaign: utmTag(utm.campaign) },
    referrer: tag(b.source),
    event: tag(b.event || '') === 'direct' ? '' : tag(b.event)
  };
}
const utmTag = (v) => (v == null || v === '' ? '' : tag(v));

export const union = (a, b) => TOPIC_IDS.filter((t) => (a || []).includes(t) || (b || []).includes(t));
export const minus = (a, b) => (a || []).filter((t) => !(b || []).includes(t));

export function pushHistory(record, entry) {
  record.history = [...(record.history || []), entry].slice(-HISTORY_MAX);
  return record;
}

/** Sendable topics honor suppression everywhere: a suppressed topic is never sendable. */
export function sendableTopics(record) {
  if (!record || record.status !== 'confirmed' || record.suppressed?.all) return [];
  return minus(record.topics, record.suppressed?.topics);
}
