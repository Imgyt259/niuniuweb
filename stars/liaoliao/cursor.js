(() => {
  'use strict';
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  // 只监听一次 click，触屏轻点与鼠标共用，忽略键盘激活和 label 转发的点击。
  function popBib(event) {
    if (event.button !== 0 || !event.detail || !Element.prototype.animate) return;
    const bib = document.createElement('span');
    bib.className = 'bib-pop';
    bib.setAttribute('aria-hidden', 'true');
    const { clientX:x, clientY:y } = event;
    bib.style.left = x + 'px';
    bib.style.top = y + 'px';
    // 打开原图或编辑器后，特效也要放在当前模态框所在的顶层。
    (document.querySelector('dialog[open]') || document.body).append(bib);
    const side = Math.random() < .5 ? -1 : 1;
    const dx = Math.max(44, Math.min(root.clientWidth - 44, x + side * 15)) - x;
    const dy = y < 112 ? 1 : -1;
    const pose = (lift, scale, tilt) =>
      `translate(${dx * Math.min(lift / 44, 1)}px,${dy * lift}px) rotate(${tilt * side}deg) scale(${scale})`;
    const still = reduced.matches;
    const frames = still ? [
      { transform:pose(44, .8, 0), opacity:1 },
      { transform:pose(44, .8, 0), opacity:0 }
    ] : [
      { transform:pose(0, .16, -16), opacity:0, easing:'ease-out' },
      { transform:pose(44, 1.08, 9), opacity:1, offset:.23, easing:'ease-in-out' },
      { transform:pose(52, .94, -5), opacity:1, offset:.42, easing:'ease-out' },
      { transform:pose(60, 1, 3), opacity:1, offset:.63, easing:'ease-in' },
      { transform:pose(80, .76, 12), opacity:0 }
    ];
    const animation = bib.animate(frames, { duration:still ? 300 : 880, fill:'both' });
    animation.onfinish = animation.oncancel = () => bib.remove();
  }
  document.addEventListener('click', popBib, { passive:true });
})();
