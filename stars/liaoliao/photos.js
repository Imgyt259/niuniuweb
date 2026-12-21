// 了了的写真和四景资料，首页和写真集共用。
window.BangbangPhotos = (() => {
  const dir = '/stars/liaoliao/assets/';

  // 每景三张，先用自己分组的照片。黄昏和深夜不够，就从本景主图里裁一张特写，点开看完整主图；
  // 只有「拍完照再吃蛋糕」会同时出现在黄昏和深夜。at 是取景位置
  const photos = {
 'xmas-dress':{text:'圣诞鹿角',at:'50% 30%',small:'hero-christmas.jpg',ratio:1.33},
 'xmas-hat':{text:'冬夜的星光',at:'50% 35%',small:'christmas-hat.jpg',ratio:1.33},
 'dawn-1':{text:'草地上的晨光',at:'50% 30%'},'dawn-2':{text:'树影落在发梢',at:'50% 32%'},'dawn-3':{text:'清晨的风',at:'50% 36%'},
 'noon-1':{text:'青花与绿叶',at:'50% 34%'},'noon-2':{text:'院子里的光',at:'50% 35%'},'noon-3':{text:'夏日花影',at:'50% 38%'},
 'dusk-1':{text:'窗边的侧影',at:'50% 38%'},'dusk-2':{text:'暮色渐浓',at:'50% 38%'},
 'night-1':{text:'夜色中回头',at:'50% 49%'},'night-2':{text:'灯下的眼神',at:'50% 35%'},
 'dawn-hero':{text:'回眸',hero:'hero-summer'},'noon-hero':{text:'青白旗袍',hero:'hero-sea'},
 'dusk-hero':{text:'逆光的傍晚',at:'50% 32%',small:'hero-sunset-640.webp',hero:'hero-sunset'},
 'night-hero':{text:'暖灯',at:'50% 34%',small:'hero-night-640.webp',hero:'hero-night'}
 };
 const picks = {
    christmas: ['xmas-dress', 'xmas-hat'],
    dawn: ['dawn-1', 'dawn-2', 'dawn-3'], noon: ['noon-1', 'noon-2', 'noon-3'],
    dusk: ['dusk-2', 'dusk-hero', 'dusk-1'], night: ['night-1', 'night-hero', 'night-2']
  };
  // 时间段和 day.js 的自动换景一致
  const scenes = {
    dawn: {name: '清晨', hours: '05:00 — 11:00', line: '树影轻轻晃，太阳刚刚醒'},
    noon: {name: '正午', hours: '11:00 — 17:00', line: '穿过庭院，青花映着绿荫'},
    dusk: {name: '黄昏', hours: '17:00 — 22:00', line: '夕阳落在肩头，晚风穿过发梢'},
    christmas: {name:'圣诞', hours:'12.24 — 12.25', line:'鹿角、松枝和一场初雪'},
    night: {name: '深夜', hours: '22:00 — 05:00', line: '外面下雨，屋里亮着暖灯'}
  };
  // 写真集每组的照片，主图排第一；ratio 是高除以宽，用来排瀑布流
  const groups = {
    christmas: ['xmas-dress', 'xmas-hat'],
    dawn: ['dawn-hero', 'dawn-1', 'dawn-2', 'dawn-3'], noon: ['noon-hero', 'noon-1', 'noon-2', 'noon-3'],
    dusk: ['dusk-hero', 'dusk-2', 'dusk-1'], night: ['night-hero', 'night-1', 'night-2']
  };

  // 四景各一个小装饰，按 data-scene 显示
  const petal = turn => `<path transform="rotate(${turn} 32 32)" d="M32 31C22 25 21 11 31 5c11 1 14 16 1 26z"/>`;
  const ornaments = {
    christmas: '<svg class="o-christmas" viewBox="0 0 64 64"><path class="f" d="M32 4 16 26h8L10 42h10L6 55h52L44 42h10L40 26h8Z"/><path d="M32 55v7M20 31q9 7 21 0"/></svg>',
    dawn: `<svg class="o-dawn" viewBox="0 0 84 64"><path class="f" d="M24 39C25 20 32 13 43 13s17 8 18 26z"/><path class="f" d="M4 42c8-7 22-5 38-5s30-2 38 5c-6 9-22 12-38 12S10 51 4 42z"/><path class="k" d="M24 37c10 5 27 5 37 0l-1-7c-9 4-26 4-35 0z"/><path d="M34 18l-2 8M43 15v9M52 18l2 8M14 44l9 3M33 49l10 1M54 49l9-2"/></svg>`,
    noon: `<svg class="o-noon" viewBox="0 0 96 64"><path class="f" d="M47 37C39 22 24 14 4 17c15 3 24 11 31 23 4 7 13 9 21 6l15 2-9-8c2-12 12-21 30-27-21-1-34 8-39 22-2-1-4 0-6 2z"/><path class="k" d="M64 40l9 1-7 3z"/><path d="M14 18c9 3 17 9 24 19M81 15c-9 4-15 10-19 19"/></svg>`,
    dusk: `<svg class="o-dusk" viewBox="0 0 64 64"><g class="f">${[0, 72, 144, 216, 288].map(petal).join('')}</g><circle class="k" cx="32" cy="32" r="5"/></svg>`,
    night: `<svg class="o-night" viewBox="0 0 72 64"><path class="f" d="M36 8c8 13 13 20 13 28a13 13 0 0 1-26 0c0-8 5-15 13-28z"/><path class="f" d="M12 26c4 7 7 10 7 15a7 7 0 0 1-14 0c0-5 3-8 7-15zM60 30c4 7 7 10 7 15a7 7 0 0 1-14 0c0-5 3-8 7-15z"/><path class="h" d="M30 36c0 4 2 7 5 8"/></svg>`
  };

  const full = id => id.startsWith('xmas-') ? dir + photos[id].small : `${dir}${photos[id].hero || `photo-${id}`}.webp`;
  const small = id => id.startsWith('xmas-') ? dir + photos[id].small : `${dir}${photos[id].hero || `photo-${id}`}-640.webp`;
  return {dir, photos, picks, scenes, groups, ornaments, full, small};
})();
