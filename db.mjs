import { withReadBudget, AnalysisBusy } from './analysis-control.mjs';
// PostgreSQL 16 异步连接池与统一表结构初始化（供 collector / server / cosmos / migrate-pg 共用）
import pg from 'pg';
import { observe, errorCode } from './runtime.mjs';

const { Pool, types } = pg;

// BIGINT (oid 20) 和 NUMERIC (oid 1700，例如 SUM(BIGINT)) 自动转为 JS Number
types.setTypeParser(20, (v) => (v === null ? null : Number(v)));
types.setTypeParser(1700, (v) => (v === null ? null : Number(v)));

const PG_SQL_CACHE_MAX = 1024;
const pgSqlCache = new Map();

/**
 * 将 SQL 中单引号字符串外的 `?` 占位符按顺序转换为 PostgreSQL 的 `$1, $2, ...`。
 * 使用有界 Map（上限 1024）缓存热路径 SQL，避免每次请求重复扫描解析。
 */
export function toPgSql(sql) {
  const cached = pgSqlCache.get(sql);
  if (cached !== undefined) return cached;
  let out = '';
  let idx = 0;
  let inSingle = false;
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      out += ch;
      if (inSingle && sql[i + 1] === "'") {
        out += "'";
        i++;
      } else {
        inSingle = !inSingle;
      }
      continue;
    }
    if (!inSingle && ch === '?') {
      idx++;
      out += '$' + idx;
      continue;
    }
    out += ch;
  }
  if (sql.length <= 32768) {
    if (pgSqlCache.size >= PG_SQL_CACHE_MAX) {
      pgSqlCache.delete(pgSqlCache.keys().next().value);
    }
    pgSqlCache.set(sql, out);
  }
  return out;
}

export function createDbPool(opts = {}) {
  let pool = opts.pool || null;
  if (!pool) {
    const connectionString = opts.connectionString || process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error('DATABASE_URL environment variable is required');
    }
    pool = new Pool({
      connectionString,
      max: Number(opts.max || process.env.PG_POOL_MAX || 16),
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 8000,
    });
  }
  const poolMax = Number((pool.options && pool.options.max) || opts.max || process.env.PG_POOL_MAX || 16);

  if (typeof pool.on === 'function') {
    pool.on('error', (err) => {
      console.error('[pg-pool] unexpected idle client error:', errorCode(err));
    });
  }

  function isPgConnError(err) {
    if (!err) return false;
    const code = String(err.code || '');
    if (code === '57P01' || code === '57P02' || code === '57P03' || code === '08000' || code === '08003' || code === '08006' || code === 'ECONNRESET' || code === 'EPIPE' || code === 'ETIMEDOUT') {
      return true;
    }
    return /Connection terminated|terminating connection|Client has encountered a connection error|socket hang up/i.test(String(err.message || ''));
  }

  async function acquire() {
    const start = performance.now();
    const pending = pool.waitingCount;
    try { return await pool.connect(); }
    catch (err) { observe('db.acquireFailed'); throw err; }
    finally { observe('db.wait', performance.now()-start, pending); }
  }

  async function timedAcquire(budget) {
    const ms = budget();
    let timer;
    let expired = false;
    const waiting = acquire().then(client => {
      if (expired) client.release();
      else return client;
    });
    try {
      return await Promise.race([waiting, new Promise((_, reject) => {
        timer = setTimeout(() => {
          expired = true;
          reject(new AnalysisBusy('connectionTimeout'));
        },ms);
      })]);
    } catch (err) {
      if (err instanceof AnalysisBusy) throw err;
      throw new AnalysisBusy('acquireFailed');
    } finally { clearTimeout(timer); }
  }

  // One read-only transaction per occupied SQL slot, shared only within
  // the same analysis. Always end it with ROLLBACK, even after successful reads.
  function readSessions() {
    const idle = [];
    const sessions = new Set();

    function detachListener(session) {
      if (session.listenerDetached) return;
      session.listenerDetached = true;
      if (typeof session.client.removeListener === 'function') {
        session.client.removeListener('error', session.onError);
      }
    }

    function removeFromIdle(session) {
      const idx = idle.indexOf(session);
      if (idx >= 0) idle.splice(idx, 1);
    }

    function releaseSession(session, err = undefined) {
      if (session.released) return;
      session.released = true;
      sessions.delete(session);
      removeFromIdle(session);
      detachListener(session);
      const destroyErr = session.clientErr || err || undefined;
      session.client.release(destroyErr);
    }

    function createSession(client) {
      const session = {
        client,
        ms: Infinity,
        inUse: true,
        released: false,
        listenerDetached: false,
        clientErr: null,
        onError: null,
      };
      session.onError = (err) => {
        const e = err || new Error('pg client error');
        session.clientErr = e;
        console.error('[pg-client] active analysis client error:', errorCode(e));
        if (!session.inUse && !session.released) {
          releaseSession(session, e);
        }
      };
      // pool.on('error') 不覆盖已被借出的活动连接；挂载监听防止 PG 断连升级为 uncaughtException
      if (typeof client.on === 'function') {
        client.on('error', session.onError);
      }
      sessions.add(session);
      return session;
    }

    async function read(budget, sql, params, scan) {
      let session = null;
      while (idle.length) {
        const cand = idle.pop();
        if (!cand || cand.released || cand.clientErr) {
          if (cand && !cand.released) releaseSession(cand, cand.clientErr || new Error('pg client error'));
          continue;
        }
        session = cand;
        session.inUse = true;
        break;
      }
      if (!session) {
        const client = await timedAcquire(budget);
        session = createSession(client);
        try {
          const ms = budget();
          await client.query('BEGIN READ ONLY; SET LOCAL statement_timeout = ' + ms);
          if (session.clientErr) throw session.clientErr;
          session.ms = ms;
        } catch (err) {
          session.inUse = false;
          let destroyErr = session.clientErr || (isPgConnError(err) ? err : undefined);
          if (!destroyErr) {
            try { await client.query('ROLLBACK'); } catch (rbErr) { destroyErr = rbErr || new Error('pg rollback error'); }
          }
          releaseSession(session, destroyErr);
          throw err;
        }
      }
      const started = performance.now();
      try {
        const query = async (text, args) => {
          const ms = budget();
          if (ms < session.ms) {
            await session.client.query('SET LOCAL statement_timeout = ' + ms);
            session.ms = ms;
          }
          const result = await session.client.query(text, args);
          if (session.clientErr) throw session.clientErr;
          return result.rows;
        };
        let rows;
        if (scan) {
          // Pin one analysis slot and one snapshot through every pass. Errors
          // roll back the transaction below, which also closes the cursor.
          await query('DECLARE analysis_rows SCROLL CURSOR FOR ' + sql, params);
          let rewind = false;
          rows = await scan(async function* batches() {
            if (rewind) await query('MOVE ABSOLUTE 0 IN analysis_rows');
            rewind = true;
            for (;;) {
              const batch = await query('FETCH FORWARD 4096 FROM analysis_rows');
              if (batch.length) yield batch;
              if (batch.length < 4096) break;
            }
          });
          await query('CLOSE analysis_rows');
        } else {
          rows = await query(sql, params);
        }
        session.inUse = false;
        idle.push(session);
        return rows;
      } catch (err) {
        session.inUse = false;
        let destroyErr = session.clientErr || (isPgConnError(err) ? err : undefined);
        if (!destroyErr) {
          try { await session.client.query('ROLLBACK'); } catch (rbErr) { destroyErr = rbErr || new Error('pg rollback error'); }
        }
        releaseSession(session, destroyErr);
        throw err;
      } finally {
        observe('db.analysisSql', performance.now() - started);
      }
    }

    async function close() {
      const active = [...sessions];
      idle.length = 0;
      await Promise.all(active.map(async (session) => {
        if (session.released) return;
        let destroyErr = session.clientErr || undefined;
        if (!destroyErr) {
          try { await session.client.query('ROLLBACK'); } catch (rbErr) { destroyErr = rbErr || new Error('pg rollback error'); }
        }
        releaseSession(session, destroyErr);
      }));
    }

    return { read, close };
  }

  function qAll(sql, ...params) {
    return readRows(sql, params);
  }

  function readRows(sql, params, scan) {
    return withReadBudget(async (budget, resources) => {
      const start = performance.now();
      try {
        if (budget) {
          if (!resources.has(pool)) resources.set(pool, readSessions());
          return await resources.get(pool).read(budget, toPgSql(sql), params, scan);
        }
        if (scan) throw new Error('Cursor reads require runAnalysis');
        const client = await acquire();
        let clientErr = null;
        let queryErr = null;
        const onClientError = (err) => {
          clientErr = err || new Error('pg client error');
          console.error('[pg-client] active read client error:', errorCode(clientErr));
        };
        if (typeof client.on === 'function') {
          client.on('error', onClientError);
        }
        const queryStart = performance.now();
        try {
          const result = await client.query(toPgSql(sql), params);
          if (clientErr) throw clientErr;
          return result.rows;
        } catch (err) {
          queryErr = err;
          throw err;
        } finally {
          observe('db.sql', performance.now() - queryStart);
          if (typeof client.removeListener === 'function') {
            client.removeListener('error', onClientError);
          }
          const destroyErr = clientErr || (isPgConnError(queryErr) ? queryErr : undefined);
          client.release(destroyErr);
        }
      } catch (err) {
        observe(err && err.code === '57014' ? 'db.timeout' : 'db.failed');
        if (budget && err && err.code === '57014') throw new AnalysisBusy('sqlTimeout');
        throw err;
      } finally {
        observe(budget ? 'db.analysisRead' : 'db.read', performance.now() - start);
      }
    }, poolMax);
  }

  async function qGet(sql, ...params) {
    return (await qAll(sql, ...params))[0];
  }

  async function qRun(sql, ...params) {
    const r = await pool.query(toPgSql(sql), params);
    return {
      rowCount: r.rowCount || 0,
      rows: r.rows,
      lastInsertRowid: r.rows && r.rows[0] && r.rows[0].id != null ? Number(r.rows[0].id) : undefined,
    };
  }

  async function withTx(fn) {
    const client = await acquire();
    let clientErr = null;
    let txErr = null;
    let rollbackErr = null;
    const onClientError = (err) => {
      clientErr = err || new Error('pg client error');
      console.error('[pg-client] active tx client error:', errorCode(clientErr));
    };
    // pool.on('error') 不覆盖已被借出的活动连接；不挂载监听会在 PG 重启/断开时升级为 uncaughtException
    if (typeof client.on === 'function') {
      client.on('error', onClientError);
    }
    try {
      await client.query('BEGIN');
      const tx = {
        client,
        qAll: async (sql, ...params) => (await client.query(toPgSql(sql), params)).rows,
        qGet: async (sql, ...params) => (await client.query(toPgSql(sql), params)).rows[0] || undefined,
        qRun: async (sql, ...params) => {
          const r = await client.query(toPgSql(sql), params);
          return {
            rowCount: r.rowCount || 0,
            rows: r.rows,
            lastInsertRowid: r.rows && r.rows[0] && r.rows[0].id != null ? Number(r.rows[0].id) : undefined,
          };
        },
      };
      const res = await fn(tx);
      if (clientErr) throw clientErr;
      await client.query('COMMIT');
      return res;
    } catch (e) {
      txErr = e;
      if (!clientErr && !isPgConnError(e)) {
        try { await client.query('ROLLBACK'); } catch (rbErr) { rollbackErr = rbErr || new Error('pg rollback error'); }
      }
      throw e;
    } finally {
      if (typeof client.removeListener === 'function') {
        client.removeListener('error', onClientError);
      }
      const destroyErr = clientErr || rollbackErr || (isPgConnError(txErr) ? txErr : undefined);
      client.release(destroyErr);
    }
  }

  return { pool, qAll, qGet, qRun, withTx, scanAnalysis: readRows };
}

export async function initPgSchema(db, opts = {}) {
  const skipHeavyIndexes = Boolean(opts.skipHeavyIndexes);
  await db.pool.query('CREATE EXTENSION IF NOT EXISTS pg_trgm SCHEMA public');

  // ===== 1. 虎牙直播采集与数据分析表 =====
  await db.pool.query(`
    CREATE TABLE IF NOT EXISTS rooms (
      room_id TEXT PRIMARY KEY,
      uid BIGINT,
      nick TEXT,
      avatar TEXT,
      category TEXT,
      fans BIGINT,
      badge_name TEXT,
      live_status TEXT,
      online BIGINT DEFAULT 0,
      live_since BIGINT,
      last_live_ts BIGINT,
      updated_at BIGINT
    );

    CREATE TABLE IF NOT EXISTS chats (
      id BIGSERIAL PRIMARY KEY,
      room_id TEXT,
      ts BIGINT,
      uid TEXT,
      nick TEXT,
      avatar TEXT,
      content TEXT,
      is_verify SMALLINT NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS gifts (
      id BIGSERIAL PRIMARY KEY,
      room_id TEXT,
      ts BIGINT,
      uid TEXT,
      nick TEXT,
      avatar TEXT,
      item_id BIGINT,
      item_name TEXT,
      count BIGINT,
      amount_fen BIGINT,
      pay_id TEXT,
      template_type BIGINT
    );

    CREATE TABLE IF NOT EXISTS online_samples (
      id BIGSERIAL PRIMARY KEY,
      room_id TEXT,
      ts BIGINT,
      online BIGINT
    );

    CREATE TABLE IF NOT EXISTS exp_samples (
      id BIGSERIAL PRIMARY KEY,
      room_id TEXT,
      ts BIGINT,
      level BIGINT,
      exp BIGINT
    );

    CREATE TABLE IF NOT EXISTS live_sessions (
      id BIGSERIAL PRIMARY KEY,
      room_id TEXT,
      uid BIGINT,
      start_ts BIGINT,
      end_ts BIGINT
    );

    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS users (
      uid TEXT PRIMARY KEY,
      nick TEXT NOT NULL DEFAULT '',
      avatar TEXT NOT NULL DEFAULT '',
      first_seen BIGINT NOT NULL DEFAULT 0,
      last_seen BIGINT NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS daily_room_stats (
      day TEXT NOT NULL,
      room_id TEXT NOT NULL,
      revenue_fen BIGINT NOT NULL DEFAULT 0,
      exp_revenue_fen BIGINT NOT NULL DEFAULT 0,
      chats BIGINT NOT NULL DEFAULT 0,
      chat_users BIGINT NOT NULL DEFAULT 0,
      gift_users BIGINT NOT NULL DEFAULT 0,
      active_users BIGINT NOT NULL DEFAULT 0,
      gift_count BIGINT NOT NULL DEFAULT 0,
      peak_online BIGINT NOT NULL DEFAULT 0,
      live_seconds BIGINT NOT NULL DEFAULT 0,
      top_gifter_uid TEXT NOT NULL DEFAULT '',
      top_gifter_fen BIGINT NOT NULL DEFAULT 0,
      top_keyword TEXT NOT NULL DEFAULT '',
      updated_at BIGINT NOT NULL DEFAULT 0,
      PRIMARY KEY (day, room_id)
    );

    CREATE TABLE IF NOT EXISTS room_minute_stats (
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
    );

    CREATE TABLE IF NOT EXISTS daily_room_user_stats (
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
    );

    CREATE TABLE IF NOT EXISTS rollup_watermarks (
      name TEXT PRIMARY KEY,
      last_id BIGINT NOT NULL DEFAULT 0,
      last_ts BIGINT NOT NULL DEFAULT 0,
      value_text TEXT NOT NULL DEFAULT '',
      updated_at BIGINT NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS sliding_window_snapshots (
      window_key TEXT PRIMARY KEY,
      as_of_ts BIGINT NOT NULL,
      payload_json JSONB NOT NULL,
      updated_at BIGINT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS daily_digest_snapshots (
      day TEXT PRIMARY KEY,
      payload_json JSONB NOT NULL,
      created_at BIGINT NOT NULL
    );
  `);

  // ===== 2. 牛牛宇宙 CMS 与水友协作表 =====
  await db.pool.query(`
    CREATE TABLE IF NOT EXISTS star_profiles (
      slug TEXT PRIMARY KEY,
      room_id TEXT NOT NULL,
      name TEXT NOT NULL,
      badge_name TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT '',
      is_core INTEGER NOT NULL DEFAULT 0,
      orbit_tier INTEGER NOT NULL DEFAULT 1,
      orbit_angle DOUBLE PRECISION NOT NULL DEFAULT 0,
      theme_key TEXT NOT NULL DEFAULT 'film-zine',
      accent_color TEXT NOT NULL DEFAULT '#FF6A1A',
      tagline TEXT NOT NULL DEFAULT '',
      bio TEXT NOT NULL DEFAULT '',
      schedule_text TEXT NOT NULL DEFAULT '',
      announcement TEXT NOT NULL DEFAULT '',
      tags_json TEXT NOT NULL DEFAULT '[]',
      cover_url TEXT NOT NULL DEFAULT '',
      schedule_json TEXT NOT NULL DEFAULT '',
      notices_json TEXT NOT NULL DEFAULT '',
      persona_json TEXT NOT NULL DEFAULT '',
      milestones_json TEXT NOT NULL DEFAULT '',
      updated_at BIGINT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS memes (
      id BIGSERIAL PRIMARY KEY,
      star_slug TEXT NOT NULL,
      term TEXT NOT NULL,
      meaning TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT '弹幕黑话',
      example TEXT NOT NULL DEFAULT '',
      author_nick TEXT NOT NULL DEFAULT '站长整理',
      status TEXT NOT NULL DEFAULT 'approved',
      created_at BIGINT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS clips (
      id BIGSERIAL PRIMARY KEY,
      star_slug TEXT NOT NULL,
      title TEXT NOT NULL,
      platform TEXT NOT NULL DEFAULT 'bilibili',
      url TEXT NOT NULL,
      cover_url TEXT NOT NULL DEFAULT '',
      duration TEXT NOT NULL DEFAULT '',
      tags TEXT NOT NULL DEFAULT '',
      featured INTEGER NOT NULL DEFAULT 0,
      author_nick TEXT NOT NULL DEFAULT '站长推荐',
      status TEXT NOT NULL DEFAULT 'approved',
      bvid TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      play_count BIGINT NOT NULL DEFAULT 0,
      pub_ts BIGINT NOT NULL DEFAULT 0,
      source TEXT NOT NULL DEFAULT 'manual',
      created_at BIGINT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS gallery_items (
      id BIGSERIAL PRIMARY KEY,
      star_slug TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'wallpaper',
      title TEXT NOT NULL,
      image_url TEXT NOT NULL,
      aspect TEXT NOT NULL DEFAULT 'desktop',
      tags TEXT NOT NULL DEFAULT '',
      author_nick TEXT NOT NULL DEFAULT '水友分享',
      source_url TEXT NOT NULL DEFAULT '',
      downloads BIGINT NOT NULL DEFAULT 0,
      likes BIGINT NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'approved',
      created_at BIGINT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS wall_notes (
      id BIGSERIAL PRIMARY KEY,
      star_slug TEXT NOT NULL,
      nick TEXT NOT NULL,
      huya_uid TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL,
      pinned INTEGER NOT NULL DEFAULT 0,
      likes BIGINT NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'approved',
      ip_hash TEXT NOT NULL DEFAULT '',
      created_at BIGINT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS daily_songs (
      id BIGSERIAL PRIMARY KEY,
      star_slug TEXT NOT NULL,
      title TEXT NOT NULL,
      artist TEXT NOT NULL DEFAULT '',
      display_date TEXT NOT NULL DEFAULT '',
      audio_url TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 0,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS star_checkins (
      star_slug TEXT NOT NULL,
      day_key TEXT NOT NULL,
      voter_key TEXT NOT NULL,
      side TEXT NOT NULL,
      created_at BIGINT NOT NULL,
      PRIMARY KEY (star_slug, day_key, voter_key)
    );

    CREATE TABLE IF NOT EXISTS star_clip_likes (
      star_slug TEXT NOT NULL,
      clip_key TEXT NOT NULL,
      voter_key TEXT NOT NULL,
      created_at BIGINT NOT NULL,
      PRIMARY KEY (star_slug, clip_key, voter_key)
    );

    CREATE TABLE IF NOT EXISTS star_votes (
      star_slug TEXT NOT NULL,
      target_key TEXT NOT NULL,
      voter_key TEXT NOT NULL,
      vote TEXT NOT NULL,
      updated_at BIGINT NOT NULL,
      PRIMARY KEY (star_slug, target_key, voter_key)
    );

    CREATE TABLE IF NOT EXISTS admin_users (
      id BIGSERIAL PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'editor',
      allowed_stars TEXT NOT NULL DEFAULT '[]',
      disabled INTEGER NOT NULL DEFAULT 0,
      created_at BIGINT NOT NULL,
      last_login_at BIGINT DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS admin_sessions (
      token TEXT PRIMARY KEY,
      admin_id BIGINT NOT NULL,
      expires_at BIGINT NOT NULL,
      created_at BIGINT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id BIGSERIAL PRIMARY KEY,
      admin_id BIGINT NOT NULL,
      admin_name TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL DEFAULT '',
      target_id TEXT NOT NULL DEFAULT '',
      detail TEXT NOT NULL DEFAULT '',
      created_at BIGINT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bili_blocked (
      star_slug TEXT NOT NULL,
      bvid TEXT NOT NULL,
      created_at BIGINT NOT NULL,
      PRIMARY KEY (star_slug, bvid)
    );

    CREATE TABLE IF NOT EXISTS bili_watch_ups (
      id BIGSERIAL PRIMARY KEY,
      mid TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL DEFAULT '',
      face_url TEXT NOT NULL DEFAULT '',
      space_url TEXT NOT NULL DEFAULT '',
      bind_mode TEXT NOT NULL DEFAULT 'single',
      star_slugs TEXT NOT NULL DEFAULT '[]',
      enabled INTEGER NOT NULL DEFAULT 1,
      max_pages INTEGER NOT NULL DEFAULT 1,
      exclude_keywords TEXT NOT NULL DEFAULT '',
      note TEXT NOT NULL DEFAULT '',
      last_sync_at BIGINT NOT NULL DEFAULT 0,
      last_status TEXT NOT NULL DEFAULT '',
      last_error TEXT NOT NULL DEFAULT '',
      last_added INTEGER NOT NULL DEFAULT 0,
      total_synced BIGINT NOT NULL DEFAULT 0,
      added_by TEXT NOT NULL DEFAULT '',
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS banned_ips (
      ip_hash TEXT PRIMARY KEY,
      reason TEXT NOT NULL DEFAULT '',
      banned_by TEXT NOT NULL DEFAULT '',
      expires_at BIGINT NOT NULL,
      created_at BIGINT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS hidden_uids (
      uid TEXT PRIMARY KEY,
      nick TEXT NOT NULL DEFAULT '',
      reason TEXT NOT NULL DEFAULT '',
      added_by TEXT NOT NULL DEFAULT '',
      created_at BIGINT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS site_visitors (
      visitor_hash TEXT PRIMARY KEY,
      first_seen BIGINT NOT NULL,
      last_seen BIGINT NOT NULL,
      visits BIGINT NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS site_daily_visits (
      day TEXT NOT NULL,
      visitor_hash TEXT NOT NULL,
      hits BIGINT NOT NULL DEFAULT 1,
      PRIMARY KEY (day, visitor_hash)
    );

    CREATE TABLE IF NOT EXISTS community_contributors (
      id BIGSERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      github TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT '社区共建者',
      note TEXT NOT NULL DEFAULT '',
      link_url TEXT NOT NULL DEFAULT '',
      link_label TEXT NOT NULL DEFAULT '',
      link_url_2 TEXT NOT NULL DEFAULT '',
      link_label_2 TEXT NOT NULL DEFAULT '',
      avatar_url TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 100,
      hidden INTEGER NOT NULL DEFAULT 0,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS member_users (
      id BIGSERIAL PRIMARY KEY,
      username TEXT NOT NULL,
      username_lower TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      huya_uid TEXT,
      huya_nick TEXT NOT NULL DEFAULT '',
      huya_avatar TEXT NOT NULL DEFAULT '',
      bound_at BIGINT NOT NULL DEFAULT 0,
      leaderboard_visibility TEXT NOT NULL DEFAULT 'anonymous',
      profile_public INTEGER NOT NULL DEFAULT 0,
      home_star_slug TEXT NOT NULL DEFAULT '',
      disabled INTEGER NOT NULL DEFAULT 0,
      ip_hash TEXT NOT NULL DEFAULT '',
      created_at BIGINT NOT NULL,
      last_login_at BIGINT NOT NULL DEFAULT 0,
      updated_at BIGINT NOT NULL DEFAULT 0
    );

    -- Only the Liyuxuan pond uses this opt-in. Absence of a row means off.
    CREATE TABLE IF NOT EXISTS liyuxuan_weather_consents (
      member_id BIGINT PRIMARY KEY REFERENCES member_users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS qiaoqiao_pets (
      member_id BIGINT PRIMARY KEY REFERENCES member_users(id) ON DELETE CASCADE,
      state JSONB,
      revision BIGINT NOT NULL DEFAULT 0,
      updated_at BIGINT NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS xiaowei_saves (
      member_id BIGINT PRIMARY KEY REFERENCES member_users(id) ON DELETE CASCADE,
      state JSONB,
      revision BIGINT NOT NULL DEFAULT 0,
      updated_at BIGINT NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS qiaoqiao_ballots (
      week_start DATE NOT NULL,
      member_id BIGINT NOT NULL REFERENCES member_users(id) ON DELETE CASCADE,
      work_id TEXT NOT NULL,
      PRIMARY KEY(week_start, member_id)
    );

    CREATE TABLE IF NOT EXISTS member_sessions (
      token TEXT PRIMARY KEY,
      member_id BIGINT NOT NULL REFERENCES member_users(id) ON DELETE CASCADE,
      expires_at BIGINT NOT NULL,
      created_at BIGINT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS member_huya_codes (
      id BIGSERIAL PRIMARY KEY,
      member_id BIGINT NOT NULL REFERENCES member_users(id) ON DELETE CASCADE,
      purpose TEXT NOT NULL,
      code TEXT NOT NULL,
      target_huya_uid TEXT NOT NULL DEFAULT '',
      challenge_token_hash TEXT NOT NULL DEFAULT '',
      expires_at BIGINT NOT NULL,
      used_at BIGINT NOT NULL DEFAULT 0,
      created_at BIGINT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS member_wallets (
      member_id BIGINT PRIMARY KEY REFERENCES member_users(id) ON DELETE CASCADE,
      balance BIGINT NOT NULL DEFAULT 0 CHECK (balance >= 0),
      total_earned BIGINT NOT NULL DEFAULT 0 CHECK (total_earned >= 0),
      total_spent BIGINT NOT NULL DEFAULT 0 CHECK (total_spent >= 0),
      updated_at BIGINT NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS member_wallet_transactions (
      id BIGSERIAL PRIMARY KEY,
      member_id BIGINT NOT NULL REFERENCES member_users(id) ON DELETE CASCADE,
      delta BIGINT NOT NULL,
      balance_after BIGINT NOT NULL CHECK (balance_after >= 0),
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      reference_key TEXT NOT NULL,
      created_at BIGINT NOT NULL,
      UNIQUE (member_id, reference_key)
    );

    CREATE TABLE IF NOT EXISTS member_cosmetics (
      id BIGSERIAL PRIMARY KEY,
      member_id BIGINT NOT NULL REFERENCES member_users(id) ON DELETE CASCADE,
      item_id TEXT NOT NULL,
      category TEXT NOT NULL,
      equipped INTEGER NOT NULL DEFAULT 0,
      created_at BIGINT NOT NULL,
      UNIQUE (member_id, item_id)
    );

    CREATE TABLE IF NOT EXISTS member_exam_attempts (
      id TEXT PRIMARY KEY,
      member_id BIGINT NOT NULL REFERENCES member_users(id) ON DELETE CASCADE,
      level TEXT NOT NULL,
      questions_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      score INTEGER NOT NULL DEFAULT 0,
      correct_count INTEGER NOT NULL DEFAULT 0,
      total_count INTEGER NOT NULL,
      reward BIGINT NOT NULL DEFAULT 0,
      result_json TEXT NOT NULL DEFAULT '',
      started_at BIGINT NOT NULL,
      expires_at BIGINT NOT NULL,
      completed_at BIGINT NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS exam_question_reports (
      id SERIAL PRIMARY KEY,
      question_id TEXT NOT NULL,
      level TEXT NOT NULL DEFAULT '',
      attempt_id TEXT NOT NULL DEFAULT '',
      member_id BIGINT NOT NULL REFERENCES member_users(id) ON DELETE CASCADE,
      reporter_nick TEXT NOT NULL DEFAULT '',
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      created_at BIGINT NOT NULL,
      resolved_at BIGINT NOT NULL DEFAULT 0,
      resolved_by TEXT NOT NULL DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS idx_exam_qreports_status_created ON exam_question_reports (status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_exam_qreports_member_created ON exam_question_reports (member_id, created_at DESC);

    -- 每日一考：每日题目按北京时间日期定题（同一天所有用户同一题，零点自动换新）
    CREATE TABLE IF NOT EXISTS member_daily_quiz_questions (
      day_key TEXT PRIMARY KEY,
      question_id TEXT NOT NULL,
      question_json TEXT NOT NULL,
      created_at BIGINT NOT NULL
    );

    -- 每日一考：答题记录（每人每天一条，correct=1 表示答对，用于累计答对天数）
    -- actor_key: 登录用户 'm:<member_id>'，游客 'g:<guest_id>'；不登录也能答题
    CREATE TABLE IF NOT EXISTS member_daily_quiz_answers (
      actor_key TEXT NOT NULL,
      member_id BIGINT REFERENCES member_users(id) ON DELETE SET NULL,
      day_key TEXT NOT NULL,
      correct INTEGER NOT NULL DEFAULT 0,
      selected TEXT NOT NULL DEFAULT '',
      answered_at BIGINT NOT NULL,
      PRIMARY KEY (actor_key, day_key)
    );

    -- 每日一考·积分榜：刷新换题模式下每次答题累计积分（答对 +1、答错 -1）
    -- 与 member_daily_quiz_answers（一天一题）分开：这里按 actor_key 累计净积分，可重答、可负分
    -- actor_key: 登录用户 'm:<member_id>'，游客 'g:<guest_id>'
    CREATE TABLE IF NOT EXISTS member_quiz_scores (
      actor_key TEXT PRIMARY KEY,
      member_id BIGINT REFERENCES member_users(id) ON DELETE SET NULL,
      score INTEGER NOT NULL DEFAULT 0,
      right_count INTEGER NOT NULL DEFAULT 0,
      wrong_count INTEGER NOT NULL DEFAULT 0,
      updated_at BIGINT NOT NULL
    );

    -- ihu考试：一轮 = 私有题库中除去当日每日一考题目外的全部单选/多选题；题目顺序与选项打乱由 seed 派生，服务端逐题判题并计时
    -- status: active 进行中 / completed 答完全部题目（可上榜）/ ended 提前结束 / abandoned 重开新轮或过期
    -- 仅登录会员可参加，actor_key 固定为 'm:<member_id>'、member_id 非空；游客不创建回合、不写库；排行榜仅统计 completed 轮次
    CREATE TABLE IF NOT EXISTS member_quiz_test_rounds (
      id BIGSERIAL PRIMARY KEY,
      round_key TEXT NOT NULL UNIQUE,
      actor_key TEXT NOT NULL,
      member_id BIGINT REFERENCES member_users(id) ON DELETE SET NULL,
      seed BIGINT NOT NULL,
      question_count INTEGER NOT NULL,
      order_sig TEXT NOT NULL,
      answered_count INTEGER NOT NULL DEFAULT 0,
      right_count INTEGER NOT NULL DEFAULT 0,
      wrong_count INTEGER NOT NULL DEFAULT 0,
      first_answered_at BIGINT NOT NULL DEFAULT 0,
      duration_ms INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      created_at BIGINT NOT NULL,
      finished_at BIGINT NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS media_jobs (
      id BIGSERIAL PRIMARY KEY,
      filename TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'pending',
      attempts INTEGER NOT NULL DEFAULT 0,
      last_error TEXT NOT NULL DEFAULT '',
      created_at BIGINT NOT NULL DEFAULT 0,
      updated_at BIGINT NOT NULL DEFAULT 0,
      locked_until BIGINT NOT NULL DEFAULT 0
    );

    DO $$
    DECLARE
      c RECORD;
    BEGIN
      FOR c IN
        SELECT * FROM (VALUES
          ('memes', 'ip_hash', 'TEXT NOT NULL DEFAULT '''''),
          ('clips', 'ip_hash', 'TEXT NOT NULL DEFAULT '''''),
          ('gallery_items', 'ip_hash', 'TEXT NOT NULL DEFAULT '''''),
          ('wall_notes', 'member_id', 'BIGINT NOT NULL DEFAULT 0'),
          ('wall_notes', 'member_verified', 'INTEGER NOT NULL DEFAULT 0'),
          ('memes', 'member_id', 'BIGINT NOT NULL DEFAULT 0'),
          ('memes', 'member_verified', 'INTEGER NOT NULL DEFAULT 0'),
          ('clips', 'member_id', 'BIGINT NOT NULL DEFAULT 0'),
          ('clips', 'member_verified', 'INTEGER NOT NULL DEFAULT 0'),
          ('clips', 'up_mid', 'TEXT NOT NULL DEFAULT '''''),
          ('gallery_items', 'member_id', 'BIGINT NOT NULL DEFAULT 0'),
          ('gallery_items', 'member_verified', 'INTEGER NOT NULL DEFAULT 0'),
          ('community_contributors', 'link_url_2', 'TEXT NOT NULL DEFAULT '''''),
          ('community_contributors', 'link_label_2', 'TEXT NOT NULL DEFAULT '''''),
          ('chats', 'is_verify', 'SMALLINT NOT NULL DEFAULT 0'),
          ('member_users', 'home_star_slug', 'TEXT NOT NULL DEFAULT ''''')
        ) AS t(tbl, col, def)
      LOOP
        IF NOT EXISTS (
          SELECT 1
          FROM information_schema.columns
          WHERE table_schema = current_schema()
            AND table_name = c.tbl
            AND column_name = c.col
        ) THEN
          EXECUTE format('ALTER TABLE %I ADD COLUMN %I %s', c.tbl, c.col, c.def);
        END IF;
      END LOOP;
    END $$;
  `);

  // ===== 3. 轻索引（始终建立） =====
  // 逐条按需建索引：先查 pg_indexes 跳过已存在索引，避免多语句隐式事务同时对
  // chats/gifts/room_minute_stats 等多表加 ShareLock 与采集器并发写入死锁（40P01）。
  const ensureIndexesIndividually = async (indexSpecs) => {
    const existingRes = await db.pool.query(
      `SELECT indexname FROM pg_indexes WHERE schemaname = current_schema()`
    );
    const existingRows = Array.isArray(existingRes && existingRes.rows) ? existingRes.rows : [];
    const existing = new Set(existingRows.map((r) => String(r.indexname || '').toLowerCase()));
    for (const [name, sql] of indexSpecs) {
      if (existing.has(name.toLowerCase())) continue;
      await db.pool.query(sql);
      existing.add(name.toLowerCase());
    }
  };

  await ensureIndexesIndividually([
    ['idx_daily_room_stats_room', 'CREATE INDEX IF NOT EXISTS idx_daily_room_stats_room ON daily_room_stats(room_id, day)'],
    ['idx_room_minute_stats_ts', 'CREATE INDEX IF NOT EXISTS idx_room_minute_stats_ts ON room_minute_stats(bucket_ts, room_id)'],
    ['idx_daily_room_user_stats_day_uid', 'CREATE INDEX IF NOT EXISTS idx_daily_room_user_stats_day_uid ON daily_room_user_stats(day, uid)'],
    ['idx_daily_room_user_stats_room_day', 'CREATE INDEX IF NOT EXISTS idx_daily_room_user_stats_room_day ON daily_room_user_stats(room_id, day)'],
    ['idx_online_room_ts', 'CREATE INDEX IF NOT EXISTS idx_online_room_ts ON online_samples(room_id, ts)'],
    ['idx_online_samples_ts', 'CREATE INDEX IF NOT EXISTS idx_online_samples_ts ON online_samples(ts)'],
    ['idx_exp_room_ts', 'CREATE INDEX IF NOT EXISTS idx_exp_room_ts ON exp_samples(room_id, ts)'],
    ['idx_exp_samples_ts', 'CREATE INDEX IF NOT EXISTS idx_exp_samples_ts ON exp_samples(ts)'],
    ['idx_exp_samples_room_ts_id', 'CREATE INDEX IF NOT EXISTS idx_exp_samples_room_ts_id ON exp_samples(room_id, ts, id)'],
    ['idx_sessions_room_start', 'CREATE INDEX IF NOT EXISTS idx_sessions_room_start ON live_sessions(room_id, start_ts)'],
    ['idx_live_sessions_open', 'CREATE INDEX IF NOT EXISTS idx_live_sessions_open ON live_sessions(room_id, id DESC) WHERE end_ts IS NULL'],
    ['idx_star_checkins_star_voter', 'CREATE INDEX IF NOT EXISTS idx_star_checkins_star_voter ON star_checkins(star_slug, voter_key, day_key DESC)'],
    ['idx_star_votes_star_voter', 'CREATE INDEX IF NOT EXISTS idx_star_votes_star_voter ON star_votes(star_slug, voter_key)'],
    ['idx_clips_bvid', 'CREATE INDEX IF NOT EXISTS idx_clips_bvid ON clips(star_slug, bvid)'],
    ['idx_clips_star_status', 'CREATE INDEX IF NOT EXISTS idx_clips_star_status ON clips(star_slug, status, featured DESC, created_at DESC)'],
    ['idx_clips_source_status_created', 'CREATE INDEX IF NOT EXISTS idx_clips_source_status_created ON clips(source, status, created_at DESC)'],
    ['idx_clips_up_mid', "CREATE INDEX IF NOT EXISTS idx_clips_up_mid ON clips(up_mid) WHERE up_mid <> ''"],
    ['idx_clips_approved_effective_ts', "CREATE INDEX IF NOT EXISTS idx_clips_approved_effective_ts ON clips((COALESCE(NULLIF(pub_ts, 0), created_at)) DESC) WHERE status = 'approved'"],
    ['idx_bili_watch_ups_enabled', 'CREATE INDEX IF NOT EXISTS idx_bili_watch_ups_enabled ON bili_watch_ups(enabled, id)'],
    ['idx_gallery_star_kind_status', 'CREATE INDEX IF NOT EXISTS idx_gallery_star_kind_status ON gallery_items(star_slug, kind, status, created_at DESC)'],
    ['idx_memes_star_status', 'CREATE INDEX IF NOT EXISTS idx_memes_star_status ON memes(star_slug, status, created_at DESC)'],
    ['idx_wall_star_status', 'CREATE INDEX IF NOT EXISTS idx_wall_star_status ON wall_notes(star_slug, status, pinned DESC, created_at DESC)'],
    ['idx_daily_songs_star', 'CREATE INDEX IF NOT EXISTS idx_daily_songs_star ON daily_songs(star_slug, active DESC, created_at DESC)'],
    ['idx_admin_sessions_exp', 'CREATE INDEX IF NOT EXISTS idx_admin_sessions_exp ON admin_sessions(expires_at)'],
    ['idx_audit_created', 'CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC)'],
    ['idx_banned_ips_exp', 'CREATE INDEX IF NOT EXISTS idx_banned_ips_exp ON banned_ips(expires_at)'],
    ['idx_site_daily_visits_day', 'CREATE INDEX IF NOT EXISTS idx_site_daily_visits_day ON site_daily_visits(day)'],
    ['idx_community_contributors_sort', 'CREATE INDEX IF NOT EXISTS idx_community_contributors_sort ON community_contributors(sort_order ASC, id ASC)'],
    ['idx_member_users_huya_active', 'CREATE UNIQUE INDEX IF NOT EXISTS idx_member_users_huya_active ON member_users(huya_uid) WHERE huya_uid IS NOT NULL AND disabled = 0'],
    ['idx_member_users_ip_created', 'CREATE INDEX IF NOT EXISTS idx_member_users_ip_created ON member_users(ip_hash, created_at DESC)'],
    ['idx_member_sessions_exp', 'CREATE INDEX IF NOT EXISTS idx_member_sessions_exp ON member_sessions(expires_at)'],
    ['idx_member_sessions_mid', 'CREATE INDEX IF NOT EXISTS idx_member_sessions_mid ON member_sessions(member_id)'],
    ['idx_member_huya_codes_active', 'CREATE UNIQUE INDEX IF NOT EXISTS idx_member_huya_codes_active ON member_huya_codes(purpose, code) WHERE used_at = 0'],
    ['idx_member_huya_codes_member', 'CREATE INDEX IF NOT EXISTS idx_member_huya_codes_member ON member_huya_codes(member_id, purpose, created_at DESC)'],
    ['idx_member_huya_codes_reset', "CREATE INDEX IF NOT EXISTS idx_member_huya_codes_reset ON member_huya_codes(challenge_token_hash, created_at DESC) WHERE purpose = 'reset_pw' AND used_at = 0"],
    ['idx_member_wallets_rank', 'CREATE INDEX IF NOT EXISTS idx_member_wallets_rank ON member_wallets(balance DESC, total_earned DESC, updated_at ASC)'],
    ['idx_member_wallet_tx_mid_id', 'CREATE INDEX IF NOT EXISTS idx_member_wallet_tx_mid_id ON member_wallet_transactions(member_id, id DESC)'],
    ['idx_member_cosmetics_member_category', 'CREATE INDEX IF NOT EXISTS idx_member_cosmetics_member_category ON member_cosmetics(member_id, category, equipped)'],
    ['idx_member_exam_history', 'CREATE INDEX IF NOT EXISTS idx_member_exam_history ON member_exam_attempts(member_id, started_at DESC)'],
    ['idx_member_exam_pending', 'CREATE INDEX IF NOT EXISTS idx_member_exam_pending ON member_exam_attempts(member_id, status, started_at DESC)'],
    ['idx_member_exam_completed', "CREATE INDEX IF NOT EXISTS idx_member_exam_completed ON member_exam_attempts(member_id, completed_at DESC) WHERE status = 'completed'"],
    ['idx_daily_quiz_answers_correct', 'CREATE INDEX IF NOT EXISTS idx_daily_quiz_answers_correct ON member_daily_quiz_answers(correct, member_id)'],
    ['idx_quiz_scores_rank', 'CREATE INDEX IF NOT EXISTS idx_quiz_scores_rank ON member_quiz_scores(score DESC, updated_at ASC)'],
    ['idx_quiz_test_rounds_actor', 'CREATE INDEX IF NOT EXISTS idx_quiz_test_rounds_actor ON member_quiz_test_rounds(actor_key, status, created_at DESC)'],
    ['idx_quiz_test_rounds_best', "CREATE INDEX IF NOT EXISTS idx_quiz_test_rounds_best ON member_quiz_test_rounds(member_id, right_count DESC, duration_ms ASC, finished_at ASC, id ASC) WHERE status = 'completed' AND member_id IS NOT NULL"],
    ['idx_quiz_test_rounds_cleanup', "CREATE INDEX IF NOT EXISTS idx_quiz_test_rounds_cleanup ON member_quiz_test_rounds(created_at) WHERE status <> 'completed' OR member_id IS NULL"],
    ['idx_wall_star_member', 'CREATE INDEX IF NOT EXISTS idx_wall_star_member ON wall_notes(star_slug, member_id, created_at DESC) WHERE member_id > 0'],
    ['idx_wall_notes_ip_created', "CREATE INDEX IF NOT EXISTS idx_wall_notes_ip_created ON wall_notes(ip_hash, created_at DESC) WHERE ip_hash <> ''"],
    ['idx_clips_star_member', 'CREATE INDEX IF NOT EXISTS idx_clips_star_member ON clips(star_slug, member_id, created_at DESC) WHERE member_id > 0'],
    ['idx_gallery_star_member', 'CREATE INDEX IF NOT EXISTS idx_gallery_star_member ON gallery_items(star_slug, member_id, created_at DESC) WHERE member_id > 0'],
    ['idx_memes_star_member', 'CREATE INDEX IF NOT EXISTS idx_memes_star_member ON memes(star_slug, member_id, created_at DESC) WHERE member_id > 0'],
    ['idx_media_jobs_pending', "CREATE INDEX IF NOT EXISTS idx_media_jobs_pending ON media_jobs (created_at) WHERE status IN ('pending', 'retry')"],
    ['idx_users_last_seen', 'CREATE INDEX IF NOT EXISTS idx_users_last_seen ON users(last_seen DESC)'],
    ['idx_chats_verify_ts', 'CREATE INDEX IF NOT EXISTS idx_chats_verify_ts ON chats(ts ASC, id ASC) WHERE is_verify = 1'],
  ]);

  if (!skipHeavyIndexes) {
    await ensureIndexesIndividually([
      ['idx_chats_ts_room_uid_nv', 'CREATE INDEX IF NOT EXISTS idx_chats_ts_room_uid_nv ON chats(ts DESC, room_id, uid) WHERE is_verify = 0'],
      ['idx_chats_room_ts_uid_nv', 'CREATE INDEX IF NOT EXISTS idx_chats_room_ts_uid_nv ON chats(room_id, ts, uid) WHERE is_verify = 0'],
      ['idx_chats_uid_ts_nv', 'CREATE INDEX IF NOT EXISTS idx_chats_uid_ts_nv ON chats(uid, ts DESC) WHERE is_verify = 0'],
      ['idx_chats_content_trgm_public', 'CREATE INDEX IF NOT EXISTS idx_chats_content_trgm_public ON chats USING GIN (content gin_trgm_ops) WHERE is_verify = 0'],
      ['idx_gifts_ts_room_uid_amt', 'CREATE INDEX IF NOT EXISTS idx_gifts_ts_room_uid_amt ON gifts(ts DESC, room_id, uid, amount_fen)'],
      ['idx_gifts_room_ts', 'CREATE INDEX IF NOT EXISTS idx_gifts_room_ts ON gifts(room_id, ts)'],
      ['idx_gifts_uid_ts', 'CREATE INDEX IF NOT EXISTS idx_gifts_uid_ts ON gifts(uid, ts DESC)'],
      ['idx_users_nick_trgm', 'CREATE INDEX IF NOT EXISTS idx_users_nick_trgm ON users USING GIN (nick gin_trgm_ops)'],
    ]);
  }
}
