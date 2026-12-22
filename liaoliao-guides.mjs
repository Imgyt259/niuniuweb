import { randomUUID } from 'node:crypto';

// 只在首次初始化时写入，此后和团队创建的攻略一样可以编辑、下架、删除。
export function starterGuides() {
  return [
    ['mic', '直播排查', '观众听不到我说话怎么办？', '先看麦克风音量条，分清是没有收音，还是声音没送出去。', [
      '在直播软件里找到混音器，对着麦克风说几句话，看麦克风旁边的音量条有没有跳动。',
      '如果不动，检查麦克风上的静音键、插头和软件里的小喇叭图标。打开音频设置，选中正在用的麦克风。',
      '如果音量条会动，先录一段十秒的本地视频并回放。能听见自己的声音，就再请直播间的朋友确认一下。']],
    ['screen', '电脑基础', '怎么截取屏幕的一小块？', '用 Windows 自带的截图快捷键，把问题发给朋友看。', [
      '先把要截的窗口放在最前面，收起聊天通知和私人信息。',
      '同时按下 Windows 徽标键、Shift 和 S。屏幕变暗后，用鼠标拖出需要的区域。',
      '打开要发送的聊天窗口，按 Ctrl + V 粘贴。检查截图范围，确认后再发送。']],
    ['echo', '直播排查', '直播间有回声，哪里开了两遍？', '先关掉直播间的外放，再检查有没有重复的声音来源。', [
      '把自己电脑和手机上打开的直播间都静音，戴上耳机。',
      '说一句短话，看混音器里有几条音量条同时在动。检查是否添加了两次同一个麦克风。',
      '每次只静音一个疑似重复的来源，录一小段并回放。没改善就恢复原设置，再试下一个。']],
    ['downloads', '电脑基础', '刚下载的文件去哪了？', '从浏览器的下载记录找到文件夹，免得重复下载。', [
      '回到下载文件时用的浏览器，在 Windows 上按 Ctrl + J 打开下载记录。',
      '按文件名或下载时间找到那一项。还没下载完成时，先等进度条走完。',
      '点击文件旁的文件夹图标或“在文件夹中显示”，就能看到它保存的位置。']],
    ['clip', '分享与沟通', '怎么把视频链接分享给朋友？', '复制视频地址，让对方直接打开同一个视频。', [
      '打开想分享的视频，确认标题和画面都对。',
      '手机上点“分享”，再选“复制链接”。电脑浏览器里可以点一下地址栏，按 Ctrl + L 后按 Ctrl + C。',
      '回到聊天框，手机长按选择“粘贴”，电脑按 Ctrl + V。确认链接后再发送。']],
    ['help', '分享与沟通', '电脑出问题了，怎么说清楚？', '把刚才做了什么、哪里不对、试过什么一起告诉帮忙的人。', [
      '写下软件名和最后点的按钮，比如“直播软件里点了开始录制”。',
      '记下报错原文，或者截取报错窗口。发出前遮住账号、聊天内容和推流密钥。',
      '补充试过的办法和结果，例如“重新打开软件后仍然报同样的错”。']],
  ].map(([id, category, title, summary, steps]) => ({
    id, version: 1, published: { category, title, summary, steps }, draft: null,
  }));
}

export async function postgresGuides(db) {
  await db.withTx(async tx => {
    await tx.qRun(`CREATE TABLE IF NOT EXISTS liaoliao_guides (
      id TEXT PRIMARY KEY, version INTEGER NOT NULL, author TEXT, published JSONB, draft JSONB
    )`);
    await tx.qRun(`CREATE TABLE IF NOT EXISTS liaoliao_guide_editors (
      member_id BIGINT PRIMARY KEY REFERENCES member_users(id) ON DELETE CASCADE
    )`);
    const first = await tx.qGet(`INSERT INTO meta (key, value) VALUES ('liaoliao_guides_seed', '1')
      ON CONFLICT DO NOTHING RETURNING key`);
    if (first) {
      for (const row of starterGuides()) {
        await tx.qRun('INSERT INTO liaoliao_guides (id, version, published) VALUES (?, 1, ?)', row.id, row.published);
      }
    }
  });
  return {
    list: (actor, reviewing) => actor
      ? db.qAll(`SELECT id, version, author, published, draft FROM liaoliao_guides
          WHERE published IS NOT NULL OR draft->>'writer' = ?
          OR (? AND (draft->>'pending' = 'true' OR draft->>'withdrawn' = 'true' OR draft->>'writer' IS NULL))
          ORDER BY id ASC LIMIT 200`, actor, reviewing)
      : db.qAll('SELECT id, published FROM liaoliao_guides WHERE published IS NOT NULL ORDER BY id ASC LIMIT 200'),
    countDrafts: async (actor) => {
      const r = await db.qGet(
        "SELECT COUNT(*)::int AS c FROM liaoliao_guides WHERE published IS NULL AND draft->>'writer' = ?",
        actor
      );
      return Number(r && r.c) || 0;
    },
    get: id => db.qGet('SELECT id, version, author, published, draft FROM liaoliao_guides WHERE id = ?', id),
    isEditor: id => db.qGet('SELECT member_id FROM liaoliao_guide_editors WHERE member_id = ?', id),
    editors: () => db.qAll(`SELECT u.id, u.username FROM liaoliao_guide_editors e
      JOIN member_users u ON u.id = e.member_id ORDER BY u.id`),
    grant: name => db.qGet(`INSERT INTO liaoliao_guide_editors (member_id)
      SELECT id FROM member_users WHERE username_lower = ? AND disabled = 0
      ON CONFLICT DO NOTHING RETURNING member_id`, name),
    revoke: id => db.qGet('DELETE FROM liaoliao_guide_editors WHERE member_id = ? RETURNING member_id', id),
    create: row => db.qRun('INSERT INTO liaoliao_guides (id, version, author, draft) VALUES (?, 1, ?, ?)',
      row.id, row.author, row.draft),
    change: (id, version, next) => next
      ? db.qGet(`UPDATE liaoliao_guides SET version = version + 1, published = ?, draft = ?
          WHERE id = ? AND version = ? RETURNING id`, next.published, next.draft, id, version)
      : db.qGet('DELETE FROM liaoliao_guides WHERE id = ? AND version = ? RETURNING id', id, version),
  };
}

function text(value, max) {
  return typeof value === 'string' && value.trim().length <= max ? value.trim() : '';
}

function readArticle(body) {
  const title = text(body.title, 80);
  const category = text(body.category, 20);
  const summary = text(body.summary, 160);
  if (!title || !Array.isArray(body.steps) || !body.steps.length || body.steps.length > 40) return;
  if (typeof body.category !== 'string' || body.category.length > 20 ||
      typeof body.summary !== 'string' || body.summary.length > 160 ||
      body.steps.some(step => typeof step !== 'string' || step.length > 2000)) return;
  const steps = body.steps.map(step => text(step, 2000));
  if (body.action === 'submit' && (!category || !summary || !steps.every(Boolean))) return;
  return { title, category, summary, steps, updated: Date.now() };
}

// 老版的无署名草稿及管理员已撤回的下架稿仍归管理员维护。私人草稿只在提交后对审核人开放。
function access(row, actor, reviewing) {
  const mine = Boolean(actor && row.author === actor);
  const ownDraft = Boolean(row.draft && (row.draft.writer ? row.draft.writer === actor : reviewing));
  const withdrawnByMod = Boolean(row.draft && row.draft.withdrawn === true);
  const canEdit = !row.draft?.pending && (row.draft ? (ownDraft || (reviewing && withdrawnByMod)) : mine || reviewing);
  const canDelete = canEdit && (row.published ? reviewing : (ownDraft || (reviewing && withdrawnByMod)));
  return { mine, ownDraft, canEdit, canDelete };
}

function visibleArticle(row, actor, reviewing) {
  const { id, published, version, draft } = row;
  const rights = access(row, actor, reviewing);
  const withdrawnByMod = Boolean(draft && draft.withdrawn === true);
  if (!reviewing && !rights.mine && !rights.ownDraft) return published ? { id, published } : null;
  const result = { id, published, version, ...rights };
  if (rights.ownDraft || (reviewing && (draft?.pending || withdrawnByMod))) {
    const { writer, ...content } = draft;
    result.draft = content;
  }
  return published || result.draft ? result : null;
}

export function createGuideHandler(store, auth) {
  return async (req, res, send) => {
    const fail = (status, error) => send(res, status, { error });
    if (!['POST', 'GET'].includes(req.method)) return fail(405, '请求方式不支持');
    let body;
    if (req.method === 'POST') {
      if (!auth.verifySameOriginPost(req, res, send)) return;
      try {
        body = await auth.readJsonBody(req, 300 * 1024);
      } catch {
        return fail(400, '请检查攻略格式或缩短正文');
      }
      if (!body?.action) return fail(400, '请选择操作');
    }
    const [admin, member] = await Promise.all([auth.getAdminFromReq(req), auth.getMemberFromReq(req)]);
    const owner = admin?.role === 'super_admin';
    const reviewing = owner || Boolean(member && await store.isEditor(member.id));
    const actor = owner ? 'admin:' + admin.id : member ? 'member:' + member.id : '';
    if (req.method === 'GET') {
      const account = { owner, reviewing, actor, username: owner ? admin.username : member?.username || '' };
      const rows = await store.list(actor, reviewing);
      return send(res, 200, {
        ...account,
        editors: owner ? await store.editors() : [],
        articles: rows.map(row => visibleArticle(row, actor, reviewing)).filter(Boolean),
      });
    }
    if (!owner && !member) return fail(401, '请先登录主站水友账号，再操作小课堂');
    // 以会话判定权限。编辑期间其他标签页可能已切换到另一位有权限的成员。
    if (body.actor !== actor) return fail(409, '登录账号已切换，请先复制修改内容，再用原账号登录。');
    const { action, id, version } = body;
    if (action === 'grant' || action === 'revoke') {
      if (!owner) return fail(403, '只有总站长能设置攻略管理员');
      if (action === 'grant') {
        const name = text(body.username, 24).normalize('NFKC').toLowerCase();
        if (!name || !await store.grant(name)) return fail(409, '未找到可用会员，或该账号已经是攻略管理员');
      } else if (!Number.isSafeInteger(id) || !await store.revoke(id)) {
        return fail(409, '管理员名单已变化，请刷新页面');
      }
    } else {
      if (action === 'publish') return fail(403, '请先提交审核，审核通过后才会公开');
      const writing = action === 'submit' || action === 'draft';
      if (!writing && !['approve', 'reject', 'withdraw', 'delete', 'recall', 'discard'].includes(action)) return fail(400, '未知操作');
      if (['approve', 'reject', 'withdraw'].includes(action) && !reviewing) return fail(403, '需要攻略管理员权限');
      const conflict = () => fail(409, '攻略状态已变化，请先复制你的修改，再刷新页面核对。');
      let row;
      if (id != null || !writing) {
        if (!text(id, 64) || !Number.isSafeInteger(version)) return fail(400, '缺少攻略编号或版本');
        row = await store.get(id);
        if (!row || row.version !== version) return conflict();
      }
      const rights = row && access(row, actor, reviewing);
      let next = row && { published: row.published, draft: row.draft };
      if (writing) {
        if (row && !rights.canEdit) return fail(403, '无法编辑他人的草稿或正在审核的内容');
        const content = readArticle(body);
        if (!content) return fail(400, action === 'draft' ? '请填写草稿标题，并检查各字段长度' : '请填写标题、分类、简介和 1–40 个非空步骤，每步最多 2000 字');
        if (typeof auth.checkSubmissionSafety === 'function') {
          const safety = auth.checkSubmissionSafety([content.title, content.category, content.summary, ...content.steps]);
          if (safety && !safety.ok) return fail(400, safety.error || '攻略内容包含不合规信息，请修改后再试');
        }
        const draft = { ...content, writer: actor, pending: action === 'submit' };
        if (draft.pending) draft.submittedBy = owner ? '总站长' : member.username;
        else if (row?.draft?.feedback) draft.feedback = row.draft.feedback;
        if (!row) {
          if (!reviewing && typeof store.countDrafts === 'function') {
            const draftCount = await store.countDrafts(actor);
            if (draftCount >= 30) return fail(429, '未发布草稿数量已达上限（30 篇），请先清理或送审已有草稿');
          }
          const articleId = randomUUID();
          await store.create({ id: articleId, author: actor, version: 1, published: null, draft });
          return send(res, 201, { id: articleId });
        }
        next.draft = draft;
      } else if (action === 'withdraw') {
        if (!row.published) return conflict();
        if (row.draft) return fail(409, '该攻略存在未处理的修订草稿，请先审核或清理草稿后再撤回');
        next.draft = { ...row.published, writer: row.author || actor, pending: false, withdrawn: true, withdrawnBy: actor };
        next.published = null;
      } else if (action === 'discard') {
        if (!row.published || !rights.ownDraft || !rights.canEdit) return fail(403, '只能丢弃自己的未提交修改');
        next.draft = null;
      } else if (action === 'delete') {
        if (!rights.canDelete) return fail(403, '不能删除该攻略');
        next = null;
      } else {
        if (!row.draft?.pending) return conflict();
        if (action === 'approve') {
          // 只能发布审核人查看的那一版，不接受客户端替换正文或公开审核信息。
          const { title, category, summary, steps } = row.draft;
          next = { published: { title, category, summary, steps, updated: Date.now() }, draft: null };
        } else {
          if (action === 'recall' && !rights.ownDraft) return fail(403, '只能撤回自己的投稿');
          const feedback = action === 'reject' ? text(body.feedback, 300) : '';
          if (action === 'reject' && !feedback) return fail(400, '请填写退回原因，最多 300 字');
          next.draft = { ...row.draft, pending: false, feedback };
        }
      }
      if (!await store.change(id, version, next)) return conflict();
    }
    send(res, 200, { ok: true });
  };
}
