/*
  Structured data checks for the generated pages, the fields Google Search Console reads.

    node tests/structured-data.mjs

  1. The pages in the repo: every JSON-LD block parses, every event carries the fields the
     data supports, set-time rows ("Doors", "Close") never become performers, and nothing
     is marked as a Product without a sale offer (the rentals gear is a rental Service).
     Past shows, including The Legend of Delta and its artist-page copies, never advertise
     InStock tickets.
  2. A scratch copy with ticket tiers and an on-sale time added to the upcoming show:
     the build turns them into offers with price, priceCurrency and validFrom, and adds
     no price of its own. The past show that already has a ticket link has no InStock
     offer on its event page or artist pages.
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
function ended(e, now = new Date()) {
  if (e.end) return new Date(e.end) < now;
  const base = e.start || e.sortDate;
  if (!base) return false;
  const d = new Date(base.length === 10 ? base + 'T12:00:00-05:00' : base);
  d.setUTCDate(d.getUTCDate() + 1);
  return d < now;
}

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
  if (e.ticketUrl && !ended(e)) assert.ok(offers.length, `${file}: "${node.name}" has a ticket link but no offers`);
  for (const o of offers) {
    if (o.price !== undefined) {
      assert.equal(o.priceCurrency, 'USD', `${file}: "${node.name}" offer has a price but no currency`);
      assert.ok((e.tiers || []).some((t) => t.price === o.price), `${file}: "${node.name}" offer price ${o.price} is not in data/events.json`);
    }
  }
}
assert.ok(events > 0, 'no events found in the generated pages');

/* An appearance credit is never authorization to represent or book a performer. */
const artistPages = htmlFiles(path.join(ROOT, 'artists')).filter(f => f !== path.join(ROOT, 'artists', 'index.html'));
assert.ok(artistPages.length > 0);
for (const file of artistPages) {
  const html = fs.readFileSync(file, 'utf8');
  assert.match(html, /Appearance credits only, not a booking or representation listing/);
  assert.doesNotMatch(html, /href=["']\/#book\/|data-umami-event=["']artist-book|data-book-artist|>Book [^<]+<|artist booking in Philadelphia/i);
}
const homepage = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
assert.doesNotMatch(homepage, /data-book-artist|artist-book["']|>Book ['"+]|booking artists\.|artist booking in Philadelphia|Artists and rooms/i);
assert.match(homepage, /appearance credits, not a booking roster/i);
assert.match(homepage, /Appearance credits only, not a booking or representation listing/);
assert.match(homepage, /if\(AR\[b\[1\]\]\) openArtist\(b\[1\]\)/);
assert.match(homepage, /<option value="Booking &amp; Talent">Event inquiries<\/option>/);
console.log(artistPages.length + ' generated artist credit pages have no booking calls to action');

/* Past shows must not advertise available tickets, including copies on artist pages and Home. */
function copiesOf(slug) {
  return all.filter(({ node }) => isEvent(node) && (node.url || '').endsWith(`/events/${slug}/`));
}
const deltaFiles = new Set(copiesOf('legend-of-delta-2026').map(({ file }) => file));
assert.ok(deltaFiles.has('events/legend-of-delta-2026/index.html'), 'legend-of-delta-2026 event page is missing structured data');
for (const slug of ['acidic-dreams', 'double-vision', 'illixir', 'neuromancy']) {
  assert.ok(deltaFiles.has(`artists/${slug}/index.html`), `artists/${slug}/ is missing the Legend of Delta event`);
}
for (const { file, node } of all) {
  if (!isEvent(node)) continue;
  const slug = (node.url || '').match(/\/events\/([^/]+)\/$/)?.[1];
  const e = bySlug.get(slug);
  if (!e || !ended(e)) continue;
  for (const o of offersOf(node)) {
    assert.notEqual(o.availability, 'https://schema.org/InStock', `${file}: past event "${node.name}" still advertises InStock tickets`);
  }
}
const afterjinx = copiesOf('afterjinx-2026');
assert.ok(afterjinx.some(({ file }) => file === 'events/afterjinx-2026/index.html'), 'afterjinx-2026 event page is missing structured data');
const afterjinxData = bySlug.get('afterjinx-2026');
/* Organizer's December 30 lineup update, with FREQ replaced by Primordial Archetype (Dave confirmed the 3:30 slot on Jan 2). Keep the private venue out of publication. */
const expectedAfterjinxSets = [
  ['11:45', 'Quackz'], ['12:45', 'illGmusic'], ['1:45', 'DusteeHD'],
  ['2:30', 'Figmvnt + Friends'], ['3:30', 'Primordial Archetype'], ['4:30', 'ILLIXIR'],
  ['5:15', 'Gröot'], ['6:00', 'Close']
];
assert.deepEqual(afterjinxData.nights[0].sets, expectedAfterjinxSets);
assert.deepEqual(afterjinxData.lineup, expectedAfterjinxSets.slice(0, -1).map(s => s[1]));
assert.equal(afterjinxData.venue.public, false);
assert.equal(afterjinxData.venue.name, undefined);
assert.equal(afterjinxData.venue.streetAddress, undefined);
assert.equal(afterjinxData.status, 'past');
assert.equal(afterjinxData.addressRequest, false);
for (const { file, node } of afterjinx) {
  assert.equal(node.location.address.streetAddress, undefined, file);
  assert.doesNotMatch(JSON.stringify(node), /Revolution Field House|6900 Elmwood/i, file);
}
const eventHtml = fs.readFileSync(path.join(ROOT, 'events/afterjinx-2026/index.html'), 'utf8');
assert.doesNotMatch(eventHtml, /data-address-request|Request address|Get the venue address/);
const renderedSets = [...eventHtml.matchAll(/<li><time>([^<]+)<\/time><span>([\s\S]*?)<\/span><\/li>/g)]
  .map(m => [m[1], m[2].replace(/<[^>]+>/g, '').replaceAll('&amp;', '&')]);
assert.deepEqual(renderedSets, expectedAfterjinxSets);
assert.doesNotMatch(eventHtml, /Producer Contest Winner|Trowl|Tickets \$30|\bFREQ\b/);

if (afterjinxData && !ended(afterjinxData)) {
  assert.ok(afterjinx.some(({ file }) => file === 'index.html'), 'Home is missing the AfterJinx 2026 event');
}
/* AfterJinx 2026 links to the current Posh price instead of publishing a stale tier: every copy carries one unpriced InStock offer. Once it ends it must carry none. */
for (const { file, node } of afterjinx) {
  const offers = offersOf(node);
  if (afterjinxData && ended(afterjinxData)) { assert.equal(offers.length, 0, `${file}: AfterJinx 2026 has ended and should have no offers`); continue; }
  assert.equal(offers.length, 1, `${file}: AfterJinx 2026 should carry its one ticket offer`);
  assert.equal(offers[0].availability, 'https://schema.org/InStock', `${file}: AfterJinx 2026 offer should be InStock`);
  assert.equal(offers[0].price, undefined, `${file}: AfterJinx 2026 should not assert an unverified ticket price`);
  assert.equal(offers[0].priceCurrency, undefined, `${file}: AfterJinx 2026 should not assert currency without a price`);
  assert.equal(offers[0].url, 'https://posh.vip/e/afterjinx-2026', `${file}: AfterJinx 2026 offer should link to Posh`);
}
console.log(`Pages: ${all.length} structured data items, ${events} events checked; past events have no InStock offers`);

/* ---------- 2. Tiers and on-sale time reach the offers ---------- */
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nn-ld-'));
try {
  for (const f of fs.readdirSync(ROOT)) {
    if (f === '.git' || f === 'node_modules') continue;
    fs.cpSync(path.join(ROOT, f), path.join(tmp, f), { recursive: true });
  }
  const copy = JSON.parse(fs.readFileSync(path.join(tmp, 'data/events.json'), 'utf8'));
  /* Date the scratch copy into the future so the offers path does not depend on the wall clock. */
  const show = copy.events.find((e) => e.slug === 'afterjinx-2026');
  assert.ok(show, 'scratch build: afterjinx-2026 is missing from data/events.json');
  show.start = '2099-06-01T22:00:00-04:00';
  show.end = '2099-06-02T03:00:00-04:00';
  show.status = 'on-sale';
  show.addressRequest = true;
  show.ticketUrl = 'https://tickets.example/show';
  show.onSaleFrom = '2026-01-01T12:00:00-05:00';
  show.tiers = [{ name: 'General Admission', price: 25 }, { name: 'Free RSVP', price: 0 }, { name: 'Door', perks: ['No price set'] }];
  fs.writeFileSync(path.join(tmp, 'data/events.json'), JSON.stringify(copy, null, 2));
  execFileSync(process.execPath, [path.join(tmp, 'tools/build.mjs')], { cwd: tmp, stdio: 'pipe' });

  const activeHtml = fs.readFileSync(path.join(tmp, 'events/afterjinx-2026/index.html'), 'utf8');
  assert.match(activeHtml, /data-address-request/);
  assert.match(activeHtml, /type="email"/);
  const built = ldNodes(tmp);
  const page = built.find(({ file, node }) => file === `events/${show.slug}/index.html` && isEvent(node));
  assert.ok(page, `scratch build: no event data on /events/${show.slug}/`);
  const offers = offersOf(page.node);
  assert.deepEqual(offers.map((o) => o.price), [25, 0], 'scratch build: offers should carry exactly the priced tiers');
  for (const o of offers) {
    assert.equal(o.priceCurrency, 'USD');
    assert.equal(o.validFrom, show.onSaleFrom);
    assert.equal(o.url, show.ticketUrl);
    assert.match(o.availability, /^https:\/\/schema\.org\/(InStock|SoldOut)$/);
  }
  const homeCopy = built.find(({ file, node }) => file === 'index.html' && isEvent(node) && (node.url || '').endsWith(`/events/${show.slug}/`));
  assert.ok(homeCopy, 'scratch build: Home should carry the upcoming show');
  assert.deepEqual(offersOf(homeCopy.node).map((o) => o.price), [25, 0], 'Home copy of the upcoming show should match its event page');
  console.log(`Scratch build: tiers on ${show.slug} became ${offers.length} offers with price, currency and validFrom`);

  /* A past show that already has a ticket link must not advertise InStock tickets. */
  const pastSlug = 'legend-of-delta-2026';
  const pastFiles = ['events/legend-of-delta-2026/index.html', 'artists/acidic-dreams/index.html', 'artists/double-vision/index.html', 'artists/illixir/index.html', 'artists/neuromancy/index.html'];
  const pastNodes = built.filter(({ file, node }) => isEvent(node) && (node.url || '').endsWith(`/events/${pastSlug}/`));
  for (const file of pastFiles) {
    assert.ok(pastNodes.some((x) => x.file === file), `scratch build: ${file} is missing the past show`);
  }
  for (const { file, node } of pastNodes) {
    for (const o of offersOf(node)) {
      assert.notEqual(o.availability, 'https://schema.org/InStock', `${file}: past scratch show still advertises InStock tickets`);
    }
  }
  console.log(`Scratch build: past ${pastSlug} has no InStock offers on ${pastNodes.length} pages`);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

await import("./address-request.mjs");
