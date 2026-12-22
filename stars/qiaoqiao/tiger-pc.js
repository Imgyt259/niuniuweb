// 老虎下围棋 · 右下角动态挂件（坐姿下棋 ⇄ 抱头躺平）
// 只在「骑手生涯」板块（#/rider）显示；其他板块自动隐藏。
// 可拖动；点击图片切换坐姿/躺姿；定时自动切换保留。
// 本站格式：静态 WebP + CSS 动画（不用 GIF），两张图共 ~75KB，可无障碍降级。
(function () {
  'use strict';

  var SIT = '/stars/qiaoqiao/assets/tiger-go-sit.webp?v=2';
  var LIE = '/stars/qiaoqiao/assets/tiger-go-lie.webp?v=2';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var dismissed = false; // 本次会话内手动关闭后不再自动出现
  var state = 'sit';     // 当前显示：sit 坐姿 / lie 躺姿
  var autoTimer = null;
  var SIT_MS = 8000, LIE_MS = 5000;
  // 切到躺姿（截图里带「直播真好做呀」气泡的状态）时播放 10 号音频（10.mp3）
  var LIE_VOICE = '/stars/qiaoqiao/assets/audio/care-voice-9.m4a';
  var lieAudio = null;
  var lieAudioWatch = false;

  var style = document.createElement('style');
  style.textContent = [
    '.tiger-pc{position:fixed;right:14px;bottom:14px;z-index:800;width:220px;height:222px;',
    '  user-select:none;-webkit-user-select:none;cursor:grab;touch-action:none;',
    '  filter:drop-shadow(0 6px 12px rgba(255,105,180,.28));',
    '  animation:tpc-float 3.4s ease-in-out infinite;}',
    '.tiger-pc[hidden]{display:none!important;}',
    '.tiger-pc.dragging{cursor:grabbing;animation:none;}',
    '.tiger-pc img{position:absolute;left:0;bottom:0;width:100%;height:auto;display:block;',
    '  opacity:0;transform-origin:50% 82%;will-change:opacity,transform;',
    '  transition:opacity .7s ease,transform .4s ease;}',
    '.tiger-pc.show-sit .tpc-sit{opacity:1;}',
    '.tiger-pc.show-lie .tpc-lie{opacity:1;}',
    // 躺姿时旁边冒出的对话气泡
    '.tpc-bubble{position:absolute;right:calc(100% + 8px);top:24%;width:max-content;max-width:160px;',
    '  padding:7px 12px;border-radius:14px 14px 4px 14px;background:#fff;color:#d24f88;',
    '  font:700 13px/1.4 "PingFang SC","Microsoft YaHei",sans-serif;white-space:nowrap;',
    '  box-shadow:0 3px 10px rgba(255,105,180,.32);opacity:0;transform:translateY(6px) scale(.9);',
    '  pointer-events:none;z-index:2;transition:opacity .5s ease,transform .5s ease;}',
    '.tpc-bubble::after{content:"";position:absolute;right:-7px;top:16px;border:7px solid transparent;',
    '  border-left-color:#fff;border-right:0;}',
    '.tiger-pc.show-lie .tpc-bubble{opacity:1;transform:translateY(0) scale(1);}',
    '.tiger-pc::before{content:"";position:absolute;left:12%;right:12%;bottom:4px;height:22px;z-index:-1;',
    '  background:radial-gradient(ellipse at center,rgba(255,140,190,.35),transparent 70%);',
    '  border-radius:50%;animation:tpc-glow 2.6s ease-in-out infinite;}',
    '.tiger-pc-close{position:absolute;top:-2px;right:-2px;width:22px;height:22px;border:0;border-radius:50%;',
    '  background:#fff;color:#e56ca2;font:700 14px/22px sans-serif;text-align:center;cursor:pointer;',
    '  box-shadow:0 2px 6px rgba(0,0,0,.15);opacity:.85;z-index:3;}',
    '.tiger-pc-close:hover{opacity:1;}',
    '.tiger-pc.is-tapped{animation:tpc-tap .5s ease-out;}',
    '@keyframes tpc-float{',
    '  0%,100%{transform:translateY(0);} 50%{transform:translateY(-6px);}',
    '}',
    '@keyframes tpc-glow{',
    '  0%,100%{opacity:.55;transform:scaleX(.9);} 50%{opacity:1;transform:scaleX(1.08);}',
    '}',
    '@keyframes tpc-tap{',
    '  0%{transform:scale(1);} 40%{transform:scale(1.14) rotate(-4deg);} 100%{transform:scale(1);}',
    '}',
    // 减少动态效果：不漂浮、不呼吸、不自动切换，但点击仍可切换（淡入淡出也关掉）
    (reduce ? '.tiger-pc,.tiger-pc::before{animation:none!important;}' +
              '.tiger-pc img,.tpc-bubble{animation:none!important;transition:none!important;}' : ''),
    '#buddy[hidden]{display:none!important;}',
    '@media(max-width:560px){.tiger-pc{width:160px;height:162px;right:8px;bottom:8px;}' +
      '.tpc-bubble{font-size:11px;padding:5px 8px;max-width:120px;right:calc(100% + 5px);}}'
  ].join('');
  document.head.appendChild(style);

  // 当前是否在骑手生涯板块：兼容 #/rider 及带参数 #/rider?xxx
  function isRider() {
    var path = (location.hash || '').replace(/^#\/?/, '').split('?')[0];
    return path === 'rider';
  }

  // 根据路由 + 手动关闭状态 + 页面可见性，显示/隐藏挂件并启停定时器
  function canAutoRun() {
    return !reduce && !dismissed && isRider() && !document.hidden;
  }

  function stopAuto() {
    if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
  }

  function sync() {
    var box = document.getElementById('tigerPC');
    if (!box) return;
    var onRider = isRider();
    var showTiger = onRider && !dismissed;
    box.hidden = !showTiger;
    if (!showTiger || document.hidden) {
      stopLieVoice();
      stopAuto();
    } else if (!autoTimer) {
      scheduleAuto();
    }

    // 骑手生涯板块：隐藏乔乔猫（#buddy 及其小窝），其他板块恢复
    var buddy = document.getElementById('buddy');
    if (buddy) buddy.hidden = onRider;
    // 进入骑手生涯时，若小窝/房间正开着就顺手关掉
    if (onRider) {
      ['nest', 'den'].forEach(function (id) {
        var dlg = document.getElementById(id);
        if (dlg && dlg.open) { try { dlg.close(); } catch (e) {} }
      });
    }
  }

  // 应用坐姿/躺姿显示；prev 为切换前的状态
  function applyState(prev) {
    var box = document.getElementById('tigerPC');
    if (!box) return;
    box.classList.toggle('show-sit', state === 'sit');
    box.classList.toggle('show-lie', state === 'lie');
    if (state === 'lie' && prev !== 'lie') playLieVoice();
    else if (state !== 'lie' && prev === 'lie') stopLieVoice();
  }

  // 切到躺姿时的专属语音：跟随右上角声音总开关
  function stopLieVoice() {
    if (!lieAudio) return;
    try { lieAudio.pause(); lieAudio.currentTime = 0; } catch (e) {}
  }

  function playLieVoice() {
    var box = document.getElementById('tigerPC');
    // 挂件不在骑手生涯板块 / 被关闭 / 已收起 / 页面在后台时不播
    if (!box || box.hidden || dismissed || !isRider() || document.hidden) return;
    var sound = window.QiaoSound;
    if (!sound || typeof sound.isOn !== 'function' || typeof sound.play !== 'function') return;
    if (!sound.isOn()) { stopLieVoice(); return; }
    stopLieVoice();
    lieAudio = sound.play(LIE_VOICE, { volume: 0.8 });
    if (!lieAudio) return;
    if (!lieAudioWatch && typeof sound.onChange === 'function') {
      lieAudioWatch = true;
      sound.onChange(function (on) { if (!on) stopLieVoice(); });
    }
  }

  // 自动切换（点击后重置计时；仅在 #/rider 且前台可见时调度）
  function scheduleAuto() {
    stopAuto();
    if (!canAutoRun()) return;
    autoTimer = setTimeout(function () {
      autoTimer = null;
      if (!canAutoRun()) { stopLieVoice(); return; }
      var prev = state;
      state = state === 'sit' ? 'lie' : 'sit';
      applyState(prev);
      scheduleAuto();
    }, state === 'sit' ? SIT_MS : LIE_MS);
  }

  // 点击切换状态
  function flip() {
    var prev = state;
    state = state === 'sit' ? 'lie' : 'sit';
    applyState(prev);
    scheduleAuto();
  }

  // 点一下弹一下的反馈
  function tap() {
    var box = document.getElementById('tigerPC');
    if (!box) return;
    box.classList.remove('is-tapped');
    void box.offsetWidth;
    box.classList.add('is-tapped');
    setTimeout(function () { box.classList.remove('is-tapped'); }, 520);
  }

  function pointOf(e) {
    if (e.touches && e.touches.length) return { x: e.touches[0].clientX, y: e.touches[0].clientY };
    if (e.changedTouches && e.changedTouches.length) return { x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY };
    return { x: e.clientX, y: e.clientY };
  }

  // 拖动：按下记录起点，移动超过阈值才算拖动，否则松手视为点击
  function enableDrag(box) {
    var dragging = false, moved = false, startX = 0, startY = 0, baseLeft = 0, baseTop = 0;

    function onDown(e) {
      if (dismissed) return;
      // 关闭按钮不参与拖动
      if (e.target && e.target.closest && e.target.closest('.tiger-pc-close')) return;
      var p = pointOf(e);
      dragging = true; moved = false;
      startX = p.x; startY = p.y;
      var r = box.getBoundingClientRect();
      baseLeft = r.left; baseTop = r.top;
      // 从 right/bottom 定位切换为 left/top，拖动更直观
      box.style.left = r.left + 'px';
      box.style.top = r.top + 'px';
      box.style.right = 'auto';
      box.style.bottom = 'auto';
      box.classList.add('dragging');
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
      document.addEventListener('touchmove', onMove, { passive: false });
      document.addEventListener('touchend', onUp);
      if (e.cancelable) e.preventDefault();
    }

    function onMove(e) {
      if (!dragging) return;
      var p = pointOf(e);
      var dx = p.x - startX, dy = p.y - startY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) moved = true;
      if (!moved) return;
      if (e.cancelable) e.preventDefault();
      var w = box.offsetWidth, h = box.offsetHeight;
      var maxL = Math.max(0, window.innerWidth - w);
      var maxT = Math.max(0, window.innerHeight - h);
      var nl = Math.min(maxL, Math.max(0, baseLeft + dx));
      var nt = Math.min(maxT, Math.max(0, baseTop + dy));
      box.style.left = nl + 'px';
      box.style.top = nt + 'px';
    }

    function onUp() {
      if (!dragging) return;
      dragging = false;
      box.classList.remove('dragging');
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onUp);
      if (!moved) { tap(); flip(); }
    }

    box.addEventListener('mousedown', onDown);
    box.addEventListener('touchstart', onDown, { passive: false });

    // 窗口变小时把挂件拉回可视范围
    window.addEventListener('resize', function () {
      if (!box.style.left) return;
      var w = box.offsetWidth, h = box.offsetHeight;
      var maxL = Math.max(0, window.innerWidth - w);
      var maxT = Math.max(0, window.innerHeight - h);
      box.style.left = Math.min(parseFloat(box.style.left) || 0, maxL) + 'px';
      box.style.top = Math.min(parseFloat(box.style.top) || 0, maxT) + 'px';
    });
  }

  function mount() {
    if (!document.getElementById('tigerPC')) {
      var box = document.createElement('div');
      box.className = 'tiger-pc show-sit';
      box.id = 'tigerPC';
      box.title = '小老虎下棋下累了就躺一会儿～ 拖动可换位置，点一下切换姿势';

      var sit = document.createElement('img');
      sit.className = 'tpc-sit';
      sit.src = SIT;
      sit.alt = '粉色小老虎坐着下围棋';
      sit.decoding = 'async';
      sit.loading = 'lazy';
      box.appendChild(sit);

      var lie = document.createElement('img');
      lie.className = 'tpc-lie';
      lie.src = LIE;
      lie.alt = '粉色小老虎抱头躺在椅子上休息';
      lie.decoding = 'async';
      lie.loading = 'lazy';
      box.appendChild(lie);

      var bubble = document.createElement('div');
      bubble.className = 'tpc-bubble';
      bubble.textContent = '直播真好做呀';
      box.appendChild(bubble);

      var close = document.createElement('button');
      close.className = 'tiger-pc-close';
      close.type = 'button';
      close.setAttribute('aria-label', '收起小老虎');
      close.textContent = '×';
      close.addEventListener('click', function (e) {
        e.stopPropagation();
        dismissed = true;
        box.hidden = true;
        stopLieVoice();
        if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
      });
      box.appendChild(close);

      enableDrag(box);
      document.body.appendChild(box);
      applyState();
    }
    sync();
  }

  // 路由与页面可见性变化时同步显示与定时器状态
  window.addEventListener('hashchange', sync);
  document.addEventListener('visibilitychange', sync);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  } else {
    mount();
  }
})();
