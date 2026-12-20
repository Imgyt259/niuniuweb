// 背景音乐：默认关，点开以后才下载。和环境音各管各的，可以同时开。
(() => {
  // ================= 配置：改这里就行 =================
  const tracks = {summer: 'day', sea: 'day', sunset: 'day', night: 'night', christmas: 'christmas'};
  const HALL = 'night';   // 蝶境大厅
  const LEVEL = .35;      // 平时的音量
  const WHISPER = .25;    // 桌宠说话时压到平时的几成
  const FADE = 2;         // 换曲子时淡入淡出几秒
  // ===================================================
  const KEY = 'bangbang.music';
  const root = document.documentElement, hall = document.querySelector('#overture');
  const buttons = document.querySelectorAll('#music,#hall-music');
  let on = false, context, master, whisper, current, loading = '', rest;
  try { on = localStorage.getItem(KEY) === '1'; } catch {}

  const wanted = () => hall.open ? HALL : tracks[root.dataset.theme];
  function label() {
    const title = (on ? '关闭' : '开启') + '背景音乐';
    for (const b of buttons) { b.title = title; b.setAttribute('aria-label', title); b.setAttribute('aria-pressed', on); }
  }
  function ramp(gain, to, seconds) {
    const t = context.currentTime, from = gain.value;
    gain.cancelScheduledValues(t);
    gain.setValueAtTime(from, t);
    gain.linearRampToValueAtTime(to, t + seconds);
  }
  // 自己取文件再解码，不依赖服务器给的文件类型。按 32kHz 解码，省手机内存，这几首听不出差别
  async function load(key) {
    const answer = await fetch('/stars/bangbang/assets/bgm/bgm-' + key + '.m4a?v=1');
    if (!answer.ok) throw Error(answer.status);
    const bytes = await answer.arrayBuffer();
    let decoder = context;
    try { decoder = new OfflineAudioContext(2, 1, 32000); } catch {}
    return new Promise((done, fail) => decoder.decodeAudioData(bytes, done, fail));
  }
  function leave(track, seconds) {
    ramp(track.gain.gain, 0, seconds);
    track.source.stop(context.currentTime + seconds + .1);
    track.source.onended = () => { track.gain.disconnect(); track.source.buffer = null; };
  }
  // 同一首就接着放；要换时旧的先放着，新的准备好了再交叉淡入
  async function tune() {
    const key = wanted();
    if (!on || !context || current?.key === key || loading === key) return;
    loading = key;
    try {
      const buffer = await load(key);
      if (loading !== key) return;
      loading = '';
      if (!on || wanted() !== key) return tune();
      const source = context.createBufferSource(), gain = context.createGain();
      source.buffer = buffer;
      source.loop = true;
      gain.gain.value = 0;
      source.connect(gain).connect(whisper);
      source.start();
      if (current) leave(current, FADE);
      ramp(gain.gain, 1, FADE);
      current = {key, source, gain};
    } catch {
      if (loading !== key) return;
      loading = '';
      if (current) return;
      set(false);
      const toast = document.getElementById('bbToast');
      toast.textContent = '背景音乐暂时放不出来';
      toast.hidden = false;
      setTimeout(() => toast.hidden = true, 3000);
    }
  }
  // 浏览器要求先有一次点击才能出声，所以只在点击里调用
  function wake() {
    if (!on || document.hidden) return;
    if (!context) {
      context = new AudioContext();
      master = context.createGain();
      whisper = context.createGain();
      master.gain.value = 0;
      whisper.connect(master).connect(context.destination);
      ramp(master.gain, LEVEL, .1);
    }
    if (context.state !== 'running') context.resume().catch(() => {});
    tune();
  }
  function set(value) {
    on = value;
    try { localStorage.setItem(KEY, on ? '1' : '0'); } catch {}
    label();
    clearTimeout(rest);
    if (on) {
      wake();
      ramp(master.gain, LEVEL, .6);
    } else if (context) {
      loading = '';
      ramp(master.gain, 0, .5);
      // 停在原处，再打开时接着放
      rest = setTimeout(() => { if (!on) context.suspend(); }, 650);
    }
  }
  for (const b of buttons) b.addEventListener('click', () => {
    try { set(!on); } catch { on = false; label(); }
  });
  // 上次开着的人：这次第一下点击后再下载、出声
  for (const type of ['pointerup', 'keydown']) document.addEventListener(type, event => {
    if (on && !event.target.closest?.('#music,#hall-music') && context?.state !== 'running') wake();
  }, {passive: true});
  document.addEventListener('bangbang:voice', event => {
    whisper?.gain.setTargetAtTime(event.detail ? WHISPER : 1, context.currentTime, event.detail ? .08 : .4);
  });
  // 切到别的标签页或锁屏就停住，回来继续
  document.addEventListener('visibilitychange', () => {
    if (!context) return;
    if (document.hidden) context.suspend(); else if (on) { context.resume().catch(() => {}); tune(); }
  });
  const watch = new MutationObserver(tune);
  watch.observe(root, {attributes: true, attributeFilter: ['data-theme']});
  watch.observe(hall, {attributes: true, attributeFilter: ['open']});
  label();
})();
