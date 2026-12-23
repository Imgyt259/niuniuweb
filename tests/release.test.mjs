import assert from 'node:assert/strict';
import test from 'node:test';
import { checkRelease, hasNewWrites } from '../deploy/check-release.mjs';
import { sandbox, now } from './fixture.mjs';

test('release requires two recent beats of this collector followed by write evidence', async()=>{
  const health={ok:true,status:'healthy',collector_ok:true,collector_heartbeat:now-1000};
  const input={health,now,started:now-45000,first:0,writes:assert.fail};
  for(const bad of [{ok:false},{status:'degraded'},{collector_ok:false},{collector_heartbeat:null},
    {collector_heartbeat:now-45001},{collector_heartbeat:now+1}]) {
    assert.equal(await checkRelease({...input,health:{...health,...bad}}),'stale-heartbeat');
  }
  assert.equal(await checkRelease({...input,started:NaN}),'stale-heartbeat');
  assert.equal(await checkRelease(input),'heartbeat:'+(now-1000));
  input.first=now-1000;
  assert.equal(await checkRelease(input),'heartbeat-not-advancing');
  input.first=now-21000;
  assert.equal(await checkRelease({...input,config:{ok:false,reason:'missing-config',rooms:[]}}),'missing-config');
  assert.equal(await checkRelease({...input,writes:async()=>false}),'no-new-writes');
  assert.equal(await checkRelease({...input,writes:async start=>start===input.started}),'ready');
});

test('release rejects stale metadata and requires a new sample or event when live',
  {skip:!process.env.NNCM_TEST_DATABASE_URL},async()=>sandbox(async db=>{
    assert.equal(await hasNewWrites(db,now),false);
    await db.qRun("UPDATE rooms SET updated_at=?, live_status='OFF'",now);
    assert.equal(await hasNewWrites(db,now),true);
    await db.qRun("UPDATE rooms SET live_status='ON' WHERE room_id='10188'");
    assert.equal(await hasNewWrites(db,now),false);
    await db.qRun("INSERT INTO online_samples(room_id,ts,online) VALUES ('10188',?,1)",now+10);
    assert.equal(await hasNewWrites(db,now),true);
  }));
