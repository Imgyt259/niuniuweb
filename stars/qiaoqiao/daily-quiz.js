/* 北京时间每天换题，会员仅首次作答计分，首次答对可领 10 虎粮。 */
(() => {
  'use strict';

  const API_QUESTION = '/api/member/quiz-question';
  const API_SCORE_BOARD = '/api/member/quiz-leaderboard?limit=20'; // GET 数据库积分榜
  const LB_REFRESH_MS = 60 * 1000;                            // 积分榜每 60 秒自动刷新
  const MAX = 20;
  const ANON_NAME = '匿名水友';
  const TYPE_LABEL = { single: '单选题', multiple: '多选题', number: '数字题', word: '问字题', english: '英文题' };
  let currentDay = '';
  let loading = null;
  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function displayName(item) {
    if (item.visibility === 'public' && item.name) return String(item.name);
    return item.name ? String(item.name) : ANON_NAME;
  }

  // 渲染榜单（仅登录会员上榜，游客不插入任何行）。opts: { meActor, guest }
  // 数据库榜 items 带 actor_key + me_actor，据此精确高亮「我」
  function boardRows(items, opts) {
    const o = opts || {};
    const list = (items || []).map((it) => Object.assign({}, it));
    list.forEach((it) => {
      if (!o.guest && (it.is_me === true || (o.meActor && it.actor_key === o.meActor))) it.me = true;
    });
    list.sort((a, b) => {
      const d = (Number(b.score) || 0) - (Number(a.score) || 0);
      if (d) return d;
      // 同分时「我」靠前，方便看到自己
      return (b.me ? 1 : 0) - (a.me ? 1 : 0);
    });
    const top = list.slice(0, MAX);
    if (!top.length) {
      return o.guest
        ? '<div class="dq-empty">登录水友账号后才能上榜，快来答题拿积分吧～</div>'
        : '<div class="dq-empty">还没有人上榜，快来答题拿积分吧～</div>';
    }
    return '<ol class="dq-list">' + top.map((item, i) => {
      const rank = i + 1;
      const score = Number(item.score) || 0;
      const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : '';
      const meClass = item.me ? ' dq-me' : '';
      const name = item.me ? '我（' + displayName(item) + '）' : displayName(item);
      return `<li class="dq-row${rank <= 3 ? ' dq-top' : ''}${meClass}">
        <span class="dq-rank">${medal || rank}</span>
        <span class="dq-name">${esc(name)}</span>
        <span class="dq-score"><b>${score}</b> 分</span>
      </li>`;
    }).join('') + '</ol>';
  }

  // 北京时间日期串（YYYY-MM-DD）：每天 0 点切换
  function beijingDayKey(ms = Date.now()) {
    return new Date(ms + 8 * 3600 * 1000).toISOString().slice(0, 10);
  }
  // 题目区（含答题交互）
  function quizHtml(data) {
    const q = data.question;
    const type = q.type || 'single';
    const label = TYPE_LABEL[type] || '题目';
    const opts = q.options || {};
    const keys = ['A', 'B', 'C', 'D'].filter((k) => opts[k]);
    const isChoice = type === 'single' || type === 'multiple';
    const meta = [label, q.topic].filter(Boolean).map(esc).join(' · ');

    let answerArea;
    if (isChoice) {
      const tip = type === 'multiple' ? '（可多选）' : '';
      answerArea = `<div class="dq-opt-tip">${tip}</div><div class="dq-options">${keys.map((k) =>
        `<button type="button" class="dq-opt" data-opt="${k}"><b>${k}</b><span>${esc(opts[k])}</span></button>`
      ).join('')}</div>`;
    } else {
      const hintHtml = q.hint ? `<div class="dq-hint">提示：${esc(q.hint)}</div>` : '';
      // 数字题 / 英文题：用题库 choices 生成下拉框（选项值即标准答案文本）
      const useSelect = (type === 'number' || type === 'english') &&
        Array.isArray(q.choices) && q.choices.length > 0;
      if (useSelect) {
        const optionHtml = ['<option value="">请选择答案</option>']
          .concat(q.choices.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`))
          .join('');
        answerArea = hintHtml + `<select class="dq-select" aria-label="答案选择">${optionHtml}</select>`;
      } else {
        const ph = type === 'number' ? '按 年-月-日 格式输入'
          : type === 'english' ? '输入英文答案'
          : '输入你的答案';
        answerArea = hintHtml +
          `<input type="text" class="dq-input" placeholder="${esc(ph)}" autocomplete="off">`;
      }
    }

    const progress = '每天 0 点刷新一题 · 全员同题';
    return `<div class="dq-quiz">
      <div class="dq-quiz-head">
        <span class="dq-tag">你就不会</span>
        ${progress ? `<span class="dq-progress">${esc(progress)}</span>` : ''}
        ${meta ? `<span class="dq-meta">${meta}</span>` : ''}
      </div>
      <div class="dq-question">${esc(q.question || '你就不会 · 敬请期待')}</div>
      ${answerArea}
      <div class="dq-actions"><button type="button" class="dq-submit">提交答案</button></div>
      <div class="dq-feedback" hidden></div>
    </div>`;
  }

  function render(data) {
    const board = document.getElementById('dailyQuizBoard');
    if (!board) return;
    board.innerHTML = quizHtml(data) +
      '<div class="dq-board-title">积分排行 <small>仅登录会员上榜 · 每天首次作答计分 · 答对 +1 · 答错 -1 · 每日答对领 10 虎粮 · 每 60 秒自动刷新</small></div>' +
      '<div class="dq-empty">排行榜加载中…</div>';
    bindQuiz(board, data);
  }

  function bindQuiz(board, data) {
    const q = data.question;
    const type = q.type || 'single';
    const feedback = board.querySelector('.dq-feedback');
    const submit = board.querySelector('.dq-submit');
    const optBtns = [...board.querySelectorAll('.dq-opt')];
    const input = board.querySelector('.dq-input, .dq-select');
    let selected = type === 'multiple' ? new Set() : '';
    let done = false;

    optBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        if (done) return;
        const k = btn.dataset.opt;
        if (type === 'multiple') {
          if (selected.has(k)) selected.delete(k); else selected.add(k);
          btn.classList.toggle('dq-sel', selected.has(k));
        } else {
          selected = k;
          optBtns.forEach((b) => b.classList.toggle('dq-sel', b === btn));
        }
      });
    });

    submit.addEventListener('click', async () => {
      if (done) return;
      const chosen = type === 'multiple' ? [...selected].sort().join('') : selected;
      const text = input ? input.value : '';
      if (!chosen && !String(text).trim()) {
        feedback.hidden = false;
        feedback.className = 'dq-feedback dq-warn';
        feedback.textContent = '先选好答案或输入内容，再提交哦～';
        return;
      }
      const answer = String(chosen || text).trim();
      const controls = [submit, ...optBtns, input].filter(Boolean);
      done = true;
      controls.forEach(c => { c.disabled = true; });
      feedback.hidden = false;
      feedback.className = 'dq-feedback';
      feedback.textContent = '正在提交…';
      try {
        const res = await fetch(API_QUESTION + '/answer', {
          method: 'POST', credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ qid: q.id, day_key: data.day_key, answer }),
          signal: AbortSignal.timeout(8000),
        });
        if (!submit.isConnected) return;
        // Older servers send unknown member routes through the admin guard (401).
        if ([401, 404, 405].includes(res.status)) {
          feedback.textContent = '答题服务版本已变更，本次未提交。请刷新页面后再答。';
          return;
        }
        if (res.status === 409) {
          currentDay = '';
          retry(board, '题目已更新，请重新加载。');
          return;
        }
        if (!res.ok) {
          const errBody = await res.json().catch(() => null);
          const msg = errBody && typeof errBody.error === 'string' && errBody.error.trim();
          if (msg && [400, 429, 503].includes(res.status)) {
            done = false;
            feedback.className = 'dq-feedback dq-warn';
            feedback.textContent = msg;
            return;
          }
          throw Error();
        }
        const result = await res.json();
        if (!result.ok || typeof result.correct !== 'boolean') throw Error();
        done = result.correct;
        feedback.className = 'dq-feedback ' + (done ? 'dq-right' : 'dq-wrong');
        const points = !result.logged_in ? '游客自测，不计分' :
          (result.already_scored ? '今日已计分' : result.delta > 0 ? '+1 分' : '-1 分') +
          '，当前 ' + result.score + ' 分';
        feedback.textContent = (done ? '答对了！' : '答错了，') + points + (done ? '，明天再来～' : '，再试一次～');
        if (result.reward > 0 || result.already_rewarded) {
          const tip = document.createElement('div');
          tip.className = 'dq-reward';
          tip.textContent = result.reward > 0 ? '🎁 获得 ' + result.reward + ' 虎粮' : '今天的虎粮已经领过啦～';
          feedback.appendChild(tip);
          if (result.reward > 0) Promise.resolve().then(() => window.QiaoPet?.refresh?.()).catch(() => {});
        }
        if (result.delta) loadBoard(board);
      } catch {
        done = false;
        feedback.textContent = '暂时无法确认提交结果，请稍后重试。';
      } finally {
        if (!done) controls.forEach(c => { c.disabled = false; });
      }
    });
  }

  let boardRequest = 0;

  async function loadBoard(board) {
    if (!board) return;
    const request = ++boardRequest;
    const title = board.querySelector('.dq-board-title');
    if (!title || !title.nextElementSibling) return;
    try {
      const res = await fetch(API_SCORE_BOARD, { cache: 'no-store', credentials: 'same-origin', signal: AbortSignal.timeout(6000) });
      if (!res.ok) throw new Error('http ' + res.status);
      const data = await res.json();
      const items = Array.isArray(data.items) ? data.items : [];
      if (!title.isConnected || request !== boardRequest) return;
      const lastMeActor = data.logged_in === true && data.me_actor ? data.me_actor : null;
      const normalized = items.map((it) => Object.assign({}, it, { score: Number(it.score ?? it.days) || 0 }));
      title.nextElementSibling.outerHTML = boardRows(normalized, {
        meActor: lastMeActor,
        guest: data.logged_in === false,
      });
    } catch (e) {
      if (!title.isConnected || request !== boardRequest) return;
      // 无接口（本地静态预览）：不展示假数据，稍后自动重试
      title.nextElementSibling.outerHTML = '<div class="dq-empty">积分排行暂时加载失败，稍后自动重试～</div>';
    }
  }

  function retry(board, message) {
    board.textContent = message;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'dq-submit';
    button.textContent = '重新加载';
    button.onclick = load;
    board.appendChild(button);
  }

  async function load() {
    const board = document.getElementById('dailyQuizBoard');
    if (!board || loading === board) return;
    if (currentDay === beijingDayKey() && board.querySelector('.dq-quiz')) return;
    loading = board;
    board.textContent = '今日题目加载中…';
    try {
      const res = await fetch(API_QUESTION, { cache: 'no-store', signal: AbortSignal.timeout(6500) });
      if (!res.ok) throw Error();
      const data = await res.json();
      if (!data.day_key || !data.question?.id) throw Error();
      if (!board.isConnected) return;
      currentDay = data.day_key;
      render(data);
      loadBoard(board);
    } catch {
      if (!board.isConnected) return;
      currentDay = '';
      retry(board, '今日题目暂不可用，请稍后重试。');
    } finally {
      if (loading === board) loading = null;
    }
  }

  function refresh() {
    const board = document.getElementById('dailyQuizBoard');
    if (document.hidden || !board || !currentDay) return;
    if (beijingDayKey() !== currentDay) load();
    else loadBoard(board);
  }
  setInterval(refresh, LB_REFRESH_MS);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && currentDay && currentDay !== beijingDayKey()) load();
  });

  function mount() {
    if (document.getElementById('dailyQuizBoard')) load();
  }

  window.DailyQuiz = { mount, load, ANON_NAME };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  } else {
    mount();
  }
})();
