#!/usr/bin/env node
/* Fails if public copy mentions quiet rooms or says an address is released at 6 PM.
   Quiet-room addresses are not a thing (Dave, Dec 16 2026). Venue details are on the event page. */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const BAD = new RegExp('quiet[\\s\\u00a0-]+rooms?\\b|\\bat\\s+6\\s*PM\\b', 'i');
const EXT = /\.(html|json|ics|txt|xml|webmanifest|js)$/i;
const SKIP = /^(tests\/|node_modules\/|gear\/assets\/vendor\/|media\/|docs\/)/;

const files = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter((f) => f && EXT.test(f) && !SKIP.test(f));
const hits = [];
for (const f of files) {
  if (!fs.existsSync(path.join(ROOT, f))) continue;
  fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n').forEach((line, i) => {
    const m = BAD.exec(line);
    if (m) hits.push(`${f}:${i + 1}: ${line.slice(Math.max(0, m.index - 50), m.index + 70).trim()}`);
  });
}
if (hits.length) {
  console.error('Public copy must not mention quiet rooms or an address released at 6 PM.\n' + hits.join('\n'));
  process.exit(1);
}
console.log(`No quiet-room or 6 PM address claims in ${files.length} public files.`);
