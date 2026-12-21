// 特别鸣谢弹窗：点击导航「特别鸣谢」打开；×、点遮罩、Esc 或切换页面都会关闭。
(() => {
  'use strict';

  function init() {
    const dialog = document.getElementById('thanksDialog');
    const trigger = document.getElementById('thanksTrigger');
    if (!dialog || !trigger) return;

    function open() {
      if (typeof dialog.showModal === 'function') {
        if (!dialog.open) dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
      }
      const scroll = dialog.querySelector('.thx-scroll');
      if (scroll) scroll.scrollTop = 0;
    }
    function close() {
      if (typeof dialog.close === 'function') {
        if (dialog.open) dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }

    trigger.addEventListener('click', open);
    const closeBtn = dialog.querySelector('.thx-close');
    if (closeBtn) closeBtn.addEventListener('click', close);
    // 点到弹窗外的遮罩区域时关闭
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) close();
    });
    window.addEventListener('hashchange', close);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
