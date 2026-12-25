import { AsyncLocalStorage } from 'node:async_hooks';
import { observe } from './runtime.mjs';

export class AnalysisBusy extends Error {
  constructor(reason) {
    super('analytics temporarily unavailable');
    observe('analysis.' + reason);
  }
}

const context = new AsyncLocalStorage();

class Slots {
  active = 0;
  waiting = [];
  constructor(limit) { this.limit = limit; }

  async enter(capacity, waitMs) {
    if (this.active < this.limit) {
      this.active++;
      return;
    }
    if (this.waiting.length >= capacity) throw new AnalysisBusy('full');
    await new Promise((resolve,reject) => {
      const admit = () => { clearTimeout(timer); resolve(); };
      const timer = setTimeout(() => {
        this.waiting.splice(this.waiting.indexOf(admit),1);
        reject(new AnalysisBusy('waitTimeout'));
      }, waitMs);
      this.waiting.push(admit);
    });
  }

  leave() {
    const next = this.waiting.shift();
    if (next) next();
    else this.active--;
  }
}

function remaining(scope) {
  const ms = Math.floor(scope.deadline - performance.now());
  if (scope.closed || ms < 1) throw new AnalysisBusy('deadline');
  return ms;
}

// Admission is outside the connection pool. Only cache builders enter here.
// Shared subqueries are created *after* admission, never queued as new jobs.
const defaults = { concurrency:2, capacity:8, queueMs:5000 };

export function analysisOptionsFromEnv(env) {
  function integer(name, fallback, min, max) {
    const value = env[name];
    if (value == null || value === '') return fallback;
    if (!/^\d+$/.test(value) || Number(value)<min || Number(value)>max) {
      throw new RangeError(name + ' must be an integer between ' + min + ' and ' + max);
    }
    return Number(value);
  }
  return {
    concurrency:integer('NNCM_ANALYSIS_CONCURRENCY',defaults.concurrency,1,2),
    capacity:integer('NNCM_ANALYSIS_CAPACITY',defaults.capacity,0,32),
    queueMs:integer('NNCM_ANALYSIS_QUEUE_MS',defaults.queueMs,100,8000),
  };
}

export function analysisGate(options = {}) {
  const { concurrency, capacity, queueMs, dualLane = false } = { ...defaults, ...options };
  const heavyTasks = new Slots(concurrency);
  const fastTasks = dualLane ? new Slots(Math.min(4, Math.max(2, concurrency * 2))) : heavyTasks;
  return async function run(build, { long = false, optional = false,
    statementMs = long ? 15000 : (dualLane ? 3000 : 5000),
    totalMs = long ? 30000 : 10000 } = {}) {
    if (context.getStore()) return build();
    const tasks = dualLane && !long ? fastTasks : heavyTasks;
    const start = performance.now();
    await tasks.enter(optional ? 0 : capacity, Math.min(queueMs, totalMs));
    const scope = { deadline: start + totalMs, statementMs, sql: new Slots(2), pending: new Set(), resources: new Map(), closed: false };
    try {
      observe('analysis.wait', performance.now() - start, tasks.waiting.length);
      remaining(scope);
      const result = await context.run(scope, build);
      remaining(scope);
      return result;
    } finally {
      // Promise.all may fail while a sibling statement is still running.
      scope.closed = true;
      await Promise.allSettled([...scope.pending]);
      try { await Promise.all([...scope.resources.values()].map(resource => resource.close())); }
      finally { tasks.leave(); }
      observe('analysis.task', performance.now() - start);
    }
  };
}

export function withReadBudget(read, maxConnections = 2) {
  const scope = context.getStore();
  if (!scope) return read();
  scope.sql.limit = Math.min(scope.sql.limit, maxConnections);
  const job = (async () => {
    await scope.sql.enter(Infinity,remaining(scope));
    try {
      remaining(scope);
      return await read(() => Math.min(scope.statementMs,remaining(scope)), scope.resources);
    } finally {
      scope.sql.leave();
    }
  })();
  scope.pending.add(job);
  return job.finally(() => scope.pending.delete(job));
}

export const runAnalysis = analysisGate({ ...analysisOptionsFromEnv(process.env), dualLane: true });
