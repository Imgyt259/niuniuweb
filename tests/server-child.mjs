import http from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
// Only started by replay.mjs. No live outbound requests or production configuration.
import pg from 'pg';
if (!process.send || !process.env.NNCM_TEST_DATABASE_URL) throw Error('Run test/replay.mjs');
globalThis.fetch = async (url) => {
  const s = String(url);
  if (s.startsWith('https://api.bilibili.com/x/web-interface/nav')) {
    return Response.json({code:0,data:{wbi_img:{
      img_url:'https://i0.hdslb.com/bfs/wbi/7cd084941338484aae1ad9425b84077c.png',
      sub_url:'https://i0.hdslb.com/bfs/wbi/4932caff0ff746eab6f01bf08b70ac45.png'
    }}});
  }
  if (s.startsWith('https://api.bilibili.com/x/space/wbi/arc/search')) {
    return Response.json({code:0,data:{list:{vlist:[{
      bvid:'BV1234567890',title:'牛牛传媒 邦邦 虎牙',pic:'https://i0.hdslb.com/bfs/archive/test.jpg',
      length:'01:02',author:'邦邦切片君',play:1234,created:Math.floor(Date.now()/1000)
    }]}}});
  }
  if (s.startsWith('https://api.bilibili.com/')) {
    return Response.json({code:0,data:{b_3:'offline',b_4:'offline4',result:[]}});
  }
  throw Error('offline fixture');
};
let clock = Number(process.env.FIXED_TIME);
Date.now = () => clock;
let homes = 0, queries = 0, overview = 0, stars = 0, counts = 0;
const query = pg.Client.prototype.query;
pg.Client.prototype.query = function (sql, ...args) {
  const s = sql.text || sql;
  if (/^\s*(SELECT|WITH|\/\* room-audience)/i.test(s)) queries++;
  if (/FROM chats WHERE ts >= .*is_verify = 0 GROUP BY room_id/i.test(s) || s.includes('/* room-audience */')) overview++;
  if (/SELECT \* FROM star_profiles WHERE slug/.test(s)) stars++;
  if (/SELECT \* FROM star_profiles ORDER BY/.test(s)) homes++;
  if (/pg_database_size/.test(s)) counts++;
  return query.call(this, sql, ...args);
};
process.on('message', async ({ advance = 0, snapshot = false }) => {
  clock += advance;
  const cg = '/sys/fs/cgroup/';
  const metrics = existsSync(cg+'memory.current') ? {
    memory:Math.round(Number(readFileSync(cg+'memory.current','utf8'))/1048576),
    usec:Number(readFileSync(cg+'cpu.stat','utf8').match(/usage_usec (\d+)/)[1])
  } : {};
  const runtime = snapshot ? (await import(new URL('runtime.mjs',process.env.TEST_ENTRY))).drainMetrics() : undefined;
  process.send({ ...metrics, runtime, homes, queries, overview, stars, counts, rss: process.memoryUsage().rss, cpu: process.cpuUsage() });
});
const listen = http.Server.prototype.listen;
http.Server.prototype.listen = function (...args) {
  this.once('listening', () => process.send({ ready:true }));
  return listen.apply(this,args);
};
await import(process.env.TEST_ENTRY);
