/* 乔乔页面 · 声音总开关与音频设置
 * ------------------------------------------------------------------
 * 右上角喇叭按钮：点击后在按钮下方弹出小菜单，包含「全部声音」总开关与「音频设置」入口。
 * 「音频设置」会打开弹窗，里面可以单独开关「点击音效」（点击屏幕触发小老虎特效时的声音）。
 * 偏好存在 localStorage：
 *   qiaoqiao.sound      on / off   全部声音（默认开）；关闭后入场语音、应援墙语音、点击音效等都不播放
 *   qiaoqiao.clickSound on / off   点击音效（默认开）；只在全部声音打开时生效
 * 其他脚本统一通过 window.QiaoSound 判断 / 播放：
 *   QiaoSound.isOn()                 全部声音是否开启
 *   QiaoSound.isClickSoundOn()       点击音效开关是否开启
 *   QiaoSound.play(src, opts)        全部声音打开时才播放，返回 Audio 或 null
 *   QiaoSound.onChange(fn)           全部声音切换时回调 fn(isOn)
 *   QiaoSound.onClickSoundChange(fn) 点击音效开关切换时回调 fn(isOn)
 */
(() => {
  'use strict';

  const KEY = 'qiaoqiao.sound';
  const CLICK_KEY = 'qiaoqiao.clickSound';
  const root = document.documentElement;
  const listeners = new Set();
  const clickListeners = new Set();
  let on = true;
  let clickSoundOn = true;
  let btn = null;
  let menu = null;
  let menuMaster = null;
  let menuSettings = null;
  let dialog = null;
  let clickSwitch = null;
  let clickValue = null;
  let clickNote = null;

  try {
    on = localStorage.getItem(KEY) !== 'off';
  } catch (e) {}
  try {
    clickSoundOn = localStorage.getItem(CLICK_KEY) !== 'off';
  } catch (e) {}

  function paint() {
    root.dataset.sound = on ? 'on' : 'off';
    root.dataset.clickSound = clickSoundOn ? 'on' : 'off';
    const tip = '声音设置（全部声音：' + (on ? '开' : '关') + '）';
    if (btn) {
      btn.title = tip;
      btn.setAttribute('aria-label', tip);
      btn.setAttribute('aria-haspopup', 'dialog');
      btn.setAttribute('aria-expanded', String(Boolean(menu && !menu.hidden)));
      btn.removeAttribute('aria-pressed');
    }
    if (menuMaster) menuMaster.setAttribute('aria-checked', String(on));
    if (clickSwitch) clickSwitch.setAttribute('aria-checked', String(clickSoundOn));
    if (clickValue) clickValue.textContent = clickSoundOn ? '开' : '关';
    if (clickNote) {
      clickNote.textContent = on
        ? '点击屏幕触发小老虎特效时播放声音。'
        : '「全部声音」当前已关闭，点击音效要等全部声音打开后才会播放。';
    }
  }

  function emit() {
    listeners.forEach((fn) => {
      try { fn(on); } catch (e) {}
    });
  }

  function emitClick() {
    clickListeners.forEach((fn) => {
      try { fn(clickSoundOn); } catch (e) {}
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

  function setClickSound(next) {
    const v = !!next;
    if (v === clickSoundOn) {
      paint();
      return clickSoundOn;
    }
    clickSoundOn = v;
    try { localStorage.setItem(CLICK_KEY, clickSoundOn ? 'on' : 'off'); } catch (e) {}
    paint();
    emitClick();
    return clickSoundOn;
  }

  const QiaoSound = {
    get on() { return on; },
    get clickSound() { return clickSoundOn; },
    isOn: () => on,
    isClickSoundOn: () => clickSoundOn,
    set,
    toggle: () => set(!on),
    setClickSound,
    toggleClickSound: () => setClickSound(!clickSoundOn),
    onChange(fn) {
      if (typeof fn !== 'function') return () => {};
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    onClickSoundChange(fn) {
      if (typeof fn !== 'function') return () => {};
      clickListeners.add(fn);
      return () => clickListeners.delete(fn);
    },
    /* 供点击音效等使用：只有总开关打开时才播放，返回 Audio 或 null */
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

  // ===== 喇叭下方的小菜单：全部声音开关 + 音频设置入口 =====
  function buildMenu() {
    if (menu) return;
    menu = document.createElement('div');
    menu.id = 'soundMenu';
    menu.className = 'sound-menu';
    menu.setAttribute('role', 'dialog');
    menu.setAttribute('aria-label', '声音菜单');
    menu.hidden = true;

    menuMaster = document.createElement('button');
    menuMaster.type = 'button';
    menuMaster.id = 'soundMenuMaster';
    menuMaster.className = 'sound-menu-item';
    menuMaster.setAttribute('role', 'switch');
    menuMaster.setAttribute('aria-checked', String(on));
    const masterLabel = document.createElement('span');
    masterLabel.textContent = '全部声音';
    const masterTrack = document.createElement('span');
    masterTrack.className = 'sound-switch-track';
    masterTrack.setAttribute('aria-hidden', 'true');
    menuMaster.append(masterLabel, masterTrack);
    menuMaster.addEventListener('click', () => QiaoSound.toggle());

    menuSettings = document.createElement('button');
    menuSettings.type = 'button';
    menuSettings.id = 'soundMenuSettings';
    menuSettings.className = 'sound-menu-item';
    menuSettings.setAttribute('aria-haspopup', 'dialog');
    const settingsLabel = document.createElement('span');
    settingsLabel.textContent = '音频设置';
    const arrow = document.createElement('span');
    arrow.className = 'sound-menu-arrow';
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '›';
    menuSettings.append(settingsLabel, arrow);
    menuSettings.addEventListener('click', () => {
      closeMenu();
      openSettings();
    });

    menu.append(menuMaster, menuSettings);
    document.body.appendChild(menu);
  }

  // ===== 音频设置弹窗：点击音效开关 =====
  function buildDialog() {
    if (dialog) return;
    dialog = document.createElement('dialog');
    dialog.id = 'soundSettingsDialog';
    dialog.className = 'sound-dialog';
    dialog.setAttribute('aria-labelledby', 'soundSettingsTitle');

    const head = document.createElement('div');
    head.className = 'sound-dialog-head';
    const title = document.createElement('h2');
    title.id = 'soundSettingsTitle';
    title.textContent = '音频设置';
    const closeX = document.createElement('button');
    closeX.type = 'button';
    closeX.className = 'sound-dialog-x';
    closeX.setAttribute('aria-label', '关闭音频设置');
    closeX.textContent = '×';
    closeX.addEventListener('click', () => closeSettings());
    head.append(title, closeX);

    const body = document.createElement('div');
    body.className = 'sound-dialog-body';
    const row = document.createElement('div');
    row.className = 'sound-setting-row';
    const copy = document.createElement('div');
    copy.className = 'sound-setting-copy';
    const name = document.createElement('b');
    name.id = 'clickSoundName';
    name.textContent = '点击音效';
    const hint = document.createElement('small');
    hint.textContent = '点击屏幕触发小老虎特效时的声音';
    copy.append(name, hint);
    clickValue = document.createElement('span');
    clickValue.className = 'sound-setting-value';
    clickValue.setAttribute('aria-hidden', 'true');
    clickValue.textContent = clickSoundOn ? '开' : '关';
    clickSwitch = document.createElement('button');
    clickSwitch.type = 'button';
    clickSwitch.id = 'clickSoundSwitch';
    clickSwitch.className = 'sound-setting-toggle';
    clickSwitch.setAttribute('role', 'switch');
    clickSwitch.setAttribute('aria-checked', String(clickSoundOn));
    clickSwitch.setAttribute('aria-labelledby', 'clickSoundName');
    const track = document.createElement('span');
    track.className = 'sound-switch-track';
    track.setAttribute('aria-hidden', 'true');
    clickSwitch.appendChild(track);
    clickSwitch.addEventListener('click', () => QiaoSound.toggleClickSound());
    row.append(copy, clickValue, clickSwitch);
    clickNote = document.createElement('p');
    clickNote.className = 'sound-dialog-note';
    body.append(row, clickNote);

    const foot = document.createElement('div');
    foot.className = 'sound-dialog-foot';
    const done = document.createElement('button');
    done.type = 'button';
    done.className = 'sound-dialog-done';
    done.textContent = '完成';
    done.addEventListener('click', () => closeSettings());
    foot.appendChild(done);

    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) closeSettings();
    });
    dialog.append(head, body, foot);
    document.body.appendChild(dialog);
  }

  function positionMenu() {
    if (!menu || !btn || menu.hidden) return;
    const r = btn.getBoundingClientRect();
    const vw = document.documentElement.clientWidth || window.innerWidth;
    const vh = window.innerHeight || document.documentElement.clientHeight;
    const mw = menu.offsetWidth;
    const mh = menu.offsetHeight;
    let left = r.right - mw;
    if (left + mw > vw - 8) left = vw - mw - 8;
    if (left < 8) left = 8;
    let top = r.bottom + 8;
    if (top + mh > vh - 8) top = Math.max(8, r.top - mh - 8);
    menu.style.left = Math.round(left) + 'px';
    menu.style.top = Math.round(top) + 'px';
  }

  function openMenu() {
    if (!menu) return;
    menu.hidden = false;
    positionMenu();
    paint();
  }

  function closeMenu() {
    if (!menu || menu.hidden) return;
    menu.hidden = true;
    paint();
  }

  function openSettings() {
    if (!dialog) return;
    paint();
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  function closeSettings() {
    if (!dialog) return;
    if (typeof dialog.close === 'function' && dialog.open) dialog.close();
    else dialog.removeAttribute('open');
  }

  function init() {
    btn = document.getElementById('soundSwitch');
    buildMenu();
    buildDialog();
    if (btn) {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        if (menu && !menu.hidden) closeMenu();
        else openMenu();
      });
    }
    document.addEventListener('click', (e) => {
      if (!menu || menu.hidden) return;
      const t = e.target;
      if (t && ((btn && btn.contains(t)) || menu.contains(t))) return;
      closeMenu();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && menu && !menu.hidden) closeMenu();
    });
    const reposition = () => {
      if (menu && !menu.hidden) positionMenu();
    };
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, { passive: true });
    paint();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
