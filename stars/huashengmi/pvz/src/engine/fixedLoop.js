// 花生米大战僵尸 · 固定逻辑步长时钟（更新与绘制解耦，支持 30/60/120Hz 一致性与后台时差清空）

export const DEFAULT_FIXED_DT = 1 / 60; // 精确整除 30/60/120fps 与 50ms 合成帧 (3 步 = 50ms)
export const DEFAULT_MAX_ACCUM = 0.25; // 单帧最大积压 250ms（最多 15 步），防止低帧率雪崩

export function createFixedStepClock({
  fixedDt = DEFAULT_FIXED_DT,
  maxAccum = DEFAULT_MAX_ACCUM,
  onStep,
  onRender,
}) {
  let accumulator = 0;
  let lastTs = 0;
  let paused = false;

  function resetClock() {
    lastTs = 0;
    accumulator = 0;
  }

  function setPaused(flag) {
    const next = Boolean(flag);
    if (paused && !next) {
      // 从暂停/后台恢复时清空后台时差
      resetClock();
    }
    paused = next;
  }

  function tick(ts) {
    if (paused) {
      lastTs = 0;
      return 0;
    }
    if (!lastTs) {
      lastTs = ts;
      onRender?.();
      return 0;
    }
    const rawDt = Math.max(0, (ts - lastTs) / 1000);
    lastTs = ts;
    accumulator = Math.min(maxAccum, accumulator + rawDt);

    let steps = 0;
    while (accumulator + 1e-9 >= fixedDt) {
      accumulator -= fixedDt;
      if (accumulator < 0) accumulator = 0;
      onStep?.(fixedDt);
      steps++;
      if (paused) {
        resetClock();
        break;
      }
    }
    onRender?.();
    return steps;
  }

  return {
    tick,
    resetClock,
    setPaused,
    getAccumulator: () => accumulator,
  };
}
