/* 每日一考 · 题库答题 + 排行榜
 * ------------------------------------------------------------------
 * 题库：/stars/qiaoqiao/quiz-bank.json（仅服务 qiaoqiao，独立于全站 exam-bank.json）
 * 规则：每次刷新页面自动跳到下一题（题号存 localStorage）；选好后点「提交答案」判题。
 * 积分：答对 +1 分、答错 -1 分（存 localStorage）；答错不锁定，可重答（每次答错都扣分）。
 * 支持 5 种题型：单选 single / 多选 multiple / 数字 number / 问字 word / 英文 english。
 * 数字题、英文题按题库 choices 渲染下拉框；问字题保持手动输入。
 * 本地静态服务器无数据库，判题在前端完成；排行榜仍尝试后端接口，失败用占位数据。
 */
(() => {
  'use strict';

  const QUIZ_BANK = '/stars/qiaoqiao/quiz-bank.json';
  const API_SCORE = '/api/member/quiz-score';                 // POST 上报积分
  const API_SCORE_BOARD = '/api/member/quiz-leaderboard?limit=20'; // GET 数据库积分榜
  const LB_REFRESH_MS = 60 * 1000;                            // 积分榜每 60 秒自动刷新
  const MAX = 20;
  const GUEST_NAME = '不知名的ihu';
  const STORAGE_KEY = 'dq_q_index';
  const SCORE_KEY = 'dq_score';
  const TYPE_LABEL = { single: '单选题', multiple: '多选题', number: '数字题', word: '问字题', english: '英文题' };

  // 排行榜占位数据：仅本地预览用；接口可用时自动被真实数据替换
  const DEMO_ITEMS = [
    { score: 23, visibility: 'public', name: '奶盖不加糖' },
    { score: 22, visibility: 'public', name: '晚风邮递员' },
    { score: 20, visibility: 'public', name: '橘子汽水' },
    { score: 19, visibility: 'masked', name: '路过的大魔王' },
    { score: 18, visibility: 'masked', name: '睡不醒的猫' },
    { score: 16, visibility: 'public', name: '峡谷在逃ADC' },
    { score: 15, visibility: 'public', name: '半夜偷吃' },
    { score: 13, visibility: 'anonymous', name: '' },
    { score: 12, visibility: 'public', name: '一只小软糖' },
    { score: 11, visibility: 'public', name: '摸鱼冠军' },
    { score: 10, visibility: 'masked', name: '路人甲乙' },
    { score: 9, visibility: 'public', name: '奶茶三分糖' },
    { score: 8, visibility: 'public', name: '打野别送' },
    { score: 7, visibility: 'anonymous', name: '' },
    { score: 6, visibility: 'public', name: '晴天小卖部' },
    { score: 5, visibility: 'public', name: '云朵收藏家' },
    { score: 4, visibility: 'masked', name: '路人丙丁' },
    { score: 3, visibility: 'public', name: '橘子海' },
    { score: 2, visibility: 'public', name: '今天也想躺' },
    { score: 1, visibility: 'anonymous', name: '' },
  ];
  const FALLBACK_Q = {
    id: 'demo', type: 'single', topic: '示例',
    question: '题库加载中，刷新一下试试～',
    options: { A: '选项 A', B: '选项 B', C: '选项 C', D: '选项 D' },
    answer: 'A', answer_text: '选项 A',
  };

  // 题库 / 题号状态（模块级，刷新页面会重置，SPA 内切板块不重置）
  let bankCache = null;      // 题目数组
  let currentQ = null;       // 当前题
  let currentIdx = 0;        // 当前题号（0 起）
  let initialized = false;   // 本次页面会话是否已推进过题号

  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function displayName(item) {
    if (item.visibility === 'public' && item.name) return String(item.name);
    return GUEST_NAME;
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

  // 渲染榜单。opts: { meActor, myScore }
  // - 数据库榜：items 带 actor_key + me_actor，据此精确高亮「我」
  // - 降级榜：用本地积分插入一行标记为 me
  function boardRows(items, opts) {
    const o = opts || {};
    const list = (items || []).map((it) => Object.assign({}, it));
    // 标记「我」：数据库榜用 actor_key 匹配，降级榜用传入的 me 标记
    list.forEach((it) => {
      if (o.meActor && it.actor_key === o.meActor) it.me = true;
    });
    if (typeof o.myScore === 'number' && !list.some((it) => it.me)) {
      list.push({ score: o.myScore, name: GUEST_NAME, visibility: 'me', me: true });
    }
    list.sort((a, b) => {
      const d = (Number(b.score) || 0) - (Number(a.score) || 0);
      if (d) return d;
      // 同分时「我」靠前，方便看到自己
      return (b.me ? 1 : 0) - (a.me ? 1 : 0);
    });
    const top = list.slice(0, MAX);
    if (!top.length) return '<div class="dq-empty">还没有人上榜，快来答题拿积分吧～</div>';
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

  // 题号：localStorage 持久化，每次刷新（页面重新执行本脚本）+1
  function nextIndex(len) {
    let idx = -1;
    try { idx = Number.parseInt(localStorage.getItem(STORAGE_KEY), 10); } catch (e) {}
    if (!Number.isFinite(idx)) idx = -1;
    idx = (idx + 1) % len;
    try { localStorage.setItem(STORAGE_KEY, String(idx)); } catch (e) {}
    return idx;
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

    const progress = data.total ? `第 ${data.idx + 1} / ${data.total} 题 · 刷新换下一题` : '';
    return `<div class="dq-quiz">
      <div class="dq-quiz-head">
        <span class="dq-tag">每日一考</span>
        ${progress ? `<span class="dq-progress">${esc(progress)}</span>` : ''}
        ${meta ? `<span class="dq-meta">${meta}</span>` : ''}
      </div>
      <div class="dq-question">${esc(q.question || '每日一考 · 敬请期待')}</div>
      ${answerArea}
      <div class="dq-actions"><button type="button" class="dq-submit">提交答案</button></div>
      <div class="dq-feedback" hidden></div>
    </div>`;
  }

  function render(data) {
    const board = document.getElementById('dailyQuizBoard');
    if (!board) return;
    board.innerHTML = quizHtml(data) +
      '<div class="dq-board-title">积分排行 <small>答对 +1 · 答错 -1 · 每 60 秒自动刷新</small></div>' +
      boardRows(data.items, { myScore: getScore() });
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
      const ok = judge(q, chosen, text);
      const delta = ok ? 1 : -1;
      const score = addScore(delta);
      feedback.hidden = false;
      feedback.className = 'dq-feedback ' + (ok ? 'dq-right' : 'dq-wrong');
      if (ok) {
        // 答对：锁定本题，提示刷新换下一题
        done = true;
        submit.disabled = true;
        optBtns.forEach((b) => { b.disabled = true; });
        if (input) input.disabled = true;
        feedback.innerHTML = `答对了！+1 分，当前 ${score} 分 🎉 刷新页面挑战下一题～`;
      } else {
        // 答错：扣 1 分，清空本次作答，允许重答
        feedback.innerHTML = `答错了，-1 分，当前 ${score} 分，再试一次～`;
        selected = type === 'multiple' ? new Set() : '';
        optBtns.forEach((b) => b.classList.remove('dq-sel'));
        if (input) input.value = '';
      }
      // 上报积分到数据库（失败静默，本地积分已生效）
      reportScore(delta);
      // 即时用本地积分重绘「我」，随后拉一次数据库榜同步名次
      refreshMyScore(board, score);
      setTimeout(() => loadBoard(board), 400);
    });
  }

  // 上报一次积分变化
  async function reportScore(delta) {
    try {
      const res = await fetch(API_SCORE, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ delta }),
      });
      if (!res.ok) return;
      const data = await res.json();
      // 以服务端返回的积分为准，回写本地（多设备/清缓存后保持一致）
      if (data && Number.isFinite(Number(data.score))) {
        try { localStorage.setItem(SCORE_KEY, String(Number(data.score))); } catch (e) {}
      }
    } catch (e) {}
  }

  // 只替换榜单列表，保留题目区与标题（答题后即时更新「我」的积分）
  function refreshMyScore(board, myScore) {
    const old = board.querySelector('.dq-list');
    if (!old) return;
    const wrap = document.createElement('div');
    wrap.innerHTML = boardRows(DEMO_ITEMS, { myScore });
    const fresh = wrap.firstElementChild;
    if (fresh) old.outerHTML = fresh.outerHTML;
  }

  let lastMeActor = null; // 记住后端下发的身份，用于高亮「我」

  async function loadBoard(board) {
    if (!board) return;
    try {
      const res = await fetch(API_SCORE_BOARD, { cache: 'no-store', credentials: 'same-origin', signal: AbortSignal.timeout(6000) });
      if (!res.ok) throw new Error('http ' + res.status);
      const data = await res.json();
      const items = Array.isArray(data.items) ? data.items : [];
      if (!items.length) throw new Error('empty');
      if (data.me_actor) lastMeActor = data.me_actor;
      const normalized = items.map((it) => Object.assign({}, it, { score: Number(it.score ?? it.days) || 0 }));
      const title = board.querySelector('.dq-board-title');
      if (title && title.nextElementSibling) {
        title.nextElementSibling.outerHTML = boardRows(normalized, { meActor: lastMeActor });
      }
    } catch (e) {
      // 无接口时保留本地占位榜（已含我的本地积分）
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

    // 本次页面会话首次加载：推进到下一题（刷新会重新执行脚本，故每次刷新 +1）
    if (!initialized) {
      if (bankCache) {
        currentIdx = nextIndex(bankCache.length);
        currentQ = bankCache[currentIdx];
      } else {
        currentQ = FALLBACK_Q;
      }
      initialized = true;
    }

    render({
      question: currentQ,
      idx: currentIdx,
      total: bankCache ? bankCache.length : 0,
      items: DEMO_ITEMS,
    });
    loadBoard(board);

    // 每 60 秒自动刷新积分榜（只启动一个定时器）
    if (!lbTimer) {
      lbTimer = setInterval(() => {
        const b = document.getElementById('dailyQuizBoard');
        if (b) loadBoard(b);
      }, LB_REFRESH_MS);
    }
  }

  function mount() {
    if (document.getElementById('dailyQuizBoard')) load();
  }

  window.DailyQuiz = { mount, load, GUEST_NAME };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  } else {
    mount();
  }
})();
