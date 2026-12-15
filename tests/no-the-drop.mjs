#!/usr/bin/env node
/* Fails if the phrase "the drop" appears in anything the site publishes:
   public HTML, JSON data, calendar files, scores-api user-facing strings, docs.
   The mailing list is called the mailing list. API routes (/api/drop), the DROP_* env names and
   Umami event names stay; none of them contain the phrase. */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const PHRASE = /\bthe[\s\u00a0]+drops?\b/i;
const EXT = /\.(html|json|ics|md|txt|xml|webmanifest|js|mjs)$/i;
const SKIP = /^(tests\/|node_modules\/|gear\/assets\/vendor\/|media\/)/;

const files = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter((f) => f && EXT.test(f) && !SKIP.test(f));
const hits = [];
for (const f of files) {
  if (!fs.existsSync(path.join(ROOT, f))) continue;
  const lines = fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n');
  lines.forEach((line, i) => { const m = PHRASE.exec(line); if (m) hits.push(`${f}:${i + 1}: ${line.slice(Math.max(0, m.index - 40), m.index + 60).trim()}`); });
}
if (hits.length) {
  console.error('The phrase "the drop" is not allowed in public copy. Call it the mailing list.\n' + hits.join('\n'));
  process.exit(1);
}
console.log(`No "the drop" in ${files.length} public files.`);
