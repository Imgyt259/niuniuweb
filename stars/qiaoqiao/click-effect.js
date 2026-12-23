// 鼠标点击 Q 版粉色小老虎特效（原 PR #45 by qwerf3463，已压缩图片并修复动画变量与性能）
(function () {
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const SRC = '/stars/qiaoqiao/assets/tiger-spark.webp?v=0c9267f2c397';
  const MAX_SPARKS = 16;
  let active = 0;

  // 点击音效：点击屏幕触发特效时同步播放；播放中再次点击不打断、不重播，等整段播完才会再次触发
  const CLICK_SOUND_SRC = '/stars/qiaoqiao/assets/audio/click-spark.mp3';
  let clickAudio = null;
  let soundWatched = false;
  function stopClickSound() {
    if (!clickAudio) return;
    try {
      clickAudio.pause();
      clickAudio.currentTime = 0;
    } catch (e) {}
  }
  function watchSound() {
    if (soundWatched) return;
    const sound = window.QiaoSound;
    if (!sound) return;
    soundWatched = true;
    if (typeof sound.onChange === 'function') sound.onChange((on) => { if (!on) stopClickSound(); });
    if (typeof sound.onClickSoundChange === 'function') sound.onClickSoundChange((on) => { if (!on) stopClickSound(); });
  }
  function playClickSound() {
    watchSound();
    const sound = window.QiaoSound;
    const enabled = sound && typeof sound.isOn === 'function' && sound.isOn()
      && !(typeof sound.isClickSoundOn === 'function' && !sound.isClickSoundOn());
    if (!enabled) {
      stopClickSound();
      return;
    }
    if (clickAudio && !clickAudio.ended && !clickAudio.paused) return;
    if (clickAudio) {
      try {
        clickAudio.pause();
        clickAudio.currentTime = 0;
      } catch (e) {}
    }
    const audio = typeof sound.play === 'function' ? sound.play(CLICK_SOUND_SRC, { volume: 0.85 }) : null;
    if (audio) clickAudio = audio;
  }

  // 应援墙「下一封」与两个人物按钮：它们已有自己的随机应援语音，不再叠加点击音效
  const SKIP_CLICK_SOUND = '[data-sky-step="1"]';
  function shouldSkipClickSound(e) {
    // 点击后来信内容可能立即重绘，composedPath 保留了事件派发时的原始路径
    const path = typeof e.composedPath === 'function' ? e.composedPath() : [e.target];
    for (let i = 0; i < path.length; i++) {
      const node = path[i];
      if (node && node.nodeType === 1 && typeof node.matches === 'function' && node.matches(SKIP_CLICK_SOUND)) return true;
    }
    return false;
  }

  // 页面空闲后再静默预载 9KB 透明 WebP，避免抢占首屏 LCP 带宽
  function warm() {
    const img = new Image();
    img.decoding = 'async';
    img.src = SRC;
  }
  if ('requestIdleCallback' in window) {
    requestIdleCallback(warm, { timeout: 2500 });
  } else {
    window.addEventListener('load', () => setTimeout(warm, 800), { once: true });
  }

  const style = document.createElement('style');
  style.textContent = [
    '.tiger-spark{position:fixed;width:52px;height:52px;pointer-events:none;z-index:9999;user-select:none;will-change:transform,opacity;animation:tiger-pop .85s cubic-bezier(.2,.8,.3,1) forwards;}',
    '.tiger-spark img{width:100%;height:100%;display:block;filter:drop-shadow(0 3px 6px rgba(255,105,180,.35));}',
    '@keyframes tiger-pop{',
    '  0%{transform:translate(-50%,-50%) scale(.2) rotate(-18deg);opacity:0;}',
    '  25%{transform:translate(-50%,-50%) scale(1.15) rotate(8deg);opacity:1;}',
    '  70%{transform:translate(var(--tx),var(--ty)) scale(1) rotate(var(--rot));opacity:1;}',
    '  100%{transform:translate(var(--ty2),var(--ty3)) scale(.35) rotate(var(--rot));opacity:0;}',
    '}'
  ].join('');
  document.head.appendChild(style);

  document.addEventListener('click', function (e) {
    if (active >= MAX_SPARKS) return;
    if (!shouldSkipClickSound(e)) playClickSound();
    const count = Math.min(2, MAX_SPARKS - active);
    for (let i = 0; i < count; i++) {
      active++;
      const wrap = document.createElement('div');
      wrap.className = 'tiger-spark';
      wrap.style.left = e.clientX + 'px';
      wrap.style.top = e.clientY + 'px';

      const dir = i === 0 ? -1 : 1;
      const dx = dir * (30 + Math.random() * 25);
      const dy = -(50 + Math.random() * 40);
      wrap.style.setProperty('--tx', 'calc(-50% + ' + dx + 'px)');
      wrap.style.setProperty('--ty', 'calc(-50% + ' + dy + 'px)');
      wrap.style.setProperty('--ty2', 'calc(-50% + ' + (dx * 1.5) + 'px)');
      wrap.style.setProperty('--ty3', 'calc(-50% + ' + (dy * 1.8) + 'px)');
      wrap.style.setProperty('--rot', (dir * 15) + 'deg');

      const img = document.createElement('img');
      img.src = SRC;
      img.alt = '';
      img.decoding = 'async';
      wrap.appendChild(img);

      document.body.appendChild(wrap);
      setTimeout(() => { wrap.remove(); active = Math.max(0, active - 1); }, 900);
    }
  }, { passive: true });
})();
