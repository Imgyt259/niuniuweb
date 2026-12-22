import { ingest } from './ingest.mjs';
import { fork, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { readFileSync, mkdirSync, readdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { now, sandbox } from './fixture.mjs';

const baseline = '2066ede';
const overview = 'overview?range=today&compare=1';
const star = 'cosmos/star/bangbang';
const routes = ['health', 'cosmos/home', star, overview, 'room/10188?range=today&compare=1',
  'digest', 'highlights?range=today', 'pk?a=10188&b=116864&range=today', 'consumers?range=7d'];
const peak = [overview, overview, star, star, 'overview?range=7d', 'overview?range=30d'];
async function replay(db,connection, version, check) {
  const tmp = mkdtempSync(resolve('node_modules/.nncm-test-'));
  const socket = createServer().listen(0,'127.0.0.1');
  await once(socket, 'listening');
  const port = socket.address().port;
  socket.close();
  if (version === baseline) {
    for (const file of ['server.mjs','collector.mjs','cosmos.mjs','db.mjs','spending.mjs','rollup.mjs','config.example.json','lottery_catalog.json'])
      writeFileSync(resolve(tmp,file), process.env.TEST_BASELINE ? readFileSync(resolve(process.env.TEST_BASELINE,file)) : execFileSync('git',['show',baseline+':'+file]));
  }
  else {
    for (const file of [...readdirSync('.').filter(f=>f.endsWith('.mjs')), 'config.example.json','lottery_catalog.json'])
      writeFileSync(resolve(tmp,file),readFileSync(file));
  }
  mkdirSync(resolve(tmp,'public/assets'),{recursive:true});
  for (const rel of ['public/index.html','public/assets/app.js']) {
    const old = () => process.env.TEST_BASELINE ? readFileSync(resolve(process.env.TEST_BASELINE,rel))
      : execFileSync('git',['show',baseline+':'+rel]);
    // Exercise the assets left on clients during a rolling upgrade or rollback.
    writeFileSync(resolve(tmp,rel),version === baseline ? readFileSync(rel) : old());
  }
  const child = fork(new URL('./server-child.mjs',import.meta.url), [], {
    env: { ...process.env, HOST:'127.0.0.1', PORT:String(port), DATA_DIR:tmp,
      DATABASE_URL:connection, FIXED_TIME:String(now),
      TEST_ENTRY:pathToFileURL(resolve(tmp, 'server.mjs')).href },
    silent:true
  });
  child.stdout.on('data', b => { if (process.env.VERBOSE) process.stdout.write(b); });
  child.stderr.pipe(process.stderr);
  const message = () => once(child,'message',{signal:AbortSignal.timeout(15000)}).then(([m])=>m);
  const stats = (advance=0) => { child.send({advance}); return message(); };
  const origin = 'http://127.0.0.1:'+port;
  const read = async (path, init, status=200) => {
    const res = await fetch(origin+'/api/'+path, {signal:AbortSignal.timeout(15000),...init,headers:{origin,...init?.headers}});
    if (res.status===503) assert(+res.headers.get('Retry-After')>0);
    if (status===503 && path==='cosmos/home') assert.equal(res.headers.get('Retry-After'),'1');
    const data = await res.json();
    assert.equal(res.status,status,path+' '+res.status+' '+data.error);
    return data;
  };
  try {
    assert((await message()).ready);
    const html = await (await fetch(origin+'/data')).text();
    const asset = html.match(/src="(assets\/app\.js\?v=[a-z0-9]+)"/);
    assert(asset);
    const script = await (await fetch(origin+'/'+asset[1])).text();
    assert.equal(script,readFileSync(resolve(tmp,'public/assets/app.js'),'utf8'));
    const before = await stats();
    let reference;
    for (const phase of ['cold','hot']) {
      const times = [];
      const get = async path => {
        const t = performance.now();
        const data = await read(path);
        times.push(performance.now()-t);
        return data;
      };
      const values = [];
      for (const route of routes) values.push(await get(route));
      const [responses,flushMs] = await Promise.all([Promise.all(peak.map(get)),ingest(db,tmp)]);
      values.push(...responses);
      if (version !== baseline && phase === 'cold') {
        const counts = await stats();
        assert.equal(counts.overview-before.overview,4); // today, previous, 7d, 30d
        assert.equal(counts.stars-before.stars,1);
      }
      const room = values[3].rooms.find(r => r.room_id === '116864');
      assert.deepEqual([room.chats,room.chat_users,room.active_users],[3,1,2]);
      const signature = JSON.stringify([values[3],values[4].stats,values[5].totals,values[6].total,values[8].summary,values.at(-1).totals]);
      reference ??= signature;
      assert.equal(signature,reference);
      const after = await stats();
      assert.equal((await db.qRun("DELETE FROM chats WHERE room_id='test'")).rowCount,100);
      assert.equal((await db.qRun("DELETE FROM gifts WHERE room_id='test'")).rowCount,1);
      console.log(JSON.stringify({version,phase,n:times.length,p95:+times.sort((a,b)=>a-b)[Math.ceil(times.length*.95)-1].toFixed(1),
        flushMs,cacheAge:now-values[3].generated_at,containerMiB:after.memory,
        containerCpuMs:Math.round((after.usec-before.usec)/1000),reads:after.queries-before.queries, overview:after.overview-before.overview, stars:after.stars-before.stars,
        rssMiB:Math.round(after.rss/1048576),cpuMs:Math.round((after.cpu.user+after.cpu.system-before.cpu.user-before.cpu.system)/1000)}));
      Object.assign(before,after);
    }
    if (check) await check(read,stats);
    return reference;
  } finally {
    if (child.exitCode === null) { child.kill(); await once(child,'exit'); }
    rmSync(tmp,{recursive:true,force:true});
  }
}

async function overload(db,read,stats) {
  const first = await read(overview);
  await stats(48000);
  const lock = await db.pool.connect();
  try {
    await lock.query('BEGIN');
    await lock.query('LOCK TABLE chats IN ACCESS EXCLUSIVE MODE');
    const stale = await read(overview);
    assert.equal(stale.generated_at,first.generated_at);
    await read('pk?a=10188&b=10188',{},400);
    await read('digest?date=x',{},400);
    await read('member/ledger',{},401);
    await read('user/77777',{},403);
    assert((await read('health')).ok);
    await Promise.all(Array.from({length:10},(_,n)=>read('highlights?limit='+(n+1),{},503)));
  } finally {
    await lock.query('ROLLBACK');
    lock.release();
  }
  await read('highlights?limit=1');
  await read('room/invalid',{},404);
  for(let n=0;n<180;n++) await read(overview,{headers:{'X-Real-IP':'192.0.2.99'}});
  await read(overview,{headers:{'X-Real-IP':'192.0.2.99'}},429);
  console.log('overload and recovery OK');
}

async function checkDashboard(db,read,stats) {
  const admin = {cookie:'nn_admin_sid='+'a'.repeat(64)};
  const visitor = {headers:{'x-real-ip':'192.0.2.10','user-agent':'test-browser'}};
  const post = (path,body,status=200) => read(path,{method:'POST',headers:{...admin,'Content-Type':'application/json'},body:JSON.stringify(body)},status);
  await db.qRun('INSERT INTO admin_sessions(token,admin_id,expires_at,created_at) SELECT ?,id,?,? FROM admin_users LIMIT 1 ON CONFLICT DO NOTHING','a'.repeat(64),now+86400000,now);
  const first = await read('cosmos/home');
  const firstHomes = (await stats()).homes;
  await stats(1);
  await read(star,visitor);
  await read(star,visitor);
  await new Promise(r=>setTimeout(r,40));
  const home = await read('cosmos/home');
  assert.equal(first.generated_at,home.generated_at);
  assert.equal((await stats()).homes,firstHomes);
  assert.equal((await db.qGet("SELECT count(*) AS n FROM site_visitors")).n,1);
  assert.equal((await read(overview)).range.to,now);
  assert.equal((await read(overview,{headers:admin})).revenue_hidden,false);
  assert.equal((await read(overview)).revenue_hidden,true);
  assert.equal((await read('room/10188?range=today&compare=1')).range.to,now);
  const slots = await db.qAll('SELECT slug FROM star_profiles');
  assert(slots.length>=8);
  for (const {slug} of slots) {
    const detail = await read('cosmos/star/'+slug);
    assert.equal(detail.star.slug,slug);
    assert.deepEqual(await read('cosmos/star/'+slug),detail);
  }
  const {id} = await post('cosmos/submit/wall',{star_slug:'bangbang',nick:'test',content:'测试加油'},201);
  const note = async () => (await read(star)).notes.find(n=>n.id===id);
  assert.equal((await note()).likes,0);
  await post('cosmos/wall/'+id+'/like',{});
  assert.equal((await note()).likes,1);
  await post('admin/moderate',{type:'wall',id,action:'takedown'});
  assert.equal(await note(),undefined);
  await post('admin/star/bangbang/profile',{bio:'test'+id});
  assert.equal((await read(star)).star.bio,'test'+id);
  const a = await read('overview?range=custom&from=2026-12-18&to=2026-12-19');
  const b = await read('overview?range=custom&from=2026-12-18&to=2026-12-20');
  assert.notEqual(a.range.to,b.range.to);
  await post('admin/bili/ups',{mid:'998877',name:'邦邦切片君',bind_mode:'single',star_slugs:['bangbang']},201);
  await post('admin/bili/sync',{star_slug:'bangbang'});
  assert((await read(star)).clips.some(c=>c.bvid==='BV1234567890'));
  const member = {cookie:'nn_member_sid='+'b'.repeat(64),'Content-Type':'application/json'};
  await db.qRun(`INSERT INTO member_users(username,username_lower,password_hash,huya_uid,created_at)
    VALUES ('tester','tester','unused','1',?) ON CONFLICT DO NOTHING`,now);
  await db.qRun("INSERT INTO member_sessions(token,member_id,expires_at,created_at) SELECT ?,id,?,? FROM member_users WHERE username='tester' ON CONFLICT DO NOTHING",'b'.repeat(64),now+86400000,now);
  const setVisible = yes => read('member/privacy',{method:'POST',headers:member,
    body:JSON.stringify({leaderboard_visibility:'public',profile_public:yes})});
  const canSee = async (headers={}) => (await read('room/116864',{headers})).recent_chats.some(c=>c.uid==='1');
  await setVisible(true);
  assert(await canSee());
  async function revokeWhileBlocked(table, path, status) {
    const lock = await db.pool.connect();
    let pending;
    try {
      await lock.query('BEGIN');
      await lock.query('LOCK TABLE '+table+' IN ACCESS EXCLUSIVE MODE');
      pending = read(path,{},status);
      // Wait for the in-flight request to reach SQL before changing visibility.
      for (let i=0;;i++) {
        const blocked = await lock.query('SELECT 1 FROM pg_locks WHERE relation=$1::regclass AND NOT granted',[table]);
        if (blocked.rowCount) break;
        assert(i<150,'missing pending query for '+path);
        await new Promise(r=>setTimeout(r,10));
      }
      await setVisible(false);
    } finally {
      await lock.query('ROLLBACK');
      lock.release();
    }
    return pending;
  }
  const roomResponse = await revokeWhileBlocked('chats','room/116864?range=7d&compare=1',200);
  assert(!roomResponse.recent_chats.some(c=>c.uid==='1'));
  // Home is already projected. The final send guard must discard its entire payload.
  await setVisible(true);
  assert.deepEqual(await revokeWhileBlocked('wall_notes','cosmos/home',503),{error:'隐私设置已更新，请重试'});
  assert((await read('cosmos/home')).stars.length>0);
  await read(overview);
  const beforeToggle = await stats();
  assert(!await canSee());
  await setVisible(true);
  assert(await canSee());
  await setVisible(false);
  assert(!await canSee());
  await read(overview);
  assert.equal((await stats()).overview,beforeToggle.overview,'privacy toggles must reuse raw analytics');
  assert(await canSee(member));
  assert(await canSee(admin));
  await post('admin/privacy/hidden-uids',{uid:'1'});
  const detail = await read('room/116864?range=today');
  assert(!detail.recent_chats.some(c=>c.uid==='1'));
  await post('admin/privacy/hidden-uids/remove',{uid:'1'});
  await read('cosmos/home');
  const prior = await stats(8000);
  await Promise.all([read('cosmos/home'),read('cosmos/home')]);
  await new Promise(r=>setTimeout(r,80));
  assert.equal((await stats()).homes,prior.homes+1);
  await stats(180001);
  assert((await read('cosmos/home')).generated_at>now);
  for (let i=0;i<2;i++) {
    await stats(48000);
    const t = (await read(overview)).range.to;
    assert(t>now + 180000 + i*48000);
  }
  await stats(6*3600000);
  assert.equal((await read(overview)).range.from,now+6*3600000);
}

await sandbox(async (db,connection) => {
  let expected;
  for (let i=0;i<Number(process.argv[2]||1);i++) {
    for (const version of [baseline,'candidate']) {
      const result = await replay(db,connection,version,version === baseline ? null : async (read, stats) => {
        assert((await read('health')).collector_ok);
        assert.equal((await stats()).counts,1);
        if (process.env.OVERLOAD) await overload(db,read,stats);
        else await checkDashboard(db,read,stats);
        await stats(120000);
        assert.equal((await read('health')).status,'degraded');
        await db.qRun("DELETE FROM meta WHERE key='collector_heartbeat'");
        assert.equal((await read('health')).collector_heartbeat,null);
        await db.qRun("INSERT INTO meta VALUES ('collector_heartbeat', ?)",String(now));
        // Keep the relation visible so a public.meta left by another isolated
        // rehearsal cannot satisfy the query via PostgreSQL's search_path.
        await db.qRun("ALTER TABLE meta RENAME COLUMN value TO offline_value");
        try { await read('health',{},500); }
        finally { await db.qRun("ALTER TABLE meta RENAME COLUMN offline_value TO value"); }
      });
      expected ??= result;
      assert.equal(result,expected);
    }
  }
});
