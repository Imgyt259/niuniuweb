(function () {
  'use strict';

  if (window.NNMemberUI) return;

  var CSS_ID = 'nn-member-ui-css';
  var DIALOG_ID = 'nnMemberDialog';

  var _state = {
    loaded: false,
    ok: false,
    logged_in: false,
    member: null,
    is_super_admin: false,
    is_admin: false,
    revenue_policy: null,
  };
  var _mountSel = '#memberNavSlot';
  var _onAuthChange = null;
  var _activeTab = 'login';
  var _dropdownOpen = false;
  var _captcha = null;
  var _resetSession = null;
  var _prefillUsername = '';
  var _busy = false;
  var _globalBound = false;
  var _inFlight = null;
  var _lastLoadedAt = 0;
  var _reqSeq = 0;
  var _authChannel = null;
  var _READY_FRESH_MS = 15000;

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function injectStyles() {
    if (document.getElementById(CSS_ID)) return;
    var style = document.createElement('style');
    style.id = CSS_ID;
    style.textContent = [
      '.tb-member-slot{position:relative;display:inline-flex;align-items:center;flex-shrink:0}',
      '.nnm-trigger{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 12px;border-radius:999px;border:1px solid rgba(15,23,42,.12);background:#FFFFFF;color:#111827;font-size:12.5px;font-weight:600;line-height:1;cursor:pointer;white-space:nowrap;transition:background .15s,border-color .15s,box-shadow .15s}',
      '.nnm-trigger:hover{background:#F8FAFC;border-color:rgba(15,23,42,.22)}',
      '.nnm-trigger:focus-visible{outline:2px solid #FF6A1A;outline-offset:2px}',
      '.nnm-trigger.is-logged{padding-right:10px}',
      '.nnm-dot{width:7px;height:7px;border-radius:50%;background:#10B981;flex-shrink:0;box-shadow:0 0 0 2px rgba(16,185,129,.18)}',
      '.nnm-dot.is-unverified{background:#94A3B8;box-shadow:none}',
      '.nnm-frame{width:27px;height:27px;border-radius:50%;display:grid;place-items:center;background:var(--nnm-ring);flex-shrink:0;box-shadow:0 0 0 1px #b7a3cd55}.nnm-frame i{width:20px;height:20px;display:grid;place-items:center;border-radius:50%;background:#fff9ef;color:#302849;font-size:11px;font-style:normal;font-weight:900}',
      '.nnm-frame-golden-orbit{--nnm-ring:conic-gradient(#80551c,#ffe7ab,#ab7331,#80551c)}.nnm-frame-nebula{--nnm-ring:conic-gradient(#5e3da2,#d6b8ff,#547fc4,#5e3da2)}.nnm-frame-supernova{--nnm-ring:conic-gradient(#b84280,#ffdc8a,#f8a8bd,#b84280)}.nnm-frame-egg{--nnm-ring:conic-gradient(#663990,#f9d785,#a067cf,#663990)}.nnm-frame-bull{--nnm-ring:conic-gradient(#176a51,#cbf4d1,#b7924c,#176a51)}.nnm-frame-dual{--nnm-ring:conic-gradient(#713f99,#ebc875,#209276,#b8ebbe,#9764c4,#713f99)}',
      '.nnm-frame-egg-crown{--nnm-ring:conic-gradient(#5c287e,#ffe5a0,#9a5bd5,#fff5bd,#5c287e)}.nnm-frame-bull-crown{--nnm-ring:conic-gradient(#145d42,#e9db99,#3cc6a3,#fff5bd,#145d42)}.nnm-nick-aurora{--nnm-nick:linear-gradient(100deg,#855217,#803b9d,#08775f,#855217)}'+
      '.nnm-nick-egg{--nnm-nick:linear-gradient(100deg,#6741a0,#9369b2,#8b622c)}.nnm-nick-bull{--nnm-nick:linear-gradient(100deg,#146348,#25866b,#527b39)}.nnm-nick-rose{--nnm-nick:linear-gradient(100deg,#a43176,#6b3eb2,#355cba)}.nnm-nick-dual{--nnm-nick:linear-gradient(100deg,#925d1b,#7349af,#167c63,#7956a5)}.nnm-nick-gold{--nnm-nick:linear-gradient(100deg,#795017,#b58422,#6d5019)}[class*="nnm-nick-"]{background:var(--nnm-nick);background-clip:text;-webkit-background-clip:text;-webkit-text-fill-color:transparent;font-weight:850}',
      '.nnm-frame{animation:nnm-jewel-pulse 3.6s ease-in-out 2}[class*="nnm-nick-"]{background-size:230% 100%;animation:nnm-ink 5s ease-in-out 2}.nnm-trigger:hover .nnm-frame{animation:nnm-jewel-pulse 3.6s ease-in-out infinite}.nnm-trigger:hover [class*="nnm-nick-"]{animation:nnm-ink 5s ease-in-out infinite}@keyframes nnm-jewel-pulse{0%,100%{box-shadow:0 0 0 1px #b7a3cd55}50%{box-shadow:0 0 0 2px #e8cb7c,0 0 7px #c39bea}}@keyframes nnm-ink{0%,100%{background-position:0 50%}50%{background-position:100% 50%}}@media(prefers-reduced-motion:reduce){.nnm-frame,[class*="nnm-nick-"]{animation:none!important}}',
      '.nnm-name{max-width:108px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.nnm-caret{width:12px;height:12px;color:#64748B;flex-shrink:0;transition:transform .15s}',
      '.nnm-trigger[aria-expanded="true"] .nnm-caret{transform:rotate(180deg)}',
      '.nnm-menu{position:absolute;top:calc(100% + 8px);right:0;min-width:210px;padding:6px;border-radius:14px;border:1px solid rgba(15,23,42,.12);background:#FFFFFF;box-shadow:0 16px 40px rgba(15,23,42,.12),0 2px 8px rgba(15,23,42,.06);z-index:1200;display:flex;flex-direction:column;gap:2px}',
      '.nnm-menu[hidden]{display:none}',
      '.nnm-menu-head{padding:8px 10px 6px;border-bottom:1px solid rgba(15,23,42,.08);margin-bottom:4px}',
      '.nnm-menu-title{font-size:13px;font-weight:700;color:#111827;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.nnm-menu-sub{font-size:11px;color:#64748B;margin-top:2px;display:flex;align-items:center;gap:5px}',
      '.nnm-menu-item{display:flex;align-items:center;justify-content:space-between;width:100%;padding:8px 10px;border:0;border-radius:9px;background:transparent;color:#111827;font-size:12.5px;font-weight:500;text-align:left;text-decoration:none;cursor:pointer;transition:background .12s,color .12s}',
      '.nnm-menu-item:hover{background:#F1F5F9}',
      '.nnm-menu-item.is-danger{color:#DC2626}',
      '.nnm-menu-item.is-danger:hover{background:#FEF2F2}',
      '.nnm-menu-sep{height:1px;background:rgba(15,23,42,.08);margin:4px 6px}',
      '.nnm-overlay{position:fixed;inset:0;background:rgba(15,23,42,.42);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);z-index:1400;display:flex;align-items:center;justify-content:center;padding:16px}',
      '.nnm-overlay[hidden]{display:none}',
      '.nnm-card{width:100%;max-width:430px;max-height:calc(100vh - 32px);overflow:auto;background:#FFFFFF;color:#111827;border:1px solid rgba(15,23,42,.12);border-radius:18px;box-shadow:0 24px 60px rgba(15,23,42,.2);padding:20px;font-family:inherit;position:relative}',
      '.nnm-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px}',
      '.nnm-title{font-size:17px;font-weight:700;letter-spacing:-.01em;margin:0;color:#111827}',
      '.nnm-close{width:30px;height:30px;border-radius:999px;border:1px solid rgba(15,23,42,.12);background:#FFFFFF;color:#475569;font-size:15px;line-height:1;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}',
      '.nnm-close:hover{background:#F1F5F9;color:#111827}',
      '.nnm-tabs{display:flex;gap:4px;padding:3px;border-radius:10px;background:#F1F5F9;margin-bottom:16px}',
      '.nnm-tab{flex:1;height:32px;border:0;border-radius:8px;background:transparent;color:#475569;font-size:12.5px;font-weight:600;cursor:pointer;transition:background .12s,color .12s,box-shadow .12s}',
      '.nnm-tab.is-active{background:#FFFFFF;color:#111827;box-shadow:0 1px 2px rgba(15,23,42,.08)}',
      '.nnm-form{display:flex;flex-direction:column;gap:12px}',
      '.nnm-field{display:flex;flex-direction:column;gap:5px}',
      '.nnm-label{font-size:12px;font-weight:600;color:#334155}',
      '.nnm-input{width:100%;height:38px;padding:0 12px;border-radius:10px;border:1px solid rgba(15,23,42,.16);background:#FFFFFF;color:#111827;font-size:13.5px;outline:none;box-sizing:border-box;transition:border-color .15s,box-shadow .15s}',
      '.nnm-input:focus{border-color:#FF6A1A;box-shadow:0 0 0 3px rgba(255,106,26,.14)}',
      '.nnm-captcha-row{display:flex;align-items:center;gap:8px}',
      '.nnm-captcha-q{flex-shrink:0;min-width:108px;height:38px;padding:0 10px;border-radius:10px;border:1px solid rgba(15,23,42,.12);background:#F8FAFC;color:#111827;font-size:13px;font-weight:700;font-variant-numeric:tabular-nums;display:inline-flex;align-items:center;justify-content:center;user-select:none}',
      '.nnm-captcha-refresh{height:38px;padding:0 10px;border-radius:10px;border:1px solid rgba(15,23,42,.12);background:#FFFFFF;color:#475569;font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap}',
      '.nnm-captcha-refresh:hover{background:#F8FAFC;color:#111827}',
      '.nnm-note{font-size:12px;line-height:1.5;color:#475569;background:#F8FAFC;border:1px solid rgba(15,23,42,.08);border-radius:10px;padding:9px 11px}',
      '.nnm-warn{font-size:12px;line-height:1.5;color:#92400E;background:#FFFBEB;border:1px solid rgba(217,119,6,.28);border-radius:10px;padding:9px 11px}',
      '.nnm-danger-box{font-size:12px;line-height:1.55;color:#991B1B;background:#FEF2F2;border:1px solid rgba(220,38,38,.25);border-radius:10px;padding:10px 12px}',
      '.nnm-msg{font-size:12.5px;line-height:1.45;padding:8px 10px;border-radius:9px;display:none}',
      '.nnm-msg.is-show{display:block}',
      '.nnm-msg.is-err{background:#FEF2F2;color:#B91C1C;border:1px solid rgba(220,38,38,.22)}',
      '.nnm-msg.is-ok{background:#ECFDF5;color:#047857;border:1px solid rgba(16,185,129,.25)}',
      '.nnm-msg.is-info{background:#EFF6FF;color:#1D4ED8;border:1px solid rgba(37,99,235,.2)}',
      '.nnm-submit{width:100%;height:40px;border:0;border-radius:10px;background:#FF6A1A;color:#FFFFFF;font-size:13.5px;font-weight:700;cursor:pointer;transition:background .15s,opacity .15s}',
      '.nnm-submit:hover{background:#EA580C}',
      '.nnm-submit:disabled{opacity:.6;cursor:not-allowed}',
      '.nnm-submit.is-danger{background:#DC2626}',
      '.nnm-submit.is-danger:hover{background:#B91C1C}',
      '.nnm-btn-ghost{height:36px;padding:0 12px;border-radius:9px;border:1px solid rgba(15,23,42,.14);background:#FFFFFF;color:#111827;font-size:12.5px;font-weight:600;cursor:pointer;white-space:nowrap}',
      '.nnm-btn-ghost:hover{background:#F8FAFC}',
      '.nnm-code-box{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border-radius:11px;border:1px dashed rgba(255,106,26,.55);background:#FFF7ED}',
      '.nnm-code-txt{font-size:15px;font-weight:800;letter-spacing:.03em;color:#C2410C;font-variant-numeric:tabular-nums}',
      '.nnm-rooms{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}',
      '.nnm-room-link{display:inline-flex;align-items:center;gap:4px;padding:5px 9px;border-radius:999px;border:1px solid rgba(15,23,42,.12);background:#FFFFFF;color:#111827;font-size:11.5px;font-weight:600;text-decoration:none}',
      '.nnm-room-link:hover{border-color:#FF6A1A;color:#EA580C}',
      '.nnm-foot-links{display:flex;align-items:center;justify-content:space-between;font-size:12px;color:#64748B;margin-top:2px}',
      '.nnm-link{border:0;background:transparent;padding:0;color:#FF6A1A;font-size:12px;font-weight:600;cursor:pointer;text-decoration:none}',
      '.nnm-link:hover{text-decoration:underline}',
      '.nnm-cosmetics{display:flex;flex-wrap:wrap;gap:6px;padding:10px 13px;border-bottom:1px solid rgba(0,0,0,.06)}',
      '.nnm-cosmetics-label{width:100%;font-size:10px;color:#999;letter-spacing:.08em;margin-bottom:2px}',
      '.nnm-cosmetic-chip{display:inline-flex;align-items:center;gap:4px;padding:4px 7px;border-radius:999px;background:#f5f0e7;color:#80643b;font-size:10px;line-height:1.4}',
      '.nnm-cosmetic-chip i{font-style:normal;display:inline-flex;align-items:center;justify-content:center}',
      '.nnm-ico{display:block;flex:none}',
      '.nnm-cosmetics-empty{font-size:10px;color:#a17b45;text-decoration:none;padding:2px 0}',
      '.wall-verified-badge{display:inline-flex;align-items:center;gap:2px;margin-left:5px;padding:1px 6px;border-radius:999px;background:#ECFDF5;color:#047857;border:1px solid rgba(16,185,129,.28);font-size:10.5px;font-weight:700;line-height:1.4;vertical-align:middle;white-space:nowrap}',
      '.nnm-menu-badges{display:flex;flex-wrap:wrap;gap:4px;margin-top:5px}',
      '.nnm-menu-pill{display:inline-flex;align-items:center;gap:3px;padding:1px 7px;border-radius:999px;background:#F1F5F9;color:#334155;font-size:10.5px;font-weight:600;line-height:1.5;font-variant-numeric:tabular-nums}',
      '.nnm-menu-pill.is-star{background:#FFF7ED;color:#C2410C}',
      'html.night .nnm-trigger,body[data-lw-theme="dark"] .nnm-trigger{background:rgba(28,45,74,.92);color:#EFF6FF;border-color:rgba(168,202,255,.26)}',
      'html.night .nnm-trigger:hover,body[data-lw-theme="dark"] .nnm-trigger:hover{background:rgba(40,62,102,.96);border-color:rgba(255,152,88,.5)}',
      'html.night .nnm-caret,body[data-lw-theme="dark"] .nnm-caret{color:#9BB3D6}',
      'html.night .nnm-menu,body[data-lw-theme="dark"] .nnm-menu{background:#152238;color:#EFF6FF;border-color:rgba(168,202,255,.2);box-shadow:0 20px 48px rgba(4,10,24,.56)}',
      'html.night .nnm-menu-head,body[data-lw-theme="dark"] .nnm-menu-head{border-bottom-color:rgba(168,202,255,.14)}',
      'html.night .nnm-menu-title,body[data-lw-theme="dark"] .nnm-menu-title{color:#F8FAFC}',
      'html.night .nnm-menu-sub,body[data-lw-theme="dark"] .nnm-menu-sub{color:#9BB3D6}',
      'html.night .nnm-menu-item,body[data-lw-theme="dark"] .nnm-menu-item{color:#E2ECFA}',
      'html.night .nnm-menu-item:hover,body[data-lw-theme="dark"] .nnm-menu-item:hover{background:rgba(168,202,255,.12)}',
      'html.night .nnm-menu-item.is-danger,body[data-lw-theme="dark"] .nnm-menu-item.is-danger{color:#FCA5A5}',
      'html.night .nnm-menu-item.is-danger:hover,body[data-lw-theme="dark"] .nnm-menu-item.is-danger:hover{background:rgba(239,68,68,.16)}',
      'html.night .nnm-menu-sep,body[data-lw-theme="dark"] .nnm-menu-sep{background:rgba(168,202,255,.14)}',
      'html.night .nnm-menu-pill,body[data-lw-theme="dark"] .nnm-menu-pill{background:rgba(168,202,255,.14);color:#DBEAFE}',
      'html.night .nnm-menu-pill.is-star,body[data-lw-theme="dark"] .nnm-menu-pill.is-star{background:rgba(245,146,74,.2);color:#FDBA74}',
      'html.night .nnm-cosmetics,body[data-lw-theme="dark"] .nnm-cosmetics{border-bottom-color:rgba(168,202,255,.14)}',
      'html.night .nnm-cosmetic-chip,body[data-lw-theme="dark"] .nnm-cosmetic-chip{background:rgba(245,146,74,.16);color:#FDE68A}',
      'html.night .nnm-cosmetics-empty,body[data-lw-theme="dark"] .nnm-cosmetics-empty{color:#FDBA74}',
      'html.night .nnm-card,body[data-lw-theme="dark"] .nnm-card{background:#152238;color:#EFF6FF;border-color:rgba(168,202,255,.22);box-shadow:0 28px 68px rgba(3,8,20,.68)}',
      'html.night .nnm-title,body[data-lw-theme="dark"] .nnm-title{color:#F8FAFC}',
      'html.night .nnm-close,body[data-lw-theme="dark"] .nnm-close{background:rgba(255,255,255,.06);border-color:rgba(168,202,255,.2);color:#CBD5E1}',
      'html.night .nnm-tabs,body[data-lw-theme="dark"] .nnm-tabs{background:rgba(8,15,30,.55)}',
      'html.night .nnm-tab,body[data-lw-theme="dark"] .nnm-tab{color:#9BB3D6}',
      'html.night .nnm-tab.is-active,body[data-lw-theme="dark"] .nnm-tab.is-active{background:#233759;color:#FFFFFF}',
      'html.night .nnm-label,body[data-lw-theme="dark"] .nnm-label{color:#CBD5E1}',
      'html.night .nnm-input,body[data-lw-theme="dark"] .nnm-input{background:#0E182B;color:#F8FAFC;border-color:rgba(168,202,255,.22)}',
      'html.night .nnm-note,body[data-lw-theme="dark"] .nnm-note{background:rgba(168,202,255,.08);border-color:rgba(168,202,255,.16);color:#CBD5E1}',
      'html.night .nnm-captcha-q,html.night .nnm-captcha-refresh,html.night .nnm-btn-ghost,body[data-lw-theme="dark"] .nnm-captcha-q,body[data-lw-theme="dark"] .nnm-captcha-refresh,body[data-lw-theme="dark"] .nnm-btn-ghost{background:#1D2E4A;color:#EFF6FF;border-color:rgba(168,202,255,.22)}',
      'html.night .nnm-foot-links,body[data-lw-theme="dark"] .nnm-foot-links{color:#9BB3D6}',
      'html.night .nnm-link,body[data-lw-theme="dark"] .nnm-link{color:#FB923C}',
      '.site-notice-bar[data-auto-notice][hidden]{display:none}',
      '.site-notice-bar[data-auto-notice]{background:rgba(244,248,255,.86);-webkit-backdrop-filter:saturate(150%) blur(14px);backdrop-filter:saturate(150%) blur(14px);border-bottom:1px solid rgba(59,130,246,.16);color:#1E293B;font-size:12.5px;line-height:1.45;padding:6px clamp(14px,3vw,28px)}',
      '.site-notice-bar[data-auto-notice].is-warn{background:rgba(255,251,235,.92);border-bottom-color:rgba(245,158,11,.28);color:#78350F}',
      '.site-notice-bar[data-auto-notice].is-alert{background:rgba(254,242,242,.92);border-bottom-color:rgba(239,68,68,.26);color:#7F1D1D}',
      '.site-notice-bar[data-auto-notice] .site-notice-in{max-width:1380px;margin:0 auto;display:flex;align-items:center;justify-content:space-between;gap:10px;min-width:0}',
      '.site-notice-bar[data-auto-notice] .site-notice-body{display:flex;align-items:center;flex-wrap:nowrap;gap:8px;min-width:0;flex:1 1 auto}',
      '.site-notice-bar[data-auto-notice] .site-notice-tag{display:inline-flex;align-items:center;flex:none;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:rgba(59,130,246,.12);color:#1D4ED8;white-space:nowrap}',
      '.site-notice-bar[data-auto-notice].is-warn .site-notice-tag{background:rgba(245,158,11,.16);color:#B45309}',
      '.site-notice-bar[data-auto-notice].is-alert .site-notice-tag{background:rgba(239,68,68,.14);color:#B91C1C}',
      '.site-notice-bar[data-auto-notice] .site-notice-text{min-width:0;white-space:normal;word-break:break-word}',
      '.site-notice-bar[data-auto-notice] .site-notice-acts{display:inline-flex;align-items:center;gap:6px;flex:none}',
      '.site-notice-bar[data-auto-notice] .site-notice-link{display:inline-flex;align-items:center;gap:3px;padding:3px 10px;border-radius:999px;border:1px solid rgba(180,70,8,.22);background:rgba(255,241,230,.92);color:#B44608;font-size:11.5px;font-weight:650;text-decoration:none;white-space:nowrap;transition:background-color .15s,border-color .15s,color .15s}',
      '.site-notice-bar[data-auto-notice] .site-notice-link:hover{background:#B44608;border-color:#B44608;color:#FFFFFF}',
      '.site-notice-bar[data-auto-notice] .site-notice-close{width:24px;height:24px;border:0;border-radius:999px;background:transparent;color:currentColor;opacity:.62;cursor:pointer;flex:none;display:inline-flex;align-items:center;justify-content:center;font-size:13px}',
      '.site-notice-bar[data-auto-notice] .site-notice-close:hover{opacity:1;background:rgba(15,23,42,.08)}',
      'html.night .site-notice-bar[data-auto-notice],body[data-lw-theme="dark"] .site-notice-bar[data-auto-notice]{background:rgba(16,27,49,.84);border-bottom-color:rgba(168,202,255,.14);color:#DBE7FA}',
      'html.night .site-notice-bar[data-auto-notice] .site-notice-tag,body[data-lw-theme="dark"] .site-notice-bar[data-auto-notice] .site-notice-tag{background:rgba(245,146,74,.2);color:#FFC596}',
      'html.night .site-notice-bar[data-auto-notice] .site-notice-link,body[data-lw-theme="dark"] .site-notice-bar[data-auto-notice] .site-notice-link{background:rgba(245,146,74,.18);border-color:rgba(245,146,74,.34);color:#FFC596}',
      'html.night .site-notice-bar[data-auto-notice] .site-notice-link:hover,body[data-lw-theme="dark"] .site-notice-bar[data-auto-notice] .site-notice-link:hover{background:#D65A12;border-color:#D65A12;color:#FFFFFF}',
      'html.night .site-notice-bar[data-auto-notice] .site-notice-close:hover,body[data-lw-theme="dark"] .site-notice-bar[data-auto-notice] .site-notice-close:hover{background:rgba(255,255,255,.1)}',
      'html.night .site-notice-bar[data-auto-notice].is-warn,body[data-lw-theme="dark"] .site-notice-bar[data-auto-notice].is-warn{background:rgba(68,44,16,.92);border-bottom-color:rgba(251,191,36,.34);color:#FEF3C7}',
      'html.night .site-notice-bar[data-auto-notice].is-alert,body[data-lw-theme="dark"] .site-notice-bar[data-auto-notice].is-alert{background:rgba(74,22,28,.92);border-bottom-color:rgba(248,113,113,.36);color:#FEE2E2}',
      '@media (max-width:860px){.site-notice-bar[data-auto-notice]{padding:7px 12px;font-size:12px}.site-notice-bar[data-auto-notice] .site-notice-in{flex-wrap:wrap;align-items:center;gap:6px 8px}.site-notice-bar[data-auto-notice] .site-notice-body{flex:1 1 100%;flex-wrap:wrap;gap:4px 8px}.site-notice-bar[data-auto-notice] .site-notice-text{white-space:normal;overflow:visible;text-overflow:clip;word-break:break-word}.site-notice-bar[data-auto-notice] .site-notice-acts{width:100%;justify-content:space-between}}',
      '@media (max-width:760px){.nnm-trigger{height:32px;padding:0 9px;font-size:12px}.nnm-name{max-width:72px}.nnm-card{padding:16px;border-radius:16px}.nnm-menu{right:-4px;min-width:196px}}',
    ].join('\n');
    document.head.appendChild(style);
  }

  function displayName(member) {
    if (!member) return '';
    return member.huya_nick || member.display_name || member.username || '水友';
  }

  function emitChange() {
    var detail = getState();
    try {
      window.dispatchEvent(new CustomEvent('nn-member-change', { detail: detail }));
    } catch (e) {}
    if (typeof _onAuthChange === 'function') {
      try {
        _onAuthChange(detail);
      } catch (e) {}
    }
  }

  function apiGet(url) {
    return fetch(url, {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        return { ok: r.ok, status: r.status, data: j };
      });
    });
  }

  function apiPost(url, body) {
    return fetch(url, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(body || {}),
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        return { ok: r.ok, status: r.status, data: j };
      });
    });
  }

  function getState() {
    return {
      loaded: _state.loaded,
      ok: !!_state.ok,
      logged_in: !!_state.logged_in,
      member: _state.member ? Object.assign({}, _state.member) : null,
      is_super_admin: !!_state.is_super_admin,
      is_admin: !!_state.is_admin,
      revenue_policy: _state.revenue_policy || null,
    };
  }

  function ensureAuthChannel() {
    if (_authChannel || typeof BroadcastChannel !== 'function') return;
    try {
      _authChannel = new BroadcastChannel('nncm-auth');
      _authChannel.onmessage = function (ev) {
        if (ev && ev.data && ev.data.type === 'auth-change') {
          refresh({ force: true, fromBroadcast: true });
        }
      };
    } catch (e) {
      _authChannel = null;
    }
  }

  function broadcastAuthChange(reason) {
    ensureAuthChannel();
    if (!_authChannel) return;
    try {
      _authChannel.postMessage({
        type: 'auth-change',
        reason: String(reason || 'sync'),
        ts: Date.now(),
      });
    } catch (e) {}
  }

  function getMountEl() {
    if (!_mountSel) return null;
    if (typeof _mountSel === 'string') return document.querySelector(_mountSel);
    return _mountSel;
  }

  function renderNav() {
    var mount = getMountEl();
    if (!mount) return;

    if (!_state.logged_in || !_state.member) {
      _dropdownOpen = false;
      mount.innerHTML =
        '<button type="button" class="nnm-trigger" id="nnmLoginBtn" aria-label="打开水友登录窗口">' +
          '水友登录' +
        '</button>';
      var loginBtn = mount.querySelector('#nnmLoginBtn');
      if (loginBtn) {
        loginBtn.addEventListener('click', function () {
          openModal('login');
        });
      }
      return;
    }

    var m = _state.member;
    var name = displayName(m);
    var cosmetics = Array.isArray(m.cosmetics) ? m.cosmetics : [];
    var frame = cosmetics.find(function(x){return x.category==='frame' && /^frame-(golden-orbit|nebula|supernova|egg|bull|dual|egg-crown|bull-crown)$/.test(x.item_id)});
    var nick = cosmetics.find(function(x){return x.category==='nickname' && /^nick-(egg|bull|rose|dual|gold|aurora)$/.test(x.item_id)});
    var nickClass = nick ? ' nnm-'+nick.item_id : '';
    var avatar = frame ? '<span class="nnm-frame nnm-'+frame.item_id+'"><i>'+esc(name.slice(0,1))+'</i></span>' : '';
    var verified = !!m.huya_uid;
    var dotCls = verified ? 'nnm-dot' : 'nnm-dot is-unverified';
    var subText = verified
      ? ('已绑虎牙 UID ' + esc(m.huya_uid))
      : '未绑定虎牙账号';
    var starNameMap = {
      dank1ng: 'DANK1NG',
      sudi: '苏弟',
      liaoliao: '了了',
      qiaoqiao: '乔乔乔大王',
      huashengmi: '花生米',
      xiaowei: '小唯',
      bangbang: '邦邦',
      liyuxuan: '鲤鱼炫',
      kevin: '凯文KING',
      xiaoshuang: '小爽',
    };
    var residentNo = m.resident_no ? String(m.resident_no) : '';
    var homeStarSlug = m.home_star_slug ? String(m.home_star_slug) : '';
    var homeStarName = homeStarSlug ? (starNameMap[homeStarSlug] || homeStarSlug) : '';
    var NNM_ICO_STAR = '<svg class="nnm-ico" viewBox="0 0 16 16" fill="currentColor" width="12" height="12" aria-hidden="true"><path d="M8 1.6l1.95 3.95 4.36.63-3.15 3.08.74 4.34L8 11.55 4.1 13.6l.74-4.34L1.69 6.18l4.36-.63L8 1.6z"/></svg>';
    var NNM_ICO_CLOSE = '<svg class="nnm-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" width="14" height="14" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
    function cosmeticSvg(item) {
      var id = String((item && (item.id || item.item_id)) || '');
      var cat = String((item && item.category) || '');
      if (/crown|legend|graduate/.test(id)) return '<svg class="nnm-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" width="13" height="13" aria-hidden="true"><path d="M2.2 12.2L3.3 5l3 2.7L8 3.6l1.7 4.1 3-2.7 1.1 7.2H2.2z"/></svg>';
      if (/orbit|planet|satellite|nebula/.test(id)) return '<svg class="nnm-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" width="13" height="13" aria-hidden="true"><circle cx="8" cy="8" r="3.2"/><ellipse cx="8" cy="8" rx="6.6" ry="2.6" transform="rotate(-24 8 8)"/></svg>';
      if (/supernova|star|light/.test(id)) return '<svg class="nnm-ico" viewBox="0 0 16 16" fill="currentColor" width="13" height="13" aria-hidden="true"><path d="M8 1.4l1.7 4.9L14.6 8l-4.9 1.7L8 14.6l-1.7-4.9L1.4 8l4.9-1.7L8 1.4z"/></svg>';
      if (/exam|double-core|scholar/.test(id) || cat === 'badge') return '<svg class="nnm-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" width="13" height="13" aria-hidden="true"><path d="M8 1.8l5 2.2v4c0 3-2.1 5.1-5 6.2-2.9-1.1-5-3.2-5-6.2V4l5-2.2z"/><path d="M6 8l1.4 1.4L10.3 6.5"/></svg>';
      if (cat === 'frame') return '<svg class="nnm-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" width="13" height="13" aria-hidden="true"><circle cx="8" cy="8" r="5.6"/><circle cx="8" cy="8" r="3.1" stroke-dasharray="2 2"/></svg>';
      if (cat === 'nickname') return '<svg class="nnm-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" width="13" height="13" aria-hidden="true"><path d="M3 12.5l4.4-9.5h1.2l4.4 9.5M4.9 9.2h6.2"/></svg>';
      return '<svg class="nnm-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" width="13" height="13" aria-hidden="true"><path d="M8 1.8l1.6 4.6 4.6 1.6-4.6 1.6L8 14.2l-1.6-4.6L1.8 8l4.6-1.6L8 1.8z"/></svg>';
    }
    var badgesHtml = (residentNo || homeStarName)
      ? '<div class="nnm-menu-badges">' +
          (residentNo ? '<span class="nnm-menu-pill">' + esc(residentNo) + '</span>' : '') +
          (homeStarName ? '<span class="nnm-menu-pill is-star">' + NNM_ICO_STAR + '主星 · ' + esc(homeStarName) + '</span>' : '') +
        '</div>'
      : '';
    var adminLinksHtml = _state.is_admin
      ? '<div class="nnm-menu-sep" role="separator"></div>' +
        '<a class="nnm-menu-item" role="menuitem" href="/admin">水友协作后台</a>' +
        (_state.is_super_admin ? '<a class="nnm-menu-item" role="menuitem" href="/coin-admin">牛币运营后台</a>' : '')
      : '';

    mount.innerHTML =
      '<button type="button" class="nnm-trigger is-logged" id="nnmUserBtn" aria-haspopup="menu" aria-expanded="' + (_dropdownOpen ? 'true' : 'false') + '">' +
        '<span class="' + dotCls + '" aria-hidden="true"></span>' +
        avatar + '<span class="nnm-name' + nickClass + '">' + esc(name) + '</span>' +
        '<svg class="nnm-caret" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg>' +
      '</button>' +
      '<div class="nnm-menu" id="nnmUserMenu" role="menu"' + (_dropdownOpen ? '' : ' hidden') + '>' +
        '<div class="nnm-menu-head">' +
          '<div class="nnm-menu-title' + nickClass + '">' + esc(name) + '</div>' +
          '<div class="nnm-menu-sub"><span class="' + dotCls + '" aria-hidden="true"></span><span>' + subText + '</span></div>' +
          badgesHtml +
        '</div>' +
        '<a class="nnm-menu-item" role="menuitem" href="/data#/me" id="nnmGoMe">我的数据账本 &amp; 居民证</a>' +
        '<a class="nnm-menu-item" role="menuitem" href="/wallet" id="nnmGoWallet">牛币中心 &amp; 装扮商城</a>' +
        '<a class="nnm-menu-item" role="menuitem" href="/exam" id="nnmGoExam">居民认证考试</a>' +
        adminLinksHtml +
        '<div class="nnm-menu-sep" role="separator"></div>' +
        '<button type="button" class="nnm-menu-item" role="menuitem" id="nnmGoPwd">修改密码</button>' +
        '<button type="button" class="nnm-menu-item is-danger" role="menuitem" id="nnmGoDel">注销账号</button>' +
        '<div class="nnm-menu-sep" role="separator"></div>' +
        '<button type="button" class="nnm-menu-item" role="menuitem" id="nnmLogoutBtn">退出登录</button>' +
      '</div>';

    var userBtn = mount.querySelector('#nnmUserBtn');
    var userMenu = mount.querySelector('#nnmUserMenu');
    var goMe = mount.querySelector('#nnmGoMe');
    var goPwd = mount.querySelector('#nnmGoPwd');
    var goDel = mount.querySelector('#nnmGoDel');
    var cosmeticsLoadedAt = 0;
    var cosmeticsMemberId = _state && _state.member ? String(_state.member.id || '') : '';
    var cosmeticsInFlight = false;
    function renderCosmeticsPanel(inventory) {
      var head = mount.querySelector('.nnm-menu-head');
      if (!head) return;
      var old = mount.querySelector('.nnm-cosmetics');
      if (old) old.remove();
      var equipped = (inventory || []).filter(function (entry) { return !!entry.equipped && entry.item; });
      var panel = document.createElement('div');
      panel.className = 'nnm-cosmetics';
      if (equipped.length) {
        panel.innerHTML = '<div class="nnm-cosmetics-label">我的宇宙装扮</div>' + equipped.map(function (entry) {
          var kind = entry.category === 'title' ? '称号' : entry.category === 'frame' ? '头像框' : entry.category === 'nickname' ? '彩色昵称' : '勋章';
          return '<span class="nnm-cosmetic-chip"><i>' + cosmeticSvg(entry.item) + '</i>' + esc(kind + ' · ' + entry.item.name) + '</span>';
        }).join('');
      } else {
        panel.innerHTML = '<a class="nnm-cosmetics-empty" href="/wallet">还没有装备奖励 · 去商城看看 ↗</a>';
      }
      head.insertAdjacentElement('afterend', panel);
    }
    function maybeLoadCosmetics() {
      if (!cosmeticsMemberId || cosmeticsInFlight) return;
      var cacheObj = window.__nnmCosmeticsCache;
      if (cacheObj && cacheObj.id === cosmeticsMemberId && Date.now() - cacheObj.at < 60000) {
        renderCosmeticsPanel(cacheObj.inventory);
        return;
      }
      cosmeticsInFlight = true;
      apiGet('/api/member/shop').then(function (response) {
        if (!response.ok || !response.data || !Array.isArray(response.data.inventory)) return;
        window.__nnmCosmeticsCache = { id: cosmeticsMemberId, at: Date.now(), inventory: response.data.inventory };
        cosmeticsLoadedAt = Date.now();
        renderCosmeticsPanel(response.data.inventory);
      }).catch(function () {}).finally(function () { cosmeticsInFlight = false; });
    }
    if (_dropdownOpen) maybeLoadCosmetics();
    var logoutBtn = mount.querySelector('#nnmLogoutBtn');

    if (userBtn) {
      userBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        _dropdownOpen = !_dropdownOpen;
        userBtn.setAttribute('aria-expanded', _dropdownOpen ? 'true' : 'false');
        if (userMenu) userMenu.hidden = !_dropdownOpen;
        if (_dropdownOpen) maybeLoadCosmetics();
      });
    }
    if (goMe) {
      goMe.addEventListener('click', function () {
        _dropdownOpen = false;
        if (userMenu) userMenu.hidden = true;
        if (userBtn) userBtn.setAttribute('aria-expanded', 'false');
      });
    }
    if (goPwd) {
      goPwd.addEventListener('click', function () {
        closeDropdown();
        openModal('password');
      });
    }
    if (goDel) {
      goDel.addEventListener('click', function () {
        closeDropdown();
        openModal('delete');
      });
    }
    if (logoutBtn) {
      logoutBtn.addEventListener('click', function () {
        closeDropdown();
        logoutBtn.disabled = true;
        apiPost('/api/member/logout', {}).finally(function () {
          refresh({ force: true, broadcast: true, reason: 'logout' });
        });
      });
    }
  }

  function closeDropdown() {
    _dropdownOpen = false;
    var mount = getMountEl();
    if (!mount) return;
    var userBtn = mount.querySelector('#nnmUserBtn');
    var userMenu = mount.querySelector('#nnmUserMenu');
    if (userBtn) userBtn.setAttribute('aria-expanded', 'false');
    if (userMenu) userMenu.hidden = true;
  }

  function ensureDialog() {
    var dlg = document.getElementById(DIALOG_ID);
    if (dlg) return dlg;
    dlg = document.createElement('div');
    dlg.id = DIALOG_ID;
    dlg.className = 'nnm-overlay';
    dlg.hidden = true;
    dlg.setAttribute('role', 'dialog');
    dlg.setAttribute('aria-modal', 'true');
    dlg.setAttribute('aria-labelledby', 'nnmDialogTitle');
    dlg.addEventListener('click', function (e) {
      if (e.target === dlg) closeModal();
    });
    document.body.appendChild(dlg);
    return dlg;
  }

  function closeModal() {
    var dlg = document.getElementById(DIALOG_ID);
    if (!dlg) return;
    dlg.hidden = true;
    _busy = false;
  }

  function setMsg(kind, text) {
    var el = document.getElementById('nnmMsg');
    if (!el) return;
    if (!text) {
      el.className = 'nnm-msg';
      el.textContent = '';
      return;
    }
    el.className = 'nnm-msg is-show is-' + (kind || 'info');
    el.textContent = text;
  }

  function loadCaptcha() {
    var qEl = document.getElementById('nnmCaptchaQ');
    if (qEl) qEl.textContent = '加载中…';
    return apiGet('/api/member/captcha').then(function (res) {
      if (res.ok && res.data && (res.data.captcha_id || res.data.token)) {
        _captcha = Object.assign({ _loadedAt: Date.now() }, res.data);
        if (qEl) qEl.textContent = res.data.question || '请重试';
      } else {
        _captcha = null;
        if (qEl) qEl.textContent = '获取失败';
      }
      return _captcha;
    }).catch(function () {
      _captcha = null;
      if (qEl) qEl.textContent = '获取失败';
      return null;
    });
  }

  function copyText(text, btn) {
    if (!text) return;
    var done = function () {
      if (!btn) return;
      var old = btn.textContent;
      btn.textContent = '已复制';
      setTimeout(function () { btn.textContent = old; }, 1600);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () {
        fallbackCopy(text, done);
      });
    } else {
      fallbackCopy(text, done);
    }
  }

  function fallbackCopy(text, cb) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      if (cb) cb();
    } catch (e) {}
  }

  function renderDialog() {
    var dlg = ensureDialog();
    var isAccountMode = (_activeTab === 'password' || _activeTab === 'delete');
    var titleMap = {
      login: '水友登录',
      register: '注册水友账号',
      reset: '弹幕找回密码',
      password: '修改密码',
      delete: '注销账号',
    };
    var title = titleMap[_activeTab] || '水友账号';

    var tabsHtml = isAccountMode
      ? ''
      : (
        '<div class="nnm-tabs" role="tablist">' +
          '<button type="button" class="nnm-tab' + (_activeTab === 'login' ? ' is-active' : '') + '" data-tab="login" role="tab">登录</button>' +
          '<button type="button" class="nnm-tab' + (_activeTab === 'register' ? ' is-active' : '') + '" data-tab="register" role="tab">注册</button>' +
          '<button type="button" class="nnm-tab' + (_activeTab === 'reset' ? ' is-active' : '') + '" data-tab="reset" role="tab">找回密码</button>' +
        '</div>'
      );

    var bodyHtml = '';

    if (_activeTab === 'login') {
      bodyHtml =
        '<form class="nnm-form" id="nnmLoginForm" autocomplete="on">' +
          '<div class="nnm-field">' +
            '<label class="nnm-label" for="nnmLoginUser">用户名</label>' +
            '<input class="nnm-input" id="nnmLoginUser" name="username" type="text" maxlength="24" autocomplete="username" placeholder="请输入用户名" value="' + esc(_prefillUsername) + '" required>' +
          '</div>' +
          '<div class="nnm-field">' +
            '<label class="nnm-label" for="nnmLoginPass">密码</label>' +
            '<input class="nnm-input" id="nnmLoginPass" name="password" type="password" maxlength="72" autocomplete="current-password" placeholder="请输入密码" required>' +
          '</div>' +
          '<div class="nnm-msg" id="nnmMsg" aria-live="polite"></div>' +
          '<button type="submit" class="nnm-submit" id="nnmSubmitBtn">登录</button>' +
          '<div class="nnm-foot-links">' +
            '<button type="button" class="nnm-link" data-switch="reset">忘记密码？发弹幕找回</button>' +
            '<button type="button" class="nnm-link" data-switch="register">没有账号？去注册</button>' +
          '</div>' +
        '</form>';
    } else if (_activeTab === 'register') {
      bodyHtml =
        '<form class="nnm-form" id="nnmRegForm" autocomplete="off">' +
          '<div class="nnm-note">本站不收集手机号，请牢记用户名；绑定虎牙后支持发弹幕自助找回密码。</div>' +
          '<div class="nnm-field">' +
            '<label class="nnm-label" for="nnmRegUser">用户名（3–24 位）</label>' +
            '<input class="nnm-input" id="nnmRegUser" name="username" type="text" minlength="3" maxlength="24" autocomplete="username" placeholder="字母 / 数字 / 下划线 / 中文" required>' +
          '</div>' +
          '<div class="nnm-field">' +
            '<label class="nnm-label" for="nnmRegPass">密码（6–72 位）</label>' +
            '<input class="nnm-input" id="nnmRegPass" name="password" type="password" minlength="6" maxlength="72" autocomplete="new-password" placeholder="至少 6 位密码" required>' +
          '</div>' +
          '<div class="nnm-field">' +
            '<label class="nnm-label" for="nnmRegNick">显示昵称（选填）</label>' +
            '<input class="nnm-input" id="nnmRegNick" name="display_name" type="text" maxlength="24" placeholder="留空默认使用用户名">' +
          '</div>' +
          '<div class="nnm-field">' +
            '<label class="nnm-label" for="nnmRegCap">人机验证</label>' +
            '<div class="nnm-captcha-row">' +
              '<span class="nnm-captcha-q" id="nnmCaptchaQ">' + esc(_captcha && _captcha.question ? _captcha.question : '加载中…') + '</span>' +
              '<input class="nnm-input" id="nnmRegCap" type="text" inputmode="numeric" maxlength="6" placeholder="输入答案" required>' +
              '<button type="button" class="nnm-captcha-refresh" id="nnmCapRefresh">换一题</button>' +
            '</div>' +
          '</div>' +
          '<input type="text" name="website" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px;opacity:0">' +
          '<div class="nnm-msg" id="nnmMsg" aria-live="polite"></div>' +
          '<button type="submit" class="nnm-submit" id="nnmSubmitBtn">注册并登录</button>' +
        '</form>';
    } else if (_activeTab === 'reset') {
      if (!_resetSession) {
        bodyHtml =
          '<form class="nnm-form" id="nnmResetStartForm">' +
            '<div class="nnm-note">输入已绑定虎牙的<b>用户名</b>或<b>虎牙 UID</b>，系统会生成一条专属汉字暗号，在任意牛牛直播间发送该弹幕即可自助重置密码。</div>' +
            '<div class="nnm-field">' +
              '<label class="nnm-label" for="nnmResetIdent">用户名或已绑虎牙 UID</label>' +
              '<input class="nnm-input" id="nnmResetIdent" type="text" maxlength="40" placeholder="例如：niuniu_fan 或 123456789" required>' +
            '</div>' +
            '<div class="nnm-msg" id="nnmMsg" aria-live="polite"></div>' +
            '<button type="submit" class="nnm-submit" id="nnmSubmitBtn">获取改密弹幕暗号</button>' +
          '</form>';
      } else {
        var rooms = Array.isArray(_resetSession.rooms)
          ? _resetSession.rooms
          : (Array.isArray(_resetSession.recommended_rooms) ? _resetSession.recommended_rooms : []);
        var roomsHtml = rooms.length
          ? '<div class="nnm-rooms">' + rooms.map(function (rm) {
              var rid = typeof rm === 'string' ? rm : (rm.room_id || rm.id || '');
              var rname = typeof rm === 'string' ? ('房间 ' + rm) : (rm.nick || rm.name || ('房间 ' + rid));
              if (!rid) return '';
              var liveTag = (rm && rm.live_status === 'ON') ? ' · 直播中' : '';
              return '<a class="nnm-room-link" href="https://www.huya.com/' + esc(rid) + '" target="_blank" rel="noopener noreferrer">前往 ' + esc(rname) + liveTag + ' ↗</a>';
            }).join('') + '</div>'
          : '';
        bodyHtml =
          '<form class="nnm-form" id="nnmResetConfirmForm">' +
            (_resetSession.collector_degraded
              ? '<div class="nnm-warn">弹幕采集当前可能存在延迟或波动，发送弹幕后若未立刻识别，请稍等几秒再点击确认。</div>'
              : '') +
            '<div class="nnm-field">' +
              '<span class="nnm-label">第 1 步：前往任意直播间发送以下完整弹幕</span>' +
              '<div class="nnm-code-box">' +
                '<span class="nnm-code-txt" id="nnmResetCodeTxt">' + esc(_resetSession.code_text || '') + '</span>' +
                '<button type="button" class="nnm-btn-ghost" id="nnmCopyCodeBtn">复制口令</button>' +
              '</div>' +
              roomsHtml +
            '</div>' +
            '<div class="nnm-field">' +
              '<label class="nnm-label" for="nnmResetNewPass">第 2 步：设置新密码（6–72 位）</label>' +
              '<input class="nnm-input" id="nnmResetNewPass" type="password" minlength="6" maxlength="72" autocomplete="new-password" placeholder="输入新的登录密码" required>' +
            '</div>' +
            '<div class="nnm-msg" id="nnmMsg" aria-live="polite"></div>' +
            '<button type="submit" class="nnm-submit" id="nnmSubmitBtn">我已发送弹幕，立即重置</button>' +
            '<div class="nnm-foot-links">' +
              '<button type="button" class="nnm-link" id="nnmResetAgain">重新生成口令</button>' +
              '<button type="button" class="nnm-link" data-switch="login">返回登录</button>' +
            '</div>' +
          '</form>';
      }
    } else if (_activeTab === 'password') {
      bodyHtml =
        '<form class="nnm-form" id="nnmPwdForm">' +
          '<div class="nnm-field">' +
            '<label class="nnm-label" for="nnmOldPwd">当前密码</label>' +
            '<input class="nnm-input" id="nnmOldPwd" type="password" maxlength="72" autocomplete="current-password" placeholder="输入当前密码" required>' +
          '</div>' +
          '<div class="nnm-field">' +
            '<label class="nnm-label" for="nnmNewPwd">新密码（6–72 位）</label>' +
            '<input class="nnm-input" id="nnmNewPwd" type="password" minlength="6" maxlength="72" autocomplete="new-password" placeholder="输入新密码" required>' +
          '</div>' +
          '<div class="nnm-msg" id="nnmMsg" aria-live="polite"></div>' +
          '<button type="submit" class="nnm-submit" id="nnmSubmitBtn">保存新密码</button>' +
        '</form>';
    } else if (_activeTab === 'delete') {
      bodyHtml =
        '<form class="nnm-form" id="nnmDelForm">' +
          '<div class="nnm-danger-box">警告：注销后，你的会员记录与所有登录会话将被<b>永久删除</b>，已绑定的虎牙 UID 将自动恢复为默认私密状态，此操作不可撤销。</div>' +
          '<div class="nnm-field">' +
            '<label class="nnm-label" for="nnmDelPwd">请输入当前密码确认注销</label>' +
            '<input class="nnm-input" id="nnmDelPwd" type="password" maxlength="72" autocomplete="current-password" placeholder="确认当前密码" required>' +
          '</div>' +
          '<div class="nnm-msg" id="nnmMsg" aria-live="polite"></div>' +
          '<button type="submit" class="nnm-submit is-danger" id="nnmSubmitBtn">确认永久注销账号</button>' +
        '</form>';
    }

    dlg.innerHTML =
      '<div class="nnm-card">' +
        '<div class="nnm-head">' +
          '<h3 class="nnm-title" id="nnmDialogTitle">' + esc(title) + '</h3>' +
          '<button type="button" class="nnm-close" id="nnmCloseBtn" aria-label="关闭弹窗"><svg class="nnm-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" width="14" height="14" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg></button>' +
        '</div>' +
        tabsHtml +
        bodyHtml +
      '</div>';

    bindDialogEvents(dlg);
    dlg.hidden = false;

    if (_activeTab === 'register' && (!_captcha || (Date.now() - (_captcha._loadedAt || 0) > 180000))) {
      loadCaptcha();
    }
  }

  function bindDialogEvents(dlg) {
    var closeBtn = dlg.querySelector('#nnmCloseBtn');
    if (closeBtn) closeBtn.addEventListener('click', closeModal);

    var tabs = dlg.querySelectorAll('[data-tab]');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].addEventListener('click', function () {
        var t = this.getAttribute('data-tab');
        if (!t || t === _activeTab) return;
        _activeTab = t;
        renderDialog();
      });
    }

    var switches = dlg.querySelectorAll('[data-switch]');
    for (var j = 0; j < switches.length; j++) {
      switches[j].addEventListener('click', function () {
        var t = this.getAttribute('data-switch');
        if (!t) return;
        _activeTab = t;
        renderDialog();
      });
    }

    var loginForm = dlg.querySelector('#nnmLoginForm');
    if (loginForm) {
      loginForm.addEventListener('submit', function (e) {
        e.preventDefault();
        if (_busy) return;
        var username = (dlg.querySelector('#nnmLoginUser').value || '').trim();
        var password = dlg.querySelector('#nnmLoginPass').value || '';
        if (!username || !password) {
          setMsg('err', '请填写用户名和密码');
          return;
        }
        var btn = dlg.querySelector('#nnmSubmitBtn');
        _busy = true;
        if (btn) btn.disabled = true;
        setMsg('', '');
        apiPost('/api/member/login', { username: username, password: password })
          .then(function (res) {
            _busy = false;
            if (btn) btn.disabled = false;
            if (!res.ok) {
              setMsg('err', (res.data && res.data.error) || '登录失败，请检查用户名和密码');
              return;
            }
            _prefillUsername = '';
            closeModal();
            refresh({ force: true, broadcast: true, reason: 'login' });
          })
          .catch(function () {
            _busy = false;
            if (btn) btn.disabled = false;
            setMsg('err', '网络异常，请稍后重试');
          });
      });
    }

    var capRefresh = dlg.querySelector('#nnmCapRefresh');
    if (capRefresh) {
      capRefresh.addEventListener('click', function () {
        loadCaptcha();
      });
    }

    var regForm = dlg.querySelector('#nnmRegForm');
    if (regForm) {
      regForm.addEventListener('submit', function (e) {
        e.preventDefault();
        if (_busy) return;
        var username = (dlg.querySelector('#nnmRegUser').value || '').trim();
        var password = dlg.querySelector('#nnmRegPass').value || '';
        var display_name = (dlg.querySelector('#nnmRegNick').value || '').trim();
        var captcha_answer = (dlg.querySelector('#nnmRegCap').value || '').trim();
        var websiteInput = regForm.querySelector('input[name="website"]');
        var website = websiteInput ? websiteInput.value : '';
        if (username.length < 3 || username.length > 24) {
          setMsg('err', '用户名长度需在 3–24 个字符之间');
          return;
        }
        if (password.length < 6 || password.length > 72) {
          setMsg('err', '密码长度需在 6–72 位之间');
          return;
        }
        var captchaId = _captcha && (_captcha.captcha_id || _captcha.token);
        if (!captchaId || !captcha_answer) {
          setMsg('err', '请先完成人机验证');
          return;
        }
        var btn = dlg.querySelector('#nnmSubmitBtn');
        _busy = true;
        if (btn) btn.disabled = true;
        setMsg('', '');
        apiPost('/api/member/register', {
          username: username,
          password: password,
          display_name: display_name,
          captcha_id: captchaId,
          captcha_answer: captcha_answer,
          website: website,
        }).then(function (res) {
          _busy = false;
          if (btn) btn.disabled = false;
          if (!res.ok) {
            setMsg('err', (res.data && res.data.error) || '注册失败，请检查输入信息');
            loadCaptcha();
            var capInp = dlg.querySelector('#nnmRegCap');
            if (capInp) capInp.value = '';
            return;
          }
          _captcha = null;
          closeModal();
          refresh({ force: true, broadcast: true, reason: 'register' });
        }).catch(function () {
          _busy = false;
          if (btn) btn.disabled = false;
          setMsg('err', '网络异常，请稍后重试');
        });
      });
    }

    var resetStartForm = dlg.querySelector('#nnmResetStartForm');
    if (resetStartForm) {
      resetStartForm.addEventListener('submit', function (e) {
        e.preventDefault();
        if (_busy) return;
        var identifier = (dlg.querySelector('#nnmResetIdent').value || '').trim();
        if (!identifier) {
          setMsg('err', '请输入用户名或已绑虎牙 UID');
          return;
        }
        var btn = dlg.querySelector('#nnmSubmitBtn');
        _busy = true;
        if (btn) btn.disabled = true;
        setMsg('', '');
        apiPost('/api/member/password/reset/start', { identifier: identifier })
          .then(function (res) {
            _busy = false;
            if (btn) btn.disabled = false;
            if (!res.ok || !res.data || !res.data.ok || !res.data.code_text) {
              setMsg('err', (res.data && res.data.error) || '发起找回失败，请确认账号是否已绑定虎牙');
              return;
            }
            _resetSession = Object.assign({ identifier: identifier }, res.data);
            renderDialog();
          })
          .catch(function () {
            _busy = false;
            if (btn) btn.disabled = false;
            setMsg('err', '网络异常，请稍后重试');
          });
      });
    }

    var copyBtn = dlg.querySelector('#nnmCopyCodeBtn');
    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        copyText(_resetSession && _resetSession.code_text ? _resetSession.code_text : '', copyBtn);
      });
    }

    var resetAgain = dlg.querySelector('#nnmResetAgain');
    if (resetAgain) {
      resetAgain.addEventListener('click', function () {
        _resetSession = null;
        renderDialog();
      });
    }

    var resetConfirmForm = dlg.querySelector('#nnmResetConfirmForm');
    if (resetConfirmForm) {
      resetConfirmForm.addEventListener('submit', function (e) {
        e.preventDefault();
        if (_busy) return;
        var new_password = dlg.querySelector('#nnmResetNewPass').value || '';
        if (new_password.length < 6 || new_password.length > 72) {
          setMsg('err', '新密码长度需在 6–72 位之间');
          return;
        }
        var btn = dlg.querySelector('#nnmSubmitBtn');
        _busy = true;
        if (btn) btn.disabled = true;
        setMsg('', '');
        apiPost('/api/member/password/reset/confirm', {
          identifier: _resetSession && _resetSession.identifier,
          new_password: new_password,
        }).then(function (res) {
          _busy = false;
          if (btn) btn.disabled = false;
          var d = res.data || {};
          if (!res.ok) {
            setMsg('err', d.error || '重置失败，请稍后重试');
            return;
          }
          if (d.status === 'pending') {
            setMsg('info', d.message || '尚未检测到改密弹幕，请发送后等待几秒再试');
            return;
          }
          if (d.status === 'expired') {
            setMsg('err', d.message || '口令已过期，请重新获取口令');
            return;
          }
          if (d.status === 'reset' || d.ok) {
            var recUser = d.username || '';
            _resetSession = null;
            _prefillUsername = recUser;
            _activeTab = 'login';
            renderDialog();
            setMsg('ok', recUser ? ('密码已重置！已为你填入用户名：' + recUser) : '密码已重置，请使用新密码登录');
          } else {
            setMsg('info', d.message || '正在等待弹幕确认，请稍后重试');
          }
        }).catch(function () {
          _busy = false;
          if (btn) btn.disabled = false;
          setMsg('err', '网络异常，请稍后重试');
        });
      });
    }

    var pwdForm = dlg.querySelector('#nnmPwdForm');
    if (pwdForm) {
      pwdForm.addEventListener('submit', function (e) {
        e.preventDefault();
        if (_busy) return;
        var old_password = dlg.querySelector('#nnmOldPwd').value || '';
        var new_password = dlg.querySelector('#nnmNewPwd').value || '';
        if (!old_password || new_password.length < 6 || new_password.length > 72) {
          setMsg('err', '请输入当前密码，且新密码长度为 6–72 位');
          return;
        }
        var btn = dlg.querySelector('#nnmSubmitBtn');
        _busy = true;
        if (btn) btn.disabled = true;
        setMsg('', '');
        apiPost('/api/member/password', {
          old_password: old_password,
          new_password: new_password,
        }).then(function (res) {
          _busy = false;
          if (btn) btn.disabled = false;
          if (!res.ok) {
            setMsg('err', (res.data && res.data.error) || '修改密码失败');
            return;
          }
          dlg.querySelector('#nnmOldPwd').value = '';
          dlg.querySelector('#nnmNewPwd').value = '';
          setMsg('ok', (res.data && res.data.message) || '密码修改成功');
        }).catch(function () {
          _busy = false;
          if (btn) btn.disabled = false;
          setMsg('err', '网络异常，请稍后重试');
        });
      });
    }

    var delForm = dlg.querySelector('#nnmDelForm');
    if (delForm) {
      delForm.addEventListener('submit', function (e) {
        e.preventDefault();
        if (_busy) return;
        var password = dlg.querySelector('#nnmDelPwd').value || '';
        if (!password) {
          setMsg('err', '请输入当前密码以确认注销');
          return;
        }
        var btn = dlg.querySelector('#nnmSubmitBtn');
        _busy = true;
        if (btn) btn.disabled = true;
        setMsg('', '');
        apiPost('/api/member/delete', { password: password })
          .then(function (res) {
            _busy = false;
            if (btn) btn.disabled = false;
            if (!res.ok) {
              setMsg('err', (res.data && res.data.error) || '注销失败，请检查密码');
              return;
            }
            closeModal();
            refresh({ force: true, broadcast: true, reason: 'delete' });
          })
          .catch(function () {
            _busy = false;
            if (btn) btn.disabled = false;
            setMsg('err', '网络异常，请稍后重试');
          });
      });
    }
  }

  function openModal(tab) {
    injectStyles();
    var allowed = { login: 1, register: 1, reset: 1, password: 1, delete: 1 };
    _activeTab = allowed[tab] ? tab : 'login';
    if ((_activeTab === 'password' || _activeTab === 'delete') && !_state.logged_in) {
      _activeTab = 'login';
    }
    if (_activeTab === 'register' && !_captcha) {
      // renderDialog will trigger loadCaptcha()
    }
    closeDropdown();
    renderDialog();
  }

  function refresh(opts) {
    var force = !!(opts && opts.force);
    var fromBroadcast = !!(opts && opts.fromBroadcast);
    var shouldBroadcast = !!(opts && opts.broadcast);
    if (!force && _inFlight) return _inFlight;

    var seq = ++_reqSeq;
    var prevLoaded = _state.loaded && _state.ok;
    var prevKey = _state.logged_in && _state.member ? ('m:' + _state.member.id) : 'g';

    var p = apiGet('/api/member/me')
      .then(function (res) {
        if (seq !== _reqSeq) return getState();
        if (res && res.ok) {
          var d = res.data || {};
          _state = {
            loaded: true,
            ok: true,
            logged_in: !!d.logged_in,
            member: d.member || null,
            is_super_admin: !!d.is_super_admin,
            is_admin: !!d.is_admin,
            revenue_policy: d.revenue_policy || null,
          };
          _lastLoadedAt = Date.now();
          var nextKey = _state.logged_in && _state.member ? ('m:' + _state.member.id) : 'g';
          renderNav();
          emitChange();
          if (!fromBroadcast && (shouldBroadcast || (prevLoaded && prevKey !== nextKey))) {
            broadcastAuthChange((opts && opts.reason) || 'sync');
          }
        } else {
          _state.loaded = true;
          _state.ok = false;
          _lastLoadedAt = 0;
          renderNav();
        }
        return getState();
      })
      .catch(function () {
        if (seq !== _reqSeq) return getState();
        _state.loaded = true;
        _state.ok = false;
        _lastLoadedAt = 0;
        renderNav();
        return getState();
      });

    _inFlight = p;
    var clear = function () { if (_inFlight === p) _inFlight = null; };
    p.then(clear, clear);
    return p;
  }

  function ready(opts) {
    var force = !!(opts && opts.force);
    var maxAge = (opts && typeof opts.maxAgeMs === 'number') ? opts.maxAgeMs : _READY_FRESH_MS;
    if (!force) {
      if (_inFlight) return _inFlight;
      if (_state.loaded && _state.ok && _lastLoadedAt > 0 && (Date.now() - _lastLoadedAt) < maxAge) {
        return Promise.resolve(getState());
      }
    }
    return refresh({ force: force });
  }

  function bindGlobalListeners() {
    if (_globalBound) return;
    _globalBound = true;
    document.addEventListener('click', function (e) {
      if (!_dropdownOpen) return;
      var mount = getMountEl();
      if (mount && !mount.contains(e.target)) {
        closeDropdown();
      }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        var dlg = document.getElementById(DIALOG_ID);
        if (dlg && !dlg.hidden) {
          closeModal();
        } else if (_dropdownOpen) {
          closeDropdown();
        }
      }
    });
  }

  var _SITE_NOTICE_DISMISS_KEY = 'nncm_site_notice_dismissed_v1';
  var _siteNoticeLoaded = false;

  function safeSiteNoticeUrl(raw) {
    var u = String(raw || '').trim();
    if (!u) return '';
    if (u.charAt(0) === '#' || (u.charAt(0) === '/' && u.charAt(1) !== '/')) return u;
    if (/^https?:\/\//i.test(u)) return u;
    return '';
  }

  function isSameNoticeTarget(href) {
    if (!href || href.charAt(0) !== '/' || href.charAt(1) === '/') return false;
    var parts = href.split('#');
    var targetPath = parts[0].split('?')[0].replace(/\/+$/, '') || '/';
    var curPath = (typeof location !== 'undefined' && location && location.pathname)
      ? String(location.pathname).replace(/\/+$/, '') || '/'
      : '';
    if (!curPath || targetPath !== curPath) return false;
    return !parts[1];
  }

  function renderSharedSiteNotice(el, notice) {
    if (!el) return;
    if (!notice || !notice.enabled || !notice.text) {
      el.hidden = true;
      el.innerHTML = '';
      return;
    }
    var ver = String(notice.updated_at || notice.text);
    if (notice.dismissible !== false) {
      try {
        if (localStorage.getItem(_SITE_NOTICE_DISMISS_KEY) === ver) {
          el.hidden = true;
          return;
        }
      } catch (e) {}
    }
    var tone = (notice.tone === 'warn' || notice.tone === 'alert') ? notice.tone : 'info';
    el.className = 'site-notice-bar is-' + tone;
    var safeLink = safeSiteNoticeUrl(notice.link);
    var showLink = !!(safeLink && !isSameNoticeTarget(safeLink));
    var isExt = /^https?:\/\//i.test(safeLink);
    var linkHtml = showLink
      ? ('<a class="site-notice-link" href="' + esc(safeLink) + '"' + (isExt ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' + esc(notice.link_text || '查看详情') + ' ↗</a>')
      : '';
    var closeHtml = notice.dismissible !== false
      ? '<button type="button" class="site-notice-close" aria-label="关闭本条公告" title="暂时关闭"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" width="14" height="14" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg></button>'
      : '';
    el.innerHTML =
      '<div class="site-notice-in">' +
        '<div class="site-notice-body">' +
          '<span class="site-notice-tag">' + esc(notice.tag || '全站公告') + '</span>' +
          '<span class="site-notice-text" title="' + esc(notice.text) + '">' + esc(notice.text) + '</span>' +
        '</div>' +
        '<div class="site-notice-acts">' + linkHtml + closeHtml + '</div>' +
      '</div>';
    el.hidden = false;
    var btn = el.querySelector ? el.querySelector('.site-notice-close') : null;
    if (btn) {
      btn.addEventListener('click', function () {
        el.hidden = true;
        try { localStorage.setItem(_SITE_NOTICE_DISMISS_KEY, ver); } catch (e) {}
      });
    }
  }

  function mountAutoSiteNotice() {
    if (_siteNoticeLoaded) return;
    var el = document.getElementById ? document.getElementById('siteNoticeBar') : null;
    if (!el || !el.getAttribute || el.getAttribute('data-auto-notice') !== '1') return;
    _siteNoticeLoaded = true;
    apiGet('/api/cosmos/site-notice').then(function (res) {
      var notice = res && res.ok && res.data ? (res.data.notice || res.data.site_notice) : null;
      if (notice) renderSharedSiteNotice(el, notice);
    }).catch(function () {});
  }

  function init(opts) {
    injectStyles();
    bindGlobalListeners();
    ensureAuthChannel();
    if (opts && opts.mount) _mountSel = opts.mount;
    if (opts && typeof opts.onAuthChange === 'function') _onAuthChange = opts.onAuthChange;
    renderNav();
    mountAutoSiteNotice();
    return ready();
  }

  ensureAuthChannel();

  window.NNMemberUI = {
    init: init,
    openModal: openModal,
    refresh: refresh,
    ready: ready,
    getState: getState,
  };
})();
