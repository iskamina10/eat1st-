// Lists translation keys referenced in source, and (if strings.ts exists) which are missing.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = walk(new URL('../src', import.meta.url).pathname).filter((f) => /\.(ts|tsx)$/.test(f) && !f.includes('strings.ts'));
const keys = new Set(); const prefixes = new Set();
for (const f of files) {
  const s = readFileSync(f, 'utf8');
  for (const m of s.matchAll(/['"`]((?:[a-z][a-zA-Z0-9]*)(?:\.[a-zA-Z0-9_]+)+)['"`]/g)) keys.add(m[1]);
  for (const m of s.matchAll(/['"`]([a-z][a-zA-Z0-9.]*\.)['"`]\s*\+/g)) prefixes.add(m[1]);
  for (const m of s.matchAll(/`([a-z][a-zA-Z0-9.]*\.)\$\{/g)) prefixes.add(m[1]);
}
const ignore = /^(eat1st\.|.*\.(tsx?|css|jpg|svg|mjs)$|document\.|window\.|localStorage|sessionStorage|e\.|r\.|res\.|\d)/;
const list = [...keys].filter((k) => !ignore.test(k)).flatMap((k) => (/^n\.[a-zA-Z]+$/.test(k) ? [k + '.title', k + '.msg'] : [k])).sort();
let dict = {};
const sp = new URL('../src/i18n/strings.ts', import.meta.url).pathname;
if (existsSync(sp)) { const src = readFileSync(sp, 'utf8'); for (const m of src.matchAll(/\["([^"]+)",/g)) dict[m[1]] = 1; }
if (process.argv[2] === 'missing') { console.log(list.filter((k) => !dict[k]).join('\n')); console.error('prefixes:', [...prefixes].sort().join(' ')); }
else console.log(list.join('\n'), '\n--prefixes--\n', [...prefixes].sort().join('\n'));
