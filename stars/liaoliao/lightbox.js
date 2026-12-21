// 看大图：左右按钮、方向键、手指滑动都能翻。
window.BangbangLightbox = (() => {
  const box = document.getElementById('lightboxDialog');
  const title = document.getElementById('lbTitle'), body = document.getElementById('lbBody');
  const img = body.querySelector('img'), count = box.querySelector('.lb-count'), save = box.querySelector('.lb-save');
  const [prev, next] = box.querySelectorAll('[data-step]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let list = [], at = 0;

  function show(from = 0) {
    const item = list[at], many = list.length > 1;
    window.showKeepsake?.(item);
    img.src = save.href = BangbangPages.safeLink(item.image_url);
    Folio89.show(item,body);
    img.alt = title.textContent = item.title || '写真';
    if (item.id) save.setAttribute('data-sm-dl', item.id); else save.removeAttribute('data-sm-dl');
    count.textContent = many ? `${at + 1} / ${list.length}` : '';
    prev.hidden = next.hidden = !many;
    img.style.translate = '';
    if (from && (!reduced.matches||document.documentElement.hasAttribute('data-preview-motion'))) img.animate([{translate: `${from * 70}px 0`, opacity: 0}, {translate: '0 0', opacity: 1}], {duration: 320, easing: 'cubic-bezier(.2,.7,.2,1)'});
    // 前后两张先取好，翻的时候不用等
    if (many) for (const d of [1, -1]) new Image().src = BangbangPages.safeLink(list[(at + d + list.length) % list.length].image_url);
  }
  function step(d) {
    if (list.length < 2) return;
    at = (at + d + list.length) % list.length;
    show(d);
  }
  function open(item, all = [item]) {
    if (!item) return;
    list = all.includes(item) ? all : [item];
    at = list.indexOf(item);
    show();
    if (!box.open) box.showModal();
  }

  prev.onclick = () => step(-1);
  next.onclick = () => step(1);
  save.onclick = () => {
    const id = save.getAttribute('data-sm-dl');
    if (id) fetch('/api/cosmos/gallery/' + encodeURIComponent(id) + '/download', { method: 'POST' }).catch(() => {});
  };
  document.getElementById('lbClose').onclick = () => box.close();
  box.addEventListener('keydown', event => {
    const d = {ArrowLeft: -1, ArrowRight: 1}[event.key];
    if (d) { event.preventDefault(); step(d); }
  });
  box.addEventListener('click', event => { if (event.target === box || event.target === body) box.close(); });
  box.addEventListener('close', () => {Folio89.stop();img.removeAttribute('src')});

  let start = null;
  const drop = event => {
    if (!start || event.pointerId !== start.id) return;
    const dx = event.clientX - start.x, go = event.type === 'pointerup' && Math.abs(dx) > 45;
    start = null;
    if (go) step(dx < 0 ? 1 : -1); else img.style.translate = '';
  };
  img.addEventListener('pointerdown', event => {
    if (!event.isPrimary) { start = null; img.style.translate = ''; return; }
    if (list.length < 2 || event.button) return;
    start = {x: event.clientX, id: event.pointerId};
    img.setPointerCapture(event.pointerId);
  });
  img.addEventListener('pointermove', event => {
    if (start && event.pointerId === start.id) img.style.translate = `${event.clientX - start.x}px 0`;
  });
  img.addEventListener('pointerup', drop);
  img.addEventListener('pointercancel', drop);
  return {open};
})();
