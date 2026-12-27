import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function readRepo(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('main-site HTML pages expose cohesive cross-navigation and shared nn-home-theme bootstrap', () => {
  const cosmos = readRepo('public/cosmos.html');
  assert.match(cosmos, /href="\/data#\/arena"/, 'cosmos.html should link to /data#/arena');
  assert.match(cosmos, /href="\/data#\/me"/, 'cosmos.html should link to /data#/me');
  assert.match(cosmos, /<footer class="ed-foot">[\s\S]*href="\/live-wall"[\s\S]*href="\/wallet"[\s\S]*href="\/exam"/);

  const dataHtml = readRepo('public/index.html');
  assert.match(dataHtml, /id="dcPortalWrap"/, 'index.html should expose 宇宙中心 portal switcher');
  assert.match(dataHtml, /href="\/live-wall"/, 'index.html should link to /live-wall');
  assert.match(dataHtml, /href="\/wallet"/, 'index.html should link to /wallet');
  assert.match(dataHtml, /href="\/exam"/, 'index.html should link to /exam');
  assert.match(dataHtml, /id="dcThemeBtn"/, 'index.html should expose theme cycle toggle');
  assert.match(dataHtml, /nn-home-theme/, 'index.html should bootstrap nn-home-theme');

  const liveWall = readRepo('public/live-wall.html');
  assert.match(liveWall, /href="\/data"/);
  assert.match(liveWall, /href="\/wallet"/);
  assert.match(liveWall, /href="\/exam"/);
  assert.match(liveWall, /id="siteNoticeBar"[^>]*data-auto-notice="1"/);
  assert.doesNotMatch(liveWall, /单路互斥开声/, 'live-wall.html should not keep stale exclusive-audio copy');

  const wallet = readRepo('public/wallet.html');
  assert.match(wallet, /href="\/data"/);
  assert.match(wallet, /href="\/live-wall"/);
  assert.match(wallet, /href="\/exam"/);
  assert.match(wallet, /id="siteNoticeBar"[^>]*data-auto-notice="1"/);
  assert.match(wallet, /id="walletThemeBtn"/);
  assert.match(wallet, /nn-home-theme/);

  const exam = readRepo('public/exam.html');
  assert.match(exam, /href="\/data"/);
  assert.match(exam, /href="\/live-wall"/);
  assert.match(exam, /href="\/wallet"/);
  assert.match(exam, /href="\/data#\/me"/);
  assert.match(exam, /id="siteNoticeBar"[^>]*data-auto-notice="1"/);
  assert.match(exam, /id="examThemeBtn"/);
  assert.match(exam, /nn-home-theme/);

  const adminHtml = readRepo('public/admin.html');
  assert.match(adminHtml, /nn-home-theme/);
  const coinAdminHtml = readRepo('public/coin-admin.html');
  assert.match(coinAdminHtml, /nn-home-theme/);
  assert.match(coinAdminHtml, /id="coinAdminThemeBtn"/);

  const appCss = readRepo('public/assets/app.css');
  assert.match(appCss, /html\.night body\.data-center \.live-btn/);
  assert.match(appCss, /html\.night body\.data-center \.seg-btn\.is-on/);
  assert.match(appCss, /html\.night body\.data-center \.overview-body > \.section/);

  const devPreview = readRepo('dev-preview.mjs');
  assert.match(devPreview, /p === '\/wallet'/);
  assert.match(devPreview, /p === '\/exam'/);
  assert.match(devPreview, /p === '\/coin-admin'/);
});

test('server.mjs roomBase enriches rooms with star_url, slug, is_core, and huya_url', () => {
  const srv = readRepo('server.mjs');
  const m = srv.match(/function roomBase\(row\)\s*\{[\s\S]*?\n\}/);
  assert.ok(m, 'roomBase function should exist in server.mjs');
  assert.match(m[0], /STAR_BY_ROOM_ID\.get\(rid\)/);
  assert.match(m[0], /slug:\s*star\s*\?\s*star\.slug\s*:\s*''/);
  assert.match(m[0], /star_url:/);
  assert.match(m[0], /huya_url:/);
  assert.match(m[0], /is_core:/);
});

test('Data Center, Live Wall, and Homepage JS cross-link room detail, star pages, and live-wall deep links', () => {
  const appJs = readRepo('public/assets/app.js');
  assert.match(appJs, /function resolveRoomLinks\(room\)/);
  assert.match(appJs, /进入专属星球 ↗/);
  assert.match(appJs, /\/live-wall\?rooms=/);
  assert.match(appJs, /data-action="room-to-highlights"/);
  assert.match(appJs, /data-action="room-to-pk"/);
  assert.match(appJs, /同屏双开观看 ↗/);
  assert.match(appJs, /href="\/#cinema"/);

  const lwJs = readRepo('public/assets/live-wall.js');
  assert.match(lwJs, /resolveSharedHomeNightDefault/);
  assert.match(lwJs, /\/data#\/room\/\$\{encodeURIComponent\(roomId\)\}/);
  assert.match(lwJs, /\/data#\/room\/\$\{encodeURIComponent\(room\.room_id\)\}/);
  assert.match(lwJs, /专属星球/);

  const cosmosJs = readRepo('public/assets/cosmos.js');
  assert.match(cosmosJs, /\/live-wall\?rooms='\s*\+\s*encodeURIComponent\(s\.room_id\)/);
  assert.match(cosmosJs, /ICO_STAR \+ '我的主星/);
  assert.match(cosmosJs, /syncHomeStarState/);
  assert.match(cosmosJs, /href:\s*'\/live-wall'/);
  assert.match(cosmosJs, /href:\s*'\/data#\/arena'/);
  assert.match(cosmosJs, /href:\s*'\/data#\/me'/);
  assert.doesNotMatch(cosmosJs, /四档认证/, 'cosmos.js command palette should reflect five-tier certification');
});

test('member-ui.js renders resident_no, home_star_slug, exam/admin shortcuts, and dark-mode styles', async () => {
  const src = readRepo('public/assets/member-ui.js');
  assert.match(src, /html\.night \.nnm-trigger/);
  assert.match(src, /body\[data-lw-theme="dark"\] \.nnm-menu/);
  assert.match(src, /href="\/exam"/);
  assert.match(src, /href="\/admin"/);
  assert.match(src, /href="\/coin-admin"/);

  const appended = [];
  let slotHtml = '';
  const slot = {
    get innerHTML() { return slotHtml; },
    set innerHTML(v) { slotHtml = String(v); },
    querySelector() { return null; },
    contains() { return false; },
  };
  let noticeHtml = '';
  const noticeEl = {
    hidden: true,
    className: 'site-notice-bar',
    get innerHTML() { return noticeHtml; },
    set innerHTML(v) { noticeHtml = String(v); },
    getAttribute(k) { return k === 'data-auto-notice' ? '1' : null; },
    querySelector() { return null; },
  };
  const win = {
    addEventListener() {},
    dispatchEvent() {},
    CustomEvent: class { constructor(type, opts) { this.type = type; this.detail = opts?.detail; } },
    fetch: async (url) => ({
      ok: true,
      status: 200,
      json: async () => url.includes('/api/cosmos/site-notice') ? {
        notice: {
          enabled: true,
          tag: '功能上新',
          text: '全站公告测试文案',
          link: '/live-wall',
          link_text: '体验同屏直播',
          tone: 'info',
          updated_at: 1770000000000,
        },
      } : url.includes('/api/member/me') ? {
        logged_in: true,
        is_admin: true,
        is_super_admin: true,
        member: {
          id: 42,
          username: 'fan42',
          display_name: '牛牛水友',
          huya_uid: '998877',
          resident_no: 'NN-000042',
          home_star_slug: 'liaoliao',
          cosmetics: [],
        },
      } : {},
    }),
  };
  const doc = {
    head: { appendChild(el) { appended.push(el); } },
    body: { appendChild(el) { appended.push(el); } },
    getElementById(id) { return id === 'siteNoticeBar' ? noticeEl : null; },
    querySelector(sel) { return sel === '#memberNavSlot' ? slot : null; },
    createElement(tag) { return { tagName: tag.toUpperCase(), textContent: '', id: '', className: '', setAttribute() {}, addEventListener() {} }; },
    addEventListener() {},
  };
  const sandbox = { window: win, document: doc, fetch: win.fetch, CustomEvent: win.CustomEvent, console, Date, setTimeout, clearTimeout };
  vm.runInNewContext(src, sandbox, { filename: 'member-ui.js' });
  await win.NNMemberUI.init({ mount: '#memberNavSlot' });
  await new Promise((r) => setTimeout(r, 10));

  assert.match(slotHtml, /NN-000042/);
  assert.match(slotHtml, /主星 · 了了/);
  assert.match(slotHtml, /href="\/exam"/);
  assert.match(slotHtml, /href="\/admin"/);
  assert.match(slotHtml, /href="\/coin-admin"/);
  assert.equal(noticeEl.hidden, false, 'auto siteNoticeBar should become visible from { notice } payload');
  assert.match(noticeHtml, /全站公告测试文案/);
  assert.match(noticeHtml, /href="\/live-wall"/);

  // Verify same-path self-link suppression when already on /live-wall
  let selfNoticeHtml = '';
  const selfNoticeEl = {
    hidden: true,
    className: 'site-notice-bar',
    get innerHTML() { return selfNoticeHtml; },
    set innerHTML(v) { selfNoticeHtml = String(v); },
    getAttribute(k) { return k === 'data-auto-notice' ? '1' : null; },
    querySelector() { return null; },
  };
  const winSelf = { ...win, NNMemberUI: undefined };
  const docSelf = { ...doc, getElementById(id) { return id === 'siteNoticeBar' ? selfNoticeEl : null; } };
  const sbSelf = {
    window: winSelf,
    document: docSelf,
    location: { pathname: '/live-wall' },
    fetch: win.fetch,
    CustomEvent: win.CustomEvent,
    console,
    Date,
    setTimeout,
    clearTimeout,
  };
  vm.runInNewContext(src, sbSelf, { filename: 'member-ui.js#self' });
  await winSelf.NNMemberUI.init({ mount: '#memberNavSlot' });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(selfNoticeEl.hidden, false);
  assert.doesNotMatch(selfNoticeHtml, /href="\/live-wall"/, 'same-path notice CTA should be suppressed on /live-wall');
});

test('user-maintained main-site UI uses inline SVG icons with zero emoji or symbol icon glyphs', () => {
  const emojiOrIconRe = /[\u{1F300}-\u{1FAFF}\u{FE0F}⏸▶🔒🥚🐮🥇🥈🥉🧭🎬🖼️😆📌📖♥✓✕☰★☆✦⌃▼◉▸■□]/gu;
  const targets = [];
  for (const dir of ['public', 'public/assets']) {
    for (const f of fs.readdirSync(path.join(ROOT, dir))) {
      if (!/\.(html|js|css)$/i.test(f)) continue;
      if (f === 'xiaowei-frame.html' || f === 'mpegts.min.js') continue;
      targets.push(path.join(dir, f));
    }
  }
  const violations = [];
  for (const rel of targets) {
    const src = readRepo(rel);
    const hits = src.match(emojiOrIconRe);
    if (hits && hits.length) violations.push(`${rel}: ${[...new Set(hits)].join(' ')}`);
  }
  assert.deepEqual(violations, [], `Main-site UI must not use emoji/symbol icons:\n${violations.join('\n')}`);

  const cosmosSrc = readRepo('cosmos.mjs');
  const catalogMatch = cosmosSrc.match(/export const COSMETIC_CATALOG = Object\.freeze\(\[[\s\S]*?\]\.map/);
  assert.ok(catalogMatch, 'COSMETIC_CATALOG should exist in cosmos.mjs');
  assert.doesNotMatch(catalogMatch[0], /[\u{1F300}-\u{1FAFF}\u{FE0F}]/u, 'COSMETIC_CATALOG icons must not contain emoji codepoints');

  const cosmosHtml = readRepo('public/cosmos.html');
  assert.match(cosmosHtml, /<span id="motionIcon"[^>]*><svg\b/, 'homepage motion toggle must render an inline SVG icon');
});
