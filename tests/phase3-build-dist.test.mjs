import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { buildDist, shouldExcludeFromDist } from '../deploy/build-dist.mjs';

const REPO_ROOT = process.cwd();
const ALL_STARS = [
  'bangbang',
  'huashengmi',
  'kevin',
  'liaoliao',
  'liyuxuan',
  'qiaoqiao',
  'xiaoshuang',
  'xiaowei',
];

function walkFiles(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walkFiles(full, out);
    else if (ent.isFile()) out.push(full);
  }
  return out;
}

function extractHtmlCssJsRefs(htmlPath, slug) {
  const html = fs.readFileSync(htmlPath, 'utf8');
  const stripped = html.replace(/<!--[\s\S]*?-->/g, '');
  const css = [];
  const js = [];
  const tokenRe = /<link\b[^>]*>|<script\b([^>]*)>[\s\S]*?<\/script>/gi;
  let m;
  while ((m = tokenRe.exec(stripped)) !== null) {
    const tag = m[0];
    if (/^<link\b/i.test(tag)) {
      if (!/\brel\s*=\s*["']?stylesheet\b/i.test(tag)) continue;
      const hm = tag.match(/\bhref\s*=\s*["']([^"']+)["']/i);
      if (hm) css.push(hm[1]);
    } else {
      const sm = (m[1] || '').match(/\bsrc\s*=\s*["']([^"']+)["']/i);
      if (sm) js.push(sm[1]);
    }
  }
  const isLocal = (u) => {
    const clean = u.split(/[?#]/)[0];
    return clean.startsWith(`/stars/${slug}/`) || (!clean.startsWith('/') && !/^(?:https?:)?\/\//i.test(clean));
  };
  return {
    css,
    js,
    localCss: css.filter(isLocal),
    localJs: js.filter(isLocal),
  };
}

function resolveRefToDisk(baseRoot, slug, rawUrl) {
  const clean = rawUrl.split(/[?#]/)[0];
  if (clean.startsWith('/assets/')) return path.join(baseRoot, 'public', clean.slice(1));
  if (clean.startsWith('/stars/')) return path.join(baseRoot, clean.slice(1));
  if (!clean.startsWith('/')) return path.join(baseRoot, 'stars', slug, clean);
  return null;
}

function measureBrotli11Bytes(filePath) {
  const brPath = `${filePath}.br`;
  if (fs.existsSync(brPath)) return fs.statSync(brPath).size;
  const raw = fs.readFileSync(filePath);
  if (raw.length < 256) return raw.length;
  const compressed = zlib.brotliCompressSync(raw, {
    params: {
      [zlib.constants.BROTLI_PARAM_MODE]: zlib.constants.BROTLI_MODE_TEXT,
      [zlib.constants.BROTLI_PARAM_QUALITY]: 11,
      [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length,
    },
  });
  return Math.min(raw.length, compressed.length);
}

function measureSitePayload(baseRoot, slug, { includeKevinModules = false } = {}) {
  const htmlPath = path.join(baseRoot, 'stars', slug, 'index.html');
  const refs = extractHtmlCssJsRefs(htmlPath, slug);
  const paths = new Set();
  for (const u of [...refs.css, ...refs.js]) {
    const disk = resolveRefToDisk(baseRoot, slug, u);
    if (disk && fs.existsSync(disk)) paths.add(disk);
  }
  if (includeKevinModules && slug === 'kevin') {
    const modDir = path.join(baseRoot, 'stars', 'kevin', 'modules');
    if (fs.existsSync(modDir)) {
      for (const f of fs.readdirSync(modDir)) {
        if (f.endsWith('.js')) paths.add(path.join(modDir, f));
      }
    }
  }
  let rawBytes = 0;
  let brBytes = 0;
  for (const p of paths) {
    rawBytes += fs.statSync(p).size;
    brBytes += measureBrotli11Bytes(p);
  }
  return {
    totalReqs: refs.css.length + refs.js.length + (includeKevinModules && slug === 'kevin' ? 14 : 0),
    localReqs: refs.localCss.length + refs.localJs.length + (includeKevinModules && slug === 'kevin' ? 14 : 0),
    cssReqs: refs.css.length,
    jsReqs: refs.js.length + (includeKevinModules && slug === 'kevin' ? 14 : 0),
    rawBytes,
    brBytes,
    refs,
  };
}

test('build-dist.mjs compiles real NNCM repo deterministically, reduces requests/bytes, excludes non-runtime files, and validates all emitted JS', async (t) => {
  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'nncm-phase3-dist-'));
  t.after(() => fs.rmSync(tmpBase, { recursive: true, force: true }));

  const out1 = path.join(tmpBase, 'run1');
  const out2 = path.join(tmpBase, 'run2');

  const res1 = await buildDist({ rootDir: REPO_ROOT, outDir: out1, precompress: true });
  const res2 = await buildDist({ rootDir: REPO_ROOT, outDir: out2, precompress: true });

  // 1. Determinism: manifest.json is 100% byte-identical across consecutive runs
  const manifestBuf1 = fs.readFileSync(path.join(out1, 'manifest.json'));
  const manifestBuf2 = fs.readFileSync(path.join(out2, 'manifest.json'));
  assert.ok(manifestBuf1.equals(manifestBuf2), 'run1 and run2 manifest.json must be byte-identical');
  const manifest = JSON.parse(manifestBuf1.toString('utf8'));
  assert.equal(Object.keys(manifest).length, res1.fileCount);
  assert.equal(res1.fileCount, res2.fileCount);

  // Also verify every emitted bundle file in run1 & run2 is byte-identical
  const files1 = walkFiles(out1).map((p) => path.relative(out1, p).replace(/\\/g, '/')).sort();
  const files2 = walkFiles(out2).map((p) => path.relative(out2, p).replace(/\\/g, '/')).sort();
  assert.deepEqual(files1, files2, 'run1 and run2 emitted file lists must match');
  for (const rel of files1) {
    if (rel.includes('/bundle.')) {
      assert.ok(
        fs.readFileSync(path.join(out1, rel)).equals(fs.readFileSync(path.join(out2, rel))),
        `bundle ${rel} must be byte-identical across runs`
      );
    }
  }

  // 2. Zero non-runtime files exist in outDir
  for (const rel of files1) {
    if (rel === 'manifest.json' || rel.endsWith('.br') || rel.endsWith('.gz')) continue;
    assert.equal(shouldExcludeFromDist(rel), false, `non-runtime file leaked into dist: ${rel}`);
    const lower = path.basename(rel).toLowerCase();
    assert.equal(lower.endsWith('.md'), false, `unexpected .md in dist: ${rel}`);
    assert.equal(lower.endsWith('.sh'), false, `unexpected .sh in dist: ${rel}`);
    assert.equal(lower.endsWith('.py'), false, `unexpected .py in dist: ${rel}`);
    assert.equal(lower.endsWith('.php'), false, `unexpected .php in dist: ${rel}`);
    assert.equal(lower.endsWith('.test.mjs'), false, `unexpected .test.mjs in dist: ${rel}`);
    assert.equal(/(^|[-_.])build-.*\.mjs$/.test(lower), false, `unexpected build-*.mjs in dist: ${rel}`);
    assert.equal(lower === 'quiz-bank.json', false, `unexpected quiz-bank.json in dist: ${rel}`);
    assert.equal(lower.startsWith('.git'), false, `unexpected .git* in dist: ${rel}`);
  }

  // 3. Per-site compilation checks + before/after request & byte metrics
  const rows = [];
  for (const slug of ALL_STARS) {
    const before = measureSitePayload(REPO_ROOT, slug, { includeKevinModules: true });
    const after = measureSitePayload(out1, slug, { includeKevinModules: false });
    rows.push({ slug, before, after });

    assert.ok(after.totalReqs <= before.totalReqs, `${slug}: after requests must not increase`);
    assert.ok(after.rawBytes <= before.rawBytes, `${slug}: after raw bytes must not exceed before`);
    assert.ok(after.brBytes <= before.brBytes, `${slug}: after br bytes must not exceed before`);
  }

  // Print measured before/after table for direct inspection
  console.log('\n[phase3-build-dist] Measured before/after per star (CSS+JS initial payload):');
  console.log('site        | total_reqs | local_reqs | raw_bytes          | br11_bytes');
  for (const { slug, before, after } of rows) {
    const rawPct = (((before.rawBytes - after.rawBytes) / before.rawBytes) * 100).toFixed(1);
    const brPct = (((before.brBytes - after.brBytes) / before.brBytes) * 100).toFixed(1);
    console.log(
      `${slug.padEnd(11)} | ${String(before.totalReqs).padStart(3)} -> ${String(after.totalReqs).padEnd(3)} | ` +
        `${String(before.localReqs).padStart(3)} -> ${String(after.localReqs).padEnd(3)} | ` +
        `${String(before.rawBytes).padStart(7)} -> ${String(after.rawBytes).padEnd(7)} (-${rawPct}%) | ` +
        `${String(before.brBytes).padStart(6)} -> ${String(after.brBytes).padEnd(6)} (-${brPct}%)`
    );
  }

  // Specific site assertions: verify heavy multi-file sites (like liaoliao) collapse cleanly without pinning exact source file counts
  const liaoliao = rows.find((r) => r.slug === 'liaoliao');
  assert.ok(liaoliao.before.localReqs >= 50, `liaoliao baseline should remain a multi-file site (>= 50 local CSS+JS), got ${liaoliao.before.localReqs}`);
  assert.ok(liaoliao.after.localReqs <= 6, `liaoliao local CSS+JS requests must be <= 6, got ${liaoliao.after.localReqs}`);
  assert.ok(liaoliao.after.totalReqs <= 8, `liaoliao total CSS+JS requests must be <= 8, got ${liaoliao.after.totalReqs}`);
  assert.ok(
    liaoliao.after.totalReqs <= Math.floor(liaoliao.before.totalReqs * 0.2),
    `liaoliao build-dist must cut total CSS+JS requests by >= 80%, got ${liaoliao.before.totalReqs} -> ${liaoliao.after.totalReqs}`
  );

  // qiaoqiao preserves id="filmStyle" for cinema/cafe theme toggle
  const qiaoHtml = fs.readFileSync(path.join(out1, 'stars', 'qiaoqiao', 'index.html'), 'utf8');
  assert.match(qiaoHtml, /<link\s+id="filmStyle"\s+rel="stylesheet"\s+href="\/stars\/qiaoqiao\/cinema\.css\?v=__V_CSS__"/);
  assert.match(qiaoHtml, /\/stars\/qiaoqiao\/bundle\.[a-f0-9]{8}\.css\?v=[a-f0-9]{8}/);
  assert.match(qiaoHtml, /\/stars\/qiaoqiao\/bundle\.[a-f0-9]{8}\.js\?v=[a-f0-9]{8}/);

  // xiaowei preserves /stars/xiaowei/style.css link queried by app.js
  const xwHtml = fs.readFileSync(path.join(out1, 'stars', 'xiaowei', 'index.html'), 'utf8');
  assert.match(xwHtml, /<link\s+rel="stylesheet"\s+href="\/stars\/xiaowei\/style\.css\?v=__V_CSS__"/);

  // kevin bundles 15 ESM files into 1 bundle.esm.<hash8>.js and keeps /assets/member-ui.js in importmap
  const kevHtml = fs.readFileSync(path.join(out1, 'stars', 'kevin', 'index.html'), 'utf8');
  assert.match(kevHtml, /<script\s+type="module"\s+src="\/stars\/kevin\/bundle\.esm\.[a-f0-9]{8}\.js\?v=[a-f0-9]{8}"><\/script>/);
  assert.match(kevHtml, /"\/assets\/member-ui\.js":"\/assets\/member-ui\.js\?v=__V_MEMBER_UI_JS__"/);
  assert.doesNotMatch(kevHtml, /\/stars\/kevin\/modules\/clips\.js/);

  // bangbang collapses style preloads to match the single CSS bundle
  const bbHtml = fs.readFileSync(path.join(out1, 'stars', 'bangbang', 'index.html'), 'utf8');
  const bbPreloads = bbHtml.match(/<link\s+rel="preload"\s+as="style"\s+href="\/stars\/bangbang\/[^"]+">/g) || [];
  assert.equal(bbPreloads.length, 1, 'bangbang local style preloads should collapse to 1 bundle preload');
  assert.match(bbPreloads[0], /bundle\.[a-f0-9]{8}\.css\?v=[a-f0-9]{8}/);

  // public/cosmos.html preserves __V_*__ placeholders; public/xiaowei-frame.html stamps 8-char SHA-256 hashes
  const cosmosHtml = fs.readFileSync(path.join(out1, 'public', 'cosmos.html'), 'utf8');
  assert.match(cosmosHtml, /\/assets\/cosmos\.css\?v=__V_COSMOS_CSS__/);
  assert.match(cosmosHtml, /\/assets\/member-ui\.js\?v=__V_MEMBER_UI_JS__/);
  const xwFrameHtml = fs.readFileSync(path.join(out1, 'public', 'xiaowei-frame.html'), 'utf8');
  assert.doesNotMatch(xwFrameHtml, /\?v=20261221-xw5/);
  assert.match(xwFrameHtml, /\/stars\/xiaowei\/theme\.js\?v=[a-f0-9]{8}/);

  // 4. Every emitted .js file in outDir (bundles + standalone) passes `node --check`
  const emittedJsFiles = files1.filter((rel) => rel.endsWith('.js'));
  assert.ok(emittedJsFiles.length >= 20, 'expected emitted JS files in dist');
  for (const rel of emittedJsFiles) {
    execFileSync(process.execPath, ['--check', path.join(out1, rel)], { stdio: 'pipe' });
  }

  // 5. .br and .gz sidecars exist for all bundles and public/assets/*.{js,css}, and decompress byte-identically
  const bundleFiles = files1.filter((rel) => /\/bundle(?:\.[^/]+)?\.(?:css|js)$/.test(rel));
  assert.ok(bundleFiles.length >= 10, `expected >= 10 bundle files, got ${bundleFiles.length}`);
  const sidecarTargets = [
    ...bundleFiles,
    'public/assets/app.js',
    'public/assets/app.css',
    'public/assets/cosmos.js',
    'public/assets/member-ui.js',
  ];
  for (const rel of sidecarTargets) {
    const full = path.join(out1, rel);
    const raw = fs.readFileSync(full);
    const br = fs.readFileSync(`${full}.br`);
    const gz = fs.readFileSync(`${full}.gz`);
    assert.ok(br.length < raw.length, `${rel}.br must be smaller than raw`);
    assert.ok(gz.length < raw.length, `${rel}.gz must be smaller than raw`);
    assert.ok(zlib.brotliDecompressSync(br).equals(raw), `${rel}.br roundtrip mismatch`);
    assert.ok(zlib.gunzipSync(gz).equals(raw), `${rel}.gz roundtrip mismatch`);
  }
});

test('package.json, .gitignore, and deploy/Dockerfile satisfy Phase 3 multi-stage compiler contract', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts['build:dist'], 'node deploy/build-dist.mjs');
  assert.ok(pkg.devDependencies?.esbuild, 'esbuild must be in devDependencies');
  assert.ok(pkg.devDependencies?.lightningcss, 'lightningcss must be in devDependencies');
  assert.equal(pkg.dependencies?.esbuild, undefined, 'esbuild must NOT be in runtime dependencies');
  assert.equal(pkg.dependencies?.lightningcss, undefined, 'lightningcss must NOT be in runtime dependencies');

  const gitignore = fs.readFileSync(path.join(REPO_ROOT, '.gitignore'), 'utf8');
  assert.match(gitignore, /^dist\/$/m);

  const dockerfile = fs.readFileSync(path.join(REPO_ROOT, 'deploy', 'Dockerfile'), 'utf8');
  assert.match(dockerfile, /^FROM node:22-bookworm-slim AS builder$/m);
  assert.match(dockerfile, /RUN node deploy\/build-dist\.mjs --out \/app\/dist/);
  assert.match(dockerfile, /RUN npm ci --omit=dev --no-audit --no-fund/);
  assert.match(dockerfile, /COPY --from=builder \/app\/dist\/public \.\/public/);
  assert.match(dockerfile, /COPY --from=builder \/app\/dist\/stars \.\/stars/);
  assert.match(dockerfile, /LABEL org\.nncm\.collector-hash=/);
  assert.match(dockerfile, /\/run\/nncm-edge-cache/);

  const caddyfile = fs.readFileSync(path.join(REPO_ROOT, 'deploy', 'Caddyfile'), 'utf8');
  assert.doesNotMatch(caddyfile, /\*build-\*\.mjs/, 'Caddy path matcher must not use dual-wildcard *build-*.mjs');
  assert.match(caddyfile, /@blocked_star_build\s+path_regexp\s+\(\?i\)\(\^\|\[\/_\.-\]\)build-\[\^\/\]\+\\\.mjs\$/);
  assert.match(caddyfile, /respond @blocked_star_build 404/);
  assert.match(caddyfile, /not path_regexp\s+\(\?i\)\(\^\|\[\/_\.-\]\)build-\[\^\/\]\+\\\.mjs\$/);
});
