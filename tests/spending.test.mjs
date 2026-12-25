import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import {
  aggregateConsumerDetail,
  attributeGifts,
  buildConsumersBase,
  calculateGuardBilling,
  computeRoomOutputMap,
  loadLotteryCatalog,
  sliceConsumersBase,
} from '../spending.mjs';
import { R } from '../jce.mjs';
import * as runtime from '../runtime.mjs';
import { isVerificationChat } from '../rollup.mjs';

const BASE_TS = 1798214625000;

test('magnet-drawn guards (初爱/超级/至尊) are attributed as citie prizes rather than direct spend', () => {
  const rows = [
    { id: 1, ts: BASE_TS, room_id: '25294100', uid: 'u1', item_id: 21299, item_name: '守护磁铁', count: 10, amount_fen: 1000, pay_id: '202612260003451101' },
    { id: 2, ts: BASE_TS + 209, room_id: '25294100', uid: 'u1', item_id: -1020002, item_name: '超级守护', count: 1, amount_fen: 131400, pay_id: 'guard:u1:1800806625:2:30' },
    { id: 3, ts: BASE_TS + 20000, room_id: '25294100', uid: 'u1', item_id: 21299, item_name: '守护磁铁', count: 10, amount_fen: 1000, pay_id: '202612260004051102' },
    { id: 4, ts: BASE_TS + 20200, room_id: '25294100', uid: 'u1', item_id: 20715, item_name: '许愿瓶', count: 10, amount_fen: 100, pay_id: '202612260004050002' },
    { id: 5, ts: BASE_TS + 40000, room_id: '25294100', uid: 'u1', item_id: 21299, item_name: '守护磁铁', count: 1, amount_fen: 100, pay_id: '202612260004251103' },
    { id: 6, ts: BASE_TS + 40350, room_id: '25294100', uid: 'u1', item_id: -1020001, item_name: '初爱守护', count: 1, amount_fen: 30000, pay_id: 'guard:u1:1800806665:1:30' },
    { id: 7, ts: BASE_TS + 60000, room_id: '25294100', uid: 'u1', item_id: 21299, item_name: '守护磁铁', count: 1, amount_fen: 100, pay_id: '202612260004451104' },
    { id: 8, ts: BASE_TS + 60450, room_id: '25294100', uid: 'u1', item_id: -1020003, item_name: '至尊守护', count: 1, amount_fen: 999900, pay_id: 'guard:u1:1800806685:3:30' },
  ];

  const attributed = attributeGifts(rows);
  assert.equal(attributed[0].kind, 'ticket');
  assert.equal(attributed[0].activityId, 'citie');
  assert.equal(attributed[1].kind, 'prize');
  assert.equal(attributed[1].activityId, 'citie');
  assert.equal(attributed[1].spendFen, 0);
  assert.equal(attributed[1].outputFen, 131400);

  assert.equal(attributed[3].kind, 'prize');
  assert.equal(attributed[3].activityId, 'citie');
  assert.equal(attributed[5].kind, 'prize');
  assert.equal(attributed[5].activityId, 'citie');
  assert.equal(attributed[5].spendFen, 0);
  assert.equal(attributed[5].outputFen, 30000);

  assert.equal(attributed[7].kind, 'prize');
  assert.equal(attributed[7].activityId, 'citie');
  assert.equal(attributed[7].spendFen, 0);
  assert.equal(attributed[7].outputFen, 999900);

  const detail = aggregateConsumerDetail(rows);
  assert.equal(detail.summary.spend, 22);
  assert.equal(detail.summary.ticket_spend, 22);
  assert.equal(detail.summary.output, 11614);
  assert.equal(detail.summary.prize_output, 11614);
  assert.equal(detail.summary.pnl, 11592);

  const room = detail.rooms[0];
  assert.deepEqual(room.spend_items.map((x) => x.item_name), ['守护磁铁']);
  assert.ok(room.output_items.some((x) => x.item_id === -1020002 && x.kind === 'prize'));

  const citieRoi = detail.ticket_roi.find((x) => x.id === 'citie');
  assert.ok(citieRoi);
  assert.equal(citieRoi.spend, 22);
  assert.equal(citieRoi.output, 11614);
  assert.equal(citieRoi.pnl, 11592);

  const recentGuard = detail.recent.find((x) => x.id === 2);
  assert.equal(recentGuard.kind, 'prize');
  assert.equal(recentGuard.activity_name, '守护磁铁（抽铁）');

  const outMap = computeRoomOutputMap(rows);
  assert.equal(outMap.get('25294100').outputFen, 1161400);
  assert.equal(outMap.get('25294100').spendFen, 2200);
});

test('slight out-of-order guard notice (<=1s before magnet ticket) still pairs with citie', () => {
  const rows = [
    { id: 1, ts: BASE_TS, room_id: '25294100', uid: 'u1', item_id: -1020002, item_name: '超级守护', count: 1, amount_fen: 131400, pay_id: 'guard:u1:1800806625:2:30' },
    { id: 2, ts: BASE_TS + 300, room_id: '25294100', uid: 'u1', item_id: 21299, item_name: '守护磁铁', count: 10, amount_fen: 1000, pay_id: '202612260003451101' },
  ];

  const attributed = attributeGifts(rows);
  assert.equal(attributed[0].kind, 'prize');
  assert.equal(attributed[0].activityId, 'citie');
  assert.equal(attributed[0].spendFen, 0);
  assert.equal(attributed[0].outputFen, 131400);
});

test('direct guard purchase remains direct when no citie ticket precedes it', () => {
  const rows = [
    // 1. Standalone direct guard
    { id: 1, ts: BASE_TS, room_id: '25294100', uid: 'u1', item_id: -1020002, item_name: '超级守护', count: 1, amount_fen: 131400, pay_id: 'guard:u1:1:2:30' },
    // 2. Direct guard right after an unrelated lottery (灵蛋)
    { id: 2, ts: BASE_TS + 60000, room_id: '25294100', uid: 'u1', item_id: 23865, item_name: '灵蛋', count: 1, amount_fen: 88000, pay_id: '202612260004451105' },
    { id: 3, ts: BASE_TS + 60300, room_id: '25294100', uid: 'u1', item_id: -1020001, item_name: '初爱守护', count: 1, amount_fen: 30000, pay_id: 'guard:u1:2:1:30' },
    // 3. Direct guard followed 2.5s later by a magnet ticket (exceeds 1s out-of-order tolerance)
    { id: 4, ts: BASE_TS + 120000, room_id: '25294100', uid: 'u1', item_id: -1020001, item_name: '初爱守护', count: 1, amount_fen: 30000, pay_id: 'guard:u1:3:1:30' },
    { id: 5, ts: BASE_TS + 122500, room_id: '25294100', uid: 'u1', item_id: 21299, item_name: '守护磁铁', count: 1, amount_fen: 100, pay_id: '202612260005451106' },
    // 4. Another user's magnet in the same room or same user's magnet in another room
    { id: 6, ts: BASE_TS + 180000, room_id: '25294100', uid: 'u2', item_id: 21299, item_name: '守护磁铁', count: 10, amount_fen: 1000, pay_id: '202612260006451107' },
    { id: 7, ts: BASE_TS + 180050, room_id: '31460383', uid: 'u1', item_id: 21299, item_name: '守护磁铁', count: 10, amount_fen: 1000, pay_id: '202612260006451108' },
    { id: 8, ts: BASE_TS + 180200, room_id: '25294100', uid: 'u1', item_id: -1020002, item_name: '超级守护', count: 1, amount_fen: 131400, pay_id: 'guard:u1:4:2:30' },
  ];

  const attributed = attributeGifts(rows);
  for (const idx of [0, 2, 3, 7]) {
    assert.equal(attributed[idx].kind, 'direct', `row index ${idx} should stay direct`);
    assert.equal(attributed[idx].activityId, null);
    assert.equal(attributed[idx].spendFen, attributed[idx].outputFen);
  }
});

test('tangguo (21091) pairs server-dispatched whitelisted 荧光棒 (20206, code 00) as prize while manual 荧光棒 stays direct', () => {
  const rows = [
    // Ticket: 糖果空投
    { id: 1, ts: BASE_TS, room_id: '25294100', uid: 'u1', item_id: 21091, item_name: '糖果空投', count: 1, amount_fen: 1000, pay_id: '202612260003451101' },
    // Server-dispatched 荧光棒 (pay_id[14..16] === '00') right after ticket -> prize
    { id: 2, ts: BASE_TS + 250, room_id: '25294100', uid: 'u1', item_id: 20206, item_name: '荧光棒', count: 5, amount_fen: 500, pay_id: '202612260003450002' },
    // Manual 荧光棒 (pay_id[14..16] === '11', non-'00') right after ticket -> stays direct
    { id: 3, ts: BASE_TS + 400, room_id: '25294100', uid: 'u1', item_id: 20206, item_name: '荧光棒', count: 2, amount_fen: 200, pay_id: '202612260003451103' },
    // Synthetic negative item_id (unrelated noble) even with '00' in pay_id -> stays direct (untouched by unknown fallback)
    { id: 4, ts: BASE_TS + 500, room_id: '25294100', uid: 'u1', item_id: -100101, item_name: '开通剑士', count: 1, amount_fen: 5000, pay_id: '202612260003450004' },
    // Server-dispatched 荧光棒 arriving >1s BEFORE a later ticket -> does not pair backwards beyond 1s
    { id: 5, ts: BASE_TS + 30000, room_id: '25294100', uid: 'u1', item_id: 20206, item_name: '荧光棒', count: 1, amount_fen: 100, pay_id: '202612260004150005' },
    { id: 6, ts: BASE_TS + 32000, room_id: '25294100', uid: 'u1', item_id: 21091, item_name: '糖果空投', count: 1, amount_fen: 1000, pay_id: '202612260004171106' },
  ];

  const attributed = attributeGifts(rows);
  assert.equal(attributed[0].kind, 'ticket');
  assert.equal(attributed[0].activityId, 'tangguo');

  assert.equal(attributed[1].kind, 'prize');
  assert.equal(attributed[1].activityId, 'tangguo');
  assert.equal(attributed[1].spendFen, 0);
  assert.equal(attributed[1].outputFen, 500);

  assert.equal(attributed[2].kind, 'direct');
  assert.equal(attributed[2].activityId, null);
  assert.equal(attributed[2].spendFen, 200);
  assert.equal(attributed[2].outputFen, 200);

  assert.equal(attributed[3].kind, 'direct');
  assert.equal(attributed[3].activityId, null);
  assert.equal(attributed[3].spendFen, 5000);
  assert.equal(attributed[3].outputFen, 5000);

  assert.equal(attributed[4].kind, 'direct');
  assert.equal(attributed[4].activityId, null);
});

test('aggregateConsumerDetail separates direct and prize occurrences of the same item by kind', () => {
  const rows = [
    { id: 1, ts: BASE_TS, room_id: '25294100', uid: 'u1', item_id: 21091, item_name: '糖果空投', count: 1, amount_fen: 1000, pay_id: '202612260003451101' },
    { id: 2, ts: BASE_TS + 250, room_id: '25294100', uid: 'u1', item_id: 20206, item_name: '荧光棒', count: 5, amount_fen: 500, pay_id: '202612260003450002' },
    { id: 3, ts: BASE_TS + 400, room_id: '25294100', uid: 'u1', item_id: 20206, item_name: '荧光棒', count: 2, amount_fen: 200, pay_id: '202612260003451103' },
  ];

  const detail = aggregateConsumerDetail(rows);
  const room = detail.rooms[0];
  const outputGlowsticks = room.output_items.filter((x) => x.item_id === 20206);
  assert.equal(outputGlowsticks.length, 2, 'direct and prize occurrences of 荧光棒 must not merge');
  const prizeEntry = outputGlowsticks.find((x) => x.kind === 'prize');
  const directEntry = outputGlowsticks.find((x) => x.kind === 'direct');
  assert.ok(prizeEntry);
  assert.equal(prizeEntry.count, 5);
  assert.equal(prizeEntry.amount, 5);
  assert.ok(directEntry);
  assert.equal(directEntry.count, 2);
  assert.equal(directEntry.amount, 2);

  const spendGlowsticks = room.spend_items.filter((x) => x.item_id === 20206);
  assert.equal(spendGlowsticks.length, 1);
  assert.equal(spendGlowsticks[0].kind, 'direct');
  assert.equal(spendGlowsticks[0].count, 2);
  assert.equal(spendGlowsticks[0].amount, 2);
});

test('cataloged 时间印记 (22981) and 圣诞铃铛 (23591) are recognized as tickets even without prizes in consumer detail', () => {
  const rows = [
    { id: 1, ts: BASE_TS, room_id: '25294100', uid: 'u1', item_id: 22981, item_name: '时间印记', count: 2, amount_fen: 2000, pay_id: '202612260003451101' },
    { id: 2, ts: BASE_TS + 10000, room_id: '25294100', uid: 'u1', item_id: 23591, item_name: '圣诞铃铛', count: 3, amount_fen: 3000, pay_id: '202612260003551102' },
  ];

  const attributed = attributeGifts(rows);
  assert.equal(attributed[0].kind, 'ticket');
  assert.equal(attributed[0].activityId, 'shijianyinji');
  assert.equal(attributed[0].spendFen, 2000);
  assert.equal(attributed[0].outputFen, 0);

  assert.equal(attributed[1].kind, 'ticket');
  assert.equal(attributed[1].activityId, 'shengdan');
  assert.equal(attributed[1].spendFen, 3000);
  assert.equal(attributed[1].outputFen, 0);

  const detail = aggregateConsumerDetail(rows);
  assert.equal(detail.summary.spend, 50);
  assert.equal(detail.summary.ticket_spend, 50);
  assert.equal(detail.summary.output, 0);
  assert.equal(detail.summary.prize_output, 0);
  assert.equal(detail.summary.pnl, -50);

  const sj = detail.ticket_roi.find((x) => x.id === 'shijianyinji');
  const sd = detail.ticket_roi.find((x) => x.id === 'shengdan');
  assert.ok(sj);
  assert.equal(sj.name, '时间印记');
  assert.equal(sj.spend, 20);
  assert.equal(sj.output, 0);
  assert.equal(sj.roi_pct, 0);

  assert.ok(sd);
  assert.equal(sd.name, '圣诞铃铛');
  assert.equal(sd.spend, 30);
  assert.equal(sd.output, 0);
  assert.equal(sd.roi_pct, 0);
});

test('guest sliceConsumersBase aligns luckiest/unluckiest with ¥50 ROI tier (including hidden #1 fallback) while revenue view picks by _pnlFen', () => {
  const rows = [
    // u_whale (tier 2, ticket ¥1000, prize ¥1100 -> ROI 110%, pnl +¥100 — highest _pnlFen)
    { id: 1, ts: BASE_TS, room_id: '25294100', uid: 'u_whale', nick: '鲸鱼', item_id: 21091, item_name: '糖果空投', count: 100, amount_fen: 100000, pay_id: '202612260001001101' },
    { id: 2, ts: BASE_TS + 200, room_id: '25294100', uid: 'u_whale', nick: '鲸鱼', item_id: 20715, item_name: '许愿瓶', count: 1, amount_fen: 110000, pay_id: '202612260001000002' },

    // u_tier2_top (tier 2, ticket ¥100, prize ¥132 -> ROI 132%, pnl +¥32 — highest tier-2 ROI, matches roi_desc #1)
    { id: 3, ts: BASE_TS + 10000, room_id: '25294100', uid: 'u_tier2_top', nick: '高回报', item_id: 21091, item_name: '糖果空投', count: 10, amount_fen: 10000, pay_id: '202612260001101103' },
    { id: 4, ts: BASE_TS + 10200, room_id: '25294100', uid: 'u_tier2_top', nick: '高回报', item_id: 20715, item_name: '许愿瓶', count: 1, amount_fen: 13200, pay_id: '202612260001100004' },

    // u_tiny_lucky (tier 1, ticket ¥10 < ¥50, prize ¥50 -> ROI 500%, pnl +¥40 — higher ROI than u_tier2_top but below ¥50 threshold)
    { id: 5, ts: BASE_TS + 20000, room_id: '25294100', uid: 'u_tiny_lucky', nick: '小额欧皇', item_id: 21091, item_name: '糖果空投', count: 1, amount_fen: 1000, pay_id: '202612260001201105' },
    { id: 6, ts: BASE_TS + 20200, room_id: '25294100', uid: 'u_tiny_lucky', nick: '小额欧皇', item_id: 20715, item_name: '许愿瓶', count: 1, amount_fen: 5000, pay_id: '202612260001200006' },

    // u_tier2_loss (tier 2, ticket ¥100, prize ¥72.2 -> ROI 72.2%, pnl -¥27.8)
    { id: 7, ts: BASE_TS + 30000, room_id: '25294100', uid: 'u_tier2_loss', nick: '非酋二阶', item_id: 21091, item_name: '糖果空投', count: 10, amount_fen: 10000, pay_id: '202612260001301107' },
    { id: 8, ts: BASE_TS + 30200, room_id: '25294100', uid: 'u_tier2_loss', nick: '非酋二阶', item_id: 20715, item_name: '许愿瓶', count: 1, amount_fen: 7220, pay_id: '202612260001300008' },

    // u_big_loss (tier 2, ticket ¥500, prize ¥400 -> ROI 80%, pnl -¥100 — worst _pnlFen, but higher ROI than u_tier2_loss)
    { id: 9, ts: BASE_TS + 40000, room_id: '25294100', uid: 'u_big_loss', nick: '大额亏损', item_id: 21091, item_name: '糖果空投', count: 50, amount_fen: 50000, pay_id: '202612260001401109' },
    { id: 10, ts: BASE_TS + 40200, room_id: '25294100', uid: 'u_big_loss', nick: '大额亏损', item_id: 20715, item_name: '许愿瓶', count: 1, amount_fen: 40000, pay_id: '202612260001400010' },

    // u_tiny_loss (tier 1, ticket ¥10 < ¥50, prize ¥1 -> ROI 10%, pnl -¥9 — lower ROI but below ¥50 threshold)
    { id: 11, ts: BASE_TS + 50000, room_id: '25294100', uid: 'u_tiny_loss', nick: '小额非酋', item_id: 21091, item_name: '糖果空投', count: 1, amount_fen: 1000, pay_id: '202612260001501111' },
    { id: 12, ts: BASE_TS + 50200, room_id: '25294100', uid: 'u_tiny_loss', nick: '小额非酋', item_id: 20715, item_name: '许愿瓶', count: 1, amount_fen: 100, pay_id: '202612260001500012' },
  ];

  const privacy = new Map([
    ['u_whale', { leaderboard_visibility: 'public', profile_public: 1 }],
    ['u_tier2_top', { leaderboard_visibility: 'public', profile_public: 1 }],
    ['u_tiny_lucky', { leaderboard_visibility: 'public', profile_public: 1 }],
    ['u_tier2_loss', { leaderboard_visibility: 'public', profile_public: 1 }],
    ['u_big_loss', { leaderboard_visibility: 'public', profile_public: 1 }],
    ['u_tiny_loss', { leaderboard_visibility: 'public', profile_public: 1 }],
  ]);

  const base = buildConsumersBase(rows);
  assert.equal(base._luckiestRoiRaw.uid, 'u_tier2_top');
  assert.equal(base._unluckiestRoiRaw.uid, 'u_tier2_loss');
  assert.equal('_ticketFen' in base.summary.luckiest, false);
  assert.equal('_prizeFen' in base.summary.luckiest, false);

  // Guest mode (effectiveCanSeeRevenue = false)
  const guest = sliceConsumersBase(base, {
    canSeeRevenue: false,
    sort: 'roi_desc',
    memberPrivacyMap: privacy,
  });
  assert.equal(guest.items[0].uid, 'u_tier2_top');
  assert.equal(guest.items[0].roi_pct, 132);
  assert.equal(guest.summary.luckiest.uid, guest.items[0].uid);
  assert.equal(guest.summary.luckiest.roi_pct, 132);
  assert.equal(guest.summary.unluckiest.uid, 'u_tier2_loss');
  assert.equal(guest.summary.unluckiest.roi_pct, 72.2);

  // Guest mode when #1 luckiest/unluckiest ROI users are hidden: falls back to next tier-2 user
  const hiddenTop = new Set(['u_tier2_top', 'u_tier2_loss']);
  const guestHidden = sliceConsumersBase(base, {
    canSeeRevenue: false,
    sort: 'roi_desc',
    memberPrivacyMap: privacy,
    hiddenUids: hiddenTop,
  });
  assert.equal(guestHidden.summary.luckiest.uid, 'u_whale');
  assert.equal(guestHidden.summary.luckiest.roi_pct, 110);
  assert.equal(guestHidden.summary.unluckiest.uid, 'u_big_loss');
  assert.equal(guestHidden.summary.unluckiest.roi_pct, 80);

  // Parity against legacy-shaped base without precomputed sortedBy / _luckiestRoiRaw
  const legacyBase = { list: base.list, summary: base.summary, catalog_activities: base.catalog_activities };
  assert.deepEqual(
    guestHidden,
    sliceConsumersBase(legacyBase, { canSeeRevenue: false, sort: 'roi_desc', memberPrivacyMap: privacy, hiddenUids: hiddenTop })
  );

  // Revenue mode (effectiveCanSeeRevenue = true) still picks by real _pnlFen max/min
  const rev = sliceConsumersBase(base, {
    canSeeRevenue: true,
    sort: 'spend',
    memberPrivacyMap: privacy,
  });
  assert.equal(rev.summary.luckiest.uid, 'u_whale');
  assert.equal(rev.summary.luckiest.pnl, 100);
  assert.equal(rev.summary.unluckiest.uid, 'u_big_loss');
  assert.equal(rev.summary.unluckiest.pnl, -100);
});

test('masked leaderboard_visibility never leaks uid or clickable even when profile_public is 1', () => {
  const rows = [
    { id: 1, ts: BASE_TS, room_id: '25294100', uid: 'u_masked', nick: '测试大佬', item_id: 21091, item_name: '糖果空投', count: 10, amount_fen: 10000, pay_id: '202612260001001101' },
    { id: 2, ts: BASE_TS + 200, room_id: '25294100', uid: 'u_masked', nick: '测试大佬', item_id: 20715, item_name: '许愿瓶', count: 1, amount_fen: 20000, pay_id: '202612260001000002' },
    { id: 3, ts: BASE_TS + 10000, room_id: '25294100', uid: 'u_public', nick: '公开大佬', item_id: 21091, item_name: '糖果空投', count: 10, amount_fen: 10000, pay_id: '202612260001101103' },
    { id: 4, ts: BASE_TS + 10200, room_id: '25294100', uid: 'u_public', nick: '公开大佬', item_id: 20715, item_name: '许愿瓶', count: 1, amount_fen: 5000, pay_id: '202612260001100004' },
  ];

  const privacy = new Map([
    ['u_masked', { leaderboard_visibility: 'masked', profile_public: 1 }],
    ['u_public', { leaderboard_visibility: 'public', profile_public: 1 }],
  ]);

  const base = buildConsumersBase(rows);
  const guest = sliceConsumersBase(base, {
    canSeeRevenue: false,
    memberPrivacyMap: privacy,
  });

  const maskedRow = guest.items.find((x) => x.nick === '测**佬');
  assert.ok(maskedRow);
  assert.equal(maskedRow.uid, null);
  assert.equal(maskedRow.clickable, false);
  assert.equal(maskedRow.verified, true);
  assert.equal(maskedRow.anonymous, false);

  // Single award (luckiest) also hides uid & clickable for masked user
  assert.equal(guest.summary.luckiest.nick, '测**佬');
  assert.equal(guest.summary.luckiest.uid, null);
  assert.equal(guest.summary.luckiest.clickable, false);

  // Public + profile_public: 1 remains clickable with uid
  const publicRow = guest.items.find((x) => x.nick === '公开大佬');
  assert.ok(publicRow);
  assert.equal(publicRow.uid, 'u_public');
  assert.equal(publicRow.clickable, true);
});

test('hiddenUids are excluded from summary overall_roi_pct and revenue totals for non-superadmin viewers', () => {
  const rows = [
    // Visible user: ticket ¥100, prize ¥80 -> ROI 80%, direct ¥20 -> spend ¥120, output ¥100, pnl -¥20
    { id: 1, ts: BASE_TS, room_id: '25294100', uid: 'u_vis', nick: '可见', item_id: 21091, item_name: '糖果空投', count: 10, amount_fen: 10000, pay_id: '202612260001001101' },
    { id: 2, ts: BASE_TS + 200, room_id: '25294100', uid: 'u_vis', nick: '可见', item_id: 20715, item_name: '许愿瓶', count: 1, amount_fen: 8000, pay_id: '202612260001000002' },
    { id: 3, ts: BASE_TS + 10000, room_id: '25294100', uid: 'u_vis', nick: '可见', item_id: 20206, item_name: '荧光棒', count: 20, amount_fen: 2000, pay_id: '202612260001101103' },
    // Hidden user: ticket ¥100, prize ¥500 -> unfiltered overall ROI would be (80+500)/200 = 290%
    { id: 4, ts: BASE_TS + 20000, room_id: '25294100', uid: 'u_hid', nick: '隐藏', item_id: 21091, item_name: '糖果空投', count: 10, amount_fen: 10000, pay_id: '202612260001201104' },
    { id: 5, ts: BASE_TS + 20200, room_id: '25294100', uid: 'u_hid', nick: '隐藏', item_id: 20715, item_name: '许愿瓶', count: 1, amount_fen: 50000, pay_id: '202612260001200005' },
  ];

  const base = buildConsumersBase(rows);
  const hiddenUids = new Set(['u_hid']);

  // Guest view: overall_roi_pct must be 80% (not 290%)
  const guest = sliceConsumersBase(base, { canSeeRevenue: false, hiddenUids });
  assert.equal(guest.summary.spender_count, 1);
  assert.equal(guest.summary.overall_roi_pct, 80);
  assert.equal(guest.summary.total_spend, null);
  assert.equal(guest.summary.luckiest, null);
  assert.equal(guest.summary.unluckiest.roi_pct, 80);

  // Non-superadmin with canSeeRevenue: totals and overall_roi_pct must exclude u_hid
  const rev = sliceConsumersBase(base, { canSeeRevenue: true, isSuperAdmin: false, hiddenUids });
  assert.equal(rev.summary.spender_count, 1);
  assert.equal(rev.summary.total_spend, 120);
  assert.equal(rev.summary.total_output, 100);
  assert.equal(rev.summary.total_pnl, -20);
  assert.equal(rev.summary.ticket_spend, 100);
  assert.equal(rev.summary.prize_output, 80);
  assert.equal(rev.summary.overall_roi_pct, 80);

  // Superadmin keeps hidden users in summary
  const admin = sliceConsumersBase(base, { isSuperAdmin: true, hiddenUids });
  assert.equal(admin.summary.spender_count, 2);
  assert.equal(admin.summary.overall_roi_pct, 290);
  assert.equal(admin.summary.ticket_spend, 200);
  assert.equal(admin.summary.prize_output, 580);
});

test('calculateGuardBilling prorates openDays < 30 and bills whole months for openDays >= 30', () => {
  // 初爱守护 ¥300/月 (30000 分)
  assert.deepEqual(calculateGuardBilling(30000, 7), { count: 1, amountFen: 7000 });
  assert.deepEqual(calculateGuardBilling(30000, 15), { count: 1, amountFen: 15000 });
  assert.deepEqual(calculateGuardBilling(30000, 30), { count: 1, amountFen: 30000 });
  assert.deepEqual(calculateGuardBilling(30000, 90), { count: 3, amountFen: 90000 });

  // 超级守护 ¥1314/月 (131400 分) & 至尊守护 ¥9999/月 (999900 分)
  assert.deepEqual(calculateGuardBilling(131400, 7), { count: 1, amountFen: 30660 });
  assert.deepEqual(calculateGuardBilling(999900, 15), { count: 1, amountFen: 499950 });
});

test('buildConsumersBase and aggregateConsumerDetail honor optional windowFrom/windowTo post-attribution filtering', () => {
  const MIDNIGHT = BASE_TS;
  const rows = [
    // Ticket bought 1.5s before windowFrom (provides attribution context, must NOT be counted in window totals)
    { id: 1, ts: MIDNIGHT - 1500, room_id: '25294100', uid: 'u1', nick: '跨日大哥', item_id: 21299, item_name: '守护磁铁', count: 10, amount_fen: 1000, pay_id: '202612252359581101' },
    // Guard prize arriving 0.3s after windowFrom -> attributed as citie prize (spend=0, output=1314)
    { id: 2, ts: MIDNIGHT + 300, room_id: '25294100', uid: 'u1', nick: '跨日大哥', item_id: -1020002, item_name: '超级守护', count: 1, amount_fen: 131400, pay_id: 'guard:u1:1800806625:2:30' },
    // Event at windowTo (exclusive) -> excluded
    { id: 3, ts: MIDNIGHT + 86400000, room_id: '25294100', uid: 'u1', nick: '跨日大哥', item_id: 20206, item_name: '荧光棒', count: 1, amount_fen: 100, pay_id: '202612270000001103' },
  ];

  const opts = { windowFrom: MIDNIGHT, windowTo: MIDNIGHT + 86400000 };
  const base = buildConsumersBase(rows, opts);
  assert.equal(base.list.length, 1);
  assert.equal(base.summary.total_spend, 0);
  assert.equal(base.summary.total_output, 1314);
  assert.equal(base.summary.ticket_spend, 0);
  assert.equal(base.summary.prize_output, 1314);
  assert.equal(base.list[0].count, 1);

  const detail = aggregateConsumerDetail(rows, opts);
  assert.equal(detail.summary.spend, 0);
  assert.equal(detail.summary.output, 1314);
  assert.equal(detail.summary.ticket_spend, 0);
  assert.equal(detail.summary.prize_output, 1314);
  assert.equal(detail.recent.length, 1);
  assert.equal(detail.recent[0].id, 2);
  assert.equal(detail.recent[0].kind, 'prize');
  assert.equal(detail.recent[0].activity_name, '守护磁铁（抽铁）');
});

test('loadLotteryCatalog throttles fs.statSync within TTL and reloads immediately when path changes', (t) => {
  const dir = fs.mkdtempSync(path.join(tmpdir(), 'nncm-cat-throttle-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const catA = path.join(dir, 'a.json');
  const catB = path.join(dir, 'b.json');
  fs.writeFileSync(catA, JSON.stringify({ activities: [{ id: 'a1', name: 'A1', ticket_ids: [1001] }] }));
  fs.writeFileSync(catB, JSON.stringify({ activities: [{ id: 'b1', name: 'B1', ticket_ids: [2001] }] }));

  let statCalls = 0;
  const origStatSync = fs.statSync;
  fs.statSync = (...args) => {
    if (args[0] === catA || args[0] === catB) statCalls += 1;
    return origStatSync.apply(fs, args);
  };
  t.after(() => { fs.statSync = origStatSync; });

  const cA1 = loadLotteryCatalog(catA);
  const cA2 = loadLotteryCatalog(catA);
  assert.strictEqual(cA1, cA2);
  assert.equal(statCalls, 1);
  assert.equal(cA1.ticketById.get(1001), 'a1');

  const cB = loadLotteryCatalog(catB);
  assert.equal(statCalls, 2);
  assert.equal(cB.ticketById.get(2001), 'b1');
});

// =========================================================================
// Collector tests: guard billing, fans refresh, orphaned/stale live_sessions
// =========================================================================

function jceHeader(tag, type) {
  if (tag < 15) return Buffer.from([(tag << 4) | type]);
  return Buffer.from([(15 << 4) | type, tag]);
}

function jceInt(tag, val) {
  if (val === 0) return jceHeader(tag, 12);
  if (val >= 0 && val <= 127) return Buffer.concat([jceHeader(tag, 0), Buffer.from([val])]);
  if (val >= -32768 && val <= 32767) {
    const b = Buffer.alloc(2);
    b.writeInt16BE(val, 0);
    return Buffer.concat([jceHeader(tag, 1), b]);
  }
  const b = Buffer.alloc(4);
  b.writeInt32BE(val, 0);
  return Buffer.concat([jceHeader(tag, 2), b]);
}

function jceStr(tag, str) {
  const bytes = Buffer.from(str, 'utf8');
  return Buffer.concat([jceHeader(tag, 6), Buffer.from([bytes.length]), bytes]);
}

function jceGuardBody({ pid = 999, level = 1, uid = 7777, nick = '水友', noticeType = 0, openDays = 7, guardType = 1, endTime = 1800000000, guardName = '初爱守护' }) {
  return Buffer.concat([
    jceInt(0, pid),
    jceInt(2, level),
    jceInt(3, uid),
    jceStr(4, nick),
    jceInt(5, noticeType),
    jceInt(6, openDays),
    jceInt(11, guardType),
    jceInt(14, endTime),
    jceStr(16, guardName),
  ]);
}

function loadCollectorSlice({ db, fetchFn, nowFn } = {}) {
  const src = fs.readFileSync(new URL('../collector.mjs', import.meta.url), 'utf8');
  assert.match(src, /import\s*\{\s*calculateGuardBilling\s*\}\s*from\s*'\.\/spending\.mjs';/);
  const helpers = src.slice(src.indexOf('const toStr ='), src.indexOf('for (const roomId of roomIds)'));
  const orphanCode = src.slice(src.indexOf('async function closeOrphanedLiveSessions('), src.indexOf('await closeOrphanedLiveSessions(roomIds);'));
  const batch = src.slice(src.indexOf('let pendingChats'), src.indexOf('const flushTimer'));
  const dedupAndDispatch = src.slice(src.indexOf('function isDuplicate'), src.indexOf('function handleFrame'));
  const pollMetaCode = src.slice(src.indexOf('async function pollMeta'), src.indexOf('async function metaLoop'));

  const logs = [];
  const DateShim = nowFn
    ? class extends Date {
        static now() { return nowFn(); }
      }
    : Date;

  const api = runInNewContext(
    `${helpers}\n${orphanCode}\n${batch}\n${dedupAndDispatch}\n${pollMetaCode}\n({ dispatch, pollMeta, closeOrphanedLiveSessions, getPendingGifts: () => pendingGifts })`,
    {
      ...runtime,
      Date: DateShim,
      Buffer,
      R,
      performance,
      AbortSignal,
      UA: 'test-ua',
      META_INTERVAL_MS: 45 * 1000,
      QUEUE_HARD_LIMIT: 20000,
      FLUSH_MAX_BATCH: 500,
      calculateGuardBilling,
      isVerificationChat,
      running: true,
      log: (m) => logs.push(m),
      fetch: fetchFn || (async () => { throw new Error('fetch not mocked'); }),
      setInterval: () => ({ unref() {} }),
      setTimeout: (fn) => { queueMicrotask(fn); },
      db: db || {
        qGet: async () => undefined,
        qRun: async () => ({ rows: [], rowCount: 0 }),
        qAll: async () => [],
      },
    }
  );
  return { ...api, logs };
}

test('collector.mjs uri 1020001 uses calculateGuardBilling for 7-day prorated and multi-month guards', () => {
  const c = loadCollectorSlice();
  const state = {
    room: '10188',
    uid: 999,
    seen: new Set(),
    recentKeys: new Map(),
    lastSampleTs: 0,
    lastExp: null,
    lastStatus: null,
    online: 0,
    statChats: 0,
    statGifts: 0,
    statGuards: 0,
    statNobles: 0,
    activeSockets: new Set(),
  };

  c.dispatch(state, 1020001, jceGuardBody({ uid: 1001, openDays: 7, guardType: 1, guardName: '初爱守护', endTime: 1800000001 }), 'g-7d');
  c.dispatch(state, 1020001, jceGuardBody({ uid: 1002, openDays: 90, guardType: 2, guardName: '超级守护', endTime: 1800000002 }), 'g-90d');

  const gifts = c.getPendingGifts();
  assert.equal(gifts.length, 2);
  assert.equal(gifts[0].count, 1);
  assert.equal(gifts[0].amountFen, 7000);
  assert.equal(gifts[1].count, 3);
  assert.equal(gifts[1].amountFen, 394200);
});

test('collector.mjs pollMeta refreshes room fans from activityCount and closes stale live_sessions at last_live_ts', async () => {
  let now = 1_750_000_000_000;
  let openSession = { id: 42 };
  let dbLastLiveTs = now - 300_000; // 5 minutes ago (> 2 * 45s)
  let liveStatus = 'ON';
  let activityCount = 482315;
  const runs = [];

  const db = {
    async qGet(sql) {
      if (sql.includes('FROM live_sessions')) return openSession;
      if (sql.includes('SELECT last_live_ts FROM rooms')) return { last_live_ts: dbLastLiveTs };
      return undefined;
    },
    async qRun(sql, ...params) {
      runs.push({ sql, params });
      return { rows: [], rowCount: 1 };
    },
  };
  const fetchFn = async () => ({
    ok: true,
    async json() {
      return {
        data: {
          liveStatus,
          profileInfo: {
            uid: 1018800,
            nick: 'DANK1NG',
            avatar180: 'http://img.huya.com/danking.jpg',
            activityCount,
          },
        },
      };
    },
  });

  const c = loadCollectorSlice({ db, fetchFn, nowFn: () => now });
  const state = { room: '10188', uid: null, lastStatus: null, lastLiveTs: 0 };

  // 1. Live ON poll: updates fans from activityCount and records state.lastLiveTs
  await c.pollMeta(state);
  assert.equal(state.lastLiveTs, now);
  const onUpdate = runs.find((r) => /^\s*UPDATE rooms\b/i.test(r.sql));
  assert.ok(onUpdate);
  assert.match(onUpdate.sql, /fans\s*=\s*CASE WHEN \? > 0 THEN \? ELSE fans END/);
  assert.equal(onUpdate.params[3], 482315);
  assert.equal(onUpdate.params[4], 482315);

  // 2. Normal stream end (within 2 * META_INTERVAL_MS = 90s): closes with `now`
  runs.length = 0;
  liveStatus = 'OFF';
  activityCount = 0;
  now += 45_000;
  await c.pollMeta(state);
  const normalClose = runs.find((r) => r.sql.includes('UPDATE live_sessions'));
  assert.ok(normalClose);
  assert.equal(normalClose.params[0], now);
  const offUpdate = runs.find((r) => /^\s*UPDATE rooms\b/i.test(r.sql));
  assert.equal(offUpdate.params[3], 0);
  assert.equal(offUpdate.params[4], 0);

  // 3. Stale session after collector outage (> 2 * META_INTERVAL_MS): closes with GREATEST(start_ts, lastLiveTs)
  runs.length = 0;
  const staleState = { room: '10188', uid: 1018800, lastStatus: 'ON', lastLiveTs: 0 };
  dbLastLiveTs = now - 600_000; // 10 min ago
  await c.pollMeta(staleState);
  const staleClose = runs.find((r) => r.sql.includes('UPDATE live_sessions'));
  assert.ok(staleClose);
  assert.match(staleClose.sql, /end_ts\s*=\s*GREATEST\(start_ts,\s*\?\)/);
  assert.equal(staleClose.params[0], dbLastLiveTs);
  assert.equal(staleClose.params[1], '10188');
});

test('collector.mjs startup closeOrphanedLiveSessions closes inactive rooms using COALESCE(NULLIF(r.last_live_ts, 0), live_sessions.start_ts)', async () => {
  const runs = [];
  const db = {
    async qRun(sql, ...params) {
      runs.push({ sql, params });
      return { rows: [], rowCount: 2 };
    },
  };
  const c = loadCollectorSlice({ db });
  const closed = await c.closeOrphanedLiveSessions(['10188', '485503']);
  assert.equal(closed, 2);
  assert.equal(runs.length, 1);
  assert.match(runs[0].sql, /UPDATE live_sessions/);
  assert.match(runs[0].sql, /COALESCE\(/);
  assert.match(runs[0].sql, /NULLIF\(r\.last_live_ts,\s*0\)/);
  assert.match(runs[0].sql, /live_sessions\.start_ts/);
  assert.match(runs[0].sql, /NOT \(live_sessions\.room_id = ANY\(\?::text\[\]\)\)/);
  assert.deepEqual(runs[0].params, [['10188', '485503']]);
});
