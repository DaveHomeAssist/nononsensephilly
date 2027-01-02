/* Home screen: the next show leads with logistics from data/events.json (or, right after a show with nothing
   announced, a recap of it with the mailing list), nothing is invented,
   and the page still works at phone size. Run: node tests/home.mjs (needs playwright + axe-core for part 3). */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const homeBlock = (html) => {
  const m = html.match(/<!-- nn:home -->([\s\S]*?)<!-- \/nn:home -->/);
  assert.ok(m, 'index.html is missing the nn:home block');
  return m[1];
};
const hero = (block) => (block.match(/<article class="hx-next[\s\S]*?<\/article>/) || [''])[0];
let passed = 0;
const ok = (name) => { passed++; console.log('ok  ' + name); };

/* ---------- 1. The committed build ---------- */
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const block = homeBlock(html);
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/events.json'), 'utf8')).events;
const end = (e) => new Date(e.end || e.start || 0);
const next = data.filter((e) => e.status !== 'cancelled' && e.start && end(e) > new Date()).sort((a, b) => a.start.localeCompare(b.start))[0];
/* Same rule as tools/build.mjs: with nothing upcoming, the last show gets a recap hero for RECAP_DAYS after it ends. */
const RECAP_DAYS = 30;
const lastPast = data.filter((e) => e.status !== 'cancelled' && (e.end || e.start) && end(e) <= new Date()).sort((a, b) => end(b) - end(a))[0];
const recap = !next && lastPast && (Date.now() - end(lastPast)) <= RECAP_DAYS * 864e5 ? lastPast : null;
/* The recap card: a thank-you for the last show plus the mailing list, built only from event data. */
function assertRecap(h, e, where) {
  assert.match(h, /<article class="hx-next hx-next--recap"/, where + ': the hero should be the recap card');
  assert.match(h, new RegExp('data-hx-recap="' + e.slug + '"'), where + ': recap should be for ' + e.slug);
  assert.doesNotMatch(h, /data-hx-event=/, where + ': a past show must not be presented as the next show');
  assert.match(h, /hx-state--past">Past show</, where + ': recap is labelled as a past show');
  assert.ok(h.replace(/<[^>]+>/g, '').includes(e.title), where + ': recap title comes from the event title');
  for (const label of ['Date', 'Hours', 'Venue']) assert.match(h, new RegExp('<dt>' + label + '</dt>'), where + ': recap is missing ' + label);
  assert.ok(h.includes(e.dateLabel.replace(/&/g, '&amp;')), where + ': recap date comes from dateLabel');
  assert.match(h, /data-open-news[^>]*>Join the mailing list</, where + ': recap offers the mailing list');
  assert.match(h, new RegExp('href="/events/' + e.slug + '/"'), where + ': recap links the event page');
  assert.doesNotMatch(h, /data-umami-event="ticket-click"|Get tickets/, where + ': a past show must not sell tickets');
  assert.doesNotMatch(h, /\$\d|sold out|selling fast|attendance|attendees|capacity|\bthe drop\b|!/i, where + ': no money, headcount, scarcity, hype or "the drop"');
  for (const act of (e.lineup || []).filter((x) => !/^(tba|tbd|tbc|mystery|special guest|more)\b/i.test(x))) assert.ok(h.includes(act.replace(/&/g, '&amp;')), where + ': listed act missing: ' + act);
  if (!(e.lineup || []).includes('Primordial Archetype')) assert.doesNotMatch(h, /Primordial Archetype/, where + ': lineup credits come from data, not the flyer');
  assert.doesNotMatch(h, /\bFREQ\b/, where + ': FREQ was replaced on the AfterJinx 2026 lineup');
  assert.doesNotMatch(h, /\d+\s+[A-Z][a-z]+\s+(Ave|St|Street|Avenue|Rd|Road|Blvd)\b/, where + ': no street address on home');
}

if (next) {
  const h = hero(block);
  assert.match(h, new RegExp('data-hx-event="' + next.slug + '"'), 'the hero should be the next upcoming show');
  for (const label of ['Date', 'Age', 'Venue', 'Price', 'Tickets']) assert.match(h, new RegExp('<dt>' + label + '</dt>'), 'hero is missing ' + label);
  assert.match(h, /<dt>(Doors|Starts)<\/dt>/, 'hero is missing doors or start time');
  assert.ok(h.includes(next.dateLabel.replace(/&/g, '&amp;')), 'hero date should come from dateLabel');
  if (next.status !== 'on-sale' || !next.ticketUrl) {
    assert.doesNotMatch(h, /data-umami-event="ticket-click"/, 'a show that is not on sale must not show a ticket link');
    assert.match(h, /data-open-news/, 'a show that is not on sale should offer the mailing list');
    assert.match(h, /<dt>Price<\/dt><dd>TBA<\/dd>/, 'no price is shown until data carries one');
  }
  if (!(next.tiers || []).length) assert.doesNotMatch(h, /\$\d/, 'hero shows a dollar figure the data does not carry');
  ok('hero leads with ' + next.slug + ': date, doors, age, venue, price, tickets');
}
if (!next && recap) {
  assertRecap(hero(block), recap, 'committed build');
  ok('no upcoming show, ' + recap.slug + ' ended within ' + RECAP_DAYS + ' days: hero is the recap card with the mailing list');
}
if (!next && !recap) {
  /* No upcoming show: the generator renders the TBA card, which carries no Date/Age/Venue/Price/Tickets facts. */
  const h = hero(block);
  assert.match(h, /<article class="hx-next hx-next--none"/, 'with no upcoming show the hero should be the TBA card');
  assert.match(h, /<h2 id="hx-next-title" class="hx-title">TBA<\/h2>/, 'the TBA card should say TBA');
  assert.match(h, /Nothing is announced\./, 'the TBA card should say nothing is announced');
  assert.match(h, /data-open-news/, 'the TBA card should offer the mailing list');
  assert.doesNotMatch(h, /data-hx-event=/, 'the TBA card must not point at a past show');
  assert.doesNotMatch(h, /data-umami-event="ticket-click"/, 'the TBA card must not show a ticket link');
  ok('no upcoming show: hero shows the TBA card with the mailing list');
}
assert.doesNotMatch(block, /DaveRobertson|@gmail\.com(?<!nononsensephl@gmail\.com)/i, 'only the public email may appear');
for (const m of block.matchAll(/[\w.+-]+@[\w-]+\.[\w.]+/g)) assert.equal(m[0], 'nononsensephl@gmail.com', 'unexpected email on home: ' + m[0]);
assert.equal((html.match(/<script defer src="https:\/\/cloud\.umami\.is\/script\.js" data-website-id="b366ee05-3f6a-4249-87e3-0f11c3f1e50a" data-domains="nononsensephilly\.com">/g) || []).length, 1, 'Umami tag must stay exactly as it was');
assert.equal((html.match(/id="home"/g) || []).length, 1);
assert.match(html, /<section id="map" class="panel map-home"/, 'the map and game moved to #map');
assert.doesNotMatch(block, /\/stickers\//, 'stickers stay sitemap-only, not linked from home');
assert.doesNotMatch(block, /\$\d+\s*(\/|per)\s*day|priceFrom/i, 'rentals stay quote-only on home');
ok('public email only, Umami unchanged, map kept at #map, no rental prices, no stickers link');

/* AfterJinx has ended: no active reservation or sale prompts on any public event surface. */
const afterjinx = data.find(e => e.slug === 'afterjinx-2026');
assert.equal(afterjinx.status, 'past');
assert.equal(afterjinx.addressRequest, false);
assert.doesNotMatch(html, /afterjinx-2026\/#venue-address/);
const afterjinxPage = fs.readFileSync(path.join(ROOT, 'events/afterjinx-2026/index.html'), 'utf8');
assert.match(afterjinxPage, /Afterparty · Past/);
assert.doesNotMatch(afterjinxPage, /Get the venue address|Request address|data-address-request|data-umami-event="ticket-click"|Add to calendar|Current ticket pricing/);
assert.match(html, /data-event="afterjinx-2026" data-phase="past"/);
ok('AfterJinx archive has no live ticket or address requests');

/* ---------- 2. Scratch builds: on sale, and a quiet room ---------- */
function scratchSite(mutate, all) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nn-home-'));
  for (const f of fs.readdirSync(ROOT)) {
    if (['.git', 'node_modules', 'media', 'gear', 'flyer-kit'].includes(f)) continue;
    fs.cpSync(path.join(ROOT, f), path.join(tmp, f), { recursive: true });
  }
  for (const f of ['media', 'gear', 'flyer-kit', 'node_modules']) if (fs.existsSync(path.join(ROOT, f))) fs.symlinkSync(path.join(ROOT, f), path.join(tmp, f));
  const copy = JSON.parse(fs.readFileSync(path.join(tmp, 'data/events.json'), 'utf8'));
  const show = copy.events.find((e) => e.slug === 'afterjinx-2026');
  show.start = '2099-06-01T22:00:00-04:00'; show.end = '2099-06-02T03:00:00-04:00'; show.status = 'announced';
  mutate(show);
  if (all) all(copy.events);
  fs.writeFileSync(path.join(tmp, 'data/events.json'), JSON.stringify(copy, null, 2));
  execFileSync(process.execPath, [path.join(tmp, 'tools/build.mjs')], { cwd: tmp, stdio: 'pipe' });
  return { dir: tmp, cleanup: () => fs.rmSync(tmp, { recursive: true, force: true }) };
}
function scratch(mutate, all) {
  const site = scratchSite(mutate, all);
  try { return hero(homeBlock(fs.readFileSync(path.join(site.dir, 'index.html'), 'utf8'))); } finally { site.cleanup(); }
}
const onSale = scratch((s) => { s.status = 'on-sale'; s.ticketUrl = 'https://tickets.example/show'; s.tiers = [{ name: 'GA', price: 30 }, { name: 'Door', price: 40 }]; });
assert.match(onSale, /href="https:\/\/tickets\.example\/show"[^>]*data-umami-event="ticket-click" data-umami-event-event="afterjinx-2026">Get tickets</, 'on-sale hero should link the ticket page with the ticket-click event');
assert.match(onSale, /<dt>Price<\/dt><dd>From \$30<\/dd>/);
assert.match(onSale, /<dt>Tickets<\/dt><dd>On sale<\/dd>/);
ok('on-sale show: hero ticket link carries ticket-click, price comes from tiers');
const noTiers = scratch((s) => { s.status = 'on-sale'; s.ticketUrl = 'https://tickets.example/show'; delete s.tiers; });
assert.doesNotMatch(noTiers.replace(/<p class="hx-sum">.*?<\/p>/, ''), /\$\d/, 'no tiers means no dollar figure in the facts');
ok('on-sale show without tiers shows no price');
const quiet = scratch((s) => { s.venue = { name: 'Secret Warehouse 123 Fake St', area: 'Kensington', public: false }; });
assert.doesNotMatch(quiet, /Secret Warehouse|Fake St/, 'a non-public venue name or address leaked onto home');
assert.match(quiet, /<dt>Venue<\/dt><dd>Kensington<\/dd>/);
ok('quiet room: home shows the area only');
/* Post-show: last night's show is over and nothing else is on the calendar. */
const DAY = 864e5, iso = (t) => new Date(t).toISOString();
const pastOnly = (evs) => { for (const e of evs) if (e.slug !== 'afterjinx-2026') { delete e.start; delete e.end; e.sortDate = '2020-01-01'; } };
const justEnded = (s) => { s.start = iso(Date.now() - 1.3 * DAY); s.end = iso(Date.now() - DAY); };
const recapFixture = (() => { const copy = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/events.json'), 'utf8')).events.find((e) => e.slug === 'afterjinx-2026'); justEnded(copy); return copy; })();
assertRecap(scratch(justEnded, pastOnly), recapFixture, 'fixture: show ended yesterday');
ok('fixture: a show that ended yesterday with nothing upcoming gets the recap card');
const stale = scratch((s) => { s.start = iso(Date.now() - 61 * DAY); s.end = iso(Date.now() - 60 * DAY); }, pastOnly);
assert.match(stale, /<article class="hx-next hx-next--none"/, 'a show that ended ' + 60 + ' days ago falls back to the TBA card');
assert.doesNotMatch(stale, /hx-next--recap/);
ok('fixture: after ' + RECAP_DAYS + ' days the recap steps aside for the TBA card');
const upAgain = scratch((s) => { s.status = 'announced'; }, pastOnly);
assert.match(upAgain, /data-hx-event="afterjinx-2026"/, 'an upcoming show takes the hero back from the recap');
assert.doesNotMatch(upAgain, /hx-next--recap|hx-next--none/);
ok('fixture: an upcoming show replaces the recap with the next-show card');

/* ---------- 3. In the browser: the home screen never scrolls ---------- */
let chromium;
try { ({ chromium } = await import('playwright')); } catch { console.log('skip browser checks: playwright is not installed'); }
function serve(dir) {
  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      try {
        const p = path.resolve(dir, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
        if (!p.startsWith(dir + '/')) { res.writeHead(403).end(); return; }
        const types = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
        res.setHeader('Content-Type', types[path.extname(p)] || 'application/octet-stream');
        res.end(fs.readFileSync(p));
      } catch { res.writeHead(404).end(); }
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, origin: 'http://127.0.0.1:' + server.address().port }));
  });
}
const SIZES = [[1440, 900], [1024, 768], [390, 844], [375, 667]];
/* Everything measured inside the page. Returns a list of problems; empty means the screen fits. */
const measure = () => {
  const bad = [];
  const de = document.documentElement, home = document.getElementById('home');
  const fits = (label, el) => {
    /* 1px of slack: scrollHeight rounds up where clientHeight rounds down */
    if (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1) bad.push(label + ' scrolls or clips: ' + el.scrollWidth + 'x' + el.scrollHeight + ' in ' + el.clientWidth + 'x' + el.clientHeight);
  };
  fits('html', de); fits('body', document.body);
  for (let el = home; el && el !== document.body; el = el.parentElement) fits(el.tagName.toLowerCase() + (el.id ? '#' + el.id : ''), el);
  for (const el of home.querySelectorAll('*')) {
    const cs = getComputedStyle(el);
    if (['inline', 'contents', 'none'].includes(cs.display) || (!el.clientHeight && !el.clientWidth)) continue;
    if (el.classList.contains('sr-only') || el.closest('.sr-only')) continue;
    if (el.classList.contains('hx-lineup')) continue; /* a long lineup is cut to two lines on purpose; it holds no links */
    if (['auto', 'scroll'].includes(cs.overflowY) || ['auto', 'scroll'].includes(cs.overflowX)) bad.push('inner scroller: ' + el.className);
    fits('.' + String(el.className).split(' ')[0], el);
  }
  const vp = { w: de.clientWidth, h: de.clientHeight }, hr = home.getBoundingClientRect();
  const live = [...home.querySelectorAll('a[href],button')].filter((e) => !e.closest('[hidden]') && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0);
  if (!live.length) bad.push('no links on home');
  for (const el of live) {
    const r = el.getBoundingClientRect(), name = (el.textContent || el.getAttribute('aria-label') || el.className).trim().slice(0, 24);
    if (r.left < hr.left - 1 || r.right > hr.right + 1 || r.top < hr.top - 1 || r.bottom > hr.bottom + 1) bad.push('outside the home panel: ' + name);
    if (r.right > vp.w + 1 || r.bottom > vp.h + 1 || r.left < -1 || r.top < -1) bad.push('outside the viewport: ' + name);
    if (r.height < 44 && !el.classList.contains('text-link')) bad.push('tap target under 44px: ' + name + ' ' + Math.round(r.height));
    if (parseFloat(getComputedStyle(el).fontSize) < 12) bad.push('text under 12px: ' + name);
  }
  for (const el of home.querySelectorAll('dt,dd,small,span,b,p,h2')) {
    if (el.children.length && !['dd', 'p'].includes(el.tagName.toLowerCase())) continue;
    const fs = parseFloat(getComputedStyle(el).fontSize);
    if (fs < 11 && el.getBoundingClientRect().width) bad.push('text under 11px: ' + el.textContent.trim().slice(0, 20));
  }
  return bad;
};
async function browserChecks(origin, label, shotDir, mode) {
  const axe = fs.readFileSync(path.join(ROOT, 'node_modules/axe-core/axe.min.js'), 'utf8');
  const browser = await chromium.launch({ headless: true });
  try {
    for (const [w, h] of SIZES) for (const theme of ['dark', 'light']) {
      const tag = label + ' ' + w + 'x' + h + ' ' + theme;
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: theme, reducedMotion: 'reduce' });
      await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(origin + '/');
      await page.evaluate((t) => { try { localStorage.setItem('nononsense-theme', t); } catch {} document.documentElement.setAttribute('data-theme', t); }, theme);
      assert.equal(await page.locator('#home').evaluate((el) => el.classList.contains('is-active')), true);
      await page.waitForTimeout(400);
      assert.deepEqual(await page.evaluate(measure), [], tag + ': the home screen must fit without scrolling');
      assert.equal(await page.locator('#home .hx-actions .btn, #home .hx-actions .text-link').first().isVisible(), true, tag + ': call to action is visible');
      if (mode === 'recap') {
        const rc = page.locator('#home article.hx-next.hx-next--recap');
        assert.equal(await rc.isVisible(), true, tag + ': recap card visible');
        for (const k of ['Date', 'Hours', 'Venue']) assert.equal(await rc.locator('.hx-facts dt', { hasText: new RegExp('^' + k + '$') }).first().isVisible(), true, tag + ': recap ' + k + ' visible');
        assert.equal(await rc.locator('[data-open-news]').first().isVisible(), true, tag + ': recap offers the mailing list');
        assert.equal(await rc.locator('a.hx-more[href^="/events/"]').first().isVisible(), true, tag + ': recap links the event page');
        assert.equal(await page.locator('#home .hx-next[data-hx-event]').count(), 0, tag + ': no past show is presented as next');
      } else if (mode === 'tba') {
        /* No upcoming show: accept the TBA card and check it renders, instead of the next-show facts. */
        const tba = page.locator('#home article.hx-next.hx-next--none');
        assert.equal(await tba.isVisible(), true, tag + ': TBA card visible when no show is upcoming');
        assert.equal((await tba.locator('.hx-title').innerText()).trim(), 'TBA', tag + ': TBA card says TBA');
        assert.match(await tba.textContent(), /Nothing is announced\./, tag + ': TBA card says nothing is announced');
        assert.equal(await tba.locator('[data-open-news]').first().isVisible(), true, tag + ': TBA card offers the mailing list');
        assert.equal(await page.locator('#home .hx-next[data-hx-event]').count(), 0, tag + ': no past show is presented as next');
      } else {
        for (const k of ['Date', 'Age', 'Venue', 'Price', 'Tickets']) assert.equal(await page.locator('#home .hx-facts dt', { hasText: new RegExp('^' + k + '$') }).first().isVisible(), true, tag + ': ' + k + ' fact visible');
      }
      /* Wheel, keys and touch must not move anything. */
      await page.mouse.move(w / 2, h / 2); await page.mouse.wheel(0, 900);
      await page.keyboard.press('Space'); await page.keyboard.press('End');
      await page.waitForTimeout(150);
      assert.deepEqual(await page.evaluate(() => [scrollX, scrollY, document.getElementById('home').scrollTop]), [0, 0, 0], tag + ': nothing scrolled');
      assert.deepEqual(await page.evaluate(measure), [], tag + ': still fits after scroll input');
      /* Wait out the mailing-list timer: it must not appear on Home, and Tab must never land under anything. */
      await page.waitForTimeout(4200);
      assert.equal(await page.locator('#drop-toast').isVisible(), false, tag + ': the mailing-list bar stays off the home screen');
      await page.evaluate(() => document.activeElement && document.activeElement.blur());
      for (let i = 0; i < 24; i++) {
        await page.keyboard.press('Tab');
        const hit = await page.evaluate(() => {
          const a = document.activeElement; if (!a || a === document.body) return null;
          const r = a.getBoundingClientRect(); if (!r.width) return 'zero-size ' + a.className;
          const top = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 20));
          const inView = r.top >= -1 && r.bottom <= innerHeight + 1 && r.left >= -1 && r.right <= innerWidth + 1;
          return (a === top || a.contains(top) || (top && top.contains(a)) ? '' : 'covered by ' + (top && (top.id || top.className)) + ': ' + (a.textContent || '').trim().slice(0, 20)) + (inView ? '' : ' outside viewport: ' + (a.textContent || '').trim().slice(0, 20));
        });
        assert.ok(!hit, tag + ': Tab ' + (i + 1) + ' ' + hit);
      }
      assert.deepEqual(await page.evaluate(measure), [], tag + ': still fits after Tab');
      if (shotDir) { fs.mkdirSync(shotDir, { recursive: true }); await page.evaluate(() => document.activeElement && document.activeElement.blur()); await page.screenshot({ path: path.join(shotDir, 'home-' + label + '-' + w + 'x' + h + '-' + theme + '.png') }); }
      await ctx.close();
      ok(tag + ': fits with no scrolling, Tab stays clear, mailing-list bar off Home');
    }
    /* Former booking URLs and guest credits must never solicit bookings. */
    if (label === 'live') {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
      await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
      const page = await ctx.newPage();
      for (const slug of ['trowl', 'justin-hawkes', 'illixir']) {
        await page.goto(origin + '/?credit-test=' + slug + '#artist/' + slug);
        await page.locator('#artist-sheet[open]').waitFor();
        const artist = page.locator('#artist-sheet');
        assert.match(await artist.innerText(), /Appearance credits only/);
        assert.equal(await artist.locator('[data-book-artist], [data-umami-event="artist-book"], a[href="#contact"]').count(), 0);
      }
      await page.goto(origin + '/?credit-test=legacy#book/trowl');
      await page.locator('#artist-sheet[open]').waitFor();
      assert.match(page.url(), /#artist\/trowl$/);
      assert.equal(await page.locator('#c-message').inputValue(), '');
      assert.equal(await page.locator('#contact').evaluate(el => el.classList.contains('is-active')), false);
      await page.goto(origin + '/?credit-test=unknown#book/nonexistent-artist');
      assert.equal(await page.locator('#lineup').evaluate(el => el.classList.contains('is-active')), true);
      assert.equal(await page.locator('#c-message').inputValue(), '');
      await page.goto(origin + '/artists/trowl/');
      assert.match(await page.locator('main').innerText(), /Appearance credits only/);
      assert.equal(await page.locator('main a[href*="#book/"]').count(), 0);
      await ctx.close();
      ok('artist credits and retired booking links never prefill contact');
    }
    /* Axe, the mailing list, and the map, once per theme at phone and desktop size. */
    for (const [w, h] of [[375, 667], [1440, 900]]) for (const theme of ['dark', 'light']) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: theme, reducedMotion: 'reduce' });
      await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(origin + '/');
      await page.evaluate(axe);
      const report = await page.evaluate(async () => axe.run(document.querySelector('#home'), { resultTypes: ['violations'] }));
      const bad = report.violations.filter((v) => ['serious', 'critical'].includes(v.impact));
      assert.deepEqual(bad.map((v) => v.id + ': ' + v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')), [], w + 'px ' + theme + ': axe');
      await page.locator('#home [data-open-news]').first().click();
      assert.equal(await page.locator('#newsletter').isVisible(), true, 'mailing list dialog should open from home');
      await page.keyboard.press('Escape');
      for (const [tile, panel] of [['Calendar', 'events'], ['Artists', 'lineup'], ['Rentals', 'rentals'], ['Map', 'map']]) {
        await page.goto(origin + '/');
        await page.locator('#home .hx-t', { hasText: tile }).first().click();
        assert.equal(await page.locator('#' + panel).evaluate((el) => el.classList.contains('is-active')), true, tile + ' tile should open #' + panel);
      }
      assert.deepEqual(errors, []);
      await ctx.close();
      ok(label + ' ' + w + 'x' + h + ' ' + theme + ': axe clean, mailing list opens, tiles reach their screens');
    }
  } finally { await browser.close(); }
}
if (chromium) {
  const live = await serve(ROOT);
  try { await browserChecks(live.origin, 'live', process.env.HOME_SHOTS, next ? 'next' : recap ? 'recap' : 'tba'); } finally { live.server.close(); }
  const quiet = scratchSite((s) => { s.start = '2020-01-01T23:00:00-05:00'; s.end = '2020-01-02T04:00:00-05:00'; }, pastOnly);
  const qs = await serve(quiet.dir);
  try { await browserChecks(qs.origin, 'tba', process.env.HOME_SHOTS, 'tba'); } finally { qs.server.close(); quiet.cleanup(); }
  const sale = scratchSite((s) => { s.status = 'on-sale'; s.ticketUrl = 'https://posh.vip/e/afterjinx-2026'; s.doors = '11:45 PM'; s.tiers = [{ name: 'General admission', price: 30 }]; });
  const srv = await serve(sale.dir);
  try { await browserChecks(srv.origin, 'onsale', process.env.HOME_SHOTS, 'next'); } finally { srv.server.close(); sale.cleanup(); }
}
console.log(passed + ' home checks passed');
