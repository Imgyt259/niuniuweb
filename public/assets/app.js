(function () {
  'use strict';

  /* ============================================================
     constants & state
     ============================================================ */
  var RANGES = [['today', '今天'], ['yesterday', '昨天'], ['7d', '近7天'], ['month', '本月'], ['lastmonth', '上月'], ['30d', '近30天']];
  var MODAL_RANGES = [['today', '今天'], ['7d', '近7天'], ['30d', '近30天'], ['all', '全部']];
  var TABS = [
    { key: 'gifters', label: '礼物榜', en: 'TOP GIFTERS' },
    { key: 'chatters', label: '弹幕榜', en: 'TOP CHATTERS' },
    { key: 'gifts', label: '最近礼物', en: 'RECENT GIFTS' },
    { key: 'chats', label: '最新弹幕', en: 'RECENT CHATS' },
    { key: 'search', label: '检索', en: 'SEARCH' },
    { key: 'attendance', label: '出勤作息', en: 'ATTENDANCE' }
  ];
  var nextPollAt = 0;
  var pollFailures = 0;
  function pollInterval(range, from, to, now) {
    var today = new Date(now + 8 * 3600000).toISOString().slice(0,10);
    if (range === 'yesterday' || range === 'lastmonth' || (range === 'custom' && to < today)) return 0;
    return range === 'today' || (range === 'custom' && from === today) ? 45000 : 180000;
  }
  function schedulePoll(error) {
    var now = Date.now();
    var delay = pollInterval(state.range, state.from, state.to, now);
    pollFailures = error ? Math.min(4, pollFailures+1) : 0;
    nextPollAt = now + Math.max(Math.min(600000, delay * Math.pow(2,pollFailures)),
      error && error.retryMs || 0) + Math.random()*2500;
  }
  function pollIfDue() {
    if (document.hidden || state.paused || state.loading || state.tab === 'search' ||
        state.modal.open || state.chatModal.open || state.palette.open) return;
    var now = Date.now();
    if (now >= nextPollAt && pollInterval(state.range,state.from,state.to,now)) {
      loadData({ force:true, reason:'auto' });
    }
  }
  var IS_MAC = /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent || '');

  var state = {
    route: { name: '__none__' },
    mountedSig: '',
    range: 'today', from: '', to: '',
    group: 'all', category: 'all', status: 'all', q: '',
    overviewTab: 'rank',
    tab: 'gifters',
    paused: false,
    startedAt: 0, retentionDays: 60,
    data: null, dataKey: '', dataSeq: 0, loading: false, hasReal: false,
    gifters: { key: '', loading: false, error: '', data: null, seq: 0 },
    highlights: { room: 'all', sort: 'time', key: '', loading: false, error: '', data: null, seq: 0 },
    replayModal: { open: false, room: '', ts: 0, token: '', windowSec: 60, loading: false, error: '', data: null, seq: 0, prevFocus: null },
    roomAttendance: { roomId: '', loading: false, error: '', data: null, seq: 0 },
    arena: {
      a: '10188', b: '116864', pkMetric: 'revenue', days: 60,
      pk: { key: '', loading: false, error: '', data: null, seq: 0 },
      att: { key: '', loading: false, error: '', data: null, seq: 0 },
      top2Cache: null, top2Seq: 0
    },
    digest: { date: '', loading: false, error: '', data: null, seq: 0, exporting: false, exportMsg: '' },
    consumers: { group: 'all', q: '', sort: 'spend', page: 1, key: '', loading: false, error: '', data: null, seq: 0 },
    consumerDetail: { uid: '', group: 'all', sort: 'spend', tab: 'rooms', openRooms: {}, roomMode: {}, key: '', loading: false, error: '', errorCode: '', data: null, seq: 0 },
    memberAuth: { logged_in: false, member: null, is_super_admin: false, is_admin: false, revenue_policy: 'admin_only' },
    me: {
      key: '', range: '30d', tab: 'rooms', openRooms: {}, roomMode: {},
      loading: false, error: '', data: null, seq: 0,
      bind: {
        loading: false, verifying: false, polling: false, pollTimer: null, pollCount: 0, lastVerifyAt: 0,
        code: '', codeText: '', expiresAt: 0, rooms: [], collectorDegraded: false,
        msg: '', msgTone: '', countdownTimer: null
      },
      privacy: { saving: false, msg: '', msgTone: '' },
      resident: { loading: false, saving: false, exporting: false, error: '', msg: '', msgTone: '', profile: null, stars: [], seq: 0, memberId: 0, draftStar: null }
    },
    error: null, errorAt: 0, lastUpdated: 0, lastFetchAt: 0,
    categories: [], roomsIndex: null, roomsIndexAt: 0, roomsIndexLoading: false, roomsIndexError: false,
    popover: false,
    roomSearch: { roomId: '', mode: 'chats', q: '', rangeOverride: '', items: [], users: [], loading: false, loadingMore: false, error: '', hasMore: false, nextBeforeId: null, engine: '', optInOnly: false, hasHistoryMatches: false, historyCount: 0, seq: 0 },
    palette: { open: false, q: '', active: 0, model: null, users: [], userQ: '', userSig: '', userRange: '', hasHistoryMatches: false, historyCount: 0, userLoading: false, userErr: false, userSeq: 0, prevFocus: null },
    modal: { open: false, uid: '', preview: {}, originRoom: null, scopeRoom: null, range: 'today', from: '', to: '', chatQ: '', data: null, loading: false, loadingMoreChats: false, loadingMoreGifts: false, error: null, errorCode: '', seq: 0, prevFocus: null, prevFocusSel: null },
    chatModal: { open: false, q: '', range: 'today', from: '', to: '', items: [], loading: false, loadingMore: false, error: '', hasMore: false, nextBeforeId: null, engine: '', optInOnly: false, seq: 0, prevFocus: null }
  };

  var viewEl, progressEl, clockEl, paletteRoot, modalRoot;
  var fetchAbort = null;
  var paletteTimer = null;
  var roomSearchTimer = null;
  var modalFilterTimer = null;
  var chatModalTimer = null;
  var consumerSearchTimer = null;
  var dataCache = Object.create(null);
  var dataCacheOrder = [];
  function putDataCache(key, payload, ts) {
    if (!Object.prototype.hasOwnProperty.call(dataCache, key)) {
      dataCacheOrder.push(key);
      if (dataCacheOrder.length > 24) {
        var oldKey = dataCacheOrder.shift();
        delete dataCache[oldKey];
      }
    }
    dataCache[key] = { payload: payload, ts: ts };
  }

  /* ============================================================
     icons (inline SVG, monoline, currentColor)
     ============================================================ */
  function svg(inner) {
    return '<svg class="ic" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>';
  }
  var IC = {
    search: svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.4-3.4"/>'),
    x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
    chevDown: svg('<path d="M6 9l6 6 6-6"/>'),
    chevRight: svg('<path d="M9 6l6 6-6 6"/>'),
    arrowLeft: svg('<path d="M19 12H5M11 6l-6 6 6 6"/>'),
    calendar: svg('<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M8 3v4M16 3v4M3.5 10h17"/>'),
    filter: svg('<path d="M4 5h16l-6 7.2V19l-4 1.5v-8.3z"/>'),
    refresh: svg('<path d="M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4"/>'),
    clock: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
    home: svg('<path d="M4 10.5L12 4l8 6.5V20H4z"/><path d="M9.5 20v-6h5v6"/>'),
    user: svg('<circle cx="12" cy="8" r="3.6"/><path d="M5 20c.8-3.6 3.5-5.5 7-5.5s6.2 1.9 7 5.5"/>'),
    users: svg('<circle cx="9" cy="8.5" r="3.2"/><path d="M2.8 19.5c.6-3.1 2.9-4.9 6.2-4.9s5.6 1.8 6.2 4.9"/><path d="M15.5 5.6a3 3 0 0 1 0 5.8M17.6 14.9c2.1.6 3.3 2.1 3.7 4.6"/>'),
    gift: svg('<rect x="4" y="9" width="16" height="11" rx="1.5"/><path d="M3 9h18M12 9v11M12 9c-1.5-3-4.5-3.5-4.5-1.6S10 9 12 9zm0 0c1.5-3 4.5-3.5 4.5-1.6S14 9 12 9z"/>'),
    message: svg('<path d="M4.5 5h15A1.5 1.5 0 0 1 21 6.5v9a1.5 1.5 0 0 1-1.5 1.5H11l-4.5 4v-4H4.5A1.5 1.5 0 0 1 3 15.5v-9A1.5 1.5 0 0 1 4.5 5z"/>'),
    alert: svg('<path d="M12 4l9 15.5H3z"/><path d="M12 10v4.5M12 17.2v.3"/>'),
    inbox: svg('<path d="M4 13l2.5-7.5h11L20 13v6H4z"/><path d="M4 13h5l1 2.5h4L15 13h5"/>')
  };
  var IC_SM = {
    filter: svg('<path d="M4 5h16l-6 7.2V19l-4 1.5v-8.3z"/>').replace('width="15" height="15"', 'width="11" height="11"'),
    x: svg('<path d="M6 6l12 12M18 6L6 18"/>').replace('width="15" height="15"', 'width="11" height="11"')
  };

  /* ============================================================
     utils
     ============================================================ */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function num(v) { v = Number(v); return isFinite(v) ? v : 0; }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function money(n) {
    n = num(n);
    return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function fmtInt(n) {
    n = Math.round(num(n));
    return n.toLocaleString('en-US');
  }
  function fmtCompact(n) {
    n = num(n);
    if (n >= 100000000) return (n / 100000000).toFixed(1).replace(/\.0$/, '') + '亿';
    if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, '') + '万';
    return fmtInt(n);
  }
  function fmtDur(sec) {
    sec = Math.max(0, Math.round(num(sec)));
    if (sec <= 0) return '—';
    if (sec < 60) return sec + '秒';
    var m = Math.floor(sec / 60), h = Math.floor(m / 60);
    if (h > 0) return h + '小时' + ((m % 60) ? (m % 60) + '分' : '');
    return m + '分';
  }
  function fmtClock(ts) {
    var d = new Date(num(ts));
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
  }
  function fmtMDHM(ts) {
    var d = new Date(num(ts));
    return pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function fmtDTShort(ts) {
    var d = new Date(num(ts));
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function fmtYMD(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function fmtShYMD(ts) {
    var d = new Date(num(ts != null ? ts : Date.now()) + 8 * 3600000);
    return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
  }
  function safeAvatar(url) {
    url = String(url == null ? '' : url).trim();
    if (!url) return '';
    if (/^api\/(?:room-avatar\/[A-Za-z0-9._%-]+|avatar\?u=)/.test(url)) return url;
    if (/^http:\/\//i.test(url)) url = 'https://' + url.slice(7);
    if (!/^https:\/\//i.test(url)) return '';
    if (/^https:\/\/(?:huyaimg\.msstatic\.com|diy-assets\.msstatic\.com|livewebbs2\.msstatic\.com|downhdlogo\.yy\.com|thirdwx\.qlogo\.cn|thirdqq\.qlogo\.cn)\//i.test(url)) {
      return 'api/avatar?u=' + encodeURIComponent(url);
    }
    return url;
  }
  function firstChar(name) {
    var s = String(name == null ? '' : name).trim();
    if (!s) return '·';
    var arr = Array.from(s);
    return arr[0] || '·';
  }
  var ICO_CHECK = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" width="10" height="10" aria-hidden="true"><path d="M3.2 8.4l3 3 6.6-6.8"/></svg>';
  var ICO_CLOSE = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" width="14" height="14" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
  function badgeIconSvg(bg) {
    var id = String((bg && (bg.id || bg.item_id)) || '');
    if (/crown|legend|graduate/.test(id)) return '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" width="13" height="13" aria-hidden="true"><path d="M2.2 12.2L3.3 5l3 2.7L8 3.6l1.7 4.1 3-2.7 1.1 7.2H2.2z"/></svg>';
    if (/orbit|planet|satellite/.test(id)) return '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" width="13" height="13" aria-hidden="true"><circle cx="8" cy="8" r="3.1"/><ellipse cx="8" cy="8" rx="6.5" ry="2.5" transform="rotate(-24 8 8)"/></svg>';
    if (/star|light|supernova/.test(id)) return '<svg viewBox="0 0 16 16" fill="currentColor" width="13" height="13" aria-hidden="true"><path d="M8 1.5l1.7 4.8L14.5 8l-4.8 1.7L8 14.5l-1.7-4.8L1.5 8l4.8-1.7L8 1.5z"/></svg>';
    return '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" width="13" height="13" aria-hidden="true"><path d="M8 1.8l5 2.2v4c0 3-2.1 5.1-5 6.2-2.9-1.1-5-3.2-5-6.2V4l5-2.2z"/><path d="M6 8l1.4 1.4L10.3 6.5"/></svg>';
  }
  function verifiedDotHTML(verified) {
    return verified ? '<span class="verified-dot" title="已绑定虎牙认证" aria-label="已认证">' + ICO_CHECK + '</span>' : '';
  }
  function cosmeticClass(items,category){
    var row=(Array.isArray(items)?items:[]).find(function(x){return x.category===category && (category==='frame'?/^frame-(golden-orbit|nebula|supernova|egg|bull|dual|egg-crown|bull-crown)$/:/^nick-(egg|bull|rose|dual|gold|aurora)$/).test(x.item_id)});
    return row?' nnc-'+row.item_id:'';
  }
  function avatarHTML(url, name, sizeCls, isAnon, cosmetics) {
    if(!isAnon)sizeCls+=cosmeticClass(cosmetics,'frame');
    if (isAnon) {
      return '<span class="av ' + sizeCls + ' is-fb is-anon" aria-hidden="true"><svg width="56%" height="56%" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 20c1.2-4 4.2-6 8-6s6.8 2 8 6"/></svg></span>';
    }
    var safe = safeAvatar(url);
    var ch = esc(firstChar(name));
    if (!safe) return '<span class="av ' + sizeCls + ' is-fb" aria-hidden="true"><span class="av-fb">' + ch + '</span></span>';
    var eager = (sizeCls === 'av-44' || sizeCls === 'av-64');
    var loadAttr = eager
      ? ('decoding="async"' + (sizeCls === 'av-64' ? ' fetchpriority="high"' : ''))
      : 'loading="lazy" decoding="async"';
    return '<span class="av ' + sizeCls + '"><span class="av-fb" aria-hidden="true">' + ch + '</span><img src="' + esc(safe) + '" alt="" referrerpolicy="no-referrer" ' + loadAttr + ' onload="if(this.previousSibling)this.previousSibling.style.visibility=\'hidden\'" onerror="this.parentNode.classList.add(\'is-fb\');this.remove()"></span>';
  }
  function userCellHTML(uid, nick, avatar, roomScope, clickable, verified, isAnon, cosmetics) {
    var label = nick || '神秘水友';
    if(isAnon)cosmetics=[];
    var canClick = Boolean(uid) && clickable !== false;
    var inner = avatarHTML(avatar, label, 'av-28', !!isAnon, cosmetics) + '<span class="u-nick'+cosmeticClass(cosmetics,'nickname')+'" title="' + esc(label) + '">' + esc(label) + verifiedDotHTML(verified) + '</span>';
    if (!canClick) return '<div class="u-cell">' + inner + '</div>';
    var roomAttr = roomScope ? (' data-room="' + esc(roomScope) + '"') : '';
    return '<button type="button" class="u-btn" data-action="view-user" data-uid="' + esc(uid) + '" data-nick="' + esc(label) + '" data-avatar="' + esc(safeAvatar(avatar)) + '"' + roomAttr + ' aria-label="查看 ' + esc(label) + ' 的明细">' + inner + '</button>';
  }
  function canSeeRevenue(d) {
    if (d && typeof d.revenue_hidden === 'boolean') return !d.revenue_hidden;
    var st = state.memberAuth || {};
    if (st.is_super_admin) return true;
    return st.revenue_policy === 'bound_members' && Boolean(st.member && st.member.huya_uid);
  }
  function clearDataCache() {
    dataCache = Object.create(null);
    dataCacheOrder = [];
  }
  var SITE_NOTICE_DISMISS_KEY = 'nncm_site_notice_dismissed_v1';
  function safeSiteNoticeUrl(raw) {
    var s = String(raw || '').trim();
    return /^(#|\/(?!\/)|https?:\/\/)/i.test(s) ? s : '';
  }
  function isSameSiteNoticeTarget(href) {
    if (!href || href.charAt(0) !== '/' || href.charAt(1) === '/') return false;
    var parts = href.split('#');
    var targetPath = parts[0].split('?')[0].replace(/\/+$/, '') || '/';
    var curPath = String((location && location.pathname) || '/').replace(/\/+$/, '') || '/';
    if (targetPath !== curPath) return false;
    return !parts[1];
  }
  function renderSiteNotice(notice) {
    var el = document.getElementById('siteNoticeBar');
    if (!el) return;
    if (!notice || !notice.enabled || !notice.text) {
      el.hidden = true;
      el.innerHTML = '';
      return;
    }
    var ver = String(notice.updated_at || notice.text);
    if (notice.dismissible !== false) {
      try {
        if (localStorage.getItem(SITE_NOTICE_DISMISS_KEY) === ver) {
          el.hidden = true;
          el.innerHTML = '';
          return;
        }
      } catch (e) {}
    }
    var tone = notice.tone === 'warn' || notice.tone === 'alert' ? notice.tone : 'info';
    var href = safeSiteNoticeUrl(notice.link);
    var showLink = !!(href && !isSameSiteNoticeTarget(href));
    var isExt = /^https?:\/\//i.test(href);
    el.className = 'site-notice-bar is-' + tone;
    el.innerHTML =
      '<div class="wrap site-notice-in">' +
        '<div class="site-notice-body">' +
          '<span class="site-notice-tag">' + esc(notice.tag || '全站公告') + '</span>' +
          '<span class="site-notice-text" title="' + esc(notice.text) + '">' + esc(notice.text) + '</span>' +
        '</div>' +
        '<div class="site-notice-acts">' +
          (showLink ? ('<a class="site-notice-link" href="' + esc(href) + '"' + (isExt ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' + esc(notice.link_text || '查看详情') + ' ↗</a>') : '') +
          (notice.dismissible !== false ? '<button type="button" class="site-notice-close" id="siteNoticeCloseBtn" aria-label="关闭公告" title="关闭公告">' + ICO_CLOSE + '</button>' : '') +
        '</div>' +
      '</div>';
    el.hidden = false;
    var btn = document.getElementById('siteNoticeCloseBtn');
    if (btn) {
      btn.onclick = function () {
        el.hidden = true;
        try { localStorage.setItem(SITE_NOTICE_DISMISS_KEY, ver); } catch (e) {}
      };
    }
  }
  function loadSiteNotice() {
    fetch('api/cosmos/site-notice', { cache: 'no-store', headers: { Accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { if (d && 'notice' in d) renderSiteNotice(d.notice); })
      .catch(function () {});
  }
  function syncAdminViewBanner() {
    var el = document.getElementById('adminViewBanner');
    if (!el) return;
    if (state.memberAuth && state.memberAuth.is_super_admin) {
      el.hidden = false;
      el.innerHTML = '<div class="wrap admin-view-banner-in"><span><strong>总站长内部视角</strong>：当前展示完整流水与未脱敏数据；如需验收游客视角请使用无痕窗口。</span></div>';
    } else {
      el.hidden = true;
      el.innerHTML = '';
    }
  }
  function memberAuthSig(st) {
    var m = st && st.member;
    return [
      st && st.logged_in ? 1 : 0,
      st && st.is_super_admin ? 1 : 0,
      st && st.is_admin ? 1 : 0,
      (st && st.revenue_policy) || 'admin_only',
      m ? (m.id || '') : '',
      m ? (m.huya_uid || '') : '',
      m ? (m.home_star_slug || '') : '',
      m ? (m.leaderboard_visibility || 'anonymous') : '',
      m ? (m.profile_public ? 1 : 0) : 0
    ].join('|');
  }
  function resetRoomSearch() {
    var S = state.roomSearch;
    if (roomSearchTimer) { clearTimeout(roomSearchTimer); roomSearchTimer = null; }
    S.seq++;
    S.roomId = '';
    S.q = '';
    S.rangeOverride = '';
    S.items = [];
    S.users = [];
    S.loading = false;
    S.loadingMore = false;
    S.error = '';
    S.hasMore = false;
    S.nextBeforeId = null;
    S.engine = '';
    S.optInOnly = false;
    S.hasHistoryMatches = false;
    S.historyCount = 0;
  }
  function invalidateAuthDependentCaches() {
    clearDataCache();
    state.data = null;
    state.dataKey = '';
    state.consumers.key = '';
    state.consumers.data = null;
    state.consumerDetail.key = '';
    state.consumerDetail.data = null;
    state.digest.date = '';
    state.digest.data = null;
    state.arena.pk.key = '';
    state.arena.pk.data = null;
    state.arena.top2Cache = null;
    state.gifters.key = '';
    state.gifters.data = null;
    state.me.key = '';
    state.me.data = null;
    resetRoomSearch();
  }
  function handleMemberAuthChange(st) {
    if (!st || typeof st !== 'object') return;
    var prevAuth = state.memberAuth || {};
    var prevMember = prevAuth.member || null;
    var prevSig = memberAuthSig(prevAuth);
    var nextAuth = {
      logged_in: !!st.logged_in,
      member: st.member || null,
      is_super_admin: !!st.is_super_admin,
      is_admin: !!st.is_admin,
      revenue_policy: st.revenue_policy || 'admin_only'
    };
    var nextSig = memberAuthSig(nextAuth);
    var nextMember = nextAuth.member || null;
    var identityChanged = (!!prevAuth.logged_in !== !!nextAuth.logged_in) ||
      ((prevMember ? (prevMember.id || '') : '') !== (nextMember ? (nextMember.id || '') : '')) ||
      ((prevMember ? (prevMember.huya_uid || '') : '') !== (nextMember ? (nextMember.huya_uid || '') : ''));
    state.memberAuth = nextAuth;
    syncAdminViewBanner();
    if (prevSig === nextSig) {
      if (state.route && state.route.name === 'me') renderMeContent();
      return;
    }
    invalidateAuthDependentCaches();
    if (identityChanged) {
      resetMeBind();
      resetMeResident();
      state.me.privacy.msg = '';
      state.me.privacy.msgTone = '';
    }
    if (!state.memberAuth.is_super_admin && state.overviewTab === 'gifters') {
      state.overviewTab = 'rank';
    }
    if (state.modal.open && state.modal.uid) {
      var m = state.modal;
      m.seq++;
      m.data = null;
      m.error = null;
      m.errorCode = '';
      m.loading = true;
      m.loadingMoreChats = false;
      m.loadingMoreGifts = false;
      renderModal(false);
      loadUserModal(m.seq, null);
    }
    if (state.mountedSig && state.route && state.route.name !== '__none__' && state.route.name !== '__init__') {
      mountRoute();
    }
  }
  function privacy403CardHTML(compact) {
    var cls = compact ? 'privacy-403-card is-compact' : 'card privacy-403-card';
    var loginAct = '<button type="button" class="btn btn-ink btn-sm" data-action="open-member-login">登录 / 绑定虎牙</button>';
    var meLink = '<a class="btn btn-ghost btn-sm" href="#/me">前往我的账本</a>';
    return '<div class="' + cls + '">' +
      '<div class="p403-ic" aria-hidden="true"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg></div>' +
      '<div class="p403-t">默认隐私保护中</div>' +
      '<div class="p403-s">该水友未开启个人档案公开展示；若这是你本人账号，登录并绑定虎牙即可查看完整账本。</div>' +
      '<div class="p403-acts">' + loginAct + meLink + '</div>' +
    '</div>';
  }
  function highlightHTML(text, kw) {
    var s = String(text || '');
    var q = String(kw || '').trim();
    if (!q) return esc(s);
    var sl = s.toLowerCase(), ql = q.toLowerCase();
    var out = '', pos = 0, idx;
    while ((idx = sl.indexOf(ql, pos)) !== -1) {
      out += esc(s.slice(pos, idx)) + '<mark class="hl">' + esc(s.slice(idx, idx + q.length)) + '</mark>';
      pos = idx + q.length;
    }
    return out + esc(s.slice(pos));
  }
  function updatePauseUI() {
    var btn = document.getElementById('liveToggle');
    var txt = document.getElementById('liveTxt');
    if (btn) {
      btn.classList.toggle('is-paused', !!state.paused);
      btn.setAttribute('aria-pressed', state.paused ? 'true' : 'false');
    }
    if (txt) txt.textContent = state.paused ? '已暂停' : '实时采集';
  }
  function togglePause() {
    state.paused = !state.paused;
    updatePauseUI();
    if (!state.paused) loadData({ force: true, reason: 'resume' });
  }
  function growthHTML(g, compact) {
    if (g === null || g === undefined || !isFinite(Number(g))) {
      return '<span class="g g-null">' + (compact ? '上期无数据' : '— 上期无数据') + '</span>';
    }
    g = Number(g);
    if (g > 0) return '<span class="g g-up"><i class="tri" aria-hidden="true"></i>+' + g.toFixed(1) + '%</span>';
    if (g < 0) return '<span class="g g-down"><i class="tri down" aria-hidden="true"></i>' + g.toFixed(1) + '%</span>';
    return '<span class="g g-zero">' + (compact ? '0.0%' : '— 0.0%') + '</span>';
  }
  function statusMeta(s) {
    if (s === 'ON') return { cls: 'st-on', label: '直播中' };
    if (s === 'REPLAY') return { cls: 'st-replay', label: '回放' };
    return { cls: 'st-off', label: '未开播' };
  }
  function statusPill(s, small) {
    var m = statusMeta(s);
    return '<span class="pill ' + m.cls + (small ? ' pill-sm' : '') + '"><i class="dot' + (m.cls === 'st-on' ? ' dot-live' : '') + '" aria-hidden="true"></i>' + m.label + '</span>';
  }
  function pctText(share) {
    if (!(share > 0)) return '0%';
    var p = share * 100;
    if (p < 0.05) return '<0.1%';
    return p.toFixed(1) + '%';
  }
  function meterHTML(lit) {
    var h = '';
    for (var i = 0; i < 8; i++) h += '<i' + (i < lit ? ' class="on"' : '') + '></i>';
    return '<span class="meter" aria-hidden="true">' + h + '</span>';
  }

  /* ============================================================
     routing / range helpers
     ============================================================ */
  function parseHash() {
    var h = location.hash || '';
    var m = /^#\/room\/([^/?#]+)/.exec(h);
    if (m) {
      var id = m[1];
      try { id = decodeURIComponent(id); } catch (e) {}
      return { name: 'room', id: id };
    }
    if (/^#\/highlights(?:[/?#]|$)/.test(h)) return { name: 'highlights' };
    if (/^#\/arena(?:[/?#]|$)/.test(h)) return { name: 'arena' };
    var mg = /^#\/gifter\/([^/?#]+)/.exec(h);
    if (mg) {
      var gid = mg[1];
      try { gid = decodeURIComponent(gid); } catch (e) {}
      return { name: 'gifter', uid: gid };
    }
    if (/^#\/gifters(?:[/?#]|$)/.test(h)) return { name: 'gifters' };
    if (/^#\/digest(?:[/?#]|$)/.test(h)) return { name: 'digest' };
    if (/^#\/me(?:[/?#]|$)/.test(h)) return { name: 'me' };
    return { name: 'overview' };
  }
  function routeSig() {
    if (state.route.name === 'room') return 'room:' + state.route.id;
    if (state.route.name === 'gifter') return 'gifter:' + state.route.uid;
    return state.route.name;
  }
  function syncTopNav() {
    var active = state.route.name === 'room' ? 'overview' : (state.route.name === 'gifter' ? 'gifters' : state.route.name);
    $$('#topnav .tn-link').forEach(function (a) {
      var on = a.dataset.nav === active;
      a.classList.toggle('is-on', on);
      if (on) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  }
  function routeKey() { return routeSig(); }
  function currentRangeQuery() {
    var q = 'range=' + encodeURIComponent(state.range);
    if (state.range === 'custom') q += '&from=' + encodeURIComponent(state.from) + '&to=' + encodeURIComponent(state.to);
    return q;
  }
  function dataKey() { return routeKey() + '|' + currentRangeQuery(); }
  function parseYMD(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '').trim());
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    var dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
    return dt;
  }
  function validateCustom(from, to) {
    var a = parseYMD(from), b = parseYMD(to);
    if (!a || !b) return '请选择开始和结束日期';
    if (a.getTime() > b.getTime()) return '开始日期不能晚于结束日期';
    var days = Math.round((b.getTime() - a.getTime()) / 86400000) + 1;
    if (days > 366) return '时间跨度不能超过 366 天';
    return '';
  }
  function customLabel() {
    if (!state.from || !state.to) return '自定义';
    if (state.from.slice(0, 4) === state.to.slice(0, 4)) return state.from.slice(5) + ' ~ ' + state.to.slice(5);
    return state.from + ' ~ ' + state.to;
  }

  /* ============================================================
     data loading
     ============================================================ */
  function setProgress(on) {
    if (progressEl) progressEl.classList.toggle('is-on', !!on);
  }
  function updateClock() {
    if (clockEl) clockEl.textContent = state.lastUpdated ? fmtClock(state.lastUpdated) : '--:--:--';
    var ct = document.getElementById('crumbTime');
    if (ct) ct.textContent = state.lastUpdated ? fmtClock(state.lastUpdated) : '--:--:--';
  }
  function loadData(opts) {
    if (state.route.name !== 'overview' && state.route.name !== 'room') return;
    opts = opts || {};
    var key = dataKey();
    if (opts.reason !== 'auto') pollFailures = 0;
    var seq = ++state.dataSeq;
    if (fetchAbort) { try { fetchAbort.abort(); } catch (e) {} }
    fetchAbort = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    state.loading = true;
    state.lastFetchAt = Date.now();
    state.error = null;
    state.errorAt = 0;
    if (state.dataKey !== key && dataCache[key]) {
      state.data = dataCache[key].payload;
      state.dataKey = key;
      state.lastUpdated = dataCache[key].ts;
      onData(state.data);
      updateClock();
    }
    renderErrBar();
    setProgress(true);
    renderContent();
    var url;
    if (state.route.name === 'overview') url = 'api/overview?' + currentRangeQuery() + '&compare=1';
    else url = 'api/room/' + encodeURIComponent(state.route.id) + '?' + currentRangeQuery() + '&compare=1';
    var reqPromise = null;
    if (window.__PREFETCH__ && window.__PREFETCH__.url === url) {
      reqPromise = window.__PREFETCH__.promise;
      window.__PREFETCH__ = null;
    } else {
      window.__PREFETCH__ = null;
      reqPromise = fetch(url, { signal: fetchAbort ? fetchAbort.signal : undefined, cache: 'no-store', headers: { Accept: 'application/json' } });
    }
    reqPromise
      .then(function (res) {
        if (!res.ok) {
          var e = new Error('HTTP ' + res.status);
          e.status = res.status;
          e.retryMs = Number(res.headers.get('Retry-After')) * 1000 || 0;
          if (res.status === 503) e.message = '统计服务繁忙，请稍后重试';
          throw e;
        }
        return res.json();
      })
      .then(function (payload) {
        if (seq !== state.dataSeq) return;
        schedulePoll(null);
        state.loading = false;
        setProgress(false);
        if (key !== dataKey()) return;
        state.error = null;
        state.data = payload;
        state.dataKey = key;
        state.lastUpdated = num(payload.generated_at) || Date.now();
        putDataCache(key, payload, state.lastUpdated);
        onData(payload);
        renderContent();
        updateClock();
      })
      .catch(function (err) {
        if (err && err.name === 'AbortError') return;
        if (seq !== state.dataSeq) return;
        schedulePoll(err);
        state.loading = false;
        setProgress(false);
        if (key !== dataKey()) return;
        state.error = (err && err.status === 404) ? 'notfound' : ((err && err.message) ? err.message : '网络错误');
        state.errorAt = Date.now();
        renderErrBar();
        renderContent();
      });
  }
  function onData(payload) {
    document.title = (state.route.name === 'room' && payload.room && payload.room.nick)
      ? (payload.room.nick + ' · 牛牛宇宙')
      : '牛牛宇宙 · 实时数据';
    if (state.route.name === 'overview') {
      state.roomsIndex = Array.isArray(payload.rooms) ? payload.rooms : [];
      state.roomsIndexAt = Date.now();
      state.roomsIndexError = false;
      var cats = [];
      state.roomsIndex.forEach(function (r) { if (r.category && cats.indexOf(r.category) === -1) cats.push(r.category); });
      var changed = cats.length !== state.categories.length || cats.some(function (c, i) { return c !== state.categories[i]; });
      if (changed) {
        state.categories = cats;
        if (state.category !== 'all' && cats.indexOf(state.category) === -1) state.category = 'all';
        var host = document.getElementById('railHost');
        if (host) {
          var hadPop = state.popover;
          var fq = document.getElementById('filterQ');
          var focused = !!(fq && document.activeElement === fq);
          var s0 = focused ? fq.selectionStart : 0, s1 = focused ? fq.selectionEnd : 0;
          if (hadPop) closePopover(false);
          host.innerHTML = filterRailHTML('overview');
          syncCompactFilters();
          if (hadPop) openPopover();
          if (focused) { var nf = document.getElementById('filterQ'); if (nf) { nf.focus(); try { nf.setSelectionRange(s0, s1); } catch (e) {} } }
        }
      }
      var pm = document.getElementById('phMeta');
      if (pm) pm.textContent = pageHeadMeta();
    } else if (payload.room) {
      var sc = document.querySelector('.scope-txt');
      if (sc) sc.textContent = payload.room.nick || payload.room.room_id;
      var cid = document.querySelector('.crumb-id');
      if (cid) cid.textContent = payload.room.room_id;
    }
    if (payload.collection_started_at) state.startedAt = num(payload.collection_started_at);
    if (payload.retention_days) state.retentionDays = num(payload.retention_days);
    var pm2 = document.getElementById('phMeta');
    if (pm2) pm2.textContent = pageHeadMeta();
    var cs = document.getElementById('collectStart');
    if (cs) cs.textContent = state.startedAt ? fmtDTShort(state.startedAt) : '—';
    var rt = document.getElementById('retainDays');
    if (rt) rt.textContent = String(state.retentionDays || 60);
    renderCovBar();
  }
  function fmtElapsed(ms) {
    if (ms <= 0) return '刚启动';
    var h = ms / 3600000;
    if (h < 1) return Math.max(1, Math.round(ms / 60000)) + ' 分钟';
    if (h < 48) return h.toFixed(1).replace(/\.0$/, '') + ' 小时';
    return Math.floor(h / 24) + ' 天';
  }
  function historyWindowHint() {
    var days = state.retentionDays || 60;
    var s = state.startedAt ? ('自 ' + fmtDTShort(state.startedAt) + ' 起 · ') : '';
    return s + '明细滚动保留近 ' + days + ' 天';
  }
  function renderCovBar() {
    var host = document.getElementById('covHost');
    if (!host) return;
    var d = state.data;
    var started = num((d && d.collection_started_at) || state.startedAt);
    var days = num((d && d.retention_days) || state.retentionDays) || 60;
    var rng = d && d.range;
    if (!started || !rng) { host.innerHTML = ''; return; }
    var now = Date.now();
    var retainCutoff = now - days * 86400000;
    var from = num(rng.from), to = num(rng.to);
    var msg = '', warn = false;
    if (to <= started) {
      warn = true;
      msg = '本看板自 <b>' + esc(fmtDTShort(started)) + '</b> 开始采集，所选「' + esc(rng.label || '') + '」早于采集起点，暂无历史数据。';
    } else if (from < started) {
      msg = '本看板自 <b>' + esc(fmtDTShort(started)) + '</b> 开始采集（已运行 ' + esc(fmtElapsed(now - started)) + '），所选「' + esc(rng.label || '') + '」仅包含起点以来的实采数据。';
    } else if (from < retainCutoff) {
      warn = true;
      msg = '弹幕与礼物明细滚动保留近 <b>' + days + ' 天</b>（最早至 ' + esc(fmtShYMD(retainCutoff)) + '），更早区间的数据已自动清理。';
    } else {
      host.innerHTML = '';
      return;
    }
    host.innerHTML = '<div class="cov-bar' + (warn ? ' is-warn' : '') + '" role="status">' +
      (warn ? IC.alert : IC.clock) +
      '<span>' + msg + '</span>' +
      '<span class="cov-bar-meta">滚动保留近 ' + days + ' 天</span>' +
    '</div>';
  }
  function renderErrBar() {
    var host = document.getElementById('errHost');
    if (!host) return;
    if (!state.error) { host.innerHTML = ''; return; }
    var msg = state.error === 'notfound' ? '该主播不存在或数据已下线' : ('数据刷新失败（' + state.error + '）');
    host.innerHTML = '<div class="errbar" role="alert">' + IC.alert +
      '<span class="errbar-msg">' + esc(msg) + '</span>' +
      (state.errorAt ? '<span class="errbar-time mono">' + fmtClock(state.errorAt) + '</span>' : '') +
      '<button type="button" class="btn-xs" data-action="refresh">重试</button></div>';
  }

  /* ============================================================
     filter logic
     ============================================================ */
  function activeFilterCount() {
    var n = 0;
    if (state.group !== 'all') n++;
    if (state.category !== 'all') n++;
    if (state.status !== 'all') n++;
    if (state.q.trim()) n++;
    return n;
  }
  function matchRoomGroup(r, g) {
    if (!g || g === 'all') return true;
    if (g === 'bosses') return r.group === 'boss_behind' || r.group === 'boss_niuniu';
    return r.group === g;
  }
  function getFilteredRooms() {
    var rooms = (state.data && Array.isArray(state.data.rooms)) ? state.data.rooms : [];
    var q = state.q.trim().toLowerCase();
    return rooms.filter(function (r) {
      if (!matchRoomGroup(r, state.group)) return false;
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.status !== 'all' && r.live_status !== state.status) return false;
      if (q) {
        var hay = ((r.nick || '') + ' ' + (r.room_id || '') + ' ' + (r.category || '') + ' ' + (r.role || '') + ' ' + (r.group_label || '')).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }
  function buildFilteredView(d) {
    var rooms = getFilteredRooms();
    var filtered = activeFilterCount() > 0;
    var T = d.totals || {};
    var revHidden = !!d.revenue_hidden;
    var t = { revenue: revHidden ? null : 0, gift_revenue: revHidden ? null : 0, revenue_source: T.revenue_source || 'gift', chats: 0, chat_users: 0, gift_users: 0, active_users: 0, gift_count: 0, live_rooms: 0, online_now: 0, peak_online: 0 };
    if (!filtered) {
      if (!revHidden) {
        t.revenue = num(T.revenue);
        t.gift_revenue = T.gift_revenue != null ? num(T.gift_revenue) : null;
      }
      t.chats = num(T.chats); t.chat_users = num(T.chat_users);
      t.gift_users = num(T.gift_users); t.active_users = num(T.active_users);
      t.live_rooms = num(T.live_rooms); t.online_now = num(T.online_now); t.peak_online = num(T.peak_online);
    }
    rooms.forEach(function (r) {
      t.gift_count += num(r.gift_count);
      if (filtered) {
        if (!revHidden) {
          t.revenue += num(r.revenue);
          t.gift_revenue += num(r.gift_revenue != null ? r.gift_revenue : r.revenue);
        }
        t.chats += num(r.chats); t.chat_users += num(r.chat_users);
        t.gift_users += num(r.gift_users); t.active_users += num(r.active_users);
        t.live_rooms += r.live_status === 'ON' ? 1 : 0;
        t.online_now += num(r.online_now); t.peak_online += num(r.peak_online);
      }
    });
    if (filtered && !revHidden) {
      t.revenue = Math.round(t.revenue * 100) / 100;
      t.gift_revenue = Math.round(t.gift_revenue * 100) / 100;
    }
    return { filtered: filtered, rooms: rooms, totals: t, totalRooms: (d.rooms || []).length, revenueHidden: revHidden };
  }
  function groupLabelText(g) {
    if (g === 'niuniu') return '牛牛传媒';
    if (g === 'bosses') return '老板层';
    return '全部';
  }
  function filterSummaryInnerHTML() {
    var chips = '';
    if (state.group !== 'all') chips += '<button type="button" class="chip" data-action="clear-chip" data-chip="group">阵营：' + esc(groupLabelText(state.group)) + IC_SM.x + '</button>';
    if (state.category !== 'all') chips += '<button type="button" class="chip" data-action="clear-chip" data-chip="cat">分类：' + esc(state.category) + IC_SM.x + '</button>';
    if (state.status !== 'all') chips += '<button type="button" class="chip" data-action="clear-chip" data-chip="status">状态：直播中' + IC_SM.x + '</button>';
    if (state.q.trim()) chips += '<button type="button" class="chip" data-action="clear-chip" data-chip="q">搜索：“' + esc(state.q.trim()) + '”' + IC_SM.x + '</button>';
    if (!chips) return '';
    return '<span class="sum-k">已选 <b class="mono">' + activeFilterCount() + '</b> 项</span>' + chips +
      '<button type="button" class="link-btn sum-clear" data-action="clear-filters">清除筛选</button>';
  }
  function updateRailSummary() {
    var el = document.getElementById('railSum');
    if (!el) return;
    var n = activeFilterCount();
    if (!n) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    el.innerHTML = filterSummaryInnerHTML();
  }
  // 窄屏选择器与桌面按钮共享选项、选中状态和事件入口。
  function syncCompactFilters() {
    $$('.rail-overview .fsec-grp,.rail-overview .fsec-cat,.rail-overview .fsec-status').forEach(function (section) {
      var group = section.querySelector('.seg');
      var label = group.getAttribute('aria-label');
      var select = section.querySelector('select');
      if (!select) {
        select = document.createElement('select');
        select.className = 'hl-select compact-filter';
        select.setAttribute('aria-label', label);
        $$('button', group).forEach(function (button) {
          var name = button.dataset.val === 'all' ? '全部' + label.replace('开播状态', '状态') : button.textContent;
          select.add(new Option(name, button.dataset.val));
        });
        select.addEventListener('change', function () {
          group.querySelectorAll('button')[select.selectedIndex].click();
        });
        section.appendChild(select);
      }
      var active = group.querySelector('[aria-pressed="true"]');
      select.value = active ? active.dataset.val : 'all';
    });
  }

  function syncFilterRail() {
    var seg = document.querySelector('.fsec-time .seg');
    if (seg) {
      var ae = document.activeElement;
      var had = (ae && seg.contains(ae)) ? (ae.dataset.range || ae.dataset.action || '') : '';
      seg.innerHTML = timeSegInnerHTML();
      if (had) {
        var sel = had === 'toggle-custom' ? '.seg-more' : ('[data-range="' + had + '"]');
        var nb = seg.querySelector(sel);
        if (nb) { try { nb.focus({ preventScroll: true }); } catch (e) {} }
      }
    }
    $$('[data-action="set-group"]').forEach(function (b) {
      var on = b.dataset.val === state.group;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $$('[data-action="set-cat"]').forEach(function (b) {
      var on = b.dataset.val === state.category;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $$('[data-action="set-status"]').forEach(function (b) {
      var on = b.dataset.val === state.status;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var fq = document.getElementById('filterQ');
    if (fq && fq.value !== state.q) fq.value = state.q;
    var fc = document.querySelector('.fclear');
    if (fc) fc.hidden = !state.q;
    syncCompactFilters();
    updateRailSummary();
  }
  function setRange(key) {
    if (state.popover) closePopover(false);
    if (key === state.range) return;
    state.range = key;
    syncFilterRail();
    if (state.route.name === 'highlights') {
      loadHighlights(true);
      return;
    }
    if (state.route.name === 'arena') {
      state.arena.top2Seq++;
      loadArenaPk(true);
      return;
    }
    if (state.route.name === 'gifters') {
      state.consumers.page = 1;
      loadConsumers(true);
      return;
    }
    if (state.route.name === 'gifter') {
      loadConsumerDetail(state.route.uid, true);
      return;
    }
    loadData({ force: true, reason: 'range' });
    if (state.route.name === 'overview' && state.overviewTab === 'gifters') loadUniverseGifters(false);
    if (state.route.name === 'room' && state.tab === 'search' && (state.roomSearch.q || '').trim()) {
      state.roomSearch.rangeOverride = '';
      runRoomSearch(false);
    }
  }
  function setGroup(val) {
    if (state.group === val) return;
    state.group = val;
    syncFilterRail();
    renderContent();
    if (state.overviewTab === 'gifters') loadUniverseGifters(false);
  }
  function setCategory(val) {
    if (state.category === val) return;
    state.category = val;
    syncFilterRail();
    renderContent();
  }
  function setStatus(val) {
    if (state.status === val) return;
    state.status = val;
    syncFilterRail();
    renderContent();
  }
  function clearChip(chip) {
    if (chip === 'group') state.group = 'all';
    else if (chip === 'cat') state.category = 'all';
    else if (chip === 'status') state.status = 'all';
    else if (chip === 'q') state.q = '';
    syncFilterRail();
    renderContent();
    if (chip === 'group' && state.overviewTab === 'gifters') loadUniverseGifters(false);
  }
  function clearFilters() {
    state.group = 'all';
    state.category = 'all';
    state.status = 'all';
    state.q = '';
    syncFilterRail();
    renderContent();
    if (state.overviewTab === 'gifters') loadUniverseGifters(false);
  }

  /* ============================================================
     filter rail markup
     ============================================================ */
  function timeSegInnerHTML() {
    var h = '';
    RANGES.forEach(function (r) {
      var on = state.range === r[0];
      h += '<button type="button" class="seg-btn' + (on ? ' is-on' : '') + '" data-action="range" data-range="' + r[0] + '" aria-pressed="' + on + '">' + r[1] + '</button>';
    });
    var customOn = state.range === 'custom';
    h += '<button type="button" class="seg-btn seg-more' + (customOn ? ' is-on' : '') + '" data-action="toggle-custom" aria-haspopup="dialog" aria-expanded="' + (state.popover ? 'true' : 'false') + '">' +
      (customOn ? IC.calendar : '') +
      '<span' + (customOn ? ' class="mono seg-custom-lab"' : '') + '>' + esc(customOn ? customLabel() : '更多') + '</span>' +
      (customOn ? '' : IC.chevDown) +
      '</button>';
    return h;
  }
  function rangePopHTML() {
    return '<div class="range-pop" id="rangePop" role="dialog" aria-label="自定义时间范围" hidden>' +
      '<div class="rp-head"><span class="rp-title">自定义范围</span><span class="rp-en mono">CUSTOM RANGE</span></div>' +
      '<div class="rp-fields">' +
        '<label class="rp-field"><span class="rp-k">开始日期</span><input type="date" id="customFrom" autocomplete="off"></label>' +
        '<span class="rp-arrow" aria-hidden="true"><svg class="ni-ico ni-ico-r" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8h9"/><path d="M8.5 4l4 4-4 4"/></svg></span>' +
        '<label class="rp-field"><span class="rp-k">结束日期</span><input type="date" id="customTo" autocomplete="off"></label>' +
      '</div>' +
      '<div class="rp-err" id="rangeErr" role="alert" hidden></div>' +
      '<div class="rp-foot">' +
        '<span class="rp-hint">含首尾两天 · 最长 366 天</span>' +
        '<span class="rp-acts"><button type="button" class="btn btn-ghost btn-sm" data-action="cancel-custom">取消</button><button type="button" class="btn btn-ink btn-sm" data-action="apply-custom">应用</button></span>' +
      '</div>' +
    '</div>';
  }
  function filterRailHTML(scope) {
    var isOverview = scope === 'overview';
    var h = '<section class="rail' + (isOverview ? ' rail-overview' : '') + '" aria-label="筛选">';
    h += '<div class="rail-in">';
    h += '<div class="rail-lead"><span class="rail-lead-en mono"><i class="rail-sq" aria-hidden="true"></i>FILTER</span><span class="rail-lead-zh">筛选</span></div>';
    // time
    h += '<div class="fsec fsec-time">';
    h += '<div class="fsec-head"><span class="fsec-k">时间范围</span><span class="fsec-en mono">RANGE</span></div>';
    h += '<div class="seg" role="group" aria-label="时间范围">' + timeSegInnerHTML() + '</div>';
    h += rangePopHTML();
    h += '</div>';
    if (isOverview) {
      // group
      h += '<div class="fsec fsec-grp"><div class="fsec-head"><span class="fsec-k">阵营</span><span class="fsec-en mono">ROSTER</span></div><div class="seg" role="group" aria-label="阵营">';
      [['all', '全部'], ['niuniu', '牛牛传媒'], ['bosses', '老板层']].forEach(function (g) {
        var on = state.group === g[0];
        h += '<button type="button" class="seg-btn' + (on ? ' is-on' : '') + '" data-action="set-group" data-val="' + g[0] + '" aria-pressed="' + on + '">' + g[1] + '</button>';
      });
      h += '</div></div>';
      // category
      h += '<div class="fsec fsec-cat"><div class="fsec-head"><span class="fsec-k">分类</span><span class="fsec-en mono">CATEGORY</span></div><div class="seg" role="group" aria-label="分类">';
      h += '<button type="button" class="seg-btn' + (state.category === 'all' ? ' is-on' : '') + '" data-action="set-cat" data-val="all" aria-pressed="' + (state.category === 'all') + '">全部</button>';
      state.categories.forEach(function (c) {
        var on = state.category === c;
        h += '<button type="button" class="seg-btn' + (on ? ' is-on' : '') + '" data-action="set-cat" data-val="' + esc(c) + '" aria-pressed="' + on + '">' + esc(c) + '</button>';
      });
      h += '</div></div>';
      // status
      h += '<div class="fsec fsec-status"><div class="fsec-head"><span class="fsec-k">状态</span><span class="fsec-en mono">STATUS</span></div><div class="seg" role="group" aria-label="开播状态">';
      h += '<button type="button" class="seg-btn' + (state.status === 'all' ? ' is-on' : '') + '" data-action="set-status" data-val="all" aria-pressed="' + (state.status === 'all') + '">全部</button>';
      h += '<button type="button" class="seg-btn' + (state.status === 'ON' ? ' is-on' : '') + '" data-action="set-status" data-val="ON" aria-pressed="' + (state.status === 'ON') + '">直播中</button>';
      h += '</div></div>';
      // search
      h += '<div class="fsec fsec-search"><div class="fsec-head"><span class="fsec-k">搜索</span><span class="fsec-en mono">SEARCH</span></div>';
      h += '<div class="fsearch">' + IC.search +
        '<input id="filterQ" type="search" autocomplete="off" spellcheck="false" placeholder="主播 / 房间号 / 分类" aria-label="筛选主播" value="' + esc(state.q) + '">' +
        '<button type="button" class="fclear" data-action="clear-q" aria-label="清除搜索"' + (state.q ? '' : ' hidden') + '>' + IC.x + '</button>' +
        '</div></div>';
    } else {
      h += '<div class="fsec fsec-scope"><div class="fsec-head"><span class="fsec-k">范围</span><span class="fsec-en mono">SCOPE</span></div>' +
        '<div class="scope-chip">' + IC.user + '<span class="scope-txt">' + esc(state.data && state.data.room ? state.data.room.nick : '当前主播') + '</span><span class="scope-tag mono">SINGLE ROOM</span></div></div>';
    }
    h += '</div>';
    h += '<div class="rail-sum" id="railSum"' + (isOverview && activeFilterCount() > 0 ? '' : ' hidden') + '>' + (isOverview ? filterSummaryInnerHTML() : '') + '</div>';
    h += '</section>';
    return h;
  }

  /* custom range popover */
  function hideRangeErr() {
    var errEl = document.getElementById('rangeErr');
    if (errEl) { errEl.hidden = true; errEl.textContent = ''; }
    var fi = document.getElementById('customFrom'), ti = document.getElementById('customTo');
    if (fi) { fi.classList.remove('is-invalid'); fi.removeAttribute('aria-invalid'); }
    if (ti) { ti.classList.remove('is-invalid'); ti.removeAttribute('aria-invalid'); }
  }
  function openPopover() {
    var pop = document.getElementById('rangePop');
    if (!pop) return;
    state.popover = true;
    var nowMs = Date.now();
    var todayStr = fmtShYMD(nowMs);
    var fromV = (state.range === 'custom' && state.from) ? state.from : fmtShYMD(nowMs - 6 * 86400000);
    var toV = (state.range === 'custom' && state.to) ? state.to : todayStr;
    var fi = document.getElementById('customFrom'), ti = document.getElementById('customTo');
    if (fi) { fi.value = fromV; fi.max = todayStr; }
    if (ti) { ti.value = toV; ti.max = todayStr; }
    hideRangeErr();
    pop.hidden = false;
    var mb = document.querySelector('.seg-more');
    if (mb) mb.setAttribute('aria-expanded', 'true');
    setTimeout(function () { var f = document.getElementById('customFrom'); if (f && !pop.hidden) { try { f.focus(); } catch (e) {} } }, 0);
  }
  function closePopover(restoreFocus) {
    if (!state.popover) return;
    state.popover = false;
    var pop = document.getElementById('rangePop');
    if (pop) pop.hidden = true;
    var mb = document.querySelector('.seg-more');
    if (mb) {
      mb.setAttribute('aria-expanded', 'false');
      if (restoreFocus) { try { mb.focus({ preventScroll: true }); } catch (e) {} }
    }
  }
  function applyCustom() {
    var fi = document.getElementById('customFrom'), ti = document.getElementById('customTo');
    var from = fi ? fi.value : '', to = ti ? ti.value : '';
    var err = validateCustom(from, to);
    if (err) {
      var errEl = document.getElementById('rangeErr');
      if (errEl) { errEl.textContent = err; errEl.hidden = false; }
      if (fi) { fi.classList.add('is-invalid'); fi.setAttribute('aria-invalid', 'true'); }
      if (ti) { ti.classList.add('is-invalid'); ti.setAttribute('aria-invalid', 'true'); }
      return;
    }
    state.popover = false;
    var pop = document.getElementById('rangePop');
    if (pop) pop.hidden = true;
    state.range = 'custom';
    state.from = from;
    state.to = to;
    syncFilterRail();
    var mb = document.querySelector('.seg-more');
    if (mb) { try { mb.focus({ preventScroll: true }); } catch (e) {} }
    if (state.route.name === 'highlights') {
      loadHighlights(true);
      return;
    }
    if (state.route.name === 'arena') {
      state.arena.top2Seq++;
      loadArenaPk(true);
      return;
    }
    if (state.route.name === 'gifters') {
      state.consumers.page = 1;
      loadConsumers(true);
      return;
    }
    if (state.route.name === 'gifter') {
      loadConsumerDetail(state.route.uid, true);
      return;
    }
    loadData({ force: true, reason: 'custom' });
    if (state.route.name === 'overview' && state.overviewTab === 'gifters') loadUniverseGifters(false);
    if (state.route.name === 'room' && state.tab === 'search' && (state.roomSearch.q || '').trim()) {
      state.roomSearch.rangeOverride = '';
      runRoomSearch(false);
    }
  }

  /* ============================================================
     shell & content rendering
     ============================================================ */
  function footerHTML() {
    var days = state.retentionDays || 60;
    return '<footer class="foot">' +
      '<div class="foot-meta"><span>数据来自虎牙直播间实时弹幕与礼物推送 · 明细滚动保留近 <span id="retainDays">' + days + '</span> 天</span><span class="mono">采集起始 <span id="collectStart">—</span></span></div>' +
      '<nav class="foot-nav" aria-label="主站快捷导航">' +
        '<a href="/">星图首页</a>' +
        '<a href="/live-wall">同屏直播</a>' +
        '<a href="/wallet">牛币中心</a>' +
        '<a href="/exam">居民认证考试</a>' +
        '<a href="#/me">我的账本与居民证</a>' +
        '<a href="/admin">协作后台</a>' +
      '</nav>' +
    '</footer>';
  }
  function pageHeadMeta() {
    var days = state.retentionDays || 60;
    if (state.roomsIndex) {
      var startTxt = state.startedAt ? (' · 采集自 ' + fmtDTShort(state.startedAt) + ' 起') : '';
      return state.roomsIndex.length + ' 位主播' + startTxt + ' · 滚动保留近 ' + days + ' 天';
    }
    return '正在加载数据…';
  }
  function renderShell() {
    if (state.route.name === 'overview') {
      viewEl.innerHTML =
        '<div id="errHost"></div>' +
        '<div class="page-head"><div class="ph-left">' +
          '<div class="ph-eyebrow mono"><i class="rail-sq" aria-hidden="true"></i>OVERVIEW</div>' +
          '<h1 class="ph-title">总览</h1>' +
        '</div><div class="ph-meta mono" id="phMeta">' + esc(pageHeadMeta()) + '</div></div>' +
        '<div id="railHost">' + filterRailHTML('overview') + '</div>' +
        '<div id="covHost"></div>' +
        '<div id="content"></div>' +
        footerHTML();
    } else if (state.route.name === 'room') {
      viewEl.innerHTML =
        '<div id="errHost"></div>' +
        '<div class="crumb-row">' +
          '<a class="back" href="#/">' + IC.arrowLeft + '总览</a>' +
          '<span class="crumb-cur mono">/ ROOM <span class="crumb-id">' + esc(state.route.id) + '</span></span>' +
          '<span class="crumb-time mono">刷新于 <span id="crumbTime">--:--:--</span></span>' +
        '</div>' +
        '<div id="railHost">' + filterRailHTML('room') + '</div>' +
        '<div id="covHost"></div>' +
        '<div id="content"></div>' +
        footerHTML();
    } else if (state.route.name === 'highlights') {
      document.title = '高光名场面雷达 · 牛牛宇宙';
      viewEl.innerHTML =
        '<div id="errHost"></div>' +
        '<div class="page-head"><div class="ph-left">' +
          '<div class="ph-eyebrow mono"><i class="rail-sq" aria-hidden="true"></i>HIGHLIGHTS</div>' +
          '<h1 class="ph-title">高光名场面雷达</h1>' +
        '</div><div class="ph-meta mono">自动捕获 10 房弹幕密度尖峰 · Top 3 热词 · 一键回放前后 1 分钟</div></div>' +
        '<div id="railHost">' + highlightsRailHTML() + '</div>' +
        '<div id="content"></div>' +
        footerHTML();
    } else if (state.route.name === 'arena') {
      document.title = '对决与作息 · 牛牛宇宙';
      viewEl.innerHTML =
        '<div id="errHost"></div>' +
        '<div class="page-head"><div class="ph-left">' +
          '<div class="ph-eyebrow mono"><i class="rail-sq" aria-hidden="true"></i>ARENA & SCHEDULE</div>' +
          '<h1 class="ph-title">对决与作息</h1>' +
        '</div><div class="ph-meta mono">双主播同周期 PK · 共同水友重合度 · 10×24 昼夜作息矩阵</div></div>' +
        '<div id="railHost">' + arenaRailHTML() + '</div>' +
        '<div id="content"></div>' +
        footerHTML();
    } else if (state.route.name === 'gifters') {
      document.title = '牛牛欧非榜 · 牛牛宇宙';
      viewEl.innerHTML =
        '<div id="errHost"></div>' +
        '<div class="page-head"><div class="ph-left">' +
          '<div class="ph-eyebrow mono"><i class="rail-sq" aria-hidden="true"></i>LUCK & PATRONS</div>' +
          '<h1 class="ph-title">牛牛欧非榜</h1>' +
        '</div><div class="ph-meta mono">总投入 · 总开出 · 欧非差额 · 盲盒爆率</div></div>' +
        giftersSearchHeroHTML() +
        '<div id="railHost">' + giftersRailHTML() + '</div>' +
        '<div id="content"></div>' +
        footerHTML();
      if (state.consumers.autoFocus) {
        state.consumers.autoFocus = false;
        var af = document.getElementById('csSearchQ');
        if (af) { af.focus(); }
      }
    } else if (state.route.name === 'gifter') {
      document.title = '欧非账本 · 牛牛宇宙';
      viewEl.innerHTML =
        '<div id="errHost"></div>' +
        '<div class="crumb-row">' +
          '<a class="back" href="#/gifters">' + IC.arrowLeft + '返回牛牛欧非榜</a>' +
          '<span class="crumb-cur mono">/ PATRON <span class="crumb-id">' + esc(state.route.uid) + '</span></span>' +
          '<button type="button" class="btn btn-ghost btn-xs cs-switch-btn" data-action="cs-focus-search">' + IC.search + '<span>换人查</span></button>' +
          '<span class="crumb-time mono">刷新于 <span id="crumbTime">--:--:--</span></span>' +
        '</div>' +
        '<div id="railHost">' + gifterDetailRailHTML() + '</div>' +
        '<div id="content"></div>' +
        footerHTML();
    } else if (state.route.name === 'me') {
      document.title = '我的数据账本与隐私中心 · 牛牛宇宙';
      viewEl.innerHTML =
        '<div id="errHost"></div>' +
        '<div class="page-head"><div class="ph-left">' +
          '<div class="ph-eyebrow mono"><i class="rail-sq" aria-hidden="true"></i>PERSONAL LEDGER & PRIVACY</div>' +
          '<h1 class="ph-title">我的数据账本与隐私中心</h1>' +
        '</div><div class="ph-meta mono">零手机号 · 虎牙弹幕 6 位口令认证 · 自主控制公开开关</div></div>' +
        '<div id="content"></div>' +
        footerHTML();
    } else {
      document.title = '牛牛每日晚报 · 牛牛宇宙';
      viewEl.innerHTML =
        '<div id="errHost"></div>' +
        '<div class="page-head"><div class="ph-left">' +
          '<div class="ph-eyebrow mono"><i class="rail-sq" aria-hidden="true"></i>DAILY DIGEST</div>' +
          '<h1 class="ph-title">牛牛每日晚报</h1>' +
        '</div><div class="ph-meta mono">10 人小宇宙日结头版 · 永久留存历史期号 · 一键导出高清 PNG 战报图</div></div>' +
        '<div id="content"></div>' +
        footerHTML();
    }
    syncTopNav();
    if (state.route.name === 'overview') syncCompactFilters();
    if (state.startedAt || (state.data && state.data.collection_started_at)) {
      var cs = document.getElementById('collectStart');
      if (cs) cs.textContent = fmtDTShort(state.startedAt || state.data.collection_started_at);
    }
    renderCovBar();
  }
  function swapContent(content, html) {
    if (content.__lastHtml === html) return;
    var ae = document.activeElement, sel = null;
    if (ae && content.contains(ae)) {
      if (ae.classList && ae.classList.contains('tab')) sel = '.tab[data-tab="' + ae.dataset.tab + '"]';
      else if (ae.dataset && ae.dataset.uid) sel = '[data-action="view-user"][data-uid="' + String(ae.dataset.uid).replace(/"/g, '\\"') + '"]';
      else if (ae.dataset && ae.dataset.action === 'set-ov-tab' && ae.dataset.mode) sel = '[data-action="set-ov-tab"][data-mode="' + ae.dataset.mode + '"]';
      else if (ae.dataset && ae.dataset.action) sel = '[data-action="' + ae.dataset.action + '"]';
      else if (ae.id) sel = '#' + ae.id;
    }
    content.__lastHtml = html;
    content.innerHTML = html;
    if (sel) { try { var ne = content.querySelector(sel); if (ne) ne.focus({ preventScroll: true }); } catch (e) {} }
  }
  function renderContent() {
    var content = document.getElementById('content');
    if (!content) return;
    var key = dataKey();
    var hasMatching = !!(state.data && state.dataKey === key);
    if (hasMatching) {
      content.classList.remove('is-stale');
      content.removeAttribute('aria-busy');
      state.hasReal = true;
      swapContent(content, state.route.name === 'overview' ? overviewMainHTML(state.data) : detailMainHTML(state.data));
      afterContentRender();
      return;
    }
    if (state.error && !state.loading) {
      content.classList.remove('is-stale');
      content.removeAttribute('aria-busy');
      state.hasReal = false;
      swapContent(content, errorStateHTML(state.route.name, state.error));
      afterContentRender();
      return;
    }
    if (!state.hasReal) {
      content.__lastHtml = '';
      content.innerHTML = skeletonHTML(state.route.name);
      content.setAttribute('aria-busy', 'true');
    } else {
      content.classList.toggle('is-stale', !!state.loading);
    }
  }
  function afterContentRender() {
    positionTabThumb();
  }
  function errorStateHTML(route, err) {
    var title = err === 'notfound' ? '未找到该主播' : '数据加载失败';
    var sub = err === 'notfound' ? '房间不存在或已下线，请返回总览' : '请检查网络连接后重试';
    return '<div class="card err-state">' +
      '<span class="empty-ic">' + IC.alert + '</span>' +
      '<div class="err-t">' + esc(title) + '</div>' +
      '<div class="err-s">' + esc(sub) + (err && err !== 'notfound' ? '（' + esc(err) + '）' : '') + '</div>' +
      '<div class="err-actions"><button type="button" class="btn btn-ink btn-sm" data-action="retry-all">重试</button>' +
      (route === 'room' ? '<a class="btn btn-ghost btn-sm" href="#/">返回总览</a>' : '') + '</div>' +
    '</div>';
  }

  /* ============================================================
     skeleton
     ============================================================ */
  function skeletonHTML(route) {
    if (route === 'overview') {
      var tiles = '';
      for (var i = 0; i < 3; i++) tiles += '<div class="card sk sk-tile"><span class="sk sk-line" style="width:38%"></span><span class="sk sk-num sk-num-sm"></span><span class="sk sk-line" style="width:60%"></span><span class="sk sk-line" style="width:44%"></span></div>';
      var rows = '';
      for (var j = 0; j < 5; j++) rows += '<div class="sk-row"><span class="sk sk-dot"></span><span class="sk sk-line" style="flex:1;max-width:46%"></span><span class="sk sk-line" style="width:76px"></span></div>';
      return '<div class="bento is-loading" aria-hidden="true">' +
        '<div class="card sk sk-hero"><span class="sk sk-line" style="width:30%"></span><span class="sk sk-num"></span><span class="sk sk-line" style="width:44%"></span><span class="sk sk-line" style="width:66%"></span><span class="sk sk-strip"></span></div>' +
        '<div class="card sk sk-side"><span class="sk sk-line" style="width:42%"></span><span class="sk sk-line" style="width:100%;height:34px"></span><span class="sk sk-line" style="width:100%;height:34px"></span><span class="sk sk-line" style="width:100%;height:34px"></span></div>' +
        tiles + '</div>' +
        '<div class="sk-sec"><span class="sk sk-line" style="width:150px;height:15px"></span></div>' +
        '<div class="card sk-rows">' + rows + '</div>' +
        '<div class="sr-only" role="status">正在加载数据…</div>';
    }
    var ms = '';
    for (var k = 0; k < 8; k++) ms += '<div class="card sk sk-m"><span class="sk sk-line" style="width:46%"></span><span class="sk sk-num sk-num-sm"></span><span class="sk sk-line" style="width:64%"></span></div>';
    return '<div class="card sk sk-room" aria-hidden="true"><span class="sk sk-av64"></span><div class="sk-room-t"><span class="sk sk-line" style="width:180px;height:22px"></span><span class="sk sk-line" style="width:260px;max-width:80%"></span></div><span class="sk sk-num" style="width:140px;margin-top:0"></span></div>' +
      '<div class="sk-metrics" style="margin-top:12px" aria-hidden="true">' + ms + '</div>' +
      '<div class="sk-sec"><span class="sk sk-line" style="width:150px;height:15px"></span></div>' +
      '<div class="card sk-chart" aria-hidden="true"><span class="sk sk-line" style="width:38%"></span><span class="sk" style="height:180px;width:100%;border-radius:8px"></span></div>' +
      '<div class="sr-only" role="status">正在加载数据…</div>';
  }

  /* ============================================================
     overview
     ============================================================ */
  function overviewMainHTML(d) {
    var f = buildFilteredView(d);
    return '<div class="bento' + (f.revenueHidden ? ' is-heat' : '') + '">' + heroHTML(d, f) + statsHTML(d, f) + statusCardHTML(d, f) + '</div>' +
      '<div class="overview-body">' + rankingSectionHTML(d, f) +
        '<aside class="overview-insights">' + shareChartHTML(f) + duelCardHTML(d) + '</aside>' +
      '</div>';
  }
  var STAR_LINK_FALLBACK = {
    '10188': { slug: 'dank1ng', is_core: 1 },
    '116864': { slug: 'sudi', is_core: 1 },
    '31460383': { slug: 'liaoliao', is_core: 0 },
    '31442620': { slug: 'qiaoqiao', is_core: 0 },
    '31456621': { slug: 'huashengmi', is_core: 0 },
    '31461014': { slug: 'xiaowei', is_core: 0 },
    '31460373': { slug: 'bangbang', is_core: 0 },
    '25294100': { slug: 'liyuxuan', is_core: 0 },
    '30279668': { slug: 'kevin', is_core: 0 },
    '31460449': { slug: 'xiaoshuang', is_core: 0 },
  };
  function resolveRoomLinks(room) {
    var rid = String((room && room.room_id) || room || '').trim();
    var fb = STAR_LINK_FALLBACK[rid] || null;
    var slug = (room && room.slug) ? String(room.slug) : (fb ? fb.slug : '');
    var isCore = (room && room.is_core != null) ? Number(room.is_core) === 1 : (fb ? fb.is_core === 1 : (room && (room.group === 'boss_behind' || room.group === 'boss_niuniu')));
    var starUrl = (room && typeof room.star_url === 'string' && room.star_url.indexOf('/star/') === 0)
      ? room.star_url
      : (slug && !isCore ? ('/star/' + encodeURIComponent(slug)) : '');
    var huyaUrl = (room && typeof room.huya_url === 'string' && /^https:\/\/www\.huya\.com\//.test(room.huya_url))
      ? room.huya_url
      : (rid ? ('https://www.huya.com/' + encodeURIComponent(rid)) : '');
    var liveWallUrl = rid ? ('/live-wall?rooms=' + encodeURIComponent(rid) + '&layout=1') : '/live-wall';
    return { roomId: rid, slug: slug, isCore: isCore, starUrl: starUrl, huyaUrl: huyaUrl, liveWallUrl: liveWallUrl };
  }
  function roleBadgeHTML(r) {
    if (!r || !r.role) return '';
    var cls = r.group === 'boss_behind' ? ' is-behind' : (r.group === 'boss_niuniu' ? ' is-boss' : '');
    return '<span class="role-tag' + cls + '" title="' + esc(r.tagline || r.group_label || r.role) + '">' + esc(r.role) + '</span>';
  }
  function duelCardHTML(d) {
    var rooms = (d && Array.isArray(d.rooms)) ? d.rooms : [];
    if (!rooms.length) return '';
    var revHidden = !!(d && d.revenue_hidden);
    var behind = { rev: 0, chats: 0, live: 0, n: 0, nick: '黑心大老板' };
    var boss = { rev: 0, chats: 0, live: 0, n: 0, nick: '牛牛老板' };
    var staff = { rev: 0, chats: 0, live: 0, n: 0 };
    rooms.forEach(function (r) {
      var rev = revHidden ? 0 : num(r.revenue), ch = num(r.chats), on = r.live_status === 'ON' ? 1 : 0;
      if (r.group === 'boss_behind') { behind.rev += rev; behind.chats += ch; behind.live += on; behind.n++; behind.nick = r.nick || behind.nick; }
      else if (r.group === 'boss_niuniu') { boss.rev += rev; boss.chats += ch; boss.live += on; boss.n++; boss.nick = r.nick || boss.nick; }
      else { staff.rev += rev; staff.chats += ch; staff.live += on; staff.n++; }
    });
    var B = (d && d.boss_vs_staff) || null;
    var pBehind, pBoss, pStaff, quote;
    if (revHidden) {
      var totalChats = behind.chats + boss.chats + staff.chats;
      pBehind = (B && B.behind && B.behind.share_pct != null) ? num(B.behind.share_pct) : (totalChats > 0 ? (behind.chats / totalChats * 100) : 0);
      pBoss = (B && B.boss && B.boss.share_pct != null) ? num(B.boss.share_pct) : (totalChats > 0 ? (boss.chats / totalChats * 100) : 0);
      pStaff = (B && B.staff && B.staff.share_pct != null) ? num(B.staff.share_pct) : (totalChats > 0 ? (staff.chats / totalChats * 100) : 0);
      quote = (B && B.headline) || (totalChats > 0 ? '按今日弹幕热度实时统计老板与员工阵营声量占比' : '全员蓄力中，等待开播整活');
    } else {
      var total = behind.rev + boss.rev + staff.rev;
      pBehind = total > 0 ? (behind.rev / total * 100) : 0;
      pBoss = total > 0 ? (boss.rev / total * 100) : 0;
      pStaff = total > 0 ? (staff.rev / total * 100) : 0;
      quote = '全员蓄力中，等待开播整活';
      if (total > 0) {
        if (behind.rev > boss.rev + staff.rev) quote = '黑心大老板降维打击，全员瑟瑟发抖';
        else if (staff.rev > boss.rev && staff.rev >= behind.rev) quote = '牛牛员工倒反天罡，正在反向养老板！';
        else if (boss.live === 0 && behind.live === 0 && staff.live > 0) quote = '两位老板带薪摸鱼中，全靠员工苦苦支撑';
        else if (boss.rev >= staff.rev && boss.rev > 0) quote = '苏老板亲自下场扛 KPI，带头冲锋';
        else quote = '幕后资方与牛牛传媒势均力敌，全员发力中';
      } else if (staff.live > 0 && boss.live === 0 && behind.live === 0) {
        quote = '老板未开播摸鱼中，牛牛员工正在加班';
      }
    }
    var behindVal = revHidden ? (fmtInt(behind.chats) + ' 条') : ('¥' + money(behind.rev));
    var bossVal = revHidden ? (fmtInt(boss.chats) + ' 条') : ('¥' + money(boss.rev));
    var staffVal = revHidden ? (fmtInt(staff.chats) + ' 条') : ('¥' + money(staff.rev));
    var behindSub = revHidden ? ('热度占比 ' + pBehind.toFixed(1) + '% · ' + (behind.live ? '直播中' : '未开播')) : ('弹幕 ' + fmtInt(behind.chats) + ' · ' + (behind.live ? '直播中' : '未开播'));
    var bossSub = revHidden ? ('热度占比 ' + pBoss.toFixed(1) + '% · ' + (boss.live ? '直播中' : '未开播')) : ('弹幕 ' + fmtInt(boss.chats) + ' · ' + (boss.live ? '直播中' : '未开播'));
    var staffSub = revHidden ? ('热度占比 ' + pStaff.toFixed(1) + '% · 直播中 ' + staff.live + '/' + staff.n) : ('弹幕 ' + fmtInt(staff.chats) + ' · 直播中 ' + staff.live + '/' + staff.n);
    return '<section class="card duel-card" aria-label="老板与员工实时' + (revHidden ? '热度' : '贡献') + '对决">' +
      '<div class="duel-top">' +
        '<div class="eyebrow"><span class="eyebrow-idx">[PK]</span><span class="eyebrow-zh">' + (revHidden ? '今天谁在扛热度？' : '今天谁在养公司？') + '</span><span class="eyebrow-en">BOSS VS STAFF</span></div><span class="duel-scope">全站 · 老板与员工</span>' +
        '<span class="duel-quote">' + esc(quote) + '</span>' +
      '</div>' +
      '<div class="duel-bar" aria-hidden="true">' +
        (pBehind > 0 ? '<span class="duel-seg is-behind" style="width:' + pBehind.toFixed(1) + '%"></span>' : '') +
        (pBoss > 0 ? '<span class="duel-seg is-boss" style="width:' + pBoss.toFixed(1) + '%"></span>' : '') +
        (pStaff > 0 ? '<span class="duel-seg is-staff" style="width:' + pStaff.toFixed(1) + '%"></span>' : '') +
      '</div>' +
      '<div class="duel-cols">' +
        '<div class="duel-item"><div class="duel-head"><span><i class="duel-dot is-behind"></i>黑心大老板 · ' + esc(behind.nick) + '</span><span class="mono">' + pBehind.toFixed(1) + '%</span></div><div class="duel-val">' + behindVal + '</div><div class="duel-sub">' + behindSub + '</div></div>' +
        '<div class="duel-item"><div class="duel-head"><span><i class="duel-dot is-boss"></i>牛牛老板 · ' + esc(boss.nick) + '</span><span class="mono">' + pBoss.toFixed(1) + '%</span></div><div class="duel-val">' + bossVal + '</div><div class="duel-sub">' + bossSub + '</div></div>' +
        '<div class="duel-item"><div class="duel-head"><span><i class="duel-dot is-staff"></i>牛牛传媒（' + staff.n + ' 位主播）</span><span class="mono">' + pStaff.toFixed(1) + '%</span></div><div class="duel-val">' + staffVal + '</div><div class="duel-sub">' + staffSub + '</div></div>' +
      '</div>' +
    '</section>';
  }
  function loadUniverseGifters(force) {
    if (!(state.memberAuth && state.memberAuth.is_super_admin) || (state.data && state.data.revenue_hidden)) return;
    var G = state.gifters;
    var key = state.group + '|' + currentRangeQuery();
    if (!force && G.key === key && (G.data || G.loading)) return;
    var seq = ++G.seq;
    G.key = key;
    G.loading = true;
    G.error = '';
    if (state.overviewTab === 'gifters') renderContent();
    var url = 'api/group/gifters?' + currentRangeQuery() + '&group=' + encodeURIComponent(state.group) + '&limit=30';
    fetch(url, { cache: 'no-store', headers: { Accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (payload) {
        if (seq !== G.seq) return;
        G.loading = false; G.error = ''; G.data = payload;
        if (state.route.name === 'overview' && state.overviewTab === 'gifters') renderContent();
      })
      .catch(function (err) {
        if (seq !== G.seq) return;
        G.loading = false; G.error = (err && err.message) ? err.message : '网络错误';
        if (state.route.name === 'overview' && state.overviewTab === 'gifters') renderContent();
      });
  }
  function roomRowHTML(r, idx, total, awards, revHidden) {
    var share = revHidden
      ? (r.share_pct != null ? Math.max(0, num(r.share_pct) / 100) : (total > 0 ? num(r.chats) / total : 0))
      : (total > 0 ? num(r.revenue) / total : 0);
    var pct = pctText(share);
    var lit = share > 0 ? Math.min(8, Math.max(1, Math.round(share * 8))) : 0;
    var rankCls = idx === 0 ? ' is-p1' : (idx === 1 || idx === 2 ? ' is-p2' : '');
    var extra = '';
    if (r.badge_name) extra += ' · 粉丝牌 ' + esc(r.badge_name);
    if (num(r.fans) > 0) extra += ' · 粉丝 ' + esc(fmtCompact(r.fans));
    var metaLine = '房间号：' + esc(r.room_id) + ' · ' + esc(r.category || '未分类');
    var aw = '';
    if (!revHidden && awards && awards.champId === String(r.room_id)) aw += '<span class="award-tag is-champ">今日销冠</span>';
    if (revHidden && awards && awards.hotId === String(r.room_id)) aw += '<span class="award-tag is-champ">今日热度王</span>';
    if (awards && awards.grindId === String(r.room_id)) aw += '<span class="award-tag is-grind">卷王</span>';
    var rkRevTip = (!revHidden && (r.revenue_source === 'exp' || r.revenue_source === 'hybrid') && r.gift_revenue != null)
      ? (' title="虎牙官方经验营收 ¥' + money(r.revenue) + ' · 礼物实采产出 ¥' + money(r.gift_revenue) + '"')
      : '';
    var numsHTML = revHidden
      ? ('<span class="rk-nums"><span class="rk-rev mono">' + fmtInt(r.chats) + ' 条</span><span class="rk-chat mono">活跃 ' + fmtInt(r.active_users) + ' 人</span></span>')
      : ('<span class="rk-nums"><span class="rk-rev mono"' + rkRevTip + '>¥' + money(r.revenue) + '</span><span class="rk-chat mono">弹幕 ' + fmtInt(r.chats) + '</span></span>');
    var ariaTxt = revHidden
      ? ((r.nick || r.room_id) + '，' + statusMeta(r.live_status).label + '，弹幕 ' + fmtInt(r.chats) + ' 条，热度占比 ' + pct)
      : ((r.nick || r.room_id) + '，' + statusMeta(r.live_status).label + '，流水 ¥' + money(r.revenue) + '，弹幕 ' + fmtInt(r.chats) + '，占比 ' + pct);
    var rLk = resolveRoomLinks(r);
    var quickBtns = '<div class="rk-quick">' +
      (rLk.starUrl ? ('<a class="rk-qbtn" href="' + esc(rLk.starUrl) + '" title="进入 ' + esc(r.nick || r.room_id) + ' 专属星球">星球</a>') : '') +
      '<a class="rk-qbtn" href="' + esc(rLk.liveWallUrl) + '" title="在同屏直播打开 ' + esc(r.nick || r.room_id) + '">同屏</a>' +
    '</div>';
    return '<div class="rk-item">' +
      '<a class="rk-row" href="#/room/' + encodeURIComponent(r.room_id) + '" aria-label="' + esc(ariaTxt) + '">' +
        '<span class="rk-idx mono' + rankCls + '">' + pad2(idx + 1) + '</span>' +
        avatarHTML(r.avatar_proxy || r.avatar, r.nick, 'av-44') +
        '<span class="rk-info">' +
          '<span class="rk-name-line"><span class="rk-nick" title="' + esc(r.nick || '') + '">' + esc(r.nick || r.room_id) + '</span>' + roleBadgeHTML(r) + aw + statusPill(r.live_status) + '</span>' +
          '<span class="rk-meta">' + metaLine + '<span class="rk-extra">' + extra + '</span></span>' +
        '</span>' +
        numsHTML +
        '<span class="rk-share" aria-hidden="true">' + meterHTML(lit) + '<span class="rk-pct mono">' + pct + '</span></span>' +
        '<span class="rk-chev" aria-hidden="true">' + IC.chevRight + '</span>' +
      '</a>' +
      quickBtns +
    '</div>';
  }
  function universeGiftersHTML() {
    var G = state.gifters;
    var key = state.group + '|' + currentRangeQuery();
    if (G.loading || G.key !== key) {
      return '<div class="pal-note" style="padding:32px 12px"><i class="spin" aria-hidden="true"></i>正在汇总全宇宙大哥榜…</div>';
    }
    if (G.error) {
      return '<div class="empty"><span class="empty-ic">' + IC.alert + '</span><div class="empty-t">加载失败</div><div class="empty-s">' + esc(G.error) + '</div><button type="button" class="btn btn-ink btn-sm" data-action="reload-gifters">重试</button></div>';
    }
    var arr = (G.data && Array.isArray(G.data.gifters)) ? G.data.gifters : [];
    if (!arr.length) {
      return '<div class="empty"><span class="empty-ic">' + IC.gift + '</span><div class="empty-t">暂无送礼记录</div><div class="empty-s">当前时间范围与阵营下暂无大哥消费记录</div></div>';
    }
    var rows = arr.map(function (u, i) {
      var rankCls = i === 0 ? ' is-p1' : (i === 1 || i === 2 ? ' is-p2' : '');
      var amt = num(u.amount) > 0 ? '<span class="amt mono">¥' + money(u.amount) + '</span>' : '<span class="free">免费</span>';
      var rChips = (u.rooms || []).slice(0, 3).map(function (rm) {
        return '<span class="uf-rm">' + esc(rm.nick) + (num(rm.amount) > 0 ? (' ¥' + money(rm.amount)) : '') + '</span>';
      }).join('');
      return '<tr>' +
        '<td class="c-idx"><span class="t-idx' + rankCls + '">' + pad2(i + 1) + '</span></td>' +
        '<td>' + userCellHTML(u.uid, u.nick, u.avatar, '',u.clickable,u.verified,u.anonymous,u.cosmetics) + (rChips ? '<div class="uf-rooms">' + rChips + '</div>' : '') + '</td>' +
        '<td class="ta-r">' + amt + '</td>' +
        '<td class="ta-r"><span class="cnt">' + fmtInt(u.count) + ' 次</span></td>' +
        '<td class="ta-r c-act"><button type="button" class="btn-xs" data-action="view-user" data-uid="' + esc(u.uid) + '" data-nick="' + esc(u.nick || '') + '" data-avatar="' + esc(safeAvatar(u.avatar)) + '" data-room="">查看</button></td>' +
      '</tr>';
    }).join('');
    return '<div class="table-scroll"><table class="tbl tbl-rank tbl-universe">' +
      '<colgroup><col class="cw-idx"><col><col class="cw-amt"><col class="cw-cnt"><col class="cw-act"></colgroup>' +
      '<thead><tr><th class="c-idx">#</th><th>大哥 / 投喂主播</th><th class="ta-r">总金额</th><th class="ta-r">次数</th><th class="ta-r c-act">操作</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>';
  }
  function heroHTML(d, f) {
    var t = f.totals, filtered = f.filtered, n = f.rooms.length, totalRooms = f.totalRooms;
    var revHidden = !!f.revenueHidden;
    var dg = d.growth || {};
    var ms = revHidden ? fmtInt(t.chats) : money(t.revenue);
    var numCls = ms.length >= 13 ? ' is-xlong' : (ms.length >= 9 ? ' is-long' : '');
    var eyebrowZh = revHidden
      ? (filtered ? (d.range.label + ' · 筛选后 ' + n + ' 位主播弹幕热度') : (d.range.label + ' · 全站弹幕热度'))
      : (filtered ? (d.range.label + ' · 筛选后 ' + n + ' 位主播流水') : (d.range.label + ' · 所有主播流水'));
    var growthLine;
    if (filtered) {
      growthLine = '<span>筛选视图</span><span class="hero-prev">合计按筛选后的 ' + n + ' 位主播重算，环比不适用</span>';
    } else if (revHidden) {
      if (dg.chats === null || dg.chats === undefined) growthLine = '<span>较上期</span>' + growthHTML(null, false);
      else growthLine = '<span>较上期</span>' + growthHTML(dg.chats, false) + '<span class="hero-prev">上期 ' + fmtInt(d.prev ? d.prev.chats : 0) + ' 条</span>';
    } else if (dg.revenue === null || dg.revenue === undefined) {
      growthLine = '<span>较上期</span>' + growthHTML(null, false);
    } else {
      growthLine = '<span>较上期</span>' + growthHTML(dg.revenue, false) + '<span class="hero-prev">上期 ¥' + money(d.prev ? d.prev.revenue : 0) + '</span>';
    }
    var meta = '';
    if (!filtered) {
      meta = '<span title="各直播间人数合计（单房去重、跨房按人次累计）">各房活跃人次<b>' + fmtInt(t.active_users) + '</b></span><i aria-hidden="true">·</i>' +
        '<span title="各直播间送礼人数合计">各房送礼人次<b>' + fmtInt(t.gift_users) + '</b></span><i aria-hidden="true">·</i>' +
        '<span>送礼次数<b>' + fmtInt(t.gift_count) + '</b></span><i aria-hidden="true">·</i>' +
        '<span>直播中<b>' + fmtInt(t.live_rooms) + '</b><span class="mono" style="font-size:11.5px;color:var(--muted)">/' + totalRooms + '</span></span>';
    } else {
      meta = '<span title="各直播间弹幕人数合计（按筛选房间求和）">各房弹幕人次<b>' + fmtInt(t.chat_users) + '</b></span><i aria-hidden="true">·</i>' +
        '<span title="各直播间送礼人数合计（按筛选房间求和）">各房送礼人次<b>' + fmtInt(t.gift_users) + '</b></span><i aria-hidden="true">·</i>' +
        '<span>送礼次数<b>' + fmtInt(t.gift_count) + '</b></span><i aria-hidden="true">·</i>' +
        '<span>直播中<b>' + fmtInt(t.live_rooms) + '</b><span class="mono" style="font-size:11.5px;color:var(--muted)">/' + n + '</span></span>';
    }
    var allZero = (revHidden ? true : t.revenue === 0) && t.chats === 0 && t.gift_users === 0 && t.live_rooms === 0;
    var note = '';
    if (filtered && n === 0) note = '当前筛选条件下没有匹配的主播，清除筛选后可查看全部数据';
    else if (allZero) {
      if (num(d.collection_started_at) && num(d.range.to) <= num(d.collection_started_at)) note = '采集开始于 ' + fmtDTShort(d.collection_started_at) + '，该区间早于采集起始时间';
      else note = '主播暂未开播，开播后数据会实时进来';
    }

    var srcSub = '';
    if (!revHidden && (t.revenue_source === 'exp' || t.revenue_source === 'hybrid') && t.gift_revenue != null) {
      var srcTag = t.revenue_source === 'exp' ? '虎牙官方经验口径' : '经验+历史实采拼接';
      srcSub = '<div class="rev-basis mono" title="主数字按虎牙官方主播经验增量（10经验=¥1）折算，与主流数据站一致且不受断连/网页续费守护影响；右侧为实采付费礼物有效产出"><span>' + srcTag + '</span><i>·</i><span>实采礼物产出 ¥' + money(t.gift_revenue) + '</span></div>';
    }
    return '<article class="card hero">' +
      '<div class="card-top">' +
        '<div class="eyebrow"><span class="eyebrow-idx">[01]</span><span class="eyebrow-zh">' + esc(eyebrowZh) + '</span></div>' +
        '<div class="hero-tags">' +
          (filtered ? '<span class="tag-filter">' + IC_SM.filter + '已筛选</span>' : '') +
          '<span class="eyebrow-en">' + (revHidden ? 'CHAT HEAT' : 'GROSS REVENUE') + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="hero-num mono' + numCls + '">' + (revHidden ? ('<span>' + esc(ms) + '</span><span class="cur" style="font-size:.36em;margin-left:6px">条弹幕</span>') : ('<span class="cur">¥</span><span>' + esc(ms) + '</span>')) + '</div>' +
      '<div class="hero-growth">' + growthLine + '</div>' +
      srcSub +
      '<div class="hero-meta">' + meta + '</div>' +
      (note ? '<div class="hero-note">' + esc(note) + '</div>' : '') +
      '</article>';
  }
  function shareChartHTML(f) {
    var totalRooms = f.totalRooms, n = f.rooms.length, filtered = f.filtered;
    var t = f.totals, revHidden = f.revenueHidden;
    var rooms = f.rooms;
    var strip = '';
    var totalMetric = revHidden ? num(t.chats) : num(t.revenue);
    // 接口下发的占比以全站为分母，本地回退计算则沿用筛选后的合计。
    function shareLabel(room) {
      if (revHidden && room.share_pct != null) return '占全站弹幕 ';
      return filtered ? '占筛选结果 ' : (revHidden ? '占全站弹幕 ' : '占全站流水 ');
    }
    if (rooms.length && totalMetric > 0) {
      rooms.forEach(function (r, i) {
        var val = revHidden ? num(r.chats) : num(r.revenue);
        var share = revHidden
          ? (r.share_pct != null ? Math.max(0, num(r.share_pct) / 100) : (totalMetric > 0 ? val / totalMetric : 0))
          : (totalMetric > 0 ? val / totalMetric : 0);
        var pct = pctText(share);
        var tip = revHidden
          ? ((r.nick || r.room_id) + ' · 弹幕 ' + fmtInt(val) + ' 条 · ' + shareLabel(r) + pct)
          : ((r.nick || r.room_id) + ' · ¥' + money(val) + ' · ' + shareLabel(r) + pct);
        var width = Math.min(100, share * 100);
        strip += '<a class="ts-cell' + (i === 0 && val > 0 ? ' is-top' : '') + '" href="#/room/' + encodeURIComponent(r.room_id) + '" data-tip="' + esc(tip) + '" aria-label="' + esc(tip) + '">' +
          '<span class="ts-name">' + esc(r.nick || r.room_id) + '</span>' +
          '<span class="ts-track"><span class="ts-fill" style="width:' + width + '%"></span></span>' +
          '<span class="ts-share">' + esc(pct) + '</span></a>';
      });
    } else {
      strip = '<span class="um-empty">暂无可比较的数据</span>';
    }
    var topRoom = rooms.length && (revHidden ? num(rooms[0].chats) > 0 : num(rooms[0].revenue) > 0) ? rooms[0] : null;
    var defaultTip = topRoom
      ? (revHidden
          ? ('TOP 1 · ' + topRoom.nick + ' · 弹幕 ' + fmtInt(topRoom.chats) + ' 条 · ' + shareLabel(topRoom) + pctText(topRoom.share_pct != null ? num(topRoom.share_pct) / 100 : (t.chats > 0 ? num(topRoom.chats) / t.chats : 0)))
          : ('TOP 1 · ' + topRoom.nick + ' · ¥' + money(topRoom.revenue) + ' · ' + shareLabel(topRoom) + pctText(num(topRoom.revenue) / t.revenue)))
      : (revHidden ? '— 暂无弹幕' : '— 暂无流水');
    var telSub = revHidden
      ? (filtered ? ('筛选后 ' + n + ' 位 · 按弹幕热度降序') : (totalRooms + ' 位 · 按弹幕热度降序'))
      : (filtered ? ('筛选后 ' + n + ' 位 · 按流水降序') : (totalRooms + ' 位 · 按流水降序'));

    return '<section class="card telemetry">' +
        '<div class="tel-head"><h2 class="tel-k">' + (revHidden ? 'HEAT SHARE · 主播弹幕热度占比' : 'ROOM SHARE · 主播流水占比') + '</h2><span class="tel-sub mono">' + esc(telSub) + '</span></div>' +
        '<div class="tel-strip" role="group" aria-label="主播占比，点击进入主播详情">' + strip + '</div>' +
        '<div class="tel-readout mono" id="telReadout" data-default="' + esc(defaultTip) + '">' + esc(defaultTip) + '</div>' +
      '</section>';
  }
  function statusCardHTML(d, f) {
    var on = 0, replay = 0, off = 0;
    f.rooms.forEach(function (r) { if (r.live_status === 'ON') on++; else if (r.live_status === 'REPLAY') replay++; else off++; });
    var online = 0, peak = f.filtered ? 0 : num((d.totals || {}).peak_online);
    f.rooms.forEach(function (r) { online += num(r.online_now); if (f.filtered) peak += num(r.peak_online); });
    return '<article class="card side">' +
      '<div class="card-top"><div class="eyebrow"><span class="eyebrow-idx">[02]</span><span class="eyebrow-zh">直播状态</span></div><span class="eyebrow-en">LIVE STATUS</span></div>' +
      '<ul class="st-list">' +
        '<li><span class="pill st-on"><i class="dot' + (on > 0 ? ' dot-live' : '') + '" aria-hidden="true"></i>直播中</span><span class="st-num">' + fmtInt(on) + '</span></li>' +
        '<li><span class="pill st-replay"><i class="dot" aria-hidden="true"></i>回放</span><span class="st-num">' + fmtInt(replay) + '</span></li>' +
        '<li><span class="pill st-off"><i class="dot" aria-hidden="true"></i>未开播</span><span class="st-num">' + fmtInt(off) + '</span></li>' +
      '</ul>' +
      '<div class="st-foot">' +
        '<div class="st-kv"><span class="st-k">当前人气合计</span><span class="st-v">' + fmtInt(online) + '</span></div>' +
        '<div class="st-kv"><span class="st-k">峰值人气</span><span class="st-v">' + fmtInt(peak) + '</span></div>' +
      '</div>' +
    '</article>';
  }
  function statsHTML(d, f) {
    var t = f.totals, g = d.growth || {};
    var cards;
    if (!f.filtered) {
      cards = [
        { cls: 'stat-a', idx: '[03]', zh: '弹幕数量', en: 'CHATS', num: fmtInt(t.chats), growth: g.chats, filtered: false, cap: '各房累计人次 ' + fmtInt(t.chat_users) + (t.chat_users > 0 ? ' · 人均 ' + (t.chats / t.chat_users).toFixed(1) + ' 条' : ''), tip: '各直播间弹幕人数合计（单房去重、跨房按人次累加）' },
        { cls: 'stat-b', idx: '[04]', zh: '活跃人次', en: 'ACTIVE', num: fmtInt(t.active_users), growth: g.active_users, filtered: false, cap: '各房累计人次 · 单房弹幕 ∪ 送礼去重后合计', tip: '各直播间人数合计（单房内部去重，跨房按人次累加）' },
        { cls: 'stat-c', idx: '[05]', zh: '送礼人次', en: 'GIFTERS', num: fmtInt(t.gift_users), growth: g.gift_users, filtered: false, cap: '各直播间人数合计 · 共 ' + fmtInt(t.gift_count) + ' 次送礼', tip: '各直播间送礼人数合计（单房去重、跨房按人次累加）' }
      ];
    } else {
      cards = [
        { cls: 'stat-a', idx: '[03]', zh: '弹幕数量', en: 'CHATS', num: fmtInt(t.chats), growth: null, filtered: true, cap: t.chat_users > 0 ? '人均 ' + (t.chats / t.chat_users).toFixed(1) + ' 条 / 人次' : '筛选后暂无弹幕', tip: '筛选房间弹幕总数' },
        { cls: 'stat-b', idx: '[04]', zh: '弹幕人次', en: 'CHATTERS', num: fmtInt(t.chat_users), growth: null, filtered: true, cap: '各直播间人数合计（按筛选房间求和）', tip: '各直播间弹幕人数合计（按筛选房间求和）' },
        { cls: 'stat-c', idx: '[05]', zh: '送礼人次', en: 'GIFTERS', num: fmtInt(t.gift_users), growth: null, filtered: true, cap: '各直播间人数合计 · 共 ' + fmtInt(t.gift_count) + ' 次送礼', tip: '各直播间送礼人数合计（按筛选房间求和）' }
      ];
    }
    return cards.map(function (c) {
      var row;
      if (c.filtered) row = '<span class="stat-cap">筛选视图不计算环比</span>';
      else row = '<span class="stat-cap">较上期</span>' + growthHTML(c.growth, false);
      return '<article class="card stat ' + c.cls + '"' + (c.tip ? (' title="' + esc(c.tip) + '"') : '') + '>' +
        '<div class="card-top"><div class="eyebrow"><span class="eyebrow-idx">' + c.idx + '</span><span class="eyebrow-zh">' + c.zh + '</span></div><span class="eyebrow-en">' + c.en + '</span></div>' +
        '<div class="stat-num">' + c.num + '</div>' +
        '<div class="stat-row">' + row + '</div>' +
        '<div class="stat-cap stat-note">' + esc(c.cap) + '</div>' +
      '</article>';
    }).join('');
  }
  function rankingSectionHTML(d, f) {
    var revHidden = !!f.revenueHidden;
    var allowGiftersTab = !revHidden && Boolean(state.memberAuth && state.memberAuth.is_super_admin);
    var total = revHidden ? num(f.totals.chats) : num(f.totals.revenue);
    var mode = state.overviewTab || 'rank';
    if (mode === 'gifters' && !allowGiftersTab) mode = 'rank';
    var sortWord = revHidden ? '按弹幕热度排序' : '按流水排序';
    var meta = mode === 'gifters'
      ? (groupLabelText(state.group) + ' · 大哥消费总榜')
      : (f.filtered ? ('筛选后 ' + f.rooms.length + ' / ' + f.totalRooms + ' 位 · ' + sortWord) : ('共 ' + f.totalRooms + ' 位 · ' + sortWord));
    var allRooms = (d && Array.isArray(d.rooms)) ? d.rooms : [];
    var staffRooms = allRooms.filter(function (r) { return r.group === 'niuniu'; });
    var champ = null, hot = null, grind = null;
    staffRooms.forEach(function (r) {
      if (!revHidden && num(r.revenue) > 0 && (!champ || num(r.revenue) > num(champ.revenue))) champ = r;
      if (revHidden && num(r.chats) > 0 && (!hot || num(r.chats) > num(hot.chats))) hot = r;
      if (num(r.live_seconds) > 0 && (!grind || num(r.live_seconds) > num(grind.live_seconds))) grind = r;
    });
    var awards = { champId: champ ? String(champ.room_id) : '', hotId: hot ? String(hot.room_id) : '', grindId: grind ? String(grind.room_id) : '' };

    var cardBody = '';
    if (mode === 'gifters') {
      cardBody = universeGiftersHTML();
    } else if (!f.rooms.length) {
      var rawQ = state.q.trim();
      var bridgeBtns = rawQ
        ? '<div class="empty-bridge-acts">' +
            '<button type="button" class="btn btn-ink btn-sm" data-action="bridge-palette-q">' + IC.search + '<span>搜已公开水友「' + esc(rawQ) + '」</span></button>' +
            '<button type="button" class="btn btn-ghost btn-sm" data-action="bridge-oufei-q">去欧非榜查「' + esc(rawQ) + '」<svg class="ni-ico ni-ico-r" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8h9"/><path d="M8.5 4l4 4-4 4"/></svg></button>' +
            '<button type="button" class="btn btn-ghost btn-sm" data-action="bridge-chat-q">全站弹幕搜「' + esc(rawQ) + '」</button>' +
            '<button type="button" class="btn btn-ghost btn-sm" data-action="clear-filters">清除筛选</button>' +
          '</div>'
        : '<button type="button" class="btn btn-ink btn-sm" data-action="clear-filters">清除筛选</button>';
      cardBody = '<div class="empty">' +
        '<span class="empty-ic">' + IC.filter + '</span>' +
        '<div class="empty-t">' + (rawQ ? ('未找到名为「' + esc(rawQ) + '」的主播') : '没有符合筛选条件的主播') + '</div>' +
        '<div class="empty-s">' + (rawQ ? '这里只筛选 10 位主播，要查已公开水友发言或欧非战绩请直接点下方入口：' : '试试调整阵营、分类、状态或搜索关键词') + '</div>' +
        bridgeBtns +
      '</div>';
    } else if (mode === 'group') {
      var groups = [
        { key: 'niuniu', label: '牛牛传媒核心主播', sub: 'CS2 事业部 & 无畏契约分部' },
        { key: 'boss_niuniu', label: '牛牛传媒老板', sub: '话事人' },
        { key: 'boss_behind', label: '幕后资方', sub: '影子董事长' }
      ];
      var htmlParts = '';
      groups.forEach(function (gDef) {
        var list = f.rooms.filter(function (r) { return r.group === gDef.key; });
        if (!list.length) return;
        var gRev = 0, gChats = 0, gLive = 0;
        list.forEach(function (r) { if (!revHidden) gRev += num(r.revenue); gChats += num(r.chats); if (r.live_status === 'ON') gLive++; });
        var grpStat = revHidden
          ? ('弹幕 ' + fmtInt(gChats) + ' 条 · 直播中 ' + gLive + '/' + list.length)
          : ('合计 ¥' + money(gRev) + ' · 直播中 ' + gLive + '/' + list.length);
        htmlParts += '<div class="grp-head"><span class="grp-title">' + esc(gDef.label) + ' <span class="mono" style="color:var(--muted);font-weight:500">(' + list.length + '位)</span></span>' +
          '<span class="grp-sub">' + grpStat + '</span></div>';
        list.forEach(function (r, idx) { htmlParts += roomRowHTML(r, idx, total, awards, revHidden); });
      });
      cardBody = htmlParts;
    } else {
      var rows = '';
      f.rooms.forEach(function (r, i) { rows += roomRowHTML(r, i, total, awards, revHidden); });
      cardBody = '<div class="rk-cols" aria-hidden="true"><span>#</span><span></span><span>主播 / 房间</span><span class="ta-r">' + (revHidden ? '弹幕 · 活跃' : '流水 · 弹幕') + '</span><span class="ta-r">占比</span><span></span></div>' + rows;
    }
    var modeDefs = [['rank', '排行'], ['group', '阵营分组']];
    if (allowGiftersTab) modeDefs.push(['gifters', '全宇宙大哥榜']);
    var modeBtns = modeDefs.map(function (m) {
      return '<button type="button" aria-pressed="' + (mode === m[0]) + '" class="rk-mode' + (mode === m[0] ? ' is-on' : '') + '" data-action="set-ov-tab" data-mode="' + m[0] + '">' + m[1] + '</button>';
    }).join('');
    return '<section class="section" aria-labelledby="rkTitle">' +
      '<div class="sec-head">' +
        '<div class="sec-left"><span class="sec-idx mono">[06]</span><h2 id="rkTitle">' + (mode === 'gifters' ? '全宇宙大哥榜' : '主播排行') + '</h2><span class="sec-en mono">' + (mode === 'gifters' ? 'UNIVERSE GIFTERS' : 'ROOM RANKING') + '</span></div>' +
        '<div class="rk-head-right"><div class="rk-modes" role="group" aria-label="视图切换">' + modeBtns + '</div><div class="sec-meta mono">' + esc(meta) + '</div></div>' +
      '</div>' +
      '<div class="card rk-card">' + cardBody + '</div>' +
    '</section>';
  }

  /* ============================================================
     detail
     ============================================================ */
  function isSingleDayRange(d) {
    var k = d.range && d.range.key;
    if (k === 'today' || k === 'yesterday') return true;
    if (k === 'custom' && num(d.range.from) && num(d.range.to)) {
      var a = new Date(num(d.range.from)), b = new Date(num(d.range.to) - 1);
      return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
    }
    return false;
  }
  function detailMainHTML(d) {
    var room = d.room || {};
    var s = d.stats || {};
    var prev = d.prev || null;
    var g = d.growth || {};
    var revHidden = !!(d && d.revenue_hidden);
    var label = d.range ? d.range.label : '';
    var metaBits = ['房间号 ' + esc(room.room_id)];
    if (room.category) metaBits.push('分类 ' + esc(room.category));
    if (room.badge_name) metaBits.push('粉丝牌 ' + esc(room.badge_name));
    if (num(room.fans) > 0) metaBits.push('粉丝 ' + esc(fmtCompact(room.fans)));
    if (room.live_status === 'ON' && room.live_since) metaBits.push('开播于 ' + esc(fmtClock(room.live_since)));
    var metaHTML = metaBits.map(function (m) { return '<span>' + m + '</span>'; }).join('<i aria-hidden="true">·</i>');
    var ms = revHidden ? fmtInt(s.chats) : money(s.revenue);
    var numCls = ms.length >= 13 ? ' is-xlong' : (ms.length >= 9 ? ' is-long' : '');
    var cuGrowth = (prev && num(prev.chat_users) > 0) ? Math.round(((num(s.chat_users) - num(prev.chat_users)) / num(prev.chat_users)) * 1000) / 10 : null;
    var metrics = [];
    if (!revHidden) {
      metrics.push({ idx: '01', label: '营收', val: '<span class="cur">¥</span>' + esc(ms), long: ms.length > 10, growth: g.revenue, cap: prev ? ('上期 ¥' + money(prev.revenue)) : '—' });
    }
    metrics.push(
      { idx: revHidden ? '01' : '02', label: '弹幕数量', val: fmtInt(s.chats), growth: g.chats, cap: prev ? ('上期 ' + fmtInt(prev.chats) + ' 条') : '—' },
      { idx: revHidden ? '02' : '03', label: '活跃人数', val: fmtInt(s.active_users), growth: g.active_users, cap: '弹幕 ∪ 送礼去重' },
      { idx: revHidden ? '03' : '04', label: '送礼人数', val: fmtInt(s.gift_users), growth: g.gift_users, cap: '共 ' + fmtInt(s.gift_count) + ' 次送礼' },
      { idx: revHidden ? '04' : '05', label: '弹幕人数', val: fmtInt(s.chat_users), growth: cuGrowth, cap: prev ? ('上期 ' + fmtInt(prev.chat_users) + ' 人') : '—' },
      { idx: revHidden ? '05' : '06', label: '峰值人气', val: fmtInt(s.peak_online), growth: null, noG: true, cap: '区间最高人气' },
      { idx: revHidden ? '06' : '07', label: '当前人气', val: fmtInt(s.online_now), growth: null, noG: true, cap: '实时人气快照' },
      { idx: revHidden ? '07' : '08', label: '直播时长', val: esc(fmtDur(s.live_seconds)), noG: true, isText: true, cap: '区间累计' }
    );
    var rhPrev = (!revHidden && g.revenue != null) ? ('<span class="rh-prev">上期 ¥' + money(prev ? prev.revenue : 0) + '</span>') : '';
    var rhChatPrev = (revHidden && g.chats != null) ? ('<span class="rh-prev">上期 ' + fmtInt(prev ? prev.chats : 0) + ' 条</span>') : '';
    var metricsHTML = metrics.map(function (m) {
      var gHtml = '';
      if (!m.noG) {
        gHtml = (m.growth === null || m.growth === undefined)
          ? '<span class="g g-null" title="上期无数据" aria-label="上期无数据">—</span>'
          : growthHTML(m.growth, true);
      }
      var valCls = 'm-val mono' + (m.long ? ' is-long' : '') + (m.isText ? ' is-text' : '');
      return '<article class="card metric">' +
        '<div class="m-top"><span class="m-label"><span class="m-idx mono">' + m.idx + '</span>' + m.label + '</span><span class="m-g">' + gHtml + '</span></div>' +
        '<div class="' + valCls + '">' + m.val + '</div>' +
        '<div class="m-cap">' + esc(m.cap) + '</div>' +
      '</article>';
    }).join('');

    var rhBasis = '';
    if (!revHidden && (s.revenue_source === 'exp' || s.revenue_source === 'hybrid') && s.gift_revenue != null) {
      var rhSrc = s.revenue_source === 'exp' ? '官方经验口径' : '经验+历史实采';
      rhBasis = '<div class="rh-basis mono" title="主数字按虎牙官方主播经验增量（10经验=¥1）折算，与主流数据站一致；右侧为实采付费礼物有效产出">' + rhSrc + ' · 实采产出 ¥' + money(s.gift_revenue) + '</div>';
    }
    var rhRight = revHidden
      ? ('<div class="rh-rev">' +
          '<div class="rh-rev-k mono"><span class="zh">' + esc(label) + ' · 弹幕热度</span><span>CHAT HEAT</span></div>' +
          '<div class="rh-rev-num mono' + numCls + '"><span>' + esc(ms) + '</span><span class="cur" style="font-size:.38em;margin-left:4px">条</span></div>' +
          '<div class="rh-growth"><span>较上期</span>' + growthHTML(g.chats, false) + rhChatPrev + '</div>' +
        '</div>')
      : ('<div class="rh-rev">' +
          '<div class="rh-rev-k mono"><span class="zh">' + esc(label) + ' · 营收</span><span>REVENUE</span></div>' +
          '<div class="rh-rev-num mono' + numCls + '"><span class="cur">¥</span><span>' + esc(ms) + '</span></div>' +
          '<div class="rh-growth"><span>较上期</span>' + growthHTML(g.revenue, false) + rhPrev + '</div>' +
          rhBasis +
        '</div>');
    var rLinks = resolveRoomLinks(room);
    var quickLinks =
      (rLinks.starUrl ? ('<a class="rh-quick-btn is-primary" href="' + esc(rLinks.starUrl) + '"><span>进入专属星球 ↗</span></a>') : '') +
      '<a class="rh-quick-btn" href="' + esc(rLinks.liveWallUrl) + '"><span>同屏观看</span></a>' +
      (rLinks.huyaUrl ? ('<a class="rh-quick-btn" href="' + esc(rLinks.huyaUrl) + '" target="_blank" rel="noopener noreferrer"><span>虎牙直播间 ↗</span></a>') : '') +
      '<button type="button" class="rh-quick-btn" data-action="room-to-highlights" data-room="' + esc(room.room_id) + '"><span>高光雷达</span></button>' +
      '<button type="button" class="rh-quick-btn" data-action="room-to-pk" data-room="' + esc(room.room_id) + '"><span>双主播 PK</span></button>' +
      '<button type="button" class="rh-quick-btn" data-action="room-jump-search">' + IC.search + '<span>搜本房弹幕 / 查已公开水友</span></button>';
    return '<section class="room-head" aria-labelledby="roomTitle">' +
        '<div class="rh-main">' +
          avatarHTML(room.avatar_proxy || room.avatar, room.nick, 'av-64') +
          '<div class="rh-text">' +
            '<div class="rh-titleline"><h1 class="rh-name" id="roomTitle">' + esc(room.nick || room.room_id) + '</h1>' + roleBadgeHTML(room) + statusPill(room.live_status) + '</div>' +
            '<div class="rh-meta mono">' + metaHTML + '</div>' +
            '<div class="rh-quick-row">' + quickLinks + '</div>' +
          '</div>' +
        '</div>' +
        rhRight +
      '</section>' +
      '<div class="metrics">' + metricsHTML + '</div>' +
      trendSectionHTML(d) +
      rankingsSectionHTML(d);
  }
  function trendSectionHTML(d) {
    var trend = Array.isArray(d.trend) ? d.trend : [];
    var revHidden = !!(d && d.revenue_hidden);
    var isHour = d.range && (d.range.key === 'today' || d.range.key === 'yesterday');
    var n = trend.length;
    var maxRev = 0, maxChat = 0, any = false;
    trend.forEach(function (b) {
      if (!revHidden) maxRev = Math.max(maxRev, num(b.revenue));
      maxChat = Math.max(maxChat, num(b.chats));
      if ((!revHidden && num(b.revenue) > 0) || num(b.chats) > 0) any = true;
    });
    var meta = isHour ? '24 小时桶 · 按小时' : (n + ' 天 · 按天');
    var body;
    if (!n || !any) {
      body = '<div class="chart-empty">' + IC.inbox + '<div class="ce-t">暂无数据</div><div class="ce-s">该时间范围内没有' + (revHidden ? '弹幕' : '流水与弹幕') + '记录</div></div>';
    } else {
      var dense = n > 60;
      var buckets = '', labels = '';
      var step = isHour ? 3 : (n <= 7 ? 1 : Math.ceil(n / 6));
      var peakRevBucket = null, peakChatBucket = null;
      trend.forEach(function (b, i) {
        var rev = revHidden ? 0 : num(b.revenue), ch = num(b.chats);
        if (!revHidden && (!peakRevBucket || rev > num(peakRevBucket.revenue))) peakRevBucket = b;
        if (!peakChatBucket || ch > num(peakChatBucket.chats)) peakChatBucket = b;
        var hr = (!revHidden && maxRev > 0 && rev > 0) ? Math.max(3, rev / maxRev * 100) : 0;
        var hc = (maxChat > 0 && ch > 0) ? Math.max(3, ch / maxChat * 100) : 0;
        buckets += '<div class="bucket" tabindex="' + (i ? -1 : 0) + '" aria-label="' + esc(fb(b) + ' · 弹幕 ' + fmtInt(ch) + ' 条' + (revHidden ? '' : ' · 流水 ¥' + money(rev))) + '" data-i="' + i + '">' +
          (revHidden ? '' : ('<span class="bar bar-rev" style="height:' + hr.toFixed(1) + '%"></span>')) +
          '<span class="bar bar-chat" style="height:' + hc.toFixed(1) + '%"></span></div>';
        if (i % step === 0) {
          var dt = new Date(num(b.t));
          var txt = isHour ? pad2(dt.getHours()) : (pad2(dt.getMonth() + 1) + '-' + pad2(dt.getDate()));
          labels += '<span class="x-cell"><span>' + txt + '</span></span>';
        } else {
          labels += '<span class="x-cell"></span>';
        }
      });
      function fb(b) { if (!b) return '—'; var x = new Date(num(b.t)); return isHour ? (pad2(x.getHours()) + ':00') : (pad2(x.getMonth() + 1) + '-' + pad2(x.getDate())); }
      var aria = revHidden
        ? ('分时趋势：' + (d.range ? d.range.label : '') + '，' + (isHour ? '按小时共 ' : '按天共 ') + n + ' 个时段。弹幕峰值 ' + fmtInt(maxChat) + ' 条（' + fb(peakChatBucket) + '）。')
        : ('分时趋势：' + (d.range ? d.range.label : '') + '，' + (isHour ? '按小时共 ' : '按天共 ') + n + ' 个时段。流水峰值 ¥' + money(maxRev) + '（' + fb(peakRevBucket) + '），弹幕峰值 ' + fmtInt(maxChat) + ' 条（' + fb(peakChatBucket) + '）。');
      body = '<div class="chart" data-chart role="group" aria-label="' + esc(aria) + '">' +
        '<div class="chart-plot">' +
          '<div class="chart-grid" aria-hidden="true"><i></i><i></i><i></i><i></i></div>' +
          '<div class="chart-buckets' + (dense ? ' is-dense' : '') + '">' + buckets + '</div>' +
          '<div class="chart-tip" role="tooltip" hidden></div>' +
        '</div>' +
        '<div class="chart-x" aria-hidden="true">' + labels + '</div>' +
      '</div>';
    }
    return '<section class="section" aria-labelledby="trendTitle">' +
      '<div class="sec-head">' +
        '<div class="sec-left"><span class="sec-idx mono">[01]</span><h2 id="trendTitle">分时趋势</h2><span class="sec-en mono">TREND</span></div>' +
        '<div class="sec-meta mono">' + esc(meta) + '</div>' +
      '</div>' +
      '<div class="card trend-card">' +
        '<div class="trend-head">' +
          '<div class="legend">' +
            (revHidden ? '' : ('<span class="lg"><i class="sw sw-rev" aria-hidden="true"></i>流水<span class="lg-max mono">峰值 ¥' + money(maxRev) + '</span></span>')) +
            '<span class="lg"><i class="sw sw-chat" aria-hidden="true"></i>弹幕<span class="lg-max mono">峰值 ' + fmtInt(maxChat) + '</span></span>' +
          '</div>' +
          '<span class="trend-note mono">' + (revHidden ? 'CHAT VOLUME · 弹幕热度曲线' : 'DUAL AXIS · 各自按峰值归一') + '</span>' +
        '</div>' +
        body +
      '</div>' +
    '</section>';
  }
  function rankingsSectionHTML(d) {
    var tab = state.tab;
    if (!TABS.some(function (t) { return t.key === tab; })) tab = 'gifters';
    var btns = TABS.map(function (t) {
      var on = t.key === tab;
      return '<button type="button" class="tab" role="tab" id="tab-' + t.key + '" data-action="set-tab" data-tab="' + t.key + '" aria-selected="' + on + '" aria-controls="rankPanel" tabindex="' + (on ? '0' : '-1') + '">' + t.label + '</button>';
    }).join('');
    return '<section class="section" aria-labelledby="rankTitle">' +
      '<div class="sec-head">' +
        '<div class="sec-left"><span class="sec-idx mono">[02]</span><h2 id="rankTitle">榜单与动态</h2><span class="sec-en mono">RANKINGS</span></div>' +
        '<div class="sec-meta mono">' + esc(d.range ? d.range.label : '') + ' · 区间统计</div>' +
      '</div>' +
      '<div class="card rank-card">' +
        '<div class="rank-bar">' +
          '<div class="tabs" role="tablist" aria-label="榜单与动态">' + btns + '<span class="tab-thumb" aria-hidden="true"></span></div>' +
          '<div class="rank-meta mono" id="rankMeta">' + esc(rankMetaText(d, tab)) + '</div>' +
        '</div>' +
        '<div id="rankPanel" role="tabpanel" aria-labelledby="tab-' + tab + '" tabindex="0">' + rankPanelHTML(d, tab) + '</div>' +
      '</div>' +
    '</section>';
  }
  function rankMetaText(d, tab) {
    var revHidden = !!(d && d.revenue_hidden);
    if (tab === 'gifters') return 'TOP GIFTERS · 共 ' + ((d.top_gifters || []).length) + ' 位 · ' + (revHidden ? '按送礼次数排序' : '按金额排序');
    if (tab === 'chatters') return 'TOP CHATTERS · 共 ' + ((d.top_chatters || []).length) + ' 位 · 按条数排序';
    if (tab === 'gifts') return 'RECENT GIFTS · 最近 ' + ((d.recent_gifts || []).length) + ' 条';
    if (tab === 'chats') return 'RECENT CHATS · 最近 ' + ((d.recent_chats || []).length) + ' 条';
    if (tab === 'attendance') return 'ATTENDANCE · 近 60 天出勤热力日历与作息';
    return 'ROOM SEARCH · 搜弹幕内容或已公开水友';
  }
  function panelEmpty(icon, title, sub) {
    return '<div class="empty"><span class="empty-ic">' + icon + '</span><div class="empty-t">' + esc(title) + '</div><div class="empty-s">' + esc(sub) + '</div></div>';
  }
  function roomSearchRangeQuery() {
    if (state.roomSearch.rangeOverride) return 'range=' + encodeURIComponent(state.roomSearch.rangeOverride);
    return currentRangeQuery();
  }
  function roomSearchBodyHTML(d) {
    var S = state.roomSearch;
    var roomId = (d && d.room && d.room.room_id) || state.route.id || '';
    var q = S.q || '';
    var body = '';
    var revHidden = !!(d && d.revenue_hidden);
    if (!q.trim()) {
      body = panelEmpty(IC.search, S.mode === 'chats' ? '搜索本房间弹幕内容' : '搜索本房间已公开水友', S.mode === 'chats' ? '默认隐私保护下仅检索已开启公开档案或本人发出的弹幕' : '默认隐私保护下仅可检索已开启公开档案的水友');
    } else if (S.loading) {
      body = '<div class="pal-note" style="padding:26px 12px"><i class="spin" aria-hidden="true"></i>正在检索…</div>';
    } else if (S.error) {
      body = panelEmpty(IC.alert, '检索失败', S.error);
    } else if (S.mode === 'chats') {
      if (!S.items.length) {
        var emptySub = S.optInOnly
          ? '本站已启用默认隐私保护，仅检索已开启公开档案或本人的弹幕；当前无匹配记录'
          : ('当前时间范围内未找到包含「' + q.trim() + '」的弹幕');
        body = panelEmpty(IC.inbox, '没有匹配的弹幕', emptySub);
      } else {
        var engLabel = (S.engine === 'pg_trgm' || S.engine === 'fts5') ? (S.engine === 'pg_trgm' ? 'PG 三元组索引' : 'FTS5 全文索引') : '区间快速扫描';
        var rows = S.items.map(function (c) {
          return '<tr>' +
            '<td><span class="t-time">' + esc(fmtMDHM(c.ts)) + '</span></td>' +
            '<td>' + userCellHTML(c.uid, c.nick, c.avatar, roomId, c.clickable, c.verified, c.anonymous, c.cosmetics) + '</td>' +
            '<td><span class="chat-content">' + highlightHTML(c.content || '', q.trim()) + '</span></td>' +
          '</tr>';
        }).join('');
        body = '<div class="rs-meta"><span>已显示 <b class="mono">' + S.items.length + '</b> 条弹幕' + (S.hasMore ? '（还有更多）' : '') + '</span><span class="rs-badge">' + engLabel + '</span></div>' +
          '<div class="table-scroll"><table class="tbl tbl-chats">' +
            '<colgroup><col class="cw-time"><col class="cw-usr"><col></colgroup>' +
            '<thead><tr><th>时间</th><th>用户</th><th>内容</th></tr></thead>' +
            '<tbody>' + rows + '</tbody></table></div>' +
          (S.hasMore ? '<div class="rs-more"><button type="button" class="btn btn-sm" data-action="rs-more"' + (S.loadingMore ? ' disabled' : '') + '>' + (S.loadingMore ? '加载中…' : '加载更多弹幕') + '</button></div>' : '');
      }
    } else {
      if (!S.users.length) {
        var uEmptySub = S.optInOnly
          ? '本站已启用默认隐私保护：未开启公开档案的水友不可被他人检索'
          : ('当前时间范围内没有匹配「' + q.trim() + '」的本房水友');
        var expandBtn = (!S.optInOnly && S.hasHistoryMatches)
          ? '<div style="margin-top:10px"><button type="button" class="btn btn-ink btn-sm" data-action="rs-expand-all">扩大到全部历史查找（' + fmtInt(S.historyCount || 0) + ' 位匹配）</button></div>'
          : '';
        body = '<div class="empty"><span class="empty-ic">' + IC.inbox + '</span><div class="empty-t">未找到匹配水友</div><div class="empty-s">' + esc(uEmptySub) + '</div>' + expandBtn + '</div>';
      } else {
        var urows = S.users.map(function (u, i) {
          var canClick = Boolean(u.uid) && u.clickable !== false;
          var actCell = canClick
            ? ('<button type="button" class="btn-xs" data-action="view-user" data-uid="' + esc(u.uid) + '" data-nick="' + esc(u.nick || '') + '" data-avatar="' + esc(safeAvatar(u.avatar)) + '" data-room="' + esc(roomId) + '">查看</button>')
            : '<span class="muted-sm">—</span>';
          var amt = (!revHidden && u.amount != null)
            ? (num(u.amount) > 0 ? '<span class="amt mono">¥' + money(u.amount) + '</span>' : '<span class="free">免费</span>')
            : '';
          return '<tr>' +
            '<td class="c-idx"><span class="t-idx">' + pad2(i + 1) + '</span></td>' +
            '<td>' + userCellHTML(u.uid, u.nick, u.avatar, roomId, u.clickable, u.verified, u.anonymous, u.cosmetics) + '</td>' +
            (revHidden ? ('<td class="ta-r"><span class="cnt">' + fmtInt(u.gift_count || 0) + ' 次</span></td>') : ('<td class="ta-r">' + amt + '</td>')) +
            '<td class="ta-r"><span class="cnt">' + fmtInt(u.chat_count) + ' 条</span></td>' +
            '<td class="ta-r c-act">' + actCell + '</td>' +
          '</tr>';
        }).join('');
        body = '<div class="rs-meta"><span>共匹配 <b class="mono">' + S.users.length + '</b> 位本房水友' + (S.rangeOverride === 'all' ? '（全部历史）' : '') + '</span></div>' +
          '<div class="table-scroll"><table class="tbl tbl-rank">' +
            '<colgroup><col class="cw-idx"><col><col class="cw-amt"><col class="cw-cnt"><col class="cw-act"></colgroup>' +
            '<thead><tr><th class="c-idx">#</th><th>用户</th><th class="ta-r">送礼</th><th class="ta-r">弹幕</th><th class="ta-r c-act">操作</th></tr></thead>' +
            '<tbody>' + urows + '</tbody></table></div>';
      }
    }
    return body;
  }
  function roomSearchHTML(d) {
    var S = state.roomSearch;
    var ph = S.mode === 'chats' ? '输入弹幕关键词（支持中文全文检索）…' : '输入水友昵称或 UID 搜本房用户…';
    var q = S.q || '';
    return '<div class="rs-wrap">' +
      '<div class="rs-bar">' +
        '<div class="rs-modes" role="group" aria-label="检索类型">' +
          '<button type="button" class="rs-mode' + (S.mode === 'chats' ? ' is-on' : '') + '" data-action="rs-mode" data-mode="chats">搜弹幕内容</button>' +
          '<button type="button" class="rs-mode' + (S.mode === 'users' ? ' is-on' : '') + '" data-action="rs-mode" data-mode="users">搜本房水友</button>' +
        '</div>' +
        '<div class="rs-inp-box">' + IC.search +
          '<input id="roomSearchQ" class="rs-inp" type="text" placeholder="' + esc(ph) + '" value="' + esc(q) + '" autocomplete="off" spellcheck="false">' +
          '<button type="button" class="rs-clear" data-action="rs-clear" aria-label="清空"' + (q ? '' : ' hidden') + '>' + IC_SM.x + '</button>' +
        '</div>' +
      '</div>' +
      '<div id="roomSearchBody">' + roomSearchBodyHTML(d) + '</div>' +
    '</div>';
  }
  function renderRoomSearchBody() {
    var el = document.getElementById('roomSearchBody');
    if (!el || state.tab !== 'search') return;
    // 仅更新结果容器与控件状态，绝不替换 <input id="roomSearchQ">，避免打断中文输入法组合态
    el.innerHTML = roomSearchBodyHTML(state.data);
    var S = state.roomSearch;
    var ph = S.mode === 'chats' ? '输入弹幕关键词（支持中文全文检索）…' : '输入水友昵称或 UID 搜本房用户…';
    var inp = document.getElementById('roomSearchQ');
    if (inp) {
      if (inp.placeholder !== ph) inp.placeholder = ph;
      if (!imeComposing && document.activeElement !== inp && inp.value !== (S.q || '')) {
        inp.value = S.q || '';
      }
    }
    var clr = document.querySelector('#rankPanel [data-action="rs-clear"]');
    if (clr) clr.hidden = !(S.q || '');
    var modes = document.querySelectorAll('#rankPanel [data-action="rs-mode"]');
    for (var i = 0; i < modes.length; i++) {
      modes[i].classList.toggle('is-on', modes[i].dataset.mode === S.mode);
    }
  }
  function runRoomSearch(append) {
    var S = state.roomSearch;
    var roomId = state.route.name === 'room' ? state.route.id : '';
    S.roomId = roomId;
    var q = (S.q || '').trim();
    if (!q || !roomId) {
      S.loading = false; S.loadingMore = false; S.error = ''; S.items = []; S.users = []; S.hasMore = false; S.nextBeforeId = null; S.hasHistoryMatches = false;
      renderRoomSearchBody();
      return;
    }
    var seq = ++S.seq;
    if (append) S.loadingMore = true;
    else { S.loading = true; S.error = ''; S.hasMore = false; S.nextBeforeId = null; S.hasHistoryMatches = false; }
    renderRoomSearchBody();
    var url;
    if (S.mode === 'chats') {
      url = 'api/chats/search?q=' + encodeURIComponent(q) + '&room=' + encodeURIComponent(roomId) + '&' + roomSearchRangeQuery() + '&limit=50' + (append && S.nextBeforeId ? '&before_id=' + encodeURIComponent(S.nextBeforeId) : '');
    } else {
      url = 'api/users?q=' + encodeURIComponent(q) + '&room=' + encodeURIComponent(roomId) + '&' + roomSearchRangeQuery();
    }
    fetch(url, { cache: 'no-store', headers: { Accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (res) {
        if (seq !== S.seq) return;
        S.loading = false; S.loadingMore = false; S.error = '';
        if (S.mode === 'chats') {
          var list = (res && Array.isArray(res.items)) ? res.items : [];
          S.items = append ? S.items.concat(list) : list;
          S.hasMore = !!(res && res.has_more);
          S.nextBeforeId = (res && res.next_before_id) || null;
          S.engine = (res && res.engine) || '';
          S.optInOnly = !!(res && res.opt_in_only);
        } else {
          S.users = (res && Array.isArray(res.users)) ? res.users : [];
          S.optInOnly = !!(res && res.opt_in_only);
          S.hasHistoryMatches = !!(res && res.has_history_matches);
          S.historyCount = num(res && res.history_match_count);
        }
        renderRoomSearchBody();
      })
      .catch(function (err) {
        if (seq !== S.seq) return;
        S.loading = false; S.loadingMore = false;
        S.error = (err && err.message) ? err.message : '网络错误';
        renderRoomSearchBody();
      });
  }
  function scheduleRoomSearch() {
    if (roomSearchTimer) { clearTimeout(roomSearchTimer); roomSearchTimer = null; }
    state.roomSearch.rangeOverride = '';
    roomSearchTimer = setTimeout(function () {
      roomSearchTimer = null;
      runRoomSearch(false);
    }, 260);
  }
  function rankPanelHTML(d, tab) {
    var single = isSingleDayRange(d);
    var curRoom = (d && d.room && d.room.room_id) || (state.route.name === 'room' ? state.route.id : '');
    if (tab === 'search') return roomSearchHTML(d);
    if (tab === 'attendance') return roomAttendanceHTML(curRoom);
    var revHidden = !!(d && d.revenue_hidden);
    if (tab === 'gifters') {
      var arr = d.top_gifters || [];
      if (!arr.length) return panelEmpty(IC.gift, '暂无数据', '该时间范围内还没有礼物记录');
      var rows = arr.map(function (u, i) {
        var rankCls = i === 0 ? ' is-p1' : (i === 1 || i === 2 ? ' is-p2' : '');
        var canClick = Boolean(u.uid) && u.clickable !== false;
        var actCell = canClick
          ? ('<button type="button" class="btn-xs" data-action="view-user" data-uid="' + esc(u.uid) + '" data-nick="' + esc(u.nick || '') + '" data-avatar="' + esc(safeAvatar(u.avatar)) + '" data-room="' + esc(curRoom) + '" aria-label="查看 ' + esc(u.nick || '用户') + ' 的明细">查看</button>')
          : '<span class="muted-sm">—</span>';
        var amt = num(u.amount) > 0 ? '<span class="amt mono">¥' + money(u.amount) + '</span>' : '<span class="free">免费</span>';
        return '<tr>' +
          '<td class="c-idx"><span class="t-idx' + rankCls + '">' + pad2(i + 1) + '</span></td>' +
          '<td>' + userCellHTML(u.uid, u.nick, u.avatar, curRoom, u.clickable, u.verified, u.anonymous, u.cosmetics) + '</td>' +
          (revHidden ? '' : ('<td class="ta-r">' + amt + '</td>')) +
          '<td class="ta-r"><span class="cnt">' + fmtInt(u.count) + ' 次</span></td>' +
          '<td class="ta-r c-act">' + actCell + '</td>' +
        '</tr>';
      }).join('');
      return '<div class="table-scroll"><table class="tbl tbl-rank">' +
        '<colgroup><col class="cw-idx"><col>' + (revHidden ? '' : '<col class="cw-amt">') + '<col class="cw-cnt"><col class="cw-act"></colgroup>' +
        '<thead><tr><th class="c-idx">#</th><th>用户</th>' + (revHidden ? '' : '<th class="ta-r">金额</th>') + '<th class="ta-r">次数</th><th class="ta-r c-act">操作</th></tr></thead>' +
        '<tbody>' + rows + '</tbody></table></div>';
    }
    if (tab === 'chatters') {
      var arr2 = d.top_chatters || [];
      if (!arr2.length) return panelEmpty(IC.message, '暂无数据', '该时间范围内还没有弹幕记录');
      var rows2 = arr2.map(function (u, i) {
        var rankCls = i === 0 ? ' is-p1' : (i === 1 || i === 2 ? ' is-p2' : '');
        var canClick2 = Boolean(u.uid) && u.clickable !== false;
        var actCell2 = canClick2
          ? ('<button type="button" class="btn-xs" data-action="view-user" data-uid="' + esc(u.uid) + '" data-nick="' + esc(u.nick || '') + '" data-avatar="' + esc(safeAvatar(u.avatar)) + '" data-room="' + esc(curRoom) + '" aria-label="查看 ' + esc(u.nick || '用户') + ' 的明细">查看</button>')
          : '<span class="muted-sm">—</span>';
        return '<tr>' +
          '<td class="c-idx"><span class="t-idx' + rankCls + '">' + pad2(i + 1) + '</span></td>' +
          '<td>' + userCellHTML(u.uid, u.nick, u.avatar, curRoom, u.clickable, u.verified, u.anonymous, u.cosmetics) + '</td>' +
          '<td class="ta-r"><span class="cnt">' + fmtInt(u.count) + ' 条</span></td>' +
          '<td class="ta-r c-act">' + actCell2 + '</td>' +
        '</tr>';
      }).join('');
      return '<div class="table-scroll"><table class="tbl tbl-rank">' +
        '<colgroup><col class="cw-idx"><col><col class="cw-cnt2"><col class="cw-act"></colgroup>' +
        '<thead><tr><th class="c-idx">#</th><th>用户</th><th class="ta-r">弹幕条数</th><th class="ta-r c-act">操作</th></tr></thead>' +
        '<tbody>' + rows2 + '</tbody></table></div>';
    }
    if (tab === 'gifts') {
      var arr3 = d.recent_gifts || [];
      if (!arr3.length) return panelEmpty(IC.gift, '暂无数据', '该时间范围内还没有礼物动态');
      var rows3 = arr3.map(function (gft) {
        var tTxt = single ? fmtClock(gft.ts) : fmtMDHM(gft.ts);
        var isTicket = gft.kind === 'ticket';
        var kindTag = isTicket
          ? '<span class="kind-tag kind-ticket" title="活动盲盒门票：不重复计入主播流水">门票</span>'
          : (gft.kind === 'prize' ? '<span class="kind-tag kind-prize" title="活动盲盒开奖产出">开奖</span>' : '');
        var amt = num(gft.amount) > 0
          ? '<span class="amt mono is-plain' + (isTicket ? ' is-ticket' : '') + '"' + (isTicket ? ' title="盲盒门票投入（不重复计入主播流水）"' : '') + '>¥' + money(gft.amount) + '</span>'
          : '<span class="free">免费</span>';
        return '<tr>' +
          '<td><span class="t-time">' + esc(tTxt) + '</span></td>' +
          '<td>' + userCellHTML(gft.uid, gft.nick, gft.avatar, curRoom, gft.clickable, gft.verified, gft.anonymous, gft.cosmetics) + '</td>' +
          '<td><span class="gift-cell" title="' + esc((gft.item_name || '礼物') + ' ×' + fmtInt(gft.count)) + '">' + esc(gft.item_name || '礼物') + '<span class="x">×' + fmtInt(gft.count) + '</span>' + kindTag + '</span></td>' +
          (revHidden ? '' : ('<td class="ta-r">' + amt + '</td>')) +
        '</tr>';
      }).join('');
      return '<div class="table-scroll"><table class="tbl tbl-gifts">' +
        '<colgroup><col class="cw-time"><col class="cw-usr"><col>' + (revHidden ? '' : '<col class="cw-amt">') + '</colgroup>' +
        '<thead><tr><th>时间</th><th>用户</th><th>礼物</th>' + (revHidden ? '' : '<th class="ta-r">金额</th>') + '</tr></thead>' +
        '<tbody>' + rows3 + '</tbody></table></div>';
    }
    var arr4 = d.recent_chats || [];
    if (!arr4.length) return panelEmpty(IC.message, '暂无数据', '该时间范围内还没有弹幕动态');
    var rows4 = arr4.map(function (c) {
      var tTxt = single ? fmtClock(c.ts) : fmtMDHM(c.ts);
      return '<tr>' +
        '<td><span class="t-time">' + esc(tTxt) + '</span></td>' +
        '<td>' + userCellHTML(c.uid, c.nick, c.avatar, curRoom, c.clickable, c.verified, c.anonymous, c.cosmetics) + '</td>' +
        '<td><span class="chat-content">' + esc(c.content || '') + '</span></td>' +
      '</tr>';
    }).join('');
    return '<div class="table-scroll"><table class="tbl tbl-chats">' +
      '<colgroup><col class="cw-time"><col class="cw-usr"><col></colgroup>' +
      '<thead><tr><th>时间</th><th>用户</th><th>内容</th></tr></thead>' +
      '<tbody>' + rows4 + '</tbody></table></div>';
  }
  function positionTabThumb() {
    var bar = document.querySelector('.tabs');
    if (!bar) return;
    var btn = bar.querySelector('.tab[aria-selected="true"]');
    var thumb = bar.querySelector('.tab-thumb');
    if (!btn || !thumb) return;
    thumb.style.width = btn.offsetWidth + 'px';
    thumb.style.transform = 'translateX(' + btn.offsetLeft + 'px)';
  }
  function setTab(key, focus) {
    if (!TABS.some(function (t) { return t.key === key; })) return;
    state.tab = key;
    var bar = document.querySelector('.tabs');
    if (!bar) return;
    $$('.tab', bar).forEach(function (b) {
      var on = b.dataset.tab === key;
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
      if (on && focus) { try { b.focus(); } catch (e) {} }
    });
    var panel = document.getElementById('rankPanel');
    if (panel && state.data) {
      panel.innerHTML = rankPanelHTML(state.data, key);
      panel.setAttribute('aria-labelledby', 'tab-' + key);
    }
    var meta = document.getElementById('rankMeta');
    if (meta && state.data) meta.textContent = rankMetaText(state.data, key);
    positionTabThumb();
    if (key === 'search') {
      var inp = document.getElementById('roomSearchQ');
      if (inp) { try { inp.focus({ preventScroll: true }); } catch (e) {} }
    } else if (key === 'attendance' && state.route.name === 'room') {
      loadRoomAttendance(state.route.id, false);
    }
  }

  /* ============================================================
     chart tooltip & telemetry readout
     ============================================================ */
  function hideChartTip() {
    $$('.chart-tip').forEach(function (t) { t.hidden = true; });
    $$('.bucket.is-active').forEach(function (b) { b.classList.remove('is-active'); });
  }
  function showChartTip(bucket) {
    var chart = bucket.closest('[data-chart]');
    if (!chart) return;
    var d = state.data;
    if (!d || !Array.isArray(d.trend)) return;
    var i = Number(bucket.dataset.i);
    var b = d.trend[i];
    if (!b) return;
    var tip = chart.querySelector('.chart-tip');
    if (!tip) return;
    var isHour = d.range.key === 'today' || d.range.key === 'yesterday';
    var x = new Date(num(b.t));
    var title = isHour
      ? (pad2(x.getHours()) + ':00 – ' + pad2((x.getHours() + 1) % 24) + ':00')
      : (pad2(x.getMonth() + 1) + '-' + pad2(x.getDate()) + ' 周' + '日一二三四五六'.charAt(x.getDay()));
    tip.innerHTML = '<div class="tip-time">' + title + '</div>' +
      (d.revenue_hidden ? '' : ('<div class="tip-row"><i class="sw sw-rev"></i><span>流水</span><b>¥' + money(b.revenue) + '</b></div>')) +
      '<div class="tip-row"><i class="sw sw-chat"></i><span>弹幕</span><b>' + fmtInt(b.chats) + ' 条</b></div>';
    tip.hidden = false;
    var plot = chart.querySelector('.chart-plot');
    var pr = plot.getBoundingClientRect();
    var br = bucket.getBoundingClientRect();
    var tw = tip.offsetWidth;
    var cx = br.left + br.width / 2 - pr.left;
    var maxLeft = Math.max(4, pr.width - tw - 4);
    var left = Math.round(Math.min(Math.max(4, cx - tw / 2), maxLeft));
    tip.style.left = left + 'px';
    tip.style.top = '4px';
    var prev = chart.querySelector('.bucket.is-active');
    if (prev && prev !== bucket) prev.classList.remove('is-active');
    bucket.classList.add('is-active');
  }
  function setTelReadout(txt) {
    var el = document.getElementById('telReadout');
    if (el) el.textContent = txt;
  }
  function resetTelReadout() {
    var el = document.getElementById('telReadout');
    if (el) el.textContent = el.dataset.default || '';
  }

  /* ============================================================
     command palette
     ============================================================ */
  function ensureRoomsIndex() {
    if (state.route.name === 'overview' && state.data && Array.isArray(state.data.rooms)) {
      state.roomsIndex = state.data.rooms;
      state.roomsIndexAt = Date.now();
      return;
    }
    if (state.roomsIndex && state.roomsIndexAt && (Date.now() - state.roomsIndexAt) < 60000) return;
    if (state.roomsIndexLoading) return;
    state.roomsIndexLoading = true;
    state.roomsIndexError = false;
    if (state.palette.open) renderPaletteList();
    fetch('api/overview?range=today', { cache: 'no-store', headers: { Accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (d) {
        state.roomsIndex = Array.isArray(d.rooms) ? d.rooms : [];
        state.roomsIndexAt = Date.now();
        state.roomsIndexError = false;
        if (state.route.name === 'highlights') {
          var rh = document.getElementById('railHost');
          if (rh) rh.innerHTML = highlightsRailHTML();
        } else if (state.route.name === 'arena') {
          renderArenaContent();
        }
      })
      .catch(function () { state.roomsIndexError = true; })
      .then(function () {
        state.roomsIndexLoading = false;
        if (state.palette.open) renderPaletteList();
      });
  }
  function paletteCommands() {
    var cmds = [
      { id: 'nav-home', kind: 'href', href: '/', label: '前往牛牛宇宙星图首页', sub: '全屏星图 · 主播专区 · 全家福 · 应援墙', hint: '首页', ic: 'arrowLeft', kw: 'home cosmos star 星图 首页 主站' },
      { id: 'nav-livewall', kind: 'href', href: '/live-wall', label: '前往同屏直播影院', sub: '多路直连虎牙直播流与实时弹幕', hint: '同屏', ic: 'message', kw: 'live wall 同屏 直播 多屏' },
      { id: 'nav-wallet', kind: 'href', href: '/wallet', label: '前往牛币中心与商城', sub: '每日签到 · 牛币账本 · 装扮商城', hint: '牛币', ic: 'gift', kw: 'wallet coin shop 牛币 签到 商城' },
      { id: 'nav-exam', kind: 'href', href: '/exam', label: '前往居民认证考试中心', sub: '蛋牛联考 · 五级认证 · 勋章解锁', hint: '考试', ic: 'search', kw: 'exam quiz 考试 认证 勋章' },
      { id: 'nav-me', kind: 'hash', hash: '#/me', label: '我的数据账本与居民身份证', sub: '虎牙绑定 · 主星设置 · 隐私公开开关', hint: '我的', ic: 'search', kw: 'me ledger resident 账本 隐私 居民证 主星' },
      { id: 'nav-highlights', kind: 'hash', hash: '#/highlights', label: '高光名场面雷达', sub: '10 房弹幕密度尖峰与 ±60s 回放', hint: '高光', ic: 'message', kw: 'highlights 高光 雷达 名场面' },
      { id: 'nav-arena', kind: 'hash', hash: '#/arena', label: '对决与作息矩阵', sub: '双主播 PK 与 24 小时勤奋热力图', hint: 'PK', ic: 'clock', kw: 'arena pk schedule 对决 作息' },
      { id: 'nav-gifters', kind: 'hash', hash: '#/gifters', label: '牛牛欧非消费榜', sub: '盲盒爆率 · 欧皇与非酋账本', hint: '欧非', ic: 'gift', kw: 'gifters luck roi 欧非 消费榜' },
      { id: 'nav-digest', kind: 'hash', hash: '#/digest', label: '牛牛每日晚报', sub: '10 人日结头版 · 历史快照 · PNG 战报', hint: '晚报', ic: 'calendar', kw: 'digest daily 晚报 记忆' },
    ];
    RANGES.forEach(function (r) {
      var cur = state.range === r[0];
      cmds.push({ id: 'range-' + r[0], kind: 'range', key: r[0], label: '切换范围：' + r[1], sub: '时间范围', hint: cur ? '当前' : '', ic: 'clock', kw: 'range 时间 范围 切换 ' + r[0] + ' ' + r[1] });
    });
    cmds.push({ id: 'refresh', kind: 'refresh', label: '刷新数据', sub: '重新请求当前视图', hint: '', ic: 'refresh', kw: 'refresh 刷新 更新 重新加载 重试' });
    if (state.route.name === 'room') cmds.push({ id: 'back', kind: 'back', label: '返回总览', sub: '回到数据总览', hint: '', ic: 'arrowLeft', kw: 'back overview home 返回 总览' });
    return cmds;
  }
  function paletteModel() {
    var P = state.palette;
    var q = P.q.trim();
    var ql = q.toLowerCase();
    var sig = q + '|' + currentRangeQuery();
    var rows = [], sel = [];
    function selRow(row) { row.opt = sel.length; sel.push(row); rows.push(row); }
    function group(label, meta) { rows.push({ kind: 'group', label: label, meta: meta || '' }); }

    // rooms
    var rooms = state.roomsIndex || [];
    if (!rooms.length && state.roomsIndexLoading) {
      group('主播', '加载中');
      rows.push({ kind: 'note', label: '正在加载主播列表…', spin: true });
    } else if (!rooms.length && state.roomsIndexError) {
      group('主播', '');
      rows.push({ kind: 'note', label: '主播列表加载失败，可直接搜索水友', spin: false });
    } else {
      var rm = rooms.filter(function (r) {
        if (!ql) return true;
        return (((r.nick || '') + ' ' + (r.room_id || '') + ' ' + (r.category || '')).toLowerCase()).indexOf(ql) !== -1;
      });
      var shown = ql ? rm : rm.slice(0, 5);
      if (shown.length) {
        group('主播', ql ? (rm.length + ' 位匹配') : ('共 ' + rooms.length + ' 位 · 输入可筛选'));
        shown.forEach(function (r) { selRow({ kind: 'room', room: r }); });
      }
    }

    // users (debounced server search)
    var userPending = false;
    var uRangeQ = P.userRange === 'all' ? 'range=all' : currentRangeQuery();
    var uSig = q + '|' + uRangeQ;
    if (ql) {
      userPending = P.userLoading || P.userSig !== uSig;
      if (userPending) {
        group('水友', '搜索中');
        rows.push({ kind: 'note', label: '正在搜索水友…', spin: true });
      } else if (P.userErr) {
        group('水友', '');
        rows.push({ kind: 'note', label: '水友搜索失败，请稍后重试', spin: false });
      } else {
        group('水友', (P.users.length) + ' 位' + (P.userRange === 'all' ? ' · 全部历史' : ''));
        if (P.users.length) {
          P.users.forEach(function (u) { selRow({ kind: 'user', user: u, fromAll: P.userRange === 'all' }); });
        } else if (P.hasHistoryMatches) {
          selRow({ kind: 'cmd', cmd: { kind: 'user-expand', label: '扩大到「近 ' + (state.retentionDays || 60) + ' 天历史」搜水友「' + q + '」', sub: '当前时间范围内无记录，历史共找到 ' + fmtInt(P.historyCount) + ' 位匹配', hint: '全部', ic: 'clock' } });
        } else {
          var noUserHint = (!state.memberAuth || !state.memberAuth.is_super_admin)
            ? '没有匹配的水友（默认隐私保护：仅支持搜已公开档案的水友或绑定的本人虎牙昵称）'
            : '没有匹配的水友';
          rows.push({ kind: 'note', label: noUserHint, spin: false });
        }
      }
      group('弹幕全文检索', '全公会');
      selRow({ kind: 'cmd', cmd: { kind: 'chat-search', q: q, label: '搜索含「' + q + '」的全站弹幕', sub: '支持 FTS5 中文全文检索 · 可按时间筛选与翻页', hint: '弹幕', ic: 'message' } });
    }

    // commands
    var cmds = paletteCommands().filter(function (c) {
      if (!ql) return true;
      return (c.label + ' ' + c.kw).toLowerCase().indexOf(ql) !== -1;
    });
    if (cmds.length) {
      group('快捷操作', '');
      cmds.forEach(function (c) { selRow({ kind: 'cmd', cmd: c }); });
    }

    var pending = (!rooms.length && state.roomsIndexLoading) || userPending;
    if (!sel.length && !pending) rows = [{ kind: 'empty' }];
    return { rows: rows, sel: sel };
  }
  function paletteListHTML(model) {
    var h = '';
    model.rows.forEach(function (row) {
      if (row.kind === 'group') {
        h += '<div class="pal-group" role="presentation"><span class="pal-gk">' + esc(row.label) + '</span><span class="pal-gm mono">' + esc(row.meta) + '</span></div>';
      } else if (row.kind === 'note') {
        h += '<div class="pal-note">' + (row.spin ? '<i class="spin" aria-hidden="true"></i>' : '') + esc(row.label) + '</div>';
      } else if (row.kind === 'empty') {
        h += '<div class="pal-empty">' + IC.search + '<div class="pal-empty-t">没有找到结果</div><div class="pal-empty-s">试试搜索主播昵称、房间号、分类或水友昵称</div></div>';
      } else if (row.kind === 'room') {
        var r = row.room;
        h += '<div class="pal-opt" role="option" id="pal-opt-' + row.opt + '" data-action="pal-opt" data-opt="' + row.opt + '" aria-selected="false">' +
          avatarHTML(r.avatar_proxy || r.avatar, r.nick, 'av-28') +
          '<div class="po-main"><div class="po-t">' + esc(r.nick || r.room_id) + '</div><div class="po-s">' + esc(r.room_id) + ' · ' + esc(r.category || '未分类') + '</div></div>' +
          statusPill(r.live_status, true) +
          '<span class="po-enter mono" aria-hidden="true">↵</span></div>';
      } else if (row.kind === 'user') {
        var u = row.user;
        h += '<div class="pal-opt" role="option" id="pal-opt-' + row.opt + '" data-action="pal-opt" data-opt="' + row.opt + '" aria-selected="false">' +
          avatarHTML(u.avatar, u.nick, 'av-28') +
          '<div class="po-main"><div class="po-t">' + esc(u.nick || '未知用户') + '</div><div class="po-s">弹幕 ' + fmtInt(u.chat_count) + ' · 送礼 ' + fmtInt(u.gift_count) + ' 次' + (u.amount != null ? (' · ¥' + money(u.amount)) : '') + '</div></div>' +
          '<span class="po-tag mono">明细</span><span class="po-enter mono" aria-hidden="true">↵</span></div>';
      } else if (row.kind === 'cmd') {
        var c = row.cmd;
        h += '<div class="pal-opt" role="option" id="pal-opt-' + row.opt + '" data-action="pal-opt" data-opt="' + row.opt + '" aria-selected="false">' +
          '<span class="po-ic">' + (IC[c.ic] || '') + '</span>' +
          '<div class="po-main"><div class="po-t">' + esc(c.label) + '</div>' + (c.sub ? '<div class="po-s po-s-sans">' + esc(c.sub) + '</div>' : '') + '</div>' +
          (c.hint ? '<span class="po-hint mono">' + esc(c.hint) + '</span>' : '') +
          '<span class="po-enter mono" aria-hidden="true">↵</span></div>';
      }
    });
    return h;
  }
  function updatePaletteActive(scroll) {
    var P = state.palette;
    var list = document.getElementById('palList');
    if (!list) return;
    var opts = $$('.pal-opt', list);
    for (var i = 0; i < opts.length; i++) {
      var on = Number(opts[i].dataset.opt) === P.active;
      opts[i].classList.toggle('is-active', on);
      opts[i].setAttribute('aria-selected', on ? 'true' : 'false');
      if (on && scroll && opts[i].scrollIntoView) {
        try { opts[i].scrollIntoView({ block: 'nearest' }); } catch (e) { opts[i].scrollIntoView(false); }
      }
    }
    var inp = document.getElementById('paletteInput');
    if (inp) {
      var cur = list.querySelector('.pal-opt.is-active');
      if (cur) inp.setAttribute('aria-activedescendant', cur.id); else inp.removeAttribute('aria-activedescendant');
    }
  }
  function renderPaletteList() {
    var P = state.palette;
    if (!P.open) return;
    var list = document.getElementById('palList');
    if (!list) return;
    var model = paletteModel();
    P.model = model;
    if (P.active >= model.sel.length) P.active = 0;
    if (P.active < 0) P.active = 0;
    list.innerHTML = paletteListHTML(model);
    updatePaletteActive(false);
  }
  function paletteHTML() {
    return '<div class="overlay pal-overlay" data-overlay="palette">' +
      '<div class="pal" role="dialog" aria-modal="true" aria-label="命令面板">' +
        '<div class="pal-in">' + IC.search +
          '<input id="paletteInput" class="pal-input" type="text" role="combobox" aria-expanded="true" aria-controls="palList" aria-autocomplete="list" aria-label="搜索主播、水友或快捷操作" placeholder="搜索主播、水友或快捷操作…" autocomplete="off" spellcheck="false" value="' + esc(state.palette.q) + '">' +
          '<kbd class="kbd pal-esc">ESC</kbd>' +
        '</div>' +
        '<div class="pal-list" id="palList" role="listbox" aria-label="搜索结果"></div>' +
        '<div class="pal-foot">' +
          '<span><kbd class="kbd"><svg class="ni-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 12.5v-9"/><path d="M4.5 7L8 3.5 11.5 7"/></svg></kbd><kbd class="kbd"><svg class="ni-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3.5v9"/><path d="M4.5 9L8 12.5 11.5 9"/></svg></kbd> 选择</span>' +
          '<span><kbd class="kbd">↵</kbd> 确认</span>' +
          '<span><kbd class="kbd">esc</kbd> 关闭</span>' +
          '<span class="pal-foot-r">NIUNIU DATA INDEX</span>' +
        '</div>' +
      '</div>' +
    '</div>';
  }
  function openPalette(initialQ) {
    var P = state.palette;
    if (P.open) return;
    if (state.popover) closePopover(false);
    P.open = true; P.q = ''; P.active = 0; P.model = null; P.users = []; P.userQ = ''; P.userSig = ''; P.userRange = ''; P.hasHistoryMatches = false; P.historyCount = 0; P.userLoading = false; P.userErr = false; P.userSeq++;
    if (paletteTimer) { clearTimeout(paletteTimer); paletteTimer = null; }
    P.prevFocus = document.activeElement;
    paletteRoot.innerHTML = paletteHTML();
    updateScrollLock();
    ensureRoomsIndex();
    renderPaletteList();
    var inp = document.getElementById('paletteInput');
    if (inp) {
      try { inp.focus(); } catch (e) {}
      if (initialQ && String(initialQ).trim()) {
        inp.value = String(initialQ).trim();
        onPaletteInput(inp.value);
      }
    }
  }
  function closePalette(silent) {
    var P = state.palette;
    P.userSeq++;
    if (paletteTimer) { clearTimeout(paletteTimer); paletteTimer = null; }
    if (!P.open) { paletteRoot.innerHTML = ''; return; }
    P.open = false;
    var pf = P.prevFocus;
    P.prevFocus = null;
    paletteRoot.innerHTML = '';
    updateScrollLock();
    if (!silent && pf && pf.focus && document.contains(pf)) { try { pf.focus({ preventScroll: true }); } catch (e) {} }
  }
  function onPaletteInput(v) {
    var P = state.palette;
    P.q = v; P.active = 0; P.userRange = ''; P.hasHistoryMatches = false; P.historyCount = 0;
    renderPaletteList();
    scheduleUserSearch();
  }
  function scheduleUserSearch(forceRange) {
    var P = state.palette;
    if (paletteTimer) { clearTimeout(paletteTimer); paletteTimer = null; }
    var q = P.q.trim();
    var seq = ++P.userSeq;
    if (forceRange !== undefined) P.userRange = forceRange;
    if (!q) {
      P.userLoading = false; P.userErr = false; P.users = []; P.userSig = ''; P.userQ = ''; P.hasHistoryMatches = false; P.historyCount = 0;
      return;
    }
    P.userLoading = true; P.userErr = false;
    var rangeQ = P.userRange === 'all' ? 'range=all' : currentRangeQuery();
    var sig = q + '|' + rangeQ;
    if (forceRange) {
      renderPaletteList();
      fetchPaletteUsers(q, rangeQ, sig, seq);
      return;
    }
    paletteTimer = setTimeout(function () {
      paletteTimer = null;
      fetchPaletteUsers(q, rangeQ, sig, seq);
    }, 220);
  }
  function fetchPaletteUsers(q, rangeQ, sig, seq) {
    var P = state.palette;
    var url = 'api/users?q=' + encodeURIComponent(q) + '&' + rangeQ;
    fetch(url, { cache: 'no-store', headers: { Accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (d) {
        if (seq !== P.userSeq) return;
        P.userLoading = false; P.userErr = false; P.userSig = sig; P.userQ = q;
        P.users = (d && Array.isArray(d.users)) ? d.users : [];
        P.hasHistoryMatches = !!(d && d.has_history_matches);
        P.historyCount = num(d && d.history_match_count);
        if (P.open) renderPaletteList();
      })
      .catch(function () {
        if (seq !== P.userSeq) return;
        P.userLoading = false; P.userErr = true; P.userSig = sig; P.userQ = q; P.users = []; P.hasHistoryMatches = false;
        if (P.open) renderPaletteList();
      });
  }
  function movePaletteActive(delta) {
    var P = state.palette;
    var model = P.model;
    if (!model || !model.sel.length) return;
    var n = model.sel.length;
    P.active = (P.active + delta + n) % n;
    updatePaletteActive(true);
  }
  function activatePalette() {
    var P = state.palette;
    var model = P.model;
    if (!model || !model.sel.length) return;
    var item = model.sel[P.active];
    if (item) executePaletteItem(item);
  }
  function activatePaletteOption(opt) {
    var P = state.palette;
    var model = P.model;
    if (!model) return;
    var item = model.sel[opt];
    if (!item) return;
    P.active = opt;
    executePaletteItem(item);
  }
  function go(hash) {
    if (location.hash === hash || (hash === '#/' && (location.hash === '' || location.hash === '#'))) {
      if (/^#\/room\//.test(hash)) loadData({ force: true, reason: 'goto' });
      window.scrollTo(0, 0);
      return;
    }
    location.hash = hash;
  }
  function executePaletteItem(item) {
    if (!item) return;
    if (item.kind === 'room') {
      closePalette(true);
      go('#/room/' + encodeURIComponent(item.room.room_id));
    } else if (item.kind === 'user') {
      closePalette(true);
      openUserModal(item.user.uid, { nick: item.user.nick, avatar: item.user.avatar }, null, item.fromAll ? 'all' : null);
    } else if (item.kind === 'cmd') {
      var c = item.cmd;
      if (c.kind === 'user-expand') {
        scheduleUserSearch('all');
        return;
      }
      closePalette(true);
      if (c.kind === 'chat-search') openChatModal(c.q || '');
      else if (c.kind === 'range') setRange(c.key);
      else if (c.kind === 'refresh') refreshCurrentView();
      else if (c.kind === 'back') go('#/');
      else if (c.kind === 'hash' && c.hash) go(c.hash);
      else if (c.kind === 'href' && c.href) window.location.href = c.href;
    }
  }

  /* ============================================================
     M2: highlights radar & replay modal
     ============================================================ */
  function highlightsRailHTML() {
    var H = state.highlights;
    var rooms = state.roomsIndex || [];
    var opts = '<option value="all"' + (H.room === 'all' ? ' selected' : '') + '>全部 10 位主播</option>';
    rooms.forEach(function (r) {
      var rid = String(r.room_id || '');
      opts += '<option value="' + esc(rid) + '"' + (H.room === rid ? ' selected' : '') + '>' + esc(r.nick || rid) + (r.role ? (' · ' + esc(r.role)) : '') + '</option>';
    });
    return '<section class="rail" aria-label="高光筛选"><div class="rail-in">' +
      '<div class="rail-lead"><span class="rail-lead-en mono"><i class="rail-sq" aria-hidden="true"></i>RADAR</span><span class="rail-lead-zh">雷达</span></div>' +
      '<div class="fsec fsec-time">' +
        '<div class="fsec-head"><span class="fsec-k">时间范围</span><span class="fsec-en mono">RANGE</span></div>' +
        '<div class="seg" role="group" aria-label="时间范围">' + timeSegInnerHTML() + '</div>' +
        rangePopHTML() +
      '</div>' +
      '<div class="fsec fsec-hl-room">' +
        '<div class="fsec-head"><span class="fsec-k">直播间</span><span class="fsec-en mono">ROOM</span></div>' +
        '<select id="hlRoomSelect" class="hl-select" aria-label="筛选直播间">' + opts + '</select>' +
      '</div>' +
      '<div class="fsec fsec-status fsec-span">' +
        '<div class="fsec-head"><span class="fsec-k">排序</span><span class="fsec-en mono">SORT</span></div>' +
        '<div class="seg" role="group" aria-label="排序方式">' +
          '<button type="button" class="seg-btn' + (H.sort === 'time' ? ' is-on' : '') + '" data-action="hl-sort" data-val="time" aria-pressed="' + (H.sort === 'time') + '">最新</button>' +
          '<button type="button" class="seg-btn' + (H.sort === 'peak' ? ' is-on' : '') + '" data-action="hl-sort" data-val="peak" aria-pressed="' + (H.sort === 'peak') + '">最燃</button>' +
        '</div>' +
      '</div>' +
    '</div></section>';
  }
  function loadHighlights(force) {
    var H = state.highlights;
    var key = currentRangeQuery() + '|room=' + H.room + '|sort=' + H.sort;
    if (!force && H.key === key && (H.data || H.loading)) {
      renderHighlightsContent();
      return;
    }
    var seq = ++H.seq;
    H.key = key;
    H.loading = true;
    H.error = '';
    setProgress(true);
    renderHighlightsContent();
    var url = 'api/highlights?' + currentRangeQuery() +
      (H.room && H.room !== 'all' ? '&room=' + encodeURIComponent(H.room) : '') +
      '&sort=' + encodeURIComponent(H.sort) + '&limit=30';
    fetch(url, { cache: 'no-store', headers: { Accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (payload) {
        if (seq !== H.seq) return;
        H.loading = false; H.error = ''; H.data = payload;
        state.lastUpdated = Date.now();
        setProgress(false);
        updateClock();
        if (state.route.name === 'highlights') renderHighlightsContent();
      })
      .catch(function (err) {
        if (seq !== H.seq) return;
        H.loading = false; H.error = (err && err.message) ? err.message : '网络错误';
        setProgress(false);
        if (state.route.name === 'highlights') renderHighlightsContent();
      });
  }
  function cleanKw(s) {
    return String(s || '').replace(/[\uA980-\uA9DF\u200B-\u200F\uFE0E\uFE0F]/g, '').trim() || String(s || '');
  }
  function renderHighlightsContent() {
    var content = document.getElementById('content');
    if (!content || state.route.name !== 'highlights') return;
    var H = state.highlights;
    if (H.loading && !H.data) {
      content.innerHTML = '<div class="card" style="padding:34px 16px;margin-top:14px"><div class="pal-note" style="justify-content:center"><i class="spin" aria-hidden="true"></i>正在扫描 10 个直播间的弹幕密度尖峰…</div></div>';
      return;
    }
    if (H.error) {
      content.innerHTML = '<div class="card err-state" style="margin-top:14px"><span class="empty-ic">' + IC.alert + '</span><div class="err-t">高光雷达加载失败</div><div class="err-s">' + esc(H.error) + '</div><div class="err-actions"><button type="button" class="btn btn-ink btn-sm" data-action="reload-hl">重试</button></div></div>';
      return;
    }
    var d = H.data || {};
    var items = Array.isArray(d.items) ? d.items : [];
    var bucketMin = Math.max(1, Math.round(num(d.bucket_sec || 60) / 60));
    if (!items.length) {
      content.innerHTML = '<div class="card empty" style="margin-top:14px;padding:42px 18px">' +
        '<span class="empty-ic">' + IC.message + '</span>' +
        '<div class="empty-t">当前区间暂未触发高光尖峰</div>' +
        '<div class="empty-s">当任意直播间在 ' + bucketMin + ' 分钟内弹幕量达到基线 3.5 倍且不少于 30 条时，雷达会自动捕获名场面。试试切换到「近7天」或全部主播。</div>' +
        (state.range !== '7d' ? '<button type="button" class="btn btn-ink btn-sm" data-action="range" data-range="7d">查看近 7 天高光</button>' : '') +
      '</div>';
      return;
    }
    var single = d.range && (d.range.key === 'today' || d.range.key === 'yesterday');
    var cards = items.map(function (ev) {
      var mult = num(ev.multiplier);
      var mega = mult >= 8;
      var tStr = single ? fmtClock(ev.ts) : fmtMDHM(ev.ts);
      var kws = (ev.keywords || []).map(function (k) {
        return '<span class="hl-kw">#' + esc(cleanKw(k.text)) + '<i>×' + fmtInt(k.count) + '</i></span>';
      }).join('');
      var evLinks = resolveRoomLinks(ev);
      var evStarAct = evLinks.starUrl
        ? ('<a class="hl-sub-link" href="' + esc(evLinks.starUrl) + '">专属星球 ↗</a>')
        : (evLinks.huyaUrl ? ('<a class="hl-sub-link" href="' + esc(evLinks.huyaUrl) + '" target="_blank" rel="noopener noreferrer">虎牙 ↗</a>') : '');
      return '<article class="card hl-card">' +
        '<div class="hl-top">' +
          avatarHTML(ev.avatar_proxy, ev.nick, 'av-36') +
          '<div class="hl-who">' +
            '<div class="hl-name-row"><a class="hl-nick" href="#/room/' + encodeURIComponent(ev.room_id) + '">' + esc(ev.nick || ev.room_id) + '</a>' + roleBadgeHTML(ev) + '</div>' +
            '<div class="hl-time">' + esc(tStr) + ' · 持续 ' + esc(fmtDur(ev.duration_sec)) + '</div>' +
          '</div>' +
          '<span class="hl-mult' + (mega ? ' is-mega' : '') + '" title="相对该房间平时弹幕密度的爆发倍率">' + mult.toFixed(1) + '× 爆发</span>' +
        '</div>' +
        '<div class="hl-metrics">' +
          '<span>峰值 <b>' + fmtInt(ev.count) + '</b> 条/' + bucketMin + '分</span>' +
          '<span>·</span><span>基线 <b>' + esc(String(ev.baseline)) + '</b></span>' +
          '<span>·</span><span>波段累计 <b>' + fmtInt(ev.total_count) + '</b> 条</span>' +
        '</div>' +
        (kws ? '<div class="hl-kws">' + kws + '</div>' : '') +
        (ev.sample ? '<div class="hl-sample">“' + esc(ev.sample) + '”</div>' : '') +
        '<div class="hl-foot">' +
          '<div class="hl-foot-links">' +
            '<a class="hl-link" href="#/room/' + encodeURIComponent(ev.room_id) + '">房间看板<svg class="ni-ico ni-ico-r" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8h9"/><path d="M8.5 4l4 4-4 4"/></svg></a>' +
            evStarAct +
          '</div>' +
          '<button type="button" class="btn btn-ink btn-sm" data-action="open-replay" data-room="' + esc(ev.room_id) + '" data-ts="' + esc(String(ev.ts)) + '" data-token="' + esc(ev.replay_token || '') + '">回放弹幕 (±60s)</button>' +
        '</div>' +
      '</article>';
    }).join('');
    content.innerHTML =
      '<div class="hl-summary">' +
        '<span>共捕获 <b class="mono">' + fmtInt(d.total || items.length) + '</b> 个高光名场面（当前显示 ' + items.length + ' 条）</span>' +
        '<span class="mono">统计精度：' + bucketMin + ' 分钟桶 · 尖峰 ≥ max(30, 3.5× 基线)</span>' +
      '</div>' +
      '<div class="hl-grid">' + cards + '</div>';
  }
  function openReplayModal(roomId, tsMs, token) {
    if (!roomId || !tsMs) return;
    if (state.modal.open) closeUserModal(true);
    if (state.chatModal.open) closeChatModal(true);
    var R = state.replayModal;
    R.seq++;
    R.open = true; R.room = String(roomId); R.ts = num(tsMs); R.token = String(token || ''); R.windowSec = 60;
    R.loading = true; R.error = ''; R.data = null;
    R.prevFocus = document.activeElement;
    updateScrollLock();
    renderReplayModal(true);
    loadReplayModal(R.seq);
  }
  function closeReplayModal(silent) {
    var R = state.replayModal;
    if (!R.open) return;
    R.open = false; R.seq++;
    var pf = R.prevFocus; R.prevFocus = null;
    modalRoot.innerHTML = '';
    updateScrollLock();
    if (!silent && pf && pf.focus && document.contains(pf)) { try { pf.focus({ preventScroll: true }); } catch (e) {} }
  }
  function loadReplayModal(seq) {
    var R = state.replayModal;
    var url = 'api/highlights/replay?room=' + encodeURIComponent(R.room) + '&ts=' + encodeURIComponent(R.ts) + '&window_sec=' + encodeURIComponent(R.windowSec) +
      (R.token ? '&token=' + encodeURIComponent(R.token) : '');
    fetch(url, { cache: 'no-store', headers: { Accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (data) {
        if (seq !== R.seq || !R.open) return;
        R.loading = false; R.error = ''; R.data = data;
        renderReplayModal(false);
      })
      .catch(function (err) {
        if (seq !== R.seq || !R.open) return;
        R.loading = false; R.error = (err && err.message) ? err.message : '网络错误';
        renderReplayModal(false);
      });
  }
  function renderReplayModal(focusClose) {
    var R = state.replayModal;
    if (!R.open) return;
    var d = R.data;
    var room = (d && d.room) || { room_id: R.room, nick: R.room, avatar_proxy: '' };
    var winPills = [30, 60, 120].map(function (sec) {
      return '<button type="button" class="um-pill' + (R.windowSec === sec ? ' is-on' : '') + '" data-action="replay-win" data-sec="' + sec + '">±' + sec + '秒</button>';
    }).join('');
    var sub = R.loading
      ? (d ? ('正在切换 ±' + R.windowSec + '秒 时间片弹幕流…') : ('高光时刻 ' + fmtMDHM(R.ts) + ' · 正在加载弹幕回放…'))
      : (d
          ? (fmtClock(d.from) + ' ~ ' + fmtClock(d.to) + ' · 窗口共 ' + fmtInt(d.total_in_window) + ' 条弹幕' + (d.truncated ? '（展示前 200 条）' : ''))
          : ('高光时刻 ' + fmtMDHM(R.ts)));
    var loadingBanner = R.loading
      ? '<div class="pal-note" role="status" style="padding:10px 12px;justify-content:center"><i class="spin" aria-hidden="true"></i>正在拉取 ±' + R.windowSec + '秒 时间片弹幕流…</div>'
      : '';
    var body = '';
    if (R.loading && !d) {
      body = '<div class="um-body" aria-busy="true"><div class="pal-note" role="status" style="padding:32px 12px;justify-content:center"><i class="spin" aria-hidden="true"></i>正在拉取 ±' + R.windowSec + '秒 时间片弹幕流…</div></div>';
    } else if (R.error) {
      body = '<div class="um-body"><div class="um-state"><span class="empty-ic">' + IC.alert + '</span><div class="um-state-t">回放加载失败</div><div class="um-state-s">' + esc(R.error) + '</div></div></div>';
    } else if (d && Array.isArray(d.chats) && d.chats.length) {
      var kws = (d.keywords || []).map(function (k) {
        return '<span class="hl-kw">#' + esc(cleanKw(k.text)) + '<i>×' + fmtInt(k.count) + '</i></span>';
      }).join('');
      var list = '<ul class="um-list">' + d.chats.map(function (c) {
        var canClick = Boolean(c.uid) && c.clickable !== false;
        var uBtn = canClick
          ? '<button type="button" class="link-btn" style="font-size:12px;margin-right:6px" data-action="view-user" data-uid="' + esc(c.uid) + '" data-nick="' + esc(c.nick) + '" data-avatar="' + esc(safeAvatar(c.avatar)) + '" data-room="' + esc(R.room) + '">' + esc(c.nick || '神秘水友') + verifiedDotHTML(c.verified) + '</button>'
          : '<span style="color:var(--muted);margin-right:6px">' + esc(c.nick || '神秘水友') + verifiedDotHTML(c.verified) + '</span>';
        return '<li><span class="um-time">' + esc(fmtClock(c.ts)) + '</span><span class="um-detail">' + uBtn + esc(c.content || '') + '</span></li>';
      }).join('') + '</ul>';
      body = '<div class="um-body' + (R.loading ? ' is-stale' : '') + '"' + (R.loading ? ' aria-busy="true"' : '') + '>' + loadingBanner + (kws ? '<div class="rp-kw-row">' + kws + '</div>' : '') + list + '</div>';
    } else if (R.loading) {
      body = '<div class="um-body" aria-busy="true">' + loadingBanner + '</div>';
    } else {
      body = '<div class="um-body"><div class="um-empty">该时间片内暂无弹幕</div></div>';
    }
    modalRoot.innerHTML = '<div class="overlay" data-overlay="replay-modal"><div class="um" role="dialog" aria-modal="true" aria-labelledby="rpTitle">' +
      '<div class="um-head">' +
        avatarHTML(room.avatar_proxy || room.avatar, room.nick, 'av-44') +
        '<div class="um-id"><h2 class="um-nick" id="rpTitle">' + esc(room.nick || R.room) + ' · 高光回放</h2><div class="um-sub">' + esc(sub) + '</div></div>' +
        '<button type="button" class="icon-btn um-close" data-action="close-replay" aria-label="关闭">' + IC.x + '</button>' +
      '</div>' +
      '<div class="um-toolbar">' +
        '<div class="um-pills" role="group" aria-label="回放时间片">' + winPills + '</div>' +
        '<span class="um-count mono">点用户名可看 TA 的成分卡</span>' +
      '</div>' + body + '</div></div>';
    if (focusClose) {
      var c = modalRoot.querySelector('.um-close');
      if (c) { try { c.focus({ preventScroll: true }); } catch (e) {} }
    }
  }

  /* ============================================================
     M3: room attendance calendar & arena (PK + 10x24 matrix)
     ============================================================ */
  function attLevelCls(sec) {
    var h = num(sec) / 3600;
    if (h <= 0) return 'att-l0';
    if (h < 2) return 'att-l1';
    if (h < 4) return 'att-l2';
    if (h < 7) return 'att-l3';
    return 'att-l4';
  }
  function loadRoomAttendance(roomId, force) {
    var A = state.roomAttendance;
    if (!roomId) return;
    if (!force && A.roomId === roomId && (A.data || A.loading)) return;
    var seq = ++A.seq;
    A.roomId = roomId; A.loading = true; A.error = '';
    if (state.route.name === 'room' && state.tab === 'attendance') {
      var p = document.getElementById('rankPanel');
      if (p) p.innerHTML = roomAttendanceHTML(roomId);
    }
    fetch('api/attendance?room=' + encodeURIComponent(roomId) + '&days=60', { cache: 'no-store', headers: { Accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (data) {
        if (seq !== A.seq) return;
        A.loading = false; A.error = ''; A.data = data;
        if (state.route.name === 'room' && state.tab === 'attendance') {
          var p = document.getElementById('rankPanel');
          if (p) p.innerHTML = roomAttendanceHTML(roomId);
        }
      })
      .catch(function (err) {
        if (seq !== A.seq) return;
        A.loading = false; A.error = (err && err.message) ? err.message : '网络错误';
        if (state.route.name === 'room' && state.tab === 'attendance') {
          var p = document.getElementById('rankPanel');
          if (p) p.innerHTML = roomAttendanceHTML(roomId);
        }
      });
  }
  function roomAttendanceHTML(roomId) {
    var A = state.roomAttendance;
    if (A.loading || A.roomId !== roomId) {
      return '<div class="pal-note" style="padding:32px 12px;justify-content:center"><i class="spin" aria-hidden="true"></i>正在统计近 60 天出勤日历…</div>';
    }
    if (A.error) {
      return '<div class="empty"><span class="empty-ic">' + IC.alert + '</span><div class="empty-t">出勤数据加载失败</div><div class="empty-s">' + esc(A.error) + '</div><button type="button" class="btn btn-ink btn-sm" data-action="reload-room-att">重试</button></div>';
    }
    var rm = A.data && A.data.room;
    if (!rm) return panelEmpty(IC.calendar, '暂无出勤记录', '开播后会自动记录每日直播时长');
    var absentTxt = rm.live_status === 'ON' ? '正在直播' : (rm.absent_days === 0 ? '今日已播' : (rm.absent_days == null ? '未开播' : (rm.absent_days + ' 天')));
    var peakTxt = rm.peak_hour != null ? (pad2(rm.peak_hour) + ':00 档') : '—';
    var kpis = '<div class="att-kpis">' +
      '<div class="att-kpi"><span class="att-kpi-k">近 60 天累计时长</span><span class="att-kpi-v">' + esc(rm.total_hours.toFixed(1)) + 'h</span><span class="att-kpi-s">出勤 ' + fmtInt(rm.live_days) + ' 天</span></div>' +
      '<div class="att-kpi"><span class="att-kpi-k">连续全勤</span><span class="att-kpi-v">' + fmtInt(rm.streak_days) + ' 天</span><span class="att-kpi-s">按北京时间自然日统计</span></div>' +
      '<div class="att-kpi"><span class="att-kpi-k">距上次开播</span><span class="att-kpi-v">' + esc(absentTxt) + '</span><span class="att-kpi-s">' + (rm.live_status === 'ON' ? '当前在线' : '上次下播至今') + '</span></div>' +
      '<div class="att-kpi"><span class="att-kpi-k">作息画像</span><span class="att-kpi-v" style="font-size:16px">' + esc(rm.chronotype || '—') + '</span><span class="att-kpi-s">高频时段 ' + esc(peakTxt) + '</span></div>' +
    '</div>';
    var cells = (rm.daily || []).map(function (d) {
      var cls = attLevelCls(d.seconds);
      var tip = d.day + ' · ' + (d.seconds > 0 ? (d.hours.toFixed(2) + ' 小时（' + fmtDur(d.seconds) + '）') : '未开播');
      return '<div class="att-cell ' + cls + '"' + pointAttrs(tip, d === rm.daily[0]) + '>' + esc(d.day.slice(8)) + '</div>';
    }).join('');
    var hm = rm.hourly_minutes || [];
    var maxM = 0;
    hm.forEach(function (v) { if (v > maxM) maxM = v; });
    var bars24 = '';
    for (var h = 0; h < 24; h++) {
      var m = num(hm[h]);
      var pct = maxM > 0 && m > 0 ? Math.max(8, Math.round((m / maxM) * 100)) : 0;
      bars24 += '<div class="att-24-col"' + pointAttrs(pad2(h) + ':00–' + pad2((h + 1) % 24) + ':00 · 累计 ' + fmtInt(m) + ' 分钟', !h) + '>' +
        '<span class="att-24-bar' + (m <= 0 ? ' is-zero' : (rm.peak_hour === h ? ' is-peak' : '')) + '" style="height:' + (m <= 0 ? 3 : pct) + '%"></span>' +
        '<span class="att-24-hr">' + (h % 3 === 0 ? pad2(h) : '') + '</span>' +
      '</div>';
    }
    var startHint = (A.data && A.data.collection_started_at) ? ('自 ' + fmtShYMD(A.data.collection_started_at) + ' 起累计') : '';
    return '<div class="att-wrap">' + kpis +
      '<div class="att-head"><span class="att-title">近 60 天出勤热力日历' + (startHint ? (' <span class="mono" style="font-size:11px;color:var(--muted);font-weight:400">· ' + esc(startHint) + '</span>') : '') + '</span>' +
        '<span class="att-leg"><span>0h</span><i class="att-sw att-l0"></i><i class="att-sw att-l1"></i><i class="att-sw att-l2"></i><i class="att-sw att-l3"></i><i class="att-sw att-l4"></i><span>7h+</span></span></div>' +
      '<div class="att-cal">' + cells + '</div>' +
      '<div class="att-head"><span class="att-title">24 小时开播时段分布（北京时间）</span><span class="att-leg">峰值 ' + esc(peakTxt) + '</span></div>' +
      '<div class="att-24">' + bars24 + '</div>' +
    '</div>';
  }

  function arenaRailHTML() {
    var days = state.arena.days || 60;
    return '<section class="rail" aria-label="对决与作息筛选"><div class="rail-in">' +
      '<div class="rail-lead"><span class="rail-lead-en mono"><i class="rail-sq" aria-hidden="true"></i>ARENA</span><span class="rail-lead-zh">配置</span></div>' +
      '<div class="fsec fsec-time">' +
        '<div class="fsec-head"><span class="fsec-k">PK 统计周期</span><span class="fsec-en mono">PK RANGE</span></div>' +
        '<div class="seg" role="group" aria-label="PK 时间范围">' + timeSegInnerHTML() + '</div>' +
        rangePopHTML() +
      '</div>' +
      '<div class="fsec fsec-span">' +
        '<div class="fsec-head"><span class="fsec-k">作息回看天数</span><span class="fsec-en mono">SCHEDULE</span></div>' +
        '<div class="seg" role="group" aria-label="作息回看天数">' +
          [7, 30, 60].map(function (d) {
            return '<button type="button" class="seg-btn' + (days === d ? ' is-on' : '') + '" data-action="arena-days" data-days="' + d + '" aria-pressed="' + (days === d) + '">近' + d + '天</button>';
          }).join('') +
        '</div>' +
      '</div>' +
    '</div></section>';
  }
  function pickTop2FromRooms(rooms, revHidden) {
    if (!Array.isArray(rooms) || rooms.length < 2) return null;
    var sorted = rooms.slice().sort(function (a, b) {
      return revHidden ? (num(b.chats) - num(a.chats)) : (num(b.revenue) - num(a.revenue));
    });
    return [String(sorted[0].room_id), String(sorted[1].room_id)];
  }
  function applyArenaTop2Preset() {
    var AR = state.arena;
    var rq = currentRangeQuery();
    var ovKey = 'overview|' + rq;
    var cachedPayload = (state.data && state.dataKey === ovKey) ? state.data : (dataCache[ovKey] ? dataCache[ovKey].payload : null);
    if (cachedPayload && Array.isArray(cachedPayload.rooms) && cachedPayload.rooms.length >= 2) {
      var pair0 = pickTop2FromRooms(cachedPayload.rooms, !!cachedPayload.revenue_hidden);
      if (pair0) {
        AR.top2Seq++;
        AR.a = pair0[0];
        AR.b = pair0[1];
        loadArenaPk(true);
        return;
      }
    }
    if (AR.top2Cache && AR.top2Cache.key === rq && Array.isArray(AR.top2Cache.rooms) && AR.top2Cache.rooms.length >= 2) {
      var pair1 = pickTop2FromRooms(AR.top2Cache.rooms, !!AR.top2Cache.revenueHidden);
      if (pair1) {
        AR.top2Seq++;
        AR.a = pair1[0];
        AR.b = pair1[1];
        loadArenaPk(true);
        return;
      }
    }
    var tseq = ++AR.top2Seq;
    AR.pk.loading = true;
    AR.pk.error = '';
    setProgress(true);
    renderArenaContent();
    fetch('api/overview?' + rq, { cache: 'no-store', headers: { Accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (payload) {
        if (tseq !== AR.top2Seq || state.route.name !== 'arena') return;
        var rooms = (payload && Array.isArray(payload.rooms)) ? payload.rooms : [];
        var revHidden = !!(payload && payload.revenue_hidden);
        if (rooms.length >= 2) {
          AR.top2Cache = { key: rq, rooms: rooms, revenueHidden: revHidden };
          var pair = pickTop2FromRooms(rooms, revHidden);
          if (pair) {
            AR.a = pair[0];
            AR.b = pair[1];
          }
        }
        loadArenaPk(true);
      })
      .catch(function () {
        if (tseq !== AR.top2Seq || state.route.name !== 'arena') return;
        var rlist = (state.roomsIndex && state.roomsIndex.length >= 2) ? state.roomsIndex : [];
        if (rlist.length >= 2) {
          AR.a = String(rlist[0].room_id);
          AR.b = String(rlist[1].room_id);
        }
        loadArenaPk(true);
      });
  }
  function loadArenaPk(force) {
    var AR = state.arena;
    var P = AR.pk;
    var key = AR.a + '|' + AR.b + '|' + currentRangeQuery();
    if (!force && P.key === key && (P.data || P.loading)) { renderArenaContent(); return; }
    var seq = ++P.seq;
    P.key = key; P.loading = true; P.error = '';
    setProgress(true);
    renderArenaContent();
    fetch('api/pk?a=' + encodeURIComponent(AR.a) + '&b=' + encodeURIComponent(AR.b) + '&' + currentRangeQuery(), { cache: 'no-store', headers: { Accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (data) {
        if (seq !== P.seq) return;
        P.loading = false; P.error = ''; P.data = data;
        state.lastUpdated = Date.now();
        setProgress(false); updateClock();
        if (state.route.name === 'arena') renderArenaContent();
      })
      .catch(function (err) {
        if (seq !== P.seq) return;
        P.loading = false; P.error = (err && err.message) ? err.message : '网络错误';
        setProgress(false);
        if (state.route.name === 'arena') renderArenaContent();
      });
  }
  function loadArenaAttendance(force) {
    var AR = state.arena;
    var AT = AR.att;
    var key = String(AR.days);
    if (!force && AT.key === key && (AT.data || AT.loading)) { renderArenaContent(true); return; }
    var seq = ++AT.seq;
    AT.key = key; AT.loading = true; AT.error = '';
    renderArenaContent(true);
    fetch('api/attendance?days=' + encodeURIComponent(AR.days), { cache: 'no-store', headers: { Accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (data) {
        if (seq !== AT.seq) return;
        AT.loading = false; AT.error = ''; AT.data = data;
        if (state.route.name === 'arena') renderArenaContent(true);
      })
      .catch(function (err) {
        if (seq !== AT.seq) return;
        AT.loading = false; AT.error = (err && err.message) ? err.message : '网络错误';
        if (state.route.name === 'arena') renderArenaContent(true);
      });
  }
  function pkDualSvgHTML(trend, metric, nameA, nameB, rangeKey) {
    if (!Array.isArray(trend) || !trend.length) return '<div class="um-empty">暂无分时趋势数据</div>';
    var isHour = rangeKey === 'today' || rangeKey === 'yesterday';
    var ka = metric === 'chats' ? 'a_chats' : 'a_revenue';
    var kb = metric === 'chats' ? 'b_chats' : 'b_revenue';
    var maxV = 0;
    trend.forEach(function (pt) { maxV = Math.max(maxV, num(pt[ka]), num(pt[kb])); });
    if (maxV <= 0) return '<div class="um-empty">当前周期两位主播均暂无' + (metric === 'chats' ? '弹幕' : '流水') + '趋势</div>';
    var W = 680, H = 160, padL = 28, padR = 28, padT = 14, padB = 26;
    var pw = W - padL - padR, ph = H - padT - padB;
    var n = trend.length;
    var xOf = function (i) { return padL + (n === 1 ? pw / 2 : (i / (n - 1)) * pw); };
    var yOf = function (v) { return padT + ph - (num(v) / maxV) * ph; };
    var ptsA = trend.map(function (pt, i) { return xOf(i).toFixed(1) + ',' + yOf(pt[ka]).toFixed(1); }).join(' ');
    var ptsB = trend.map(function (pt, i) { return xOf(i).toFixed(1) + ',' + yOf(pt[kb]).toFixed(1); }).join(' ');
    var grid = '';
    for (var g = 0; g <= 3; g++) {
      var gy = (padT + (ph * g) / 3).toFixed(1);
      grid += '<line x1="' + padL + '" y1="' + gy + '" x2="' + (W - padR) + '" y2="' + gy + '" stroke="#E4E4E7" stroke-dasharray="3 3" stroke-width="1"/>';
    }
    // 坐标轴单独排版，避免 SVG 在窄屏缩放时压扁时间文字。
    var step = Math.max(1, Math.ceil(n / 6));
    var points = trend.map(function (pt, i) {
      var d = new Date(num(pt.t));
      var time = isHour ? (pad2(d.getHours()) + ':00') : (pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()));
      var a = metric === 'chats' ? fmtInt(pt[ka]) + ' 条' : '¥' + money(pt[ka]);
      var b = metric === 'chats' ? fmtInt(pt[kb]) + ' 条' : '¥' + money(pt[kb]);
      var tip = time + ' · ' + nameA + ' ' + a + ' · ' + nameB + ' ' + b;
      // 按相邻采样点的中点划分热区，首尾延伸到图内边缘。
      var left = i ? (xOf(i - 1) + xOf(i)) / 2 : 0;
      var right = i < n - 1 ? (xOf(i + 1) + xOf(i)) / 2 : W;
      var labelAt = (xOf(i) - left) / (right - left) * 100;
      return '<span class="pk-point" style="left:' + (left / W * 100).toFixed(3) + '%;right:' + ((W - right) / W * 100).toFixed(3) + '%"' + pointAttrs(tip, !i) + '>' +
        (i % step === 0 ? '<span class="pk-time" style="left:' + labelAt.toFixed(3) + '%">' + esc(time) + '</span>' : '') + '</span>';
    }).join('');
    return '<div class="pk-plot"><svg class="pk-svg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img" aria-label="' + esc(nameA + ' 与 ' + nameB + ' 分时趋势对比') + '">' +
      grid +
      '<polyline vector-effect="non-scaling-stroke" fill="none" stroke="var(--series-a)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" points="' + ptsA + '"/>' +
      '<polyline vector-effect="non-scaling-stroke" fill="none" stroke="var(--accent)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" points="' + ptsB + '"/>' +
      (n === 1 ? '<circle cx="' + xOf(0) + '" cy="' + yOf(trend[0][ka]) + '" r="6" fill="var(--series-a)"/>' +
        '<circle cx="' + xOf(0) + '" cy="' + yOf(trend[0][kb]) + '" r="4" fill="var(--accent)"/>' : '') +
    '</svg><div class="pk-points">' + points + '</div></div>';
  }
  function arenaPkHTML() {
    var AR = state.arena;
    var P = AR.pk;
    var rooms = state.roomsIndex || (AR.att.data && AR.att.data.rooms) || [];
    var mkOpts = function (selected, disabledId) {
      return rooms.map(function (r) {
        var rid = String(r.room_id);
        return '<option value="' + esc(rid) + '"' + (rid === selected ? ' selected' : '') + (rid === disabledId ? ' disabled' : '') + '>' + esc(r.nick || rid) + (r.role ? (' · ' + esc(r.role)) : '') + '</option>';
      }).join('');
    };
    var d = P.data;
    var revHidden = d ? !!d.revenue_hidden : !canSeeRevenue(null);
    if (revHidden && AR.pkMetric !== 'chats') AR.pkMetric = 'chats';
    var rmA = d && d.a && d.a.room;
    var rmB = d && d.b && d.b.room;
    var linksA = resolveRoomLinks(rmA || AR.a);
    var linksB = resolveRoomLinks(rmB || AR.b);
    var pkDualLiveUrl = '/live-wall?rooms=' + encodeURIComponent(AR.a) + ',' + encodeURIComponent(AR.b) + '&layout=2';
    var mkPkLinks = function (lk, rid) {
      return '<div class="pk-slot-links">' +
        '<a href="#/room/' + encodeURIComponent(rid) + '">数据看板</a>' +
        (lk.starUrl ? ('<a href="' + esc(lk.starUrl) + '">专属星球 ↗</a>') : (lk.huyaUrl ? ('<a href="' + esc(lk.huyaUrl) + '" target="_blank" rel="noopener noreferrer">虎牙 ↗</a>') : '')) +
      '</div>';
    };
    var headerControls =
      '<div class="pk-controls">' +
        '<div class="pk-presets">' +
          '<button type="button" class="btn btn-sm' + (AR.a === '10188' && AR.b === '116864' ? ' btn-ink' : ' btn-ghost') + '" data-action="pk-preset" data-preset="boss">DANK1NG vs 苏弟</button>' +
          '<button type="button" class="btn btn-sm btn-ghost" data-action="pk-preset" data-preset="top2">' + (revHidden ? '当期热度前二' : '当期流水前二') + '</button>' +
          '<button type="button" class="btn btn-sm btn-ghost" data-action="pk-swap">互换左右</button>' +
          '<a class="btn btn-sm btn-ghost" href="' + esc(pkDualLiveUrl) + '">同屏双开观看 ↗</a>' +
        '</div>' +
        '<span class="mono" style="font-size:11px;color:var(--muted)">' + esc(d && d.range ? d.range.label : state.range) + ' · 同周期横评</span>' +
      '</div>' +
      '<div class="pk-selectors">' +
        '<div class="pk-slot is-a">' +
          avatarHTML(rmA ? (rmA.avatar_proxy || rmA.avatar) : '', rmA ? rmA.nick : AR.a, 'av-44') +
          '<div class="pk-slot-body">' +
            '<select id="pkSelectA" class="hl-select" aria-label="选择左侧主播">' + mkOpts(AR.a, AR.b) + '</select>' +
            (rmA ? '<span class="pk-mobile-name">' + esc(rmA.nick || AR.a) + '</span><div class="hl-name-row">' + roleBadgeHTML(rmA) + statusPill(rmA.live_status, true) + '</div>' : '') +
            mkPkLinks(linksA, AR.a) +
          '</div>' +
        '</div>' +
        '<div class="pk-vs">VS</div>' +
        '<div class="pk-slot is-b">' +
          avatarHTML(rmB ? (rmB.avatar_proxy || rmB.avatar) : '', rmB ? rmB.nick : AR.b, 'av-44') +
          '<div class="pk-slot-body">' +
            '<select id="pkSelectB" class="hl-select" aria-label="选择右侧主播">' + mkOpts(AR.b, AR.a) + '</select>' +
            (rmB ? '<span class="pk-mobile-name">' + esc(rmB.nick || AR.b) + '</span><div class="hl-name-row">' + roleBadgeHTML(rmB) + statusPill(rmB.live_status, true) + '</div>' : '') +
            mkPkLinks(linksB, AR.b) +
          '</div>' +
        '</div>' +
      '</div>';

    var body = '';
    if (P.loading && !d) {
      body = '<div class="pal-note" style="padding:26px 12px;justify-content:center"><i class="spin" aria-hidden="true"></i>正在计算双主播 PK 指标与共同水友重合度…</div>';
    } else if (P.error) {
      body = '<div class="empty"><span class="empty-ic">' + IC.alert + '</span><div class="empty-t">PK 数据加载失败</div><div class="empty-s">' + esc(P.error) + '</div><button type="button" class="btn btn-ink btn-sm" data-action="reload-pk">重试</button></div>';
    } else if (d) {
      var sa = d.a.stats || {}, sb = d.b.stats || {}, ov = d.overlap || {};
      var overlapHTML = '<div class="pk-overlap">' +
        '<span>共同活跃水友（双房串门）<b>' + fmtInt(ov.shared_users) + '</b> 人</span>' +
        '<span class="mono" style="font-size:11.5px;color:var(--text-2)">占 ' + esc(rmA.nick) + ' ' + num(ov.pct_of_a).toFixed(1) + '% · 占 ' + esc(rmB.nick) + ' ' + num(ov.pct_of_b).toFixed(1) + '% · 重合度 ' + num(ov.jaccard_pct).toFixed(1) + '%</span>' +
      '</div>';
      var rowsDef = [];
      if (!revHidden) rowsDef.push({ lab: '区间流水', va: sa.revenue, vb: sb.revenue, fa: '¥' + money(sa.revenue), fb: '¥' + money(sb.revenue) });
      rowsDef.push(
        { lab: '弹幕条数', va: sa.chats, vb: sb.chats, fa: fmtInt(sa.chats), fb: fmtInt(sb.chats) },
        { lab: '活跃人数', va: sa.active_users, vb: sb.active_users, fa: fmtInt(sa.active_users), fb: fmtInt(sb.active_users) },
        { lab: '直播时长', va: sa.live_seconds, vb: sb.live_seconds, fa: fmtDur(sa.live_seconds), fb: fmtDur(sb.live_seconds) }
      );
      if (!revHidden) rowsDef.push({ lab: '小时流水效率', va: sa.revenue_per_hour, vb: sb.revenue_per_hour, fa: '¥' + money(sa.revenue_per_hour) + '/h', fb: '¥' + money(sb.revenue_per_hour) + '/h' });
      rowsDef.push(
        { lab: '小时弹幕密度', va: sa.chats_per_hour, vb: sb.chats_per_hour, fa: fmtInt(sa.chats_per_hour) + '/h', fb: fmtInt(sb.chats_per_hour) + '/h' },
        { lab: '峰值人气', va: sa.peak_online, vb: sb.peak_online, fa: fmtInt(sa.peak_online), fb: fmtInt(sb.peak_online) }
      );
      var rowsHTML = '<div class="pk-rows">' + rowsDef.map(function (r) {
        var va = num(r.va), vb = num(r.vb), sum = va + vb;
        var pa = sum > 0 ? (va / sum) * 100 : 50;
        var pb = sum > 0 ? (vb / sum) * 100 : 50;
        return '<div class="pk-row">' +
          '<div class="pk-row-top">' +
            '<span class="pk-val' + (va > vb ? ' is-win' : '') + '">' + esc(r.fa) + '</span>' +
            '<span class="pk-lab">' + esc(r.lab) + '</span>' +
            '<span class="pk-val is-b' + (vb > va ? ' is-win' : '') + '">' + esc(r.fb) + '</span>' +
          '</div>' +
          '<div class="pk-bar" aria-hidden="true">' +
            '<span class="pk-bar-a" style="width:' + pa.toFixed(1) + '%"></span>' +
            '<span class="pk-bar-b" style="width:' + pb.toFixed(1) + '%"></span>' +
          '</div>' +
        '</div>';
      }).join('') + '</div>';
      var chartHTML = '<div class="pk-chart-box">' +
        '<div class="pk-chart-head">' +
          '<div class="legend">' +
            '<span class="lg"><i class="sw" style="background:var(--series-a)"></i>' + esc(rmA.nick) + '</span>' +
            '<span class="lg"><i class="sw sw-rev"></i>' + esc(rmB.nick) + '</span>' +
          '</div>' +
          '<div class="rk-modes">' +
            (revHidden ? '' : ('<button type="button" class="rk-mode' + (AR.pkMetric === 'revenue' ? ' is-on' : '') + '" data-action="pk-metric" data-metric="revenue">流水曲线</button>')) +
            '<button type="button" class="rk-mode' + (AR.pkMetric === 'chats' ? ' is-on' : '') + '" data-action="pk-metric" data-metric="chats">弹幕曲线</button>' +
          '</div>' +
        '</div>' +
        pkDualSvgHTML(d.trend, revHidden ? 'chats' : AR.pkMetric, rmA.nick, rmB.nick, d.range && d.range.key) +
      '</div>';
      body = overlapHTML + rowsHTML + chartHTML;
    }
    return '<section class="section" aria-labelledby="pkTitle" style="margin-top:16px">' +
      '<div class="sec-head"><div class="sec-left"><span class="sec-idx mono">[01]</span><h2 id="pkTitle">双主播同周期 PK</h2><span class="sec-en mono">HEAD-TO-HEAD PK</span></div></div>' +
      '<div class="card pk-card">' + headerControls + body + '</div>' +
    '</section>';
  }
  function arenaMatrixHTML() {
    var AT = state.arena.att;
    var body = '';
    if (AT.loading && !AT.data) {
      body = '<div class="pal-note" style="padding:26px 12px;justify-content:center"><i class="spin" aria-hidden="true"></i>正在生成 10×24 小时昼夜作息矩阵…</div>';
    } else if (AT.error) {
      body = '<div class="empty"><span class="empty-ic">' + IC.alert + '</span><div class="empty-t">作息矩阵加载失败</div><div class="empty-s">' + esc(AT.error) + '</div><button type="button" class="btn btn-ink btn-sm" data-action="reload-att">重试</button></div>';
    } else if (AT.data && Array.isArray(AT.data.rooms)) {
      var rooms = AT.data.rooms;
      var maxMin = 1;
      rooms.forEach(function (r) { (r.hourly_minutes || []).forEach(function (m) { if (m > maxMin) maxMin = m; }); });
      var ths = '<th class="mtx-who-th">主播（按总时长勤奋榜排序）</th>';
      for (var h = 0; h < 24; h++) ths += '<th>' + pad2(h) + '</th>';
      ths += '<th class="mtx-sum-th">时长 / 连勤</th>';
      var trs = rooms.map(function (r, idx) {
        var tds = '<td><div class="mtx-who"><span class="mono" style="font-size:10.5px;color:var(--muted);width:16px">' + pad2(idx + 1) + '</span>' +
          avatarHTML(r.avatar_proxy || r.avatar, r.nick, 'av-28') +
          '<a class="mtx-nick" href="#/room/' + encodeURIComponent(r.room_id) + '">' + esc(r.nick || r.room_id) + '</a>' +
          '<span class="mtx-chrono">' + esc(r.chronotype || '') + '</span></div></td>';
        for (var hh = 0; hh < 24; hh++) {
          var mins = num((r.hourly_minutes || [])[hh]);
          var ratio = mins / maxMin;
          var lv = mins <= 0 ? 'att-l0' : (ratio < 0.25 ? 'att-l1' : (ratio < 0.55 ? 'att-l2' : (ratio < 0.8 ? 'att-l3' : 'att-l4')));
          tds += '<td><div class="mtx-cell ' + lv + '"' + pointAttrs((r.nick || r.room_id) + ' · ' + pad2(hh) + ':00–' + pad2((hh + 1) % 24) + ':00 · 累计 ' + fmtInt(mins) + ' 分钟', !idx && !hh) + '></div></td>';
        }
        tds += '<td class="mtx-sum">' + esc(num(r.total_hours).toFixed(1)) + 'h<span class="mtx-sub">连勤 ' + fmtInt(r.streak_days) + '天</span></td>';
        return '<tr>' + tds + '</tr>';
      }).join('');
      body = '<div class="mtx-scroll-hint"><svg class="ni-ico ni-ico-l" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.5 8H3.5"/><path d="M7.5 4L3.5 8l4 4"/></svg>左右滑动查看完整 24 小时时段<svg class="ni-ico ni-ico-r" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8h9"/><path d="M8.5 4l4 4-4 4"/></svg></div><div class="mtx-scroll"><table class="mtx-table"><thead><tr>' + ths + '</tr></thead><tbody>' + trs + '</tbody></table></div>';
    }
    var startHint = (AT.data && AT.data.collection_started_at) ? ('自 ' + fmtShYMD(AT.data.collection_started_at) + ' 起 · 北京时间 00–23 时') : '北京时间 00–23 时';
    return '<section class="section" aria-labelledby="mtxTitle">' +
      '<div class="sec-head">' +
        '<div class="sec-left"><span class="sec-idx mono">[02]</span><h2 id="mtxTitle">10 人 24 小时昼夜作息矩阵 & 勤奋榜</h2><span class="sec-en mono">CIRCADIAN MATRIX</span></div>' +
        '<div class="sec-meta mono">' + esc(startHint) + '</div>' +
      '</div>' +
      '<div class="card mtx-card"><div class="att-leg matrix-legend"><span>累计开播时间</span><span>少</span><i class="att-sw att-l0"></i><i class="att-sw att-l1"></i><i class="att-sw att-l2"></i><i class="att-sw att-l3"></i><i class="att-sw att-l4"></i><span>多</span></div>' + body + '</div>' +
    '</section>';
  }
  function renderArenaContent(updateMatrix) {
    var content = document.getElementById('content');
    if (!content || state.route.name !== 'arena') return;
    // 两份数据独立返回，刷新对决时保留作息表的焦点和滚动位置。
    var pk = content.querySelector('[aria-labelledby="pkTitle"]');
    if (pk && !updateMatrix) pk.outerHTML = arenaPkHTML();
    else content.innerHTML = arenaPkHTML() + arenaMatrixHTML();
  }

  /* ============================================================
     M4: Daily digest & native Canvas 2D PNG export
     ============================================================ */
  function shiftYmd(ymd, deltaDays) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || '').trim());
    if (!m) return fmtShYMD(Date.now() + (num(deltaDays) * 86400000));
    var dt = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]) + (num(deltaDays) * 86400000));
    return dt.getUTCFullYear() + '-' + pad2(dt.getUTCMonth() + 1) + '-' + pad2(dt.getUTCDate());
  }
  function weekdayZh(ymd) {
    var dt = parseYMD(ymd);
    if (!dt) return '';
    return '星期' + '日一二三四五六'.charAt(dt.getDay());
  }
  function loadDigest(dateStr, force) {
    var D = state.digest;
    var today = fmtShYMD(Date.now());
    var target = dateStr || D.date || today;
    if (!force && D.date === target && (D.data || D.loading)) { renderDigestContent(); return; }
    var seq = ++D.seq;
    D.date = target; D.loading = true; D.error = ''; D.exportMsg = '';
    setProgress(true);
    renderDigestContent();
    fetch('api/digest?date=' + encodeURIComponent(target), { cache: 'no-store', headers: { Accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (data) {
        if (seq !== D.seq) return;
        D.loading = false; D.error = ''; D.data = data;
        state.lastUpdated = Date.now();
        setProgress(false); updateClock();
        if (state.route.name === 'digest') renderDigestContent();
      })
      .catch(function (err) {
        if (seq !== D.seq) return;
        D.loading = false; D.error = (err && err.message) ? err.message : '网络错误';
        setProgress(false);
        if (state.route.name === 'digest') renderDigestContent();
      });
  }
  function renderDigestContent() {
    var content = document.getElementById('content');
    if (!content || state.route.name !== 'digest') return;
    var D = state.digest;
    var today = fmtShYMD(Date.now());
    var yest = shiftYmd(today, -1);
    var curDate = D.date || today;
    var d = D.data;
    var canExport = !!(d && d.has_data && !D.loading);

    var bar = '<div class="card dg-bar">' +
      '<div class="dg-date-grp">' +
        '<button type="button" class="btn btn-sm btn-ghost" data-action="digest-prev"><svg class="ni-ico ni-ico-l" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.5 8H3.5"/><path d="M7.5 4L3.5 8l4 4"/></svg>前一天</button>' +
        '<input id="digestDate" class="dg-date-inp" type="date" value="' + esc(curDate) + '" max="' + esc(today) + '" aria-label="选择晚报日期">' +
        '<button type="button" class="btn btn-sm btn-ghost" data-action="digest-next"' + (curDate >= today ? ' disabled' : '') + '>后一天<svg class="ni-ico ni-ico-r" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8h9"/><path d="M8.5 4l4 4-4 4"/></svg></button>' +
        '<button type="button" class="btn btn-sm' + (curDate === today ? ' btn-ink' : ' btn-ghost') + '" data-action="digest-today">今天</button>' +
        '<button type="button" class="btn btn-sm' + (curDate === yest ? ' btn-ink' : ' btn-ghost') + '" data-action="digest-yesterday">昨天</button>' +
      '</div>' +
      '<div class="dg-date-grp">' +
        (D.exportMsg ? '<span class="mono" style="font-size:11.5px;color:var(--green)">' + esc(D.exportMsg) + '</span>' : '') +
        '<button type="button" class="btn btn-ink btn-sm" data-action="export-digest-png"' + (canExport ? '' : ' disabled') + '>' + (D.exporting ? '正在生成 PNG…' : '保存战报长图 (PNG)') + '</button>' +
      '</div>' +
    '</div>';

    var body = '';
    if (D.loading && !d) {
      body = '<div class="card" style="padding:36px 16px;margin-top:14px"><div class="pal-note" style="justify-content:center"><i class="spin" aria-hidden="true"></i>正在排版 ' + esc(curDate) + ' 牛牛每日晚报…</div></div>';
    } else if (D.error) {
      body = '<div class="card err-state" style="margin-top:14px"><span class="empty-ic">' + IC.alert + '</span><div class="err-t">晚报加载失败</div><div class="err-s">' + esc(D.error) + '</div><div class="err-actions"><button type="button" class="btn btn-ink btn-sm" data-action="reload-digest">重试</button></div></div>';
    } else if (d && !d.has_data) {
      var startTxt = d.collection_started_at ? fmtDTShort(d.collection_started_at) : '上线之日';
      body = '<div class="card empty" style="margin-top:14px;padding:42px 18px">' +
        '<span class="empty-ic">' + IC.calendar + '</span>' +
        '<div class="empty-t">' + esc(curDate) + ' 暂无晚报数据</div>' +
        '<div class="empty-s">' + (d.before_start ? ('本站自 ' + esc(startTxt) + ' 开始实时采集，所选日期早于采集起点。') : '该日期 10 位主播均未产生直播、弹幕或礼物记录。') + '</div>' +
        '<button type="button" class="btn btn-ink btn-sm" data-action="digest-today">回到今天晚报</button>' +
      '</div>';
    } else if (d) {
      var T = d.totals || {};
      var B = d.boss_vs_staff || {};
      var AW = d.awards || {};
      var revHidden = !!d.revenue_hidden;
      var revTop = AW.top_revenue;
      var liveTop = AW.longest_live;
      var chatterTop = AW.top_chatter;
      var giftTop = AW.top_single_gift;
      var gifterTop = AW.top_gifter;
      var kws = Array.isArray(AW.hot_keywords) ? AW.hot_keywords : [];
      var hls = Array.isArray(d.highlights) ? d.highlights : [];
      var clips = Array.isArray(d.clips) ? d.clips.filter(function (c) {
        return c && typeof c.url === 'string' && /^https?:\/\//i.test(c.url.trim());
      }) : [];
      var rks = Array.isArray(d.ranking) ? d.ranking : [];

      var pBehind = num(B.behind && B.behind.share_pct);
      var pBoss = num(B.boss && B.boss.share_pct);
      var pStaff = num(B.staff && B.staff.share_pct);

      var bvsHTML = '<div class="dg-bvs">' +
        '<div class="duel-top"><span class="dg-subsec-t">老板 vs 员工' + (revHidden ? '弹幕热度战况' : '实时贡献战况') + '</span><span class="duel-quote">' + esc(B.headline || '') + '</span></div>' +
        '<div class="duel-bar" aria-hidden="true">' +
          (pBehind > 0 ? '<span class="duel-seg is-behind" style="width:' + pBehind.toFixed(1) + '%"></span>' : '') +
          (pBoss > 0 ? '<span class="duel-seg is-boss" style="width:' + pBoss.toFixed(1) + '%"></span>' : '') +
          (pStaff > 0 ? '<span class="duel-seg is-staff" style="width:' + pStaff.toFixed(1) + '%"></span>' : '') +
        '</div>' +
        '<div class="duel-cols">' +
          '<div class="duel-item"><div class="duel-head"><span><i class="duel-dot is-behind"></i>黑心大老板 · ' + esc(B.behind ? B.behind.nick : 'DANK1NG') + '</span><span class="mono">' + pBehind.toFixed(1) + '%</span></div><div class="duel-val">' + (revHidden ? (fmtInt(B.behind && B.behind.chats) + ' 条') : ('¥' + money(B.behind && B.behind.revenue))) + '</div></div>' +
          '<div class="duel-item"><div class="duel-head"><span><i class="duel-dot is-boss"></i>牛牛老板 · ' + esc(B.boss ? B.boss.nick : 'Karsamzing苏弟') + '</span><span class="mono">' + pBoss.toFixed(1) + '%</span></div><div class="duel-val">' + (revHidden ? (fmtInt(B.boss && B.boss.chats) + ' 条') : ('¥' + money(B.boss && B.boss.revenue))) + '</div></div>' +
          '<div class="duel-item"><div class="duel-head"><span><i class="duel-dot is-staff"></i>牛牛传媒（' + fmtInt(B.staff && B.staff.count) + '人）</span><span class="mono">' + pStaff.toFixed(1) + '%</span></div><div class="duel-val">' + (revHidden ? (fmtInt(B.staff && B.staff.chats) + ' 条') : ('¥' + money(B.staff && B.staff.revenue))) + '</div></div>' +
        '</div>' +
      '</div>';

      var mkStarChip = function (obj) {
        if (!obj) return '';
        var lk = typeof resolveRoomLinks === 'function'
          ? resolveRoomLinks(obj)
          : { starUrl: (obj.star_url && String(obj.star_url).indexOf('/star/') === 0) ? obj.star_url : '' };
        return lk.starUrl ? ('<a class="dg-star-chip" href="' + esc(lk.starUrl) + '">星球 ↗</a>') : '';
      };
      var aw1 = '<div class="dg-aw"><div class="dg-aw-top"><span class="dg-aw-idx">' + (revHidden ? '01 · 今日热度王' : '01 · 今日销冠') + '</span><span class="dg-aw-badge is-hot">' + (revHidden ? 'TOP HEAT' : 'TOP REVENUE') + '</span></div>' +
        (revTop ? ('<div class="dg-aw-who">' + avatarHTML(revTop.avatar_proxy, revTop.nick, 'av-36') + '<a class="dg-aw-name" href="#/room/' + encodeURIComponent(revTop.room_id) + '">' + esc(revTop.nick) + '</a>' + mkStarChip(revTop) + '</div><div class="dg-aw-val">' + (revHidden ? (fmtInt(revTop.chats) + ' 条') : ('¥' + money(revTop.revenue))) + '</div><div class="dg-aw-sub">' + esc(revTop.role || '') + (revHidden ? (' · 热度占比 ' + num(revTop.share_pct).toFixed(1) + '%') : (' · 弹幕 ' + fmtInt(revTop.chats) + ' 条')) + '</div>') : '<div class="dg-aw-sub">暂无记录</div>') + '</div>';

      var aw2 = '<div class="dg-aw"><div class="dg-aw-top"><span class="dg-aw-idx">02 · 头号卷王</span><span class="dg-aw-badge">LONGEST LIVE</span></div>' +
        (liveTop ? ('<div class="dg-aw-who">' + avatarHTML(liveTop.avatar_proxy, liveTop.nick, 'av-36') + '<a class="dg-aw-name" href="#/room/' + encodeURIComponent(liveTop.room_id) + '">' + esc(liveTop.nick) + '</a>' + mkStarChip(liveTop) + '</div><div class="dg-aw-val">' + esc(fmtDur(liveTop.live_seconds)) + '</div><div class="dg-aw-sub">' + esc(liveTop.role || '') + (revHidden ? (' · 弹幕 ' + fmtInt(liveTop.chats) + ' 条') : (' · 流水 ¥' + money(liveTop.revenue))) + '</div>') : '<div class="dg-aw-sub">当日暂未开播</div>') + '</div>';

      var gifterClickable = gifterTop && gifterTop.uid && gifterTop.clickable !== false;
      var gifterNameHTML = gifterTop
        ? (gifterClickable
            ? ('<button type="button" class="link-btn dg-aw-name" data-action="view-user" data-uid="' + esc(gifterTop.uid) + '" data-nick="' + esc(gifterTop.nick) + '" data-avatar="' + esc(safeAvatar(gifterTop.avatar)) + '">' + '<span class="'+cosmeticClass(gifterTop.cosmetics,'nickname')+'">'+esc(gifterTop.nick)+'</span>' + verifiedDotHTML(gifterTop.verified) + '</button>')
            : ('<span class="dg-aw-name">' + esc(gifterTop.nick || '神秘水友') + verifiedDotHTML(gifterTop.verified) + '</span>'))
        : '';
      var aw3 = '<div class="dg-aw"><div class="dg-aw-top"><span class="dg-aw-idx">' + (revHidden ? '03 · 今日送礼王' : '03 · 榜一大哥') + '</span><span class="dg-aw-badge is-hot">TOP GIFTER</span></div>' +
        (gifterTop ? ('<div class="dg-aw-who">' + avatarHTML(gifterTop.avatar, gifterTop.nick, 'av-36', !!gifterTop.anonymous,gifterTop.cosmetics) + gifterNameHTML + '</div><div class="dg-aw-val">' + (revHidden ? (fmtInt(gifterTop.count || 0) + ' 次') : ('¥' + money(gifterTop.amount))) + '</div><div class="dg-aw-sub">' + (gifterTop.count ? ('全站共送礼 ' + fmtInt(gifterTop.count) + ' 次') : '历史汇总归档记录') + '</div>') : '<div class="dg-aw-sub">当日暂无打赏</div>') + '</div>';

      var chatterClickable = chatterTop && chatterTop.uid && chatterTop.clickable !== false;
      var chatterNameHTML = chatterTop
        ? (chatterClickable
            ? ('<button type="button" class="link-btn dg-aw-name" data-action="view-user" data-uid="' + esc(chatterTop.uid) + '" data-nick="' + esc(chatterTop.nick) + '" data-avatar="' + esc(safeAvatar(chatterTop.avatar)) + '">' + '<span class="'+cosmeticClass(chatterTop.cosmetics,'nickname')+'">'+esc(chatterTop.nick)+'</span>' + verifiedDotHTML(chatterTop.verified) + '</button>')
            : ('<span class="dg-aw-name">' + esc(chatterTop.nick || '神秘水友') + verifiedDotHTML(chatterTop.verified) + '</span>'))
        : '';
      var aw4 = '<div class="dg-aw"><div class="dg-aw-top"><span class="dg-aw-idx">04 · 全站话痨王</span><span class="dg-aw-badge">TOP CHATTER</span></div>' +
        (chatterTop ? ('<div class="dg-aw-who">' + avatarHTML(chatterTop.avatar, chatterTop.nick, 'av-36', !!chatterTop.anonymous,chatterTop.cosmetics) + chatterNameHTML + '</div><div class="dg-aw-val">' + fmtInt(chatterTop.chats) + ' 条</div><div class="dg-aw-sub">主战场：' + esc(chatterTop.top_room_nick || '全宇宙') + '</div>') : '<div class="dg-aw-sub">' + (d.source === 'rollup' ? '归档摘要不含明细话痨榜' : '暂无弹幕记录') + '</div>') + '</div>';

      var aw5 = '<div class="dg-aw"><div class="dg-aw-top"><span class="dg-aw-idx">' + (revHidden ? '05 · 高光礼物' : '05 · 最大单笔豪礼') + '</span><span class="dg-aw-badge">BIGGEST DROP</span></div>' +
        (giftTop ? ((revHidden ? '' : ('<div class="dg-aw-val">¥' + money(giftTop.amount) + '</div>')) + '<div class="dg-aw-name" style="font-size:' + (revHidden ? '17px;font-weight:700;margin:4px 0' : '13.5px') + '">' + esc(giftTop.item_name) + ' ×' + fmtInt(giftTop.count) + '</div><div class="dg-aw-sub">' + esc(giftTop.nick || '神秘水友') + ' 投喂给 ' + esc(giftTop.room_nick) + '（' + esc(fmtClock(giftTop.ts)) + '）</div>') : '<div class="dg-aw-sub">' + (d.source === 'rollup' ? '归档摘要不含单笔明细' : '当日暂无付费礼物') + '</div>') + '</div>';

      var aw6 = '<div class="dg-aw"><div class="dg-aw-top"><span class="dg-aw-idx">06 · 全宇宙热词</span><span class="dg-aw-badge">HOT KEYWORDS</span></div>' +
        (kws.length ? ('<div class="hl-kws" style="margin-top:4px">' + kws.map(function (k) { return '<span class="hl-kw">#' + esc(cleanKw(k.text)) + (k.count ? ('<i>×' + fmtInt(k.count) + '</i>') : '') + '</span>'; }).join('') + '</div><div class="dg-aw-sub" style="margin-top:auto">自动提炼自全站 10 房弹幕高频词</div>') : '<div class="dg-aw-sub">暂无高频热词</div>') + '</div>';

      var hlSec = '';
      if (hls.length) {
        hlSec = '<div class="dg-subsec"><div class="dg-subsec-h"><span class="dg-subsec-t">当日高光名场面 Top ' + hls.length + '</span><a class="hl-link" href="#/highlights">去高光雷达看全部<svg class="ni-ico ni-ico-r" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8h9"/><path d="M8.5 4l4 4-4 4"/></svg></a></div>' +
          '<div class="dg-hl-list">' + hls.map(function (ev) {
            var canReplay = !!(ev.replay_token && ev.replay_available !== false);
            var replayAct = canReplay
              ? '<button type="button" class="btn btn-sm btn-ghost" style="margin-top:auto" data-action="open-replay" data-room="' + esc(ev.room_id) + '" data-ts="' + esc(String(ev.ts)) + '" data-token="' + esc(ev.replay_token) + '">回放弹幕</button>'
              : '<span class="dg-hl-archived">弹幕已归档</span>';
            return '<div class="dg-hl-item">' +
              '<div class="hl-name-row" style="justify-content:space-between"><b>' + esc(ev.nick) + '</b><span class="hl-mult" style="height:21px;font-size:11px">' + num(ev.multiplier).toFixed(1) + '×</span></div>' +
              '<div class="mono" style="font-size:11px;color:var(--muted)">' + esc(fmtClock(ev.ts)) + ' · 峰值 ' + fmtInt(ev.count) + ' 条/分</div>' +
              (ev.keywords && ev.keywords.length ? '<div class="hl-kws">' + ev.keywords.slice(0, 2).map(function (k) { return '<span class="hl-kw">#' + esc(cleanKw(k.text)) + '</span>'; }).join('') + '</div>' : '') +
              replayAct +
            '</div>';
          }).join('') + '</div></div>';
      }

      var clipSec = '';
      if (clips.length) {
        clipSec = '<div class="dg-subsec"><div class="dg-subsec-h"><span class="dg-subsec-t">当日精选切片 Top ' + clips.length + '</span><a class="hl-link" href="/#cinema">前往宇宙放映厅 ↗</a></div>' +
          '<div class="dg-clip-list">' + clips.map(function (c) {
            var href = String(c.url || '').trim();
            var starLabel = c.star_name || c.star_slug || '牛牛宇宙';
            var metaParts = [];
            if (num(c.play_count) > 0) metaParts.push(fmtInt(c.play_count) + ' 播放');
            if (c.author_nick) metaParts.push(c.author_nick);
            return '<a class="dg-clip-item" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' +
              '<div class="dg-clip-top">' +
                '<span class="dg-clip-star">' + esc(starLabel) + '</span>' +
                (c.duration ? '<span class="dg-clip-dur">' + esc(c.duration) + '</span>' : '') +
              '</div>' +
              '<div class="dg-clip-title">' + esc(c.title || '当日精选切片') + '</div>' +
              '<div class="dg-clip-meta"><span>' + esc(metaParts.join(' · ') || '精选推荐') + '</span><span class="dg-clip-cta">观看 ↗</span></div>' +
            '</a>';
          }).join('') + '</div></div>';
      }

      var boardSec = '<div class="dg-subsec"><div class="dg-subsec-h"><span class="dg-subsec-t">10 位主播当日成绩单</span><span class="mono" style="font-size:11px;color:var(--muted)">' + (revHidden ? '按弹幕热度降序' : '按流水降序') + '</span></div>' +
        '<div class="dg-board">' + rks.map(function (r, idx) {
          var rightTxt = revHidden
            ? (fmtInt(r.chats) + '条 · ' + num(r.share_pct).toFixed(1) + '%')
            : ('¥' + money(r.revenue) + ' · ' + fmtInt(r.chats) + '条');
          var rLk = typeof resolveRoomLinks === 'function'
            ? resolveRoomLinks(r)
            : { starUrl: (r && typeof r.star_url === 'string' && r.star_url.indexOf('/star/') === 0) ? r.star_url : '' };
          var starChip = rLk.starUrl ? ('<a class="dg-star-chip" href="' + esc(rLk.starUrl) + '">星球 ↗</a>') : '';
          return '<div class="dg-b-row"><span class="dg-b-l"><span class="mono" style="color:var(--muted);width:18px">' + pad2(idx + 1) + '</span><a class="mtx-nick" style="max-width:160px" href="#/room/' + encodeURIComponent(r.room_id) + '">' + esc(r.nick) + '</a>' + starChip + '</span>' +
            '<span class="dg-b-r">' + rightTxt + '</span></div>';
        }).join('') + '</div></div>';

      var firstKpiHTML = revHidden
        ? ('<div class="dg-kpi"><span class="dg-kpi-k">全站送礼次数</span><span class="dg-kpi-v is-rev">' + fmtInt(T.gift_count) + '</span><span class="dg-kpi-s">送礼 ' + fmtInt(T.gift_users) + ' 人</span></div>')
        : ('<div class="dg-kpi"><span class="dg-kpi-k">全宇宙总流水</span><span class="dg-kpi-v is-rev">¥' + money(T.revenue) + '</span><span class="dg-kpi-s">共 ' + fmtInt(T.gift_count) + ' 次送礼</span></div>');
      var editionBadge = d.is_today
        ? '<span class="dg-edition-badge">实时滚动版</span>'
        : (d.source === 'snapshot'
            ? '<span class="dg-edition-badge is-snap">永久记忆快照</span>'
            : '<span class="dg-edition-badge">' + (d.source === 'rollup' ? '长期归档版' : '完整日结版') + '</span>');
      body = '<article class="dg-paper" aria-label="牛牛每日晚报">' +
        '<header class="dg-mast">' +
          '<div><div class="dg-mast-k">NIUNIU UNIVERSE DAILY · 10 STREAMERS</div><div class="dg-mast-t">牛牛每日晚报</div></div>' +
          '<div class="dg-mast-r"><span><b>' + esc(d.date) + '</b> · ' + esc(weekdayZh(d.date)) + '</span>' + editionBadge + '</div>' +
        '</header>' +
        '<div class="dg-kpis">' +
          firstKpiHTML +
          '<div class="dg-kpi"><span class="dg-kpi-k">全站总弹幕</span><span class="dg-kpi-v">' + fmtInt(T.chats) + '</span><span class="dg-kpi-s">10 房实时实采</span></div>' +
          '<div class="dg-kpi"><span class="dg-kpi-k">活跃水友</span><span class="dg-kpi-v">' + fmtInt(T.active_users) + '</span><span class="dg-kpi-s">送礼 ' + fmtInt(T.gift_users) + ' 人</span></div>' +
          '<div class="dg-kpi"><span class="dg-kpi-k">开播总时长</span><span class="dg-kpi-v">' + esc((num(T.live_seconds) / 3600).toFixed(1)) + 'h</span><span class="dg-kpi-s">' + fmtInt(T.live_rooms_count) + ' / 10 位开播</span></div>' +
        '</div>' +
        bvsHTML +
        '<div class="dg-awards">' + aw1 + aw2 + aw3 + aw4 + aw5 + aw6 + '</div>' +
        hlSec + clipSec + boardSec +
        '<footer class="dg-foot"><span>NNCM.TOP · 牛牛宇宙实时数据站</span><span class="dg-foot-links"><a href="/#cinema">宇宙放映厅 ↗</a><a href="/live-wall">同屏直播 ↗</a><span>生成于 ' + esc(fmtDTShort(d.generated_at || Date.now())) + '</span></span></footer>' +
      '</article>';
    }

    content.innerHTML = bar + body;
  }

  function canvasRoundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function truncText(ctx, text, maxW) {
    var s = String(text || '');
    if (ctx.measureText(s).width <= maxW) return s;
    var chars = Array.from(s);
    while (chars.length > 1 && ctx.measureText(chars.join('') + '…').width > maxW) chars.pop();
    return chars.join('') + '…';
  }
  function exportDigestPng() {
    var D = state.digest;
    var d = D.data;
    if (!d || !d.has_data || D.exporting) return;
    D.exporting = true; D.exportMsg = '';
    renderDigestContent();
    try {
      var W = 750;
      var hls = Array.isArray(d.highlights) ? d.highlights.slice(0, 3) : [];
      var clips = Array.isArray(d.clips) ? d.clips.filter(function (c) {
        return c && typeof c.url === 'string' && /^https?:\/\//i.test(c.url.trim());
      }).slice(0, 3) : [];
      // 预留页脚，按实际高光、精选切片与成绩单行数动态收紧画布。
      var boardRows = Math.ceil(Math.min(6, (d.ranking || []).length) / 2);
      var H = 856
        + (hls.length ? 34 + hls.length * 46 : 0)
        + (clips.length ? 36 + clips.length * 48 : 0)
        + boardRows * 28;
      var dpr = 2;
      var canvas = document.createElement('canvas');
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      var ctx = canvas.getContext('2d');
      ctx.scale(dpr, dpr);

      var sans = getComputedStyle(document.body).fontFamily;
      var mono = sans;

      // Canvas background
      ctx.fillStyle = '#F5F5F7';
      ctx.fillRect(0, 0, W, H);

      // Newspaper sheet
      var pad = 28;
      canvasRoundRect(ctx, pad, pad, W - pad * 2, H - pad * 2, 16);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = '#E4E4E7';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      var x0 = pad + 30;
      var x1 = W - pad - 30;
      var cw = x1 - x0;
      var y = pad + 32;

      // 品牌色刊头与浅分隔线，与网页版共用层级
      ctx.fillStyle = '#ED6816';
      ctx.fillRect(x0, y, 52, 4);
      y += 22;

      ctx.font = '700 12px ' + mono;
      ctx.fillStyle = '#E05206';
      ctx.fillText('NIUNIU UNIVERSE MEMORY  ·  DAILY EDITION', x0, y);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#52525B';
      ctx.font = '600 13px ' + mono;
      ctx.fillText(d.date + '  ' + weekdayZh(d.date), x1, y);
      ctx.textAlign = 'left';

      y += 40;
      ctx.font = '650 32px ' + sans;
      ctx.fillStyle = '#1D1D1F';
      ctx.fillText('牛牛每日宇宙记忆 · 晚报', x0, y);

      ctx.textAlign = 'right';
      ctx.font = '500 12.5px ' + sans;
      ctx.fillStyle = d.source === 'snapshot' ? '#E05206' : '#71717A';
      var posterEdition = d.is_today
        ? '实时滚动版 · nncm.top'
        : (d.source === 'snapshot' ? '永久记忆快照 · nncm.top' : '历史归档版 · nncm.top');
      ctx.fillText(posterEdition, x1, y - 4);
      ctx.textAlign = 'left';

      y += 18;
      ctx.fillStyle = '#E5E5EA';
      ctx.fillRect(x0, y, cw, 1);
      y += 24;

      // 4 KPIs
      var revHidden = !!d.revenue_hidden;
      var T = d.totals || {};
      var kpis = [
        revHidden
          ? { k: '全站送礼次数', v: fmtInt(T.gift_count), s: '送礼 ' + fmtInt(T.gift_users) + ' 人', hot: true }
          : { k: '全宇宙总流水', v: '¥' + money(T.revenue), s: fmtInt(T.gift_count) + ' 次送礼', hot: true },
        { k: '全站总弹幕', v: fmtInt(T.chats), s: '10 房实时实采' },
        { k: '活跃水友', v: fmtInt(T.active_users), s: '送礼 ' + fmtInt(T.gift_users) + ' 人' },
        { k: '开播总时长', v: (num(T.live_seconds) / 3600).toFixed(1) + 'h', s: fmtInt(T.live_rooms_count) + '/10 位开播' }
      ];
      var kw = cw / 4;
      kpis.forEach(function (item, idx) {
        var kx = x0 + idx * kw;
        ctx.font = '500 12px ' + sans;
        ctx.fillStyle = '#71717A';
        ctx.fillText(item.k, kx, y);
        ctx.font = '700 23px ' + mono;
        ctx.fillStyle = item.hot ? '#E05206' : '#09090B';
        ctx.fillText(item.v, kx, y + 30, kw - 10);
        ctx.font = '400 11.5px ' + sans;
        ctx.fillStyle = '#71717A';
        ctx.fillText(item.s, kx, y + 50, kw - 8);
      });
      y += 68;
      ctx.fillStyle = '#E4E4E7';
      ctx.fillRect(x0, y, cw, 1);
      y += 22;

      // Boss vs Staff bar
      var B = d.boss_vs_staff || {};
      var pBehind = num(B.behind && B.behind.share_pct);
      var pBoss = num(B.boss && B.boss.share_pct);
      var pStaff = num(B.staff && B.staff.share_pct);
      ctx.font = '700 14px ' + sans;
      ctx.fillStyle = '#1D1D1F';
      ctx.fillText('今天谁在养公司？ BOSS VS STAFF', x0, y);
      ctx.textAlign = 'right';
      ctx.font = '600 13px ' + sans;
      ctx.fillStyle = '#E05206';
      ctx.fillText(truncText(ctx, B.headline || '', 320), x1, y);
      ctx.textAlign = 'left';
      y += 14;
      canvasRoundRect(ctx, x0, y, cw, 14, 7);
      ctx.fillStyle = '#F4F4F5';
      ctx.fill();
      var bx = x0;
      var segs = [
        { p: pBehind, col: '#4577B8' },
        { p: pBoss, col: '#FF6A1A' },
        { p: pStaff, col: '#28A389' }
      ];
      segs.forEach(function (sg) {
        if (sg.p <= 0) return;
        var sw = (sg.p / 100) * cw;
        if (bx + sw > x1) sw = x1 - bx;
        ctx.fillStyle = sg.col;
        ctx.fillRect(bx, y, sw, 14);
        bx += sw;
      });
      y += 32;
      ctx.font = '500 12px ' + mono;
      ctx.fillStyle = '#3F3F46';
      if (revHidden) {
        ctx.fillText('● DANK1NG ' + fmtInt(B.behind && B.behind.chats) + '条 (' + pBehind.toFixed(1) + '%)', x0, y, 198);
        ctx.fillText('● 苏弟 ' + fmtInt(B.boss && B.boss.chats) + '条 (' + pBoss.toFixed(1) + '%)', x0 + 225, y, 198);
        ctx.fillText('● 牛牛传媒 ' + fmtInt(B.staff && B.staff.chats) + '条 (' + pStaff.toFixed(1) + '%)', x0 + 430, y, 198);
      } else {
        ctx.fillText('● DANK1NG ¥' + money(B.behind && B.behind.revenue) + ' (' + pBehind.toFixed(1) + '%)', x0, y, 198);
        ctx.fillText('● 苏弟 ¥' + money(B.boss && B.boss.revenue) + ' (' + pBoss.toFixed(1) + '%)', x0 + 225, y, 198);
        ctx.fillText('● 牛牛传媒 ¥' + money(B.staff && B.staff.revenue) + ' (' + pStaff.toFixed(1) + '%)', x0 + 430, y, 198);
      }
      y += 22;

      // 6 Awards (2 cols x 3 rows)
      var AW = d.awards || {};
      var cards = [
        {
          idx: revHidden ? '01 · 今日热度王' : '01 · 今日销冠',
          name: AW.top_revenue ? AW.top_revenue.nick : '—',
          val: AW.top_revenue ? (revHidden ? (fmtInt(AW.top_revenue.chats) + ' 条') : ('¥' + money(AW.top_revenue.revenue))) : '—',
          sub: AW.top_revenue ? ((AW.top_revenue.role || '') + (revHidden ? (' · 热度 ' + num(AW.top_revenue.share_pct).toFixed(1) + '%') : (' · 弹幕 ' + fmtInt(AW.top_revenue.chats)))) : '暂无数据',
          hot: true
        },
        {
          idx: '02 · 头号卷王',
          name: AW.longest_live ? AW.longest_live.nick : '—',
          val: AW.longest_live ? fmtDur(AW.longest_live.live_seconds) : '—',
          sub: AW.longest_live ? ((AW.longest_live.role || '') + (revHidden ? (' · 弹幕 ' + fmtInt(AW.longest_live.chats) + ' 条') : (' · 流水 ¥' + money(AW.longest_live.revenue)))) : '暂未开播'
        },
        {
          idx: revHidden ? '03 · 今日送礼王' : '03 · 榜一大哥',
          name: AW.top_gifter ? (AW.top_gifter.nick || '神秘水友') : '—',
          val: AW.top_gifter ? (revHidden ? (fmtInt(AW.top_gifter.count || 0) + ' 次') : ('¥' + money(AW.top_gifter.amount))) : '—',
          sub: AW.top_gifter && AW.top_gifter.count ? ('全站送礼 ' + fmtInt(AW.top_gifter.count) + ' 次') : '当日全宇宙第一送礼',
          hot: true
        },
        {
          idx: '04 · 全站话痨王',
          name: AW.top_chatter ? (AW.top_chatter.nick || '神秘水友') : '—',
          val: AW.top_chatter ? (fmtInt(AW.top_chatter.chats) + ' 条') : '—',
          sub: AW.top_chatter ? ('主战场：' + (AW.top_chatter.top_room_nick || '全宇宙')) : '暂无统计'
        },
        {
          idx: revHidden ? '05 · 高光礼物' : '05 · 最大单笔豪礼',
          name: AW.top_single_gift ? (AW.top_single_gift.item_name + ' ×' + fmtInt(AW.top_single_gift.count)) : '—',
          val: AW.top_single_gift ? (revHidden ? ('×' + fmtInt(AW.top_single_gift.count)) : ('¥' + money(AW.top_single_gift.amount))) : '—',
          sub: AW.top_single_gift ? ((AW.top_single_gift.nick || '神秘水友') + ' 赠予 ' + AW.top_single_gift.room_nick) : '暂无记录'
        },
        {
          idx: '06 · 全宇宙热词',
          name: (AW.hot_keywords && AW.hot_keywords.length) ? AW.hot_keywords.slice(0, 3).map(function (k) { return '#' + k.text; }).join(' ') : '—',
          val: (AW.hot_keywords && AW.hot_keywords.length) ? ('Top ' + AW.hot_keywords.length) : '—',
          sub: (AW.hot_keywords && AW.hot_keywords.length > 3) ? AW.hot_keywords.slice(3).map(function (k) { return '#' + k.text; }).join(' ') : '提炼自 10 房弹幕高频词'
        }
      ];
      var gap = 14;
      var cardW = (cw - gap) / 2;
      var cardH = 122;
      cards.forEach(function (c, i) {
        var col = i % 2;
        var row = Math.floor(i / 2);
        var cx = x0 + col * (cardW + gap);
        var cy = y + row * (cardH + gap);
        canvasRoundRect(ctx, cx, cy, cardW, cardH, 16);
        ctx.fillStyle = c.hot ? '#FFF5ED' : '#F5F5F7';
        ctx.fill();

        ctx.font = '700 12px ' + mono;
        ctx.fillStyle = c.hot ? '#E05206' : '#71717A';
        ctx.fillText(c.idx, cx + 16, cy + 26);

        ctx.font = '700 17px ' + sans;
        ctx.fillStyle = '#1D1D1F';
        ctx.fillText(truncText(ctx, c.name, cardW - 32), cx + 16, cy + 56);

        ctx.font = '700 22px ' + mono;
        ctx.fillStyle = c.hot ? '#E05206' : '#09090B';
        ctx.fillText(truncText(ctx, c.val, cardW - 32), cx + 16, cy + 86);

        ctx.font = '400 11.5px ' + sans;
        ctx.fillStyle = '#71717A';
        ctx.fillText(truncText(ctx, c.sub, cardW - 32), cx + 16, cy + 108);
      });
      y += 3 * (cardH + gap) + 12;

      // Top 3 highlights if any
      if (hls.length) {
        ctx.font = '700 14px ' + sans;
        ctx.fillStyle = '#1D1D1F';
        ctx.fillText('当日高光名场面 Top ' + hls.length, x0, y);
        y += 14;
        hls.forEach(function (ev) {
          canvasRoundRect(ctx, x0, y, cw, 38, 8);
          ctx.fillStyle = '#FAFAFB';
          ctx.fill();
          ctx.strokeStyle = '#E4E4E7';
          ctx.stroke();
          ctx.font = '700 13px ' + sans;
          ctx.fillStyle = '#1D1D1F';
          ctx.fillText(truncText(ctx, ev.nick + '  ' + fmtClock(ev.ts), 220), x0 + 12, y + 24);
          var kwTxt = (ev.keywords || []).slice(0, 2).map(function (k) { return '#' + k.text; }).join(' ');
          ctx.font = '500 12px ' + sans;
          ctx.fillStyle = '#52525B';
          ctx.fillText(truncText(ctx, kwTxt, 235), x0 + 235, y + 24);
          ctx.textAlign = 'right';
          ctx.font = '700 13px ' + mono;
          ctx.fillStyle = '#E05206';
          ctx.fillText(num(ev.multiplier).toFixed(1) + '× (' + fmtInt(ev.count) + '条/分)', x1 - 12, y + 24, 145);
          ctx.textAlign = 'left';
          y += 46;
        });
        y += 8;
      }

      // Top 3 featured clips if any
      if (clips.length) {
        y += 8;
        ctx.font = '700 14px ' + sans;
        ctx.fillStyle = '#1D1D1F';
        ctx.fillText('当日精选切片 Top ' + clips.length, x0, y);
        y += 14;
        clips.forEach(function (c) {
          canvasRoundRect(ctx, x0, y, cw, 40, 8);
          ctx.fillStyle = '#FFF9F5';
          ctx.fill();
          ctx.strokeStyle = '#F7DFCE';
          ctx.stroke();

          var starTxt = '[' + (c.star_name || c.star_slug || '牛牛宇宙') + ']';
          ctx.font = '700 12px ' + sans;
          ctx.fillStyle = '#E05206';
          ctx.fillText(truncText(ctx, starTxt, 110), x0 + 12, y + 25);

          ctx.font = '600 12.5px ' + sans;
          ctx.fillStyle = '#1D1D1F';
          ctx.fillText(truncText(ctx, c.title || '当日精选切片', 355), x0 + 124, y + 25);

          var rightMeta = [];
          if (c.duration) rightMeta.push(c.duration);
          if (num(c.play_count) > 0) rightMeta.push(fmtInt(c.play_count) + '播放');
          ctx.textAlign = 'right';
          ctx.font = '600 11.5px ' + mono;
          ctx.fillStyle = '#71717A';
          ctx.fillText(truncText(ctx, rightMeta.join(' · ') || '精选', 135), x1 - 12, y + 25);
          ctx.textAlign = 'left';
          y += 48;
        });
        y += 8;
      }

      // Compact Top 6 Scoreboard
      var rks = (d.ranking || []).slice(0, 6);
      ctx.font = '700 14px ' + sans;
      ctx.fillStyle = '#1D1D1F';
      y += 8;
      ctx.fillText((revHidden ? '当日弹幕热度 Top ' : '当日流水 Top ') + rks.length, x0, y);
      y += 26;
      rks.forEach(function (r, idx) {
        var col = idx % 2;
        var row = Math.floor(idx / 2);
        var rx = x0 + col * (cardW + gap);
        var ry = y + row * 28;
        ctx.font = '600 12px ' + mono;
        ctx.fillStyle = idx === 0 ? '#E05206' : '#71717A';
        ctx.fillText(pad2(idx + 1), rx, ry);
        ctx.font = '600 12.5px ' + sans;
        ctx.fillStyle = '#1D1D1F';
        ctx.fillText(truncText(ctx, r.nick, 140), rx + 24, ry);
        ctx.textAlign = 'right';
        ctx.font = '600 12px ' + mono;
        ctx.fillStyle = '#3F3F46';
        ctx.fillText(revHidden ? (fmtInt(r.chats) + '条 (' + num(r.share_pct).toFixed(1) + '%)') : ('¥' + money(r.revenue)), rx + cardW, ry, cardW - 172);
        ctx.textAlign = 'left';
      });

      // Footer
      var fy = H - pad - 44;
      ctx.fillStyle = '#E5E5EA';
      ctx.fillRect(x0, fy, cw, 1);
      ctx.font = '600 11.5px ' + mono;
      ctx.fillStyle = '#52525B';
      ctx.fillText('NNCM.TOP  ·  牛牛每日宇宙记忆晚报', x0, fy + 22);
      ctx.textAlign = 'right';
      ctx.fillText('GENERATED ' + fmtDTShort(Date.now()), x1, fy + 22);
      ctx.textAlign = 'left';

      var fname = 'nncm-digest-' + d.date + '.png';
      var triggerDownload = function (href, revoke) {
        var a = document.createElement('a');
        a.href = href;
        a.download = fname;
        document.body.appendChild(a);
        a.click();
        a.remove();
        if (revoke) setTimeout(function () { try { URL.revokeObjectURL(href); } catch (e) {} }, 2000);
        D.exporting = false;
        D.exportMsg = '已导出 ' + fname;
        renderDigestContent();
      };
      if (canvas.toBlob) {
        canvas.toBlob(function (blob) {
          if (blob) triggerDownload(URL.createObjectURL(blob), true);
          else triggerDownload(canvas.toDataURL('image/png'), false);
        }, 'image/png');
      } else {
        triggerDownload(canvas.toDataURL('image/png'), false);
      }
    } catch (err) {
      D.exporting = false;
      D.exportMsg = '导出失败：' + (err && err.message ? err.message : 'Canvas 异常');
      renderDigestContent();
    }
  }

  /* ============================================================
     Consumer Spending (#/gifters & #/gifter/<uid>)
     ============================================================ */
  function fmtPnlHTML(val) {
    var v = num(val);
    if (v > 0.004) return '<span class="pnl-pos">+¥' + money(v) + '</span>';
    if (v < -0.004) return '<span class="pnl-neg">-¥' + money(Math.abs(v)) + '</span>';
    return '<span class="pnl-zero">¥0.00</span>';
  }
  function giftersSearchHeroHTML() {
    var C = state.consumers;
    return '<section class="cs-hero-search" aria-label="查询个人欧非战绩">' +
      '<div class="cs-hero-head">' +
        '<div class="cs-hero-title"><i class="rail-sq" aria-hidden="true"></i><span>查一查自己或大哥的欧非战绩</span></div>' +
        '<span class="cs-hero-hint mono">支持虎牙昵称模糊搜或精确 UID · 实时核算投入 / 开出 / 爆率</span>' +
      '</div>' +
      '<div class="cs-hero-bar">' +
        '<span class="cs-hero-ic" aria-hidden="true">' + IC.search + '</span>' +
        '<input id="csSearchQ" class="cs-hero-inp" type="search" autocomplete="off" spellcheck="false" placeholder="输入你的虎牙昵称或 UID，马上查投入了多少、开出了多少…" aria-label="搜索虎牙昵称或 UID" value="' + esc(C.q) + '">' +
        '<button type="button" class="cs-hero-clear" data-action="cs-clear-q" aria-label="清除搜索"' + (C.q ? '' : ' hidden') + '>' + IC.x + '</button>' +
        '<button type="button" class="cs-hero-btn" data-action="cs-submit-q">查欧非</button>' +
      '</div>' +
    '</section>';
  }
  function pnlDirBadgeHTML(dir, roiPct) {
    if (dir === 'profit') return '<span class="roi-badge is-pos">欧皇盈利</span>';
    if (dir === 'loss') return '<span class="roi-badge is-neg">亏麻</span>';
    if (dir === 'even') return '<span class="roi-badge is-even">' + (roiPct != null ? '持平' : '直刷') + '</span>';
    return '<span class="roi-badge is-even">直刷</span>';
  }
  function giftersRailHTML() {
    var C = state.consumers;
    var revHidden = !canSeeRevenue(C.data);
    var grpChoices = revHidden
      ? [['all', '全部'], ['niuniu', '牛牛传媒']]
      : [['all', '全部'], ['niuniu', '牛牛传媒'], ['bosses', '老板层']];
    var sortOpts = revHidden
      ? ('<option value="roi_desc"' + (C.sort === 'roi_desc' ? ' selected' : '') + '>回报率最高</option>' +
         '<option value="roi_asc"' + (C.sort === 'roi_asc' ? ' selected' : '') + '>回报率最低</option>' +
         '<option value="count"' + (C.sort === 'count' ? ' selected' : '') + '>参与次数最多</option>')
      : ('<option value="spend"' + (C.sort === 'spend' ? ' selected' : '') + '>按总投入</option>' +
         '<option value="output"' + (C.sort === 'output' ? ' selected' : '') + '>按总开出</option>' +
         '<option value="profit"' + (C.sort === 'profit' ? ' selected' : '') + '>欧皇榜（正差额最高）</option>' +
         '<option value="loss"' + (C.sort === 'loss' ? ' selected' : '') + '>非酋榜（负差额最多）</option>');
    return '<section class="rail" aria-label="牛牛欧非榜筛选"><div class="rail-in">' +
      '<div class="rail-lead"><span class="rail-lead-en mono"><i class="rail-sq" aria-hidden="true"></i>LUCK</span><span class="rail-lead-zh">筛选</span></div>' +
      '<div class="fsec fsec-time">' +
        '<div class="fsec-head"><span class="fsec-k">统计范围</span><span class="fsec-en mono">RANGE</span></div>' +
        '<div class="seg" role="group" aria-label="统计时间范围">' + timeSegInnerHTML() + '</div>' +
        rangePopHTML() +
      '</div>' +
      '<div class="fsec fsec-grp fsec-span">' +
        '<div class="fsec-head"><span class="fsec-k">阵营</span><span class="fsec-en mono">ROSTER</span></div>' +
        '<div class="seg" role="group" aria-label="阵营">' +
          grpChoices.map(function (g) {
            var on = C.group === g[0];
            return '<button type="button" class="seg-btn' + (on ? ' is-on' : '') + '" data-action="cs-group" data-val="' + g[0] + '" aria-pressed="' + on + '">' + g[1] + '</button>';
          }).join('') +
        '</div>' +
      '</div>' +
      '<div class="fsec fsec-hl-room">' +
        '<div class="fsec-head"><span class="fsec-k">排序</span><span class="fsec-en mono">SORT</span></div>' +
        '<select id="csSortSelect" class="hl-select" aria-label="排序方式">' + sortOpts + '</select>' +
      '</div>' +
    '</div></section>';
  }
  function loadConsumers(force) {
    var C = state.consumers;
    if (!canSeeRevenue(C.data) && (C.group === 'boss_behind' || C.group === 'boss_niuniu' || C.group === 'bosses')) {
      C.group = 'all';
    }
    var key = currentRangeQuery() + '|g=' + C.group + '|s=' + C.sort + '|p=' + C.page + '|q=' + C.q.trim();
    if (!force && C.key === key && (C.data || C.loading)) { renderConsumersContent(); return; }
    var seq = ++C.seq;
    C.key = key; C.loading = true; C.error = '';
    setProgress(true);
    renderConsumersContent();
    var url = 'api/consumers?' + currentRangeQuery() +
      '&group=' + encodeURIComponent(C.group) +
      '&sort=' + encodeURIComponent(C.sort) +
      '&page=' + encodeURIComponent(C.page) + '&page_size=50' +
      (C.q.trim() ? '&q=' + encodeURIComponent(C.q.trim()) : '');
    fetch(url, { cache: 'no-store', headers: { Accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (data) {
        if (seq !== C.seq) return;
        C.loading = false; C.error = ''; C.data = data;
        if (data && (data.effective_sort || data.sort)) {
          C.sort = data.effective_sort || data.sort;
        }
        state.lastUpdated = Date.now();
        setProgress(false); updateClock();
        if (state.route.name === 'gifters') {
          var rh = document.getElementById('railHost');
          if (rh) rh.innerHTML = giftersRailHTML();
          renderConsumersContent();
        }
      })
      .catch(function (err) {
        if (seq !== C.seq) return;
        C.loading = false; C.error = (err && err.message) ? err.message : '网络错误';
        setProgress(false);
        if (state.route.name === 'gifters') renderConsumersContent();
      });
  }
  function renderConsumersContent() {
    var content = document.getElementById('content');
    if (!content || state.route.name !== 'gifters') return;
    var C = state.consumers;
    if (C.loading && !C.data) {
      content.innerHTML = '<div class="card" style="padding:36px 16px;margin-top:14px"><div class="pal-note" style="justify-content:center"><i class="spin" aria-hidden="true"></i>正在核算牛牛欧非榜、盲盒爆率与总投入…</div></div>';
      return;
    }
    if (C.error) {
      content.innerHTML = '<div class="card err-state" style="margin-top:14px"><span class="empty-ic">' + IC.alert + '</span><div class="err-t">牛牛欧非榜加载失败</div><div class="err-s">' + esc(C.error) + '</div><div class="err-actions"><button type="button" class="btn btn-ink btn-sm" data-action="reload-cs">重试</button></div></div>';
      return;
    }
    var d = C.data || {};
    var revHidden = !!d.revenue_hidden;
    var S = d.summary || {};
    var P = d.pagination || { page: 1, total_pages: 1, total: 0 };
    var items = Array.isArray(d.items) ? d.items : [];
    var acts = Array.isArray(d.catalog_activities) ? d.catalog_activities : [];

    var tipSpend = '实付直刷礼物金额 + 盲盒活动门票（灵蛋/守护磁铁/情书/小紫本/浪漫邀约/星星碎片等）投入';
    var tipOut = '直刷礼物金额 + 盲盒门票即时开出的奖品总价值（主播真实入账）';
    var tipPnl = '总开出 − 总投入（直刷礼物差额为 ¥0.00，正数为欧皇盈利、负数为非酋亏损）';

    function renderLuckItem(obj, prefix, cls) {
      if (!obj) return '<span class="cs-kpi-s" style="font-weight:600;margin-top:2px">暂无' + prefix + '记录</span>';
      var valTxt = revHidden
        ? (obj.roi_pct != null ? ('回报率 ' + num(obj.roi_pct).toFixed(1) + '%') : (obj.pnl_direction === 'profit' ? '欧皇盈利' : '非酋亏损'))
        : ((cls === 'is-pos' ? '+¥' : '-¥') + money(Math.abs(obj.pnl)));
      var txt = prefix + '：' + esc(obj.nick || '神秘水友') + ' (' + valTxt + ')';
      var canLink = Boolean(obj.clickable && obj.uid) || Boolean(obj.is_self);
      var href = obj.is_self ? '#/me' : (canLink ? ('#/gifter/' + encodeURIComponent(obj.uid)) : '');
      if (canLink && href) {
        return '<a class="cs-luck-link ' + cls + '" href="' + href + '" title="点击查看账本">' + txt + '<svg class="ni-ico ni-ico-r" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8h9"/><path d="M8.5 4l4 4-4 4"/></svg></a>';
      }
      return '<span class="cs-luck-link ' + cls + ' is-static">' + txt + '</span>';
    }
    var luckHTML = renderLuckItem(S.luckiest, '欧皇', 'is-pos');
    var unluckHTML = renderLuckItem(S.unluckiest, '非酋', 'is-neg');

    var summaryHTML = revHidden
      ? ('<div class="cs-summary">' +
          '<div class="card cs-kpi"><span class="cs-kpi-k">参与人数</span><span class="cs-kpi-v">' + fmtInt(S.spender_count) + '</span><span class="cs-kpi-s">当前区间有互动送礼的水友总数</span></div>' +
          '<div class="card cs-kpi"><span class="cs-kpi-k">整体盲盒回报率</span><span class="cs-kpi-v" style="color:var(--accent-text)">' + (S.overall_roi_pct != null ? (num(S.overall_roi_pct).toFixed(1) + '%') : '—') + '</span><span class="cs-kpi-s">全站盲盒开出 / 门票投入综合比例</span></div>' +
          '<div class="card cs-kpi"><span class="cs-kpi-k">隐私与金额说明</span><span class="cs-kpi-s" style="color:var(--text-2);line-height:1.5;margin-top:4px;white-space:normal;overflow:visible">默认隐藏他人具体金额，绑定虎牙后可在 <a class="dc-notice-link" href="#/me">我的账本</a> 查看本人完整 ¥ 账单。</span></div>' +
          '<div class="card cs-kpi"><span class="cs-kpi-k">当期欧皇 & 非酋</span>' + luckHTML + unluckHTML + '</div>' +
        '</div>')
      : ('<div class="cs-summary">' +
          '<div class="card cs-kpi"><span class="cs-kpi-k">区间总投入<i class="cs-help" title="' + esc(tipSpend) + '">?</i></span><span class="cs-kpi-v">¥' + money(S.total_spend) + '</span><span class="cs-kpi-s">含盲盒门票 ¥' + money(S.ticket_spend) + ' · 共 ' + fmtInt(S.spender_count) + ' 位金主</span></div>' +
          '<div class="card cs-kpi"><span class="cs-kpi-k">区间总开出<i class="cs-help" title="' + esc(tipOut) + '">?</i></span><span class="cs-kpi-v" style="color:var(--accent-text)">¥' + money(S.total_output) + '</span><span class="cs-kpi-s">含盲盒开出 ¥' + money(S.prize_output) + (S.overall_roi_pct != null ? (' · 综合爆率 ' + num(S.overall_roi_pct).toFixed(1) + '%') : '') + '</span></div>' +
          '<div class="card cs-kpi"><span class="cs-kpi-k">全站欧非差额<i class="cs-help" title="' + esc(tipPnl) + '">?</i></span><span class="cs-kpi-v">' + fmtPnlHTML(S.total_pnl) + '</span><span class="cs-kpi-s">全站 10 房即时盲盒开奖净差额</span></div>' +
          '<div class="card cs-kpi"><span class="cs-kpi-k">当期欧皇 & 非酋</span>' + luckHTML + unluckHTML + '</div>' +
        '</div>');

    var fb = d.fallback_range || null;
    var fbBanner = fb
      ? '<div class="cs-fallback-bar">' +
          '<span><b>「' + esc(fb.requested_label) + '」暂无「' + esc(C.q.trim()) + '」的送礼记录</b>，已自动为你展示<b>「' + esc(fb.label) + '」</b>战绩</span>' +
          '<button type="button" class="btn btn-ink btn-xs" data-action="range" data-range="' + esc(fb.key) + '">切为全局「' + esc(fb.label) + '」</button>' +
        '</div>'
      : '';

    var actNames = acts.map(function (a) { return a.name; }).join(' · ');
    var roiTierHint = (revHidden || C.sort === 'roi_desc' || C.sort === 'roi_asc') ? ' · 回报率排行优先展示盲盒门票 ≥ ¥50' : '';
    var noteBar = '<div class="cs-note-bar">' +
      '<span>' + (C.q.trim() ? ('搜索「<b style="color:var(--text)">' + esc(C.q.trim()) + '</b>」' + (fb ? ('在' + esc(fb.label)) : '') + '找到 ') : '共 ') + '<b class="mono" style="color:var(--text)">' + fmtInt(P.total) + '</b> 位上榜水友（第 ' + P.page + ' / ' + P.total_pages + ' 页）</span>' +
      '<span class="mono" style="font-size:11px">已覆盖活动：' + esc(actNames) + esc(roiTierHint) + '</span>' +
    '</div>';

    var gridHTML = '';
    if (!items.length) {
      var hasQ = !!C.q.trim();
      var quickRangeBtns = '';
      if (state.range === 'today' || state.range === 'yesterday') {
        quickRangeBtns =
          '<button type="button" class="btn btn-ink btn-sm" data-action="range" data-range="7d">去「近7天」查</button>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-action="range" data-range="30d">去「近30天」查</button>';
      }
      if (hasQ) quickRangeBtns += '<button type="button" class="btn btn-ghost btn-sm" data-action="cs-clear-q">清空搜索</button>';
      gridHTML = '<div class="card empty" style="padding:40px 16px"><span class="empty-ic">' + IC.gift + '</span>' +
        '<div class="empty-t">' + (hasQ ? ('未找到「' + esc(C.q.trim()) + '」的公开记录') : '暂无符合条件的记录') + '</div>' +
        '<div class="empty-s">' + (hasQ ? '本站已启用默认隐私保护：未开启公开档案的水友不可被他人检索' : '试试切换到「近7天 / 近30天」') + '</div>' +
        (quickRangeBtns ? '<div class="err-actions" style="margin-top:14px">' + quickRangeBtns + '</div>' : '') +
      '</div>';
    } else {
      var baseIdx = (P.page - 1) * (P.page_size || 50);
      var columns = revHidden ? ['欧非状态', '盲盒回报率', '参与次数'] : ['总投入', '总开出', '欧非差额'];
      gridHTML = '<div class="card cs-grid"><div class="cs-columns" aria-hidden="true"><span>排名 · 水友与关联主播</span>' +
        '<div class="cs-metrics">' + columns.map(function (label) { return '<span>' + label + '</span>'; }).join('') + '</div></div>' +
        items.map(function (u, i) {
        var rk = baseIdx + i + 1;
        var rkCls = rk === 1 ? ' is-p1' : (rk <= 3 ? ' is-p2' : '');
        var isSelf = !!u.is_self;
        var canClick = isSelf || (Boolean(u.clickable) && Boolean(u.uid));
        var href = isSelf ? '#/me' : (canClick ? ('#/gifter/' + encodeURIComponent(u.uid)) : '');
        var rmChips = (u.rooms || []).map(function (rm) {
          return '<span class="uf-rm">' + esc(rm.nick) + (!revHidden && rm.spend != null ? (' ¥' + money(rm.spend)) : '') + '</span>';
        }).join('');
        var roiBadge = u.roi_pct != null ? '<span class="cs-roi">回报率 ' + num(u.roi_pct).toFixed(1) + '%</span>' : '';
        var selfTag = isSelf ? '<span class="self-tag">我自己</span>' : '';
        var metricsHTML;
        if (revHidden && !isSelf) {
          metricsHTML = '<div class="cs-metrics">' +
            '<div class="cs-m"><span class="cs-m-k">欧非状态</span><span class="cs-m-v">' + pnlDirBadgeHTML(u.pnl_direction, u.roi_pct) + '</span></div>' +
            '<div class="cs-m"><span class="cs-m-k">盲盒回报率</span><span class="cs-m-v">' + (u.roi_pct != null ? (num(u.roi_pct).toFixed(1) + '%') : '—') + '</span></div>' +
            '<div class="cs-m"><span class="cs-m-k">参与次数</span><span class="cs-m-v">' + fmtInt(u.count || 0) + ' 次</span></div>' +
          '</div>';
        } else {
          metricsHTML = '<div class="cs-metrics">' +
            '<div class="cs-m"><span class="cs-m-k">总投入<i class="cs-help" title="' + esc(tipSpend) + '">?</i></span><span class="cs-m-v">¥' + money(u.spend) + '</span></div>' +
            '<div class="cs-m"><span class="cs-m-k">总开出<i class="cs-help" title="' + esc(tipOut) + '">?</i></span><span class="cs-m-v">¥' + money(u.output) + '</span></div>' +
            '<div class="cs-m"><span class="cs-m-k">欧非差额<i class="cs-help" title="' + esc(tipPnl) + '">?</i></span><span class="cs-m-v">' + fmtPnlHTML(u.pnl) + '</span></div>' +
          '</div>';
        }
        var cardInner =
          '<div class="cs-card-top">' +
            '<span class="cs-rank' + rkCls + '">' + pad2(rk) + '</span>' +
            avatarHTML(u.avatar, u.nick, 'av-44', !!u.anonymous,u.cosmetics) +
            '<div class="cs-who">' +
              '<div class="cs-nick'+cosmeticClass(u.cosmetics,'nickname')+'" title="' + esc(u.nick) + '">' + esc(u.nick) + verifiedDotHTML(u.verified) + selfTag + '</div>' +
              (rmChips ? '<div class="uf-rooms">' + rmChips + '</div>' : '') +
            '</div>' +
            roiBadge +
          '</div>' + metricsHTML;
        var cardCls = 'cs-card cs-row' + (revHidden && isSelf ? ' has-amounts' : '') + (isSelf ? ' is-self' : '') + (canClick ? '' : ' is-static');
        if (canClick && href) {
          var fbAttr = (!isSelf && fb) ? (' data-action="cs-open-card" data-uid="' + esc(u.uid) + '" data-fb-range="' + esc(fb.key) + '"') : '';
          return '<a class="' + cardCls + '" href="' + href + '"' + fbAttr + '>' + cardInner + '</a>';
        }
        return '<div class="' + cardCls + '">' + cardInner + '</div>';
      }).join('') + '</div>';
    }

    var pagerHTML = P.total_pages > 1
      ? '<div class="cs-pager">' +
          '<button type="button" class="btn btn-ghost btn-sm" data-action="cs-page" data-page="' + (P.page - 1) + '"' + (P.page <= 1 ? ' disabled' : '') + '>上一页</button>' +
          '<span class="cs-page-txt">第 ' + P.page + ' / ' + P.total_pages + ' 页 · 共 ' + fmtInt(P.total) + ' 位</span>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-action="cs-page" data-page="' + (P.page + 1) + '"' + (P.page >= P.total_pages ? ' disabled' : '') + '>下一页</button>' +
        '</div>'
      : '';

    content.innerHTML = summaryHTML + fbBanner + noteBar + gridHTML + pagerHTML;
  }

  function gifterDetailRailHTML() {
    var D = state.consumerDetail;
    return '<section class="rail" aria-label="大哥详情筛选"><div class="rail-in">' +
      '<div class="rail-lead"><span class="rail-lead-en mono"><i class="rail-sq" aria-hidden="true"></i>PROFILE</span><span class="rail-lead-zh">档案</span></div>' +
      '<div class="fsec fsec-time">' +
        '<div class="fsec-head"><span class="fsec-k">统计范围</span><span class="fsec-en mono">RANGE</span></div>' +
        '<div class="seg" role="group" aria-label="统计范围">' + timeSegInnerHTML() + '</div>' +
        rangePopHTML() +
      '</div>' +
      '<div class="fsec fsec-grp fsec-span">' +
        '<div class="fsec-head"><span class="fsec-k">阵营</span><span class="fsec-en mono">ROSTER</span></div>' +
        '<div class="seg" role="group" aria-label="阵营">' +
          [['all', '全部'], ['niuniu', '牛牛传媒'], ['bosses', '老板层']].map(function (g) {
            var on = D.group === g[0];
            return '<button type="button" class="seg-btn' + (on ? ' is-on' : '') + '" data-action="cd-group" data-val="' + g[0] + '" aria-pressed="' + on + '">' + g[1] + '</button>';
          }).join('') +
        '</div>' +
      '</div>' +
      '<div class="fsec fsec-span">' +
        '<div class="fsec-head"><span class="fsec-k">主播排序</span><span class="fsec-en mono">SORT</span></div>' +
        '<div class="seg" role="group" aria-label="主播排序">' +
          '<button type="button" class="seg-btn' + (D.sort === 'spend' ? ' is-on' : '') + '" data-action="cd-sort" data-val="spend">按总投入</button>' +
          '<button type="button" class="seg-btn' + (D.sort === 'output' ? ' is-on' : '') + '" data-action="cd-sort" data-val="output">按总开出</button>' +
        '</div>' +
      '</div>' +
    '</div></section>';
  }
  function loadConsumerDetail(uid, force) {
    var D = state.consumerDetail;
    var key = uid + '|' + currentRangeQuery() + '|g=' + D.group + '|s=' + D.sort;
    if (!force && D.key === key && (D.data || D.loading)) { renderConsumerDetailContent(); return; }
    var seq = ++D.seq;
    if (D.uid !== uid) {
      D.data = null;
      D.openRooms = {};
      D.roomMode = {};
    }
    D.uid = uid; D.key = key; D.loading = true; D.error = ''; D.errorCode = '';
    setProgress(true);
    renderConsumerDetailContent();
    var url = 'api/consumer/' + encodeURIComponent(uid) + '?' + currentRangeQuery() + '&group=' + encodeURIComponent(D.group) + '&sort=' + encodeURIComponent(D.sort);
    fetch(url, { cache: 'no-store', headers: { Accept: 'application/json' } })
      .then(function (r) {
        if (r.status === 403) {
          return r.json().catch(function () { return {}; }).then(function (j) {
            var e = new Error(j.error || '该水友未开启个人档案公开展示');
            e.code = j.code || 'PRIVACY_PROTECTED';
            throw e;
          });
        }
        if (r.status === 404) throw new Error('未找到该大哥记录');
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (data) {
        if (seq !== D.seq) return;
        D.loading = false; D.error = ''; D.errorCode = ''; D.data = data;
        document.title = (data.nick || uid) + ' · 欧非账本';
        state.lastUpdated = Date.now();
        setProgress(false); updateClock();
        if (state.route.name === 'gifter') renderConsumerDetailContent();
      })
      .catch(function (err) {
        if (seq !== D.seq) return;
        D.loading = false;
        D.error = (err && err.message) ? err.message : '网络错误';
        D.errorCode = (err && err.code) || '';
        setProgress(false);
        if (state.route.name === 'gifter') renderConsumerDetailContent();
      });
  }
  function kindBadgeHTML(kind, actName) {
    if (kind === 'ticket') return '<span class="kind-tag kind-ticket">门票' + (actName ? ('·' + esc(actName)) : '') + '</span>';
    if (kind === 'prize') return '<span class="kind-tag kind-prize">开奖' + (actName ? ('·' + esc(actName)) : '') + '</span>';
    return '<span class="kind-tag kind-direct">直刷</span>';
  }
  function renderConsumerDetailContent() {
    var content = document.getElementById('content');
    if (!content || state.route.name !== 'gifter') return;
    var D = state.consumerDetail;
    if (D.loading && !D.data) {
      content.innerHTML = '<div class="card" style="padding:36px 16px;margin-top:14px"><div class="pal-note" style="justify-content:center"><i class="spin" aria-hidden="true"></i>正在生成欧非账本与盲盒爆率记录…</div></div>';
      return;
    }
    if (D.error) {
      if (D.errorCode === 'PRIVACY_PROTECTED') {
        content.innerHTML = '<div style="margin-top:14px">' + privacy403CardHTML(false) + '</div>';
        return;
      }
      content.innerHTML = '<div class="card err-state" style="margin-top:14px"><span class="empty-ic">' + IC.alert + '</span><div class="err-t">账本加载失败</div><div class="err-s">' + esc(D.error) + '</div><div class="err-actions"><button type="button" class="btn btn-ink btn-sm" data-action="reload-cd">重试</button><a class="btn btn-ghost btn-sm" href="#/gifters">返回牛牛欧非榜</a></div></div>';
      return;
    }
    var d = D.data;
    if (!d) return;
    var S = d.summary || {};
    var tagsHTML = (Array.isArray(d.tags) && d.tags.length)
      ? '<div class="dna-tags" style="margin:6px 0 0">' + d.tags.map(function (t) { return '<span class="dna-tag is-' + esc(t.tone || 'ink') + '" title="' + esc(t.desc || '') + '">' + esc(t.label) + '</span>'; }).join('') + '</div>'
      : '';

    var pnlSub = num(S.pnl) > 0.004 ? '盲盒净赚 · 欧皇' : (num(S.pnl) < -0.004 ? '盲盒净亏 · 非酋' : '直刷持平');
    var headCard = '<section class="card cd-head">' +
      '<div class="cd-who">' +
        avatarHTML(d.avatar, d.nick, 'av-64',false,d.cosmetics) +
        '<div class="cd-id">' +
          '<h1 class="cd-nick'+cosmeticClass(d.cosmetics,'nickname')+'">' + esc(d.nick || d.uid) + '</h1>' +
          '<div class="cd-sub">UID ' + esc(d.uid_masked || d.uid) + ' · ' + esc(d.range ? d.range.label : '') + ' · 投喂 ' + fmtInt(S.room_count) + ' 位主播' + (S.roi_pct != null ? (' · 综合爆率 ' + num(S.roi_pct).toFixed(1) + '%') : '') + '</div>' +
          tagsHTML +
        '</div>' +
      '</div>' +
      '<div class="cd-kpis">' +
        '<div class="cd-kpi"><span class="cs-m-k">总投入</span><div class="cd-kpi-v">¥' + money(S.spend) + '</div><div class="cd-kpi-s">含盲盒门票 ¥' + money(S.ticket_spend) + '</div></div>' +
        '<div class="cd-kpi"><span class="cs-m-k">总开出</span><div class="cd-kpi-v" style="color:var(--accent-text)">¥' + money(S.output) + '</div><div class="cd-kpi-s">含盲盒开出 ¥' + money(S.prize_output) + '</div></div>' +
        '<div class="cd-kpi"><span class="cs-m-k">欧非差额</span><div class="cd-kpi-v">' + fmtPnlHTML(S.pnl) + '</div><div class="cd-kpi-s">' + pnlSub + '</div></div>' +
      '</div>' +
    '</section>';

    var tab = D.tab || 'rooms';
    var tabsBar = '<div class="cd-bar">' +
      '<div class="rk-modes" role="tablist" aria-label="欧非账本视图">' +
        [['rooms', '各房账单 (' + ((d.rooms || []).length) + ')'], ['roi', '盲盒爆率 (' + ((d.ticket_roi || []).length) + ')'], ['timeline', '足迹与成分']].map(function (t) {
          return '<button type="button" class="rk-mode' + (tab === t[0] ? ' is-on' : '') + '" data-action="cd-tab" data-tab="' + t[0] + '">' + t[1] + '</button>';
        }).join('') +
      '</div>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-action="view-user" data-uid="' + esc(d.uid) + '" data-nick="' + esc(d.nick || '') + '" data-avatar="' + esc(safeAvatar(d.avatar)) + '" data-room="">查看 TA 的弹幕记录</button>' +
    '</div>';

    var panelBody = '';
    if (tab === 'rooms') {
      var rooms = Array.isArray(d.rooms) ? d.rooms : [];
      if (!rooms.length) {
        panelBody = '<div class="empty"><span class="empty-ic">' + IC.gift + '</span><div class="empty-t">该时间范围内暂无付费送礼记录</div><div class="empty-s">可切换顶部「近7天」或「近30天」查看更多账单</div></div>';
      } else {
        panelBody = '<div class="cd-acc-list">' + rooms.map(function (rm) {
          var isOpen = !!D.openRooms[rm.room_id];
          var mode = D.roomMode[rm.room_id] === 'output' ? 'output' : 'spend';
          var inner = '';
          if (isOpen) {
            var rows = mode === 'output' ? (rm.output_items || []) : (rm.spend_items || []);
            var tbl = rows.length
              ? '<div class="table-scroll"><table class="tbl"><thead><tr><th>礼物</th><th class="ta-r">数量</th><th class="ta-r">金额（元）</th></tr></thead><tbody>' +
                  rows.map(function (it) {
                    return '<tr><td>' + esc(it.item_name) + kindBadgeHTML(it.kind, '') + '</td><td class="ta-r mono">×' + fmtInt(it.count) + '</td><td class="ta-r mono"><b>¥' + money(it.amount) + '</b></td></tr>';
                  }).join('') + '</tbody></table></div>'
              : '<div class="um-empty">' + (mode === 'output' ? '该主播下暂无开出记录（可能门票未即时开奖）' : '该主播下暂无投入记录') + '</div>';
                var cdRmLk = resolveRoomLinks(rm);
                inner = '<div class="cd-acc-body">' +
              '<div class="cd-acc-tools">' +
                '<div class="rk-modes">' +
                  '<button type="button" class="rk-mode' + (mode === 'spend' ? ' is-on' : '') + '" data-action="cd-room-mode" data-room="' + esc(rm.room_id) + '" data-mode="spend">投入明细 (' + (rm.spend_items || []).length + ')</button>' +
                  '<button type="button" class="rk-mode' + (mode === 'output' ? ' is-on' : '') + '" data-action="cd-room-mode" data-room="' + esc(rm.room_id) + '" data-mode="output">开出明细 (' + (rm.output_items || []).length + ')</button>' +
                '</div>' +
                '<div class="hl-foot-links">' +
                  '<a class="hl-link" href="#/room/' + encodeURIComponent(rm.room_id) + '">前往 ' + esc(rm.nick) + ' 房间看板<svg class="ni-ico ni-ico-r" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8h9"/><path d="M8.5 4l4 4-4 4"/></svg></a>' +
                  (cdRmLk.starUrl ? ('<a class="hl-sub-link" href="' + esc(cdRmLk.starUrl) + '">专属星球 ↗</a>') : '') +
                  '<a class="hl-sub-link" href="' + esc(cdRmLk.liveWallUrl) + '">同屏</a>' +
                '</div>' +
              '</div>' + tbl +
            '</div>';
          }
          return '<div class="cd-acc' + (isOpen ? ' is-open' : '') + '">' +
            '<button type="button" class="cd-acc-btn" data-action="cd-toggle-room" data-room="' + esc(rm.room_id) + '" aria-expanded="' + isOpen + '">' +
              '<span class="cd-acc-who">' + avatarHTML(rm.avatar_proxy, rm.nick, 'av-36') + '<span class="cd-acc-nick">' + esc(rm.nick) + '</span>' + roleBadgeHTML(rm) + '</span>' +
              '<span class="cd-acc-num">¥' + money(rm.spend) + '<small>总投入</small></span>' +
              '<span class="cd-acc-num cd-acc-col-hide">¥' + money(rm.output) + '<small>总开出</small></span>' +
              '<span class="cd-acc-num cd-acc-col-hide">' + fmtPnlHTML(rm.pnl) + '<small>欧非差额</small></span>' +
              '<span class="cd-acc-chev" aria-hidden="true">' + IC.chevDown + '</span>' +
            '</button>' + inner +
          '</div>';
        }).join('') + '</div>';
      }
    } else if (tab === 'roi') {
      var rois = Array.isArray(d.ticket_roi) ? d.ticket_roi : [];
      var note = '<div class="cd-roi-note">口径说明：统计直播间即时广播的盲盒门票投入与同用户 ±5 秒内（或专属奖品池）开出的奖品价值。爆率回报 ＝ 总开出 ÷ 总投入 × 100%，欧非差额 ＝ 总开出 − 总投入。若开奖道具进入个人背包未即时送出，则不计入开出。</div>';
      if (!rois.length) {
        panelBody = note + '<div class="empty"><span class="empty-ic">' + IC.inbox + '</span><div class="empty-t">暂无盲盒抽奖记录</div><div class="empty-s">TA 在此周期内仅赠送了直刷礼物，未参与灵蛋、守护磁铁、情书、小紫本等活动抽奖</div></div>';
      } else {
        panelBody = note + '<div class="table-scroll"><table class="tbl">' +
          '<thead><tr><th>活动玩法</th><th class="ta-r">总投入</th><th class="ta-r">总开出</th><th class="ta-r">爆率回报</th><th class="ta-r">欧非差额</th></tr></thead><tbody>' +
          rois.map(function (a) {
            var pChips = (a.top_prizes || []).map(function (p) { return '<span class="uf-rm">' + esc(p.item_name) + ' ×' + fmtInt(p.count) + '</span>'; }).join('');
            var roiTxt = a.roi_pct != null ? (num(a.roi_pct).toFixed(2) + '%') : '—';
            var roiCls = a.roi_pct != null ? (a.roi_pct >= 100 ? 'pnl-pos' : 'pnl-neg') : 'pnl-zero';
            return '<tr>' +
              '<td><b>' + esc(a.name) + '</b>' + (a.ticket_count ? (' <span class="mono" style="font-size:11px;color:var(--muted)">×' + fmtInt(a.ticket_count) + '</span>') : '') + (pChips ? '<div class="uf-rooms">' + pChips + '</div>' : '') + '</td>' +
              '<td class="ta-r mono">¥' + money(a.spend) + '</td>' +
              '<td class="ta-r mono">¥' + money(a.output) + '</td>' +
              '<td class="ta-r mono"><b class="' + roiCls + '">' + esc(roiTxt) + '</b></td>' +
              '<td class="ta-r mono"><b>' + fmtPnlHTML(a.pnl) + '</b></td>' +
            '</tr>';
          }).join('') + '</tbody></table></div>';
      }
    } else {
      var daily = Array.isArray(d.daily) ? d.daily : [];
      var recent = Array.isArray(d.recent) ? d.recent : [];
      var maxV = 1;
      daily.forEach(function (x) { maxV = Math.max(maxV, num(x.spend), num(x.output)); });
      var dailyHTML = daily.length
        ? '<div class="cd-bar" style="background:#fff"><span class="att-title">逐日投入 vs 开出趋势</span><div class="legend"><span class="lg"><i class="sw" style="background:var(--series-a)"></i>投入</span><span class="lg"><i class="sw sw-rev"></i>开出</span></div></div>' +
          '<div class="cd-daily">' + daily.map(function (x) {
            var hs = num(x.spend) > 0 ? Math.max(6, Math.round((num(x.spend) / maxV) * 100)) : 2;
            var ho = num(x.output) > 0 ? Math.max(6, Math.round((num(x.output) / maxV) * 100)) : 2;
            return '<div class="cd-day-col"' + pointAttrs(x.day + ' · 投入 ¥' + money(x.spend) + ' · 开出 ¥' + money(x.output), x === daily[0]) + '>' +
              '<div class="cd-day-bars"><span class="cd-day-b is-sp" style="height:' + hs + '%"></span><span class="cd-day-b is-out" style="height:' + ho + '%"></span></div>' +
              '<span class="cd-day-lab">' + esc(x.day.slice(5)) + '</span>' +
            '</div>';
          }).join('') + '</div>'
        : '';
      var recHTML = recent.length
        ? '<div class="table-scroll"><table class="tbl"><thead><tr><th>时间</th><th>主播</th><th>礼物与归因</th><th class="ta-r">金额</th></tr></thead><tbody>' +
            recent.map(function (r) {
              return '<tr><td class="mono" style="font-size:11px;color:var(--muted);white-space:nowrap">' + esc(fmtMDHM(r.ts)) + '</td>' +
                '<td><a class="mtx-nick" href="#/room/' + encodeURIComponent(r.room_id) + '">' + esc(r.room_nick) + '</a></td>' +
                '<td>' + esc(r.item_name) + ' <span class="mono" style="color:var(--muted)">×' + fmtInt(r.count) + '</span>' + kindBadgeHTML(r.kind, r.activity_name) + '</td>' +
                '<td class="ta-r mono"><b>¥' + money(r.amount) + '</b></td></tr>';
            }).join('') + '</tbody></table></div>'
        : '<div class="empty"><div class="empty-t">暂无送礼流水</div></div>';
      panelBody = (d.room_breakdown && d.room_breakdown.length ? '<div style="padding:14px 16px 0">' + userDnaCardHTML(d, { uid: d.uid, nick: d.nick, avatar: d.avatar, range: state.range }) + '</div>' : '') + dailyHTML + recHTML;
    }

    content.innerHTML = headCard + '<section class="card cd-panel">' + tabsBar + panelBody + '</section>';
  }

  /* ============================================================
     user detail modal
     ============================================================ */
  var DNA_COLORS = ['#09090B', '#FF6A1A', '#12B76A', '#3B82F6', '#A855F7', '#D97706', '#0EA5E9', '#71717A'];
  function userDnaCardHTML(d, opts) {
    opts = opts || {};
    var br = Array.isArray(d.room_breakdown) ? d.room_breakdown : [];
    var tags = Array.isArray(d.tags) ? d.tags : [];
    var uni = d.universe_stats || {};
    if (!br.length && !tags.length) return '';
    var ctxUid = opts.uid != null ? String(opts.uid) : (d && d.uid != null ? String(d.uid) : '');
    var ctxNick = opts.nick != null ? String(opts.nick) : (d && d.nick != null ? String(d.nick) : '');
    var ctxAvatar = opts.avatar != null ? String(opts.avatar) : (d && d.avatar != null ? String(d.avatar) : '');
    var ctxRange = opts.range != null ? String(opts.range) : '';
    var ctxAttrs = (ctxUid ? (' data-uid="' + esc(ctxUid) + '"') : '') +
      (ctxNick ? (' data-nick="' + esc(ctxNick) + '"') : '') +
      (ctxAvatar ? (' data-avatar="' + esc(safeAvatar(ctxAvatar)) + '"') : '') +
      (ctxRange ? (' data-range="' + esc(ctxRange) + '"') : '');
    var tagHtml = tags.length
      ? '<div class="dna-tags">' + tags.map(function (t) {
          return '<span class="dna-tag is-' + esc(t.tone || 'ink') + '" title="' + esc(t.desc || '') + '">' + esc(t.label) + '</span>';
        }).join('') + '</div>'
      : '';
    var segs = '';
    var leg = '';
    br.slice(0, 8).forEach(function (r, idx) {
      var col = DNA_COLORS[idx % DNA_COLORS.length];
      var pct = num(r.share_pct);
      segs += '<span class="dna-seg" style="width:' + Math.max(3, pct).toFixed(1) + '%;background:' + col + '" title="' + esc(r.nick) + ' ' + pct.toFixed(1) + '%"></span>';
      var metricTxt = num(r.chats) > 0 ? (pct.toFixed(0) + '% · ' + fmtInt(r.chats) + '条') : ('¥' + money(r.amount));
      leg += '<button type="button" class="dna-item" data-action="modal-scope" data-room="' + esc(r.room_id) + '"' + ctxAttrs + ' title="点击仅看 TA 在 ' + esc(r.nick) + ' 的记录"><i class="dna-dot" style="background:' + col + '"></i><span>' + esc(r.nick) + '</span><span class="dna-pct">' + esc(metricTxt) + '</span></button>';
    });
    return '<section class="um-dna" aria-label="牛牛宇宙成分卡">' +
      '<div class="dna-head"><span class="dna-title">牛牛宇宙成分卡</span><span class="dna-sub">活跃 ' + fmtInt(uni.active_rooms || br.length) + ' / 10 个直播间</span></div>' +
      tagHtml +
      (segs ? '<div class="dna-bar" aria-hidden="true">' + segs + '</div>' : '') +
      (leg ? '<div class="dna-legend">' + leg + '</div>' : '') +
    '</section>';
  }
  function updateScrollLock() {
    var locked = state.palette.open || state.modal.open || state.chatModal.open || state.replayModal.open;
    document.documentElement.classList.toggle('lock', locked);
  }
  function focusSelectorFor(el) {
    if (!el || !el.dataset) return null;
    if (el.dataset.uid) return '[data-action="view-user"][data-uid="' + String(el.dataset.uid).replace(/"/g, '\\"') + '"]';
    if (el.dataset.action) return '[data-action="' + el.dataset.action + '"]';
    if (el.classList && el.classList.contains('tab')) return '.tab[data-tab="' + el.dataset.tab + '"]';
    if (el.id) return '#' + el.id;
    return null;
  }
  function modalRangeQuery(m) {
    var r = m.range || 'today';
    var q = 'range=' + encodeURIComponent(r);
    if (r === 'custom' && m.from && m.to) q += '&from=' + encodeURIComponent(m.from) + '&to=' + encodeURIComponent(m.to);
    return q;
  }
  function openUserModal(uid, preview, scopeRoom, rangeOverride) {
    if (!uid) return;
    if (state.chatModal.open) { state.chatModal.open = false; state.chatModal.seq++; }
    if (state.replayModal.open) { state.replayModal.open = false; state.replayModal.seq++; }
    var m = state.modal;
    m.seq++;
    m.open = true; m.uid = String(uid); m.preview = preview || {};
    m.originRoom = scopeRoom || (state.route.name === 'room' ? state.route.id : null);
    m.scopeRoom = scopeRoom || null;
    m.range = rangeOverride || state.range || 'today';
    m.from = state.from || ''; m.to = state.to || '';
    m.chatQ = '';
    m.loading = true; m.loadingMoreChats = false; m.loadingMoreGifts = false; m.error = null; m.data = null;
    m.prevFocus = document.activeElement;
    m.prevFocusSel = focusSelectorFor(m.prevFocus);
    updateScrollLock();
    renderModal(true);
    loadUserModal(m.seq, null);
  }
  function closeUserModal(silent) {
    var m = state.modal;
    if (modalFilterTimer) { clearTimeout(modalFilterTimer); modalFilterTimer = null; }
    if (!m.open) { if (!state.chatModal.open) modalRoot.innerHTML = ''; return; }
    m.open = false; m.seq++;
    var pf = m.prevFocus, sel = m.prevFocusSel;
    m.prevFocus = null; m.prevFocusSel = null;
    modalRoot.innerHTML = '';
    updateScrollLock();
    if (!silent) {
      if ((!pf || !document.contains(pf)) && sel) { try { pf = document.querySelector(sel); } catch (e) {} }
      if (pf && pf.focus && document.contains(pf)) { try { pf.focus({ preventScroll: true }); } catch (e) {} }
    }
  }
  function loadUserModal(seq, appendKind) {
    var m = state.modal;
    var url = 'api/user/' + encodeURIComponent(m.uid) + '?' + modalRangeQuery(m) +
      (m.scopeRoom ? '&room=' + encodeURIComponent(m.scopeRoom) : '') +
      (m.chatQ.trim() ? '&q=' + encodeURIComponent(m.chatQ.trim()) : '') +
      '&chat_limit=50&gift_limit=30';
    if (appendKind === 'chats' && m.data && m.data.next_chat_before) {
      url += '&chat_before_id=' + encodeURIComponent(m.data.next_chat_before);
    } else if (appendKind === 'gifts' && m.data && m.data.next_gift_before) {
      url += '&gift_before_id=' + encodeURIComponent(m.data.next_gift_before);
    }
    fetch(url, { cache: 'no-store', headers: { Accept: 'application/json' } })
      .then(function (res) {
        if (res.status === 403) {
          return res.json().catch(function () { return {}; }).then(function (j) {
            return { __status: 403, code: j.code || 'PRIVACY_PROTECTED', error: j.error || '该水友未开启个人档案公开展示' };
          });
        }
        if (res.status === 404) return { __status: 404 };
        if (!res.ok) { var e = new Error('HTTP ' + res.status); e.status = res.status; throw e; }
        return res.json();
      })
      .then(function (data) {
        if (seq !== m.seq || !m.open) return;
        m.loading = false; m.loadingMoreChats = false; m.loadingMoreGifts = false;
        if (data && data.__status === 403) {
          if (!appendKind) { m.error = data.error || '隐私保护'; m.errorCode = data.code || 'PRIVACY_PROTECTED'; m.data = null; }
        } else if (data && data.__status === 404) {
          if (!appendKind) { m.error = 'notfound'; m.errorCode = ''; m.data = null; }
        } else if (appendKind === 'chats' && m.data) {
          m.data.chats = (m.data.chats || []).concat(data.chats || []);
          m.data.has_more_chats = !!data.has_more_chats;
          m.data.next_chat_before = data.next_chat_before || null;
        } else if (appendKind === 'gifts' && m.data) {
          m.data.gifts = (m.data.gifts || []).concat(data.gifts || []);
          m.data.has_more_gifts = !!data.has_more_gifts;
          m.data.next_gift_before = data.next_gift_before || null;
        } else {
          m.error = null; m.errorCode = ''; m.data = data;
        }
        renderModal(false);
      })
      .catch(function (err) {
        if (seq !== m.seq || !m.open) return;
        m.loading = false; m.loadingMoreChats = false; m.loadingMoreGifts = false;
        if (!appendKind) m.error = (err && err.message) ? ('网络错误（' + err.message + '）') : '网络错误，请稍后重试';
        renderModal(false);
      });
  }
  function retryModal() {
    var m = state.modal;
    if (!m.open) return;
    m.seq++;
    m.loading = true; m.loadingMoreChats = false; m.loadingMoreGifts = false; m.error = null;
    renderModal(false);
    loadUserModal(m.seq, null);
  }
  function setModalScope(roomId) {
    var m = state.modal;
    if (!m.open) return;
    var next = roomId || null;
    if (m.scopeRoom === next) return;
    m.scopeRoom = next;
    retryModal();
  }
  function setModalRange(rng) {
    var m = state.modal;
    if (!m.open || !rng || m.range === rng) return;
    m.range = rng;
    retryModal();
  }
  function loadMoreModal(kind) {
    var m = state.modal;
    if (!m.open || !m.data) return;
    if (kind === 'chats') {
      if (m.loadingMoreChats || !m.data.has_more_chats) return;
      m.loadingMoreChats = true;
    } else {
      if (m.loadingMoreGifts || !m.data.has_more_gifts) return;
      m.loadingMoreGifts = true;
    }
    var seq = ++m.seq;
    renderModal(false);
    loadUserModal(seq, kind);
  }
  function renderModal(focusClose) {
    var m = state.modal;
    if (!m.open) { if (!state.chatModal.open) modalRoot.innerHTML = ''; return; }
    var prevScroll = 0;
    var oldBody = modalRoot.querySelector('.um-body');
    if (oldBody) prevScroll = oldBody.scrollTop;
    var oldInp = document.getElementById('umChatQ');
    var keepFilterFocus = oldInp && document.activeElement === oldInp;
    var fs0 = keepFilterFocus ? oldInp.selectionStart : null, fs1 = keepFilterFocus ? oldInp.selectionEnd : null;

    var d = m.data;
    var nick = (d && d.nick) || m.preview.nick || '用户';
    var avatar = (d && d.avatar) || m.preview.avatar || '';
    var label = (d && d.range && d.range.label) || (m.range === 'all' ? ('有效历史（近' + (state.retentionDays || 60) + '天）') : (MODAL_RANGES.find(function (x) { return x[0] === m.range; }) || ['', state.range])[1]);
    var scopeTxt = m.scopeRoom ? ('房间 ' + m.scopeRoom) : '全部主播';
    var sub = 'UID ' + m.uid + ' · ' + label + ' · ' + scopeTxt + (m.range === 'all' ? (' · ' + historyWindowHint()) : '');

    var scopePills = '<button type="button" class="um-pill' + (!m.scopeRoom ? ' is-on' : '') + '" data-action="modal-scope" data-room="">全部主播</button>';
    var roomChoices = [];
    if (m.originRoom) roomChoices.push({ room_id: m.originRoom, nick: '当前主播' });
    if (d && Array.isArray(d.rooms)) {
      d.rooms.forEach(function (rm) {
        if (!roomChoices.some(function (x) { return x.room_id === rm.room_id; })) roomChoices.push(rm);
        else {
          var hit = roomChoices.find(function (x) { return x.room_id === rm.room_id; });
          if (hit && rm.nick) hit.nick = rm.nick;
        }
      });
    }
    roomChoices.slice(0, 6).forEach(function (rm) {
      scopePills += '<button type="button" class="um-pill' + (m.scopeRoom === rm.room_id ? ' is-on' : '') + '" data-action="modal-scope" data-room="' + esc(rm.room_id) + '">' + esc(rm.nick || rm.room_id) + '</button>';
    });
    var rangePills = MODAL_RANGES.map(function (r) {
      return '<button type="button" class="um-pill' + (m.range === r[0] ? ' is-on' : '') + '" data-action="modal-range" data-range="' + r[0] + '">' + r[1] + '</button>';
    }).join('');
    var toolbarInner =
      '<div class="um-pills" role="group" aria-label="主播范围">' + scopePills + '</div>' +
      '<div class="um-pills" role="group" aria-label="时间范围">' + rangePills + '</div>';
    var toolbar = '<div class="um-toolbar" id="umToolbar">' + toolbarInner + '</div>';

    var body = '';
    var bodyTopHTML = '';
    var chatRowsHTML = '';
    var chatCountTxt = '';
    if (m.loading && !d) {
      body = '<div class="um-body" aria-busy="true">' +
        '<div class="um-stats" aria-hidden="true">' +
          '<div class="um-stat"><span class="sk sk-line" style="width:52%"></span><span class="sk" style="height:16px;width:64%;margin-top:2px"></span></div>' +
          '<div class="um-stat"><span class="sk sk-line" style="width:52%"></span><span class="sk" style="height:16px;width:48%;margin-top:2px"></span></div>' +
          '<div class="um-stat"><span class="sk sk-line" style="width:52%"></span><span class="sk" style="height:16px;width:48%;margin-top:2px"></span></div>' +
        '</div>' +
        '<div class="um-skel-rows" aria-hidden="true"><span class="sk"></span><span class="sk"></span><span class="sk"></span><span class="sk"></span></div>' +
        '<span class="sr-only" role="status">加载中…</span>' +
      '</div>';
    } else if (m.errorCode === 'PRIVACY_PROTECTED') {
      body = '<div class="um-body">' + privacy403CardHTML(true) + '</div>';
    } else if (m.error === 'notfound') {
      body = '<div class="um-body"><div class="um-state"><span class="empty-ic">' + IC.inbox + '</span><div class="um-state-t">暂无记录</div><div class="um-state-s">该用户在此时间范围内没有送礼或弹幕记录，可点上方「全部」扩大范围</div></div></div>';
    } else if (m.error) {
      body = '<div class="um-body"><div class="um-state"><span class="empty-ic">' + IC.alert + '</span><div class="um-state-t">加载失败</div><div class="um-state-s">' + esc(m.error) + '</div><button type="button" class="btn btn-ink btn-sm" data-action="modal-retry">重试</button></div></div>';
    } else if (d) {
      var st = d.stats || {};
      var gifts = Array.isArray(d.gifts) ? d.gifts : [];
      var chats = Array.isArray(d.chats) ? d.chats : [];
      var hasSpendDiff = st.spend != null && Math.abs(num(st.spend) - num(st.amount)) >= 0.01;
      var spendSubHTML = hasSpendDiff
        ? '<span class="um-sub-val" title="含活动盲盒门票的实付总额；上方为主播实收产出（与主流数据站一致，不重复计算门票）">实付 ¥' + money(st.spend) + '</span>'
        : '';
      var statsHTML =
        '<div class="um-stats">' +
          '<div class="um-stat"><span class="um-k">' + (hasSpendDiff ? '送礼产出' : '送礼金额') + '</span><span class="um-v"><span class="cur">¥</span>' + money(st.amount) + '</span>' + spendSubHTML + '</div>' +
          '<div class="um-stat"><span class="um-k">送礼次数</span><span class="um-v">' + fmtInt(st.gift_count) + '<i>次</i></span></div>' +
          '<div class="um-stat"><span class="um-k">弹幕条数</span><span class="um-v">' + fmtInt(st.chat_count) + '<i>条</i></span></div>' +
        '</div>';
      var giftRows = '';
      if (gifts.length) {
        giftRows = '<ul class="um-list">' + gifts.map(function (gft) {
          var isTicket = gft.kind === 'ticket';
          var kindTag = isTicket
            ? '<span class="kind-tag kind-ticket" title="活动盲盒门票：计入实付投入，不计入主播实收产出">门票</span>'
            : (gft.kind === 'prize' ? '<span class="kind-tag kind-prize" title="盲盒开奖产出：计入主播实收产出">开奖</span>' : '');
          var amt = num(gft.amount) > 0
            ? (isTicket
                ? '<span class="um-amt is-ticket" title="盲盒门票投入，不重复计入上方送礼产出">¥' + money(gft.amount) + '<em>不计流水</em></span>'
                : '<span class="um-amt">¥' + money(gft.amount) + '</span>')
            : '<span class="um-amt is-free">免费</span>';
          var roomTag = (!m.scopeRoom && gft.room_nick) ? '<span class="um-room">' + esc(gft.room_nick) + '</span>' : '';
          return '<li><span class="um-time">' + esc(fmtMDHM(gft.ts)) + '</span><span class="um-detail">' + esc(gft.item_name || '礼物') + '<i>×' + fmtInt(gft.count) + '</i>' + kindTag + roomTag + '</span>' + amt + '</li>';
        }).join('') + '</ul>' +
        (d.has_more_gifts ? '<div class="um-more"><button type="button" class="btn btn-sm" data-action="modal-more-gifts"' + (m.loadingMoreGifts ? ' disabled' : '') + '>' + (m.loadingMoreGifts ? '加载中…' : '加载更多送礼') + '</button></div>' : '');
      } else {
        giftRows = '<div class="um-empty">暂无送礼记录</div>';
      }
      if (chats.length) {
        chatRowsHTML = '<ul class="um-list">' + chats.map(function (c) {
          var roomTag = (!m.scopeRoom && c.room_nick) ? '<span class="um-room">' + esc(c.room_nick) + '</span>' : '';
          return '<li><span class="um-time">' + esc(fmtMDHM(c.ts)) + '</span><span class="um-detail">' + highlightHTML(c.content || '', m.chatQ) + roomTag + '</span></li>';
        }).join('') + '</ul>' +
        (d.has_more_chats ? '<div class="um-more"><button type="button" class="btn btn-sm" data-action="modal-more-chats"' + (m.loadingMoreChats ? ' disabled' : '') + '>' + (m.loadingMoreChats ? '加载中…' : '加载更多弹幕') + '</button></div>' : '');
      } else {
        chatRowsHTML = '<div class="um-empty">' + (m.chatQ.trim() ? '没有匹配该关键词的弹幕' : '暂无弹幕记录') + '</div>';
      }
      chatCountTxt = m.chatQ.trim() ? (chats.length + ' 条匹配') : (chats.length + ' / ' + fmtInt(st.chat_count));
      bodyTopHTML = statsHTML + userDnaCardHTML(d, { uid: m.uid, nick: nick, avatar: avatar, range: m.range }) +
        '<section class="um-sec"><div class="um-sec-head"><h3>送礼记录</h3><span class="um-count mono">' + gifts.length + ' / ' + fmtInt(st.gift_count) + '</span></div>' + giftRows + '</section>';
      body = '<div class="um-body"><div id="umBodyTop">' + bodyTopHTML + '</div>' +
        '<section class="um-sec"><div class="um-sec-head"><h3>弹幕记录</h3><div class="um-chat-tools"><input id="umChatQ" class="um-filter-inp" type="text" placeholder="筛 TA 的弹幕…" value="' + esc(m.chatQ) + '" autocomplete="off" spellcheck="false"><span class="um-count mono" id="umChatCount">' + esc(chatCountTxt) + '</span></div></div><div id="umChatsWrap">' + chatRowsHTML + '</div></section>' +
      '</div>';
    }

    var existingUm = modalRoot.querySelector('.um');
    var existingChatsWrap = document.getElementById('umChatsWrap');
    var existingTop = document.getElementById('umBodyTop');
    if (!focusClose && d && !m.error && !m.errorCode && oldInp && existingChatsWrap && existingUm && existingUm.dataset && existingUm.dataset.uid === String(m.uid)) {
      var subEl = document.getElementById('umSub');
      if (subEl) subEl.textContent = sub;
      var tbEl = document.getElementById('umToolbar');
      if (tbEl) tbEl.innerHTML = toolbarInner;
      if (existingTop) existingTop.innerHTML = bodyTopHTML;
      var cntEl = document.getElementById('umChatCount');
      if (cntEl) cntEl.textContent = chatCountTxt;
      existingChatsWrap.innerHTML = chatRowsHTML;
      if (!imeComposing && document.activeElement !== oldInp && oldInp.value !== m.chatQ) {
        oldInp.value = m.chatQ;
      }
      return;
    }

    modalRoot.innerHTML = '<div class="overlay" data-overlay="modal"><div class="um" data-uid="' + esc(m.uid) + '" role="dialog" aria-modal="true" aria-labelledby="umTitle">' +
      '<div class="um-head">' +
        avatarHTML(avatar, nick, 'av-44',false,d&&d.cosmetics) +
        '<div class="um-id"><h2 class="um-nick'+cosmeticClass(d&&d.cosmetics,'nickname')+'" id="umTitle">' + esc(nick || '用户') + '</h2><div class="um-sub" id="umSub">' + esc(sub) + '</div></div>' +
        '<div class="um-actions">' +
          '<a class="btn btn-ghost btn-xs" href="#/gifter/' + encodeURIComponent(m.uid) + '" title="查看完整总投入、总开出与盲盒爆率账本">欧非账本</a>' +
          '<button type="button" class="icon-btn" data-action="modal-retry" title="刷新该用户数据" aria-label="刷新">' + IC.refresh + '</button>' +
          '<button type="button" class="icon-btn um-close" data-action="close-modal" aria-label="关闭">' + IC.x + '</button>' +
        '</div>' +
      '</div>' + toolbar + body + '</div></div>';
    var nb = modalRoot.querySelector('.um-body');
    if (nb && prevScroll > 0) nb.scrollTop = prevScroll;
    if (keepFilterFocus) {
      var ni = document.getElementById('umChatQ');
      if (ni) { ni.focus({ preventScroll: true }); try { ni.setSelectionRange(fs0, fs1); } catch (e) {} }
    } else if (focusClose) {
      var c = modalRoot.querySelector('.um-close');
      if (c) { try { c.focus({ preventScroll: true }); } catch (e) {} }
    }
  }

  /* ============================================================
     global chat search modal (FTS5)
     ============================================================ */
  function openChatModal(initialQ) {
    if (state.modal.open) closeUserModal(true);
    var C = state.chatModal;
    C.seq++;
    C.open = true; C.q = String(initialQ || ''); C.range = state.range || 'today';
    C.from = (C.range === 'custom' && state.from) ? state.from : '';
    C.to = (C.range === 'custom' && state.to) ? state.to : '';
    C.items = []; C.loading = false; C.loadingMore = false; C.error = ''; C.hasMore = false; C.nextBeforeId = null; C.engine = '';
    C.prevFocus = document.activeElement;
    updateScrollLock();
    renderChatModal(true);
    if (C.q.trim()) runChatModalSearch(false);
  }
  function closeChatModal(silent) {
    var C = state.chatModal;
    if (chatModalTimer) { clearTimeout(chatModalTimer); chatModalTimer = null; }
    if (!C.open) return;
    C.open = false; C.seq++;
    var pf = C.prevFocus; C.prevFocus = null;
    modalRoot.innerHTML = '';
    updateScrollLock();
    if (!silent && pf && pf.focus && document.contains(pf)) { try { pf.focus({ preventScroll: true }); } catch (e) {} }
  }
  function runChatModalSearch(append) {
    var C = state.chatModal;
    var q = C.q.trim();
    if (!q) {
      C.loading = false; C.loadingMore = false; C.error = ''; C.items = []; C.hasMore = false; C.nextBeforeId = null;
      renderChatModal(false);
      return;
    }
    var seq = ++C.seq;
    if (append) C.loadingMore = true;
    else { C.loading = true; C.error = ''; C.hasMore = false; C.nextBeforeId = null; }
    renderChatModal(false);
    var rangeQ = 'range=' + encodeURIComponent(C.range);
    if (C.range === 'custom' && C.from && C.to) {
      rangeQ += '&from=' + encodeURIComponent(C.from) + '&to=' + encodeURIComponent(C.to);
    }
    var url = 'api/chats/search?q=' + encodeURIComponent(q) + '&' + rangeQ + '&limit=50' + (append && C.nextBeforeId ? '&before_id=' + encodeURIComponent(C.nextBeforeId) : '');
    fetch(url, { cache: 'no-store', headers: { Accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (res) {
        if (seq !== C.seq || !C.open) return;
        C.loading = false; C.loadingMore = false; C.error = '';
        var list = (res && Array.isArray(res.items)) ? res.items : [];
        C.items = append ? C.items.concat(list) : list;
        C.hasMore = !!(res && res.has_more);
        C.nextBeforeId = (res && res.next_before_id) || null;
        C.engine = (res && res.engine) || '';
        C.optInOnly = !!(res && res.opt_in_only);
        renderChatModal(false);
      })
      .catch(function (err) {
        if (seq !== C.seq || !C.open) return;
        C.loading = false; C.loadingMore = false;
        C.error = (err && err.message) ? err.message : '网络错误';
        renderChatModal(false);
      });
  }
  function renderChatModal(focusInput) {
    var C = state.chatModal;
    if (!C.open) return;
    var oldInp = document.getElementById('cmSearchQ');
    var hadFocus = oldInp && document.activeElement === oldInp;
    var s0 = hadFocus ? oldInp.selectionStart : null, s1 = hadFocus ? oldInp.selectionEnd : null;
    var prevScroll = 0;
    var oldBody = modalRoot.querySelector('.um-body');
    if (oldBody) prevScroll = oldBody.scrollTop;

    var rangePills = MODAL_RANGES.map(function (r) {
      return '<button type="button" class="um-pill' + (C.range === r[0] ? ' is-on' : '') + '" data-action="cm-range" data-range="' + r[0] + '">' + r[1] + '</button>';
    }).join('') + (C.from && C.to
      ? ('<button type="button" class="um-pill' + (C.range === 'custom' ? ' is-on' : '') + '" data-action="cm-range" data-range="custom">' + esc((C.from.slice(0, 4) === C.to.slice(0, 4)) ? (C.from.slice(5) + ' ~ ' + C.to.slice(5)) : (C.from + ' ~ ' + C.to)) + '</button>')
      : '');
    var body = '';
    if (!C.q.trim()) {
      body = '<div class="um-body"><div class="um-empty" style="padding:34px 12px">输入关键词搜索全公会 10 个直播间的历史弹幕</div></div>';
    } else if (C.loading && !C.items.length) {
      body = '<div class="um-body"><div class="pal-note" style="padding:28px 12px"><i class="spin" aria-hidden="true"></i>正在检索全站弹幕…</div></div>';
    } else if (C.error) {
      body = '<div class="um-body"><div class="um-empty">检索失败：' + esc(C.error) + '</div></div>';
    } else if (!C.items.length) {
      var cmEmpty = C.optInOnly
        ? '本站已启用默认隐私保护：仅检索已开启公开档案或本人的弹幕'
        : ('当前时间范围未找到包含「' + C.q.trim() + '」的弹幕，可切换「近30天」或「全部」');
      body = '<div class="um-body"><div class="um-empty" style="padding:28px 12px">' + esc(cmEmpty) + '</div></div>';
    } else {
      var engTxt = (C.engine === 'pg_trgm' || C.engine === 'fts5') ? (C.engine === 'pg_trgm' ? 'PG 三元组索引' : 'FTS5 索引') : '快速扫描';
      var list = '<ul class="um-list">' + C.items.map(function (c) {
        var rTag = c.room_nick ? '<span class="um-room">' + esc(c.room_nick) + '</span>' : '';
        var canClick = Boolean(c.uid) && c.clickable !== false;
        var cosmetics=c.anonymous?[]:c.cosmetics,decorated=avatarHTML(c.avatar,c.nick,'av-20',!!c.anonymous,cosmetics)+'<span class="cm-author-name'+cosmeticClass(cosmetics,'nickname')+'">'+esc(c.nick||'神秘水友')+verifiedDotHTML(c.verified)+'</span>';
        var uBtn = canClick
          ? '<button type="button" class="link-btn cm-author" data-action="view-user" data-uid="'+esc(c.uid)+'" data-nick="'+esc(c.nick)+'" data-avatar="'+esc(safeAvatar(c.avatar))+'" data-room="" data-range="'+esc(C.range)+'">'+decorated+'</button>'
          : '<span class="cm-author">'+decorated+'</span>';
        return '<li><span class="um-time">' + esc(fmtMDHM(c.ts)) + '</span><span class="um-detail">' + uBtn + highlightHTML(c.content || '', C.q.trim()) + rTag + '</span></li>';
      }).join('') + '</ul>';
      body = '<div class="um-body">' +
        '<div class="rs-meta"><span>已显示 <b class="mono">' + C.items.length + '</b> 条弹幕</span><span class="rs-badge">' + engTxt + '</span></div>' +
        list +
        (C.hasMore ? '<div class="um-more"><button type="button" class="btn btn-sm" data-action="cm-more"' + (C.loadingMore ? ' disabled' : '') + '>' + (C.loadingMore ? '加载中…' : '加载更多弹幕') + '</button></div>' : '') +
      '</div>';
    }

    var existingCm = document.getElementById('cmSearchQ');
    if (existingCm && !focusInput && oldBody) {
      var pillEls = modalRoot.querySelectorAll('[data-action="cm-range"]');
      for (var pi = 0; pi < pillEls.length; pi++) {
        pillEls[pi].classList.toggle('is-on', pillEls[pi].dataset.range === C.range);
      }
      var tmpDiv = document.createElement('div');
      tmpDiv.innerHTML = body;
      var newBody = tmpDiv.firstElementChild;
      if (newBody) {
        oldBody.parentNode.replaceChild(newBody, oldBody);
        if (prevScroll > 0) newBody.scrollTop = prevScroll;
      }
      return;
    }

    modalRoot.innerHTML = '<div class="overlay" data-overlay="chat-modal"><div class="um" role="dialog" aria-modal="true" aria-labelledby="cmTitle">' +
      '<div class="um-head">' +
        '<div class="um-id"><h2 class="um-nick" id="cmTitle">全站弹幕检索</h2><div class="um-sub">' + esc(historyWindowHint()) + ' · 点用户名可看 TA 的全部记录</div></div>' +
        '<button type="button" class="icon-btn um-close" data-action="close-chat-modal" aria-label="关闭">' + IC.x + '</button>' +
      '</div>' +
      '<div class="um-toolbar">' +
        '<div class="rs-inp-box" style="flex:1 1 200px">' + IC.search +
          '<input id="cmSearchQ" class="rs-inp" type="text" placeholder="输入弹幕关键词…" value="' + esc(C.q) + '" autocomplete="off" spellcheck="false">' +
        '</div>' +
        '<div class="um-pills" role="group" aria-label="时间范围">' + rangePills + '</div>' +
      '</div>' + body + '</div></div>';
    var nb = modalRoot.querySelector('.um-body');
    if (nb && prevScroll > 0) nb.scrollTop = prevScroll;
    if (focusInput || hadFocus) {
      var ni = document.getElementById('cmSearchQ');
      if (ni) {
        ni.focus({ preventScroll: true });
        if (hadFocus && s0 !== null) { try { ni.setSelectionRange(s0, s1); } catch (e) {} }
      }
    }
  }
  function trapModalTab(e, root) {
    root = root || modalRoot.querySelector('.um');
    if (!root) return;
    var els = $$('button:not([disabled]), a[href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])', root).filter(function (el) { return el.offsetParent !== null || el === document.activeElement; });
    if (!els.length) { e.preventDefault(); return; }
    var first = els[0], last = els[els.length - 1];
    var ae = document.activeElement;
    if (e.shiftKey) {
      if (ae === first || !root.contains(ae)) { e.preventDefault(); last.focus(); }
    } else {
      if (ae === last || !root.contains(ae)) { e.preventDefault(); first.focus(); }
    }
  }

  /* ============================================================
     routing / mount
     ============================================================ */
  function mountRoute() {
    state.mountedSig = routeSig();
    state.hasReal = false;
    state.tab = 'gifters';
    state.error = null;
    state.loading = false;
    state.popover = false;
    renderShell();
    updateClock();
    if (state.route.name === 'overview' || state.route.name === 'room') {
      renderContent();
      loadData({ force: true, reason: 'route' });
      if (state.route.name === 'overview' && state.overviewTab === 'gifters') loadUniverseGifters(false);
    } else if (state.route.name === 'highlights') {
      ensureRoomsIndex();
      loadHighlights(false);
    } else if (state.route.name === 'arena') {
      ensureRoomsIndex();
      loadArenaPk(false);
      loadArenaAttendance(false);
    } else if (state.route.name === 'gifters') {
      loadConsumers(false);
    } else if (state.route.name === 'gifter') {
      state.consumerDetail.openRooms = {};
      state.consumerDetail.roomMode = {};
      loadConsumerDetail(state.route.uid, true);
    } else if (state.route.name === 'digest') {
      loadDigest(state.digest.date || fmtShYMD(Date.now()), false);
    } else if (state.route.name === 'me') {
      renderMeContent();
      var mUser = state.memberAuth && state.memberAuth.member;
      if (state.memberAuth && state.memberAuth.logged_in && mUser) {
        loadMeResidentProfile(false);
        if (mUser.huya_uid) loadMeLedger(false);
      }
    }
  }

  /* ============================================================
     Personal Ledger & Privacy Center (#/me)
     ============================================================ */
  var ME_BIND_POLL_MS = 5000;
  var ME_BIND_FOCUS_COOLDOWN_MS = 3000;
  function stopMeBindTimers() {
    var B = state.me.bind;
    if (B.pollTimer) { clearInterval(B.pollTimer); B.pollTimer = null; }
    if (B.countdownTimer) { clearInterval(B.countdownTimer); B.countdownTimer = null; }
    B.polling = false;
  }
  function resetMeBind() {
    stopMeBindTimers();
    var B = state.me.bind;
    B.loading = false;
    B.verifying = false;
    B.pollCount = 0;
    B.lastVerifyAt = 0;
    B.code = '';
    B.codeText = '';
    B.expiresAt = 0;
    B.rooms = [];
    B.collectorDegraded = false;
    B.msg = '';
    B.msgTone = '';
  }
  function resetMeResident() {
    var R = state.me.resident;
    R.seq++;
    R.loading = false;
    R.saving = false;
    R.exporting = false;
    R.error = '';
    R.msg = '';
    R.msgTone = '';
    R.profile = null;
    R.stars = [];
    R.memberId = 0;
    R.draftStar = null;
  }
  function residentNoFallback(member) {
    if (!member) return '';
    if (member.resident_no) return String(member.resident_no);
    var id = Math.trunc(Number(member.id));
    if (!isFinite(id) || id <= 0) return '';
    return 'NN-' + String(id).padStart(6, '0');
  }
  function safeCanvasAvatarUrl(rawUrl) {
    var s = String(rawUrl || '').trim();
    if (!s) return '';
    try {
      var u = new URL(s);
      if ((u.protocol === 'http:' || u.protocol === 'https:') &&
          ['huyaimg.msstatic.com', 'diy-assets.msstatic.com', 'livewebbs2.msstatic.com', 'downhdlogo.yy.com', 'thirdwx.qlogo.cn', 'thirdqq.qlogo.cn'].indexOf(u.hostname) >= 0) {
        return '/api/avatar?u=' + encodeURIComponent(u.href);
      }
    } catch (e) {}
    return '';
  }
  function safeHexAccent(color) {
    var s = String(color || '').trim();
    return /^#[0-9a-fA-F]{6}$/.test(s) ? s : '#FF6A1A';
  }
  function loadMeResidentProfile(force) {
    var auth = state.memberAuth || {};
    var member = auth.member || null;
    if (!auth.logged_in || !member) return;
    var R = state.me.resident;
    var mid = Number(member.id) || 0;
    if (!force && R.memberId === mid && (R.profile || R.loading)) return;
    var seq = ++R.seq;
    R.memberId = mid;
    R.loading = true;
    R.error = '';
    if (state.route.name === 'me') renderMeContent();
    fetch('/api/member/resident-profile', { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, status: r.status, body: j }; });
      })
      .then(function (res) {
        if (seq !== R.seq) return;
        R.loading = false;
        if (!res.ok || !res.body || !res.body.profile) {
          R.error = (res.body && res.body.error) || ('居民档案加载失败 (HTTP ' + res.status + ')');
        } else {
          R.profile = res.body.profile;
          R.stars = Array.isArray(res.body.stars) ? res.body.stars : [];
          R.draftStar = (R.profile.home_star && R.profile.home_star.slug) ? R.profile.home_star.slug : '';
          R.error = '';
        }
        if (state.route.name === 'me') renderMeContent();
      })
      .catch(function () {
        if (seq !== R.seq) return;
        R.loading = false;
        R.error = '居民档案加载失败，请稍后重试';
        if (state.route.name === 'me') renderMeContent();
      });
  }
  function saveMeHomeStar() {
    var R = state.me.resident;
    var auth = state.memberAuth || {};
    var member = auth.member || null;
    if (!auth.logged_in || !member || R.saving) return;
    var sel = document.getElementById('meHomeStarSelect');
    var slug = sel ? String(sel.value || '') : String(R.draftStar != null ? R.draftStar : (member.home_star_slug || ''));
    R.draftStar = slug;
    R.saving = true;
    R.msg = '正在保存主星偏好…';
    R.msgTone = 'info';
    var seq = R.seq;
    renderMeContent();
    fetch('/api/member/resident-profile', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ home_star_slug: slug })
    })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, status: r.status, body: j }; });
      })
      .then(function (res) {
        if (seq !== R.seq) return;
        R.saving = false;
        if (!res.ok || !res.body || !res.body.ok) {
          R.msg = (res.body && res.body.error) || '保存主星失败，请稍后重试';
          R.msgTone = 'err';
          renderMeContent();
          return;
        }
        if (res.body.profile) R.profile = res.body.profile;
        R.draftStar = String(res.body.home_star_slug || '');
        R.msg = R.draftStar ? '主星星球已更新！' : '已清除主星设置';
        R.msgTone = 'ok';
        if (state.memberAuth && state.memberAuth.member) {
          state.memberAuth.member.home_star_slug = R.draftStar;
        }
        if (window.NNMemberUI && typeof window.NNMemberUI.refresh === 'function') {
          Promise.resolve(window.NNMemberUI.refresh()).catch(function () {}).finally(function () {
            if (state.route.name === 'me') renderMeContent();
          });
        } else {
          renderMeContent();
        }
      })
      .catch(function () {
        if (seq !== R.seq) return;
        R.saving = false;
        R.msg = '网络错误，保存主星失败';
        R.msgTone = 'err';
        renderMeContent();
      });
  }
  function exportResidentCardPng() {
    var R = state.me.resident;
    var auth = state.memberAuth || {};
    var member = auth.member || null;
    if (!auth.logged_in || !member || R.exporting) return;
    var profile = R.profile || {
      resident_no: residentNoFallback(member),
      display_name: member.huya_nick || member.display_name || member.username || '牛牛居民',
      huya_bound: !!member.huya_uid,
      huya_nick: member.huya_nick || '',
      home_star: null,
      passed_levels: [],
      highest_level: null,
      highest_certificate: '',
      badges: []
    };
    R.exporting = true;
    R.msg = '正在绘制居民身份证 PNG…';
    R.msgTone = 'info';
    var seq = R.seq;
    renderMeContent();

    function drawCard(avatarImg) {
      if (seq !== R.seq) return;
      try {
        var W = 900;
        var H = 540;
        var dpr = 2;
        var canvas = document.createElement('canvas');
        canvas.width = W * dpr;
        canvas.height = H * dpr;
        var ctx = canvas.getContext('2d');
        ctx.scale(dpr, dpr);

        var sans = getComputedStyle(document.body).fontFamily || 'system-ui, -apple-system, sans-serif';
        var accent = safeHexAccent(profile.home_star && profile.home_star.accent_color);
        var residentNo = String(profile.resident_no || residentNoFallback(member) || 'NN-000000');
        var displayName = String(profile.display_name || member.display_name || member.username || '牛牛居民');
        var badges = Array.isArray(profile.badges) ? profile.badges : [];

        // Outer ambient frame
        ctx.fillStyle = '#F4F4F6';
        ctx.fillRect(0, 0, W, H);

        // Card shell
        var pad = 22;
        var cardW = W - pad * 2;
        var cardH = H - pad * 2;
        canvasRoundRect(ctx, pad, pad, cardW, cardH, 24);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.strokeStyle = '#E4E4E7';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Clipped header gradient band
        ctx.save();
        canvasRoundRect(ctx, pad, pad, cardW, cardH, 24);
        ctx.clip();

        var headH = 112;
        var grad = ctx.createLinearGradient(pad, pad, pad + cardW, pad + headH);
        grad.addColorStop(0, '#18181B');
        grad.addColorStop(0.62, '#27272A');
        grad.addColorStop(1, accent);
        ctx.fillStyle = grad;
        ctx.fillRect(pad, pad, cardW, headH);

        // Subtle accent stripe under header
        ctx.fillStyle = accent;
        ctx.fillRect(pad, pad + headH - 4, cardW, 4);

        // Subtle geometric orbit rings on top-right
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(W - pad - 54, pad + 34, 72, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(W - pad - 54, pad + 34, 46, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Header text
        ctx.fillStyle = 'rgba(255,255,255,0.78)';
        ctx.font = '700 13px ' + sans;
        ctx.fillText('NIUNIU COSMOS RESIDENT ID', pad + 34, pad + 44);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 22px ' + sans;
        ctx.fillText('牛牛宇宙居民身份证', pad + 34, pad + 80);

        ctx.textAlign = 'right';
        ctx.fillStyle = 'rgba(255,255,255,0.76)';
        ctx.font = '600 12px ' + sans;
        ctx.fillText('RESIDENT NO.', W - pad - 34, pad + 42);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 26px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
        ctx.fillText(residentNo, W - pad - 34, pad + 80);
        ctx.textAlign = 'left';

        // Avatar circle
        var avCx = pad + 88;
        var avCy = pad + headH + 86;
        var avR = 52;
        ctx.save();
        ctx.beginPath();
        ctx.arc(avCx, avCy, avR + 4, 0, Math.PI * 2);
        ctx.fillStyle = accent;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(avCx, avCy, avR, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();
        if (avatarImg && avatarImg.naturalWidth > 0 && avatarImg.naturalHeight > 0) {
          var sw = avatarImg.naturalWidth;
          var sh = avatarImg.naturalHeight;
          var side = Math.min(sw, sh);
          var sx = (sw - side) / 2;
          var sy = (sh - side) / 2;
          ctx.drawImage(avatarImg, sx, sy, side, side, avCx - avR, avCy - avR, avR * 2, avR * 2);
        } else {
          ctx.fillStyle = '#F4F4F5';
          ctx.fillRect(avCx - avR, avCy - avR, avR * 2, avR * 2);
          ctx.fillStyle = '#18181B';
          ctx.font = '800 40px ' + sans;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(firstChar(displayName), avCx, avCy + 2);
          ctx.textAlign = 'left';
          ctx.textBaseline = 'alphabetic';
        }
        ctx.restore();

        // Name & verification line
        var infoX = pad + 168;
        var nameY = pad + headH + 66;
        ctx.fillStyle = '#09090B';
        ctx.font = '800 30px ' + sans;
        ctx.fillText(truncText(ctx, displayName, 410), infoX, nameY);

        var verifyTxt = profile.huya_bound
          ? ('已认证虎牙 · ' + (profile.huya_nick || displayName))
          : '水友账号居民 · 未绑定虎牙';
        ctx.fillStyle = profile.huya_bound ? '#047857' : '#52525B';
        ctx.font = '600 14px ' + sans;
        ctx.fillText(truncText(ctx, verifyTxt, 410), infoX, nameY + 28);

        // Home Star pill
        var starTxt = profile.home_star
          ? ('主星星球 · ' + profile.home_star.name + (profile.home_star.badge_name ? (' (' + profile.home_star.badge_name + ')') : ''))
          : '主星星球 · 宇宙漫游中';
        ctx.font = '700 14px ' + sans;
        var starPillW = Math.min(410, ctx.measureText(starTxt).width + 30);
        canvasRoundRect(ctx, infoX, nameY + 44, starPillW, 32, 16);
        ctx.fillStyle = '#F4F4F5';
        ctx.fill();
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#18181B';
        ctx.fillText(truncText(ctx, starTxt, starPillW - 24), infoX + 15, nameY + 65);

        // Right-side certificate stamp
        var stampW = 216;
        var stampH = 112;
        var stampX = W - pad - 34 - stampW;
        var stampY = pad + headH + 34;
        canvasRoundRect(ctx, stampX, stampY, stampW, stampH, 16);
        ctx.fillStyle = profile.highest_certificate ? '#FFF7ED' : '#F8FAFC';
        ctx.fill();
        ctx.strokeStyle = profile.highest_certificate ? accent : '#CBD5E1';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = profile.highest_certificate ? '#9A3412' : '#64748B';
        ctx.font = '700 11px ' + sans;
        ctx.fillText('CERTIFICATION STAMP', stampX + 16, stampY + 26);

        ctx.fillStyle = '#09090B';
        ctx.font = '800 17px ' + sans;
        ctx.fillText(truncText(ctx, profile.highest_certificate || '待认证居民', stampW - 32), stampX + 16, stampY + 58);

        ctx.fillStyle = '#52525B';
        ctx.font = '600 12px ' + sans;
        var passedCnt = Array.isArray(profile.passed_levels) ? profile.passed_levels.length : 0;
        ctx.fillText(passedCnt > 0 ? ('已通过 ' + passedCnt + ' 阶认证考试') : '前往 /exam 参与居民认证', stampX + 16, stampY + 86);

        // Divider before badges row
        var badgeSecY = pad + headH + 178;
        ctx.strokeStyle = '#E4E4E7';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(pad + 34, badgeSecY);
        ctx.lineTo(W - pad - 34, badgeSecY);
        ctx.stroke();

        ctx.fillStyle = '#71717A';
        ctx.font = '700 12px ' + sans;
        ctx.fillText('UNLOCKED BADGES · 已解锁纪念勋章 (' + badges.length + ')', pad + 34, badgeSecY + 28);

        var bx = pad + 34;
        var by = badgeSecY + 44;
        var maxBx = W - pad - 34;
        if (!badges.length) {
          ctx.fillStyle = '#71717A';
          ctx.font = '500 14px ' + sans;
          ctx.fillText('暂未解锁纪念勋章 · 完成居民认证考试或在牛币商城兑换即可收集', bx, by + 24);
        } else {
          ctx.font = '700 13px ' + sans;
          for (var i = 0; i < badges.length && i < 6; i++) {
            var bg = badges[i];
            var label = (bg.icon ? (bg.icon + ' ') : '') + (bg.name || bg.id);
            var tw = Math.min(180, ctx.measureText(label).width + 26);
            if (bx + tw > maxBx) {
              if (i < badges.length) {
                var moreTxt = '+' + (badges.length - i);
                var mw = ctx.measureText(moreTxt).width + 20;
                if (bx + mw <= maxBx) {
                  canvasRoundRect(ctx, bx, by, mw, 34, 17);
                  ctx.fillStyle = '#F4F4F5';
                  ctx.fill();
                  ctx.fillStyle = '#52525B';
                  ctx.fillText(moreTxt, bx + 10, by + 22);
                }
              }
              break;
            }
            canvasRoundRect(ctx, bx, by, tw, 34, 17);
            ctx.fillStyle = bg.obtain_type === 'exam' ? '#FFF7ED' : '#F4F4F5';
            ctx.fill();
            ctx.strokeStyle = bg.obtain_type === 'exam' ? accent : '#D4D4D8';
            ctx.lineWidth = 1.2;
            ctx.stroke();
            ctx.fillStyle = '#18181B';
            ctx.fillText(truncText(ctx, label, tw - 18), bx + 13, by + 22);
            bx += tw + 10;
          }
        }

        // Footer
        var footY = H - pad - 34;
        ctx.strokeStyle = '#F4F4F5';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(pad + 34, footY - 26);
        ctx.lineTo(W - pad - 34, footY - 26);
        ctx.stroke();

        ctx.fillStyle = '#52525B';
        ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
        ctx.fillText('nncm.top  ·  NIUNIU COSMOS', pad + 34, footY);

        ctx.textAlign = 'right';
        ctx.fillStyle = '#71717A';
        ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
        ctx.fillText('ISSUED ' + fmtShYMD(Date.now()) + '  ·  ' + residentNo, W - pad - 34, footY);
        ctx.textAlign = 'left';

        var triggerDownload = function (href, revoke) {
          var a = document.createElement('a');
          a.href = href;
          a.download = 'nncm-resident-' + residentNo + '.png';
          document.body.appendChild(a);
          a.click();
          setTimeout(function () {
            if (a.parentNode) a.parentNode.removeChild(a);
            if (revoke) URL.revokeObjectURL(href);
          }, 1500);
          R.exporting = false;
          R.msg = '已导出居民身份证 PNG（' + residentNo + '）';
          R.msgTone = 'ok';
          if (state.route.name === 'me') renderMeContent();
        };

        if (canvas.toBlob) {
          canvas.toBlob(function (blob) {
            if (blob) triggerDownload(URL.createObjectURL(blob), true);
            else triggerDownload(canvas.toDataURL('image/png'), false);
          }, 'image/png');
        } else {
          triggerDownload(canvas.toDataURL('image/png'), false);
        }
      } catch (err) {
        R.exporting = false;
        R.msg = '导出失败：' + (err && err.message ? err.message : 'Canvas 渲染异常');
        R.msgTone = 'err';
        if (state.route.name === 'me') renderMeContent();
      }
    }

    var avatarSrc = profile.huya_bound ? safeCanvasAvatarUrl(member.huya_avatar) : '';
    if (!avatarSrc) {
      drawCard(null);
      return;
    }
    var settled = false;
    var img = new Image();
    img.crossOrigin = 'anonymous';
    var timer = setTimeout(function () {
      if (settled) return;
      settled = true;
      drawCard(null);
    }, 3500);
    img.onload = function () {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      drawCard(img);
    };
    img.onerror = function () {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      drawCard(null);
    };
    img.src = avatarSrc;
  }
  function renderMeResidentCardHTML(member) {
    var R = state.me.resident;
    var profile = R.profile;
    var residentNo = (profile && profile.resident_no) || residentNoFallback(member) || 'NN-000000';
    var displayName = (profile && profile.display_name) || member.huya_nick || member.display_name || member.username || '牛牛居民';
    var homeStar = profile && profile.home_star ? profile.home_star : null;
    var accent = safeHexAccent(homeStar && homeStar.accent_color);
    var certText = (profile && profile.highest_certificate) || '';
    var badges = (profile && Array.isArray(profile.badges)) ? profile.badges : [];
    var stars = Array.isArray(R.stars) ? R.stars : [];
    var currentSlug = R.draftStar != null ? R.draftStar : (homeStar ? homeStar.slug : String(member.home_star_slug || ''));

    var starOptions = '<option value="">未选择（宇宙漫游中）</option>' + stars.map(function (s) {
      var label = s.name + (s.badge_name ? (' · ' + s.badge_name) : '');
      return '<option value="' + esc(s.slug) + '"' + (currentSlug === s.slug ? ' selected' : '') + '>' + esc(label) + '</option>';
    }).join('');

    var badgePillsHTML = badges.length
      ? badges.map(function (bg) {
          return '<span class="me-res-badge' + (bg.obtain_type === 'exam' ? ' is-exam' : '') + (bg.equipped ? ' is-equipped' : '') + '" title="' + esc(bg.subtitle || bg.name) + '">' +
            '<span class="me-res-badge-ic" aria-hidden="true">' + badgeIconSvg(bg) + '</span>' +
            '<span>' + esc(bg.name) + '</span>' +
            (bg.equipped ? '<em class="me-res-badge-eq">佩戴中</em>' : '') +
          '</span>';
        }).join('')
      : '<span class="me-res-badge-empty">暂未解锁纪念勋章 · <a href="/exam">去参加居民认证考试 ↗</a></span>';

    var certHTML = certText
      ? '<span class="me-res-cert-stamp">' + esc(certText) + '</span>'
      : '<a class="me-res-cert-link" href="/exam">待认证 · 去考试 ↗</a>';

    return '<section class="card me-resident-card" style="--res-accent:' + esc(accent) + '">' +
      '<div class="me-res-banner">' +
        '<div class="me-res-banner-left">' +
          '<span class="me-res-kicker mono">NIUNIU COSMOS RESIDENT ID</span>' +
          '<h2 class="me-res-title">我的牛牛宇宙居民身份证</h2>' +
        '</div>' +
        '<div class="me-res-no-box">' +
          '<span class="me-res-no-label mono">RESIDENT NO.</span>' +
          '<strong class="me-res-no mono">' + esc(residentNo) + '</strong>' +
        '</div>' +
      '</div>' +
      '<div class="me-res-body">' +
        '<div class="me-res-identity">' +
          avatarHTML(member.huya_avatar, displayName, 'av-64', false, member.cosmetics) +
          '<div class="me-res-meta">' +
            '<div class="me-res-name">' + esc(displayName) + (member.huya_uid ? verifiedDotHTML(true) : '') + '</div>' +
            '<div class="me-res-tags">' +
              '<span class="me-res-pill ' + (member.huya_uid ? 'is-bound' : 'is-unbound') + '">' + (member.huya_uid ? ('已绑定虎牙 · ' + esc(member.huya_nick || displayName)) : '未绑定虎牙') + '</span>' +
              '<span class="me-res-pill is-star">' + (homeStar ? ('主星 · ' + esc(homeStar.name) + (homeStar.badge_name ? (' (' + esc(homeStar.badge_name) + ')') : '')) : '主星 · 未设置') + '</span>' +
            '</div>' +
          '</div>' +
          '<div class="me-res-cert">' +
            '<span class="me-res-cert-k mono">最高认证印章</span>' +
            certHTML +
          '</div>' +
        '</div>' +
        '<div class="me-res-badges-wrap">' +
          '<div class="me-res-badges-head">' +
            '<span class="me-res-sub-k">已解锁纪念勋章（' + badges.length + '）</span>' +
            '<a class="me-res-inline-link" href="/wallet">在牛币中心佩戴与查看 ↗</a>' +
          '</div>' +
          '<div class="me-res-badges">' + badgePillsHTML + '</div>' +
        '</div>' +
        '<div class="me-res-controls">' +
          '<div class="me-res-star-picker">' +
            '<label class="me-res-picker-label" for="meHomeStarSelect">选择我的主星主播</label>' +
            '<div class="me-res-picker-row">' +
              '<select id="meHomeStarSelect" class="me-res-select"' + (R.saving || R.loading ? ' disabled' : '') + '>' + starOptions + '</select>' +
              '<button type="button" class="btn btn-ink btn-sm" data-action="me-save-star"' + (R.saving || R.loading ? ' disabled' : '') + '>' + (R.saving ? '保存中…' : '保存主星') + '</button>' +
            '</div>' +
          '</div>' +
          '<div class="me-res-actions">' +
            '<button type="button" class="btn btn-ghost btn-sm" data-action="me-export-id"' + (R.exporting ? ' disabled' : '') + '>' + (R.exporting ? '正在生成 PNG…' : '导出居民身份证 (PNG)') + '</button>' +
            '<a class="btn btn-ghost btn-sm" href="/exam">居民认证考试 ↗</a>' +
          '</div>' +
        '</div>' +
        (R.error ? '<div class="me-msg is-err">' + esc(R.error) + '</div>' : '') +
        (R.msg ? '<div class="me-msg is-' + esc(R.msgTone || 'info') + '">' + esc(R.msg) + '</div>' : '') +
      '</div>' +
    '</section>';
  }
  function maybeVerifyMeBindOnFocus() {
    var B = state.me.bind;
    if (document.hidden || document.visibilityState === 'hidden') return;
    if (state.route.name !== 'me' || !B.polling || !B.codeText || B.verifying) return;
    var now = Date.now();
    if (B.lastVerifyAt && (now - B.lastVerifyAt) < ME_BIND_FOCUS_COOLDOWN_MS) return;
    verifyMeBind(true);
  }
  function copyTextWithFallback(txt, onOk, onErr) {
    function fallbackCopy() {
      try {
        var ta = document.createElement('textarea');
        ta.value = txt;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        ta.style.top = '0';
        document.body.appendChild(ta);
        if (ta.select) ta.select();
        if (ta.setSelectionRange) { try { ta.setSelectionRange(0, txt.length); } catch (e) {} }
        var ok = typeof document.execCommand === 'function' && document.execCommand('copy');
        if (ta.parentNode && ta.parentNode.removeChild) ta.parentNode.removeChild(ta);
        else if (document.body && document.body.removeChild) document.body.removeChild(ta);
        if (ok) onOk();
        else onErr();
      } catch (e) {
        onErr();
      }
    }
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      Promise.resolve(navigator.clipboard.writeText(txt)).then(onOk).catch(fallbackCopy);
    } else {
      fallbackCopy();
    }
  }
  function mePreviewText(vis, profPub) {
    var lbTxt = vis === 'public'
      ? '完整公开虎牙昵称与头像'
      : (vis === 'masked' ? '显示脱敏昵称（如 欧***神）' : '匿名占位（神秘水友 #名次）');
    var srTxt;
    if (!profPub) {
      srTxt = '仅自己可见，他人不可检索（公屏显示为神秘水友）';
    } else if (vis === 'public') {
      srTxt = '他人可搜到你的弹幕、完整真名、头像与个人档案';
    } else if (vis === 'masked') {
      srTxt = '他人可搜到你的弹幕，但仅显示脱敏昵称、不可点进档案';
    } else {
      srTxt = '他人可搜到你的弹幕内容，但作者显示为神秘水友、不可点进档案';
    }
    return '榜单与昵称：' + lbTxt + ' · 检索与弹幕流：' + srTxt;
  }
  function startMeBind() {
    var B = state.me.bind;
    if (B.loading) return;
    stopMeBindTimers();
    B.loading = true; B.msg = ''; B.msgTone = '';
    renderMeContent();
    fetch('/api/member/huya/bind/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({})
    })
      .then(function (r) { return r.json().then(function (j) { return { status: r.status, body: j }; }); })
      .then(function (res) {
        B.loading = false;
        if (res.status >= 400 || !res.body || !res.body.code_text) {
          B.msg = (res.body && res.body.error) || ('生成暗号失败 (HTTP ' + res.status + ')');
          B.msgTone = 'err';
          renderMeContent();
          return;
        }
        B.code = res.body.code || '';
        B.codeText = res.body.code_text || ('牛牛暗号 ' + B.code);
        B.expiresAt = num(res.body.expires_at) || (Date.now() + 300000);
        B.rooms = Array.isArray(res.body.rooms) ? res.body.rooms : [];
        B.collectorDegraded = !!res.body.collector_degraded;
        B.msg = '已生成专属汉字暗号，请复制后前往任意牛牛直播间发送弹幕，发送后等待几秒自动核验（采用纯汉字规避虎牙数字过滤）。';
        B.msgTone = 'info';
        B.pollCount = 0;
        B.polling = true;
        B.countdownTimer = setInterval(function () {
          if (document.hidden) return;
          var el = document.getElementById('meBindCountdown');
          if (!el) return;
          var left = Math.max(0, Math.ceil((B.expiresAt - Date.now()) / 1000));
          var mm = Math.floor(left / 60), ss = left % 60;
          el.textContent = left > 0 ? (pad2(mm) + ':' + pad2(ss)) : '已过期';
          if (left <= 0) {
            stopMeBindTimers();
            B.msg = '认证暗号已过期，请重新生成。';
            B.msgTone = 'warn';
            if (state.route.name === 'me') renderMeContent();
          }
        }, 1000);
        B.pollTimer = setInterval(function () {
          if (document.hidden) return;
          if (state.route.name !== 'me' || B.pollCount >= 60) {
            stopMeBindTimers();
            if (state.route.name === 'me') renderMeContent();
            return;
          }
          B.pollCount++;
          verifyMeBind(true);
        }, ME_BIND_POLL_MS);
        renderMeContent();
      })
      .catch(function (err) {
        B.loading = false;
        B.msg = '网络错误：' + ((err && err.message) || '请稍后重试');
        B.msgTone = 'err';
        renderMeContent();
      });
  }
  function verifyMeBind(silent) {
    var B = state.me.bind;
    if (B.verifying) return;
    B.verifying = true;
    B.lastVerifyAt = Date.now();
    if (!silent) { B.msg = '正在核验弹幕…'; B.msgTone = 'info'; renderMeContent(); }
    fetch('/api/member/huya/bind/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({})
    })
      .then(function (r) { return r.json().then(function (j) { return { status: r.status, body: j }; }); })
      .then(function (res) {
        B.verifying = false;
        var j = res.body || {};
        if (res.status === 429) {
          stopMeBindTimers();
          B.msg = (j && j.error)
            ? (j.error + '（已暂停自动轮询，请稍候手动点击验证）')
            : '核验过于频繁，已暂停自动轮询，请稍候片刻再手动点击验证。';
          B.msgTone = 'warn';
          if (state.route.name === 'me') renderMeContent();
          return;
        }
        if (res.status === 409) {
          stopMeBindTimers();
          B.msg = j.error || '该虎牙账号已被其他水友绑定。';
          B.msgTone = 'err';
          if (state.route.name === 'me') renderMeContent();
          return;
        }
        if (res.status >= 400) {
          if (!silent) {
            B.msg = j.error || ('核验失败 (HTTP ' + res.status + ')');
            B.msgTone = 'err';
            if (state.route.name === 'me') renderMeContent();
          }
          return;
        }
        if (j.status === 'bound') {
          stopMeBindTimers();
          B.code = ''; B.codeText = ''; B.msg = '绑定成功！正在加载你的专属账本…'; B.msgTone = 'ok';
          if (window.NNMemberUI && window.NNMemberUI.refresh) {
            Promise.resolve(window.NNMemberUI.refresh()).then(function () {
              state.me.key = '';
              loadMeLedger(true);
            });
          } else {
            state.me.key = '';
            loadMeLedger(true);
          }
          return;
        }
        if (j.status === 'expired') {
          stopMeBindTimers();
          B.msg = '口令已过期，请点击重新生成 6 位认证口令。';
          B.msgTone = 'warn';
          if (state.route.name === 'me') renderMeContent();
          return;
        }
        // status === 'pending' (HTTP 200)
        if (!silent) {
          B.msg = '暂未检测到该认证弹幕，虎牙弹幕入库通常需 3–15 秒，请稍候再试。';
          B.msgTone = 'info';
          if (state.route.name === 'me') renderMeContent();
        } else {
          var stEl = document.getElementById('meBindPollStatus');
          if (stEl) stEl.textContent = '自动检测中（第 ' + B.pollCount + ' / 60 次）· 发完切回本页会立刻核验…';
        }
      })
      .catch(function () {
        B.verifying = false;
        if (!silent) {
          B.msg = '核验请求失败，请检查网络后重试。';
          B.msgTone = 'err';
          if (state.route.name === 'me') renderMeContent();
        }
      });
  }
  function unbindMeHuya() {
    var pw = window.prompt('请输入当前水友账号密码以确认解绑虎牙：');
    if (!pw) return;
    fetch('/api/member/huya/unbind', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ password: pw })
    })
      .then(function (r) { return r.json().then(function (j) { return { status: r.status, body: j }; }); })
      .then(function (res) {
        if (res.status >= 400 || !res.body || !res.body.ok) {
          window.alert((res.body && res.body.error) || '解绑失败，请确认密码是否正确。');
          return;
        }
        resetMeBind();
        state.me.privacy.msg = '';
        state.me.privacy.msgTone = '';
        invalidateAuthDependentCaches();
        if (window.NNMemberUI && window.NNMemberUI.refresh) window.NNMemberUI.refresh();
        else renderMeContent();
      })
      .catch(function () { window.alert('网络错误，解绑失败。'); });
  }
  function saveMePrivacy(nextVis, nextProfPub) {
    var P = state.me.privacy;
    if (P.saving) return;
    P.saving = true; P.msg = '正在保存隐私设置…'; P.msgTone = 'info';
    renderMeContent();
    fetch('/api/member/privacy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ leaderboard_visibility: nextVis, profile_public: nextProfPub ? 1 : 0 })
    })
      .then(function (r) { return r.json().then(function (j) { return { status: r.status, body: j }; }); })
      .then(function (res) {
        P.saving = false;
        if (res.status >= 400 || !res.body || !res.body.ok) {
          P.msg = (res.body && res.body.error) || '保存失败，请稍后重试';
          P.msgTone = 'err';
          renderMeContent();
          return;
        }
        P.msg = '隐私设置已实时生效！';
        P.msgTone = 'ok';
        invalidateAuthDependentCaches();
        function applyFallbackMember() {
          if (state.memberAuth && state.memberAuth.member) {
            var cloned = Object.assign({}, state.memberAuth.member, {
              leaderboard_visibility: nextVis,
              profile_public: nextProfPub ? 1 : 0
            });
            handleMemberAuthChange(Object.assign({}, state.memberAuth, { member: cloned }));
          } else {
            renderMeContent();
          }
        }
        if (window.NNMemberUI && typeof window.NNMemberUI.refresh === 'function') {
          Promise.resolve(window.NNMemberUI.refresh()).then(function () {
            if (state.memberAuth && state.memberAuth.member &&
                (state.memberAuth.member.leaderboard_visibility !== nextVis ||
                 !!num(state.memberAuth.member.profile_public) !== !!nextProfPub)) {
              applyFallbackMember();
            } else {
              renderMeContent();
            }
          }).catch(function () {
            applyFallbackMember();
          });
        } else {
          applyFallbackMember();
        }
      })
      .catch(function () {
        P.saving = false;
        P.msg = '网络错误，保存失败';
        P.msgTone = 'err';
        renderMeContent();
      });
  }
  function loadMeLedger(force) {
    var M = state.me;
    var key = 'me|' + M.range;
    if (!force && M.key === key && (M.data || M.loading)) { renderMeContent(); return; }
    var seq = ++M.seq;
    M.key = key; M.loading = true; M.error = '';
    setProgress(true);
    renderMeContent();
    fetch('/api/member/ledger?range=' + encodeURIComponent(M.range), { cache: 'no-store', headers: { Accept: 'application/json' } })
      .then(function (r) {
        if (r.status === 401 || r.status === 400) return r.json().catch(function () { return {}; }).then(function (j) { var e = new Error(j.error || '请先登录并绑定虎牙'); e.status = r.status; throw e; });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (data) {
        if (seq !== M.seq) return;
        M.loading = false; M.error = ''; M.data = data;
        setProgress(false);
        if (state.route.name === 'me') renderMeContent();
      })
      .catch(function (err) {
        if (seq !== M.seq) return;
        M.loading = false; M.error = (err && err.message) ? err.message : '加载账本失败';
        setProgress(false);
        if (state.route.name === 'me') renderMeContent();
      });
  }
  function renderMeContent() {
    var content = document.getElementById('content');
    if (!content || state.route.name !== 'me') return;
    var auth = state.memberAuth || {};
    var member = auth.member || null;
    if (!auth.logged_in || !member) {
      content.innerHTML =
        '<section class="card me-auth-card">' +
          '<div class="p403-ic" aria-hidden="true">' + IC.user + '</div>' +
          '<h2 class="me-auth-t">登录后查看你的专属数据账本</h2>' +
          '<p class="me-auth-s">零手机号注册，无需短信验证。绑定虎牙后即可私密查看近 30 天跨房弹幕、送礼、盲盒回报率与实付盈亏，并自主控制是否在公共榜单与检索中公开。</p>' +
          '<div class="me-auth-acts">' +
            '<button type="button" class="btn btn-ink" data-action="open-member-login">登录 / 注册水友账号</button>' +
            '<button type="button" class="btn btn-ghost" data-action="open-member-reset">用虎牙弹幕找回密码</button>' +
          '</div>' +
        '</section>';
      return;
    }
    if (!member.huya_uid) {
      var B = state.me.bind;
      var roomsHTML = (B.rooms || []).map(function (rm) {
        var isLive = rm.live_status === 'ON';
        return '<a class="me-room-card' + (isLive ? ' is-live' : '') + '" href="https://www.huya.com/' + encodeURIComponent(rm.room_id) + '" target="_blank" rel="noopener noreferrer">' +
          '<span class="me-room-dot' + (isLive ? ' is-live' : '') + '" aria-hidden="true"></span>' +
          '<span class="me-room-name">' + esc(rm.nick || rm.room_id) + '</span>' +
          '<span class="me-room-st">' + (isLive ? '直播中' : '可发送') + ' ↗</span>' +
        '</a>';
      }).join('');
      var leftSec = B.expiresAt ? Math.max(0, Math.ceil((B.expiresAt - Date.now()) / 1000)) : 0;
      var leftStr = pad2(Math.floor(leftSec / 60)) + ':' + pad2(leftSec % 60);
      content.innerHTML =
        renderMeResidentCardHTML(member) +
        '<section class="card me-bind-card">' +
          '<div class="me-bind-head">' +
            '<div><h2 class="me-sec-t">第一步：绑定你的虎牙账号</h2>' +
            '<p class="me-sec-s">当前账号：<strong class="mono">' + esc(member.username) + '</strong> · 无需密码与手机号，只需在任意牛牛直播间发送一条专属汉字暗号弹幕。</p></div>' +
            '<button type="button" class="btn btn-ghost btn-sm" data-action="open-member-delete">注销账号</button>' +
          '</div>' +
          (B.collectorDegraded ? '<div class="me-warn-bar">提示：实时采集服务当前有短暂延迟，认证弹幕可能需要稍久才能入库。</div>' : '') +
          (B.msg ? '<div class="me-msg is-' + esc(B.msgTone || 'info') + '">' + esc(B.msg) + '</div>' : '') +
          (!B.codeText
            ? '<div class="me-bind-cta"><button type="button" class="btn btn-ink" data-action="me-bind-start"' + (B.loading ? ' disabled' : '') + '>' + (B.loading ? '正在生成…' : '生成专属汉字暗号') + '</button></div>'
            : '<div class="me-code-panel">' +
                '<div class="me-code-box">' +
                  '<span class="me-code-txt mono" id="meBindCodeText">' + esc(B.codeText) + '</span>' +
                  '<button type="button" class="btn btn-sm btn-ghost" data-action="me-bind-copy">复制暗号</button>' +
                '</div>' +
                '<div class="me-code-meta mono">有效倒计时：<strong id="meBindCountdown">' + leftStr + '</strong>' + (B.polling ? ' · <span id="meBindPollStatus">自动检测中…</span>' : '') + '</div>' +
                (roomsHTML ? '<div class="me-room-label">选择任意直播间发送整条弹幕（绿点为当前开播）：</div><div class="me-room-grid">' + roomsHTML + '</div>' : '') +
                '<div class="me-bind-acts">' +
                  '<button type="button" class="btn btn-ink" data-action="me-bind-verify"' + (B.verifying ? ' disabled' : '') + '>' + (B.verifying ? '正在核验…' : '我已发送弹幕，立即验证') + '</button>' +
                  '<button type="button" class="btn btn-ghost btn-sm" data-action="me-bind-start"' + (B.loading ? ' disabled' : '') + '>重新生成暗号</button>' +
                '</div>' +
              '</div>') +
        '</section>';
      return;
    }

    // Bound state: Header + Privacy Panel + 30-day Personal Ledger
    var vis = member.leaderboard_visibility || 'anonymous';
    var profPub = !!num(member.profile_public);
    var P = state.me.privacy;
    var visBtns = [
      ['anonymous', '匿名占位（默认）'],
      ['masked', '脱敏展示'],
      ['public', '完整公开']
    ].map(function (v) {
      return '<button type="button" class="me-seg-btn' + (vis === v[0] ? ' is-on' : '') + '" data-action="me-vis" data-val="' + v[0] + '"' + (P.saving ? ' disabled' : '') + '>' + v[1] + '</button>';
    }).join('');
    var boundDate = member.bound_at ? fmtDTShort(member.bound_at) : '已认证';

    var heroHTML =
      '<section class="card me-hero">' +
        '<div class="me-hero-who">' +
          avatarHTML(member.huya_avatar, member.huya_nick || member.username, 'av-64',false,member.cosmetics) +
          '<div class="me-hero-id">' +
            '<div class="me-hero-name'+cosmeticClass(member.cosmetics,'nickname')+'">' + esc(member.huya_nick || member.username) + verifiedDotHTML(true) + '</div>' +
            '<div class="me-hero-sub mono">虎牙 UID ' + esc(member.huya_uid) + ' · 账号 ' + esc(member.username) + ' · 绑定于 ' + esc(boundDate) + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="me-hero-acts">' +
          '<button type="button" class="btn btn-ink btn-sm" data-action="view-user" data-uid="' + esc(member.huya_uid) + '" data-nick="' + esc(member.huya_nick || member.username) + '" data-avatar="' + esc(safeAvatar(member.huya_avatar)) + '" data-range="' + esc(state.me.range || '30d') + '">搜我的全部弹幕 &amp; 明细</button>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-action="reload-me">刷新账本</button>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-action="me-unbind">解绑虎牙</button>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-action="open-member-delete">注销账号</button>' +
        '</div>' +
      '</section>';

    var privacyHTML =
      '<section class="card me-privacy-card">' +
        '<div class="me-privacy-head">' +
          '<div><h2 class="me-sec-t">实时隐私与公开控制</h2><p class="me-sec-s">所有变更立即生效，并同步更新全站榜单、搜索与实时互动流。</p></div>' +
          (P.msg ? '<span class="me-msg-inline is-' + esc(P.msgTone || 'info') + '">' + esc(P.msg) + '</span>' : '') +
        '</div>' +
        '<div class="me-privacy-grid">' +
          '<div class="me-priv-item">' +
            '<div class="me-priv-k">榜单与昵称展示方式</div>' +
            '<div class="me-seg" role="group" aria-label="榜单与昵称展示方式">' + visBtns + '</div>' +
          '</div>' +
          '<div class="me-priv-item">' +
            '<div class="me-priv-k">允许他人检索弹幕与查看档案（与左侧昵称开关联动）</div>' +
            '<button type="button" class="me-switch' + (profPub ? ' is-on' : '') + '" role="switch" aria-checked="' + (profPub ? 'true' : 'false') + '" data-action="me-profile-toggle"' + (P.saving ? ' disabled' : '') + '>' +
              '<span class="me-switch-knob"></span>' +
              '<span class="me-switch-txt">' + (profPub ? '已开启：按左侧展示方式露出' : '已关闭（默认）：仅自己可见') + '</span>' +
            '</button>' +
          '</div>' +
        '</div>' +
        '<div class="me-preview-card"><span class="me-preview-tag">陌生人视角实时预览</span><span>' + esc(mePreviewText(vis, profPub)) + '</span></div>' +
      '</section>';

    var M = state.me;
    var rangeBtns = MODAL_RANGES.map(function (r) {
      return '<button type="button" class="seg-btn' + (M.range === r[0] ? ' is-on' : '') + '" data-action="me-range" data-range="' + r[0] + '">' + r[1] + '</button>';
    }).join('');

    var ledgerBody = '';
    if (M.loading && !M.data) {
      ledgerBody = '<div class="card" style="padding:36px 16px"><div class="pal-note" style="justify-content:center"><i class="spin" aria-hidden="true"></i>正在拉取你的专属 30 天账本…</div></div>';
    } else if (M.error) {
      ledgerBody = '<div class="card err-state"><span class="empty-ic">' + IC.alert + '</span><div class="err-t">账本加载失败</div><div class="err-s">' + esc(M.error) + '</div><div class="err-actions"><button type="button" class="btn btn-ink btn-sm" data-action="reload-me">重试</button></div></div>';
    } else if (M.data) {
      var ud = M.data.user_detail || {};
      var cd = M.data.consumer_detail || {};
      var ust = ud.stats || {};
      var cst = cd.summary || {};
      var gifts = Array.isArray(ud.gifts) ? ud.gifts : [];
      var chats = Array.isArray(ud.chats) ? ud.chats : [];
      var rooms = Array.isArray(cd.rooms) ? cd.rooms : [];
      var rois = Array.isArray(cd.ticket_roi) ? cd.ticket_roi : [];
      var hasAny = num(ust.chat_count) > 0 || num(ust.gift_count) > 0 || num(cst.spend) > 0 || chats.length > 0 || gifts.length > 0;
      if (!hasAny) {
        ledgerBody = '<div class="card empty" style="padding:40px 18px"><span class="empty-ic">' + IC.inbox + '</span><div class="empty-t">所选时间范围内暂无互动记录</div><div class="empty-s">你在 10 间牛牛直播间的弹幕、送礼与盲盒记录会自动汇总到这里；可试试切换到「近30天」或「全部」。</div></div>';
      } else {
        var kpisHTML =
          '<div class="me-kpis">' +
            '<div class="card cs-kpi"><span class="cs-kpi-k">弹幕数量</span><span class="cs-kpi-v">' + fmtInt(ust.chat_count) + '</span><span class="cs-kpi-s">活跃 ' + fmtInt(cst.room_count || (ud.rooms || []).length) + ' 个房间</span></div>' +
            '<div class="card cs-kpi"><span class="cs-kpi-k">实付总投入</span><span class="cs-kpi-v">¥' + money(cst.spend != null ? cst.spend : ust.spend) + '</span><span class="cs-kpi-s">含盲盒门票 ¥' + money(cst.ticket_spend) + '</span></div>' +
            '<div class="card cs-kpi"><span class="cs-kpi-k">开出总产出</span><span class="cs-kpi-v" style="color:var(--accent-text)">¥' + money(cst.output != null ? cst.output : ust.amount) + '</span><span class="cs-kpi-s">含盲盒开出 ¥' + money(cst.prize_output) + '</span></div>' +
            '<div class="card cs-kpi"><span class="cs-kpi-k">净盈亏 / 回报率</span><span class="cs-kpi-v">' + fmtPnlHTML(cst.pnl) + '</span><span class="cs-kpi-s">盲盒回报率 ' + (cst.roi_pct != null ? (num(cst.roi_pct).toFixed(1) + '%') : '—') + '</span></div>' +
          '</div>';
        var dnaHTML = userDnaCardHTML(ud, { uid: member.huya_uid, nick: member.huya_nick || member.username, avatar: member.huya_avatar || '', range: M.range || '30d' });
        var tab = M.tab || 'rooms';
        if (tab === 'rooms' && !rooms.length && chats.length > 0 && !M._tabChosen) {
          tab = 'chats';
        }
        var tabBtns = [
          ['rooms', '跨房账单 (' + rooms.length + ')'],
          ['roi', '盲盒回报率 (' + rois.length + ')'],
          ['gifts', '最近送礼 (' + gifts.length + ')'],
          ['chats', '最近弹幕 (' + fmtInt(ust.chat_count || chats.length) + ')']
        ].map(function (t) {
          return '<button type="button" class="rk-mode' + (tab === t[0] ? ' is-on' : '') + '" data-action="me-tab" data-tab="' + t[0] + '">' + t[1] + '</button>';
        }).join('');
        var tabBody = '';
        if (tab === 'rooms') {
          tabBody = rooms.length
            ? ('<div class="table-scroll"><table class="tbl tbl-rank"><thead><tr><th>主播</th><th class="ta-r">投入</th><th class="ta-r">产出</th><th class="ta-r">盈亏</th></tr></thead><tbody>' +
               rooms.map(function (rm) {
                 return '<tr><td><a class="mtx-nick" href="#/room/' + encodeURIComponent(rm.room_id) + '">' + esc(rm.nick || rm.room_id) + '</a></td>' +
                   '<td class="ta-r mono">¥' + money(rm.spend) + '</td>' +
                   '<td class="ta-r mono">¥' + money(rm.output) + '</td>' +
                   '<td class="ta-r">' + fmtPnlHTML(rm.pnl) + '</td></tr>';
               }).join('') + '</tbody></table></div>')
            : panelEmpty(IC.gift, '暂无跨房送礼', '当前时间范围内暂无送礼账单');
        } else if (tab === 'roi') {
          tabBody = rois.length
            ? ('<div class="table-scroll"><table class="tbl tbl-rank"><thead><tr><th>活动门票</th><th class="ta-r">次数</th><th class="ta-r">投入</th><th class="ta-r">开出</th><th class="ta-r">回报率</th></tr></thead><tbody>' +
               rois.map(function (rt) {
                 var cnt = rt.ticket_count != null ? rt.ticket_count : rt.count;
                 return '<tr><td>' + esc(rt.name || rt.activity || '盲盒') + '</td>' +
                   '<td class="ta-r mono">' + fmtInt(cnt) + '</td>' +
                   '<td class="ta-r mono">¥' + money(rt.spend) + '</td>' +
                   '<td class="ta-r mono">¥' + money(rt.output) + '</td>' +
                   '<td class="ta-r mono">' + (rt.roi_pct != null ? (num(rt.roi_pct).toFixed(1) + '%') : '—') + '</td></tr>';
               }).join('') + '</tbody></table></div>')
            : panelEmpty(IC.gift, '暂无盲盒记录', '当前时间范围内暂无盲盒开奖数据');
        } else if (tab === 'gifts') {
          tabBody = gifts.length
            ? ('<ul class="um-list">' + gifts.map(function (gft) {
                var isT = gft.kind === 'ticket';
                return '<li><span class="um-time">' + esc(fmtMDHM(gft.ts)) + '</span><span class="um-detail">' + esc(gft.item_name || '礼物') + '<i>×' + fmtInt(gft.count) + '</i>' + (gft.room_nick ? ('<span class="um-room">' + esc(gft.room_nick) + '</span>') : '') + '</span><span class="um-amt' + (isT ? ' is-ticket' : '') + '">¥' + money(gft.amount) + '</span></li>';
              }).join('') + '</ul>')
            : panelEmpty(IC.gift, '暂无送礼明细', '当前时间范围内暂无送礼记录');
        } else {
          var chatFooter = (ud.has_more_chats || num(ust.chat_count) > chats.length)
            ? ('<div style="padding:10px 14px;text-align:center;border-top:1px solid var(--line-soft)"><button type="button" class="btn btn-ghost btn-sm" data-action="view-user" data-uid="' + esc(member.huya_uid) + '" data-nick="' + esc(member.huya_nick || member.username) + '" data-avatar="' + esc(safeAvatar(member.huya_avatar)) + '" data-range="' + esc(M.range || '30d') + '">共 ' + fmtInt(ust.chat_count) + ' 条弹幕 · 点击搜索关键词与翻页查看全部</button></div>')
            : '';
          tabBody = chats.length
            ? ('<ul class="um-list">' + chats.map(function (c) {
                return '<li><span class="um-time">' + esc(fmtMDHM(c.ts)) + '</span><span class="um-detail">' + esc(c.content || '') + (c.room_nick ? ('<span class="um-room">' + esc(c.room_nick) + '</span>') : '') + '</span></li>';
              }).join('') + '</ul>' + chatFooter)
            : panelEmpty(IC.message, '暂无弹幕记录', '当前时间范围内暂无弹幕记录');
        }
        ledgerBody = kpisHTML +
          (dnaHTML ? ('<div class="card" style="padding:14px 16px;margin-top:12px">' + dnaHTML + '</div>') : '') +
          '<section class="card cd-panel" style="margin-top:12px"><div class="cd-bar"><div class="rk-modes">' + tabBtns + '</div></div><div style="padding:6px 0">' + tabBody + '</div></section>';
      }
    }

    content.innerHTML = heroHTML + renderMeResidentCardHTML(member) + privacyHTML +
      '<div class="sec-head" style="margin-top:18px"><div class="sec-left"><span class="sec-idx mono">[ME]</span><h2>我的近 30 天个人账本</h2><span class="sec-en mono">PERSONAL LEDGER</span></div><div class="seg">' + rangeBtns + '</div></div>' +
      ledgerBody;
  }
  function refreshCurrentView() {
    var name = state.route && state.route.name;
    if (name === 'me') {
      var mUser = state.memberAuth && state.memberAuth.member;
      if (state.memberAuth && state.memberAuth.logged_in && mUser) {
        loadMeResidentProfile(true);
        if (mUser.huya_uid) loadMeLedger(true);
      } else {
        renderMeContent();
      }
    } else if (name === 'highlights') {
      loadHighlights(true);
    } else if (name === 'arena') {
      loadArenaPk(true);
      loadArenaAttendance(true);
    } else if (name === 'gifters') {
      loadConsumers(true);
    } else if (name === 'gifter') {
      loadConsumerDetail(state.route.uid, true);
    } else if (name === 'digest') {
      loadDigest(state.digest.date || fmtShYMD(Date.now()), true);
    } else {
      loadData({ force: true, reason: 'manual' });
      if (name === 'overview' && state.overviewTab === 'gifters') {
        loadUniverseGifters(true);
      }
    }
  }
  function onRouteChange() {
    var r = parseHash();
    if (r.name === state.route.name && (r.name !== 'room' || r.id === state.route.id) && (r.name !== 'gifter' || r.uid === state.route.uid)) return;
    state.route = r;
    closePalette(true);
    closeUserModal(true);
    closeChatModal(true);
    closeReplayModal(true);
    resetRoomSearch();
    hideChartTip();
    mountRoute();
    window.scrollTo(0, 0);
  }

  /* ============================================================
     global events
     ============================================================ */
  function onClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var ov = t.closest('.overlay');
    if (ov && t === ov) {
      if (ov.dataset.overlay === 'palette') { closePalette(); return; }
      if (ov.dataset.overlay === 'modal') { closeUserModal(); return; }
      if (ov.dataset.overlay === 'chat-modal') { closeChatModal(); return; }
      if (ov.dataset.overlay === 'replay-modal') { closeReplayModal(); return; }
      return;
    }
    // portal dropdown outside click
    var portalPanel = document.getElementById('dcPortalPanel');
    var portalBtn = document.getElementById('dcPortalBtn');
    if (portalPanel && !portalPanel.hidden && !t.closest('#dcPortalWrap')) {
      portalPanel.hidden = true;
      if (portalBtn) portalBtn.setAttribute('aria-expanded', 'false');
    }
    // popover outside click
    if (state.popover && !t.closest('.fsec-time')) closePopover(false);
    var actEl = t.closest('[data-action]');
    if (!actEl) {
      var bk = t.closest('.bucket');
      if (bk && bk.closest('[data-chart]')) { showChartTip(bk); return; }
      if (!t.closest('[data-chart]')) hideChartTip();
      return;
    }
    var act = actEl.dataset.action;
    switch (act) {
      case 'toggle-portal': {
        if (portalPanel && portalBtn) {
          var nextOpen = portalPanel.hidden;
          portalPanel.hidden = !nextOpen;
          portalBtn.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
        }
        break;
      }
      case 'cycle-theme': cycleDcTheme(); break;
      case 'room-to-highlights': {
        var hlRid = String(actEl.dataset.room || '').trim();
        if (hlRid) state.highlights.room = hlRid;
        go('#/highlights');
        break;
      }
      case 'room-to-pk': {
        var pkRid = String(actEl.dataset.room || '').trim();
        if (pkRid) {
          state.arena.top2Seq++;
          if (state.arena.b === pkRid) state.arena.b = state.arena.a || (pkRid === '10188' ? '116864' : '10188');
          state.arena.a = pkRid;
        }
        go('#/arena');
        break;
      }
      case 'open-palette': openPalette(); break;
      case 'toggle-pause': togglePause(); break;
      case 'range': setRange(actEl.dataset.range); break;
      case 'toggle-custom': if (state.popover) closePopover(true); else openPopover(); break;
      case 'cancel-custom': closePopover(true); break;
      case 'apply-custom': applyCustom(); break;
      case 'set-group': setGroup(actEl.dataset.val || 'all'); break;
      case 'set-cat': setCategory(actEl.dataset.val || 'all'); break;
      case 'set-status': setStatus(actEl.dataset.val || 'all'); break;
      case 'set-ov-tab': {
        var md0 = actEl.dataset.mode || 'rank';
        if (md0 === 'gifters' && !(state.memberAuth && state.memberAuth.is_super_admin)) md0 = 'rank';
        if (state.overviewTab !== md0) {
          state.overviewTab = md0;
          renderContent();
          if (md0 === 'gifters') loadUniverseGifters(false);
        }
        break;
      }
      case 'reload-gifters': loadUniverseGifters(true); break;
      case 'hl-sort': {
        var sv = actEl.dataset.val === 'peak' ? 'peak' : 'time';
        if (state.highlights.sort !== sv) {
          state.highlights.sort = sv;
          $$('[data-action="hl-sort"]').forEach(function (b) {
            var on = b.dataset.val === sv;
            b.classList.toggle('is-on', on);
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
          });
          loadHighlights(true);
        }
        break;
      }
      case 'reload-hl': loadHighlights(true); break;
      case 'reload-room-att': if (state.route.name === 'room') loadRoomAttendance(state.route.id, true); break;
      case 'arena-days': {
        var dval = Number(actEl.dataset.days) || 60;
        if (state.arena.days !== dval) {
          state.arena.days = dval;
          $$('[data-action="arena-days"]').forEach(function (b) {
            var on = Number(b.dataset.days) === dval;
            b.classList.toggle('is-on', on);
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
          });
          loadArenaAttendance(true);
        }
        break;
      }
      case 'pk-preset': {
        var pre = actEl.dataset.preset;
        if (pre === 'boss') {
          state.arena.top2Seq++;
          state.arena.a = '10188';
          state.arena.b = '116864';
          loadArenaPk(true);
        } else if (pre === 'top2') {
          applyArenaTop2Preset();
        }
        break;
      }
      case 'pk-swap': {
        state.arena.top2Seq++;
        var tmp = state.arena.a;
        state.arena.a = state.arena.b;
        state.arena.b = tmp;
        loadArenaPk(true);
        break;
      }
      case 'pk-metric': {
        var pm = actEl.dataset.metric === 'chats' ? 'chats' : 'revenue';
        if (pm === 'revenue' && !canSeeRevenue(state.arena.pk.data)) pm = 'chats';
        if (state.arena.pkMetric !== pm) {
          state.arena.pkMetric = pm;
          renderArenaContent();
        }
        break;
      }
      case 'reload-pk': loadArenaPk(true); break;
      case 'reload-att': loadArenaAttendance(true); break;
      case 'digest-prev': loadDigest(shiftYmd(state.digest.date || fmtShYMD(Date.now()), -1), true); break;
      case 'digest-next': {
        var todayD = fmtShYMD(Date.now());
        var nxt = shiftYmd(state.digest.date || todayD, 1);
        if (nxt <= todayD) loadDigest(nxt, true);
        break;
      }
      case 'digest-today': loadDigest(fmtShYMD(Date.now()), true); break;
      case 'digest-yesterday': loadDigest(shiftYmd(fmtShYMD(Date.now()), -1), true); break;
      case 'reload-digest': loadDigest(state.digest.date || fmtShYMD(Date.now()), true); break;
      case 'export-digest-png': exportDigestPng(); break;
      case 'cs-group': {
        var cg = actEl.dataset.val || 'all';
        if (state.consumers.group !== cg) {
          state.consumers.group = cg;
          state.consumers.page = 1;
          $$('[data-action="cs-group"]').forEach(function (b) {
            var on = b.dataset.val === cg;
            b.classList.toggle('is-on', on);
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
          });
          loadConsumers(true);
        }
        break;
      }
      case 'bridge-palette-q': {
        var bq = state.q.trim();
        openPalette(bq);
        break;
      }
      case 'bridge-oufei-q': {
        var boq = state.q.trim();
        state.consumers.q = boq;
        state.consumers.page = 1;
        state.consumers.key = '';
        location.hash = '#/gifters';
        break;
      }
      case 'bridge-chat-q': {
        var bcq = state.q.trim();
        openChatModal(bcq);
        break;
      }
      case 'room-jump-search': {
        setTab('search', false);
        setTimeout(function () {
          var panel = document.getElementById('rankPanel');
          if (panel && panel.scrollIntoView) panel.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
          var inp = document.getElementById('roomSearchQ');
          if (inp) { inp.focus({ preventScroll: true }); }
        }, 40);
        break;
      }
      case 'cs-open-card': {
        var fbR = actEl.dataset.fbRange;
        var uid0 = actEl.dataset.uid;
        if (fbR && uid0) {
          e.preventDefault();
          state.range = fbR;
          state.consumers.key = '';
          location.hash = '#/gifter/' + encodeURIComponent(uid0);
        }
        break;
      }
      case 'cs-submit-q': {
        var csi0 = document.getElementById('csSearchQ');
        if (csi0) state.consumers.q = csi0.value;
        state.consumers.page = 1;
        if (consumerSearchTimer) { clearTimeout(consumerSearchTimer); consumerSearchTimer = null; }
        loadConsumers(true);
        break;
      }
      case 'cs-focus-search': {
        state.consumers.q = '';
        state.consumers.page = 1;
        state.consumers.autoFocus = true;
        location.hash = '#/gifters';
        break;
      }
      case 'cs-clear-q': {
        state.consumers.q = '';
        state.consumers.page = 1;
        var csi = document.getElementById('csSearchQ');
        if (csi) { csi.value = ''; csi.focus(); }
        var csc = document.querySelector('[data-action="cs-clear-q"]');
        if (csc) csc.hidden = true;
        if (consumerSearchTimer) { clearTimeout(consumerSearchTimer); consumerSearchTimer = null; }
        loadConsumers(true);
        break;
      }
      case 'cs-page': {
        var pg = Number(actEl.dataset.page) || 1;
        if (pg >= 1 && pg !== state.consumers.page) {
          state.consumers.page = pg;
          loadConsumers(true);
          window.scrollTo(0, 0);
        }
        break;
      }
      case 'reload-cs': loadConsumers(true); break;
      case 'cd-group': {
        var cdg = actEl.dataset.val || 'all';
        if (state.consumerDetail.group !== cdg) {
          state.consumerDetail.group = cdg;
          $$('[data-action="cd-group"]').forEach(function (b) {
            var on = b.dataset.val === cdg;
            b.classList.toggle('is-on', on);
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
          });
          loadConsumerDetail(state.route.uid, true);
        }
        break;
      }
      case 'cd-sort': {
        var cds = actEl.dataset.val === 'output' ? 'output' : 'spend';
        if (state.consumerDetail.sort !== cds) {
          state.consumerDetail.sort = cds;
          $$('[data-action="cd-sort"]').forEach(function (b) {
            b.classList.toggle('is-on', b.dataset.val === cds);
          });
          loadConsumerDetail(state.route.uid, true);
        }
        break;
      }
      case 'cd-tab': {
        var cdt = actEl.dataset.tab || 'rooms';
        if (state.consumerDetail.tab !== cdt) {
          state.consumerDetail.tab = cdt;
          renderConsumerDetailContent();
        }
        break;
      }
      case 'cd-toggle-room': {
        var rrid = actEl.dataset.room || '';
        if (rrid) {
          state.consumerDetail.openRooms[rrid] = !state.consumerDetail.openRooms[rrid];
          renderConsumerDetailContent();
        }
        break;
      }
      case 'cd-room-mode': {
        var mrid = actEl.dataset.room || '';
        var mval = actEl.dataset.mode === 'output' ? 'output' : 'spend';
        if (mrid) {
          state.consumerDetail.roomMode[mrid] = mval;
          renderConsumerDetailContent();
        }
        break;
      }
      case 'reload-cd': loadConsumerDetail(state.route.uid, true); break;
      case 'open-replay': openReplayModal(actEl.dataset.room || '', actEl.dataset.ts || 0, actEl.dataset.token || ''); break;
      case 'open-member-login': if (window.NNMemberUI && window.NNMemberUI.openModal) window.NNMemberUI.openModal('login'); break;
      case 'open-member-reset': if (window.NNMemberUI && window.NNMemberUI.openModal) window.NNMemberUI.openModal('reset'); break;
      case 'open-member-delete': if (window.NNMemberUI && window.NNMemberUI.openModal) window.NNMemberUI.openModal('delete'); break;
      case 'me-bind-start': startMeBind(); break;
      case 'me-bind-verify': verifyMeBind(false); break;
      case 'me-bind-copy': {
        var txt = state.me.bind.codeText || '';
        if (!txt) break;
        copyTextWithFallback(txt, function () {
          state.me.bind.msg = '已复制口令：' + txt;
          state.me.bind.msgTone = 'ok';
          if (state.route.name === 'me') renderMeContent();
        }, function () {
          state.me.bind.msg = '自动复制失败，请手动长按或选中上方口令复制：' + txt;
          state.me.bind.msgTone = 'warn';
          if (state.route.name === 'me') renderMeContent();
        });
        break;
      }
      case 'me-unbind': unbindMeHuya(); break;
      case 'me-vis': {
        var nv = actEl.dataset.val || 'anonymous';
        var curProf = !!(state.memberAuth && state.memberAuth.member && num(state.memberAuth.member.profile_public));
        saveMePrivacy(nv, curProf);
        break;
      }
      case 'me-profile-toggle': {
        var curVis = (state.memberAuth && state.memberAuth.member && state.memberAuth.member.leaderboard_visibility) || 'anonymous';
        var nextProf = !(state.memberAuth && state.memberAuth.member && num(state.memberAuth.member.profile_public));
        saveMePrivacy(curVis, nextProf);
        break;
      }
      case 'me-range': {
        var mr = actEl.dataset.range || '30d';
        if (state.me.range !== mr) {
          state.me.range = mr;
          loadMeLedger(true);
        }
        break;
      }
      case 'me-tab': {
        state.me.tab = actEl.dataset.tab || 'rooms';
        state.me._tabChosen = true;
        renderMeContent();
        break;
      }
      case 'me-save-star': saveMeHomeStar(); break;
      case 'me-export-id': exportResidentCardPng(); break;
      case 'reload-me': loadMeLedger(true); break;
      case 'close-replay': closeReplayModal(); break;
      case 'replay-win': {
        var wsec = Number(actEl.dataset.sec) || 60;
        if (state.replayModal.open && state.replayModal.windowSec !== wsec) {
          state.replayModal.windowSec = wsec;
          state.replayModal.loading = true;
          state.replayModal.error = '';
          var rseq = ++state.replayModal.seq;
          renderReplayModal(false);
          loadReplayModal(rseq);
        }
        break;
      }
      case 'clear-q': {
        state.q = '';
        syncFilterRail();
        renderContent();
        var fq = document.getElementById('filterQ');
        if (fq) { try { fq.focus(); } catch (err) {} }
        break;
      }
      case 'clear-chip': clearChip(actEl.dataset.chip || ''); break;
      case 'clear-filters': clearFilters(); break;
      case 'set-tab': setTab(actEl.dataset.tab || 'gifters', false); break;
      case 'rs-mode': {
        var md = actEl.dataset.mode === 'users' ? 'users' : 'chats';
        if (state.roomSearch.mode !== md) {
          state.roomSearch.mode = md;
          state.roomSearch.rangeOverride = '';
          state.roomSearch.items = []; state.roomSearch.users = [];
          renderRoomSearchBody();
          if (state.roomSearch.q.trim()) runRoomSearch(false);
        }
        break;
      }
      case 'rs-clear': {
        state.roomSearch.q = '';
        state.roomSearch.rangeOverride = '';
        var ri = document.getElementById('roomSearchQ');
        if (ri) { ri.value = ''; try { ri.focus(); } catch (err) {} }
        runRoomSearch(false);
        break;
      }
      case 'rs-more': runRoomSearch(true); break;
      case 'rs-expand-all':
        state.roomSearch.rangeOverride = 'all';
        runRoomSearch(false);
        break;
      case 'view-user': {
        var scopeR = actEl.dataset.room !== undefined ? (actEl.dataset.room || null) : (state.route.name === 'room' ? state.route.id : null);
        var rangeOv = actEl.dataset.range || null;
        openUserModal(actEl.dataset.uid || '', { nick: actEl.dataset.nick || '', avatar: actEl.dataset.avatar || '' }, scopeR, rangeOv);
        break;
      }
      case 'close-modal': closeUserModal(); break;
      case 'modal-retry': retryModal(); break;
      case 'modal-scope': {
        var targetRoom = actEl.dataset.room || null;
        if (state.modal.open) {
          setModalScope(targetRoom);
        } else {
          var scopeUid = actEl.dataset.uid || '';
          var scopeNick = actEl.dataset.nick || '';
          var scopeAvatar = actEl.dataset.avatar || '';
          var scopeRange = actEl.dataset.range || null;
          if (!scopeUid) {
            if (state.route.name === 'gifter' && state.consumerDetail.data) {
              scopeUid = state.consumerDetail.data.uid || state.consumerDetail.uid || '';
              scopeNick = scopeNick || state.consumerDetail.data.nick || '';
              scopeAvatar = scopeAvatar || state.consumerDetail.data.avatar || '';
              scopeRange = scopeRange || state.range || 'today';
            } else if (state.route.name === 'me' && state.memberAuth && state.memberAuth.member) {
              scopeUid = state.memberAuth.member.huya_uid || '';
              scopeNick = scopeNick || state.memberAuth.member.huya_nick || state.memberAuth.member.username || '';
              scopeAvatar = scopeAvatar || state.memberAuth.member.huya_avatar || '';
              scopeRange = scopeRange || state.me.range || '30d';
            }
          }
          if (scopeUid) {
            openUserModal(scopeUid, { nick: scopeNick, avatar: scopeAvatar }, targetRoom, scopeRange);
          }
        }
        break;
      }
      case 'modal-range': setModalRange(actEl.dataset.range || 'today'); break;
      case 'modal-more-chats': loadMoreModal('chats'); break;
      case 'modal-more-gifts': loadMoreModal('gifts'); break;
      case 'close-chat-modal': closeChatModal(); break;
      case 'cm-range':
        if (state.chatModal.range !== (actEl.dataset.range || 'today')) {
          state.chatModal.range = actEl.dataset.range || 'today';
          runChatModalSearch(false);
        }
        break;
      case 'cm-more': runChatModalSearch(true); break;
      case 'refresh':
        refreshCurrentView();
        break;
      case 'retry-all': loadData({ force: true, reason: 'retry' }); break;
      case 'pal-opt': activatePaletteOption(Number(actEl.dataset.opt)); break;
    }
  }
  var imeComposing = false;
  function onInput(e) {
    var t = e.target;
    if (!t || !t.id) return;
    if (imeComposing || e.isComposing) return;
    if (t.id === 'filterQ') {
      state.q = t.value;
      var cb = document.querySelector('.fclear');
      if (cb) cb.hidden = !t.value;
      updateRailSummary();
      renderContent();
    } else if (t.id === 'paletteInput') {
      onPaletteInput(t.value);
    } else if (t.id === 'roomSearchQ') {
      state.roomSearch.q = t.value;
      scheduleRoomSearch();
    } else if (t.id === 'umChatQ') {
      state.modal.chatQ = t.value;
      if (modalFilterTimer) clearTimeout(modalFilterTimer);
      modalFilterTimer = setTimeout(function () {
        modalFilterTimer = null;
        if (!state.modal.open) return;
        var seq = ++state.modal.seq;
        loadUserModal(seq, null);
      }, 260);
    } else if (t.id === 'cmSearchQ') {
      state.chatModal.q = t.value;
      if (chatModalTimer) clearTimeout(chatModalTimer);
      chatModalTimer = setTimeout(function () {
        chatModalTimer = null;
        if (state.chatModal.open) runChatModalSearch(false);
      }, 260);
    } else if (t.id === 'csSearchQ') {
      state.consumers.q = t.value;
      state.consumers.page = 1;
      var csc2 = document.querySelector('[data-action="cs-clear-q"]');
      if (csc2) csc2.hidden = !t.value;
      if (consumerSearchTimer) clearTimeout(consumerSearchTimer);
      consumerSearchTimer = setTimeout(function () {
        consumerSearchTimer = null;
        if (state.route.name === 'gifters') loadConsumers(true);
      }, 260);
    } else if (t.id === 'customFrom' || t.id === 'customTo') {
      hideRangeErr();
    }
  }
  function onTabKeys(e) {
    var ae = document.activeElement;
    if (!ae || !ae.classList || !ae.classList.contains('tab')) return false;
    var idx = -1;
    for (var i = 0; i < TABS.length; i++) if (TABS[i].key === ae.dataset.tab) idx = i;
    if (idx < 0) return false;
    var next = -1;
    if (e.key === 'ArrowRight') next = (idx + 1) % TABS.length;
    else if (e.key === 'ArrowLeft') next = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = TABS.length - 1;
    if (next < 0) return false;
    e.preventDefault();
    setTab(TABS[next].key, true);
    return true;
  }
  // 只在数据中心管理共享会员弹窗的焦点，不改变其他页面或认证流程。
  function watchMemberDialog() {
    var trigger;
    function attach() {
      var dialog = document.getElementById('nnMemberDialog');
      if (!dialog) return;
      mount.disconnect();
      function syncFocus() {
        if (dialog.hidden) {
          if (trigger && trigger.isConnected) trigger.focus();
          trigger = null;
        } else if (!dialog.contains(document.activeElement)) {
          trigger = trigger || document.activeElement;
          var close = dialog.querySelector('.nnm-close');
          if (close) close.focus();
        }
      }
      new MutationObserver(syncFocus).observe(dialog, { childList: true, attributeFilter: ['hidden'] });
      syncFocus();
    }
    var mount = new MutationObserver(attach);
    mount.observe(document.body, { childList: true });
    attach();
  }
  function onKeydown(e) {
    var key = e.key || '';
    var lower = key.toLowerCase();
    var member = document.getElementById('nnMemberDialog');
    if (member && !member.hidden) {
      if (key === 'Tab') trapModalTab(e, member);
      if ((e.metaKey || e.ctrlKey) && lower === 'k') e.preventDefault();
      return;
    }
    // palette has priority
    if (state.palette.open) {
      if ((e.metaKey || e.ctrlKey) && lower === 'k') { e.preventDefault(); closePalette(); return; }
      if (key === 'Escape') { e.preventDefault(); closePalette(); return; }
      if (key === 'ArrowDown') { e.preventDefault(); movePaletteActive(1); return; }
      if (key === 'ArrowUp') { e.preventDefault(); movePaletteActive(-1); return; }
      if (key === 'Enter') { e.preventDefault(); activatePalette(); return; }
      if (key === 'Tab') {
        e.preventDefault();
        var pi = document.getElementById('paletteInput');
        if (pi) pi.focus();
        return;
      }
      return;
    }
    if (state.modal.open) {
      if (key === 'Escape') { e.preventDefault(); closeUserModal(); return; }
      if (key === 'Tab') { trapModalTab(e); return; }
      return;
    }
    if (state.chatModal.open) {
      if (key === 'Escape') { e.preventDefault(); closeChatModal(); return; }
      if (key === 'Tab') { trapModalTab(e); return; }
      return;
    }
    if (state.replayModal.open) {
      if (key === 'Escape') { e.preventDefault(); closeReplayModal(); return; }
      if (key === 'Tab') { trapModalTab(e); return; }
      return;
    }
    if (key === 'Escape') {
      var pp = document.getElementById('dcPortalPanel');
      var pb = document.getElementById('dcPortalBtn');
      if (pp && !pp.hidden) {
        e.preventDefault();
        pp.hidden = true;
        if (pb) { pb.setAttribute('aria-expanded', 'false'); pb.focus(); }
        return;
      }
    }
    if (key === 'Escape' && state.popover) { e.preventDefault(); closePopover(true); return; }
    if ((e.metaKey || e.ctrlKey) && !e.altKey && lower === 'k') {
      var ae = document.activeElement;
      var editable = !!(ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.isContentEditable));
      if (editable) return; // 不抢输入
      e.preventDefault();
      openPalette();
      return;
    }
    if (key === 'Enter' && e.target && e.target.id === 'csSearchQ') {
      e.preventDefault();
      state.consumers.q = e.target.value;
      state.consumers.page = 1;
      if (consumerSearchTimer) { clearTimeout(consumerSearchTimer); consumerSearchTimer = null; }
      loadConsumers(true);
      return;
    }
    if (key === 'ArrowRight' || key === 'ArrowLeft' || key === 'Home' || key === 'End') {
      if (!e.metaKey && !e.ctrlKey && !e.altKey) onTabKeys(e);
    }
  }
  // 图表沿用同一套读数。每组只占一个 Tab 停靠点，可用方向键逐格查看。
  function inspectPoint(e) {
    if (!e.target.closest) return;
    var point = e.target.closest('[data-value],.bucket');
    var tip = document.getElementById('pointTip');
    if (!point) {
      if (tip && !tip.hidden) tip.hidden = true;
      return;
    }
    if (point.matches('.bucket')) {
      if (tip) tip.hidden = true;
      showChartTip(point);
      return;
    }
    if (!tip) {
      tip = document.createElement('div');
      tip.id = 'pointTip';
      tip.className = 'point-tip';
      tip.setAttribute('role', 'tooltip');
      document.body.appendChild(tip);
    }
    tip.textContent = point.dataset.value;
    tip.hidden = false;
    var box = point.getBoundingClientRect();
    var left = box.left + (box.width - tip.offsetWidth) / 2;
    var top = box.top - tip.offsetHeight - 8;
    tip.style.left = Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, left)) + 'px';
    tip.style.top = (top < 8 ? box.bottom + 8 : top) + 'px';
  }
  function onPointScroll() {
    var focused = document.activeElement;
    var tip = document.getElementById('pointTip');
    if (!tip || tip.hidden) return;
    if (!focused || focused.dataset.value !== tip.textContent) { hidePointTip(); return; }
    var box = focused.getBoundingClientRect();
    var scroller = focused.closest('.mtx-scroll,.att-cal,.cd-daily');
    var bounds = scroller && scroller.getBoundingClientRect();
    if (box.bottom < 0 || box.top > innerHeight ||
        (bounds && (box.right <= bounds.left || box.left >= bounds.right))) {
      hidePointTip();
    } else {
      inspectPoint({ target: focused });
    }
  }
  function hidePointTip() {
    var tip = document.getElementById('pointTip');
    if (tip && !tip.hidden) tip.hidden = true;
  }
  function onPointKeys(e) {
    if (e.key === 'Escape') { hidePointTip(); hideChartTip(); return; }
    if (!e.target.closest) return;
    var point = e.target.closest('[data-value],.bucket');
    if (!point || !/^Arrow(Left|Right|Up|Down)$/.test(e.key)) return;
    var group = point.closest('.mtx-table,.att-cal,.att-24,.cd-daily,.pk-points,.chart-buckets');
    if (!group) return;
    var points = $$('[data-value],.bucket', group);
    var cols = group.matches('.mtx-table') ? 24 : group.matches('.att-cal') ? getComputedStyle(group).gridTemplateColumns.split(' ').length : 1;
    var delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.key];
    var next = points[points.indexOf(point) + delta];
    e.preventDefault();
    if (next) {
      point.tabIndex = -1;
      next.tabIndex = 0;
      next.focus();
    }
  }
  function pointAttrs(label, first) {
    return ' tabindex="' + (first ? 0 : -1) + '" role="img" aria-label="' + esc(label) + '" data-value="' + esc(label) + '"';
  }

  function onMouseOver(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var b = t.closest('.bucket');
    if (b && b.closest('[data-chart]')) { showChartTip(b); return; }
    var cell = t.closest('.ts-cell');
    if (cell && !cell.classList.contains('is-empty') && cell.dataset.tip) setTelReadout(cell.dataset.tip);
  }
  function onMouseOut(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var plot = t.closest('.chart-plot');
    if (plot && !(e.relatedTarget && plot.contains(e.relatedTarget))) hideChartTip();
    var cell = t.closest('.ts-cell');
    if (cell && !(e.relatedTarget && cell.contains(e.relatedTarget))) resetTelReadout();
  }
  function onFocusIn(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var cell = t.closest('.ts-cell');
    if (cell && !cell.classList.contains('is-empty') && cell.dataset.tip) setTelReadout(cell.dataset.tip);
  }
  function onFocusOut(e) {
    if (e.target.closest('.bucket')) hideChartTip();
    var t = e.target;
    if (!t || !t.closest) return;
    var cell = t.closest('.ts-cell');
    if (cell) resetTelReadout();
  }
  function onResize() {
    positionTabThumb();
  }
  function onVisibility() { pollIfDue(); }

  /* ============================================================
     init
     ============================================================ */
  var DC_THEME_MODES = ['auto', 'light', 'dark', 'system'];
  var DC_THEME_LABELS = { auto: '按时段光照', light: '云端白天', dark: '深空夜晚', system: '跟随系统' };
  function applyDcTheme(modeOverride) {
    var rootEl = document.documentElement;
    if (!rootEl) return;
    var mode = modeOverride;
    if (DC_THEME_MODES.indexOf(mode) < 0) {
      try { mode = localStorage.getItem('nn-home-theme') || 'auto'; } catch (e) { mode = 'auto'; }
    }
    if (DC_THEME_MODES.indexOf(mode) < 0) mode = 'auto';
    var sysDark = !!(typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme:dark)').matches);
    var hour = new Date().getHours();
    var isNight = mode === 'dark' ? true : mode === 'light' ? false : mode === 'system' ? sysDark : (hour < 5 || hour >= 20);
    if (rootEl.dataset) rootEl.dataset.homeTheme = mode;
    if (rootEl.classList && typeof rootEl.classList.toggle === 'function') rootEl.classList.toggle('night', isNight);
    var tc = document.querySelector('meta[name="theme-color"]');
    if (tc) tc.content = isNight ? '#101b31' : '#f5f5f7';
    var btn = document.getElementById('dcThemeBtn');
    if (btn) {
      var next = DC_THEME_MODES[(DC_THEME_MODES.indexOf(mode) + 1) % DC_THEME_MODES.length];
      var lbl = '当前' + DC_THEME_LABELS[mode] + '，切换到' + DC_THEME_LABELS[next];
      btn.title = lbl;
      btn.setAttribute('aria-label', lbl);
    }
  }
  function cycleDcTheme() {
    var cur = 'auto';
    try { cur = localStorage.getItem('nn-home-theme') || (document.documentElement && document.documentElement.dataset && document.documentElement.dataset.homeTheme) || 'auto'; } catch (e) {}
    if (DC_THEME_MODES.indexOf(cur) < 0) cur = 'auto';
    var next = DC_THEME_MODES[(DC_THEME_MODES.indexOf(cur) + 1) % DC_THEME_MODES.length];
    try { localStorage.setItem('nn-home-theme', next); } catch (e) {}
    applyDcTheme(next);
  }

  function init() {
    applyDcTheme();
    window.addEventListener('storage', function (ev) {
      if (ev && ev.key === 'nn-home-theme') applyDcTheme();
    });
    if (typeof window.matchMedia === 'function') {
      var mqDark = window.matchMedia('(prefers-color-scheme:dark)');
      if (mqDark && mqDark.addEventListener) mqDark.addEventListener('change', function () { applyDcTheme(); });
    }
    viewEl = document.getElementById('view');
    progressEl = document.getElementById('progress');
    clockEl = document.getElementById('clock');
    paletteRoot = document.getElementById('paletteRoot');
    modalRoot = document.getElementById('modalRoot');
    if (IS_MAC) $$('.kbd-btn').forEach(function (k) { k.textContent = '⌘K'; });

    document.addEventListener('click', onClick);
    document.addEventListener('focusin', inspectPoint);
    document.addEventListener('focusout', hidePointTip);
    // 用实际指针移动触发悬停。键盘切换读数导致的自动滚动也会触发 pointerover。
    document.addEventListener('pointermove', function (e) {
      var cell = e.target.closest('[data-value]');
      if (!cell) return;
      var tip = document.getElementById('pointTip');
      if (!tip || tip.hidden || tip.textContent !== cell.dataset.value) inspectPoint(e);
    });
    document.addEventListener('pointerout', function (e) {
      var cell = e.target.closest('[data-value]');
      if (!cell || cell.contains(e.relatedTarget)) return;
      var tip = document.getElementById('pointTip');
      if (tip && tip.textContent === cell.dataset.value) hidePointTip();
    });
    document.addEventListener('click', inspectPoint);
    document.addEventListener('keydown', onPointKeys);
    document.addEventListener('scroll', onPointScroll, true);
    window.addEventListener('hashchange', hidePointTip);
    document.addEventListener('compositionstart', function () { imeComposing = true; });
    document.addEventListener('compositionend', function (e) {
      imeComposing = false;
      onInput(e);
    });
    document.addEventListener('input', onInput);
    document.addEventListener('change', function (e) {
      var t = e.target;
      if (!t) return;
      if (t.id === 'hlRoomSelect') {
        state.highlights.room = t.value || 'all';
        loadHighlights(true);
      } else if (t.id === 'pkSelectA') {
        if (t.value && t.value !== state.arena.b) {
          state.arena.top2Seq++;
          state.arena.a = t.value;
          loadArenaPk(true);
        }
      } else if (t.id === 'pkSelectB') {
        if (t.value && t.value !== state.arena.a) {
          state.arena.top2Seq++;
          state.arena.b = t.value;
          loadArenaPk(true);
        }
      } else if (t.id === 'digestDate') {
        if (t.value) loadDigest(t.value, true);
      } else if (t.id === 'csSortSelect') {
        state.consumers.sort = t.value || 'spend';
        state.consumers.page = 1;
        loadConsumers(true);
      } else if (t.id === 'meHomeStarSelect') {
        state.me.resident.draftStar = t.value || '';
      }
    });
    watchMemberDialog();
    document.addEventListener('keydown', onKeydown);
    document.addEventListener('mouseover', onMouseOver);
    document.addEventListener('mouseout', onMouseOut);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    window.addEventListener('hashchange', onRouteChange);
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibility);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') {
        maybeVerifyMeBindOnFocus();
      }
    });
    window.addEventListener('focus', maybeVerifyMeBindOnFocus);

    setInterval(pollIfDue, 3000);

    state.route = { name: '__init__' };
    onRouteChange();
    loadSiteNotice();

    if (window.NNMemberUI && typeof window.NNMemberUI.init === 'function') {
      window.NNMemberUI.init({
        mount: '#memberNavSlot',
        onAuthChange: handleMemberAuthChange
      });
    } else {
      window.addEventListener('nn-member-change', function (e) {
        if (e && e.detail) handleMemberAuthChange(e.detail);
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
