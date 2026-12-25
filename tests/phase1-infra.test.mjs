import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { precompressDirectories, shouldCompressFile } from '../deploy/precompress-static.mjs';

test('precompress-static.mjs creates smaller lossless .br/.gz sidecars and skips non-runtime/small/incompressible files', async (t) => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'nncm-precompress-'));
  t.after(() => fs.rmSync(tmpRoot, { recursive: true, force: true }));

  const assetsDir = path.join(tmpRoot, 'public', 'assets');
  const starsDir = path.join(tmpRoot, 'stars', 'qiaoqiao');
  fs.mkdirSync(assetsDir, { recursive: true });
  fs.mkdirSync(starsDir, { recursive: true });

  // Copy real repo assets to test realistic JS/CSS compression
  fs.copyFileSync('public/assets/app.js', path.join(assetsDir, 'app.js'));
  fs.copyFileSync('public/assets/app.css', path.join(assetsDir, 'app.css'));

  // Additional compressible runtime files in stars/
  const sampleHtml = '<!doctype html><html><body>' + '<p>niuniu cosmos star page</p>'.repeat(40) + '</body></html>';
  const sampleSvg = '<svg xmlns="http://www.w3.org/2000/svg">' + '<circle cx="10" cy="10" r="5"/>'.repeat(30) + '</svg>';
  const sampleJson = JSON.stringify({ title: 'card', tags: Array.from({ length: 30 }, (_, i) => `tag-${i}`) });
  fs.writeFileSync(path.join(starsDir, 'index.html'), sampleHtml);
  fs.writeFileSync(path.join(starsDir, 'icon.svg'), sampleSvg);
  fs.writeFileSync(path.join(starsDir, 'card.json'), sampleJson);

  // Small file (<256 bytes) must be skipped
  fs.writeFileSync(path.join(assetsDir, 'tiny.js'), 'export const x = 1;\n');

  // Non-runtime / sensitive files MUST be skipped even when large
  const bigBody = 'repeat-content-for-compression '.repeat(60);
  const skippedFiles = [
    path.join(starsDir, 'quiz-bank.json'),
    path.join(starsDir, 'README.md'),
    path.join(starsDir, 'helper.py'),
    path.join(starsDir, 'sync.sh'),
    path.join(starsDir, 'regression.test.mjs'),
    path.join(starsDir, 'build-overture.mjs'),
    path.join(assetsDir, 'photo.webp'),
  ];
  for (const f of skippedFiles) fs.writeFileSync(f, bigBody);

  // Incompressible high-entropy payload (>=256 bytes) must NOT leave larger sidecars
  const randomPayload = crypto.randomBytes(512).toString('latin1');
  const randomPath = path.join(assetsDir, 'random.txt');
  fs.writeFileSync(randomPath, randomPayload, 'latin1');

  const summary = await precompressDirectories([assetsDir, starsDir]);
  assert.equal(summary.compressed, 5);
  assert.equal(summary.brCount, 5);
  assert.equal(summary.gzCount, 5);

  const expectedCompressed = [
    path.join(assetsDir, 'app.js'),
    path.join(assetsDir, 'app.css'),
    path.join(starsDir, 'index.html'),
    path.join(starsDir, 'icon.svg'),
    path.join(starsDir, 'card.json'),
  ];
  for (const filePath of expectedCompressed) {
    const raw = fs.readFileSync(filePath);
    const br = fs.readFileSync(`${filePath}.br`);
    const gz = fs.readFileSync(`${filePath}.gz`);
    assert.ok(br.length < raw.length, `${path.basename(filePath)}.br must be smaller than original`);
    assert.ok(gz.length < raw.length, `${path.basename(filePath)}.gz must be smaller than original`);
    assert.ok(zlib.brotliDecompressSync(br).equals(raw), `${path.basename(filePath)}.br roundtrip mismatch`);
    assert.ok(zlib.gunzipSync(gz).equals(raw), `${path.basename(filePath)}.gz roundtrip mismatch`);
  }

  // Skipped & tiny files must have no sidecars
  for (const f of [...skippedFiles, path.join(assetsDir, 'tiny.js')]) {
    assert.equal(fs.existsSync(`${f}.br`), false, `unexpected .br for ${f}`);
    assert.equal(fs.existsSync(`${f}.gz`), false, `unexpected .gz for ${f}`);
  }
  // Random incompressible text must not keep sidecars >= original
  const randomRaw = fs.readFileSync(randomPath);
  if (fs.existsSync(`${randomPath}.br`)) {
    assert.ok(fs.statSync(`${randomPath}.br`).size < randomRaw.length);
  }
  if (fs.existsSync(`${randomPath}.gz`)) {
    assert.ok(fs.statSync(`${randomPath}.gz`).size < randomRaw.length);
  }

  // Idempotent CLI re-run produces byte-identical sidecars
  const appBrBefore = fs.readFileSync(path.join(assetsDir, 'app.js.br'));
  const appGzBefore = fs.readFileSync(path.join(assetsDir, 'app.js.gz'));
  const cliOut = execFileSync(process.execPath, ['deploy/precompress-static.mjs', assetsDir, starsDir], {
    encoding: 'utf8',
  });
  assert.match(cliOut, /\[precompress\] scanned=\d+ compressed=5 br=5 gz=5/);
  assert.ok(fs.readFileSync(path.join(assetsDir, 'app.js.br')).equals(appBrBefore));
  assert.ok(fs.readFileSync(path.join(assetsDir, 'app.js.gz')).equals(appGzBefore));

  // Unit guard checks
  assert.equal(shouldCompressFile('stars/qiaoqiao/quiz-bank.json'), false);
  assert.equal(shouldCompressFile('stars/bangbang/build-overture.mjs'), false);
  assert.equal(shouldCompressFile('stars/huashengmi/regression.test.mjs'), false);
  assert.equal(shouldCompressFile('public/assets/app.js.br'), false);
  assert.equal(shouldCompressFile('public/assets/app.js'), true);
});

test('deploy/docker-compose.yml enforces 2,912 MiB steady-state memory budget and Phase 1 isolation contract', () => {
  const compose = fs.readFileSync('deploy/docker-compose.yml', 'utf8');

  // Extract per-service mem_limit values (in MiB)
  const memMatches = [...compose.matchAll(/^\s*mem_limit:\s*(\d+)m\s*$/gm)].map((m) => Number(m[1]));
  assert.equal(memMatches.length, 5, 'expected 5 services (postgres, api, jobs, collector, caddy) with mem_limit');
  const tmpfsMatch = compose.match(/size=(\d+)m/);
  assert.ok(tmpfsMatch, 'expected nncm_edge_cache tmpfs size in MiB');
  const tmpfsMiB = Number(tmpfsMatch[1]);
  const totalMiB = memMatches.reduce((a, b) => a + b, 0) + tmpfsMiB;

  assert.equal(tmpfsMiB, 32, 'nncm_edge_cache tmpfs must be 32m');
  assert.equal(totalMiB, 2912, `expected exact 2912m budget, got ${totalMiB}m (${memMatches.join('+')} + ${tmpfsMiB})`);
  assert.ok(totalMiB <= 2944, 'total container + tmpfs budget must not exceed 2944m');

  // Required Phase 1 services, env vars, mounts, and postgres tuning
  assert.match(compose, /^\s{2}jobs:\s*$/m);
  assert.match(compose, /command:\s*\["node",\s*"jobs-worker\.mjs"\]/);
  assert.match(compose, /\/tmp\/jobs\.hb/);
  assert.match(compose, /NNCM_MEDIA_MODE:\s*worker/);
  assert.match(compose, /NNCM_BILI_SYNC_IN_API:\s*"?0"?/);
  assert.match(compose, /NNCM_PRECOMPRESS:\s*"?1"?/);
  assert.match(compose, /NNCM_SESSION_CACHE_MS:\s*"?5000"?/);
  assert.match(compose, /NNCM_EDGE_CACHE_DIR:\s*\/run\/nncm-edge-cache/);
  assert.match(compose, /nncm_edge_cache:\/run\/nncm-edge-cache\s*$/m);
  assert.match(compose, /nncm_edge_cache:\/run\/nncm-edge-cache:ro/);
  assert.match(compose, /\/srv\/releases:ro/);
  assert.match(compose, /GOMEMLIMIT:\s*300MiB/);
  assert.match(compose, /shared_buffers=384MB/);
  assert.match(compose, /effective_cache_size=1152MB/);
  assert.match(compose, /random_page_cost=1\.1/);
  assert.match(compose, /effective_io_concurrency=200/);
  assert.match(compose, /max_wal_size=2GB/);
  assert.match(compose, /autovacuum_vacuum_scale_factor=0\.02/);
  assert.match(compose, /autovacuum_vacuum_insert_scale_factor=0\.02/);
  assert.match(compose, /PG_POOL_MAX:\s*14/);
  assert.match(compose, /PG_POOL_MAX:\s*4/);
  assert.match(compose, /PG_POOL_MAX:\s*2/);
});

test('deploy/Caddyfile and deploy/Dockerfile enforce Phase 1 precompression, edge cache privacy, and internal block', () => {
  const caddyfile = fs.readFileSync('deploy/Caddyfile', 'utf8');
  const dockerfile = fs.readFileSync('deploy/Dockerfile', 'utf8');

  // Caddyfile contract checks
  assert.ok((caddyfile.match(/precompressed br gzip/g) || []).length >= 3, 'expected precompressed br gzip for assets, stars, and edge cache');
  assert.match(caddyfile, /log_skip @static_ok/);
  assert.match(caddyfile, /handle \/api\/internal\/\*[\s\S]*?respond 404/);
  assert.match(caddyfile, /not header Cookie \*/);
  assert.match(caddyfile, /not header Authorization \*/);
  assert.match(caddyfile, /Cache-Control "public, max-age=0, must-revalidate"/);
  assert.match(caddyfile, /Vary "Accept-Encoding"/);
  assert.match(caddyfile, /Content-Type "application\/json; charset=utf-8"/);
  assert.match(caddyfile, /\/srv\/releases\/current\/public\/assets/);
  assert.match(caddyfile, /\/srv\/releases\/current\/stars/);

  // All 6 edge cache filenames in shared cross-stream contract
  for (const name of [
    'cosmos-home.json',
    'cosmos-site-notice.json',
    'cosmos-star-${1}.json',
    'overview-today.json',
    'digest.json',
    'consumers-7d.json',
  ]) {
    assert.ok(caddyfile.includes(name), `Caddyfile missing edge cache target ${name}`);
  }

  // Dockerfile contract checks
  assert.match(dockerfile, /edge-cache\.mjs/);
  assert.match(dockerfile, /jobs-worker\.mjs/);
  assert.match(dockerfile, /COPY deploy\/precompress-static\.mjs \.\//);
  assert.match(dockerfile, /RUN node precompress-static\.mjs \/app\/public\/assets \/app\/stars/);
  assert.match(dockerfile, /LABEL org\.nncm\.collector-hash=/);
});
