/*
  /stickers/ checks: the page is generated, lists all 12 stickers with alt text, every image and
  download it links to exists, the zip holds the same 12 PNGs and SVGs, it is in the sitemap, and it is not in the main nav.
*/
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(ROOT, 'stickers/index.html'), 'utf8');
let n = 0;
const check = (name, fn) => { fn(); n++; console.log('ok  ' + name); };

check('page has title, description, canonical and one h1', () => {
  assert.match(html, /<title>Stickers · No Nonsense Collective<\/title>/);
  assert.match(html, /<meta name="description" content="[^"]{40,}">/);
  assert.match(html, /<link rel="canonical" href="https:\/\/nononsensephilly\.com\/stickers\/">/);
  assert.equal((html.match(/<h1[ >]/g) || []).length, 1);
});

const cards = [...html.matchAll(/<li class="sticker">([\s\S]*?)<\/li>/g)].map((m) => m[1]);
check('12 numbered cards, 01 to 12, each with name and print size', () => {
  assert.equal(cards.length, 12);
  cards.forEach((c, i) => {
    const num = String(i + 1).padStart(2, '0');
    assert.ok(c.includes(`<span class="num">${num}</span>`), `card ${num} number`);
    assert.match(c, /<b>[^<]+<\/b><span class="size">[^<]*\bin\b[^<]*<\/span>/, `card ${num} name and size`);
  });
});

check('every image has non-empty alt text and width/height', () => {
  const imgs = [...html.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
  assert.equal(imgs.length, 12);
  for (const img of imgs) {
    assert.match(img, / alt="[^"]{10,}"/, img);
    assert.match(img, / width="\d+" height="\d+"/, img);
  }
});

const local = (href) => path.join(ROOT, decodeURIComponent(href.split(/[?#]/)[0]));
check('every local link and image on the page exists', () => {
  const refs = [...html.matchAll(/\b(?:href|src)="(\/[^"]*)"/g)].map((m) => m[1]).filter((h) => !h.startsWith('//'));
  assert.ok(refs.length >= 12 * 3 + 1);
  for (const h of refs) {
    const p = local(h);
    const f = h.endsWith('/') ? path.join(p, 'index.html') : p;
    assert.ok(fs.existsSync(f), `missing ${h}`);
  }
});

check('each card links its own PNG and SVG download', () => {
  cards.forEach((c, i) => {
    const num = String(i + 1).padStart(2, '0');
    assert.match(c, new RegExp(`href="/media/stickers/png/${num}-[a-z-]+\\.png" download=`), `card ${num} png`);
    assert.match(c, new RegExp(`href="/media/stickers/svg/${num}-[a-z-]+\\.svg" download=`), `card ${num} svg`);
  });
});

check('zip download is linked and holds the same 12 PNGs and 12 SVGs', () => {
  assert.match(html, /href="\/media\/stickers\/nononsense-sticker-pack\.zip" download/);
  const zip = path.join(ROOT, 'media/stickers/nononsense-sticker-pack.zip');
  const listing = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).trim().split('\n');
  for (const dir of ['png', 'svg']) {
    const onDisk = fs.readdirSync(path.join(ROOT, 'media/stickers', dir)).sort();
    assert.equal(onDisk.length, 12);
    assert.deepEqual(listing.filter((f) => f.startsWith(dir + '/')).map((f) => f.slice(4)).sort(), onDisk);
    for (const f of onDisk) {
      const inZip = execFileSync('unzip', ['-p', zip, `${dir}/${f}`], { maxBuffer: 1 << 24 });
      assert.ok(inZip.equals(fs.readFileSync(path.join(ROOT, 'media/stickers', dir, f))), `${dir}/${f} differs from zip`);
    }
  }
});

check('in sitemap, not in main nav or footer', () => {
  assert.match(fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8'), /<loc>https:\/\/nononsensephilly\.com\/stickers\/<\/loc>/);
  for (const m of html.matchAll(/<(header|footer)\b[\s\S]*?<\/\1>/g)) assert.ok(!m[0].includes('/stickers/'), 'stickers link in nav/footer');
});

check('no private email or phone numbers on the page or in the sticker files', () => {
  const bad = /DaveRobertson9353|\b\d{3}[-. ]\d{3}[-. ]\d{4}\b/i;
  assert.ok(!bad.test(html));
  for (const f of fs.readdirSync(path.join(ROOT, 'media/stickers/svg'))) assert.ok(!bad.test(fs.readFileSync(path.join(ROOT, 'media/stickers/svg', f), 'utf8').replace(/\sd="[^"]*"/g, '')), f);
  const readme = execFileSync('unzip', ['-p', path.join(ROOT, 'media/stickers/nononsense-sticker-pack.zip'), 'README.md'], { encoding: 'utf8' });
  assert.ok(!bad.test(readme), 'zip README');
  assert.ok(!/preview|not published|\/workspace|erosyn/i.test(readme), 'zip README still has draft or internal wording');
});

console.log(`${n} sticker checks passed`);
