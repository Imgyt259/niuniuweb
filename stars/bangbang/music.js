// 背景音乐：在大厅点照片进主页时自动开，手动关过的人不再自动放；没开之前不下载。和环境音各管各的，可以同时开。
(() => {
  // ================= 配置：改这里就行 =================
  const tracks = {summer: 'day', sea: 'day', sunset: 'day', night: 'night', christmas: 'christmas'};
  const HALL = 'night';   // 蝶境大厅
  const LEVEL = .35;      // 平时的音量
  const WHISPER = .25;    // 桌宠说话时压到平时的几成
  const FADE = 2;         // 换曲子时淡入淡出几秒
  const RISE = 3;         // 自动开时从无到有几秒
  // ===================================================
  const KEY = 'bangbang.music';
  const root = document.documentElement, hall = document.querySelector('#overture');
  const buttons = document.querySelectorAll('#music,#hall-music');
  let on = false, refused = false, entering = false, unlocked = false;
  let current = null, pending = null, loading = '', rest = 0, fadeRaf = 0;
  const leaving = [];
  const master = {val: 0, from: 0, to: 0, t0: 0, dur: 0};
  const duck = {val: 1, from: 1, to: 1, t0: 0, dur: 0};
  try {
    const saved = localStorage.getItem(KEY);
    on = saved === '1';
    refused = saved === '0'; // 手动关过
  } catch {}

  // 自动开的时候等转场走完，直接放首页那一首，不先下载大厅的
  const wanted = () => !hall.open ? tracks[root.dataset.theme]
    : entering && hall.dataset.state !== 'idle' ? '' : HALL;
  function label() {
    const title = (on ? '关闭' : '开启') + '背景音乐';
    for (const b of buttons) { b.title = title; b.setAttribute('aria-label', title); b.setAttribute('aria-pressed', on); }
  }
  function releaseAudio(el) {
    if (!el) return;
    try { el.pause(); } catch {}
    el.removeAttribute('src');
  }
  function setRamp(env, to, seconds) {
    env.from = env.val;
    env.to = to;
    env.t0 = performance.now();
    env.dur = Math.max(0, seconds * 1000);
    if (!env.dur) env.val = to;
    scheduleFade();
  }
  function stepEnv(env, now) {
    if (!env.dur) { env.val = env.to; return false; }
    const p = Math.min(1, Math.max(0, (now - env.t0) / env.dur));
    env.val = env.from + (env.to - env.from) * p;
    if (p >= 1) { env.dur = 0; env.val = env.to; return false; }
    return true;
  }
  function applyVolumes(now) {
    let active = false;
    active = stepEnv(master, now) || active;
    active = stepEnv(duck, now) || active;
    if (current) {
      active = stepEnv(current.env, now) || active;
      try { current.el.volume = Math.max(0, Math.min(1, current.env.val * master.val * duck.val)); } catch {}
    }
    for (let i = leaving.length - 1; i >= 0; i--) {
      const tr = leaving[i];
      const moving = stepEnv(tr.env, now);
      try { tr.el.volume = Math.max(0, Math.min(1, tr.env.val * master.val * duck.val)); } catch {}
      if (!moving && tr.env.val <= 0.001) {
        releaseAudio(tr.el);
        leaving.splice(i, 1);
      } else {
        active = true;
      }
    }
    return active;
  }
  function tickFade(now) {
    fadeRaf = 0;
    if (document.hidden) return;
    if (applyVolumes(now)) fadeRaf = requestAnimationFrame(tickFade);
  }
  function scheduleFade() {
    if (document.hidden) return;
    if (applyVolumes(performance.now()) && !fadeRaf) fadeRaf = requestAnimationFrame(tickFade);
  }
  function stopFade() {
    if (fadeRaf) { cancelAnimationFrame(fadeRaf); fadeRaf = 0; }
  }
  function abortPending() {
    loading = '';
    if (pending) {
      releaseAudio(pending);
      pending = null;
    }
  }
  function leave(track, seconds) {
    leaving.push(track);
    setRamp(track.env, 0, seconds);
  }
  function showLoadError() {
    set(false, false);
    const toast = document.getElementById('bbToast');
    if (!toast) return;
    toast.textContent = '背景音乐暂时放不出来';
    toast.hidden = false;
    setTimeout(() => toast.hidden = true, 3000);
  }
  // 流式 <audio preload="none"> 播放，避免整首解码成几十 MB PCM 内存；同一首就接着放，换曲交叉淡入
  async function tune() {
    const key = wanted();
    if (!on || !unlocked || document.hidden || !key || current?.key === key || loading === key) return;
    abortPending();
    loading = key;
    const el = new Audio();
    el.preload = 'none';
    el.loop = true;
    el.volume = 0;
    el.src = '/stars/bangbang/assets/bgm/bgm-' + key + '.m4a?v=1';
    pending = el;
    try {
      await el.play();
      if (loading !== key || pending !== el) { releaseAudio(el); return; }
      loading = '';
      pending = null;
      if (!on || document.hidden || wanted() !== key) {
        releaseAudio(el);
        if (on && !document.hidden) tune();
        return;
      }
      if (current) {
        if (current.el.paused) releaseAudio(current.el);
        else leave(current, FADE);
      }
      const env = {val: 0, from: 0, to: 0, t0: 0, dur: 0};
      current = {key, el, env};
      setRamp(env, 1, entering ? RISE : FADE);
      entering = false;
    } catch (err) {
      if (pending === el) pending = null;
      releaseAudio(el);
      if (loading !== key) return;
      loading = '';
      if (err && err.name === 'NotAllowedError') { unlocked = false; return; }
      if (err && err.name === 'AbortError') return;
      if (current) return;
      showLoadError();
    }
  }
  // 浏览器要求先有一次点击才能出声，所以只在点击里调用
  function wake() {
    if (!on || document.hidden) return;
    unlocked = true;
    setRamp(master, LEVEL, master.val ? .6 : .1);
    if (current && current.key === wanted()) {
      current.el.play().catch(err => {
        if (err && err.name === 'NotAllowedError') unlocked = false;
      });
    } else {
      tune();
    }
  }
  // 只有访客自己点的开关才记下来
  function set(value, remember = true) {
    on = value;
    if (remember) {
      refused = !on;
      entering = false;
      try { localStorage.setItem(KEY, on ? '1' : '0'); } catch {}
    }
    label();
    clearTimeout(rest);
    if (on) {
      wake();
      setRamp(master, LEVEL, .6);
    } else {
      abortPending();
      setRamp(master, 0, .5);
      // 停在原处，再打开时接着放
      rest = setTimeout(() => {
        if (on) return;
        stopFade();
        if (current) { try { current.el.pause(); } catch {} }
        while (leaving.length) releaseAudio(leaving.pop().el);
      }, 650);
    }
  }
  for (const b of buttons) b.addEventListener('click', () => {
    try { set(!on); } catch { on = false; label(); }
  });
  // 点大厅里的照片进来：这一下就是点击，可以出声
  document.addEventListener('hall-enter', () => {
    if (on || refused || dayCycle.thrifty || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    entering = true;
    try { set(true, false); } catch { on = entering = false; label(); }
  });
  // 上次开着的人：这次第一下点击后再下载、出声
  for (const type of ['pointerup', 'keydown']) document.addEventListener(type, event => {
    if (on && !event.target.closest?.('#music,#hall-music') && (!unlocked || current?.el.paused)) wake();
  }, {passive: true});
  document.addEventListener('bangbang:voice', event => {
    setRamp(duck, event.detail ? WHISPER : 1, event.detail ? .08 : .4);
  });
  // 切到别的标签页或锁屏就停住，回来继续
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopFade();
      abortPending();
      if (current) { try { current.el.pause(); } catch {} }
      while (leaving.length) releaseAudio(leaving.pop().el);
    } else if (on && unlocked) {
      if (current && current.key === wanted()) {
        current.el.play().catch(err => {
          if (err && err.name === 'NotAllowedError') unlocked = false;
        });
        scheduleFade();
      } else {
        tune();
      }
    }
  });
  const watch = new MutationObserver(tune);
  watch.observe(root, {attributes: true, attributeFilter: ['data-theme']});
  watch.observe(hall, {attributes: true, attributeFilter: ['open', 'data-state']});
  label();
})();
