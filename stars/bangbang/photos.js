// 邦邦的写真和四景资料，首页和写真集共用。
window.BangbangPhotos = (() => {
  const dir = '/stars/bangbang/assets/';

  // 每景三张，先用自己分组的照片。人物太小或照片不够时裁一张特写当缩略图，点开看完整的那张；
  // 只有「拍完照再吃蛋糕」会同时出现在黄昏和深夜。at 是取景位置
  const photos = {
    lawn:{text:'午后的草坪'},candle:{text:'窗边烛光',ratio:1.352},shore:{text:'逆光的海风'},
    laugh:{text:'忍不住笑了'},fields:{text:'窗外的麦田'},letter:{text:'等一条消息'},
    camera:{text:'镜头里的夜晚'},frost:{text:'雪地里的墨镜'},snow:{text:'白帽与雪松'},
    lake:{text:'湖边的风',ratio:1.481},velvet:{text:'黑裙与暖灯',ratio:1.34},
    'xmas-dress': {text:'圣诞红裙', at:'50% 34%', hero:'hero-christmas', small:'hero-christmas-640.webp', ratio:1.334},
    'xmas-hat': {text:'圣诞快乐，i邦', at:'50% 28%', hero:'christmas-hat', small:'christmas-hat-640.webp', ratio:1.333},
    'dawn-1': {text: '白T恤和小红帽', at: '50% 30%'},
    'dawn-2': {text: '窗边晒太阳', at: '50% 45%'},
    'dawn-3': {text: '木屋檐下的风', at: '50% 50%', small: 'closeup-dawn.webp'},
    'noon-1': {text: '和墨镜狗狗看海鸥', at: '50% 60%'},
    'noon-2': {text: '绣球花开了', at: '54% 50%', ratio: .563},
    'noon-3': {text: '草帽配碎花裙', at: '50% 55%'},
    'dusk-1': {text: '拍完照再吃蛋糕', at: '40% 50%'},
    'dusk-2': {text: '抱着一大束花', at: '40% 60%'},
    'night-1': {text: '钢琴和蛋糕', at: '50% 45%'},
    'dawn-hero': {text: '草帽和大晴天', ratio: 1.333, hero: 'hero-summer'},
    'noon-hero': {text: '坐在海边看白鸥', ratio: 1.481, hero: 'hero-sea'},
    'dusk-hero': {text: '耳边别一朵鸡蛋花', at: '50% 50%', ratio: 1.333, small: 'closeup-dusk.webp', hero: 'hero-sunset'},
    'night-hero': {text: '桌上点着小蜡烛', at: '50% 50%', ratio: 1.347, small: 'closeup-night.webp', hero: 'hero-night'}
  };
  const picks = {
    christmas: ['xmas-dress', 'xmas-hat','snow','frost'],
    dawn: ['dawn-1', 'dawn-2', 'dawn-3'], noon: ['noon-1', 'noon-2', 'noon-3'],
    dusk: ['dusk-2', 'dusk-hero', 'dusk-1'], night: ['night-1', 'night-hero', 'dusk-1']
  };
  // 时间段和 day.js 的自动换景一致
  const scenes = {
    dawn: {name: '清晨', hours: '05:00 — 11:00', line: '草帽、海风，刚醒的太阳'},
    noon: {name: '正午', hours: '11:00 — 17:00', line: '去海边，看白鸥飞过去'},
    dusk: {name: '黄昏', hours: '17:00 — 22:00', line: '天慢慢变橙，花还别在耳边'},
    christmas: {name:'圣诞', hours:'12.24 — 12.25', line:'红裙、松枝和一场初雪'},
    night: {name: '深夜', hours: '22:00 — 05:00', line: '外面下雨，屋里点着蜡烛'}
  };
  // 写真集每组的照片，主图排第一；ratio 是高除以宽，用来排瀑布流
  const groups = {
    christmas: ['xmas-dress', 'xmas-hat','snow','frost'],
    dawn: ['lake','dawn-hero', 'dawn-1', 'dawn-2', 'dawn-3'], noon: ['lawn','fields','noon-hero', 'noon-1', 'noon-2', 'noon-3'],
    dusk: ['shore','dusk-hero', 'dusk-2', 'dusk-1','letter'], night: ['camera','laugh','velvet','candle','night-hero', 'night-1']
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

  const full = id => `${dir}${photos[id].hero || `photo-${id}`}.${id.startsWith('xmas-') ? 'jpg' : 'webp'}`;
  const small = id => `${dir}${photos[id].hero || `photo-${id}`}-640.webp`;
  return {dir, photos, picks, scenes, groups, ornaments, full, small};
})();
