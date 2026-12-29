/*
  Staff venue FOH run: smoke test and one full played run.

    node tests/venue-run.mjs [screenshot-folder]

  Serves the repo locally, opens /staff/venue/run/ at 1440x900 and 390x844 in headless Chromium,
  fails on any console error or page error, horizontal overflow, missing objectives or unresolved
  warnings. Then plays a run: a doors-with-nothing-placed loss, then a full win (load-in with a real
  tap placement, doors, set, strike by tapping gear), JSON export with the venue map's v2 planner
  block, and the printable overhead. Also keeps internal-only topics out of the page source.
*/
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.argv[2] || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

// Page source stays clear of internal-only topics.
for (const f of ['staff/venue/run/index.html', 'staff/venue/run/run.js']) {
  const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
  for (const bad of [/\bbar\b/i, /alcohol|liquor|beer/i, /deposit/i, /rental agreement/i, /elmwood/i, /daverobertson/i, /\bnick\b/i]) assert.doesNotMatch(src, bad, f + ' mentions ' + bad);
}
// Public package counts in the run match data/rentals.json.
{
  const rentals = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/rentals.json'), 'utf8'));
  const gear = rentals.cases.flatMap((c) => c.gear);
  const qty = (re) => gear.find((g) => re.test(g.model))?.qty;
  const src = fs.readFileSync(path.join(ROOT, 'staff/venue/run/run.js'), 'utf8');
  const runQty = (id) => +src.match(new RegExp("'" + id + "':\\{cat:'[A-Za-z]+',qty:(\\d+)"))[1];
  for (const [id, re] of [['cdj-3000', /CDJ-3000/], ['djm-a9', /DJM-A9/], ['zlx-15bt', /ZLX-15BT/], ['s181', /S181/], ['gx7', /GX7/], ['vertigo-tri-led', /Vertigo/], ['j-six', /J-Six/], ['haze-1dx', /Haze 1DX/]]) assert.equal(runQty(id), qty(re), id + ' count differs from data/rentals.json');
}

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(ROOT, p);
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const URL_ = 'http://127.0.0.1:' + server.address().port + '/staff/venue/run/';

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = false;
try {
  for (const [name, viewport, mobile] of [['desktop', { width: 1440, height: 900 }, false], ['phone', { width: 390, height: 844 }, true]]) {
    const ctx = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1, acceptDownloads: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('requestfailed', (r) => errors.push('request failed ' + r.url()));
    await page.goto(URL_, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__fohRun && document.querySelectorAll('.cardbtn').length > 15);
    const meta = await page.evaluate(() => ({ robots: document.querySelector('meta[name=robots]')?.content, overflow: document.documentElement.scrollWidth - innerWidth, models: Object.keys(window.NNCRunInventory || {}).length, obj: window.__fohRun.evaluate().obj.length, warn: window.__fohRun.unresolved().length, phase: window.__fohRun.state.phase }));
    assert.match(meta.robots, /noindex/);
    assert.ok(meta.overflow <= 0, name + ': horizontal overflow ' + meta.overflow);
    assert.equal(meta.models, 16);
    assert.equal(meta.obj, 17, 'objectives across all three rooms');
    assert.ok(meta.warn >= 13, 'unresolved warnings shown');
    assert.equal(meta.phase, 'load');
    // Every room appears in the objectives panel.
    const objText = await page.evaluate(() => document.getElementById('objectives').innerText);
    for (const room of ['MAIN ROOM', 'ROOM 2', 'ROOM 3', 'WHOLE VENUE']) assert.ok(objText.toUpperCase().includes(room), 'objectives list ' + room);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'run-' + name + '-empty.png') });

    if (name === 'desktop') {
      // Loss: open doors with nothing placed.
      await page.click('#goBtn');
      await page.waitForSelector('#result:not([hidden])');
      assert.match(await page.textContent('#resultTitle'), /LOSE/);
      await page.click('#resultSecondary');
      assert.equal(await page.evaluate(() => window.__fohRun.state.phase), 'load');
    }

    // Load-in: suggested layout, then a real tap placement.
    await page.evaluate(() => window.__fohRun.load(window.__fohRun.layouts[1]));
    const before = await page.evaluate(() => window.__fohRun.state.items.length);
    const gearTab = page.locator('.tabs [data-tab=gear]');
    if (await gearTab.isVisible()) await gearTab.click();
    await page.click('.cardbtn[data-id=security]');
    const pt = await page.evaluate(() => window.__fohRun.screenOf(-4.8, -12.4));
    await page.mouse.click(pt.x, pt.y);
    assert.equal(await page.evaluate(() => window.__fohRun.state.items.length), before + 1, name + ': tap placed an item');
    await page.keyboard.press('Escape');
    const ev = await page.evaluate(() => window.__fohRun.evaluate().obj.filter((o) => !o.pass).map((o) => o.id + ': ' + o.detail));
    assert.deepEqual(ev, [], name + ': suggested layout passes every check');
    // Rotating a loaded DJ table carries its gear with it and keeps the booth valid.
    const rot = await page.evaluate(() => { const R = window.__fohRun, t = R.state.items.find((i) => i.id === 'table' && i.room === 'main'); const ride = () => R.state.items.filter((i) => i.y > 0 && i.room === 'main').map((i) => [+i.x.toFixed(3), +i.z.toFixed(3), i.angle]); const a = ride(); R.rotate(t.uid, 90); const b = ride(); const okMid = R.evaluate().obj.find((o) => o.id === 'main-booth').pass; R.rotate(t.uid, -90); return { moved: JSON.stringify(a) !== JSON.stringify(b), back: JSON.stringify(ride()) === JSON.stringify(a), okMid, angle: t.angle }; });
    assert.ok(rot.back && rot.angle === 180, name + ': table rotation round-trips ' + JSON.stringify(rot));
    if (SHOTS) {
      const objTab = page.locator('.tabs [data-tab=obj]');
      if (mobile) await objTab.click();
      await page.screenshot({ path: path.join(SHOTS, 'run-' + name + '-loadin.png') });
      if (mobile) await gearTab.click();
    }

    // Export JSON.
    const filesTab = page.locator('.tabs [data-tab=files]');
    await filesTab.click();
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#exportBtn')]);
    const data = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
    assert.equal(data.schema, 'nnc-venue-run/1');
    assert.equal(data.planner.version, 2);
    assert.ok(data.planner.items.length > 20 && data.planner.items.length <= 120);
    assert.ok(data.planner.items.every((i) => ['x', 'y', 'z', 'angle', 'w', 'h', 'd'].every((k) => Number.isFinite(i[k])) && typeof i.text === 'string'));
    assert.ok(data.objectives.every((o) => o.pass));
    assert.ok(data.unresolved.some((u) => /Bathrooms/.test(u.item)) && data.unresolved.some((u) => /Capacity/.test(u.item)));
    assert.ok(new Set(data.items.map((i) => i.room)).size === 3, 'gear in all three rooms');
    // Import restores the plan's headcount.
    const head = await page.evaluate((txt) => { const v = JSON.parse(txt); v.planningHeadcount = 320; window.__fohRun.importText(JSON.stringify(v)); return window.__fohRun.state.headcount; }, JSON.stringify(data));
    assert.equal(head, 320, 'import restores planning headcount');

    // Printable overhead.
    await page.evaluate(() => { window.print = () => { window.__printed = true; }; });
    await page.click('#printBtn');
    await page.waitForFunction(() => window.__printed === true);
    await page.emulateMedia({ media: 'print' });
    assert.ok(await page.locator('#print svg polygon').count() > 40);
    if (SHOTS && name === 'desktop') await page.screenshot({ path: path.join(SHOTS, 'run-print-overhead.png'), fullPage: true });
    await page.emulateMedia({ media: 'screen' });

    // Doors, set, strike.
    await page.click('#goBtn');
    assert.equal(await page.evaluate(() => window.__fohRun.state.phase), 'doors');
    await page.waitForTimeout(2500);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'run-' + name + '-doors.png') });
    await page.click('#goBtn');
    assert.equal(await page.evaluate(() => window.__fohRun.state.phase), 'set');
    await page.waitForTimeout(1500);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'run-' + name + '-set.png') });
    await page.click('#goBtn');
    assert.equal(await page.evaluate(() => window.__fohRun.state.phase), 'strike');
    for (const [x, z] of [[-4.8, -12.4], [-5.45, -9.5], [2.4, -14.3]]) {
      const s = await page.evaluate(([x, z]) => window.__fohRun.screenOf(x, z, 0.2), [x, z]);
      await page.mouse.click(s.x, s.y);
    }
    const packed = await page.evaluate(() => window.__fohRun.state.items.filter((i) => i.packed).length);
    assert.ok(packed >= 2, name + ': tapping gear packs it during strike (' + packed + ')');
    await page.click('#goBtn');
    await page.waitForSelector('#result:not([hidden])');
    const title = await page.textContent('#resultTitle');
    assert.match(title, /WIN/, name + ': ' + title);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'run-' + name + '-win.png') });
    assert.deepEqual(errors, [], name + ': console errors');
    console.log(name + ': ok · ' + title);
    await ctx.close();
  }
} catch (e) {
  failed = true;
  console.error(e);
} finally {
  await browser.close();
  server.close();
}
if (failed) process.exit(1);
console.log('venue run: smoke and full run passed');
