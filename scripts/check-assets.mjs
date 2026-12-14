// Fails the build if dist exceeds Cloudflare free-plan Workers static asset limits (20,000 files, 25 MiB per file).
// Larger assets belong in R2. Run after `vite build`.
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const MAX_FILES = 20000, MAX_BYTES = 25 * 1024 * 1024, WARN_TOTAL = 500 * 1024 * 1024;
let files = 0, total = 0;
const bad = [];
(function walk(d) {
  for (const n of readdirSync(d)) {
    const p = join(d, n), s = statSync(p);
    if (s.isDirectory()) walk(p);
    else { files++; total += s.size; if (s.size > MAX_BYTES) bad.push(`${p} ${(s.size / 1048576).toFixed(1)} MiB`); }
  }
})(process.argv[2] ?? 'dist');

console.log(`${files} files, ${(total / 1048576).toFixed(1)} MiB total`);
if (files > MAX_FILES) { console.error(`Too many files (${files} > ${MAX_FILES}).`); process.exit(1); }
if (bad.length) { console.error('Over 25 MiB, move to R2:\n' + bad.join('\n')); process.exit(1); }
if (total > WARN_TOTAL) console.warn('Total over 500 MiB: consider streaming from R2.');
