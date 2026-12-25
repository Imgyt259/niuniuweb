import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import EventEmitter from 'node:events';
import sharp from 'sharp';
import { initPgSchema } from '../db.mjs';
import {
  ANIM_MAX_TOTAL_PIXELS,
  createMediaPipeline,
  enqueueMediaJob,
  claimNextMediaJob,
  completeMediaJob,
  failMediaJob,
  reapExpiredMediaJobs,
} from '../media-pipeline.mjs';
import { createBiliSyncEngine } from '../bili-sync.mjs';
import {
  createJobsWorker,
  parseJobsWorkerConfig,
  MEDIA_JOB_CHANNEL,
  INVALIDATE_CHANNEL,
  INVALIDATE_PAYLOAD,
} from '../jobs-worker.mjs';

function makeTmpDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

async function makeNoisyPng(w, h) {
  const raw = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      raw[i] = (x * 7 + y * 3) & 255;
      raw[i + 1] = ((x * 13) ^ (y * 11)) & 255;
      raw[i + 2] = ((x + y) * 5) & 255;
    }
  }
  return sharp(raw, { raw: { width: w, height: h, channels: 3 } }).png({ compressionLevel: 6 }).toBuffer();
}

async function makeAnimatedGif(w, h, frameCount) {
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
  return sharp(raw, {
    raw: { width: w, height: h * frameCount, channels: 4, pageHeight: h },
  })
    .gif({ loop: 0, delay: Array(frameCount).fill(80), colours: 64, dither: 0.5 })
    .toBuffer();
}

/**
 * In-memory PostgreSQL-compatible harness for media_jobs & pg_notify contracts.
 */
function createMediaJobsMockDb() {
  let seq = 1;
  const jobs = [];
  const notifications = [];
  let poolEnded = false;

  const db = {
    jobs,
    notifications,
    pool: {
      async end() { poolEnded = true; },
      isEnded: () => poolEnded,
    },
    async qGet() { return null; },
    async qAll() { return []; },
    async qRun(sql, ...params) {
      const s = String(sql).replace(/\s+/g, ' ').trim();
      if (s.includes("pg_notify('")) {
        const m = s.match(/pg_notify\('([^']+)'/);
        notifications.push({ channel: m ? m[1] : '', payload: params[0] });
        return { rowCount: 1, rows: [] };
      }
      if (s.startsWith('INSERT INTO media_jobs')) {
        const [filename, createdAt, updatedAt] = params;
        let row = jobs.find((j) => j.filename === filename);
        if (!row) {
          row = {
            id: seq++,
            filename,
            status: 'pending',
            attempts: 0,
            last_error: '',
            created_at: createdAt,
            updated_at: updatedAt,
            locked_until: 0,
          };
          jobs.push(row);
        } else if (row.status !== 'processing') {
          row.status = 'pending';
          row.attempts = 0;
          row.last_error = '';
          row.updated_at = updatedAt;
          row.locked_until = 0;
        } else {
          row.updated_at = updatedAt;
        }
        return { rowCount: 1, rows: [{ ...row }] };
      }
      if (s.includes("SET status = 'processing'") && s.includes('FOR UPDATE SKIP LOCKED')) {
        const [lockedUntil, updatedAt, nowPending, nowProc, maxAttempts] = params;
        const eligible = jobs
          .filter((j) =>
            ((j.status === 'pending' || j.status === 'retry') && j.locked_until <= nowPending)
            || (j.status === 'processing' && j.locked_until <= nowProc && j.attempts < maxAttempts)
          )
          .sort((a, b) => (a.created_at - b.created_at) || (a.id - b.id));
        const target = eligible[0];
        if (!target) return { rowCount: 0, rows: [] };
        target.status = 'processing';
        target.attempts += 1;
        target.locked_until = lockedUntil;
        target.updated_at = updatedAt;
        return { rowCount: 1, rows: [{ ...target }] };
      }
      if (s.includes("SET status = 'done'")) {
        const [updatedAt, id] = params;
        const target = jobs.find((j) => j.id === Number(id));
        if (!target) return { rowCount: 0, rows: [] };
        target.status = 'done';
        target.last_error = '';
        target.locked_until = 0;
        target.updated_at = updatedAt;
        return { rowCount: 1, rows: [{ ...target }] };
      }
      if (s.includes("WHEN attempts >= ? THEN 'failed' ELSE 'retry'")) {
        const [maxAttempts, lastError, maxAttempts2, retryAt, updatedAt, id] = params;
        const target = jobs.find((j) => j.id === Number(id));
        if (!target) return { rowCount: 0, rows: [] };
        const poisoned = target.attempts >= maxAttempts;
        target.status = poisoned ? 'failed' : 'retry';
        target.last_error = lastError;
        target.locked_until = target.attempts >= maxAttempts2 ? 0 : retryAt;
        target.updated_at = updatedAt;
        return { rowCount: 1, rows: [{ ...target }] };
      }
      if (s.includes("SET status = 'failed'") && s.includes("WHERE status = 'processing'")) {
        const [updatedAt, now, maxAttempts] = params;
        const reaped = [];
        for (const j of jobs) {
          if (j.status === 'processing' && j.locked_until <= now && j.attempts >= maxAttempts) {
            j.status = 'failed';
            if (!j.last_error) j.last_error = 'worker_lease_expired';
            j.locked_until = 0;
            j.updated_at = updatedAt;
            reaped.push({ id: j.id });
          }
        }
        return { rowCount: reaped.length, rows: reaped };
      }
      return { rowCount: 0, rows: [] };
    },
  };
  return db;
}

/**
 * In-memory PostgreSQL-compatible harness for batched bili-sync clips & bili_watch_ups.
 */
function createBatchClipsMockDb() {
  let seq = 100;
  const state = {
    bili_watch_ups: [],
    bili_blocked: [],
    clips: [],
    meta: new Map(),
    sqlLog: [],
  };

  function norm(sql) {
    return String(sql).replace(/\s+/g, ' ').trim();
  }

  const exec = {
    async qGet(sql, ...params) {
      const s = norm(sql);
      state.sqlLog.push({ op: 'qGet', sql: s });
      if (s.startsWith('SELECT * FROM bili_watch_ups WHERE id = ?')) {
        return state.bili_watch_ups.find((u) => u.id === Number(params[0])) || null;
      }
      if (s.startsWith('SELECT COUNT(*) AS c FROM bili_watch_ups WHERE enabled = 1')) {
        return { c: state.bili_watch_ups.filter((u) => Number(u.enabled) === 1).length };
      }
      if (s.startsWith("SELECT value FROM meta WHERE key = '")) {
        const m = s.match(/key = '([^']+)'/);
        const val = m ? state.meta.get(m[1]) : undefined;
        return val !== undefined ? { value: val } : null;
      }
      return null;
    },
    async qAll(sql, ...params) {
      const s = norm(sql);
      state.sqlLog.push({ op: 'qAll', sql: s });
      if (s.startsWith('SELECT * FROM bili_watch_ups WHERE enabled = 1')) {
        return state.bili_watch_ups.filter((u) => Number(u.enabled) === 1);
      }
      if (s.startsWith('SELECT star_slug, bvid FROM bili_blocked')) {
        return [...state.bili_blocked];
      }
      if (s.startsWith('SELECT bvid, pub_ts FROM clips WHERE up_mid = ?')) {
        return state.clips
          .filter((c) => c.up_mid === params[0])
          .sort((a, b) => (b.pub_ts - a.pub_ts))
          .slice(0, 60)
          .map((c) => ({ bvid: c.bvid, pub_ts: c.pub_ts }));
      }
      if (s.includes('FROM clips WHERE star_slug = ? AND bvid = ANY(?::text[])')) {
        const [slug, bvids] = params;
        const set = new Set(bvids);
        return state.clips
          .filter((c) => c.star_slug === slug && set.has(c.bvid))
          .map((c) => ({ id: c.id, star_slug: c.star_slug, bvid: c.bvid, source: c.source, cover_url: c.cover_url, duration: c.duration }));
      }
      if (s.includes('FROM clips c JOIN UNNEST(?::text[], ?::text[])')) {
        const [slugs, bvids] = params;
        const pairs = new Set(slugs.map((sl, i) => `${sl}\0${bvids[i]}`));
        return state.clips
          .filter((c) => pairs.has(`${c.star_slug}\0${c.bvid}`))
          .map((c) => ({ id: c.id, star_slug: c.star_slug, bvid: c.bvid, source: c.source, cover_url: c.cover_url, duration: c.duration }));
      }
      return [];
    },
    async qRun(sql, ...params) {
      const s = norm(sql);
      state.sqlLog.push({ op: 'qRun', sql: s });
      if (s.startsWith('INSERT INTO clips') && s.includes('FROM UNNEST(')) {
        const [slugs, titles, urls, covers, durations, authors, bvids, descs, plays, pubTss, upMids, createdAts] = params;
        for (let i = 0; i < slugs.length; i++) {
          state.clips.push({
            id: seq++,
            star_slug: slugs[i],
            title: titles[i],
            platform: 'bilibili',
            url: urls[i],
            cover_url: covers[i],
            duration: durations[i],
            tags: '',
            featured: 0,
            author_nick: authors[i],
            status: 'approved',
            bvid: bvids[i],
            description: descs[i],
            play_count: plays[i],
            pub_ts: pubTss[i],
            source: 'bili_auto',
            up_mid: upMids[i],
            created_at: createdAts[i],
          });
        }
        return { rowCount: slugs.length, rows: [] };
      }
      if (s.startsWith('UPDATE clips AS c') && s.includes('FROM UNNEST(')) {
        const [ids, titles, descs, covers, durations, authors, plays, pubTss, upMids] = params;
        let updated = 0;
        for (let i = 0; i < ids.length; i++) {
          const row = state.clips.find((c) => c.id === Number(ids[i]));
          if (!row) continue;
          if (row.source === 'bili_auto') {
            row.title = titles[i];
            row.description = descs[i];
            row.cover_url = covers[i];
            row.duration = durations[i];
            row.author_nick = authors[i];
            row.play_count = plays[i];
            row.pub_ts = pubTss[i];
            row.up_mid = upMids[i];
          } else {
            if (!row.cover_url) row.cover_url = covers[i];
            if (!row.duration) row.duration = durations[i];
            row.play_count = Math.max(Number(row.play_count) || 0, Number(plays[i]) || 0);
            if (!row.pub_ts) row.pub_ts = pubTss[i];
          }
          updated++;
        }
        return { rowCount: updated, rows: [] };
      }
      if (s.startsWith('UPDATE bili_watch_ups SET name = ?, last_sync_at = ?')) {
        const u = state.bili_watch_ups.find((x) => x.id === Number(params[5]));
        if (u) {
          u.name = params[0];
          u.last_sync_at = params[1];
          u.last_status = 'ok';
          u.last_error = '';
          u.last_added = params[2];
          u.total_synced = (Number(u.total_synced) || 0) + Number(params[3]);
          u.updated_at = params[4];
        }
        return { rowCount: 1, rows: [] };
      }
      if (s.startsWith('UPDATE bili_watch_ups SET last_sync_at = ?, last_status = ?')) {
        const u = state.bili_watch_ups.find((x) => x.id === Number(params[4]));
        if (u) {
          u.last_sync_at = params[0];
          u.last_status = params[1];
          u.last_error = params[2];
          u.last_added = 0;
          u.updated_at = params[3];
        }
        return { rowCount: 1, rows: [] };
      }
      if (s.startsWith('INSERT INTO meta')) {
        if (s.includes("'bili_sync_history'")) state.meta.set('bili_sync_history', params[0]);
        if (s.includes("'bili_last_sync_at'")) state.meta.set('bili_last_sync_at', params[0]);
        return { rowCount: 1, rows: [] };
      }
      return { rowCount: 0, rows: [] };
    },
  };

  return {
    state,
    pool: { async end() {} },
    ...exec,
    async withTx(fn) {
      return fn(exec);
    },
  };
}

test('db.mjs initPgSchema creates additive media_jobs table and idx_media_jobs_pending partial index', async () => {
  const queries = [];
  await initPgSchema({
    pool: {
      async query(sql) {
        queries.push(String(sql));
        return { rows: [] };
      },
    },
  }, { skipHeavyIndexes: true });

  const combined = queries.join('\n');
  assert.match(combined, /CREATE TABLE IF NOT EXISTS media_jobs\s*\(/i);
  assert.match(combined, /filename TEXT NOT NULL UNIQUE/i);
  assert.match(combined, /locked_until BIGINT NOT NULL DEFAULT 0/i);
  assert.match(combined, /CREATE INDEX IF NOT EXISTS idx_media_jobs_pending\s+ON media_jobs\s*\(created_at\)\s+WHERE status IN \('pending', 'retry'\)/i);
});

test('media-pipeline single-decode cascade transcode (static PNG + animated GIF), 16M pixel OOM cap, and async cleanup/refresh', async (t) => {
  assert.equal(ANIM_MAX_TOTAL_PIXELS, 16_000_000);

  const dir = makeTmpDir('nncm-phase1-media-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const uploadsDir = path.join(dir, 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });

  const pipeline = createMediaPipeline({ uploadsDir, refreshIntervalMs: 10 });

  // 1. Static 2000x1200 PNG -> single-decode cascade produces <=1280 preview & <=480 thumb WebP
  const pngBuf = await makeNoisyPng(2000, 1200);
  const origHash = crypto.createHash('sha256').update(pngBuf).digest('hex');
  const staticName = 'cascade01-abc123.png';
  await fs.promises.writeFile(path.join(uploadsDir, staticName), pngBuf);

  const staticRes = await pipeline.processFileBuffer(staticName, pngBuf);
  assert.equal(staticRes.animated, false);
  assert.ok(staticRes.previewBytes > 0 && staticRes.previewBytes < pngBuf.length);
  assert.ok(staticRes.thumbBytes > 0 && staticRes.thumbBytes < staticRes.previewBytes);

  const afterHash = crypto.createHash('sha256').update(await fs.promises.readFile(path.join(uploadsDir, staticName))).digest('hex');
  assert.equal(afterHash, origHash);

  const pMeta = await sharp(path.join(uploadsDir, 'previews', 'cascade01-abc123.webp')).metadata();
  const tMeta = await sharp(path.join(uploadsDir, 'thumbs', 'cascade01-abc123.webp')).metadata();
  assert.equal(pMeta.format, 'webp');
  assert.ok(pMeta.width <= 1280 && pMeta.height <= 1280);
  assert.equal(tMeta.format, 'webp');
  assert.ok(tMeta.width <= 480);

  // Derivative stems are updated immediately on completion without waiting for disk rescan
  const v = pipeline.resolveVariants(`/uploads/${staticName}`);
  assert.equal(v.preview_url, '/uploads/previews/cascade01-abc123.webp');
  assert.equal(v.thumb_url, '/uploads/thumbs/cascade01-abc123.webp');

  // 2. Animated GIF within 16M cap -> animated WebP preview + thumb
  const smallGif = await makeAnimatedGif(200, 200, 10);
  const gifName = 'animok01-123456.gif';
  await fs.promises.writeFile(path.join(uploadsDir, gifName), smallGif);
  const gifRes = await pipeline.processFileBuffer(gifName, smallGif);
  assert.equal(gifRes.animated, true);
  assert.equal(gifRes.pages, 10);
  assert.ok(gifRes.previewBytes > 0);
  assert.ok(gifRes.thumbBytes > 0);

  // 3. Animated GIF exceeding 16,000,000 total pixels (400x400x105 = 16,800,000, under legacy 32M cap) -> rejected
  const hugeW = 400;
  const hugeH = 400;
  const hugeFrames = 105;
  const solidRaw = Buffer.alloc(hugeW * hugeH * hugeFrames * 4, 255);
  for (let f = 0; f < hugeFrames; f++) {
    // Flip a distinct pixel per frame so the GIF encoder preserves all 105 frames
    const px = (f * hugeH * hugeW + f) * 4;
    solidRaw[px] = 0;
    solidRaw[px + 1] = 0;
    solidRaw[px + 2] = 0;
  }
  const oversizedGif = await sharp(solidRaw, {
    raw: { width: hugeW, height: hugeH * hugeFrames, channels: 4, pageHeight: hugeH },
  })
    .gif({ loop: 0, delay: Array(hugeFrames).fill(40), colours: 2 })
    .toBuffer();
  const hugeRes = await pipeline.processFileBuffer('toobig01-gif.gif', oversizedGif);
  assert.deepEqual(hugeRes, { skipped: true, reason: 'oversized_animated' });

  // 4. Async refresh picks up externally-written derivatives without blocking resolveVariants
  const extThumb = path.join(uploadsDir, 'thumbs', 'ext01.webp');
  const extPreview = path.join(uploadsDir, 'previews', 'ext01.webp');
  await fs.promises.writeFile(extThumb, Buffer.from('fake-webp'));
  await fs.promises.writeFile(extPreview, Buffer.from('fake-webp'));
  await pipeline.refreshIndex();
  assert.deepEqual(pipeline.resolveVariants('/uploads/ext01.png'), {
    original_url: '/uploads/ext01.png',
    preview_url: '/uploads/previews/ext01.webp',
    thumb_url: '/uploads/thumbs/ext01.webp',
  });

  // 5. Async orphan derivative cleanup removes stale unreferenced derivatives while preserving active ones
  const oldTime = new Date(Date.now() - 7200 * 1000);
  await fs.promises.utimes(extThumb, oldTime, oldTime);
  await fs.promises.utimes(extPreview, oldTime, oldTime);
  const cleaned = await pipeline.cleanupOrphanDerivativesAsync(new Set([staticName, gifName]), 3600 * 1000);
  assert.equal(cleaned.removed, 2);
  assert.equal(fs.existsSync(extThumb), false);
  assert.equal(fs.existsSync(path.join(uploadsDir, 'thumbs', 'cascade01-abc123.webp')), true);
});

test('media_jobs queue lifecycle: enqueue, claim, complete, poison-pill quarantine after 2 failures, and stale lease reap', async () => {
  const db = createMediaJobsMockDb();

  // Invalid filename rejected
  assert.equal(await enqueueMediaJob(db, '../escape.png'), null);

  // Enqueue -> claim -> complete happy path
  const job1 = await enqueueMediaJob(db, 'good-01.png');
  assert.equal(job1.status, 'pending');
  assert.equal(db.notifications.length, 1);
  assert.equal(db.notifications[0].channel, MEDIA_JOB_CHANNEL);
  assert.equal(db.notifications[0].payload, 'good-01.png');

  const claimed1 = await claimNextMediaJob(db, { leaseMs: 60_000 });
  assert.equal(claimed1.filename, 'good-01.png');
  assert.equal(claimed1.status, 'processing');
  assert.equal(claimed1.attempts, 1);

  // Second concurrent claim sees nothing available
  assert.equal(await claimNextMediaJob(db, { leaseMs: 60_000 }), null);

  const done1 = await completeMediaJob(db, claimed1.id);
  assert.equal(done1.status, 'done');

  // Poison-pill job: fails twice -> quarantined to status='failed' and never claimed again
  await enqueueMediaJob(db, 'poison-01.gif');
  const pClaim1 = await claimNextMediaJob(db, { leaseMs: 60_000, maxAttempts: 2 });
  assert.equal(pClaim1.filename, 'poison-01.gif');
  assert.equal(pClaim1.attempts, 1);

  const pFail1 = await failMediaJob(db, pClaim1.id, new Error('decode_oom'), { maxAttempts: 2, backoffMs: 50 });
  assert.equal(pFail1.status, 'retry');
  assert.match(pFail1.last_error, /decode_oom/);

  // During backoff window, claim returns null
  assert.equal(await claimNextMediaJob(db, { leaseMs: 60_000, maxAttempts: 2 }), null);

  // Simulate backoff elapsed
  db.jobs.find((j) => j.id === pClaim1.id).locked_until = Date.now() - 1;
  const pClaim2 = await claimNextMediaJob(db, { leaseMs: 60_000, maxAttempts: 2 });
  assert.equal(pClaim2.id, pClaim1.id);
  assert.equal(pClaim2.attempts, 2);

  const pFail2 = await failMediaJob(db, pClaim2.id, new Error('decode_oom_again'), { maxAttempts: 2, backoffMs: 50 });
  assert.equal(pFail2.status, 'failed');
  assert.equal(pFail2.locked_until, 0);

  // Quarantined job is never claimed again
  assert.equal(await claimNextMediaJob(db, { leaseMs: 60_000, maxAttempts: 2 }), null);

  // Simulate OOM crash without failMediaJob: lease expires on attempt 2 -> never re-claimed and reaped to failed
  await enqueueMediaJob(db, 'oomcrash-01.gif');
  const oom1 = await claimNextMediaJob(db, { leaseMs: 1000, maxAttempts: 2 });
  assert.equal(oom1.attempts, 1);
  db.jobs.find((j) => j.id === oom1.id).locked_until = Date.now() - 1;
  const oom2 = await claimNextMediaJob(db, { leaseMs: 1000, maxAttempts: 2 });
  assert.equal(oom2.attempts, 2);
  db.jobs.find((j) => j.id === oom2.id).locked_until = Date.now() - 1;
  assert.equal(await claimNextMediaJob(db, { leaseMs: 1000, maxAttempts: 2 }), null);
  const reaped = await reapExpiredMediaJobs(db, { maxAttempts: 2 });
  assert.equal(reaped, 1);
  assert.equal(db.jobs.find((j) => j.id === oom1.id).status, 'failed');
});

test('bili-sync -352 circuit breaker aborts remaining UPs (0 requests to UP #2..N) and clears wbiCache', async () => {
  const db = createBatchClipsMockDb();
  db.state.bili_watch_ups.push(
    { id: 1, mid: '10001', name: 'UP1', bind_mode: 'single', star_slugs: '["qiaoqiao"]', enabled: 1, max_pages: 1, exclude_keywords: '', last_sync_at: 1000, total_synced: 0 },
    { id: 2, mid: '10002', name: 'UP2', bind_mode: 'single', star_slugs: '["liaoliao"]', enabled: 1, max_pages: 1, exclude_keywords: '', last_sync_at: 1000, total_synced: 0 },
    { id: 3, mid: '10003', name: 'UP3', bind_mode: 'single', star_slugs: '["bangbang"]', enabled: 1, max_pages: 1, exclude_keywords: '', last_sync_at: 1000, total_synced: 0 }
  );

  let navCalls = 0;
  let arcCalls = [];
  let failWithRisk = true;

  const engine = createBiliSyncEngine({
    delayMs: 0,
    retryMinMs: 0,
    retryMaxMs: 0,
    fetchImpl: async (u) => {
      const s = String(u);
      if (s.includes('/x/frontend/finger/spi')) {
        return Response.json({ code: 0, data: { b_3: 'b3val', b_4: 'b4val' } });
      }
      if (s.includes('/x/web-interface/nav')) {
        navCalls++;
        return Response.json({
          code: 0,
          data: {
            wbi_img: {
              img_url: 'https://i0.hdslb.com/bfs/wbi/7cd084941338484aae1ad9425b84077c.png',
              sub_url: 'https://i0.hdslb.com/bfs/wbi/4932caff0ff746eab6f01bf08b70ac45.png',
            },
          },
        });
      }
      if (s.includes('/x/space/wbi/arc/search')) {
        const parsed = new URL(s);
        arcCalls.push(parsed.searchParams.get('mid'));
        if (failWithRisk) {
          return Response.json({ code: -352, message: 'risk blocked' });
        }
        return Response.json({ code: 0, data: { list: { vlist: [] } } });
      }
      return Response.json({ code: 0 });
    },
  });

  const recordedRuns = [];
  const res1 = await engine.syncWatchUps({
    db,
    trigger: 'auto',
    recordBiliSyncRun: async (entry) => { recordedRuns.push(entry); },
  });

  assert.equal(res1.risk_blocked, true);
  assert.equal(res1.circuit_tripped, true);
  assert.equal(recordedRuns[0].circuit_tripped, true);
  // Only UP #1 was queried; 0 requests sent to UP #2 and UP #3 (and -352 was NOT retried)
  assert.deepEqual(arcCalls, ['10001']);
  assert.equal(navCalls, 1);

  // Subsequent run must re-fetch /x/web-interface/nav, proving wbiCache was cleared by -352
  failWithRisk = false;
  arcCalls = [];
  const res2 = await engine.syncWatchUps({ db, trigger: 'auto' });
  assert.equal(res2.ok, true);
  assert.equal(res2.circuit_tripped, false);
  assert.equal(navCalls, 2);
  assert.deepEqual(arcCalls, ['10001', '10002', '10003']);
});

test('bili-sync single-flight ensureBuvid/ensureWbiKeys, transient 5xx retry, and stop-early pagination', async () => {
  let spiCalls = 0;
  let navCalls = 0;
  let transientFailRemaining = 1;
  const pageRequests = [];

  const engine = createBiliSyncEngine({
    delayMs: 0,
    retryMinMs: 1,
    retryMaxMs: 5,
    fetchImpl: async (u) => {
      const s = String(u);
      if (s.includes('/x/frontend/finger/spi')) {
        spiCalls++;
        await new Promise((r) => setTimeout(r, 20));
        return Response.json({ code: 0, data: { b_3: 'sf_b3', b_4: 'sf_b4' } });
      }
      if (s.includes('/x/web-interface/nav')) {
        navCalls++;
        await new Promise((r) => setTimeout(r, 20));
        return Response.json({
          code: 0,
          data: {
            wbi_img: {
              img_url: 'https://i0.hdslb.com/bfs/wbi/7cd084941338484aae1ad9425b84077c.png',
              sub_url: 'https://i0.hdslb.com/bfs/wbi/4932caff0ff746eab6f01bf08b70ac45.png',
            },
          },
        });
      }
      if (s.includes('/x/space/wbi/arc/search')) {
        const parsed = new URL(s);
        const mid = parsed.searchParams.get('mid');
        const pn = Number(parsed.searchParams.get('pn'));
        if (mid === 'retry503' && transientFailRemaining > 0) {
          transientFailRemaining--;
          return new Response('upstream busy', { status: 503 });
        }
        pageRequests.push({ mid, pn });
        // Return a full 30-item page so pagination would continue unless stopped early
        const vlist = Array.from({ length: 30 }, (_, idx) => ({
          bvid: `BV1P${pn}ITEM${String(idx).padStart(4, '0')}`,
          title: `Video p${pn}-${idx}`,
          pic: 'https://i0.hdslb.com/bfs/archive/x.jpg',
          length: '02:00',
          created: 1_700_000_000 - (pn - 1) * 1000 - idx * 10,
        }));
        return Response.json({ code: 0, data: { list: { vlist } } });
      }
      return Response.json({ code: 0 });
    },
  });

  // 5 concurrent calls -> single-flight SPI & WBI (only 1 call each) + transient 503 succeeds on retry
  const results = await Promise.all([
    engine.fetchUpVideos('retry503', 1),
    engine.fetchUpVideos('20001', 1),
    engine.fetchUpVideos('20002', 1),
    engine.fetchUpVideos('20003', 1),
    engine.fetchUpVideos('20004', 1),
  ]);
  assert.ok(results.every((r) => r.ok));
  assert.equal(spiCalls, 1);
  assert.equal(navCalls, 1);
  assert.equal(transientFailRemaining, 0);

  // Stop-early pagination via knownBvids: maxPages=3 stops after page 1 when trailing bvid is already known
  pageRequests.length = 0;
  const knownRes = await engine.fetchUpVideos('30001', 3, {
    knownBvids: new Set(['BV1P1ITEM0029']),
  });
  assert.equal(knownRes.ok, true);
  assert.equal(knownRes.stopped_early, true);
  assert.equal(knownRes.pages_fetched, 1);
  assert.deepEqual(pageRequests, [{ mid: '30001', pn: 1 }]);

  // Stop-early pagination via stopAtPubTs: maxPages=3 stops after page 1 when pub_ts <= stopAtPubTs
  pageRequests.length = 0;
  const tsRes = await engine.fetchUpVideos('30002', 3, {
    stopAtPubTs: (1_700_000_000 - 200) * 1000,
  });
  assert.equal(tsRes.ok, true);
  assert.equal(tsRes.stopped_early, true);
  assert.equal(tsRes.pages_fetched, 1);
  assert.deepEqual(pageRequests, [{ mid: '30002', pn: 1 }]);
});

test('bili-sync batched DB upsert executes <= 4 SQL queries for a 30-clip UP and preserves manual clips', async () => {
  const db = createBatchClipsMockDb();
  db.state.bili_watch_ups.push({
    id: 7,
    mid: '998877',
    name: '高产切片号',
    bind_mode: 'single',
    star_slugs: '["qiaoqiao"]',
    enabled: 1,
    max_pages: 1,
    exclude_keywords: '',
    last_sync_at: 1_700_000_000_000,
    total_synced: 0,
  });

  // Pre-seed 1 manual clip (must preserve custom title & cover) and 1 bili_auto clip (must update)
  db.state.clips.push(
    {
      id: 1,
      star_slug: 'qiaoqiao',
      title: '水友手写独家标题',
      platform: 'bilibili',
      url: 'https://www.bilibili.com/video/BV1BATCH0000',
      cover_url: '/uploads/custom-manual.webp',
      duration: '03:00',
      tags: '',
      featured: 0,
      author_nick: '水友A',
      status: 'approved',
      bvid: 'BV1BATCH0000',
      description: '手工简介',
      play_count: 100,
      pub_ts: 1_700_000_000_000,
      source: 'manual',
      up_mid: '',
      created_at: 1000,
    },
    {
      id: 2,
      star_slug: 'qiaoqiao',
      title: '旧自动标题',
      platform: 'bilibili',
      url: 'https://www.bilibili.com/video/BV1BATCH0001',
      cover_url: '/api/bili-cover?url=old',
      duration: '01:00',
      tags: '',
      featured: 0,
      author_nick: '旧名',
      status: 'approved',
      bvid: 'BV1BATCH0001',
      description: '旧简介',
      play_count: 50,
      pub_ts: 1_700_000_000_000,
      source: 'bili_auto',
      up_mid: '998877',
      created_at: 1000,
    }
  );

  const vlist = Array.from({ length: 30 }, (_, idx) => ({
    bvid: `BV1BATCH${String(idx).padStart(4, '0')}`,
    title: `新标题 ${idx}`,
    description: `新简介 ${idx}`,
    pic: `https://i0.hdslb.com/bfs/archive/batch_${idx}.jpg`,
    length: '02:15',
    author: '高产切片号',
    play: 5000 + idx,
    created: 1_700_010_000 - idx * 60,
  }));

  const engine = createBiliSyncEngine({
    delayMs: 0,
    retryMinMs: 0,
    retryMaxMs: 0,
    fetchImpl: async (u) => {
      const s = String(u);
      if (s.includes('/x/frontend/finger/spi')) return Response.json({ code: 0, data: { b_3: 'b3', b_4: 'b4' } });
      if (s.includes('/x/web-interface/nav')) {
        return Response.json({
          code: 0,
          data: {
            wbi_img: {
              img_url: 'https://i0.hdslb.com/bfs/wbi/7cd084941338484aae1ad9425b84077c.png',
              sub_url: 'https://i0.hdslb.com/bfs/wbi/4932caff0ff746eab6f01bf08b70ac45.png',
            },
          },
        });
      }
      if (s.includes('/x/space/wbi/arc/search')) {
        return Response.json({ code: 0, data: { list: { vlist } } });
      }
      return Response.json({ code: 0 });
    },
  });

  db.state.sqlLog.length = 0;
  const res = await engine.syncWatchUps({ db, upId: 7, trigger: 'auto' });

  assert.equal(res.ok, true);
  assert.equal(res.added, 28);
  assert.equal(res.updated, 2);
  assert.equal(db.state.clips.length, 30);

  // Count SQL queries issued to persist this 30-clip UP (clips SELECT + INSERT + UPDATE + bili_watch_ups UPDATE)
  const upPersistQueries = db.state.sqlLog.filter(
    (q) => q.sql.includes('clips') || q.sql.startsWith('UPDATE bili_watch_ups')
  );
  assert.ok(upPersistQueries.length <= 4, `expected <= 4 SQL queries for 30-clip UP, got ${upPersistQueries.length}`);

  // Manual clip strictly preserved custom title/cover/source while bumping play_count
  const manual = db.state.clips.find((c) => c.bvid === 'BV1BATCH0000');
  assert.equal(manual.source, 'manual');
  assert.equal(manual.title, '水友手写独家标题');
  assert.equal(manual.cover_url, '/uploads/custom-manual.webp');
  assert.equal(manual.play_count, 5000);

  // Auto clip updated metadata
  const auto = db.state.clips.find((c) => c.bvid === 'BV1BATCH0001');
  assert.equal(auto.source, 'bili_auto');
  assert.equal(auto.title, '新标题 1');
  assert.equal(auto.play_count, 5001);
});

test('jobs-worker.mjs starts cleanly, writes heartbeat, processes media_jobs on LISTEN, debounces nncm_invalidate, and drains on stop()', async (t) => {
  const dir = makeTmpDir('nncm-jobs-worker-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const uploadsDir = path.join(dir, 'uploads');
  const hbPath = path.join(dir, 'jobs.hb');
  fs.mkdirSync(uploadsDir, { recursive: true });

  const pngBuf = await makeNoisyPng(1600, 900);
  const fname = 'worker01-test.png';
  await fs.promises.writeFile(path.join(uploadsDir, fname), pngBuf);

  const db = createMediaJobsMockDb();
  const listenQueries = [];
  let listenEnded = false;

  class FakeListenClient extends EventEmitter {
    async connect() {}
    async query(sql) { listenQueries.push(sql); return { rows: [] }; }
    async end() { listenEnded = true; }
  }
  let activeListenClient = null;

  const cfg = parseJobsWorkerConfig({
    DATA_DIR: dir,
    PG_POOL_MAX: '2',
    VIPS_CONCURRENCY: '1',
    NNCM_MEDIA_POLL_MS: '60000',
    NNCM_INVALIDATE_DEBOUNCE_MS: '40',
    NNCM_JOBS_HEARTBEAT_PATH: hbPath,
    NNCM_JOBS_HEARTBEAT_MS: '60000',
  });
  assert.equal(cfg.pgPoolMax, 2);
  assert.equal(cfg.vipsConcurrency, 1);

  const worker = createJobsWorker({
    db,
    uploadsDir,
    config: cfg,
    enableBiliScheduler: false,
    createListenClient: () => {
      activeListenClient = new FakeListenClient();
      return activeListenClient;
    },
    log: () => {},
  });

  await worker.start();

  // Heartbeat file created immediately with numeric timestamp
  assert.equal(fs.existsSync(hbPath), true);
  const hbVal = Number(fs.readFileSync(hbPath, 'utf8').trim());
  assert.ok(hbVal > 0);
  assert.ok(listenQueries.includes(`LISTEN ${MEDIA_JOB_CHANNEL}`));

  // Enqueue job and wake worker immediately via PG LISTEN notification
  await enqueueMediaJob(db, fname);
  activeListenClient.emit('notification', { channel: MEDIA_JOB_CHANNEL, payload: fname });

  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    const j = db.jobs.find((x) => x.filename === fname);
    const inv = db.notifications.find((n) => n.channel === INVALIDATE_CHANNEL);
    if (j && j.status === 'done' && inv) break;
    await new Promise((r) => setTimeout(r, 25));
  }

  const doneJob = db.jobs.find((x) => x.filename === fname);
  assert.equal(doneJob.status, 'done');
  assert.equal(fs.existsSync(path.join(uploadsDir, 'previews', 'worker01-test.webp')), true);
  assert.equal(fs.existsSync(path.join(uploadsDir, 'thumbs', 'worker01-test.webp')), true);

  const invNotifies = db.notifications.filter((n) => n.channel === INVALIDATE_CHANNEL);
  assert.equal(invNotifies.length, 1);
  assert.equal(invNotifies[0].payload, INVALIDATE_PAYLOAD);

  // Graceful shutdown closes LISTEN client and DB pool cleanly
  await worker.stop();
  assert.equal(worker.isStopping(), true);
  assert.equal(listenEnded, true);
  assert.equal(db.pool.isEnded(), true);
});
