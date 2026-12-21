// 周一北京时间零点换期。作品编号与子站已有的公开封面对应，顺序与新增作品无关。
const lineup = [
  ['7697262316651587749', '7627487146228196027', '7670534745852376229'],
  ['7643299590926639013', '7648240004795329265', '7652662106853116325'],
  ['7659286615583686053', '7668636869718941861', '7600335035656834170'],
  ['7661510697704080549', '7660838227137301157', '7661592925113597361'],
  ['7700209900370262693', '7656745314057858235', '7622582437830815333'],
  ['7603320903209254138', '7601380495591743097', '7634413333605716155'],
  ['7708188239055999717', '7684517874803721466', '7720922372857170673'],
  ['7635409167939338363', '7608158524951365041', '7616470395215051441'],
];
const weekMs = 7 * 86400000;
const epoch = Date.parse('2026-12-14T00:00:00+08:00');
export function roundAt(now) {
  const n = Math.floor((now - epoch) / weekMs);
  const start = epoch + n * weekMs;
  return {
    week: new Date(start + 28800000).toISOString().slice(0, 10),
    ends: start + weekMs,
    ids: lineup[((n % lineup.length) + lineup.length) % lineup.length],
  };
}
function check(ok, status, message) {
  if (!ok) throw Object.assign(new Error(message), { ballotStatus: status });
}
export async function weeklyBallot(db, memberId, body) {
  const now = Date.now(),
    current = roundAt(now),
    previous = roundAt(now - weekMs);
  if (body !== undefined) {
    check(memberId && body?.memberId === memberId, 409, '账号已切换，请刷新后再试。');
    check(body.week === current.week, 409, '本期已结束，请刷新后查看新一期。');
    check(body.choice === null || current.ids.includes(body.choice), 400, '请选择本期的作品。');
    if (body.choice === null)
      await db.qRun(
        'DELETE FROM qiaoqiao_ballots WHERE week_start=? AND member_id=?',
        current.week,
        memberId,
      );
    else
      await db.qRun(
        `INSERT INTO qiaoqiao_ballots(week_start,member_id,work_id) VALUES(?,?,?)
      ON CONFLICT (week_start,member_id) DO UPDATE SET work_id=EXCLUDED.work_id`,
        current.week,
        memberId,
        body.choice,
      );
  }
  const rows = await db.qAll(
    `SELECT week_start::text AS week,work_id,COUNT(*)::int AS votes,
    BOOL_OR(member_id=?::bigint) AS mine FROM qiaoqiao_ballots WHERE week_start IN (?,?)
    GROUP BY week_start,work_id`,
    memberId,
    current.week,
    previous.week,
  );
  const counts = (round) =>
    round.ids.map((id) => ({
      id,
      votes: rows.find((r) => r.week === round.week && r.work_id === id)?.votes ?? 0,
    }));
  return {
    version: 1,
    now,
    week: current.week,
    ends: current.ends,
    memberId,
    choice: rows.find((r) => r.week === current.week && r.mine)?.work_id ?? null,
    choices: counts(current),
    previous: counts(previous),
  };
}
