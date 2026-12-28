/* Xiaowei · 0609 Twin Rabbit Hole Theater & Moonlit Carrot Meadow controller.
   Integrates with window.XiaoweiTheme, window.XiaoweiPhotoQuality, and #viewer lightbox. */
(() => {
  'use strict';

  const asset = (name) => '/stars/xiaowei/assets/' + name;
  const thumbUrl = (file) => (window.XiaoweiPhotoQuality ? window.XiaoweiPhotoQuality.thumb(asset(file)) : asset(file));
  const pad = (n) => String(n).padStart(2, '0');
  const reduced = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  const SETS = {
    light: {
      act: 'ACT I · WHITE RABBIT DAY',
      headline: '白昼糖霜兔的秘密剧场',
      lead: '推开 0609 兔耳穹门，白天是抱着邦尼兔的软萌小白兔；拉下右上怀表幕绳，瞬间翻转为红玫瑰与星夜里的漆皮黑兔。',
      flipLabel: '翻面看午夜黑兔',
      cordTip: '拉我切「黑兔夜」',
      burrowCta: '进入日光兔窝',
      scrollCue: '往下滑，进入日光兔窝',
      burrowEyebrow: 'SUNLIT WARREN · GEMINI 0609',
      burrowTitle: '日光兔窝 · 客厅式导览',
      burrowLead: '白昼阳光落进 0609 兔窝客厅，小唯的写真、切片、69 款小卡、软软小屋、声音工坊与豆奶来信都在这 6 间奶油拱室里。',
      slides: [
        { file: 'look-47.webp', code: 'NO.47 · WHITE RABBIT', title: '白兔阶梯 · 纯白毛绒耳' },
        { file: 'morning.jpg', code: 'NO.09 · BASHFUL BUNNY', title: '晨光邦尼兔 · 温柔日常' },
        { file: 'look-19.webp', code: 'NO.19 · SNOWY EARS', title: '雪绒耳朵 · 甜霜冬日' },
        { file: 'frame-6.webp', code: 'NO.06 · PAPER UMBRELLA', title: '青衫油纸伞 · 庭院暖阳' },
      ],
    },
    dark: {
      act: 'ACT II · MIDNIGHT BLACK RABBIT',
      headline: '午夜漆皮兔的双子舞台',
      lead: '幕布落下，灯光转暗。黑兔耳、红玫瑰与星夜流光依次点亮，带你潜入小唯另一面酷甜迷人的双子舞台现场。',
      flipLabel: '翻回白昼小白兔',
      cordTip: '拉我切「白兔昼」',
      burrowCta: '进入地下兔窝',
      scrollCue: '往下滑，进入地下暖灯兔窝',
      burrowEyebrow: 'UNDERGROUND WARREN · GEMINI 0609',
      burrowTitle: '地下暖灯兔窝 · 客厅式导览',
      burrowLead: '夜幕降临，暖灯点亮树根下的 6 间丝绒拱室，推门直达小唯的写真、切片、69 款小卡、软软小屋、声音工坊与豆奶来信。',
      slides: [
        { file: 'look-40.webp', code: 'NO.40 · BLACK RABBIT', title: '黑兔星夜 · 午夜漆皮耳' },
        { file: 'frame-5.webp', code: 'NO.05 · GOLDEN CURLS', title: '暗夜金卷 · 剧场定格' },
        { file: 'look-35.webp', code: 'NO.35 · CRIMSON ROSE', title: '窗边红玫瑰 · 微醺灯影' },
        { file: 'portrait-night.jpg', code: 'NO.02 · NIGHT GLOW', title: '夜色微光 · 樱粉长发' },
      ],
    },
  };

  const GALLERY_PICKS = [
    { file: 'look-47.webp', alt: '白兔阶梯' },
    { file: 'look-40.webp', alt: '黑兔星夜' },
    { file: 'morning.jpg', alt: '晨光邦尼兔' },
    { file: 'look-35.webp', alt: '窗边红玫瑰' },
  ];

  const DEFAULT_QUOTES = [
    '豆奶们，我来咯！',
    '可爱捏，兔子竖起了长耳朵',
    '软软正在楼下窗边打盹呢',
    '今天 0609 山坡的月光超温柔',
    '拉一下右上怀表，可以看双面小唯',
  ];

  const SVG = {
    star: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5 9.6 6.4 14.5 8 9.6 9.6 8 14.5 6.4 9.6 1.5 8 6.4 6.4Z"/></svg>',
    flip: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h11l-3-3m3 3-3 3M17 17H6l3 3m-3-3 3-3"/></svg>',
    down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14m0 0-5-5m5 5 5-5"/></svg>',
    zoom: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5M11 8v6M8 11h6"/></svg>',
    watch: '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="17.5" r="9"/><path d="M16 12.5v5l3.5 2"/><path d="M12.5 5.4c-.8-2.2-2.6-2.4-2.8-.6-.2 1.5.8 3.2 2.2 4M19.5 5.4c.8-2.2 2.6-2.4 2.8-.6.2 1.5-.8 3.2-2.2 4"/></svg>',
    carrot: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 15.5 6.5a2.8 2.8 0 0 1 4 4L9 19a1.4 1.4 0 0 1-2-2Z"/><path d="M16 6V2.5M18 8h3.5"/></svg>',
  };

  let mounted = false;
  let hostRoot = null;
  let context = null;
  let slideIdx = 0;
  let slideReqId = 0;
  let paused = false;
  let autoTimer = 0;
  let flipTimer1 = 0;
  let flipTimer2 = 0;
  let flipping = false;
  let starRaf = 0;
  let meadowRaf = 0;
  let starVisible = true;
  let meadowVisible = false;
  let fedCount = 0;
  let observers = [];
  let cleanups = [];

  function getMode() {
    return window.XiaoweiTheme?.getResolved() === 'dark' ? 'dark' : 'light';
  }

  function readLocalStats() {
    let cardsOwned = 0;
    try {
      const raw = JSON.parse(localStorage.getItem('gemini.secret13') || localStorage.getItem('gemini.collection69') || 'null');
      if (Array.isArray(raw?.counts)) {
        cardsOwned = raw.counts.filter((n) => Number(n) > 0).length;
      }
    } catch {}

    let fishCoins = 0;
    let careDone = 0;
    try {
      const cozy = JSON.parse(localStorage.getItem('xiaowei.cozy.home.v1') || 'null');
      fishCoins = Math.max(0, Number(cozy?.coins) || 0);
      careDone = Array.isArray(cozy?.done) ? cozy.done.length : 0;
    } catch {}

    return { cardsOwned: Math.min(69, cardsOwned), fishCoins, careDone };
  }

  function getQuotes(ctx) {
    const raw = ctx?.library?.danmaku;
    if (Array.isArray(raw) && raw.length) {
      const texts = raw.map((d) => String(d?.text || '').trim()).filter((t) => t.length >= 2 && t.length <= 18);
      if (texts.length) return [...new Set([...texts, ...DEFAULT_QUOTES])];
    }
    return DEFAULT_QUOTES;
  }

  function renderClipsMarkup(ctx) {
    const { esc, safe, renderCover } = ctx;
    const list = (ctx.data?.clips || ctx.library?.original_clips || []).filter((v) => safe(v?.url));
    const picks = list.slice(0, 2);
    if (!picks.length) {
      return '<p class="xwr-room-desc">热门切片同步中，点右上入口查看完整舞台与回放。</p>';
    }
    return `<div class="xwr-clip-grid">${picks
      .map((c) => {
        const meta = [c.author_nick, c.duration].filter(Boolean).join(' · ') || 'B站精选';
        return `<a class="xwr-clip-card" href="${safe(c.url)}" target="_blank" rel="noopener noreferrer">
          <div class="media">${renderCover(c, true)}</div>
          <div class="xwr-clip-body">
            <h4 class="xwr-clip-title" title="${esc(c.title)}">${esc(c.title)}</h4>
            <div class="xwr-clip-meta">${esc(meta)}</div>
          </div>
        </a>`;
      })
      .join('')}</div>`;
  }

  function renderNotesMarkup(ctx) {
    const { esc } = ctx;
    const raw = Array.isArray(ctx.data?.notes) && ctx.data.notes.length
      ? ctx.data.notes
      : ctx.library?.original_notes || [];
    const sorted = [...raw]
      .filter((n) => n && String(n.content || '').trim())
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || Number(b.likes || 0) - Number(a.likes || 0))
      .slice(0, 2);
    if (!sorted.length) {
      return '<p class="xwr-room-desc">胡萝卜邮筒正等着第一封豆奶来信。</p>';
    }
    return `<div class="xwr-notes-list">${sorted
      .map((n) => {
        const badge = n.member_verified ? ' · 已认证豆奶' : '';
        const likes = Number(n.likes || 0);
        return `<article class="xwr-note-card">
          <p>${esc(n.content)}</p>
          <div class="xwr-note-foot">
            <span class="xwr-note-nick">${esc(n.nick || '匿名豆奶')}${badge}</span>
            <span>${likes > 0 ? likes + ' 赞' : '精选来信'}</span>
          </div>
        </article>`;
      })
      .join('')}</div>`;
  }

  function renderCloudHint(ctx, kind) {
    const logged = Boolean(ctx?.member?.logged_in && ctx?.member?.member?.id);
    const esc = ctx?.esc || ((v) => String(v ?? ''));
    const name = esc(ctx?.memberName || '水友');
    if (kind === 'cards') {
      return logged
        ? `<div class="xwr-cloud-hint" data-cloud-room="cards" data-logged="1"><span>☁ 已登录（${name}），69 款小卡与签到已开启云端同步</span></div>`
        : '<div class="xwr-cloud-hint" data-cloud-room="cards" data-logged="0"><span>未登录仅存本机，登录后可云端保存进度</span><button type="button" class="xwr-cloud-hint-btn" data-open-login>去登录 →</button></div>';
    }
    if (kind === 'club') {
      return logged
        ? '<div class="xwr-cloud-hint" data-cloud-room="club" data-logged="1"><span>☁ 护照、便利店与秘密册已开启云同步（小鱼干保存在本机）</span></div>'
        : '<div class="xwr-cloud-hint" data-cloud-room="club" data-logged="0"><span>护照签到、便利店与秘密册登录后可云端保存</span><button type="button" class="xwr-cloud-hint-btn" data-open-login>去登录 →</button></div>';
    }
    return logged
      ? `<div class="xwr-cloud-hint" data-cloud-room="wall" data-logged="1"><span>☁ 已登录：${name} · 留言自动同步认证徽章与装扮</span></div>`
      : '<div class="xwr-cloud-hint" data-cloud-room="wall" data-logged="0"><span>游客可直接留言；登录并绑定虎牙可带认证徽章与装扮</span><button type="button" class="xwr-cloud-hint-btn" data-open-login>去登录 →</button></div>';
  }

  function renderHome(ctx) {
    const mode = getMode();
    const cfg = SETS[mode];
    const current = cfg.slides[slideIdx % cfg.slides.length];
    const stats = readLocalStats();
    const cardPct = Math.round((stats.cardsOwned / 69) * 100);
    const { esc } = ctx;

    return `
      <div class="xwr-home" data-twin="${mode}">
        <div class="xwr-iris" id="xwrIris" aria-hidden="true"></div>

        <section class="xwr-theater" id="xwrTheater" aria-label="小唯 0609 双面兔子洞剧场">
          <div class="xwr-cord-dock">
            <button class="xwr-cord-btn" id="xwrCord" type="button" aria-label="拉动怀表切换白兔昼与黑兔夜">
              <span class="xwr-cord-line"></span>
              <span class="xwr-watch">${SVG.watch}</span>
              <span class="xwr-cord-tip" id="xwrCordTip">${cfg.cordTip}</span>
            </button>
          </div>
          <canvas class="xwr-stars" id="xwrStars" aria-hidden="true"></canvas>

          <div class="xwr-curtains" id="xwrCurtains" aria-hidden="true">
            <svg class="xwr-curtain-l" viewBox="0 0 260 900" preserveAspectRatio="none">
              <path d="M0 0 H210 C150 180 230 340 130 520 C70 630 165 770 110 900 H0 Z" fill="var(--xwr-curtain-1)"/>
              <path d="M0 0 H145 C95 200 165 380 88 560 C46 660 112 790 66 900 H0 Z" fill="var(--xwr-curtain-2)"/>
              <path d="M0 0 H82 C52 210 105 400 44 610 C22 700 62 810 28 900 H0 Z" fill="var(--xwr-curtain-3)"/>
            </svg>
            <svg class="xwr-curtain-r" viewBox="0 0 260 900" preserveAspectRatio="none">
              <path d="M0 0 H210 C150 180 230 340 130 520 C70 630 165 770 110 900 H0 Z" fill="var(--xwr-curtain-1)"/>
              <path d="M0 0 H145 C95 200 165 380 88 560 C46 660 112 790 66 900 H0 Z" fill="var(--xwr-curtain-2)"/>
              <path d="M0 0 H82 C52 210 105 400 44 610 C22 700 62 810 28 900 H0 Z" fill="var(--xwr-curtain-3)"/>
            </svg>
          </div>

          <div class="xwr-stage">
            <div class="xwr-copy">
              <span class="xwr-act-pill" id="xwrAct">${SVG.star}<span>${cfg.act}</span></span>
              <h1 class="xwr-script">Xiao Wei</h1>
              <p class="xwr-headline" id="xwrHeadline">${cfg.headline}</p>
              <p class="xwr-lead" id="xwrLead">${cfg.lead}</p>

              <a class="live" href="https://www.huya.com/31461014" target="_blank" rel="noopener noreferrer">
                <div>
                  <strong aria-live="polite">正在查询直播状态</strong>
                  <span>虎牙直播间 31461014 ↗</span>
                </div>
              </a>

              <div class="xwr-cta-row">
                <button class="xwr-btn xwr-btn-primary" id="xwrFlipBtn" type="button">${SVG.flip}<span>${cfg.flipLabel}</span></button>
                <a class="xwr-btn xwr-btn-ghost" href="#xwrBurrow">${SVG.down}<span id="xwrBurrowCta">${cfg.burrowCta}</span></a>
              </div>
            </div>

            <div class="xwr-portal-col">
              <div class="xwr-portal-ears" aria-hidden="true">
                <svg viewBox="0 0 220 120">
                  <g class="xwr-ear-l">
                    <path d="M74 112 C48 74 34 28 52 10 C68 -6 94 28 96 98 Z" fill="var(--xwr-surface-solid)" stroke="var(--xwr-gold)" stroke-width="2"/>
                    <path d="M73 102 C57 72 48 36 58 23 C68 12 84 38 86 92 Z" fill="var(--xwr-accent-soft)"/>
                  </g>
                  <g class="xwr-ear-r">
                    <path d="M146 112 C172 74 186 28 168 10 C152 -6 126 28 124 98 Z" fill="var(--xwr-surface-solid)" stroke="var(--xwr-gold)" stroke-width="2"/>
                    <path d="M147 102 C163 72 172 36 162 23 C152 12 136 38 134 92 Z" fill="var(--xwr-accent-soft)"/>
                  </g>
                  <path d="M110 74 L113 84 L123 87 L113 90 L110 100 L107 90 L97 87 L107 84 Z" fill="var(--xwr-gold)"/>
                </svg>
              </div>

              <div class="xwr-arch">
                <div class="xwr-arch-inner">
                  <img class="xwr-arch-img" id="xwrPortalImg" src="${asset(current.file)}" alt="${esc(current.title)}" decoding="async" fetchpriority="high">
                  <div class="xwr-arch-vignette"></div>
                  <div class="xwr-arch-meta">
                    <div>
                      <small id="xwrPortalCode">${current.code}</small>
                      <strong id="xwrPortalTitle">${current.title}</strong>
                    </div>
                    <div class="xwr-arch-actions">
                      <button class="xwr-arch-zoom" id="xwrPortalZoom" type="button" aria-label="查看无损原图" title="查看无损原图">${SVG.zoom}</button>
                      <button class="xwr-arch-flip-chip" id="xwrChipFlip" type="button">镜面翻牌</button>
                    </div>
                  </div>
                </div>

                <button class="xwr-stage-bunny" id="xwrStageBunny" type="button" aria-label="戳一戳舞台小兔">
                  <svg viewBox="0 0 100 100" width="86" height="86" aria-hidden="true">
                    <ellipse cx="38" cy="24" rx="7.6" ry="21" transform="rotate(-12 38 24)" fill="var(--xwr-surface-solid)" stroke="var(--xwr-gold)" stroke-width="2"/>
                    <ellipse cx="60" cy="23" rx="7.6" ry="21" transform="rotate(11 60 23)" fill="var(--xwr-surface-solid)" stroke="var(--xwr-gold)" stroke-width="2"/>
                    <ellipse cx="39" cy="25" rx="3.8" ry="12.5" transform="rotate(-12 39 25)" fill="var(--xwr-accent)" opacity="0.34"/>
                    <ellipse cx="59" cy="24" rx="3.8" ry="12.5" transform="rotate(11 59 24)" fill="var(--xwr-accent)" opacity="0.34"/>
                    <ellipse cx="50" cy="64" rx="25" ry="23" fill="var(--xwr-surface-solid)" stroke="var(--xwr-gold)" stroke-width="2"/>
                    <circle cx="76" cy="70" r="7.5" fill="var(--xwr-surface-solid)" stroke="var(--xwr-gold)" stroke-width="2"/>
                    <circle cx="41" cy="57" r="2.9" fill="var(--xwr-ink)"/>
                    <circle cx="57" cy="57" r="2.9" fill="var(--xwr-ink)"/>
                    <path d="M46 63 Q49 66 52 63" fill="none" stroke="var(--xwr-accent)" stroke-width="2" stroke-linecap="round"/>
                    <circle cx="34" cy="62" r="3.4" fill="var(--xwr-accent)" opacity="0.26"/>
                    <circle cx="64" cy="62" r="3.4" fill="var(--xwr-accent)" opacity="0.26"/>
                  </svg>
                </button>
              </div>
            </div>

            <div class="xwr-wing-panel">
              <div class="xwr-wing-grid" aria-label="同系列精选写真预览">
                ${[1, 2]
                  .map((offset, wingSlot) => {
                    const idx = (slideIdx + offset) % cfg.slides.length;
                    const s = cfg.slides[idx];
                    return `<button class="xwr-wing-card${wingSlot === 1 ? ' is-staggered' : ''}" type="button" data-xwr-wing="${wingSlot}" data-xwr-slide="${idx}" aria-label="切至主画框：${esc(s.title)}">
                      <img src="${esc(thumbUrl(s.file))}" alt="${esc(s.title)}" loading="lazy" decoding="async">
                      <span class="xwr-wing-vignette" aria-hidden="true"></span>
                      <span class="xwr-wing-cap">
                        <small>${esc(s.code.split('·')[0].trim())}</small>
                        <strong>${esc(s.title.split('·')[0].trim())}</strong>
                      </span>
                      <span class="xwr-wing-hint" aria-hidden="true">切换主展</span>
                    </button>`;
                  })
                  .join('')}
              </div>

              <div class="xwr-film-rail" aria-label="双子写真切换">
                <span class="xwr-film-count" id="xwrFilmCount">${pad(slideIdx + 1)}/${pad(cfg.slides.length)}</span>
                <div class="xwr-film-dots" id="xwrFilmDots">
                  ${cfg.slides
                    .map(
                      (s, i) => `<button class="xwr-film-dot${i === slideIdx ? ' is-active' : ''}" data-xwr-slide="${i}" type="button" aria-label="切换到 ${esc(s.title)}" aria-pressed="${i === slideIdx}">
                        <img src="${esc(thumbUrl(s.file))}" alt="" loading="lazy" decoding="async">
                      </button>`,
                    )
                    .join('')}
                </div>
                <div class="xwr-film-ctrls">
                  <button class="xwr-film-ctrl" id="xwrPrevBtn" type="button" aria-label="上一张写真">‹</button>
                  <button class="xwr-film-ctrl" id="xwrPauseBtn" type="button" aria-label="${paused ? '继续轮播' : '暂停轮播'}">${paused ? '▶' : 'Ⅱ'}</button>
                  <button class="xwr-film-ctrl" id="xwrNextBtn" type="button" aria-label="下一张写真">›</button>
                </div>
              </div>
            </div>
          </div>

          <canvas class="xwr-meadow-canvas" id="xwrMeadowCanvas" aria-label="首屏糖霜月光草坡，点击空白处或草坡掉落胡萝卜吸引小兔跑来"></canvas>
          <div class="xwr-meadow-hit" id="xwrMeadowHit" aria-hidden="true"></div>
          <div class="xwr-meadow-bar" id="xwrMeadowBand">
            <button class="xwr-meadow-pill" id="xwrMeadowStatus" type="button" aria-label="点击投喂胡萝卜唤醒草坡小兔">${SVG.carrot}<span>点空白处掉胡萝卜 · 唤醒小兔</span></button>
            <a class="xwr-scroll-cue" href="#xwrBurrow">
              <span id="xwrScrollCue">${cfg.scrollCue}</span>
              <span>↓</span>
            </a>
            <button class="xwr-carrot-btn" id="xwrDropCarrot" type="button">投喂胡萝卜</button>
          </div>
        </section>

        <section class="xwr-burrow" id="xwrBurrow" aria-labelledby="xwrBurrowTitle">
          <div class="xwr-burrow-inner">
            <div class="xwr-burrow-head">
              <div>
                <small id="xwrBurrowEyebrow">${cfg.burrowEyebrow}</small>
                <h2 id="xwrBurrowTitle">${cfg.burrowTitle}</h2>
              </div>
              <p id="xwrBurrowLead">${cfg.burrowLead}</p>
            </div>

            <div class="xwr-rooms">
              <div class="xwr-room xwr-span-7">
                <div class="xwr-room-top">
                  <span class="xwr-room-tag">ROOM 01 · GALLERY</span>
                  <a class="xwr-room-go" href="#/gallery">翻开全部图集 →</a>
                </div>
                <div>
                  <h3 class="xwr-room-title">拱廊写真画廊</h3>
                  <p class="xwr-room-desc">白兔阶梯、黑兔星夜、窗边红玫瑰与粉丝二创精选，点任意一幅直接查看无损原图。</p>
                </div>
                <div class="xwr-gallery-strip">
                  ${GALLERY_PICKS.map(
                    (g, idx) => `<button class="xwr-gallery-tile" type="button" data-xwr-zoom="${esc(asset(g.file))}" data-xwr-zoom-idx="${idx}" aria-label="查看大图：${esc(g.alt)}">
                      <img src="${esc(thumbUrl(g.file))}" alt="${esc(g.alt)}" loading="lazy" decoding="async">
                    </button>`,
                  ).join('')}
                </div>
              </div>

              <div class="xwr-room xwr-span-5">
                <div class="xwr-room-top">
                  <span class="xwr-room-tag">ROOM 02 · 69 CARDS</span>
                  <a class="xwr-room-go" href="#/cards">去抽小卡 →</a>
                </div>
                <div>
                  <h3 class="xwr-room-title">0609 魔术抽卡屋</h3>
                  <p class="xwr-room-desc">69 款双子限定小卡、重复卡合成与星图收藏，支持本机游玩与登录后云端同步。</p>
                </div>
                <div class="xwr-card-preview">
                  <a class="xwr-card-foil" href="#/cards" aria-label="前往抽小卡">
                    <img src="${esc(thumbUrl('frame-1.webp'))}" alt="0609 小卡预览" loading="lazy" decoding="async">
                  </a>
                  <div>
                    <p class="xwr-room-desc">每日签到按累计天数 × 7 领取抽卡次数，支持整册导出保存。</p>
                    <div class="xwr-stat-meter">
                      <div class="xwr-stat-row"><span>本机已收集图鉴</span><strong>${stats.cardsOwned} / 69</strong></div>
                      <div class="xwr-bar"><i style="width:${Math.max(4, cardPct)}%"></i></div>
                    </div>
                  </div>
                </div>
                <div id="xwrRoomCloudCards">${renderCloudHint(ctx, 'cards')}</div>
              </div>

              <div class="xwr-room xwr-span-7">
                <div class="xwr-room-top">
                  <span class="xwr-room-tag">ROOM 03 · STAGE</span>
                  <div class="xwr-quick-links">
                    <a href="#/dance">舞蹈舞台</a>
                    <a href="#/clips">全部切片 →</a>
                  </div>
                </div>
                <div>
                  <h3 class="xwr-room-title">阁楼舞池与精选切片</h3>
                  <p class="xwr-room-desc">收录 B 站热门名场面与纯享舞蹈回放，封面均经同源安全缓存。</p>
                </div>
                <div id="xwrBurrowClips">${renderClipsMarkup(ctx)}</div>
              </div>

              <div class="xwr-room xwr-span-5">
                <div class="xwr-room-top">
                  <span class="xwr-room-tag">ROOM 04 · RUANRUAN &amp; CLUB</span>
                  <a class="xwr-room-go" href="#/club">进豆奶小屋 →</a>
                </div>
                <div>
                  <h3 class="xwr-room-title">软软与豆奶小屋</h3>
                  <p class="xwr-room-desc">窗边陪软软玩耍、攒小鱼干布置房间、每日签到护照与人生四格。</p>
                </div>
                <div class="xwr-club-row">
                  <a class="xwr-club-photo" href="#/club" aria-label="前往软软与豆奶小屋">
                    <img src="${esc(thumbUrl('cloud.jpg'))}" alt="小唯与软软" loading="lazy" decoding="async">
                  </a>
                  <div>
                    <p class="xwr-room-desc">本机已攒 <strong>${stats.fishCoins}</strong> 条小鱼干，今日陪伴进度 <strong>${stats.careDone}/3</strong>。</p>
                    <div class="xwr-chips">
                      <span class="xwr-chip">护照签到</span>
                      <span class="xwr-chip">软软陪伴</span>
                      <span class="xwr-chip">人生四格</span>
                    </div>
                  </div>
                </div>
                <div id="xwrRoomCloudClub">${renderCloudHint(ctx, 'club')}</div>
              </div>

              <div class="xwr-room xwr-span-5">
                <div class="xwr-room-top">
                  <span class="xwr-room-tag">ROOM 05 · VOICE STUDIO</span>
                  <a class="xwr-room-go" href="#/voice">打开工坊 →</a>
                </div>
                <div class="xwr-voice-box">
                  <div>
                    <h3 class="xwr-room-title">留声机声音工坊</h3>
                    <p class="xwr-room-desc">按需加载的原声按键、节奏鼓机、变声混音与匿名听力挑战，切页自动静音。</p>
                  </div>
                  <div class="xwr-eq" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
                </div>
                <div class="xwr-chips">
                  <span class="xwr-chip">原声按键</span>
                  <span class="xwr-chip">节拍鼓机</span>
                  <span class="xwr-chip">听力挑战</span>
                </div>
              </div>

              <div class="xwr-room xwr-span-7">
                <div class="xwr-room-top">
                  <span class="xwr-room-tag">ROOM 06 · 609 POSTBOX</span>
                  <a class="xwr-room-go" href="#/wall">写一封来信 →</a>
                </div>
                <div>
                  <h3 class="xwr-room-title">胡萝卜邮筒与 609 应援现场</h3>
                  <p class="xwr-room-desc">来自豆奶们的认证应援来信，也可以一键直达 609 灯海大秀、小唯档案与投稿页。</p>
                </div>
                <div id="xwrBurrowNotes">${renderNotesMarkup(ctx)}</div>
                <div class="xwr-quick-links">
                  <a href="#/wall">应援墙</a>
                  <a href="#/cheer">609 应援现场</a>
                  <a href="#/archive">小唯档案</a>
                  <a href="#/submit">水友投稿</a>
                </div>
                <div id="xwrRoomCloudWall">${renderCloudHint(ctx, 'wall')}</div>
              </div>
            </div>
          </div>
        </section>
      </div>
    `;
  }

  function applyHeroImage(img, file, sizes = '(max-width: 800px) 260px, 520px', priority = 'high') {
    if (!img) return;
    const url = asset(file);
    if (window.XiaoweiPhotoQuality) {
      window.XiaoweiPhotoQuality.hero(img, url, sizes, priority);
    } else {
      img.src = url;
    }
  }

  function paintWingCards(slides) {
    if (!hostRoot || !mounted) return;
    hostRoot.querySelectorAll('.xwr-wing-card').forEach((card) => {
      const slot = Number(card.dataset.xwrWing) || 0;
      const targetIdx = (slideIdx + slot + 1) % slides.length;
      const s = slides[targetIdx];
      if (!s) return;
      card.dataset.xwrSlide = String(targetIdx);
      card.setAttribute('aria-label', '切至主画框：' + s.title);
      const wingImg = card.querySelector('img');
      if (wingImg) {
        wingImg.loading = 'lazy';
        const hiddenByLayout = typeof window.innerWidth === 'number' && (window.innerWidth <= 860 || (slot === 1 && window.innerWidth <= 1260));
        if (hiddenByLayout) {
          wingImg.removeAttribute?.('srcset');
          wingImg.removeAttribute?.('sizes');
          wingImg.src = thumbUrl(s.file);
        } else {
          applyHeroImage(wingImg, s.file, '(max-width: 1260px) 240px, 300px', 'low');
        }
        wingImg.alt = s.title;
      }
      const sm = card.querySelector('.xwr-wing-cap small');
      const st = card.querySelector('.xwr-wing-cap strong');
      if (sm) sm.textContent = s.code.split('·')[0].trim();
      if (st) st.textContent = s.title.split('·')[0].trim();
    });
  }

  function paintSlide(idx, instant = false) {
    if (!hostRoot || !mounted) return;
    const mode = getMode();
    const slides = SETS[mode].slides;
    slideIdx = ((idx % slides.length) + slides.length) % slides.length;
    const item = slides[slideIdx];
    const img = hostRoot.querySelector('#xwrPortalImg');
    const code = hostRoot.querySelector('#xwrPortalCode');
    const title = hostRoot.querySelector('#xwrPortalTitle');
    const count = hostRoot.querySelector('#xwrFilmCount');
    if (code) code.textContent = item.code;
    if (title) title.textContent = item.title;
    if (count) count.textContent = `${pad(slideIdx + 1)}/${pad(slides.length)}`;

    hostRoot.querySelectorAll('.xwr-film-dot').forEach((btn, i) => {
      const on = i === slideIdx;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    paintWingCards(slides);

    if (img) {
      const reqId = ++slideReqId;
      img.classList.remove('is-fading');
      if (instant || reduced.matches) {
        applyHeroImage(img, item.file);
        img.alt = item.title;
      } else {
        const pre = new Image();
        applyHeroImage(pre, item.file);
        const reveal = () => {
          if (!mounted || !img.isConnected || reqId !== slideReqId) return;
          applyHeroImage(img, item.file);
          img.alt = item.title;
          requestAnimationFrame(() => {
            if (mounted && img.isConnected && reqId === slideReqId) img.classList.remove('is-fading');
          });
        };
        img.classList.add('is-fading');
        if (typeof pre.decode === 'function') {
          pre.decode().then(reveal, reveal);
        } else {
          setTimeout(reveal, 120);
        }
      }
    }
    scheduleAuto();
  }

  function syncThemeUI() {
    if (!hostRoot || !mounted) return;
    const mode = getMode();
    const cfg = SETS[mode];
    const homeEl = hostRoot.querySelector('.xwr-home');
    if (homeEl) homeEl.dataset.twin = mode;

    const actSpan = hostRoot.querySelector('#xwrAct span');
    const headline = hostRoot.querySelector('#xwrHeadline');
    const lead = hostRoot.querySelector('#xwrLead');
    const flipSpan = hostRoot.querySelector('#xwrFlipBtn span');
    const burrowCta = hostRoot.querySelector('#xwrBurrowCta');
    const scrollCue = hostRoot.querySelector('#xwrScrollCue');
    const cordTip = hostRoot.querySelector('#xwrCordTip');
    const burrowEyebrow = hostRoot.querySelector('#xwrBurrowEyebrow');
    const burrowTitle = hostRoot.querySelector('#xwrBurrowTitle');
    const burrowLead = hostRoot.querySelector('#xwrBurrowLead');
    if (actSpan) actSpan.textContent = cfg.act;
    if (headline) headline.textContent = cfg.headline;
    if (lead) lead.textContent = cfg.lead;
    if (flipSpan) flipSpan.textContent = cfg.flipLabel;
    if (burrowCta) burrowCta.textContent = cfg.burrowCta;
    if (scrollCue) scrollCue.textContent = cfg.scrollCue;
    if (cordTip) cordTip.textContent = cfg.cordTip;
    if (burrowEyebrow) burrowEyebrow.textContent = cfg.burrowEyebrow;
    if (burrowTitle) burrowTitle.textContent = cfg.burrowTitle;
    if (burrowLead) burrowLead.textContent = cfg.burrowLead;

    hostRoot.querySelectorAll('.xwr-film-dot').forEach((btn, i) => {
      const s = cfg.slides[i];
      if (!s) return;
      btn.setAttribute('aria-label', '切换到 ' + s.title);
      const im = btn.querySelector('img');
      if (im) im.src = thumbUrl(s.file);
    });
    paintSlide(0, true);
  }

  function triggerMagicFlip() {
    if (flipping || !hostRoot) return;
    flipping = true;
    clearTimeout(flipTimer1);
    clearTimeout(flipTimer2);
    const cord = hostRoot.querySelector('#xwrCord');
    const iris = hostRoot.querySelector('#xwrIris');
    const nextPref = getMode() === 'dark' ? 'light' : 'dark';

    cord?.classList.add('is-pulled');
    if (!reduced.matches) iris?.classList.add('is-closing');

    flipTimer1 = setTimeout(() => {
      flipTimer1 = 0;
      if (!mounted) return;
      window.XiaoweiTheme?.setPref(nextPref);
      iris?.classList.remove('is-closing');
      flipTimer2 = setTimeout(() => {
        flipTimer2 = 0;
        cord?.classList.remove('is-pulled');
        flipping = false;
      }, 200);
    }, reduced.matches ? 20 : 280);
  }

  function scheduleAuto() {
    clearTimeout(autoTimer);
    if (!mounted || paused || document.hidden || reduced.matches || !starVisible) return;
    autoTimer = setTimeout(() => {
      if (mounted && !paused && !document.hidden && starVisible) paintSlide(slideIdx + 1);
    }, 6200);
  }

  /* ===== 轻量剧场星光 Canvas（仅首屏可见且前台运行） ===== */
  function initStars() {
    const canvas = hostRoot.querySelector('#xwrStars');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let W = 0, H = 0;
    const dots = Array.from({ length: 28 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 1.1 + Math.random() * 2,
      p: Math.random() * Math.PI * 2,
      s: 0.008 + Math.random() * 0.014,
    }));

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.clientWidth;
      H = canvas.clientHeight;
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function loop() {
      if (!mounted || document.hidden || reduced.matches || !starVisible) {
        starRaf = 0;
        return;
      }
      ctx.clearRect(0, 0, W, H);
      const dark = getMode() === 'dark';
      for (const d of dots) {
        d.p += d.s;
        const a = 0.22 + 0.52 * (0.5 + 0.5 * Math.sin(d.p));
        ctx.fillStyle = dark ? `rgba(246, 206, 138, ${a.toFixed(2)})` : `rgba(207, 52, 106, ${(a * 0.45).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(d.x * W, d.y * H, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
      starRaf = requestAnimationFrame(loop);
    }

    function kick() {
      if (mounted && !document.hidden && !reduced.matches && starVisible && !starRaf) {
        starRaf = requestAnimationFrame(loop);
      }
    }

    resize();
    window.addEventListener('resize', resize, { passive: true });
    cleanups.push(() => window.removeEventListener('resize', resize));

    const theater = hostRoot.querySelector('#xwrTheater');
    if (theater && window.IntersectionObserver) {
      const io = new IntersectionObserver((entries) => {
        starVisible = Boolean(entries[0]?.isIntersecting);
        if (starVisible) {
          kick();
          scheduleAuto();
        } else {
          clearTimeout(autoTimer);
          autoTimer = 0;
          if (starRaf) {
            cancelAnimationFrame(starRaf);
            starRaf = 0;
          }
        }
      }, { threshold: 0.05 });
      io.observe(theater);
      observers.push(io);
    }

    const onVis = () => {
      if (!document.hidden) {
        kick();
        scheduleAuto();
      } else {
        clearTimeout(autoTimer);
        autoTimer = 0;
        if (starRaf) {
          cancelAnimationFrame(starRaf);
          starRaf = 0;
        }
      }
    };
    document.addEventListener('visibilitychange', onVis);
    cleanups.push(() => document.removeEventListener('visibilitychange', onVis));
    kick();
  }

  /* ===== 融合方案 C：首屏集成月光胡萝卜草坡活兔子 Canvas（全首屏空白热区点哪掉哪） ===== */
  function initMeadow(appCtx) {
    const theater = hostRoot.querySelector('#xwrTheater');
    const canvas = hostRoot.querySelector('#xwrMeadowCanvas');
    const statusBtn = hostRoot.querySelector('#xwrMeadowStatus');
    const statusEl = hostRoot.querySelector('#xwrMeadowStatus span');
    const dropBtn = hostRoot.querySelector('#xwrDropCarrot');
    if (!theater || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let W = 0, H = 0, prevW = 0, placed = false;
    const quotes = getQuotes(appCtx);
    const bunnies = [
      { ratio: 0.22, x: 0, y: 0, vx: 0.9, vy: 0, dir: 1, phase: 0, body: '#ffffff', ear: '#f4a2bc', eye: '#2a1824', size: 1.02, wait: 32, bubble: '', bubbleT: 0 },
      { ratio: 0.52, x: 0, y: 0, vx: -0.7, vy: 0, dir: -1, phase: 1.7, body: '#fff3e9', ear: '#e89678', eye: '#33201b', size: 0.94, wait: 56, bubble: '', bubbleT: 0 },
      { ratio: 0.8, x: 0, y: 0, vx: -0.8, vy: 0, dir: -1, phase: 3.1, body: '#2c1e36', ear: '#f25c95', eye: '#fae0a8', size: 0.98, wait: 18, bubble: '', bubbleT: 0 },
    ];
    const carrots = [];
    const hearts = [];
    const ripples = [];

    const isCompact = () => W <= 800;
    const padX = () => (W > 1560 ? 112 : isCompact() ? 32 : 46);
    const bunnyScale = () => (isCompact() ? 0.86 : 1);

    function hillY(x) {
      const compact = isCompact();
      const base = H - (compact ? 64 : 74);
      const a1 = compact ? 7 : 11;
      const a2 = compact ? 3.5 : 5;
      return base + Math.sin(x / Math.max(220, W * 0.34)) * a1 + Math.cos(x / Math.max(160, W * 0.2)) * a2;
    }

    function backHillY(x) {
      const compact = isCompact();
      const base = H - (compact ? 96 : 114);
      const amp = compact ? 9 : 13;
      return base + Math.sin(x / Math.max(240, W * 0.28) + 1.1) * amp;
    }

    function resize() {
      const nextW = theater.clientWidth;
      const nextH = theater.clientHeight;
      if (!nextW || !nextH) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const oldW = prevW;
      W = nextW;
      H = nextH;
      prevW = nextW;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const minX = padX();
      const maxX = Math.max(minX + 10, W - minX);
      bunnies.forEach((b) => {
        if (!placed) {
          b.x = minX + (maxX - minX) * b.ratio;
        } else if (oldW > 0) {
          b.x = (b.x / oldW) * W;
        }
        b.x = Math.max(minX, Math.min(maxX, b.x));
        b.y = hillY(b.x);
      });
      placed = true;
      carrots.forEach((c) => {
        c.x = Math.max(minX, Math.min(maxX, c.x));
        if (c.landed) c.y = hillY(c.x) - 4;
      });
      renderFrame(performance.now(), reduced.matches || !meadowVisible);
    }

    function dropCarrot(rawX, rawY) {
      if (!W || !H) resize();
      if (!W || !H) return;
      const minX = padX();
      const maxX = Math.max(minX + 10, W - minX);
      const cx = Math.max(minX, Math.min(maxX, rawX));
      const gy = hillY(cx) - 4;
      const hasY = typeof rawY === 'number' && Number.isFinite(rawY);
      const topFloor = isCompact() ? 64 : 84;
      const startY = hasY && rawY < gy - 18
        ? Math.max(topFloor, rawY)
        : Math.max(topFloor, gy - (isCompact() ? 88 : 126));

      if (carrots.length >= 24) carrots.shift();
      carrots.push({
        x: cx,
        y: reduced.matches ? gy : startY,
        vy: reduced.matches ? 0 : -1.8,
        rot: -0.28 + (Math.random() - 0.5) * 0.45,
        vrot: (Math.random() < 0.5 ? -1 : 1) * 0.055,
        landed: reduced.matches,
      });

      const rx = Math.max(16, Math.min(W - 16, rawX));
      const ry = hasY ? Math.max(topFloor, Math.min(H - 16, rawY)) : startY;
      if (!reduced.matches) {
        if (ripples.length >= 12) ripples.shift();
        ripples.push({ x: rx, y: ry, life: 24, maxLife: 24 });
      }
      kick();
    }

    // 扩大热区：点击首屏任意空白区域（排除交互控件与拖选文本）即从点击处掉落胡萝卜
    const INTERACTIVE_SEL = [
      'a',
      'button',
      'input',
      'textarea',
      'select',
      'label',
      '[role="button"]',
      '.xwr-arch',
      '.xwr-wing-card',
      '.xwr-film-rail',
      '.xwr-cord-dock',
      '.xwr-scroll-cue',
      '.xwr-carrot-btn',
      '.live',
    ].join(',');
    let downPos = null;
    const onPointerDown = (e) => {
      if (e.button && e.button !== 0) return;
      downPos = { x: e.clientX, y: e.clientY };
    };
    const onTheaterClick = (e) => {
      if (e.target.closest(INTERACTIVE_SEL)) return;
      if (downPos) {
        const moved = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
        downPos = null;
        if (moved > 10) return;
      }
      const sel = window.getSelection?.();
      if (sel && String(sel).trim().length > 0) return;
      const rect = theater.getBoundingClientRect();
      dropCarrot(e.clientX - rect.left, e.clientY - rect.top);
    };
    const onBtnClick = (e) => {
      e.stopPropagation();
      const minX = padX();
      const span = Math.max(40, W - minX * 2);
      const rx = minX + span * (0.14 + Math.random() * 0.72);
      const ry = Math.max(isCompact() ? 90 : 120, hillY(rx) - (isCompact() ? 110 : 168));
      dropCarrot(rx, ry);
    };
    theater.addEventListener('pointerdown', onPointerDown, { passive: true });
    theater.addEventListener('click', onTheaterClick);
    dropBtn?.addEventListener('click', onBtnClick);
    statusBtn?.addEventListener('click', onBtnClick);
    cleanups.push(() => {
      theater.removeEventListener('pointerdown', onPointerDown);
      theater.removeEventListener('click', onTheaterClick);
      dropBtn?.removeEventListener('click', onBtnClick);
      statusBtn?.removeEventListener('click', onBtnClick);
    });

    function drawBunny(b, now) {
      const gy = hillY(b.x);
      const air = Math.max(0, gy - b.y);
      const stretch = 1 + Math.min(0.14, air * 0.004);
      const earWiggle = Math.sin(now * 0.006 + b.phase) * 0.12;
      const sc = b.size * bunnyScale();

      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.fillStyle = getMode() === 'dark' ? 'rgba(8, 4, 14, 0.38)' : 'rgba(122, 58, 92, 0.18)';
      ctx.beginPath();
      ctx.ellipse(0, gy - b.y + 3, 18 * sc * (1 - Math.min(0.42, air * 0.004)), 5 * sc, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.scale(b.dir * sc, sc * stretch);

      ctx.fillStyle = b.body;
      ctx.beginPath();
      ctx.arc(-16, -11, 6.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(5, -25);
      ctx.rotate(-0.2 + earWiggle);
      ctx.fillStyle = b.body;
      ctx.beginPath();
      ctx.ellipse(0, -11, 4.8, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(10, -25);
      ctx.rotate(0.15 - earWiggle * 0.8);
      ctx.fillStyle = b.body;
      ctx.beginPath();
      ctx.ellipse(0, -12, 5.1, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = b.ear;
      ctx.beginPath();
      ctx.ellipse(0, -11, 2.4, 9.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = b.body;
      const isDarkBunny = b.body === '#2c1e36';
      const darkScene = getMode() === 'dark';
      ctx.strokeStyle = isDarkBunny
        ? 'rgba(248, 216, 162, 0.65)'
        : darkScene
          ? 'rgba(255, 240, 248, 0.25)'
          : 'rgba(154, 92, 122, 0.34)';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.ellipse(-2, -12, 16, 12.5, -0.06, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(10, -19, 10.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = b.eye;
      ctx.beginPath();
      ctx.arc(13.5, -20, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(242, 118, 154, 0.45)';
      ctx.beginPath();
      ctx.arc(11.8, -16, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (b.bubbleT > 0) {
        ctx.save();
        ctx.font = '600 11.5px -apple-system, "PingFang SC", sans-serif';
        const tw = ctx.measureText(b.bubble).width + 18;
        const bx = Math.max(12, Math.min(W - tw - 12, b.x - tw / 2));
        const by = Math.max(isCompact() ? 66 : 86, b.y - 72 * bunnyScale());
        ctx.fillStyle = getMode() === 'dark' ? 'rgba(31, 22, 46, 0.94)' : 'rgba(255, 250, 248, 0.96)';
        ctx.strokeStyle = getMode() === 'dark' ? 'rgba(248, 216, 162, 0.42)' : 'rgba(207, 52, 106, 0.24)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(bx, by, tw, 25, 12.5);
        else ctx.rect(bx, by, tw, 25);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = getMode() === 'dark' ? '#faf2f6' : '#2b1925';
        ctx.fillText(b.bubble, bx + 9, by + 16.5);
        ctx.restore();
      }
    }

    function renderFrame(now, staticOnly = false) {
      if (!W || !H) return;
      ctx.clearRect(0, 0, W, H);
      const dark = getMode() === 'dark';
      const minX = padX();
      const maxX = Math.max(minX + 10, W - minX);

      // 远坡剪影（白昼奶油粉雾 / 暗夜深紫月光剪影，紧贴首屏底部）
      ctx.fillStyle = dark ? 'rgba(31, 21, 48, 0.88)' : 'rgba(235, 206, 222, 0.78)';
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 24) {
        ctx.lineTo(x, backHillY(x));
      }
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fill();

      // 前景主草坡平滑过渡入日光兔窝 / 地下暖灯兔窝底色（零接缝）
      const crestTop = H - (isCompact() ? 86 : 102);
      const hillGrad = ctx.createLinearGradient(0, crestTop, 0, H);
      if (dark) {
        hillGrad.addColorStop(0, '#2e2244');
        hillGrad.addColorStop(0.55, '#1d142b');
        hillGrad.addColorStop(1, '#110b18');
      } else {
        hillGrad.addColorStop(0, '#e3b8d0');
        hillGrad.addColorStop(0.52, '#f0d9e6');
        hillGrad.addColorStop(1, '#f7ecf2');
      }
      ctx.fillStyle = hillGrad;
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 18) ctx.lineTo(x, hillY(x));
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fill();

      // 草坡柔和月光/糖霜高光描边
      ctx.save();
      ctx.beginPath();
      for (let x = 0; x <= W; x += 18) {
        if (x === 0) ctx.moveTo(x, hillY(x));
        else ctx.lineTo(x, hillY(x));
      }
      ctx.strokeStyle = dark ? 'rgba(246, 206, 138, 0.28)' : 'rgba(255, 255, 255, 0.62)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();

      // 点击空白处即时轻波纹反馈
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        const t = 1 - rp.life / rp.maxLife;
        const alpha = (1 - t) * 0.55;
        ctx.save();
        ctx.strokeStyle = dark
          ? `rgba(246, 206, 138, ${alpha.toFixed(2)})`
          : `rgba(207, 52, 106, ${alpha.toFixed(2)})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, 5 + t * 22, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        if (!staticOnly) {
          rp.life--;
          if (rp.life <= 0) ripples.splice(i, 1);
        }
      }

      for (let i = carrots.length - 1; i >= 0; i--) {
        const c = carrots[i];
        const gy = hillY(c.x) - 4;
        if (!c.landed && !staticOnly) {
          c.vy = Math.min(17, c.vy + 0.68);
          c.y += c.vy;
          c.rot += c.vrot || 0;
          if (c.y >= gy) {
            c.y = gy;
            c.rot = -0.28;
            c.landed = true;
          }
        }
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.landed ? -0.28 : c.rot);
        ctx.fillStyle = '#e77a3f';
        ctx.beginPath();
        ctx.moveTo(0, 10);
        ctx.lineTo(-6, -8.5);
        ctx.lineTo(6, -8.5);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#6cc975';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(0, -8.5); ctx.lineTo(-4.5, -16);
        ctx.moveTo(0, -8.5); ctx.lineTo(0, -17);
        ctx.moveTo(0, -8.5); ctx.lineTo(4.5, -16);
        ctx.stroke();
        ctx.restore();
      }

      const claimedCarrots = new Set();
      const rushMult = carrots.length >= 5 ? 1.25 : 1;
      for (let bi = 0; bi < bunnies.length; bi++) {
        const b = bunnies[bi];
        if (!staticOnly) {
          if (b.bubbleT > 0) b.bubbleT--;
          const gy = hillY(b.x);

          // 只要小兔靠近任意一根已落地胡萝卜（含起跳/落地过程），立即吃掉，避免跳过去吃不到
          let ate = false;
          for (let ci = carrots.length - 1; ci >= 0; ci--) {
            const c = carrots[ci];
            if (!c.landed) continue;
            if (Math.abs(c.x - b.x) < 28 && Math.abs(c.y - b.y) < 38) {
              carrots.splice(ci, 1);
              fedCount++;
              if (statusEl) statusEl.textContent = `已投喂 ${fedCount} 根胡萝卜 · 草坡小兔超开心`;
              b.bubble = quotes[fedCount % quotes.length];
              b.bubbleT = 135;
              if (hearts.length >= 24) hearts.shift();
              hearts.push({ x: b.x, y: b.y - 34, life: 42 });
              ate = true;
              break;
            }
          }

          // 优先认领尚未被同伴锁定的胡萝卜（优先已落地胡萝卜），若全被认领则退回最近的一根
          let target = null, bestScore = Infinity;
          for (const c of carrots) {
            if (claimedCarrots.has(c) && carrots.length > claimedCarrots.size) continue;
            const d = Math.abs(c.x - b.x) + (c.landed ? 0 : 48);
            if (d < bestScore) { bestScore = d; target = c; }
          }
          if (!target && carrots.length) {
            for (const c of carrots) {
              const d = Math.abs(c.x - b.x);
              if (d < bestScore) { bestScore = d; target = c; }
            }
          }
          if (target) claimedCarrots.add(target);

          // 轻微同伴安全距离排斥力（靠近进食时减弱，防止把同伴顶进死循环）
          let repel = 0;
          const safeDist = isCompact() ? 40 : 52;
          const chasingClose = Boolean(target && Math.abs(target.x - b.x) < 72);
          if (!chasingClose) {
            for (let oj = 0; oj < bunnies.length; oj++) {
              if (oj === bi) continue;
              const dx = b.x - bunnies[oj].x;
              if (Math.abs(dx) < safeDist) repel += (dx >= 0 ? 1 : -1) * 0.18;
            }
          }

          if (b.y >= gy - 0.5) {
            b.y = gy;
            b.vy = 0;
            if (ate) {
              b.vx = 0;
              b.vy = -2.8;
            } else if (target) {
              const dx = target.x - b.x;
              const dist = Math.abs(dx);
              if (dist >= 1.5) b.dir = dx >= 0 ? 1 : -1;
              if (!target.landed && dist < 24) {
                // 胡萝卜正在头顶落下：原地开心小跳接食，不再跳跑
                b.vx = dx * 0.08;
                b.vy = -2.6;
              } else if (dist < 96) {
                // 近距离自适应弧度起跳：按实际水平距离计算初速，精准落点不跨过头
                const hopVy = -(2.4 + Math.min(2.2, dist * 0.026));
                const flightFrames = Math.max(8, (2 * Math.abs(hopVy)) / 0.34);
                const maxVx = 3.1 * rushMult;
                b.vx = Math.sign(dx || b.dir) * Math.min(maxVx, dist / flightFrames);
                b.vy = hopVy;
              } else {
                // 远距离大步奔赴胡萝卜
                b.vx = b.dir * (2.65 * rushMult) + repel;
                b.vy = -4.7;
              }
            } else if (b.wait > 0) {
              b.wait--;
              b.vx = b.vx * 0.8 + repel * 0.5;
            } else {
              if (Math.random() < 0.28) b.dir *= -1;
              b.vx = b.dir * (1.0 + Math.random() * 0.85) + repel;
              b.vy = -(3.3 + Math.random() * 1.8);
              b.wait = 45 + Math.floor(Math.random() * 85);
            }
          } else {
            b.vy += 0.34;
          }
          b.x += b.vx;
          b.y += b.vy;
          if (b.x < minX) { b.x = minX; b.dir = 1; b.vx = Math.abs(b.vx); }
          if (b.x > maxX) { b.x = maxX; b.dir = -1; b.vx = -Math.abs(b.vx); }
          if (b.y > hillY(b.x)) b.y = hillY(b.x);
        }
        drawBunny(b, now);
      }

      for (let i = hearts.length - 1; i >= 0; i--) {
        const h = hearts[i];
        if (!staticOnly) {
          h.y -= 1.0;
          h.life--;
        }
        ctx.fillStyle = `rgba(242, 108, 148, ${(Math.max(0, h.life) / 42).toFixed(2)})`;
        ctx.font = '15px sans-serif';
        ctx.fillText('♥', h.x - 5, h.y);
        if (h.life <= 0) hearts.splice(i, 1);
      }
    }

    function loop(now) {
      if (!mounted || document.hidden || !meadowVisible || reduced.matches) {
        meadowRaf = 0;
        return;
      }
      renderFrame(now, false);
      meadowRaf = requestAnimationFrame(loop);
    }

    function kick() {
      if (mounted && !document.hidden && meadowVisible && !reduced.matches && !meadowRaf) {
        meadowRaf = requestAnimationFrame(loop);
      } else if (mounted) {
        renderFrame(performance.now(), true);
      }
    }

    resize();
    window.addEventListener('resize', resize, { passive: true });
    cleanups.push(() => window.removeEventListener('resize', resize));
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(() => resize());
      ro.observe(theater);
      observers.push(ro);
    }

    const rect0 = theater.getBoundingClientRect();
    meadowVisible = rect0.bottom > 0 && rect0.top < window.innerHeight;
    if (window.IntersectionObserver) {
      const io = new IntersectionObserver((entries) => {
        meadowVisible = Boolean(entries[0]?.isIntersecting);
        if (meadowVisible) {
          kick();
        } else if (meadowRaf) {
          cancelAnimationFrame(meadowRaf);
          meadowRaf = 0;
        }
      }, { threshold: 0.02 });
      io.observe(theater);
      observers.push(io);
    } else {
      meadowVisible = true;
    }

    const onVis = () => {
      if (!document.hidden && meadowVisible) {
        kick();
      } else if (document.hidden && meadowRaf) {
        cancelAnimationFrame(meadowRaf);
        meadowRaf = 0;
      }
    };
    const onTheme = () => {
      if (mounted) renderFrame(performance.now(), true);
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('xw:themechange', onTheme);
    cleanups.push(() => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('xw:themechange', onTheme);
    });
    kick();
  }

  function mount(root, appCtx) {
    unmount();
    hostRoot = root;
    context = appCtx;
    mounted = true;

    const img = hostRoot.querySelector('#xwrPortalImg');
    const slides = SETS[getMode()].slides;
    if (img) {
      img.classList.remove('is-fading');
      applyHeroImage(img, slides[slideIdx % slides.length].file);
    }
    paintWingCards(slides);

    // 绑定怀表幕绳与翻面按钮
    const bindFlip = (sel) => {
      const el = hostRoot.querySelector(sel);
      if (!el) return;
      el.addEventListener('click', triggerMagicFlip);
      cleanups.push(() => el.removeEventListener('click', triggerMagicFlip));
    };
    bindFlip('#xwrCord');
    bindFlip('#xwrFlipBtn');
    bindFlip('#xwrChipFlip');

    // 点击主镜框写真或右上放大按钮：直接呼出无损大图灯箱
    const openCurrentLightbox = () => {
      const list = SETS[getMode()].slides.map((s) => asset(s.file));
      appCtx.openLightbox(list, slideIdx);
    };
    const zoomBtn = hostRoot.querySelector('#xwrPortalZoom');
    if (zoomBtn) {
      zoomBtn.addEventListener('click', openCurrentLightbox);
      cleanups.push(() => zoomBtn.removeEventListener('click', openCurrentLightbox));
    }
    if (img) {
      img.addEventListener('click', openCurrentLightbox);
      cleanups.push(() => img.removeEventListener('click', openCurrentLightbox));
    }

    // 舞台小兔戳一戳弹跳 + 弹一句小唯语录
    const bunnyBtn = hostRoot.querySelector('#xwrStageBunny');
    if (bunnyBtn) {
      const quotes = getQuotes(appCtx);
      let qIdx = 0;
      const onHop = () => {
        bunnyBtn.classList.remove('is-hop');
        void bunnyBtn.offsetWidth;
        bunnyBtn.classList.add('is-hop');
        appCtx.toast(quotes[qIdx++ % quotes.length]);
      };
      bunnyBtn.addEventListener('click', onHop);
      cleanups.push(() => bunnyBtn.removeEventListener('click', onHop));
    }

    // 右侧陪展写真卡、胶片刻度点与切图/暂停按钮
    hostRoot.querySelectorAll('.xwr-wing-card').forEach((card) => {
      const onWingPick = () => paintSlide(Number(card.dataset.xwrSlide) || 0);
      card.addEventListener('click', onWingPick);
      cleanups.push(() => card.removeEventListener('click', onWingPick));
    });
    hostRoot.querySelectorAll('.xwr-film-dot').forEach((btn) => {
      const onPick = () => paintSlide(Number(btn.dataset.xwrSlide) || 0);
      btn.addEventListener('click', onPick);
      cleanups.push(() => btn.removeEventListener('click', onPick));
    });
    const prevBtn = hostRoot.querySelector('#xwrPrevBtn');
    if (prevBtn) {
      const onPrev = () => step(-1);
      prevBtn.addEventListener('click', onPrev);
      cleanups.push(() => prevBtn.removeEventListener('click', onPrev));
    }
    const nextBtn = hostRoot.querySelector('#xwrNextBtn');
    if (nextBtn) {
      const onNext = () => step(1);
      nextBtn.addEventListener('click', onNext);
      cleanups.push(() => nextBtn.removeEventListener('click', onNext));
    }
    const pauseBtn = hostRoot.querySelector('#xwrPauseBtn');
    if (pauseBtn) {
      const onPause = () => togglePause();
      pauseBtn.addEventListener('click', onPause);
      cleanups.push(() => pauseBtn.removeEventListener('click', onPause));
    }

    // 地下兔窝锚点平滑滚动（保持地址栏清爽）
    const onBurrowJump = (e) => {
      const a = e.target.closest('a[href="#xwrBurrow"]');
      if (!a) return;
      const target = hostRoot.querySelector('#xwrBurrow');
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({ behavior: reduced.matches ? 'instant' : 'smooth' });
    };
    document.addEventListener('click', onBurrowJump);
    cleanups.push(() => document.removeEventListener('click', onBurrowJump));

    // 地下兔窝拱廊 4 图灯箱
    const galleryUrls = GALLERY_PICKS.map((g) => asset(g.file));
    hostRoot.querySelectorAll('[data-xwr-zoom]').forEach((btn) => {
      const onTile = () => appCtx.openLightbox(galleryUrls, Number(btn.dataset.xwrZoomIdx) || 0);
      btn.addEventListener('click', onTile);
      cleanups.push(() => btn.removeEventListener('click', onTile));
    });

    // 轻量鼠标幕布景深视差（仅桌面）
    const curtains = hostRoot.querySelector('#xwrCurtains');
    if (curtains && !reduced.matches) {
      const onMove = (e) => {
        if (window.innerWidth <= 860 || !starVisible) return;
        const nx = (e.clientX / window.innerWidth - 0.5) * 2;
        const ny = (e.clientY / window.innerHeight - 0.5) * 2;
        curtains.style.transform = `translate3d(${(-nx * 12).toFixed(1)}px, ${(-ny * 7).toFixed(1)}px, 0)`;
      };
      window.addEventListener('pointermove', onMove, { passive: true });
      cleanups.push(() => window.removeEventListener('pointermove', onMove));
    }

    // 监听全局浅/深色切换（兔耳菜单开关或系统切换均双向同步剧场）
    const onThemeChange = () => syncThemeUI();
    window.addEventListener('xw:themechange', onThemeChange);
    cleanups.push(() => window.removeEventListener('xw:themechange', onThemeChange));

    initStars();
    initMeadow(appCtx);
    scheduleAuto();
  }

  function updateMember(appCtx) {
    if (!mounted || !hostRoot) return;
    context = appCtx;
    const cardsSlot = hostRoot.querySelector('#xwrRoomCloudCards');
    const clubSlot = hostRoot.querySelector('#xwrRoomCloudClub');
    const wallSlot = hostRoot.querySelector('#xwrRoomCloudWall');
    if (cardsSlot) cardsSlot.innerHTML = renderCloudHint(appCtx, 'cards');
    if (clubSlot) clubSlot.innerHTML = renderCloudHint(appCtx, 'club');
    if (wallSlot) wallSlot.innerHTML = renderCloudHint(appCtx, 'wall');
  }

  function updateDynamic(appCtx) {
    if (!mounted || !hostRoot) return;
    context = appCtx;
    const clipsEl = hostRoot.querySelector('#xwrBurrowClips');
    const notesEl = hostRoot.querySelector('#xwrBurrowNotes');
    if (clipsEl) clipsEl.innerHTML = renderClipsMarkup(appCtx);
    if (notesEl) notesEl.innerHTML = renderNotesMarkup(appCtx);
    updateMember(appCtx);
  }

  function step(dir) {
    if (!mounted) return;
    paintSlide(slideIdx + dir);
  }

  function togglePause() {
    paused = !paused;
    const btn = hostRoot?.querySelector('#xwrPauseBtn');
    if (btn) {
      btn.textContent = paused ? '▶' : 'Ⅱ';
      btn.setAttribute('aria-label', paused ? '继续轮播' : '暂停轮播');
    }
    scheduleAuto();
  }

  function unmount() {
    mounted = false;
    ++slideReqId;
    clearTimeout(autoTimer);
    autoTimer = 0;
    clearTimeout(flipTimer1);
    clearTimeout(flipTimer2);
    flipTimer1 = 0;
    flipTimer2 = 0;
    flipping = false;
    if (starRaf) cancelAnimationFrame(starRaf);
    if (meadowRaf) cancelAnimationFrame(meadowRaf);
    starRaf = 0;
    meadowRaf = 0;
    observers.forEach((io) => io.disconnect());
    observers = [];
    cleanups.forEach((fn) => fn());
    cleanups = [];
    hostRoot = null;
  }

  window.XiaoweiRabbitStage = {
    renderHome,
    mount,
    updateDynamic,
    updateMember,
    step,
    togglePause,
    unmount,
  };
})();
