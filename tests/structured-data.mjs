/*
  Structured data checks for the generated pages, the fields Google Search Console reads.

    node tests/structured-data.mjs

  1. The pages in the repo: every JSON-LD block parses, every event carries the fields the
     data supports, set-time rows ("Doors", "Close") never become performers, and nothing
     is marked as a Product without a sale offer (the rentals gear is a rental Service).
  2. A scratch copy with ticket tiers and an on-sale time added to one show: the build turns
     them into offers with price, priceCurrency and validFrom, and adds no price of its own.
*/
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKIP = new Set(['.git', 'node_modules', 'vendor', 'scores-api', 'ford', 'flyer-kit']);

function htmlFiles(dir, out = []) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(f.name)) continue;
    const p = path.join(dir, f.name);
    if (f.isDirectory()) htmlFiles(p, out); else if (f.name.endsWith('.html')) out.push(p);
  }
  return out;
}
function nodes(o, out = []) {
  if (Array.isArray(o)) o.forEach((x) => nodes(x, out));
  else if (o && typeof o === 'object') { if (o['@type']) out.push(o); Object.values(o).forEach((v) => nodes(v, out)); }
  return out;
}
function ldNodes(root) {
  const found = [];
  for (const file of htmlFiles(root)) {
    const html = fs.readFileSync(file, 'utf8');
    const re = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g;
    let m;
    while ((m = re.exec(html))) {
      let data;
      try { data = JSON.parse(m[1]); } catch (err) { throw new Error(`${path.relative(root, file)}: JSON-LD does not parse (${err.message})`); }
      for (const n of nodes(data)) found.push({ file: path.relative(root, file), node: n });
    }
  }
  return found;
}
const isEvent = (n) => [].concat(n['@type']).some((t) => /Event$/.test(t)) && n.startDate;
const offersOf = (n) => [].concat(n.offers || []);

/* ---------- 1. The pages as built ---------- */
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/events.json'), 'utf8'));
const bySlug = new Map(data.events.map((e) => [e.slug, e]));
const all = ldNodes(ROOT);
let events = 0;
for (const { file, node } of all) {
  const types = [].concat(node['@type']);
  if (types.includes('Product')) {
    assert.ok(node.offers || node.review || node.aggregateRating, `${file}: Product "${node.name}" has no offers, review or aggregateRating`);
  }
  if (!isEvent(node)) continue;
  events++;
  for (const k of ['name', 'startDate', 'location', 'organizer', 'eventStatus', 'image', 'description', 'url']) {
    assert.ok(node[k], `${file}: event "${node.name}" is missing ${k}`);
  }
  for (const p of [].concat(node.performer || [])) {
    assert.ok(!/^(doors|close|open decks|tba|tbd)$/i.test(p.name), `${file}: "${p.name}" is listed as a performer of "${node.name}"`);
  }
  const slug = (node.url || '').match(/\/events\/([^/]+)\/$/)?.[1];
  const e = bySlug.get(slug);
  assert.ok(e, `${file}: event "${node.name}" has no record in data/events.json`);
  if (e.end || /^\d{4}-\d{2}-\d{2}$/.test(e.start)) assert.ok(node.endDate, `${file}: "${node.name}" has an end in data/events.json but no endDate`);
  if ((e.lineup || []).some((a) => !/^(tba|tbd|mystery)/i.test(a))) assert.ok(node.performer, `${file}: "${node.name}" has a lineup but no performer`);
  const offers = offersOf(node);
  if (e.ticketUrl) assert.ok(offers.length, `${file}: "${node.name}" has a ticket link but no offers`);
  for (const o of offers) {
    if (o.price !== undefined) {
      assert.equal(o.priceCurrency, 'USD', `${file}: "${node.name}" offer has a price but no currency`);
      assert.ok((e.tiers || []).some((t) => t.price === o.price), `${file}: "${node.name}" offer price ${o.price} is not in data/events.json`);
    }
  }
}
assert.ok(events > 0, 'no events found in the generated pages');
console.log(`Pages: ${all.length} structured data items, ${events} events checked`);

/* ---------- 2. Tiers and on-sale time reach the offers ---------- */
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nn-ld-'));
try {
  for (const f of fs.readdirSync(ROOT)) {
    if (f === '.git' || f === 'node_modules') continue;
    fs.cpSync(path.join(ROOT, f), path.join(tmp, f), { recursive: true });
  }
  const copy = JSON.parse(fs.readFileSync(path.join(tmp, 'data/events.json'), 'utf8'));
  const show = copy.events.find((e) => e.start && (e.lineup || []).length);
  show.ticketUrl = show.ticketUrl || 'https://tickets.example/show';
  show.onSaleFrom = '2026-01-01T12:00:00-05:00';
  show.tiers = [{ name: 'General Admission', price: 25 }, { name: 'Free RSVP', price: 0 }, { name: 'Door', perks: ['No price set'] }];
  fs.writeFileSync(path.join(tmp, 'data/events.json'), JSON.stringify(copy, null, 2));
  execFileSync(process.execPath, [path.join(tmp, 'tools/build.mjs')], { cwd: tmp, stdio: 'pipe' });

  const page = ldNodes(tmp).find(({ file, node }) => file === `events/${show.slug}/index.html` && isEvent(node));
  assert.ok(page, `scratch build: no event data on /events/${show.slug}/`);
  const offers = offersOf(page.node);
  assert.deepEqual(offers.map((o) => o.price), [25, 0], 'scratch build: offers should carry exactly the priced tiers');
  for (const o of offers) {
    assert.equal(o.priceCurrency, 'USD');
    assert.equal(o.validFrom, show.onSaleFrom);
    assert.equal(o.url, show.ticketUrl);
    assert.match(o.availability, /^https:\/\/schema\.org\/(InStock|SoldOut)$/);
  }
  const artistCopies = ldNodes(tmp).filter(({ file, node }) => file.startsWith('artists/') && isEvent(node) && node.url.endsWith(`/events/${show.slug}/`));
  assert.ok(artistCopies.length, 'scratch build: artist pages should carry the show');
  for (const { node } of artistCopies) assert.deepEqual(offersOf(node).map((o) => o.price), [25, 0], 'artist page copy of the show should match its event page');
  console.log(`Scratch build: tiers on ${show.slug} became ${offers.length} offers with price, currency and validFrom`);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
