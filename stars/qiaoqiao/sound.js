/* 乔乔页面 · 声音总开关
 * ------------------------------------------------------------------
 * 右上角喇叭按钮控制全站声音：关闭后入场语音、以及以后新增的点击音效都不生效。
 * 开关状态存在 localStorage（qiaoqiao.sound：on / off），刷新、重开页面都会记住。
 * 其他脚本统一通过 window.QiaoSound 判断 / 播放：
 *   QiaoSound.isOn()          当前是否开启
 *   QiaoSound.play(src, opts) 开关打开时才播放（音频地址或 options 由调用方决定）
 *   QiaoSound.onChange(fn)    开关切换时回调 fn(isOn)，返回取消监听函数
 */
(() => {
  'use strict';

  const KEY = 'qiaoqiao.sound';
  const root = document.documentElement;
  const listeners = new Set();
  let on = true;
  let btn = null;

  try {
    on = localStorage.getItem(KEY) !== 'off';
  } catch (e) {}

  function paint() {
    root.dataset.sound = on ? 'on' : 'off';
    if (!btn) return;
    const tip = on ? '声音：开（点击关闭）' : '声音：关（点击开启）';
    btn.title = tip;
    btn.setAttribute('aria-label', tip);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  function emit() {
    listeners.forEach((fn) => {
      try { fn(on); } catch (e) {}
    });
  }

  function set(next) {
    const v = !!next;
    if (v === on) {
      paint();
      return on;
    }
    on = v;
    try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) {}
    paint();
    emit();
    return on;
  }

  const QiaoSound = {
    get on() { return on; },
    isOn: () => on,
    set,
    toggle: () => set(!on),
    onChange(fn) {
      if (typeof fn !== 'function') return () => {};
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    /* 供点击音效等使用：只有开关打开时才播放，返回 Audio 或 null */
    play(src, opts) {
      if (!on || !src) return null;
      try {
        const audio = new Audio(src);
        if (opts && typeof opts.volume === 'number') audio.volume = Math.max(0, Math.min(1, opts.volume));
        const p = audio.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
        return audio;
      } catch (e) {
        return null;
      }
    },
  };

  window.QiaoSound = QiaoSound;

  function init() {
    btn = document.getElementById('soundSwitch');
    if (btn) btn.addEventListener('click', () => QiaoSound.toggle());
    paint();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
