(function () {
  'use strict';
  const scene = document.getElementById('lyPondScene');
  const dialog = document.getElementById('lyWeather');
  const field = name => document.getElementById('lySky' + name);
  const seasons = { spring: '春', summer: '夏', autumn: '秋', winter: '冬' };
  const skies = { sun: '晴', cloud: '多云', rain: '雨', snow: '雪' };
  const minute = 60000;
  const CONSENT_POLL_MS = 300000;
  const VIS_COOLDOWN_MS = 15000;
  const endpoint = '/api/member/liyuxuan-weather-consent';
  const guestKey = 'ly-weather-consent-v2:guest';
  const retryKey = id => 'ly-weather-pending-off:' + id;
  let account = null, checking = null, saving = null, consentError = '';
  let allowed = false, request = null, due = 0, failed = false;
  let report = null, preview = null, timer = 0, lastVisRefreshAt = Date.now();
  let guestBlocked = false, pendingOff = null, channel;
  try { channel = new BroadcastChannel('liyuxuan-weather-consent'); } catch (_) { /* Optional tab updates. */ }

  function guestConsent() {
    try { return !guestBlocked && localStorage.getItem(guestKey) === 'granted'; }
    catch (_) { return false; }
  }

  // Never use a local grant for a signed-in member. A failed opt-out pauses
  // this device until the server confirms deletion or the user retries.
  function needsRevocation(id) {
    if (!Number.isSafeInteger(id)) return false;
    if (id === pendingOff) return true;
    try { return localStorage.getItem(retryKey(id)) === '1'; }
    catch (_) { return false; }
  }

  function markRevocation(id, pending) {
    pendingOff = pending ? id : null;
    try {
      if (pending) localStorage.setItem(retryKey(id), '1');
      else localStorage.removeItem(retryKey(id));
    } catch (_) { /* The in-memory flag still pauses this tab. */ }
  }

  async function preference(signal, change) {
    const options = { cache: 'no-store', credentials: 'same-origin', signal };
    if (change !== undefined) {
      options.method = 'POST';
      options.keepalive = true;
      options.headers = { 'Content-Type': 'application/json' };
      options.body = JSON.stringify({ memberId: account, enabled: change });
    }
    const response = await fetch(endpoint, options);
    // The read-only preview can point to a release without the pond endpoint.
    // Only an explicit guest response may activate the browser's guest setting.
    if (change === undefined && [401, 404].includes(response.status)) {
      const memberUI = window.NNMemberUI;
      if (memberUI && (typeof memberUI.ready === 'function' || typeof memberUI.getState === 'function')) {
        const uiState = typeof memberUI.ready === 'function' ? await memberUI.ready() : memberUI.getState();
        if (uiState && uiState.loaded && uiState.ok !== false && uiState.logged_in === false) {
          return { memberId: 'guest', enabled: guestConsent() };
        }
      } else {
        const me = await fetch('/api/member/me', options);
        if (me.ok && (await me.json()).logged_in === false) return { memberId: 'guest', enabled: guestConsent() };
      }
    }
    if (!response.ok) throw Object.assign(Error('Preference unavailable'), { status: response.status });
    const state = await response.json();
    if (change === undefined && state.memberId === null && state.enabled === false) {
      return { memberId: 'guest', enabled: guestConsent() };
    }
    if (!Number.isSafeInteger(state.memberId) || state.memberId < 1 || typeof state.enabled !== 'boolean' ||
        (change !== undefined && (state.memberId !== account || state.enabled !== change))) {
      throw Error('Unexpected preference');
    }
    return state;
  }

  function applyConsent(owner, enabled) {
    if (account !== owner || allowed !== enabled) {
      cancel();
      report = null;
      failed = false;
      due = 0;
    }
    account = owner;
    allowed = enabled;
  }

  async function confirmConsent(manual = false, change) {
    if (saving !== null || (document.hidden && change === undefined)) return;
    const previousAccount = account;
    let recheck = false;
    checking?.abort();
    const controller = new AbortController();
    checking = controller;
    const timeout = setTimeout(() => controller.abort(), 8000);
    clearTimeout(timer);
    if (change !== undefined) {
      saving = change;
      if (!change) {
        applyConsent(account, false);
        markRevocation(account, true);
      }
    }
    render(false);
    try {
      const state = await preference(controller.signal, change);
      if (checking !== controller) return;
      const owner = state.memberId;
      if (owner !== account || owner !== 'guest') consentError = '';
      if (!state.enabled && needsRevocation(owner)) markRevocation(owner, false);
      applyConsent(owner, state.enabled && !needsRevocation(owner));
      if (change !== undefined) channel?.postMessage('refresh');
    } catch (error) {
      if (checking !== controller) return;
      if (change !== undefined && error.status === 409) {
        // The write was rejected. Never retry it on the new account.
        if (!change) markRevocation(previousAccount, false);
        applyConsent(null, false);
        consentError = '';
        recheck = true;
      } else if (change === false) {
        applyConsent(account, false);
      } else {
        applyConsent(null, false);
        consentError = change === true ? '无法确认开关是否已保存，请重试。' : '暂时无法确认账户，已暂停同步。请稍后重试。';
      }
    } finally {
      clearTimeout(timeout);
      if (checking === controller) {
        checking = null;
        saving = null;
        render(!dialog.open || manual);
        if (recheck) confirmConsent();
        else {
          if (allowed && !preview && Date.now() >= due) sync(manual);
          scheduleRefresh();
        }
      }
    }
  }

  function localTime(time, timeZone) {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone, month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    }).formatToParts(time);
    const get = type => parts.find(p => p.type === type).value;
    return { month: Number(get('month')), hour: Number(get('hour')), text: get('hour') + ':' + get('minute') };
  }

  function weatherCode(code) {
    if ([71, 73, 75, 77, 85, 86].includes(code)) return 'snow';
    if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99].includes(code)) return 'rain';
    if ([2, 3, 45, 48].includes(code)) return 'cloud';
    if (code === 0 || code === 1) return 'sun';
    throw Error('Unknown weather code');
  }

  function automatic(now, clock) {
    const month = clock.month + (report && report.south ? 6 : 0);
    const season = ['winter', 'spring', 'summer', 'autumn'][Math.floor(month / 3) % 4];
    let daylight = clock.hour >= 6 && clock.hour < 18;
    if (report) {
      // Unix timestamps avoid ambiguous local times on daylight saving transitions.
      daylight = report.sun.length ? report.sun.some(([rise, set]) => now >= rise && now < set) : report.day;
    }
    return { season, period: daylight ? 'day' : 'night', weather: report ? report.weather : 'sun' };
  }

  function render(resetFields) {
    const now = Date.now();
    if (report && Math.abs(now - report.time) > 60 * minute) report = null;
    const clock = localTime(now, report?.zone);
    const sky = preview || automatic(now, clock);
    if (Object.keys(sky).some(key => scene.dataset[key] !== sky[key])) {
      Object.assign(scene.dataset, sky);
      scene.dispatchEvent(new Event('ly-sky-change'));
    }
    const name = seasons[sky.season] + (sky.period === 'day' ? '日' : '夜') + ' · ' + skies[sky.weather];
    const label = document.querySelector('.ly-sky-trigger b');
    const summary = (preview ? '预览 ' : report ? '' : '默认 ') + name;
    const climate = label?.closest('#climate');
    if (climate) {
      climate.dataset.period = sky.period;
      climate.dataset.weather = sky.weather;
    }
    const caption = climate ? name : summary;
    if (label && label.textContent !== caption) label.textContent = caption;
    field('Now').textContent = summary + (report && !preview ? '  ' + report.temp + '°C' : '');
    field('Time').textContent = preview ? '手动预览' : (report ? report.city : '设备时间') + '  ' + clock.text;
    const fallback = '按设备时间和北半球季节显示晴天，06:00 至 18:00 为白天。';
    let status = report ? '当地天气数据时间 ' + localTime(report.time, report.zone).text + '，昼夜跟随当地日出日落。' : fallback;
    if (request) status = '正在同步 IP 属地和当地天气…';
    else if (failed) status = '同步失败，稍后自动重试。' + (report ? '暂用上次数据。' : '') + status;
    else if (!allowed) status = '持续同步未开启。' + status;
    if (preview) status = '正在预览，恢复自动后将跟随' + (allowed ? '当地天气。' : '设备时间。');
    if (field('Status').textContent !== status) field('Status').textContent = status;
    const pending = needsRevocation(account);
    field('Consent').checked = saving ?? allowed;
    field('ConsentState').textContent = saving !== null ? '保存中' : allowed ? '已开启' : '未开启';
    field('Consent').disabled = account === null || saving !== null || pending || (!!checking && !allowed);
    let note = account === 'guest' ? '游客模式下，本浏览器会记住开关。' : '开关随水友账户跨设备同步，各设备按自己的公网 IP 获取天气。';
    if (account === null) note = '正在确认账户…';
    if (consentError) note = consentError;
    if (pending && saving === null) note = '本机已暂停，账户关闭操作未确认。请重试关闭。';
    if (field('ConsentText').textContent !== note) field('ConsentText').textContent = note;
    field('Sync').textContent = saving !== null ? '保存中…' : pending ? '重试关闭' :
      account === null ? '重试' : request ? '同步中…' : '立即同步';
    field('Sync').disabled = !!checking || !!request || (!pending && account !== null && (!!preview || !allowed));
    field('Auto').disabled = !preview;
    if (resetFields) {
      field('Period').value = sky.period;
      field('Season').value = sky.season;
      field('Weather').value = sky.weather;
    }
  }

  async function json(url, signal) {
    const response = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', redirect: 'error' });
    if (!response.ok) throw Error('Service unavailable');
    return response.json();
  }

  async function locate(signal) {
    const geo = await json('https://get.geojs.io/v1/ip/geo.json', signal);
    const lat = Number.parseFloat(geo.latitude), lon = Number.parseFloat(geo.longitude);
    if (!geo.ip || !(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) throw Error('No location');
    return {
      latitude: lat.toFixed(1), longitude: lon.toFixed(1), south: lat < 0,
      city: String(geo.city || geo.region || geo.country || '当地时间').slice(0, 40)
    };
  }

  async function sync(manual = false) {
    if (!allowed || checking || request || document.hidden || preview) return;
    const controller = new AbortController();
    request = controller;
    const timeout = setTimeout(() => controller.abort(), 14000);
    render(false);
    try {
      const place = await locate(controller.signal);
      if (request !== controller) return;
      const query = new URLSearchParams({
        latitude: place.latitude, longitude: place.longitude, timezone: 'auto',
        current: 'temperature_2m,weather_code,is_day', daily: 'sunrise,sunset',
        timeformat: 'unixtime', forecast_days: '2'
      });
      const data = await json('https://api.open-meteo.com/v1/forecast?' + query, controller.signal);
      if (request !== controller) return;
      const c = data.current, time = c.time * 1000;
      if (!data.timezone || !Number.isFinite(c.temperature_2m) || ![0, 1].includes(c.is_day) ||
          !(Math.abs(Date.now() - time) < 60 * minute)) throw Error('Invalid weather report');
      localTime(time, data.timezone);
      const sun = data.daily.sunrise.map((rise, i) => [rise * 1000, data.daily.sunset[i] * 1000])
        .filter(([rise, set]) => rise > 0 && set > rise);
      report = {
        time, city: place.city, south: place.south, zone: data.timezone, sun, day: !!c.is_day,
        weather: weatherCode(c.weather_code), temp: Math.round(c.temperature_2m)
      };
      failed = false;
    } catch (_) {
      if (request === controller) failed = true;
    } finally {
      clearTimeout(timeout);
      if (request === controller) {
        request = null;
        due = Date.now() + (failed ? 5 : 15) * minute;
        // Keep any pending preview selections intact during automatic updates.
        render(manual || !dialog.open);
        scheduleRefresh();
      }
    }
  }

  function cancel() {
    request?.abort();
    request = null;
  }

  function scheduleRefresh() {
    clearTimeout(timer);
    if (document.hidden) return;
    const now = Date.now();
    const nextSync = allowed && !request && !preview && due > now ? due - now : Infinity;
    timer = setTimeout(refresh, Math.min(CONSENT_POLL_MS, nextSync));
  }

  function refresh() {
    if (document.hidden) return;
    render(false);
    // Recheck open member pages on the relaxed 5-minute poll boundary and before every weather request.
    if (account !== 'guest' || (allowed && !preview && !request && Date.now() >= due)) confirmConsent();
    else scheduleRefresh();
  }

  field('Consent').onchange = () => {
    const enabled = field('Consent').checked;
    if (account === null || saving !== null) return;
    preview = null;
    consentError = '';
    if (account !== 'guest') {
      confirmConsent(true, enabled);
      return;
    }
    checking?.abort();
    checking = null;
    try {
      if (enabled) localStorage.setItem(guestKey, 'granted');
      else localStorage.removeItem(guestKey);
      guestBlocked = false;
    } catch (_) {
      guestBlocked = true;
      consentError = enabled ? '浏览器无法保存开关，未开启同步。' : '已停止同步。浏览器无法移除授权，请清除本站数据。';
    }
    applyConsent(account, enabled && guestConsent());
    render(true);
    if (allowed) confirmConsent(true);
    else scheduleRefresh();
  };
  field('Sync').onclick = () => {
    due = 0;
    confirmConsent(true, needsRevocation(account) ? false : undefined);
  };
  field('Preview').onclick = () => {
    cancel();
    preview = { season: field('Season').value, period: field('Period').value, weather: field('Weather').value };
    render(false);
    dialog.close();
  };
  field('Auto').onclick = () => {
    preview = null;
    refresh();
    dialog.close();
  };
  function resume() {
    if (!document.hidden) confirmConsent();
    else {
      clearTimeout(timer);
      cancel();
    }
  }
  function onVisibilityChange() {
    if (document.hidden) {
      clearTimeout(timer);
      cancel();
      return;
    }
    const now = Date.now();
    if (now - lastVisRefreshAt < VIS_COOLDOWN_MS) {
      scheduleRefresh();
      return;
    }
    lastVisRefreshAt = now;
    confirmConsent();
  }
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('nn-member-change', resume);
  window.addEventListener('online', () => { due = 0; resume(); });
  window.addEventListener('pagehide', () => {
    clearTimeout(timer);
    cancel();
    preview = null;
    if (saving !== null) return; // Allow a keepalive write to finish on navigation.
    checking?.abort();
    checking = null;
    applyConsent(null, false);
  });
  window.addEventListener('pageshow', event => { if (event.persisted) resume(); });
  channel?.addEventListener('message', resume);
  window.addEventListener('storage', event => {
    if (event.key !== null && event.key !== guestKey && event.key !== retryKey(account)) return;
    if ((account === 'guest' && !guestConsent()) || needsRevocation(account)) {
      applyConsent(account, false);
      render(false);
    }
    resume();
  });
  window.LyWeather = {
    bind(button) {
      button.onclick = () => { render(true); dialog.showModal(); };
      render(false);
    }
  };
  // pond.js reads the scene synchronously, even in a background tab.
  render(false);
  resume();
})();
