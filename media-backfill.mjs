#!/usr/bin/env node
/**
 * NNCM Idempotent Non-Destructive Media Derivative Backfill Tool
 *
 * Scans <dataDir>/uploads/* original images (PNG/JPG/WebP/GIF) and generates missing
 * WebP previews (/uploads/previews/<stem>.webp) and thumbnails (/uploads/thumbs/<stem>.webp).
 * NEVER modifies or deletes original files.
 *
 * Usage:
 *   node media-backfill.mjs --data-dir /data [--dry-run] [--force]
 */
import fs from 'node:fs';
import path from 'node:path';
import { createMediaPipeline } from './media-pipeline.mjs';

function parseArgs(argv) {
  const opts = {
    dataDir: process.env.DATA_DIR || path.join(process.cwd(), 'data'),
    dryRun: false,
    force: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--force') opts.force = true;
    else if (a === '--data-dir' && argv[i + 1]) { opts.dataDir = argv[++i]; }
  }
  return opts;
}

const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const uploadsDir = path.join(path.resolve(opts.dataDir), 'uploads');
  if (!fs.existsSync(uploadsDir)) {
    console.error(`[backfill] uploads dir not found: ${uploadsDir}`);
    process.exit(1);
  }

  const entries = fs.readdirSync(uploadsDir)
    .filter((f) => {
      if (!f || f.startsWith('.')) return false;
      const ext = path.extname(f).toLowerCase();
      if (!IMAGE_EXTS.has(ext)) return false;
      try { return fs.statSync(path.join(uploadsDir, f)).isFile(); } catch { return false; }
    })
    .sort();

  console.log(`[backfill] uploadsDir=${uploadsDir} candidates=${entries.length} dryRun=${opts.dryRun} force=${opts.force}`);
  if (opts.dryRun) {
    let totalBytes = 0;
    for (const f of entries) {
      totalBytes += fs.statSync(path.join(uploadsDir, f)).size;
    }
    console.log(`[backfill] dry-run complete: ${entries.length} original images (${(totalBytes / 1024 / 1024).toFixed(2)} MB)`);
    return;
  }

  const pipeline = createMediaPipeline({
    uploadsDir,
    log: (m) => console.log(m),
  });

  let processed = 0;
  let skipped = 0;
  let sumOrigForPreview = 0;
  let sumPreview = 0;
  let sumOrigForThumb = 0;
  let sumThumb = 0;
  let previewCount = 0;
  let thumbCount = 0;

  for (const f of entries) {
    const fp = path.join(uploadsDir, f);
    const buf = fs.readFileSync(fp);
    const res = await pipeline.processFileBuffer(f, buf, { force: opts.force });
    if (res.skipped) {
      skipped++;
      continue;
    }
    processed++;
    if (res.previewBytes) {
      previewCount++;
      sumOrigForPreview += res.origBytes;
      sumPreview += res.previewBytes;
    }
    if (res.thumbBytes) {
      thumbCount++;
      sumOrigForThumb += res.origBytes;
      sumThumb += res.thumbBytes;
    }
    if (res.previewBytes || res.thumbBytes) {
      const pPct = res.previewBytes ? `-${((1 - res.previewBytes / res.origBytes) * 100).toFixed(0)}%` : '-';
      const tPct = res.thumbBytes ? `-${((1 - res.thumbBytes / res.origBytes) * 100).toFixed(0)}%` : '-';
      console.log(
        `  ${f.padEnd(36)} orig=${(res.origBytes / 1024).toFixed(0).padStart(5)}KB` +
        ` -> preview=${res.previewBytes ? (res.previewBytes / 1024).toFixed(0).padStart(4) + 'KB (' + pPct + ')' : 'skip'}` +
        ` | thumb=${res.thumbBytes ? (res.thumbBytes / 1024).toFixed(0).padStart(4) + 'KB (' + tPct + ')' : 'skip'}` +
        (res.animated ? ` [GIF ${res.pages}f]` : '')
      );
    }
  }

  console.log('\n=== BACKFILL SUMMARY ===');
  console.log(`Processed: ${processed}, Skipped: ${skipped}`);
  if (previewCount > 0) {
    console.log(`Previews : ${previewCount} files | ${(sumOrigForPreview / 1024 / 1024).toFixed(2)} MB -> ${(sumPreview / 1024 / 1024).toFixed(2)} MB (-${((1 - sumPreview / sumOrigForPreview) * 100).toFixed(1)}%)`);
  }
  if (thumbCount > 0) {
    console.log(`Thumbs   : ${thumbCount} files | ${(sumOrigForThumb / 1024 / 1024).toFixed(2)} MB -> ${(sumThumb / 1024 / 1024).toFixed(2)} MB (-${((1 - sumThumb / sumOrigForThumb) * 100).toFixed(1)}%)`);
  }
}

main().catch((err) => {
  console.error('[backfill] fatal:', err);
  process.exit(1);
});
