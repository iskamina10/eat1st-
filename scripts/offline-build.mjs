// Dependency-light build (esbuild + Tailwind compile API) used when Vite cannot be installed.
// Normal workflow is `npm run dev` / `npm run build` (Vite). This produces dist-offline/ for static serving.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, cpSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(dirname(new URL(import.meta.url).pathname), '..');
const roots = [root, process.env.FL_TOOLS ?? '/opt/npm-tools'].map((r) => join(r, 'node_modules'));
const req = createRequire(join(root, 'package.json'));
const find = (name) => { for (const r of roots) if (existsSync(join(r, name))) return join(r, name); throw new Error(`Cannot find ${name}`); };

const esbuild = req(find('esbuild'));
const twDir = find('tailwindcss');
const { compile } = await import(pathToFileURL(join(twDir, 'dist/lib.mjs')).href);

const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const srcFiles = walk(join(root, 'src')).filter((f) => /\.(tsx?|html)$/.test(f));
const candidates = new Set();
for (const f of [...srcFiles, join(root, 'index.html')]) for (const m of readFileSync(f, 'utf8').matchAll(/[A-Za-z0-9_:\-\[\]\/\.%#!@\(\)',]+/g)) candidates.add(m[0]);

const css = readFileSync(join(root, 'src/index.css'), 'utf8');
const compiler = await compile(css, {
  base: join(root, 'src'),
  onDependency: () => {},
  loadStylesheet: async (id, base) => {
    const path = id === 'tailwindcss' ? join(twDir, 'index.css') : id.startsWith('tailwindcss/') ? join(twDir, id.slice('tailwindcss/'.length)) : resolve(base.startsWith(twDir) ? twDir : base, id);
    return { path, base: dirname(path), content: readFileSync(path, 'utf8') };
  },
});
const out = join(root, 'dist-offline');
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'app.css'), compiler.build([...candidates]));

// The real @supabase/supabase-js is used by `npm run build` (Vite). This sandbox build swaps it for a stub
// (auth reports "not connected"), or for an in-memory mock when EAT1ST_MOCK=1 (UI tests only).
const mock = process.env.EAT1ST_MOCK === '1';
const outDir = mock ? join(root, 'dist-mock') : out;
if (mock) { mkdirSync(outDir, { recursive: true }); writeFileSync(join(outDir, 'app.css'), compiler.build([...candidates])); }
await esbuild.build({
  entryPoints: [join(root, 'src/main.tsx')], bundle: true, outfile: join(outDir, 'app.js'), minify: true, sourcemap: false,
  jsx: 'automatic', format: 'esm', target: 'es2022', nodePaths: roots,
  alias: { '@supabase/supabase-js': join(root, mock ? 'scripts/mock/supabase-mock.ts' : 'scripts/mock/supabase-stub.ts') },
  define: {
    'process.env.NODE_ENV': '"production"',
    'import.meta.env.VITE_SUPABASE_URL': mock ? '"http://mock.local"' : '""',
    'import.meta.env.VITE_SUPABASE_ANON_KEY': mock ? '"mock-anon-key-mock-anon-key"' : '""',
    'import.meta.env.BASE_URL': '"/"',
    'import.meta.env.VITE_MAP_TILE_URL': '""',
  },
  logLevel: 'warning', loader: { '.css': 'empty', '.png': 'dataurl' },
});
let html = readFileSync(join(root, 'index.html'), 'utf8').replaceAll('%BASE_URL%', '/');
html = html.replace('<script type="module" src="/src/main.tsx"></script>', '<link rel="stylesheet" href="/app.css" /><script type="module" src="/app.js"></script>');
writeFileSync(join(outDir, 'index.html'), html);
if (existsSync(join(root, 'public'))) cpSync(join(root, 'public'), outDir, { recursive: true });
console.log('built', outDir);
