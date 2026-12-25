#!/usr/bin/env node
/**
 * NNCM Isolated Background Jobs Worker (Phase 1)
 *
 * Designed for a dedicated 192 MiB container (PG_POOL_MAX=2, VIPS_CONCURRENCY=1):
 * - Processes durable PostgreSQL `media_jobs` serially via LISTEN `nncm_media_job` + 5s fallback poll.
 * - Runs scheduled Bilibili whitelist UP clip synchronization (`bili-sync.mjs`).
 * - Emits debounced (2s) `pg_notify('nncm_invalidate', '{"scope":"home","key":"media","origin":"jobs"}')`.
 * - Writes `/tmp/jobs.hb` heartbeat every 30s for zero-Node-spawn Docker healthchecks.
 * - Gracefully drains active work on SIGTERM / SIGINT (up to 10s) and closes DB/LISTEN clients cleanly.
 */
if (!process.env.VIPS_CONCURRENCY) {
  process.env.VIPS_CONCURRENCY = '1';
}

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { loadRoomsConfig } from './config-loader.mjs';
import { createDbPool, initPgSchema } from './db.mjs';
import {
  createMediaPipeline,
  claimNextMediaJob,
  completeMediaJob,
  failMediaJob,
  reapExpiredMediaJobs,
} from './media-pipeline.mjs';
import { createBiliSyncEngine } from './bili-sync.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const MEDIA_JOB_CHANNEL = 'nncm_media_job';
export const INVALIDATE_CHANNEL = 'nncm_invalidate';
export const INVALIDATE_PAYLOAD = JSON.stringify({ scope: 'home', key: 'media', origin: 'jobs' });

function parsePositiveInt(val, fallback, min = 1) {
  const n = Math.trunc(Number(val));
  return Number.isFinite(n) && n >= min ? n : fallback;
}

export function parseJobsWorkerConfig(env = process.env) {
  const dataDir = String(env.DATA_DIR || '/opt/niuniu-dev/data').trim();
  const bootMin = parsePositiveInt(env.NNCM_BILI_BOOT_MIN_MS, 10_000, 0);
  const bootMax = Math.max(bootMin, parsePositiveInt(env.NNCM_BILI_BOOT_MAX_MS, 30_000, 0));
  return {
    dataDir,
    uploadsDir: path.join(dataDir, 'uploads'),
    pgPoolMax: parsePositiveInt(env.PG_POOL_MAX, 2, 1),
    vipsConcurrency: parsePositiveInt(env.VIPS_CONCURRENCY, 1, 1),
    mediaPollMs: parsePositiveInt(env.NNCM_MEDIA_POLL_MS, 5_000, 100),
    mediaLeaseMs: parsePositiveInt(env.NNCM_MEDIA_LEASE_MS, 60_000, 1_000),
    mediaMaxAttempts: parsePositiveInt(env.NNCM_MEDIA_MAX_ATTEMPTS, 2, 1),
    mediaRetryBackoffMs: parsePositiveInt(env.NNCM_MEDIA_RETRY_BACKOFF_MS, 5_000, 0),
    invalidateDebounceMs: parsePositiveInt(env.NNCM_INVALIDATE_DEBOUNCE_MS, 2_000, 0),
    biliSyncIntervalMs: parsePositiveInt(env.NNCM_BILI_SYNC_INTERVAL_MS, 2 * 3600 * 1000, 60_000),
    biliBootMinMs: bootMin,
    biliBootMaxMs: bootMax,
    heartbeatPath: String(env.NNCM_JOBS_HEARTBEAT_PATH || '/tmp/jobs.hb').trim(),
    heartbeatIntervalMs: parsePositiveInt(env.NNCM_JOBS_HEARTBEAT_MS, 30_000, 1_000),
    drainTimeoutMs: parsePositiveInt(env.NNCM_JOBS_DRAIN_TIMEOUT_MS, 10_000, 100),
    listenReconnectMs: parsePositiveInt(env.NNCM_LISTEN_RECONNECT_MS, 5_000, 200),
    connectionString: String(env.DATABASE_URL || '').trim(),
  };
}

export async function writeHeartbeat(heartbeatPath, nowMs = Date.now()) {
  if (!heartbeatPath) return;
  const dir = path.dirname(heartbeatPath);
  const content = `${Math.trunc(nowMs)}\n`;
  const tmp = `${heartbeatPath}.${process.pid}.tmp`;
  try {
    await fs.promises.mkdir(dir, { recursive: true });
    await fs.promises.writeFile(tmp, content, 'utf8');
    await fs.promises.rename(tmp, heartbeatPath);
  } catch {
    try { await fs.promises.unlink(tmp); } catch {}
    await fs.promises.writeFile(heartbeatPath, content, 'utf8');
  }
}

async function getBiliSyncMeta(db) {
  let lastSyncAt = 0;
  let history = [];
  try {
    const [rAt, rHist] = await Promise.all([
      db.qGet("SELECT value FROM meta WHERE key = 'bili_last_sync_at'"),
      db.qGet("SELECT value FROM meta WHERE key = 'bili_sync_history'"),
    ]);
    if (rAt && rAt.value) lastSyncAt = Number(rAt.value) || 0;
    if (rHist && rHist.value) {
      const parsed = JSON.parse(rHist.value);
      if (Array.isArray(parsed)) history = parsed;
    }
  } catch {}
  return { last_sync_at: lastSyncAt, history };
}

async function recordBiliSyncRun(db, entry) {
  try {
    const cur = await getBiliSyncMeta(db);
    const nextHist = [entry, ...cur.history].slice(0, 20);
    await db.qRun(
      "INSERT INTO meta(key, value) VALUES ('bili_sync_history', ?) ON CONFLICT(key) DO UPDATE SET value = EXCLUDED.value",
      JSON.stringify(nextHist)
    );
    if (entry && entry.ok) {
      await db.qRun(
        "INSERT INTO meta(key, value) VALUES ('bili_last_sync_at', ?) ON CONFLICT(key) DO UPDATE SET value = EXCLUDED.value",
        String(entry.at)
      );
    }
  } catch {}
}

export function createJobsWorker({
  db,
  uploadsDir,
  config = parseJobsWorkerConfig(),
  mediaPipeline = null,
  biliEngine = null,
  createListenClient = null,
  enableBiliScheduler = true,
  closeDbOnStop = true,
  log = (msg) => console.log(`[${new Date().toISOString()}] ${msg}`),
} = {}) {
  if (!db) throw new Error('db is required');
  const resolvedUploadsDir = uploadsDir || config.uploadsDir;
  const pipeline = mediaPipeline || createMediaPipeline({ uploadsDir: resolvedUploadsDir, log });
  const bili = biliEngine || createBiliSyncEngine({ log });

  let started = false;
  let stopping = false;
  let stopPromise = null;

  let mediaRunning = false;
  let mediaDirty = false;
  let activeMediaPromise = null;
  let lastReapAt = 0;

  let biliRunning = false;
  let activeBiliPromise = null;

  let invalidateTimer = null;
  let invalidatePending = false;

  let mediaPollTimer = null;
  let heartbeatTimer = null;
  let biliBootTimer = null;
  let biliSyncTimer = null;
  let listenReconnectTimer = null;

  let listenClient = null;

  async function flushInvalidate() {
    if (invalidateTimer) {
      clearTimeout(invalidateTimer);
      invalidateTimer = null;
    }
    if (!invalidatePending) return false;
    invalidatePending = false;
    try {
      await db.qRun(`SELECT pg_notify('${INVALIDATE_CHANNEL}', ?)`, INVALIDATE_PAYLOAD);
      return true;
    } catch (err) {
      log(`[jobs] pg_notify ${INVALIDATE_CHANNEL} failed: ${err?.message || err}`);
      return false;
    }
  }

  function scheduleInvalidate() {
    invalidatePending = true;
    if (invalidateTimer) return;
    invalidateTimer = setTimeout(() => {
      invalidateTimer = null;
      flushInvalidate().catch(() => {});
    }, config.invalidateDebounceMs);
    if (typeof invalidateTimer.unref === 'function') invalidateTimer.unref();
  }

  async function processSingleMediaJob(job) {
    const safeName = path.basename(String(job.filename || ''));
    if (!safeName || safeName !== job.filename) {
      await failMediaJob(db, job.id, new Error('invalid_filename'), {
        maxAttempts: config.mediaMaxAttempts,
        backoffMs: config.mediaRetryBackoffMs,
      });
      return { status: 'failed', reason: 'invalid_filename' };
    }

    const fullPath = path.join(resolvedUploadsDir, safeName);
    let buf;
    try {
      buf = await fs.promises.readFile(fullPath);
    } catch (err) {
      if (err && err.code === 'ENOENT') {
        await completeMediaJob(db, job.id);
        log(`[jobs] media file missing, marked done: ${safeName}`);
        return { status: 'done', reason: 'missing_source' };
      }
      await failMediaJob(db, job.id, err, {
        maxAttempts: config.mediaMaxAttempts,
        backoffMs: config.mediaRetryBackoffMs,
      });
      log(`[jobs] media read error ${safeName}: ${err?.message || err}`);
      return { status: 'error', error: err };
    }

    try {
      const res = await pipeline.processFileBuffer(safeName, buf);
      await completeMediaJob(db, job.id);
      if (res && (res.thumbBytes || res.previewBytes)) {
        log(
          `[jobs] derived ${safeName} orig=${Math.round(res.origBytes / 1024)}KB` +
          ` preview=${res.previewBytes ? Math.round(res.previewBytes / 1024) + 'KB' : '-'}` +
          ` thumb=${res.thumbBytes ? Math.round(res.thumbBytes / 1024) + 'KB' : '-'}`
        );
        scheduleInvalidate();
      }
      return { status: 'done', result: res };
    } catch (err) {
      await failMediaJob(db, job.id, err, {
        maxAttempts: config.mediaMaxAttempts,
        backoffMs: config.mediaRetryBackoffMs,
      });
      log(`[jobs] media job failed ${safeName} (attempt ${job.attempts}): ${err?.message || err}`);
      return { status: 'error', error: err };
    }
  }

  async function drainMediaJobs() {
    if (stopping) return 0;
    if (mediaRunning) {
      mediaDirty = true;
      return 0;
    }
    mediaRunning = true;
    let processed = 0;

    const runPromise = (async () => {
      try {
        do {
          mediaDirty = false;
          const now = Date.now();
          if (now - lastReapAt >= 60_000) {
            lastReapAt = now;
            await reapExpiredMediaJobs(db, { maxAttempts: config.mediaMaxAttempts }).catch(() => 0);
          }

          while (!stopping) {
            const job = await claimNextMediaJob(db, {
              leaseMs: config.mediaLeaseMs,
              maxAttempts: config.mediaMaxAttempts,
            });
            if (!job) break;
            await processSingleMediaJob(job);
            processed++;
          }
        } while (mediaDirty && !stopping);
      } catch (err) {
        log(`[jobs] media loop error: ${err?.message || err}`);
      } finally {
        mediaRunning = false;
        activeMediaPromise = null;
      }
      return processed;
    })();

    activeMediaPromise = runPromise;
    return runPromise;
  }

  async function runBiliSync(trigger = 'auto') {
    if (stopping || biliRunning) return { ok: false, skipped: true };
    biliRunning = true;
    const runPromise = (async () => {
      try {
        return await bili.syncWatchUps({
          db,
          trigger,
          invalidateHomeCache: () => scheduleInvalidate(),
          recordBiliSyncRun: (entry) => recordBiliSyncRun(db, entry),
        });
      } catch (err) {
        const msg = String((err && err.message) || err);
        await recordBiliSyncRun(db, {
          at: Date.now(),
          trigger,
          target: 'all',
          ok: false,
          added: 0,
          updated: 0,
          circuit_tripped: false,
          error: msg.slice(0, 120),
        });
        log(`[jobs] bili-sync error trigger=${trigger}: ${msg}`);
        return { ok: false, error: msg };
      } finally {
        biliRunning = false;
        activeBiliPromise = null;
      }
    })();
    activeBiliPromise = runPromise;
    return runPromise;
  }

  async function runBiliBootCheck() {
    if (stopping) return;
    try {
      const [upCntRow, meta] = await Promise.all([
        db.qGet('SELECT COUNT(*) AS c FROM bili_watch_ups WHERE enabled = 1').catch(() => ({ c: 0 })),
        getBiliSyncMeta(db),
      ]);
      const upCnt = Number(upCntRow && upCntRow.c) || 0;
      if (upCnt <= 0) return;
      const elapsed = Date.now() - (Number(meta.last_sync_at) || 0);
      if (!meta.last_sync_at || elapsed >= config.biliSyncIntervalMs) {
        await runBiliSync('boot');
      }
    } catch (err) {
      log(`[jobs] bili boot check error: ${err?.message || err}`);
    }
  }

  function scheduleListenReconnect() {
    if (stopping || listenReconnectTimer) return;
    listenReconnectTimer = setTimeout(() => {
      listenReconnectTimer = null;
      connectListener().catch(() => {});
    }, config.listenReconnectMs);
    if (typeof listenReconnectTimer.unref === 'function') listenReconnectTimer.unref();
  }

  async function connectListener() {
    if (stopping) return;
    const factory = createListenClient || (config.connectionString
      ? () => new pg.Client({ connectionString: config.connectionString })
      : null);
    if (!factory) return;

    const client = factory();
    listenClient = client;

    client.on('notification', (msg) => {
      if (stopping) return;
      if (msg && msg.channel === MEDIA_JOB_CHANNEL) {
        drainMediaJobs().catch(() => {});
      }
    });
    client.on('error', (err) => {
      log(`[jobs] LISTEN client error: ${err?.message || err}`);
      if (listenClient === client) listenClient = null;
      try { client.end().catch(() => {}); } catch {}
      scheduleListenReconnect();
    });
    client.on('end', () => {
      if (listenClient === client) listenClient = null;
      if (!stopping) scheduleListenReconnect();
    });

    try {
      await client.connect();
      await client.query(`LISTEN ${MEDIA_JOB_CHANNEL}`);
      log(`[jobs] listening on PG channel ${MEDIA_JOB_CHANNEL}`);
    } catch (err) {
      log(`[jobs] LISTEN setup failed (fallback poll active): ${err?.message || err}`);
      if (listenClient === client) listenClient = null;
      try { await client.end(); } catch {}
      scheduleListenReconnect();
    }
  }

  async function start() {
    if (started) return;
    started = true;
    stopping = false;

    await writeHeartbeat(config.heartbeatPath).catch((err) => {
      log(`[jobs] initial heartbeat write failed: ${err?.message || err}`);
    });
    heartbeatTimer = setInterval(() => {
      writeHeartbeat(config.heartbeatPath).catch((err) => {
        log(`[jobs] heartbeat write failed: ${err?.message || err}`);
      });
    }, config.heartbeatIntervalMs);
    if (typeof heartbeatTimer.unref === 'function') heartbeatTimer.unref();

    await connectListener();

    // Immediate startup sweep + 5s fallback poll
    drainMediaJobs().catch(() => {});
    mediaPollTimer = setInterval(() => {
      drainMediaJobs().catch(() => {});
    }, config.mediaPollMs);
    if (typeof mediaPollTimer.unref === 'function') mediaPollTimer.unref();

    if (enableBiliScheduler) {
      const jitterSpan = Math.max(0, config.biliBootMaxMs - config.biliBootMinMs);
      const bootDelayMs = config.biliBootMinMs + (jitterSpan > 0 ? Math.floor(Math.random() * (jitterSpan + 1)) : 0);
      biliBootTimer = setTimeout(() => {
        biliBootTimer = null;
        runBiliBootCheck().catch(() => {});
      }, bootDelayMs);
      if (typeof biliBootTimer.unref === 'function') biliBootTimer.unref();

      biliSyncTimer = setInterval(() => {
        runBiliSync('auto').catch(() => {});
      }, config.biliSyncIntervalMs);
      if (typeof biliSyncTimer.unref === 'function') biliSyncTimer.unref();
    }

    log(`[jobs] worker started (uploadsDir=${resolvedUploadsDir}, pollMs=${config.mediaPollMs}, hb=${config.heartbeatPath})`);
  }

  async function stop({ drainTimeoutMs = config.drainTimeoutMs } = {}) {
    if (stopPromise) return stopPromise;
    stopping = true;

    stopPromise = (async () => {
      for (const t of [mediaPollTimer, heartbeatTimer, biliBootTimer, biliSyncTimer, listenReconnectTimer]) {
        if (t) clearTimeout(t);
      }
      mediaPollTimer = null;
      heartbeatTimer = null;
      biliBootTimer = null;
      biliSyncTimer = null;
      listenReconnectTimer = null;

      const inflight = [activeMediaPromise, activeBiliPromise].filter(Boolean);
      if (inflight.length > 0) {
        let timer;
        await Promise.race([
          Promise.allSettled(inflight),
          new Promise((resolve) => {
            timer = setTimeout(resolve, Math.max(50, Number(drainTimeoutMs) || 10_000));
            if (typeof timer.unref === 'function') timer.unref();
          }),
        ]);
        if (timer) clearTimeout(timer);
      }

      if (invalidateTimer) {
        clearTimeout(invalidateTimer);
        invalidateTimer = null;
      }
      if (invalidatePending) {
        await flushInvalidate().catch(() => {});
      }

      const lc = listenClient;
      listenClient = null;
      if (lc) {
        try { await lc.query(`UNLISTEN ${MEDIA_JOB_CHANNEL}`); } catch {}
        try { await lc.end(); } catch {}
      }

      if (closeDbOnStop && db && db.pool && typeof db.pool.end === 'function') {
        try { await db.pool.end(); } catch {}
      }

      log('[jobs] worker stopped cleanly');
    })();

    return stopPromise;
  }

  return {
    start,
    stop,
    drainMediaJobs,
    runBiliSync,
    scheduleInvalidate,
    flushInvalidate,
    isStopping: () => stopping,
  };
}

async function main() {
  const config = parseJobsWorkerConfig(process.env);
  const log = (msg) => console.log(`[${new Date().toISOString()}] ${msg}`);

  loadRoomsConfig({ appDir: __dirname, dataDir: config.dataDir });
  await fs.promises.mkdir(config.uploadsDir, { recursive: true });

  const db = createDbPool({
    connectionString: config.connectionString || process.env.DATABASE_URL,
    max: config.pgPoolMax,
  });
  await initPgSchema(db, { skipHeavyIndexes: true });

  const worker = createJobsWorker({
    db,
    uploadsDir: config.uploadsDir,
    config,
    log,
  });

  const handleSignal = (sig) => {
    log(`[jobs] received ${sig}, draining...`);
    worker.stop({ drainTimeoutMs: config.drainTimeoutMs })
      .then(() => process.exit(0))
      .catch((err) => {
        console.error('[jobs] shutdown error:', err);
        process.exit(1);
      });
  };

  process.on('SIGTERM', () => handleSignal('SIGTERM'));
  process.on('SIGINT', () => handleSignal('SIGINT'));

  await worker.start();
}

const isEntrypoint = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isEntrypoint) {
  main().catch((err) => {
    console.error('[jobs] fatal startup error:', err);
    process.exit(1);
  });
}
