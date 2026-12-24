    aCleanup();
    const home = state.route === 'home';
    const next = document.createElement('template');
    next.innerHTML = home ? renderHome(d) : aPage(d, M);
    const previous = [...view.children];
    const dest = next.content.querySelector('[data-photo-tow-layer]');
    view.append(next.content);
    if (carried && dest) {
      if (dest.parentNode.moveBefore) dest.parentNode.moveBefore(carried, dest);
      else dest.before(carried);
      dest.remove();
      setPhotoTowPause('focus', false);
      setPhotoTowPause('hover', false);
    }
    previous.forEach(n => n.remove());
    if (home) syncHomeLiveCard(d);
    else aMount(d, M);
    const weatherButton = view.querySelector('.ly-sky-trigger');
    if (weatherButton && window.LyWeather) window.LyWeather.bind(weatherButton);
    if (window.LyPondScene) window.LyPondScene.setMode('home');
    if (!carried) startReflectionCarousel(d);
    liveEl.classList.remove('is-on');
    liveEl.innerHTML = '<span>本地预览</span>';
    if (home) {
      document.title = '鲤鱼炫 · 蓝色鱼塘 · A 版预览';
      const status = view.querySelector('.ly-live-state');
      if (status) status.textContent = '快照 · ' + status.textContent;
    }
