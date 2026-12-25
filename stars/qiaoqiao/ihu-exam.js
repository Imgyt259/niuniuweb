/* ihu考试（乔乔题库全题测试）
 * 数据、判题与计时全部在服务端（cosmos.mjs），前端不持有题库或答案：
 *   POST /api/member/quiz-test/start      开始一轮（仅登录会员）：服务端从私有题库取全部单选/多选题（排除当日每日一考题目），重排题目顺序和每题选项顺序
 *   POST /api/member/quiz-test/answer     提交当前题：服务端判题、记分、计时，并返回下一题（不含答案）
 *   POST /api/member/quiz-test/end        提前结束本轮（不计入排行榜）
 *   GET  /api/member/quiz-test/leaderboard  排行榜（个人最佳：答对多优先，同答对用时短优先）
 * 玩法：
 *   - 单选题点选项立即提交判题并自动进入下一题；多选题选好后点「提交答案」再自动进入下一题；
 *   - 答题页头部中间实时显示「当前ihu资格证为：…」（一题未答显示「请参与答题解锁ihu资格证」）；
 *   - 结算页右上角显示 ihu 资格证（全对→独一无二的虎考子！；正确率 >60%→资深ihu；≤60%→萌虎(萌新ihu)）；
 *   - 计时从第 1 题判完开始，到最后一题判完（或提前结束）为止；
 *   - 仅登录会员可参加，答完全部题目才记录成绩并上榜；未登录游客只看到登录提示与排行榜，不创建回合、不写库；
 *   - 监听 nn-member-change：登录、退出或切换账号后重置本轮并立即刷新排行榜的「我 / 我的最佳」；
 *   - 不写每日一考积分、不发虎粮、不上每日一考排行榜。
 */
(() => {
  'use strict';

  const API_START = '/api/member/quiz-test/start';
  const API_ANSWER = '/api/member/quiz-test/answer';
  const API_END = '/api/member/quiz-test/end';
  const API_LB = '/api/member/quiz-test/leaderboard?limit=20';
  const LB_REFRESH_MS = 60 * 1000; // 排行榜每 60 秒自动刷新
  const AUTO_NEXT_MS = 850;        // 单选判完后停留时间
  const AUTO_NEXT_MULTI_MS = 1100; // 多选判完后停留时间
  const LETTERS = ['A', 'B', 'C', 'D'];

  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let boardRef = null;   // 当前板块容器
  let state = null;      // 当前轮次
  let timer = 0;         // 自动进入下一题 / 结算的定时器
  let lbTimer = 0;       // 排行榜自动刷新定时器
  let runSeq = 0;        // 轮次序号：丢弃旧轮次/旧页面返回的异步结果
  let lbSeq = 0;         // 排行榜请求序号：丢弃切号前或过期的异步榜单结果
  let currentActor = null; // 当前登录身份（'m:<id>' 或 'g'），用于识别登录 / 退出 / 切换账号
  let memberBound = false; // nn-member-change 只绑定一次

  // ===== 登录态与账号切换 =====
  // 优先复用主站 NNMemberUI 单飞状态，不可用或强制刷新时回退 /api/member/me；登录 / 退出 / 切号由 nn-member-change 通知
  async function fetchMemberState(force = false) {
    try {
      const memberUI = window.NNMemberUI;
      if (!force && memberUI) {
        const uiState = typeof memberUI.ready === 'function'
          ? await memberUI.ready()
          : (typeof memberUI.getState === 'function' ? memberUI.getState() : null);
        if (uiState && uiState.loaded && typeof uiState.logged_in === 'boolean') {
          if (uiState.ok === false) return null;
          return {
            loggedIn: Boolean(uiState.logged_in),
            member: uiState.member || null,
          };
        }
      }
      const res = await fetch('/api/member/me', {
        credentials: 'same-origin',
        cache: 'no-store',
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) return null;
      const data = await res.json();
      return {
        loggedIn: Boolean(data && data.logged_in),
        member: data && data.member ? data.member : null,
      };
    } catch (e) {
      return null;
    }
  }

  function actorKeyOf(s) {
    if (!s) return null;
    if (!s.loggedIn) return 'g';
    const id = s.member && s.member.id != null ? s.member.id : '';
    return 'm:' + id;
  }

  function stateFromEventDetail(detail) {
    if (!detail || typeof detail !== 'object') return null;
    if (!('logged_in' in detail)) return null;
    return { loggedIn: Boolean(detail.logged_in), member: detail.member || null };
  }

  function openLogin() {
    if (!window.NNMemberUI) return;
    window.NNMemberUI.init();
    window.NNMemberUI.openModal('login');
  }

  function renderLoginGate(board) {
    board.innerHTML = `<div class="dq-quiz qt-quiz qt-gate">
      <div class="dq-empty">ihu考试仅登录水友账号可参加，登录后即可开始答题并计入排行榜～</div>
      <div class="dq-actions"><button type="button" class="dq-submit" data-qt-login>登录水友账号</button></div>
    </div>`;
  }

  function resetRound() {
    runSeq++;
    clearTimeout(timer);
    timer = 0;
    state = null;
  }

  // 用时展示：1 分钟内显示「12.3 秒」，超过 1 分钟显示「1 分 05 秒」
  function fmtTime(ms) {
    const tenths = Math.max(0, Math.round((Number(ms) || 0) / 100));
    if (tenths < 600) return (tenths / 10).toFixed(1) + ' 秒';
    const totalSec = Math.floor(tenths / 10);
    const m = Math.floor(totalSec / 60);
    const s = totalSec - m * 60;
    return m + ' 分 ' + String(s).padStart(2, '0') + ' 秒';
  }

  // 按正确率评定 ihu 资格证等级：全对 / >60% / ≤60%（60% 整归入萌虎）
  function certName(right, answered) {
    if (answered > 0 && right === answered) return { tier: 'top', name: '独一无二的虎考子！' };
    const rate = answered ? (right / answered) * 100 : 0;
    if (rate > 60) return { tier: 'mid', name: '资深ihu' };
    return { tier: 'low', name: '萌虎(萌新ihu)' };
  }

  // 资格证文案：一题未答（未参与答题）时显示解锁提示
  function certText(right, answered, prefix) {
    if (!answered) return { tier: 'lock', text: '请参与答题解锁ihu资格证' };
    const c = certName(right, answered);
    return { tier: c.tier, text: prefix + '：' + c.name };
  }

  function curCertHtml() {
    const answered = state ? state.right + state.wrong : 0;
    const c = certText(state ? state.right : 0, answered, '当前ihu资格证为');
    return `<span class="qt-cert qt-cert-center qt-cert-${c.tier}" data-qt-cert>${esc(c.text)}</span>`;
  }

  function scoreHtml() {
    const st = state;
    return `✓ <b>${st ? st.right : 0}</b> · ✗ <b>${st ? st.wrong : 0}</b>`;
  }

  function optionItems(q) {
    return LETTERS.filter((k) => q && q.options && q.options[k]).map((k) => ({ k, text: q.options[k] }));
  }

  function pickedText(q, letters) {
    const list = LETTERS.filter((k) => letters.includes(k) && q.options && q.options[k]);
    return list.length ? list.map((k) => k + '. ' + q.options[k]).join(' / ') : '未选择';
  }

  function renderQuestion() {
    const board = boardRef;
    const st = state;
    if (!board || !st || !st.cur) return;
    const q = st.cur;
    const type = q.type === 'multiple' ? 'multiple' : 'single';
    const total = st.total;
    const pct = Math.max(0, Math.min(100, Math.round((st.idx / total) * 100)));
    const tip = type === 'multiple'
      ? '（可多选，选好后点「提交答案」自动进入下一题）'
      : '（点选项即判对错，并自动进入下一题）';
    board.innerHTML = `<div class="dq-quiz qt-quiz">
      <div class="dq-quiz-head">
        <span class="dq-tag">ihu考试</span>
        <span class="dq-progress">第 ${st.idx + 1} / ${total} 题</span>
        <span class="dq-meta">${type === 'multiple' ? '多选题' : '单选题'} · 题目与选项已打乱</span>
        ${curCertHtml()}
        <span class="qt-score">${scoreHtml()}</span>
        <button type="button" class="qt-end" data-qt-end>结束本轮</button>
      </div>
      <div class="qt-bar" aria-hidden="true"><i style="width:${pct}%"></i></div>
      <div class="dq-question">${esc(q.question)}</div>
      <div class="dq-opt-tip">${esc(tip)}</div>
      <div class="dq-options">${optionItems(q).map((it) =>
        `<button type="button" class="dq-opt" data-qt-opt="${it.k}"><b>${it.k}</b><span>${esc(it.text)}</span></button>`,
      ).join('')}</div>
      ${type === 'multiple' ? '<div class="dq-actions"><button type="button" class="dq-submit" data-qt-submit disabled>提交答案</button></div>' : ''}
      <div class="dq-feedback" hidden></div>
    </div>`;
  }

  function lockOptions(board) {
    board.querySelectorAll('.dq-opt').forEach((b) => { b.disabled = true; });
    const act = board.querySelector('.dq-actions');
    if (act) act.hidden = true;
    const endBtn = board.querySelector('[data-qt-end]');
    if (endBtn) endBtn.disabled = true;
  }

  function showFatalError(board, message) {
    const fb = board.querySelector('.dq-feedback');
    if (fb) {
      fb.hidden = false;
      fb.className = 'dq-feedback dq-wrong';
      fb.textContent = message;
    }
    board.querySelectorAll('.dq-opt').forEach((b) => { b.disabled = true; });
    const endBtn = board.querySelector('[data-qt-end]');
    if (endBtn) endBtn.hidden = true;
    const quiz = board.querySelector('.dq-quiz');
    if (quiz) {
      let actions = quiz.querySelector('.dq-actions');
      if (!actions) {
        actions = document.createElement('div');
        actions.className = 'dq-actions';
        quiz.append(actions);
      }
      actions.hidden = false;
      actions.innerHTML = '<button type="button" class="dq-submit" data-qt-restart>重新开始一轮</button>';
    }
  }

  // 提交当前题：等待服务端判题后再展示对错与正确答案并自动跳题
  async function submitSelected(letters) {
    const st = state;
    const board = boardRef;
    if (!st || !st.cur || st.locked || st.submitting || st.finished || st.ended) return;
    if (!letters || !board) return;
    const cur = st.cur;
    const isMulti = cur.type === 'multiple';
    const seq = runSeq;
    st.picked = new Set(letters.split(''));
    st.locked = true;
    st.submitting = true;
    lockOptions(board);
    const fb0 = board.querySelector('.dq-feedback');
    if (fb0) {
      fb0.hidden = false;
      fb0.className = 'dq-feedback';
      fb0.textContent = '判题中…';
    }
    let data = null;
    let errText = '';
    let needLogin = false;
    try {
      const res = await fetch(API_ANSWER, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ round_id: st.roundId, qid: cur.qid, selected: letters }),
        signal: AbortSignal.timeout(8000),
      });
      let payload = null;
      try { payload = await res.json(); } catch (e) {}
      if (res.ok && payload && payload.ok) data = payload;
      else {
        errText = (payload && payload.error) || '提交失败，请稍后重试';
        needLogin = res.status === 401 || Boolean(payload && payload.login_required);
      }
    } catch (e) {
      errText = '网络异常，请重试';
    }
    if (runSeq !== seq || boardRef !== board || state !== st || !board.isConnected) return;
    st.submitting = false;
    if (st.ended || st.finished) return;
    // 会话中途失效：重置当前身份为游客，停止本轮并提示重新登录（避免同账号重登后卡死门禁）
    if (needLogin) {
      currentActor = 'g';
      resetRound();
      renderLoginGate(board);
      loadLb({ reset: true });
      return;
    }

    if (!data) {
      // 本轮已失效/已结束/题目已变化：不可继续作答，引导重新开始
      if (/重新开始|已结束|已过期|已变化|已失效/.test(errText)) {
        st.ended = true;
        st.locked = true;
        renderQuestion();
        showFatalError(board, errText);
        return;
      }
      // 可重试错误：恢复本题可作答状态
      st.locked = false;
      st.picked = new Set();
      renderQuestion();
      const fb = board.querySelector('.dq-feedback');
      if (fb) {
        fb.hidden = false;
        fb.className = 'dq-feedback dq-wrong';
        fb.textContent = errText + '，请重试～';
      }
      return;
    }

    // 服务端判题结果：以服务端返回的分数、正确答案与进度为准
    st.right = Number(data.right) || 0;
    st.wrong = Number(data.wrong) || 0;
    if (!st.firstAnsweredAt) st.firstAnsweredAt = Date.now();
    const correctLetters = String(data.correct_answer || '').split('').filter((c) => LETTERS.includes(c));
    const right = Boolean(data.correct);
    if (!right) {
      st.wrongs.push({
        no: st.idx + 1,
        question: cur.question,
        picked: pickedText(cur, letters),
        correct: data.correct_text || correctLetters.join(''),
      });
    }
    board.querySelectorAll('.dq-opt').forEach((b) => {
      const k = b.dataset.qtOpt;
      b.disabled = true;
      b.classList.remove('dq-sel');
      if (correctLetters.includes(k)) b.classList.add('dq-answer');
      else if (st.picked.has(k)) b.classList.add('qt-wrong-pick');
      else b.classList.add('dq-muted');
    });
    const act = board.querySelector('.dq-actions');
    if (act) act.hidden = true;
    const optTip = board.querySelector('.dq-opt-tip');
    if (optTip) optTip.hidden = true;
    const score = board.querySelector('.qt-score');
    if (score) score.innerHTML = scoreHtml();
    const certEl = board.querySelector('[data-qt-cert]');
    if (certEl) certEl.outerHTML = curCertHtml();
    const fb = board.querySelector('.dq-feedback');
    if (fb) {
      fb.hidden = false;
      fb.className = 'dq-feedback ' + (right ? 'dq-right' : 'dq-wrong');
      const answerText = data.correct_text || correctLetters.map((k) => k + '. ' + cur.options[k]).join(' / ');
      fb.textContent = (right ? '答对了！' : '答错了，正确答案：' + answerText + '。')
        + (data.finished ? ' 正在结算…' : ' 即将进入下一题…');
    }
    const done = Boolean(data.finished);
    const wait = isMulti ? AUTO_NEXT_MULTI_MS : AUTO_NEXT_MS;
    if (done) {
      st.finished = true;
      st.finalDurationMs = Number(data.duration_ms) || 0;
      st.total = Number(data.total) || st.total;
      st.reportText = data.logged_in === true
        ? '成绩已记录到排行榜（取个人最佳成绩，仅登录水友参与排名）'
        : '未登录水友账号，本次成绩未计入排行榜';
      const endBtn = board.querySelector('[data-qt-end]');
      if (endBtn) endBtn.hidden = true;
    } else {
      st.nextQuestion = data.next || null;
    }
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = 0;
      if (runSeq !== seq || boardRef !== board || state !== st || !board.isConnected) return;
      if (done || !st.nextQuestion) {
        if (!done) {
          st.finished = true;
          st.finalDurationMs = 0;
        }
        renderSummary(false);
        scrollToBoard();
        return;
      }
      advance();
    }, wait);
  }

  function scrollToBoard() {
    const board = boardRef;
    if (!board) return;
    const top = board.getBoundingClientRect().top + window.scrollY - 86;
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: Math.max(0, top), behavior: reduce ? 'auto' : 'smooth' });
  }

  function advance() {
    const st = state;
    if (!st || st.ended || !st.nextQuestion) return;
    st.idx = Number.isInteger(st.nextQuestion.index) ? st.nextQuestion.index : st.idx + 1;
    st.cur = st.nextQuestion;
    st.nextQuestion = null;
    st.picked = new Set();
    st.locked = false;
    renderQuestion();
    scrollToBoard();
  }

  // 主动结束本轮：取消自动跳题，通知服务端停表（不计入排行榜），按已作答情况结算
  async function endRound() {
    const st = state;
    const board = boardRef;
    if (!st || st.ended || st.finished || st.submitting || !st.roundId) return;
    clearTimeout(timer);
    timer = 0;
    st.ended = true;
    st.locked = true;
    const seq = runSeq;
    const localElapsed = st.firstAnsweredAt ? Math.max(0, Date.now() - st.firstAnsweredAt) : 0;
    let elapsed = localElapsed;
    let needLogin = false;
    try {
      const res = await fetch(API_END, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ round_id: st.roundId }),
        signal: AbortSignal.timeout(6000),
      });
      if (res.status === 401) needLogin = true;
      const data = res.ok ? await res.json() : null;
      if (data && data.ok && typeof data.elapsed_ms === 'number') {
        elapsed = Math.max(0, data.elapsed_ms);
        if (data.finished) {
          // 极端情况下最后一题已在服务端完成：按正常答完展示（不再算提前结束）
          st.ended = false;
          st.finished = true;
          st.finalDurationMs = Math.max(0, Number(data.elapsed_ms) || 0);
          st.reportText = '成绩已记录到排行榜（取个人最佳成绩，仅登录水友参与排名）';
        }
      }
    } catch (e) {}
    if (runSeq !== seq || state !== st || boardRef !== board || !board || !board.isConnected) return;
    if (needLogin) {
      currentActor = 'g';
      resetRound();
      renderLoginGate(board);
      loadLb({ reset: true });
      return;
    }
    if (st.finished && !st.ended) {
      renderSummary(false);
      scrollToBoard();
      return;
    }
    st.endedElapsedMs = elapsed;
    st.cur = null;
    renderSummary(true);
    scrollToBoard();
  }

  function renderSummary(ended) {
    const board = boardRef;
    const st = state;
    if (!board || !st) return;
    const total = st.total;
    const answered = st.right + st.wrong;
    const rate = answered ? Math.round((st.right / answered) * 100) : 0;
    const elapsed = ended ? Math.max(0, Number(st.endedElapsedMs) || 0) : Math.max(0, Number(st.finalDurationMs) || 0);
    const review = st.wrongs.length
      ? `<div class="qt-review"><h3>错题回顾（${st.wrongs.length} 题）</h3><ol>${st.wrongs.map((w) =>
          `<li><p>${w.no}. ${esc(w.question)}</p><p class="qt-you">你选：${esc(w.picked)}</p><p class="qt-right">正确答案：${esc(w.correct)}</p></li>`,
        ).join('')}</ol></div>`
      : answered
        ? '<div class="qt-perfect">已作答题目全部答对，太强了！🎉</div>'
        : '';
    const progressText = ended ? `已作答 ${answered} / ${total} 题（提前结束）` : `已完成 ${total} 题`;
    const subText = ended
      ? (answered
          ? `正确率 ${rate}%（按已作答 ${answered} 题计算）` + (answered < total ? ` · 未作答 ${total - answered} 题` : '')
          : `本轮尚未作答 · 未作答 ${total} 题`)
      : `正确率 ${rate}%（共 ${total} 题）`;
    const cert = certText(st.right, answered, '你的ihu资格证为');
    const reportText = ended
      ? '提前结束本轮不计入排行榜，答完全部题目才会上榜～'
      : (st.reportText || '');
    if (!ended) loadLb();
    board.innerHTML = `<div class="dq-quiz qt-quiz qt-summary">
      <div class="dq-quiz-head">
        <span class="dq-tag">ihu考试</span>
        <span class="dq-progress">${progressText}</span>
        <span class="dq-meta">题目与选项已打乱</span>
        <span class="qt-cert qt-cert-${cert.tier}">${esc(cert.text)}</span>
      </div>
      <div class="qt-summary-title">答对 <b>${st.right}</b> 题 · 答错 <b>${st.wrong}</b> 题</div>
      <div class="qt-summary-sub">${subText} · 用时 ${esc(fmtTime(elapsed))}</div>
      ${review}
      <div class="qt-report">${esc(reportText)}</div>
      <div class="dq-actions"><button type="button" class="dq-submit" data-qt-restart>再来一轮（重新打乱题目和选项）</button></div>
    </div>`;
  }

  function startRound() {
    const board = boardRef;
    if (!board) return;
    const seq = ++runSeq;
    clearTimeout(timer);
    timer = 0;
    state = null;
    board.innerHTML = '<div class="dq-empty">题目加载中…</div>';
    return (async () => {
      let data = null;
      let errText = '题目加载失败，请稍后重试～';
      let needLogin = false;
      try {
        const res = await fetch(API_START, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: '{}',
          signal: AbortSignal.timeout(8000),
        });
        let payload = null;
        try { payload = await res.json(); } catch (e) {}
        if (res.ok && payload && payload.ok && payload.question) data = payload;
        else {
          if (payload && payload.error) errText = payload.error;
          needLogin = res.status === 401 || Boolean(payload && payload.login_required);
        }
      } catch (e) {}
      if (runSeq !== seq || boardRef !== board || !board.isConnected) return;
      if (!data) {
        if (needLogin) {
          currentActor = 'g';
          renderLoginGate(board);
          loadLb({ reset: true });
          return;
        }
        board.innerHTML = `<div class="dq-empty">${esc(errText)} <button type="button" class="qt-end" data-qt-restart>重新加载</button></div>`;
        return;
      }
      state = {
        roundId: data.round_id,
        total: Number(data.total) || 0,
        idx: 0,
        right: 0,
        wrong: 0,
        wrongs: [],
        cur: data.question,
        nextQuestion: null,
        picked: new Set(),
        locked: false,
        submitting: false,
        finished: false,
        ended: false,
        firstAnsweredAt: 0,
        endedElapsedMs: 0,
        finalDurationMs: 0,
        reportText: '',
        loggedIn: data.logged_in === true,
      };
      renderQuestion();
      scrollToBoard();
    })();
  }

  // 点击排行榜昵称弹出完整名字（窄屏榜单里长昵称会被省略号截断）
  function openNameDialog(rawName) {
    const name = String(rawName || '').trim() || '匿名水友';
    document.querySelectorAll('dialog#qtNameDialog').forEach((el) => el.remove());
    const dialog = document.createElement('dialog');
    dialog.id = 'qtNameDialog';
    dialog.className = 'qt-name-dialog';
    dialog.setAttribute('aria-label', '完整昵称');
    const title = document.createElement('p');
    title.className = 'qt-name-dialog-title';
    title.textContent = '完整昵称';
    const value = document.createElement('p');
    value.className = 'qt-name-dialog-name';
    value.textContent = name;
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'qt-name-dialog-close';
    close.textContent = '关闭';
    const dismiss = () => { if (dialog.open) dialog.close(); else dialog.remove(); };
    close.addEventListener('click', dismiss);
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dismiss(); });
    dialog.addEventListener('close', () => dialog.remove());
    dialog.append(title, value, close);
    document.body.appendChild(dialog);
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  }

  // ===== 排行榜（答题框下方）：按个人最佳答对题数降序、用时升序 =====
  function lbRowsHtml(data) {
    const items = Array.isArray(data.items) ? data.items : [];
    const guest = data.logged_in === false;
    if (!items.length) {
      return guest
        ? '<div class="dq-empty">登录水友账号后才能上榜，快来答题挑战吧～</div>'
        : '<div class="dq-empty">还没有人上榜，快来答题挑战吧～</div>';
    }
    const rows = items.map((it, i) => {
      const rank = Number(it.rank) || i + 1;
      const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : '';
      const meClass = it.is_me ? ' dq-me' : '';
      const baseName = it.name || '匿名水友';
      const name = it.is_me ? '我（' + baseName + '）' : baseName;
      return `<li class="dq-row${rank <= 3 ? ' dq-top' : ''}${meClass}">
        <span class="dq-rank">${medal || rank}</span>
        <span class="dq-name qt-lb-name" role="button" tabindex="0" title="点击查看完整昵称">${esc(name)}</span>
        <span class="qt-lb-ans">答对 <b>${Number(it.correct) || 0}</b> 题</span>
        <span class="qt-lb-time">用时 <b>${esc(fmtTime(it.duration_ms))}</b></span>
      </li>`;
    }).join('');
    let meLine = '';
    if (data.logged_in === true && data.me) {
      const me = data.me;
      meLine = `<div class="qt-lb-me">我的最佳：第 <b>${Number(me.rank) || '-'}</b> 名 · 答对 <b>${Number(me.correct) || 0}</b> 题 · 用时 <b>${esc(fmtTime(me.duration_ms))}</b></div>`;
    }
    return '<ol class="dq-list qt-lb-list">' + rows + '</ol>' + meLine;
  }

  function resetLbDom() {
    lbSeq++;
    const curBody = document.querySelector('#quizTestLbBoard .qt-lb-body');
    if (curBody) curBody.innerHTML = '<div class="dq-empty">排行榜加载中…</div>';
  }

  async function loadLb(opts = {}) {
    const board = document.getElementById('quizTestLbBoard');
    if (!board) return;
    const body = board.querySelector('.qt-lb-body');
    if (!body) return;
    const seq = ++lbSeq;
    if (opts && opts.reset) {
      body.innerHTML = '<div class="dq-empty">排行榜加载中…</div>';
    }
    try {
      const res = await fetch(API_LB, {
        cache: 'no-store',
        credentials: 'same-origin',
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) throw new Error('http ' + res.status);
      const data = await res.json();
      if (seq !== lbSeq) return;
      const curBody = document.querySelector('#quizTestLbBoard .qt-lb-body');
      if (curBody) curBody.innerHTML = lbRowsHtml(data);
    } catch (e) {
      if (seq !== lbSeq) return;
      const curBody = document.querySelector('#quizTestLbBoard .qt-lb-body');
      if (curBody && !curBody.querySelector('.dq-list, .qt-lb-me')) {
        curBody.innerHTML = '<div class="dq-empty">排行榜暂时加载失败，稍后自动重试～</div>';
      }
    }
  }

  function mount() {
    const board = document.getElementById('quizTestBoard');
    if (!board) return;
    boardRef = board;
    resetRound();
    // 排行榜昵称点击/键盘回车弹出完整名字（榜单容器不在 board 内，单独委托）
    const lbBoard = document.getElementById('quizTestLbBoard');
    if (lbBoard && lbBoard.dataset.qtNameBound !== '1') {
      lbBoard.dataset.qtNameBound = '1';
      const openFrom = (target) => {
        const el = target && target.closest ? target.closest('.qt-lb-name') : null;
        if (!el || !lbBoard.contains(el)) return false;
        openNameDialog(el.textContent || '');
        return true;
      };
      lbBoard.addEventListener('click', (e) => {
        if (openFrom(e.target)) e.preventDefault();
      });
      lbBoard.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        if (openFrom(e.target)) e.preventDefault();
      });
    }
    board.addEventListener('click', (e) => {
      if (boardRef !== board) return;
      if (e.target.closest('[data-qt-login]')) {
        openLogin();
        return;
      }
      if (e.target.closest('[data-qt-restart]')) {
        startRound();
        return;
      }
      if (e.target.closest('[data-qt-end]')) {
        endRound();
        return;
      }
      const st = state;
      if (!st || !st.cur || st.ended || st.finished || st.locked || st.submitting) return;
      if (e.target.closest('[data-qt-submit]')) {
        if (st.cur.type === 'multiple' && st.picked.size) submitSelected([...st.picked].sort().join(''));
        return;
      }
      const b = e.target.closest('[data-qt-opt]');
      if (!b || b.disabled) return;
      const letter = b.dataset.qtOpt;
      if (!letter || !st.cur.options || !st.cur.options[letter]) return;
      if (st.cur.type === 'multiple') {
        if (st.picked.has(letter)) st.picked.delete(letter);
        else st.picked.add(letter);
        b.classList.toggle('dq-sel', st.picked.has(letter));
        const sub = board.querySelector('[data-qt-submit]');
        if (sub) sub.disabled = st.picked.size === 0;
      } else {
        submitSelected(letter);
      }
    });
    // 初始按当前登录态决定：未登录只显示登录提示，不调用 start；登录后才开考
    currentActor = null;
    board.innerHTML = '<div class="dq-empty">正在确认登录状态…</div>';
    (async () => {
      const s = await fetchMemberState();
      if (boardRef !== board || !board.isConnected) return;
      if (currentActor !== null) return; // 确认期间已由 nn-member-change 处理过身份变化
      if (!s) {
        board.innerHTML = '<div class="dq-empty">登录状态确认失败，请稍后重试 <button type="button" class="qt-end" data-qt-restart>重新加载</button></div>';
        return;
      }
      currentActor = actorKeyOf(s);
      if (s.loggedIn) startRound();
      else renderLoginGate(board);
    })();
    loadLb({ reset: true });
    if (!memberBound) {
      memberBound = true;
      // 登录、退出或切换账号：同步清理旧账号榜单与本轮状态，避免旧「我 / 我的最佳」残留
      window.addEventListener('nn-member-change', async (ev) => {
        const b = document.getElementById('quizTestBoard');
        if (!b || b !== boardRef) return;
        resetLbDom();
        const detailState = stateFromEventDetail(ev && ev.detail);
        const s = detailState || await fetchMemberState();
        if (b !== boardRef || !b.isConnected) return;
        if (!s) {
          currentActor = null;
          resetRound();
          b.innerHTML = '<div class="dq-empty">登录状态确认失败，请稍后重试 <button type="button" class="qt-end" data-qt-restart>重新加载</button></div>';
          loadLb({ reset: true });
          return;
        }
        const key = actorKeyOf(s);
        const changed = key !== currentActor;
        currentActor = key;
        if (!changed) {
          loadLb({ reset: true });
          return;
        }
        if (!s.loggedIn) {
          resetRound();
          renderLoginGate(b);
        } else {
          startRound();
        }
        loadLb({ reset: true });
      });
    }
    if (!lbTimer) {
      lbTimer = setInterval(() => {
        if (document.hidden) return;
        if (!document.getElementById('quizTestBoard')) return;
        loadLb();
      }, LB_REFRESH_MS);
    }
  }

  window.QuizTest = { mount };
})();
