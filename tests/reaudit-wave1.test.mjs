import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { sanitizeNoticeLink } from '../cosmos.mjs';
import { createMediaPipeline } from '../media-pipeline.mjs';

const [cosmosSrc, serverSrc, dbSrc, mediaSrc, adminJs, starModulesJs, tigerPcJs] = await Promise.all([
  readFile(new URL('../cosmos.mjs', import.meta.url), 'utf8'),
  readFile(new URL('../server.mjs', import.meta.url), 'utf8'),
  readFile(new URL('../db.mjs', import.meta.url), 'utf8'),
  readFile(new URL('../media-pipeline.mjs', import.meta.url), 'utf8'),
  readFile(new URL('../public/assets/admin.js', import.meta.url), 'utf8'),
  readFile(new URL('../public/assets/star-modules.js', import.meta.url), 'utf8'),
  readFile(new URL('../stars/qiaoqiao/tiger-pc.js', import.meta.url), 'utf8'),
]);

test('P0-5: sanitizeNoticeLink blocks javascript:/data:// protocol-relative XSS and allows safe links', () => {
  assert.equal(sanitizeNoticeLink('#/archive'), '#/archive');
  assert.equal(sanitizeNoticeLink('/star/qiaoqiao#/vote'), '/star/qiaoqiao#/vote');
  assert.equal(sanitizeNoticeLink('https://space.bilibili.com/123'), 'https://space.bilibili.com/123');
  assert.equal(sanitizeNoticeLink('http://example.com/a'), 'http://example.com/a');

  assert.equal(sanitizeNoticeLink('javascript:alert(1)'), '');
  assert.equal(sanitizeNoticeLink('JAVASCRIPT:void(0)'), '');
  assert.equal(sanitizeNoticeLink('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(sanitizeNoticeLink('//evil.example/phish'), '');
  assert.equal(sanitizeNoticeLink('vbscript:msgbox(1)'), '');

  assert.match(starModulesJs, /safeLink\s*=\s*\/\^\(#\|\\\/\(\?!\\\/\)\|https\?:\\\/\\\/\)\/i\.test\(rawLink\)/);
});

test('P0-1: /api/member/shop/equip is rate-limited and uses cosmeticsOnly invalidation without bumping privacyVersion', () => {
  const equipIdx = cosmosSrc.indexOf("pathname === '/api/member/shop/equip'");
  assert.ok(equipIdx > 0);
  const equipBlock = cosmosSrc.slice(equipIdx, equipIdx + 2000);
  assert.match(equipBlock, /checkRateLimit\('member:' \+ member\.id, 'shop_equip'/);
  assert.match(equipBlock, /invalidatePrivacyState\(\{\s*cosmeticsOnly:\s*true,\s*clearHome:\s*true\s*\}\)/);

  const invIdx = serverSrc.indexOf('function invalidatePrivacyCaches(');
  assert.ok(invIdx > 0);
  const invBlock = serverSrc.slice(invIdx, invIdx + 420);
  assert.match(invBlock, /if\s*\(cosmeticsOnly\)\s*\{\s*apiCache\.deletePrefix\('cosmos_pulse:'\);\s*return;\s*\}/);
  assert.ok(invBlock.indexOf('if (cosmeticsOnly)') < invBlock.indexOf('privacyVersion++'));
});

test('P0-2: media-pipeline bounds animated pixels/frames and enqueues filenames without pinning Buffers', async () => {
  assert.match(mediaSrc, /ANIM_MAX_TOTAL_PIXELS\s*=\s*32_000_000/);
  assert.match(mediaSrc, /ANIM_MAX_FRAMES\s*=\s*120/);
  assert.doesNotMatch(mediaSrc, /queue\.push\(\{\s*filename,\s*buf\s*\}\)/);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nncm-wave1-media-'));
  const uploadsDir = path.join(dir, 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });
  try {
    const w = 2000;
    const h = 1200;
    const raw = Buffer.alloc(w * h * 3);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 3;
        raw[i] = (x * 7 + y * 3) & 255;
        raw[i + 1] = ((x * 13) ^ (y * 11)) & 255;
        raw[i + 2] = ((x + y) * 5) & 255;
      }
    }
    const pngBuf = await sharp(raw, { raw: { width: w, height: h, channels: 3 } }).png({ compressionLevel: 6 }).toBuffer();
    const fname = 'wave1-disk-queue.png';
    fs.writeFileSync(path.join(uploadsDir, fname), pngBuf);

    let derived = null;
    const pipeline = createMediaPipeline({
      uploadsDir,
      onDerivativeReady: (res) => { derived = res; },
    });

    assert.equal(pipeline.enqueue('../escape.png'), false);
    assert.equal(pipeline.enqueue(fname), true);
    assert.equal(pipeline.enqueue(fname), true); // deduplicated

    const deadline = Date.now() + 8000;
    while (!derived && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 40));
    }
    assert.ok(derived && derived.previewBytes > 0 && derived.thumbBytes > 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('P0-3: global admin endpoints require super_admin on backend and hide global buttons for editors', () => {
  const unbanIdx = cosmosSrc.indexOf("pathname === '/api/admin/bans/unban'");
  assert.match(cosmosSrc.slice(unbanIdx, unbanIdx + 240), /admin\.role !== 'super_admin'/);

  const cleanIdx = cosmosSrc.indexOf("pathname === '/api/admin/uploads/cleanup'");
  assert.match(cosmosSrc.slice(cleanIdx, cleanIdx + 240), /admin\.role !== 'super_admin'/);

  const syncIdx = cosmosSrc.indexOf("pathname === '/api/admin/bili/sync'");
  assert.match(cosmosSrc.slice(syncIdx, syncIdx + 260), /admin\.role !== 'super_admin'/);

  const bansIdx = cosmosSrc.indexOf("SELECT ip_hash, reason, banned_by, expires_at, created_at FROM banned_ips");
  assert.ok(bansIdx > 0);
  assert.match(cosmosSrc.slice(bansIdx - 120, bansIdx), /admin\.role === 'super_admin'/);

  assert.match(adminJs, /isSuper\s*\?\s*' <button[^>]*id="btnCleanupUploads"/);
  assert.match(adminJs, /if\s*\(syncAll\s*&&\s*isSuperAdmin\(\)\)/);
});

test('P0-4 & P1-2: image proxies enforce rate limit, manual redirects, bounded reads, and syncBiliClips has timeouts', () => {
  const biliIdx = cosmosSrc.indexOf('async function serveBiliCover(');
  const biliBlock = cosmosSrc.slice(biliIdx, biliIdx + 4500);
  assert.match(biliBlock, /target\.search\s*=\s*''/);
  assert.match(biliBlock, /checkRateLimit\(getClientIp\(req\),\s*'bili_cover'/);
  assert.match(biliBlock, /redirect:\s*'manual'/);
  assert.match(biliBlock, /readResponseBufferBounded\(upstream,\s*3 \* 1024 \* 1024\)/);
  assert.doesNotMatch(biliBlock, /upstream\.headers\.get\('content-type'\)/);

  const ghIdx = cosmosSrc.indexOf('async function fetchGithubAvatarUpstream(');
  const ghBlock = cosmosSrc.slice(ghIdx, ghIdx + 3200);
  assert.match(ghBlock, /redirect:\s*'manual'/);
  assert.match(ghBlock, /GH_AVATAR_ALLOWED_HOST\.test\(parsed\.hostname\)/);
  assert.match(ghBlock, /readResponseBufferBounded\(upstream,\s*512 \* 1024\)/);
  assert.match(ghBlock, /checkRateLimit\(getClientIp\(req\),\s*'gh_avatar'/);

  const biliSyncSrc = fs.readFileSync(new URL('../bili-sync.mjs', import.meta.url), 'utf8');
  const timeoutMatches = biliSyncSrc.match(/AbortSignal\.timeout\(10000\)/g) || [];
  assert.ok(timeoutMatches.length >= 2);
  assert.match(biliSyncSrc, /redirect:\s*'manual'/);
  assert.match(biliSyncSrc, /readJsonBounded\(/);
});

test('P1-1: db.mjs guards ALTER TABLE statements behind information_schema.columns check', () => {
  assert.doesNotMatch(dbSrc, /ALTER TABLE chats ADD COLUMN IF NOT EXISTS/);
  assert.match(dbSrc, /FROM information_schema\.columns/);
  assert.match(dbSrc, /\('chats',\s*'is_verify',\s*'SMALLINT NOT NULL DEFAULT 0'\)/);
});

test('P1-4: stars/qiaoqiao/tiger-pc.js pauses timers and audio when off-route or document.hidden', () => {
  assert.match(tigerPcJs, /function canAutoRun\(\)/);
  assert.match(tigerPcJs, /!document\.hidden/);
  assert.match(tigerPcJs, /document\.addEventListener\('visibilitychange',\s*sync\)/);
  assert.match(tigerPcJs, /if \(!box \|\| box\.hidden \|\| dismissed \|\| !isRider\(\) \|\| document\.hidden\) return;/);
});

test('P1-5: stars/liaoliao/card.json exists with LvY1NG builder credit and valid cover', () => {
  const cardPath = new URL('../stars/liaoliao/card.json', import.meta.url);
  const card = JSON.parse(fs.readFileSync(cardPath, 'utf8'));
  assert.ok(Array.isArray(card.builders) && card.builders.some((b) => b.github === 'LvY1NG'));
  assert.ok(fs.existsSync(new URL(`../stars/liaoliao/${card.cover}`, import.meta.url)));
});
