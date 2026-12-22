/**
 * NNCM Unified Automatic Media Derivative Pipeline (Non-Destructive & Vendor-Neutral)
 *
 * Design principles:
 * - Original files under /uploads/<stem>.<ext> are NEVER modified or overwritten.
 * - Generates WebP derivatives under /uploads/thumbs/<stem>.webp and /uploads/previews/<stem>.webp.
 * - Supports static images (PNG/JPG/WebP) and animated GIFs (converted to animated WebP).
 * - Strict memory & CPU guardrails: sharp.concurrency(1), sharp.cache(false), serial async queue,
 *   pixel/frame bounds, atomic writes, and silent fallback to original on any error.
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

const STATIC_MAX_FRAME_PIXELS = 25_000_000;   // 25 MP single-frame cap
const STATIC_MAX_DIM = 8192;
const ANIM_MAX_TOTAL_PIXELS = 32_000_000;     // ~128 MB RGBA cap to protect 512m API container from OOM
const ANIM_MAX_FRAMES = 120;
const MIN_SAVINGS_RATIO = 0.88;               // only keep derivative if <= 88% of original size

const THUMB_STATIC_MAX_W = 480;
const THUMB_STATIC_QUALITY = 78;
const THUMB_STATIC_MIN_BYTES = 60 * 1024;

const PREVIEW_STATIC_MAX_W = 1280;
const PREVIEW_STATIC_QUALITY = 82;
const PREVIEW_STATIC_MIN_BYTES = 120 * 1024;

const THUMB_GIF_MAX_W = 360;
const THUMB_GIF_QUALITY = 68;
const THUMB_GIF_MIN_BYTES = 100 * 1024;

const PREVIEW_GIF_MAX_W = 640;
const PREVIEW_GIF_QUALITY = 75;
const PREVIEW_GIF_MIN_BYTES = 150 * 1024;

function writeAtomic(filePath, buf) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 6)}.tmp`;
  fs.writeFileSync(tmp, buf);
  fs.renameSync(tmp, filePath);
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

  function syncIndex(force = false) {
    const now = Date.now();
    if (!force && now - lastIndexSync < refreshIntervalMs) return;
    lastIndexSync = now;
    try {
      const nextThumbs = new Set();
      if (fs.existsSync(thumbsDir)) {
        for (const f of fs.readdirSync(thumbsDir)) {
          if (f.endsWith('.webp')) nextThumbs.add(f.slice(0, -5));
        }
      }
      thumbStems.clear();
      for (const s of nextThumbs) thumbStems.add(s);
    } catch {}
    try {
      const nextPreviews = new Set();
      if (fs.existsSync(previewsDir)) {
        for (const f of fs.readdirSync(previewsDir)) {
          if (f.endsWith('.webp')) nextPreviews.add(f.slice(0, -5));
        }
      }
      previewStems.clear();
      for (const s of nextPreviews) previewStems.add(s);
    } catch {}
  }

  syncIndex(true);

  async function processFileBuffer(filename, buf, { force = false } = {}) {
    const ext = path.extname(filename).toLowerCase();
    if (!IMAGE_EXTS.has(ext)) return { skipped: true, reason: 'non_image' };
    const stem = filename.slice(0, -ext.length);
    if (!/^[a-z0-9_-]+$/i.test(stem)) return { skipped: true, reason: 'invalid_stem' };

    const thumbPath = path.join(thumbsDir, `${stem}.webp`);
    const previewPath = path.join(previewsDir, `${stem}.webp`);
    if (!force && fs.existsSync(thumbPath) && fs.existsSync(previewPath)) {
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
      meta = await sharp(buf, { limitInputPixels: ANIM_MAX_TOTAL_PIXELS }).metadata();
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
    if (isAnimated && width * frameHeight * Math.min(pages, ANIM_MAX_FRAMES) > ANIM_MAX_TOTAL_PIXELS) {
      log(`[media] skipped huge animated strip ${filename} (${width}x${frameHeight}x${Math.min(pages, ANIM_MAX_FRAMES)})`);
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

    const generateVariant = async ({ targetPath, stemSet, maxWidth, quality, effort, minBytes }) => {
      if (!force && fs.existsSync(targetPath)) {
        stemSet.add(stem);
        return fs.statSync(targetPath).size;
      }
      const needsResize = width > maxWidth;
      const needsFormatConv = ext !== '.webp';
      if (!needsResize && origBytes < minBytes && !needsFormatConv) return null;
      if (!needsResize && origBytes < minBytes && !isAnimated) return null;

      try {
        let pipeline;
        if (isAnimated) {
          const cappedPages = Math.min(pages, ANIM_MAX_FRAMES);
          if (width * frameHeight * cappedPages > ANIM_MAX_TOTAL_PIXELS) {
            log(`[media] skipped huge animated strip ${filename} (${width}x${frameHeight}x${cappedPages})`);
            return null;
          }
          pipeline = sharp(buf, {
            animated: true,
            pages: cappedPages,
            limitInputPixels: ANIM_MAX_TOTAL_PIXELS,
          });
          if (needsResize) {
            pipeline = pipeline.resize({ width: maxWidth, withoutEnlargement: true });
          }
          pipeline = pipeline.webp({
            quality,
            effort,
            loop: Number.isFinite(meta.loop) ? meta.loop : 0,
            ...(Array.isArray(meta.delay) && meta.delay.length ? { delay: meta.delay.slice(0, cappedPages) } : {}),
          });
        } else {
          pipeline = sharp(buf, { animated: false, limitInputPixels: STATIC_MAX_FRAME_PIXELS }).rotate();
          if (needsResize) {
            pipeline = pipeline.resize({ width: maxWidth, withoutEnlargement: true });
          }
          pipeline = pipeline.webp({ quality, effort });
        }

        const outBuf = await pipeline.toBuffer();
        if (!outBuf.length) return null;
        // Keep derivative only if meaningfully smaller than original (prevents bloat)
        if (outBuf.length >= Math.floor(origBytes * MIN_SAVINGS_RATIO)) {
          return null;
        }
        writeAtomic(targetPath, outBuf);
        stemSet.add(stem);
        return outBuf.length;
      } catch (err) {
        log(`[media] derivative failed for ${filename} (${path.basename(path.dirname(targetPath))}): ${err?.message || err}`);
        return null;
      }
    };

    result.previewBytes = await generateVariant({
      targetPath: previewPath,
      stemSet: previewStems,
      maxWidth: isAnimated ? PREVIEW_GIF_MAX_W : PREVIEW_STATIC_MAX_W,
      quality: isAnimated ? PREVIEW_GIF_QUALITY : PREVIEW_STATIC_QUALITY,
      effort: isAnimated ? 3 : 4,
      minBytes: isAnimated ? PREVIEW_GIF_MIN_BYTES : PREVIEW_STATIC_MIN_BYTES,
    });

    result.thumbBytes = await generateVariant({
      targetPath: thumbPath,
      stemSet: thumbStems,
      maxWidth: isAnimated ? THUMB_GIF_MAX_W : THUMB_STATIC_MAX_W,
      quality: isAnimated ? THUMB_GIF_QUALITY : THUMB_STATIC_QUALITY,
      effort: isAnimated ? 3 : 4,
      minBytes: isAnimated ? THUMB_GIF_MIN_BYTES : THUMB_STATIC_MIN_BYTES,
    });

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
    processFileBuffer,
    enqueue,
    resolveVariants,
    attachGalleryVariants,
    cleanupOrphanDerivatives,
    stats() {
      syncIndex(false);
      return { thumbs: thumbStems.size, previews: previewStems.size, queued: queue.length, running };
    },
  };
}
