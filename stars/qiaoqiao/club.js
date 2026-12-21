'use strict';
window.createQiaoClub = ({ works, esc, view, pet }) => {
  const $ = (id) => document.getElementById(id),
    dayMs = 86400000,
    endpoint = '/api/member/qiaoqiao-week';
  let pageName,
    loading,
    preview,
    ballot,
    writing = false,
    selectedDay,
    limit,
    history = [],
    timer,
    shown;
  const byId = (id) => works.find((w) => w.id === id && w.src);
  function links() {
    return `<nav class="club-links" aria-label="陪伴与互动">
      <a href="#/journey"><span class="club-icon" aria-hidden="true">✧</span><span>我的陪伴足迹<small>成长图鉴 · 每日回忆</small></span><b>→</b></a>
      <a href="#/vote"><span class="club-prints" aria-hidden="true">${works
        .filter((w) => w.src)
        .slice(2, 5)
        .map((w) => `<img loading="lazy" alt="" src="${w.src}">`)
        .join('')}</span><span>每周选角<small>投给你喜欢的角色</small></span><b>→</b></a></nav>`;
  }
  function page(name) {
    return `<div class="club-head"><div><a href="#/wall">ihu 应援墙　/</a><h1>${name === 'vote' ? '每周选角' : '我的陪伴足迹'}</h1></div>
      <nav aria-label="陪伴与互动">${[
        ['journey', '陪伴足迹'],
        ['vote', '每周选角'],
      ]
        .map(([id, n]) => `<a href="#/${id}" ${name === id ? 'aria-current="page"' : ''}>${n}</a>`)
        .join('')}</nav></div>
      <div id="clubBody">正在翻开放映手账…</div>`;
  }
  function stage(s) {
    const index = preview ?? s.form,
      f = s.forms[index],
      locked = f.required > s.level;
    return `<div class="stage-show"><div class="stage-pet">${f.image}</div><div>
       <small>${index === s.form ? '当前形态' : locked ? '预览 · 尚未解锁' : '预览 · 已解锁'}</small><h3>${f.name}</h3>
       <p>${locked ? '再积累 ' + (f.xp - s.xp) + ' 点成长解锁' : index === s.form ? '今天也想陪着你。' : '去装扮里换上这个造型吧。'}</p>
       <button class="club-minor" data-visit="${locked ? 'food' : 'wardrobe'}">${locked ? '去赚虎粮' : '去装扮'} →</button></div></div>
       <div class="form-grid">${s.forms.map((form, i) => `<button data-form-preview="${i}" aria-pressed="${index === i}">${form.image}<span>${form.name}</span><small>Lv.${form.required}${form.required <= s.level ? ' ✓' : ''}</small></button>`).join('')}</div>`;
  }
  const localDay = (stamp, online) => {
    const d = new Date(stamp);
    return new Date(stamp + (online ? 480 : -d.getTimezoneOffset()) * 60000).toISOString().slice(0, 10);
  };
  function timeline(s, rows, entries) {
    const groups = new Map();
    const today = Date.parse(s.date);
    function add(date, content) {
      const age = (today - Date.parse(date)) / dayMs;
      if (!content || !Number.isInteger(age) || age < 0 || age >= 90) return;
      if (!groups.has(date)) groups.set(date, []);
      groups.get(date).push(content);
    }
    if (s.began) add(localDay(s.began, s.online), '<strong>第一次喂乔乔猫</strong>');
    for (const row of rows) {
      const parts = [];
      if (row.level) parts.push(`<strong>升到 Lv.${Number(row.level)}</strong>`);
      if (row.feed) parts.push('喂了 ' + Number(row.feed) + ' 份虎粮');
      if (row.earned) parts.push('获得 ' + Number(row.earned) + ' 份虎粮');
      if (row.pat) parts.push('摸摸头');
      if (row.play) parts.push('一起玩');
      if (row.wear) parts.push('换了装扮');
      if (row.room) parts.push('布置房间');
      add(row.date, parts.join(' · '));
    }
    for (const e of entries) {
      const ts = Number(e.created_at);
      if (!Number.isFinite(ts) || ts <= 0 || ts > 8.63e15) continue;
      const text =
        ({ note: '留言', clip: '切片', gallery: '图片', meme: '新梗' }[e.kind] || '投稿') +
        ' · ' +
        esc(e.title);
      const url =
        e.kind === 'note'
          ? '#/wall?note=' + Number(e.id)
          : e.kind === 'meme'
            ? '#/memes?entry=' + Number(e.id)
            : '';
      add(localDay(ts < 1e11 ? ts * 1000 : ts, true), url ? `<a href="${url}">${text} ↗</a>` : text);
    }
    history = [...groups.entries()].sort((a, b) => b[0].localeCompare(a[0]));
    const calendar = Array.from({ length: 14 }, (_, i) => {
      const d = new Date(today - (13 - i) * dayMs),
        key = d.toISOString().slice(0, 10),
        has = groups.has(key);
      return `<button data-on-day="${key}" ${has ? '' : 'disabled'} aria-label="${key} ${has ? '查看足迹' : '暂无记录'}" aria-pressed="${selectedDay === key}"><span>${i === 13 ? '今天' : key.slice(5).replace('-', '/')}</span><i>${has ? '✦' : '·'}</i></button>`;
    });
    $('trailLog').innerHTML =
      `<div class="log-top"><h2>陪伴日历</h2><small>近 14 天 · ${s.online ? '北京时间' : '本地时间'}</small></div>
    <div class="paw-calendar">${calendar.join('')}</div>
    <div class="log-top"><h3>近 90 天的回忆</h3><button class="club-minor" data-log-all ${selectedDay ? '' : 'hidden'}>查看全部</button></div>
    <div id="logDays"></div>
    <p class="trail-note">${s.online ? (s.history ? '会员足迹随账号同步。' : '当前云端还未启用每日足迹。') + '含最近 30 条公开投稿和留言。' : s.persistent ? '仅保存在本机的当前小窝。' : '浏览器无法保存，关闭页面后将丢失。'}旧存档不补写没有记录的日期。</p>`;
    showDays();
  }
  function showDays() {
    const visible = history.filter(([date]) => !selectedDay || date === selectedDay);
    $('logDays').innerHTML = visible.length
      ? visible
          .slice(0, limit)
          .map(
            ([date, lines]) =>
              `<article class="log-day"><time datetime="${date}">${date.slice(5).replace('-', ' / ')}</time><div>${lines.map((line) => `<p>${line}</p>`).join('')}</div></article>`,
          )
          .join('') +
        (visible.length > limit ? '<button class="club-minor" data-log-more>再往前翻 ↓</button>' : '')
      : '<p class="log-empty">还没有足迹。摸摸乔乔猫，记下今天的第一次互动吧。</p>';
  }
  async function journey(force = false) {
    if (pageName !== 'journey') return;
    const s = pet.journey(),
      host = $('clubBody');
    if (!s || !host) return;
    const signature = JSON.stringify([
      s.key,
      s.identity,
      s.revision,
      s.date,
      s.pending,
      s.failed,
      s.legacy,
      s.form,
      s.footprints,
      s.outfit,
      s.food,
    ]);
    if (!force && signature === shown) return;
    shown = signature;
    loading?.abort();
    if (s.pending) {
      host.innerHTML = `<p class="club-paper">${s.legacy ? '请先选择是否继承本机存档。' : s.failed ? '暂时无法同步会员存档。' : '正在同步会员存档…'} <button class="club-minor" data-visit="care">打开小窝 →</button></p>`;
      return;
    }
    const progress = s.next ? Math.round(((s.xp - s.base) * 100) / (s.next - s.base)) : 100;
    host.innerHTML = `<div class="club-columns">
      <section class="club-paper growth-card">
        <div class="log-top"><small>${esc(s.identity)}　/　${s.online ? '会员' : '本机'}</small><button class="club-minor" data-visit="journal">放映手账 →</button></div>
        <h2>Lv.${s.level}　${s.title}</h2>
        <progress max="100" value="${progress}" aria-label="本级成长进度"></progress>
        <div class="log-top"><span>成长 ${s.xp}${s.next ? ' / ' + s.next : ''}</span><span>${s.next ? '还差 ' + (s.next - s.xp) + ' 点升级' : '已满级'}</span></div>
        <div class="trail-stats"><span><b>${s.days}</b>喂养天数</span><span><b>${s.food}</b>剩余虎粮</span><span><b>${s.feed} / 10</b>今日喂养</span></div>
        <div class="club-tools"><button class="club-primary" data-visit="care">去陪乔乔猫</button><button data-visit="room">我的房间</button></div>
        <h3 class="chart-label">成长图鉴 <small>点选预览形态</small></h3><div id="stagePreview">${stage(s)}</div>
        <p class="trail-note">${esc(s.nextUnlock)}</p>
      </section>
      <section id="trailLog" class="club-paper">正在读取陪伴日历…</section>
    </div>`;
    if (!s.online) return timeline(s, s.footprints, []);
    const request = (loading = new AbortController());
    try {
      const data = await pet.personalHistory(
        AbortSignal.any ? AbortSignal.any([request.signal, AbortSignal.timeout(9000)]) : request.signal,
      );
      if (!request.signal.aborted) timeline(s, data.footprints, data.entries);
    } catch {
      if (!request.signal.aborted)
        $('trailLog').innerHTML =
          '<p>暂时无法读取足迹。 <button class="club-minor" data-retry>重试</button></p>';
    }
  }
  function renderBallot(message = '') {
    const { week, ends, memberId, choice, choices, previous } = ballot;
    const total = choices.reduce((n, c) => n + c.votes, 0);
    const best = Math.max(...previous.map((c) => c.votes));
    const winners = previous.filter((c) => best && c.votes === best && byId(c.id));
    const lastDay = new Date(ends - dayMs + 28800000).toISOString().slice(5, 10);
    $('clubBody').innerHTML =
      `<div class="vote-intro"><div><h2>这周最想重温谁？</h2><p>${week.slice(5).replace('-', ' / ')} — ${lastDay.replace('-', ' / ')}　·　北京时间周一零点换期</p></div>
      <div class="vote-actions"><span>共 ${total} 票</span><button data-retry>刷新票数</button></div></div>
      <div class="vote-set">${choices
        .map((c) => {
          const w = byId(c.id),
            percent = total ? Math.round((100 * c.votes) / total) : 0,
            mine = choice === c.id;
          return `<article class="vote-card club-paper ${mine ? 'picked' : ''}">
        <a href="#/works?work=${w.id}" aria-label="看${esc(w.name)}的作品"><img src="${w.src}" alt="${esc(w.name)}"><span>看作品 ↗</span></a>
        <div><small>${esc(w.series)}</small><h3>${esc(w.name)}</h3><progress value="${c.votes}" max="${total || 1}" aria-label="${esc(w.name)}的得票"></progress>
        <div class="log-top"><b>${c.votes} 票</b><span>${percent}%</span></div>
        <div class="vote-actions"><button data-ballot="${c.id}" ${mine ? 'aria-pressed="true"' : ''}>${!memberId ? '登录后投票' : mine ? '✓ 已投 · 撤回' : choice ? '改投' : '投一票'}</button></div></div></article>`;
        })
        .join('')}</div>
      <div class="vote-foot"><p id="voteStatus" role="status">${esc(message || (choice ? '本周你投给了「' + byId(choice).name + '」。' : '每位会员一票，可以改投或撤回。'))}</p><p>只公开总票数和各角色得票。每周展示上期人气角色，并列者一同展示。</p></div>
      ${winners.length ? `<div class="past-stars">上期人气角色　${winners.map((c) => `<a href="#/works?work=${c.id}">${esc(byId(c.id).name)} · ${c.votes} 票 →</a>`).join('')}</div>` : ''}`;
  }
  async function poll(body) {
    if (pageName !== 'vote' || writing) return;
    clearTimeout(timer);
    loading?.abort();
    const request = (loading = new AbortController());
    if (body) {
      writing = true;
      view.querySelectorAll('.vote-actions button').forEach((b) => (b.disabled = true));
      $('voteStatus').textContent = '正在确认…';
    }
    let error = '';
    try {
      const res = await fetch(endpoint, {
        method: body ? 'POST' : 'GET',
        headers: body ? { 'Content-Type': 'application/json' } : {},
        body: body ? JSON.stringify(body) : undefined,
        cache: 'no-store',
        signal: AbortSignal.any
          ? AbortSignal.any([request.signal, AbortSignal.timeout(9000)])
          : request.signal,
      });
      if (res.status === 404) error = '每周选角还未在当前站点开放。';
      if (res.status === 409 || res.status === 401) error = '账号或期次已变化，请刷新选角。';
      if (!res.ok) throw Error();
      const result = await res.json();
      if (request.signal.aborted) return;
      if (
        result.version !== 1 ||
        !result.choices?.length ||
        result.choices.some((c) => !byId(c.id) || !Number.isSafeInteger(c.votes)) ||
        !/^\d{4}-\d\d-\d\d$/.test(result.week) ||
        !Number.isSafeInteger(result.ends)
      )
        throw Error();
      ballot = result;
      renderBallot(body && !result.choice ? '已撤回本周选票。' : '');
      timer = setTimeout(
        () => poll(),
        Math.min(7 * dayMs, Math.max(1000, result.ends - (result.now ?? Date.now()) + 500)),
      );
    } catch {
      if (request.signal.aborted) return;
      ballot = null;
      $('clubBody').innerHTML =
        `<div class="club-paper"><p>${error || (body ? '暂时无法确认投票结果，请刷新票数。' : '选角暂时无法加载。')}</p><div class="club-tools"><button data-retry>刷新票数</button><a href="#/works">先看 Cos 作品 →</a></div></div>`;
    } finally {
      if (!request.signal.aborted) writing = false;
    }
  }
  function mount(route) {
    clearTimeout(timer);
    loading?.abort();
    pageName = route;
    preview = ballot = selectedDay = null;
    shown = null;
    history = [];
    limit = 6;
    writing = false;
    if (route === 'journey') journey();
    if (route === 'vote') poll();
  }
  view.addEventListener('click', (e) => {
    const b = e.target.closest('#clubBody button');
    if (!b) return;
    const d = b.dataset;
    if (d.visit) pet.visit(d.visit);
    if ('retry' in d) pageName === 'vote' ? poll() : journey(true);
    if (d.formPreview !== undefined) {
      preview = Number(d.formPreview);
      const s = pet.journey();
      if (!s || s.pending) return;
      $('stagePreview').innerHTML = stage(s);
      view.querySelector('[data-form-preview="' + preview + '"]').focus({ preventScroll: true });
    }
    if (d.onDay || 'logAll' in d || 'logMore' in d) {
      if ('logMore' in d) limit += 10;
      else selectedDay = d.onDay === selectedDay ? null : d.onDay;
      view
        .querySelectorAll('[data-on-day]')
        .forEach((button) =>
          button.setAttribute('aria-pressed', String(button.dataset.onDay === selectedDay)),
        );
      view.querySelector('[data-log-all]').hidden = !selectedDay;
      showDays();
    }
    if (d.ballot && ballot && !writing) {
      if (!ballot.memberId) {
        window.NNMemberUI?.init();
        window.NNMemberUI?.openModal('login');
        return;
      }
      poll({
        memberId: ballot.memberId,
        week: ballot.week,
        choice: d.ballot === ballot.choice ? null : d.ballot,
      });
    }
  });
  window.addEventListener('qiao-progress', () => {
    if (pageName === 'journey') journey();
  });
  window.addEventListener('nn-member-change', () => {
    if (!['vote', 'journey'].includes(pageName)) return;
    loading?.abort();
    $('clubBody').textContent = '正在切换账号…';
    mount(pageName === 'vote' ? 'vote' : 'waiting');
    if (pageName === 'waiting') pageName = 'journey';
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && pageName === 'vote') poll();
  });
  return { page, links, mount };
};
