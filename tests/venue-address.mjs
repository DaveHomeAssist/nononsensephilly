/*
  No street address in a public venue name.

    node tests/venue-address.mjs

  A venue field is the name people see on the event page, the calendar file, the structured data and
  the archive cards. A number followed by a street name and St, Ave, Rd and so on is an address, and
  addresses stay off public pages until Dave clears them. Fails if one is in data/events.json or in
  the generated calendar files and structured data.
*/
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STREET = /\b\d{1,6}\s+(?:[NSEW]\.?\s+)?(?:\d+(?:st|nd|rd|th)|[A-Za-z]+)(?:\s+[A-Za-z]+)?\s+(?:St|Street|Ave|Avenue|Rd|Road|Blvd|Boulevard|Dr|Drive|Ln|Lane|Way|Pl|Place|Ct|Court|Pkwy|Parkway|Hwy|Highway)\b\.?/i;

/* The pattern catches addresses and leaves real venue names alone. */
for (const bad of ['2437 S 24th St', '319 N 11th St', '12 Main Street', '1500 Spring Garden Ave']) assert.match(bad, STREET, bad + ' should match');
for (const ok of ['The Arts Loft', 'South Philly', 'Rooftop 5', '21+ doors 11:45 PM', 'Wed, Dec 30, 2026']) assert.doesNotMatch(ok, STREET, ok + ' should not match');

const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/events.json'), 'utf8'));
let n = 0;
for (const e of data.events) {
  const v = e.venue || {};
  for (const field of ['name', 'area']) {
    if (v[field]) { n++; assert.doesNotMatch(v[field], STREET, e.slug + ': venue ' + field + ' "' + v[field] + '" looks like a street address'); }
  }
}

function walk(dir, out = []) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}
const names = new Set(data.events.map((e) => e.venue && e.venue.name).filter(Boolean));
let files = 0;
for (const f of walk(path.join(ROOT, 'events'))) {
  if (!f.endsWith('.ics')) continue;
  files++;
  const loc = (fs.readFileSync(f, 'utf8').match(/^LOCATION:(.*)$/m) || [])[1] || '';
  assert.doesNotMatch(loc, STREET, path.relative(ROOT, f) + ': LOCATION "' + loc + '" looks like a street address');
}
for (const f of ['index.html', 'events/index.html', ...data.events.map((e) => 'events/' + e.slug + '/index.html')]) {
  const html = fs.readFileSync(path.join(ROOT, f), 'utf8');
  for (const m of html.matchAll(/"location":\{"@type":"Place","name":"([^"]*)"/g)) {
    files++;
    assert.doesNotMatch(m[1], STREET, f + ': structured-data location "' + m[1] + '" looks like a street address');
  }
}
console.log('Venue names: ' + n + ' fields, ' + files + ' calendar and structured-data places, none look like a street address (' + names.size + ' venues)');

