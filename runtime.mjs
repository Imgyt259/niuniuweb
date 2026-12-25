import { monitorEventLoopDelay } from 'node:perf_hooks';

// Fixed labels only. Never pass a URL, SQL text, cache key or a user id as a metric name.
const windowStats = new Map();
const slow = new Set();
const networkCodes = new Set(['ECONNRESET','ECONNREFUSED','ETIMEDOUT','EPIPE','ENOTFOUND','EAI_AGAIN','EHOSTUNREACH','ENETUNREACH']);
const errorNames = new Set(['TypeError','RangeError','SyntaxError','AbortError','TimeoutError']);
export function errorCode(err) {
  const code = err?.code;
  if (typeof code === 'string' && (/^(?:[0-9]{2}|[A-Z][0-9]|XX)[A-Z0-9]{3}$/.test(code) || networkCodes.has(code))) return code;
  return errorNames.has(err?.name) ? err.name : 'unknown';
}
export function observe(name, ms = 0, pending = 0) {
  let m = windowStats.get(name);
  if (!m) {
    m = { n:0, totalMs:0, maxMs:0, maxWaiting:0, buckets:[0,0,0,0,0] };
    windowStats.set(name, m);
  }
  const elapsed = Math.round(ms);
  m.n++;
  m.totalMs += elapsed;
  m.maxMs = Math.max(m.maxMs, elapsed);
  m.maxWaiting = Math.max(m.maxWaiting, pending);
  m.buckets[elapsed < 10 ? 0 : elapsed < 100 ? 1 : elapsed < 500 ? 2 : elapsed < 2000 ? 3 : 4]++;
}

export function drainMetrics() {
  const result = Object.fromEntries(windowStats);
  windowStats.clear();
  slow.clear();
  return result;
}

let elHistogram = null;
let lastElSnapshot = null;
let activeMetricsTimer = null;

function roundMs2(ns) {
  if (!Number.isFinite(ns) || ns < 0) return 0;
  return Math.round((ns / 1e6) * 100) / 100;
}

function readHistogramSnapshot(h) {
  if (!h || !h.count) return null;
  return {
    min_ms: roundMs2(h.min),
    mean_ms: roundMs2(h.mean),
    p50_ms: roundMs2(h.percentile(50)),
    p95_ms: roundMs2(h.percentile(95)),
    p99_ms: roundMs2(h.percentile(99)),
    max_ms: roundMs2(h.max),
    samples: h.count,
  };
}

export function getEventLoopSnapshot() {
  const live = readHistogramSnapshot(elHistogram);
  if (live) return { ...live, enabled: true };
  if (lastElSnapshot) return { ...lastElSnapshot, enabled: Boolean(elHistogram) };
  return {
    min_ms: 0,
    mean_ms: 0,
    p50_ms: 0,
    p95_ms: 0,
    p99_ms: 0,
    max_ms: 0,
    samples: 0,
    enabled: Boolean(elHistogram),
  };
}

export function stopMetrics(timer = activeMetricsTimer) {
  if (timer && typeof timer.stop === 'function') {
    timer.stop();
    return;
  }
  if (timer) clearInterval(timer);
  if (elHistogram) {
    try { elHistogram.disable(); } catch {}
    elHistogram = null;
  }
  if (timer === activeMetricsTimer) activeMetricsTimer = null;
}

export function startMetrics(service, log, intervalMs = 60000) {
  if (elHistogram) {
    try { elHistogram.disable(); } catch {}
    elHistogram = null;
  }
  const histogram = monitorEventLoopDelay({ resolution: 20 });
  histogram.enable();
  elHistogram = histogram;
  const timer = setInterval(() => {
    const snap = readHistogramSnapshot(histogram);
    if (snap) {
      lastElSnapshot = { ...snap, sampledAt: Date.now() };
      observe('event_loop.p99', snap.p99_ms);
    }
    histogram.reset();
    log('[runtime] ' + JSON.stringify({ service, metrics: drainMetrics() }));
  }, intervalMs).unref();
  const stop = () => {
    clearInterval(timer);
    try { histogram.disable(); } catch {}
    if (elHistogram === histogram) elHistogram = null;
    if (activeMetricsTimer === timer) activeMetricsTimer = null;
  };
  timer.stop = stop;
  timer[Symbol.dispose] = stop;
  activeMetricsTimer = timer;
  return timer;
}

const routes = new Set(('overview highlights highlights/replay health attendance digest pk consumers group/gifters users chats/search member/ledger cosmos/home cosmos/clips').split(' '));
export function traceRequest(path, res, log) {
  const name = path.replace(/^\/api\//,'');
  const route = routes.has(name) ? name :
    /^(room|consumer|user|cosmos\/star)\/[^/]+$/.exec(name)?.[1] || 'other';
  const started = performance.now();
  res.once('close', () => {
    const ms = performance.now() - started;
    const status = res.writableFinished ? res.statusCode : 499;
    observe('http.' + route + '.' + status, ms);
    if (ms >= 500 && !slow.has(route)) {
      slow.add(route);
      log('[slow] ' + JSON.stringify({route,status,ms:Math.round(ms)}));
    }
  });
  return route;
}

// The flight itself acts as a generation token. A cleared flight may finish, but
// cannot overwrite a newer value or remove a newer flight.
export class SnapshotCache {
  #values = new Map();
  #flights = new Map();
  #retry = new Map();
  constructor(label, max, retryMs = 0) { this.label = label; this.max = max; this.retryMs = retryMs; }
  clear() { this.#values.clear(); this.#flights.clear(); this.#retry.clear(); }
  delete(key) { this.#values.delete(key); this.#flights.delete(key); this.#retry.delete(key); }
  deletePrefix(prefix) {
    for (const map of [this.#values, this.#flights, this.#retry]) {
      for (const key of map.keys()) if (key.startsWith(prefix)) map.delete(key);
    }
  }
  getSync(key) {
    const now = Date.now();
    const entry = this.#values.get(key);
    if (entry && entry.until > now && entry.exp > now) {
      this.#values.delete(key);
      this.#values.set(key, entry);
      observe(this.label + '.hit');
      return entry.value;
    }
    return undefined;
  }
  get(key, ttl, build, { stale = 0, sourceTime, hardUntil, graceMs = 0 } = {}) {
    const now = Date.now();
    const entry = this.#values.get(key);
    if (entry && entry.until > now) {
      this.#values.delete(key);
      this.#values.set(key,entry);
      if (entry.exp > now) {
        observe(this.label+'.hit');
        return Promise.resolve(entry.value);
      }
      observe(this.label+'.stale');
      const refreshing = this.#refresh(key,ttl,stale,build,sourceTime,hardUntil).catch(() => entry.value);
      // One-poll-per-TTL clients should see a fast refresh without waiting on a slow one.
      if (graceMs && entry.until - now > graceMs) {
        let timer;
        const fallback = new Promise(resolve => {
          timer = setTimeout(() => resolve(entry.value), graceMs);
        });
        return Promise.race([refreshing, fallback]).finally(() => clearTimeout(timer));
      }
      return Promise.resolve(entry.value);
    }
    return this.#refresh(key,ttl,stale,build,sourceTime,hardUntil);
  }
  #refresh(key,ttl,stale,build,sourceTime,hardUntil) {
    const failure = this.#retry.get(key);
    if (failure && failure.until > Date.now()) {
      observe(this.label+'.backoff');
      return Promise.reject(failure.error);
    }
    if (failure) this.#retry.delete(key);
    if (this.#flights.has(key)) {
      observe(this.label+'.joined');
      return this.#flights.get(key);
    }
    const start = performance.now();
    const flight = Promise.resolve().then(build).then(value => {
      if (value != null && this.#flights.get(key) === flight) {
        const exp = (sourceTime?.(value) ?? Date.now()) + ttl;
        const until = Math.min(exp + stale, hardUntil?.(value) ?? Infinity);
        this.#values.delete(key);
        if (this.#values.size >= this.max) this.#values.delete(this.#values.keys().next().value);
        this.#values.set(key, { value, exp, until });
      }
      return value;
    }).catch(err => {
      observe(this.label+'.failed');
      if (this.retryMs && this.#flights.get(key) === flight) {
        if (this.#retry.size >= this.max) this.#retry.delete(this.#retry.keys().next().value);
        this.#retry.set(key,{ until:Date.now()+this.retryMs, error:err });
      }
      throw err;
    }).finally(() => {
      observe(this.label+'.refresh',performance.now()-start);
      if (this.#flights.get(key) === flight) this.#flights.delete(key);
    });
    this.#flights.set(key,flight);
    return flight;
  }
}

export function queueMonitor(log) {
  let lastSummary = Date.now();
  let failures = 0, lastSuccess = null, slowSamples = 0, alarm = false, peak = 0;
  let drops = {}, retries = {}, duration = 0;
  return {
    result(ms, success, retried = {}, lost = {}) {
      duration = Math.round(ms);
      observe('flush.' + (success ? 'ok' : 'failed'), ms);
      if (success) { failures = 0; lastSuccess = Date.now(); }
      else failures++;
      for (const [k,count] of Object.entries(retried)) retries[k] = (retries[k] || 0) + count;
      for (const [k,count] of Object.entries(lost)) {
        if (count && !drops[k]) log('[queue-drop] '+JSON.stringify({type:k,count}));
        if (count) { alarm = true; drops[k] = (drops[k] || 0) + count; }
      }
      if (failures === 2 && !alarm) { alarm = true; log('[queue-alert] consecutive failures'); }
    },
    sample(pending,inFlight,oldest) {
      const age = oldest ? Math.max(0, Date.now()-oldest) : 0;
      peak = Math.max(peak,age);
      slowSamples = age > 5000 ? slowSamples+1 : 0;
      const recovered = alarm && !failures && !slowSamples;
      if (slowSamples >= 2 && !alarm) { alarm = true; log('[queue-alert] delayed writes'); }
      if (!recovered && Date.now()-lastSummary < 60000) return;
      lastSummary = Date.now();
      log((recovered ? '[queue-recovered] ' : '[queue] ') + JSON.stringify({
        pending, inFlight, age, peak, duration, lastSuccess, failures, retries, drops
      }));
      if (recovered || (!alarm && !failures && !slowSamples)) {
        drops = {}; retries = {}; peak = 0; alarm = false;
      }
    }
  };
}

function nextDayStartMs(persisted, dayMs) {
  if (typeof persisted === 'number' && Number.isFinite(persisted)) {
    return (persisted + 1) * dayMs;
  }
  const str = String(persisted ?? '').trim();
  if (!str) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
  if (m) {
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + 1, 12, 0, 0, 0).getTime();
  }
  if (/^\d+$/.test(str)) {
    return (Number(str) + 1) * dayMs;
  }
  return null;
}

// One pending entry per kind, in trigger order. A late timer cannot overlap
// maintenance already in progress, or permanently suppress the other kind.
export function maintenanceQueue({
  cleanup,
  rollup,
  formatDay,
  log,
  running,
  getFinalizedDay,
  setFinalizedDay,
  paceMs = 0,
}) {
  const waiting = new Set();
  let active = null;
  const day = 86400000;
  let nextFinal = Date.now() - day;
  let initialized = typeof getFinalizedDay !== 'function';
  const pauseMs = Number.isFinite(paceMs) && paceMs > 0 ? paceMs : 0;

  async function ensureInitialized() {
    if (initialized) return;
    const persisted = await getFinalizedDay();
    const resumed = nextDayStartMs(persisted, day);
    nextFinal = resumed != null ? resumed : (Date.now() - day);
    initialized = true;
  }

  async function updateDays() {
    if (!initialized) await ensureInitialized();
    const today = formatDay(Date.now());
    let finalizedInCycle = 0;
    while (running() && formatDay(nextFinal) < today) {
      if (finalizedInCycle > 0 && pauseMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, pauseMs));
        if (!running()) return;
      }
      const targetDay = formatDay(nextFinal);
      await rollup(targetDay);
      if (typeof setFinalizedDay === 'function') {
        await setFinalizedDay(targetDay);
      }
      nextFinal += day;
      finalizedInCycle++;
    }
    if (running()) {
      if (finalizedInCycle > 0 && pauseMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, pauseMs));
        if (!running()) return;
      }
      await rollup(today);
    }
    if (formatDay(Date.now()) !== today) waiting.add('rollup');
  }
  async function drain() {
    while (running() && waiting.size) {
      const kind = waiting.values().next().value;
      waiting.delete(kind);
      try {
        if (kind === 'cleanup') await cleanup();
        else await updateDays();
      } catch (err) {
        log('[' + kind + '] failed, retry next cycle: ' + errorCode(err));
      }
    }
  }
  return kind => {
    if (!running()) return;
    waiting.add(kind);
    if (!active) active = drain().finally(() => { active = null; });
    return active;
  };
}
