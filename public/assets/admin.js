/* 牛牛宇宙 · 多水友管理员协作后台逻辑 */
(function () {
  'use strict';

  var root = document.getElementById('adminRoot');
  var toastEl = document.getElementById('adminToast');
  var pwDialog = document.getElementById('pwDialog');
  var pwForm = document.getElementById('pwForm');
  var pwClose = document.getElementById('pwClose');

  var state = {
    admin: null,
    stars: [],
    tab: 'pending', // 'pending' | 'content' | 'contributors' | 'privacy' | 'users'
    selectedStar: '',
    pending: { total: 0, notes: [], memes: [], clips: [], gallery: [] },
    starDetail: null,
    createKind: 'clip', // 'clip' | 'gallery' | 'meme'
    contentFilter: 'all', // 'all' | 'clip' | 'gallery' | 'meme' | 'note'
    contentQuery: '',
    users: [],
    logs: [],
    contributors: [],
    liveContributors: [],
    editingContributor: null,
    contribClearAvatar: false,
    privacyPolicy: 'admin_only',
    privacyStats: { total_members: 0, bound_members: 0, public_profiles: 0, disabled_members: 0 },
    members: [],
    membersPagination: { page: 1, limit: 30, total: 0, total_pages: 1 },
    membersQuery: '',
    membersBound: 'all',
    membersPage: 1,
  };

  var toastTimer = null;
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.hidden = true; }, 3200);
  }
  function fmtTime(ts) {
    if (!ts) return '—';
    var d = new Date(Number(ts));
    var p = function (n) { return String(n).padStart(2, '0'); };
    return (d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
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
  async function api(url, opts) {
    var reqOpts = opts ? Object.assign({}, opts) : { cache: 'no-store' };
    if (String(reqOpts.method || 'GET').toUpperCase() === 'POST') {
      reqOpts.headers = Object.assign({ 'Content-Type': 'application/json' }, reqOpts.headers || {});
      if (reqOpts.body == null) reqOpts.body = '{}';
    }
    var r = await fetch(url, reqOpts);
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok) throw new Error(j.error || ('请求失败 ' + r.status));
    return j;
  }

  if (pwClose && pwDialog) pwClose.addEventListener('click', function () { pwDialog.close(); });
  if (pwForm) {
    pwForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      var fd = new FormData(pwForm);
      try {
        await api('/api/admin/password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ old_password: fd.get('old_password'), new_password: fd.get('new_password') }),
        });
        pwForm.reset();
        pwDialog.close();
        toast('密码修改成功！');
      } catch (err) { toast(err.message); }
    });
  }

  function renderLogin(errMsg) {
    root.innerHTML =
      '<div class="a-login-wrap">' +
        '<form class="a-login-card" id="loginForm">' +
          '<div class="al-head">' +
            '<img src="/assets/logo.png" alt="牛牛宇宙" width="42" height="42">' +
            '<div><h1 class="al-title">牛牛宇宙 · 水友协作后台</h1><div class="al-sub">总站长与水友分站管理员内容协作工作台</div></div>' +
          '</div>' +
          (errMsg ? '<div style="margin-bottom:12px;padding:9px 12px;border-radius:10px;background:#FEF2F2;color:#DC2626;font-size:12.5px">' + esc(errMsg) + '</div>' : '') +
          '<div class="a-field"><label for="adminUser">管理员账号</label><input id="adminUser" class="a-inp" name="username" required autocomplete="username" placeholder="输入用户名（如 admin）" autofocus></div>' +
          '<div class="a-field"><label for="adminPassword">登录密码</label><input id="adminPassword" class="a-inp" type="password" name="password" required autocomplete="current-password" placeholder="输入密码"></div>' +
          '<button type="submit" class="a-btn a-btn-primary" style="width:100%;margin-top:4px">登录管理后台</button>' +
          '<div class="al-links"><a href="/"><svg class="ni-ico ni-ico-l" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.5 8H3.5"/><path d="M7.5 4L3.5 8l4 4"/></svg>返回牛牛宇宙首页</a><a href="/coin-admin.html">牛币运营中心 ↗</a></div>' +
        '</form>' +
      '</div>';
    var f = document.getElementById('loginForm');
    f.addEventListener('submit', async function (e) {
      e.preventDefault();
      var fd = new FormData(f);
      try {
        await api('/api/admin/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: fd.get('username'), password: fd.get('password') }),
        });
        await boot();
      } catch (err) {
        renderLogin(err.message);
      }
    });
  }

  function starNameOf(slug) {
    var hit = state.stars.find(function (s) { return s.slug === slug; });
    return hit ? hit.name.replace(/【牛牛】/g, '') : slug;
  }

  function renderModRow(it, mode) {
    var t = it._type;
    var typeLabel = { wall: '应援留言', gallery: (it.kind === 'sticker' ? '表情包' : (it.kind === 'fanart' ? '粉丝二创' : '写真/壁纸')), meme: '梗百科', clip: '名场面切片' }[t] || t;
    var thumb = '';
    if (t === 'gallery' && it.image_url) {
      thumb = '<a href="' + esc(it.image_url) + '" target="_blank" rel="noopener noreferrer"><img class="a-thumb" src="' + esc(it.image_url) + '" alt=""></a>';
    } else if (t === 'clip' && it.cover_url) {
      thumb = '<img class="a-thumb" src="' + esc(it.cover_url) + '" alt="">';
    }
    var author = t === 'wall' ? ('@' + esc(it.nick) + (it.huya_uid ? (' · UID ' + esc(it.huya_uid)) : '')) : ('@' + esc(it.author_nick || '水友'));
    var bodyHtml = '';
    if (t === 'wall') bodyHtml = '<div class="a-item-txt">' + esc(it.content) + '</div>';
    else if (t === 'meme') bodyHtml = '<div class="a-item-txt"><b>' + esc(it.term) + '</b>：' + esc(it.meaning) + '</div>';
    else if (t === 'gallery') bodyHtml = '<div class="a-item-txt"><b>' + esc(it.title) + '</b></div>';
    else if (t === 'clip') bodyHtml = '<div class="a-item-txt"><b>' + esc(it.title) + '</b></div><div class="a-item-sub"><a href="' + esc(it.url) + '" target="_blank" rel="noopener noreferrer" style="color:var(--accent)">' + esc(it.url) + '</a></div>';

    var hashMap = { wall: '#/wall', meme: '#/archive', clip: '#/clips', gallery: (it.kind === 'sticker' ? '#/clips' : '#/gallery') };
    var acts = '';
    if (mode === 'recent') {
      acts =
        '<a class="a-btn a-btn-soft a-btn-sm" href="/star/' + encodeURIComponent(it.star_slug) + (hashMap[t] || '') + '" target="_blank">去前台看</a>' +
        '<button type="button" class="a-btn a-btn-danger a-btn-sm" data-mod="' + t + '|' + it.id + '|takedown">下架</button>' +
        (it.ip_hash ? '<button type="button" class="a-btn a-btn-danger a-btn-sm" data-mod="' + t + '|' + it.id + '|ban_ip_24h" title="下架并封禁该来源 24 小时">封IP 24h</button>' : '') +
        '<button type="button" class="a-btn a-btn-soft a-btn-sm" data-mod="' + t + '|' + it.id + '|delete">删除</button>';
    } else {
      acts =
        '<button type="button" class="a-btn a-btn-ok a-btn-sm" data-mod="' + t + '|' + it.id + '|approve">恢复上架</button>' +
        '<button type="button" class="a-btn a-btn-danger a-btn-sm" data-mod="' + t + '|' + it.id + '|delete">彻底删除</button>';
    }
    return '<div class="a-item">' + thumb + '<div class="a-item-main">' +
      '<div class="a-item-head"><span class="a-chip is-hot">' + esc(starNameOf(it.star_slug)) + '</span><span class="a-chip">' + esc(typeLabel) + '</span><span>' + author + ' · ' + fmtTime(it.created_at) + '</span></div>' +
      bodyHtml +
    '</div><div class="a-item-acts">' + acts + '</div></div>';
  }

  function renderPendingTab() {
    var P = state.pending;
    var blocks = '';
    if (P.total) {
      if (P.notes.length) {
        blocks += '<div class="a-card"><h2>历史待审应援留言 <span>' + P.notes.length + '</span></h2><div class="a-list">' + P.notes.map(function (n) {
          return '<div class="a-item"><div class="a-item-main">' +
            '<div class="a-item-head"><span class="a-chip is-hot">' + esc(starNameOf(n.star_slug)) + '</span><span class="a-chip">应援留言</span><span>@' + esc(n.nick) + (n.huya_uid ? (' · UID ' + esc(n.huya_uid)) : '') + ' · ' + fmtTime(n.created_at) + '</span></div>' +
            '<div class="a-item-txt">' + esc(n.content) + '</div>' +
          '</div><div class="a-item-acts">' +
            '<button type="button" class="a-btn a-btn-ok a-btn-sm" data-mod="wall|' + n.id + '|approve">通过上架</button>' +
            '<button type="button" class="a-btn a-btn-danger a-btn-sm" data-mod="wall|' + n.id + '|reject">驳回</button>' +
          '</div></div>';
        }).join('') + '</div></div>';
      }
      if (P.clips.length) {
        blocks += '<div class="a-card"><h2>历史待审名场面切片 <span>' + P.clips.length + '</span></h2><div class="a-list">' + P.clips.map(function (c) {
          return '<div class="a-item">' +
            (c.cover_url ? '<img class="a-thumb" src="' + esc(c.cover_url) + '" alt="">' : '') +
            '<div class="a-item-main">' +
              '<div class="a-item-head"><span class="a-chip is-hot">' + esc(starNameOf(c.star_slug)) + '</span><span class="a-chip">' + esc(c.platform) + '</span><span>@' + esc(c.author_nick) + '</span></div>' +
              '<div class="a-item-txt"><b>' + esc(c.title) + '</b></div>' +
              '<div class="a-item-sub"><a href="' + esc(c.url) + '" target="_blank" rel="noopener noreferrer" style="color:var(--accent)">' + esc(c.url) + '<svg class="ni-ico ni-ico-ur" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.8 11.2L11.2 4.8"/><path d="M5.8 4.8h5.4v5.4"/></svg></a></div>' +
            '</div><div class="a-item-acts">' +
              '<button type="button" class="a-btn a-btn-ok a-btn-sm" data-mod="clip|' + c.id + '|approve">通过上架</button>' +
              '<button type="button" class="a-btn a-btn-danger a-btn-sm" data-mod="clip|' + c.id + '|reject">驳回</button>' +
            '</div></div>';
        }).join('') + '</div></div>';
      }
      if (P.gallery.length) {
        blocks += '<div class="a-card"><h2>历史待审壁纸 / 表情包 / 二创 <span>' + P.gallery.length + '</span></h2><div class="a-list">' + P.gallery.map(function (g) {
          return '<div class="a-item">' +
            '<a href="' + esc(g.image_url) + '" target="_blank" rel="noopener noreferrer"><img class="a-thumb" src="' + esc(g.image_url) + '" alt=""></a>' +
            '<div class="a-item-main">' +
              '<div class="a-item-head"><span class="a-chip is-hot">' + esc(starNameOf(g.star_slug)) + '</span><span class="a-chip">' + esc(g.kind) + '</span><span>@' + esc(g.author_nick) + '</span></div>' +
              '<div class="a-item-txt"><b>' + esc(g.title) + '</b></div>' +
            '</div><div class="a-item-acts">' +
              '<button type="button" class="a-btn a-btn-ok a-btn-sm" data-mod="gallery|' + g.id + '|approve">通过上架</button>' +
              '<button type="button" class="a-btn a-btn-danger a-btn-sm" data-mod="gallery|' + g.id + '|reject">驳回</button>' +
            '</div></div>';
        }).join('') + '</div></div>';
      }
      if (P.memes.length) {
        blocks += '<div class="a-card"><h2>历史待审梗百科 <span>' + P.memes.length + '</span></h2><div class="a-list">' + P.memes.map(function (m) {
          return '<div class="a-item"><div class="a-item-main">' +
            '<div class="a-item-head"><span class="a-chip is-hot">' + esc(starNameOf(m.star_slug)) + '</span><span class="a-chip">' + esc(m.category) + '</span><span>@' + esc(m.author_nick) + '</span></div>' +
            '<div class="a-item-txt"><b>' + esc(m.term) + '</b>：' + esc(m.meaning) + '</div>' +
          '</div><div class="a-item-acts">' +
            '<button type="button" class="a-btn a-btn-ok a-btn-sm" data-mod="meme|' + m.id + '|approve">通过上架</button>' +
            '<button type="button" class="a-btn a-btn-danger a-btn-sm" data-mod="meme|' + m.id + '|reject">驳回</button>' +
          '</div></div>';
        }).join('') + '</div></div>';
      }
    }

    var isSuper = Boolean(state.admin && state.admin.role === 'super_admin');
    var recent = Array.isArray(P.recent) ? P.recent : [];
    blocks += '<div class="a-card"><h2>最新自动上架的水友内容（先发后审 · 已开启广告/敏感词拦截）<span>' + recent.length +
      (isSuper ? ' · <button type="button" class="a-btn a-btn-soft a-btn-sm" id="btnCleanupUploads" style="margin-left:6px">清理孤儿图片</button>' : '') +
      '</span></h2>' +
      (recent.length
        ? '<div class="a-list">' + recent.map(function (it) { return renderModRow(it, 'recent'); }).join('') + '</div>'
        : '<div class="a-empty">暂时还没有水友投稿内容，水友提交后会自动公开展示在这里供巡检管理。</div>') +
    '</div>';

    var activeBans = isSuper && Array.isArray(P.active_bans) ? P.active_bans : [];
    if (activeBans.length) {
      blocks += '<div class="a-card"><h2>当前 24h 限制投稿名单 <span>' + activeBans.length + '</span></h2><div class="a-list">' +
        activeBans.map(function (b) {
          return '<div class="a-item"><div class="a-item-main">' +
            '<div class="a-item-head"><span class="a-chip is-hot">IP #' + esc(b.ip_hash) + '</span><span>操作人 ' + esc(b.banned_by) + ' · 到期 ' + fmtTime(b.expires_at) + '</span></div>' +
            '<div class="a-item-sub">' + esc(b.reason || '违规投稿') + '</div>' +
          '</div><div class="a-item-acts"><button type="button" class="a-btn a-btn-soft a-btn-sm" data-unban-ip="' + esc(b.ip_hash) + '">解封</button></div></div>';
        }).join('') +
      '</div></div>';
    }

    if (isSuper) {
      var hiddenUids = Array.isArray(P.hidden_uids) ? P.hidden_uids : [];
      blocks += '<div class="a-card"><h2>水友隐私隐藏名单（全站隐藏弹幕检索、个人页与欧非榜） <span>' + hiddenUids.length + '</span></h2>' +
        '<form id="hideUidForm" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">' +
          '<input class="a-inp" name="uid" required placeholder="输入虎牙数字 UID" aria-label="虎牙数字 UID">' +
          '<input class="a-inp" name="reason" placeholder="备注原因（默认：本人隐私隐藏申请）" aria-label="备注原因">' +
          '<button type="submit" class="a-btn a-btn-primary a-btn-sm">加入隐私隐藏</button>' +
        '</form>' +
        (hiddenUids.length
          ? '<div class="a-list">' + hiddenUids.map(function (h) {
              return '<div class="a-item"><div class="a-item-main">' +
                '<div class="a-item-head"><span class="a-chip is-hot">UID ' + esc(h.uid) + '</span>' + (h.nick ? '<b>' + esc(h.nick) + '</b>' : '') + '<span>操作人 ' + esc(h.added_by) + ' · ' + fmtTime(h.created_at) + '</span></div>' +
                '<div class="a-item-sub">' + esc(h.reason || '本人隐私隐藏申请') + '</div>' +
              '</div><div class="a-item-acts"><button type="button" class="a-btn a-btn-soft a-btn-sm" data-unhide-uid="' + esc(h.uid) + '">取消隐藏</button></div></div>';
            }).join('') + '</div>'
          : '<div class="a-empty">暂无隐私隐藏记录。收到水友不愿公开展示的申请时，在此填入其虎牙 UID 即可全站隐藏。</div>') +
      '</div>';
    }

    var bili = P.bili_sync || {};
    var biliHist = Array.isArray(bili.history) ? bili.history : [];
    var trigLabel = { auto: '定时 2h', boot: '重启补扫', manual: '手动触发' };
    blocks += '<div class="a-card"><h2>B站切片自动同步记录（每 2 小时持久调度）<span>' +
      (bili.last_sync_at ? ('上次：' + fmtTime(bili.last_sync_at)) : '尚未记录') +
      (isSuper ? ' · <button type="button" class="a-btn a-btn-soft a-btn-sm" data-bili-sync="" style="margin-left:6px">立即同步全员</button>' : '') +
      '</span></h2>' +
      (biliHist.length
        ? '<div class="a-list">' + biliHist.slice(0, 8).map(function (h) {
            return '<div class="a-item"><div class="a-item-main">' +
              '<div class="a-item-head"><span class="a-chip ' + (h.ok ? 'is-hot' : '') + '">' + esc(trigLabel[h.trigger] || h.trigger || '自动') + '</span>' +
              '<span class="a-chip">' + esc(h.target === 'all' ? '全员 8 位主播' : starNameOf(h.target)) + '</span>' +
              '<span>' + fmtTime(h.at) + '</span></div>' +
              '<div class="a-item-sub">' + (h.ok ? ('同步成功：新增 ' + (h.added || 0) + ' 条，更新 ' + (h.updated || 0) + ' 条') : ('同步异常：' + esc(h.error || '未知错误'))) + '</div>' +
            '</div></div>';
          }).join('') + '</div>'
        : '<div class="a-empty">服务重启满 10 秒后若距上次同步已超 2 小时将自动补扫并记录在此。</div>') +
    '</div>';

    var takedowns = Array.isArray(P.takedowns) ? P.takedowns : [];
    if (takedowns.length) {
      blocks += '<div class="a-card"><h2>已下架内容（可恢复上架或彻底删除） <span>' + takedowns.length + '</span></h2><div class="a-list">' +
        takedowns.map(function (it) { return renderModRow(it, 'takedown'); }).join('') +
      '</div></div>';
    }
    return blocks;
  }

  function renderContentItemsHtml(sd, pr) {
    var f = state.contentFilter || 'all';
    var q = String(state.contentQuery || '').trim().toLowerCase();
    var match = function (parts) {
      if (!q) return true;
      for (var i = 0; i < parts.length; i++) {
        if (parts[i] != null && String(parts[i]).toLowerCase().indexOf(q) !== -1) return true;
      }
      return false;
    };
    var totalAll = sd.clips.length + sd.gallery.length + sd.memes.length + sd.notes.length;
    if (!totalAll) {
      return '<div class="a-empty">这个主页目前还是空白的，用上方表单发布第一条内容吧！</div>';
    }
    var out = '';
    if (f === 'all' || f === 'clip') {
      out += sd.clips.filter(function (c) {
        return match([c.title, c.platform, c.author_nick, c.status]);
      }).map(function (c) {
        return '<div class="a-item"><div class="a-item-main"><div class="a-item-head"><span class="a-chip">切片 · ' + esc(c.platform) + '</span><span class="a-chip">' + esc(c.status) + '</span></div><div class="a-item-txt"><b>' + esc(c.title) + '</b></div></div>' +
          '<div class="a-item-acts">' +
            '<a class="a-btn a-btn-soft a-btn-sm" href="/star/' + encodeURIComponent(pr.slug) + '#/clips" target="_blank">去前台看<svg class="ni-ico ni-ico-ur" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.8 11.2L11.2 4.8"/><path d="M5.8 4.8h5.4v5.4"/></svg></a>' +
            '<button type="button" class="a-btn a-btn-soft a-btn-sm" data-mod="clip|' + c.id + '|' + (c.featured ? 'unfeature' : 'feature') + '">' + (c.featured ? '取消精选' : '设精选') + '</button>' +
            '<button type="button" class="a-btn a-btn-danger a-btn-sm" data-mod="clip|' + c.id + '|takedown">下架</button>' +
            '<button type="button" class="a-btn a-btn-soft a-btn-sm" data-mod="clip|' + c.id + '|delete">删除</button>' +
          '</div></div>';
      }).join('');
    }
    if (f === 'all' || f === 'gallery') {
      out += sd.gallery.filter(function (g) {
        return match([g.title, g.kind, g.author_nick, g.status]);
      }).map(function (g) {
        var gHash = g.kind === 'sticker' ? '#/clips' : '#/gallery';
        var thumbSrc = g.thumb_url || g.preview_url || g.image_url;
        return '<div class="a-item"><img class="a-thumb" src="' + esc(thumbSrc) + '" alt="" loading="lazy" decoding="async"><div class="a-item-main"><div class="a-item-head"><span class="a-chip">' + esc(g.kind) + '</span><span class="a-chip">' + esc(g.status) + '</span></div><div class="a-item-txt"><b>' + esc(g.title) + '</b> · @' + esc(g.author_nick) + '</div></div>' +
          '<div class="a-item-acts"><a class="a-btn a-btn-soft a-btn-sm" href="/star/' + encodeURIComponent(pr.slug) + gHash + '" target="_blank">去前台看<svg class="ni-ico ni-ico-ur" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.8 11.2L11.2 4.8"/><path d="M5.8 4.8h5.4v5.4"/></svg></a><button type="button" class="a-btn a-btn-danger a-btn-sm" data-mod="gallery|' + g.id + '|takedown">下架</button><button type="button" class="a-btn a-btn-soft a-btn-sm" data-mod="gallery|' + g.id + '|delete">删除</button></div></div>';
      }).join('');
    }
    if (f === 'all' || f === 'meme') {
      out += sd.memes.filter(function (m) {
        return match([m.term, m.meaning, m.category, m.status]);
      }).map(function (m) {
        return '<div class="a-item"><div class="a-item-main"><div class="a-item-head"><span class="a-chip">梗 · ' + esc(m.category) + '</span><span class="a-chip">' + esc(m.status) + '</span></div><div class="a-item-txt"><b>' + esc(m.term) + '</b>：' + esc(m.meaning) + '</div></div>' +
          '<div class="a-item-acts"><a class="a-btn a-btn-soft a-btn-sm" href="/star/' + encodeURIComponent(pr.slug) + '#/archive" target="_blank">去前台看<svg class="ni-ico ni-ico-ur" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.8 11.2L11.2 4.8"/><path d="M5.8 4.8h5.4v5.4"/></svg></a><button type="button" class="a-btn a-btn-danger a-btn-sm" data-mod="meme|' + m.id + '|takedown">下架</button><button type="button" class="a-btn a-btn-soft a-btn-sm" data-mod="meme|' + m.id + '|delete">删除</button></div></div>';
      }).join('');
    }
    if (f === 'all' || f === 'note') {
      out += sd.notes.filter(function (n) {
        return match([n.nick, n.content, n.status]);
      }).map(function (n) {
        return '<div class="a-item"><div class="a-item-main"><div class="a-item-head"><span class="a-chip">留言</span><span class="a-chip">' + esc(n.status) + '</span><span>@' + esc(n.nick) + '</span></div><div class="a-item-txt">' + (n.pinned ? '📌 ' : '') + esc(n.content) + '</div></div>' +
          '<div class="a-item-acts">' +
            '<a class="a-btn a-btn-soft a-btn-sm" href="/star/' + encodeURIComponent(pr.slug) + '#/wall" target="_blank">去前台看<svg class="ni-ico ni-ico-ur" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.8 11.2L11.2 4.8"/><path d="M5.8 4.8h5.4v5.4"/></svg></a>' +
            '<button type="button" class="a-btn a-btn-soft a-btn-sm" data-mod="wall|' + n.id + '|' + (n.pinned ? 'unpin' : 'pin') + '">' + (n.pinned ? '取消置顶' : '置顶') + '</button>' +
            '<button type="button" class="a-btn a-btn-danger a-btn-sm" data-mod="wall|' + n.id + '|takedown">下架</button>' +
            '<button type="button" class="a-btn a-btn-soft a-btn-sm" data-mod="wall|' + n.id + '|delete">删除</button>' +
          '</div></div>';
      }).join('');
    }
    if (!out) {
      return '<div class="a-empty">' + (q ? '没有找到匹配「' + esc(state.contentQuery) + '」的内容' : '当前分类下暂无内容') + '</div>';
    }
    return out;
  }

  function renderContentTab() {
    if (!state.stars.length) {
      return '<div class="a-card"><div class="a-empty">总站长尚未给你分配可管理的主播星球，请联系总站长勾选权限。</div></div>';
    }
    var pills = '<div class="a-star-pills">' + state.stars.map(function (s) {
      return '<button type="button" class="a-sp' + (s.slug === state.selectedStar ? ' is-on' : '') + '" data-sel-star="' + esc(s.slug) + '">' +
        '<img src="' + esc(s.avatar_proxy) + '" alt=""><span>' + esc(s.name.replace(/【牛牛】/g, '')) + '</span>' +
      '</button>';
    }).join('') + '</div>';

    var sd = state.starDetail;
    if (!sd || !sd.profile) return pills + '<div class="a-card"><div class="a-empty">正在加载该星球内容…</div></div>';
    var pr = sd.profile;

    var createFormHtml = '';
    if (state.createKind === 'clip') {
      createFormHtml =
        '<div class="a-field"><label>切片标题 *</label><input class="a-inp" name="title" required maxlength="80" placeholder="例如：1v4 残局神级翻盘"></div>' +
        '<div class="a-field"><label>外链地址 *（B站 / 抖音 / 虎牙）</label><input class="a-inp" name="url" type="url" required placeholder="https://www.bilibili.com/video/BV..."></div>' +
        '<div class="a-grid-2">' +
          '<div class="a-field"><label>时长（选填）</label><input class="a-inp" name="duration" maxlength="16" placeholder="01:45"></div>' +
          '<div class="a-field"><label>是否精选置顶</label><select class="a-inp" name="featured"><option value="0">普通</option><option value="1">精选必看</option></select></div>' +
        '</div>' +
        '<div class="a-field"><label>上传封面图（选填，≤ 8MB）</label><input class="a-inp" name="file" type="file" accept="image/png,image/jpeg,image/webp,image/gif"></div>';
    } else if (state.createKind === 'gallery') {
      createFormHtml =
        '<div class="a-grid-2">' +
          '<div class="a-field"><label>媒体类型 *</label><select class="a-inp" name="kind"><option value="wallpaper">图片 / 壁纸</option><option value="sticker">水友表情包</option><option value="fanart">粉丝二创</option></select></div>' +
          '<div class="a-field"><label>画幅比例</label><select class="a-inp" name="aspect"><option value="desktop">横屏 / 电脑壁纸</option><option value="mobile">竖屏 / 手机壁纸</option><option value="square">方形 / 表情包</option></select></div>' +
        '</div>' +
        '<div class="a-field"><label>作品标题 *</label><input class="a-inp" name="title" required maxlength="60"></div>' +
        '<div class="a-field"><label>上传图片 *（PNG / JPG / WebP / GIF，≤ 8MB）</label><input class="a-inp" name="file" type="file" required accept="image/png,image/jpeg,image/webp,image/gif"></div>' +
        '<div class="a-field"><label>署名 / 来源作者（选填）</label><input class="a-inp" name="author_nick" maxlength="24" placeholder="' + esc(state.admin.display_name) + '"></div>';
    } else {
      createFormHtml =
        '<div class="a-grid-2">' +
          '<div class="a-field"><label>梗名 / 黑话 *</label><input class="a-inp" name="term" required maxlength="40"></div>' +
          '<div class="a-field"><label>分类</label><input class="a-inp" name="category" maxlength="20" value="弹幕黑话"></div>' +
        '</div>' +
        '<div class="a-field"><label>详细解释 / 出处 *</label><textarea class="a-ta" name="meaning" required maxlength="260"></textarea></div>' +
        '<div class="a-field"><label>弹幕例句（选填）</label><input class="a-inp" name="example" maxlength="160"></div>';
    }

    var coverSectionHtml = pr.is_core ? '' : (
      '<form class="a-card" id="coverForm">' +
        '<h2>主播专属照片封面（覆盖首页卡片与独立站主图）<span class="a-chip ' + (pr.has_custom_cover ? 'is-hot' : '') + '">' + (pr.has_custom_cover ? '当前：已上传真人照片' : '当前：默认生成封面') + '</span></h2>' +
        '<div class="a-cover-grid">' +
          '<div class="a-cover-box">' +
            '<img id="coverPreviewImg" src="' + esc(pr.effective_cover_url || ('/stars/' + pr.slug + '/cover.jpg')) + '" alt="' + esc(pr.name) + '">' +
            '<div class="a-cover-chip"><img src="' + esc(pr.avatar_proxy || ('/api/room-avatar/' + pr.room_id)) + '" alt=""><span>' + esc(pr.name.replace(/【牛牛】/g, '')) + (pr.badge_name ? ' · ' + esc(pr.badge_name) : '') + '</span></div>' +
          '</div>' +
          '<div class="a-cover-meta">' +
            '<div class="a-cover-desc">上传主播自己的照片后，将<b>自动覆盖</b>首页「主播专区」右侧照片框以及该主播独立网站的主视觉图（默认以生成封面兜底；推荐竖图或 4:4.4 比例，支持 JPG / PNG / WebP，≤ 8MB）。</div>' +
            '<div class="a-field" style="margin:0"><label>选择新的主播照片</label><input class="a-inp" id="coverFileInput" name="cover_file" type="file" accept="image/png,image/jpeg,image/webp,image/gif"></div>' +
            '<div class="a-cover-acts">' +
              '<button type="submit" class="a-btn a-btn-primary" id="btnUploadCover">上传并覆盖封面</button>' +
              (pr.has_custom_cover ? '<button type="button" class="a-btn a-btn-soft" id="btnResetCover">恢复默认生成封面</button>' : '') +
            '</div>' +
          '</div>' +
        '</div>' +
      '</form>'
    );

    return pills +
      coverSectionHtml +
      '<div class="a-grid-2">' +
        '<form class="a-card" id="profileForm">' +
          '<h2>编辑主播基础信息 <a href="/star/' + encodeURIComponent(pr.slug) + '" target="_blank" style="font-size:12px;color:var(--accent)">预览分站<svg class="ni-ico ni-ico-ur" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.8 11.2L11.2 4.8"/><path d="M5.8 4.8h5.4v5.4"/></svg></a></h2>' +
          '<div class="a-field"><label>主播简介（展示在首页主播卡片、分站首屏与档案页）</label><textarea class="a-ta" name="bio" rows="5" maxlength="500">' + esc(pr.bio) + '</textarea></div>' +
          '<div class="a-field"><label>开播规律（展示在分站档案页通行证）</label><input class="a-inp" name="schedule_text" value="' + esc(pr.schedule_text) + '" maxlength="120"></div>' +
          '<div style="font-size:12px;color:var(--muted);margin:-4px 0 14px">提示：分站首页的公告与请假条请直接在下方「公告 &amp; 请假时间线」卡片里编辑。</div>' +
          '<button type="submit" class="a-btn a-btn-ink">保存信息修改</button>' +
        '</form>' +
        '<form class="a-card" id="createContentForm">' +
          '<h2>直接发布新内容（免审立刻上架）</h2>' +
          '<div style="display:flex;gap:6px;margin-bottom:14px;flex-wrap:wrap">' +
            '<button type="button" class="a-btn a-btn-sm ' + (state.createKind === 'clip' ? 'a-btn-primary' : 'a-btn-soft') + '" data-ckind="clip">名场面切片</button>' +
            '<button type="button" class="a-btn a-btn-sm ' + (state.createKind === 'gallery' ? 'a-btn-primary' : 'a-btn-soft') + '" data-ckind="gallery">壁纸 / 表情包 / 二创</button>' +
            '<button type="button" class="a-btn a-btn-sm ' + (state.createKind === 'meme' ? 'a-btn-primary' : 'a-btn-soft') + '" data-ckind="meme">直播间新梗</button>' +
          '</div>' +
          createFormHtml +
          '<button type="submit" class="a-btn a-btn-primary">立即发布上架</button>' +
        '</form>' +
      '</div>' +

      '<div class="a-card"><div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px"><h2 style="margin:0">已收录内容管理</h2>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
          '<button type="button" class="a-btn a-btn-soft a-btn-sm" data-bili-sync="' + esc(pr.slug) + '">同步 TA 的 B站切片</button>' +
          (state.admin && state.admin.role === 'super_admin' ? '<button type="button" class="a-btn a-btn-primary a-btn-sm" data-bili-sync="">同步全站 8 人 B站切片</button>' : '') +
        '</div></div>' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px">' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap" role="group" aria-label="内容分类筛选">' +
            [
              ['all', '全部', sd.clips.length + sd.gallery.length + sd.memes.length + sd.notes.length],
              ['clip', '切片', sd.clips.length],
              ['gallery', '图片', sd.gallery.length],
              ['meme', '梗', sd.memes.length],
              ['note', '留言', sd.notes.length],
            ].map(function (it) {
              var on = (state.contentFilter || 'all') === it[0];
              return '<button type="button" class="a-btn a-btn-sm ' + (on ? 'a-btn-primary' : 'a-btn-soft') + '" data-cfilter="' + it[0] + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + it[1] + ' ' + it[2] + '</button>';
            }).join('') +
          '</div>' +
          '<input type="search" class="a-inp" id="contentFilterSearch" value="' + esc(state.contentQuery || '') + '" placeholder="搜索标题 / 梗名 / 昵称 / 正文…" aria-label="搜索已收录内容" style="max-width:240px;flex:1 1 180px">' +
        '</div>' +
        '<div class="a-list" id="contentItemsList">' +
          renderContentItemsHtml(sd, pr) +
        '</div>' +
      '</div>' +

      (pr.is_core ? '' : (
        '<form class="a-card" id="noticesForm">' +
          '<h2>公告 & 请假时间线 <button type="button" class="a-btn a-btn-soft a-btn-sm" id="btnAddNotice">+ 加一条</button></h2>' +
          '<div class="a-mod-rows" id="noticesRows">' +
            (pr.notices || []).map(function (n) {
              return '<div class="a-notice-edit-row">' +
                '<input class="a-inp" data-nf="date" value="' + esc(n.date) + '" placeholder="12.19">' +
                '<select class="a-inp" data-nf="kind"><option value="公告"' + (n.kind === '公告' ? ' selected' : '') + '>公告</option><option value="活动"' + (n.kind === '活动' ? ' selected' : '') + '>活动</option><option value="请假"' + (n.kind === '请假' ? ' selected' : '') + '>请假</option></select>' +
                '<input class="a-inp" data-nf="text" value="' + esc(n.text) + '" placeholder="公告或请假说明">' +
                '<input class="a-inp" data-nf="link" value="' + esc(n.link || '') + '" placeholder="#/wall">' +
                '<button type="button" class="a-btn a-btn-danger a-btn-sm" data-del-row>删</button>' +
              '</div>';
            }).join('') +
          '</div>' +
          '<button type="submit" class="a-btn a-btn-ink">保存公告时间线</button>' +
        '</form>' +
        '<form class="a-card" id="archiveModForm">' +
          '<h2>档案室：3 张人设标签卡 & 高光里程碑 <button type="button" class="a-btn a-btn-soft a-btn-sm" id="btnAddMile">+ 加里程碑</button></h2>' +
          '<div style="font-size:12px;font-weight:700;color:var(--muted);margin-bottom:8px">人设标签卡（最多 3 张）</div>' +
          '<div class="a-mod-rows" id="personaRows">' +
            (pr.persona || []).slice(0, 3).map(function (p) {
              return '<div class="a-persona-edit-row">' +
                '<input class="a-inp" data-pf="title" value="' + esc(p.title) + '" placeholder="人设标题">' +
                '<input class="a-inp" data-pf="desc" value="' + esc(p.desc) + '" placeholder="人设描述">' +
                '<input class="a-inp" data-pf="quote" value="' + esc(p.quote || '') + '" placeholder="经典口头禅">' +
              '</div>';
            }).join('') +
          '</div>' +
          '<div style="font-size:12px;font-weight:700;color:var(--muted);margin:14px 0 8px">高光里程碑时间轴</div>' +
          '<div class="a-mod-rows" id="mileRows">' +
            (pr.milestones || []).map(function (m) {
              return '<div class="a-mile-edit-row">' +
                '<input class="a-inp" data-mf="year" value="' + esc(m.year) + '" placeholder="阶段或年份">' +
                '<input class="a-inp" data-mf="date" value="' + esc(m.date) + '" placeholder="阶段标签">' +
                '<input class="a-inp" data-mf="title" value="' + esc(m.title) + '" placeholder="大事件标题">' +
                '<input class="a-inp" data-mf="desc" value="' + esc(m.desc) + '" placeholder="大事件描述">' +
                '<button type="button" class="a-btn a-btn-danger a-btn-sm" data-del-row>删</button>' +
              '</div>';
            }).join('') +
          '</div>' +
          '<button type="submit" class="a-btn a-btn-ink">保存档案人设与里程碑</button>' +
        '</form>'
      ));
  }

  function renderUsersTab() {
    var starChecks = '<label class="a-chk"><input type="checkbox" name="stars" value="*"> 全部 8 座主播站</label>' +
      state.stars.map(function (s) {
        return '<label class="a-chk"><input type="checkbox" name="stars" value="' + esc(s.slug) + '"> ' + esc(s.name.replace(/【牛牛】/g, '')) + '</label>';
      }).join('');

    return '<div class="a-grid-2">' +
      '<form class="a-card" id="newAdminForm">' +
        '<h2>给水友 / 运营新建管理员账号</h2>' +
        '<div class="a-grid-2">' +
          '<div class="a-field"><label>登录用户名 *（英文/数字）</label><input class="a-inp" name="username" required minlength="3" maxlength="32" placeholder="如 fanadmin1"></div>' +
          '<div class="a-field"><label>显示称呼</label><input class="a-inp" name="display_name" maxlength="32" placeholder="如 水友小王"></div>' +
        '</div>' +
        '<div class="a-grid-2">' +
          '<div class="a-field"><label>初始密码 *（至少 6 位）</label><input class="a-inp" name="password" required minlength="6" placeholder="设置初始密码"></div>' +
          '<div class="a-field"><label>角色</label><select class="a-inp" name="role"><option value="editor">分站管理员（按勾选范围）</option><option value="super_admin">总站长（全部权限）</option></select></div>' +
        '</div>' +
        '<div class="a-field"><label>负责的主播星球（分站管理员生效）</label><div class="a-check-grid">' + starChecks + '</div></div>' +
        '<button type="submit" class="a-btn a-btn-primary">创建账号</button>' +
      '</form>' +
      '<div class="a-card"><h2>已有管理员账号（' + state.users.length + '）</h2><div class="a-list">' +
        state.users.map(function (u) {
          var scope = u.role === 'super_admin' ? '全站最高权限' : (u.allowed_stars.includes('*') ? '全部 8 座主播站' : (u.allowed_stars.map(starNameOf).join('、') || '未分配'));
          return '<div class="a-item"><div class="a-item-main">' +
            '<div class="a-item-head"><b>' + esc(u.display_name) + '</b> <span class="a-chip">' + esc(u.username) + '</span><span class="a-chip is-hot">' + (u.role === 'super_admin' ? '总站长' : '分站编辑') + '</span>' + (u.disabled ? '<span class="a-chip" style="color:var(--danger)">已停用</span>' : '') + '</div>' +
            '<div class="a-item-sub">分管范围：' + esc(scope) + ' · 最近登录：' + fmtTime(u.last_login_at) + '</div>' +
          '</div>' +
          (u.id !== state.admin.id ? '<div class="a-item-acts">' +
            '<button type="button" class="a-btn a-btn-soft a-btn-sm" data-toggle-user="' + u.id + '|' + (u.disabled ? '0' : '1') + '">' + (u.disabled ? '启用' : '停用') + '</button>' +
            '<button type="button" class="a-btn a-btn-soft a-btn-sm" data-reset-pw="' + u.id + '">改密</button>' +
          '</div>' : '') +
          '</div>';
        }).join('') +
      '</div></div>' +
    '</div>' +
    '<div class="a-card"><h2>最近协作操作日志</h2><div class="a-list">' +
      (state.logs.length ? state.logs.slice(0, 20).map(function (l) {
        return '<div class="a-item" style="padding:9px 12px"><div class="a-item-main"><span style="font-weight:700">' + esc(l.admin_name) + '</span> · <span class="a-chip">' + esc(l.action) + '</span> ' + esc(l.detail) + '</div><div class="a-item-sub">' + fmtTime(l.created_at) + '</div></div>';
      }).join('') : '<div class="a-empty">暂无操作记录</div>') +
    '</div></div>';
  }

  function renderPrivacyTab() {
    var policy = state.privacyPolicy === 'bound_members' ? 'bound_members' : 'admin_only';
    var st = state.privacyStats || {};
    var pg = state.membersPagination || { page: 1, limit: 30, total: 0, total_pages: 1 };
    var lbLabel = { anonymous: '匿名隐藏', masked: '脱敏昵称', public: '公开昵称' };
    var policyLabel = policy === 'bound_members' ? '方案 B：仅已绑虎牙水友可见流水' : '方案 C：严格无流水（默认）';

    var rowsHtml = state.members.length
      ? state.members.map(function (m) {
          var boundText = m.huya_uid
            ? ('<b>' + esc(m.huya_nick || '虎牙水友') + '</b><div style="font-size:12px;color:var(--muted)">UID ' + esc(m.huya_uid) + '</div>')
            : '<span style="color:var(--muted)">未绑定</span>';
          var privHtml =
            '<span class="a-chip">' + esc(lbLabel[m.leaderboard_visibility] || '匿名隐藏') + '</span> ' +
            '<span class="a-chip' + (m.profile_public ? ' is-hot' : '') + '">' + (m.profile_public ? '档案公开' : '档案私密') + '</span>';
          var statusHtml = m.disabled
            ? '<span class="a-chip" style="color:var(--danger)">已停用</span>'
            : '<span class="a-chip is-hot">正常</span>';
          var actsHtml =
            '<button type="button" class="a-btn ' + (m.disabled ? 'a-btn-ok' : 'a-btn-danger') + ' a-btn-sm" data-member-toggle="' + m.id + '|' + (m.disabled ? '0' : '1') + '">' + (m.disabled ? '恢复启用' : '停用') + '</button>' +
            (m.huya_uid ? ' <button type="button" class="a-btn a-btn-soft a-btn-sm" data-member-unbind="' + m.id + '|' + esc(m.huya_uid) + '">强制解绑虎牙</button>' : '');
          return '<tr style="border-bottom:1px solid var(--line, #e5e7eb)">' +
            '<td style="padding:10px 8px;white-space:nowrap">#' + esc(m.id) + '</td>' +
            '<td style="padding:10px 8px"><b>' + esc(m.display_name || m.username) + '</b><div style="font-size:12px;color:var(--muted)">@' + esc(m.username) + '</div></td>' +
            '<td style="padding:10px 8px">' + boundText + '</td>' +
            '<td style="padding:10px 8px;white-space:nowrap">' + privHtml + '</td>' +
            '<td style="padding:10px 8px;white-space:nowrap">' + statusHtml + '</td>' +
            '<td style="padding:10px 8px;font-size:12px;color:var(--muted);white-space:nowrap">注册：' + fmtTime(m.created_at) + '<br>登录：' + fmtTime(m.last_login_at) + '</td>' +
            '<td style="padding:10px 8px;white-space:nowrap">' + actsHtml + '</td>' +
          '</tr>';
        }).join('')
      : '<tr><td colspan="7" style="padding:20px;text-align:center;color:var(--muted)">暂无符合条件的水友账号</td></tr>';

    return '' +
      '<div class="a-card">' +
        '<h2>全站流水隐私策略开关 <span>当前：' + esc(policyLabel) + '</span></h2>' +
        '<div style="margin-bottom:12px;padding:10px 12px;border-radius:10px;background:#FFF7ED;color:#9A3412;font-size:13px;line-height:1.5">' +
          '切换为方案 B 仅向已绑定虎牙的水友开放主播流水字段，不会放宽个人档案、搜索与榜单的默认 Opt-In 隐私限制。' +
        '</div>' +
        '<form id="privacyPolicyForm" style="display:flex;flex-direction:column;gap:10px">' +
          '<label class="a-chk" style="display:flex;align-items:center;gap:8px;cursor:pointer;padding:10px 12px;border:1px solid ' + (policy === 'admin_only' ? 'var(--accent, #f97316)' : 'var(--line, #e5e7eb)') + ';border-radius:10px">' +
            '<input type="radio" name="policy" value="admin_only"' + (policy === 'admin_only' ? ' checked' : '') + '>' +
            '<span><b>方案 C · 严格无流水（默认）</b> — 仅管理员可见主播流水字段，水友及访客均不可见。</span>' +
          '</label>' +
          '<label class="a-chk" style="display:flex;align-items:center;gap:8px;cursor:pointer;padding:10px 12px;border:1px solid ' + (policy === 'bound_members' ? 'var(--accent, #f97316)' : 'var(--line, #e5e7eb)') + ';border-radius:10px">' +
            '<input type="radio" name="policy" value="bound_members"' + (policy === 'bound_members' ? ' checked' : '') + '>' +
            '<span><b>方案 B · 仅已绑虎牙水友可见流水</b> — 已绑定虎牙账号且未停用的水友可见主播流水字段。</span>' +
          '</label>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:4px">' +
            '<button type="submit" class="a-btn a-btn-primary a-btn-sm">保存并应用隐私策略</button>' +
          '</div>' +
        '</form>' +
      '</div>' +
      '<div class="a-card">' +
        '<h2>水友账号巡检与管理 <span>共 ' + esc(pg.total || 0) + ' 个匹配账号</span></h2>' +
        '<div class="a-member-stats">' +
          '<div><div>注册水友总数</div><strong>' + esc(st.total_members || 0) + '</strong></div>' +
          '<div><div>已绑虎牙人数</div><strong>' + esc(st.bound_members || 0) + '</strong></div>' +
          '<div><div>主动公开档案数</div><strong>' + esc(st.public_profiles || 0) + '</strong></div>' +
          '<div><div>已停用账号数</div><strong>' + esc(st.disabled_members || 0) + '</strong></div>' +
        '</div>' +
        '<form id="memberSearchForm" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;align-items:center">' +
          '<input class="a-inp" name="q" value="' + esc(state.membersQuery) + '" placeholder="搜索用户名 / 昵称 / 虎牙 UID / 虎牙昵称" aria-label="搜索用户名、昵称、虎牙 UID 或虎牙昵称">' +
          '<select class="a-inp" name="bound" aria-label="绑定状态">' +
            '<option value="all"' + (state.membersBound === 'all' ? ' selected' : '') + '>全部绑定状态</option>' +
            '<option value="yes"' + (state.membersBound === 'yes' ? ' selected' : '') + '>已绑虎牙</option>' +
            '<option value="no"' + (state.membersBound === 'no' ? ' selected' : '') + '>未绑虎牙</option>' +
          '</select>' +
          '<button type="submit" class="a-btn a-btn-primary a-btn-sm">筛选</button>' +
          ((state.membersQuery || state.membersBound !== 'all') ? '<button type="button" class="a-btn a-btn-soft a-btn-sm" id="btnMemberSearchReset">重置</button>' : '') +
        '</form>' +
        '<div class="a-table-wrap" tabindex="0" role="region" aria-label="水友账户列表">' +
          '<table style="width:100%;border-collapse:collapse;font-size:13px;text-align:left">' +
            '<thead><tr style="border-bottom:2px solid var(--line, #e5e7eb);color:var(--muted)">' +
              '<th style="padding:8px">ID</th>' +
              '<th style="padding:8px">用户名 / 昵称</th>' +
              '<th style="padding:8px">绑定虎牙</th>' +
              '<th style="padding:8px">隐私状态</th>' +
              '<th style="padding:8px">状态</th>' +
              '<th style="padding:8px">注册 / 最近登录</th>' +
              '<th style="padding:8px">操作</th>' +
            '</tr></thead>' +
            '<tbody>' + rowsHtml + '</tbody>' +
          '</table>' +
        '</div>' +
        '<div class="a-pagination">' +
          '<span>第 ' + esc(pg.page || 1) + ' / ' + esc(pg.total_pages || 1) + ' 页（共 ' + esc(pg.total || 0) + ' 条）</span>' +
          '<div style="display:flex;gap:6px">' +
            '<button type="button" class="a-btn a-btn-soft a-btn-sm" data-member-page="' + Math.max(1, (pg.page || 1) - 1) + '"' + ((pg.page || 1) <= 1 ? ' disabled' : '') + '>上一页</button>' +
            '<button type="button" class="a-btn a-btn-soft a-btn-sm" data-member-page="' + Math.min(pg.total_pages || 1, (pg.page || 1) + 1) + '"' + ((pg.page || 1) >= (pg.total_pages || 1) ? ' disabled' : '') + '>下一页</button>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  function renderContributorsTab() {
    var ed = state.editingContributor;
    var isEdit = Boolean(ed && ed.id);
    var curAvatar = isEdit && !state.contribClearAvatar ? (ed.avatar_url || '') : '';
    var items = Array.isArray(state.contributors) ? state.contributors : [];
    var live = Array.isArray(state.liveContributors) ? state.liveContributors : [];

    var formHtml =
      '<div class="a-card">' +
        '<h2>' + (isEdit ? ('编辑贡献者：' + esc(ed.name)) : '新增 / 覆盖贡献者') + ' <span>支持非 PR 贡献者与 B站主页跳转</span></h2>' +
        '<div style="margin-bottom:14px;padding:10px 12px;border-radius:10px;background:#FFF7ED;color:#9A3412;font-size:12.5px;line-height:1.6">' +
          '没提 PR 的水友直接填写「显示名称 + 角色 + 主页链接（如 B站空间）」即可上榜；如果想给已同步的 GitHub 贡献者改成跳转 B站主页、换头像或调整排序，填上对应的 <b>GitHub 用户名</b>（或在下方当前榜单点「带入编辑」）就会自动合并覆盖。' +
        '</div>' +
        '<form id="contributorForm">' +
          '<div class="a-grid-2">' +
            '<div class="a-field"><label>显示名称 *</label><input class="a-inp" name="name" required maxlength="32" value="' + esc(ed ? ed.name : '') + '" placeholder="例如：某位切片大佬"></div>' +
            '<div class="a-field"><label>角色标签</label><input class="a-inp" name="role" maxlength="40" value="' + esc(ed ? (ed.role || '') : '') + '" placeholder="例如：B站切片 / 素材提供 / 视觉设计 / 社区运营"></div>' +
          '</div>' +
          '<div class="a-grid-2">' +
            '<div class="a-field"><label>跳转主页链接（选填）</label><input class="a-inp" name="link_url" maxlength="500" value="' + esc(ed ? (ed.link_url || '') : '') + '" placeholder="https://space.bilibili.com/你的UID"></div>' +
            '<div class="a-field"><label>链接按钮文案（留空自动识别）</label><input class="a-inp" name="link_label" maxlength="20" value="' + esc(ed ? (ed.link_label || '') : '') + '" placeholder="B站主页 / 虎牙直播间 / 抖音主页 / GitHub"></div>' +
          '</div>' +
          '<div class="a-grid-2">' +
            '<div class="a-field"><label>第二个主页链接（选填）</label><input class="a-inp" name="link_url_2" maxlength="500" value="' + esc(ed ? (ed.link_url_2 || '') : '') + '" placeholder="https://www.douyin.com/user/..."></div>' +
            '<div class="a-field"><label>第二个按钮文案（留空自动识别）</label><input class="a-inp" name="link_label_2" maxlength="20" value="' + esc(ed ? (ed.link_label_2 || '') : '') + '" placeholder="抖音主页 / B站主页 / 虎牙直播间"></div>' +
          '</div>' +
          '<div class="a-grid-2">' +
            '<div class="a-field"><label>GitHub 用户名（选填，用于合并提交数）</label><input class="a-inp" name="github" maxlength="39" value="' + esc(ed ? (ed.github || '') : '') + '" placeholder="非代码贡献者可留空"></div>' +
            '<div class="a-field"><label>排序权重（同组内越小越靠前；GitHub 贡献者始终排在非代码贡献者前）</label><input class="a-inp" type="number" name="sort_order" min="-999" max="9999" value="' + esc(ed && ed.sort_order != null ? ed.sort_order : 100) + '"></div>' +
          '</div>' +
          '<div class="a-field"><label>一句话贡献说明（选填）</label><input class="a-inp" name="note" maxlength="200" value="' + esc(ed ? (ed.note || '') : '') + '" placeholder="例如：长期整理邦邦直播间切片与高清素材"></div>' +
          '<div class="a-grid-2" style="align-items:end">' +
            '<div class="a-field"><label>自定义头像（选填，PNG/JPG/WebP/GIF ≤ 8MB）</label><input class="a-inp" type="file" name="avatar_file" accept="image/png,image/jpeg,image/webp,image/gif">' +
              (curAvatar ? '<div class="a-contrib-av-preview"><img src="' + esc(curAvatar) + '" alt=""><span>当前自定义头像</span><button type="button" class="a-btn a-btn-soft a-btn-sm" id="btnClearContribAv">清除</button></div>' : (state.contribClearAvatar ? '<div class="a-item-sub">保存后将清除自定义头像（回退到 GitHub 头像或默认 Logo）</div>' : '')) +
            '</div>' +
            '<div class="a-field"><label class="a-chk" style="cursor:pointer;height:40px"><input type="checkbox" name="hidden"' + (ed && ed.hidden ? ' checked' : '') + '><span>在前台贡献榜中隐藏此人</span></label></div>' +
          '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">' +
            '<button type="submit" class="a-btn a-btn-primary">' + (isEdit ? '保存修改' : '添加到贡献榜') + '</button>' +
            (ed ? '<button type="button" class="a-btn a-btn-soft" id="btnCancelContribEdit">取消编辑</button>' : '') +
          '</div>' +
        '</form>' +
      '</div>';

    var manualHtml =
      '<div class="a-card"><h2>后台已录入 / 覆盖名单 <span>' + items.length + ' 条</span></h2>' +
        (items.length
          ? '<div class="a-list">' + items.map(function (c) {
              var av = c.avatar_url || (c.github ? ('/api/gh-avatar/' + encodeURIComponent(c.github)) : '/assets/logo.png');
              var linkTag = (c.link_url
                ? '<a class="a-chip is-hot" href="' + esc(c.link_url) + '" target="_blank" rel="noopener noreferrer">' + esc(c.detected_label || '个人主页') + ' ↗</a>'
                : '') + (c.link_url_2
                ? '<a class="a-chip is-hot" href="' + esc(c.link_url_2) + '" target="_blank" rel="noopener noreferrer">' + esc(c.detected_label_2 || '主页') + ' ↗</a>'
                : '');
              return '<div class="a-item">' +
                '<img class="a-contrib-av" src="' + esc(av) + '" alt="" loading="lazy">' +
                '<div class="a-item-main">' +
                  '<div class="a-item-head">' +
                    '<b>' + esc(c.name) + '</b>' +
                    '<span class="a-chip">' + esc(c.role || '社区共建者') + '</span>' +
                    '<span class="a-chip">权重 ' + esc(c.sort_order) + '</span>' +
                    (c.github ? '<span class="a-chip">GH @' + esc(c.github) + '</span>' : '') +
                    linkTag +
                    (c.hidden ? '<span class="a-chip" style="color:var(--danger)">已隐藏</span>' : '') +
                  '</div>' +
                  (c.note ? '<div class="a-item-sub" style="color:var(--text-2)">' + esc(c.note) + '</div>' : '') +
                  (c.link_url ? '<div class="a-item-sub">' + esc(c.link_url) + '</div>' : '') +
                '</div>' +
                '<div class="a-item-acts">' +
                  '<button type="button" class="a-btn a-btn-soft a-btn-sm" data-contrib-edit="' + c.id + '">编辑</button>' +
                  '<button type="button" class="a-btn ' + (c.hidden ? 'a-btn-ok' : 'a-btn-soft') + ' a-btn-sm" data-contrib-toggle="' + c.id + '|' + (c.hidden ? '0' : '1') + '">' + (c.hidden ? '显示' : '隐藏') + '</button>' +
                  '<button type="button" class="a-btn a-btn-danger a-btn-sm" data-contrib-del="' + c.id + '">删除</button>' +
                '</div>' +
              '</div>';
            }).join('') + '</div>'
          : '<div class="a-empty">还没有后台手动录入的贡献者，在上方表单添加即可立刻在首页生效。</div>') +
      '</div>';

    var liveHtml =
      '<div class="a-card"><h2>前台实时贡献榜预览 <span>' + live.length + ' 人</span></h2>' +
        (live.length
          ? '<div class="a-list">' + live.map(function (c, idx) {
              var linkTag = c.html_url
                ? '<a class="a-chip is-hot" href="' + esc(c.html_url) + '" target="_blank" rel="noopener noreferrer">' + esc(c.link_label || '主页') + ' ↗</a>'
                : '<span class="a-chip">无外链</span>';
              return '<div class="a-item">' +
                '<img class="a-contrib-av" src="' + esc(c.avatar_proxy || '/assets/logo.png') + '" alt="" loading="lazy">' +
                '<div class="a-item-main">' +
                  '<div class="a-item-head">' +
                    '<span class="a-chip">#' + String(idx + 1).padStart(2, '0') + '</span>' +
                    '<b>' + esc(c.name) + '</b>' +
                    '<span class="a-chip">' + esc(c.role || '社区共建者') + '</span>' +
                    (c.contributions > 0 ? '<span class="a-chip">' + esc(c.contributions) + ' 提交</span>' : '') +
                    linkTag +
                  '</div>' +
                  (c.note ? '<div class="a-item-sub">' + esc(c.note) + '</div>' : '') +
                '</div>' +
                '<div class="a-item-acts">' +
                  '<button type="button" class="a-btn a-btn-soft a-btn-sm" data-contrib-prefill="' + idx + '">带入编辑</button>' +
                '</div>' +
              '</div>';
            }).join('') + '</div>'
          : '<div class="a-empty">暂无前台预览数据</div>') +
      '</div>';

    return formHtml + manualHtml + liveHtml;
  }

  function renderApp() {
    var isSuper = state.admin.role === 'super_admin';
    root.innerHTML =
      '<header class="a-top"><div class="a-wrap a-top-in">' +
        '<div class="a-brand"><img src="/assets/logo.png" alt="牛牛宇宙" width="30" height="30"><span>牛牛宇宙 · 水友协作后台</span><span class="a-role-tag">' + (isSuper ? '总站长' : '水友管理员') + ' · ' + esc(state.admin.display_name) + '</span></div>' +
        '<div class="a-top-right">' +
          '<a class="a-btn a-btn-soft a-btn-sm" href="/">宇宙首页</a>' +
          '<a class="a-btn a-btn-soft a-btn-sm" href="/data">数据中心</a>' +
          '<a class="a-btn a-btn-soft a-btn-sm" href="/coin-admin.html">牛币运营中心 ↗</a>' +
          '<button type="button" class="a-btn a-btn-soft a-btn-sm" id="btnOpenPw">改密码</button>' +
          '<button type="button" class="a-btn a-btn-soft a-btn-sm" id="btnLogout">退出</button>' +
        '</div>' +
      '</div></header>' +
      '<main class="a-wrap">' +
        '<div class="a-kpi-row">' +
          '<div class="a-kpi' + (state.pending.total ? ' is-hot' : '') + '"><div><small>投稿策略 · 自动上架</small></div><strong>' + (state.pending.total ? ('待处理 ' + state.pending.total) : '先发后审') + '</strong></div>' +
          '<div class="a-kpi"><div><small>已下架内容</small></div><strong>' + String(state.pending.takedown_total || 0).padStart(2, '0') + '</strong></div>' +
          '<div class="a-kpi"><div><small>已上架总内容</small></div><strong>' + String(state.pending.approved_total || 0).padStart(2, '0') + '</strong></div>' +
        '</div>' +
        '<div class="a-tabs" role="group" aria-label="协作管理栏目">' +
          '<button type="button" class="a-tab' + (state.tab === 'pending' ? ' is-on' : '') + '" data-tab="pending">投稿巡检与下架' + (state.pending.total ? '<span class="a-badge">' + state.pending.total + '</span>' : '') + '</button>' +
          '<button type="button" class="a-tab' + (state.tab === 'content' ? ' is-on' : '') + '" data-tab="content">主播内容管理</button>' +
          (isSuper ? '<button type="button" class="a-tab' + (state.tab === 'contributors' ? ' is-on' : '') + '" data-tab="contributors">贡献榜管理</button>' : '') +
          (isSuper ? '<button type="button" class="a-tab' + (state.tab === 'privacy' ? ' is-on' : '') + '" data-tab="privacy">隐私与水友</button>' : '') +
          (isSuper ? '<button type="button" class="a-tab' + (state.tab === 'users' ? ' is-on' : '') + '" data-tab="users">水友管理员账号</button>' : '') +
        '</div>' +
        (state.tab === 'pending'
          ? renderPendingTab()
          : (state.tab === 'content'
              ? renderContentTab()
              : (state.tab === 'contributors' && isSuper
                  ? renderContributorsTab()
                  : (state.tab === 'privacy' && isSuper
                      ? renderPrivacyTab()
                      : (state.tab === 'users' && isSuper ? renderUsersTab() : renderPendingTab()))))) +
      '</main>';

    bindEvents();
  }

  async function loadStarDetail(slug) {
    state.selectedStar = slug;
    state.starDetail = null;
    renderApp();
    try {
      state.starDetail = await api('/api/admin/star/' + encodeURIComponent(slug));
      renderApp();
    } catch (err) { toast(err.message); }
  }

  async function refreshAll() {
    try {
      state.pending = await api('/api/admin/pending');
      if (state.tab === 'content' && state.selectedStar) {
        state.starDetail = await api('/api/admin/star/' + encodeURIComponent(state.selectedStar));
      }
      if (state.tab === 'contributors' && state.admin.role === 'super_admin') {
        var ctPair = await Promise.all([
          api('/api/admin/contributors'),
          api('/api/cosmos/home'),
        ]);
        state.contributors = (ctPair[0] && ctPair[0].items) || [];
        state.liveContributors = (ctPair[1] && ctPair[1].contributors) || [];
      }
      if (state.tab === 'privacy' && state.admin.role === 'super_admin') {
        var qs = 'q=' + encodeURIComponent(state.membersQuery || '') +
          '&bound=' + encodeURIComponent(state.membersBound || 'all') +
          '&page=' + encodeURIComponent(String(state.membersPage || 1));
        var prPair = await Promise.all([
          api('/api/admin/privacy/policy'),
          api('/api/admin/members?' + qs),
        ]);
        state.privacyPolicy = (prPair[0] && prPair[0].policy) || 'admin_only';
        state.privacyStats = (prPair[1] && prPair[1].stats) || (prPair[0] && prPair[0].stats) || state.privacyStats;
        state.members = (prPair[1] && prPair[1].items) || [];
        state.membersPagination = (prPair[1] && prPair[1].pagination) || { page: 1, limit: 30, total: 0, total_pages: 1 };
      }
      if (state.tab === 'users' && state.admin.role === 'super_admin') {
        var uRes = await api('/api/admin/users');
        state.users = uRes.users || [];
        var lRes = await api('/api/admin/logs');
        state.logs = lRes.logs || [];
      }
      renderApp();
    } catch (err) { toast(err.message); }
  }

  function bindEvents() {
    root.querySelectorAll('[data-tab]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', String(btn.dataset.tab === state.tab));
    });
    var bPw = document.getElementById('btnOpenPw');
    if (bPw && pwDialog) bPw.onclick = function () { pwDialog.showModal(); };
    var bOut = document.getElementById('btnLogout');
    if (bOut) bOut.onclick = async function () {
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      state.admin = null;
      renderLogin('');
    };

    var huf = document.getElementById('hideUidForm');
    if (huf && state.admin && state.admin.role === 'super_admin') {
      huf.onsubmit = async function (e) {
        e.preventDefault();
        var fd = new FormData(huf);
        try {
          var res = await api('/api/admin/privacy/hidden-uids', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ uid: fd.get('uid'), reason: fd.get('reason') }),
          });
          toast('已隐藏 UID ' + res.uid + (res.nick ? ('（' + res.nick + '）') : '') + '，全站立刻生效！');
          await refreshAll();
        } catch (err) { toast(err.message); }
      };
    }

    var covForm = document.getElementById('coverForm');
    if (covForm) {
      var covInp = document.getElementById('coverFileInput');
      var covImg = document.getElementById('coverPreviewImg');
      if (covInp && covImg) {
        covInp.onchange = function () {
          if (covInp.files && covInp.files[0]) {
            var url = URL.createObjectURL(covInp.files[0]);
            covImg.src = url;
          }
        };
      }
      covForm.onsubmit = async function (e) {
        e.preventDefault();
        if (!covInp || !covInp.files || !covInp.files[0]) {
          toast('请先选择一张主播照片');
          return;
        }
        var f = covInp.files[0];
        if (f.size > 8 * 1024 * 1024) {
          toast('图片超过 8MB 上限');
          return;
        }
        var btn = document.getElementById('btnUploadCover');
        if (btn) { btn.disabled = true; btn.textContent = '上传覆盖中…'; }
        try {
          var b64 = await readFileAsDataUrl(f, { maxDim: 1600, quality: 0.82 });
          await api('/api/admin/star/' + encodeURIComponent(state.selectedStar) + '/cover', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ cover_data: b64 }),
          });
          toast('主播照片已上传，首页与独立站封面已实时覆盖！');
          await refreshAll();
        } catch (err) {
          toast(err.message);
        } finally {
          if (btn) { btn.disabled = false; btn.textContent = '上传并覆盖封面'; }
        }
      };
      var btnReset = document.getElementById('btnResetCover');
      if (btnReset) {
        btnReset.onclick = async function () {
          if (!confirm('确定恢复为默认生成封面吗？')) return;
          try {
            await api('/api/admin/star/' + encodeURIComponent(state.selectedStar) + '/cover', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ reset: true }),
            });
            toast('已恢复为默认封面');
            await refreshAll();
          } catch (err) { toast(err.message); }
        };
      }
    }

    var pf = document.getElementById('profileForm');
    if (pf) {
      pf.onsubmit = async function (e) {
        e.preventDefault();
        var fd = new FormData(pf);
        try {
          await api('/api/admin/star/' + encodeURIComponent(state.selectedStar) + '/profile', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              bio: fd.get('bio'),
              schedule_text: fd.get('schedule_text'),
            }),
          });
          toast('主播基础信息已更新上线！');
          await refreshAll();
        } catch (err) { toast(err.message); }
      };
    }

    root.querySelectorAll('[data-bili-sync]').forEach(function (b) {
      b.onclick = async function () {
        var target = b.getAttribute('data-bili-sync') || '';
        var origTxt = b.textContent;
        b.disabled = true;
        b.textContent = '同步中…';
        try {
          var res = await api('/api/admin/bili/sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ star_slug: target }),
          });
          toast('B站切片同步完成：新增 ' + (res.added || 0) + ' 条，更新 ' + (res.updated || 0) + ' 条');
          await refreshAll();
        } catch (err) {
          toast('同步失败：' + err.message);
        } finally {
          b.disabled = false;
          b.textContent = origTxt;
        }
      };
    });

    var cf = document.getElementById('createContentForm');
    if (cf) {
      cf.onsubmit = async function (e) {
        e.preventDefault();
        var fd = new FormData(cf);
        var btn = cf.querySelector('button[type="submit"]');
        if (btn) { btn.disabled = true; btn.textContent = '发布中…'; }
        try {
          var routeMap = { clip: 'clips', gallery: 'gallery', meme: 'memes' };
          var payload = {};
          fd.forEach(function (v, k) { if (typeof v === 'string') payload[k] = v; });
          if (payload.featured) payload.featured = payload.featured === '1';
          var fileInp = cf.querySelector('input[type="file"]');
          if (fileInp && fileInp.files && fileInp.files[0]) {
            var f = fileInp.files[0];
            if (f.type === 'image/gif' && f.size > 3 * 1024 * 1024) throw new Error('动图 GIF 不能超过 3MB');
            if (f.size > 8 * 1024 * 1024) throw new Error('原图超过 8MB 上限');
            var b64 = await readFileAsDataUrl(f, state.createKind === 'clip' ? { maxDim: 960, quality: 0.80 } : { maxDim: 1600, quality: 0.82 });
            if (state.createKind === 'clip') payload.cover_data = b64;
            else payload.image_data = b64;
          }
          await api('/api/admin/star/' + encodeURIComponent(state.selectedStar) + '/' + routeMap[state.createKind], {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          toast('发布成功，已即时上架到分站！');
          await refreshAll();
        } catch (err) {
          toast(err.message);
        } finally {
          if (btn) { btn.disabled = false; btn.textContent = '立即发布上架'; }
        }
      };
    }

    var sf = document.getElementById('scheduleForm');
    if (sf && state.starDetail && state.starDetail.profile) {
      sf.onsubmit = async function (e) {
        e.preventDefault();
        var fd = new FormData(sf);
        var days = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
        var schedule = days.map(function (d, idx) {
          return {
            day: d,
            time: fd.get('s_time_' + idx) || '休',
            content: fd.get('s_content_' + idx) || '',
            off: fd.get('s_off_' + idx) === 'on',
          };
        });
        try {
          await api('/api/admin/star/' + encodeURIComponent(state.selectedStar) + '/modules', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ schedule: schedule }),
          });
          toast('本周直播排班已保存上线！');
          await refreshAll();
        } catch (err) { toast(err.message); }
      };
    }

    var nf = document.getElementById('noticesForm');
    if (nf) {
      var btnAN = document.getElementById('btnAddNotice');
      if (btnAN) {
        btnAN.onclick = function () {
          var box = document.getElementById('noticesRows');
          if (!box) return;
          var div = document.createElement('div');
          div.className = 'a-notice-edit-row';
          div.innerHTML = '<input class="a-inp" data-nf="date" value="最新" placeholder="12.19"><select class="a-inp" data-nf="kind"><option value="公告">公告</option><option value="活动">活动</option><option value="请假">请假</option></select><input class="a-inp" data-nf="text" placeholder="公告或请假说明"><input class="a-inp" data-nf="link" placeholder="#/wall"><button type="button" class="a-btn a-btn-danger a-btn-sm" data-del-row>删</button>';
          box.appendChild(div);
        };
      }
      nf.onsubmit = async function (e) {
        e.preventDefault();
        var rows = Array.from(nf.querySelectorAll('.a-notice-edit-row')).map(function (r) {
          return {
            date: r.querySelector('[data-nf="date"]').value,
            kind: r.querySelector('[data-nf="kind"]').value,
            text: r.querySelector('[data-nf="text"]').value,
            link: r.querySelector('[data-nf="link"]').value,
            link_text: '去看看',
          };
        }).filter(function (x) { return x.text.trim(); });
        try {
          await api('/api/admin/star/' + encodeURIComponent(state.selectedStar) + '/modules', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ notices: rows }),
          });
          toast('公告与请假时间线已保存！');
          await refreshAll();
        } catch (err) { toast(err.message); }
      };
    }

    var amf = document.getElementById('archiveModForm');
    if (amf) {
      var btnAM = document.getElementById('btnAddMile');
      if (btnAM) {
        btnAM.onclick = function () {
          var box = document.getElementById('mileRows');
          if (!box) return;
          var div = document.createElement('div');
          div.className = 'a-mile-edit-row';
          div.innerHTML = '<input class="a-inp" data-mf="year" value="" placeholder="阶段或年份"><input class="a-inp" data-mf="date" placeholder="月份/节点"><input class="a-inp" data-mf="title" placeholder="大事件标题"><input class="a-inp" data-mf="desc" placeholder="大事件描述"><button type="button" class="a-btn a-btn-danger a-btn-sm" data-del-row>删</button>';
          box.appendChild(div);
        };
      }
      amf.onsubmit = async function (e) {
        e.preventDefault();
        var persona = Array.from(amf.querySelectorAll('.a-persona-edit-row')).map(function (r) {
          return {
            title: r.querySelector('[data-pf="title"]').value,
            desc: r.querySelector('[data-pf="desc"]').value,
            quote: r.querySelector('[data-pf="quote"]').value,
          };
        }).filter(function (x) { return x.title.trim(); });
        var milestones = Array.from(amf.querySelectorAll('.a-mile-edit-row')).map(function (r) {
          return {
            year: r.querySelector('[data-mf="year"]').value,
            date: r.querySelector('[data-mf="date"]').value,
            title: r.querySelector('[data-mf="title"]').value,
            desc: r.querySelector('[data-mf="desc"]').value,
            stamp: 'HIGHLIGHT',
          };
        }).filter(function (x) { return x.title.trim(); });
        try {
          await api('/api/admin/star/' + encodeURIComponent(state.selectedStar) + '/modules', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ persona: persona, milestones: milestones }),
          });
          toast('人设标签与里程碑时间轴已保存！');
          await refreshAll();
        } catch (err) { toast(err.message); }
      };
    }

    var ctf = document.getElementById('contributorForm');
    if (ctf && state.admin && state.admin.role === 'super_admin') {
      ctf.onsubmit = async function (e) {
        e.preventDefault();
        var fd = new FormData(ctf);
        var btn = ctf.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;
        try {
          var payload = {
            name: String(fd.get('name') || '').trim(),
            role: String(fd.get('role') || '').trim(),
            github: String(fd.get('github') || '').trim(),
            link_url: String(fd.get('link_url') || '').trim(),
            link_label: String(fd.get('link_label') || '').trim(),
            link_url_2: String(fd.get('link_url_2') || '').trim(),
            link_label_2: String(fd.get('link_label_2') || '').trim(),
            note: String(fd.get('note') || '').trim(),
            sort_order: Number(fd.get('sort_order')),
            hidden: fd.get('hidden') === 'on',
          };
          if (state.contribClearAvatar) payload.clear_avatar = true;
          var fi = ctf.querySelector('input[name="avatar_file"]');
          if (fi && fi.files && fi.files[0]) {
            if (fi.files[0].size > 8 * 1024 * 1024) throw new Error('头像图片超过 8MB 上限');
            payload.avatar_data = await readFileAsDataUrl(fi.files[0], { maxDim: 400, quality: 0.82 });
            delete payload.clear_avatar;
          }
          var isEdit = Boolean(state.editingContributor && state.editingContributor.id);
          await api(isEdit ? ('/api/admin/contributors/' + state.editingContributor.id) : '/api/admin/contributors', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          state.editingContributor = null;
          state.contribClearAvatar = false;
          toast(isEdit ? '贡献者信息已更新！' : '已添加到首页贡献榜！');
          await refreshAll();
        } catch (err) {
          if (btn) btn.disabled = false;
          toast(err.message);
        }
      };
    }

    var ppf = document.getElementById('privacyPolicyForm');
    if (ppf && state.admin && state.admin.role === 'super_admin') {
      ppf.onsubmit = async function (e) {
        e.preventDefault();
        var fd = new FormData(ppf);
        var nextPolicy = String(fd.get('policy') || 'admin_only');
        if (nextPolicy === state.privacyPolicy) {
          toast('当前已是该策略');
          return;
        }
        var label = nextPolicy === 'bound_members'
          ? '方案 B（仅已绑虎牙水友可见流水）'
          : '方案 C（严格无流水[默认]）';
        if (!confirm('确认将全站流水隐私策略切换为「' + label + '」吗？')) return;
        try {
          await api('/api/admin/privacy/policy', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ policy: nextPolicy }),
          });
          toast('已切换为 ' + label);
          await refreshAll();
        } catch (err) { toast(err.message); }
      };
    }

    var msf = document.getElementById('memberSearchForm');
    if (msf && state.admin && state.admin.role === 'super_admin') {
      msf.onsubmit = async function (e) {
        e.preventDefault();
        var fd = new FormData(msf);
        state.membersQuery = String(fd.get('q') || '').trim();
        state.membersBound = String(fd.get('bound') || 'all');
        state.membersPage = 1;
        await refreshAll();
      };
      var msReset = document.getElementById('btnMemberSearchReset');
      if (msReset) {
        msReset.onclick = async function () {
          state.membersQuery = '';
          state.membersBound = 'all';
          state.membersPage = 1;
          await refreshAll();
        };
      }
    }

    var naf = document.getElementById('newAdminForm');
    if (naf) {
      naf.onsubmit = async function (e) {
        e.preventDefault();
        var fd = new FormData(naf);
        var stars = fd.getAll('stars');
        try {
          await api('/api/admin/users', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              username: fd.get('username'),
              display_name: fd.get('display_name'),
              password: fd.get('password'),
              role: fd.get('role'),
              allowed_stars: stars,
            }),
          });
          toast('新管理员账号已创建！');
          await refreshAll();
        } catch (err) { toast(err.message); }
      };
    }

    var cfs = document.getElementById('contentFilterSearch');
    if (cfs && state.starDetail && state.starDetail.profile) {
      cfs.oninput = function () {
        state.contentQuery = cfs.value;
        var listEl = document.getElementById('contentItemsList');
        if (listEl) listEl.innerHTML = renderContentItemsHtml(state.starDetail, state.starDetail.profile);
      };
    }

    root.onclick = async function (e) {
      var delRow = e.target.closest('[data-del-row]');
      if (delRow) { var rowEl = delRow.parentElement; if (rowEl) rowEl.remove(); return; }

      var tabBtn = e.target.closest('[data-tab]');
      if (tabBtn) {
        state.tab = tabBtn.getAttribute('data-tab');
        if (state.tab === 'content' && !state.selectedStar && state.stars.length) {
          state.selectedStar = state.stars[0].slug;
        }
        var keyboard = e.detail === 0;
        await refreshAll();
        if (keyboard) {
          var active = root.querySelector('.a-tab.is-on');
          if (active) active.focus({ preventScroll: true });
        }
        return;
      }
      var sp = e.target.closest('[data-sel-star]');
      if (sp) { state.contentQuery = ''; await loadStarDetail(sp.getAttribute('data-sel-star')); return; }

      var cfBtn = e.target.closest('[data-cfilter]');
      if (cfBtn && state.starDetail && state.starDetail.profile) {
        state.contentFilter = cfBtn.getAttribute('data-cfilter');
        root.querySelectorAll('[data-cfilter]').forEach(function (btn) {
          var on = btn.getAttribute('data-cfilter') === state.contentFilter;
          btn.classList.toggle('a-btn-primary', on);
          btn.classList.toggle('a-btn-soft', !on);
          btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        var listEl = document.getElementById('contentItemsList');
        if (listEl) listEl.innerHTML = renderContentItemsHtml(state.starDetail, state.starDetail.profile);
        return;
      }

      var ck = e.target.closest('[data-ckind]');
      if (ck) { state.createKind = ck.getAttribute('data-ckind'); renderApp(); return; }

      var mod = e.target.closest('[data-mod]');
      if (mod) {
        if (mod.disabled) return;
        var parts = mod.getAttribute('data-mod').split('|');
        if (parts[2] === 'delete' && !confirm('确定永久删除这条内容吗？')) return;
        if (parts[2] === 'ban_ip_24h' && !confirm('确定下架该内容并封禁该来源 IP 24 小时？')) return;
        mod.disabled = true;
        try {
          await api('/api/admin/moderate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: parts[0], id: Number(parts[1]), action: parts[2] }),
          });
          var actionMsg = { approve: '已上架展示', takedown: '已下架隐藏', reject: '已驳回下架', delete: '已彻底删除', ban_ip_24h: '已下架并封禁该来源 24 小时', pin: '已置顶', unpin: '已取消置顶', feature: '已设为精选', unfeature: '已取消精选' };
          toast(actionMsg[parts[2]] || '操作已完成');
          await refreshAll();
        } catch (err) {
          mod.disabled = false;
          toast(err.message);
        }
        return;
      }

      var cEdit = e.target.closest('[data-contrib-edit]');
      if (cEdit && state.admin && state.admin.role === 'super_admin') {
        var cid = Number(cEdit.getAttribute('data-contrib-edit'));
        var hit = state.contributors.find(function (x) { return Number(x.id) === cid; });
        if (hit) {
          state.editingContributor = Object.assign({}, hit);
          state.contribClearAvatar = false;
          renderApp();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        return;
      }

      var cPrefill = e.target.closest('[data-contrib-prefill]');
      if (cPrefill && state.admin && state.admin.role === 'super_admin') {
        var liveHit = state.liveContributors[Number(cPrefill.getAttribute('data-contrib-prefill'))];
        if (liveHit) {
          var existing = state.contributors.find(function (x) {
            return (liveHit.github && x.github && x.github.toLowerCase() === liveHit.github.toLowerCase()) ||
              (!liveHit.github && x.name === liveHit.name);
          });
          state.editingContributor = existing
            ? Object.assign({}, existing)
            : {
                name: liveHit.name || '',
                github: liveHit.github || '',
                role: liveHit.role || '社区共建者',
                note: liveHit.note || '',
                link_url: liveHit.html_url && !/github\.com/i.test(liveHit.html_url) ? liveHit.html_url : '',
                link_label: '',
                avatar_url: '',
                sort_order: liveHit.sort_order != null ? liveHit.sort_order : 100,
                hidden: false,
              };
          state.contribClearAvatar = false;
          renderApp();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        return;
      }

      var cCancel = e.target.closest('#btnCancelContribEdit');
      if (cCancel) {
        state.editingContributor = null;
        state.contribClearAvatar = false;
        renderApp();
        return;
      }

      var cClearAv = e.target.closest('#btnClearContribAv');
      if (cClearAv) {
        state.contribClearAvatar = true;
        renderApp();
        return;
      }

      var cToggle = e.target.closest('[data-contrib-toggle]');
      if (cToggle && state.admin && state.admin.role === 'super_admin') {
        var ctp = cToggle.getAttribute('data-contrib-toggle').split('|');
        var nextHidden = ctp[1] === '1';
        try {
          await api('/api/admin/contributors/' + ctp[0], {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ hidden: nextHidden }),
          });
          toast(nextHidden ? '已在前台贡献榜隐藏' : '已恢复显示');
          await refreshAll();
        } catch (err) { toast(err.message); }
        return;
      }

      var cDel = e.target.closest('[data-contrib-del]');
      if (cDel && state.admin && state.admin.role === 'super_admin') {
        var delId = Number(cDel.getAttribute('data-contrib-del'));
        if (!confirm('确认删除这条贡献榜记录吗？若该人来自 GitHub 或 card.json，删除后会恢复自动同步状态。')) return;
        try {
          await api('/api/admin/contributors/' + delId + '/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: '{}',
          });
          if (state.editingContributor && Number(state.editingContributor.id) === delId) {
            state.editingContributor = null;
            state.contribClearAvatar = false;
          }
          toast('已删除记录');
          await refreshAll();
        } catch (err) { toast(err.message); }
        return;
      }

      var unhide = e.target.closest('[data-unhide-uid]');
      if (unhide && state.admin && state.admin.role === 'super_admin') {
        var targetUid = unhide.getAttribute('data-unhide-uid');
        try {
          await api('/api/admin/privacy/hidden-uids/remove', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ uid: targetUid }),
          });
          toast('已恢复展示 UID ' + targetUid);
          await refreshAll();
        } catch (err) { toast(err.message); }
        return;
      }

      var unban = e.target.closest('[data-unban-ip]');
      if (unban) {
        var iph = unban.getAttribute('data-unban-ip');
        try {
          await api('/api/admin/bans/unban', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ip_hash: iph }),
          });
          toast('已提前解封 IP #' + iph);
          await refreshAll();
        } catch (err) { toast(err.message); }
        return;
      }

      var mPage = e.target.closest('[data-member-page]');
      if (mPage && state.admin && state.admin.role === 'super_admin') {
        if (mPage.disabled) return;
        var nextPage = Number(mPage.getAttribute('data-member-page') || 1);
        if (nextPage > 0 && nextPage !== state.membersPage) {
          state.membersPage = nextPage;
          await refreshAll();
        }
        return;
      }

      var mToggle = e.target.closest('[data-member-toggle]');
      if (mToggle && state.admin && state.admin.role === 'super_admin') {
        var mtp = mToggle.getAttribute('data-member-toggle').split('|');
        var nextDis = mtp[1] === '1';
        if (!confirm(nextDis ? '确认停用该水友账号吗？停用后对方将无法登录。' : '确认恢复启用该水友账号吗？')) return;
        mToggle.disabled = true;
        try {
          await api('/api/admin/members/' + encodeURIComponent(mtp[0]), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ disabled: nextDis }),
          });
          toast(nextDis ? '已停用水友账号' : '已恢复启用水友账号');
          await refreshAll();
        } catch (err) {
          mToggle.disabled = false;
          toast(err.message);
        }
        return;
      }

      var mUnbind = e.target.closest('[data-member-unbind]');
      if (mUnbind && state.admin && state.admin.role === 'super_admin') {
        var mup = mUnbind.getAttribute('data-member-unbind').split('|');
        if (!confirm('确认强制解绑该水友账号的虎牙 UID ' + (mup[1] || '') + ' 吗？解绑后其榜单展示与档案公开状态将重置为默认隐私。')) return;
        mUnbind.disabled = true;
        try {
          await api('/api/admin/members/' + encodeURIComponent(mup[0]), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ force_unbind_huya: true }),
          });
          toast('已强制解绑虎牙 UID ' + (mup[1] || ''));
          await refreshAll();
        } catch (err) {
          mUnbind.disabled = false;
          toast(err.message);
        }
        return;
      }

      var cleanBtn = e.target.closest('#btnCleanupUploads');
      if (cleanBtn) {
        cleanBtn.disabled = true;
        try {
          var cr = await api('/api/admin/uploads/cleanup', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: '{}',
          });
          toast('已扫描 ' + (cr.scanned || 0) + ' 个文件，清理孤儿图片 ' + (cr.removed || 0) + ' 个（释放 ' + Math.round((cr.freed_bytes || 0) / 1024) + ' KB）');
        } catch (err) { toast(err.message); }
        finally { cleanBtn.disabled = false; }
        return;
      }

      var tu = e.target.closest('[data-toggle-user]');
      if (tu) {
        var tp = tu.getAttribute('data-toggle-user').split('|');
        try {
          await api('/api/admin/users/' + tp[0], {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ disabled: tp[1] === '1' }),
          });
          toast('账号状态已更新');
          await refreshAll();
        } catch (err) { toast(err.message); }
        return;
      }

      var rp = e.target.closest('[data-reset-pw]');
      if (rp) {
        var np = prompt('输入新密码（至少 6 位）：');
        if (!np || np.length < 6) return;
        try {
          await api('/api/admin/users/' + rp.getAttribute('data-reset-pw'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ reset_password: np }),
          });
          toast('密码已重置，对方需使用新密码重新登录');
        } catch (err) { toast(err.message); }
      }
    };
  }

  async function boot() {
    try {
      var me = await api('/api/admin/me');
      state.admin = me.admin;
      state.stars = me.manageable_stars || [];
      if (state.stars.length && !state.selectedStar) {
        state.selectedStar = (state.stars.find(function (s) { return !s.is_core; }) || state.stars[0]).slug;
      }
      await refreshAll();
    } catch {
      renderLogin('');
    }
  }

  boot();
})();
