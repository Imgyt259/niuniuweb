'use strict';
window.createQiaoDaily = ({ data, esc, img, clip, heading, num, duration, photoDay, room, external }) => {
  const offset = 28800000,
    dayMs = 86400000;
  const stamp = (v) => {
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0 || n > 8640000000000000 - offset) return 0;
    return n < 1e11 ? n * 1000 : n;
  };
  const dayOf = (v) => (stamp(v) ? new Date(stamp(v) + offset).toISOString().slice(0, 10) : '');
  const dateLabel = (day) => day.slice(5).replace('-', ' / ');
  const weekday = (day) => '周' + '日一二三四五六'[new Date(day).getUTCDay()];
  const days = () =>
    Array.from({ length: 7 }, (_, i) =>
      new Date(Date.parse(photoDay()) - (6 - i) * dayMs).toISOString().slice(0, 10),
    );
  const when = (c) => stamp(c.pub_ts) || stamp(c.created_at);
  const normal = (s) =>
    String(s ?? '')
      .normalize('NFKC')
      .toLowerCase()
      .trim();
  const topics = {
    游戏: /无畏契约|瓦罗兰特|瓦[友单双]|排位|开黑|枪法|残局|双排|valorant|cs2|英雄联盟|队友|打瓦/,
    聊天: /聊天|说|回应|直播间|弹幕|谈到|回忆|提问|问|回答|采访|连麦|讲述|感谢|表示|讲起/,
    'Cos · 穿搭': /cos|妆容|发色|造型|穿搭|假发|出片|变装|漫展|写真/,
    唱歌: /唱|翻唱|歌声|清唱|合唱|点歌|歌单|演唱|唱歌/,
    搞笑: /整活|笑|搞怪|抽象|模仿|爆梗|搞笑|名场面|恶搞|节目效果/,
  };
  const summary = (c) =>
    /^UP主 .*分享的 B站精选切片/.test(c.description || '') ? '' : String(c.description || '').trim();
  function fits(c, ui) {
    const day = dayOf(when(c));
    if (ui.period === 'week' ? !days().includes(day) : ui.period && day !== ui.period) return false;
    const text = normal([c.title, c.tags, summary(c)].join(' '));
    if (ui.topic && !topics[ui.topic]?.test(text)) return false;
    const search = text + ' ' + normal([c.author_nick, c.bvid, c.description].join(' '));
    return normal(ui.q)
      .split(/\s+/)
      .every((term) => search.includes(term));
  }
  function story(day) {
    const onDate = (list) =>
      list
        .filter((row) => dayOf(row.created_at) === day)
        .sort((a, b) => stamp(b.created_at) - stamp(a.created_at));
    const photos = onDate([...data.wallpapers, ...data.fanart, ...data.stickers]);
    const clips = data.clips.filter((c) => dayOf(when(c)) === day).sort((a, b) => when(b) - when(a));
    return { photos, clips, notes: onDate(data.notes), memes: onDate(data.memes) };
  }
  function tab(day) {
    return day === photoDay() ? '#/daily' : '#/daily?day=' + day;
  }
  function status() {
    const live = data.star.live;
    if (live?.live_status === 'ON') return '直播中 · 已播 ' + duration(live.live_seconds);
    if (live?.live_status !== 'OFF') return '直播状态暂不可用';
    if (live.live_seconds > 0) return '今日已播 ' + duration(live.live_seconds);
    return '今日暂无开播记录';
  }
  function ticket() {
    const day = photoDay(),
      { photos, clips, notes } = story(day);
    const prev = days()[5];
    return `<div class="issue-stamp"><span>${dateLabel(day)}　${weekday(day)}</span><h2>今日乔乔</h2></div>
      <div class="issue-live"><strong>${status()}</strong><small>${esc(data.star.live?.title || data.star.schedule_text || '开播时间以虎牙为准')}</small></div>
      <div class="issue-totals">${[
        [clips.length, '切片'],
        [photos.length, '新图'],
        [notes.length, '来信'],
      ]
        .map(([count, label]) => `<span><b>${count}</b>${label}</span>`)
        .join('')}</div>
      <div class="issue-jump"><a href="#/daily">看今日日报 →</a><a href="${tab(prev)}">回顾昨天</a></div>`;
  }
  const briefId = '31442620';
  const hours = new Map();
  let selected, active;
  const byId = (id) => document.getElementById(id);
  function select(date) {
    selected = days().includes(date) ? date : photoDay();
  }
  function liveText(day) {
    if (day === photoDay()) return status();
    if (!hours.has(day)) return '正在查找开播记录…';
    const secs = hours.get(day);
    return secs == null ? '暂无可靠开播记录' : secs > 0 ? '累计开播 ' + duration(secs) : '当日暂无开播记录';
  }
  function page() {
    const day = selected,
      today = day === photoDay();
    const { clips, photos, notes, memes } = story(day);
    const prev = days()[5],
      nextClipDay = data.clips
        .map((c) => dayOf(when(c)))
        .filter((d) => d && d < day)
        .sort()
        .at(-1);
    const cover = photos[0];
    const lead = clips.find((c) => summary(c)) || clips[0];
    const timing = today
      ? data.star.live?.title || data.star.schedule_text || '开播时间以虎牙为准'
      : lead
        ? '切片摘录 · ' + (summary(lead) || lead.title)
        : photos.length
          ? '今天的回忆，留在相册里。'
          : '';
    const letters = notes.map(
      (note) =>
        `<a href="#/wall?note=${Number(note.id)}"><b>当日来信 · @${esc(note.nick || 'ihu')}</b><span>${esc(note.content)}</span></a>`,
    );
    const counts = [
      [clips.length, '切片', 'issueClips'],
      [photos.length, '新图', 'issuePhotos'],
      [notes.length, '来信', 'issueLetters'],
    ];
    return `<section class="daily-sheet" data-date="${day}">
      <div class="issue-title"><h1>${today ? '今日乔乔' : '乔乔日报'}</h1><span>近七天　/　北京时间</span></div>
      <nav aria-label="选择日报日期" class="week-strip">${days()
        .map(
          (d) =>
            `<a href="${tab(d)}" ${d === day ? 'aria-current="date"' : ''} aria-label="${d} ${weekday(d)}"><small>${d === photoDay() ? '今天' : d === prev ? '昨天' : weekday(d)}</small>${d.slice(5).replace('-', '/')}</a>`,
        )
        .join('')}</nav>
      <div class="daily-lead">
        <div class="issue-copy">
          <div class="issue-no">XI QIAO　/　${day.replaceAll('-', '.')}</div>
          <h2 id="issueTime">${liveText(day)}</h2>
          <p id="briefSchedule">${esc(timing)}</p>
          <div class="issue-counts">${counts.map(([n, name, id]) => (n ? `<button data-jump="${id}" aria-label="查看${n}${name === '新图' ? '张' : name === '来信' ? '封' : '条'}${name}"><b>${n}</b> ${name}</button>` : `<span><b>0</b> ${name}</span>`)).join('')}</div>
          <div class="issue-actions">${today ? `<a href="${room}" ${external}>去虎牙直播间 ↗</a>` : `<a href="#/daily">回到今天</a>`}
           ${clips.length ? `<a href="#/clips?day=${day}">看当日切片 →</a>` : today ? `<a href="${tab(prev)}">补看昨天 →</a>` : '<a href="#/clips">全部切片 →</a>'}</div>
        </div>
        ${
          cover
            ? `<button class="issue-print" data-sm-lb="${Number(cover.id)}" aria-label="查看当日新图 ${esc(cover.title)}">${img(cover.image_url, cover.title, true)}<span>当日新图　/　${esc(cover.title)}</span></button>`
            : `<div class="issue-print">${img(lead?.cover_url || data.star.cover_url, '', true)}<span>${lead?.cover_url ? '切片封面' : '放映室封面'}</span></div>`
        }
      </div>
      <div id="moments"></div>
      <section id="issueClips" tabindex="-1">
      ${heading('当天的切片', `<a href="#/clips${clips.length ? '?day=' + day : ''}">${clips.length ? '全部 ' + clips.length + ' 条' : '切片库'} →</a>`)}
      ${
        clips.length
          ? `<div class="grid">${clips
              .slice(0, 3)
              .map((c) => clip(c))
              .join('')}</div>`
          : `<div class="letter-gap">当天还没有收录切片。${nextClipDay ? `<a href="#/clips?day=${nextClipDay}">去看 ${dateLabel(nextClipDay)} 的切片 →</a>` : ''}</div>`
      }
      <p class="issue-hint">按切片发布日期归档，缺少发布日期时用收录日期。直播时间可能不同。</p>
      </section>
      ${photos.length ? '<section id="issuePhotos" tabindex="-1">' + heading('相册新图', '<a href="#/gallery">打开相册 →</a>') + `<div class="issue-photos">${photos.map((g) => `<button data-sm-lb="${Number(g.id)}" aria-label="查看 ${esc(g.title)}">${img(g.image_url, g.title)}</button>`).join('')}</div></section>` : ''}
      ${notes.length || memes.length ? '<section id="issueLetters" tabindex="-1">' + heading('来自 ihu', '<a href="#/wall">去应援墙 →</a>') + `<div class="issue-mail">${memes.map((m) => `<a href="#/memes?entry=${Number(m.id)}"><b>新梗 · ${esc(m.term)}</b><span>${esc(m.meaning)}</span></a>`).join('')}${letters.slice(0, 3).join('')}</div>${letters.length > 3 ? `<details class="more-mail"><summary>再读 ${letters.length - 3} 封来信</summary><div class="issue-mail">${letters.slice(3).join('')}</div></details>` : ''}</section>` : ''}
      </section>`;
  }
  async function request(path, signal) {
    const r = await fetch(path, {
      signal: AbortSignal.any ? AbortSignal.any([signal, AbortSignal.timeout(10000)]) : signal,
      cache: 'no-store',
    });
    if (!r.ok) throw Error();
    return r.json();
  }
  async function attendance(day, signal) {
    if (day === photoDay() || hours.has(day)) return;
    try {
      const response = await request('/api/attendance?room=' + briefId + '&days=7', signal);
      const entry = response.rooms?.find((r) => String(r.room_id) === briefId);
      for (const row of entry?.daily || []) {
        if (row.day === photoDay()) continue;
        if (row.seconds > 0 || Date.parse(row.day) - offset >= response.collection_started_at)
          hours.set(row.day, row.seconds);
      }
    } catch {}
    if (signal.aborted) return;
    if (!hours.has(day)) hours.set(day, null);
    byId('issueTime').textContent = liveText(day);
    if (hours.get(day) === null) hours.delete(day);
  }
  const clock = (t) => new Date(t + offset).toISOString().slice(11, 16);
  async function replay(panel, event, signal) {
    if (!panel.open || panel.dataset.fetched) return;
    const target = panel.querySelector('.chats');
    panel.dataset.fetched = '1';
    target.textContent = '正在读取那一分钟…';
    try {
      const params = new URLSearchParams({
        room: briefId,
        ts: event.ts,
        token: event.replay_token,
        window_sec: 30,
      });
      const res = await request('/api/highlights/replay?' + params, signal);
      if (signal.aborted) return;
      const messages = res.chats.filter(
        (row) => row.content && Math.abs(row.ts - event.ts) <= 30000 && dayOf(row.ts) === selected,
      );
      const lines = [...new Set(messages.map((row) => row.content))].slice(0, 8);
      target.innerHTML = lines.length
        ? `<small>该分钟的公开弹幕节选 · 已合并重复内容</small>${lines.map((msg) => `<p>${esc(msg)}</p>`).join('')}`
        : '这一分钟没有可展示的弹幕。';
    } catch {
      if (signal.aborted) return;
      delete panel.dataset.fetched;
      target.textContent = '这段弹幕暂时读不到，收起再展开可重试。';
    }
  }
  async function moments(day, signal) {
    const host = byId('moments');
    host.textContent = '正在整理直播间的热闹时刻…';
    const params = new URLSearchParams({
      room: briefId,
      range: 'custom',
      from: day,
      to: day,
      limit: 3,
      sort: 'peak',
    });
    try {
      const reply = await request('/api/highlights?' + params, signal);
      if (signal.aborted) return;
      const events = reply.items
        .filter((e) => String(e.room_id) === briefId && dayOf(e.ts) === day && e.replay_token)
        .sort((a, b) => a.ts - b.ts);
      if (!events.length) {
        host.replaceChildren();
        return;
      }
      host.innerHTML =
        heading('弹幕最热的几分钟') +
        `<div class="peak-list">${events
          .map(
            (e) =>
              `<details><summary><time>${clock(e.ts)}</time><span>${esc(
                e.keywords
                  ?.map((k) => k.text)
                  .filter(Boolean)
                  .join('　·　') || '直播间弹幕',
              )}</span><small>${num(e.count)} 条 / 分</small><b>看弹幕</b></summary><div class="chats" role="status"></div></details>`,
          )
          .join('')}</div>`;
      host
        .querySelectorAll('details')
        .forEach((panel, i) => panel.addEventListener('toggle', () => replay(panel, events[i], signal)));
    } catch {
      if (!signal.aborted)
        host.innerHTML =
          '<p class="issue-hint">弹幕高光暂时不可用。 <button data-reload-peaks>重新加载</button></p>';
    }
  }
  function mount() {
    active?.abort();
    if (!byId('moments')) return;
    active = new AbortController();
    attendance(selected, active.signal);
    moments(selected, active.signal);
  }
  function updateStatus() {
    if (!byId('issueTime') || selected !== photoDay()) return;
    byId('issueTime').textContent = status();
    byId('briefSchedule').textContent =
      data.star.live?.title || data.star.schedule_text || '开播时间以虎牙为准';
  }
  return {
    ticket,
    select,
    page,
    mount,
    days,
    when,
    dayOf,
    topics,
    fits,
    summary,
    story,
    updateStatus,
    selected: () => selected,
  };
};
