// Run explicitly on a host with Bash. No daemon, network, or live .env required.
import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

const bash=process.env.BASH_PATH || (process.platform==='win32'?'C:/Program Files/Git/bin/bash.exe':'bash');
const fixture=`
sleep(){ if [[ $SCENARIO == *timeout ]]; then SECONDS=$((SECONDS+160)); fi; }
docker(){
  echo "$*" >> calls
  case "$*" in
    'image inspect niuniu-data-board:test') [[ $SCENARIO != missing && $SCENARIO != new && $SCENARIO != collector-skip && $SCENARIO != collector-changed && $SCENARIO != collector-force && $SCENARIO != caddy-reload && $SCENARIO != caddy-inode-drift ]] ;;
    'image inspect -f {{.Id}} '*) echo sha256:test ;;
    'image inspect -f {{index .Config.Labels "org.nncm.collector-hash"}} '*)
      if [[ $SCENARIO == collector-skip || $SCENARIO == collector-force || $SCENARIO == caddy-reload || $SCENARIO == caddy-inode-drift ]]; then echo hash-same
      elif [[ $SCENARIO == collector-changed ]]; then echo hash-new
      else echo ''; fi ;;
    'create '*) echo extracted ;;
    'cp '*) echo test > "$3/app.js" ;;
    'compose ps -q '*) echo "$4" ;;
    'compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile') : ;;
    'inspect -f {{.State.StartedAt}} '*) echo 2026-12-20T01:00:00Z ;;
    'inspect -f {{.State.Status}} {{.State.Health.Status}} '*) echo 'running healthy' ;;
    'inspect -f {{.State.Status}} '*) echo running ;;
    'inspect -f {{index .Config.Labels "org.nncm.collector-hash"}} '*)
      if [[ $SCENARIO == collector-skip || $SCENARIO == collector-force || $SCENARIO == caddy-reload || $SCENARIO == caddy-inode-drift ]]; then echo hash-same
      elif [[ $SCENARIO == collector-changed ]]; then echo hash-old
      else echo ''; fi ;;
    'inspect -f {{.Image}} {{.State.Status}} {{.RestartCount}} {{.State.Health.Status}} '*)
      if [[ $SCENARIO == collector-timeout && $4 == collector ]]; then echo 'sha256:test running 0 starting'
      elif [[ $SCENARIO == api-timeout && $4 == api ]]; then echo 'sha256:test running 0 starting'
      elif [[ $SCENARIO == restart && $4 == collector ]]; then echo 'sha256:test running 1 healthy'
      elif [[ $SCENARIO == mismatch ]]; then echo 'sha256:old running 0 healthy'
      elif [[ ( $SCENARIO == collector-skip || $SCENARIO == caddy-reload || $SCENARIO == caddy-inode-drift ) && $4 == collector ]]; then echo 'sha256:prev-collector running 0 healthy'
      else echo 'sha256:test running 0 healthy'; fi ;;
    'inspect -f {{.Image}} '*)
      if [[ ( $SCENARIO == collector-skip || $SCENARIO == caddy-reload || $SCENARIO == caddy-inode-drift ) && $4 == collector ]]; then echo sha256:prev-collector
      else echo sha256:test; fi ;;
    'inspect -f {{range .Mounts}}{{.Destination}} {{end}} '*)
      if [[ $SCENARIO == caddy-reload || $SCENARIO == caddy-inode-drift ]]; then echo '/srv/releases /run/nncm-edge-cache '
      else echo '/srv/assets /srv/stars '; fi ;;
    'exec caddy stat -c %i /etc/caddy/Caddyfile')
      if [[ $SCENARIO == caddy-inode-drift ]]; then echo '999999999'
      else stat -c '%i' ./Caddyfile 2>/dev/null || stat -f '%i' ./Caddyfile 2>/dev/null || echo '1'; fi ;;
    'exec '*)
      if [[ $SCENARIO == timeout ]]; then echo stale-heartbeat
      elif [[ $* == *' 0' ]]; then echo heartbeat:123
      else echo ready; fi ;;
    'rm -v extracted'|'compose config --quiet'|'compose build --pull api'|'compose up '*) : ;;
    *) echo "Unexpected docker command: $*" >&2; return 1 ;;
  esac
}
source ./deploy.sh "$@"
`;
const scenarios=[
  'new',
  'data-dir-config',
  'rollback',
  'missing',
  'collision',
  'missing-config',
  'example-config',
  'restart',
  'timeout',
  'mismatch',
  'collector-timeout',
  'api-timeout',
  'collector-skip',
  'collector-changed',
  'collector-force',
  'caddy-reload',
  'caddy-inode-drift',
];
for (const scenario of scenarios) {
  test('deployment script: '+scenario,t=>{
    const root=mkdtempSync(join(tmpdir(),'nncm-release-'));
    t.after(()=>rmSync(root,{recursive:true,force:true}));
    const cwd=join(root,'src','deploy');
    mkdirSync(cwd,{recursive:true});
    for(const f of ['deploy.sh','check-release.mjs','Caddyfile']) copyFileSync(join('deploy',f),join(cwd,f));
    const validCfg=JSON.stringify({rooms:[{room:'10188',nick:'DANK1NG'}]});
    const exampleCfg=JSON.stringify({rooms:[{room:'100001',nick:'示例主播A'}]});
    let original='KEY=preserve\nTAG=before\n';
    if(scenario==='data-dir-config'){
      const dataDir=join(root,'data');
      mkdirSync(dataDir,{recursive:true});
      writeFileSync(join(dataDir,'config.json'),validCfg);
      original=`KEY=preserve\nDATA_DIR=${dataDir.replace(/\\/g,'/')}\nTAG=before\n`;
    }else if(scenario==='example-config'){
      writeFileSync(join(root,'src','config.json'),exampleCfg);
    }else if(scenario!=='missing-config'){
      writeFileSync(join(root,'src','config.json'),validCfg);
    }
    writeFileSync(join(cwd,'.env'),original);
    const release=['new','data-dir-config','collision','missing-config','example-config','collector-skip','collector-changed','collector-force','caddy-reload','caddy-inode-drift'].includes(scenario);
    const args=release?['test']:['--rollback','test'];
    const env={
      ...process.env,
      SCENARIO:scenario==='data-dir-config'?'new':scenario,
    };
    if(scenario==='collector-force') env.NNCM_FORCE_COLLECTOR_RESTART='1';
    const res=spawnSync(bash,['-c',fixture,'./deploy.sh',...args],{
      cwd,encoding:'utf8',timeout:10000,env,
    });
    assert.ifError(res.error);
    const success=['new','data-dir-config','rollback','collector-skip','collector-changed','collector-force','caddy-reload','caddy-inode-drift'].includes(scenario);
    assert.equal(res.status===0,success,res.stderr+res.stdout);
    const calls=existsSync(join(cwd,'calls'))?readFileSync(join(cwd,'calls'),'utf8'):'';
    const settings=readFileSync(join(cwd,'.env'),'utf8');
    if(['new','data-dir-config','collector-skip','collector-changed','collector-force','caddy-reload','caddy-inode-drift'].includes(scenario)) assert.match(calls,/compose build --pull api/);
    else assert.doesNotMatch(calls,/compose (build|pull)|image (tag|pull)/);
    if(!success) assert.equal(settings,original);
    if(['collision','missing','missing-config','example-config'].includes(scenario)) assert.doesNotMatch(calls,/compose up/);
    if(['mismatch','restart','collector-timeout'].includes(scenario)){
      assert.doesNotMatch(calls,/--force-recreate api/);
      assert.doesNotMatch(calls,/--no-build --pull never caddy/);
      assert.doesNotMatch(calls,/--force-recreate jobs/);
    }
    if(scenario==='api-timeout'){
      assert.doesNotMatch(calls,/--no-build --pull never caddy/);
      assert.doesNotMatch(calls,/caddy reload/);
      assert.doesNotMatch(calls,/--force-recreate jobs/);
    }
    if(success){
      assert.match(settings,/KEY=preserve/);
      assert.match(settings,/TAG=test\nNNCM_STATIC_ROOT=.*releases\/test\.[^\n]+\nNNCM_RELEASES_DIR=.*releases/);
      assert.ok(existsSync(join(root,'releases','current','public','assets','app.js')),'current release link should expose app.js');
      assert.match(calls,/compose up -d --no-deps --no-build --pull never --force-recreate jobs/);
      assert.match(calls,/exec .* 123/);

      const apiIdx=calls.indexOf('compose up -d --no-deps --no-build --pull never --force-recreate api');
      const jobsIdx=calls.indexOf('compose up -d --no-deps --no-build --pull never --force-recreate jobs');
      const execIdx=calls.indexOf('exec -i api');

      if(scenario==='collector-skip' || scenario==='caddy-reload' || scenario==='caddy-inode-drift'){
        assert.doesNotMatch(calls,/--force-recreate collector/,calls);
      } else {
        const collectorIdx=calls.indexOf('compose up -d --no-deps --no-build --pull never --force-recreate collector');
        assert.ok(collectorIdx>=0 && apiIdx>collectorIdx,calls);
      }

      if(scenario==='caddy-reload'){
        const reloadIdx=calls.indexOf('compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile');
        assert.doesNotMatch(calls,/compose up -d --no-deps --no-build --pull never( --force-recreate)? caddy/,calls);
        assert.ok(reloadIdx>apiIdx && jobsIdx>reloadIdx && execIdx>jobsIdx,calls);
        assert.doesNotMatch(calls.slice(apiIdx,reloadIdx),/collector|jobs|exec -i api/);
      } else if(scenario==='caddy-inode-drift'){
        const caddyIdx=calls.indexOf('compose up -d --no-deps --no-build --pull never --force-recreate caddy');
        assert.doesNotMatch(calls,/caddy reload/,calls);
        assert.ok(caddyIdx>apiIdx && jobsIdx>caddyIdx && execIdx>jobsIdx,calls);
      } else {
        const caddyIdx=calls.indexOf('compose up -d --no-deps --no-build --pull never caddy');
        assert.ok(caddyIdx>apiIdx && jobsIdx>caddyIdx && execIdx>jobsIdx,calls);
        assert.doesNotMatch(calls.slice(apiIdx,caddyIdx),/collector|jobs|exec /);
      }
    }
  });
}

test('deployment script: exports deterministic COLLECTOR_HASH over collector runtime files', t => {
  const root = mkdtempSync(join(tmpdir(), 'nncm-hash-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const srcDir = join(root, 'src');
  const cwd = join(srcDir, 'deploy');
  mkdirSync(cwd, { recursive: true });
  for (const f of ['deploy.sh', 'check-release.mjs']) copyFileSync(join('deploy', f), join(cwd, f));
  writeFileSync(join(srcDir, 'config.json'), JSON.stringify({ rooms: [{ room: '10188', nick: 'DANK1NG' }] }));
  const collectorInputs = ['collector.mjs', 'db.mjs', 'jce.mjs', 'rollup.mjs', 'runtime.mjs', 'config-loader.mjs', 'package-lock.json'];
  for (const f of collectorInputs) writeFileSync(join(srcDir, f), `v1-${f}\n`);
  writeFileSync(join(srcDir, 'server.mjs'), 'api-v1\n');
  writeFileSync(join(cwd, '.env'), 'KEY=preserve\nTAG=before\n');

  const runHashCapture = (tag) => {
    const captureFixture = `
docker(){
  case "$*" in
    'image inspect niuniu-data-board:'*) return 1 ;;
    'compose build --pull api') echo "$COLLECTOR_HASH" > captured_hash; return 99 ;;
    *) return 0 ;;
  esac
}
source ./deploy.sh "$@"
`;
    spawnSync(bash, ['-c', captureFixture, './deploy.sh', tag], { cwd, encoding: 'utf8', timeout: 10000 });
    return readFileSync(join(cwd, 'captured_hash'), 'utf8').trim();
  };

  const hash1 = runHashCapture('t1');
  assert.match(hash1, /^[a-f0-9]{64}$/);
  // Unrelated API file change must not alter COLLECTOR_HASH
  writeFileSync(join(srcDir, 'server.mjs'), 'api-v2\n');
  const hash2 = runHashCapture('t2');
  assert.equal(hash2, hash1);
  // Collector runtime dependency change MUST alter COLLECTOR_HASH
  writeFileSync(join(srcDir, 'rollup.mjs'), 'v2-rollup.mjs\n');
  const hash3 = runHashCapture('t3');
  assert.match(hash3, /^[a-f0-9]{64}$/);
  assert.notEqual(hash3, hash1);
});
