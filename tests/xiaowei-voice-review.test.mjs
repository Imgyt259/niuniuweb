import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('voice is a lazy main view with no raw embed HTML or external iframe',()=>{
 const app=read('stars/xiaowei/app.js'),voice=read('stars/xiaowei/voice/module.js');
 assert.match(app,/voice\/module\.js\?v=/);
 assert.match(app,/voiceController\?\.pause/);
 assert.match(voice,/visibilitychange/);
 assert.match(voice,/clearInterval\(beatTimer\)/);
 assert.doesNotMatch(voice,/<iframe|player\.bilibili\.com/);
 assert.ok(!fs.existsSync(new URL('../stars/xiaowei/voice/index.html',import.meta.url)));
 assert.ok(!fs.existsSync(new URL('../stars/xiaowei/legacy/index.html',import.meta.url)));
 assert.doesNotMatch(read('stars/xiaowei/voice/style.css'),/url\(ruanruan\.webp\)/);
 assert.match(voice,/声音 '\+String\.fromCharCode/);
});
