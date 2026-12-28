import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

// 只读取本地内容规则，不运行浏览器事件或访问网络。
const source = readFileSync(new URL('./xingmei/content.js', import.meta.url), 'utf8');
const rules = runInNewContext(source + '\n({hostSign,signs,bondFor,questions,visibleChars,questionFor,splitQuestion,hexNames,linesFor,plumNotes,newCards,editions})');

test('先天序上下卦与六爻按文王卦序一一对应', () => {
  const names = '乾 坤 屯 蒙 需 讼 师 比 小畜 履 泰 否 同人 大有 谦 豫 随 蛊 临 观 噬嗑 贲 剥 复 无妄 大畜 颐 大过 坎 离 咸 恒 遁 大壮 晋 明夷 家人 睽 蹇 解 损 益 夬 姤 萃 升 困 井 革 鼎 震 艮 渐 归妹 丰 旅 巽 兑 涣 节 中孚 小过 既济 未济'.split(' ');
  // 每对数字从下至上，八卦以乾=1、兑=2、离=3、震=4、巽=5、坎=6、艮=7、坤=8 记。
  const pairs = '11 88 46 67 16 61 68 86 15 21 18 81 31 13 78 84 42 57 28 85 43 37 87 48 41 17 47 52 66 33 72 54 71 14 83 38 35 23 76 64 27 45 12 51 82 58 62 56 32 53 44 77 75 24 34 73 55 22 65 26 25 74 36 63'.split(' ');
  const bars = ['111','110','101','100','011','010','001','000'];
  assert.equal(new Set(rules.hexNames.flat()).size,64);
  pairs.forEach(([lo,hi],i) => {
    assert.equal(rules.hexNames[hi-1][lo-1],names[i]);
    assert.equal(rules.linesFor(hi-1,lo-1),bars[lo-1]+bars[hi-1]);
  });
  assert.equal(rules.plumNotes.length,12);
});

test('可见字符、话题范围与拆字', () => {
  const intent = s => rules.questionFor(rules.visibleChars(s));
  assert.equal(rules.visibleChars('  é 👪 👨‍👩‍👧‍👦 🇨🇳 \u200b').length,4);
  for (const [topic,text,,variants] of rules.questions) {
    assert.equal(intent(text)[0],topic);
    assert.ok(variants.length >= 2);
  }
  for (const text of ['今晚开播股票涨吗','弹幕和工作','考试成绩','点歌和时长','<script>','  ']) {
    assert.equal(intent(text),null);
  }
  assert.deepEqual({...rules.splitQuestion(1)},{upper:0,lower:0,moving:2});
  assert.deepEqual({...rules.splitQuestion(5)},{upper:2,lower:1,moving:6});
  assert.deepEqual({...rules.splitQuestion(20)},{upper:1,lower:1,moving:3});
});

test('自定义五行六标签与输入边界', () => {
  for (const year of ['1939','2021','1999.5','2e03','1940 ','']) assert.equal(rules.bondFor(year),null);
  const labels = new Set();
  for (let y=1940;y<=2020;y++) {
    const [element,label] = rules.bondFor(String(y));
    assert.equal(element,'木木火火土土金金水水'[y%10]);
    labels.add(label);
  }
  assert.equal(labels.size,6);
});

test('星座、原创补充牌与月刊', () => {
  assert.equal(rules.hostSign,'天秤座');
  assert.equal(new Set(rules.signs.map(row=>row[0])).size,12);
  for (const row of rules.signs) {
    assert.equal(row.length,7);
    assert.equal(row[6].split('·').length,3);
  }
  assert.equal(rules.newCards.length,17);
  for (const row of rules.newCards) assert.equal(row.length,5);
  for (const [month,[,paragraphs,tips]] of Object.entries(rules.editions)) {
    assert.match(month,/^\d{4}-(0[1-9]|1[0-2])$/);
    assert.equal(paragraphs.length,3);
    assert.equal(tips.length,3);
  }
});

test('站点与独立 V3 使用相同的双阁内容和计算规则', () => {
  const live = readFileSync(new URL('../../stars/liyuxuan/xingmei-content.js', import.meta.url), 'utf8');
  const context = { window: {} };
  runInNewContext(live, context);
  const site = context.window.LyXingmeiContent;
  for (const key of ['hostSign','signs','questions','hexNames','plumNotes','newCards','editions']) {
    assert.equal(JSON.stringify(site[key]), JSON.stringify(rules[key]), key);
  }
  for (let year = 1939; year <= 2021; year++) {
    assert.equal(JSON.stringify(site.bondFor(String(year))), JSON.stringify(rules.bondFor(String(year))));
  }
  for (let n = 1; n <= 20; n++) {
    assert.deepEqual({...site.splitQuestion(n)}, {...rules.splitQuestion(n)});
  }
  for (let i = 0; i < 64; i++) {
    assert.equal(site.linesFor(i >> 3, i % 8), rules.linesFor(i >> 3, i % 8));
  }
  assert.equal(new Set(site.faces).size, 22);
  assert.equal(new Set(site.story.flat()).size, 66);
  assert.equal(site.verses.length, 12);
});

test('站内双入口、九个深链和 V3 的同源场景图片完整', () => {
  const root = new URL('../../stars/liyuxuan/', import.meta.url);
  const read = name => readFileSync(new URL(name, root), 'utf8');
  assert.match(read('index.html'), /href="#\/xingmei" data-route="xingmei"/);
  assert.ok(read('companion.js').includes("['#/xingmei', '星梅互动'"));
  const paths = [...read('xingmei.js').matchAll(/^\s*'(xingmei(?:\/[a-z-]+)*)',?$/gm)].map(m => m[1]);
  assert.deepEqual(paths, ["xingmei","xingmei/wenmei","xingmei/xingyu","xingmei/wenmei/daily-sign","xingmei/xingyu/tarot","xingmei/wenmei/divination","xingmei/wenmei/wuxing","xingmei/xingyu/zodiac","xingmei/xingyu/monthly"]);
  const images = [...read('xingmei.css').matchAll(/\/assets\/xingmei-v1\/([a-z0-9]+\.webp)/g)].map(m => m[1]);
  assert.equal(new Set(images).size, 14);
  for (const name of images) {
    const online = readFileSync(new URL('assets/xingmei-v1/' + name, root));
    assert.ok(online.length <= 500 * 1024);
    assert.ok(online.equals(readFileSync(new URL('./xingmei/images/' + name, import.meta.url))), name);
  }
});
