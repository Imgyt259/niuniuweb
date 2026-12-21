// 了了小课堂仅处理攻略和授权，登录、注册及账号管理由主站 NNMemberUI 处理。
window.LiaoliaoGuides = function({ esc, toast }) {
  const panel = document.getElementById('guides');
  const dialog = document.getElementById('guide-dialog');
  const members = window.NNMemberUI;
  const base = '/api/liaoliao/guides';
  const home = '#/guides';
  let state, query = '', category = '', shelf = '', revision = 0;
  let dirty = false, busy = false, writeAfterLogin = false;

  const paths = {
    search: '<circle cx="10" cy="10" r="7"/><path d="m16 16 5 5"/>',
    arrow: '<path d="M3 12h17m-6-6 6 6-6 6"/>',
    '直播排查': '<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1m-7 8v4m-4 0h8"/>',
    '电脑基础': '<rect x="2" y="4" width="20" height="14" rx="2"/><path d="M12 18v3m-5 0h10M6 8h5m-5 3h2"/>',
    '分享与沟通': '<path d="M3 5h18v13H9l-5 4v-4H3zM7 10h10M7 14h6"/>',
    book: '<path d="M12 6Q6 3 2 5v14q5-3 10 1 5-4 10-1V5q-4-2-10 1v14"/>',
  };
  const icon = key => `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24">${Object.hasOwn(paths,key) ? paths[key] : paths.book}</svg>`;
  async function request(path, body) {
    const response = await fetch(path, { cache:'no-store', signal:AbortSignal.timeout(15000),
      ...(body && { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body) }) });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result) throw Error(result?.error || '暂时连不上攻略服务，请稍后重试');
    return result;
  }
  async function refresh() {
    const ticket = ++revision;
    try {
      const result = await request(base);
      if (ticket !== revision) return;
      if (state && (state.actor !== result.actor || state.reviewing !== result.reviewing)) {
        reset();
        if (dialog.open && !busy && !dirty) dialog.close();
        if (dialog.open && dirty) find('[role=alert]').textContent = '账号或编辑权限已变化，未保存的内容已保留在本页，请先复制备份。';
      }
      state = result;
      if (!panel.hidden) render();
      return result;
    } catch {
      if (ticket !== revision) return;
      state = null;
      panel.innerHTML = '<p class="loading">暂时无法加载攻略。<button class="btn">重新加载</button></p>';
      panel.querySelector('button').onclick = refresh;
    }
  }
  function reset() { query = category = shelf = ''; }
  function navigate(active) {
    writeAfterLogin = false;
    if (dialog.open && !dirty && !busy) dialog.close();
    if (active) {
      panel.innerHTML = '<p class="loading" role="status">正在翻开攻略…</p>';
      refresh();
    } else {
      panel.replaceChildren();
      revision++;
      state = null;
    }
  }
  function render() {
    const id = new URLSearchParams(location.hash.split('?')[1]).get('id');
    const row = state.articles.find(item => item.id === id);
    if (id) {
      panel.innerHTML = `<div class="g-detail">
        <div class="g-row g-between"><a class="g-link" href="${home}">← 了了小课堂</a>
        <div class="g-row">${row?.published ? '<button class="g-button" data-copy>复制链接</button>' : ''}
        ${row?.canEdit ? '<button class="g-button primary" data-edit>编辑攻略</button>' : ''}</div></div>
        ${row?.published ? article(row.published) : '<p class="loading">这篇攻略暂未公开或已移除。</p>'}</div>`;
      const copy = panel.querySelector('[data-copy]');
      if (copy) copy.onclick = async () => {
        try { await navigator.clipboard.writeText(location.href); toast('已复制攻略链接'); }
        catch { toast('请复制浏览器地址栏里的链接'); }
      };
      const edit = panel.querySelector('[data-edit]');
      if (edit) edit.onclick = () => editor(row);
      return;
    }
    if (!state.actor || (shelf === 'review' && !state.reviewing)) shelf = '';
    const categories = [...new Set(state.articles.flatMap(r => r.published ? [r.published.category] : []))].sort();
    if (!categories.includes(category)) category = '';
    const mine = state.articles.filter(r => r.mine || r.ownDraft).length;
    const pending = state.articles.filter(r => r.draft?.pending).length;
    panel.innerHTML = `<div class="g-cover">
        <div class="g-row g-between"><h2>了了小课堂</h2><div class="g-row">
          ${state.owner ? '<button class="g-button" data-team>管理成员</button>' : ''}
          ${state.readOnly ? '<small>本地只读预览</small>' : '<button class="g-button primary" data-write>＋ 写攻略</button>'}
        </div></div>
        <p>遇到了什么问题？搜一搜，跟着步骤慢慢来。</p>
        <label class="g-search">${icon('search')}<input type="search" aria-label="搜索攻略" placeholder="试试搜「麦克风」「截图」或「回声」" value="${esc(query)}" maxlength="100"></label>
        ${state.owner ? '<button class="g-link g-local" data-admin-out>退出总站长账号</button>' : ''}
        <img loading="lazy" decoding="async" src="/stars/liaoliao/assets/postbird.png" alt="" width="410" height="350">
      </div>
      <div class="g-row g-tabs" aria-label="攻略分类">
        ${['', ...categories].map(cat => `<button data-cat="${esc(cat)}" aria-pressed="${!shelf && category === cat}">${esc(cat || '全部攻略')}</button>`).join('')}
        ${state.actor ? `<button data-shelf="mine" aria-pressed="${shelf === 'mine'}">我的投稿 · ${mine}</button>` : ''}
        ${state.reviewing ? `<button data-shelf="review" aria-pressed="${shelf === 'review'}">待审核 · ${pending}</button>` : ''}
        <span role="status"></span>
      </div><div class="g-grid"></div>`;
    const search = panel.querySelector('input');
    search.oninput = () => { query = search.value; results(); };
    for (const btn of panel.querySelectorAll('.g-tabs button')) btn.onclick = () => {
      shelf = btn.dataset.shelf || '';
      category = btn.dataset.cat || '';
      if (shelf) { query = ''; refresh(); }
      else render();
    };
    const write = panel.querySelector('[data-write]');
    if (write) write.onclick = startWriting;
    if (state.owner) panel.querySelector('[data-team]').onclick = team;
    const signOut = panel.querySelector('[data-admin-out]');
    if (signOut) signOut.onclick = () => switchSession('/api/admin/logout');
    results();
  }
  function results() {
    const words = query.trim().toLowerCase().split(/\s+/);
    const content = row => shelf === 'review' ? row.draft?.pending && row.draft :
      shelf === 'mine' ? (row.ownDraft ? row.draft : row.mine && row.published) : row.published;
    const rows = state.articles.filter(row => {
      const a = content(row);
      if (!a || (category && a.category !== category)) return false;
      const haystack = [a.title,a.category,a.summary,...a.steps].join(' ').toLowerCase();
      return words.every(w => haystack.includes(w));
    }).sort((a,b) => (content(b).updated || 0) - (content(a).updated || 0) || a.id.localeCompare(b.id));
    panel.querySelector('[role=status]').textContent = `共 ${rows.length} 篇`;
    const grid = panel.querySelector('.g-grid');
    grid.innerHTML = rows.map(row => {
      const a = content(row);
      const link = shelf ? 'button' : 'a';
      const status = shelf === 'review' ? (row.published ? '更新审核' : '新投稿') :
        !shelf ? '' : a.pending ? '待审核' : a.feedback ? '已退回' : a === row.published ? '已发布' : '草稿';
      const label = shelf === 'review' ? '审核' : a.pending ? '查看投稿' : row.canEdit ? (row.ownDraft ? '继续编辑' : '编辑') :
        state.reviewing && row.published ? '管理' : '';
      return `<div class="g-card">
        <${link} class="g-open" ${shelf ? 'data-edit' : `href="${home}?id=${encodeURIComponent(row.id)}"`}>
          <span class="g-row g-between"><span class="g-category">${icon(a.category)}${esc(a.category || '未分类')}</span>
          <small>${status}</small></span>
          <strong>${esc(a.title)}</strong><span class="g-summary">${a.feedback ? '退回原因：' + esc(a.feedback) : esc(a.summary)}</span>
          <span class="g-row">${shelf ? label || '查看' : a.steps.filter(Boolean).length + ' 步'}${icon('arrow')}</span>
        </${link}>${!shelf && label ? `<button class="g-link" data-edit>${label}</button>` : ''}</div>`;
    }).join('') || `<div class="g-empty">${query || category ? '没找到匹配的攻略，试试更短的关键词。<button class="g-link">清空筛选</button>' : shelf === 'review' ? '暂时没有需要审核的投稿。' : shelf === 'mine' ? '还没有投稿，点击「写攻略」开始吧。' : '暂时没有公开的攻略。'}</div>`;
    const clear = grid.querySelector('.g-empty button');
    if (clear) clear.onclick = () => { category = query = ''; render(); };
    grid.querySelectorAll('.g-card').forEach((card,i) => {
      const row = rows[i];
      for (const btn of card.querySelectorAll('[data-edit]')) btn.onclick = () => {
        if (row.canEdit) editor(row);
        else inspect(row);
      };
    });
  }
  function article(a) {
    return `<article class="g-paper"><div class="g-category">${icon(a.category)}${esc(a.category)}</div>
      <h2>${esc(a.title)}</h2><p>${esc(a.summary)}</p>
      <ol>${a.steps.map(step => `<li>${esc(step)}</li>`).join('')}</ol>
      ${a.updated ? `<small>更新于 ${new Date(a.updated).toLocaleDateString('zh-CN')}</small>` : ''}</article>`;
  }

  const find = selector => dialog.querySelector(selector);
  function show(title, html, wide = false) {
    dialog.classList.toggle('g-wide', wide);
    dialog.innerHTML = `<div class="g-row g-between"><h2 id="guide-heading">${esc(title)}</h2>
      <button type="button" aria-label="关闭" class="g-close">×</button></div>
      ${html}<div role="alert"></div>`;
    find('.g-close').onclick = () => { if (canClose()) dialog.close(); };
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    find('input')?.focus();
  }
  function canClose() {
    if (busy || (dirty && !confirm('修改尚未保存，确定放弃吗？'))) return false;
    dirty = false;
    return true;
  }
  dialog.oncancel = e => { if (!canClose()) e.preventDefault(); };
  dialog.onclose = () => { if (!dialog.open) dialog.replaceChildren(); };
  window.addEventListener('beforeunload', e => {
    if (dirty) { e.preventDefault(); e.returnValue = true; }
  });
  async function run(work) {
    if (busy) return;
    busy = true;
    const controls = [...dialog.querySelectorAll('button:enabled,input:enabled,textarea:enabled')];
    controls.forEach(el => el.disabled = true);
    find('[role=alert]').textContent = '';
    try { await work(); }
    catch (error) {
      const alert = find('[role=alert]');
      alert.textContent = error.message || '操作失败，请重试';
      alert.scrollIntoView({block:'nearest'});
    } finally {
      busy = false;
      controls.forEach(el => el.disabled = false);
    }
  }
  async function switchSession(url) {
    try {
      await request(url, {});
      if (members) await members.refresh();
      else await refresh();
    } catch (error) { toast(error.message); }
  }

  async function startWriting() {
    // 再查一次服务端权限，避免使用已过期或已被撤销的身份打开编辑器。
    const current = await refresh();
    if (!current || panel.hidden || dialog.open) return;
    if (current.actor) return editor();
    if (!members) return toast('水友登录组件未加载，请刷新页面重试');
    writeAfterLogin = true;
    members.openModal('login');
  }
  // 取消登录或改从页头打开账号时，不再自动进入编辑器。
  document.addEventListener('click', e => {
    if (e.target.closest('#nnmCloseBtn, #memberNavSlot') || e.target.id === 'nnMemberDialog') writeAfterLogin = false;
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') writeAfterLogin = false; });
  window.addEventListener('nn-member-change', async ({ detail }) => {
    if (panel.hidden) return;
    // 同一会员返回页面时，也要检查总站长是否刚刚授予或撤销权限。
    if (!state?.actor && !detail.logged_in && !detail.is_super_admin && !writeAfterLogin) return;
    const current = await refresh();
    if (current?.username && writeAfterLogin && !dialog.open) {
      writeAfterLogin = false;
      editor();
    }
  });
  function team() {
    const { actor, editors } = state;
    show('攻略管理员', `<p>所有登录用户都可以投稿。管理员负责审核、退回和管理公开攻略。请填写主站用户名，不能用显示昵称。</p>
      <form><label>会员用户名<input name="username" required maxlength="24" placeholder="输入完整用户名"></label>
      <button class="g-button primary">添加管理员</button></form>
      ${state.editors.map(m => `<div class="g-row g-between g-member">${esc(m.username)}<button class="g-link" data-revoke>撤销权限</button></div>`).join('') || '<p>还没有添加管理员。</p>'}`);
    const change = body => run(async () => {
      await request(base, { ...body, actor });
      await refresh();
      if (state?.owner && state.editors) team();
      else dialog.close();
    });
    find('form').onsubmit = e => {
      e.preventDefault();
      const username = e.target.elements.username.value.trim();
      if (confirm(`确认授予「${username}」攻略管理权限？`)) change({action:'grant',username});
    };
    dialog.querySelectorAll('[data-revoke]').forEach((button,i) => button.onclick = () => {
      const m = editors[i];
      if (confirm(`确定撤销「${m.username}」的攻略管理权限？`)) change({action:'revoke',id:m.id});
    });
  }
  function actionsFor(row) {
    const { actor } = state;
    return (action, fields) => run(async () => {
      if (!actor || state?.actor !== actor) throw Error('登录账号已变化，请先复制修改内容，再用原账号登录。');
      await request(base, { action, actor, id:row.id, version:row.version, ...fields });
      dirty = false;
      dialog.close();
      reset();
      if (['draft','submit','recall'].includes(action)) shelf = 'mine';
      if (['approve','reject'].includes(action)) shelf = 'review';
      if (location.hash !== home) location.hash = home;
      else await refresh();
      toast({ draft:'草稿已保存到「我的投稿」', submit:'已提交，管理员审核通过后公开', recall:'已撤回，可继续编辑',
        approve:'审核通过，攻略已公开', reject:'已退回给作者修改', withdraw:'已下架，稿件已保留',
        discard:'已丢弃修改，公开版不变', delete:'已删除' }[action]);
    });
  }
  function bindWithdraw(save) {
    const button = find('[data-withdraw]');
    if (button) button.onclick = () => {
      if (confirm('下架后读者将无法查看。保留最近保存的稿件，放弃未保存修改，确定下架？')) save('withdraw');
    };
  }
  function inspect(row) {
    const save = actionsFor(row);
    const review = shelf === 'review';
    const pending = review || (shelf === 'mine' && row.ownDraft);
    show(review ? '审核投稿' : pending ? '等待审核' : '公开版', `
      ${review ? `<p>投稿人 · ${esc(row.draft.submittedBy)}</p>` : ''}
      ${article(pending ? row.draft : row.published)}
      ${pending && row.published ? `<details><summary>对照当前公开版</summary>${article(row.published)}</details>` : ''}
      ${review ? `<form>
        <label>退回原因（退回时必填）<textarea maxlength="300" rows="2" placeholder="告诉作者哪些地方需要修改"></textarea></label>
        <div class="g-row g-between"><button class="g-button" value="reject">退回修改</button>
          <button class="g-button primary" value="approve">通过并发布</button></div>
        </form>` : pending ? '<button class="g-button g-local" data-recall>撤回修改</button>' :
        state.reviewing ? '<button class="g-link g-local" data-withdraw>下架公开版</button>' : ''}
      `, true);
    if (review) find('form').onsubmit = e => {
      e.preventDefault();
      const feedback = find('textarea').value.trim();
      if (e.submitter?.value === 'reject') {
        if (!feedback) {
          find('[role=alert]').textContent = '请填写退回原因，方便作者修改。';
          return find('textarea').focus();
        }
        save('reject', { feedback });
      } else if (e.submitter?.value === 'approve' && confirm('确认审核通过并公开这份投稿？')) save('approve');
    };
    if (find('[data-recall]')) find('[data-recall]').onclick = () => save('recall');
    bindWithdraw(save);
  }
  function editor(row = {}) {
    const save = actionsFor(row);
    const content = row.draft || row.published || { steps:[''] };
    const categories = new Set(state.articles.map(r => (r.draft || r.published).category).filter(Boolean));
    show(row.id ? '编辑攻略' : '写攻略', `<form>
      <small>${row.published ? '修改审核通过前，读者仍会看到上一次发布的内容。' : '草稿仅自己可见。提交后由管理员审核，通过后公开。'}</small>
      ${content.feedback ? `<div class="g-feedback">退回原因：${esc(content.feedback)}</div>` : ''}
      <label>标题<input name="title" maxlength="80" required placeholder="用一句话描述问题" value="${esc(content.title)}"></label>
      <label>分类<input name="category" list="g-choices" maxlength="20" required placeholder="选择或输入新分类" value="${esc(content.category || category)}"></label>
      <datalist id="g-choices">${[...categories].map(c => `<option value="${esc(c)}"></option>`).join('')}</datalist>
      <label>简介<textarea name="summary" rows="2" maxlength="160" required placeholder="这篇攻略能解决什么问题？">${esc(content.summary)}</textarea></label>
      <div data-steps></div><button class="g-button" type="button" data-add>＋ 添加步骤</button>
      <div class="g-row g-tools"><button type="button" class="g-link" data-preview>预览</button>
        <button class="g-button" formnovalidate value="draft">保存草稿</button>
        <button class="g-button primary" value="submit">提交审核</button></div>
      <div class="g-row g-between">${row.published && state.reviewing ? '<button type="button" class="g-link" data-withdraw>下架公开版</button>' : ''}
      ${row.ownDraft && row.published ? '<button type="button" class="g-link" data-discard>丢弃修改</button>' : ''}
      ${row.canDelete ? `<button type="button" class="g-link" data-delete>${row.published ? '删除攻略' : '删除草稿'}</button>` : ''}</div>
    </form><div data-proof hidden></div>`, true);
    const form = find('form'), steps = find('[data-steps]');
    form.oninput = () => { dirty = true; };
    function number() {
      const items = [...steps.children];
      items.forEach((item,i) => {
        item.querySelector('span').textContent = `步骤 ${i+1}`;
        item.querySelector('[data-up]').disabled = !i;
        item.querySelector('[data-remove]').disabled = items.length === 1;
      });
      find('[data-add]').disabled = items.length >= 40;
    }
    function add(value) {
      const item = document.createElement('div');
      item.innerHTML = `<label><span></span><textarea name="step" rows="3" maxlength="2000" required placeholder="写下这一步具体怎么做">${esc(value)}</textarea></label>
        <div class="g-row"><button type="button" data-up>上移</button><button type="button" data-remove>移除</button></div>`;
      item.querySelector('[data-up]').onclick = () => { steps.insertBefore(item,item.previousElementSibling); dirty = true; number(); };
      item.querySelector('[data-remove]').onclick = () => {
        if (item.querySelector('textarea').value && !confirm('移除这一步？')) return;
        item.remove(); dirty = true; number();
      };
      steps.append(item);
    }
    content.steps.forEach(add);
    number();
    find('[data-add]').onclick = () => {
      add(''); dirty = true; number();
      steps.lastChild.querySelector('textarea').focus();
    };
    function values() {
      const data = new FormData(form);
      return { title:data.get('title'), category:data.get('category'), summary:data.get('summary'), steps:data.getAll('step') };
    }
    find('[data-preview]').onclick = () => {
      if (!form.reportValidity()) return;
      const proof = find('[data-proof]');
      form.hidden = true;
      proof.hidden = false;
      proof.innerHTML = `<button class="g-link">← 继续编辑</button>${article(values())}`;
      proof.querySelector('button').onclick = () => { form.hidden = false; proof.hidden = true; };
      dialog.scrollTop = 0;
    };
    form.onsubmit = e => {
      e.preventDefault();
      if (!form.elements.title.reportValidity()) return;
      save(e.submitter?.value || 'draft', values());
    };
    bindWithdraw(save);
    if (find('[data-discard]')) find('[data-discard]').onclick = () => {
      if (confirm('确认丢弃此次修改？公开版将保持不变。')) save('discard');
    };
    if (row.canDelete) find('[data-delete]').onclick = () => {
      if (confirm(`确定永久删除「${content.title}」${row.published ? '的公开版和草稿' : '的草稿'}？此操作无法撤销。`)) save('delete');
    };
  }
  return { navigate };
};
