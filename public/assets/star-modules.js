/* 牛牛宇宙 · V2 融合精华组件引擎（排班 / 公告时间线 / 通行证 / 折叠梗百科 / 里程碑 / 1大2小切片 / 波点表情包 / 彩旗应援墙 / 水友投稿中心） */
(function (global) {
  'use strict';

  function cosmeticClass(items,category){
    var row=(Array.isArray(items)?items:[]).find(function(x){return x.category===category && (category==='frame'?/^frame-(golden-orbit|nebula|supernova|egg|bull|dual|egg-crown|bull-crown)$/:/^nick-(egg|bull|rose|dual|gold|aurora)$/).test(x.item_id)});
    return row?' nnc-'+row.item_id:'';
  }
  function decoratedNote(n){
    var frame=cosmeticClass(n.cosmetics,'frame'),nick=cosmeticClass(n.cosmetics,'nickname');
    return (frame?'<span class="nnc-wall-avatar'+frame+'">'+esc(String(n.nick||'牛').slice(0,1))+'</span>':'')+'<span class="nnc-wall-nick'+nick+'">@'+esc(n.nick)+'</span>';
  }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function fmtInt(n) { return (Number(n) || 0).toLocaleString('zh-CN'); }
  var SM_ICO_CHECK = '<svg class="sm-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" width="11" height="11" aria-hidden="true"><path d="M3.2 8.4l3 3 6.6-6.8"/></svg>';
  var SM_ICO_COMPASS = '<svg class="sm-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" width="24" height="24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polygon points="16.2 7.8 14.1 14.1 7.8 16.2 9.9 9.9 16.2 7.8"/></svg>';
  var SM_ICO_CLIP = '<svg class="sm-ico" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" width="18" height="18" aria-hidden="true"><rect x="2.5" y="4.5" width="15" height="11" rx="2"/><path d="M8.5 8l4 2-4 2V8z" fill="currentColor" stroke="none"/></svg>';
  var SM_ICO_GALLERY = '<svg class="sm-ico" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" width="18" height="18" aria-hidden="true"><rect x="2.5" y="3.5" width="15" height="13" rx="2"/><circle cx="7" cy="8" r="1.4"/><path d="M17.5 13.5l-4-4-6.5 6.5"/></svg>';
  var SM_ICO_STICKER = '<svg class="sm-ico" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" width="18" height="18" aria-hidden="true"><circle cx="10" cy="10" r="7.5"/><path d="M7 11.6c.8 1.5 2 2.2 3 2.2s2.2-.7 3-2.2"/><circle cx="7.4" cy="8.2" r=".8" fill="currentColor" stroke="none"/><circle cx="12.6" cy="8.2" r=".8" fill="currentColor" stroke="none"/></svg>';
  var SM_ICO_PIN = '<svg class="sm-ico" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" width="15" height="15" aria-hidden="true"><path d="M12.5 3.5l4 4-3 3v3l-2 2-3.5-3.5L4 16l4-4-3.5-3.5 2-2h3l3-3z"/></svg>';
  var SM_ICO_BOOK = '<svg class="sm-ico" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true"><path d="M3 4.5h5a2.5 2.5 0 0 1 2 1 2.5 2.5 0 0 1 2-1h5v11h-5a2.5 2.5 0 0 0-2 1 2.5 2.5 0 0 0-2-1H3v-11z"/><path d="M10 5.5v11"/></svg>';
  var SM_ICO_HEART = '<svg class="sm-ico" viewBox="0 0 16 16" fill="currentColor" width="12" height="12" aria-hidden="true"><path d="M8 13.8S2.1 10.1 2.1 5.8a3.2 3.2 0 0 1 5.9-1.7 3.2 3.2 0 0 1 5.9 1.7c0 4.3-5.9 8-5.9 8z"/></svg>';
  function verifiedBadge(flag, label) {
    if (Number(flag) !== 1) return '';
    return ' <span class="sm-verified-badge" style="display:inline-flex;align-items:center;gap:3px;padding:1px 6px;border-radius:999px;font-size:11px;font-weight:600;background:rgba(16,185,129,.12);color:#047857;border:1px solid rgba(16,185,129,.25);">' + SM_ICO_CHECK + '<span>' + esc(label || '已认证') + '</span></span>';
  }
  function todayWeekdayIdx() {
    // UTC+8 北京时间星期索引：0=周一 ... 6=周日
    var d = new Date(Date.now() + 8 * 3600 * 1000);
    var wd = d.getUTCDay(); // 0=周日,1=周一..6=周六
    return wd === 0 ? 6 : (wd - 1);
  }
  function readFileAsDataUrl(file, opts) {
    var maxDim = (opts && opts.maxDim) || 1600;
    var quality = (opts && opts.quality) || 0.82;
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () {
        var raw = fr.result;
        if (!file || file.type === 'image/gif') { resolve(raw); return; }
        var img = new Image();
        img.onload = function () {
          try {
            var w = img.naturalWidth || img.width;
            var h = img.naturalHeight || img.height;
            var needResize = Math.max(w, h) > maxDim;
            if (!needResize && file.size <= 150 * 1024) { resolve(raw); return; }
            var sc = Math.min(1, maxDim / Math.max(w, h));
            var nw = Math.max(1, Math.round(w * sc));
            var nh = Math.max(1, Math.round(h * sc));
            var cv = document.createElement('canvas');
            cv.width = nw; cv.height = nh;
            var ctx = cv.getContext('2d');
            ctx.drawImage(img, 0, 0, nw, nh);
            var out = cv.toDataURL('image/webp', quality);
            if (!/^data:image\/webp/i.test(out)) {
              ctx.fillStyle = '#FFFFFF';
              ctx.fillRect(0, 0, nw, nh);
              ctx.drawImage(img, 0, 0, nw, nh);
              out = cv.toDataURL('image/jpeg', quality);
            }
            resolve((needResize || out.length < raw.length) ? out : raw);
          } catch { resolve(raw); }
        };
        img.onerror = function () { resolve(raw); };
        img.src = raw;
      };
      fr.onerror = reject;
      fr.readAsDataURL(file);
    });
  }

  /* 1. 首页三件套（公告请假时间线 + 第一次来 + 四格快捷传送门） */
  function renderHomeExtras(d) {
    var s = d.star;
    var cleanName = String(s.name || '').replace(/【牛牛】/g, '');
    var notices = Array.isArray(s.notices) ? s.notices : [];

    var noticesHtml =
      '<section class="sm-card">' +
        '<div class="sm-sec-head" style="margin-bottom:14px">' +
          '<div class="sm-sec-title"><span class="sm-pill-tag">NOTICE</span><h2 class="sm-sec-h2">公告 & 请假记录</h2></div>' +
          '<span class="sm-sec-meta">' + notices.length + ' 条记录</span>' +
        '</div>' +
        '<div class="sm-notice-list">' +
          (notices.length ? notices.slice(0, 5).map(function (n) {
            var kCls = n.kind === '请假' ? ' is-leave' : (n.kind === '活动' ? ' is-act' : '');
            var rawLink = String(n.link || '').trim();
            var safeLink = /^(#|\/(?!\/)|https?:\/\/)/i.test(rawLink) ? rawLink : '';
            return '<div class="sm-notice-row">' +
              '<span class="sm-n-date">' + esc(n.date || '最新') + '</span>' +
              '<span class="sm-n-kind' + kCls + '">' + esc(n.kind || '公告') + '</span>' +
              '<div class="sm-n-txt">' + esc(n.text) + (safeLink ? ('<br><a class="sm-n-link" href="' + esc(safeLink) + '">' + esc(n.link_text || '去看看') + '<svg class="ni-ico ni-ico-r" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8h9"/><path d="M8.5 4l4 4-4 4"/></svg></a>') : '') + '</div>' +
            '</div>';
          }).join('') : '<div style="font-size:13px;color:var(--sm-muted)">暂无最新公告，欢迎随时逛逛切片、画廊与留言墙。</div>') +
        '</div>' +
      '</section>';

    var topClip = d.clips && d.clips[0];
    var topPhoto = (d.wallpapers && d.wallpapers[0]) || (d.fanart && d.fanart[0]);
    var topSticker = d.stickers && d.stickers[0];
    var topNote = d.notes && d.notes[0];

    var startHtml =
      '<section class="sm-card sm-start-card">' +
        '<div class="sm-start-icon" aria-hidden="true">' + SM_ICO_COMPASS + '</div>' +
        '<div>' +
          '<span class="sm-pill-tag">START HERE</span>' +
          '<h3>第一次来？</h3>' +
          '<p>三分钟认识 ' + esc(cleanName) + '：主播通行证、性格标签、直播间黑话梗百科与高光大事件都在这里。</p>' +
          '<a class="sm-btn sm-btn-solid" href="#/archive">新人入坑指南<svg class="ni-ico ni-ico-r" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8h9"/><path d="M8.5 4l4 4-4 4"/></svg></a>' +
        '</div>' +
      '</section>';

    var portalHtml =
      '<section class="sm-card sm-home-portal-wrap">' +
        '<div class="sm-sec-head" style="margin-bottom:14px">' +
          '<div class="sm-sec-title"><span class="sm-pill-tag">PORTAL</span><h2 class="sm-sec-h2">快捷传送门</h2></div>' +
          '<span class="sm-sec-meta">04 ROUTES</span>' +
        '</div>' +
        '<div class="sm-portal-grid">' +
          '<a class="sm-portal" href="#/clips"><div class="sm-p-l"><span class="sm-p-ico">' + SM_ICO_CLIP + '</span><div><div class="sm-p-t">热门切片（' + (d.clips ? d.clips.length : 0) + '）</div><div class="sm-p-s">' + esc(topClip ? topClip.title : '等待水友投稿首条切片') + '</div></div></div><span class="sm-p-arr"><svg class="ni-ico ni-ico-r" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8h9"/><path d="M8.5 4l4 4-4 4"/></svg></span></a>' +
          '<a class="sm-portal" href="#/gallery"><div class="sm-p-l"><span class="sm-p-ico">' + SM_ICO_GALLERY + '</span><div><div class="sm-p-t">写真与二创（' + ((d.wallpapers ? d.wallpapers.length : 0) + (d.fanart ? d.fanart.length : 0)) + '）</div><div class="sm-p-s">' + esc(topPhoto ? topPhoto.title : '高清美图画廊') + '</div></div></div><span class="sm-p-arr"><svg class="ni-ico ni-ico-r" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8h9"/><path d="M8.5 4l4 4-4 4"/></svg></span></a>' +
          '<a class="sm-portal" href="#/clips"><div class="sm-p-l"><span class="sm-p-ico">' + SM_ICO_STICKER + '</span><div><div class="sm-p-t">表情包仓库（' + (d.stickers ? d.stickers.length : 0) + '）</div><div class="sm-p-s">' + esc(topSticker ? topSticker.title : '水友斗图表情包') + '</div></div></div><span class="sm-p-arr"><svg class="ni-ico ni-ico-r" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8h9"/><path d="M8.5 4l4 4-4 4"/></svg></span></a>' +
          '<a class="sm-portal" href="#/wall"><div class="sm-p-l"><span class="sm-p-ico">' + SM_ICO_PIN + '</span><div><div class="sm-p-t">应援留言墙（' + (d.notes ? d.notes.length : 0) + '）</div><div class="sm-p-s">' + esc(topNote ? ('@' + topNote.nick + '：' + topNote.content) : '留下第一张便签') + '</div></div></div><span class="sm-p-arr"><svg class="ni-ico ni-ico-r" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8h9"/><path d="M8.5 4l4 4-4 4"/></svg></span></a>' +
        '</div>' +
      '</section>';

    return '<div class="sm-home-top">' + noticesHtml + startHtml + '</div>' + portalHtml;
  }

  /* 2. 档案室（通行证 + 3 张微倾人设卡 + 编号搜索折叠梗百科 + 里程碑时间轴） */
  function renderArchivePage(d, ui) {
    var s = d.star;
    var cleanName = String(s.name || '').replace(/【牛牛】/g, '');
    var persona = Array.isArray(s.persona) ? s.persona : [];
    var milestones = Array.isArray(s.milestones) ? s.milestones : [];
    var memes = Array.isArray(d.memes) ? d.memes : [];
    var q = String((ui && ui.memeQ) || '').trim().toLowerCase();
    var cat = (ui && ui.memeCat) || 'all';
    var cats = ['all'];
    memes.forEach(function (m) { if (m.category && cats.indexOf(m.category) < 0) cats.push(m.category); });
    var filtered = memes.filter(function (m) {
      if (cat !== 'all' && m.category !== cat) return false;
      if (!q) return true;
      return (m.term + ' ' + m.meaning + ' ' + (m.example || '')).toLowerCase().indexOf(q) >= 0;
    });

    return '<div class="sm-sec" style="margin-top:0">' +
      '<div class="sm-sec-head">' +
        '<div class="sm-sec-title"><span class="sm-pill-tag">START HERE</span><h2 class="sm-sec-h2">新人入坑指南 · 主播通行证</h2></div>' +
        '<span class="sm-sec-meta">READ IN 3 MIN</span>' +
      '</div>' +
      '<div class="sm-archive-top">' +
        '<div class="sm-pass">' +
          '<div class="sm-pass-bar"><span>BASE ID / 主播通行证</span><span>ROOM ' + esc(s.room_id) + '</span></div>' +
          '<div class="sm-pass-body">' +
            '<div class="sm-pass-id">' +
              '<img src="' + esc(s.avatar_proxy) + '" alt="' + esc(cleanName) + '">' +
              '<div><div class="sm-pass-name">' + esc(cleanName) + '</div><div class="sm-pass-sub">' + esc(s.role || '牛牛传媒主播') + (s.badge_name ? (' · 粉丝牌 ' + esc(s.badge_name)) : '') + '</div></div>' +
            '</div>' +
            '<p style="margin:0;font-size:13px;color:var(--sm-muted);line-height:1.6">' + esc(s.bio || '') + '</p>' +
            '<div class="sm-pass-rows">' +
              '<div class="sm-pass-row"><span>虎牙房间号</span><b>' + esc(s.room_id) + '</b></div>' +
              '<div class="sm-pass-row"><span>主玩分区</span><b>' + esc(s.category || 'CS2') + '</b></div>' +
              '<div class="sm-pass-row"><span>开播规律</span><b>' + esc(s.schedule_text || '晚间常驻开播') + '</b></div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="sm-persona-grid">' +
          persona.slice(0, 3).map(function (p) {
            return '<article class="sm-persona">' +
              '<div><h3>' + esc(p.title) + '</h3><p>' + esc(p.desc) + '</p></div>' +
              (p.quote ? '<div class="sm-persona-q">' + esc(p.quote) + '</div>' : '') +
            '</article>';
          }).join('') +
        '</div>' +
      '</div>' +
    '</div>' +

    '<div class="sm-sec">' +
      '<div class="sm-sec-head">' +
        '<div class="sm-sec-title"><span class="sm-pill-tag">DICTIONARY</span><h2 class="sm-sec-h2">直播间梗百科</h2></div>' +
        '<div style="display:flex;align-items:center;gap:10px"><span class="sm-sec-meta">' + String(memes.length).padStart(2, '0') + ' ENTRIES</span><a class="sm-btn" href="#/submit">+ 补充新梗</a></div>' +
      '</div>' +
      '<div class="sm-lex-bar">' +
        '<input class="sm-search-inp" id="smMemeSearch" type="search" value="' + esc((ui && ui.memeQ) || '') + '" placeholder="搜索黑话或名梗关键词…">' +
        cats.map(function (c) {
          return '<button type="button" class="sm-fpill' + (cat === c ? ' is-on' : '') + '" data-sm-mcat="' + esc(c) + '">' + (c === 'all' ? '全部' : esc(c)) + '</button>';
        }).join('') +
      '</div>' +
      (filtered.length ? '<div class="sm-acc-list">' + filtered.map(function (m, idx) {
        var open = (ui && ui.openMemeId === m.id) || (idx === 0 && !(ui && ui.openMemeId));
        return '<article class="sm-acc-item' + (open ? ' is-open' : '') + '" data-sm-acc="' + m.id + '">' +
          '<button type="button" class="sm-acc-head" data-sm-acc-toggle="' + m.id + '">' +
            '<span class="sm-acc-no">NO.' + String(idx + 1).padStart(2, '0') + '</span>' +
            '<span class="sm-acc-term">' + esc(m.term) + '</span>' +
            '<span class="sm-acc-right"><span class="sm-acc-cat">' + esc(m.category || '弹幕黑话') + '</span><span class="sm-acc-chev" aria-hidden="true"><svg class="sm-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" width="13" height="13"><path d="M4 6l4 4 4-4"/></svg></span></span>' +
          '</button>' +
          '<div class="sm-acc-body">' +
            '<div>' + esc(m.meaning) + '</div>' +
            (m.example ? '<div class="sm-acc-ex">弹幕例句：' + esc(m.example) + '</div>' : '') +
            '<div style="margin-top:8px;font-size:11.5px;color:var(--sm-muted)">词条整理：@' + esc(m.author_nick || '水友分享') + verifiedBadge(m.member_verified) + '</div>' +
          '</div>' +
        '</article>';
      }).join('') + '</div>' : '<div class="sm-empty"><h3>暂无匹配的梗词条</h3><p>快来水友投稿中心补充第一条 ' + esc(cleanName) + ' 直播间经典黑话吧！</p><a class="sm-btn sm-btn-solid" href="#/submit">去补充新梗</a></div>') +
    '</div>' +

    '<div class="sm-sec">' +
      '<div class="sm-sec-head">' +
        '<div class="sm-sec-title"><span class="sm-pill-tag">MILESTONES</span><h2 class="sm-sec-h2">高光里程碑时间轴</h2></div>' +
        '<span class="sm-sec-meta">' + String(milestones.length).padStart(2, '0') + ' STOPS</span>' +
      '</div>' +
      '<div class="sm-mile-track">' +
        milestones.map(function (ms) {
          var badgeTxt = [ms.year, ms.date].filter(Boolean).join(' · ') || 'MILESTONE';
          return '<article class="sm-mile">' +
            '<div class="sm-mile-top"><span class="sm-mile-yr">' + esc(badgeTxt) + '</span><span class="sm-mile-stamp">' + esc(ms.stamp || 'HIGHLIGHT') + '</span></div>' +
            '<h3>' + esc(ms.title) + '</h3>' +
            '<p>' + esc(ms.desc) + '</p>' +
          '</article>';
        }).join('') +
      '</div>' +
    '</div>';
  }

  /* 3. 切片站（B站微信分享卡网格 + 站内 MP4 直放 + 波点表情包仓库） */
  var SM_BILI_TV = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="7" width="18" height="13" rx="3"/><path d="M8 3l3 4M16 3l-3 4"/><path d="M9 12v2M15 12v2"/></svg>';
  var SM_ICO_UR = '<svg class="ni-ico ni-ico-ur" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.8 11.2L11.2 4.8"/><path d="M5.8 4.8h5.4v5.4"/></svg>';

  function fmtPlayShort(n) {
    var v = Number(n) || 0;
    if (v >= 10000) return (v / 10000).toFixed(1) + '万播放';
    if (v >= 1000) return (v / 1000).toFixed(1) + 'k 播放';
    return v > 0 ? (v + ' 播放') : '';
  }

  function clipCardHtml(c, fallbackCover, isHero) {
    var isLocal = /\.(?:mp4|webm)(?:\?|$)/i.test(c.url || '');
    if (isLocal) {
      return '<article class="sm-clip sm-clip-video">' +
        '<div class="sm-clip-cov is-vid">' +
          '<video controls playsinline preload="metadata"' + (c.cover_url ? (' poster="' + esc(c.cover_url) + '"') : '') + ' src="' + esc(c.url) + '"></video>' +
          '<span class="sm-clip-badge">站内直放</span>' +
        '</div>' +
        '<div class="sm-clip-body">' +
          '<div class="sm-clip-t">' + esc(c.title) + '</div>' +
          '<div class="sm-clip-foot"><span>@' + esc(c.author_nick) + verifiedBadge(c.member_verified) + '</span><a href="' + esc(c.url) + '" download>下载视频<svg class="ni-ico ni-ico-d" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3.2v6.6"/><path d="M5 7.2l3 3 3-3"/><path d="M3.2 12.6h9.6"/></svg></a></div>' +
        '</div>' +
      '</article>';
    }
    var isBili = (c.platform || '').toLowerCase() === 'bilibili';
    var platName = isBili ? '哔哩哔哩' : (c.platform === 'douyin' ? '抖音' : (c.platform === 'huya' ? '虎牙' : '外部视频'));
    var desc = (c.description && c.description.trim())
      ? c.description.trim()
      : ('UP主 ' + (c.author_nick || '水友') + ' 分享的精选切片，点击卡片直接前往观看。');
    var playTxt = fmtPlayShort(c.play_count);
    return '<a class="sm-bili-card' + (isHero ? ' is-featured' : '') + '" href="' + esc(c.url) + '" target="_blank" rel="noopener noreferrer">' +
      '<div class="sm-bc-title">' + esc(c.title) + '</div>' +
      '<div class="sm-bc-body">' +
        '<div class="sm-bc-desc">' + esc(desc) + '</div>' +
        '<div class="sm-bc-thumb">' +
          '<img src="' + esc(c.cover_url || fallbackCover) + '" data-fallback="' + esc(fallbackCover) + '" alt="' + esc(c.title) + '" loading="lazy">' +
          (c.duration ? '<span class="sm-bc-dur">' + esc(c.duration) + '</span>' : '') +
        '</div>' +
      '</div>' +
      '<div class="sm-bc-foot">' +
        '<span class="sm-bc-brand">' +
          '<span class="sm-bc-plat' + (isBili ? ' is-bili' : '') + '">' + (isBili ? SM_BILI_TV : '') + esc(platName) + '</span>' +
          '<span class="sm-bc-up">@' + esc(c.author_nick || 'UP主') + verifiedBadge(c.member_verified) + '</span>' +
        '</span>' +
        '<span class="sm-bc-meta">' + (playTxt ? ('<span>' + esc(playTxt) + '</span>') : '<span>直达原片</span>') + SM_ICO_UR + '</span>' +
      '</div>' +
    '</a>';
  }

  function renderClipsPage(d, ui) {
    var s = d.star;
    var fallback = s.cover_url || ('/stars/' + encodeURIComponent(s.slug) + '/cover.jpg');
    var plat = (ui && ui.clipPlat) || 'all';
    var clips = Array.isArray(d.clips) ? d.clips : [];
    var filtered = plat === 'all' ? clips : clips.filter(function (c) { return c.platform === plat; });
    var plats = [['all', '全部'], ['bilibili', 'B站切片'], ['douyin', '抖音'], ['huya', '虎牙'], ['local', '站内直放']];

    var clipsBody = '';
    if (!filtered.length) {
      clipsBody = '<div class="sm-empty"><h3>放映室等待更多名场面</h3><p>已支持 B站切片自动同步与水友投稿，点击下方可手动补充！</p><a class="sm-btn sm-btn-solid" href="#/submit">+ 投稿名场面切片</a></div>';
    } else {
      clipsBody = '<div class="sm-bili-grid">' + filtered.map(function (c, i) { return clipCardHtml(c, fallback, i === 0 && c.featured); }).join('') + '</div>';
    }

    var stickers = Array.isArray(d.stickers) ? d.stickers : [];
    return '<div class="sm-sec" style="margin-top:0">' +
      '<div class="sm-sec-head">' +
        '<div class="sm-sec-title"><span class="sm-pill-tag">BEST OF</span><h2 class="sm-sec-h2">名场面切片</h2></div>' +
        '<div style="display:flex;align-items:center;gap:10px"><span class="sm-sec-meta">' + String(clips.length).padStart(2, '0') + ' CLIPS</span><a class="sm-btn sm-btn-solid" href="#/submit">+ 投稿切片</a></div>' +
      '</div>' +
      '<div class="sm-lex-bar">' +
        plats.map(function (p) {
          return '<button type="button" class="sm-fpill' + (plat === p[0] ? ' is-on' : '') + '" data-sm-cplat="' + p[0] + '">' + p[1] + '</button>';
        }).join('') +
      '</div>' +
      clipsBody +
    '</div>' +

    '<div class="sm-sec" id="smStickersSec">' +
      '<div class="sm-sec-head">' +
        '<div class="sm-sec-title"><span class="sm-pill-tag">STICKER PACK</span><h2 class="sm-sec-h2">水友表情包仓库</h2></div>' +
        '<div style="display:flex;align-items:center;gap:10px"><span class="sm-sec-meta">' + String(stickers.length).padStart(2, '0') + ' IN THE PACK</span><a class="sm-btn" href="#/submit">+ 投递表情包</a></div>' +
      '</div>' +
      (stickers.length ? '<div class="sm-sticker-board"><div class="sm-sticker-grid">' + stickers.map(function (g) {
        return '<article class="sm-sticker">' +
          '<img src="' + esc(g.thumb_url || g.preview_url || g.image_url) + '" alt="' + esc(g.title) + '" data-sm-lb="' + g.id + '" loading="lazy" decoding="async">' +
          '<div class="sm-st-name">' + esc(g.title) + '</div>' +
          '<div class="sm-st-acts"><button type="button" data-sm-copy="' + esc(g.image_url) + '">复制</button><a href="' + esc(g.image_url) + '" download data-sm-dl="' + g.id + '">保存</a></div>' +
        '</article>';
      }).join('') + '</div></div>' : '<div class="sm-empty"><h3>表情包仓库虚位以待</h3><p>把群里最好玩的表情包发到投稿中心，发布即刻上架支持一键复制保存！</p><a class="sm-btn sm-btn-solid" href="#/submit">投递第一张表情包</a></div>') +
    '</div>';
  }

  /* 4. 图库展厅（写真壁纸 & 粉丝二创错落拼版） */
  function renderGalleryPage(d, ui) {
    var all = (d.wallpapers || []).concat(d.fanart || []);
    var gf = (ui && ui.galFilter) || 'all';
    var list = all.filter(function (g) {
      if (gf === 'desktop') return g.kind === 'wallpaper' && g.aspect !== 'mobile';
      if (gf === 'mobile') return g.kind === 'wallpaper' && g.aspect === 'mobile';
      if (gf === 'fanart') return g.kind === 'fanart';
      return true;
    });
    var tabs = [
      ['all', '全部展品 (' + all.length + ')'],
      ['desktop', '横屏壁纸'],
      ['mobile', '竖屏写真'],
      ['fanart', '粉丝二创 (' + (d.fanart ? d.fanart.length : 0) + ')'],
    ];
    return '<div class="sm-sec" style="margin-top:0">' +
      '<div class="sm-sec-head">' +
        '<div class="sm-sec-title"><span class="sm-pill-tag">GALLERY</span><h2 class="sm-sec-h2">写真壁纸 & 粉丝二创展厅</h2></div>' +
        '<a class="sm-btn sm-btn-solid" href="#/submit">+ 投稿美图 / 二创</a>' +
      '</div>' +
      '<div class="sm-lex-bar">' +
        tabs.map(function (t) {
          return '<button type="button" class="sm-fpill' + (gf === t[0] ? ' is-on' : '') + '" data-sm-gfilt="' + t[0] + '">' + t[1] + '</button>';
        }).join('') +
      '</div>' +
      (list.length ? '<div class="sm-gal-masonry">' + list.map(function (g) {
        return '<article class="sm-gal-card">' +
          '<img src="' + esc(g.preview_url || g.thumb_url || g.image_url) + '" alt="' + esc(g.title) + '" data-sm-lb="' + g.id + '" loading="lazy" decoding="async">' +
          '<div class="sm-gal-cap">' +
            '<div style="min-width:0"><div class="sm-gal-t">' + esc(g.title) + '</div><div class="sm-gal-sub">@' + esc(g.author_nick || '水友分享') + verifiedBadge(g.member_verified) + (g.kind === 'fanart' ? ' · 粉丝二创' : '') + '</div></div>' +
            '<a class="sm-gal-dl" href="' + esc(g.image_url) + '" download data-sm-dl="' + g.id + '">原图<svg class="ni-ico ni-ico-d" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3.2v6.6"/><path d="M5 7.2l3 3 3-3"/><path d="M3.2 12.6h9.6"/></svg></a>' +
          '</div>' +
        '</article>';
      }).join('') + '</div>' : '<div class="sm-empty"><h3>展厅画框等待第一幅作品</h3><p>欢迎水友投稿高清壁纸、日常美图与粉丝二创作品！</p><a class="sm-btn sm-btn-solid" href="#/submit">上传第一张作品</a></div>') +
    '</div>';
  }

  /* 5. V2 彩旗拉花 + 图钉微倾彩色便利贴应援墙 */
  function buntingSvg() {
    var colors = ['#F59E0B', '#38BDF8', '#F472B6', '#34D399', '#A78BFA', '#FB7185'];
    var flags = '';
    for (var i = 0; i < 18; i++) {
      var x = 18 + i * 54;
      var col = colors[i % colors.length];
      flags += '<polygon points="' + x + ',4 ' + (x + 36) + ',4 ' + (x + 18) + ',30" fill="' + col + '" stroke="#1F2937" stroke-width="1.5"/>';
    }
    return '<div class="sm-bunting-wrap" aria-hidden="true"><svg viewBox="0 0 1000 34" preserveAspectRatio="none"><path d="M0,4 Q500,12 1000,4" fill="none" stroke="#1F2937" stroke-width="2"/>' + flags + '</svg></div>';
  }

  function renderWallPage(d) {
    var cleanName = String((d && d.star && d.star.name) || '').replace(/【牛牛】/g, '');
    var notes = Array.isArray(d.notes) ? d.notes : [];
    return '<div class="sm-sec" style="margin-top:0">' +
      '<div class="sm-sec-head">' +
        '<div class="sm-sec-title"><span class="sm-pill-tag">SUPPORT WALL</span><h2 class="sm-sec-h2">粉丝应援留言墙</h2></div>' +
        '<span class="sm-sec-meta">' + String(notes.length).padStart(2, '0') + ' NOTES</span>' +
      '</div>' +
      buntingSvg() +
      '<form class="sm-wall-form" id="smWallForm">' +
        '<div class="sm-wf-row">' +
          '<input class="sm-inp" name="nick" required maxlength="24" placeholder="你的昵称（必填，免注册直接贴便签）">' +
        '</div>' +
        '<textarea class="sm-ta" name="content" required maxlength="240" placeholder="写下一张给 ' + esc(cleanName) + ' 的应援便签…（发布即刻钉上墙）"></textarea>' +
        '<div style="display:flex;justify-content:flex-end"><button type="submit" class="sm-btn sm-btn-solid"><span>钉上应援便签</span>' + SM_ICO_PIN + '</button></div>' +
      '</form>' +
      (notes.length ? '<div class="sm-notes-grid">' + notes.map(function (n) {
        return '<article class="sm-note">' +
          (n.pinned ? '<div class="sm-note-pin" style="display:inline-flex;align-items:center;gap:4px">' + SM_ICO_PIN + '<span>站长置顶便签</span></div>' : '') +
          '<div class="sm-note-txt">' + esc(n.content) + '</div>' +
          '<div class="sm-note-foot">' +
            '<span>' + decoratedNote(n) + verifiedBadge(n.member_verified, '已认证虎牙') + '</span>' +
            '<button type="button" class="sm-like-btn" style="display:inline-flex;align-items:center;gap:4px" data-sm-like="' + n.id + '">' + SM_ICO_HEART + '<span>' + fmtInt(n.likes) + '</span></button>' +
          '</div>' +
        '</article>';
      }).join('') + '</div>' : '<div class="sm-empty"><h3>应援墙等待第一张便利贴</h3><p>在上方写下你对 ' + esc(cleanName) + ' 的第一句应援吧！</p></div>') +
    '</div>';
  }

  /* 6. 独立水友投稿中心 */
  function renderSubmitPage(d, ui) {
    var cleanName = String((d && d.star && d.star.name) || '').replace(/【牛牛】/g, '');
    var kind = (ui && ui.submitKind) || 'clip';
    var tabs = [
      ['clip', SM_ICO_CLIP + '<span>投稿名场面切片</span>'],
      ['gallery', SM_ICO_GALLERY + '<span>上传写真 / 壁纸 / 二创</span>'],
      ['sticker', SM_ICO_STICKER + '<span>投递表情包</span>'],
      ['meme', SM_ICO_BOOK + '<span>补充直播间新梗</span>'],
    ];
    var fields = '';
    if (kind === 'clip') {
      fields =
        '<div class="sm-field"><label>切片标题 *</label><input class="sm-inp" name="title" required maxlength="80" placeholder="例如：1v4 极限翻盘名场面"></div>' +
        '<div class="sm-field"><label>视频外链 *（B站 / 抖音 / 虎牙链接，贴 B站 BV 链接留空封面将自动补全）</label><input class="sm-inp" name="url" type="url" required placeholder="https://www.bilibili.com/video/BV..."></div>' +
        '<div class="sm-field"><label>自定义封面图（选填，原图 ≤ 8MB，自动压缩为 WebP；GIF ≤ 3MB）</label><input class="sm-inp" name="file" type="file" accept="image/png,image/jpeg,image/webp,image/gif"></div>' +
        '<div class="sm-field"><label>你的署名（登录并绑定虎牙后连续投稿额度更高）</label><input class="sm-inp" name="author_nick" maxlength="24" placeholder="匿名水友"></div>';
    } else if (kind === 'meme') {
      fields =
        '<div class="sm-field"><label>梗名 / 黑话 *</label><input class="sm-inp" name="term" required maxlength="40" placeholder="输入直播间高频黑话"></div>' +
        '<div class="sm-field"><label>分类</label><input class="sm-inp" name="category" maxlength="20" value="弹幕黑话"></div>' +
        '<div class="sm-field"><label>详细解释与出处 *</label><textarea class="sm-ta" name="meaning" required maxlength="260" placeholder="讲讲这个梗是怎么来的…"></textarea></div>' +
        '<div class="sm-field"><label>弹幕例句（选填）</label><input class="sm-inp" name="example" maxlength="160"></div>' +
        '<div class="sm-field"><label>你的署名</label><input class="sm-inp" name="author_nick" maxlength="24" placeholder="匿名水友"></div>';
    } else {
      fields =
        '<div class="sm-field"><label>作品类别</label><select class="sm-sel" name="kind">' +
          '<option value="wallpaper"' + (kind === 'gallery' ? ' selected' : '') + '>写真 / 高清壁纸</option>' +
          '<option value="sticker"' + (kind === 'sticker' ? ' selected' : '') + '>水友表情包</option>' +
          '<option value="fanart">粉丝二创</option>' +
        '</select></div>' +
        '<div class="sm-field"><label>作品标题 *</label><input class="sm-inp" name="title" required maxlength="60" placeholder="给这张美图或表情包起个名字"></div>' +
        '<div class="sm-field"><label>选择图片 *（PNG / JPG / WebP 自动压缩；GIF ≤ 3MB）</label><input class="sm-inp" name="file" type="file" required accept="image/png,image/jpeg,image/webp,image/gif"></div>' +
        '<div class="sm-field"><label>你的署名</label><input class="sm-inp" name="author_nick" maxlength="24" placeholder="水友分享"></div>';
    }

    return '<div class="sm-sec" style="margin-top:0">' +
      '<div class="sm-sec-head">' +
        '<div class="sm-sec-title"><span class="sm-pill-tag">SUBMIT</span><h2 class="sm-sec-h2">水友投稿中心</h2></div>' +
        '<span class="sm-sec-meta">免注册投递 · 发布即刻上架</span>' +
      '</div>' +
      '<div class="sm-sub-tabs">' +
        tabs.map(function (t) {
          return '<button type="button" class="sm-sub-tab' + (kind === t[0] ? ' is-on' : '') + '" data-sm-skind="' + t[0] + '">' + t[1] + '</button>';
        }).join('') +
      '</div>' +
      '<form class="sm-card sm-sub-box" id="smSubmitForm" data-sm-kind="' + esc(kind) + '">' +
        '<div style="font-size:13px;color:var(--sm-muted)">投递至 <b>' + esc(cleanName || '本主播') + '</b> 专属主页，提交后立即公开展示（管理员可随时巡检下架违规内容）。</div>' +
        fields +
        '<div><button type="submit" class="sm-btn sm-btn-solid" id="smSubmitBtn">立即发布上架</button></div>' +
      '</form>' +
    '</div>';
  }

  /* 统一交互绑定（委托到 rootEl，避免重复绑定） */
  function bindInteractions(ctx) {
    // ctx = { root, slug, getData, ui, rerender, toast, openLightbox }
    var root = ctx.root;
    if (!root || root._smBound) return;
    root._smBound = true;

    root.addEventListener('error', function (e) {
      var img = e.target;
      if (!img || img.tagName !== 'IMG') return;
      var src = img.getAttribute('src') || '';
      if (!src || src.indexOf('/api/bili-cover') < 0) return;
      var tries = Number(img.dataset.retry || 0);
      if (tries < 2) {
        img.dataset.retry = String(tries + 1);
        var base = src.replace(/[&?]_r=\d+/, '');
        var sep = base.indexOf('?') >= 0 ? '&' : '?';
        setTimeout(function () { img.src = base + sep + '_r=' + (tries + 1); }, tries === 0 ? 800 : 2000);
      } else if (img.dataset.fallback && img.src !== img.dataset.fallback) {
        img.src = img.dataset.fallback;
      }
    }, true);

    root.addEventListener('input', function (e) {
      if (e.target && e.target.id === 'smMemeSearch') {
        ctx.ui.memeQ = e.target.value;
        ctx.rerender();
        var inp = document.getElementById('smMemeSearch');
        if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
      }
    });

    root.addEventListener('click', async function (e) {
      var acc = e.target.closest('[data-sm-acc-toggle]');
      if (acc) {
        var id = Number(acc.getAttribute('data-sm-acc-toggle'));
        ctx.ui.openMemeId = (ctx.ui.openMemeId === id) ? -1 : id;
        ctx.rerender();
        return;
      }
      var mc = e.target.closest('[data-sm-mcat]');
      if (mc) { ctx.ui.memeCat = mc.getAttribute('data-sm-mcat'); ctx.rerender(); return; }
      var cp = e.target.closest('[data-sm-cplat]');
      if (cp) { ctx.ui.clipPlat = cp.getAttribute('data-sm-cplat'); ctx.rerender(); return; }
      var gf = e.target.closest('[data-sm-gfilt]');
      if (gf) { ctx.ui.galFilter = gf.getAttribute('data-sm-gfilt'); ctx.rerender(); return; }
      var sk = e.target.closest('[data-sm-skind]');
      if (sk) { ctx.ui.submitKind = sk.getAttribute('data-sm-skind'); ctx.rerender(); return; }

      var lb = e.target.closest('[data-sm-lb]');
      if (lb) {
        var d = ctx.getData();
        if (!d) return;
        var gid = Number(lb.getAttribute('data-sm-lb'));
        var item = (d.wallpapers || []).concat(d.stickers || [], d.fanart || []).find(function (x) { return Number(x.id) === gid; });
        if (item && ctx.openLightbox) ctx.openLightbox(item);
        return;
      }
      var ci = e.target.closest('[data-sm-copy]');
      if (ci) {
        try {
          var resp = await fetch(ci.getAttribute('data-sm-copy'));
          var blob = await resp.blob();
          await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
          ctx.toast('已复制到剪贴板，去群里粘贴吧！');
        } catch {
          ctx.toast('请点击「保存」下载原图');
        }
        return;
      }
      var dl = e.target.closest('[data-sm-dl]');
      if (dl) {
        fetch('/api/cosmos/gallery/' + encodeURIComponent(dl.getAttribute('data-sm-dl')) + '/download', { method: 'POST' }).catch(function () {});
        return;
      }
      var lk = e.target.closest('[data-sm-like]');
      if (lk) {
        lk.disabled = true;
        fetch('/api/cosmos/wall/' + encodeURIComponent(lk.getAttribute('data-sm-like')) + '/like', { method: 'POST' })
          .then(function (r) { return r.json(); })
          .then(function (j) { if (j && j.ok) lk.innerHTML = SM_ICO_HEART + '<span>' + fmtInt(j.likes) + '</span>'; })
          .catch(function () {});
      }
    });

    function refreshStarData() {
      fetch('/api/cosmos/star/' + encodeURIComponent(ctx.slug), { cache: 'no-store' })
        .then(function (r) { return r.json(); })
        .then(function (fresh) {
          var cur = ctx.getData && ctx.getData();
          if (cur && fresh && fresh.star) {
            Object.assign(cur, fresh);
            if (ctx.rerender) ctx.rerender();
          }
        }).catch(function () {});
    }

    root.addEventListener('submit', async function (e) {
      if (e.target && e.target.id === 'smWallForm') {
        e.preventDefault();
        var wf = e.target;
        var fd = new FormData(wf);
        try {
          var r = await fetch('/api/cosmos/submit/wall', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ star_slug: ctx.slug, nick: fd.get('nick'), content: fd.get('content') }),
          });
          var j = await r.json();
          if (!r.ok) throw new Error(j.error || '提交失败');
          wf.reset();
          ctx.toast(j.message || '便签已发布，已立刻钉上应援墙！');
          refreshStarData();
        } catch (err) { ctx.toast(err.message); }
        return;
      }
      if (e.target && e.target.id === 'smSubmitForm') {
        e.preventDefault();
        var sf = e.target;
        var kind = sf.getAttribute('data-sm-kind') || 'clip';
        var apiType = kind === 'sticker' ? 'gallery' : kind;
        var btn = document.getElementById('smSubmitBtn');
        if (btn) { btn.disabled = true; btn.textContent = '发布中…'; }
        try {
          var fd = new FormData(sf);
          var payload = { star_slug: ctx.slug };
          fd.forEach(function (v, k) { if (typeof v === 'string') payload[k] = v; });
          var fi = sf.querySelector('input[type="file"]');
          if (fi && fi.files && fi.files[0]) {
            var upFile = fi.files[0];
            if (upFile.type === 'image/gif' && upFile.size > 3 * 1024 * 1024) throw new Error('动图 GIF 不能超过 3MB');
            if (upFile.size > 8 * 1024 * 1024) throw new Error('原图超过 8MB 上限');
            var b64 = await readFileAsDataUrl(upFile, apiType === 'clip' ? { maxDim: 960, quality: 0.80 } : { maxDim: 1600, quality: 0.82 });
            if (upFile.type !== 'image/gif' && b64.length > 2.8 * 1024 * 1024) throw new Error('压缩后图片仍超过 2MB，请换一张小一点的图片');
            if (apiType === 'clip') payload.cover_data = b64;
            else payload.image_data = b64;
          }
          var r = await fetch('/api/cosmos/submit/' + apiType, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
          });
          var j = await r.json();
          if (!r.ok) {
            var errMsg = j.error || '提交失败';
            if (r.status === 429 && j.retry_after_sec && errMsg.indexOf(String(j.retry_after_sec)) < 0) {
              errMsg += '（请约 ' + j.retry_after_sec + ' 秒后再试）';
            }
            throw new Error(errMsg);
          }
          sf.reset();
          ctx.toast(j.message || '投稿成功，已立即公开上架！');
          refreshStarData();
        } catch (err) {
          ctx.toast(err.message);
        } finally {
          if (btn) { btn.disabled = false; btn.textContent = '立即发布上架'; }
        }
      }
    });
  }

  global.NiuniuStarModules = {
    renderHomeExtras: renderHomeExtras,
    renderArchivePage: renderArchivePage,
    renderClipsPage: renderClipsPage,
    renderGalleryPage: renderGalleryPage,
    renderWallPage: renderWallPage,
    renderSubmitPage: renderSubmitPage,
    bindInteractions: bindInteractions,
  };
})(window);
