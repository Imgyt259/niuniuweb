/**
 * NNCM Unified Automatic Media Derivative Pipeline (Non-Destructive & Vendor-Neutral)
 *
 * Design principles:
 * - Original files under /uploads/<stem>.<ext> are NEVER modified or overwritten.
 * - Generates WebP derivatives under /uploads/thumbs/<stem>.webp and /uploads/previews/<stem>.webp.
 * - Supports static images (PNG/JPG/WebP) via single-decode cascade and animated GIFs (animated WebP only).
 * - Strict memory & CPU guardrails: sharp.concurrency(1), sharp.cache(false), serial async queue,
 *   pixel/frame bounds, atomic async writes, durable PG media_jobs helpers, and silent fallback on error.
 */
import fs from 'node:fs';
import path from 'node:path';

let sharpLoaderPromise = null;
async function getSharp() {
  if (!sharpLoaderPromise) {
    sharpLoaderPromise = import('sharp')
      .then((mod) => {
        const s = mod.default || mod;
        try {
          s.concurrency(1);
          s.cache(false);
        } catch {}
        return s;
      })
      .catch(() => null);
  }
  return sharpLoaderPromise;
}

const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);
const SAFE_UPLOAD_FILE_RE = /^\/uploads\/([a-z0-9_-]+)\.(png|jpg|jpeg|webp|gif)(?:\?.*)?$/i;

export const STATIC_MAX_FRAME_PIXELS = 25_000_000;
export const STATIC_MAX_DIM = 8192;
export const ANIM_MAX_TOTAL_PIXELS = 16_000_000;
export const ANIM_MAX_FRAMES = 120;
const MIN_SAVINGS_RATIO = 0.88;

const THUMB_STATIC_MAX_W = 480;
const THUMB_STATIC_QUALITY = 78;
const THUMB_STATIC_MIN_BYTES = 60 * 1024;

const PREVIEW_STATIC_MAX_W = 1280;
const PREVIEW_STATIC_QUALITY = 80;
const PREVIEW_STATIC_MIN_BYTES = 120 * 1024;

const THUMB_GIF_MAX_W = 360;
const THUMB_GIF_QUALITY = 68;
const THUMB_GIF_MIN_BYTES = 100 * 1024;

const PREVIEW_GIF_MAX_W = 640;
const PREVIEW_GIF_QUALITY = 75;
const PREVIEW_GIF_MIN_BYTES = 150 * 1024;

async function writeAtomic(filePath, buf) {
  await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 6)}.tmp`;
  try {
    await fs.promises.writeFile(tmp, buf);
    await fs.promises.rename(tmp, filePath);
  } catch (err) {
    try { await fs.promises.unlink(tmp); } catch {}
    throw err;
  }
}

async function statFileSize(filePath) {
  try {
    const st = await fs.promises.stat(filePath);
    return st.isFile() ? st.size : null;
  } catch {
    return null;
  }
}

export function extractUploadStem(urlOrFilename) {
  const s = String(urlOrFilename || '').trim();
  const m = SAFE_UPLOAD_FILE_RE.exec(s);
  if (m) return m[1];
  const base = path.basename(s.split('?')[0]);
  const ext = path.extname(base).toLowerCase();
  if (!IMAGE_EXTS.has(ext)) return null;
  const stem = base.slice(0, -ext.length);
  return /^[a-z0-9_-]+$/i.test(stem) ? stem : null;
}

export async function enqueueMediaJob(db, filename) {
  if (!db || typeof db.qRun !== 'function') throw new Error('db with qRun is required');
  const safeName = path.basename(String(filename || ''));
  if (!safeName || safeName !== filename || !extractUploadStem(safeName)) {
    return null;
  }
  const now = Date.now();
  const res = await db.qRun(`
    INSERT INTO media_jobs (filename, status, attempts, last_error, created_at, updated_at, locked_until)
    VALUES (?, 'pending', 0, '', ?, ?, 0)
    ON CONFLICT (filename) DO UPDATE
    SET status = CASE WHEN media_jobs.status = 'processing' THEN media_jobs.status ELSE 'pending' END,
        attempts = CASE WHEN media_jobs.status = 'processing' THEN media_jobs.attempts ELSE 0 END,
        last_error = CASE WHEN media_jobs.status = 'processing' THEN media_jobs.last_error ELSE '' END,
        updated_at = EXCLUDED.updated_at,
        locked_until = CASE WHEN media_jobs.status = 'processing' THEN media_jobs.locked_until ELSE 0 END
    RETURNING *
  `, safeName, now, now);
  try {
    await db.qRun("SELECT pg_notify('nncm_media_job', ?)", safeName);
  } catch {}
  return (res && res.rows && res.rows[0]) || { filename: safeName, status: 'pending', attempts: 0 };
}

export async function claimNextMediaJob(db, { leaseMs = 60000, maxAttempts = 2 } = {}) {
  if (!db || typeof db.qRun !== 'function') throw new Error('db with qRun is required');
  const now = Date.now();
  const cleanLease = Math.max(1000, Number(leaseMs) || 60000);
  const cleanMaxAttempts = Math.max(1, Math.trunc(Number(maxAttempts) || 2));
  const lockedUntil = now + cleanLease;
  const res = await db.qRun(`
    UPDATE media_jobs
    SET status = 'processing',
        attempts = attempts + 1,
        locked_until = ?,
        updated_at = ?
    WHERE id = (
      SELECT id
      FROM media_jobs
      WHERE (status IN ('pending', 'retry') AND locked_until <= ?)
         OR (status = 'processing' AND locked_until <= ? AND attempts < ?)
      ORDER BY created_at ASC, id ASC
      LIMIT 1
      FOR UPDATE SKIP LOCKED
    )
    RETURNING *
  `, lockedUntil, now, now, now, cleanMaxAttempts);
  return (res && res.rows && res.rows[0]) || null;
}

export async function completeMediaJob(db, id) {
  if (!db || typeof db.qRun !== 'function') throw new Error('db with qRun is required');
  const now = Date.now();
  const res = await db.qRun(`
    UPDATE media_jobs
    SET status = 'done',
        last_error = '',
        locked_until = 0,
        updated_at = ?
    WHERE id = ?
    RETURNING *
  `, now, Number(id));
  return (res && res.rows && res.rows[0]) || null;
}

export async function failMediaJob(db, id, err, { maxAttempts = 2, backoffMs = 5000 } = {}) {
  if (!db || typeof db.qRun !== 'function') throw new Error('db with qRun is required');
  const now = Date.now();
  const cleanMaxAttempts = Math.max(1, Math.trunc(Number(maxAttempts) || 2));
  const cleanBackoff = Math.max(0, Number(backoffMs) || 0);
  const msg = String((err && err.message) || err || 'unknown_error').slice(0, 300);
  const retryAt = now + cleanBackoff;
  const res = await db.qRun(`
    UPDATE media_jobs
    SET status = CASE WHEN attempts >= ? THEN 'failed' ELSE 'retry' END,
        last_error = ?,
        locked_until = CASE WHEN attempts >= ? THEN 0 ELSE ? END,
        updated_at = ?
    WHERE id = ?
    RETURNING *
  `, cleanMaxAttempts, msg, cleanMaxAttempts, retryAt, now, Number(id));
  return (res && res.rows && res.rows[0]) || null;
}

export async function reapExpiredMediaJobs(db, { maxAttempts = 2 } = {}) {
  if (!db || typeof db.qRun !== 'function') throw new Error('db with qRun is required');
  const now = Date.now();
  const cleanMaxAttempts = Math.max(1, Math.trunc(Number(maxAttempts) || 2));
  const res = await db.qRun(`
    UPDATE media_jobs
    SET status = 'failed',
        last_error = CASE WHEN last_error = '' THEN 'worker_lease_expired' ELSE last_error END,
        locked_until = 0,
        updated_at = ?
    WHERE status = 'processing'
      AND locked_until <= ?
      AND attempts >= ?
    RETURNING id
  `, now, now, cleanMaxAttempts);
  return (res && res.rowCount) || (res && res.rows ? res.rows.length : 0);
}

export function createMediaPipeline({ uploadsDir, log = () => {}, onDerivativeReady = () => {}, refreshIntervalMs = 30_000 } = {}) {
  if (!uploadsDir) throw new Error('uploadsDir is required');
  const thumbsDir = path.join(uploadsDir, 'thumbs');
  const previewsDir = path.join(uploadsDir, 'previews');
  try {
    fs.mkdirSync(thumbsDir, { recursive: true });
    fs.mkdirSync(previewsDir, { recursive: true });
  } catch {}

  const thumbStems = new Set();
  const previewStems = new Set();
  let lastIndexSync = 0;
  let refreshPromise = null;

  function loadInitialIndex() {
    lastIndexSync = Date.now();
    try {
      for (const f of fs.readdirSync(thumbsDir)) {
        if (f.endsWith('.webp')) thumbStems.add(f.slice(0, -5));
      }
    } catch {}
    try {
      for (const f of fs.readdirSync(previewsDir)) {
        if (f.endsWith('.webp')) previewStems.add(f.slice(0, -5));
      }
    } catch {}
  }

  async function refreshIndexAsync() {
    if (refreshPromise) return refreshPromise;
    lastIndexSync = Date.now();
    refreshPromise = (async () => {
      const [thumbEntries, previewEntries] = await Promise.all([
        fs.promises.readdir(thumbsDir).catch(() => null),
        fs.promises.readdir(previewsDir).catch(() => null),
      ]);
      if (Array.isArray(thumbEntries)) {
        const nextThumbs = new Set();
        for (const f of thumbEntries) {
          if (f.endsWith('.webp')) nextThumbs.add(f.slice(0, -5));
        }
        thumbStems.clear();
        for (const s of nextThumbs) thumbStems.add(s);
      }
      if (Array.isArray(previewEntries)) {
        const nextPreviews = new Set();
        for (const f of previewEntries) {
          if (f.endsWith('.webp')) nextPreviews.add(f.slice(0, -5));
        }
        previewStems.clear();
        for (const s of nextPreviews) previewStems.add(s);
      }
      lastIndexSync = Date.now();
    })().finally(() => {
      refreshPromise = null;
    });
    return refreshPromise;
  }

  function syncIndex(force = false) {
    const now = Date.now();
    if (!force && now - lastIndexSync < refreshIntervalMs) return null;
    const p = refreshIndexAsync();
    p.catch(() => {});
    return p;
  }

  loadInitialIndex();

  async function processFileBuffer(filename, buf, { force = false } = {}) {
    const ext = path.extname(filename).toLowerCase();
    if (!IMAGE_EXTS.has(ext)) return { skipped: true, reason: 'non_image' };
    const stem = filename.slice(0, -ext.length);
    if (!/^[a-z0-9_-]+$/i.test(stem)) return { skipped: true, reason: 'invalid_stem' };

    const thumbPath = path.join(thumbsDir, `${stem}.webp`);
    const previewPath = path.join(previewsDir, `${stem}.webp`);
    const [existingThumbSize, existingPreviewSize] = force
      ? [null, null]
      : await Promise.all([statFileSize(thumbPath), statFileSize(previewPath)]);

    if (!force && existingThumbSize !== null && existingPreviewSize !== null) {
      thumbStems.add(stem);
      previewStems.add(stem);
      return { skipped: true, reason: 'already_exists' };
    }

    const sharp = await getSharp();
    if (!sharp) return { skipped: true, reason: 'sharp_unavailable' };

    const origBytes = buf.length;
    if (!origBytes) return { skipped: true, reason: 'empty' };

    let meta;
    try {
      meta = await sharp(buf, { limitInputPixels: STATIC_MAX_FRAME_PIXELS }).metadata();
    } catch (err) {
      log(`[media] metadata failed for ${filename}: ${err?.message || err}`);
      return { skipped: true, reason: 'metadata_error' };
    }

    const width = Number(meta.width) || 0;
    const pages = Math.max(1, Number(meta.pages) || 1);
    const frameHeight = Number(meta.pageHeight) || Number(meta.height) || 0;
    const isAnimated = (ext === '.gif' || meta.format === 'gif') && pages > 1;

    if (!width || !frameHeight || width > STATIC_MAX_DIM || frameHeight > STATIC_MAX_DIM || width * frameHeight > STATIC_MAX_FRAME_PIXELS) {
      log(`[media] skipped oversized dimensions for ${filename}: ${width}x${frameHeight}`);
      return { skipped: true, reason: 'oversized_dimensions' };
    }
    const cappedPages = Math.min(pages, ANIM_MAX_FRAMES);
    if (isAnimated && width * frameHeight * cappedPages > ANIM_MAX_TOTAL_PIXELS) {
      log(`[media] skipped huge animated strip ${filename} (${width}x${frameHeight}x${cappedPages})`);
      return { skipped: true, reason: 'oversized_animated' };
    }

    const result = {
      filename,
      stem,
      animated: isAnimated,
      pages,
      origBytes,
      thumbBytes: null,
      previewBytes: null,
    };

    const maxBytesToKeep = Math.floor(origBytes * MIN_SAVINGS_RATIO);
    const needsFormatConv = ext !== '.webp';

    if (isAnimated) {
      const generateAnimatedVariant = async ({ targetPath, existingSize, stemSet, maxWidth, quality, minBytes }) => {
        if (!force && existingSize !== null) {
          stemSet.add(stem);
          return existingSize;
        }
        const needsResize = width > maxWidth;
        if (!needsResize && origBytes < minBytes && !needsFormatConv) return null;
        try {
          let pipeline = sharp(buf, {
            animated: true,
            pages: cappedPages,
            limitInputPixels: ANIM_MAX_TOTAL_PIXELS,
          });
          if (needsResize) {
            pipeline = pipeline.resize({ width: maxWidth, withoutEnlargement: true });
          }
          const outBuf = await pipeline
            .webp({
              quality,
              effort: 1,
              loop: Number.isFinite(meta.loop) ? meta.loop : 0,
              ...(Array.isArray(meta.delay) && meta.delay.length ? { delay: meta.delay.slice(0, cappedPages) } : {}),
            })
            .toBuffer();
          if (!outBuf.length || outBuf.length >= maxBytesToKeep) return null;
          await writeAtomic(targetPath, outBuf);
          stemSet.add(stem);
          return outBuf.length;
        } catch (err) {
          log(`[media] derivative failed for ${filename} (${path.basename(path.dirname(targetPath))}): ${err?.message || err}`);
          return null;
        }
      };

      result.previewBytes = await generateAnimatedVariant({
        targetPath: previewPath,
        existingSize: existingPreviewSize,
        stemSet: previewStems,
        maxWidth: PREVIEW_GIF_MAX_W,
        quality: PREVIEW_GIF_QUALITY,
        minBytes: PREVIEW_GIF_MIN_BYTES,
      });

      result.thumbBytes = await generateAnimatedVariant({
        targetPath: thumbPath,
        existingSize: existingThumbSize,
        stemSet: thumbStems,
        maxWidth: THUMB_GIF_MAX_W,
        quality: THUMB_GIF_QUALITY,
        minBytes: THUMB_GIF_MIN_BYTES,
      });

      return result;
    }

    // Static image single-decode cascade: decode source ONCE to <= 1280px raw buffer
    let needPreview = false;
    if (!force && existingPreviewSize !== null) {
      previewStems.add(stem);
      result.previewBytes = existingPreviewSize;
    } else {
      const previewNeedsResize = width > PREVIEW_STATIC_MAX_W || frameHeight > PREVIEW_STATIC_MAX_W;
      if (previewNeedsResize || origBytes >= PREVIEW_STATIC_MIN_BYTES) {
        needPreview = true;
      }
    }

    let needThumb = false;
    if (!force && existingThumbSize !== null) {
      thumbStems.add(stem);
      result.thumbBytes = existingThumbSize;
    } else {
      const thumbNeedsResize = width > THUMB_STATIC_MAX_W || frameHeight > THUMB_STATIC_MAX_W;
      if (thumbNeedsResize || origBytes >= THUMB_STATIC_MIN_BYTES) {
        needThumb = true;
      }
    }

    if (!needPreview && !needThumb) {
      return result;
    }

    let baseRaw;
    let baseInfo;
    try {
      const cascadeMax = needPreview ? PREVIEW_STATIC_MAX_W : THUMB_STATIC_MAX_W;
      const decoded = await sharp(buf, {
        animated: false,
        limitInputPixels: STATIC_MAX_FRAME_PIXELS,
      })
        .rotate()
        .resize(cascadeMax, cascadeMax, {
          fit: 'inside',
          withoutEnlargement: true,
        })
        .raw()
        .toBuffer({ resolveWithObject: true });
      baseRaw = decoded.data;
      baseInfo = decoded.info;
    } catch (err) {
      log(`[media] static decode failed for ${filename}: ${err?.message || err}`);
      return result;
    }

    const rawOpts = {
      raw: {
        width: baseInfo.width,
        height: baseInfo.height,
        channels: baseInfo.channels,
      },
    };

    if (needPreview) {
      try {
        const outBuf = await sharp(baseRaw, rawOpts)
          .webp({ quality: PREVIEW_STATIC_QUALITY, effort: 2 })
          .toBuffer();
        if (outBuf.length && outBuf.length < maxBytesToKeep) {
          await writeAtomic(previewPath, outBuf);
          previewStems.add(stem);
          result.previewBytes = outBuf.length;
        }
      } catch (err) {
        log(`[media] derivative failed for ${filename} (previews): ${err?.message || err}`);
      }
    }

    if (needThumb) {
      try {
        let thumbPipe = sharp(baseRaw, rawOpts);
        if (baseInfo.width > THUMB_STATIC_MAX_W) {
          thumbPipe = thumbPipe.resize({ width: THUMB_STATIC_MAX_W, withoutEnlargement: true });
        }
        const outBuf = await thumbPipe
          .webp({ quality: THUMB_STATIC_QUALITY, effort: 2 })
          .toBuffer();
        if (outBuf.length && outBuf.length < maxBytesToKeep) {
          await writeAtomic(thumbPath, outBuf);
          thumbStems.add(stem);
          result.thumbBytes = outBuf.length;
        }
      } catch (err) {
        log(`[media] derivative failed for ${filename} (thumbs): ${err?.message || err}`);
      }
    }

    return result;
  }

  // Serial single-worker background queue storing only filenames (never raw multi-MB Buffers in RAM)
  const queue = [];
  const queuedNames = new Set();
  let running = false;
  const MAX_QUEUE = 32;

  async function drainQueue() {
    if (running) return;
    running = true;
    try {
      while (queue.length) {
        const filename = queue.shift();
        queuedNames.delete(filename);
        try {
          const fullPath = path.join(uploadsDir, filename);
          const buf = await fs.promises.readFile(fullPath);
          const res = await processFileBuffer(filename, buf);
          if (res && (res.thumbBytes || res.previewBytes)) {
            log(`[media] derived ${filename} orig=${Math.round(res.origBytes / 1024)}KB preview=${res.previewBytes ? Math.round(res.previewBytes / 1024) + 'KB' : '-'} thumb=${res.thumbBytes ? Math.round(res.thumbBytes / 1024) + 'KB' : '-'}`);
            try { onDerivativeReady(res); } catch {}
          }
        } catch (err) {
          log(`[media] queue job error ${filename}: ${err?.message || err}`);
        }
      }
    } finally {
      running = false;
    }
  }

  function enqueue(filename) {
    const safeName = path.basename(String(filename || ''));
    if (!safeName || safeName !== filename || !extractUploadStem(safeName)) return false;
    if (queuedNames.has(safeName)) return true;
    if (queue.length >= MAX_QUEUE) {
      log(`[media] queue full (${MAX_QUEUE}), skipping async derivative for ${safeName} (original intact)`);
      return false;
    }
    queuedNames.add(safeName);
    queue.push(safeName);
    setImmediate(() => { drainQueue().catch(() => {}); });
    return true;
  }

  function resolveVariants(rawUrl) {
    const url = String(rawUrl || '').trim();
    if (!url) return { original_url: '', preview_url: '', thumb_url: '' };
    const m = SAFE_UPLOAD_FILE_RE.exec(url);
    if (!m) {
      return { original_url: url, preview_url: url, thumb_url: url };
    }
    syncIndex(false);
    const stem = m[1];
    const hasPreview = previewStems.has(stem);
    const hasThumb = thumbStems.has(stem);
    const preview_url = hasPreview ? `/uploads/previews/${stem}.webp` : url;
    const thumb_url = hasThumb ? `/uploads/thumbs/${stem}.webp` : preview_url;
    return { original_url: url, preview_url, thumb_url };
  }

  function attachGalleryVariants(row) {
    if (!row || typeof row !== 'object') return row;
    const v = resolveVariants(row.image_url);
    return {
      ...row,
      thumb_url: v.thumb_url,
      preview_url: v.preview_url,
    };
  }

  async function cleanupOrphanDerivativesAsync(usedFilenames, minAgeMs = 3600 * 1000) {
    const usedStems = new Set();
    for (const f of usedFilenames) {
      const stem = extractUploadStem(f);
      if (stem) usedStems.add(stem);
    }
    const nowMs = Date.now();
    let removed = 0;
    let freedBytes = 0;
    for (const [dir, stemSet] of [[thumbsDir, thumbStems], [previewsDir, previewStems]]) {
      let entries = [];
      try { entries = await fs.promises.readdir(dir); } catch { continue; }
      for (const name of entries) {
        if (!name || name.startsWith('.') || !name.endsWith('.webp')) continue;
        const stem = name.slice(0, -5);
        if (usedStems.has(stem)) continue;
        const fp = path.join(dir, name);
        try {
          const st = await fs.promises.stat(fp);
          if (!st.isFile() || nowMs - st.mtimeMs < minAgeMs) continue;
          await fs.promises.unlink(fp);
          stemSet.delete(stem);
          removed++;
          freedBytes += st.size;
        } catch {}
      }
    }
    return { removed, freed_bytes: freedBytes };
  }

  function cleanupOrphanDerivatives(usedFilenames, minAgeMs = 3600 * 1000) {
    const usedStems = new Set();
    for (const f of usedFilenames) {
      const stem = extractUploadStem(f);
      if (stem) usedStems.add(stem);
    }
    const nowMs = Date.now();
    let removed = 0;
    let freedBytes = 0;
    for (const [dir, stemSet] of [[thumbsDir, thumbStems], [previewsDir, previewStems]]) {
      let entries = [];
      try { entries = fs.readdirSync(dir); } catch { continue; }
      for (const name of entries) {
        if (!name || name.startsWith('.') || !name.endsWith('.webp')) continue;
        const stem = name.slice(0, -5);
        if (usedStems.has(stem)) continue;
        const fp = path.join(dir, name);
        try {
          const st = fs.statSync(fp);
          if (!st.isFile() || nowMs - st.mtimeMs < minAgeMs) continue;
          fs.unlinkSync(fp);
          stemSet.delete(stem);
          removed++;
          freedBytes += st.size;
        } catch {}
      }
    }
    return { removed, freed_bytes: freedBytes };
  }

  return {
    thumbsDir,
    previewsDir,
    syncIndex,
    refreshIndex: refreshIndexAsync,
    processFileBuffer,
    enqueue,
    resolveVariants,
    attachGalleryVariants,
    cleanupOrphanDerivatives,
    cleanupOrphanDerivativesAsync,
    stats() {
      syncIndex(false);
      return { thumbs: thumbStems.size, previews: previewStems.size, queued: queue.length, running };
    },
  };
}
