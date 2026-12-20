// Local synthesis only. No audio or network activity until the listener opts in.
(() => {
  const button = document.querySelector('#ambience');
  const root = document.documentElement;
  const scenes = {
    summer: {name:'晨风与鸟鸣', low:420, high:2300, period:6, gain:.085},
    sea: {name:'海浪拍岸', low:120, high:2600, period:8, gain:.16},
    sunset: {name:'黄昏潮汐', low:95, high:1050, period:11, gain:.145},
    christmas: {name:'冬夜松林', low:180, high:1250, period:10, gain:.055},
    night: {name:'窗边细雨', low:480, high:6500, period:4, gain:.075}
  };
  let context, master, noise, current, enabled = false;
  function label() {
    const title = (enabled ? '关闭' : '开启') + '环境音 · ' + scenes[root.dataset.theme].name;
    button.title = title;
    button.setAttribute('aria-label', title);
    button.setAttribute('aria-pressed', enabled);
  }

  function createScene(key) {
    const cfg = scenes[key];
    const ctx = context;
    const start = ctx.currentTime;
    const bus = ctx.createGain();
    bus.gain.value = 0;
    bus.gain.linearRampToValueAtTime(1, start + 1.4);
    bus.connect(master);
    const sources = [];
    const timers = [];
    function randomCalls() {
      const t = ctx.currentTime + .05;
      const dawn = key === 'summer';
      const pitch = dawn ? 2150 + Math.random()*900 : 520 + Math.random()*600;
      const count = dawn ? 3 : 1;
      for (let i = 0; i < count; i++) {
        const tone = ctx.createOscillator();
        const amp = ctx.createGain();
        const when = t + i*.16;
        const base = pitch * (1 + .2*Math.random());
        tone.frequency.setValueAtTime(base, when);
        tone.frequency.exponentialRampToValueAtTime(base*(dawn ? 1.32 : 1.7), when+.04);
        tone.frequency.exponentialRampToValueAtTime(base*.88, when+.13);
        amp.gain.setValueAtTime(0, when);
        amp.gain.linearRampToValueAtTime(dawn ? .012 : .009, when+.018);
        amp.gain.exponentialRampToValueAtTime(.0001, when+.16);
        tone.connect(amp).connect(bus);
        tone.start(when);
        tone.stop(when+.18);
      }
      timers[0] = setTimeout(randomCalls, dawn ? 5100+Math.random()*6900 : 420+Math.random()*1800);
    }
    // Two overlapping filtered noise layers, moving at different speeds.
    for (let i = 0; i < 2; i++) {
      const source = ctx.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = i ? 'bandpass' : 'lowpass';
      filter.frequency.value = i ? cfg.high : cfg.low;
      filter.Q.value = .85;
      const volume = ctx.createGain();
      const strength = cfg.gain * (i ? .38 : 1);
      volume.gain.value = strength;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = (i ? 1 : .78)/cfg.period;
      const depth = ctx.createGain();
      depth.gain.value = strength * (key === 'night' ? .12 : .73);
      lfo.connect(depth).connect(volume.gain);
      source.connect(filter).connect(volume).connect(bus);
      source.start(start, i*3);
      lfo.start(start);
      sources.push(source,lfo);
    }
    if (key === 'summer' || key === 'night') timers[0] = setTimeout(randomCalls, 1250);
    return () => {
      clearTimeout(timers[0]);
      const t = ctx.currentTime;
      bus.gain.cancelScheduledValues(t);
      bus.gain.setValueAtTime(Math.min(1, (t-start)/1.4), t);
      bus.gain.linearRampToValueAtTime(0, t+.75);
      sources.forEach(source => source.stop(t+.8));
      sources[0].onended = () => bus.disconnect();
    };
  }

  function refresh() {
    current?.();
    current = enabled ? createScene(root.dataset.theme) : null;
    label();
  }
  // 桌宠说话时把环境音压低，说完再慢慢回来
  document.addEventListener('bangbang:voice', event => {
    master?.gain.setTargetAtTime(event.detail ? .22 : 1, context.currentTime, event.detail ? .08 : .4);
  });
  button.addEventListener('click', async () => {
    button.disabled = true;
    try {
      if (!context) {
        context = new AudioContext();
        master = context.createGain();
        master.connect(context.destination);
        noise = context.createBuffer(1, context.sampleRate*8, context.sampleRate);
        const data = noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random()*2-1;
      }
      if (!enabled) await context.resume();
      enabled = !enabled;
      refresh();
    } catch {
      enabled = false;
      label();
      const toast = document.getElementById('bbToast');
      toast.textContent = '浏览器暂时无法播放环境音';
      toast.hidden = false;
      setTimeout(() => toast.hidden = true, 3000);
    } finally { button.disabled = false; }
  });
  new MutationObserver(refresh).observe(root, {attributes:true,attributeFilter:['data-theme']});
  label();
})();

