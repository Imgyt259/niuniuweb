/* 牛牛宇宙 · 协作管理后台 V2（侧边栏工作台 + 全站检索分页 + 定点 UP 主采集 + 专项模块整合） */
(function () {
  var root = document.getElementById('adminRoot');
  var toastEl = document.getElementById('adminToast');
  var pwDialog = document.getElementById('pwDialog');
  var pwForm = document.getElementById('pwForm');
  var pwClose = document.getElementById('pwClose');

  var state = {
    admin: null,
    stars: [],
    navOpen: false,
    tab: 'overview', // 'overview' | 'content' | 'bili' | 'stars' | 'modules' | 'system'
    systemSub: 'notice', // 'notice' | 'contributors' | 'privacy' | 'users' | 'logs'
    moduleSub: 'guides', // 'guides' | 'songs' | 'exam_reports'

    // 总览数据
    pending: { total: 0, approved_total: 0, takedown_total: 0, notes: [], memes: [], clips: [], gallery: [], recent: [], takedowns: [], active_bans: [], hidden_uids: [], bili_sync: {} },

    // 全站内容检索与分页
    content: {
      star: 'all',
      type: 'all',
      status: 'approved',
      source: 'all',
      up_mid: '',
      q: '',
      page: 1,
      limit: 30,
      items: [],
      pagination: { page: 1, limit: 30, total: 0, total_pages: 1 },
      counts: { clip: 0, wall: 0, gallery: 0, meme: 0, total: 0 },
      selected: {}, // key: 'type|id' -> true
      loading: false,
      showCreate: false,
      createStar: '',
      createKind: 'clip',
    },

    // B 站定点 UP 主采集（仅总站长）
    bili: {
      ups: [],
      blocked: [],
      sync: {},
      has_cookie: false,
      sync_running: false,
      resolveInput: '',
      candidates: [],
      resolveWarning: '',
      form: { id: 0, mid: '', name: '', face_url: '', bind_mode: 'single', star_slugs: [], max_pages: 1, exclude_keywords: '', note: '', enabled: true },
      loading: false,
    },

    // 主播档案与分站配置
    selectedStar: '',
    starDetail: null,

    // 专项模块（仅总站长）
    guides: { actor: '', owner: false, editors: [], articles: [], expanded: {}, filter: 'all', loading: false },
    songs: { list: [], loading: false },
    examReports: { status: 'open', openCount: 0, totalCount: 0, items: [], loading: false },

    // 系统与社区（仅总站长）
    siteNotice: { enabled: false, tone: 'warn', tag: '维护说明', text: '', link: '', link_text: '', dismissible: true, updated_at: 0, updated_by: '' },
    contributors: [],
    liveContributors: [],
    editingContributor: null,
    contribClearAvatar: false,
    privacyPolicy: 'admin_only',
    privacyStats: { total_members: 0, bound_members: 0, public_profiles: 0, disabled_members: 0 },
    members: [],
    membersQuery: '',
    membersBound: 'all',
    membersPage: 1,
    membersPagination: { page: 1, limit: 30, total: 0, total_pages: 1 },
    users: [],
    logs: [],
    logsAdminId: '',
    logsAction: '',
    logsPage: 1,
    logsPagination: { page: 1, limit: 40, total: 0, total_pages: 1 },
  };

  var reqSeq = { content: 0, star: 0, bili: 0, guides: 0, songs: 0, examReports: 0, members: 0, logs: 0 };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function safeUrl(u) {
    var s = String(u == null ? '' : u).trim();
    if (!s) return '';
    if (/^(#|\/(?!\/)|https?:\/\/)/i.test(s)) return s;
    return '';
  }

  function fmtTime(ts) {
    if (!ts) return '—';
    var d = new Date(Number(ts));
    if (isNaN(d.getTime())) return '—';
    var p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function fmtFans(n) {
    var v = Number(n) || 0;
    if (v >= 10000) return (v / 10000).toFixed(1) + '万粉';
    return v + '粉';
  }

  var toastTimer = null;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = String(msg || '');
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.hidden = true; }, 3200);
  }

  function isSuperAdmin() {
    return Boolean(state.admin && state.admin.role === 'super_admin');
  }

  function starNameOf(slug) {
    if (slug === '*') return '全员主播';
    for (var i = 0; i < state.stars.length; i++) {
      if (state.stars[i].slug === slug) return state.stars[i].name.replace(/【牛牛】/g, '');
    }
    return slug || '未知';
  }

  function nonCoreStars() {
    return state.stars.filter(function (s) { return !s.is_core; });
  }

  async function api(url, opts) {
    opts = opts || {};
    var headers = Object.assign({}, opts.headers || {});
    if (opts.body && typeof opts.body === 'string' && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    var r = await fetch(url, Object.assign({ credentials: 'same-origin' }, opts, { headers: headers }));
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok) throw new Error(j.error || ('请求失败 (' + r.status + ')'));
    return j;
  }

  function readFileAsDataUrl(file, opts) {
    opts = opts || {};
    var maxDim = opts.maxDim || 1600;
    var quality = opts.quality || 0.82;
    return new Promise(function (resolve, reject) {
      if (!file) { resolve(''); return; }
      var raw = function () {
        var rd = new FileReader();
        rd.onload = function () { resolve(String(rd.result || '')); };
        rd.onerror = function () { reject(new Error('文件读取失败')); };
        rd.readAsDataURL(file);
      };
      if (file.type === 'image/gif' || !/^image\/(png|jpeg|webp)$/i.test(file.type)) { raw(); return; }
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        try {
          var w = img.naturalWidth || img.width;
          var h = img.naturalHeight || img.height;
          if (!w || !h) { raw(); return; }
          var scale = Math.min(1, maxDim / Math.max(w, h));
          var tw = Math.max(1, Math.round(w * scale));
          var th = Math.max(1, Math.round(h * scale));
          var cv = document.createElement('canvas');
          cv.width = tw; cv.height = th;
          var ctx = cv.getContext('2d');
          ctx.drawImage(img, 0, 0, tw, th);
          var out = cv.toDataURL('image/webp', quality);
          if (!out || out.indexOf('data:image/webp') !== 0) out = cv.toDataURL('image/jpeg', quality);
          if (out && out.length < file.size * 1.35) resolve(out);
          else raw();
        } catch (e) { raw(); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); raw(); };
      img.src = url;
    });
  }

  // ---------- 改密弹窗 ----------
  if (pwClose && pwDialog) pwClose.addEventListener('click', function () { pwDialog.close(); });
  if (pwForm) {
    pwForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      var fd = new FormData(pwForm);
      try {
        await api('/api/admin/password', {
          method: 'POST',
          body: JSON.stringify({ old_password: fd.get('old_password'), new_password: fd.get('new_password') }),
        });
        pwForm.reset();
        pwDialog.close();
        toast('密码已更新，请牢记新密码');
      } catch (err) { toast(err.message); }
    });
  }

  // ---------- 登录页 ----------
  function renderLogin() {
    root.innerHTML =
      '<div class="a-login-wrap"><form class="a-login-card" id="adminLoginForm">' +
        '<div class="al-head">' +
          '<img src="/assets/logo.png" alt="牛牛宇宙">' +
          '<div><h1 class="al-title">牛牛宇宙 · 协作管理后台</h1><div class="al-sub">总站长与分站管理员统一登录入口</div></div>' +
        '</div>' +
        '<div class="a-field"><label for="alUser">管理员用户名</label><input id="alUser" class="a-inp" name="username" required autocomplete="username" placeholder="请输入用户名"></div>' +
        '<div class="a-field"><label for="alPass">登录密码</label><input id="alPass" class="a-inp" name="password" type="password" required autocomplete="current-password" placeholder="请输入密码"></div>' +
        '<button type="submit" class="a-btn a-btn-primary" style="width:100%" id="alBtn">登录后台</button>' +
        '<div class="al-links"><a href="/">← 返回牛牛宇宙首页</a><a href="/data">前往实时数据中心 →</a></div>' +
      '</form></div>';

    var f = document.getElementById('adminLoginForm');
    if (f) {
      f.addEventListener('submit', async function (e) {
        e.preventDefault();
        var btn = document.getElementById('alBtn');
        if (btn) { btn.disabled = true; btn.textContent = '登录中…'; }
        var fd = new FormData(f);
        try {
          await api('/api/admin/login', {
            method: 'POST',
            body: JSON.stringify({ username: fd.get('username'), password: fd.get('password') }),
          });
          await boot();
        } catch (err) {
          toast(err.message);
          if (btn) { btn.disabled = false; btn.textContent = '登录后台'; }
        }
      });
    }
  }

  // ---------- 数据加载 ----------
  async function loadOverview() {
    state.pending = await api('/api/admin/pending');
  }

  async function loadContent(resetSelected) {
    var seq = ++reqSeq.content;
    var C = state.content;
    C.loading = true;
    if (resetSelected) C.selected = {};
    renderApp();
    try {
      var qs = 'type=' + encodeURIComponent(C.type) +
        '&star=' + encodeURIComponent(C.star) +
        '&status=' + encodeURIComponent(C.status) +
        '&source=' + encodeURIComponent(C.source) +
        '&up_mid=' + encodeURIComponent(C.up_mid || '') +
        '&q=' + encodeURIComponent(C.q || '') +
        '&page=' + encodeURIComponent(C.page) +
        '&limit=' + encodeURIComponent(C.limit);
      var data = await api('/api/admin/content?' + qs);
      if (seq !== reqSeq.content) return;
      C.items = Array.isArray(data.items) ? data.items : [];
      C.pagination = data.pagination || { page: C.page, limit: C.limit, total: 0, total_pages: 1 };
      C.counts = data.counts || { clip: 0, wall: 0, gallery: 0, meme: 0, total: 0 };
      C.loading = false;
      renderApp();
    } catch (err) {
      if (seq !== reqSeq.content) return;
      C.loading = false;
      toast(err.message);
      renderApp();
    }
  }

  async function loadBiliUps() {
    if (!isSuperAdmin()) return;
    var seq = ++reqSeq.bili;
    state.bili.loading = true;
    renderApp();
    try {
      var data = await api('/api/admin/bili/ups');
      if (seq !== reqSeq.bili) return;
      state.bili.ups = Array.isArray(data.ups) ? data.ups : [];
      state.bili.blocked = Array.isArray(data.blocked) ? data.blocked : [];
      state.bili.sync = data.bili_sync || {};
      state.bili.has_cookie = Boolean(data.has_cookie);
      state.bili.sync_running = Boolean(data.sync_running);
      state.bili.loading = false;
      renderApp();
    } catch (err) {
      if (seq !== reqSeq.bili) return;
      state.bili.loading = false;
      toast(err.message);
      renderApp();
    }
  }

  async function loadStarDetail(slug) {
    if (!slug) return;
    var seq = ++reqSeq.star;
    state.selectedStar = slug;
    state.starDetail = null;
    renderApp();
    try {
      var d = await api('/api/admin/star/' + encodeURIComponent(slug));
      if (seq !== reqSeq.star) return;
      state.starDetail = d;
      renderApp();
    } catch (err) {
      if (seq !== reqSeq.star) return;
      toast(err.message);
    }
  }

  async function loadGuides() {
    if (!isSuperAdmin()) return;
    var seq = ++reqSeq.guides;
    state.guides.loading = true;
    renderApp();
    try {
      var data = await api('/api/liaoliao/guides');
      if (seq !== reqSeq.guides) return;
      state.guides.actor = data.actor || '';
      state.guides.owner = Boolean(data.owner);
      state.guides.editors = Array.isArray(data.editors) ? data.editors : [];
      state.guides.articles = Array.isArray(data.articles) ? data.articles : [];
      state.guides.loading = false;
      renderApp();
    } catch (err) {
      if (seq !== reqSeq.guides) return;
      state.guides.loading = false;
      toast(err.message);
      renderApp();
    }
  }

  async function loadSongs() {
    if (!isSuperAdmin()) return;
    var seq = ++reqSeq.songs;
    state.songs.loading = true;
    renderApp();
    try {
      var data = await api('/api/cosmos/star/liyuxuan/songs');
      if (seq !== reqSeq.songs) return;
      state.songs.list = Array.isArray(data.songs) ? data.songs : [];
      state.songs.loading = false;
      renderApp();
    } catch (err) {
      if (seq !== reqSeq.songs) return;
      state.songs.loading = false;
      toast(err.message);
      renderApp();
    }
  }

  async function loadExamReports() {
    if (!isSuperAdmin()) return;
    var seq = ++reqSeq.examReports;
    state.examReports.loading = true;
    renderApp();
    try {
      var data = await api('/api/admin/exam/reports?status=' + encodeURIComponent(state.examReports.status || 'open'));
      if (seq !== reqSeq.examReports) return;
      state.examReports.items = Array.isArray(data.items) ? data.items : [];
      state.examReports.openCount = Number(data.open_count || 0);
      state.examReports.totalCount = Number(data.total_count || 0);
      state.examReports.loading = false;
      renderApp();
    } catch (err) {
      if (seq !== reqSeq.examReports) return;
      state.examReports.loading = false;
      toast(err.message);
      renderApp();
    }
  }

  async function loadSystemTab() {
    if (!isSuperAdmin()) return;
    try {
      if (state.systemSub === 'notice') {
        var nRes = await api('/api/admin/site-notice');
        if (nRes && nRes.notice) state.siteNotice = nRes.notice;
      } else if (state.systemSub === 'contributors') {
        var pair = await Promise.all([api('/api/admin/contributors'), api('/api/cosmos/home')]);
        state.contributors = (pair[0] && pair[0].items) || [];
        state.liveContributors = (pair[1] && pair[1].contributors) || [];
      } else if (state.systemSub === 'privacy') {
        var seq = ++reqSeq.members;
        var qs = 'q=' + encodeURIComponent(state.membersQuery || '') +
          '&bound=' + encodeURIComponent(state.membersBound || 'all') +
          '&page=' + encodeURIComponent(state.membersPage || 1);
        var pPair = await Promise.all([
          api('/api/admin/privacy/policy'),
          api('/api/admin/members?' + qs),
          api('/api/admin/pending'),
        ]);
        if (seq !== reqSeq.members) return;
        state.privacyPolicy = (pPair[0] && pPair[0].policy) || 'admin_only';
        state.privacyStats = (pPair[1] && pPair[1].stats) || (pPair[0] && pPair[0].stats) || state.privacyStats;
        state.members = (pPair[1] && pPair[1].items) || [];
        state.membersPagination = (pPair[1] && pPair[1].pagination) || { page: 1, limit: 30, total: 0, total_pages: 1 };
        state.pending = pPair[2] || state.pending;
      } else if (state.systemSub === 'users') {
        var uRes = await api('/api/admin/users');
        state.users = (uRes && uRes.users) || [];
      } else if (state.systemSub === 'logs') {
        var lSeq = ++reqSeq.logs;
        var lqs = 'page=' + encodeURIComponent(state.logsPage || 1) +
          '&limit=40&admin_id=' + encodeURIComponent(state.logsAdminId || '') +
          '&action=' + encodeURIComponent(state.logsAction || '');
        var lPair = await Promise.all([api('/api/admin/logs?' + lqs), api('/api/admin/users')]);
        if (lSeq !== reqSeq.logs) return;
        state.logs = (lPair[0] && lPair[0].logs) || [];
        state.logsPagination = (lPair[0] && lPair[0].pagination) || { page: 1, limit: 40, total: state.logs.length, total_pages: 1 };
        state.users = (lPair[1] && lPair[1].users) || [];
      }
      renderApp();
    } catch (err) {
      toast(err.message);
    }
  }

  async function switchTab(nextTab) {
    state.tab = nextTab;
    state.navOpen = false;
    renderApp();
    if (nextTab === 'overview') {
      await loadOverview();
      if (isSuperAdmin()) await loadBiliUps();
      else renderApp();
    } else if (nextTab === 'content') {
      await loadContent(true);
    } else if (nextTab === 'bili') {
      await loadBiliUps();
    } else if (nextTab === 'stars') {
      var target = state.selectedStar || (state.stars[0] && state.stars[0].slug) || '';
      if (target) await loadStarDetail(target);
    } else if (nextTab === 'modules') {
      if (state.moduleSub === 'songs') await loadSongs();
      else if (state.moduleSub === 'exam_reports') await loadExamReports();
      else await loadGuides();
    } else if (nextTab === 'system') {
      await loadSystemTab();
    }
  }

  // ---------- 渲染：通用内容行 ----------
  function renderContentRow(it, opts) {
    opts = opts || {};
    var t = it._type || 'clip';
    var isSuper = isSuperAdmin();
    var typeLabels = {
      wall: '应援留言',
      meme: '梗百科',
      clip: '名场面切片',
      gallery: (it.kind === 'sticker' ? '表情包' : (it.kind === 'fanart' ? '粉丝二创' : '写真/壁纸')),
    };
    var galleryHash = it.kind === 'sticker'
      ? (it.star_slug === 'huashengmi' ? '#/stickers' : (it.star_slug === 'liyuxuan' ? '#/gallery?tab=stickers' : '#/clips'))
      : '#/gallery';
    var hashMap = { wall: '#/wall', meme: '#/archive', clip: '#/clips', gallery: galleryHash };
    var thumbUrl = '';
    if (t === 'gallery') thumbUrl = safeUrl(it.thumb_url || it.preview_url || it.image_url);
    else if (t === 'clip') thumbUrl = safeUrl(it.thumb_url || it.cover_url);
    var thumbHtml = thumbUrl ? '<img class="a-thumb" src="' + esc(thumbUrl) + '" alt="" loading="lazy" decoding="async">' : '';

    var author = '@' + esc(it.nick || it.author_nick || '水友');
    var chips = '<span class="a-chip is-hot">' + esc(starNameOf(it.star_slug)) + '</span>' +
      '<span class="a-chip">' + esc(typeLabels[t] || t) + '</span>';
    if (it.star_slug === 'huashengmi') {
      if (t === 'wall') {
        var noteText = String(it.content || '').trim();
        if (/^\[意见反馈\]/.test(noteText)) chips += '<span class="a-chip is-hot">意见反馈 · 需置顶</span>';
        else if (/^\[档案手账(?:投稿)?\]/.test(noteText)) chips += '<span class="a-chip is-hot">档案手账 · 需置顶</span>';
      } else if (t === 'clip') {
        var clipTitle = String(it.title || '').trim();
        if (/^\[亲唱\]/.test(clipTitle)) chips += '<span class="a-chip is-hot">留声机亲唱 · 需设精选</span>';
        else if (/^\[语音\]/.test(clipTitle)) chips += '<span class="a-chip is-hot">语音盒 · 需设精选</span>';
      }
    }
    if (t === 'clip') {
      var isAuto = it.source === 'bili_auto';
      chips += '<span class="a-chip ' + (isAuto ? '' : 'is-ok') + '">' + (isAuto ? 'B站自动采集' : '手动投稿/发布') + '</span>';
      if (it.featured) chips += '<span class="a-chip is-hot">精选</span>';
      if (it.up_mid) chips += '<span class="a-chip">UP ' + esc(it.up_mid) + '</span>';
    }
    if (t === 'wall' && it.pinned) chips += '<span class="a-chip is-hot">置顶</span>';
    if (it.status === 'rejected') chips += '<span class="a-chip is-danger">已下架</span>';
    else if (it.status === 'pending') chips += '<span class="a-chip is-hot">待审核</span>';

    var bodyHtml = '';
    if (t === 'wall') {
      bodyHtml = '<div class="a-item-txt">' + esc(it.content) + '</div>';
    } else if (t === 'meme') {
      bodyHtml = '<div class="a-item-txt"><b>' + esc(it.term) + '</b>：' + esc(it.meaning) + '</div>' +
        (it.example ? '<div class="a-item-sub">例句：' + esc(it.example) + '</div>' : '');
    } else if (t === 'gallery') {
      var fullImg = safeUrl(it.image_url);
      bodyHtml = '<div class="a-item-txt"><b>' + esc(it.title) + '</b></div>' +
        (fullImg ? '<div class="a-item-sub"><a href="' + esc(fullImg) + '" target="_blank" rel="noopener noreferrer" style="color:var(--accent)">查看原图 ↗</a></div>' : '');
    } else {
      var clipHref = safeUrl(it.url);
      bodyHtml = '<div class="a-item-txt"><b>' + esc(it.title) + '</b>' + (it.duration ? ' <span class="a-chip">' + esc(it.duration) + '</span>' : '') + '</div>' +
        '<div class="a-item-sub">' +
          (clipHref ? '<a href="' + esc(clipHref) + '" target="_blank" rel="noopener noreferrer" style="color:var(--accent)">' + esc(it.bvid || clipHref) + ' ↗</a>' : '') +
          (it.description ? ' · ' + esc(it.description) : '') +
        '</div>';
    }

    var acts = '';
    if (it.status === 'rejected') {
      acts += '<button type="button" class="a-btn a-btn-ok a-btn-sm" data-mod="' + t + '|' + it.id + '|approve">恢复上架</button>';
      if (isSuper) acts += '<button type="button" class="a-btn a-btn-danger a-btn-sm" data-mod="' + t + '|' + it.id + '|delete">彻底删除</button>';
    } else if (it.status === 'pending') {
      acts += '<button type="button" class="a-btn a-btn-ok a-btn-sm" data-mod="' + t + '|' + it.id + '|approve">通过上架</button>' +
        '<button type="button" class="a-btn a-btn-danger a-btn-sm" data-mod="' + t + '|' + it.id + '|reject">驳回</button>';
      if (isSuper) acts += '<button type="button" class="a-btn a-btn-soft a-btn-sm" data-mod="' + t + '|' + it.id + '|delete">彻底删除</button>';
    } else {
      acts += '<a class="a-btn a-btn-soft a-btn-sm" href="/star/' + encodeURIComponent(it.star_slug) + (hashMap[t] || '') + '" target="_blank" rel="noopener noreferrer">前台 ↗</a>';
      if (t === 'clip') {
        acts += '<button type="button" class="a-btn a-btn-soft a-btn-sm" data-mod="clip|' + it.id + '|' + (it.featured ? 'unfeature' : 'feature') + '">' + (it.featured ? '取消精选' : '设精选') + '</button>';
      } else if (t === 'wall') {
        acts += '<button type="button" class="a-btn a-btn-soft a-btn-sm" data-mod="wall|' + it.id + '|' + (it.pinned ? 'unpin' : 'pin') + '">' + (it.pinned ? '取消置顶' : '置顶') + '</button>';
      }
      acts += '<button type="button" class="a-btn a-btn-danger a-btn-sm" data-mod="' + t + '|' + it.id + '|takedown">下架</button>';
      if (isSuper && it.ip_hash) {
        acts += '<button type="button" class="a-btn a-btn-danger a-btn-sm" data-mod="' + t + '|' + it.id + '|ban_ip_24h" title="下架并全站封禁来源 IP 24 小时">封IP 24h</button>';
      }
      if (isSuper) {
        acts += '<button type="button" class="a-btn a-btn-soft a-btn-sm" data-mod="' + t + '|' + it.id + '|delete">彻底删除</button>';
      }
    }

    var chkKey = t + '|' + it.id;
    var chkHtml = opts.selectable
      ? '<input type="checkbox" class="a-item-chk" data-sel-item="' + esc(chkKey) + '"' + (state.content.selected[chkKey] ? ' checked' : '') + ' aria-label="选择此条内容">'
      : '';

    return '<div class="a-item">' + chkHtml + thumbHtml +
      '<div class="a-item-main">' +
        '<div class="a-item-head">' + chips + '<span>' + author + ' · ' + fmtTime(it.created_at) + '</span></div>' +
        bodyHtml +
      '</div>' +
      '<div class="a-item-acts">' + acts + '</div>' +
    '</div>';
  }

  // ---------- 1. 工作台总览 ----------
  function renderOverviewTab() {
    var P = state.pending || {};
    var isSuper = isSuperAdmin();
    var enabledUps = state.bili.ups.filter(function (u) { return u.enabled; });
    var riskUps = state.bili.ups.filter(function (u) { return u.last_status === 'risk_blocked'; });

    var html = '<div class="a-kpi-grid">' +
      '<div class="a-kpi-card' + (P.total ? ' is-hot' : '') + '"><small>历史待审核队列</small><strong>' + esc(P.total || 0) + '</strong></div>' +
      '<div class="a-kpi-card"><small>当前已上架总内容</small><strong>' + esc(P.approved_total || 0) + '</strong></div>' +
      '<div class="a-kpi-card"><small>回收站（已下架）</small><strong>' + esc(P.takedown_total || 0) + '</strong></div>' +
      (isSuper
        ? '<div class="a-kpi-card' + (riskUps.length ? ' is-danger' : '') + '"><small>定点 B站 UP 主（启用 / 风控）</small><strong>' + enabledUps.length + ' / ' + riskUps.length + '</strong></div>'
        : '<div class="a-kpi-card"><small>我的分管站点</small><strong>' + state.stars.length + ' 站</strong></div>') +
    '</div>';

    if (isSuper && riskUps.length) {
      html += '<div class="a-banner is-danger"><div><b>B站定点采集风控告警：</b>当前有 ' + riskUps.length + ' 个 UP 主最近同步被 B站拦截（-352/-401），请前往「B站 UP 主采集」查看详情或更新服务端 <code>NNCM_BILI_COOKIE</code>。</div>' +
        '<button type="button" class="a-btn a-btn-danger a-btn-sm" data-nav="bili">去处理</button></div>';
    }

    if (!isSuper) {
      html += '<div class="a-banner"><div>当前为<b>分站管理员</b>权限：可对自己负责的主播站执行内容发布、精选/置顶与<b>下架移入回收站</b>；彻底物理删除与全站封禁 IP 统一由总站长复核执行。</div></div>';
    }

    // 待审核队列
    var pendingAll = []
      .concat((P.notes || []).map(function (x) { return Object.assign({}, x, { _type: 'wall' }); }))
      .concat((P.clips || []).map(function (x) { return Object.assign({}, x, { _type: 'clip' }); }))
      .concat((P.gallery || []).map(function (x) { return Object.assign({}, x, { _type: 'gallery' }); }))
      .concat((P.memes || []).map(function (x) { return Object.assign({}, x, { _type: 'meme' }); }));
    if (pendingAll.length) {
      html += '<div class="a-card"><h2>待审核内容 <span>' + pendingAll.length + ' 条</span></h2><div class="a-list">' +
        pendingAll.map(function (it) { return renderContentRow(it, { selectable: false }); }).join('') +
      '</div></div>';
    }

    // 快捷入口 + 最新动态
    var recent = Array.isArray(P.recent) ? P.recent : [];
    html += '<div class="a-card"><h2>最新水友动态速览 <span>最近 ' + recent.length + ' 条 · <button type="button" class="a-btn a-btn-primary a-btn-sm" data-nav="content" style="margin-left:6px">进入全站检索与批量管理 →</button>' +
      (isSuper ? ' <button type="button" class="a-btn a-btn-soft a-btn-sm" id="btnCleanupUploads">清理孤儿图片与失效封面</button>' : '') +
      '</span></h2>' +
      (recent.length
        ? '<div class="a-list">' + recent.slice(0, 15).map(function (it) { return renderContentRow(it, { selectable: false }); }).join('') + '</div>'
        : '<div class="a-empty">暂无最新水友动态。如需查看全站全部历史切片（含自动采集）与留言，请点击上方「进入全站检索与批量管理」。</div>') +
    '</div>';

    if (isSuper) {
      var activeBans = Array.isArray(P.active_bans) ? P.active_bans : [];
      if (activeBans.length) {
        html += '<div class="a-card"><h2>当前 24h 全站限制投稿名单 <span>' + activeBans.length + '</span></h2><div class="a-list">' +
          activeBans.map(function (b) {
            return '<div class="a-item"><div class="a-item-main">' +
              '<div class="a-item-head"><span class="a-chip is-danger">IP #' + esc(b.ip_hash) + '</span><span>操作人 ' + esc(b.banned_by) + ' · 到期 ' + fmtTime(b.expires_at) + '</span></div>' +
              '<div class="a-item-sub">' + esc(b.reason || '违规投稿') + '</div>' +
            '</div><div class="a-item-acts"><button type="button" class="a-btn a-btn-soft a-btn-sm" data-unban-ip="' + esc(b.ip_hash) + '">提前解封</button></div></div>';
          }).join('') +
        '</div></div>';
      }
    }

    return html;
  }

  // ---------- 2. 全站内容管理（真实分页 + 批量操作） ----------
  function renderContentTab() {
    var C = state.content;
    var isSuper = isSuperAdmin();
    var pg = C.pagination || { page: 1, limit: 30, total: 0, total_pages: 1 };
    var cnt = C.counts || { clip: 0, wall: 0, gallery: 0, meme: 0, total: 0 };
    var selKeys = Object.keys(C.selected).filter(function (k) { return C.selected[k]; });
    var allChecked = C.items.length > 0 && C.items.every(function (it) { return C.selected[it._type + '|' + it.id]; });

    var createCardHtml = '';
    if (C.showCreate) {
      var targetStar = C.createStar || (state.stars[0] && state.stars[0].slug) || '';
      var kindFields = '';
      if (C.createKind === 'clip') {
        kindFields =
          '<div class="a-grid-2">' +
            '<div class="a-field"><label>切片标题 *</label><input class="a-inp" name="title" required maxlength="80" placeholder="例如：1v4 残局神级翻盘"></div>' +
            '<div class="a-field"><label>视频链接 *（B站 BV 链接留空封面将自动补全）</label><input class="a-inp" name="url" type="url" required placeholder="https://www.bilibili.com/video/BV..."></div>' +
          '</div>' +
          '<div class="a-grid-3">' +
            '<div class="a-field"><label>时长（选填）</label><input class="a-inp" name="duration" maxlength="16" placeholder="01:45"></div>' +
            '<div class="a-field"><label>是否精选置顶</label><select class="a-sel" name="featured"><option value="0">普通</option><option value="1">精选必看</option></select></div>' +
            '<div class="a-field"><label>自定义封面（选填 ≤ 8MB）</label><input class="a-inp" name="file" type="file" accept="image/png,image/jpeg,image/webp,image/gif"></div>' +
          '</div>';
      } else if (C.createKind === 'gallery') {
        kindFields =
          '<div class="a-grid-3">' +
            '<div class="a-field"><label>作品标题 *</label><input class="a-inp" name="title" required maxlength="60"></div>' +
            '<div class="a-field"><label>类别</label><select class="a-sel" name="kind"><option value="wallpaper">壁纸 / 写真</option><option value="sticker">表情包</option><option value="fanart">粉丝二创</option></select></div>' +
            '<div class="a-field"><label>画幅</label><select class="a-sel" name="aspect"><option value="desktop">横屏</option><option value="mobile">竖屏</option><option value="square">方形</option></select></div>' +
          '</div>' +
          '<div class="a-grid-2">' +
            '<div class="a-field"><label>上传图片 *（≤ 8MB）</label><input class="a-inp" name="file" type="file" required accept="image/png,image/jpeg,image/webp,image/gif"></div>' +
            '<div class="a-field"><label>署名（选填）</label><input class="a-inp" name="author_nick" maxlength="24" placeholder="' + esc(state.admin.display_name) + '"></div>' +
          '</div>';
      } else {
        kindFields =
          '<div class="a-grid-2">' +
            '<div class="a-field"><label>梗名 / 黑话 *</label><input class="a-inp" name="term" required maxlength="40"></div>' +
            '<div class="a-field"><label>分类</label><input class="a-inp" name="category" maxlength="20" value="弹幕黑话"></div>' +
          '</div>' +
          '<div class="a-field"><label>解释与出处 *</label><textarea class="a-ta" name="meaning" required maxlength="260"></textarea></div>' +
          '<div class="a-field"><label>弹幕例句（选填）</label><input class="a-inp" name="example" maxlength="160"></div>';
      }
      createCardHtml = '<form class="a-card" id="quickCreateForm">' +
        '<h2>直接发布新内容（免审立即上架）<button type="button" class="a-btn a-btn-soft a-btn-sm" id="btnCloseCreate">收起</button></h2>' +
        '<div class="a-filter-bar">' +
          '<select class="a-sel" name="star_slug" id="qcStarSel">' +
            state.stars.map(function (s) {
              return '<option value="' + esc(s.slug) + '"' + (s.slug === targetStar ? ' selected' : '') + '>' + esc(s.name.replace(/【牛牛】/g, '')) + '</option>';
            }).join('') +
          '</select>' +
          '<button type="button" class="a-btn a-btn-sm ' + (C.createKind === 'clip' ? 'a-btn-primary' : 'a-btn-soft') + '" data-qckind="clip">名场面切片</button>' +
          '<button type="button" class="a-btn a-btn-sm ' + (C.createKind === 'gallery' ? 'a-btn-primary' : 'a-btn-soft') + '" data-qckind="gallery">图片 / 表情包</button>' +
          '<button type="button" class="a-btn a-btn-sm ' + (C.createKind === 'meme' ? 'a-btn-primary' : 'a-btn-soft') + '" data-qckind="meme">直播间新梗</button>' +
        '</div>' +
        kindFields +
        '<button type="submit" class="a-btn a-btn-primary">立即发布上架</button>' +
      '</form>';
    }

    var filterBar =
      '<div class="a-card">' +
        '<h2>全站内容检索与管理 <span>匹配 ' + esc(pg.total || 0) + ' 条（支持真实分页与批量下架/删除）' +
          ' · <button type="button" class="a-btn a-btn-primary a-btn-sm" id="btnToggleCreate" style="margin-left:6px">' + (C.showCreate ? '收起发布' : '+ 发布新内容') + '</button>' +
        '</span></h2>' +
        '<div class="a-subtabs">' +
          [
            ['all', '全部', cnt.total],
            ['clip', '切片', cnt.clip],
            ['wall', '留言', cnt.wall],
            ['gallery', '图片', cnt.gallery],
            ['meme', '梗百科', cnt.meme],
          ].map(function (x) {
            return '<button type="button" class="a-subtab' + (C.type === x[0] ? ' is-on' : '') + '" data-ctype="' + x[0] + '">' + x[1] + ' (' + (x[2] || 0) + ')</button>';
          }).join('') +
        '</div>' +
        '<form class="a-filter-bar" id="contentFilterForm">' +
          '<select class="a-sel" name="star" aria-label="按主播筛选">' +
            '<option value="all"' + (C.star === 'all' ? ' selected' : '') + '>全部可管主播</option>' +
            state.stars.map(function (s) {
              return '<option value="' + esc(s.slug) + '"' + (C.star === s.slug ? ' selected' : '') + '>' + esc(s.name.replace(/【牛牛】/g, '')) + '</option>';
            }).join('') +
          '</select>' +
          '<select class="a-sel" name="status" aria-label="按状态筛选">' +
            '<option value="approved"' + (C.status === 'approved' ? ' selected' : '') + '>已上架</option>' +
            '<option value="rejected"' + (C.status === 'rejected' ? ' selected' : '') + '>回收站（已下架）</option>' +
            '<option value="pending"' + (C.status === 'pending' ? ' selected' : '') + '>待审核</option>' +
            '<option value="all"' + (C.status === 'all' ? ' selected' : '') + '>全部状态</option>' +
          '</select>' +
          '<select class="a-sel" name="source" aria-label="按切片来源筛选">' +
            '<option value="all"' + (C.source === 'all' ? ' selected' : '') + '>全部来源</option>' +
            '<option value="bili_auto"' + (C.source === 'bili_auto' ? ' selected' : '') + '>仅 B站自动采集</option>' +
            '<option value="manual"' + (C.source === 'manual' ? ' selected' : '') + '>仅水友/后台手动</option>' +
          '</select>' +
          '<input class="a-inp" type="search" name="q" value="' + esc(C.q || '') + '" placeholder="搜标题 / 正文 / 昵称 / BV 号…">' +
          '<button type="submit" class="a-btn a-btn-primary a-btn-sm">检索</button>' +
          '<button type="button" class="a-btn a-btn-soft a-btn-sm" id="btnResetContentFilter">重置</button>' +
        '</form>' +
        (C.up_mid
          ? '<div class="a-banner is-ok"><div>正在按 UP 主 UID <b>' + esc(C.up_mid) + '</b> 筛选已入库切片</div><button type="button" class="a-btn a-btn-soft a-btn-sm" id="btnClearUpMid">清除 UP 筛选</button></div>'
          : '') +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:6px 0 10px;border-bottom:1px solid var(--line);font-size:13px;color:var(--muted)">' +
          '<label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer"><input type="checkbox" id="chkSelectAllPage"' + (allChecked ? ' checked' : '') + '> 全选本页（' + C.items.length + ' 条）</label>' +
          '<span>第 ' + pg.page + ' / ' + pg.total_pages + ' 页 · 共 ' + pg.total + ' 条</span>' +
        '</div>' +
        (C.loading
          ? '<div class="a-empty">正在检索内容…</div>'
          : (C.items.length
              ? '<div class="a-list">' + C.items.map(function (it) { return renderContentRow(it, { selectable: true }); }).join('') + '</div>'
              : '<div class="a-empty">没有符合当前筛选条件的内容。</div>')) +
        '<div class="a-pagination">' +
          '<span>共 ' + pg.total + ' 条 · 每页 ' + pg.limit + ' 条</span>' +
          '<div style="display:flex;gap:6px">' +
            '<button type="button" class="a-btn a-btn-soft a-btn-sm" data-cpage="' + Math.max(1, pg.page - 1) + '"' + (pg.page <= 1 ? ' disabled' : '') + '>上一页</button>' +
            '<button type="button" class="a-btn a-btn-soft a-btn-sm" data-cpage="' + Math.min(pg.total_pages, pg.page + 1) + '"' + (pg.page >= pg.total_pages ? ' disabled' : '') + '>下一页</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    var batchBar = selKeys.length
      ? '<div class="a-batch-bar">' +
          '<span>已选中 <b>' + selKeys.length + '</b> 条内容</span>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
            '<button type="button" class="a-btn a-btn-soft a-btn-sm" id="btnClearSel">取消全选</button>' +
            (C.status === 'rejected' || C.status === 'pending'
              ? '<button type="button" class="a-btn a-btn-ok a-btn-sm" data-batch="approve">批量上架/恢复</button>'
              : '<button type="button" class="a-btn a-btn-danger a-btn-sm" data-batch="takedown">批量下架进回收站</button>') +
            (isSuper ? '<button type="button" class="a-btn a-btn-danger a-btn-sm" data-batch="delete">批量彻底删除</button>' : '') +
          '</div>' +
        '</div>'
      : '';

    return createCardHtml + filterBar + batchBar;
  }

  // ---------- 3. B 站定点 UP 主采集（仅总站长） ----------
  function renderBiliTab() {
    var B = state.bili;
    var F = B.form;
    var stars = nonCoreStars();
    var hist = Array.isArray(B.sync && B.sync.history) ? B.sync.history : [];
    var trigLabel = { auto: '定时 2h', boot: '重启补扫', manual: '手动触发' };
    var riskUps = B.ups.filter(function (u) { return u.last_status === 'risk_blocked'; });

    var html =
      '<div class="a-banner ' + (riskUps.length ? 'is-danger' : 'is-ok') + '">' +
        '<div><b>当前模式：定点 UP 主白名单采集</b>（全站关键词盲搜已彻底停用 · 每 2 小时增量同步）。' +
        (B.has_cookie ? '服务端只读 Cookie：<b>已配置</b>。' : '服务端只读 Cookie：<b>未配置</b>（默认匿名 WBI 签名；如遇 -352/-401 风控可在服务器 <code>deploy/.env</code> 设置 <code>NNCM_BILI_COOKIE</code>）。') +
        (B.sync && B.sync.last_sync_at ? (' 上次同步：' + fmtTime(B.sync.last_sync_at)) : '') + '</div>' +
        '<button type="button" class="a-btn a-btn-primary a-btn-sm" data-bili-sync=""' + (B.sync_running ? ' disabled' : '') + '>' + (B.sync_running ? '同步中…' : '立即同步全部启用 UP 主') + '</button>' +
      '</div>';

    // 添加 / 编辑 UP 主表单
    var starChecks =
      (F.bind_mode === 'all' ? '<label class="a-chk"><input type="checkbox" name="up_stars" value="*"' + (F.star_slugs.indexOf('*') >= 0 ? ' checked' : '') + '> 全员 8 位主播</label>' : '') +
      stars.map(function (s) {
        var checked = F.star_slugs.indexOf(s.slug) >= 0;
        return '<label class="a-chk"><input type="' + (F.bind_mode === 'single' ? 'radio' : 'checkbox') + '" name="up_stars" value="' + esc(s.slug) + '"' + (checked ? ' checked' : '') + '> ' + esc(s.name.replace(/【牛牛】/g, '')) + '</label>';
      }).join('');

    html += '<div class="a-card">' +
      '<h2>' + (F.id ? ('编辑定点 UP 主：' + esc(F.name)) : '添加定点采集 UP 主') + ' <span>支持直接粘贴 B站主页链接、UID 或按昵称搜索确认</span></h2>' +
      (!F.id
        ? '<form class="a-filter-bar" id="biliResolveForm">' +
            '<input class="a-inp" name="input" value="' + esc(B.resolveInput) + '" placeholder="粘贴 https://space.bilibili.com/123456、纯数字 UID 或输入 UP 主昵称">' +
            '<button type="submit" class="a-btn a-btn-soft" id="btnBiliResolve">识别 / 搜索 UP 主</button>' +
          '</form>' +
          (B.resolveWarning ? '<div class="a-banner">' + esc(B.resolveWarning) + '</div>' : '') +
          (B.candidates.length
            ? '<div class="a-up-cands">' + B.candidates.map(function (c, idx) {
                var av = safeUrl(c.face_url) || '/assets/logo.png';
                return '<div class="a-up-cand">' +
                  '<img class="a-contrib-av" src="' + esc(av) + '" alt="" loading="lazy">' +
                  '<div class="a-up-cand-info"><div class="a-up-cand-name">' + esc(c.name) + '</div><div class="a-up-cand-meta">UID ' + esc(c.mid) + ' · ' + fmtFans(c.fans) + '</div></div>' +
                  '<button type="button" class="a-btn a-btn-primary a-btn-sm" data-pick-up="' + idx + '">选定</button>' +
                '</div>';
              }).join('') + '</div>'
            : '')
        : '') +
      '<form id="biliUpForm" style="margin-top:14px">' +
        '<div class="a-grid-3">' +
          '<div class="a-field"><label>UP 主 UID (mid) *</label><input class="a-inp" name="mid" required value="' + esc(F.mid) + '" placeholder="纯数字 UID，如 123456"' + (F.id ? ' readonly' : '') + '></div>' +
          '<div class="a-field"><label>UP 主昵称</label><input class="a-inp" name="name" maxlength="40" value="' + esc(F.name) + '" placeholder="自动识别或手动填写"></div>' +
          '<div class="a-field"><label>归属模式 *</label><select class="a-sel" name="bind_mode" id="upBindMode">' +
            '<option value="single"' + (F.bind_mode === 'single' ? ' selected' : '') + '>专属绑定某 1 位主播（该 UP 新视频全入该站）</option>' +
            '<option value="all"' + (F.bind_mode === 'all' ? ' selected' : '') + '>全员 / 多主播切片号（按标题/简介精准分发）</option>' +
          '</select></div>' +
        '</div>' +
        '<div class="a-field"><label>' + (F.bind_mode === 'single' ? '选择归属主播（单选）*' : '分发目标主播（可勾选全员或指定几位）') + '</label><div class="a-check-grid">' + starChecks + '</div></div>' +
        '<div class="a-grid-3">' +
          '<div class="a-field"><label>单次常规翻页（每页 30 条）</label><select class="a-sel" name="max_pages">' +
            '<option value="1"' + (Number(F.max_pages) === 1 ? ' selected' : '') + '>1 页（最新 30 条，推荐）</option>' +
            '<option value="2"' + (Number(F.max_pages) === 2 ? ' selected' : '') + '>2 页（最新 60 条）</option>' +
            '<option value="3"' + (Number(F.max_pages) === 3 ? ' selected' : '') + '>3 页（最新 90 条）</option>' +
          '</select></div>' +
          '<div class="a-field"><label>排除关键词（选填，逗号分隔）</label><input class="a-inp" name="exclude_keywords" maxlength="200" value="' + esc(F.exclude_keywords) + '" placeholder="如 录播,杂谈,广告"></div>' +
          '<div class="a-field"><label>备注（选填）</label><input class="a-inp" name="note" maxlength="160" value="' + esc(F.note) + '" placeholder="例如：乔乔专属高能切片号"></div>' +
        '</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
          '<button type="submit" class="a-btn a-btn-primary">' + (F.id ? '保存修改' : '加入采集白名单') + '</button>' +
          (F.id ? '<button type="button" class="a-btn a-btn-soft" id="btnCancelUpEdit">取消编辑</button>' : '') +
        '</div>' +
      '</form>' +
    '</div>';

    // 已配置白名单列表
    html += '<div class="a-card"><h2>已配置的定点 UP 主白名单 <span>' + B.ups.length + ' 位</span></h2>' +
      (B.loading
        ? '<div class="a-empty">加载中…</div>'
        : (B.ups.length
            ? '<div class="a-list">' + B.ups.map(function (u) {
                var av = safeUrl(u.face_url) || '/assets/logo.png';
                var sp = safeUrl(u.space_url) || ('https://space.bilibili.com/' + encodeURIComponent(u.mid));
                var starText = u.bind_mode === 'single'
                  ? ('专属：' + (u.star_slugs.map(starNameOf).join('、') || '未指定'))
                  : ('分发：' + (u.star_slugs.indexOf('*') >= 0 ? '全员 8 主播' : u.star_slugs.map(starNameOf).join('、')));
                var stChip = u.last_status === 'ok'
                  ? '<span class="a-chip is-ok">上次正常 (+' + (u.last_added || 0) + ')</span>'
                  : (u.last_status === 'risk_blocked'
                      ? '<span class="a-chip is-danger">触发风控拦截</span>'
                      : (u.last_status === 'error' ? '<span class="a-chip is-danger">上次异常</span>' : '<span class="a-chip">待首次同步</span>'));
                return '<div class="a-item">' +
                  '<img class="a-contrib-av" src="' + esc(av) + '" alt="" loading="lazy">' +
                  '<div class="a-item-main">' +
                    '<div class="a-item-head">' +
                      '<b>' + esc(u.name || ('UP_' + u.mid)) + '</b>' +
                      '<a class="a-chip" href="' + esc(sp) + '" target="_blank" rel="noopener noreferrer">UID ' + esc(u.mid) + ' ↗</a>' +
                      '<span class="a-chip is-hot">' + esc(starText) + '</span>' +
                      (u.enabled ? '<span class="a-chip is-ok">启用中</span>' : '<span class="a-chip">已暂停</span>') +
                      stChip +
                    '</div>' +
                    '<div class="a-item-sub">累计入库 ' + esc(u.total_synced || 0) + ' 条 · 上次同步 ' + fmtTime(u.last_sync_at) +
                      (u.exclude_keywords ? (' · 排除词：' + esc(u.exclude_keywords)) : '') +
                      (u.note ? (' · ' + esc(u.note)) : '') + '</div>' +
                    (u.last_error ? '<div class="a-item-sub" style="color:var(--danger)">异常：' + esc(u.last_error) + '</div>' : '') +
                  '</div>' +
                  '<div class="a-item-acts">' +
                    '<button type="button" class="a-btn a-btn-primary a-btn-sm" data-bili-sync-up="' + u.id + '">立即同步</button>' +
                    '<button type="button" class="a-btn a-btn-soft a-btn-sm" data-view-up-clips="' + esc(u.mid) + '">看已入库切片</button>' +
                    '<button type="button" class="a-btn a-btn-soft a-btn-sm" data-edit-up="' + u.id + '">编辑</button>' +
                    '<button type="button" class="a-btn a-btn-soft a-btn-sm" data-toggle-up="' + u.id + '|' + (u.enabled ? '0' : '1') + '">' + (u.enabled ? '暂停' : '启用') + '</button>' +
                    '<button type="button" class="a-btn a-btn-danger a-btn-sm" data-del-up="' + u.id + '">移除</button>' +
                  '</div>' +
                '</div>';
              }).join('') + '</div>'
            : '<div class="a-empty">当前白名单为空（已彻底停用旧全站关键词扫描）。请在上方粘贴 B站 UP 主主页链接添加第一位定点 UP 主。</div>')) +
    '</div>';

    // 同步日志与已屏蔽 BV
    html += '<div class="a-grid-2">' +
      '<div class="a-card"><h2>最近同步记录 <span>保留最新 20 次</span></h2>' +
        (hist.length
          ? '<div class="a-list">' + hist.slice(0, 10).map(function (h) {
              return '<div class="a-item"><div class="a-item-main">' +
                '<div class="a-item-head"><span class="a-chip ' + (h.ok ? 'is-ok' : 'is-danger') + '">' + esc(trigLabel[h.trigger] || h.trigger || '自动') + '</span><span class="a-chip">' + esc(h.target || 'all') + '</span><span>' + fmtTime(h.at) + '</span></div>' +
                '<div class="a-item-sub">' + (h.note ? esc(h.note) : ('新增 ' + (h.added || 0) + ' 条，更新 ' + (h.updated || 0) + ' 条' + (h.error ? (' · ' + esc(h.error)) : ''))) + '</div>' +
              '</div></div>';
            }).join('') + '</div>'
          : '<div class="a-empty">暂无同步记录</div>') +
      '</div>' +
      '<div class="a-card"><h2>已屏蔽 BV 名单 <span>' + B.blocked.length + ' 条（删/下架切片自动防重扫）</span></h2>' +
        (B.blocked.length
          ? '<div class="a-list">' + B.blocked.slice(0, 30).map(function (b) {
              return '<div class="a-item"><div class="a-item-main">' +
                '<div class="a-item-head"><span class="a-chip is-hot">' + esc(starNameOf(b.star_slug)) + '</span><b>' + esc(b.bvid) + '</b><span>' + fmtTime(b.created_at) + '</span></div>' +
              '</div><div class="a-item-acts"><button type="button" class="a-btn a-btn-soft a-btn-sm" data-unblock-bili="' + esc(b.star_slug) + '|' + esc(b.bvid) + '">解除屏蔽</button></div></div>';
            }).join('') + '</div>'
          : '<div class="a-empty">暂无被屏蔽的 BV 记录</div>') +
      '</div>' +
    '</div>';

    return html;
  }

  // ---------- 4. 主播档案与分站配置 ----------
  function renderStarsTab() {
    if (!state.stars.length) {
      return '<div class="a-card"><div class="a-empty">总站长尚未给你分配可管理的主播星球。</div></div>';
    }
    var pills = '<div class="a-star-pills">' + state.stars.map(function (s) {
      return '<button type="button" class="a-sp' + (s.slug === state.selectedStar ? ' is-on' : '') + '" data-sel-star="' + esc(s.slug) + '">' +
        '<img src="' + esc(safeUrl(s.avatar_proxy) || '/assets/logo.png') + '" alt=""><span>' + esc(s.name.replace(/【牛牛】/g, '')) + '</span>' +
      '</button>';
    }).join('') + '</div>';

    var sd = state.starDetail;
    if (!sd || !sd.profile) return pills + '<div class="a-card"><div class="a-empty">正在加载该主播档案…</div></div>';
    var pr = sd.profile;

    var coverHtml = pr.is_core ? '' : (
      '<form class="a-card" id="coverForm">' +
        '<h2>主播专属照片封面 <span class="a-chip ' + (pr.has_custom_cover ? 'is-hot' : '') + '">' + (pr.has_custom_cover ? '当前：自定义照片' : '当前：默认封面') + '</span></h2>' +
        '<div class="a-cover-grid">' +
          '<div class="a-cover-box">' +
            '<img id="coverPreviewImg" src="' + esc(safeUrl(pr.effective_cover_url) || ('/stars/' + encodeURIComponent(pr.slug) + '/cover.jpg')) + '" alt="' + esc(pr.name) + '">' +
            '<div class="a-cover-chip"><img src="' + esc(safeUrl(pr.avatar_proxy) || '/assets/logo.png') + '" alt=""><span>' + esc(pr.name.replace(/【牛牛】/g, '')) + '</span></div>' +
          '</div>' +
          '<div class="a-cover-meta">' +
            '<div class="a-cover-desc">上传主播照片后将自动覆盖首页卡片与该主播独立站主图（推荐 4:4.4 竖图，PNG/JPG/WebP ≤ 8MB）。</div>' +
            '<div class="a-field" style="margin:0"><label>选择照片</label><input class="a-inp" id="coverFileInput" name="cover_file" type="file" accept="image/png,image/jpeg,image/webp,image/gif"></div>' +
            '<div class="a-cover-acts">' +
              '<button type="submit" class="a-btn a-btn-primary" id="btnUploadCover">上传并覆盖封面</button>' +
              (pr.has_custom_cover ? '<button type="button" class="a-btn a-btn-soft" id="btnResetCover">恢复默认封面</button>' : '') +
            '</div>' +
          '</div>' +
        '</div>' +
      '</form>'
    );

    return pills + coverHtml +
      '<form class="a-card" id="profileForm">' +
        '<h2>基础信息 <a href="/star/' + encodeURIComponent(pr.slug) + '" target="_blank" rel="noopener noreferrer" style="font-size:13px;color:var(--accent)">预览分站 ↗</a></h2>' +
        '<div class="a-field"><label>主播简介</label><textarea class="a-ta" name="bio" rows="4" maxlength="500">' + esc(pr.bio) + '</textarea></div>' +
        '<div class="a-field"><label>开播规律</label><input class="a-inp" name="schedule_text" value="' + esc(pr.schedule_text) + '" maxlength="120"></div>' +
        '<button type="submit" class="a-btn a-btn-primary">保存基础信息</button>' +
      '</form>' +
      (pr.is_core ? '' : (
        '<form class="a-card" id="noticesForm">' +
          '<h2>公告 & 请假时间线 <button type="button" class="a-btn a-btn-soft a-btn-sm" id="btnAddNotice">+ 加一条</button></h2>' +
          '<div class="a-mod-rows" id="noticesRows">' +
            (pr.notices || []).map(function (n) {
              return '<div class="a-notice-edit-row">' +
                '<input class="a-inp" data-nf="date" value="' + esc(n.date) + '" placeholder="12.22">' +
                '<select class="a-sel" data-nf="kind"><option value="公告"' + (n.kind === '公告' ? ' selected' : '') + '>公告</option><option value="活动"' + (n.kind === '活动' ? ' selected' : '') + '>活动</option><option value="请假"' + (n.kind === '请假' ? ' selected' : '') + '>请假</option></select>' +
                '<input class="a-inp" data-nf="text" value="' + esc(n.text) + '" placeholder="公告或请假说明">' +
                '<input class="a-inp" data-nf="link" value="' + esc(n.link || '') + '" placeholder="#/wall">' +
                '<button type="button" class="a-btn a-btn-danger a-btn-sm" data-del-row>删</button>' +
              '</div>';
            }).join('') +
          '</div>' +
          '<button type="submit" class="a-btn a-btn-primary">保存公告时间线</button>' +
        '</form>' +
        '<form class="a-card" id="archiveModForm">' +
          '<h2>档案室：人设标签卡 & 高光里程碑 <button type="button" class="a-btn a-btn-soft a-btn-sm" id="btnAddMile">+ 加里程碑</button></h2>' +
          '<div class="a-mod-rows" id="personaRows">' +
            (pr.persona || []).slice(0, 3).map(function (p) {
              return '<div class="a-persona-edit-row">' +
                '<input class="a-inp" data-pf="title" value="' + esc(p.title) + '" placeholder="人设标题">' +
                '<input class="a-inp" data-pf="desc" value="' + esc(p.desc) + '" placeholder="人设描述">' +
                '<input class="a-inp" data-pf="quote" value="' + esc(p.quote || '') + '" placeholder="经典口头禅">' +
              '</div>';
            }).join('') +
          '</div>' +
          '<div class="a-mod-rows" id="mileRows">' +
            (pr.milestones || []).map(function (m) {
              return '<div class="a-mile-edit-row">' +
                '<input class="a-inp" data-mf="year" value="' + esc(m.year) + '" placeholder="年份">' +
                '<input class="a-inp" data-mf="date" value="' + esc(m.date) + '" placeholder="阶段">' +
                '<input class="a-inp" data-mf="title" value="' + esc(m.title) + '" placeholder="标题">' +
                '<input class="a-inp" data-mf="desc" value="' + esc(m.desc) + '" placeholder="描述">' +
                '<button type="button" class="a-btn a-btn-danger a-btn-sm" data-del-row>删</button>' +
              '</div>';
            }).join('') +
          '</div>' +
          '<button type="submit" class="a-btn a-btn-primary">保存人设与里程碑</button>' +
        '</form>'
      ));
  }

  // ---------- 5. 专项模块管理：了了小课堂攻略 + 鲤鱼炫每日一曲 + 考题纠错（仅总站长） ----------
  function renderModulesTab() {
    var ER = state.examReports;
    var subTabs = '<div class="a-subtabs">' +
      '<button type="button" class="a-subtab' + (state.moduleSub === 'guides' ? ' is-on' : '') + '" data-msub="guides">了了小课堂攻略 (' + state.guides.articles.length + ')</button>' +
      '<button type="button" class="a-subtab' + (state.moduleSub === 'songs' ? ' is-on' : '') + '" data-msub="songs">鲤鱼炫每日一曲 (' + state.songs.list.length + ')</button>' +
      '<button type="button" class="a-subtab' + (state.moduleSub === 'exam_reports' ? ' is-on' : '') + '" data-msub="exam_reports">考题纠错 (' + (ER.openCount || 0) + ')</button>' +
    '</div>';

    if (state.moduleSub === 'exam_reports') {
      return subTabs +
        '<div class="a-card">' +
          '<h2>考试题目纠错反馈 <span>待处理 ' + esc(ER.openCount) + ' / 共 ' + esc(ER.totalCount) + ' 条（仅总站长可见）</span></h2>' +
          '<div class="a-subtabs">' +
            [
              ['open', '待处理 (' + (ER.openCount || 0) + ')'],
              ['resolved', '已处理'],
              ['all', '全部 (' + (ER.totalCount || 0) + ')'],
            ].map(function (x) {
              return '<button type="button" class="a-subtab' + (ER.status === x[0] ? ' is-on' : '') + '" data-erfilter="' + x[0] + '">' + x[1] + '</button>';
            }).join('') +
          '</div>' +
          (ER.loading
            ? '<div class="a-empty">加载中…</div>'
            : (ER.items.length
                ? '<div class="a-list">' + ER.items.map(function (r) {
                    var isOpen = r.status === 'open';
                    return '<div class="a-item">' +
                      '<div class="a-item-main">' +
                        '<div class="a-item-head">' +
                          '<span class="a-chip ' + (isOpen ? 'is-hot' : 'is-ok') + '">' + (isOpen ? '待处理' : '已处理') + '</span>' +
                          '<span class="a-chip">' + esc(r.question_id) + '</span>' +
                          (r.level ? '<span class="a-chip">' + esc(r.level) + '</span>' : '') +
                          '<span>@' + esc(r.reporter_nick || ('会员 #' + r.member_id)) + ' · ' + fmtTime(r.created_at) + '</span>' +
                        '</div>' +
                        '<div class="a-item-txt">' + esc(r.reason) + '</div>' +
                        (!isOpen && r.resolved_by ? '<div class="a-item-sub">处理人：' + esc(r.resolved_by) + ' · ' + fmtTime(r.resolved_at) + '</div>' : '') +
                      '</div>' +
                      '<div class="a-item-acts">' +
                        (isOpen
                          ? '<button type="button" class="a-btn a-btn-ok a-btn-sm" data-eract="' + r.id + '|resolve">标记已处理</button>'
                          : '<button type="button" class="a-btn a-btn-soft a-btn-sm" data-eract="' + r.id + '|reopen">重新打开</button>') +
                        '<button type="button" class="a-btn a-btn-danger a-btn-sm" data-eract="' + r.id + '|delete">删除</button>' +
                      '</div>' +
                    '</div>';
                  }).join('') + '</div>'
                : '<div class="a-empty">当前分类下暂无考题纠错反馈</div>')) +
        '</div>';
    }

    if (state.moduleSub === 'songs') {
      var songs = state.songs.list;
      return subTabs +
        '<form class="a-card" id="songUploadForm">' +
          '<h2>上传新歌曲（鲤鱼炫每日一曲）<span>纯 MP3 二进制流直传，上限 8MB</span></h2>' +
          '<div class="a-grid-3">' +
            '<div class="a-field"><label>歌曲标题 *</label><input class="a-inp" name="title" required maxlength="80" placeholder="例如：翻唱片段名"></div>' +
            '<div class="a-field"><label>原唱 / 备注（选填）</label><input class="a-inp" name="artist" maxlength="60" placeholder="例如：鲤鱼炫 翻唱"></div>' +
            '<div class="a-field"><label>展示日期（选填）</label><input class="a-inp" name="date" maxlength="20" placeholder="例如：2026.12.22"></div>' +
          '</div>' +
          '<div class="a-field"><label>选择 MP3 文件 *（≤ 8MB）</label><input class="a-inp" name="file" type="file" required accept="audio/mpeg,.mp3"></div>' +
          '<button type="submit" class="a-btn a-btn-primary" id="btnUploadSong">上传音频</button>' +
        '</form>' +
        '<div class="a-card"><h2>曲库列表 <span>' + songs.length + ' 首</span></h2>' +
          (state.songs.loading
            ? '<div class="a-empty">加载中…</div>'
            : (songs.length
                ? '<div class="a-list">' + songs.map(function (s) {
                    var audioUrl = safeUrl(s.audio_url);
                    return '<div class="a-item">' +
                      '<div class="a-item-main">' +
                        '<div class="a-item-head">' +
                          (s.active ? '<span class="a-chip is-ok">当前在播</span>' : '<span class="a-chip">候补曲目</span>') +
                          '<b>' + esc(s.title) + '</b>' +
                          (s.artist ? '<span>· ' + esc(s.artist) + '</span>' : '') +
                          (s.date ? '<span class="a-chip">' + esc(s.date) + '</span>' : '') +
                        '</div>' +
                        (audioUrl ? '<audio class="a-audio" controls preload="none" src="' + esc(audioUrl) + '"></audio>' : '') +
                      '</div>' +
                      '<div class="a-item-acts">' +
                        (!s.active ? '<button type="button" class="a-btn a-btn-ok a-btn-sm" data-song-active="' + s.id + '">设为今日歌曲</button>' : '') +
                        '<button type="button" class="a-btn a-btn-danger a-btn-sm" data-song-del="' + s.id + '">删除</button>' +
                      '</div>' +
                    '</div>';
                  }).join('') + '</div>'
                : '<div class="a-empty">暂无已上传的每日一曲</div>')) +
        '</div>';
    }

    // 了了小课堂攻略
    var G = state.guides;
    var filtered = G.articles.filter(function (a) {
      if (G.filter === 'pending') return Boolean(a.draft && a.draft.pending);
      if (G.filter === 'published') return Boolean(a.published);
      if (G.filter === 'withdrawn') return Boolean(!a.published && a.draft && !a.draft.pending);
      return true;
    });

    return subTabs +
      '<div class="a-card">' +
        '<h2>攻略审核与内容治理 <span>复用 /api/liaoliao/guides 乐观锁版本控制</span></h2>' +
        '<div class="a-subtabs">' +
          [
            ['all', '全部 (' + G.articles.length + ')'],
            ['pending', '待审核 (' + G.articles.filter(function (a) { return a.draft && a.draft.pending; }).length + ')'],
            ['published', '已公开 (' + G.articles.filter(function (a) { return a.published; }).length + ')'],
            ['withdrawn', '已撤回 / 草稿 (' + G.articles.filter(function (a) { return !a.published && a.draft && !a.draft.pending; }).length + ')'],
          ].map(function (x) {
            return '<button type="button" class="a-subtab' + (G.filter === x[0] ? ' is-on' : '') + '" data-gfilter="' + x[0] + '">' + x[1] + '</button>';
          }).join('') +
        '</div>' +
        (G.loading
          ? '<div class="a-empty">加载中…</div>'
          : (filtered.length
              ? '<div class="a-list">' + filtered.map(function (a) {
                  var doc = a.draft || a.published || {};
                  var isPending = Boolean(a.draft && a.draft.pending);
                  var isPub = Boolean(a.published);
                  var isWithdrawn = Boolean(!isPub && a.draft && a.draft.withdrawn);
                  var exp = Boolean(G.expanded[a.id]);
                  var steps = Array.isArray(doc.steps) ? doc.steps : [];
                  return '<div class="a-item">' +
                    '<div class="a-item-main">' +
                      '<div class="a-item-head">' +
                        (isPending ? '<span class="a-chip is-hot">待审核投稿</span>' : '') +
                        (isPub ? '<span class="a-chip is-ok">已公开</span>' : '') +
                        (isWithdrawn ? '<span class="a-chip is-danger">已撤回下架</span>' : '') +
                        (doc.category ? '<span class="a-chip">' + esc(doc.category) + '</span>' : '') +
                        '<span>v' + esc(a.version) + (a.draft && a.draft.submittedBy ? (' · 投稿人：' + esc(a.draft.submittedBy)) : '') + ' · ' + fmtTime(doc.updated) + '</span>' +
                      '</div>' +
                      '<div class="a-item-txt"><b>' + esc(doc.title || '无标题攻略') + '</b></div>' +
                      (doc.summary ? '<div class="a-item-sub">' + esc(doc.summary) + '</div>' : '') +
                      (exp
                        ? '<div class="a-guide-body"><div>共 ' + steps.length + ' 步：</div><ol>' + steps.map(function (st) { return '<li>' + esc(st) + '</li>'; }).join('') + '</ol></div>'
                        : '') +
                    '</div>' +
                    '<div class="a-item-acts">' +
                      '<button type="button" class="a-btn a-btn-soft a-btn-sm" data-guide-toggle="' + esc(a.id) + '">' + (exp ? '收起正文' : '展开正文') + '</button>' +
                      (isPending ? '<button type="button" class="a-btn a-btn-ok a-btn-sm" data-guide-act="approve|' + esc(a.id) + '|' + a.version + '">通过发布</button>' : '') +
                      (isPending ? '<button type="button" class="a-btn a-btn-danger a-btn-sm" data-guide-act="reject|' + esc(a.id) + '|' + a.version + '">退回修改</button>' : '') +
                      (isPub && !a.draft ? '<button type="button" class="a-btn a-btn-danger a-btn-sm" data-guide-act="withdraw|' + esc(a.id) + '|' + a.version + '">撤回下架</button>' : '') +
                      (a.canDelete ? '<button type="button" class="a-btn a-btn-danger a-btn-sm" data-guide-act="delete|' + esc(a.id) + '|' + a.version + '">彻底删除</button>' : '') +
                    '</div>' +
                  '</div>';
                }).join('') + '</div>'
              : '<div class="a-empty">当前分类下暂无攻略</div>')) +
      '</div>' +
      '<div class="a-card">' +
        '<h2>授权攻略管理员名单 <span>' + G.editors.length + ' 人</span></h2>' +
        '<form class="a-filter-bar" id="guideGrantForm">' +
          '<input class="a-inp" name="username" required maxlength="24" placeholder="输入主站水友会员用户名授权为攻略管理员">' +
          '<button type="submit" class="a-btn a-btn-primary a-btn-sm">添加授权</button>' +
        '</form>' +
        (G.editors.length
          ? '<div class="a-list">' + G.editors.map(function (ed) {
              return '<div class="a-item"><div class="a-item-main"><b>' + esc(ed.display_name || ed.username) + '</b> <span class="a-chip">@' + esc(ed.username) + '</span></div>' +
                '<div class="a-item-acts"><button type="button" class="a-btn a-btn-danger a-btn-sm" data-guide-revoke="' + ed.id + '">撤销权限</button></div></div>';
            }).join('') + '</div>'
          : '<div class="a-empty">暂无额外授权的攻略编辑（总站长默认拥有全部攻略权限）</div>') +
      '</div>';
  }

  // ---------- 6. 社区与系统设置（仅总站长） ----------
  function renderSystemTab() {
    var subNav = '<div class="a-subtabs">' +
      [
        ['notice', '全站公告'],
        ['contributors', '贡献榜管理'],
        ['privacy', '隐私与水友账号'],
        ['users', '管理员账号'],
        ['logs', '操作审计日志'],
      ].map(function (x) {
        return '<button type="button" class="a-subtab' + (state.systemSub === x[0] ? ' is-on' : '') + '" data-ssub="' + x[0] + '">' + x[1] + '</button>';
      }).join('') +
    '</div>';

    if (state.systemSub === 'notice') {
      var sn = state.siteNotice || {};
      var snTone = (sn.tone === 'warn' || sn.tone === 'alert') ? sn.tone : 'info';
      var snTag = sn.tag || '全站公告';
      var snText = sn.text || '';
      var snLink = safeUrl(sn.link || '');
      var snLinkText = sn.link_text || '';
      return subNav +
        '<form class="a-card" id="siteNoticeForm">' +
          '<h2>全站顶部通栏公告 <span>首页 / 数据中心 / 同屏直播 / 牛币中心 / 考试中心顶部同步展示 · 保存后立即生效</span></h2>' +
          '<div class="a-field">' +
            '<label>实时效果预览</label>' +
            '<div id="siteNoticePreview" class="a-site-notice-preview is-' + esc(snTone) + '">' +
              '<span class="a-sn-tag" id="snPrevTag">' + esc(snTag) + '</span>' +
              '<span class="a-sn-text" id="snPrevText">' + esc(snText || '（填写公告正文后此处将实时预览顶部横幅效果）') + '</span>' +
              '<span class="a-sn-link" id="snPrevLink"' + (snLink ? '' : ' hidden') + '>' + esc(snLinkText || '查看详情') + ' →</span>' +
            '</div>' +
          '</div>' +
          '<div class="a-grid-2">' +
            '<div class="a-field"><label class="a-chk"><input type="checkbox" name="enabled"' + (sn.enabled ? ' checked' : '') + '><span>开启全站顶部公告</span></label></div>' +
            '<div class="a-field"><label class="a-chk"><input type="checkbox" name="dismissible"' + (sn.dismissible !== false ? ' checked' : '') + '><span>允许访客点 × 关闭（公告更新后自动重新显示）</span></label></div>' +
          '</div>' +
          '<div class="a-grid-2">' +
            '<div class="a-field"><label>公告级别样式</label>' +
              '<select class="a-sel" name="tone">' +
                '<option value="info"' + (snTone === 'info' ? ' selected' : '') + '>普通通知（浅蓝）</option>' +
                '<option value="warn"' + (snTone === 'warn' ? ' selected' : '') + '>维护 / 数据说明（暖琥珀）</option>' +
                '<option value="alert"' + (snTone === 'alert' ? ' selected' : '') + '>重要告警（浅红）</option>' +
              '</select>' +
            '</div>' +
            '<div class="a-field"><label>左侧标签（最多 20 字）</label><input class="a-inp" name="tag" maxlength="20" value="' + esc(snTag) + '" placeholder="维护说明 / 系统公告"></div>' +
          '</div>' +
          '<div class="a-field"><label>公告正文（最多 240 字，开启时必填）</label>' +
            '<textarea class="a-inp" name="text" rows="3" maxlength="240" placeholder="例如：12月23日 19:42 至 12月24日 06:00 因服务器配置同步异常，该时段虎牙实时弹幕与礼物数据未能采集，现已恢复正常。">' + esc(snText) + '</textarea>' +
          '</div>' +
          '<div class="a-grid-2">' +
            '<div class="a-field"><label>跳转链接（选填，仅支持 /、# 或 http(s)://）</label><input class="a-inp" name="link" maxlength="120" value="' + esc(sn.link || '') + '" placeholder="例如：/data 或 https://..."></div>' +
            '<div class="a-field"><label>链接按钮文案（选填，最多 24 字）</label><input class="a-inp" name="link_text" maxlength="24" value="' + esc(snLinkText) + '" placeholder="查看详情"></div>' +
          '</div>' +
          '<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-top:6px">' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
              '<button type="submit" class="a-btn a-btn-primary">保存并立即生效</button>' +
              (sn.enabled ? '<button type="button" class="a-btn a-btn-soft" id="btnDisableSiteNotice">一键关闭公告</button>' : '') +
            '</div>' +
            (sn.updated_at ? ('<span style="font-size:12px;color:var(--muted)">最近更新：' + esc(fmtTime(sn.updated_at)) + (sn.updated_by ? (' · ' + esc(sn.updated_by)) : '') + '</span>') : '') +
          '</div>' +
        '</form>';
    }

    if (state.systemSub === 'contributors') {
      var ed = state.editingContributor;
      var isEdit = Boolean(ed && ed.id);
      var curAv = isEdit && !state.contribClearAvatar ? safeUrl(ed.avatar_url) : '';
      return subNav +
        '<form class="a-card" id="contributorForm">' +
          '<h2>' + (isEdit ? ('编辑贡献者：' + esc(ed.name)) : '新增 / 覆盖贡献者') + '</h2>' +
          '<div class="a-grid-2">' +
            '<div class="a-field"><label>显示名称 *</label><input class="a-inp" name="name" required maxlength="32" value="' + esc(ed ? ed.name : '') + '"></div>' +
            '<div class="a-field"><label>角色标签</label><input class="a-inp" name="role" maxlength="40" value="' + esc(ed ? (ed.role || '') : '') + '" placeholder="B站切片 / 素材提供 / 社区运营"></div>' +
          '</div>' +
          '<div class="a-grid-2">' +
            '<div class="a-field"><label>主页链接（选填）</label><input class="a-inp" name="link_url" maxlength="500" value="' + esc(ed ? (ed.link_url || '') : '') + '"></div>' +
            '<div class="a-field"><label>按钮文案</label><input class="a-inp" name="link_label" maxlength="20" value="' + esc(ed ? (ed.link_label || '') : '') + '"></div>' +
          '</div>' +
          '<div class="a-grid-2">' +
            '<div class="a-field"><label>第二链接（选填）</label><input class="a-inp" name="link_url_2" maxlength="500" value="' + esc(ed ? (ed.link_url_2 || '') : '') + '"></div>' +
            '<div class="a-field"><label>第二按钮文案</label><input class="a-inp" name="link_label_2" maxlength="20" value="' + esc(ed ? (ed.link_label_2 || '') : '') + '"></div>' +
          '</div>' +
          '<div class="a-grid-2">' +
            '<div class="a-field"><label>GitHub 用户名（选填）</label><input class="a-inp" name="github" maxlength="39" value="' + esc(ed ? (ed.github || '') : '') + '"></div>' +
            '<div class="a-field"><label>排序权重</label><input class="a-inp" type="number" name="sort_order" min="-999" max="9999" value="' + esc(ed && ed.sort_order != null ? ed.sort_order : 100) + '"></div>' +
          '</div>' +
          '<div class="a-field"><label>一句话说明</label><input class="a-inp" name="note" maxlength="200" value="' + esc(ed ? (ed.note || '') : '') + '"></div>' +
          '<div class="a-grid-2">' +
            '<div class="a-field"><label>自定义头像（选填）</label><input class="a-inp" type="file" name="avatar_file" accept="image/png,image/jpeg,image/webp,image/gif">' +
              (curAv ? '<div class="a-contrib-av-preview"><img src="' + esc(curAv) + '" alt=""><button type="button" class="a-btn a-btn-soft a-btn-sm" id="btnClearContribAv">清除</button></div>' : '') +
            '</div>' +
            '<div class="a-field"><label class="a-chk" style="margin-top:24px"><input type="checkbox" name="hidden"' + (ed && ed.hidden ? ' checked' : '') + '><span>前台隐藏此人</span></label></div>' +
          '</div>' +
          '<div style="display:flex;gap:8px"><button type="submit" class="a-btn a-btn-primary">' + (isEdit ? '保存修改' : '添加到贡献榜') + '</button>' +
            (ed ? '<button type="button" class="a-btn a-btn-soft" id="btnCancelContribEdit">取消</button>' : '') + '</div>' +
        '</form>' +
        '<div class="a-card"><h2>后台录入 / 覆盖名单 <span>' + state.contributors.length + '</span></h2>' +
          (state.contributors.length
            ? '<div class="a-list">' + state.contributors.map(function (c) {
                var av = safeUrl(c.avatar_url) || (c.github ? ('/api/gh-avatar/' + encodeURIComponent(c.github)) : '/assets/logo.png');
                return '<div class="a-item"><img class="a-contrib-av" src="' + esc(av) + '" alt="" loading="lazy">' +
                  '<div class="a-item-main"><div class="a-item-head"><b>' + esc(c.name) + '</b><span class="a-chip">' + esc(c.role || '社区共建者') + '</span><span class="a-chip">权重 ' + esc(c.sort_order) + '</span>' + (c.hidden ? '<span class="a-chip is-danger">已隐藏</span>' : '') + '</div>' +
                  (c.note ? '<div class="a-item-sub">' + esc(c.note) + '</div>' : '') + '</div>' +
                  '<div class="a-item-acts">' +
                    '<button type="button" class="a-btn a-btn-soft a-btn-sm" data-contrib-edit="' + c.id + '">编辑</button>' +
                    '<button type="button" class="a-btn a-btn-soft a-btn-sm" data-contrib-toggle="' + c.id + '|' + (c.hidden ? '0' : '1') + '">' + (c.hidden ? '显示' : '隐藏') + '</button>' +
                    '<button type="button" class="a-btn a-btn-danger a-btn-sm" data-contrib-del="' + c.id + '">删除</button>' +
                  '</div></div>';
              }).join('') + '</div>'
            : '<div class="a-empty">暂无手动录入贡献者</div>') +
        '</div>' +
        '<div class="a-card"><h2>前台实时贡献榜预览 <span>' + state.liveContributors.length + ' 人</span></h2>' +
          '<div class="a-list">' + state.liveContributors.map(function (c, idx) {
            return '<div class="a-item"><img class="a-contrib-av" src="' + esc(safeUrl(c.avatar_proxy) || '/assets/logo.png') + '" alt="" loading="lazy">' +
              '<div class="a-item-main"><div class="a-item-head"><span class="a-chip">#' + (idx + 1) + '</span><b>' + esc(c.name) + '</b><span class="a-chip">' + esc(c.role || '社区共建者') + '</span></div>' +
              (c.note ? '<div class="a-item-sub">' + esc(c.note) + '</div>' : '') + '</div>' +
              '<div class="a-item-acts"><button type="button" class="a-btn a-btn-soft a-btn-sm" data-contrib-prefill="' + idx + '">带入编辑</button></div></div>';
          }).join('') + '</div>' +
        '</div>';
    }

    if (state.systemSub === 'privacy') {
      var policy = state.privacyPolicy === 'bound_members' ? 'bound_members' : 'admin_only';
      var st = state.privacyStats || {};
      var pg = state.membersPagination || { page: 1, limit: 30, total: 0, total_pages: 1 };
      var hiddenUids = (state.pending && Array.isArray(state.pending.hidden_uids)) ? state.pending.hidden_uids : [];
      var lbLabel = { anonymous: '匿名隐藏', masked: '脱敏昵称', public: '公开昵称' };
      return subNav +
        '<form class="a-card" id="privacyPolicyForm">' +
          '<h2>全站流水隐私策略开关</h2>' +
          '<div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px">' +
            '<label class="a-chk"><input type="radio" name="policy" value="admin_only"' + (policy === 'admin_only' ? ' checked' : '') + '><span><b>方案 C · 严格无流水（默认）</b> — 仅管理员可见主播流水字段</span></label>' +
            '<label class="a-chk"><input type="radio" name="policy" value="bound_members"' + (policy === 'bound_members' ? ' checked' : '') + '><span><b>方案 B · 已绑虎牙水友可见流水</b> — 已绑定虎牙且未停用水友可见</span></label>' +
          '</div>' +
          '<button type="submit" class="a-btn a-btn-primary a-btn-sm">保存隐私策略</button>' +
        '</form>' +
        '<div class="a-card"><h2>水友隐私隐藏 UID 名单 <span>' + hiddenUids.length + '</span></h2>' +
          '<form class="a-filter-bar" id="hideUidForm">' +
            '<input class="a-inp" name="uid" required placeholder="输入虎牙数字 UID">' +
            '<input class="a-inp" name="reason" placeholder="备注原因（默认：本人隐私隐藏申请）">' +
            '<button type="submit" class="a-btn a-btn-primary a-btn-sm">加入隐藏</button>' +
          '</form>' +
          (hiddenUids.length
            ? '<div class="a-list">' + hiddenUids.map(function (h) {
                return '<div class="a-item"><div class="a-item-main"><div class="a-item-head"><span class="a-chip is-hot">UID ' + esc(h.uid) + '</span><b>' + esc(h.nick || '') + '</b><span>' + esc(h.added_by) + ' · ' + fmtTime(h.created_at) + '</span></div><div class="a-item-sub">' + esc(h.reason) + '</div></div>' +
                  '<div class="a-item-acts"><button type="button" class="a-btn a-btn-soft a-btn-sm" data-unhide-uid="' + esc(h.uid) + '">取消隐藏</button></div></div>';
              }).join('') + '</div>'
            : '<div class="a-empty">暂无隐私隐藏记录</div>') +
        '</div>' +
        '<div class="a-card"><h2>注册水友账号巡检 <span>共 ' + esc(pg.total || 0) + ' 个</span></h2>' +
          '<div class="a-member-stats">' +
            '<div>注册总数<strong>' + esc(st.total_members || 0) + '</strong></div>' +
            '<div>已绑虎牙<strong>' + esc(st.bound_members || 0) + '</strong></div>' +
            '<div>公开档案<strong>' + esc(st.public_profiles || 0) + '</strong></div>' +
            '<div>已停用<strong>' + esc(st.disabled_members || 0) + '</strong></div>' +
          '</div>' +
          '<form class="a-filter-bar" id="memberSearchForm">' +
            '<input class="a-inp" name="q" value="' + esc(state.membersQuery) + '" placeholder="搜用户名 / 昵称 / 虎牙 UID">' +
            '<select class="a-sel" name="bound"><option value="all"' + (state.membersBound === 'all' ? ' selected' : '') + '>全部绑定状态</option><option value="yes"' + (state.membersBound === 'yes' ? ' selected' : '') + '>已绑虎牙</option><option value="no"' + (state.membersBound === 'no' ? ' selected' : '') + '>未绑虎牙</option></select>' +
            '<button type="submit" class="a-btn a-btn-primary a-btn-sm">筛选</button>' +
          '</form>' +
          '<div class="a-table-wrap"><table class="a-table"><thead><tr><th>ID</th><th>账号</th><th>绑定虎牙</th><th>隐私</th><th>状态</th><th>操作</th></tr></thead><tbody>' +
            (state.members.length
              ? state.members.map(function (m) {
                  return '<tr><td>#' + m.id + '</td><td><b>' + esc(m.display_name || m.username) + '</b><div class="a-item-sub">@' + esc(m.username) + '</div></td>' +
                    '<td>' + (m.huya_uid ? ('<b>' + esc(m.huya_nick || '虎牙水友') + '</b><div class="a-item-sub">UID ' + esc(m.huya_uid) + '</div>') : '未绑定') + '</td>' +
                    '<td><span class="a-chip">' + esc(lbLabel[m.leaderboard_visibility] || '匿名') + '</span></td>' +
                    '<td><span class="a-chip ' + (m.disabled ? 'is-danger' : 'is-ok') + '">' + (m.disabled ? '已停用' : '正常') + '</span></td>' +
                    '<td><button type="button" class="a-btn ' + (m.disabled ? 'a-btn-ok' : 'a-btn-danger') + ' a-btn-sm" data-member-toggle="' + m.id + '|' + (m.disabled ? '0' : '1') + '">' + (m.disabled ? '启用' : '停用') + '</button>' +
                      (m.huya_uid ? ' <button type="button" class="a-btn a-btn-soft a-btn-sm" data-member-unbind="' + m.id + '|' + esc(m.huya_uid) + '">强制解绑</button>' : '') + '</td></tr>';
                }).join('')
              : '<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:18px">暂无匹配水友</td></tr>') +
          '</tbody></table></div>' +
          '<div class="a-pagination"><span>第 ' + pg.page + ' / ' + pg.total_pages + ' 页</span><div style="display:flex;gap:6px">' +
            '<button type="button" class="a-btn a-btn-soft a-btn-sm" data-member-page="' + Math.max(1, pg.page - 1) + '"' + (pg.page <= 1 ? ' disabled' : '') + '>上一页</button>' +
            '<button type="button" class="a-btn a-btn-soft a-btn-sm" data-member-page="' + Math.min(pg.total_pages, pg.page + 1) + '"' + (pg.page >= pg.total_pages ? ' disabled' : '') + '>下一页</button>' +
          '</div></div>' +
        '</div>';
    }

    if (state.systemSub === 'users') {
      var starChecks = '<label class="a-chk"><input type="checkbox" name="stars" value="*"> 全部主播站</label>' +
        state.stars.map(function (s) {
          return '<label class="a-chk"><input type="checkbox" name="stars" value="' + esc(s.slug) + '"> ' + esc(s.name.replace(/【牛牛】/g, '')) + '</label>';
        }).join('');
      return subNav +
        '<div class="a-grid-2">' +
          '<form class="a-card" id="newAdminForm">' +
            '<h2>新建管理员账号 <span>支持多位总站长与分站管理员</span></h2>' +
            '<div class="a-grid-2">' +
              '<div class="a-field"><label>登录用户名 *</label><input class="a-inp" name="username" required minlength="3" maxlength="32"></div>' +
              '<div class="a-field"><label>显示称呼</label><input class="a-inp" name="display_name" maxlength="32"></div>' +
            '</div>' +
            '<div class="a-grid-2">' +
              '<div class="a-field"><label>初始密码 *（≥ 6 位）</label><input class="a-inp" name="password" required minlength="6"></div>' +
              '<div class="a-field"><label>角色</label><select class="a-sel" name="role"><option value="editor">分站管理员（仅下架/发布，不可物理删除）</option><option value="super_admin">总站长（全站最高权限）</option></select></div>' +
            '</div>' +
            '<div class="a-field"><label>负责站点（分站管理员生效）</label><div class="a-check-grid">' + starChecks + '</div></div>' +
            '<button type="submit" class="a-btn a-btn-primary">创建账号</button>' +
          '</form>' +
          '<div class="a-card"><h2>已有管理员账号 <span>' + state.users.length + ' 个</span></h2><div class="a-list">' +
            state.users.map(function (u) {
              var scope = u.role === 'super_admin' ? '全站最高权限' : (u.allowed_stars.indexOf('*') >= 0 ? '全部主播站' : (u.allowed_stars.map(starNameOf).join('、') || '未分配'));
              return '<div class="a-item"><div class="a-item-main">' +
                '<div class="a-item-head"><b>' + esc(u.display_name) + '</b><span class="a-chip">' + esc(u.username) + '</span><span class="a-chip ' + (u.role === 'super_admin' ? 'is-hot' : '') + '">' + (u.role === 'super_admin' ? '总站长' : '分站管理员') + '</span>' + (u.disabled ? '<span class="a-chip is-danger">已停用</span>' : '') + '</div>' +
                '<div class="a-item-sub">范围：' + esc(scope) + ' · 最近登录：' + fmtTime(u.last_login_at) + '</div>' +
              '</div>' +
              (u.id !== state.admin.id
                ? '<div class="a-item-acts">' +
                    '<button type="button" class="a-btn a-btn-soft a-btn-sm" data-toggle-user="' + u.id + '|' + (u.disabled ? '0' : '1') + '">' + (u.disabled ? '启用' : '停用') + '</button>' +
                    '<button type="button" class="a-btn a-btn-soft a-btn-sm" data-reset-pw="' + u.id + '">改密</button>' +
                  '</div>'
                : '<span class="a-chip is-ok">当前登录</span>') +
              '</div>';
            }).join('') +
          '</div></div>' +
        '</div>';
    }

    // 审计日志
    var lpg = state.logsPagination || { page: 1, limit: 40, total: 0, total_pages: 1 };
    return subNav +
      '<div class="a-card"><h2>全站操作审计日志 <span>共 ' + esc(lpg.total || 0) + ' 条（记录每次删改、下架与 UP 主变更）</span></h2>' +
        '<form class="a-filter-bar" id="logsFilterForm">' +
          '<select class="a-sel" name="admin_id">' +
            '<option value="">全部管理员</option>' +
            state.users.map(function (u) {
              return '<option value="' + u.id + '"' + (String(state.logsAdminId) === String(u.id) ? ' selected' : '') + '>' + esc(u.display_name || u.username) + ' (' + (u.role === 'super_admin' ? '总站长' : '分站') + ')</option>';
            }).join('') +
          '</select>' +
          '<input class="a-inp" name="action" value="' + esc(state.logsAction) + '" placeholder="按动作筛选，如 delete / batch / sync_bili">' +
          '<button type="submit" class="a-btn a-btn-primary a-btn-sm">筛选日志</button>' +
        '</form>' +
        (state.logs.length
          ? '<div class="a-list">' + state.logs.map(function (l) {
              return '<div class="a-item"><div class="a-item-main">' +
                '<div class="a-item-head"><b>' + esc(l.admin_name) + '</b><span class="a-chip">' + esc(l.action) + '</span><span>' + fmtTime(l.created_at) + '</span></div>' +
                '<div class="a-item-sub">' + esc(l.detail) + '</div>' +
              '</div></div>';
            }).join('') + '</div>'
          : '<div class="a-empty">暂无匹配的操作日志</div>') +
        '<div class="a-pagination"><span>第 ' + lpg.page + ' / ' + lpg.total_pages + ' 页</span><div style="display:flex;gap:6px">' +
          '<button type="button" class="a-btn a-btn-soft a-btn-sm" data-log-page="' + Math.max(1, lpg.page - 1) + '"' + (lpg.page <= 1 ? ' disabled' : '') + '>上一页</button>' +
          '<button type="button" class="a-btn a-btn-soft a-btn-sm" data-log-page="' + Math.min(lpg.total_pages, lpg.page + 1) + '"' + (lpg.page >= lpg.total_pages ? ' disabled' : '') + '>下一页</button>' +
        '</div></div>' +
      '</div>';
  }

  // ---------- 主骨架渲染 ----------
  function renderApp() {
    var isSuper = isSuperAdmin();
    var riskCount = state.bili.ups.filter(function (u) { return u.last_status === 'risk_blocked'; }).length;
    var tabMeta = {
      overview: { title: '工作台总览', sub: '待审提醒、最新动态与系统健康状态' },
      content: { title: '全站内容管理', sub: '跨站检索、真实服务端分页与批量下架/删除' },
      bili: { title: 'B站定点 UP 主采集', sub: '白名单主页定时扫描（已停用全站关键词盲搜）' },
      stars: { title: '主播档案与分站', sub: '封面照片、简介、公告时间线与人设里程碑' },
      modules: { title: '专项模块管理', sub: '了了小课堂攻略审核与鲤鱼炫每日一曲曲库' },
      system: { title: '社区与系统设置', sub: '贡献榜、隐私策略、水友与管理员账号及操作审计' },
    };
    var activeTab = (!isSuper && (state.tab === 'bili' || state.tab === 'modules' || state.tab === 'system')) ? 'overview' : state.tab;
    var curMeta = tabMeta[activeTab] || tabMeta.overview;

    var mainBody = '';
    if (activeTab === 'overview') mainBody = renderOverviewTab();
    else if (activeTab === 'content') mainBody = renderContentTab();
    else if (activeTab === 'bili') mainBody = renderBiliTab();
    else if (activeTab === 'stars') mainBody = renderStarsTab();
    else if (activeTab === 'modules') mainBody = renderModulesTab();
    else mainBody = renderSystemTab();

    root.innerHTML =
      '<div class="a-shell' + (state.navOpen ? ' is-nav-open' : '') + '">' +
        '<div class="a-side-backdrop" id="sideBackdrop"></div>' +
        '<aside class="a-side" aria-label="后台导航">' +
          '<div class="a-side-brand">' +
            '<img src="/assets/logo.png" alt="牛牛宇宙">' +
            '<div><strong>牛牛宇宙后台</strong><small>' + (isSuper ? '总站长工作台' : '分站协作工作台') + '</small></div>' +
            '<button type="button" class="a-btn a-btn-soft a-btn-sm a-side-close" id="btnSideClose" aria-label="关闭导航"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" width="14" height="14" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg></button>' +
          '</div>' +
          '<div class="a-nav-group">' +
            '<div class="a-nav-label">日常治理</div>' +
            '<button type="button" class="a-nav-btn' + (activeTab === 'overview' ? ' is-on' : '') + '" data-nav="overview"><span class="a-nav-btn-left">工作台总览</span>' + (state.pending.total ? '<span class="a-badge">' + state.pending.total + '</span>' : '') + '</button>' +
            '<button type="button" class="a-nav-btn' + (activeTab === 'content' ? ' is-on' : '') + '" data-nav="content"><span class="a-nav-btn-left">全站内容管理</span></button>' +
            '<button type="button" class="a-nav-btn' + (activeTab === 'stars' ? ' is-on' : '') + '" data-nav="stars"><span class="a-nav-btn-left">主播档案与分站</span></button>' +
          '</div>' +
          (isSuper
            ? '<div class="a-nav-group">' +
                '<div class="a-nav-label">总站长专属</div>' +
                '<button type="button" class="a-nav-btn' + (activeTab === 'bili' ? ' is-on' : '') + '" data-nav="bili"><span class="a-nav-btn-left">B站 UP 主采集</span>' + (riskCount ? '<span class="a-badge is-warn">风控 ' + riskCount + '</span>' : '') + '</button>' +
                '<button type="button" class="a-nav-btn' + (activeTab === 'modules' ? ' is-on' : '') + '" data-nav="modules"><span class="a-nav-btn-left">专项模块管理</span></button>' +
                '<button type="button" class="a-nav-btn' + (activeTab === 'system' ? ' is-on' : '') + '" data-nav="system"><span class="a-nav-btn-left">社区与系统设置</span></button>' +
              '</div>'
            : '') +
          '<div class="a-side-foot">' +
            '<a class="a-side-link" href="/" target="_blank" rel="noopener noreferrer">宇宙首页 <span>↗</span></a>' +
            '<a class="a-side-link" href="/data" target="_blank" rel="noopener noreferrer">实时数据中心 <span>↗</span></a>' +
            '<a class="a-side-link" href="/live-wall" target="_blank" rel="noopener noreferrer">同屏直播 <span>↗</span></a>' +
            '<a class="a-side-link" href="/wallet" target="_blank" rel="noopener noreferrer">牛币中心 <span>↗</span></a>' +
            '<a class="a-side-link" href="/exam" target="_blank" rel="noopener noreferrer">居民认证考试 <span>↗</span></a>' +
            '<a class="a-side-link" href="/coin-admin" target="_blank" rel="noopener noreferrer">牛币运营中心 <span>↗</span></a>' +
          '</div>' +
        '</aside>' +
        '<div class="a-main-col">' +
          '<header class="a-top">' +
            '<div class="a-top-left">' +
              '<button type="button" class="a-btn a-btn-soft a-btn-sm a-menu-btn" id="btnSideOpen" aria-label="打开导航"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" width="14" height="14" style="vertical-align:-2px;margin-right:4px" aria-hidden="true"><path d="M2.5 4.2h11M2.5 8h11M2.5 11.8h11"/></svg><span>菜单</span></button>' +
              '<div><h1 class="a-page-title">' + esc(curMeta.title) + '</h1><div class="a-page-sub">' + esc(curMeta.sub) + '</div></div>' +
            '</div>' +
            '<div class="a-top-right">' +
              '<span class="a-role-pill' + (isSuper ? ' is-super' : '') + '">' + (isSuper ? '总站长' : '分站管理员') + ' · ' + esc(state.admin.display_name) + '</span>' +
              '<button type="button" class="a-btn a-btn-soft a-btn-sm" id="btnAdminTheme" title="切换昼夜主题" aria-label="切换昼夜主题" style="padding:0 9px;display:inline-flex;align-items:center;justify-content:center"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path fill="currentColor" d="M12 3a9 9 0 0 0 0 18Z"/></svg></button>' +
              '<button type="button" class="a-btn a-btn-soft a-btn-sm" id="btnOpenPw">改密码</button>' +
              '<button type="button" class="a-btn a-btn-soft a-btn-sm" id="btnLogout">退出</button>' +
            '</div>' +
          '</header>' +
          '<main class="a-content">' + mainBody + '</main>' +
        '</div>' +
      '</div>';

    bindEvents();
  }

  // ---------- 事件绑定 ----------
  function bindEvents() {
    var bOpen = document.getElementById('btnSideOpen');
    var bClose = document.getElementById('btnSideClose');
    var backdrop = document.getElementById('sideBackdrop');
    if (bOpen) bOpen.onclick = function () { state.navOpen = true; renderApp(); };
    if (bClose) bClose.onclick = function () { state.navOpen = false; renderApp(); };
    if (backdrop) backdrop.onclick = function () { state.navOpen = false; renderApp(); };

    var bTheme = document.getElementById('btnAdminTheme');
    if (bTheme) {
      bTheme.onclick = function () {
        var modes = ['auto', 'light', 'dark', 'system'];
        var cur = (document.documentElement.dataset && document.documentElement.dataset.homeTheme) || 'auto';
        var next = modes[(modes.indexOf(cur) + 1) % modes.length];
        try { localStorage.setItem('nn-home-theme', next); } catch (e) {}
        var sd = !!(window.matchMedia && window.matchMedia('(prefers-color-scheme:dark)').matches);
        var h = new Date().getHours();
        var isNight = next === 'dark' ? true : next === 'light' ? false : next === 'system' ? sd : (h < 5 || h >= 20);
        if (document.documentElement.dataset) document.documentElement.dataset.homeTheme = next;
        document.documentElement.classList.toggle('night', isNight);
        var tc = document.querySelector('meta[name="theme-color"]');
        if (tc) tc.content = isNight ? '#101b31' : '#f4f5f7';
      };
    }
    var bPw = document.getElementById('btnOpenPw');
    if (bPw && pwDialog) bPw.onclick = function () { pwDialog.showModal(); };
    var bOut = document.getElementById('btnLogout');
    if (bOut) {
      bOut.onclick = async function () {
        await api('/api/admin/logout', { method: 'POST', body: '{}' }).catch(function () {});
        state.admin = null;
        renderLogin();
      };
    }

    // 导航切换
    root.querySelectorAll('[data-nav]').forEach(function (b) {
      b.onclick = function () { switchTab(b.getAttribute('data-nav')); };
    });

    // 全站内容管理表单与筛选
    var cf = document.getElementById('contentFilterForm');
    if (cf) {
      cf.onsubmit = function (e) {
        e.preventDefault();
        var fd = new FormData(cf);
        state.content.star = String(fd.get('star') || 'all');
        state.content.status = String(fd.get('status') || 'approved');
        state.content.source = String(fd.get('source') || 'all');
        state.content.q = String(fd.get('q') || '').trim();
        state.content.page = 1;
        loadContent(true);
      };
    }
    var btnResetC = document.getElementById('btnResetContentFilter');
    if (btnResetC) {
      btnResetC.onclick = function () {
        state.content.star = 'all';
        state.content.type = 'all';
        state.content.status = 'approved';
        state.content.source = 'all';
        state.content.up_mid = '';
        state.content.q = '';
        state.content.page = 1;
        loadContent(true);
      };
    }
    var btnClearUpMid = document.getElementById('btnClearUpMid');
    if (btnClearUpMid) {
      btnClearUpMid.onclick = function () {
        state.content.up_mid = '';
        state.content.page = 1;
        loadContent(true);
      };
    }
    var btnToggleCreate = document.getElementById('btnToggleCreate');
    if (btnToggleCreate) {
      btnToggleCreate.onclick = function () {
        state.content.showCreate = !state.content.showCreate;
        renderApp();
      };
    }
    var btnCloseCreate = document.getElementById('btnCloseCreate');
    if (btnCloseCreate) {
      btnCloseCreate.onclick = function () { state.content.showCreate = false; renderApp(); };
    }
    var qcStarSel = document.getElementById('qcStarSel');
    if (qcStarSel) {
      qcStarSel.onchange = function () { state.content.createStar = qcStarSel.value; };
    }
    var qcf = document.getElementById('quickCreateForm');
    if (qcf) {
      qcf.onsubmit = async function (e) {
        e.preventDefault();
        try {
          var fd = new FormData(qcf);
          var slug = String(fd.get('star_slug') || state.content.createStar || (state.stars[0] && state.stars[0].slug) || '');
          var kind = state.content.createKind;
          var routeMap = { clip: 'clips', gallery: 'gallery', meme: 'memes' };
          var payload = {};
          fd.forEach(function (v, k) { if (typeof v === 'string' && k !== 'star_slug') payload[k] = v; });
          var fi = qcf.querySelector('input[type="file"]');
          if (fi && fi.files && fi.files[0]) {
            var b64 = await readFileAsDataUrl(fi.files[0], kind === 'clip' ? { maxDim: 960, quality: 0.80 } : { maxDim: 1600, quality: 0.82 });
            if (kind === 'clip') payload.cover_data = b64;
            else payload.image_data = b64;
          }
          await api('/api/admin/star/' + encodeURIComponent(slug) + '/' + routeMap[kind], {
            method: 'POST', body: JSON.stringify(payload),
          });
          toast('发布成功，已立即上架');
          state.content.showCreate = false;
          await loadContent(true);
        } catch (err) { toast(err.message); }
      };
    }
    var chkAll = document.getElementById('chkSelectAllPage');
    if (chkAll) {
      chkAll.onchange = function () {
        state.content.items.forEach(function (it) {
          var k = it._type + '|' + it.id;
          if (chkAll.checked) state.content.selected[k] = true;
          else delete state.content.selected[k];
        });
        renderApp();
      };
    }
    var btnClearSel = document.getElementById('btnClearSel');
    if (btnClearSel) btnClearSel.onclick = function () { state.content.selected = {}; renderApp(); };

    // B 站 UP 主解析与保存（仅总站长）
    var brf = document.getElementById('biliResolveForm');
    if (brf && isSuperAdmin()) {
      brf.onsubmit = async function (e) {
        e.preventDefault();
        var fd = new FormData(brf);
        var inp = String(fd.get('input') || '').trim();
        if (!inp) return;
        state.bili.resolveInput = inp;
        var btn = document.getElementById('btnBiliResolve');
        if (btn) { btn.disabled = true; btn.textContent = '识别中…'; }
        try {
          var res = await api('/api/admin/bili/ups/resolve', { method: 'POST', body: JSON.stringify({ input: inp }) });
          state.bili.resolveWarning = res.warning || '';
          if (res.mode === 'direct' || res.mode === 'direct_fallback') {
            var u = res.up;
            state.bili.candidates = res.candidates || [];
            state.bili.form.mid = u.mid;
            state.bili.form.name = u.name;
            state.bili.form.face_url = u.face_url || '';
            toast(res.warning ? '已提取 UID，请核对后保存' : ('已识别 UP 主：' + u.name));
          } else {
            state.bili.candidates = res.candidates || [];
            if (!state.bili.candidates.length) toast('未搜到匹配 UP 主，建议直接粘贴主页链接');
          }
          renderApp();
        } catch (err) {
          toast(err.message);
          renderApp();
        }
      };
    }
    var upBindSel = document.getElementById('upBindMode');
    if (upBindSel) {
      upBindSel.onchange = function () {
        var f = document.getElementById('biliUpForm');
        if (f) {
          var fd = new FormData(f);
          state.bili.form.mid = String(fd.get('mid') || '').trim();
          state.bili.form.name = String(fd.get('name') || '').trim();
          state.bili.form.exclude_keywords = String(fd.get('exclude_keywords') || '').trim();
          state.bili.form.note = String(fd.get('note') || '').trim();
          state.bili.form.max_pages = Number(fd.get('max_pages') || 1);
        }
        state.bili.form.bind_mode = upBindSel.value === 'all' ? 'all' : 'single';
        state.bili.form.star_slugs = state.bili.form.bind_mode === 'all' ? ['*'] : [];
        renderApp();
      };
    }
    var buf = document.getElementById('biliUpForm');
    if (buf && isSuperAdmin()) {
      buf.onsubmit = async function (e) {
        e.preventDefault();
        var fd = new FormData(buf);
        var stars = fd.getAll('up_stars').map(String);
        var payload = {
          mid: String(fd.get('mid') || '').trim(),
          name: String(fd.get('name') || '').trim(),
          face_url: state.bili.form.face_url || '',
          bind_mode: String(fd.get('bind_mode') || 'single'),
          star_slugs: stars,
          max_pages: Number(fd.get('max_pages') || 1),
          exclude_keywords: String(fd.get('exclude_keywords') || '').trim(),
          note: String(fd.get('note') || '').trim(),
        };
        try {
          if (state.bili.form.id) {
            await api('/api/admin/bili/ups/' + state.bili.form.id, { method: 'POST', body: JSON.stringify(payload) });
            toast('UP 主配置已更新');
          } else {
            await api('/api/admin/bili/ups', { method: 'POST', body: JSON.stringify(payload) });
            toast('已加入定点采集白名单');
          }
          state.bili.form = { id: 0, mid: '', name: '', face_url: '', bind_mode: 'single', star_slugs: [], max_pages: 1, exclude_keywords: '', note: '', enabled: true };
          state.bili.candidates = [];
          state.bili.resolveInput = '';
          state.bili.resolveWarning = '';
          await loadBiliUps();
        } catch (err) { toast(err.message); }
      };
    }
    var btnCancelUp = document.getElementById('btnCancelUpEdit');
    if (btnCancelUp) {
      btnCancelUp.onclick = function () {
        state.bili.form = { id: 0, mid: '', name: '', face_url: '', bind_mode: 'single', star_slugs: [], max_pages: 1, exclude_keywords: '', note: '', enabled: true };
        renderApp();
      };
    }

    // 主播档案表单
    var covForm = document.getElementById('coverForm');
    if (covForm) {
      covForm.onsubmit = async function (e) {
        e.preventDefault();
        var fi = document.getElementById('coverFileInput');
        if (!fi || !fi.files || !fi.files[0]) { toast('请先选择一张照片'); return; }
        var btn = document.getElementById('btnUploadCover');
        if (btn) { btn.disabled = true; btn.textContent = '上传中…'; }
        try {
          var b64 = await readFileAsDataUrl(fi.files[0], { maxDim: 1600, quality: 0.84 });
          await api('/api/admin/star/' + encodeURIComponent(state.selectedStar) + '/cover', {
            method: 'POST', body: JSON.stringify({ cover_data: b64 }),
          });
          toast('主播照片封面已更新');
          await loadStarDetail(state.selectedStar);
        } catch (err) {
          toast(err.message);
          if (btn) { btn.disabled = false; btn.textContent = '上传并覆盖封面'; }
        }
      };
      var btnResetCov = document.getElementById('btnResetCover');
      if (btnResetCov) {
        btnResetCov.onclick = async function () {
          if (!confirm('恢复为默认封面？')) return;
          try {
            await api('/api/admin/star/' + encodeURIComponent(state.selectedStar) + '/cover', {
              method: 'POST', body: JSON.stringify({ reset: true }),
            });
            toast('已恢复默认封面');
            await loadStarDetail(state.selectedStar);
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
            method: 'POST', body: JSON.stringify({ bio: fd.get('bio'), schedule_text: fd.get('schedule_text') }),
          });
          toast('基础信息已保存');
          await loadStarDetail(state.selectedStar);
        } catch (err) { toast(err.message); }
      };
    }
    var nf = document.getElementById('noticesForm');
    if (nf) {
      var btnAddN = document.getElementById('btnAddNotice');
      if (btnAddN) {
        btnAddN.onclick = function () {
          var box = document.getElementById('noticesRows');
          if (!box) return;
          var d = document.createElement('div');
          d.className = 'a-notice-edit-row';
          d.innerHTML = '<input class="a-inp" data-nf="date" placeholder="12.22"><select class="a-sel" data-nf="kind"><option value="公告">公告</option><option value="活动">活动</option><option value="请假">请假</option></select><input class="a-inp" data-nf="text" placeholder="说明"><input class="a-inp" data-nf="link" placeholder="#/wall"><button type="button" class="a-btn a-btn-danger a-btn-sm" data-del-row>删</button>';
          box.appendChild(d);
        };
      }
      nf.onsubmit = async function (e) {
        e.preventDefault();
        var list = [];
        nf.querySelectorAll('.a-notice-edit-row').forEach(function (r) {
          var text = r.querySelector('[data-nf="text"]').value.trim();
          if (!text) return;
          list.push({
            date: r.querySelector('[data-nf="date"]').value.trim(),
            kind: r.querySelector('[data-nf="kind"]').value,
            text: text,
            link: r.querySelector('[data-nf="link"]').value.trim(),
          });
        });
        try {
          await api('/api/admin/star/' + encodeURIComponent(state.selectedStar) + '/modules', {
            method: 'POST', body: JSON.stringify({ notices: list }),
          });
          toast('公告时间线已保存');
          await loadStarDetail(state.selectedStar);
        } catch (err) { toast(err.message); }
      };
    }
    var amf = document.getElementById('archiveModForm');
    if (amf) {
      var btnAddM = document.getElementById('btnAddMile');
      if (btnAddM) {
        btnAddM.onclick = function () {
          var box = document.getElementById('mileRows');
          if (!box) return;
          var d = document.createElement('div');
          d.className = 'a-mile-edit-row';
          d.innerHTML = '<input class="a-inp" data-mf="year" placeholder="2026"><input class="a-inp" data-mf="date" placeholder="阶段"><input class="a-inp" data-mf="title" placeholder="标题"><input class="a-inp" data-mf="desc" placeholder="描述"><button type="button" class="a-btn a-btn-danger a-btn-sm" data-del-row>删</button>';
          box.appendChild(d);
        };
      }
      amf.onsubmit = async function (e) {
        e.preventDefault();
        var persona = [];
        amf.querySelectorAll('.a-persona-edit-row').forEach(function (r) {
          var title = r.querySelector('[data-pf="title"]').value.trim();
          var desc = r.querySelector('[data-pf="desc"]').value.trim();
          if (!title && !desc) return;
          persona.push({ title: title, desc: desc, quote: r.querySelector('[data-pf="quote"]').value.trim() });
        });
        var milestones = [];
        amf.querySelectorAll('.a-mile-edit-row').forEach(function (r) {
          var title = r.querySelector('[data-mf="title"]').value.trim();
          if (!title) return;
          milestones.push({
            year: r.querySelector('[data-mf="year"]').value.trim(),
            date: r.querySelector('[data-mf="date"]').value.trim(),
            title: title,
            desc: r.querySelector('[data-mf="desc"]').value.trim(),
          });
        });
        try {
          await api('/api/admin/star/' + encodeURIComponent(state.selectedStar) + '/modules', {
            method: 'POST', body: JSON.stringify({ persona: persona, milestones: milestones }),
          });
          toast('档案人设与里程碑已保存');
          await loadStarDetail(state.selectedStar);
        } catch (err) { toast(err.message); }
      };
    }

    // 专项模块：了了攻略授权 + 鲤鱼炫歌曲上传
    var ggf = document.getElementById('guideGrantForm');
    if (ggf && isSuperAdmin()) {
      ggf.onsubmit = async function (e) {
        e.preventDefault();
        var fd = new FormData(ggf);
        try {
          await api('/api/liaoliao/guides', {
            method: 'POST',
            body: JSON.stringify({ action: 'grant', actor: state.guides.actor, username: String(fd.get('username') || '').trim() }),
          });
          toast('已授予攻略管理权限');
          await loadGuides();
        } catch (err) { toast(err.message); }
      };
    }
    var suf = document.getElementById('songUploadForm');
    if (suf && isSuperAdmin()) {
      suf.onsubmit = async function (e) {
        e.preventDefault();
        var fd = new FormData(suf);
        var fi = suf.querySelector('input[type="file"]');
        var f = fi && fi.files && fi.files[0];
        if (!f) { toast('请选择 MP3 文件'); return; }
        if (f.size > 8 * 1024 * 1024) { toast('MP3 大小不能超过 8MB'); return; }
        var btn = document.getElementById('btnUploadSong');
        if (btn) { btn.disabled = true; btn.textContent = '上传中…'; }
        try {
          var qs = 'title=' + encodeURIComponent(String(fd.get('title') || '').trim()) +
            '&artist=' + encodeURIComponent(String(fd.get('artist') || '').trim()) +
            '&date=' + encodeURIComponent(String(fd.get('date') || '').trim());
          var resp = await fetch('/api/admin/star/liyuxuan/songs?' + qs, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'audio/mpeg' },
            body: f,
          });
          var j = await resp.json().catch(function () { return {}; });
          if (!resp.ok) throw new Error(j.error || '上传失败');
          toast('歌曲上传成功');
          await loadSongs();
        } catch (err) {
          toast(err.message);
          if (btn) { btn.disabled = false; btn.textContent = '上传音频'; }
        }
      };
    }

    // 系统与社区表单
    var ctf = document.getElementById('contributorForm');
    if (ctf && isSuperAdmin()) {
      var bClrAv = document.getElementById('btnClearContribAv');
      if (bClrAv) bClrAv.onclick = function () { state.contribClearAvatar = true; renderApp(); };
      var bCanEd = document.getElementById('btnCancelContribEdit');
      if (bCanEd) bCanEd.onclick = function () { state.editingContributor = null; state.contribClearAvatar = false; renderApp(); };
      ctf.onsubmit = async function (e) {
        e.preventDefault();
        try {
          var fd = new FormData(ctf);
          var payload = {
            name: String(fd.get('name') || '').trim(),
            role: String(fd.get('role') || '').trim(),
            link_url: String(fd.get('link_url') || '').trim(),
            link_label: String(fd.get('link_label') || '').trim(),
            link_url_2: String(fd.get('link_url_2') || '').trim(),
            link_label_2: String(fd.get('link_label_2') || '').trim(),
            github: String(fd.get('github') || '').trim(),
            sort_order: Number(fd.get('sort_order') || 100),
            note: String(fd.get('note') || '').trim(),
            hidden: Boolean(ctf.querySelector('input[name="hidden"]').checked),
          };
          var fi = ctf.querySelector('input[name="avatar_file"]');
          if (fi && fi.files && fi.files[0]) payload.avatar_data = await readFileAsDataUrl(fi.files[0], { maxDim: 512, quality: 0.84 });
          else if (state.contribClearAvatar) payload.clear_avatar = true;
          var ed = state.editingContributor;
          if (ed && ed.id) await api('/api/admin/contributors/' + ed.id, { method: 'POST', body: JSON.stringify(payload) });
          else await api('/api/admin/contributors', { method: 'POST', body: JSON.stringify(payload) });
          state.editingContributor = null;
          state.contribClearAvatar = false;
          toast('贡献榜已更新');
          await loadSystemTab();
        } catch (err) { toast(err.message); }
      };
    }

    var snf = document.getElementById('siteNoticeForm');
    if (snf && isSuperAdmin()) {
      var syncNoticePreview = function () {
        var prev = document.getElementById('siteNoticePreview');
        var pTag = document.getElementById('snPrevTag');
        var pText = document.getElementById('snPrevText');
        var pLink = document.getElementById('snPrevLink');
        if (!prev || !pTag || !pText || !pLink) return;
        var fd = new FormData(snf);
        var tone = String(fd.get('tone') || 'info');
        if (tone !== 'warn' && tone !== 'alert') tone = 'info';
        prev.className = 'a-site-notice-preview is-' + tone;
        pTag.textContent = String(fd.get('tag') || '').trim() || '全站公告';
        pText.textContent = String(fd.get('text') || '').trim() || '（填写公告正文后此处将实时预览顶部横幅效果）';
        var linkVal = String(fd.get('link') || '').trim();
        if (linkVal) {
          pLink.hidden = false;
          pLink.textContent = (String(fd.get('link_text') || '').trim() || '查看详情') + ' →';
        } else {
          pLink.hidden = true;
        }
      };
      snf.addEventListener('input', syncNoticePreview);
      snf.addEventListener('change', syncNoticePreview);
      snf.onsubmit = async function (e) {
        e.preventDefault();
        var fd = new FormData(snf);
        try {
          var r = await api('/api/admin/site-notice', {
            method: 'POST',
            body: JSON.stringify({
              enabled: fd.get('enabled') === 'on',
              dismissible: fd.get('dismissible') === 'on',
              tone: fd.get('tone'),
              tag: fd.get('tag'),
              text: fd.get('text'),
              link: fd.get('link'),
              link_text: fd.get('link_text'),
            }),
          });
          if (r && r.notice) state.siteNotice = r.notice;
          toast(state.siteNotice.enabled ? '全站顶部公告已发布' : '全站顶部公告已关闭');
          renderApp();
        } catch (err) { toast(err.message); }
      };
      var btnDis = document.getElementById('btnDisableSiteNotice');
      if (btnDis) {
        btnDis.onclick = async function () {
          try {
            var cur = state.siteNotice || {};
            var r = await api('/api/admin/site-notice', {
              method: 'POST',
              body: JSON.stringify({
                enabled: false,
                dismissible: cur.dismissible !== false,
                tone: cur.tone || 'info',
                tag: cur.tag || '全站公告',
                text: cur.text || '',
                link: cur.link || '',
                link_text: cur.link_text || '',
              }),
            });
            if (r && r.notice) state.siteNotice = r.notice;
            toast('全站顶部公告已关闭');
            renderApp();
          } catch (err) { toast(err.message); }
        };
      }
    }

    var ppf = document.getElementById('privacyPolicyForm');
    if (ppf && isSuperAdmin()) {
      ppf.onsubmit = async function (e) {
        e.preventDefault();
        var fd = new FormData(ppf);
        try {
          var r = await api('/api/admin/privacy/policy', { method: 'POST', body: JSON.stringify({ policy: fd.get('policy') }) });
          state.privacyPolicy = r.policy || state.privacyPolicy;
          toast('全站流水隐私策略已生效');
          renderApp();
        } catch (err) { toast(err.message); }
      };
    }
    var huf = document.getElementById('hideUidForm');
    if (huf && isSuperAdmin()) {
      huf.onsubmit = async function (e) {
        e.preventDefault();
        var fd = new FormData(huf);
        try {
          await api('/api/admin/privacy/hidden-uids', {
            method: 'POST', body: JSON.stringify({ uid: fd.get('uid'), reason: fd.get('reason') }),
          });
          toast('已加入隐私隐藏名单');
          await loadSystemTab();
        } catch (err) { toast(err.message); }
      };
    }
    var msf = document.getElementById('memberSearchForm');
    if (msf && isSuperAdmin()) {
      msf.onsubmit = function (e) {
        e.preventDefault();
        var fd = new FormData(msf);
        state.membersQuery = String(fd.get('q') || '').trim();
        state.membersBound = String(fd.get('bound') || 'all');
        state.membersPage = 1;
        loadSystemTab();
      };
    }
    var naf = document.getElementById('newAdminForm');
    if (naf && isSuperAdmin()) {
      naf.onsubmit = async function (e) {
        e.preventDefault();
        var fd = new FormData(naf);
        try {
          await api('/api/admin/users', {
            method: 'POST',
            body: JSON.stringify({
              username: fd.get('username'),
              display_name: fd.get('display_name'),
              password: fd.get('password'),
              role: fd.get('role'),
              allowed_stars: fd.getAll('stars'),
            }),
          });
          toast('管理员账号创建成功');
          await loadSystemTab();
        } catch (err) { toast(err.message); }
      };
    }
    var lff = document.getElementById('logsFilterForm');
    if (lff && isSuperAdmin()) {
      lff.onsubmit = function (e) {
        e.preventDefault();
        var fd = new FormData(lff);
        state.logsAdminId = String(fd.get('admin_id') || '');
        state.logsAction = String(fd.get('action') || '').trim();
        state.logsPage = 1;
        loadSystemTab();
      };
    }

    // 统一事件委托
    root.onclick = async function (e) {
      var el = e.target;
      var delRow = el.closest('[data-del-row]');
      if (delRow) { var r = delRow.parentElement; if (r) r.remove(); return; }

      var selItem = el.closest('[data-sel-item]');
      if (selItem) {
        var k = selItem.getAttribute('data-sel-item');
        if (selItem.checked) state.content.selected[k] = true;
        else delete state.content.selected[k];
        renderApp();
        return;
      }

      var ctype = el.closest('[data-ctype]');
      if (ctype) { state.content.type = ctype.getAttribute('data-ctype'); state.content.page = 1; loadContent(true); return; }

      var cpage = el.closest('[data-cpage]');
      if (cpage && !cpage.disabled) { state.content.page = Number(cpage.getAttribute('data-cpage')) || 1; loadContent(true); return; }

      var qckind = el.closest('[data-qckind]');
      if (qckind) { state.content.createKind = qckind.getAttribute('data-qckind'); renderApp(); return; }

      var msub = el.closest('[data-msub]');
      if (msub) {
        state.moduleSub = msub.getAttribute('data-msub');
        if (state.moduleSub === 'songs') loadSongs();
        else if (state.moduleSub === 'exam_reports') loadExamReports();
        else loadGuides();
        return;
      }

      var erfilter = el.closest('[data-erfilter]');
      if (erfilter && isSuperAdmin()) {
        state.examReports.status = erfilter.getAttribute('data-erfilter');
        loadExamReports();
        return;
      }

      var eract = el.closest('[data-eract]');
      if (eract && isSuperAdmin()) {
        var erParts = eract.getAttribute('data-eract').split('|');
        var erId = Number(erParts[0]), erAction = erParts[1];
        if (erAction === 'delete' && !confirm('确定删除这条考题纠错记录吗？')) return;
        try {
          await api('/api/admin/exam/reports/' + erId, { method: 'POST', body: JSON.stringify({ action: erAction }) });
          toast('操作已完成');
          await loadExamReports();
        } catch (err) { toast(err.message); }
        return;
      }

      var ssub = el.closest('[data-ssub]');
      if (ssub) { state.systemSub = ssub.getAttribute('data-ssub'); loadSystemTab(); return; }

      var selStar = el.closest('[data-sel-star]');
      if (selStar) { loadStarDetail(selStar.getAttribute('data-sel-star')); return; }

      // 单条审核 / 下架 / 删除 / 封 IP
      var mod = el.closest('[data-mod]');
      if (mod) {
        var parts = mod.getAttribute('data-mod').split('|');
        var type = parts[0], id = Number(parts[1]), action = parts[2];
        if (action === 'delete' && !confirm('确定彻底物理删除这条内容吗？删除后无法恢复（带 BV 号的切片将自动加入屏蔽名单）。')) return;
        if (action === 'ban_ip_24h' && !confirm('确定下架此内容并全站封禁来源 IP 24 小时？')) return;
        try {
          await api('/api/admin/moderate', { method: 'POST', body: JSON.stringify({ type: type, id: id, action: action }) });
          toast('操作已完成');
          if (state.tab === 'content') await loadContent(false);
          else { await loadOverview(); renderApp(); }
        } catch (err) { toast(err.message); }
        return;
      }

      // 批量操作
      var batch = el.closest('[data-batch]');
      if (batch) {
        var bAct = batch.getAttribute('data-batch');
        var items = Object.keys(state.content.selected)
          .filter(function (k) { return state.content.selected[k]; })
          .map(function (k) { var p = k.split('|'); return { type: p[0], id: Number(p[1]) }; });
        if (!items.length) return;
        var label = bAct === 'delete' ? '彻底物理删除' : (bAct === 'takedown' ? '下架移入回收站' : '恢复上架');
        if (!confirm('确认对已选中的 ' + items.length + ' 条内容执行「' + label + '」吗？')) return;
        try {
          var bRes = await api('/api/admin/content/batch', { method: 'POST', body: JSON.stringify({ action: bAct, items: items }) });
          toast('批量操作完成，共处理 ' + (bRes.affected || 0) + ' 条');
          await loadContent(true);
        } catch (err) { toast(err.message); }
        return;
      }

      // 清理孤儿文件与失效封面缓存
      if (el.closest('#btnCleanupUploads') && isSuperAdmin()) {
        if (!confirm('立即扫描并清理数据库中已无引用的孤儿上传文件及失效 B站封面缓存？')) return;
        try {
          var cl = await api('/api/admin/uploads/cleanup', { method: 'POST', body: '{}' });
          toast('清理完成：移除 ' + (cl.removed || 0) + ' 个文件（含 B站缓存 ' + (cl.bili_cache_removed || 0) + ' 个）');
        } catch (err) { toast(err.message); }
        return;
      }

      // 解封 IP
      var unban = el.closest('[data-unban-ip]');
      if (unban && isSuperAdmin()) {
        try {
          await api('/api/admin/bans/unban', { method: 'POST', body: JSON.stringify({ ip_hash: unban.getAttribute('data-unban-ip') }) });
          toast('已提前解封该 IP');
          await loadOverview();
          renderApp();
        } catch (err) { toast(err.message); }
        return;
      }

      // B 站 UP 主操作（仅总站长）
      var pickUp = el.closest('[data-pick-up]');
      if (pickUp && isSuperAdmin()) {
        var c = state.bili.candidates[Number(pickUp.getAttribute('data-pick-up'))];
        if (c) {
          state.bili.form.mid = c.mid;
          state.bili.form.name = c.name;
          state.bili.form.face_url = c.face_url || '';
          state.bili.candidates = [];
          toast('已选定 UP 主：' + c.name + '，请选择绑定主播后保存');
          renderApp();
        }
        return;
      }
      var syncAll = el.closest('[data-bili-sync]');
      if (syncAll && isSuperAdmin()) {
        syncAll.disabled = true;
        toast('正在按白名单同步 B站 UP 主切片…');
        try {
          var sr = await api('/api/admin/bili/sync', { method: 'POST', body: '{}' });
          toast(sr.empty_watchlist ? '白名单为空，请先添加 UP 主' : ('同步完成：新增 ' + (sr.added || 0) + ' 条，更新 ' + (sr.updated || 0) + ' 条'));
        } catch (err) { toast(err.message); }
        await loadBiliUps();
        return;
      }
      var syncOne = el.closest('[data-bili-sync-up]');
      if (syncOne && isSuperAdmin()) {
        syncOne.disabled = true;
        try {
          var s1 = await api('/api/admin/bili/sync', { method: 'POST', body: JSON.stringify({ up_id: Number(syncOne.getAttribute('data-bili-sync-up')) }) });
          toast('单 UP 主同步完成：新增 ' + (s1.added || 0) + ' 条，更新 ' + (s1.updated || 0) + ' 条');
        } catch (err) { toast(err.message); }
        await loadBiliUps();
        return;
      }
      var viewUpClips = el.closest('[data-view-up-clips]');
      if (viewUpClips) {
        state.content.type = 'clip';
        state.content.star = 'all';
        state.content.status = 'approved';
        state.content.source = 'all';
        state.content.up_mid = viewUpClips.getAttribute('data-view-up-clips');
        state.content.q = '';
        state.content.page = 1;
        state.tab = 'content';
        loadContent(true);
        return;
      }
      var editUp = el.closest('[data-edit-up]');
      if (editUp && isSuperAdmin()) {
        var uid = Number(editUp.getAttribute('data-edit-up'));
        var found = state.bili.ups.find(function (u) { return u.id === uid; });
        if (found) {
          state.bili.form = {
            id: found.id,
            mid: found.mid,
            name: found.name,
            face_url: found.face_url || '',
            bind_mode: found.bind_mode || 'single',
            star_slugs: (found.star_slugs || []).slice(),
            max_pages: Number(found.max_pages) || 1,
            exclude_keywords: found.exclude_keywords || '',
            note: found.note || '',
            enabled: Boolean(found.enabled),
          };
          renderApp();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        return;
      }
      var togUp = el.closest('[data-toggle-up]');
      if (togUp && isSuperAdmin()) {
        var tp = togUp.getAttribute('data-toggle-up').split('|');
        try {
          await api('/api/admin/bili/ups/' + tp[0], { method: 'POST', body: JSON.stringify({ enabled: tp[1] === '1' }) });
          toast(tp[1] === '1' ? '已启用该 UP 主采集' : '已暂停该 UP 主采集');
          await loadBiliUps();
        } catch (err) { toast(err.message); }
        return;
      }
      var delUp = el.closest('[data-del-up]');
      if (delUp && isSuperAdmin()) {
        if (!confirm('确定将此 UP 主移出定时采集白名单？（已入库的历史切片会保留，不会被自动删除）')) return;
        try {
          var dr = await api('/api/admin/bili/ups/' + delUp.getAttribute('data-del-up'), { method: 'DELETE', headers: { 'Content-Type': 'application/json' } });
          toast('已移除 UP 主配置（保留历史切片 ' + (dr.kept_clips || 0) + ' 条）');
          await loadBiliUps();
        } catch (err) { toast(err.message); }
        return;
      }
      var unb = el.closest('[data-unblock-bili]');
      if (unb && isSuperAdmin()) {
        var uparts = unb.getAttribute('data-unblock-bili').split('|');
        try {
          await api('/api/admin/bili/blocked/remove', { method: 'POST', body: JSON.stringify({ star_slug: uparts[0], bvid: uparts[1] }) });
          toast('已解除屏蔽 ' + uparts[1]);
          await loadBiliUps();
        } catch (err) { toast(err.message); }
        return;
      }

      // 了了小课堂攻略
      var gf = el.closest('[data-gfilter]');
      if (gf) { state.guides.filter = gf.getAttribute('data-gfilter'); renderApp(); return; }
      var gtog = el.closest('[data-guide-toggle]');
      if (gtog) {
        var gid = gtog.getAttribute('data-guide-toggle');
        state.guides.expanded[gid] = !state.guides.expanded[gid];
        renderApp();
        return;
      }
      var gact = el.closest('[data-guide-act]');
      if (gact && isSuperAdmin()) {
        var gp = gact.getAttribute('data-guide-act').split('|');
        var ga = gp[0], gId = gp[1], gVer = Number(gp[2]);
        var body = { action: ga, actor: state.guides.actor, id: gId, version: gVer };
        if (ga === 'reject') {
          var fb = prompt('请填写退回原因（最多 300 字）：');
          if (!fb || !fb.trim()) return;
          body.feedback = fb.trim();
        } else if (ga === 'delete' && !confirm('确定彻底删除这篇攻略吗？删除后无法恢复。')) {
          return;
        } else if (ga === 'withdraw' && !confirm('确定将这篇已公开攻略撤回下架吗？')) {
          return;
        }
        try {
          await api('/api/liaoliao/guides', { method: 'POST', body: JSON.stringify(body) });
          toast('攻略状态已更新');
          await loadGuides();
        } catch (err) { toast(err.message); }
        return;
      }
      var grev = el.closest('[data-guide-revoke]');
      if (grev && isSuperAdmin()) {
        if (!confirm('确定撤销该水友的攻略编辑权限？')) return;
        try {
          await api('/api/liaoliao/guides', {
            method: 'POST', body: JSON.stringify({ action: 'revoke', actor: state.guides.actor, id: Number(grev.getAttribute('data-guide-revoke')) }),
          });
          toast('已撤销授权');
          await loadGuides();
        } catch (err) { toast(err.message); }
        return;
      }

      // 鲤鱼炫每日一曲
      var sact = el.closest('[data-song-active]');
      if (sact && isSuperAdmin()) {
        try {
          await api('/api/admin/star/liyuxuan/songs/' + sact.getAttribute('data-song-active') + '/active', { method: 'POST', body: '{}' });
          toast('已切换今日在播歌曲');
          await loadSongs();
        } catch (err) { toast(err.message); }
        return;
      }
      var sdel = el.closest('[data-song-del]');
      if (sdel && isSuperAdmin()) {
        if (!confirm('确定删除这首歌曲及其音频文件？')) return;
        try {
          await api('/api/admin/star/liyuxuan/songs/' + sdel.getAttribute('data-song-del'), { method: 'DELETE', headers: { 'Content-Type': 'application/json' } });
          toast('歌曲已删除');
          await loadSongs();
        } catch (err) { toast(err.message); }
        return;
      }

      // 贡献榜 / 隐私 / 管理员 / 日志事件
      var ce = el.closest('[data-contrib-edit]');
      if (ce && isSuperAdmin()) {
        var cid = Number(ce.getAttribute('data-contrib-edit'));
        var it = state.contributors.find(function (x) { return Number(x.id) === cid; });
        if (it) { state.editingContributor = Object.assign({}, it); state.contribClearAvatar = false; renderApp(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
        return;
      }
      var cp = el.closest('[data-contrib-prefill]');
      if (cp && isSuperAdmin()) {
        var lc = state.liveContributors[Number(cp.getAttribute('data-contrib-prefill'))];
        if (lc) {
          state.editingContributor = {
            id: 0, name: lc.name || lc.login || '', github: lc.github || '', role: lc.role || '',
            note: lc.note || '', link_url: lc.html_url || '', link_label: lc.link_label || '',
            link_url_2: lc.link_url_2 || '', link_label_2: lc.link_label_2 || '',
            sort_order: lc.sort_order != null ? lc.sort_order : 100, hidden: false,
          };
          renderApp();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        return;
      }
      var ct = el.closest('[data-contrib-toggle]');
      if (ct && isSuperAdmin()) {
        var ctp = ct.getAttribute('data-contrib-toggle').split('|');
        try { await api('/api/admin/contributors/' + ctp[0], { method: 'POST', body: JSON.stringify({ hidden: ctp[1] === '1' }) }); await loadSystemTab(); } catch (err) { toast(err.message); }
        return;
      }
      var cd = el.closest('[data-contrib-del]');
      if (cd && isSuperAdmin()) {
        if (!confirm('删除此贡献者记录？')) return;
        try { await api('/api/admin/contributors/' + cd.getAttribute('data-contrib-del'), { method: 'DELETE', headers: { 'Content-Type': 'application/json' } }); await loadSystemTab(); } catch (err) { toast(err.message); }
        return;
      }
      var uh = el.closest('[data-unhide-uid]');
      if (uh && isSuperAdmin()) {
        try { await api('/api/admin/privacy/hidden-uids/remove', { method: 'POST', body: JSON.stringify({ uid: uh.getAttribute('data-unhide-uid') }) }); toast('已取消隐私隐藏'); await loadSystemTab(); } catch (err) { toast(err.message); }
        return;
      }
      var mp = el.closest('[data-member-page]');
      if (mp && !mp.disabled && isSuperAdmin()) { state.membersPage = Number(mp.getAttribute('data-member-page')) || 1; loadSystemTab(); return; }
      var mt = el.closest('[data-member-toggle]');
      if (mt && isSuperAdmin()) {
        var mtp = mt.getAttribute('data-member-toggle').split('|');
        try { await api('/api/admin/members/' + mtp[0], { method: 'POST', body: JSON.stringify({ disabled: mtp[1] === '1' }) }); toast('水友账号状态已更新'); await loadSystemTab(); } catch (err) { toast(err.message); }
        return;
      }
      var mu = el.closest('[data-member-unbind]');
      if (mu && isSuperAdmin()) {
        var mup = mu.getAttribute('data-member-unbind').split('|');
        if (!confirm('确定强制解绑虎牙 UID ' + mup[1] + '？')) return;
        try { await api('/api/admin/members/' + mup[0], { method: 'POST', body: JSON.stringify({ force_unbind_huya: true }) }); toast('已强制解绑'); await loadSystemTab(); } catch (err) { toast(err.message); }
        return;
      }
      var tu = el.closest('[data-toggle-user]');
      if (tu && isSuperAdmin()) {
        var tup = tu.getAttribute('data-toggle-user').split('|');
        try { await api('/api/admin/users/' + tup[0], { method: 'POST', body: JSON.stringify({ disabled: tup[1] === '1' }) }); toast('管理员状态已更新'); await loadSystemTab(); } catch (err) { toast(err.message); }
        return;
      }
      var rp = el.closest('[data-reset-pw]');
      if (rp && isSuperAdmin()) {
        var np = prompt('请输入该管理员的新密码（至少 6 位）：');
        if (!np || np.length < 6) { if (np !== null) toast('密码至少 6 位'); return; }
        try { await api('/api/admin/users/' + rp.getAttribute('data-reset-pw'), { method: 'POST', body: JSON.stringify({ reset_password: np }) }); toast('密码已重置'); } catch (err) { toast(err.message); }
        return;
      }
      var lp = el.closest('[data-log-page]');
      if (lp && !lp.disabled && isSuperAdmin()) { state.logsPage = Number(lp.getAttribute('data-log-page')) || 1; loadSystemTab(); return; }
    };
  }

  async function boot() {
    try {
      var me = await api('/api/admin/me');
      if (!me || !me.admin) { renderLogin(); return; }
      state.admin = me.admin;
      state.stars = Array.isArray(me.manageable_stars) ? me.manageable_stars : (Array.isArray(me.stars) ? me.stars : []);
      if (!state.selectedStar && state.stars.length) state.selectedStar = state.stars[0].slug;
      try {
        await loadOverview();
      } catch (e) {
        toast('加载总览数据失败：' + (e && e.message ? e.message : '请稍后重试'));
      }
      if (isSuperAdmin()) {
        try {
          var upData = await api('/api/admin/bili/ups');
          state.bili.ups = Array.isArray(upData.ups) ? upData.ups : [];
          state.bili.blocked = Array.isArray(upData.blocked) ? upData.blocked : [];
          state.bili.sync = upData.bili_sync || {};
          state.bili.has_cookie = Boolean(upData.has_cookie);
          state.bili.sync_running = Boolean(upData.sync_running);
        } catch {}
      }
      renderApp();
    } catch (err) {
      renderLogin();
    }
  }

  boot();
})();
