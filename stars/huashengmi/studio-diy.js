/* 花生米的练舞室 · 超级咕卡 & 拍立得贴贴工坊（按需懒加载模块） */
window.HuashengmiStudio?._register('diy', ctx => {
  'use strict';
  const { notifyToast, playApi, loadImage, readLocalImage, drawOfficialStamp, decodeGifFrames } = ctx;
  let syncWallStickersFn = () => {};
  let syncStickerPouchFn = () => {};

  const STICKER_GROUPS = {
    wall: [],
    stickers: [],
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
      { type: 'emoji', text: '🎵', label: 'K-Pop音符', size: 70 },
      { type: 'emoji', text: '🦄', label: '独角兽', size: 76 },
      { type: 'emoji', text: '🌈', label: '小彩虹', size: 78 },
      { type: 'emoji', text: '🍭', label: '棒棒糖', size: 74 },
      { type: 'emoji', text: '🎈', label: '粉气球', size: 74 },
      { type: 'emoji', text: '🌙', label: '弯月亮', size: 72 },
      { type: 'emoji', text: '🍒', label: '小樱桃', size: 70 },
      { type: 'emoji', text: '💐', label: '小花束', size: 74 },
      { type: 'emoji', text: '🎀', label: '大蝴蝶结', size: 96 }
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
      { type: 'emoji', text: '🧻', label: '递纸巾', size: 76 },
      { type: 'emoji', text: '🍕', label: '芝士披萨', size: 76 },
      { type: 'emoji', text: '🍔', label: '大汉堡', size: 76 },
      { type: 'emoji', text: '🍟', label: '脆薯条', size: 74 },
      { type: 'emoji', text: '🍜', label: '深夜拉面', size: 76 },
      { type: 'emoji', text: '🍣', label: '三文鱼寿司', size: 74 },
      { type: 'emoji', text: '🥞', label: '松饼塔', size: 74 }
    ],
    goofy: [
      { type: 'emoji', text: '🤪', label: '吐舌搞怪', size: 78 },
      { type: 'emoji', text: '🤯', label: '脑洞炸裂', size: 78 },
      { type: 'emoji', text: '😵‍💫', label: '晕乎乎', size: 76 },
      { type: 'emoji', text: '🤡', label: '喜剧小丑', size: 76 },
      { type: 'emoji', text: '👽', label: '外星3500', size: 76 },
      { type: 'emoji', text: '👻', label: '呆萌幽灵', size: 76 },
      { type: 'emoji', text: '🦆', label: '嘎嘎鸭', size: 76 },
      { type: 'emoji', text: '🐸', label: '抽象青蛙', size: 76 },
      { type: 'emoji', text: '🚨', label: '可爱警报', size: 74 },
      { type: 'emoji', text: '💥', label: '漫画爆炸', size: 80 },
      { type: 'pill', text: '流口水预警 💧', bg: '#d8f1ff', fg: '#164d7a', label: '流口水预警', size: 162 },
      { type: 'pill', text: '已老实求放过', bg: '#ffe3ec', fg: '#96284d', label: '已老实', size: 158 },
      { type: 'pill', text: '干饭第一名 🍚', bg: '#fff0b3', fg: '#6b3609', label: '干饭第一', size: 158 },
      { type: 'pill', text: '今天也在整活', bg: '#e8dcff', fg: '#492582', label: '整活中', size: 158 },
      { type: 'pill', text: '精神状态良好', bg: '#d7f7e6', fg: '#195c3c', label: '状态良好', size: 158 },
      { type: 'pill', text: '救命太可爱了', bg: '#ffd8e8', fg: '#8f224b', label: '太可爱了', size: 158 }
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
    const framePicker = document.getElementById('diyFramePicker');
    const frameSlider = document.getElementById('diyFrameSlider');
    const frameVal = document.getElementById('diyFrameVal');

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
          thumb: g.thumb_url || g.preview_url || g.image_url,
          isUserPhoto: true,
          label: String(g.title || '拍立得美图').replace(/\[(UR|SSR|SR|R)\]/ig, '').trim().slice(0, 7) || '拍立得',
          size: 240
        }));
      if (state.stTab === 'wall') renderStickerTray();
    };

    syncStickerPouchFn = items => {
      STICKER_GROUPS.stickers = (Array.isArray(items) ? items : [])
        .filter(g => g && g.image_url && /^(https?:\/\/|\/(?!\/))/i.test(g.image_url))
        .slice(0, 60)
        .map(g => ({
          type: 'img',
          src: g.image_url,
          thumb: g.thumb_url || g.preview_url || g.image_url,
          isUserPhoto: false,
          isAnimated: /\.gif(?:\?|$)/i.test(g.image_url),
          label: String(g.title || '表情包').trim().slice(0, 7) || '表情包',
          size: 205
        }));
      if (state.stTab === 'stickers') renderStickerTray();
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
        if (framePicker) framePicker.hidden = true;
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
        if (framePicker) framePicker.hidden = true;
        return;
      }
      const sc = Math.round(l.scale * 100);
      const rt = Math.round(l.rot);
      layerNameEl.textContent = `已选中：${l.label}（缩放 ${sc}% · 旋转 ${rt}°）`;
      if (mouseHintEl) mouseHintEl.textContent = '🖱️ 左键拖移 · 滚轮/右下角 ⤢ 缩放 · 顶部 ↻ /右键旋转';
      slidersBox.hidden = false;
      if (framePicker && frameSlider && frameVal) {
        const hasFrames = Array.isArray(l.frames) && l.frames.length > 1;
        framePicker.hidden = !hasFrames;
        if (hasFrames) {
          const idx = Math.max(0, Math.min(l.frames.length - 1, Number(l.frameIdx) || 0));
          frameSlider.max = String(l.frames.length - 1);
          frameSlider.value = String(idx);
          frameVal.textContent = `${idx + 1}/${l.frames.length}`;
        }
      }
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
        } else if (state.bg === 'mint') {
          ctx.fillStyle = '#e7fbf1';
          ctx.fillRect(rx - pw, ry - ph, pw * 3, ph * 3);
          ctx.fillStyle = 'rgba(136, 224, 184, 0.36)';
          for (let y = ry - ph; y < ry + ph * 2; y += 52) {
            for (let x = rx - pw + ((Math.abs(Math.round(y / 52)) % 2) ? 26 : 0); x < rx + pw * 2; x += 52) {
              ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2); ctx.fill();
            }
          }
        } else if (state.bg === 'comicdots') {
          const g = ctx.createLinearGradient(rx, ry, rx + pw, ry + ph);
          g.addColorStop(0, '#fff19c');
          g.addColorStop(0.55, '#ffd0e4');
          g.addColorStop(1, '#c3e7ff');
          ctx.fillStyle = g;
          ctx.fillRect(rx - pw, ry - ph, pw * 3, ph * 3);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
          for (let y = ry - ph; y < ry + ph * 2; y += 30) {
            for (let x = rx - pw; x < rx + pw * 2; x += 30) {
              ctx.beginPath(); ctx.arc(x, y, 5.5, 0, Math.PI * 2); ctx.fill();
            }
          }
        } else if (state.bg === 'confetti') {
          ctx.fillStyle = '#fffdf6';
          ctx.fillRect(rx - pw, ry - ph, pw * 3, ph * 3);
          const colors = ['#ff8db8', '#ffd257', '#7cc9ff', '#b995ff', '#7ce0b2'];
          for (let i = 0; i < 90; i++) {
            const cx = rx + ((i * 173) % (pw + 200)) - 100;
            const cy = ry + ((i * 119) % (ph + 200)) - 100;
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate((i * 37) % 360 * Math.PI / 180);
            ctx.fillStyle = colors[i % colors.length];
            if (i % 3 === 0) { ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill(); }
            else ctx.fillRect(-9, -4, 18, 8);
            ctx.restore();
          }
        } else if (state.bg === 'rainbow') {
          const bands = ['#ffd1e3', '#ffe5b4', '#fff5b8', '#cdf5df', '#c9e8ff', '#e4d4ff'];
          ctx.save();
          ctx.rotate(-0.28);
          for (let x = -pw * 2, i = 0; x < pw * 2; x += 54, i++) {
            ctx.fillStyle = bands[i % bands.length];
            ctx.fillRect(x, -ph * 2, 54, ph * 4);
          }
          ctx.restore();
        } else if (state.bg === 'pixelgrid') {
          ctx.fillStyle = '#e8f7ff';
          ctx.fillRect(rx - pw, ry - ph, pw * 3, ph * 3);
          ctx.fillStyle = 'rgba(130, 198, 245, 0.28)';
          for (let y = ry - ph; y < ry + ph * 2; y += 32) {
            for (let x = rx - pw; x < rx + pw * 2; x += 32) {
              if ((Math.round(x / 32) + Math.round(y / 32)) % 2 === 0) ctx.fillRect(x, y, 32, 32);
            }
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
      const isDarkFrame = state.frame === 'film' || state.frame === 'pixel';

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
      } else if (state.frame === 'comic') {
        ctx.fillStyle = '#fff37a';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = 'rgba(255, 114, 159, 0.34)';
        for (let y = 14; y < H; y += 26) {
          for (let x = 14; x < W; x += 26) {
            ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
          }
        }
        ctx.strokeStyle = '#241a15';
        ctx.lineWidth = 10;
        ctx.strokeRect(10, 10, W - 20, H - 20);
        ctx.fillStyle = '#ff5a8a';
        ctx.fillRect(28, 12, 176, 28);
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 14px "PingFang SC", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('💥 BOOM! 3500 COMIC', 38, 31);
      } else if (state.frame === 'pixel') {
        ctx.fillStyle = '#283149';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = '#7de2d1';
        ctx.lineWidth = 8;
        ctx.strokeRect(12, 12, W - 24, H - 24);
        ctx.fillStyle = '#ffde79';
        ctx.font = '900 14px monospace';
        ctx.textAlign = 'left';
        ctx.fillText('👾 PEANUT GAMEBOY · LV.3500', 42, 32);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#ff85b3';
        ctx.fillText('● ●  START', W - 42, 32);
      } else if (state.frame === 'notebook') {
        ctx.fillStyle = '#fff9e6';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = 'rgba(235, 130, 145, 0.45)';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(34, 0); ctx.lineTo(34, H); ctx.stroke();
        for (let y = 36; y < H - 20; y += 44) {
          ctx.fillStyle = '#d4b895';
          ctx.beginPath(); ctx.arc(16, y, 8, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#8b6344';
          ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(16, y); ctx.stroke();
        }
      } else if (state.frame === 'candy') {
        ctx.save();
        ctx.fillStyle = '#fff5f8';
        ctx.fillRect(0, 0, W, H);
        const stripes = ['#ffb6d3', '#a6ebcf', '#ffe68c', '#b7e2ff'];
        ctx.rotate(-0.35);
        for (let x = -H, i = 0; x < W + H; x += 34, i++) {
          ctx.fillStyle = stripes[i % stripes.length];
          ctx.fillRect(x, -H, 34, H * 3);
        }
        ctx.restore();
        ctx.fillStyle = 'rgba(255, 253, 248, 0.92)';
        ctx.beginPath(); ctx.roundRect(22, 22, W - 44, H - 44, 24); ctx.fill();
      } else if (state.frame === 'pawframe') {
        ctx.fillStyle = '#fff4dc';
        ctx.fillRect(0, 0, W, H);
        ctx.save();
        ctx.strokeStyle = '#e8a864';
        ctx.lineWidth = 4;
        ctx.setLineDash([10, 8]);
        ctx.strokeRect(16, 16, W - 32, H - 32);
        ctx.restore();
        ctx.font = '24px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('🐾', 28, 34);
        ctx.fillText('🐾', W - 28, 34);
        ctx.fillText('🐾', 28, H - 18);
        ctx.fillText('🐾', W - 28, H - 18);
      } else if (state.frame === 'warning') {
        ctx.save();
        ctx.fillStyle = '#ffd93d';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#2b241d';
        ctx.rotate(-0.45);
        for (let x = -H; x < W + H; x += 48) ctx.fillRect(x, -H, 22, H * 3);
        ctx.restore();
        ctx.fillStyle = '#fffdf4';
        ctx.fillRect(24, 34, W - 48, H - 58);
        ctx.fillStyle = '#2b241d';
        ctx.fillRect(24, 8, W - 48, 26);
        ctx.fillStyle = '#ffd93d';
        ctx.font = '900 13px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('⚠️ CAUTION · 可爱超标 · 注意流口水 ⚠️', W / 2, 26);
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
      if (!list.length && (state.stTab === 'wall' || state.stTab === 'stickers')) {
        const empty = document.createElement('div');
        empty.style.cssText = 'grid-column:1/-1;font-size:12px;color:#8b6852;text-align:center;padding:12px 6px';
        empty.textContent = state.stTab === 'stickers'
          ? '表情包贴纸袋正在加载中，或去拍立得墙下方投递更多表情包～'
          : '拍立得墙照片正在加载中，或去拍立得墙投稿更多美图～';
        tray.append(empty);
        return;
      }
      list.forEach(item => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'diy-st-btn';
        if (item.isAnimated) {
          btn.title = `${item.label}（动图贴入取静帧，选中后可拖动滑块挑帧）`;
          const badge = document.createElement('span');
          badge.className = 'diy-st-badge';
          badge.textContent = 'GIF';
          btn.append(badge);
        }
        if (item.type === 'img') {
          const im = document.createElement('img');
          im.loading = 'lazy';
          im.decoding = 'async';
          im.src = item.thumb || item.src;
          if (item.thumb && item.thumb !== item.src) im.dataset.fallback = item.src;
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
            frames: null,
            frameIdx: 0,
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
          if (item.isAnimated) {
            decodeGifFrames(item.src).then(frames => {
              if (!frames || frames.length <= 1) return;
              if (!state.layers.includes(layer)) return;
              layer.frames = frames;
              layer.frameIdx = 0;
              layer.img = frames[0];
              if (state.selectedId === layer.id) syncLayerBar();
              draw(false);
            });
          }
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

    frameSlider?.addEventListener('input', () => {
      const l = selectedLayer();
      if (!l || !Array.isArray(l.frames) || l.frames.length <= 1) return;
      const idx = Math.max(0, Math.min(l.frames.length - 1, Number(frameSlider.value) || 0));
      l.frameIdx = idx;
      l.img = l.frames[idx];
      if (frameVal) frameVal.textContent = `${idx + 1}/${l.frames.length}`;
      draw(false);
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
    return {
      open() {
        syncLayerBar();
        draw(false);
        if (!dlg.open) dlg.showModal();
      }
    };
  }

  const handle = setupSuperDiy() || {};
  return {
    open: handle.open || (() => {}),
    syncWallStickers: items => syncWallStickersFn(items),
    syncStickerPouch: items => syncStickerPouchFn(items)
  };
});
