#!/usr/bin/env node
/*
  Rebuilds the generated parts of the site from data/*.json.

    node tools/build.mjs          update index.html, events/<slug>/ pages, sitemap.xml, robots.txt
    node tools/build.mjs --og     also render media/og/<slug>.jpg share images (needs Playwright)
    node tools/build.mjs --check  fail if any published image still carries EXIF data (GPS included)

  index.html stays hand-editable. Only the blocks between <!-- nn:name --> and <!-- /nn:name -->
  are rewritten, so edit the data files, not those blocks.
*/
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://nononsensephilly.com';
const args = new Set(process.argv.slice(2));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const write = (p, s) => { fs.mkdirSync(path.dirname(path.join(ROOT, p)), { recursive: true }); fs.writeFileSync(path.join(ROOT, p), s); };

const eventsData = JSON.parse(read('data/events.json'));
const artistsData = JSON.parse(read('data/artists.json'));
const rentalsData = JSON.parse(read('data/rentals.json'));

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const CAT = { afterparty: 'Afterparty', club: 'Club Night', outdoor: 'Outdoor', booking: 'Event Production', private: 'Private Event' };
const STATUS = { announced: 'Announced', 'on-sale': 'On sale', 'sold-out': 'Sold out', cancelled: 'Cancelled', past: 'Past' };

/* ---------- Events ---------- */
function endOf(e) {
  if (e.end) return new Date(e.end);
  const base = e.start || e.sortDate;
  if (!base) return null;
  const d = new Date(base.length === 10 ? base + 'T12:00:00-05:00' : base);
  d.setUTCDate(d.getUTCDate() + 1);
  return d;
}
function phase(e, now = new Date()) {
  if (e.status === 'cancelled') return 'cancelled';
  const end = endOf(e);
  if (end && end < now) return 'past';
  return e.status || 'announced';
}
const sortKey = (e) => e.start || e.sortDate || '';
const events = eventsData.events.slice().sort((a, b) => sortKey(b).localeCompare(sortKey(a)));
const yearOf = (e) => (e.start || e.sortDate || '').slice(0, 4);
const where = (e) => (e.venue && e.venue.public && e.venue.name) ? e.venue.name : (e.venue && e.venue.area) || '';
const flyerCard = (e) => `media/flyers/${e.flyer}-card.webp`;
const flyerFull = (e) => `media/flyers/${e.flyer}.webp`;
/* Search snippets: cut at a word boundary so descriptions never end mid-name. */
const clip = (s, n = 155) => s.length <= n ? s : s.slice(0, n).replace(/[\s,;·]+\S*$/, '').replace(/[\s,;·]+$/, '') + '…';
const fitTitle = (t, n = 65) => [`${t} · No Nonsense Collective`, `${t} · No Nonsense`, t].find((x) => x.length <= n) || t;

/* ---------- Artists: names on flyers resolve to one record ---------- */
const artists = artistsData.artists;
const byKey = new Map();
const keyOf = (s) => s.toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]/g, '');
for (const a of artists) {
  byKey.set(keyOf(a.name), a);
  for (const al of a.aliases || []) byKey.set(keyOf(al), a);
}
/* "Acidic Dreams b2b Tethra64" -> [{text:'Acidic Dreams', artist}, {text:' b2b '}, {text:'Tethra64', artist}] */
function splitAct(act) {
  const out = [];
  for (const part of act.split(/(\s+b2b\s+|\s+feat\.\s+|\s+x\s+)/i)) {
    if (!part) continue;
    if (/^\s+(b2b|feat\.|x)\s+$/i.test(part)) { out.push({ text: part }); continue; }
    const m = part.match(/^(.*?)(\s*\(.*\))?$/);
    const a = byKey.get(keyOf(m[1]));
    out.push({ text: m[1], artist: a ? a.slug : null });
    if (m[2]) out.push({ text: m[2] });
  }
  return out;
}
const actsOf = (e) => [...(e.lineup || []), ...((e.nights || []).flatMap((n) => (n.sets || []).map((s) => s[1])))];
const showsByArtist = new Map();
for (const e of events) {
  const seen = new Set();
  for (const act of actsOf(e)) for (const seg of splitAct(act)) if (seg.artist) seen.add(seg.artist);
  for (const slug of seen) { if (!showsByArtist.has(slug)) showsByArtist.set(slug, []); showsByArtist.get(slug).push(e.slug); }
}
/* A project's shows count for its members too. */
for (const a of artists) for (const m of a.members || []) {
  const list = showsByArtist.get(m) || [];
  for (const s of showsByArtist.get(a.slug) || []) if (!list.includes(s)) list.push(s);
  showsByArtist.set(m, list);
}
for (const [slug, list] of showsByArtist) list.sort((x, y) => sortKey(events.find((e) => e.slug === y)).localeCompare(sortKey(events.find((e) => e.slug === x))));
const unknown = new Set();
for (const e of events) for (const act of actsOf(e)) for (const seg of splitAct(act)) if (seg.artist === null && !/^(doors|open decks|close|mystery headliner)$/i.test(seg.text.trim())) unknown.add(seg.text);
const gaps = [];
for (const e of events) {
  if (!e.start) gaps.push(`${e.slug}: no date with a year (start is empty)`);
  if (phase(e) === 'on-sale' && !(e.lineup || []).length && !e.lineupNote) gaps.push(`${e.slug}: on sale but no lineup`);
  if (phase(e) === 'on-sale' && !e.ticketUrl) gaps.push(`${e.slug}: on sale but no ticketUrl`);
}
if (gaps.length) console.warn(`Content gaps (${gaps.length}):\n  ` + gaps.join('\n  '));
if (unknown.size) console.warn('Names on lineups with no artist record:', [...unknown].join(', '));

function actHTML(act, linkMode) {
  return splitAct(act).map((seg) => {
    if (!seg.artist) return esc(seg.text);
    if (linkMode === 'page') return `<a href="/#artist/${seg.artist}">${esc(seg.text)}</a>`;
    return `<button type="button" class="nn-artist-link" data-artist="${seg.artist}">${esc(seg.text)}</button>`;
  }).join('');
}

/* ---------- index.html blocks ---------- */
function doorLine(e) {
  return e.door && e.door.age ? `<li>${esc(e.door.age)}</li>` : '';
}
/* Announced but not on sale: say so, say what the mailing list sends, and how to ask about access. */
/* This is a transactional request, not mailing-list consent. */
const canRequestAddress = (e) => e.addressRequest && !['past', 'cancelled'].includes(phase(e));
const addressLink = (e) => canRequestAddress(e) ? '<a class="text-link" href="/events/' + e.slug + '/#venue-address">Get venue address</a>' : '';
const addressForm = (e) => canRequestAddress(e) ? `<section id="venue-address" class="venue-address"><h2>Get the venue address</h2><p>Enter your email and the event team will reply with the address and arrival details. This is not a mailing-list signup.</p><form data-address-request action="mailto:nononsensephl@gmail.com" method="post" enctype="text/plain"><label for="venue-email">Email address</label><input id="venue-email" name="email" type="email" autocomplete="email" required maxlength="200"><input type="hidden" name="request" value="AfterJinx 2026 venue address"><div hidden><label for="venue-website">Leave blank</label><input id="venue-website" name="website" tabindex="-1" autocomplete="off"></div><button type="submit" class="btn">Request address</button><p data-address-status role="status" aria-live="polite"></p></form><p><a href="mailto:nononsensephl@gmail.com?subject=AfterJinx%202026%20venue%20address">Email the event team directly</a> if the form is unavailable.</p></section>` : '';
const ADDRESS_STYLE = '.venue-address{padding:14px;border:1px solid var(--border);border-radius:12px;margin:16px 0}.venue-address h2{margin-top:0}.venue-address label{display:block;margin-bottom:6px}.venue-address input[type=email]{display:block;width:100%;max-width:100%;padding:10px 12px;border-radius:8px;border:1px solid var(--border);background:var(--surface);color:var(--text);font:inherit}.venue-address button{border:0;cursor:pointer}.venue-address [data-address-status]{overflow-wrap:anywhere}';
const icsHref = (e) => `events/${e.slug}/${e.slug}.ics`;
/* A public venue is already named on the page, so the mailing list has no venue or address left to send. */
const dropLine = (e) => {
  if (!(e.venue && e.venue.public && e.venue.name)) return 'The mailing list gets the venue and lineup, then the on-sale link.';
  return (e.lineup || []).length ? 'The mailing list gets the on-sale link first.' : 'The mailing list gets the lineup first, then the on-sale link.';
};
function announcedLines(e, ph) {
  if (ph !== 'announced') return '';
  const access = e.venue && e.venue.public
    ? 'Access: ask us about stairs, seating or step-free entry before the show.'
    : 'Access: stairs, seating and step-free entry are confirmed when the venue is. Need something specific? Ask before the show.';
  return `<p class="ev-note"><b>Announced, not on sale.</b> ${dropLine(e)}</p><p class="ev-access">${access} <a href="#contact" data-go="contact">Contact us</a>.</p>`;
}
function eventCard(e, ph) {
  const lineupText = (e.lineup || []).filter((x) => !/mystery/i.test(x)).slice(0, 6);
  const more = (e.lineup || []).length > 6 || e.lineupNote;
  const statusPill = ph === 'past' ? '' : `<span class="ev-state ev-state--${ph}">${STATUS[ph]}</span>`;
  const tickets = (ph === 'on-sale' && e.ticketUrl) ? `<a class="btn btn-primary ev-tix" href="${esc(e.ticketUrl)}" target="_blank" rel="noopener noreferrer" data-umami-event="ticket-click" data-umami-event-event="${e.slug}">Tickets</a>`
    : (ph !== 'past' && ph !== 'cancelled') ? '<button type="button" class="text-link ev-tix" data-open-news>Join the mailing list</button>' : '';
  const vids = (e.videos || []).length ? `<li class="ev-has">▶ ${e.videos.length} video${e.videos.length > 1 ? 's' : ''}</li>` : '';
  const sets = (e.nights || []).some((n) => (n.sets || []).length) ? '<li class="ev-has">Set times</li>' : '';
  return `            <article class="card" data-cat="${e.category}" data-year="${yearOf(e)}" data-event="${e.slug}" data-phase="${ph}">
              <button type="button" class="card-open" data-event-open="${e.slug}" aria-label="${esc(e.title)}: flyer, lineup, and details"><img class="thumb" src="${flyerCard(e)}" alt="${esc(e.title)} flyer" width="720" height="900" loading="lazy" decoding="async"></button>
              <div class="card-body">
                <p class="badge badge-${e.category}">${CAT[e.category]}</p>${statusPill}
                <h3>${esc(e.title)}</h3>
                <p class="event-meta">${e.start || e.sortDate ? `<time datetime="${esc((e.start || e.sortDate).slice(0, 10))}">${esc(e.dateLabel)}</time>` : esc(e.dateLabel)} · ${esc(where(e))}</p>${e.notice ? `\n                <p class="ev-notice">${esc(e.notice)}</p>` : ''}
                <p>${esc(e.summary)}${lineupText.length ? ` ${esc(lineupText.join(', '))}${more ? ', and more' : ''}.` : ''}</p>
                <ul class="door-chips">${doorLine(e)}${sets}${vids}</ul>${announcedLines(e, ph) ? `
                ${announcedLines(e, ph)}` : ''}
                <div class="card-links">${tickets}${addressLink(e)}${ph !== 'past' && ph !== 'cancelled' && e.start ? `<a class="text-link" href="${icsHref(e)}" download data-umami-event="add-to-calendar" data-umami-event-event="${e.slug}">Add to calendar</a>` : ''}<button type="button" class="text-link" data-event-open="${e.slug}">Lineup + details</button><a class="text-link" href="events/${e.slug}/">Event page</a></div>
              </div>
            </article>`;
}

const now = new Date();
/* Shared by the home graph, event pages and artist pages, so every copy of an event's structured data matches. */
const ORG_ID = `${SITE}/#org`;
const eventUrl = (e) => `${SITE}/events/${e.slug}/`;
/* Prices in data/events.json are US dollars, as on the Tickets panel. Declared here because the Home graph calls eventLd before the later helper block runs. */
const PRICE_CURRENCY = 'USD';
/* Placeholder lineup names that are not performers. */
const NOT_A_PERFORMER = /^(tba|tbd|tbc|mystery|special guest|more)\b/i;
/* Guests with one show and no links stay in the on-site sheet; a page for them would be thin. */
const hasArtistPage = (a) => a.role !== 'guest' || (showsByArtist.get(a.slug) || []).length >= 2 || (a.links || []).length > 0;
const upcoming = events.filter((e) => !['past', 'cancelled'].includes(phase(e, now))).sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
const archive = events.filter((e) => !upcoming.includes(e));
const next = upcoming[0] || null;

const blocks = {};
blocks['event-cards'] = '\n' + archive.map((e) => eventCard(e, phase(e, now))).join('\n') + '\n            ';
blocks['upcoming'] = '\n' + (upcoming.length
  ? `          <div class="event-grid ev-up-grid">\n${upcoming.map((e) => eventCard(e, phase(e, now))).join('\n')}\n          </div>`
  : `          <div class="ev-empty"><p><b>Nothing on sale right now.</b> The next show goes to the mailing list first, then Instagram.</p><button type="button" class="btn btn-primary" data-open-news>Join the mailing list</button></div>`) + '\n          ';

const years = [...new Set(archive.map(yearOf).filter(Boolean))].sort().reverse();
blocks['event-years'] = '\n' + [`<option value="all">All years</option>`, ...years.map((y) => `<option value="${y}">${y}</option>`)].map((o) => '              ' + o).join('\n') + '\n            ';

/* Recaps lead; set visuals and streams follow. */
const recapItems = [
  ...(eventsData.recaps || []).map((v) => ({ ...v, eventTitle: v.note || '' })),
  ...events.flatMap((e) => (e.videos || []).map((v) => ({ ...v, event: e.slug, eventTitle: e.title })))
];
blocks['recaps'] = '\n' + recapItems.map((v) => `            <li><button type="button" class="rc-item" data-video="${esc(v.youtube)}" data-video-title="${esc(v.title)}"><img src="https://i.ytimg.com/vi/${esc(v.youtube)}/hqdefault.jpg" alt="" width="480" height="360" loading="lazy" decoding="async" onerror="this.style.visibility='hidden'"><span class="rc-play" aria-hidden="true">▶</span><b>${esc(v.title)}</b><small>${esc(v.eventTitle)}</small></button></li>`).join('\n') + '\n          ';

const members = artists.filter((a) => a.role === 'member');
blocks['members'] = '\n' + members.map((a) => {
  const shows = (showsByArtist.get(a.slug) || []).map((s) => events.find((e) => e.slug === s).title);
  const links = (a.links || []).map((l) => `<a class="text-link" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label)}</a>`).join('');
  return `            <article class="artist">
              <div class="who"><div class="avatar" aria-hidden="true">${esc(a.initials)}</div><div><div class="name">${esc(a.name.toUpperCase())}</div><div class="role">Collective member</div></div></div>
              <p>${esc(a.bio)}${shows.length ? ` On the bill for ${esc(shows.slice(0, 4).join(', '))}${shows.length > 4 ? `, and ${shows.length - 4} more` : ''}.` : ''}</p>
              <div class="card-links"><button type="button" class="text-link" data-artist="${a.slug}">${shows.length} show${shows.length === 1 ? '' : 's'} + links</button>${links}</div>
            </article>`;
}).join('\n') + '\n          ';
const guests = artists.filter((a) => a.role === 'guest').sort((a, b) => (showsByArtist.get(b.slug) || []).length - (showsByArtist.get(a.slug) || []).length || a.name.localeCompare(b.name));
blocks['guests'] = '\n' + guests.map((a) => {
  const n = (showsByArtist.get(a.slug) || []).length;
  return `              <li><button type="button" data-artist="${a.slug}">${esc(a.name)}<small>${n}</small></button></li>`;
}).join('\n') + '\n            ';

blocks['rental-zones'] = '\n' + rentalsData.zones.map((z, i) => `            <button type="button" class="rig-zone rental-filter" data-rental-filter="${z.id}" aria-pressed="${i === 0}"><span class="ref">${z.ref}</span><b>${esc(z.name)}</b><small>${esc(z.sub)}</small></button>`).join('\n') + '\n          ';
/* Optional "From $X" line. Only shows when the case in data/rentals.json carries priceFrom. */
const priceLine = (c) => Number.isFinite(c.priceFrom) && c.priceFrom > 0 ? `From $${c.priceFrom.toLocaleString('en-US')}${c.priceUnit ? ' ' + c.priceUnit : ''}` : '';
blocks['rental-cases'] = '\n' + rentalsData.cases.map((c) => {
  const first = c.zone === rentalsData.zones[0].id;
  const addon = c.addon ? `\n              <button type="button" class="case-addon rental-add" data-rental="${esc(c.addon.name)}" data-addon data-umami-event="rental-add" data-umami-event-package="${esc(c.addon.name)}">+ ${esc(c.addon.label)} <span>tech required</span></button>` : '';
  return `            <article class="rental-card" data-rental-cat="${c.zone}"${first ? '' : ' hidden'}>
              <div class="case-top"><span class="case-code" aria-hidden="true">${esc(c.code)}</span><span class="case-ref">${esc(c.ref)}</span></div>
              <h3>${esc(c.name)}</h3>
              <p>${esc(c.blurb)}</p>${priceLine(c) ? `\n              <p class="case-price">${esc(priceLine(c))}</p>` : ''}
              <ul class="case-specs">${c.chips.map((x) => `<li>${esc(x)}</li>`).join('')}<li class="case-spec-li"><button type="button" class="case-spec" data-spec="${esc(c.name)}" aria-label="Full gear list: ${esc(c.name)}">Full spec</button></li></ul>
              <button type="button" class="btn case-add rental-add" data-rental="${esc(c.name)}" data-umami-event="rental-add" data-umami-event-package="${esc(c.name)}">Add to manifest</button>${addon}
            </article>`;
}).join('\n') + '\n          ';

/* Hero line and map X, pre-rendered for no-JS visitors. The page re-checks them against the clock. */
blocks['hero-next'] = next
  ? `<p class="nn-next" data-next><i class="nn-next-dot"></i><b>${esc(STATUS[phase(next, now)])}</b> <span class="nn-next-long">${esc(next.title)} · ${esc(next.dateLabel)} · ${esc(where(next))}</span><span class="nn-next-short">${esc(next.title)} · ${esc(next.dateLabel.replace(/, \d{4}$/, ''))}</span></p>`
  : `<p class="nn-next is-quiet" data-next><i class="nn-next-dot"></i><b>Next show</b> <span>Announced to the mailing list first</span></p>`;

/* ---------- Home: logistics first ----------
   The home screen leads with the next show as a door sheet (date, doors, age, venue, price, tickets),
   then the rest of the calendar, the series, artists, rentals, the gear guide, video and the mailing list.
   Every fact comes from data/*.json. Anything the data doesn't carry reads TBA; nothing is invented. */
const TZ = 'America/New_York';
const clock = (iso) => iso && iso.length > 10 ? new Date(iso).toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).replace(':00', '') : '';
const SERIES = [
  /* Lines are trimmed from each series' own event summaries in data/events.json. */
  { name: 'AfterJinx', match: /^afterjinx/, line: 'Unofficial HiJinx afters.' },
  { name: 'AfterBreak', match: /^afterbreak/, line: 'Unofficial Breakaway Philly afters, midnight to sunrise.' },
  { name: 'Endpoint Connections', match: /^endpoint-connections/, line: 'After-hours with Unpopular Opinion.' },
  { name: 'Park Rave', match: /^park-rave/, line: 'Free multi-genre park raves. Open decks and vendors.' },
  { name: 'Rooftop Nonsense', match: /^rooftop-nonsense/, line: 'Rooftop nights. The 2025 edition was free with RSVP.' }
];
const gearCount = fs.readdirSync(path.join(ROOT, 'gear'), { withFileTypes: true })
  .filter((d) => d.isDirectory() && !['assets', 'vendor', 'previews'].includes(d.name) && fs.existsSync(path.join(ROOT, 'gear', d.name, 'index.html')))
  /* Old addresses that only point to a moved page (gear/ev-s181/) are not models. */
  .filter((d) => !/gear guide has moved/i.test(fs.readFileSync(path.join(ROOT, 'gear', d.name, 'index.html'), 'utf8'))).length;
function priceOf(e, ph) {
  if (ph === 'sold-out') return 'Sold out';
  if (ph !== 'on-sale') return 'TBA';
  const prices = (e.tiers || []).map((t) => t.price).filter((p) => Number.isFinite(p));
  if (!prices.length) return e.ticketUrl ? 'On the ticket page' : 'TBA';
  const lo = Math.min(...prices);
  return lo === 0 ? (prices.some((p) => p > 0) ? 'Free RSVP, then paid' : 'Free with RSVP') : 'From $' + lo;
}
const ticketState = (e, ph) => ph === 'on-sale' && e.ticketUrl ? 'On sale' : ph === 'sold-out' ? 'Sold out' : 'Not on sale yet';
function lineupHTML(e) {
  const acts = (e.lineup || []).filter((x) => !NOT_A_PERFORMER.test(x));
  if (!acts.length) return esc(e.lineupNote || 'Lineup TBA.');
  return acts.map((act) => splitAct(act).map((seg) => seg.artist ? '<button type="button" class="nn-artist-link" data-artist="' + seg.artist + '">' + esc(seg.text) + '</button>' : esc(seg.text)).join('')).join('<span aria-hidden="true"> / </span>');
}
function homeHero(e) {
  if (!e) return '<article class="hx-next hx-next--none" aria-labelledby="hx-next-title"><div class="hx-next-in"><div class="hx-next-body"><p class="hx-kicker"><span class="hx-state">Next show</span></p><h2 id="hx-next-title" class="hx-title">TBA</h2><p class="hx-sum">Nothing is announced. The mailing list is told first: venue, lineup, then the on-sale link.</p><div class="hx-actions"><button type="button" class="btn btn-primary hx-cta" data-open-news>Join the mailing list</button></div></div></div></article>';
  const ph = phase(e, now);
  const onSale = ph === 'on-sale' && e.ticketUrl;
  const doors = e.doors || clock(e.start);
  const shortDate = (e.dateLabel || '').replace(/,\s*\d{4}$/, '');
  const facts = [
    ['Date', e.start ? '<time datetime="' + esc(e.start.slice(0, 10)) + '"><span class="hx-long">' + esc(e.dateLabel) + '</span><span class="hx-short">' + esc(shortDate) + '</span></time>' : esc(e.dateLabel || 'TBA')],
    [e.doors ? 'Doors' : 'Starts', esc(doors || 'TBA') + (e.end && e.end.length > 10 ? '<small>Until ' + esc(clock(e.end)) + '</small>' : '')],
    ['Age', esc((e.door && e.door.age) || 'TBA')],
    ['Venue', esc(where(e) || 'TBA') + (e.venue && e.venue.public && e.venue.name && e.venue.area ? '<small>' + esc(e.venue.area) + '</small>' : '')],
    ['Price', esc(priceOf(e, ph))],
    ['Tickets', esc(ticketState(e, ph))]
  ];
  const lineup = (e.lineup || []).filter((x) => !NOT_A_PERFORMER.test(x));
  const cta = onSale
    ? '<a class="btn btn-primary hx-cta" href="' + esc(e.ticketUrl) + '" target="_blank" rel="noopener noreferrer" data-umami-event="ticket-click" data-umami-event-event="' + e.slug + '">Get tickets</a>'
    : ph === 'cancelled' ? '' : '<button type="button" class="btn btn-primary hx-cta" data-open-news>Join the mailing list</button>';
  return '<article class="hx-next" aria-labelledby="hx-next-title" data-hx-event="' + e.slug + '"><div class="hx-next-in">' +
    '<button type="button" class="hx-art" data-event-open="' + e.slug + '" aria-label="' + esc(e.title) + ' flyer"><img src="' + flyerCard(e) + '" alt="" width="720" height="900" fetchpriority="high" decoding="async"></button>' +
    '<div class="hx-next-body">' +
    '<p class="hx-kicker"><span class="hx-state hx-state--' + ph + '">' + esc(STATUS[ph]) + '</span><span>Next show</span></p>' +
    '<h2 id="hx-next-title" class="hx-title">' + esc(e.title) + '</h2>' +
    (e.notice ? '<p class="hx-notice">' + esc(e.notice) + '</p>' : '') +
    '<p class="hx-sum">' + esc(e.summary || '') + '</p>' +
    '<dl class="hx-facts">' + facts.map(([k, v]) => '<div><dt>' + k + '</dt><dd>' + v + '</dd></div>').join('') + '</dl>' +
    '<p class="hx-lineup"><b>Lineup</b> <span>' + (lineup.length ? esc(lineup.join(' / ')) : esc(e.lineupNote || 'Lineup TBA.')) + '</span></p>' +
    '<div class="hx-actions">' + cta +
    (!e.addressRequest && e.start && ph !== 'cancelled' ? '<a class="btn btn-ghost hx-cal" href="' + icsHref(e) + '" download data-umami-event="add-to-calendar" data-umami-event-event="' + e.slug + '">Add to calendar</a>' : '') +
    (e.addressRequest ? '<a class="text-link hx-more" href="/events/' + e.slug + '/#venue-address">Get venue address</a>' : '<a class="text-link hx-more" href="/events/' + e.slug + '/">Event page</a>') + '</div>' +
    (onSale ? '' : '<p class="hx-fine">' + esc(dropLine(e)) + '</p>') +
    '</div></div></article>';
}
/* After a show, with nothing announced, Home thanks the room for a few weeks instead of showing an empty TBA card.
   The recap is built from the same event data: flyer, date, hours, the listed lineup and, once the show is over,
   the venue name from recap.venue. It never carries attendance, money or anything the data doesn't hold.
   A new upcoming show in data/events.json takes the hero back on the next build. */
const RECAP_DAYS = 30;
const lastPast = events.filter((e) => phase(e, now) === 'past' && endOf(e)).sort((a, b) => endOf(b) - endOf(a))[0] || null;
const recapShow = !next && lastPast && (now - endOf(lastPast)) <= RECAP_DAYS * 864e5 ? lastPast : null;
function recapHero(e) {
  const r = e.recap || {};
  const doors = e.doors || clock(e.start);
  const until = e.end && e.end.length > 10 ? clock(e.end) : '';
  const venue = r.venue || where(e);
  const title = esc(e.title).replace(/\s(\d{4})$/, ' <span class="hx-yr">$1</span>');
  const facts = [
    ['Date', e.start ? '<time datetime="' + esc(e.start.slice(0, 10)) + '">' + esc(e.dateLabel) + '</time>' : esc(e.dateLabel || 'TBA')],
    ['Hours', doors ? esc(doors) + (until ? ' to ' + esc(until) : '') : 'TBA'],
    ['Venue', esc(venue || 'TBA') + (venue && e.venue && e.venue.area && venue !== e.venue.area ? '<small>' + esc(e.venue.area) + '</small>' : '')]
  ];
  const lineup = (e.lineup || []).filter((x) => !NOT_A_PERFORMER.test(x));
  return '<article class="hx-next hx-next--recap" aria-labelledby="hx-next-title" data-hx-recap="' + e.slug + '"><div class="hx-next-in">' +
    '<button type="button" class="hx-art" data-event-open="' + e.slug + '" aria-label="' + esc(e.title) + ' flyer"><img src="' + flyerCard(e) + '" alt="" width="720" height="900" fetchpriority="high" decoding="async"></button>' +
    '<div class="hx-next-body">' +
    '<p class="hx-kicker"><span class="hx-state hx-state--past">Past show</span><span>' + esc(r.kicker || 'Thanks for coming out') + '</span></p>' +
    '<h2 id="hx-next-title" class="hx-title">' + title + '</h2>' +
    (r.line ? '<p class="hx-sum">' + esc(r.line) + '</p>' : '') +
    '<dl class="hx-facts hx-facts--recap">' + facts.map(([k, v]) => '<div><dt>' + k + '</dt><dd>' + v + '</dd></div>').join('') + '</dl>' +
    (lineup.length ? '<p class="hx-lineup"><b>Lineup</b> <span>' + esc(lineup.join(' / ')) + '</span></p>' : '') +
    '<div class="hx-up"><p class="hx-up-line"><b>Next show</b> <span>TBA. Venue, lineup and the on-sale link go to the mailing list first.</span></p>' +
    '<div class="hx-actions"><button type="button" class="btn btn-primary hx-cta" data-open-news>Join the mailing list</button><a class="text-link hx-more" href="/events/' + e.slug + '/">Event page</a></div></div>' +
    '</div></div></article>';
}
function homeBlock() {
  const later = upcoming.slice(1);
  const guests = artists.filter((a) => a.role === 'guest' && (showsByArtist.get(a.slug) || []).length).length;
  const crew = artists.filter((a) => a.role === 'member' || a.role === 'project').length;
  /* Every tile is a link to a screen or page that already exists. Subtitles come from the data. */
  const tile = (attrs, label, sub) => '<li><a class="hx-t" ' + attrs + '><b>' + label + '</b><span>' + sub + '</span></a></li>';
  const tiles = [
    tile('href="#events" data-go="events"', 'Calendar', later.length ? later.length + ' more upcoming' : 'Next date: TBA'),
    tile('href="#events" data-go="events"', 'Series', SERIES.length + ' recurring series'),
    tile('href="#lineup" data-go="lineup"', 'Artists', crew + ' collective · ' + guests + ' guests'),
    tile('href="#rentals" data-go="rentals"', 'Rentals', 'Quote only · tech on site'),
    tile('href="/gear/"', 'Gear guide', gearCount + ' pieces in 3D'),
    tile('href="https://www.youtube.com/@NoNonsensePHL" target="_blank" rel="noopener noreferrer" data-umami-event="social-youtube"', 'YouTube', recapItems.length + ' recaps and sets'),
    tile('href="#map" data-go="map"', 'Map', 'Past venues')
  ];
  tiles.push('<li><button type="button" class="hx-t hx-t--drop" data-open-news><b>Mailing list</b><span>Venue, lineup, on-sale link</span></button></li>');
  return '\n' + [
    '<h1 class="sr-only">No Nonsense Collective: Philadelphia after hours, events, rentals and artists</h1>',
    next ? homeHero(next) : recapShow ? recapHero(recapShow) : homeHero(null),
    '<nav class="hx-tiles" aria-label="More from No Nonsense"><ul>' + tiles.join('') + '</ul></nav>'
  ].map((x) => '        ' + x).join('\n') + '\n        ';
}
blocks['home'] = homeBlock();

const dataForPage = {
  events: events.map((e) => { const { ...rest } = e; if (rest.venue && !rest.venue.public) rest.venue = { area: rest.venue.area, public: false }; return rest; }),
  recaps: eventsData.recaps || [],
  artists: artists.map((a) => ({ ...a, shows: showsByArtist.get(a.slug) || [] })),
  rentals: rentalsData.cases.map((c) => ({ name: c.name, zone: c.zone, gear: c.gear, circuits: c.circuits, circuitLabel: c.circuitLabel || '', video: !!c.video, provides: c.provides || '', addon: c.addon || null, price: priceLine(c) }))
};
blocks['home-ld'] = `<script type="application/ld+json">${JSON.stringify({
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'Organization', '@id': `${SITE}/#org`, name: 'No Nonsense Collective', alternateName: 'No Nonsense', url: `${SITE}/`,
      logo: { '@type': 'ImageObject', url: `${SITE}/media/icon-512.png`, width: 512, height: 512 }, image: `${SITE}/media/og-card.jpg`,
      description: 'Philadelphia collective producing after-hours events and renting DJ, sound, lighting, and video gear.',
      foundingDate: '2024', email: 'nononsensephl@gmail.com',
      areaServed: { '@type': 'City', name: 'Philadelphia' },
      sameAs: ['https://instagram.com/nononsensephl', 'https://www.youtube.com/@NoNonsensePHL', 'https://linktr.ee/nononsensephl'],
      member: artists.filter((a) => a.role === 'member').map((a) => ({ '@type': 'MusicGroup', name: a.name, url: `${SITE}/artists/${a.slug}/` })) },
    { '@type': 'WebSite', '@id': `${SITE}/#website`, url: `${SITE}/`, name: 'No Nonsense Collective', inLanguage: 'en-US', publisher: { '@id': `${SITE}/#org` } },
    ...upcoming.map((e) => eventLd(e, { context: false })).filter(Boolean)
  ]
}).replace(/</g, '\\u003c')}</script>`;
blocks['data'] = `<script type="application/json" id="nn-data">${JSON.stringify(dataForPage).replace(/</g, '\\u003c')}</script>`;

let html = read('index.html');
for (const [name, body] of Object.entries(blocks)) {
  const re = new RegExp(`(<!-- nn:${name} -->)[\\s\\S]*?(<!-- /nn:${name} -->)`);
  if (!re.test(html)) { console.error(`index.html is missing the <!-- nn:${name} --> block`); process.exit(1); }
  html = html.replace(re, (_, a, b) => a + body + b);
}
const homeChanged = read('index.html') !== html;
write('index.html', html);

/* ---------- share images (before pages, so pages can point at them) ---------- */
if (args.has('--og')) {
  let chromium;
  try { const mod = await import(process.env.PLAYWRIGHT_MODULE || 'playwright'); chromium = mod.chromium || (mod.default && mod.default.chromium); if (!chromium) throw new Error('no chromium'); }
  catch { console.error('Share images need Playwright. Set PLAYWRIGHT_MODULE to its path or install it.'); process.exit(1); }
  const font = (n) => 'data:font/woff2;base64,' + fs.readFileSync(path.join(ROOT, `media/fonts/${n}.woff2`)).toString('base64');
  const fontCss = `@font-face{font-family:"Unbounded";font-weight:900;src:url(${font('unbounded-900')})}@font-face{font-family:"IBM Plex Mono";font-weight:400;src:url(${font('plex-mono-400')})}@font-face{font-family:"IBM Plex Mono";font-weight:500;src:url(${font('plex-mono-500')})}`;
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  fs.mkdirSync(path.join(ROOT, 'media/og'), { recursive: true });
  for (const e of events) {
    const ph = phase(e, now);
    const img = 'data:image/webp;base64,' + fs.readFileSync(path.join(ROOT, flyerCard(e))).toString('base64');
    const acts = (e.lineup || []).filter((x) => !/mystery/i.test(x)).slice(0, 5).join(' · ');
    await page.setContent(`<!DOCTYPE html><html><head><style>${fontCss}
      *{box-sizing:border-box;margin:0}
      body{width:1200px;height:630px;background:#07060c;color:#f4efe6;font-family:"IBM Plex Mono",monospace;display:grid;grid-template-columns:1fr 504px;overflow:hidden}
      .l{position:relative;padding:54px 56px;display:flex;flex-direction:column;background:radial-gradient(ellipse at 20% 110%,rgba(255,79,139,.22),transparent 60%),repeating-linear-gradient(0deg,rgba(255,178,62,.05) 0 1px,transparent 1px 28px),repeating-linear-gradient(90deg,rgba(255,178,62,.05) 0 1px,transparent 1px 30px)}
      .brand{font:900 30px/1 Unbounded,sans-serif;letter-spacing:-.03em;text-transform:uppercase;color:#ffb23e}
      .brand small{display:block;margin-top:8px;font:500 14px/1 "IBM Plex Mono";letter-spacing:.3em;color:#8ab8ff}
      h1{margin-top:auto;font:900 ${e.title.length > 26 ? 50 : 66}px/1 Unbounded,sans-serif;letter-spacing:-.045em;text-transform:uppercase}
      .meta{margin-top:20px;font:500 20px/1.3 "IBM Plex Mono";letter-spacing:.12em;text-transform:uppercase;color:#8ab8ff}
      .acts{margin-top:14px;font:500 16px/1.4 "IBM Plex Mono";letter-spacing:.08em;text-transform:uppercase;color:#c8c0d4}
      .st{position:absolute;top:54px;right:40px;padding:8px 14px;border-radius:999px;font:500 14px/1 "IBM Plex Mono";letter-spacing:.14em;text-transform:uppercase;background:${ph === 'past' ? '#241c33' : '#ffb23e'};color:${ph === 'past' ? '#f4efe6' : '#1c1204'}}
      .r{background:url(${img}) center/cover;border-left:3px solid #ff4f8b}
    </style></head><body><div class="l"><div class="brand">No Nonsense<small>Collective · Philadelphia</small></div><span class="st">${esc(STATUS[ph])}</span><h1>${esc(e.title)}</h1><p class="meta">${esc(e.dateLabel)} · ${esc(where(e))}</p>${acts ? `<p class="acts">${esc(acts)}</p>` : ''}</div><div class="r"></div></body></html>`);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(ROOT, `media/og/${e.slug}.jpg`), type: 'jpeg', quality: 84 });
  }
  await browser.close();
  console.log(`Share images: ${events.length} written to media/og/`);
}

/* ---------- Static pages: /events/, /events/<slug>/, /artists/, /artists/<slug>/, /rentals/, 404 ---------- */
const SOCIAL = { instagram: 'https://instagram.com/nononsensephl', youtube: 'https://www.youtube.com/@NoNonsensePHL', linktree: 'https://linktr.ee/nononsensephl', email: 'nononsensephl@gmail.com' };
const artistHref = (slug) => { const a = artists.find((x) => x.slug === slug); return a && hasArtistPage(a) ? `/artists/${slug}/` : `/#artist/${slug}`; };
function actLinks(act) {
  return splitAct(act).map((seg) => seg.artist ? `<a href="${artistHref(seg.artist)}">${esc(seg.text)}</a>` : esc(seg.text)).join('');
}
const ldJson = (obj) => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;
function crumbsLd(trail) {
  return { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: trail.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c[0], item: SITE + c[1] })) };
}
function shell({ title, desc, pathname, image, imageAlt, ld = [], trail, body, noindex = false, extraStyle = '', extraScript = '' }) {
  const url = SITE + pathname;
  const img = image || `${SITE}/media/og-card.jpg`;
  const crumbs = trail ? `<nav class="crumbs" aria-label="Breadcrumb"><ol>${trail.map((c, i) => i === trail.length - 1 ? `<li aria-current="page">${esc(c[0])}</li>` : `<li><a href="${c[1]}">${esc(c[0])}</a></li>`).join('')}</ol></nav>` : '';
  const allLd = trail ? [...ld, crumbsLd(trail)] : ld;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${url}">`}
<meta property="og:site_name" content="No Nonsense Collective">
<meta property="og:locale" content="en_US">
<meta property="og:type" content="website">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${img}">
<meta property="og:image:alt" content="${esc(imageAlt || title)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${img}">
<meta name="theme-color" content="#07060c">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" href="/media/icon-192.png" type="image/png">
<link rel="apple-touch-icon" href="/media/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<link rel="preload" href="/media/fonts/unbounded-900.woff2" as="font" type="font/woff2" crossorigin>
<script defer src="https://cloud.umami.is/script.js" data-website-id="b366ee05-3f6a-4249-87e3-0f11c3f1e50a" data-domains="nononsensephilly.com"></script>
${allLd.map(ldJson).join('\n')}
<style>
@font-face{font-family:"Unbounded";font-weight:900;font-display:swap;src:url("/media/fonts/unbounded-900.woff2") format("woff2")}
@font-face{font-family:"IBM Plex Mono";font-weight:500;font-display:swap;src:url("/media/fonts/plex-mono-500.woff2") format("woff2")}
:root{color-scheme:dark;--bg:#07060c;--surface:#14121c;--text:#f4efe6;--muted:#c8c0d4;--amber:#ffb23e;--rose:#ff4f8b;--ice:#8ab8ff;--border:#322c3e;--mono:"IBM Plex Mono",ui-monospace,monospace;--display:"Unbounded","Arial Narrow",sans-serif}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font:16px/1.55 system-ui,"Segoe UI",sans-serif}
a{color:var(--amber)}
.bar{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px 20px;max-width:1080px;margin:0 auto;padding:16px}
.bar .brand{font:900 18px/1 var(--display);letter-spacing:-.03em;text-transform:uppercase;color:var(--amber);text-decoration:none}
.bar nav{display:flex;flex-wrap:wrap;gap:4px 18px;font:500 12px/1 var(--mono);letter-spacing:.12em;text-transform:uppercase}
.bar nav a{display:inline-flex;align-items:center;min-height:40px;color:var(--text);text-decoration:none}
.bar nav a[aria-current]{color:var(--amber)}
main{max-width:1080px;margin:0 auto;padding:8px 16px 56px}
.crumbs ol{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 18px;padding:0;list-style:none;font:500 11px/1.4 var(--mono);letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}
.crumbs li+li::before{content:"/";margin-right:6px;color:var(--border)}
.crumbs a{color:var(--muted)}
.kicker{margin:0 0 8px;font:500 12px/1.2 var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--rose)}
h1{margin:0 0 10px;font:900 clamp(2rem,1.3rem + 3vw,3.4rem)/1 var(--display);letter-spacing:-.04em;text-transform:uppercase}
h2{margin:32px 0 10px;font:900 1.15rem/1.2 var(--display);letter-spacing:-.02em}
.lede{max-width:64ch;color:var(--muted);font-size:1.05rem}
.meta{margin:0 0 16px;font:500 13px/1.4 var(--mono);letter-spacing:.08em;text-transform:uppercase;color:var(--ice)}
.notice{padding:10px 14px;border:1px solid var(--rose);border-radius:10px;color:#ffd0dd}
.btn{display:inline-flex;align-items:center;min-height:44px;margin:6px 8px 0 0;padding:0 20px;border-radius:999px;background:var(--amber);color:#1c1204;font:500 12px/1 var(--mono);letter-spacing:.08em;text-transform:uppercase;text-decoration:none}
.btn.ghost{background:transparent;color:var(--text);border:1px solid var(--border)}
.grid{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);gap:32px;align-items:start}
.grid img{display:block;width:100%;height:auto;border-radius:14px;border:1px solid var(--border)}
.x{color:var(--rose);font-size:.8em}
.sets{list-style:none;margin:0;padding:0;border-top:1px solid var(--border)}
.sets li{display:grid;grid-template-columns:64px 1fr;gap:12px;padding:8px 0;border-bottom:1px solid var(--border)}
.sets time{font:500 13px/1.6 var(--mono);color:var(--amber)}
.chips{display:flex;flex-wrap:wrap;gap:8px;list-style:none;margin:0;padding:0}
.chips li{padding:6px 12px;border:1px solid var(--border);border-radius:999px;background:var(--surface);font:500 12px/1.3 var(--mono);text-transform:uppercase;letter-spacing:.06em}
.chips a,.sets a{color:var(--text)}
.chips small{margin-left:6px;color:var(--muted)}
dl{display:grid;grid-template-columns:max-content 1fr;gap:6px 16px;margin:0}
dt{font:500 12px/1.6 var(--mono);letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}
dd{margin:0}
.tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:16px;margin:0;padding:0;list-style:none}
.tiles a{display:block;height:100%;border:1px solid var(--border);border-radius:12px;background:var(--surface);color:var(--text);text-decoration:none;overflow:hidden}
.tiles a:hover,.tiles a:focus-visible{border-color:var(--amber)}
.tiles img{display:block;width:100%;height:auto;aspect-ratio:4/5;object-fit:cover}
.tiles b{display:block;padding:10px 12px 2px}
.tiles span{display:block;padding:0 12px 12px;font:500 11px/1.4 var(--mono);letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.gear{width:100%;border-collapse:collapse;margin:8px 0 0}
.gear th,.gear td{padding:8px 10px 8px 0;border-bottom:1px solid var(--border);text-align:left;vertical-align:top}
.gear th{font:500 11px/1.4 var(--mono);letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}
.gear td:first-child{font:500 13px/1.6 var(--mono);color:var(--amber);white-space:nowrap}
.tag{display:inline-block;margin:2px 4px 0 0;padding:2px 7px;border:1px solid var(--border);border-radius:99px;font:500 10px/1.4 var(--mono);letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
.case{margin:0 0 8px;padding:18px;border:1px solid var(--border);border-radius:14px;background:var(--surface)}
.case h2{margin-top:0}
.foot{max-width:1080px;margin:0 auto;padding:24px 16px 40px;border-top:1px solid var(--border);display:flex;flex-wrap:wrap;gap:8px 20px;font:500 12px/1 var(--mono);letter-spacing:.1em;text-transform:uppercase}
.foot a{display:inline-flex;align-items:center;min-height:40px;color:var(--muted)}
@media (max-width:760px){.grid{grid-template-columns:1fr}.gear td:last-child{min-width:110px}}
${extraStyle ? `\n${extraStyle}\n` : ''}</style>
</head>
<body>
<header class="bar"><a class="brand" href="/">No Nonsense</a><nav aria-label="Primary">${[['Events', '/events/'], ['Rentals', '/rentals/'], ['Artists', '/artists/'], ['Contact', '/#contact']].map(([l, h]) => `<a href="${h}"${pathname.startsWith(h) && h !== '/#contact' ? ' aria-current="page"' : ''}>${l}</a>`).join('')}</nav></header>
<main>
${crumbs}${body}
</main>
<footer class="foot"><a href="/">Home</a><a href="/events/">Events</a><a href="/rentals/">Rentals</a><a href="/artists/">Artists</a><a href="${SOCIAL.instagram}">Instagram</a><a href="${SOCIAL.youtube}">YouTube</a><a href="mailto:${SOCIAL.email}">${SOCIAL.email}</a><a href="/privacy/">Privacy</a></footer>
${extraScript ? extraScript + '\n' : ''}</body>
</html>
`;
}

/* Pages keep their sitemap date unless their content changes. */
const oldLastmod = new Map();
try { for (const m of read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc><lastmod>([^<]+)<\/lastmod>/g)) oldLastmod.set(m[1], m[2]); } catch {}
const today = now.toISOString().slice(0, 10);
const sitemap = [];
function writePage(rel, html, pathname, index = true) {
  const file = path.join(ROOT, rel);
  const same = fs.existsSync(file) && fs.readFileSync(file, 'utf8') === html;
  if (!same) write(rel, html);
  if (index) sitemap.push({ loc: SITE + pathname, lastmod: same && oldLastmod.get(SITE + pathname) || today });
}
sitemap.push({ loc: `${SITE}/`, lastmod: !homeChanged && oldLastmod.get(`${SITE}/`) || today });

function performersOf(e) {
  const seen = new Set();
  const out = [];
  const onFlyer = new Set(e.lineup || []);
  for (const act of actsOf(e)) for (const seg of splitAct(act)) {
    if (/^\s+(b2b|feat\.|x)\s+$/i.test(seg.text) || /^\s*\(/.test(seg.text)) continue;
    const name = seg.text.trim();
    if (!name || NOT_A_PERFORMER.test(name)) continue;
    /* Set-time rows also hold "Doors" and "Close", so a name with no record counts only when the flyer lineup lists it. */
    if (!seg.artist && !onFlyer.has(act)) continue;
    if (seg.artist) {
      if (seen.has(seg.artist)) continue;
      seen.add(seg.artist);
      const a = artists.find((x) => x.slug === seg.artist);
      out.push({ '@type': 'MusicGroup', name: a.name, ...(hasArtistPage(a) ? { url: `${SITE}/artists/${seg.artist}/` } : {}) });
    } else {
      /* A flyer name with no artist record yet: still a performer, just without a page. */
      const key = 'name:' + name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ '@type': 'PerformingGroup', name });
    }
  }
  return out;
}
/* Offers come only from data: a ticket link and, when set, the tiers' prices and the on-sale time. Nothing is guessed. */
function offersOf(e, ph) {
  /* A leftover ticket link on a past show must not be advertised as available. */
  if (ph === 'past') return [];
  const availability = 'https://schema.org/' + (ph === 'sold-out' ? 'SoldOut' : 'InStock');
  const url = e.ticketUrl || eventUrl(e);
  const validFrom = e.onSaleFrom ? { validFrom: e.onSaleFrom } : {};
  const priced = (e.tiers || []).filter((t) => Number.isFinite(t.price) && t.price >= 0);
  if (priced.length) return priced.map((t) => ({ '@type': 'Offer', name: t.name, price: t.price, priceCurrency: PRICE_CURRENCY, url, availability, ...validFrom }));
  if (e.ticketUrl) return [{ '@type': 'Offer', url, availability, ...validFrom }];
  return [];
}
function eventLd(e, { context = true } = {}) {
  if (!e.start) return null;
  const ph = phase(e, now);
  const perf = performersOf(e);
  const offers = offersOf(e, ph);
  return {
    ...(context ? { '@context': 'https://schema.org' } : {}), '@type': 'MusicEvent', '@id': eventUrl(e) + '#event', name: e.title, url: eventUrl(e),
    /* A show listed by date alone ran that one day, so its end date is its start date. Shows with a start time and no end stay without one: no times are guessed. */
    startDate: e.start, ...(e.end ? { endDate: e.end } : /^\d{4}-\d{2}-\d{2}$/.test(e.start) ? { endDate: e.start } : {}),
    eventStatus: 'https://schema.org/' + (ph === 'cancelled' ? 'EventCancelled' : 'EventScheduled'),
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: { '@type': 'Place', name: where(e) || 'Philadelphia', address: { '@type': 'PostalAddress', addressLocality: 'Philadelphia', addressRegion: 'PA', addressCountry: 'US', ...(e.venue?.public && e.venue.streetAddress ? { streetAddress: e.venue.streetAddress, postalCode: e.venue.postalCode } : {}), ...(e.venue && e.venue.public && /^\d/.test(e.venue.name || '') ? { streetAddress: e.venue.name } : {}) } },
    image: [`${SITE}/${flyerFull(e)}`, ...(fs.existsSync(path.join(ROOT, `media/og/${e.slug}.jpg`)) ? [`${SITE}/media/og/${e.slug}.jpg`] : [])],
    description: e.venue?.streetAddress ? e.notice + ' ' + e.summary : e.summary,
    organizer: { '@type': 'Organization', '@id': ORG_ID, name: 'No Nonsense Collective', url: `${SITE}/` },
    ...(perf.length ? { performer: perf } : {}),
    ...(offers.length ? { offers: offers.length === 1 ? offers[0] : offers } : {}),
    /* Videos from the night hang off the event through subjectOf, so the page can carry VideoObject data. */
    ...(videoLd(e).length ? { subjectOf: videoLd(e) } : {})
  };
}
function videoLd(e) {
  return (e.videos || []).filter((v) => v.youtube && v.uploadDate).map((v) => ({
    '@type': 'VideoObject', name: v.title + ' · ' + e.title,
    description: v.title + ' from ' + e.title + ', ' + e.dateLabel.replace(/^\w{3}, /, '') + '.',
    thumbnailUrl: 'https://i.ytimg.com/vi/' + v.youtube + '/hqdefault.jpg',
    uploadDate: v.uploadDate,
    embedUrl: 'https://www.youtube-nocookie.com/embed/' + v.youtube,
    url: 'https://www.youtube.com/watch?v=' + v.youtube
  }));
}
/* Click-to-load video on event pages: each poster links to YouTube, and a click swaps in the youtube-nocookie player. */
const VIDEO_STYLE = `.vids{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:14px;margin:0;padding:0;list-style:none}
.vid{position:relative;display:block;border:1px solid var(--border);border-radius:12px;background:var(--surface);color:var(--text);text-decoration:none;overflow:hidden}
.vid:hover,.vid:focus-visible{border-color:var(--amber)}
.vid img{display:block;width:100%;height:auto;aspect-ratio:16/9;object-fit:cover}
.vid-play{position:absolute;top:calc(50% - 34px);left:50%;transform:translate(-50%,-50%);display:grid;place-items:center;width:52px;height:52px;border-radius:50%;background:rgba(7,6,12,.72);color:var(--amber);font-size:20px;padding-left:3px}
.vid-title{display:block;padding:8px 12px 10px;font:500 12px/1.4 var(--mono);letter-spacing:.06em;text-transform:uppercase}
.vid-frame{position:relative;aspect-ratio:16/9;border:1px solid var(--border);border-radius:12px;overflow:hidden;background:#000}
.vid-frame iframe{position:absolute;inset:0;width:100%;height:100%;border:0}`;
const VIDEO_SCRIPT = `<script>
(function(){
  document.addEventListener('click',function(ev){
    if(ev.defaultPrevented||ev.button!==0||ev.metaKey||ev.ctrlKey||ev.shiftKey||ev.altKey) return;
    var a=ev.target.closest('a.vid'); if(!a) return;
    var id=a.getAttribute('data-video'); if(!/^[A-Za-z0-9_-]{11}$/.test(id||'')) return;
    ev.preventDefault();
    var box=document.createElement('div'); box.className='vid-frame';
    var f=document.createElement('iframe');
    f.src='https://www.youtube-nocookie.com/embed/'+id+'?autoplay=1&cc_load_policy=1&rel=0&playsinline=1';
    f.title=a.getAttribute('data-video-title')||'Video';
    f.allow='autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen=true;
    box.appendChild(f); a.replaceWith(box); f.focus();
  });
})();
</script>`;

function eventPage(e) {
  const ph = phase(e, now);
  const og = fs.existsSync(path.join(ROOT, `media/og/${e.slug}.jpg`)) ? `${SITE}/media/og/${e.slug}.jpg` : undefined;
  const acts = (e.lineup || []).filter((x) => !/mystery/i.test(x));
  const desc = clip(`${e.dateLabel} · ${where(e)}. ${e.venue?.streetAddress ? e.notice + ' ' : ''}${e.summary}${acts.length ? ' Lineup: ' + acts.slice(0, 5).join(', ') + (acts.length > 5 ? ', and more.' : '.') : ''}`);
  const nights = (e.nights || []).map((n) => `<section><h3>${esc(n.label)}${n.status === 'cancelled' ? ' <span class="x">Cancelled</span>' : ''}</h3>${n.note ? `<p>${esc(n.note)}</p>` : ''}${(n.sets || []).length ? `<ol class="sets">${n.sets.map((s) => `<li><time>${esc(s[0])}</time><span>${actLinks(s[1])}</span></li>`).join('')}</ol>` : ''}</section>`).join('');
  const door = e.door || {};
  const doorRows = [
    ['Age', door.age || 'Unless an event lists a different minimum age, entry is 18+ and alcohol service is 21+.'],
    ['ID', 'Bring a valid government-issued photo ID. If an event requires a name match, the ticket page will say so.'],
    ['Re-entry', door.reentry || 'Ask door staff before leaving. Re-entry only works when the event allows it and your ticket is marked before you exit.'],
    ['Refunds', 'If we cancel, the ticket face value is refunded to the original payment method. Missed events are not refundable. Transfers are only available when the event allows them.'],
    ['Bring', door.bring],
    ['Floor', door.floor]
  ].filter((r) => r[1]).map((r) => `<dt>${r[0]}</dt><dd>${esc(r[1])}</dd>`).join('');
  const i = events.indexOf(e);
  const near = [events[i - 1], events[i + 1]].filter(Boolean);
  const ld = eventLd(e);
  const body = `<div class="grid">
  <a href="/${flyerFull(e)}"><img src="/${flyerCard(e)}" alt="${esc(e.flyerAlt || `${e.title} flyer${acts.length ? ': ' + acts.slice(0, 8).join(', ') : ''}`)}" width="720" height="900"></a>
  <div>
    <p class="kicker">${CAT[e.category]} · ${STATUS[ph]}</p>
    <h1>${esc(e.title)}</h1>
    <p class="meta">${e.start ? `<time datetime="${esc(e.start)}">${esc(e.dateLabel)}</time>` : esc(e.dateLabel)} · ${esc(where(e))}${where(e) === 'Philadelphia' ? '' : ', Philadelphia'}</p>
    ${e.notice ? `<p class="notice">${esc(e.notice)}${e.venue?.public && e.venue.streetAddress ? ` <a href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(e.venue.streetAddress + ', Philadelphia, PA ' + e.venue.postalCode)}">Get directions</a>` : ''}</p>` : ''}${addressForm(e)}${ph === 'announced' ? `<p class="notice">Announced, not on sale. ${dropLine(e)} ${e.venue && e.venue.public ? 'Ask us about stairs, seating or step-free entry before the show.' : 'Stairs, seating and step-free entry are confirmed when the venue is; ask before the show if you need something specific.'}</p>` : ''}
    <p>${esc(e.summary)}${(e.presenters || []).length ? ` With ${esc(e.presenters.join(' and '))}.` : ''}</p>
    ${ph === 'on-sale' && e.ticketUrl ? `<a class="btn" href="${esc(e.ticketUrl)}" data-umami-event="ticket-click" data-umami-event-event="${e.slug}">Tickets</a>` : ''}${ph !== 'past' && ph !== 'cancelled' ? `<a class="btn${ph === 'on-sale' && e.ticketUrl ? ' ghost' : ''}" href="/#drop" data-umami-event="drop-list-open" data-umami-event-from="event-page" data-umami-event-event="${e.slug}">${'Join the mailing list'}</a>` : ''}<a class="btn ghost" href="/#event/${e.slug}">Open on the site</a>${ph !== 'past' && ph !== 'cancelled' && e.start ? `<a class="btn ghost" href="/${icsHref(e)}" download>Add to calendar</a>` : ''}
    ${acts.length ? `<h2>Lineup</h2><ul class="chips">${e.lineup.map((a) => `<li>${actLinks(a)}</li>`).join('')}</ul>` : ''}
    ${e.lineupNote ? `<p>${esc(e.lineupNote)}</p>` : ''}
    ${nights ? `<h2>Set times</h2>${nights}` : ''}
    ${doorRows ? `<h2>At the door</h2><dl>${doorRows}</dl>` : ''}
    ${e.production ? `<h2>Production</h2><p>${esc(e.production)}</p>` : ''}
    ${(e.videos || []).length ? `<h2>Video</h2><ul class="vids">${e.videos.map((v) => `<li><a class="vid" href="https://www.youtube.com/watch?v=${esc(v.youtube)}" data-video="${esc(v.youtube)}" data-video-title="${esc(v.title)}"><img src="https://i.ytimg.com/vi/${esc(v.youtube)}/maxresdefault.jpg" alt="" width="1280" height="720" loading="lazy" decoding="async"><span class="vid-play" aria-hidden="true">&#9654;</span><span class="vid-title">${esc(v.title)}</span></a></li>`).join('')}</ul>` : ''}
    ${(e.audio || []).length ? `<h2>Listen</h2><ul>${e.audio.map((t) => `<li><a href="${esc(t.url)}">${esc(t.artist)}: ${esc(t.title)}</a></li>`).join('')}</ul>` : ''}
    ${near.length ? `<h2>Other shows</h2><ul>${near.map((n) => `<li><a href="/events/${n.slug}/">${esc(n.title)}</a> · ${esc(n.dateLabel)}</li>`).join('')}</ul>` : ''}
  </div>
</div>`;
  const t = `${e.title} · ${e.dateLabel.replace(/^\w{3}, /, '')}`;
  const hasVideo = (e.videos || []).length > 0;
  return shell({ title: fitTitle(t), desc, pathname: `/events/${e.slug}/`, image: og, imageAlt: `${e.title} flyer`, ld: ld ? [ld] : [], trail: [['Home', '/'], ['Events', '/events/'], [e.title, `/events/${e.slug}/`]], body, extraStyle: (hasVideo ? VIDEO_STYLE : '') + (canRequestAddress(e) ? ADDRESS_STYLE : ''), extraScript: (hasVideo ? VIDEO_SCRIPT : '') + (canRequestAddress(e) ? '<script src="/address-request.js" defer></script>' : '') });
}
for (const e of events) writePage(`events/${e.slug}/index.html`, eventPage(e), `/events/${e.slug}/`);

/* Calendar files for shows that haven't happened. The address is never in them. */
const icsStamp = (d) => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const icsText = (s) => String(s).replace(/[\\;,]/g, (c) => '\\' + c).replace(/\n/g, '\\n');
for (const e of upcoming.filter((x) => x.start)) {
  const loc = e.venue && e.venue.public && e.venue.name ? `${e.venue.name}, Philadelphia` : ((e.venue && e.venue.area) ? e.venue.area + ', Philadelphia' : 'Philadelphia');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//No Nonsense Collective//nononsensephilly.com//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT', `UID:${e.slug}@nononsensephilly.com`, `DTSTAMP:${icsStamp(e.start)}`, `DTSTART:${icsStamp(e.start)}`, `DTEND:${icsStamp(e.end || endOf(e))}`,
    `SUMMARY:${icsText(e.title + ' · No Nonsense')}`, `LOCATION:${icsText(loc)}`,
    `DESCRIPTION:${icsText(((e.venue?.streetAddress || e.addressRequest) ? e.notice + ' ' : '') + e.summary + ' Details: ' + eventUrl(e))}`, `URL:${eventUrl(e)}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n') + '\r\n';
  const rel = `events/${e.slug}/${e.slug}.ics`;
  if (!fs.existsSync(path.join(ROOT, rel)) || fs.readFileSync(path.join(ROOT, rel), 'utf8') !== ics) write(rel, ics);
}

/* /events/ tiles are about 160-290 px wide, so offer 360w and 540w copies of each card when they exist (media/flyers/<flyer>-card-360.webp, -540.webp). */
const cardSrcset = (e) => {
  const small = [360, 540].map((w) => `media/flyers/${e.flyer}-card-${w}.webp`).filter((f) => fs.existsSync(path.join(ROOT, f)));
  return small.length ? ` srcset="${small.map((f, i) => `/${f} ${[360, 540][i]}w`).join(', ')}, /${flyerCard(e)} 720w" sizes="(max-width: 367px) calc(100vw - 32px), 250px"` : '';
};
const tile = (e) => `<li><a href="/events/${e.slug}/"><img src="/${flyerCard(e)}"${cardSrcset(e)} alt="${esc(e.title)} flyer" width="720" height="900" loading="lazy" decoding="async"><b>${esc(e.title)}</b><span>${esc(e.dateLabel)} · ${esc(where(e))}${phase(e, now) === 'past' ? '' : ' · ' + esc(STATUS[phase(e, now)])}</span>${(e.venue?.streetAddress || e.addressRequest) ? '<span>' + esc(e.notice) + '</span>' : ''}</a></li>`;
writePage('events/index.html', shell({
  title: 'Events · Philadelphia after hours · No Nonsense Collective',
  desc: `Every No Nonsense Collective night in Philadelphia: afterparties, club nights, and outdoor raves. ${events.length} shows with flyers, lineups, and set times.`,
  pathname: '/events/',
  ld: [{ '@context': 'https://schema.org', '@type': 'ItemList', name: 'No Nonsense Collective events', itemListElement: events.map((e, i) => ({ '@type': 'ListItem', position: i + 1, url: eventUrl(e), name: e.title })) }],
  trail: [['Home', '/'], ['Events', '/events/']],
  body: `<p class="kicker">Events</p><h1>Events we produce</h1><p class="lede">Afterparties, club nights, and outdoor raves in Philadelphia since 2024. Venue details are on each event page.</p>
${upcoming.length ? `<h2>Up next</h2><ul class="tiles">${upcoming.map(tile).join('')}</ul>` : `<h2>Up next</h2><p class="lede">Nothing on sale right now. The next show goes to the <a href="/#contact">mailing list</a> first, then <a href="${SOCIAL.instagram}">Instagram</a>.</p>`}
<h2>Archive</h2><ul class="tiles">${archive.map(tile).join('')}</ul>`
}), '/events/');

function artistPage(a) {
  const shows = (showsByArtist.get(a.slug) || []).map((s) => events.find((e) => e.slug === s));
  const projects = artists.filter((p) => (p.members || []).includes(a.slug));
  const role = { member: 'Collective member', project: 'Collective project', guest: 'Guest artist' }[a.role];
  const desc = `${a.name}: ${a.bio ? a.bio + ' ' : ''}Played ${shows.length} No Nonsense Collective ${shows.length === 1 ? 'show' : 'shows'} in Philadelphia${shows.length ? ', including ' + shows.slice(0, 3).map((e) => e.title).join(', ') : ''}.`;
  const ld = {
    '@context': 'https://schema.org', '@type': 'MusicGroup', '@id': `${SITE}/artists/${a.slug}/#artist`, name: a.name, url: `${SITE}/artists/${a.slug}/`,
    ...(a.bio ? { description: a.bio } : {}),
    ...((a.links || []).length ? { sameAs: a.links.map((l) => l.url).filter((u) => !/open\.spotify\.com\/track/.test(u)) } : {}),
    ...(a.role === 'member' || a.role === 'project' ? { memberOf: { '@type': 'Organization', '@id': ORG_ID, name: 'No Nonsense Collective' } } : {}),
    ...((a.members || []).length ? { member: a.members.map((m) => ({ '@type': 'MusicGroup', name: artists.find((x) => x.slug === m).name, url: `${SITE}/artists/${m}/` })) } : {}),
    event: shows.map((e) => eventLd(e, { context: false })).filter(Boolean)
  };
  const body = `<p class="kicker">${role}</p><h1>${esc(a.name)}</h1>
<p class="lede">${esc(a.bio || `Guest on No Nonsense Collective lineups in Philadelphia.`)}</p>
${(a.members || []).length ? `<p>Members: ${a.members.map((m) => `<a href="${artistHref(m)}">${esc(artists.find((x) => x.slug === m).name)}</a>`).join(' + ')}</p>` : ''}
${projects.length ? `<p>Also plays as ${projects.map((p) => `<a href="${artistHref(p.slug)}">${esc(p.name)}</a>`).join(', ')}.</p>` : ''}
<p class="lede">Appearance credits only, not a booking or representation listing. For artist bookings, contact the artist or their official representative directly.</p>
${(a.links || []).length ? `<p>${a.links.map((l) => `<a class="btn ghost" href="${esc(l.url)}" rel="noopener">${esc(l.label)}</a>`).join('')}</p>` : ''}
<h2>${shows.length} No Nonsense ${shows.length === 1 ? 'show' : 'shows'}</h2>
<ul class="tiles">${shows.map(tile).join('')}</ul>`;
  return shell({ title: fitTitle(`${a.name} · ${role}`), desc: clip(desc), pathname: `/artists/${a.slug}/`, image: shows[0] && fs.existsSync(path.join(ROOT, `media/og/${shows[0].slug}.jpg`)) ? `${SITE}/media/og/${shows[0].slug}.jpg` : undefined, ld: [ld], trail: [['Home', '/'], ['Artists', '/artists/'], [a.name, `/artists/${a.slug}/`]], body });
}
const paged = artists.filter(hasArtistPage);
for (const a of paged) writePage(`artists/${a.slug}/index.html`, artistPage(a), `/artists/${a.slug}/`);
const chip = (a) => `<li><a href="${artistHref(a.slug)}">${esc(a.name)}</a><small>${(showsByArtist.get(a.slug) || []).length}</small></li>`;
writePage('artists/index.html', shell({
  title: 'Artists · No Nonsense Collective, Philadelphia',
  desc: `The DJs and producers behind No Nonsense Collective (ILLIXIR, Acidic Dreams, Double Vision) and the ${guests.length} guests who have played our Philadelphia rooms.`,
  pathname: '/artists/',
  ld: [{ '@context': 'https://schema.org', '@type': 'ItemList', name: 'No Nonsense Collective artist credits', itemListElement: paged.map((a, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE}/artists/${a.slug}/`, name: a.name })) }],
  trail: [['Home', '/'], ['Artists', '/artists/']],
  body: `<p class="kicker">Artists</p><h1>The collective</h1><p class="lede">The members behind No Nonsense, their projects, and guests featured on our lineups. Numbers count No Nonsense appearances. These are credits, not a booking roster.</p>
<h2>Members + projects</h2><ul class="chips">${artists.filter((a) => a.role !== 'guest').map(chip).join('')}</ul>
<h2>Guests</h2><ul class="chips">${guests.map(chip).join('')}</ul>`
}), '/artists/');

const TAGS = { pair: 'Pair', amp: 'Needs an amp', tech: 'Our tech runs it', sourced: 'Sourced per job' };
const gearRows = (gear) => gear.map((g) => `<tr><td>${g.qty ? g.qty + '×' : '—'}</td><td>${esc(g.model)}${g.note ? `<br><small>${esc(g.note)}</small>` : ''}</td><td>${(g.tags || []).map((t) => `<span class="tag">${TAGS[t]}</span>`).join('')}</td></tr>`).join('');
const owned = rentalsData.cases.flatMap((c) => c.gear.filter((g) => !(g.tags || []).includes('sourced') && !/crew|operator|technician|live vj/i.test(g.model)));
writePage('rentals/index.html', shell({
  title: 'DJ, sound & lighting rentals in Philadelphia · No Nonsense',
  desc: 'Rent CDJ-3000s, a DJM-A9, EV tops and subs, moving heads, haze, a laser with tech, and a generator in Philadelphia. Quote-only, with a No Nonsense technician on site.',
  pathname: '/rentals/',
  ld: [{
    '@context': 'https://schema.org', '@type': 'Service', '@id': `${SITE}/rentals/#service`, name: 'DJ, sound, lighting, and video rentals',
    serviceType: 'Event production equipment rental', url: `${SITE}/rentals/`,
    provider: { '@type': 'Organization', '@id': ORG_ID, name: 'No Nonsense Collective', url: `${SITE}/` },
    areaServed: { '@type': 'City', name: 'Philadelphia', containedInPlace: { '@type': 'State', name: 'Pennsylvania' } },
    /* Gear is rented, not sold: each item is offered as a rental Service. A Product here would need a sale price Google can show. */
    hasOfferCatalog: { '@type': 'OfferCatalog', name: 'Rental packages', itemListElement: rentalsData.cases.map((c) => ({ '@type': 'OfferCatalog', name: c.name, itemListElement: [
      ...(Number.isFinite(c.priceFrom) && c.priceFrom > 0 ? [{ '@type': 'Offer', itemOffered: { '@type': 'Service', name: c.name, serviceType: 'Equipment rental' }, priceSpecification: { '@type': 'UnitPriceSpecification', minPrice: c.priceFrom, priceCurrency: PRICE_CURRENCY, ...(c.priceUnit ? { unitText: c.priceUnit } : {}) } }] : []),
      ...c.gear.map((g) => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: g.model, serviceType: 'Equipment rental' } }))
    ] })) }
  }],
  trail: [['Home', '/'], ['Rentals', '/rentals/']],
  body: `<p class="kicker">Production rentals · Philadelphia</p><h1>DJ, sound + lighting rentals</h1>
<p class="lede">The gear we run our own nights on, for your room: Pioneer CDJ-3000s and a DJM-A9, EV tops and 18" subs, moving heads, haze, a laser (always with our tech), projection with live VJ, and a 3300W generator. Rentals are quote-only. A No Nonsense technician is on site with the gear. We confirm gear, crew, delivery and price in a written quote. Nothing is reserved until you accept the written quote.</p>
<a class="btn" href="/#rentals" data-umami-event="rentals-page-build">Build a request</a><a class="btn ghost" href="mailto:${SOCIAL.email}?subject=${encodeURIComponent('Rental request')}">Email us</a>
${rentalsData.zones.map((z) => `<h2>${esc(z.ref)} · ${esc(z.name)}</h2>${rentalsData.cases.filter((c) => c.zone === z.id).map((c) => `<section class="case"><h3>${esc(c.name)} <small class="tag">${esc(c.ref)}</small></h3><p>${esc(c.blurb)}</p>${priceLine(c) ? `<p><b>${esc(priceLine(c))}</b>, confirmed in a written quote.</p>` : ''}<table class="gear"><thead><tr><th>Qty</th><th>Gear</th><th>Notes</th></tr></thead><tbody>${gearRows(c.gear)}${c.addon ? gearRows([{ qty: 1, model: c.addon.gear + ' (add-on)', tags: ['tech'], note: 'Only with our laser technician. Beams stay above the crowd unless the venue holds an approved variance.' }]) : ''}</tbody></table><p><small>${c.circuits ? `Draws about ${c.circuits} × 20A circuit${c.circuits > 1 ? 's' : ''}.` : c.provides ? `Provides a ${esc(c.provides)}.` : 'No power draw of its own.'}</small></p></section>`).join('')}`).join('')}
<h2>How it works</h2><ol><li>Build the manifest on the <a href="/#rentals">rentals screen</a>. It adds power, video path, and rider questions to your request.</li><li>We confirm exact gear, crew, delivery, and price in writing.</li><li>You accept the quote and we lock the date.</li></ol>
<p>Full inventory: ${owned.map((g) => esc(g.model)).join(' · ')}.</p>`
}), '/rentals/');

/* ---------- Stickers: /stickers/ (not in the main nav) ---------- */
const STICKERS = [
  { file: '01-banner', name: 'Banner', size: '4 × 2 in', note: 'QR', w: 1000, h: 500, alt: 'Banner sticker. Black label with the slanted No Nonsense Since 2024 logo and a QR code.' },
  { file: '02-next-drop', name: 'Ticket Stub', size: '4 × 2 in', note: 'QR · ticket die-cut', w: 1000, h: 500, alt: 'Ticket Stub sticker. Amber ticket stub with a QR code stub.' },
  { file: '03-find-the-rave', name: 'Route Poster', size: '2.5 × 3 in', note: 'QR', w: 833, h: 1000, alt: 'Route Poster sticker. Black poster with the No Nonsense logo, a pink X on a map-style route, and a small QR code.' },
  { file: '04-collective-label', name: 'Collective Label', size: '3.5 × 1.75 in', note: 'QR', w: 1000, h: 500, alt: 'Collective Label sticker. Paper-white label with the No Nonsense logo, No Nonsense Collective, Philadelphia after hours, and a QR code.' },
  { file: '05-nn-icon', name: 'NN Icon', size: '2.25 in square', note: 'Contour die-cut', w: 1000, h: 1000, alt: 'NN Icon sticker. Amber NN letters over pink dashes on a black rounded square with a white contour border.' },
  { file: '06-slant-logo', name: 'Slant Logo', size: '3.9 × 2.1 in', note: 'Contour die-cut', w: 1000, h: 526, alt: 'Slant Logo sticker. The slanted No Nonsense Since 2024 logo cut to its outline with a white border.' },
  { file: '07-x-marks-the-drop', name: 'X Circle', size: '2.4 in circle', note: 'Circle die-cut', w: 1000, h: 1000, alt: 'X Circle sticker. Black circle with a large pink X.' },
  { file: '08-find-the-rave', name: 'Text Cutout', size: '2.8 × 1.4 in', note: 'Contour die-cut', w: 1000, h: 488, alt: 'Text Cutout sticker. Two words, one in bone and one in amber, on black, cut to its outline with a white border.' },
  { file: '09-after-hours-seal', name: 'After Hours Seal', size: '3 in circle', note: 'Circle', w: 1000, h: 1000, alt: 'After Hours Seal sticker. Black circle with the amber NN icon in the middle and No Nonsense Collective around the edge.' },
  { file: '10-route-strip', name: 'Route Strip', size: '5 × 1.25 in', note: 'Strip', w: 1000, h: 250, alt: 'Route Strip sticker. Black strip with the No Nonsense logo, No Nonsense Collective, Philadelphia, after hours, nononsensephilly.com, and a dotted route ending at a pink X.' },
  { file: '11-rig-label', name: 'Rig Label', size: '3 × 2 in', note: 'Write-in rental-case label', w: 1000, h: 667, alt: 'Rig Label sticker. Rental-case label with the No Nonsense logo and blank write-in fields for rig type (DJ, sound, light), case number and return by.' },
  { file: '12-address-drop', name: 'Address Strip', size: '4 × 1.25 in', note: 'Strip', w: 1000, h: 313, alt: 'Address Strip sticker. Black strip with a pink X in a dashed circle.' },
];
const STICKER_ZIP = 'media/stickers/nononsense-sticker-pack.zip';
const zipKb = Math.round(fs.statSync(path.join(ROOT, STICKER_ZIP)).size / 1024 / 100) / 10;
const stickerCard = (s, i) => `<li class="sticker"><div class="well"><img src="/media/stickers/web/${s.file}.webp" width="${s.w}" height="${s.h}" alt="${esc(s.alt)}" decoding="async"${i < 2 ? ' fetchpriority="high"' : ' loading="lazy"'}></div>
<div class="cap"><p class="meta-line"><span class="num">${s.file.slice(0, 2)}</span><b>${esc(s.name)}</b><span class="size">${esc(s.size)}</span></p><p class="note">${esc(s.note)}</p>
<p class="files"><a href="/media/stickers/png/${s.file}.png" download="nononsense-${s.file}.png" aria-label="Download ${esc(s.name)} ${s.file.slice(0, 2)} PNG">PNG</a><a href="/media/stickers/svg/${s.file}.svg" download="nononsense-${s.file}.svg" aria-label="Download ${esc(s.name)} ${s.file.slice(0, 2)} SVG">SVG</a></p></div></li>`;
const STICKER_STYLE = `.stickers{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:16px;margin:20px 0 0;padding:0;list-style:none}
.sticker{display:flex;flex-direction:column;border:1px solid var(--border);border-radius:14px;background:var(--surface);overflow:hidden}
.well{display:flex;align-items:center;justify-content:center;aspect-ratio:4/3;padding:18px;background:#0d0b14}
.well img{display:block;max-width:100%;max-height:100%;width:auto;height:auto;object-fit:contain}
.cap{padding:12px 14px 14px}
.meta-line{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 10px;margin:0}
.num{font:500 12px/1.4 var(--mono);color:var(--rose);letter-spacing:.1em}
.size{margin-left:auto;font:500 12px/1.4 var(--mono);color:var(--muted)}
.note{margin:2px 0 8px;font:500 11px/1.4 var(--mono);letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.files{margin:0;display:flex;gap:8px}
.files a{display:inline-flex;align-items:center;justify-content:center;min-width:64px;min-height:40px;border:1px solid var(--border);border-radius:999px;color:var(--text);font:500 12px/1 var(--mono);letter-spacing:.08em;text-decoration:none}
.files a:hover,.files a:focus-visible{border-color:var(--amber);color:var(--amber)}
.pack-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;margin:18px 0 0}`;
writePage('stickers/index.html', shell({
  title: 'Stickers · No Nonsense Collective',
  desc: 'Twelve No Nonsense Collective die-cut stickers. Download the full-resolution PNG and SVG for every design, or the whole pack as a zip.',
  pathname: '/stickers/',
  image: `${SITE}/media/stickers/web/01-banner.webp`,
  imageAlt: 'No Nonsense Collective Banner sticker with a QR code',
  trail: [['Home', '/'], ['Stickers', '/stickers/']],
  extraStyle: STICKER_STYLE,
  body: `<p class="kicker">Stickers</p><h1>No Nonsense stickers</h1>
<p class="lede">Twelve die-cut stickers. Full-resolution PNG and SVG for every design.</p>
<div class="pack-row"><a class="btn" href="/${STICKER_ZIP}" download aria-label="Download the sticker pack, a zip of all 12 PNGs and SVGs">Download pack (zip, ${zipKb} MB)</a></div>
<p class="note" style="margin-top:14px">Sizes include the white border. The four QR codes open nononsensephilly.com. PNGs are 800 pixels per inch.</p>
<ul class="stickers" aria-label="Sticker sheet">
${STICKERS.map(stickerCard).join('\n')}
</ul>`
}), '/stickers/');

/* ---------- Privacy ---------- */
writePage('privacy/index.html', shell({
  title: 'Privacy · No Nonsense Collective',
  desc: 'What nononsensephilly.com collects, who handles it, and how to unsubscribe or have your data deleted.',
  pathname: '/privacy/',
  trail: [['Home', '/'], ['Privacy', '/privacy/']],
  body: `<p class="kicker">Privacy</p><h1>Privacy</h1>
<p class="meta">Last updated <time datetime="2026-11-20">Nov 20, 2026</time></p>
<p class="lede">What this site collects and who handles it.</p>
<ul>
<li><b>Analytics:</b> we count visits with Umami. It sets no cookies.</li>
<li><b>Video and music:</b> YouTube thumbnails load from YouTube. Videos and SoundCloud tracks load from their servers when you play them.</li>
<li><b>Forms:</b> the mailing list keeps your email. The contact form keeps your name, email and message. Both are stored with Upstash. Contact requests are sent to the crew through Resend.</li>
<li><b>Retention:</b> kept until you ask us to delete it.</li>
<li><b>Unsubscribe or delete your data:</b> email <a href="mailto:${SOCIAL.email}?subject=${encodeURIComponent('Privacy request')}">${SOCIAL.email}</a>.</li>
</ul>`
}), '/privacy/');

writePage('404.html', shell({
  title: 'Not found · No Nonsense Collective', desc: 'This page moved or does not exist.', pathname: '/404.html', noindex: true,
  body: `<p class="kicker">404</p><h1>Page not found</h1><p class="lede">This page moved or does not exist.</p><a class="btn" href="/">Home</a><a class="btn ghost" href="/events/">All events</a>`
}), '/404.html', false);

write('site.webmanifest', JSON.stringify({ name: 'No Nonsense Collective', short_name: 'No Nonsense', start_url: '/', display: 'standalone', background_color: '#07060c', theme_color: '#07060c', icons: [{ src: '/media/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/media/icon-512.png', sizes: '512x512', type: 'image/png' }] }, null, 2) + '\n');

/* ---------- sitemap + robots ---------- */
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemap.map((u) => `  <url><loc>${u.loc}</loc><lastmod>${u.lastmod}</lastmod></url>`).join('\n')}
</urlset>
`);
write('robots.txt', `User-agent: *\nAllow: /\nDisallow: /tools/\nDisallow: /scores-api/\nDisallow: /docs/\nDisallow: /staff/\n\nSitemap: ${SITE}/sitemap.xml\n`);

/* ---------- EXIF / GPS check ---------- */
function hasExif(file) {
  const b = fs.readFileSync(file);
  if (b[0] === 0xff && b[1] === 0xd8) { // JPEG: look for an APP1 Exif segment
    let i = 2;
    while (i + 4 < b.length && b[i] === 0xff) {
      const marker = b[i + 1], len = b.readUInt16BE(i + 2);
      if (marker === 0xe1 && b.toString('latin1', i + 4, i + 8) === 'Exif') return true;
      if (marker === 0xda) break;
      i += 2 + len;
    }
    return false;
  }
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return b.includes(Buffer.from('EXIF'));
  if (b.toString('latin1', 1, 4) === 'PNG') return b.includes(Buffer.from('eXIf'));
  return false;
}
function walk(dir) { return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => d.isDirectory() ? walk(path.join(dir, d.name)) : [path.join(dir, d.name)]); }
const tagged = walk(path.join(ROOT, 'media')).filter((f) => /\.(jpe?g|webp|png)$/i.test(f) && hasExif(f));
if (tagged.length) {
  console.warn('These images still carry EXIF data (can include GPS). Strip it before publishing:\n  ' + tagged.map((f) => path.relative(ROOT, f)).join('\n  '));
  if (args.has('--check')) process.exit(1);
}

console.log(`Built ${events.length} events (${upcoming.length} upcoming), ${artists.length} artists (${paged.length} with pages), ${rentalsData.cases.length} rental cases, ${sitemap.length} sitemap URLs.`);
