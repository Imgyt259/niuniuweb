import fs from 'node:fs';
import path from 'node:path';

export const EXAMPLE_ROOM_IDS = new Set(['100001', '100002']);

export function isExampleRoom(room) {
  if (!room || typeof room !== 'object') return false;
  const rid = String(room.room ?? '').trim();
  const nick = String(room.nick ?? '').trim();
  return EXAMPLE_ROOM_IDS.has(rid) || nick.startsWith('示例主播');
}

export function isProductionMode(env = process.env) {
  return String(env?.NODE_ENV || '').trim().toLowerCase() === 'production';
}

export function resolveConfigPath({
  appDir,
  dataDir = '',
  env = process.env,
  production = isProductionMode(env),
} = {}) {
  const explicit = String(env?.NNCM_CONFIG_PATH || '').trim();
  if (explicit) {
    const resolved = path.resolve(explicit);
    if (!fs.existsSync(resolved)) {
      throw new Error(`NNCM_CONFIG_PATH not found: ${resolved}`);
    }
    return { path: resolved, source: 'env', isExample: false };
  }

  const candidates = [];
  if (dataDir) candidates.push({ path: path.join(dataDir, 'config.json'), source: 'data' });
  if (appDir) candidates.push({ path: path.join(appDir, 'config.json'), source: 'app' });

  for (const c of candidates) {
    if (fs.existsSync(c.path)) {
      return { path: c.path, source: c.source, isExample: false };
    }
  }

  if (production) {
    const checked = candidates.map((c) => c.path).join(', ');
    throw new Error(`missing production config.json (checked: ${checked || 'none'})`);
  }

  const examplePath = path.join(appDir || process.cwd(), 'config.example.json');
  return { path: examplePath, source: 'example', isExample: true };
}

export function loadRoomsConfig(opts = {}) {
  const env = opts.env || process.env;
  const production = opts.production ?? isProductionMode(env);
  const resolved = resolveConfigPath({ ...opts, env, production });
  const raw = JSON.parse(fs.readFileSync(resolved.path, 'utf8'));
  const list = Array.isArray(raw && raw.rooms) ? raw.rooms : [];
  const rooms = list.filter((r) => r && String(r.room ?? '').trim());

  if (production) {
    if (!rooms.length) {
      throw new Error(`production config has no valid rooms: ${resolved.path}`);
    }
    const bad = rooms.filter(isExampleRoom);
    if (bad.length) {
      const ids = bad.map((r) => String(r.room ?? '').trim()).join(',');
      throw new Error(`production config contains example placeholder rooms (${ids}): ${resolved.path}`);
    }
  }

  return { ...resolved, rooms };
}
