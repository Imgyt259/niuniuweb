import test from 'node:test';
import assert from 'node:assert/strict';
import { createGuideHandler } from '../liaoliao-guides.mjs';

function fixture() {
  const rows = new Map();
  const editors = new Set();
  const handle = createGuideHandler({
    isEditor: id => editors.has(id),
    grant: name => name === 'editor' && editors.add(2),
    revoke: id => editors.delete(id),
    editors: () => [...editors],
    list: () => [...rows.values()],
    create: row => rows.set(row.id, row),
    get: id => rows.get(id),
    change(id, version, next) {
      if (rows.get(id)?.version !== version) return false;
      if (next) rows.set(id, { ...rows.get(id), ...next, version: version + 1 });
      else rows.delete(id);
      return true;
    },
  }, {
    verifySameOriginPost: () => true,
    readJsonBody: req => req.body,
    getAdminFromReq: req => req.user === 'owner' ? { role: 'super_admin', id: 1 } : null,
    getMemberFromReq: req => ['writer', 'editor'].includes(req.user)
      ? { username: req.user, id: req.user === 'writer' ? 1 : 2 } : null,
  });
  return async (user, body, expected = 200) => {
    let response;
    await handle({ method: body ? 'POST' : 'GET', body, user }, {}, (_, status, data) => {
      assert.equal(status, expected, data.error);
      response = data;
    });
    assert.ok(response);
    return response;
  };
}

const article = { actor: 'member:1', title: '麦克风', category: '设备', summary: '检查音量', steps: ['录音'] };
const grant = { actor: 'admin:1', action: 'grant', username: 'editor' };

test('只有总站长能授权，撤权或切换账号后不再允许使用原权限', async () => {
  const call = fixture();
  await call('guest', grant, 401);
  await call('writer', { ...grant, actor: 'member:1' }, 403);
  await call('owner', grant);
  assert.equal((await call('editor')).reviewing, true);
  await call('editor', { ...article, action: 'submit' }, 409);
  await call('owner', { actor: 'admin:1', action: 'revoke', id: 2 });
  await call('editor', { actor: 'member:2', action: 'approve' }, 403);
});

test('私人草稿和退回原因仅作者可见，发布以送审版本为准', async () => {
  const call = fixture();
  await call('owner', grant);
  const { id } = await call('writer', { ...article, action: 'draft' }, 201);
  assert.deepEqual((await call('editor')).articles, []);
  await call('writer', { ...article, action: 'submit', id, version: 1 });
  assert.deepEqual((await call('guest')).articles, []);
  const review = { actor: 'member:2', id, version: 2 };
  await call('editor', { ...review, action: 'reject', feedback: '请补充' });
  assert.equal((await call('writer')).articles[0].draft.feedback, '请补充');
  assert.deepEqual((await call('owner')).articles, []);
  await call('writer', { ...article, action: 'submit', id, version: 3 });
  await call('editor', { ...review, action: 'approve' }, 409);
  await call('editor', { ...review, action: 'approve', version: 4, title: '替换标题' });
  const [row] = (await call('guest')).articles;
  assert.deepEqual(row, { id, published: { title: article.title, category: article.category,
    summary: article.summary, steps: article.steps, updated: row.published.updated } });
  await call('writer', { ...article, id, version: 5, action: 'submit', title: '修订稿' });
  assert.deepEqual((await call('guest')).articles, [row]);
});
