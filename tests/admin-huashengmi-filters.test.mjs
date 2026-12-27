import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createCosmosService } from '../cosmos.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

test('admin.js routes huashengmi stickers to #/stickers and tags internal prefix submissions', () => {
  const src = fs.readFileSync(path.join(ROOT, 'public/assets/admin.js'), 'utf8');
  assert.match(src, /it\.star_slug === 'huashengmi' \? '#\/stickers'/);
  assert.match(src, /it\.star_slug === 'liyuxuan' \? '#\/gallery\?tab=stickers'/);
  assert.match(src, /意见反馈 · 需置顶/);
  assert.match(src, /档案手账 · 需置顶/);
  assert.match(src, /留声机亲唱 · 需设精选/);
  assert.match(src, /语音盒 · 需设精选/);
});

test('cosmos.mjs excludes huashengmi internal-prefix notes and clips from global home and clips feeds only', async (t) => {
  const dataDir = mkdtempSync(path.join(tmpdir(), 'nncm-issue55-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  const executedSql = [];
  const db = {
    qAll: async (sql) => {
      executedSql.push(String(sql));
      return [];
    },
    qGet: async (sql) => {
      executedSql.push(String(sql));
      if (String(sql).includes('FROM star_profiles WHERE slug')) {
        return { slug: 'huashengmi', room_id: '100', name: '花生米', tags: '[]', notices: '[]', milestones: '[]', persona: '{}' };
      }
      return { c: 0 };
    },
    qRun: async () => ({}),
  };
  const svc = await createCosmosService({
    db,
    dataDir,
    log() {},
    checkRateLimit: () => true,
    getClientIp: () => '127.0.0.1',
    async getLiveOverviewToday() {
      return { generated_at: Date.now(), validUntil: Date.now() + 60000, rooms: [], totals: { chats: 0 } };
    },
  });
  t.after(() => svc.close());

  async function get(pathname) {
    const url = new URL(`http://localhost${pathname}`);
    let status = 0;
    await svc.handleRequest({ method: 'GET', headers: {} }, {}, url, url.pathname, (_, code) => {
      status = code;
    });
    assert.equal(status, 200);
  }

  await get('/api/cosmos/home');
  const homeClipsSql = executedSql.find((s) => s.includes('FROM clips WHERE status = \'approved\'') && s.includes('LIMIT 360'));
  const homeNotesSql = executedSql.find((s) => s.includes('FROM wall_notes WHERE status = \'approved\'') && s.includes('LIMIT 12'));
  assert.ok(homeClipsSql, 'home clips query should execute');
  assert.ok(homeNotesSql, 'home notes query should execute');
  assert.match(homeClipsSql, /star_slug = 'huashengmi'/);
  assert.match(homeClipsSql, /\[亲唱\]%/);
  assert.match(homeClipsSql, /\[语音\]%/);
  assert.match(homeNotesSql, /\[意见反馈\]%/);
  assert.match(homeNotesSql, /\[档案手账\]%/);
  assert.match(homeNotesSql, /\[档案手账投稿\]%/);

  executedSql.length = 0;
  await get('/api/cosmos/clips?page=1');
  const globalClipsSql = executedSql.find((s) => s.includes('FROM clips WHERE') && s.includes('LIMIT ? OFFSET ?'));
  assert.ok(globalClipsSql, 'global clips query should execute');
  assert.match(globalClipsSql, /\[亲唱\]%/);
  assert.match(globalClipsSql, /\[语音\]%/);

  executedSql.length = 0;
  await get('/api/cosmos/star/huashengmi');
  const starClipsSql = executedSql.find((s) => s.includes('FROM clips WHERE star_slug = ?'));
  const starNotesSql = executedSql.find((s) => s.includes('FROM wall_notes WHERE star_slug = ?'));
  assert.ok(starClipsSql && !starClipsSql.includes('[亲唱]%'), 'single-star clips query must retain internal prefixes');
  assert.ok(starNotesSql && !starNotesSql.includes('[意见反馈]%'), 'single-star notes query must retain internal prefixes');
});
