/* 花生米的练舞室 3.0 · 超级咕卡拍立得工坊（支持本地导入+自由拖拽缩放旋转） / 3D 全息镭射小卡机 / 原声语音盒 */
window.HuashengmiStudio = (() => {
  'use strict';

  const CARDS_KEY = 'hm_holo_cards_v3';
  const WISH_KEY = 'hm_holo_wish_v4';
  let notifyToast = () => {};
  let playApi = null;
  let cfg = {};
  let syncGalleryCardsFn = () => {};
  let syncWallStickersFn = () => {};
  let syncApprovedVoicesFn = () => {};

  const media = window.HuashengmiMedia;
  const imageCache = new Map();
  function loadImage(src) {
    if (!src) return Promise.resolve(null);
    if (imageCache.has(src)) return imageCache.get(src);
    const p = new Promise(resolve => {
      const img = new Image();
      if (!/^data:/i.test(src) && !/^blob:/i.test(src)) img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
    imageCache.set(src, p);
    return p;
  }

  async function readLocalImage(file) {
    if (!file) return null;
    try {
      const img = new Image();
      img.src = await media.imageData(file);
      await img.decode();
      return { img, name: file.name };
    } catch {
      notifyToast('无法读取这张图片，请试试 JPG、PNG 或 WebP 图片。');
      return null;
    }
  }

  function drawOfficialStamp(ctx, cx, cy, r) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.2);
    ctx.strokeStyle = 'rgba(196, 48, 43, 0.88)';
    ctx.fillStyle = 'rgba(196, 48, 43, 0.88)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(0, 0, r - 7, 0, Math.PI * 2); ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 24px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('★', 0, -6);
    ctx.font = '800 11px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('宇宙可观测最强', 0, -r + 18);
    ctx.font = '900 15px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('3500认证', 0, 22);
    ctx.restore();
  }

  // ==================== 1. 超级咕卡 & 拍立得贴贴工坊（纯鼠标直操 + 10 款相框 + 拍立得墙贴纸） ====================
  const STICKER_GROUPS = {
    wall: [],
    plush: [
      { type: 'img', src: '/stars/huashengmi/assets/pet-peanut.webp', label: '毛绒花生米', size: 220 },
      { type: 'img', src: '/stars/huashengmi/assets/pet-puppy.webp', label: '毛绒米崽', size: 195 },
      { type: 'img', src: '/stars/huashengmi/assets/pet-cool.webp', label: '墨镜米', size: 210 },
      { type: 'img', src: '/stars/huashengmi/assets/pet-3500.webp', label: '3500米', size: 215 },
      { type: 'img', src: '/stars/huashengmi/assets/pet-idol.webp', label: '耳机练舞米', size: 215 },
      { type: 'img', src: '/stars/huashengmi/assets/pet-pajama.webp', label: '睡衣米', size: 215 }
    ],
    cute: [
      { type: 'emoji', text: '🎀', label: '蝴蝶结', size: 78 },
      { type: 'emoji', text: '🌼', label: '小雏菊', size: 72 },
      { type: 'emoji', text: '🌸', label: '樱花', size: 72 },
      { type: 'emoji', text: '✨', label: '星芒闪粉', size: 76 },
      { type: 'emoji', text: '💖', label: '闪亮爱心', size: 74 },
      { type: 'emoji', text: '🫧', label: '梦幻泡泡', size: 76 },
      { type: 'emoji', text: '🦋', label: '蝴蝶贴纸', size: 74 },
      { type: 'emoji', text: '☁️', label: '软绵云朵', size: 80 },
      { type: 'emoji', text: '🧸', label: '小熊玩偶', size: 76 },
      { type: 'emoji', text: '🎵', label: 'K-Pop音符', size: 70 }
    ],
    food: [
      { type: 'emoji', text: '🍿', label: '爆米花', size: 78 },
      { type: 'emoji', text: '🧋', label: '波霸奶茶', size: 78 },
      { type: 'emoji', text: '🍰', label: '草莓蛋糕', size: 76 },
      { type: 'emoji', text: '🍓', label: '大草莓', size: 70 },
      { type: 'emoji', text: '🍗', label: '香酥炸鸡', size: 74 },
      { type: 'emoji', text: '🍦', label: '冰淇淋', size: 76 },
      { type: 'emoji', text: '🧁', label: '纸杯蛋糕', size: 74 },
      { type: 'emoji', text: '🍩', label: '甜甜圈', size: 74 },
      { type: 'emoji', text: '🧻', label: '递纸巾', size: 76 }
    ],
    meme: [
      { type: 'stamp3500', label: '3500红章', size: 118 },
      { type: 'emoji', text: '🐾', label: '萌萌爪印', size: 74 },
      { type: 'emoji', text: '💧', label: '流口水', size: 68 },
      { type: 'emoji', text: '🕶️', label: '黑墨镜', size: 78 },
      { type: 'emoji', text: '⭐', label: '闪耀星星', size: 74 },
      { type: 'emoji', text: '👑', label: '小皇冠', size: 72 },
      { type: 'emoji', text: '🪩', label: '迪斯科球', size: 78 },
      { type: 'emoji', text: '💌', label: '米崽来信', size: 74 },
      { type: 'pill', text: '最强 3500', bg: '#ffde79', fg: '#4a2611', label: '3500标签', size: 150 },
      { type: 'pill', text: '米崽报道 🐾', bg: '#ffd8e6', fg: '#8f294d', label: '米崽标签', size: 156 },
      { type: 'pill', text: '绝对没流口水!', bg: '#d4ecff', fg: '#20476c', label: '嘴硬标签', size: 176 }
    ]
  };

  function setupSuperDiy() {
    const dlg = document.getElementById('diyDialog');
    const canvas = document.getElementById('diyCanvas');
    if (!dlg || !canvas) return;
    const ctx = canvas.getContext('2d');

    const layerNameEl = document.getElementById('diyLayerName');
    const slidersBox = document.getElementById('diyLayerSliders');
    const mouseHintEl = document.getElementById('diyMouseHint');
    const editBgBtn = document.getElementById('diyEditBgBtn');
    const flipBtn = document.getElementById('diyFlipBtn');
    const resetTfBtn = document.getElementById('diyResetTfBtn');
    const frontBtn = document.getElementById('diyFrontBtn');
    const delLayerBtn = document.getElementById('diyDelLayerBtn');

    const BG_ASSETS = {
      dance: '/stars/huashengmi/assets/dance-small.webp',
      music: '/stars/huashengmi/assets/music.webp',
      cinema: '/stars/huashengmi/assets/cinema.webp'
    };

    const readyBackgrounds = new Map();
    const BG_ID = '__diy_bg__';
    const PHOTO_BOX = { x: 42, y: 46, w: 636, h: 612 };
    let nextId = 1;
    const state = {
      frame: 'polaroid',
      bg: 'blank',
      localBgImg: null,
      localBgName: '',
      bgTf: { x: 0, y: 0, scale: 1, rot: 0, flipX: false },
      bgDragLock: false,
      caption: '和宇宙可观测最强 3500 一起贴贴！',
      sign: '米崽 🐾',
      stTab: 'plush',
      layers: [],
      selectedId: null
    };

    syncWallStickersFn = items => {
      STICKER_GROUPS.wall = (Array.isArray(items) ? items : [])
        .filter(g => g && g.image_url && /^(https?:\/\/|\/(?!\/))/i.test(g.image_url))
        .slice(0, 30)
        .map(g => ({
          type: 'img',
          src: g.image_url,
          isUserPhoto: true,
          label: String(g.title || '拍立得美图').replace(/\[(UR|SSR|SR|R)\]/ig, '').trim().slice(0, 7) || '拍立得',
          size: 240
        }));
      if (state.stTab === 'wall') renderStickerTray();
    };

    function resetDefaultLayers() {
      state.localBgImg = null;
      state.localBgName = '';
      state.bgTf = { x: 0, y: 0, scale: 1, rot: 0, flipX: false };
      state.bgDragLock = false;
      state.bg = 'blank';
      state.layers = [];
      state.selectedId = null;
      document.querySelectorAll('[data-diy-bg]').forEach(b => b.classList.toggle('is-on', b.dataset.diyBg === 'blank'));
      syncLayerBar();
      draw(false);
    }

    function isLocalBgActive() {
      return state.bg === 'local' && Boolean(state.localBgImg);
    }

    function isBgSelected() {
      return state.selectedId === BG_ID || state.bgDragLock;
    }

    function selectedLayer() {
      if (state.selectedId === BG_ID) return null;
      return state.layers.find(l => l.id === state.selectedId) || null;
    }

    function activeTransformTarget() {
      if (isBgSelected()) return state.bgTf;
      return selectedLayer();
    }

    function syncLayerBar() {
      if (editBgBtn) {
        editBgBtn.hidden = false;
        editBgBtn.classList.toggle('is-on', isBgSelected());
        editBgBtn.textContent = isBgSelected() ? '✅ 正在调背景（点此退出）' : '✋ 鼠标调背景';
      }
      if (isBgSelected()) {
        const sc = Math.round(state.bgTf.scale * 100);
        const rt = Math.round(state.bgTf.rot);
        layerNameEl.textContent = isLocalBgActive()
          ? `本地背景（${state.localBgName || '自定义'}）· 缩放 ${sc}% · 旋转 ${rt}°`
          : `画布背景 · 缩放 ${sc}% · 旋转 ${rt}°`;
        if (mouseHintEl) mouseHintEl.textContent = '🖱️ 左键拖移 · 滚轮缩放 · 右键拖或拖右上角 ↻ 旋转';
        slidersBox.hidden = false;
        if (frontBtn) frontBtn.hidden = true;
        if (delLayerBtn) {
          delLayerBtn.hidden = !isLocalBgActive();
          delLayerBtn.textContent = '🗑 清除本地背景';
        }
        return;
      }
      const l = selectedLayer();
      if (!l) {
        layerNameEl.textContent = '鼠标操作：点贴纸/空白背景即可拖拽移位 · 滚轮缩放 · 右键拖旋转';
        slidersBox.hidden = true;
        return;
      }
      const sc = Math.round(l.scale * 100);
      const rt = Math.round(l.rot);
      layerNameEl.textContent = `已选中：${l.label}（缩放 ${sc}% · 旋转 ${rt}°）`;
      if (mouseHintEl) mouseHintEl.textContent = '🖱️ 左键拖移 · 滚轮/右下角 ⤢ 缩放 · 顶部 ↻ /右键旋转';
      slidersBox.hidden = false;
      if (frontBtn) frontBtn.hidden = false;
      if (delLayerBtn) {
        delLayerBtn.hidden = false;
        delLayerBtn.textContent = '🗑 删除';
      }
    }

    function drawHandleCircle(x, y, symbol, fill) {
      ctx.save();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(x, y, 16, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(symbol, x, y + 1);
      ctx.restore();
    }

    function getLayerHandles(l) {
      const box = Math.max(76, l.size * l.scale * 0.92);
      const rad = (l.rot * Math.PI) / 180;
      const cos = Math.cos(rad), sin = Math.sin(rad);
      const localToWorld = (lx, ly) => ({
        x: l.x + lx * cos - ly * sin,
        y: l.y + lx * sin + ly * cos
      });
      return {
        rot: localToWorld(0, -box / 2 - 22),
        scale: localToWorld(box / 2, box / 2)
      };
    }

    function getBgHandles() {
      return {
        rot: { x: PHOTO_BOX.x + PHOTO_BOX.w - 30, y: PHOTO_BOX.y + 30 },
        scale: { x: PHOTO_BOX.x + PHOTO_BOX.w - 30, y: PHOTO_BOX.y + PHOTO_BOX.h - 30 }
      };
    }

    function drawCuteBg(px, py, pw, ph, forExport) {
      const tf = state.bgTf;
      ctx.fillStyle = '#fff5e9';
      ctx.fillRect(px, py, pw, ph);

      ctx.save();
      ctx.translate(px + pw / 2 + tf.x, py + ph / 2 + tf.y);
      ctx.rotate((tf.rot * Math.PI) / 180);
      ctx.scale((tf.flipX ? -1 : 1) * tf.scale, tf.scale);

      if (isLocalBgActive()) {
        const img = state.localBgImg;
        const baseSc = Math.max(pw / img.width, ph / img.height);
        const dw = img.width * baseSc;
        const dh = img.height * baseSc;
        ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
      } else if (BG_ASSETS[state.bg]) {
        const bgImg = readyBackgrounds.get(state.bg);
        if (bgImg) {
          const baseSc = Math.max(pw / bgImg.width, ph / bgImg.height);
          const dw = bgImg.width * baseSc;
          const dh = bgImg.height * baseSc;
          ctx.drawImage(bgImg, -dw * 0.62, -dh / 2, dw, dh);
        }
        ctx.fillStyle = 'rgba(255, 248, 238, 0.14)';
        ctx.fillRect(-pw, -ph, pw * 2, ph * 2);
      } else if (state.bg === 'blank') {
        ctx.fillStyle = '#fffdf8';
        ctx.fillRect(-pw * 2, -ph * 2, pw * 4, ph * 4);
      } else {
        // 程序化 7 款超可爱背景（同样支持缩放旋转与平移！）
        const rx = -pw / 2, ry = -ph / 2;
        if (state.bg === 'strawberry') {
          ctx.fillStyle = '#fff0f5';
          ctx.fillRect(rx - pw, ry - ph, pw * 3, ph * 3);
          ctx.fillStyle = 'rgba(255, 178, 204, 0.36)';
          for (let x = rx - pw; x < rx + pw * 2; x += 56) ctx.fillRect(x, ry - ph, 24, ph * 3);
          for (let y = ry - ph; y < ry + ph * 2; y += 56) ctx.fillRect(rx - pw, y, pw * 3, 24);
        } else if (state.bg === 'picnic') {
          ctx.fillStyle = '#fff9f2';
          ctx.fillRect(rx - pw, ry - ph, pw * 3, ph * 3);
          ctx.fillStyle = 'rgba(255, 208, 128, 0.34)';
          for (let x = rx - pw; x < rx + pw * 2; x += 64) ctx.fillRect(x, ry - ph, 32, ph * 3);
          ctx.fillStyle = 'rgba(255, 182, 206, 0.3)';
          for (let y = ry - ph; y < ry + ph * 2; y += 64) ctx.fillRect(rx - pw, y, pw * 3, 32);
        } else if (state.bg === 'sky') {
          const g = ctx.createLinearGradient(0, ry, 0, ry + ph);
          g.addColorStop(0, '#a8dcff');
          g.addColorStop(0.65, '#dcf2ff');
          g.addColorStop(1, '#fff6eb');
          ctx.fillStyle = g;
          ctx.fillRect(rx - pw, ry - ph, pw * 3, ph * 3);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
          [[-200, -140, 48], [-155, -148, 56], [-110, -135, 42], [150, -90, 45], [195, -100, 58], [245, -85, 40]].forEach(([cx, cy, r]) => {
            ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
          });
        } else if (state.bg === 'cheese') {
          ctx.fillStyle = '#fff5cc';
          ctx.fillRect(rx - pw, ry - ph, pw * 3, ph * 3);
          ctx.fillStyle = 'rgba(255, 210, 96, 0.55)';
          for (let y = ry - ph; y < ry + ph * 2; y += 56) {
            for (let x = rx - pw + ((Math.abs(Math.round(y / 56)) % 2) ? 28 : 0); x < rx + pw * 2; x += 64) {
              ctx.beginPath(); ctx.arc(x, y, 11, 0, Math.PI * 2); ctx.fill();
            }
          }
        } else if (state.bg === 'starry') {
          const g = ctx.createLinearGradient(rx, ry, rx + pw, ry + ph);
          g.addColorStop(0, '#3e2d5e');
          g.addColorStop(0.5, '#7e5591');
          g.addColorStop(1, '#f4a9c7');
          ctx.fillStyle = g;
          ctx.fillRect(rx - pw, ry - ph, pw * 3, ph * 3);
          ctx.fillStyle = 'rgba(255, 246, 200, 0.8)';
          for (let i = 0; i < 48; i++) {
            const sx = rx + ((i * 137) % pw), sy = ry + ((i * 97) % ph), sr = 2 + (i % 4);
            ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
          }
        } else if (state.bg === 'lacecream') {
          ctx.fillStyle = '#fffaf0';
          ctx.fillRect(rx - pw, ry - ph, pw * 3, ph * 3);
          ctx.strokeStyle = 'rgba(232, 195, 162, 0.45)';
          ctx.lineWidth = 2;
          for (let y = ry - ph; y < ry + ph * 2; y += 34) {
            ctx.beginPath(); ctx.moveTo(rx - pw, y); ctx.lineTo(rx + pw * 2, y); ctx.stroke();
          }
        } else {
          const g = ctx.createLinearGradient(rx, ry, rx + pw, ry + ph);
          g.addColorStop(0, '#ffc7e2');
          g.addColorStop(0.35, '#fff0b3');
          g.addColorStop(0.7, '#bce6ff');
          g.addColorStop(1, '#e1c6ff');
          ctx.fillStyle = g;
          ctx.fillRect(rx - pw, ry - ph, pw * 3, ph * 3);
        }
      }
      ctx.restore();

      if (!forExport && isBgSelected()) {
        ctx.save();
        ctx.strokeStyle = '#d99b26';
        ctx.lineWidth = 4;
        ctx.setLineDash([10, 7]);
        ctx.strokeRect(px + 6, py + 6, pw - 12, ph - 12);
        ctx.restore();
      }
    }

    function draw(forExport = false) {
      const W = canvas.width, H = canvas.height;
      ctx.clearRect(0, 0, W, H);
      const isDarkFrame = state.frame === 'film';

      // 10 款可爱高颜值相框外框底色与装饰
      if (state.frame === 'tv') {
        ctx.fillStyle = '#ffbfd0';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = '#e787a4';
        ctx.lineWidth = 14;
        ctx.strokeRect(7, 7, W - 14, H - 14);
      } else if (state.frame === 'toploader') {
        const g = ctx.createLinearGradient(0, 0, W, H);
        g.addColorStop(0, '#edf8ff');
        g.addColorStop(0.5, '#ffffff');
        g.addColorStop(1, '#ffeef7');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = '#b9d9f3';
        ctx.lineWidth = 10;
        ctx.strokeRect(12, 12, W - 24, H - 24);
      } else if (state.frame === 'lace') {
        ctx.fillStyle = '#fff1f5';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#ffffff';
        for (let x = 22; x < W; x += 36) {
          ctx.beginPath(); ctx.arc(x, 12, 16, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(x, H - 12, 16, 0, Math.PI * 2); ctx.fill();
        }
        for (let y = 22; y < H; y += 36) {
          ctx.beginPath(); ctx.arc(12, y, 16, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(W - 12, y, 16, 0, Math.PI * 2); ctx.fill();
        }
      } else if (state.frame === 'film') {
        ctx.fillStyle = '#231d1c';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#fff5e4';
        for (let y = 26; y < H - 20; y += 46) {
          ctx.beginPath(); ctx.roundRect(10, y, 18, 26, 4); ctx.fill();
          ctx.beginPath(); ctx.roundRect(W - 28, y, 18, 26, 4); ctx.fill();
        }
        ctx.fillStyle = '#f5c26b';
        ctx.font = '900 13px monospace';
        ctx.textAlign = 'left';
        ctx.fillText('PEANUT 3500 FILM · 35MM', 44, 28);
        ctx.textAlign = 'right';
        ctx.fillText('EXP 24A  ▲', W - 44, 28);
      } else if (state.frame === 'gingham') {
        ctx.fillStyle = '#fffaf0';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = 'rgba(255, 198, 214, 0.36)';
        for (let x = 0; x < W; x += 36) ctx.fillRect(x, 0, 18, H);
        ctx.fillStyle = 'rgba(255, 224, 130, 0.32)';
        for (let y = 0; y < H; y += 36) ctx.fillRect(0, y, W, 18);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 10;
        ctx.strokeRect(5, 5, W - 10, H - 10);
      } else if (state.frame === 'ticket') {
        ctx.fillStyle = '#fff5d9';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = '#e5a94c';
        ctx.lineWidth = 5;
        ctx.strokeRect(14, 14, W - 28, H - 28);
        // 检票虚线与左右半圆撕口
        ctx.save();
        ctx.strokeStyle = '#d98a4a';
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 8]);
        ctx.beginPath(); ctx.moveTo(28, 680); ctx.lineTo(W - 28, 680); ctx.stroke();
        ctx.restore();
        ctx.fillStyle = '#2d1c14';
        ctx.beginPath(); ctx.arc(0, 680, 22, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(W, 680, 22, 0, Math.PI * 2); ctx.fill();
        // 顶部演唱会标签
        ctx.fillStyle = '#a84d20';
        ctx.font = '900 14px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('★ PEANUT DANCE CLUB LIVE · VIP ADMIT ONE ★', W / 2, 32);
      } else if (state.frame === 'stamp') {
        ctx.fillStyle = '#e9d6be';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#fffdf8';
        ctx.fillRect(18, 18, W - 36, H - 36);
        ctx.fillStyle = '#e9d6be';
        for (let x = 22; x < W - 14; x += 28) {
          ctx.beginPath(); ctx.arc(x, 18, 8, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(x, H - 18, 8, 0, Math.PI * 2); ctx.fill();
        }
        for (let y = 22; y < H - 14; y += 28) {
          ctx.beginPath(); ctx.arc(18, y, 8, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(W - 18, y, 8, 0, Math.PI * 2); ctx.fill();
        }
      } else if (state.frame === 'holoframe') {
        const g = ctx.createLinearGradient(0, 0, W, H);
        g.addColorStop(0, '#ffd4e8');
        g.addColorStop(0.35, '#fff3b8');
        g.addColorStop(0.7, '#c7ecff');
        g.addColorStop(1, '#e6d0ff');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = 'rgba(255,255,255,.88)';
        ctx.lineWidth = 10;
        ctx.strokeRect(10, 10, W - 20, H - 20);
      } else if (state.frame === 'minimal') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, W, H);
      } else {
        ctx.fillStyle = '#fffdf8';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = '#ead8c0';
        ctx.lineWidth = 4;
        ctx.strokeRect(2, 2, W - 4, H - 4);
      }

      const px = state.frame === 'minimal' ? 20 : PHOTO_BOX.x;
      const py = state.frame === 'minimal' ? 20 : PHOTO_BOX.y;
      const pw = state.frame === 'minimal' ? (W - 40) : PHOTO_BOX.w;
      const ph = state.frame === 'minimal' ? 656 : PHOTO_BOX.h;

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(px, py, pw, ph, state.frame === 'tv' ? 34 : (state.frame === 'minimal' ? 10 : 18));
      ctx.clip();

      drawCuteBg(px, py, pw, ph, forExport);

      if (!forExport && state.bg === 'blank' && !state.layers.length && !state.localBgImg) {
        ctx.save();
        ctx.strokeStyle = 'rgba(180, 145, 108, 0.32)';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([10, 8]);
        ctx.strokeRect(px + 28, py + 28, pw - 56, ph - 56);
        ctx.setLineDash([]);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(130, 96, 68, 0.56)';
        ctx.font = '800 22px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText('🤍 空白画墙已就绪', px + pw / 2, py + ph / 2 - 18);
        ctx.fillStyle = 'rgba(130, 96, 68, 0.44)';
        ctx.font = '600 15px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText('在左侧选相框 / 背景 / 拍立得墙贴纸，或导入本地照片自由创作', px + pw / 2, py + ph / 2 + 18);
        ctx.restore();
      }

      // 逐层绘制贴纸与照片
      for (const l of state.layers) {
        ctx.save();
        ctx.translate(l.x, l.y);
        ctx.rotate((l.rot * Math.PI) / 180);
        if (l.flipX) ctx.scale(-1, 1);
        const s = l.size * l.scale;
        if (l.type === 'img' && l.img) {
          const ratio = l.img.width / Math.max(1, l.img.height);
          const dw = ratio >= 1 ? s : s * ratio;
          const dh = ratio >= 1 ? s / ratio : s;
          if (l.isUserPhoto) {
            ctx.save();
            ctx.beginPath();
            ctx.roundRect(-dw / 2, -dh / 2, dw, dh, 18);
            ctx.clip();
            ctx.drawImage(l.img, -dw / 2, -dh / 2, dw, dh);
            ctx.restore();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 8;
            ctx.beginPath();
            ctx.roundRect(-dw / 2, -dh / 2, dw, dh, 18);
            ctx.stroke();
          } else {
            ctx.drawImage(l.img, -dw / 2, -dh / 2, dw, dh);
          }
        } else if (l.type === 'emoji') {
          ctx.font = `${Math.round(s)}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(l.text, 0, 0);
        } else if (l.type === 'stamp3500') {
          drawOfficialStamp(ctx, 0, 0, s / 2);
        } else if (l.type === 'pill') {
          const fs = Math.max(16, Math.round(24 * l.scale));
          ctx.font = `900 ${fs}px "PingFang SC", "Microsoft YaHei", sans-serif`;
          const tw = ctx.measureText(l.text).width + 32;
          const th = fs + 20;
          ctx.fillStyle = l.bg;
          ctx.beginPath();
          ctx.roundRect(-tw / 2, -th / 2, tw, th, 99);
          ctx.fill();
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.fillStyle = l.fg;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(l.text, 0, 1);
        }

        if (!forExport && l.id === state.selectedId) {
          ctx.strokeStyle = '#e06794';
          ctx.lineWidth = 3;
          ctx.setLineDash([8, 6]);
          const box = Math.max(76, s * 0.92);
          ctx.strokeRect(-box / 2, -box / 2, box, box);
        }
        ctx.restore();
      }

      // 透明咕卡套斜光高光
      if (state.frame === 'toploader' || state.frame === 'holoframe') {
        const glare = ctx.createLinearGradient(px, py, px + pw, py + ph);
        glare.addColorStop(0, 'rgba(255,255,255,.32)');
        glare.addColorStop(0.28, 'rgba(255,255,255,0)');
        glare.addColorStop(0.55, 'rgba(255,255,255,.22)');
        glare.addColorStop(0.75, 'rgba(255,255,255,0)');
        ctx.fillStyle = glare;
        ctx.fillRect(px, py, pw, ph);
      }

      ctx.restore();

      // 格纹胶带相框顶部斜贴和纸胶带装饰
      if (state.frame === 'gingham') {
        ctx.save();
        ctx.translate(160, 44); ctx.rotate(-0.18);
        ctx.fillStyle = 'rgba(255, 222, 121, 0.85)'; ctx.fillRect(-52, -14, 104, 28);
        ctx.restore();
        ctx.save();
        ctx.translate(W - 160, 44); ctx.rotate(0.16);
        ctx.fillStyle = 'rgba(182, 223, 252, 0.85)'; ctx.fillRect(-52, -14, 104, 28);
        ctx.restore();
      }

      // 电视边框线条
      if (state.frame === 'tv') {
        ctx.strokeStyle = '#7c4558';
        ctx.lineWidth = 8;
        ctx.beginPath(); ctx.roundRect(px, py, pw, ph, 34); ctx.stroke();
      }

      // 底部配文区
      ctx.textAlign = 'left';
      ctx.fillStyle = isDarkFrame ? '#fff5e4' : '#4a2611';
      ctx.font = '850 28px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(state.caption || '花生米的练舞室', 48, 738);

      ctx.fillStyle = isDarkFrame ? '#d6c2a8' : '#8b6852';
      ctx.font = '700 19px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText("Peanut's Dance Club · 虎牙 31456621", 48, 786);

      ctx.textAlign = 'right';
      ctx.fillStyle = isDarkFrame ? '#ffde79' : '#a84d20';
      ctx.font = '850 22px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('—— ' + (state.sign || '米崽 🐾'), W - 48, 836);

      // 非导出模式下：在选中项上绘制直接可拖的鼠标旋转(↻)与缩放(⤢)手柄
      if (!forExport) {
        if (isBgSelected()) {
          const h = getBgHandles();
          drawHandleCircle(h.rot.x, h.rot.y, '↻', '#d99b26');
          drawHandleCircle(h.scale.x, h.scale.y, '⤢', '#2c82c9');
        } else {
          const sel = selectedLayer();
          if (sel) {
            const h = getLayerHandles(sel);
            drawHandleCircle(h.rot.x, h.rot.y, '↻', '#e06794');
            drawHandleCircle(h.scale.x, h.scale.y, '⤢', '#d99b26');
          }
        }
      }
    }

    function renderStickerTray() {
      const tray = document.getElementById('diyStickerTray');
      tray.textContent = '';
      const list = STICKER_GROUPS[state.stTab] || [];
      if (!list.length && state.stTab === 'wall') {
        const empty = document.createElement('div');
        empty.style.cssText = 'grid-column:1/-1;font-size:12px;color:#8b6852;text-align:center;padding:12px 6px';
        empty.textContent = '拍立得墙照片正在加载中，或去拍立得墙投稿更多美图～';
        tray.append(empty);
        return;
      }
      list.forEach(item => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'diy-st-btn';
        if (item.type === 'img') {
          const im = document.createElement('img');
          im.src = item.src;
          im.alt = item.label;
          btn.append(im);
        } else {
          const sp = document.createElement('span');
          sp.className = 'st-ico';
          sp.textContent = item.type === 'stamp3500' ? '★' : (item.type === 'pill' ? '🏷️' : item.text);
          btn.append(sp);
        }
        const lb = document.createElement('span');
        lb.textContent = item.label;
        btn.append(lb);
        btn.addEventListener('click', async () => {
          const img = item.type === 'img' ? await loadImage(item.src) : null;
          if (item.type === 'img' && !img) { notifyToast('这张图片暂时加载失败，请稍后再试'); return; }
          const layer = Object.assign({}, item, {
            id: nextId++,
            img,
            x: 240 + Math.random() * 240,
            y: 220 + Math.random() * 260,
            scale: 1,
            rot: Math.round(Math.random() * 16 - 8),
            flipX: false
          });
          state.layers.push(layer);
          state.bgDragLock = false;
          state.selectedId = layer.id;
          syncLayerBar();
          draw(false);
        });
        tray.append(btn);
      });
    }

    // 纯鼠标直操：左键拖拽移位 / 滚轮缩放 / 拖 ↻ 手柄或右键拖拽旋转 / 拖 ⤢ 手柄缩放
    let dragInfo = null;
    function canvasCoords(e) {
      const r = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - r.left) / r.width) * canvas.width,
        y: ((e.clientY - r.top) / r.height) * canvas.height
      };
    }
    const nearPt = (a, b, r = 24) => Math.hypot(a.x - b.x, a.y - b.y) <= r;

    canvas.addEventListener('contextmenu', e => e.preventDefault());

    canvas.addEventListener('pointerdown', e => {
      const pt = canvasCoords(e);
      const isRightRot = e.button === 2 || e.shiftKey;
      const bgCenter = { x: PHOTO_BOX.x + PHOTO_BOX.w / 2, y: PHOTO_BOX.y + PHOTO_BOX.h / 2 };

      // 1. 先检查当前选中项的 ↻ 旋转 / ⤢ 缩放手柄
      if (isBgSelected()) {
        const h = getBgHandles();
        if (nearPt(pt, h.rot) || isRightRot) {
          dragInfo = {
            id: e.pointerId, mode: 'rot', target: state.bgTf,
            cx: bgCenter.x, cy: bgCenter.y,
            startAng: Math.atan2(pt.y - bgCenter.y, pt.x - bgCenter.x),
            origRot: state.bgTf.rot
          };
          canvas.setPointerCapture(e.pointerId);
          return;
        }
        if (nearPt(pt, h.scale)) {
          dragInfo = {
            id: e.pointerId, mode: 'scale', target: state.bgTf,
            cx: bgCenter.x, cy: bgCenter.y,
            startDist: Math.max(20, Math.hypot(pt.x - bgCenter.x, pt.y - bgCenter.y)),
            origScale: state.bgTf.scale
          };
          canvas.setPointerCapture(e.pointerId);
          return;
        }
      } else {
        const sel = selectedLayer();
        if (sel) {
          const h = getLayerHandles(sel);
          if (nearPt(pt, h.rot) || isRightRot) {
            dragInfo = {
              id: e.pointerId, mode: 'rot', target: sel,
              cx: sel.x, cy: sel.y,
              startAng: Math.atan2(pt.y - sel.y, pt.x - sel.x),
              origRot: sel.rot
            };
            canvas.setPointerCapture(e.pointerId);
            return;
          }
          if (nearPt(pt, h.scale)) {
            dragInfo = {
              id: e.pointerId, mode: 'scale', target: sel,
              cx: sel.x, cy: sel.y,
              startDist: Math.max(20, Math.hypot(pt.x - sel.x, pt.y - sel.y)),
              origScale: sel.scale
            };
            canvas.setPointerCapture(e.pointerId);
            return;
          }
        }
      }

      // 2. 命中贴纸或背景进行移动
      let hit = null;
      if (!state.bgDragLock) {
        for (let i = state.layers.length - 1; i >= 0; i--) {
          const l = state.layers[i];
          const half = Math.max(44, (l.size * l.scale) * 0.52);
          if (Math.abs(pt.x - l.x) <= half && Math.abs(pt.y - l.y) <= half) {
            hit = l;
            break;
          }
        }
      }
      if (hit) {
        state.selectedId = hit.id;
        syncLayerBar();
        if (isRightRot) {
          dragInfo = { id: e.pointerId, mode: 'rot', target: hit, cx: hit.x, cy: hit.y, startAng: Math.atan2(pt.y - hit.y, pt.x - hit.x), origRot: hit.rot };
        } else {
          dragInfo = { id: e.pointerId, mode: 'move-layer', target: hit, ox: pt.x - hit.x, oy: pt.y - hit.y };
        }
        canvas.setPointerCapture(e.pointerId);
      } else if (pt.y <= 680) {
        state.selectedId = BG_ID;
        syncLayerBar();
        if (isRightRot) {
          dragInfo = { id: e.pointerId, mode: 'rot', target: state.bgTf, cx: bgCenter.x, cy: bgCenter.y, startAng: Math.atan2(pt.y - bgCenter.y, pt.x - bgCenter.x), origRot: state.bgTf.rot };
        } else {
          dragInfo = { id: e.pointerId, mode: 'move-bg', target: state.bgTf, ox: pt.x - state.bgTf.x, oy: pt.y - state.bgTf.y };
        }
        canvas.setPointerCapture(e.pointerId);
      } else {
        state.selectedId = null;
        syncLayerBar();
      }
      draw(false);
    });

    canvas.addEventListener('pointermove', e => {
      if (!dragInfo || e.pointerId !== dragInfo.id) return;
      const pt = canvasCoords(e);
      if (dragInfo.mode === 'move-bg') {
        dragInfo.target.x = Math.min(480, Math.max(-480, pt.x - dragInfo.ox));
        dragInfo.target.y = Math.min(480, Math.max(-480, pt.y - dragInfo.oy));
      } else if (dragInfo.mode === 'move-layer') {
        dragInfo.target.x = Math.min(680, Math.max(40, pt.x - dragInfo.ox));
        dragInfo.target.y = Math.min(670, Math.max(40, pt.y - dragInfo.oy));
      } else if (dragInfo.mode === 'rot') {
        const ang = Math.atan2(pt.y - dragInfo.cy, pt.x - dragInfo.cx);
        let deg = dragInfo.origRot + ((ang - dragInfo.startAng) * 180) / Math.PI;
        while (deg > 180) deg -= 360;
        while (deg < -180) deg += 360;
        dragInfo.target.rot = Math.round(deg);
        syncLayerBar();
      } else if (dragInfo.mode === 'scale') {
        const dist = Math.max(18, Math.hypot(pt.x - dragInfo.cx, pt.y - dragInfo.cy));
        dragInfo.target.scale = Math.min(3.2, Math.max(0.25, Number((dragInfo.origScale * (dist / dragInfo.startDist)).toFixed(2))));
        syncLayerBar();
      }
      draw(false);
    });
    canvas.addEventListener('pointerup', e => { if (dragInfo && e.pointerId === dragInfo.id) dragInfo = null; });
    canvas.addEventListener('pointercancel', () => { dragInfo = null; });
    canvas.addEventListener('wheel', e => {
      const target = activeTransformTarget();
      if (!target) return;
      e.preventDefault();
      const step = e.deltaY < 0 ? 0.08 : -0.08;
      target.scale = Math.min(3.2, Math.max(0.25, Number((target.scale + step).toFixed(2))));
      syncLayerBar();
      draw(false);
    }, { passive: false });

    // 本地导入主照片 / 背景 / 贴纸
    document.getElementById('diyLocalPhoto')?.addEventListener('change', async e => {
      const loaded = await readLocalImage(e.target.files?.[0]);
      e.target.value = '';
      if (!loaded) return;
      const layer = {
        id: nextId++,
        type: 'img',
        img: loaded.img,
        isUserPhoto: true,
        label: '本地照片：' + loaded.name.slice(0, 10),
        x: 360,
        y: 350,
        size: 460,
        scale: 1,
        rot: 0,
        flipX: false
      };
      state.layers.unshift(layer);
      state.bgDragLock = false;
      state.selectedId = layer.id;
      syncLayerBar();
      draw(false);
      notifyToast('📷 本地主照片已导入！直接鼠标拖拽、滚轮缩放、拖 ↻ 旋转～');
    });

    document.getElementById('diyLocalBg')?.addEventListener('change', async e => {
      const loaded = await readLocalImage(e.target.files?.[0]);
      e.target.value = '';
      if (!loaded) return;
      state.localBgImg = loaded.img;
      state.localBgName = loaded.name.slice(0, 10);
      state.bgTf = { x: 0, y: 0, scale: 1, rot: 0, flipX: false };
      state.bg = 'local';
      state.bgDragLock = true;
      state.selectedId = BG_ID;
      document.querySelectorAll('[data-diy-bg]').forEach(b => b.classList.remove('is-on'));
      syncLayerBar();
      draw(false);
      notifyToast('🖼️ 本地背景已导入！现在直接用鼠标：左键拖移位、滚轮缩放、右键拖或拖右上角 ↻ 旋转！');
    });

    document.getElementById('diyLocalSticker')?.addEventListener('change', async e => {
      const loaded = await readLocalImage(e.target.files?.[0]);
      e.target.value = '';
      if (!loaded) return;
      const layer = {
        id: nextId++,
        type: 'img',
        img: loaded.img,
        label: '本地贴纸：' + loaded.name.slice(0, 10),
        x: 360,
        y: 340,
        size: 185,
        scale: 1,
        rot: 0,
        flipX: false
      };
      state.layers.push(layer);
      state.bgDragLock = false;
      state.selectedId = layer.id;
      syncLayerBar();
      draw(false);
      notifyToast('✨ 本地贴纸已放到画布！直接用鼠标拖拽、滚轮缩放、拖 ↻ 旋转～');
    });

    // 图像加载在绘制函数外完成，避免并发绘制破坏 Canvas 的状态栈。
    for (const [key, url] of Object.entries(BG_ASSETS)) {
      loadImage(url).then(img => {
        if (img) readyBackgrounds.set(key, img);
        if (state.bg === key) draw();
      });
    }

    // 相框、背景、贴纸 Tab 与快捷按钮
    document.querySelectorAll('[data-diy-frame]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.frame = btn.dataset.diyFrame;
        document.querySelectorAll('[data-diy-frame]').forEach(b => b.classList.toggle('is-on', b === btn));
        draw(false);
      });
    });
    document.querySelectorAll('[data-diy-bg]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.bg = btn.dataset.diyBg;
        state.bgTf = { x: 0, y: 0, scale: 1, rot: 0, flipX: false };
        document.querySelectorAll('[data-diy-bg]').forEach(b => b.classList.toggle('is-on', b === btn));
        syncLayerBar();
        draw(false);
      });
    });

    editBgBtn?.addEventListener('click', () => {
      const next = !isBgSelected();
      state.bgDragLock = next;
      state.selectedId = next ? BG_ID : null;
      syncLayerBar();
      draw(false);
    });
    document.querySelectorAll('[data-st-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.stTab = btn.dataset.stTab;
        document.querySelectorAll('[data-st-tab]').forEach(b => b.classList.toggle('is-on', b === btn));
        renderStickerTray();
      });
    });

    flipBtn?.addEventListener('click', () => {
      const t = activeTransformTarget();
      if (!t) return;
      t.flipX = !t.flipX;
      draw(false);
    });
    resetTfBtn?.addEventListener('click', () => {
      const t = activeTransformTarget();
      if (!t) return;
      t.scale = 1;
      t.rot = 0;
      t.flipX = false;
      if (isBgSelected()) { t.x = 0; t.y = 0; }
      syncLayerBar();
      draw(false);
    });
    frontBtn?.addEventListener('click', () => {
      const idx = state.layers.findIndex(l => l.id === state.selectedId);
      if (idx >= 0) {
        const [item] = state.layers.splice(idx, 1);
        state.layers.push(item);
        draw(false);
      }
    });
    delLayerBtn?.addEventListener('click', () => {
      if (isBgSelected() && isLocalBgActive()) {
        state.localBgImg = null;
        state.localBgName = '';
        state.bgTf = { x: 0, y: 0, scale: 1, rot: 0, flipX: false };
        state.bg = 'blank';
        state.bgDragLock = false;
        state.selectedId = null;
        document.querySelectorAll('[data-diy-bg]').forEach(b => b.classList.toggle('is-on', b.dataset.diyBg === 'blank'));
        syncLayerBar();
        draw(false);
        return;
      }
      state.layers = state.layers.filter(l => l.id !== state.selectedId);
      state.selectedId = null;
      syncLayerBar();
      draw(false);
    });

    document.getElementById('diyCaption')?.addEventListener('input', e => { state.caption = e.target.value; draw(false); });
    document.getElementById('diySign')?.addEventListener('input', e => { state.sign = e.target.value; draw(false); });
    document.getElementById('diyResetBtn')?.addEventListener('click', resetDefaultLayers);

    document.getElementById('diyDownloadBtn')?.addEventListener('click', async () => {
      try {
        if (BG_ASSETS[state.bg] && !readyBackgrounds.has(state.bg)) {
          notifyToast('背景图片仍未加载完成，请稍后重试或更换背景。');
          return;
        }
        draw(true);
        const a = document.createElement('a');
        a.download = '花生米超级咕卡拍立得.png';
        a.href = canvas.toDataURL('image/png');
        a.click();
        playApi?.addXp?.(12, '已生成高清咕卡拍立得，请查看浏览器下载。');
      } catch {
        notifyToast('保存失败，请换用本地照片后重试。');
      } finally {
        draw(false);
      }
    });

    renderStickerTray();
    syncLayerBar();
    document.addEventListener('click', e => {
      if (!e.target.closest('[data-open-diy]')) return;
      syncLayerBar();
      draw(false);
      if (!dlg.open) dlg.showModal();
    });
  }

  // ==================== 2. 3D 全息镭射 K-Pop 小卡祈愿机 & 集卡册（防拖拽 / 原神式保底 & 星辉兑换 / 拍立得墙联动） ====================
  function setupHoloCards() {
    const dlg = document.getElementById('cardsDialog');
    const cardEl = document.getElementById('holoCard');
    const binderEl = document.getElementById('holoBinderGrid');
    if (!dlg || !cardEl || !binderEl) return;

    const DUST_GAIN = { UR: 30, SSR: 12, SR: 3, R: 1 };
    const DUST_COST = { UR: 50, SSR: 28, SR: 12, R: 5 };
    const RANK_ORD = { UR: 4, SSR: 3, SR: 2, R: 1 };

    const basePool = (cfg.photocards || []).map(c => Object.assign({}, c));
    let galleryCards = [];
    let pool = basePool.slice();

    const wish = { owned: [], urPity: 0, ssrPity: 0, dust: 0, total: 0 };
    try {
      const oldOwned = JSON.parse(localStorage.getItem(CARDS_KEY) || '[]');
      if (Array.isArray(oldOwned)) wish.owned = [...new Set(oldOwned)];
      const saved = JSON.parse(localStorage.getItem(WISH_KEY) || '{}');
      if (saved && typeof saved === 'object') {
        if (Array.isArray(saved.owned)) wish.owned = [...new Set(saved.owned)];
        wish.urPity = Math.max(0, Math.min(29, Number(saved.urPity) || 0));
        wish.ssrPity = Math.max(0, Math.min(9, Number(saved.ssrPity) || 0));
        wish.dust = Math.max(0, Number(saved.dust) || 0);
        wish.total = Math.max(0, Number(saved.total) || 0);
      }
    } catch {}
    const saveWish = () => { try { localStorage.setItem(WISH_KEY, JSON.stringify(wish)); } catch {} };

    let currentCard = pool[0] || null;
    let flashTimer = null;

    let photoRarityMap = new Map();

    function rebuildPool() {
      // 仅给卡池缺少的档位补位，任何点赞分布下都兑现 10 抽和 30 抽保底。
      const ranks = new Set(galleryCards.map(c => c.rarity));
      const effectiveBase = basePool.map((c, idx) => {
        if (idx === 0 && !ranks.has('UR')) return { ...c, rarity: 'UR' };
        if (idx === 1 && !ranks.has('SSR')) return { ...c, rarity: 'SSR' };
        return c;
      });
      // 把高稀有的拍立得墙照片排在卡册前面，让玩家一眼看到高阶照片卡！
      pool = galleryCards.concat(effectiveBase);
      if (!currentCard || !pool.some(c => c.id === currentCard.id)) {
        currentCard = pool[0] || null;
      } else {
        // 如果当前正在展示的卡片稀有度因点赞变化而晋级，同步刷新它
        currentCard = pool.find(c => c.id === currentCard.id) || pool[0];
      }
      const syncEl = document.getElementById('holoSyncBadge');
      if (syncEl) {
        syncEl.textContent = galleryCards.length
          ? `📸 拍立得墙高阶卡 ${galleryCards.length} 张（按点赞动态评级）`
          : '📸 拍立得墙新图将自动作为高阶卡入池';
      }
      if (dlg.open && currentCard) showCard(currentCard);
      else renderBinder();
    }

    syncGalleryCardsFn = items => {
      if (!Array.isArray(items)) return;
      const valid = items.filter(g => g && g.image_url && /^(https?:\/\/|\/(?!\/))/i.test(g.image_url));
      photoRarityMap = computeGalleryRarityMap(valid);
      galleryCards = valid.map((g, idx) => {
        const rawTitle = String(g.title || '拍立得典藏美图').trim();
        const rarity = photoRarityMap.get(String(g.id)) || 'SR';
        const cleanTitle = rawTitle.replace(/\[(UR|SSR|SR|R)\]/ig, '').trim() || '拍立得典藏美图';
        const likes = Number(g.likes) || 0;
        return {
          id: 'gal-' + g.id,
          no: 'WALL.' + String(idx + 1).padStart(2, '0'),
          rarity,
          likes,
          title: cleanTitle,
          subtitle: `📸 拍立得墙 · ♥ ${likes} 赞（人气评级 ${rarity}）`,
          image: g.image_url,
          bg: g.image_url,
          isPhotoCard: true,
          note: `来自星光拍立得馆的真实高阶照片卡！当前获赞 ♥ ${likes}（点赞越多稀有度越高），作者：@${g.author_nick || '水友分享'}。`
        };
      });
      rebuildPool();
    };

    function syncHud() {
      const ownedInPool = wish.owned.filter(id => pool.some(c => c.id === id)).length;
      const dockEl = document.getElementById('cardDockCount');
      const progEl = document.getElementById('holoProgress');
      const urEl = document.getElementById('wishUrPity');
      const ssrEl = document.getElementById('wishSsrPity');
      const dustEl = document.getElementById('wishDust');
      const totEl = document.getElementById('wishTotal');
      if (dockEl) dockEl.textContent = `${ownedInPool}/${pool.length}`;
      if (progEl) progEl.textContent = `${ownedInPool} / ${pool.length}`;
      if (urEl) urEl.textContent = `${Math.max(1, 30 - wish.urPity)} 抽`;
      if (ssrEl) ssrEl.textContent = `${Math.max(1, 10 - wish.ssrPity)} 抽`;
      if (dustEl) dustEl.textContent = String(wish.dust);
      if (totEl) totEl.textContent = `${wish.total} 抽`;
    }

    function showCard(c) {
      if (!c) return;
      currentCard = c;
      cardEl.classList.remove('is-flipped');
      document.getElementById('holoFlipBtn')?.setAttribute('aria-pressed', 'false');
      cardEl.classList.toggle('is-photo', Boolean(c.isPhotoCard));
      cardEl.dataset.rarity = c.rarity;
      document.getElementById('holoBg').style.backgroundImage = 'url(' + JSON.stringify(c.bg) + ')';
      const imgEl = document.getElementById('holoImg');
      if (imgEl) { imgEl.src = c.image; imgEl.draggable = false; }
      document.getElementById('holoRarity').textContent = c.rarity;
      document.getElementById('holoNo').textContent = c.no;
      document.getElementById('holoName').textContent = c.title;
      document.getElementById('holoSub').textContent = c.subtitle;
      document.getElementById('holoBackTitle').textContent = c.title;
      document.getElementById('holoBackNote').textContent = c.note;
      document.getElementById('holoBackNo').textContent = `${c.no} · ${c.rarity}`;
      renderBinder();
    }

    function triggerWishFlash(rarity) {
      const fl = document.getElementById('wishFlash');
      const txt = document.getElementById('wishFlashText');
      if (!fl || !txt) return;
      fl.hidden = false;
      fl.className = 'wish-flash ' + (rarity === 'UR' ? 'is-ur' : (rarity === 'SSR' ? 'is-ssr' : 'is-sr'));
      txt.textContent = rarity === 'UR' ? '🌟 ★★★★★ 金光出货!!' : (rarity === 'SSR' ? '💜 ★★★★ 紫光闪耀!' : '✨ 祈愿成功!');
      clearTimeout(flashTimer);
      flashTimer = setTimeout(() => { fl.hidden = true; }, 760);
    }

    function renderBinder() {
      binderEl.textContent = '';
      pool.forEach(c => {
        const has = wish.owned.includes(c.id);
        const cost = DUST_COST[c.rarity] || 12;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'holo-mini' + (currentCard && currentCard.id === c.id ? ' is-active' : '') + (has ? '' : ' is-locked');
        btn.title = has ? `点击赏析：${c.title}` : `未解锁 · 点击消耗 ${cost} 米粒星辉定轨兑换`;
        const img = document.createElement('img');
        img.loading = 'lazy';
        img.src = c.image;
        img.alt = has ? c.title : '未解锁小卡';
        img.draggable = false;
        const tag = document.createElement('span');
        tag.className = 'hm-r r-' + c.rarity;
        tag.textContent = `${c.rarity} · ${c.no}`;
        const name = document.createElement('span');
        name.textContent = has ? c.title.slice(0, 9) : '??? 未解锁';
        btn.append(img, tag, name);
        if (!has) {
          const costEl = document.createElement('span');
          costEl.className = 'hm-cost';
          costEl.textContent = `✨ ${cost} 星辉兑换`;
          btn.append(costEl);
          btn.addEventListener('click', () => {
            if (wish.dust < cost) {
              notifyToast(`✨ 米粒星辉不足（当前 ${wish.dust} / 需要 ${cost}），多抽几发重复卡即可攒星辉兑换！`);
              return;
            }
            wish.dust -= cost;
            wish.owned.push(c.id);
            saveWish();
            showCard(c);
            triggerWishFlash(c.rarity);
            notifyToast(`🎉 星辉定轨兑换成功！已收入【${c.rarity}】${c.title}！`);
          });
        } else {
          btn.addEventListener('click', () => showCard(c));
        }
        binderEl.append(btn);
      });
      syncHud();
    }

    function pickCardOfRarity(rarity) {
      const bucket = pool.filter(c => c.rarity === rarity);
      if (bucket.length) return bucket[Math.floor(Math.random() * bucket.length)];
      return pool[Math.floor(Math.random() * pool.length)];
    }

    // 原神风格抽卡算法：UR 2%（24抽起软保底递增，30抽必金光）/ SSR 10%（10抽必出SSR+）/ SR 33% / R 55%
    function rollSingleWish() {
      wish.total += 1;
      wish.urPity += 1;
      wish.ssrPity += 1;

      const urChance = wish.urPity >= 30 ? 1 : (wish.urPity >= 24 ? 0.02 + (wish.urPity - 23) * 0.14 : 0.02);
      const r = Math.random();
      let rarity = 'R';
      if (r < urChance) {
        rarity = 'UR';
      } else if (wish.ssrPity >= 10 || r < urChance + 0.10) {
        rarity = 'SSR';
      } else if (r < urChance + 0.10 + 0.33) {
        rarity = 'SR';
      }

      if (rarity === 'UR') { wish.urPity = 0; wish.ssrPity = 0; }
      else if (rarity === 'SSR') { wish.ssrPity = 0; }

      const card = pickCardOfRarity(rarity);
      const isNew = !wish.owned.includes(card.id);
      let dustGained = 0;
      if (isNew) {
        wish.owned.push(card.id);
      } else {
        dustGained = DUST_GAIN[card.rarity] || 1;
        wish.dust += dustGained;
      }
      return { card, isNew, dustGained };
    }

    function renderTenResults(results, totalDust) {
      const box = document.getElementById('wishTenBox');
      const grid = document.getElementById('wishTenGrid');
      const title = document.getElementById('wishTenTitle');
      if (!box || !grid) return;
      const newCount = results.filter(x => x.isNew).length;
      if (title) title.textContent = `🌟 十连祈愿结果（新卡 ${newCount} 张 · 重复转化 +${totalDust} 星辉）`;
      grid.textContent = '';
      results.forEach(item => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'wish-ten-item r-' + item.card.rarity;
        const im = document.createElement('img');
        im.src = item.card.image;
        im.alt = item.card.title;
        im.draggable = false;
        const t = document.createElement('span');
        t.textContent = `${item.card.rarity} ${item.card.title.slice(0, 5)}`;
        b.append(im, t);
        if (item.isNew) {
          const nw = document.createElement('em');
          nw.textContent = 'NEW';
          b.append(nw);
        }
        b.addEventListener('click', () => showCard(item.card));
        grid.append(b);
      });
      box.hidden = false;
    }

    function drawCards(count) {
      if (!pool.length) return;
      const results = [];
      let best = null;
      let totalDust = 0;
      for (let i = 0; i < count; i++) {
        const res = rollSingleWish();
        results.push(res);
        totalDust += res.dustGained;
        if (!best || (RANK_ORD[res.card.rarity] || 0) > (RANK_ORD[best.rarity] || 0)) best = res.card;
      }
      saveWish();
      showCard(best);
      triggerWishFlash(best.rarity);
      if (count >= 10) renderTenResults(results, totalDust);

      const newCount = results.filter(x => x.isNew).length;
      if (best.rarity === 'UR') {
        playApi?.unlock3500?.('抽中金光 UR 闪卡！');
        notifyToast(`🌟 金光出货！欧气爆棚抽中【UR】${best.title}！`);
      } else if (count >= 10) {
        notifyToast(`💜 十连完成！最高【${best.rarity}】· 新卡 ${newCount} 张 · 星辉 +${totalDust}`);
      } else {
        notifyToast(newCount ? `✨ 新收录【${best.rarity}】${best.title}！` : `✨ 抽中【${best.rarity}】${best.title}（重复转化 +${totalDust} 星辉）`);
      }
      playApi?.addXp?.(count >= 10 ? 15 : 4);
    }

    // 100% 禁止小卡内图片被鼠标误拖拽（彻底解决截图中的主体拖动现象）
    cardEl.addEventListener('dragstart', e => e.preventDefault());
    document.getElementById('holoImg')?.addEventListener('dragstart', e => e.preventDefault());

    // 真实 3D 倾斜与彩虹镭射光斑追踪
    cardEl.addEventListener('pointermove', e => {
      if (cardEl.classList.contains('is-flipped')) return;
      const r = cardEl.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      cardEl.style.setProperty('--ry', ((px - 0.5) * 24).toFixed(1) + 'deg');
      cardEl.style.setProperty('--rx', ((0.5 - py) * 20).toFixed(1) + 'deg');
      cardEl.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
      cardEl.style.setProperty('--my', (py * 100).toFixed(1) + '%');
    });
    cardEl.addEventListener('pointerleave', () => {
      cardEl.style.setProperty('--rx', '0deg');
      cardEl.style.setProperty('--ry', '0deg');
    });
    const flipBtn = document.getElementById('holoFlipBtn');
    function flipCard() {
      flipBtn?.setAttribute('aria-pressed', String(cardEl.classList.toggle('is-flipped')));
    }
    cardEl.addEventListener('click', flipCard);
    flipBtn?.addEventListener('click', flipCard);
    document.getElementById('holoDraw1Btn')?.addEventListener('click', () => drawCards(1));
    document.getElementById('holoDraw10Btn')?.addEventListener('click', () => drawCards(10));
    document.getElementById('wishTenClose')?.addEventListener('click', () => {
      const box = document.getElementById('wishTenBox');
      if (box) box.hidden = true;
    });
    document.getElementById('wishRatesToggle')?.addEventListener('click', () => {
      const box = document.getElementById('wishRatesBox');
      if (box) box.hidden = !box.hidden;
    });

    rebuildPool();
    document.addEventListener('click', e => {
      if (!e.target.closest('[data-open-cards]')) return;
      renderBinder();
      if (currentCard) showCard(currentCard);
      if (!dlg.open) dlg.showModal();
    });
  }

  // ==================== 3. 花生米原声语音盒（支持叠音 & 拼句连播） ====================
  function setupSoundboard() {
    const dlg = document.getElementById('voiceDialog');
    const grid = document.getElementById('vcGrid');
    const catsEl = document.getElementById('vcCatPills');
    const queueItemsEl = document.getElementById('vcQueueItems');
    if (!dlg || !grid || !catsEl) return;

    const baseClips = Array.isArray(cfg.voiceClips) ? cfg.voiceClips.slice() : [];
    const baseBiliClips = Array.isArray(cfg.voiceBiliClips) ? cfg.voiceBiliClips.slice() : [];
    let approvedVoiceClips = [];
    let approvedVoiceBili = [];
    let localVoices = [];
    let activeCat = '全部';
    let queue = [];
    const activeAudios = new Set();
    let queueVersion = 0;
    let pendingLocalFile = null;

    function safeBiliUrl(raw) {
      try {
        const u = new URL(String(raw || '').trim());
        if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
        const host = u.hostname.toLowerCase();
        if (host === 'b23.tv' || host === 'bilibili.com' || host.endsWith('.bilibili.com')) return u.href;
        return '';
      } catch { return ''; }
    }

    const getAllClips = () => baseClips.concat(approvedVoiceClips);
    const getBiliVoiceClips = () => {
      const seen = new Set();
      const out = [];
      baseBiliClips.concat(approvedVoiceBili).forEach(item => {
        const url = safeBiliUrl(item?.url);
        if (!url || seen.has(url)) return;
        seen.add(url);
        out.push(Object.assign({}, item, { url }));
      });
      return out;
    };

    function stopAll() {
      queueVersion++;
      for (const stop of activeAudios) stop();
    }

    function playClip(clip, inQueue = false) {
      if (!inQueue && !document.getElementById('vcOverlapCheck')?.checked) stopAll();
      playApi?.say?.(clip.emoji + ' 「' + clip.label + '」', 3000);
      return new Promise(resolve => {
        let audio;
        const finish = () => {
          activeAudios.delete(stop);
          resolve();
        };
        const stop = () => {
          audio?.pause();
          finish();
        };
        const failed = () => {
          if (!activeAudios.has(stop)) return;
          notifyToast('「' + clip.label + '」无法播放，请检查音频格式或重试。');
          finish();
        };
        activeAudios.add(stop);
        try {
          audio = media.player(clip.audio);
          audio.volume = 0.85;
          audio.onended = finish;
          audio.onerror = failed;
          audio.play().catch(failed);
        } catch { failed(); }
      });
    }

    function renderQueue() {
      if (!queue.length) {
        queueItemsEl.textContent = '暂无队列，点任意语音按钮旁的「+」拼出专属抽象连招～';
        return;
      }
      queueItemsEl.textContent = '';
      queue.forEach((c, i) => {
        const sp = document.createElement('span');
        sp.className = 'vc-q-chip';
        sp.textContent = `${i + 1}. ${c.emoji} ${c.label}`;
        queueItemsEl.append(sp);
      });
    }

    function makeVoiceItem(c, local = false) {
      const wrap = document.createElement('div');
      wrap.className = 'vc-btn-wrap';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'vc-play-btn';
      btn.textContent = `${c.emoji || '🎙️'} ${c.label}` + (c.author ? ` · @${c.author}` : '') + (local ? '（本机）' : '');
      btn.addEventListener('click', () => {
        btn.classList.add('is-ring');
        setTimeout(() => btn.classList.remove('is-ring'), 160);
        playClip(c);
      });
      const add = document.createElement('button');
      add.type = 'button';
      add.className = 'vc-add-q';
      add.title = '加入拼句连播队列';
      add.textContent = '+';
      add.addEventListener('click', () => {
        if (queue.length >= 8) { notifyToast('拼句队列最多 8 句哦～'); return; }
        queue.push(c);
        renderQueue();
      });
      wrap.append(btn, add);
      if (local) {
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'vc-add-q';
        del.style.cssText = 'background:#ffe4e8;color:#b42843';
        del.title = '删除这条本机语音';
        del.textContent = '×';
        del.addEventListener('click', async () => {
          del.disabled = true;
          try {
            await media.deleteAudio(c.id);
            stopAll();
            localVoices = localVoices.filter(x => x.id !== c.id);
            queue = queue.filter(item => item.id !== c.id);
            renderQueue();
            renderLocalGrid();
            notifyToast('已从本机移除「' + c.label + '」');
          } catch {
            del.disabled = false;
            notifyToast('移除失败，请检查浏览器存储权限');
          }
        });
        wrap.append(del);
      }
      return wrap;
    }

    function renderGrid() {
      grid.textContent = '';
      const clips = getAllClips();
      const list = activeCat === '全部' ? clips : clips.filter(c => c.cat === activeCat);
      if (!list.length) {
        const empty = document.createElement('div');
        empty.style.cssText = 'font-size:12.5px;color:var(--muted);padding:8px 2px';
        empty.textContent = '该分类暂无语音，可以导入本地音频试听。';
        grid.append(empty);
        return;
      }
      list.forEach(c => grid.append(makeVoiceItem(c)));
    }

    function renderLocalGrid() {
      const box = document.getElementById('vcPendingBox');
      const pGrid = document.getElementById('vcPendingGrid');
      if (!box || !pGrid) return;
      box.hidden = !localVoices.length;
      pGrid.textContent = '';
      localVoices.forEach(c => pGrid.append(makeVoiceItem(c, true)));
    }

    function renderBiliGrid() {
      const box = document.getElementById('vcBiliBox');
      const bGrid = document.getElementById('vcBiliGrid');
      if (!box || !bGrid) return;
      const all = getBiliVoiceClips();
      const list = activeCat === '全部' ? all : all.filter(c => c.cat === activeCat);
      box.hidden = !list.length;
      bGrid.textContent = '';
      list.forEach(c => {
        const a = document.createElement('a');
        a.className = 'vc-bili-item';
        a.href = c.url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        const meta = document.createElement('span');
        meta.className = 'vc-bili-meta';
        const titleEl = document.createElement('span');
        titleEl.textContent = `${c.emoji || '📺'} ${c.label}`;
        const subEl = document.createElement('small');
        subEl.textContent = (c.cat || '原声应援') + (c.author ? ` · @${c.author}` : '');
        meta.append(titleEl, subEl);
        const badge = document.createElement('span');
        badge.className = 'vc-bili-badge';
        badge.textContent = '去 B 站听 ↗';
        a.append(meta, badge);
        bGrid.append(a);
      });
    }

    function renderCats() {
      const clips = getAllClips().concat(getBiliVoiceClips());
      const cats = ['全部', ...new Set(clips.map(c => c.cat || '原声应援'))];
      if (!cats.includes(activeCat)) activeCat = '全部';
      catsEl.textContent = '';
      cats.forEach(cat => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = cat;
        if (cat === activeCat) b.classList.add('is-on');
        b.addEventListener('click', () => {
          activeCat = cat;
          catsEl.querySelectorAll('button').forEach(x => x.classList.toggle('is-on', x === b));
          renderGrid();
          renderBiliGrid();
        });
        catsEl.append(b);
      });
    }

    syncApprovedVoicesFn = list => {
      if (!Array.isArray(list)) return;
      approvedVoiceClips = [];
      approvedVoiceBili = [];
      list
        .filter(c => c && c.url)
        .forEach(c => {
          const rawTags = String(c.tags || '');
          const tagParts = rawTags.split('|').map(s => s.trim()).filter(Boolean);
          const cat = tagParts.find(t => !/^(voice-clip|voice-link|bili)$/i.test(t)) || '原声应援';
          const label = String(c.title || '粉丝投稿语音')
            .replace(/^\[语音投稿\]\s*/, '')
            .replace(/^\[语音\]\s*/, '')
            .trim();
          const biliHref = safeBiliUrl(c.url);
          if (biliHref || /\bbili\b|voice-link/i.test(rawTags)) {
            if (!biliHref) return;
            approvedVoiceBili.push({
              id: 'vb-ap-' + c.id,
              cat,
              label,
              emoji: '📺',
              url: biliHref,
              author: c.author_nick || ''
            });
          } else {
            approvedVoiceClips.push({
              id: 'v-ap-' + c.id,
              cat,
              label,
              emoji: '🎙️',
              audio: c.url,
              author: c.author_nick || ''
            });
          }
        });
      renderCats();
      renderGrid();
      renderBiliGrid();
    };

    const submitToggle = document.getElementById('vcSubmitToggle');
    const submitForm = document.getElementById('vcSubmitForm');
    const submitCancel = document.getElementById('vcSubmitCancel');
    const biliSubmitToggle = document.getElementById('vcBiliSubmitToggle');
    const biliSubmitForm = document.getElementById('vcBiliSubmitForm');
    const biliSubmitCancel = document.getElementById('vcBiliSubmitCancel');
    const biliSubmitBtn = document.getElementById('vcBiliSubmitBtn');
    const localFileInp = document.getElementById('vcLocalAudioFile');
    const localFileTip = document.getElementById('vcLocalFileTip');
    const submitBtn = document.getElementById('vcSubmitBtn');

    media.listAudio('voice').then(recs => {
      if (!recs.length) return;
      recs.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      localVoices = recs.map(r => ({
        id: r.id,
        cat: r.cat || '原声应援',
        label: r.label,
        emoji: '🎙️',
        audio: r.blob,
        author: r.nick || ''
      }));
      renderLocalGrid();
    });

    submitToggle?.addEventListener('click', () => {
      if (!submitForm) return;
      submitForm.hidden = !submitForm.hidden;
      if (!submitForm.hidden && biliSubmitForm) biliSubmitForm.hidden = true;
    });
    submitCancel?.addEventListener('click', () => {
      if (submitForm) submitForm.hidden = true;
    });
    biliSubmitToggle?.addEventListener('click', () => {
      if (!biliSubmitForm) return;
      biliSubmitForm.hidden = !biliSubmitForm.hidden;
      if (!biliSubmitForm.hidden && submitForm) submitForm.hidden = true;
    });
    biliSubmitCancel?.addEventListener('click', () => {
      if (biliSubmitForm) biliSubmitForm.hidden = true;
    });
    biliSubmitForm?.addEventListener('submit', async e => {
      e.preventDefault();
      const fd = new FormData(biliSubmitForm);
      const label = String(fd.get('label') || '').trim();
      const nick = String(fd.get('nick') || '').trim();
      const cat = String(fd.get('cat') || '原声应援').trim();
      const rawUrl = String(fd.get('url') || '').trim();
      const url = safeBiliUrl(rawUrl);
      if (!label) { notifyToast('请填写语音标题～'); return; }
      if (!url) { notifyToast('请填写有效的 B 站视频链接（bilibili.com 或 b23.tv）'); return; }
      if (biliSubmitBtn) { biliSubmitBtn.disabled = true; biliSubmitBtn.textContent = '提交中…'; }
      try {
        const res = await fetch('/api/cosmos/submit/clip', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            star_slug: 'huashengmi',
            title: '[语音] ' + label,
            url,
            tags: 'voice-clip|bili|' + cat,
            author_nick: nick || '热心米崽'
          })
        });
        const j = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(j.error || '提交失败（本地只读预览模式不支持写入）');
        biliSubmitForm.reset();
        biliSubmitForm.hidden = true;
        notifyToast('📺 已提交给管理员！管理员在 /admin 切片管理点「设精选」后即可加入语音盒～');
      } catch (err) {
        notifyToast(err.message || '提交失败，请稍后重试');
      } finally {
        if (biliSubmitBtn) { biliSubmitBtn.disabled = false; biliSubmitBtn.textContent = '提交审核'; }
      }
    });
    localFileInp?.addEventListener('change', e => {
      const f = e.target.files?.[0] || null;
      pendingLocalFile = f;
      const labelInp = submitForm?.querySelector('input[name="label"]');
      if (f && labelInp && !labelInp.value.trim()) {
        labelInp.value = f.name.replace(/\.[^.]+$/, '').slice(0, 40);
      }
      if (localFileTip) {
        if (f) {
          const kb = Math.max(1, Math.round(f.size / 1024));
          localFileTip.textContent = `🎵 已选择本地音频：${f.name}（${kb} KB）`;
          localFileTip.hidden = false;
        } else {
          localFileTip.hidden = true;
        }
      }
    });

    submitForm?.addEventListener('submit', async e => {
      e.preventDefault();
      const fd = new FormData(submitForm);
      const label = String(fd.get('label') || '').trim();
      const nick = String(fd.get('nick') || '').trim();
      const cat = String(fd.get('cat') || '原声应援').trim();
      if (!label) {
        notifyToast('请填写音频名称～');
        return;
      }
      if (!pendingLocalFile) {
        notifyToast('请先点击「📂 选择本地音频」选取音频文件～');
        return;
      }

      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = '保存中…'; }
      try {
        const rec = {
          id: 'local-vc-' + Date.now(),
          kind: 'voice',
          cat,
          label,
          nick,
          fileName: pendingLocalFile.name,
          blob: pendingLocalFile,
          createdAt: Date.now()
        };
        await media.saveAudio(rec);
        localVoices.unshift({
          id: rec.id,
          cat,
          label,
          emoji: '🎙️',
          audio: rec.blob,
          author: nick
        });
        renderLocalGrid();
        notifyToast(`已将「${label}」保存到本机，点击即可试听。`);
        pendingLocalFile = null;
        submitForm.reset();
        if (localFileTip) localFileTip.hidden = true;
        submitForm.hidden = true;
      } catch {
        notifyToast('本地音频保存失败，请换一个小一点的音频文件重试～');
      } finally {
        if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = '保存到本机'; }
      }
    });

    document.getElementById('vcRandomBtn')?.addEventListener('click', () => {
      const clips = getAllClips().concat(localVoices);
      if (!clips.length) return;
      const idx = Math.floor(Math.random() * clips.length);
      playClip(clips[idx]);
    });
    document.getElementById('vcStopBtn')?.addEventListener('click', stopAll);
    dlg.addEventListener('close', stopAll);
    document.getElementById('vcClearQueueBtn')?.addEventListener('click', () => { stopAll(); queue = []; renderQueue(); });
    document.getElementById('vcPlayQueueBtn')?.addEventListener('click', async () => {
      if (!queue.length) { notifyToast('先点语音按钮右侧的「+」加入几句再连播哦～'); return; }
      stopAll();
      const version = queueVersion;
      for (const clip of queue.slice()) {
        if (version !== queueVersion) break;
        await playClip(clip, true);
      }
    });

    renderCats();
    renderGrid();
    renderBiliGrid();
    renderLocalGrid();
    renderQueue();
    document.addEventListener('click', e => {
      if (!e.target.closest('[data-open-voice]')) return;
      if (!dlg.open) dlg.showModal();
    });
  }

  function init(opts = {}) {
    if (opts.toast) notifyToast = opts.toast;
    if (opts.play) playApi = opts.play;
    if (opts.config) cfg = opts.config;

    setupSuperDiy();
    setupHoloCards();
    setupSoundboard();

    ['diyDialog', 'cardsDialog', 'voiceDialog'].forEach(id => {
      const dlg = document.getElementById(id);
      if (!dlg) return;
      dlg.addEventListener('click', e => {
        if (e.target !== dlg) return;
        const r = dlg.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
      });
    });
  }

  function computeGalleryRarityMap(items) {
    const map = new Map();
    if (!Array.isArray(items)) return map;
    const sorted = items.slice().sort((a, b) => (Number(b.likes) || 0) - (Number(a.likes) || 0) || (Number(b.id) || 0) - (Number(a.id) || 0));
    const maxLikes = sorted.length ? (Number(sorted[0].likes) || 0) : 0;
    const n = sorted.length;
    sorted.forEach((g, rank) => {
      const likes = Number(g.likes) || 0;
      let rarity = 'SR';
      if (maxLikes > 0) {
        if (likes >= 10 || (rank === 0 && likes >= 3) || (rank < Math.max(1, Math.ceil(n * 0.15)) && likes >= 3)) rarity = 'UR';
        else if (likes >= 3 || (rank < Math.max(2, Math.ceil(n * 0.5)) && likes >= 1)) rarity = 'SSR';
        else rarity = 'SR';
      } else {
        if (rank === 0) rarity = 'UR';
        else if (rank <= 2) rarity = 'SSR';
        else rarity = 'SR';
      }
      map.set(String(g.id), rarity);
    });
    return map;
  }

  return {
    init,
    syncGalleryCards(items) {
      syncGalleryCardsFn(items);
      syncWallStickersFn(items);
    },
    syncApprovedVoiceClips: list => syncApprovedVoicesFn(list),
    computeGalleryRarityMap
  };
})();
