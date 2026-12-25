#!/usr/bin/env node
// Deterministic release-time frontend compiler for NNCM.
// Bundles & minifies per-star CSS/JS + shared public/assets into <outDir> without touching source files.
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import { transform as lightningTransform } from 'lightningcss';
import { precompressDirectories } from './precompress-static.mjs';

const EXCLUDED_DIRS = new Set(['.git', 'node_modules']);
const EXCLUDED_BASENAMES = new Set(['quiz-bank.json', '.gitignore']);

export function sha256Hex8(data) {
  return crypto.createHash('sha256').update(data).digest('hex').slice(0, 8);
}

export function shouldExcludeDir(name) {
  return !name || EXCLUDED_DIRS.has(name) || name.startsWith('.git');
}

export function shouldExcludeFromDist(filePath) {
  const base = path.basename(filePath).toLowerCase();
  if (!base || base.startsWith('.git')) return true;
  if (EXCLUDED_BASENAMES.has(base)) return true;
  if (
    base.endsWith('.md') ||
    base.endsWith('.sh') ||
    base.endsWith('.py') ||
    base.endsWith('.php') ||
    base.endsWith('.test.mjs') ||
    base.endsWith('.br') ||
    base.endsWith('.gz') ||
    /(^|[-_.])build-.*\.mjs$/.test(base)
  ) {
    return true;
  }
  return false;
}

async function copyRuntimeTree(srcDir, dstDir) {
  await fs.mkdir(dstDir, { recursive: true });
  const entries = await fs.readdir(srcDir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  let copied = 0;
  for (const ent of entries) {
    const srcPath = path.join(srcDir, ent.name);
    const dstPath = path.join(dstDir, ent.name);
    if (ent.isDirectory()) {
      if (shouldExcludeDir(ent.name)) continue;
      copied += await copyRuntimeTree(srcPath, dstPath);
    } else if (ent.isFile()) {
      if (shouldExcludeFromDist(srcPath)) continue;
      await fs.copyFile(srcPath, dstPath);
      copied += 1;
    }
  }
  return copied;
}

async function listFilesSorted(rootDir) {
  const out = [];
  async function walk(dir) {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const ent of entries) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        if (!shouldExcludeDir(ent.name)) await walk(full);
      } else if (ent.isFile()) {
        out.push(full);
      }
    }
  }
  await walk(rootDir);
  out.sort((a, b) => a.localeCompare(b));
  return out;
}

async function minifyCss(cssText, filename) {
  try {
    const res = lightningTransform({
      filename,
      code: Buffer.from(cssText, 'utf8'),
      minify: true,
    });
    return Buffer.from(res.code);
  } catch {
    const fallback = await esbuild.transform(cssText, {
      loader: 'css',
      minify: true,
      charset: 'utf8',
    });
    return Buffer.from(fallback.code, 'utf8');
  }
}

async function minifyJs(jsText) {
  const res = await esbuild.transform(jsText, {
    loader: 'js',
    minify: true,
    target: 'es2020',
    charset: 'utf8',
  });
  return Buffer.from(res.code, 'utf8');
}

function parseAttributes(attrText) {
  const attrs = new Map();
  const re = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m;
  while ((m = re.exec(attrText)) !== null) {
    const key = m[1].toLowerCase();
    const val = m[2] ?? m[3] ?? m[4] ?? '';
    attrs.set(key, val);
  }
  return attrs;
}

function splitUrl(rawUrl) {
  const idx = rawUrl.search(/[?#]/);
  if (idx === -1) return { clean: rawUrl, suffix: '' };
  return { clean: rawUrl.slice(0, idx), suffix: rawUrl.slice(idx) };
}

function isExternalOrShared(cleanUrl) {
  if (!cleanUrl) return true;
  if (/^(?:https?:)?\/\//i.test(cleanUrl)) return true;
  if (/^(?:data|blob|mailto|javascript):/i.test(cleanUrl)) return true;
  if (cleanUrl.startsWith('/assets/') || cleanUrl.startsWith('assets/')) return true;
  return false;
}

async function resolveStarLocalAsset(rawUrl, slug, starDir, { allowSubdir = false } = {}) {
  const { clean } = splitUrl(rawUrl.trim());
  if (isExternalOrShared(clean)) return null;
  const starPrefix = `/stars/${slug}/`;
  let relInStar = '';
  let urlPrefix = '';
  if (clean.startsWith(starPrefix)) {
    relInStar = clean.slice(starPrefix.length);
    urlPrefix = starPrefix;
  } else if (!clean.startsWith('/')) {
    relInStar = clean.replace(/^\.\//, '');
    urlPrefix = '';
  } else {
    return null;
  }
  if (!relInStar || relInStar.includes('..') || relInStar.includes('\\')) return null;
  if (!allowSubdir && relInStar.includes('/')) return null;
  const diskPath = path.join(starDir, ...relInStar.split('/'));
  try {
    const st = await fs.stat(diskPath);
    if (!st.isFile()) return null;
  } catch {
    return null;
  }
  return {
    relInStar,
    diskPath,
    urlPrefix,
    publicUrl: `/stars/${slug}/${relInStar}`,
  };
}

async function detectPinnedAssets(starDir, slug) {
  const pinnedCss = new Set();
  const pinnedJs = new Set();
  const files = await listFilesSorted(starDir);
  const cssSelectorRe = /link\[\s*href\s*[*^$~|]?=\s*['"]?([^'"\]]+\.css)['"]?\s*\]/gi;
  for (const f of files) {
    if (!f.endsWith('.js')) continue;
    const text = await fs.readFile(f, 'utf8');
    let m;
    cssSelectorRe.lastIndex = 0;
    while ((m = cssSelectorRe.exec(text)) !== null) {
      const ref = m[1];
      const base = path.posix.basename(ref);
      if (base) pinnedCss.add(base.toLowerCase());
    }
    if (/document\.currentScript(?:\?\.)?\.dataset\b/.test(text)) {
      const rel = path.relative(starDir, f).replace(/\\/g, '/');
      pinnedJs.add(rel.toLowerCase());
    }
    const selfBase = path.basename(f).toLowerCase();
    if (
      text.includes('document.currentScript') &&
      new RegExp(`currentScript[\\s\\S]{0,80}${selfBase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(text)
    ) {
      const rel = path.relative(starDir, f).replace(/\\/g, '/');
      pinnedJs.add(rel.toLowerCase());
    }
  }
  return { pinnedCss, pinnedJs, slug };
}

function scanHtmlTokens(html) {
  const tokens = [];
  const tokenRe =
    /<!--[\s\S]*?-->|<style\b[^>]*>[\s\S]*?<\/style>|<link\b[^>]*>|<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = tokenRe.exec(html)) !== null) {
    const raw = m[0];
    const start = m.index;
    const end = start + raw.length;
    if (raw.startsWith('<!--')) continue;
    if (/^<style\b/i.test(raw)) {
      tokens.push({ kind: 'style', start, end, raw });
    } else if (/^<link\b/i.test(raw)) {
      const attrStr = raw.slice(5, raw.endsWith('/>') ? -2 : -1);
      tokens.push({ kind: 'link', start, end, raw, attrs: parseAttributes(attrStr) });
    } else if (/^<script\b/i.test(raw)) {
      tokens.push({
        kind: 'script',
        start,
        end,
        raw,
        attrs: parseAttributes(m[1] || ''),
        body: m[2] || '',
      });
    }
  }
  return tokens;
}

function hasBarrierLinkAttrs(attrs) {
  return (
    attrs.has('id') ||
    attrs.has('media') ||
    attrs.has('disabled') ||
    attrs.has('title') ||
    attrs.has('onload') ||
    attrs.has('integrity')
  );
}

function hasBarrierScriptAttrs(attrs) {
  for (const key of attrs.keys()) {
    if (key.startsWith('data-')) return true;
  }
  return (
    attrs.has('id') ||
    attrs.has('async') ||
    attrs.has('nomodule') ||
    attrs.has('onload') ||
    attrs.has('integrity')
  );
}

function applyEdits(text, edits) {
  if (edits.length === 0) return text;
  const sorted = [...edits].sort((a, b) => b.start - a.start);
  let out = text;
  for (const edit of sorted) {
    let { start, end, replacement } = edit;
    if (replacement === '') {
      // Remove empty line left behind by a deleted standalone tag.
      let lineStart = start;
      while (lineStart > 0 && (out[lineStart - 1] === ' ' || out[lineStart - 1] === '\t')) {
        lineStart--;
      }
      let lineEnd = end;
      while (lineEnd < out.length && (out[lineEnd] === ' ' || out[lineEnd] === '\t')) {
        lineEnd++;
      }
      if ((lineStart === 0 || out[lineStart - 1] === '\n') && (out[lineEnd] === '\n' || out.slice(lineEnd, lineEnd + 2) === '\r\n')) {
        start = lineStart;
        end = out[lineEnd] === '\r' ? lineEnd + 2 : lineEnd + 1;
      }
    }
    out = out.slice(0, start) + replacement + out.slice(end);
  }
  return out;
}

async function compileStarPage(starDir, slug, emittedBundlePaths) {
  const htmlPath = path.join(starDir, 'index.html');
  let html;
  try {
    html = await fs.readFile(htmlPath, 'utf8');
  } catch {
    return null;
  }

  const { pinnedCss, pinnedJs } = await detectPinnedAssets(starDir, slug);
  const tokens = scanHtmlTokens(html);

  const cssRuns = [];
  let currentCssRun = [];
  const deferJsRuns = [];
  let currentJsRun = [];
  const esmEntries = [];
  const preloadStyleTokens = [];
  let importmapToken = null;

  let beforeCssCount = 0;
  let beforeJsCount = 0;

  for (const tok of tokens) {
    if (tok.kind === 'style') {
      if (currentCssRun.length) {
        cssRuns.push(currentCssRun);
        currentCssRun = [];
      }
      continue;
    }

    if (tok.kind === 'link') {
      const rel = (tok.attrs.get('rel') || '').toLowerCase();
      const href = tok.attrs.get('href') || '';
      if (rel === 'preload' && (tok.attrs.get('as') || '').toLowerCase() === 'style') {
        const local = await resolveStarLocalAsset(href, slug, starDir);
        if (local) preloadStyleTokens.push({ tok, local });
        continue;
      }
      if (rel !== 'stylesheet') continue;
      beforeCssCount += 1;
      const local = await resolveStarLocalAsset(href, slug, starDir);
      if (local && !hasBarrierLinkAttrs(tok.attrs) && !pinnedCss.has(local.relInStar.toLowerCase())) {
        currentCssRun.push({ tok, local });
      } else if (currentCssRun.length) {
        cssRuns.push(currentCssRun);
        currentCssRun = [];
      }
      continue;
    }

    if (tok.kind === 'script') {
      const type = (tok.attrs.get('type') || '').toLowerCase();
      if (type === 'importmap') {
        importmapToken = tok;
        continue;
      }
      const src = tok.attrs.get('src');
      const isModule = type === 'module';
      const isDefer = tok.attrs.has('defer');

      if (!src) {
        // Inline blocking script does not split defer scripts, but can read CSSOM.
        if (!isModule && currentCssRun.length) {
          cssRuns.push(currentCssRun);
          currentCssRun = [];
        }
        continue;
      }

      beforeJsCount += 1;

      if (isModule) {
        if (currentJsRun.length) {
          deferJsRuns.push(currentJsRun);
          currentJsRun = [];
        }
        const local = await resolveStarLocalAsset(src, slug, starDir, { allowSubdir: true });
        if (local && !hasBarrierScriptAttrs(tok.attrs)) {
          esmEntries.push({ tok, local });
        }
        continue;
      }

      if (!isDefer) {
        // Blocking classic script (e.g. day.js, theme.js): keep standalone & treat as CSS barrier.
        if (currentCssRun.length) {
          cssRuns.push(currentCssRun);
          currentCssRun = [];
        }
        continue;
      }

      const local = await resolveStarLocalAsset(src, slug, starDir);
      if (local && !hasBarrierScriptAttrs(tok.attrs) && !pinnedJs.has(local.relInStar.toLowerCase())) {
        currentJsRun.push({ tok, local });
      } else if (currentJsRun.length) {
        deferJsRuns.push(currentJsRun);
        currentJsRun = [];
      }
    }
  }
  if (currentCssRun.length) cssRuns.push(currentCssRun);
  if (currentJsRun.length) deferJsRuns.push(currentJsRun);

  const edits = [];
  const bundleableCssRuns = cssRuns.filter((r) => r.length >= 2);
  const bundleableJsRuns = deferJsRuns.filter((r) => r.length >= 2);

  // 1. Emit CSS bundles
  const cssFileToBundleUrl = new Map();
  let cssBundleIdx = 0;
  for (const run of bundleableCssRuns) {
    cssBundleIdx += 1;
    const parts = [];
    for (const item of run) {
      parts.push(await fs.readFile(item.local.diskPath, 'utf8'));
    }
    const minified = await minifyCss(parts.join('\n'), `${slug}-bundle-${cssBundleIdx}.css`);
    const hash8 = sha256Hex8(minified);
    const bundleName =
      bundleableCssRuns.length === 1 ? `bundle.${hash8}.css` : `bundle.${cssBundleIdx}.${hash8}.css`;
    const bundleDiskPath = path.join(starDir, bundleName);
    await fs.writeFile(bundleDiskPath, minified);
    emittedBundlePaths.add(path.resolve(bundleDiskPath));

    const bundleHref = `${run[0].local.urlPrefix}${bundleName}?v=${hash8}`;
    edits.push({
      start: run[0].tok.start,
      end: run[0].tok.end,
      replacement: `<link rel="stylesheet" href="${bundleHref}">`,
    });
    for (let i = 1; i < run.length; i++) {
      edits.push({ start: run[i].tok.start, end: run[i].tok.end, replacement: '' });
    }
    for (const item of run) {
      cssFileToBundleUrl.set(item.local.publicUrl, bundleHref);
    }
  }

  // Collapse matching <link rel="preload" as="style"> tags for bundled CSS
  const emittedPreloadBundles = new Set();
  for (const item of preloadStyleTokens) {
    const bundleHref = cssFileToBundleUrl.get(item.local.publicUrl);
    if (!bundleHref) continue;
    if (!emittedPreloadBundles.has(bundleHref)) {
      emittedPreloadBundles.add(bundleHref);
      edits.push({
        start: item.tok.start,
        end: item.tok.end,
        replacement: `<link rel="preload" as="style" href="${bundleHref}">`,
      });
    } else {
      edits.push({ start: item.tok.start, end: item.tok.end, replacement: '' });
    }
  }

  // 2. Emit classic defer JS bundles
  let jsBundleIdx = 0;
  for (const run of bundleableJsRuns) {
    jsBundleIdx += 1;
    const parts = [];
    let hasHighPriority = false;
    for (const item of run) {
      parts.push(await fs.readFile(item.local.diskPath, 'utf8'));
      if ((item.tok.attrs.get('fetchpriority') || '').toLowerCase() === 'high') {
        hasHighPriority = true;
      }
    }
    const minified = await minifyJs(parts.join(';\n'));
    const hash8 = sha256Hex8(minified);
    const bundleName =
      bundleableJsRuns.length === 1 ? `bundle.${hash8}.js` : `bundle.${jsBundleIdx}.${hash8}.js`;
    const bundleDiskPath = path.join(starDir, bundleName);
    await fs.writeFile(bundleDiskPath, minified);
    emittedBundlePaths.add(path.resolve(bundleDiskPath));

    const bundleSrc = `${run[0].local.urlPrefix}${bundleName}?v=${hash8}`;
    const fpAttr = hasHighPriority ? ' fetchpriority="high"' : '';
    edits.push({
      start: run[0].tok.start,
      end: run[0].tok.end,
      replacement: `<script defer${fpAttr} src="${bundleSrc}"></script>`,
    });
    for (let i = 1; i < run.length; i++) {
      edits.push({ start: run[i].tok.start, end: run[i].tok.end, replacement: '' });
    }
  }

  // 3. Bundle ES module entrypoints via esbuild.build
  const bundledEsmUrls = new Set();
  let esmBundleIdx = 0;
  for (const item of esmEntries) {
    esmBundleIdx += 1;
    const buildRes = await esbuild.build({
      entryPoints: [item.local.diskPath],
      bundle: true,
      minify: true,
      format: 'esm',
      target: 'es2020',
      charset: 'utf8',
      external: ['/assets/*'],
      write: false,
      metafile: true,
      absWorkingDir: starDir,
    });
    const outBytes = Buffer.from(buildRes.outputFiles[0].contents);
    const hash8 = sha256Hex8(outBytes);
    const bundleName =
      esmEntries.length === 1 ? `bundle.esm.${hash8}.js` : `bundle.esm.${esmBundleIdx}.${hash8}.js`;
    const bundleDiskPath = path.join(starDir, bundleName);
    await fs.writeFile(bundleDiskPath, outBytes);
    emittedBundlePaths.add(path.resolve(bundleDiskPath));

    const bundleSrc = `${item.local.urlPrefix}${bundleName}?v=${hash8}`;
    edits.push({
      start: item.tok.start,
      end: item.tok.end,
      replacement: `<script type="module" src="${bundleSrc}"></script>`,
    });

    if (buildRes.metafile?.inputs) {
      for (const inputRel of Object.keys(buildRes.metafile.inputs)) {
        const norm = inputRel.replace(/\\/g, '/').replace(/^\.\//, '');
        if (!norm.startsWith('..')) {
          bundledEsmUrls.add(`/stars/${slug}/${norm}`);
        }
      }
    }
  }

  // Prune bundled sub-modules from importmap while preserving external /assets/* mappings
  if (importmapToken && bundledEsmUrls.size > 0) {
    try {
      const parsed = JSON.parse(importmapToken.body);
      if (parsed && typeof parsed.imports === 'object' && parsed.imports !== null) {
        const nextImports = {};
        for (const [k, v] of Object.entries(parsed.imports)) {
          if (!bundledEsmUrls.has(k)) nextImports[k] = v;
        }
        parsed.imports = nextImports;
        edits.push({
          start: importmapToken.start,
          end: importmapToken.end,
          replacement: `<script type="importmap">${JSON.stringify(parsed)}</script>`,
        });
      }
    } catch {
      // Leave unparseable importmap untouched.
    }
  }

  const nextHtml = applyEdits(html, edits);
  if (nextHtml !== html) {
    await fs.writeFile(htmlPath, nextHtml, 'utf8');
  }

  const afterTokens = scanHtmlTokens(nextHtml);
  let afterCssCount = 0;
  let afterJsCount = 0;
  for (const t of afterTokens) {
    if (t.kind === 'link' && (t.attrs.get('rel') || '').toLowerCase() === 'stylesheet') {
      afterCssCount += 1;
    } else if (t.kind === 'script' && t.attrs.has('src')) {
      afterJsCount += 1;
    }
  }

  return {
    slug,
    beforeCssCount,
    afterCssCount,
    beforeJsCount,
    afterJsCount,
    cssBundles: bundleableCssRuns.length,
    jsBundles: bundleableJsRuns.length,
    esmBundles: esmEntries.length,
  };
}

function resolveHtmlAssetToManifestKey(rawUrl, htmlRelPosix) {
  const { clean } = splitUrl(rawUrl.trim());
  if (!clean || /^(?:https?:)?\/\//i.test(clean) || /^(?:data|blob|mailto|javascript):/i.test(clean)) {
    return null;
  }
  if (clean.startsWith('/assets/')) return `public${clean}`;
  if (clean.startsWith('/stars/')) return clean.slice(1);
  if (!clean.startsWith('/')) {
    const dir = path.posix.dirname(htmlRelPosix);
    const joined = path.posix.normalize(path.posix.join(dir, clean));
    if (!joined.startsWith('..')) return joined;
  }
  return null;
}

function stampHardcodedVersionsInHtml(html, htmlRelPosix, manifest) {
  return html.replace(/(<(?:link|script)\b[^>]*?\b(?:href|src)=["'])([^"']+)(["'])/gi, (full, pre, url, quote) => {
    const { clean, suffix } = splitUrl(url);
    if (!/\.(?:css|js)$/i.test(clean)) return full;
    if (!suffix.startsWith('?')) return full;
    const vMatch = suffix.match(/([?&]v=)([^&#]+)/);
    if (!vMatch) return full;
    const currentVal = vMatch[2];
    if (currentVal.includes('__V_')) return full;
    const manifestKey = resolveHtmlAssetToManifestKey(clean, htmlRelPosix);
    const entry = manifestKey ? manifest[manifestKey] : null;
    if (!entry) return full;
    const nextSuffix = suffix.replace(/([?&]v=)([^&#]+)/, `$1${entry.hash}`);
    return `${pre}${clean}${nextSuffix}${quote}`;
  });
}

export async function buildDist({ rootDir, outDir, precompress = true } = {}) {
  const resolvedRoot = path.resolve(rootDir || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));
  const resolvedOut = path.resolve(outDir || path.join(resolvedRoot, 'dist'));

  const srcPublic = path.join(resolvedRoot, 'public');
  const srcStars = path.join(resolvedRoot, 'stars');
  const outPublic = path.join(resolvedOut, 'public');
  const outStars = path.join(resolvedOut, 'stars');

  await fs.rm(resolvedOut, { recursive: true, force: true });
  await fs.mkdir(resolvedOut, { recursive: true });

  await copyRuntimeTree(srcPublic, outPublic);
  await copyRuntimeTree(srcStars, outStars);

  // Compile each star site HTML + bundles
  const emittedBundlePaths = new Set();
  const starEntries = await fs.readdir(outStars, { withFileTypes: true });
  starEntries.sort((a, b) => a.name.localeCompare(b.name));
  const sites = {};
  for (const ent of starEntries) {
    if (!ent.isDirectory() || shouldExcludeDir(ent.name)) continue;
    const summary = await compileStarPage(path.join(outStars, ent.name), ent.name, emittedBundlePaths);
    if (summary) sites[ent.name] = summary;
  }

  // Minify all remaining standalone CSS & JS in public/assets and stars
  const minifyTargets = [
    ...(await listFilesSorted(path.join(outPublic, 'assets'))),
    ...(await listFilesSorted(outStars)),
  ];
  for (const filePath of minifyTargets) {
    const resolved = path.resolve(filePath);
    if (emittedBundlePaths.has(resolved)) continue;
    const lower = filePath.toLowerCase();
    if (lower.endsWith('.css')) {
      const raw = await fs.readFile(filePath, 'utf8');
      const min = await minifyCss(raw, path.basename(filePath));
      await fs.writeFile(filePath, min);
    } else if (lower.endsWith('.js')) {
      const raw = await fs.readFile(filePath, 'utf8');
      const min = await minifyJs(raw);
      await fs.writeFile(filePath, min);
    }
  }

  // Build deterministic manifest for all runtime files before HTML ?v= stamping
  const allOutFiles = [
    ...(await listFilesSorted(outPublic)),
    ...(await listFilesSorted(outStars)),
  ];
  const manifest = {};
  for (const filePath of allOutFiles) {
    const rel = path.relative(resolvedOut, filePath).replace(/\\/g, '/');
    const buf = await fs.readFile(filePath);
    manifest[rel] = { hash: sha256Hex8(buf), bytes: buf.length };
  }

  // Stamp hardcoded ?v=... on local .css/.js links across public/*.html and stars/*/index.html
  const htmlFiles = allOutFiles.filter((f) => f.toLowerCase().endsWith('.html'));
  for (const htmlPath of htmlFiles) {
    const rel = path.relative(resolvedOut, htmlPath).replace(/\\/g, '/');
    const raw = await fs.readFile(htmlPath, 'utf8');
    const stamped = stampHardcodedVersionsInHtml(raw, rel, manifest);
    if (stamped !== raw) {
      const buf = Buffer.from(stamped, 'utf8');
      await fs.writeFile(htmlPath, buf);
      manifest[rel] = { hash: sha256Hex8(buf), bytes: buf.length };
    }
  }

  // Write sorted deterministic manifest.json
  const sortedManifest = {};
  for (const key of Object.keys(manifest).sort((a, b) => a.localeCompare(b))) {
    sortedManifest[key] = manifest[key];
  }
  const manifestPath = path.join(resolvedOut, 'manifest.json');
  await fs.writeFile(manifestPath, `${JSON.stringify(sortedManifest, null, 2)}\n`, 'utf8');

  let precompressStats = null;
  if (precompress) {
    precompressStats = await precompressDirectories([path.join(outPublic, 'assets'), outStars]);
  }

  return {
    outDir: resolvedOut,
    manifestPath,
    fileCount: Object.keys(sortedManifest).length,
    sites,
    precompress: precompressStats,
  };
}

function parseCliArgs(argv) {
  const opts = { rootDir: undefined, outDir: undefined, precompress: true };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--root' && argv[i + 1]) {
      opts.rootDir = argv[++i];
    } else if (arg === '--out' && argv[i + 1]) {
      opts.outDir = argv[++i];
    } else if (arg === '--no-precompress') {
      opts.precompress = false;
    } else if (arg === '--help' || arg === '-h') {
      console.log('Usage: node deploy/build-dist.mjs [--root <dir>] [--out <dir>] [--no-precompress]');
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return opts;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const opts = parseCliArgs(process.argv.slice(2));
  const result = await buildDist(opts);
  const siteSummary = Object.values(result.sites)
    .map(
      (s) =>
        `${s.slug}:${s.beforeCssCount + s.beforeJsCount}->${s.afterCssCount + s.afterJsCount}(css=${s.beforeCssCount}->${s.afterCssCount},js=${s.beforeJsCount}->${s.afterJsCount})`
    )
    .join(' ');
  const pc = result.precompress
    ? ` br=${result.precompress.brCount} gz=${result.precompress.gzCount}`
    : ' precompress=off';
  console.log(`[build-dist] out=${result.outDir} files=${result.fileCount}${pc} ${siteSummary}`);
}
