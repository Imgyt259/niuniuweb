#!/usr/bin/env node
// Pre-compress static web assets (.br quality 11 + .gz level 9) at build time.
// Pure Node 22 built-ins only; idempotent and deterministic.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import zlib from 'node:zlib';

const brotliCompressAsync = promisify(zlib.brotliCompress);
const gzipAsync = promisify(zlib.gzip);

export const MIN_COMPRESS_BYTES = 256;
export const COMPRESSIBLE_EXTENSIONS = new Set([
  '.js',
  '.css',
  '.html',
  '.svg',
  '.json',
  '.txt',
]);

const SKIP_DIR_NAMES = new Set(['.git', 'node_modules']);
const SKIP_BASENAMES = new Set(['quiz-bank.json']);

export function shouldSkipDir(name) {
  return !name || SKIP_DIR_NAMES.has(name) || name.startsWith('.git');
}

export function shouldCompressFile(filePath) {
  const base = path.basename(filePath).toLowerCase();
  if (!base || base.startsWith('.git')) return false;
  if (SKIP_BASENAMES.has(base)) return false;
  if (
    base.endsWith('.br') ||
    base.endsWith('.gz') ||
    base.endsWith('.py') ||
    base.endsWith('.md') ||
    base.endsWith('.sh') ||
    base.endsWith('.php') ||
    base.endsWith('.test.mjs') ||
    /(^|[-_.])build-.*\.mjs$/.test(base)
  ) {
    return false;
  }
  const ext = path.extname(base);
  return COMPRESSIBLE_EXTENSIONS.has(ext);
}

async function writeAtomicIfChanged(targetPath, data) {
  try {
    const existing = await fs.readFile(targetPath);
    if (existing.equals(data)) return false;
  } catch (err) {
    if (err?.code !== 'ENOENT') throw err;
  }
  const tmpPath = `${targetPath}.tmp.${process.pid}.${Math.random().toString(36).slice(2, 8)}`;
  try {
    await fs.writeFile(tmpPath, data);
    await fs.rename(tmpPath, targetPath);
    return true;
  } catch (err) {
    await fs.rm(tmpPath, { force: true }).catch(() => {});
    throw err;
  }
}

export async function precompressFile(filePath, { minBytes = MIN_COMPRESS_BYTES } = {}) {
  const brPath = `${filePath}.br`;
  const gzPath = `${filePath}.gz`;

  if (!shouldCompressFile(filePath)) {
    return { status: 'skipped', br: false, gz: false, rawBytes: 0, brBytes: 0, gzBytes: 0 };
  }

  const raw = await fs.readFile(filePath);
  if (raw.length < minBytes) {
    await Promise.all([
      fs.rm(brPath, { force: true }),
      fs.rm(gzPath, { force: true }),
    ]);
    return { status: 'too-small', br: false, gz: false, rawBytes: raw.length, brBytes: 0, gzBytes: 0 };
  }

  const [brBuf, gzBuf] = await Promise.all([
    brotliCompressAsync(raw, {
      params: {
        [zlib.constants.BROTLI_PARAM_MODE]: zlib.constants.BROTLI_MODE_TEXT,
        [zlib.constants.BROTLI_PARAM_QUALITY]: 11,
        [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length,
      },
    }),
    gzipAsync(raw, { level: 9 }),
  ]);

  let wroteBr = false;
  let wroteGz = false;

  if (brBuf.length < raw.length) {
    await writeAtomicIfChanged(brPath, brBuf);
    wroteBr = true;
  } else {
    await fs.rm(brPath, { force: true });
  }

  if (gzBuf.length < raw.length) {
    await writeAtomicIfChanged(gzPath, gzBuf);
    wroteGz = true;
  } else {
    await fs.rm(gzPath, { force: true });
  }

  return {
    status: wroteBr || wroteGz ? 'compressed' : 'incompressible',
    br: wroteBr,
    gz: wroteGz,
    rawBytes: raw.length,
    brBytes: wroteBr ? brBuf.length : 0,
    gzBytes: wroteGz ? gzBuf.length : 0,
  };
}

async function collectFiles(rootDir) {
  const results = [];
  const stack = [path.resolve(rootDir)];
  while (stack.length > 0) {
    const current = stack.pop();
    const entries = await fs.readdir(current, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (!shouldSkipDir(entry.name)) stack.push(fullPath);
      } else if (entry.isFile()) {
        results.push(fullPath);
      }
    }
  }
  results.sort();
  return results;
}

export async function precompressDirectories(
  dirs,
  { minBytes = MIN_COMPRESS_BYTES, concurrency = Math.max(1, Math.min(4, os.availableParallelism())) } = {}
) {
  if (!Array.isArray(dirs) || dirs.length === 0) {
    throw new Error('precompressDirectories requires at least one directory path');
  }
  const allFiles = [];
  for (const dir of dirs) {
    const resolved = path.resolve(dir);
    const stat = await fs.stat(resolved);
    if (!stat.isDirectory()) {
      throw new Error(`Not a directory: ${resolved}`);
    }
    const files = await collectFiles(resolved);
    allFiles.push(...files);
  }

  const stats = {
    scanned: allFiles.length,
    compressed: 0,
    brCount: 0,
    gzCount: 0,
    skipped: 0,
    rawBytes: 0,
    brSavedBytes: 0,
    gzSavedBytes: 0,
  };

  let cursor = 0;
  async function worker() {
    while (cursor < allFiles.length) {
      const idx = cursor++;
      const res = await precompressFile(allFiles[idx], { minBytes });
      if (res.status === 'compressed') {
        stats.compressed += 1;
        stats.rawBytes += res.rawBytes;
        if (res.br) {
          stats.brCount += 1;
          stats.brSavedBytes += res.rawBytes - res.brBytes;
        }
        if (res.gz) {
          stats.gzCount += 1;
          stats.gzSavedBytes += res.rawBytes - res.gzBytes;
        }
      } else {
        stats.skipped += 1;
      }
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, Math.max(1, allFiles.length)) }, () => worker());
  await Promise.all(workers);
  return stats;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const targetDirs = process.argv.slice(2);
  if (targetDirs.length === 0) {
    console.error('Usage: node precompress-static.mjs <dir> [dir2 ...]');
    process.exit(1);
  }
  const summary = await precompressDirectories(targetDirs);
  console.log(
    `[precompress] scanned=${summary.scanned} compressed=${summary.compressed} br=${summary.brCount} gz=${summary.gzCount} skipped=${summary.skipped} saved_br=${summary.brSavedBytes}B saved_gz=${summary.gzSavedBytes}B`
  );
}
