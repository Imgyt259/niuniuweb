(function () {
  'use strict';
  const scene = document.getElementById('lyPondScene');
  const dialog = document.getElementById('lyWeather');
  const field = name => document.getElementById('lySky' + name);
  const seasons = { spring: '春', summer: '夏', autumn: '秋', winter: '冬' };
  const skies = { sun: '晴', cloud: '多云', rain: '雨', snow: '雪' };
  const minute = 60000;
  // GitHub Pages preview: local clock and manual scenes only.
  let preview = null, timer = 0;

  function localTime(time, timeZone) {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone, month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    }).formatToParts(time);
    const get = type => parts.find(p => p.type === type).value;
    return { month: Number(get('month')), hour: Number(get('hour')), text: get('hour') + ':' + get('minute') };
  }

  function automatic(now, clock) {
    const season = ['winter', 'spring', 'summer', 'autumn'][Math.floor(clock.month / 3) % 4];
    return { season, period: clock.hour >= 6 && clock.hour < 18 ? 'day' : 'night', weather: 'sun' };
  }

  function render(resetFields) {
    const now = Date.now();
    const clock = localTime(now);
    const sky = preview || automatic(now, clock);
    if (Object.keys(sky).some(key => scene.dataset[key] !== sky[key])) {
      Object.assign(scene.dataset, sky);
      scene.dispatchEvent(new Event('ly-sky-change'));
    }
    const name = seasons[sky.season] + (sky.period === 'day' ? '日' : '夜') + ' · ' + skies[sky.weather];
    const label = document.querySelector('.ly-sky-trigger b');
    const summary = (preview ? '预览 ' : '默认 ') + name;
    const climate = label?.closest('#climate');
    if (climate) {
      climate.dataset.period = sky.period;
      climate.dataset.weather = sky.weather;
    }
    if (label) label.textContent = climate ? name : summary;
    field('Now').textContent = summary;
    field('Time').textContent = preview ? '手动预览' : '设备时间 ' + clock.text;
    field('Status').textContent = preview ? '恢复自动后将跟随设备时间。' : '默认晴天，按设备时间切换昼夜与北半球季节。';
    field('ConsentState').textContent = '不可用';
    field('Auto').disabled = !preview;
    if (resetFields) {
      field('Period').value = sky.period;
      field('Season').value = sky.season;
      field('Weather').value = sky.weather;
    }
  }

  function refresh() {
    clearTimeout(timer);
    if (document.hidden) return;
    render(false);
    timer = setTimeout(refresh, minute - Date.now() % minute + 30);
  }

  field('Preview').onclick = () => {
    preview = { season: field('Season').value, period: field('Period').value, weather: field('Weather').value };
    render(false);
    dialog.close();
  };
  field('Auto').onclick = () => {
    preview = null;
    refresh();
    dialog.close();
  };
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('pagehide', () => clearTimeout(timer));
  window.addEventListener('pageshow', refresh);
  window.LyWeather = {
    bind(button) {
      button.onclick = () => { render(true); dialog.showModal(); };
      render(false);
    }
  };
  // pond.js reads the scene synchronously, even in a background tab.
  render(false);
  refresh();
})();
