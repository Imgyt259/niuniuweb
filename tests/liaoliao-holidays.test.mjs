import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../stars/liaoliao/day.js', import.meta.url), 'utf8');

function visit(date, store = new Map(), url = '#/home', reduced = false) {
  const window = new EventTarget();
  const document = Object.assign(new EventTarget(), {
    documentElement: { dataset:{}, style:{setProperty(){}}, classList:{toggle(){}} },
    body: { dataset:{page:'home'} },
    head: { append(link) { document.preload = link.href; } },
    createElement: () => ({}),
    querySelector: selector => selector.endsWith(' img') ? {naturalWidth:1284, async decode(){}} : null
  });
  const cycle = runInNewContext(source + '\ndayCycle', {
    document, window, URL, URLSearchParams, AbortController, scrollY:0, Image:class {},
    Date:class extends Date { constructor() { super(date); } },
    location:new URL(url, 'https://example.org/star/liaoliao'), history:{replaceState(){}},
    matchMedia: query => ({matches: reduced && query.includes('reduced-motion')}),
    localStorage: {getItem:key => store.get(key), setItem:(key, value) => store.set(key, value)}
  });
  async function opens(interrupt = false) {
    let played = false;
    cycle.onOpening('christmas', () => (played = true));
    if (interrupt) window.dispatchEvent(new Event('pointerdown'));
    document.dispatchEvent(new Event('DOMContentLoaded'));
    await new Promise(resolve => setImmediate(resolve));
    return played;
  }
  return { cycle, opens, preload:document.preload, dataset:document.documentElement.dataset };
}

// 样例核对香港天文台公历与农历对照表 https://www.hko.gov.hk/en/gts/time/conversion.htm
test('五个农历节日按当地日期识别，正月跨公历月份也能识别', () => {
  const {findHoliday} = visit(new Date()).cycle;
  const names = ['春节', '元宵', '端午', '七夕', '中秋'];
  for (const [year, dates] of [
    [2025, ['01-29','02-12','05-31','08-29','10-06']],
    [2026, ['02-17','03-03','06-19','08-19','09-25']],
    [2027, ['02-06','02-20','06-09','08-08','09-15']],
    [2028, ['01-26','02-09','05-28','08-26','10-03']]
  ]) {
    dates.forEach((md, i) => {
      const [month, day] = md.split('-').map(Number);
      const at = (d, hour = 0) => findHoliday(new Date(year, month - 1, d, hour, 0, 0));
      assert.equal(at(day)?.name, names[i], year + '-' + md);
      assert.equal(at(day, 23)?.year, year);
      if (names[i] !== '春节') {
        assert.equal(at(day - 1, 23), null);
        assert.equal(at(day + 1), null);
      }
    });
  }
});

test('腊月三十和廿九都能识别除夕，春节档共八天，初八结束', () => {
  const {findHoliday, portraits} = visit(new Date()).cycle;
  portraits.push(['spring.webp', 'spring-festival', '春节', '#fff']);
  for (const [year, month, first] of [[2024, 2, 10], [2025, 1, 29], [2027, 2, 6]]) {
    const at = (offset, hour = 0, minute = 0) =>
      findHoliday(new Date(year, month - 1, first + offset, hour, minute));
    assert.equal(at(-2, 23, 59), null);
    for (let offset = -1; offset <= 6; offset++) {
      const holiday = at(offset);
      assert.equal(holiday.name, offset === -1 ? '除夕' : '春节');
      assert.equal(holiday.id, 'spring-festival');
      assert.equal(holiday.theme, 'spring-festival');
      assert.equal(holiday.year, year);
    }
    assert.equal(at(6, 23, 59).id, 'spring-festival');
    assert.equal(at(7), null);
  }
});

test('闰五月初五不重复触发端午，后续月份不偏移，公历活动仍可用', () => {
  const {findHoliday} = visit(new Date()).cycle;
  const leap = new Date(2028, 5, 27);
  assert.equal(findHoliday(leap), null);
  assert.equal(findHoliday(leap, [{id:'summer-day', theme:'sea', start:'06-27'}]).theme, 'sea');
  assert.equal(findHoliday(new Date(2028, 7, 26)).id, 'qixi');
});

test('农历节日没有专属封面时沿用普通偏好，注册同名主题后自动匹配', async () => {
  const date = new Date(2027, 1, 6);
  const store = new Map([['liaoliao.dayMode', 'sea']]);
  const {cycle, dataset, opens} = visit(date, store);
  assert.equal(dataset.holiday, 'spring-festival');
  assert.equal(cycle.mode, 'sea');
  assert.equal(await opens(), false);
  cycle.select('night');
  assert.equal(store.get('liaoliao.dayMode'), 'night');
  cycle.portraits.push(['spring.webp', 'spring-festival', '春节', '#fff']);
  assert.equal(cycle.findHoliday(date).theme, 'spring-festival');
});

test('农历跨年区间按农历起始年匹配，数据范围外保留公历规则', () => {
  const {findHoliday} = visit(new Date()).cycle;
  const entries = [{id:'new-year', theme:'night', lunar:true, start:'12-28', end:'01-03', year:2026}];
  assert.equal(findHoliday(new Date(2027, 1, 5), entries).year, 2026);
  assert.equal(findHoliday(new Date(2027, 1, 8), entries).year, 2026);
  assert.equal(findHoliday(new Date(2027, 1, 9), entries), null);
  assert.equal(findHoliday(new Date(2101, 11, 25)).theme, 'christmas');
});

test('圣诞仅在当地 12 月 25 日自动展示，选择与平日隔离', () => {
  const store = new Map([['liaoliao.dayMode', 'sea']]);
  assert.equal(visit(new Date(2026, 11, 24, 23, 59), store).cycle.mode, 'sea');
  const christmas = visit(new Date(2026, 11, 25), store);
  assert.equal(christmas.cycle.mode, 'christmas');
  assert.match(christmas.preload, /christmas-bunny\.jpg$/);
  christmas.cycle.select('sunset');
  assert.equal(visit(new Date(2026, 11, 25, 23, 59), store).cycle.mode, 'sunset');
  assert.equal(visit(new Date(2026, 11, 26), store).cycle.mode, 'sea');
  assert.equal(visit(new Date(2027, 11, 25), store).cycle.mode, 'christmas');
});

test('支持指定年份、单日、跨年区间和重叠优先级，略过没有封面的主题', () => {
  const {findHoliday} = visit(new Date()).cycle;
  const calendar = [
    {id:'absent', theme:'missing', start:'01-01'},
    {id:'special', theme:'sea', start:'01-01', year:2027},
    {id:'winter', theme:'night', start:'12-30', end:'01-02'}
  ];
  assert.equal(findHoliday(new Date(2026, 11, 30), calendar).year, 2026);
  assert.equal(findHoliday(new Date(2027, 0, 1), calendar).id, 'special');
  assert.equal(findHoliday(new Date(2027, 0, 2), calendar).year, 2026);
  assert.equal(findHoliday(new Date(2027, 0, 3), calendar), null);
  assert.equal(findHoliday(new Date(2028, 0, 1), calendar).id, 'winter');
});

test('每个节期只自动播放一次，内页、中途操作和减少动态效果均不消耗次数', async () => {
  const date = new Date(2026, 11, 25), store = new Map();
  assert.equal(await visit(new Date(2026, 11, 24), store).opens(), false);
  assert.equal(await visit(date, store, '#/archive').opens(), false);
  assert.equal(await visit(date, store, '#/home', true).opens(), false);
  assert.equal(await visit(date, store).opens(true), false);
  assert.equal(await visit(date, store).opens(), true);
  assert.equal(await visit(new Date(2026, 11, 25), store).opens(), false);
  assert.equal(await visit(new Date(2027, 11, 25), store).opens(), true);
});

test('非节日可直达预览且不覆盖偏好，存储被禁用时仅展示封面', async () => {
  const date = new Date(2026, 11, 23), store = new Map();
  assert.equal(await visit(date, store, '?theme=christmas#/home').opens(), false);
  assert.equal(await visit(date, store, '?theme=christmas&opening=1#/home').opens(), true);
  assert.equal(store.size, 0);
  const blocked = visit(new Date(2026, 11, 25), null);
  assert.equal(blocked.cycle.mode, 'christmas');
  assert.equal(await blocked.opens(), false);
});
