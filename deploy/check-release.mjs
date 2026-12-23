// Sent over stdin to Node inside the API container, including pre-change images.
// Keep self-contained (stdlib only) so rollbacks to older images never fail on imports.
// The public health endpoint keeps its existing semantics for ordinary requests.
import fs from 'node:fs';
import path from 'node:path';

const EXAMPLE_ROOM_IDS = new Set(['100001', '100002']);

export function loadExpectedRooms({
  appDir = process.cwd(),
  dataDir = process.env.DATA_DIR || '',
  env = process.env,
} = {}) {
  const explicit = String(env?.NNCM_CONFIG_PATH || '').trim();
  const candidates = explicit
    ? [path.resolve(explicit)]
    : [
        ...(dataDir ? [path.join(dataDir, 'config.json')] : []),
        path.join(appDir, 'config.json'),
      ];
  const cfgPath = candidates.find((p) => fs.existsSync(p));
  if (!cfgPath) return { ok: false, reason: 'missing-config', rooms: [] };
  try {
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    const list = Array.isArray(raw && raw.rooms) ? raw.rooms : [];
    const rooms = [];
    for (const item of list) {
      const rid = String(item && item.room || '').trim();
      const nick = String(item && item.nick || '').trim();
      if (!rid) continue;
      if (EXAMPLE_ROOM_IDS.has(rid) || nick.startsWith('示例主播')) {
        return { ok: false, reason: 'example-config', rooms: [] };
      }
      rooms.push(rid);
    }
    if (!rooms.length) return { ok: false, reason: 'empty-config', rooms: [] };
    return { ok: true, reason: '', rooms: [...new Set(rooms)] };
  } catch {
    return { ok: false, reason: 'invalid-config', rooms: [] };
  }
}

export async function checkRelease({ health, started, first, now, writes, config }) {
  if (config && !config.ok) return config.reason || 'invalid-config';
  const beat = health?.collector_heartbeat;
  if (!health?.ok || health.status !== 'healthy' || health.collector_ok !== true ||
      !Number.isSafeInteger(beat) || !Number.isFinite(started) ||
      beat < started || beat > now || now - beat >= 120000) return 'stale-heartbeat';
  if (!first) return 'heartbeat:' + beat;
  if (beat <= first) return 'heartbeat-not-advancing';
  return await writes(started) ? 'ready' : 'no-new-writes';
}

export async function hasNewWrites(db, started, expectedRooms = null) {
  // Every running stream should produce fresh samples even without any chats.
  // During quiet hours an actual room metadata update is sufficient.
  if (Array.isArray(expectedRooms)) {
    const rooms = [...new Set(expectedRooms.map((r) => String(r || '').trim()).filter(Boolean))];
    if (!rooms.length || rooms.some((r) => EXAMPLE_ROOM_IDS.has(r))) return false;
    const row = await db.qGet(`
      SELECT EXISTS (
        SELECT 1 FROM rooms r
        WHERE r.room_id = ANY($2::text[]) AND r.updated_at >= $1
          AND COALESCE(r.nick, '') NOT LIKE '示例主播%'
      ) AND (
        NOT EXISTS (
          SELECT 1 FROM rooms
          WHERE room_id = ANY($2::text[]) AND updated_at >= $1 AND live_status = 'ON'
        )
        OR EXISTS (SELECT 1 FROM chats WHERE room_id = ANY($2::text[]) AND ts >= $1)
        OR EXISTS (SELECT 1 FROM gifts WHERE room_id = ANY($2::text[]) AND ts >= $1)
        OR EXISTS (SELECT 1 FROM online_samples WHERE room_id = ANY($2::text[]) AND ts >= $1)
      ) AS ok`, started, rooms);
    return row?.ok === true;
  }
  const row = await db.qGet(`
    SELECT EXISTS (
      SELECT 1 FROM rooms r
      WHERE r.updated_at >= $1
        AND r.room_id NOT IN ('100001', '100002')
        AND COALESCE(r.nick, '') NOT LIKE '示例主播%'
    ) AND (
      NOT EXISTS (
        SELECT 1 FROM rooms
        WHERE updated_at >= $1 AND live_status='ON'
          AND room_id NOT IN ('100001', '100002')
          AND COALESCE(nick, '') NOT LIKE '示例主播%'
      )
      OR EXISTS (SELECT 1 FROM chats WHERE ts >= $1)
      OR EXISTS (SELECT 1 FROM gifts WHERE ts >= $1)
      OR EXISTS (SELECT 1 FROM rooms r WHERE EXISTS (
        SELECT 1 FROM online_samples s WHERE s.room_id=r.room_id AND s.ts >= $1
      ))
    ) AS ok`, started);
  return row?.ok === true;
}

if (process.argv[1] === '-') {
  const timer = setTimeout(()=>process.exit(1), 8000);
  try {
    const config = loadExpectedRooms();
    const response = await fetch('http://127.0.0.1:3210/api/health', { signal:AbortSignal.timeout(4000) });
    if (!response.ok) throw Error();
    const health = await response.json();
    console.log(await checkRelease({
      health, started:Date.parse(process.argv[2]), first:Number(process.argv[3]), now:Date.now(), config,
      async writes(started) {
        const {createDbPool} = await import('./db.mjs');
        const db = createDbPool({max:1});
        try { return await hasNewWrites(db, started, config.rooms); }
        finally { await db.pool.end(); }
      }
    }));
  } catch {
    console.error('[deploy] health or database probe failed');
    process.exitCode=1;
  } finally {
    clearTimeout(timer);
  }
}
