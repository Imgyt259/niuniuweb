#!/usr/bin/env node
// Phase 2 PostgreSQL 在线零停机迁移与增量汇总回填工具
// 用法：
//   DATABASE_URL=postgres://... node migrate-phase2.mjs \
//     [--drop-redundant-chat-indexes] [--shrink-chats-trgm | --drop-chats-trgm] \
//     [--backfill-days=30] [--yield-ms=200] [--dry-run]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDbPool } from './db.mjs';
import {
  DAY_MS,
  dayBoundsMs,
  formatYmd,
  getWatermark,
  refreshSlidingWindowSnapshots,
  rollupDay,
  rollupDayMinuteStats,
  rollupDayUsers,
  setWatermark,
} from './rollup.mjs';

export const MIGRATE_ADVISORY_LOCK_KEY = 'nncm_phase2_migrate';
export const DEFAULT_LOCK_TIMEOUT = '3s';
export const DEFAULT_BACKFILL_DAYS = 30;
export const DEFAULT_YIELD_MS = 200;

export const PHASE2_TABLE_SQL = [
  `CREATE TABLE IF NOT EXISTS room_minute_stats (
    room_id TEXT NOT NULL,
    bucket_ts BIGINT NOT NULL,
    chats INTEGER NOT NULL DEFAULT 0,
    gifts INTEGER NOT NULL DEFAULT 0,
    revenue_fen BIGINT NOT NULL DEFAULT 0,
    spend_fen BIGINT NOT NULL DEFAULT 0,
    exp_delta_fen BIGINT NOT NULL DEFAULT 0,
    peak_online INTEGER NOT NULL DEFAULT 0,
    live_seconds SMALLINT NOT NULL DEFAULT 0,
    PRIMARY KEY (room_id, bucket_ts)
  )`,
  `CREATE TABLE IF NOT EXISTS daily_room_user_stats (
    day TEXT NOT NULL,
    room_id TEXT NOT NULL,
    uid TEXT NOT NULL,
    chats INTEGER NOT NULL DEFAULT 0,
    gifts INTEGER NOT NULL DEFAULT 0,
    spend_fen BIGINT NOT NULL DEFAULT 0,
    output_fen BIGINT NOT NULL DEFAULT 0,
    ticket_fen BIGINT NOT NULL DEFAULT 0,
    prize_fen BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (day, room_id, uid)
  )`,
  `CREATE TABLE IF NOT EXISTS rollup_watermarks (
    name TEXT PRIMARY KEY,
    last_id BIGINT NOT NULL DEFAULT 0,
    last_ts BIGINT NOT NULL DEFAULT 0,
    value_text TEXT NOT NULL DEFAULT '',
    updated_at BIGINT NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS sliding_window_snapshots (
    window_key TEXT PRIMARY KEY,
    as_of_ts BIGINT NOT NULL,
    payload_json JSONB NOT NULL,
    updated_at BIGINT NOT NULL
  )`,
];

export const PHASE2_CONCURRENT_INDEXES = [
  {
    name: 'idx_room_minute_stats_ts',
    sql: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_room_minute_stats_ts ON room_minute_stats (bucket_ts, room_id)',
  },
  {
    name: 'idx_daily_room_user_stats_day_uid',
    sql: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_daily_room_user_stats_day_uid ON daily_room_user_stats (day, uid)',
  },
  {
    name: 'idx_daily_room_user_stats_room_day',
    sql: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_daily_room_user_stats_room_day ON daily_room_user_stats (room_id, day)',
  },
  {
    name: 'idx_online_samples_ts',
    sql: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_online_samples_ts ON online_samples (ts)',
  },
  {
    name: 'idx_exp_samples_ts',
    sql: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_exp_samples_ts ON exp_samples (ts)',
  },
  {
    name: 'idx_exp_samples_room_ts_id',
    sql: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_exp_samples_room_ts_id ON exp_samples (room_id, ts, id)',
  },
  {
    name: 'idx_live_sessions_open',
    sql: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_live_sessions_open ON live_sessions (room_id, id DESC) WHERE end_ts IS NULL',
  },
  {
    name: 'idx_star_checkins_star_voter',
    sql: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_star_checkins_star_voter ON star_checkins (star_slug, voter_key, day_key DESC)',
  },
  {
    name: 'idx_star_votes_star_voter',
    sql: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_star_votes_star_voter ON star_votes (star_slug, voter_key)',
  },
  {
    name: 'idx_member_huya_codes_reset',
    sql: "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_member_huya_codes_reset ON member_huya_codes (challenge_token_hash, created_at DESC) WHERE purpose = 'reset_pw' AND used_at = 0",
  },
  {
    name: 'idx_wall_notes_ip_created',
    sql: "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_wall_notes_ip_created ON wall_notes (ip_hash, created_at DESC) WHERE ip_hash <> ''",
  },
  {
    name: 'idx_member_exam_completed',
    sql: "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_member_exam_completed ON member_exam_attempts (member_id, completed_at DESC) WHERE status = 'completed'",
  },
  {
    name: 'idx_users_last_seen',
    sql: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_users_last_seen ON users (last_seen DESC)',
  },
  {
    name: 'idx_chats_verify_ts',
    sql: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_chats_verify_ts ON chats (ts ASC, id ASC) WHERE is_verify = 1',
  },
];

export const REDUNDANT_CHAT_INDEXES = [
  'idx_chats_ts_room_uid',
  'idx_chats_room_ts_uid',
  'idx_chats_uid_ts',
];

export const CHATS_TRGM_PUBLIC_SQL =
  'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_chats_content_trgm_public ON chats USING GIN (content gin_trgm_ops) WHERE is_verify = 0';
export const CHATS_TRGM_DROP_SQL =
  'DROP INDEX CONCURRENTLY IF EXISTS idx_chats_content_trgm';

function sleep(ms) {
  if (!(ms > 0)) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function parseMigrateArgs(argv = process.argv.slice(2)) {
  const opts = {
    dropRedundantChatIndexes: false,
    shrinkChatsTrgm: false,
    dropChatsTrgm: false,
    backfillDays: DEFAULT_BACKFILL_DAYS,
    yieldMs: DEFAULT_YIELD_MS,
    dryRun: false,
  };
  for (const raw of argv) {
    const arg = String(raw || '').trim();
    if (!arg) continue;
    if (arg === '--drop-redundant-chat-indexes') {
      opts.dropRedundantChatIndexes = true;
    } else if (arg === '--shrink-chats-trgm') {
      opts.shrinkChatsTrgm = true;
    } else if (arg === '--drop-chats-trgm') {
      opts.dropChatsTrgm = true;
    } else if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg.startsWith('--backfill-days=')) {
      const n = Number(arg.slice('--backfill-days='.length));
      if (!Number.isFinite(n) || n < 0 || n > 366) {
        throw new Error(`Invalid --backfill-days value: ${arg}`);
      }
      opts.backfillDays = Math.trunc(n);
    } else if (arg.startsWith('--yield-ms=')) {
      const n = Number(arg.slice('--yield-ms='.length));
      if (!Number.isFinite(n) || n < 0 || n > 60000) {
        throw new Error(`Invalid --yield-ms value: ${arg}`);
      }
      opts.yieldMs = Math.trunc(n);
    } else {
      throw new Error(`Unknown flag: ${arg}`);
    }
  }
  return opts;
}

export function buildMigrationPlan(opts = {}) {
  const nowMs = Number(opts.nowMs) || Date.now();
  const backfillDays = Number.isFinite(opts.backfillDays)
    ? Math.max(0, Math.min(366, Math.trunc(opts.backfillDays)))
    : DEFAULT_BACKFILL_DAYS;

  const statements = [];
  for (const sql of PHASE2_TABLE_SQL) {
    statements.push({ phase: 'table', sql });
  }
  for (const idx of PHASE2_CONCURRENT_INDEXES) {
    statements.push({ phase: 'create_index', name: idx.name, sql: idx.sql });
  }
  if (opts.dropRedundantChatIndexes) {
    for (const name of REDUNDANT_CHAT_INDEXES) {
      statements.push({
        phase: 'drop_redundant_index',
        name,
        sql: `DROP INDEX CONCURRENTLY IF EXISTS ${name}`,
      });
    }
  }
  if (opts.shrinkChatsTrgm) {
    statements.push({
      phase: 'shrink_trgm',
      name: 'idx_chats_content_trgm_public',
      sql: CHATS_TRGM_PUBLIC_SQL,
    });
    statements.push({
      phase: 'shrink_trgm',
      name: 'idx_chats_content_trgm',
      sql: CHATS_TRGM_DROP_SQL,
    });
  } else if (opts.dropChatsTrgm) {
    statements.push({
      phase: 'drop_trgm',
      name: 'idx_chats_content_trgm',
      sql: CHATS_TRGM_DROP_SQL,
    });
  }

  const todayStr = formatYmd(nowMs);
  const todayStart = dayBoundsMs(todayStr).start;
  const days = [];
  for (let i = backfillDays - 1; i >= 0; i--) {
    days.push(formatYmd(todayStart - i * DAY_MS));
  }

  return { nowMs, todayStr, statements, days };
}

async function seedWatermarksAfterBackfill(db, todayStr, yesterdayStr) {
  if (yesterdayStr) {
    const existing = await getWatermark(db, 'finalized_day');
    if (!existing || existing.valueText < yesterdayStr) {
      const yBounds = dayBoundsMs(yesterdayStr);
      await setWatermark(db, 'finalized_day', {
        lastId: 0,
        lastTs: yBounds ? yBounds.end : 0,
        valueText: yesterdayStr,
      });
    }
  }
  const tables = [
    ['inc_chats', 'chats'],
    ['inc_gifts', 'gifts'],
    ['inc_online_samples', 'online_samples'],
    ['inc_exp_samples', 'exp_samples'],
  ];
  for (const [wmName, tableName] of tables) {
    const existing = await getWatermark(db, wmName);
    if (existing && existing.lastId > 0) continue;
    const tip = await db.qGet(`SELECT COALESCE(MAX(id), 0)::bigint AS id, COALESCE(MAX(ts), 0)::bigint AS ts FROM ${tableName}`);
    await setWatermark(db, wmName, {
      lastId: Number(tip && tip.id) || 0,
      lastTs: Number(tip && tip.ts) || 0,
      valueText: todayStr,
    });
  }
}

export async function runPhase2Migration(db, opts = {}) {
  const log = typeof opts.log === 'function' ? opts.log : (msg) => console.log(`[migrate-phase2] ${msg}`);
  const yieldMs = Number.isFinite(opts.yieldMs) ? Math.max(0, Math.trunc(opts.yieldMs)) : DEFAULT_YIELD_MS;
  const plan = buildMigrationPlan(opts);

  if (opts.dryRun) {
    log(`DRY-RUN: ${plan.statements.length} DDL statements, ${plan.days.length} backfill days (${plan.days[0] || 'none'}..${plan.days[plan.days.length - 1] || 'none'})`);
    for (const s of plan.statements) {
      log(`[dry-run:${s.phase}] ${s.sql.replace(/\s+/g, ' ').trim()}`);
    }
    return {
      dryRun: true,
      statements: plan.statements,
      days: plan.days,
      backfilledDays: [],
      snapshotsRefreshed: false,
    };
  }

  const client = await db.pool.connect();
  let lockAcquired = false;
  const executed = [];
  const backfilledDays = [];
  let snapshotsRefreshed = false;

  try {
    await client.query(`SET lock_timeout = '${DEFAULT_LOCK_TIMEOUT}'`);
    await client.query('SELECT pg_advisory_lock(hashtext($1))', [MIGRATE_ADVISORY_LOCK_KEY]);
    lockAcquired = true;
    log(`acquired advisory lock (${MIGRATE_ADVISORY_LOCK_KEY}), lock_timeout=${DEFAULT_LOCK_TIMEOUT}`);

    // 所有 DDL（含 CREATE/DROP INDEX CONCURRENTLY）必须在事务外逐条执行
    for (const step of plan.statements) {
      const started = Date.now();
      await client.query(step.sql);
      const ms = Date.now() - started;
      executed.push({ phase: step.phase, name: step.name || null, ms });
      log(`ok [${step.phase}] ${step.name || 'table'} (${ms}ms)`);
    }

    // 节流回填：每次只处理 1 天，间隔 yieldMs 让出数据库 IO/CPU
    for (let i = 0; i < plan.days.length; i++) {
      const dayStr = plan.days[i];
      const started = Date.now();
      const usersCount = await rollupDayUsers(db, dayStr);
      const minutesCount = await rollupDayMinuteStats(db, dayStr, { nowMs: plan.nowMs });
      const roomsCount = await rollupDay(db, dayStr, { nowMs: plan.nowMs, serial: true });
      const ms = Date.now() - started;
      backfilledDays.push({ day: dayStr, usersCount, minutesCount, roomsCount, ms });
      log(`backfill day=${dayStr} users=${usersCount} minutes=${minutesCount} rooms=${roomsCount} (${ms}ms)`);
      if (i + 1 < plan.days.length && yieldMs > 0) {
        await sleep(yieldMs);
      }
    }

    if (plan.days.length > 0) {
      const yesterdayStr = plan.days.length >= 2 ? plan.days[plan.days.length - 2] : null;
      await seedWatermarksAfterBackfill(db, plan.todayStr, yesterdayStr);
      await refreshSlidingWindowSnapshots(db, plan.nowMs);
      await setWatermark(db, 'sliding_snapshots', {
        lastId: 0,
        lastTs: plan.nowMs,
        valueText: plan.todayStr,
      });
      snapshotsRefreshed = true;
      log('refreshed sliding_window_snapshots (7d / 30d / prev)');
    }

    return {
      dryRun: false,
      statements: plan.statements,
      executed,
      days: plan.days,
      backfilledDays,
      snapshotsRefreshed,
    };
  } finally {
    if (lockAcquired) {
      try {
        await client.query('SELECT pg_advisory_unlock(hashtext($1))', [MIGRATE_ADVISORY_LOCK_KEY]);
      } catch {}
    }
    try {
      await client.query('RESET lock_timeout');
    } catch {}
    client.release();
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const opts = parseMigrateArgs(process.argv.slice(2));
  if (opts.dryRun) {
    await runPhase2Migration(null, opts);
  } else {
    const db = createDbPool({ max: 4 });
    try {
      await runPhase2Migration(db, opts);
    } finally {
      await db.pool.end();
    }
  }
}
