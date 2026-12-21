/* 你就不会（每日一考）· 题库答题 + 排行榜
 * ------------------------------------------------------------------
 * 题库：/stars/qiaoqiao/quiz-bank.json（仅服务 qiaoqiao，独立于全站题库）
 * 规则：每天北京时间 0 点换一题，全员同题（每 10 天一轮，按轮次种子洗牌后按顺序轮换）；选好后点「提交答案」。
 * 积分：答对 +1 分、答错 -1 分；答错不锁定，可重答（每次答错都扣分）。
 * 虎粮：仅登录会员每天首次答对可领 10 份虎粮，写入专属虎虎存档（游客答对不发放）。
 * 榜单：仅登录会员上榜（游客答题不写入数据库、不上榜）；未登录时只显示登录提示。
 * 支持 5 种题型：单选 single / 多选 multiple / 数字 number / 问字 word / 英文 english。
 * 数字题、英文题按题库 choices 渲染下拉框；问字题保持手动输入。
 * 本地静态服务器无数据库，判题在前端完成并本地记分；后端可用时以服务端判题/积分/虎粮为准。
 */
(() => {
  'use strict';

  const QUIZ_BANK = '/stars/qiaoqiao/quiz-bank.json';
  const API_ANSWER = '/api/member/quiz-answer';                   // POST 后端判题 + 记分 + 每日 10 虎粮
  const API_SCORE_BOARD = '/api/member/quiz-leaderboard?limit=20'; // GET 数据库积分榜
  const LB_REFRESH_MS = 60 * 1000;                            // 积分榜每 60 秒自动刷新
  const MAX = 20;
  const ANON_NAME = '匿名水友';
  const SCORE_KEY = 'dq_score';
  const TYPE_LABEL = { single: '单选题', multiple: '多选题', number: '数字题', word: '问字题', english: '英文题' };
  const FALLBACK_Q = {
    id: 'demo', type: 'single', topic: '示例',
    question: '题库加载中，刷新一下试试～',
    options: { A: '选项 A', B: '选项 B', C: '选项 C', D: '选项 D' },
    answer: 'A', answer_text: '选项 A',
  };

  // 题库 / 今日题目状态（模块级，SPA 内切板块不重置）
  let bankCache = null;      // 题目数组
  let currentQ = null;       // 今日题目
  let currentDay = '';       // 今日的北京时间日期串（YYYY-MM-DD）

  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function displayName(item) {
    if (item.visibility === 'public' && item.name) return String(item.name);
    return item.name ? String(item.name) : ANON_NAME;
  }

  // 读取 / 更新我的积分（本地持久化，答对 +1、答错 -1）
  function getScore() {
    let s = 0;
    try { s = Number.parseInt(localStorage.getItem(SCORE_KEY), 10); } catch (e) {}
    return Number.isFinite(s) ? s : 0;
  }
  function addScore(delta) {
    const s = getScore() + delta;
    try { localStorage.setItem(SCORE_KEY, String(s)); } catch (e) {}
    return s;
  }

  // 渲染榜单（仅登录会员上榜，游客不插入任何行）。opts: { meActor, guest }
  // 数据库榜 items 带 actor_key + me_actor，据此精确高亮「我」
  function boardRows(items, opts) {
    const o = opts || {};
    const list = (items || []).map((it) => Object.assign({}, it));
    list.forEach((it) => {
      if (!o.guest && o.meActor && it.actor_key === o.meActor) it.me = true;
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
  // 全员同题：题库先按周期洗牌再轮换（与后端 qiaoQuizDailyQuestion 算法一致，改一边要同步另一边）
  // 每 len 天为一轮：用轮次号做种子对题库做 Fisher-Yates 洗牌，轮内每天按洗好的顺序取一题；
  // 保证一轮内每题恰好出现一次、相邻两天不重复（含两轮交界处）。
  function quizShuffle(cycle, len) {
    let s = (Math.imul(cycle, 0x9E3779B1) + 0x85EBCA6B) >>> 0;
    const rand = () => {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const order = Array.from({ length: len }, (_, i) => i);
    for (let i = len - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = order[i]; order[i] = order[j]; order[j] = tmp;
    }
    return order;
  }
  function quizCycleOrder(cycle, len) {
    if (len <= 1) return [0];
    if (len === 2) return [0, 1]; // 两题时固定交替，避免跨轮同题
    const order = quizShuffle(cycle, len);
    // 本轮第一题若和上一轮最后一题相同，则与第 2 个位置交换；
    // 只交换前两个位置，不改变本轮最后一题，下一轮仍可直接用洗牌结果判断交界重复。
    const prevLast = quizShuffle(cycle - 1, len)[len - 1];
    if (order[0] === prevLast) {
      const tmp = order[0]; order[0] = order[1]; order[1] = tmp;
    }
    return order;
  }
  function dailyIndex(dayKey, len) {
    if (!len || len < 1) return 0;
    const parts = String(dayKey).split('-').map(Number);
    const dayNum = Math.floor(Date.UTC(parts[0], parts[1] - 1, parts[2]) / 86400000);
    const cycle = Math.floor(dayNum / len);
    const pos = dayNum - cycle * len;
    return quizCycleOrder(cycle, len)[pos];
  }

  // 文本答案归一化：去空白、标点、年月日，忽略大小写（兼容 2026-8-13 / 2026.8.13、I M S B / IMSB）
  function norm(s) {
    return String(s ?? '').toLowerCase().replace(/[\s.,，。、\/\\\-年月份日]/g, '');
  }

  // 判题
  function judge(q, selected, text) {
    const type = q.type;
    if (type === 'single') return Boolean(selected) && selected === q.answer;
    if (type === 'multiple') {
      const a = [...String(q.answer || '')].sort().join('');
      const b = [...String(selected || '')].sort().join('');
      return Boolean(a) && a === b;
    }
    const v = norm(text);
    return Boolean(v) && v === norm(q.answer_text);
  }

  // 题目区（含答题交互）
  function quizHtml(data) {
    const q = data.question || FALLBACK_Q;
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

    const progress = data.total ? '每天 0 点刷新一题 · 全员同题' : '';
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
      '<div class="dq-board-title">积分排行 <small>仅登录会员上榜 · 答对 +1 · 答错 -1 · 每日答对领 10 虎粮 · 每 60 秒自动刷新</small></div>' +
      '<div class="dq-empty">排行榜加载中…</div>';
    bindQuiz(board, data);
  }

  function bindQuiz(board, data) {
    const q = data.question || FALLBACK_Q;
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

    submit.addEventListener('click', () => {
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
      const ok = judge(q, chosen, text);
      const delta = ok ? 1 : -1;
      let score = addScore(delta);
      feedback.hidden = false;
      feedback.className = 'dq-feedback ' + (ok ? 'dq-right' : 'dq-wrong');
      if (ok) {
        // 答对：锁定本题，明天 0 点换新题
        done = true;
        submit.disabled = true;
        optBtns.forEach((b) => { b.disabled = true; });
        if (input) input.disabled = true;
        feedback.innerHTML = `答对了！+1 分，当前 ${score} 分 🎉 明天 0 点刷新新题～`;
      } else {
        // 答错：扣 1 分，清空本次作答，允许重答
        feedback.innerHTML = `答错了，-1 分，当前 ${score} 分，再试一次～`;
        selected = type === 'multiple' ? new Set() : '';
        optBtns.forEach((b) => b.classList.remove('dq-sel'));
        if (input) input.value = '';
      }
      // 交给后端判题、记分并发每日 10 虎粮；随后刷新积分榜（静态预览无接口时静默跳过）
      reportAnswer(q, answer).then((data) => {
        if (!data) return;
        // 后端返回有效积分才回写本地；游客返回 null，保留本地自测分
        if (data.score !== null && data.score !== undefined && Number.isFinite(Number(data.score))) {
          score = Number(data.score);
          try { localStorage.setItem(SCORE_KEY, String(score)); } catch (e) {}
        }
        if (!ok || !data.correct) {
          setTimeout(() => loadBoard(board), 300);
          return;
        }
        const tip = document.createElement('div');
        tip.className = 'dq-reward';
        if (data.reward > 0) {
          tip.textContent = `🎁 获得 ${data.reward} 虎粮，已送给你的专属虎虎～`;
          if (window.QiaoPet && typeof window.QiaoPet.refresh === 'function') window.QiaoPet.refresh();
        } else if (data.already_rewarded) {
          tip.textContent = '今天的 10 虎粮已经领过啦，明天 0 点再来～';
        } else if (data.logged_in === false) {
          tip.textContent = '未登录游客无法领取虎粮和加入积分排行，登录水友账号即可参与嗷～';
        }
        if (tip.textContent) feedback.appendChild(tip);
        setTimeout(() => loadBoard(board), 300);
      });
    });
  }

  // 提交答案到后端：后端按当日题目判题、累计积分，会员每天首次答对发放 10 虎粮
  async function reportAnswer(q, answer) {
    if (!q || !q.id || q.id === 'demo') return null;
    try {
      const res = await fetch(API_ANSWER, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ qid: q.id, answer }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data && data.ok ? data : null;
    } catch (e) {
      return null;
    }
  }

  let lastMeActor = null; // 记住后端下发的身份，用于高亮「我」（仅登录会员）

  async function loadBoard(board) {
    if (!board) return;
    const title = board.querySelector('.dq-board-title');
    if (!title || !title.nextElementSibling) return;
    try {
      const res = await fetch(API_SCORE_BOARD, { cache: 'no-store', credentials: 'same-origin', signal: AbortSignal.timeout(6000) });
      if (!res.ok) throw new Error('http ' + res.status);
      const data = await res.json();
      const items = Array.isArray(data.items) ? data.items : [];
      lastMeActor = data.logged_in === true && data.me_actor ? data.me_actor : null;
      const normalized = items.map((it) => Object.assign({}, it, { score: Number(it.score ?? it.days) || 0 }));
      title.nextElementSibling.outerHTML = boardRows(normalized, {
        meActor: lastMeActor,
        guest: data.logged_in === false,
      });
    } catch (e) {
      // 无接口（本地静态预览）：不展示假数据，稍后自动重试
      title.nextElementSibling.outerHTML = '<div class="dq-empty">积分排行暂时加载失败，稍后自动重试～</div>';
    }
  }

  let lbTimer = null; // 积分榜自动刷新定时器（模块级，确保只启动一次）

  async function load() {
    const board = document.getElementById('dailyQuizBoard');
    if (!board) return;

    // 拉取题库（缓存在本次页面会话内）
    if (!bankCache) {
      try {
        const res = await fetch(QUIZ_BANK, { cache: 'no-store', signal: AbortSignal.timeout(6500) });
        if (res.ok) {
          const bank = await res.json();
          if (Array.isArray(bank.questions) && bank.questions.length) bankCache = bank.questions;
        }
      } catch (e) {}
    }

    // 每天 0 点换题：按北京时间日期确定今日题目（全员同题）
    const dayKey = beijingDayKey();
    if (bankCache) {
      currentDay = dayKey;
      currentQ = bankCache[dailyIndex(dayKey, bankCache.length)];
    } else {
      currentQ = FALLBACK_Q;
    }

    render({
      question: currentQ,
      dayKey,
      total: bankCache ? bankCache.length : 0,
    });
    loadBoard(board);

    // 每 60 秒自动刷新积分榜；跨过 0 点自动切到新一天的题目（只启动一个定时器）
    if (!lbTimer) {
      lbTimer = setInterval(() => {
        if (document.hidden) return;
        const b = document.getElementById('dailyQuizBoard');
        if (!b) return;
        const today = beijingDayKey();
        if (bankCache && today !== currentDay) {
          currentDay = today;
          currentQ = bankCache[dailyIndex(today, bankCache.length)];
          render({ question: currentQ, dayKey: today, total: bankCache.length });
          loadBoard(b);
          return;
        }
        loadBoard(b);
      }, LB_REFRESH_MS);
    }
  }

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
