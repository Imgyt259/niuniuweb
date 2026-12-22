/* 北京时间每天换题，会员仅首次作答计分，首次答对可领 10 虎粮。
 * 登录会员每个北京时间自然日只能作答一次（无论对错），答后锁定并只展示正确答案，不可再次选择/提交；
 * 刷新或重新进入时由 GET /api/member/quiz-question 返回的 answered 状态恢复锁定。
 * 游客只返回对错、不下发标准答案；答对锁定，答错可重答。
 * 登录 / 退出 / 切换账号时监听 nn-member-change：清空当前日期缓存并重新加载，避免上一账号的锁定态与标准答案残留。 */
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
  let loadSeq = 0; // 加载序号：账号切换后丢弃旧身份仍在途的响应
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

  // 文本答案归一化（下拉框回填正确答案时使用）
  const norm = (s) => String(s ?? '').toLowerCase().replace(/[\s.,，。、\/\\\-年月份日]/g, '');

  // 把正确答案整理成可展示的形式：选择题给出字母数组与「A. 选项」文本，其余题型给出答案文本
  function choiceAnswerView(q, src) {
    const s = src || {};
    const type = q.type || 'single';
    const opts = q.options || {};
    const keys = ['A', 'B', 'C', 'D'].filter((k) => opts[k]);
    const rawA = s.correct_answer != null ? s.correct_answer : '';
    const rawT = s.correct_text != null ? s.correct_text : '';
    if (type === 'single' || type === 'multiple') {
      const letters = [...new Set([...String(rawA || '').toUpperCase()].filter((c) => opts[c] || keys.includes(c)))];
      const display = String(rawT || '').trim()
        || (letters.length ? letters.map((k) => `${k}. ${opts[k] || ''}`).join(' / ') : String(rawA || ''));
      return { letters, display };
    }
    return { letters: [], display: String(rawT || rawA || '') };
  }

  function bindQuiz(board, data) {
    const q = data.question;
    const type = q.type || 'single';
    const feedback = board.querySelector('.dq-feedback');
    const submit = board.querySelector('.dq-submit');
    const optBtns = [...board.querySelectorAll('.dq-opt')];
    const input = board.querySelector('.dq-input, .dq-select');
    const actions = board.querySelector('.dq-actions');
    let selected = type === 'multiple' ? new Set() : '';
    let done = false;

    // 锁定本题：禁用选项/输入框/提交按钮，界面上只展示正确答案（不保留用户的选择状态）
    function lock(view, prefix) {
      done = true;
      selected = type === 'multiple' ? new Set() : '';
      const tip = board.querySelector('.dq-opt-tip');
      if (tip) tip.hidden = true;
      optBtns.forEach((b) => {
        b.classList.remove('dq-sel');
        b.disabled = true;
        if (view.letters.includes(b.dataset.opt)) b.classList.add('dq-answer');
        else b.classList.add('dq-muted');
      });
      if (input) {
        input.disabled = true;
        if (input.tagName === 'SELECT') {
          const hit = [...input.options].find((op) => op.value && norm(op.value) === norm(view.display));
          if (hit) input.value = hit.value;
        } else {
          input.value = view.display;
        }
      }
      submit.disabled = true;
      if (actions) actions.hidden = true;
      feedback.hidden = false;
      feedback.className = 'dq-feedback ' + ((prefix && prefix.cls) || 'dq-right');
      feedback.innerHTML = '';
      const line = document.createElement('div');
      line.textContent = (prefix && prefix.text ? prefix.text + ' ' : '') + '正确答案：' + view.display;
      feedback.appendChild(line);
    }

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

    // 首次进入：登录会员今天已作答 → 直接锁定，只展示正确答案，不可再次选择/提交
    if (data.logged_in === true && data.answered === true) {
      lock(choiceAnswerView(q, data), {
        cls: data.correct === false ? 'dq-wrong' : 'dq-right',
        text: '今日已作答，不能再次答题。',
      });
    }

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
        if (result.logged_in === true && result.already === undefined) {
          // 兼容旧后端（尚未部署锁定版本）：没有 already 字段和正确答案，只按对错提示
          done = result.correct;
          feedback.className = 'dq-feedback ' + (done ? 'dq-right' : 'dq-wrong');
          const points = (result.already_scored ? '今日已计分' : result.delta > 0 ? '+1 分' : '-1 分') +
            '，当前 ' + result.score + ' 分';
          feedback.textContent = (done ? '答对了！' : '答错了，') + points + (done ? '，明天再来～' : '，再试一次～');
        } else if (result.logged_in === true) {
          // 登录会员：无论对错，提交即锁定，只展示正确答案，不可再次选择/提交
          const view = choiceAnswerView(q, result);
          const points = (result.already ? '今日已计分' : result.delta > 0 ? '+1 分' : '-1 分') +
            '，当前 ' + result.score + ' 分';
          lock(view, {
            cls: result.correct ? 'dq-right' : 'dq-wrong',
            text: (result.correct ? '答对了！' : '答错了，') + points + '。今日已作答，不能再次答题。',
          });
        } else {
          // 游客自测：响应不含标准答案，页面也不展示答案；答对锁定，答错可重答
          done = result.correct;
          if (done) {
            optBtns.forEach((b) => { b.disabled = true; b.classList.remove('dq-sel'); });
            if (input) input.disabled = true;
            submit.disabled = true;
            if (actions) actions.hidden = true;
            const tip = board.querySelector('.dq-opt-tip');
            if (tip) tip.hidden = true;
          }
          feedback.className = 'dq-feedback ' + (done ? 'dq-right' : 'dq-wrong');
          feedback.textContent = (done ? '答对了！' : '答错了，') + '游客自测，不计分' + (done ? '，明天再来～' : '，再试一次～');
        }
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
    const seq = ++loadSeq;
    loading = board;
    board.textContent = '今日题目加载中…';
    try {
      const res = await fetch(API_QUESTION, { cache: 'no-store', credentials: 'same-origin', signal: AbortSignal.timeout(6500) });
      if (!res.ok) throw Error();
      const data = await res.json();
      if (!data.day_key || !data.question?.id) throw Error();
      if (!board.isConnected || seq !== loadSeq) return;
      currentDay = data.day_key;
      render(data);
      loadBoard(board);
    } catch {
      if (!board.isConnected || seq !== loadSeq) return;
      currentDay = '';
      retry(board, '今日题目暂不可用，请稍后重试。');
    } finally {
      if (loading === board && seq === loadSeq) loading = null;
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

  // 账号切换 / 退出登录 / 游客登录后：清空当天缓存与在途加载，立即刷新题目、锁定态与榜单的「我」
  window.addEventListener('nn-member-change', () => {
    const board = document.getElementById('dailyQuizBoard');
    if (!board) return;
    currentDay = '';
    loading = null;
    load();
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
