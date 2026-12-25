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
    'image inspect niuniu-data-board:test') [[ $SCENARIO != missing && $SCENARIO != new ]] ;;
    'image inspect -f '*) echo sha256:test ;;
    'create '*) echo extracted ;;
    'cp '*) echo test > "$3/app.js" ;;
    'compose ps -q '*) echo "$4" ;;
    'inspect -f {{.State.StartedAt}} '*) echo 2026-12-20T01:00:00Z ;;
    'inspect -f {{.State.Status}} '*) echo running ;;
    'inspect -f '*)
      if [[ $SCENARIO == collector-timeout && $4 == collector ]]; then echo 'sha256:test running 0 starting'
      elif [[ $SCENARIO == api-timeout && $4 == api ]]; then echo 'sha256:test running 0 starting'
      elif [[ $SCENARIO == restart && $4 == collector ]]; then echo 'sha256:test running 1 healthy'
      elif [[ $SCENARIO == mismatch ]]; then echo 'sha256:old running 0 healthy'
      else echo 'sha256:test running 0 healthy'; fi ;;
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
for (const scenario of ['new','data-dir-config','rollback','missing','collision','missing-config','example-config','restart','timeout','mismatch','collector-timeout','api-timeout']) {
  test('deployment script: '+scenario,t=>{
    const root=mkdtempSync(join(tmpdir(),'nncm-release-'));
    t.after(()=>rmSync(root,{recursive:true,force:true}));
    const cwd=join(root,'src','deploy');
    mkdirSync(cwd,{recursive:true});
    for(const f of ['deploy.sh','check-release.mjs']) copyFileSync(join('deploy',f),join(cwd,f));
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
    const release=['new','data-dir-config','collision','missing-config','example-config'].includes(scenario);
    const args=release?['test']:['--rollback','test'];
    const res=spawnSync(bash,['-c',fixture,'./deploy.sh',...args],{
      cwd,encoding:'utf8',timeout:10000,env:{...process.env,SCENARIO:scenario==='data-dir-config'?'new':scenario}
    });
    assert.ifError(res.error);
    const success=['new','data-dir-config','rollback'].includes(scenario);
    assert.equal(res.status===0,success,res.stderr+res.stdout);
    const calls=existsSync(join(cwd,'calls'))?readFileSync(join(cwd,'calls'),'utf8'):'';
    const settings=readFileSync(join(cwd,'.env'),'utf8');
    if(['new','data-dir-config'].includes(scenario)) assert.match(calls,/compose build --pull api/);
    else assert.doesNotMatch(calls,/compose (build|pull)|image (tag|pull)/);
    if(!success) assert.equal(settings,original);
    if(['collision','missing','missing-config','example-config'].includes(scenario)) assert.doesNotMatch(calls,/compose up/);
    if(['mismatch','restart','collector-timeout'].includes(scenario)){
      assert.doesNotMatch(calls,/--force-recreate api/);
      assert.doesNotMatch(calls,/--no-build --pull never caddy/);
    }
    if(scenario==='api-timeout') assert.doesNotMatch(calls,/--no-build --pull never caddy/);
    if(success){
      assert.match(settings,/KEY=preserve/);
      assert.match(settings,/TAG=test\nNNCM_STATIC_ROOT=.*releases/);
      assert.match(calls,/--no-build --pull never --force-recreate collector\n[\s\S]+--no-build --pull never --force-recreate api/);
      assert.match(calls,/--no-build --pull never caddy/);
      assert.match(calls,/exec .* 123/);
      // Verify caddy cutover occurs immediately after api becomes healthy, before check-release.mjs exec loop and without waiting on collector.
      const collectorIdx=calls.indexOf('compose up -d --no-deps --no-build --pull never --force-recreate collector');
      const apiIdx=calls.indexOf('compose up -d --no-deps --no-build --pull never --force-recreate api');
      const caddyIdx=calls.indexOf('compose up -d --no-deps --no-build --pull never caddy');
      const execIdx=calls.indexOf('exec -i api');
      assert.ok(collectorIdx>=0 && apiIdx>collectorIdx && caddyIdx>apiIdx && execIdx>caddyIdx,calls);
      assert.doesNotMatch(calls.slice(apiIdx,caddyIdx),/collector|exec /);
    }
  });
}
