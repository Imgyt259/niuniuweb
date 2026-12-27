/* 牛牛宇宙 · 主播分站交互引擎（双核占位站 + 八星全功能分站 + 原生 <dialog> 投稿） */
(function () {
  'use strict';

  var app = document.getElementById('starApp');
  var siblingBar = document.getElementById('siblingBar');
  var submitDialog = document.getElementById('submitDialog');
  var submitDialogTitle = document.getElementById('submitDialogTitle');
  var submitForm = document.getElementById('submitForm');
  var lightboxDialog = document.getElementById('lightboxDialog');
  var lbTitle = document.getElementById('lbTitle');
  var lbBody = document.getElementById('lbBody');
  var toastEl = document.getElementById('starToast');

  var m = /^\/star\/([a-z0-9_-]+)/i.exec(location.pathname);
  var slug = m ? m[1].toLowerCase() : '';
  var currentData = null;
  var activeGalleryTab = 'wallpaper';
  var toastTimer = null;

  function cosmeticClass(items,category){
    var row=(Array.isArray(items)?items:[]).find(function(x){return x.category===category && (category==='frame'?/^frame-(golden-orbit|nebula|supernova|egg|bull|dual)$/:/^nick-(egg|bull|rose|dual|gold)$/).test(x.item_id)});
    return row?' nnc-'+row.item_id:'';
  }
  function decoratedNote(n){
    var frame=cosmeticClass(n.cosmetics,'frame'),nick=cosmeticClass(n.cosmetics,'nickname');
    return (frame?'<span class="nnc-wall-avatar'+frame+'">'+esc(String(n.nick||'牛').slice(0,1))+'</span>':'')+'<span class="nnc-wall-nick'+nick+'">@'+esc(n.nick)+'</span>';
  }
  var S_ICO_CLIP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" width="28" height="28" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M10 9.5l5 2.5-5 2.5v-5z" fill="currentColor" stroke="none"/></svg>';
  var S_ICO_CHECK = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" width="11" height="11" aria-hidden="true"><path d="M3.2 8.4l3 3 6.6-6.8"/></svg>';
  var S_ICO_PIN = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" width="13" height="13" style="vertical-align:-2px;margin-right:4px" aria-hidden="true"><path d="M12.5 3.5l4 4-3 3v3l-2 2-3.5-3.5L4 16l4-4-3.5-3.5 2-2h3l3-3z"/></svg>';
  var S_ICO_HEART = '<svg viewBox="0 0 16 16" fill="currentColor" width="12" height="12" style="vertical-align:-1px;margin-right:4px" aria-hidden="true"><path d="M8 13.8S2.1 10.1 2.1 5.8a3.2 3.2 0 0 1 5.9-1.7 3.2 3.2 0 0 1 5.9 1.7c0 4.3-5.9 8-5.9 8z"/></svg>';
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function fmtDur(sec) {
    var s = Math.max(0, Math.round(Number(sec) || 0));
    if (s <= 0) return '未开播';
    if (s < 60) return '1 分钟';
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    return h > 0 ? (m > 0 ? h + '小时' + m + '分' : h + '小时') : (m + ' 分钟');
  }
  function fmtInt(n) {
    return (Number(n) || 0).toLocaleString('zh-CN');
  }
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.hidden = true; }, 3200);
  }

  // Safari fallback for <dialog closedby="any"> (Modern Web Guidance)
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    [submitDialog, lightboxDialog].forEach(function (dlg) {
      if (!dlg) return;
      var pressedOut = false;
      var isOut = function (e) {
        var r = dlg.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      dlg.addEventListener('pointerdown', function (e) { pressedOut = isOut(e); });
      dlg.addEventListener('pointerup', function (e) { if (pressedOut && isOut(e)) dlg.close(); });
    });
  }
  var closeSub = document.getElementById('submitDialogClose');
  var closeLb = document.getElementById('lbClose');
  if (closeSub && submitDialog) closeSub.addEventListener('click', function () { submitDialog.close(); });
  if (closeLb && lightboxDialog) closeLb.addEventListener('click', function () { lightboxDialog.close(); });

  function readFileAsDataUrl(file) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () {
        var raw = fr.result;
        if (!file || file.type === 'image/gif' || file.size <= 320 * 1024) { resolve(raw); return; }
        var img = new Image();
        img.onload = function () {
          try {
            var maxDim = 1600;
            var w = img.naturalWidth || img.width;
            var h = img.naturalHeight || img.height;
            var sc = Math.min(1, maxDim / Math.max(w, h));
            var nw = Math.max(1, Math.round(w * sc));
            var nh = Math.max(1, Math.round(h * sc));
            var cv = document.createElement('canvas');
            cv.width = nw; cv.height = nh;
            var ctx = cv.getContext('2d');
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, nw, nh);
            ctx.drawImage(img, 0, 0, nw, nh);
            var out = cv.toDataURL('image/jpeg', 0.82);
            resolve(out.length < raw.length ? out : raw);
          } catch { resolve(raw); }
        };
        img.onerror = function () { resolve(raw); };
        img.src = raw;
      };
      fr.onerror = reject;
      fr.readAsDataURL(file);
    });
  }

  function renderSiblings(siblings) {
    if (!siblingBar || !Array.isArray(siblings)) return;
    siblingBar.innerHTML = siblings.map(function (s) {
      var on = s.slug === slug ? ' is-on' : '';
      return '<a class="s-sib' + on + '" href="/star/' + encodeURIComponent(s.slug) + '">' +
        '<img src="' + esc(s.avatar_proxy) + '" alt="">' +
        '<span>' + esc(s.name.replace(/【牛牛】/g, '')) + '</span>' +
      '</a>';
    }).join('');
  }

  function renderHero(star) {
    var liveOn = star.live && star.live.live_status === 'ON';
    var tags = (star.tags || []).map(function (t) { return '<span class="sh-tag">' + esc(t) + '</span>'; }).join('');
    return '<section class="s-hero">' +
      '<div class="sh-left">' +
        '<div class="sh-av-wrap">' +
          '<img class="sh-av" src="' + esc(star.avatar_proxy) + '" alt="' + esc(star.name) + '" fetchpriority="high">' +
          (liveOn ? '<span class="sh-live-pill">LIVE</span>' : '') +
        '</div>' +
        '<div class="sh-info">' +
          '<div class="sh-tags">' + tags + (star.badge_name ? '<span class="sh-tag">粉丝牌 · ' + esc(star.badge_name) + '</span>' : '') + '</div>' +
          '<h1 class="sh-name">' + esc(star.name) + '</h1>' +
          '<div class="sh-tagline">' + esc(star.tagline) + '</div>' +
          '<p class="sh-bio">' + esc(star.bio) + '</p>' +
          '<div class="sh-actions">' +
            '<a class="s-btn s-btn-primary" href="' + esc(star.huya_url) + '" target="_blank" rel="noopener noreferrer">进入虎牙直播间<svg class="ni-ico ni-ico-ur" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.8 11.2L11.2 4.8"/><path d="M5.8 4.8h5.4v5.4"/></svg></a>' +
            '<a class="s-btn s-btn-soft" href="/data#/room/' + encodeURIComponent(star.room_id) + '">实时数据与高光</a>' +
            (!star.is_core ? '<a class="s-btn s-btn-soft" href="#wall">去应援墙留言</a>' : '') +
          '</div>' +
        '</div>' +
      '</div>' +
      '<aside class="sh-stats">' +
        '<div class="sh-st-grid">' +
          '<div class="sh-st"><div class="sh-st-k">今日直播时长</div><div class="sh-st-v">' + esc(fmtDur(star.live ? star.live.live_seconds : 0)) + '</div></div>' +
          '<div class="sh-st"><div class="sh-st-k">今日弹幕</div><div class="sh-st-v">' + fmtInt(star.live ? star.live.chats : 0) + '</div></div>' +
          '<div class="sh-st"><div class="sh-st-k">直播状态</div><div class="sh-st-v">' + (liveOn ? '直播中' : '休息中') + '</div></div>' +
          '<div class="sh-st"><div class="sh-st-k">房间号</div><div class="sh-st-v">' + esc(star.room_id) + '</div></div>' +
        '</div>' +
        (star.announcement ? '<div class="sh-notice"><b>星球公告：</b>' + esc(star.announcement) + '</div>' : '') +
      '</aside>' +
    '</section>';
  }

  function renderGalleryItems(list, kind) {
    if (!list.length) {
      var label = kind === 'wallpaper' ? '壁纸美图' : (kind === 'sticker' ? '表情包' : '粉丝二创');
      return '<div class="s-empty">这里还没有' + label + '，点右上角「投稿图片」成为第一位贡献者吧！</div>';
    }
    return '<div class="gal-grid">' + list.map(function (g) {
      var cls = 'gal-card' + (kind === 'sticker' ? ' is-sticker' : '') + (g.aspect === 'mobile' ? ' is-mobile' : '');
      return '<article class="' + cls + '">' +
        '<button type="button" class="gal-img-btn" data-lb="' + g.id + '" data-kind="' + kind + '" aria-label="预览 ' + esc(g.title) + '">' +
          '<img src="' + esc(g.image_url) + '" alt="' + esc(g.title) + '" loading="lazy">' +
        '</button>' +
        '<div class="gal-foot">' +
          '<div class="gal-title" title="' + esc(g.title) + '">' + esc(g.title) + '</div>' +
          '<div class="gal-acts">' +
            '<span style="font-size:11px;color:var(--s-muted)">@' + esc(g.author_nick) + '</span>' +
            '<div style="display:flex;gap:5px">' +
              (kind === 'sticker' ? '<button type="button" class="gal-mini" data-copy-img="' + esc(g.image_url) + '">复制</button>' : '') +
              '<a class="gal-mini" href="' + esc(g.image_url) + '" download data-dl="' + g.id + '">保存</a>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</article>';
    }).join('') + '</div>';
  }

  function renderPage(d) {
    currentData = d;
    var star = d.star;
    document.body.setAttribute('data-theme', star.theme_key || 'film-zine');
    document.title = star.name + ' · 牛牛宇宙分站';
    renderSiblings(d.siblings);

    if (star.is_core) {
      app.innerHTML = renderHero(star) +
        '<section class="core-preview">' +
          '<div class="cp-eyebrow">BINARY CORE STAR · 双核恒星专属分站预告</div>' +
          '<h2 class="cp-title">' + esc(star.name) + ' · 恒星殿堂筹备中</h2>' +
          '<p class="cp-desc">作为牛牛宇宙的同级双核主星，本期优先完成 8 位环绕行星主播的专属差异化分站建设。你可以先通过上方入口查看实时弹幕高光与数据看板，也可以在协作后台预先编辑公告与档案！</p>' +
          '<div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap">' +
            '<a class="s-btn s-btn-primary" href="/data#/room/' + encodeURIComponent(star.room_id) + '">查看完整实时数据<svg class="ni-ico ni-ico-r" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8h9"/><path d="M8.5 4l4 4-4 4"/></svg></a>' +
            '<a class="s-btn s-btn-soft" href="/">返回牛牛宇宙星图</a>' +
          '</div>' +
        '</section>';
      return;
    }

    var galList = activeGalleryTab === 'wallpaper' ? d.wallpapers : (activeGalleryTab === 'sticker' ? d.stickers : d.fanart);

    app.innerHTML =
      renderHero(star) +
      '<div class="s-tabs">' +
        '<div class="s-tab-pills">' +
          '<a class="s-tab is-on" href="#clips">名场面切片</a>' +
          '<a class="s-tab" href="#gallery">壁纸 · 表情包 · 二创</a>' +
          '<a class="s-tab" href="#memes">梗百科</a>' +
          '<a class="s-tab" href="#wall">粉丝应援墙</a>' +
        '</div>' +
        '<div class="s-tab-acts">' +
          '<button type="button" class="s-btn s-btn-soft" data-open-submit="clip">+ 投稿切片</button>' +
          '<button type="button" class="s-btn s-btn-soft" data-open-submit="gallery">+ 投稿美图/表情包</button>' +
          '<button type="button" class="s-btn s-btn-soft" data-open-submit="meme">+ 投稿新梗</button>' +
        '</div>' +
      '</div>' +

      // 切片站
      '<section class="s-sec" id="clips">' +
        '<div class="s-sec-head">' +
          '<h2 class="s-sec-title">名场面切片站 <span class="s-sec-cnt">' + d.clips.length + ' 条</span></h2>' +
          '<button type="button" class="s-btn s-btn-soft" data-open-submit="clip">投稿 B站/抖音 切片</button>' +
        '</div>' +
        (d.clips.length ? '<div class="clip-grid">' + d.clips.map(function (c) {
          var platName = c.platform === 'bilibili' ? 'B站' : (c.platform === 'douyin' ? '抖音' : (c.platform === 'huya' ? '虎牙' : '外链'));
          return '<a class="clip-card" href="' + esc(c.url) + '" target="_blank" rel="noopener noreferrer">' +
            '<div class="clip-cov">' +
              (c.cover_url ? '<img src="' + esc(c.cover_url) + '" alt="' + esc(c.title) + '" loading="lazy">' : '<span style="display:inline-flex;align-items:center;justify-content:center;opacity:.55">' + S_ICO_CLIP + '</span>') +
              '<span class="clip-plat">' + platName + (c.featured ? ' · 必看' : '') + '</span>' +
              (c.duration ? '<span class="clip-dur">' + esc(c.duration) + '</span>' : '') +
            '</div>' +
            '<div class="clip-body">' +
              '<div class="clip-title">' + esc(c.title) + '</div>' +
              '<div class="clip-meta"><span>@' + esc(c.author_nick) + '</span><span>前往播放<svg class="ni-ico ni-ico-ur" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.8 11.2L11.2 4.8"/><path d="M5.8 4.8h5.4v5.4"/></svg></span></div>' +
            '</div>' +
          '</a>';
        }).join('') + '</div>' : '<div class="s-empty">还没有收录名场面切片，欢迎把 B站 / 抖音 / 虎牙 精彩链接投稿过来！</div>') +
      '</section>' +

      // 壁纸 / 表情包 / 二创展厅
      '<section class="s-sec" id="gallery">' +
        '<div class="s-sec-head">' +
          '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">' +
            '<h2 class="s-sec-title">视觉展厅</h2>' +
            '<button type="button" class="s-tab' + (activeGalleryTab === 'wallpaper' ? ' is-on' : '') + '" data-gal-tab="wallpaper">图片 / 壁纸 (' + d.wallpapers.length + ')</button>' +
            '<button type="button" class="s-tab' + (activeGalleryTab === 'sticker' ? ' is-on' : '') + '" data-gal-tab="sticker">表情包 (' + d.stickers.length + ')</button>' +
            '<button type="button" class="s-tab' + (activeGalleryTab === 'fanart' ? ' is-on' : '') + '" data-gal-tab="fanart">粉丝二创 (' + d.fanart.length + ')</button>' +
          '</div>' +
          '<button type="button" class="s-btn s-btn-soft" data-open-submit="gallery">上传投稿图片</button>' +
        '</div>' +
        '<div id="galleryBody">' + renderGalleryItems(galList, activeGalleryTab) + '</div>' +
      '</section>' +

      // 梗百科
      '<section class="s-sec" id="memes">' +
        '<div class="s-sec-head">' +
          '<h2 class="s-sec-title">直播间梗百科 <span class="s-sec-cnt">' + d.memes.length + ' 条</span></h2>' +
          '<button type="button" class="s-btn s-btn-soft" data-open-submit="meme">补充一条新梗</button>' +
        '</div>' +
        (d.memes.length ? '<div class="meme-grid">' + d.memes.map(function (mm) {
          return '<article class="meme-card">' +
            '<div class="meme-top"><span class="meme-term">' + esc(mm.term) + '</span><span class="meme-cat">' + esc(mm.category) + '</span></div>' +
            '<p class="meme-mean">' + esc(mm.meaning) + '</p>' +
            (mm.example ? '<div class="meme-ex">弹幕例句：' + esc(mm.example) + '</div>' : '') +
          '</article>';
        }).join('') + '</div>' : '<div class="s-empty">梗百科虚位以待，快来把直播间最经典的黑话写进来吧！</div>') +
      '</section>' +

      // 粉丝应援留言墙
      '<section class="s-sec" id="wall">' +
        '<div class="s-sec-head">' +
          '<h2 class="s-sec-title">粉丝应援留言墙 <span class="s-sec-cnt">' + d.notes.length + ' 条</span></h2>' +
          '<span style="font-size:12px;color:var(--s-muted)">免注册留言 · 已认证虎牙账号自动点亮徽章</span>' +
        '</div>' +
        '<form class="wall-form" id="wallForm">' +
          '<div class="wf-row">' +
            '<input class="s-inp" name="nick" placeholder="你的昵称（必填）" maxlength="24" required>' +
          '</div>' +
          '<textarea class="s-ta" name="content" placeholder="给 ' + esc(star.name) + ' 写一句应援留言吧…" maxlength="240" required></textarea>' +
          '<div class="wf-foot">' +
            '<span>留言发布后即刻上墙（管理员可随时巡检下架）</span>' +
            '<button type="submit" class="s-btn s-btn-primary">贴上应援墙</button>' +
          '</div>' +
        '</form>' +
        (d.notes.length ? '<div class="wall-grid">' + d.notes.map(function (n) {
          var badge = Number(n.member_verified) === 1 ? ' <span class="sm-verified-badge" style="display:inline-flex;align-items:center;gap:3px;padding:1px 6px;border-radius:999px;font-size:11px;font-weight:600;background:rgba(16,185,129,.12);color:#047857;border:1px solid rgba(16,185,129,.25);">' + S_ICO_CHECK + '<span>已认证虎牙</span></span>' : '';
          return '<article class="note-card' + (n.pinned ? ' is-pin' : '') + '">' +
            '<div class="note-txt">' + (n.pinned ? S_ICO_PIN : '') + esc(n.content) + '</div>' +
            '<div class="note-foot">' +
              '<span class="note-nick">' + decoratedNote(n) + badge + '</span>' +
              '<button type="button" class="note-like" data-like-note="' + n.id + '">' + S_ICO_HEART + '<span>' + fmtInt(n.likes) + '</span></button>' +
            '</div>' +
          '</article>';
        }).join('') + '</div>' : '<div class="s-empty">还没有应援留言，快来写下第一句吧！</div>') +
      '</section>';

    bindInteractions();
  }

  function openSubmitModal(type) {
    if (!submitDialog || !submitForm) return;
    if (type === 'meme') {
      submitDialogTitle.textContent = '投稿直播间新梗';
      submitForm.innerHTML =
        '<div class="sd-field"><label>梗名 / 黑话 *</label><input class="s-inp" name="term" required maxlength="40" placeholder="例如：这波不亏" autofocus></div>' +
        '<div class="sd-field"><label>分类</label><input class="s-inp" name="category" maxlength="20" value="弹幕黑话"></div>' +
        '<div class="sd-field"><label>出处 / 解释 *</label><textarea class="s-ta" name="meaning" required maxlength="260" placeholder="说说这个梗是怎么来的…"></textarea></div>' +
        '<div class="sd-field"><label>弹幕例句（选填）</label><input class="s-inp" name="example" maxlength="160"></div>' +
        '<div class="sd-field"><label>你的昵称</label><input class="s-inp" name="author_nick" maxlength="24" placeholder="匿名水友"></div>' +
        '<div class="sd-foot"><button type="submit" class="s-btn s-btn-primary">立即发布</button></div>';
    } else if (type === 'clip') {
      submitDialogTitle.textContent = '投稿名场面切片（B站 / 抖音 / 虎牙）';
      submitForm.innerHTML =
        '<div class="sd-field"><label>切片标题 *</label><input class="s-inp" name="title" required maxlength="80" placeholder="一句话概括高能名场面" autofocus></div>' +
        '<div class="sd-field"><label>视频外链 URL *</label><input class="s-inp" name="url" type="url" required placeholder="https://www.bilibili.com/video/BV..."></div>' +
        '<div class="sd-field"><label>时长（选填）</label><input class="s-inp" name="duration" maxlength="16" placeholder="例如 02:15"></div>' +
        '<div class="sd-field"><label>封面截图（选填，≤ 8MB）</label><input class="s-inp" name="cover_file" type="file" accept="image/png,image/jpeg,image/webp,image/gif"></div>' +
        '<div class="sd-field"><label>你的昵称</label><input class="s-inp" name="author_nick" maxlength="24" placeholder="匿名水友"></div>' +
        '<div class="sd-foot"><button type="submit" class="s-btn s-btn-primary">立即发布</button></div>';
    } else {
      submitDialogTitle.textContent = '投稿壁纸 / 表情包 / 粉丝二创';
      submitForm.innerHTML =
        '<div class="sd-field"><label>类型 *</label><select class="s-inp" name="kind"><option value="wallpaper">高清图片 / 壁纸</option><option value="sticker">水友表情包</option><option value="fanart">粉丝二创作品</option></select></div>' +
        '<div class="sd-field"><label>画幅比例</label><select class="s-inp" name="aspect"><option value="desktop">横屏 / 电脑壁纸</option><option value="mobile">竖屏 / 手机壁纸</option><option value="square">方形 / 表情包</option></select></div>' +
        '<div class="sd-field"><label>作品标题 *</label><input class="s-inp" name="title" required maxlength="60" placeholder="给这张图起个好听的名字" autofocus></div>' +
        '<div class="sd-field"><label>选择图片文件 *（PNG / JPG / WebP / GIF，≤ 8MB）</label><input class="s-inp" name="image_file" type="file" required accept="image/png,image/jpeg,image/webp,image/gif"></div>' +
        '<div class="sd-field"><label>你的昵称 / 画师署名</label><input class="s-inp" name="author_nick" maxlength="24" placeholder="水友投稿"></div>' +
        '<div class="sd-foot"><button type="submit" class="s-btn s-btn-primary">上传并立即发布</button></div>';
    }
    submitForm.dataset.submitType = type;
    submitDialog.showModal();
  }

  if (submitForm) {
    submitForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      var type = submitForm.dataset.submitType;
      var fd = new FormData(submitForm);
      var btn = submitForm.querySelector('button[type="submit"]');
      if (btn) { btn.disabled = true; btn.textContent = '提交中…'; }
      try {
        var payload = { star_slug: slug };
        var endpoint = '/api/cosmos/submit/' + type;
        fd.forEach(function (v, k) { if (typeof v === 'string') payload[k] = v; });
        var fileInp = submitForm.querySelector('input[type="file"]');
        if (fileInp && fileInp.files && fileInp.files[0]) {
          var f = fileInp.files[0];
          if (f.size > 8 * 1024 * 1024) throw new Error('图片超过 8MB 上限');
          var b64 = await readFileAsDataUrl(f);
          if (type === 'clip') payload.cover_data = b64;
          else payload.image_data = b64;
        }
        var r = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        var j = await r.json();
        if (!r.ok) throw new Error(j.error || '提交失败');
        submitDialog.close();
        showToast(j.message || '发布成功，已即刻上架！');
        if (typeof load === 'function') load();
      } catch (err) {
        showToast(err.message || '提交失败，请重试');
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = '立即发布'; }
      }
    });
  }

  function bindInteractions() {
    var wf = document.getElementById('wallForm');
    if (wf) {
      wf.addEventListener('submit', async function (e) {
        e.preventDefault();
        var fd = new FormData(wf);
        var btn = wf.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;
        try {
          var r = await fetch('/api/cosmos/submit/wall', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              star_slug: slug,
              nick: fd.get('nick'),
              content: fd.get('content'),
            }),
          });
          var j = await r.json();
          if (!r.ok) throw new Error(j.error || '提交失败');
          wf.reset();
          showToast(j.message || '留言已发布上墙！');
          if (typeof load === 'function') load();
        } catch (err) {
          showToast(err.message || '提交失败');
        } finally {
          if (btn) btn.disabled = false;
        }
      });
    }

    app.onclick = async function (e) {
      var openBtn = e.target.closest('[data-open-submit]');
      if (openBtn) { openSubmitModal(openBtn.getAttribute('data-open-submit')); return; }

      var galTab = e.target.closest('[data-gal-tab]');
      if (galTab && currentData) {
        activeGalleryTab = galTab.getAttribute('data-gal-tab');
        renderPage(currentData);
        return;
      }

      var lbBtn = e.target.closest('[data-lb]');
      if (lbBtn && currentData && lightboxDialog) {
        var id = Number(lbBtn.getAttribute('data-lb'));
        var all = currentData.wallpapers.concat(currentData.stickers, currentData.fanart);
        var item = all.find(function (x) { return Number(x.id) === id; });
        if (item) {
          lbTitle.textContent = item.title;
          lbBody.innerHTML =
            '<img src="' + esc(item.image_url) + '" alt="' + esc(item.title) + '">' +
            '<div class="lb-acts">' +
              '<a class="s-btn s-btn-primary" href="' + esc(item.image_url) + '" download>下载原图</a>' +
              '<span style="font-size:12px;color:var(--s-muted);align-self:center">分享者：@' + esc(item.author_nick) + '</span>' +
            '</div>';
          lightboxDialog.showModal();
        }
        return;
      }

      var copyBtn = e.target.closest('[data-copy-img]');
      if (copyBtn) {
        var src = copyBtn.getAttribute('data-copy-img');
        try {
          var resp = await fetch(src);
          var blob = await resp.blob();
          if (navigator.clipboard && window.ClipboardItem) {
            await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
            showToast('表情包已复制到剪贴板，直接 Ctrl+V 粘贴！');
          } else {
            showToast('当前浏览器不支持直接复制图片，请点「保存」下载');
          }
        } catch {
          showToast('复制失败，请点「保存」下载原图');
        }
        return;
      }

      var dl = e.target.closest('[data-dl]');
      if (dl) {
        fetch('/api/cosmos/gallery/' + encodeURIComponent(dl.getAttribute('data-dl')) + '/download', { method: 'POST' }).catch(function () {});
        return;
      }

      var lk = e.target.closest('[data-like-note]');
      if (lk) {
        var nid = lk.getAttribute('data-like-note');
        lk.disabled = true;
        fetch('/api/cosmos/wall/' + encodeURIComponent(nid) + '/like', { method: 'POST' })
          .then(function (r) { return r.json(); })
          .then(function (j) { if (j && j.ok) lk.innerHTML = S_ICO_HEART + '<span>' + fmtInt(j.likes) + '</span>'; })
          .catch(function () {});
      }
    };
  }

  if (!slug) {
    app.innerHTML = '<div class="s-empty">未找到目标星球，<a href="/" style="color:var(--s-accent)">返回牛牛宇宙</a></div>';
    return;
  }

  fetch('/api/cosmos/star/' + encodeURIComponent(slug), { cache: 'no-store' })
    .then(function (r) { if (!r.ok) throw new Error('星球不存在'); return r.json(); })
    .then(renderPage)
    .catch(function (err) {
      app.innerHTML = '<div class="s-empty">' + esc(err.message || '加载失败') + ' · <a href="/" style="color:var(--s-accent)">返回牛牛宇宙</a></div>';
    });
})();
