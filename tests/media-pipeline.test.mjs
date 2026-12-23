import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import sharp from 'sharp';
import { createMediaPipeline } from '../media-pipeline.mjs';

function makeTmpDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('static large PNG generates smaller preview + thumb WebP while preserving original untouched', async () => {
  const dir = makeTmpDir('nncm-media-static-');
  const uploadsDir = path.join(dir, 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });
  try {
    // Generate a realistic 2000x1200 noisy PNG (~400KB+)
    const w = 2000;
    const h = 1200;
    const raw = Buffer.alloc(w * h * 3);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 3;
        raw[i] = (x * 7 + y * 3) & 255;
        raw[i + 1] = (x * 13 ^ y * 11) & 255;
        raw[i + 2] = ((x + y) * 5) & 255;
      }
    }
    const pngBuf = await sharp(raw, { raw: { width: w, height: h, channels: 3 } }).png({ compressionLevel: 6 }).toBuffer();
    const origHash = crypto.createHash('sha256').update(pngBuf).digest('hex');
    const fname = 'teststatic01-abcdef123456.png';
    fs.writeFileSync(path.join(uploadsDir, fname), pngBuf);

    const pipeline = createMediaPipeline({ uploadsDir });
    const res = await pipeline.processFileBuffer(fname, pngBuf);

    assert.equal(res.animated, false);
    assert.ok(res.previewBytes > 0 && res.previewBytes < pngBuf.length, 'preview should be smaller than original');
    assert.ok(res.thumbBytes > 0 && res.thumbBytes < res.previewBytes, 'thumb should be smaller than preview');

    // Original untouched byte-for-byte
    const afterHash = crypto.createHash('sha256').update(fs.readFileSync(path.join(uploadsDir, fname))).digest('hex');
    assert.equal(afterHash, origHash);

    const previewMeta = await sharp(path.join(uploadsDir, 'previews', 'teststatic01-abcdef123456.webp')).metadata();
    const thumbMeta = await sharp(path.join(uploadsDir, 'thumbs', 'teststatic01-abcdef123456.webp')).metadata();
    assert.equal(previewMeta.format, 'webp');
    assert.ok(previewMeta.width <= 1280);
    assert.equal(thumbMeta.format, 'webp');
    assert.ok(thumbMeta.width <= 480);

    const variants = pipeline.resolveVariants(`/uploads/${fname}`);
    assert.equal(variants.original_url, `/uploads/${fname}`);
    assert.equal(variants.preview_url, '/uploads/previews/teststatic01-abcdef123456.webp');
    assert.equal(variants.thumb_url, '/uploads/thumbs/teststatic01-abcdef123456.webp');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('animated GIF generates animated WebP preview + thumb preserving frame count and original GIF', async () => {
  const dir = makeTmpDir('nncm-media-gif-');
  const uploadsDir = path.join(dir, 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });
  try {
    // Generate a synthetic 12-frame noisy animated GIF fixture so core tests do not depend on star-site assets
    const frameCount = 12;
    const w = 240, h = 240;
    const raw = Buffer.alloc(w * h * frameCount * 4);
    for (let f = 0; f < frameCount; f++) {
      let seed = (f + 1) * 2654435761;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          const idx = ((f * h + y) * w + x) * 4;
          raw[idx] = (x + f * 19 + (seed & 63)) & 255;
          raw[idx + 1] = (y + f * 13 + ((seed >> 8) & 63)) & 255;
          raw[idx + 2] = ((x ^ y) + f * 29 + ((seed >> 16) & 63)) & 255;
          raw[idx + 3] = 255;
        }
      }
    }
    const gifBuf = await sharp(raw, {
      raw: { width: w, height: h * frameCount, channels: 4, pageHeight: h },
    })
      .gif({ loop: 0, delay: Array(frameCount).fill(80), colours: 256, dither: 1.0 })
      .toBuffer();
    const origHash = crypto.createHash('sha256').update(gifBuf).digest('hex');
    const fname = 'testanim01-123456abcdef.gif';
    fs.writeFileSync(path.join(uploadsDir, fname), gifBuf);

    const pipeline = createMediaPipeline({ uploadsDir });
    const res = await pipeline.processFileBuffer(fname, gifBuf);

    assert.equal(res.animated, true);
    assert.equal(res.pages, frameCount);
    assert.ok(res.previewBytes > 0 && res.previewBytes < gifBuf.length * 0.5, `expected >50% savings, got ${res.previewBytes}/${gifBuf.length}`);
    assert.ok(res.thumbBytes > 0 && res.thumbBytes < gifBuf.length * 0.5);

    // Original GIF untouched byte-for-byte
    const afterHash = crypto.createHash('sha256').update(fs.readFileSync(path.join(uploadsDir, fname))).digest('hex');
    assert.equal(afterHash, origHash);

    const pMeta = await sharp(path.join(uploadsDir, 'previews', 'testanim01-123456abcdef.webp'), { animated: true }).metadata();
    assert.equal(pMeta.format, 'webp');
    assert.equal(pMeta.pages, frameCount);
    assert.ok(pMeta.width <= 640);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('corrupt image falls back cleanly and orphan derivative cleanup protects active stems', async () => {
  const dir = makeTmpDir('nncm-media-clean-');
  const uploadsDir = path.join(dir, 'uploads');
  fs.mkdirSync(path.join(uploadsDir, 'thumbs'), { recursive: true });
  fs.mkdirSync(path.join(uploadsDir, 'previews'), { recursive: true });
  try {
    const pipeline = createMediaPipeline({ uploadsDir });
    const bad = await pipeline.processFileBuffer('corrupt01-aaaa.jpg', Buffer.from('not-an-image'));
    assert.equal(bad.skipped, true);
    assert.deepEqual(pipeline.resolveVariants('/uploads/corrupt01-aaaa.jpg'), {
      original_url: '/uploads/corrupt01-aaaa.jpg',
      preview_url: '/uploads/corrupt01-aaaa.jpg',
      thumb_url: '/uploads/corrupt01-aaaa.jpg',
    });

    // Place active + orphan derivatives
    const activeThumb = path.join(uploadsDir, 'thumbs', 'active01.webp');
    const orphanThumb = path.join(uploadsDir, 'thumbs', 'orphan01.webp');
    fs.writeFileSync(activeThumb, Buffer.from('active'));
    fs.writeFileSync(orphanThumb, Buffer.from('orphan'));
    const oldTime = new Date(Date.now() - 7200 * 1000);
    fs.utimesSync(orphanThumb, oldTime, oldTime);

    const cleaned = pipeline.cleanupOrphanDerivatives(new Set(['active01.gif']), 3600 * 1000);
    assert.equal(cleaned.removed, 1);
    assert.equal(fs.existsSync(activeThumb), true);
    assert.equal(fs.existsSync(orphanThumb), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('dev-preview.mjs caches /uploads/* on disk and /api/* in memory without repeated upstream hits', async () => {
  const cacheDir = makeTmpDir('nncm-devprev-');
  let upstreamUploadHits = 0;
  let upstreamApiHits = 0;

  const mockUpstream = http.createServer((req, res) => {
    if (req.url === '/uploads/sample-abc.webp') {
      upstreamUploadHits++;
      res.writeHead(200, { 'Content-Type': 'image/webp' });
      res.end(Buffer.from('FAKE_WEBP_BYTES'));
      return;
    }
    if (req.url === '/api/cosmos/home') {
      upstreamApiHits++;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, hits: upstreamApiHits }));
      return;
    }
    res.writeHead(404).end();
  });

  await new Promise((resolve) => mockUpstream.listen(0, '127.0.0.1', resolve));
  const upPort = mockUpstream.address().port;
  const devPort = upPort + 100;

  const child = spawn(process.execPath, [path.resolve('dev-preview.mjs')], {
    env: {
      ...process.env,
      PORT: String(devPort),
      API_ORIGIN: `http://127.0.0.1:${upPort}`,
      PREVIEW_CACHE_DIR: cacheDir,
      PREVIEW_API_TTL: '30',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('dev-preview startup timeout')), 5000);
      child.stdout.on('data', (chunk) => {
        if (String(chunk).includes(`127.0.0.1:${devPort}`)) {
          clearTimeout(timer);
          resolve();
        }
      });
      child.on('exit', (code) => {
        clearTimeout(timer);
        reject(new Error(`dev-preview exited early: ${code}`));
      });
    });

    // 1st upload fetch -> MISS
    const r1 = await fetch(`http://127.0.0.1:${devPort}/uploads/sample-abc.webp`);
    assert.equal(r1.status, 200);
    assert.equal(r1.headers.get('x-dev-preview-cache'), 'MISS');
    assert.match(r1.headers.get('cache-control') || '', /max-age=86400/);
    assert.equal(await r1.text(), 'FAKE_WEBP_BYTES');

    // 2nd upload fetch -> DISK-HIT, upstream count stays 1!
    const r2 = await fetch(`http://127.0.0.1:${devPort}/uploads/sample-abc.webp`);
    assert.equal(r2.status, 200);
    assert.equal(r2.headers.get('x-dev-preview-cache'), 'DISK-HIT');
    assert.equal(upstreamUploadHits, 1);

    // 1st API fetch -> MISS, 2nd API fetch -> MEM-HIT!
    const a1 = await fetch(`http://127.0.0.1:${devPort}/api/cosmos/home`);
    assert.equal(a1.headers.get('x-dev-preview-cache'), 'MISS');
    const a2 = await fetch(`http://127.0.0.1:${devPort}/api/cosmos/home`);
    assert.equal(a2.headers.get('x-dev-preview-cache'), 'MEM-HIT');
    assert.equal(upstreamApiHits, 1);
  } finally {
    child.kill();
    mockUpstream.close();
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }
});
