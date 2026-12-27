/* 花生米的练舞室 · 原声语音盒（按需懒加载模块） */
window.HuashengmiStudio?._register('voice', ctx => {
  'use strict';
  const { notifyToast, playApi, cfg, media } = ctx;
  let syncApprovedVoicesFn = () => {};
  let updateConfigFn = () => {};

  function setupSoundboard() {
    const dlg = document.getElementById('voiceDialog');
    const grid = document.getElementById('vcGrid');
    const catsEl = document.getElementById('vcCatPills');
    const queueItemsEl = document.getElementById('vcQueueItems');
    if (!dlg || !grid || !catsEl) return;

    let baseClips = Array.isArray(cfg.voiceClips) ? cfg.voiceClips.slice() : [];
    let baseBiliClips = Array.isArray(cfg.voiceBiliClips) ? cfg.voiceBiliClips.slice() : [];
    let approvedVoiceClips = [];
    let approvedVoiceBili = [];
    let localVoices = [];
    let activeCat = '全部';
    let queue = [];
    const activeAudios = new Set();
    let queueVersion = 0;
    let pendingLocalFile = null;

    function safeBiliUrl(raw) {
      const text = String(raw || '').trim();
      if (!text || /[\\\u0000-\u001f]/.test(text)) return '';
      try {
        const u = new URL(text);
        if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
        if (u.username || u.password) return '';
        const host = u.hostname.toLowerCase();
        if (host === 'b23.tv' || host === 'bilibili.com' || host.endsWith('.bilibili.com')) return u.href;
        return '';
      } catch { return ''; }
    }

    function safeSameOriginAudioUrl(raw) {
      const text = String(raw || '').trim();
      if (!text || /[\\\u0000-\u001f]/.test(text)) return '';
      try {
        const u = new URL(text, location.href);
        if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
        if (u.username || u.password) return '';
        if (u.origin !== location.origin) return '';
        return text;
      } catch { return ''; }
    }

    const getAllClips = () => baseClips.concat(approvedVoiceClips);
    const getBiliVoiceClips = () => {
      const seen = new Set();
      const out = [];
      baseBiliClips.concat(approvedVoiceBili).forEach(item => {
        const url = safeBiliUrl(item?.url);
        if (!url || seen.has(url)) return;
        seen.add(url);
        out.push(Object.assign({}, item, { url }));
      });
      return out;
    };

    function stopAll() {
      queueVersion++;
      for (const stop of activeAudios) stop();
    }

    function playClip(clip, inQueue = false) {
      if (!inQueue && !document.getElementById('vcOverlapCheck')?.checked) stopAll();
      playApi?.say?.(clip.emoji + ' 「' + clip.label + '」', 3000);
      return new Promise(resolve => {
        let audio;
        const finish = () => {
          activeAudios.delete(stop);
          resolve();
        };
        const stop = () => {
          audio?.pause();
          finish();
        };
        const failed = () => {
          if (!activeAudios.has(stop)) return;
          notifyToast('「' + clip.label + '」无法播放，请检查音频格式或重试。');
          finish();
        };
        activeAudios.add(stop);
        try {
          audio = media.player(clip.audio);
          audio.volume = 0.85;
          audio.onended = finish;
          audio.onerror = failed;
          audio.play().catch(failed);
        } catch { failed(); }
      });
    }

    function renderQueue() {
      if (!queue.length) {
        queueItemsEl.textContent = '暂无队列，点任意语音按钮旁的「+」拼出专属抽象连招～';
        return;
      }
      queueItemsEl.textContent = '';
      queue.forEach((c, i) => {
        const sp = document.createElement('span');
        sp.className = 'vc-q-chip';
        sp.textContent = `${i + 1}. ${c.emoji} ${c.label}`;
        queueItemsEl.append(sp);
      });
    }

    function makeVoiceItem(c, local = false) {
      const wrap = document.createElement('div');
      wrap.className = 'vc-btn-wrap';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'vc-play-btn';
      btn.textContent = `${c.emoji || '🎙️'} ${c.label}` + (c.author ? ` · @${c.author}` : '') + (local ? '（本机）' : '');
      btn.addEventListener('click', () => {
        btn.classList.add('is-ring');
        setTimeout(() => btn.classList.remove('is-ring'), 160);
        playClip(c);
      });
      const add = document.createElement('button');
      add.type = 'button';
      add.className = 'vc-add-q';
      add.title = '加入拼句连播队列';
      add.textContent = '+';
      add.addEventListener('click', () => {
        if (queue.length >= 8) { notifyToast('拼句队列最多 8 句哦～'); return; }
        queue.push(c);
        renderQueue();
      });
      wrap.append(btn, add);
      if (local) {
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'vc-add-q';
        del.style.cssText = 'background:#ffe4e8;color:#b42843';
        del.title = '删除这条本机语音';
        del.textContent = '×';
        del.addEventListener('click', async () => {
          del.disabled = true;
          try {
            await media.deleteAudio(c.id);
            stopAll();
            localVoices = localVoices.filter(x => x.id !== c.id);
            queue = queue.filter(item => item.id !== c.id);
            renderQueue();
            renderLocalGrid();
            notifyToast('已从本机移除「' + c.label + '」');
          } catch {
            del.disabled = false;
            notifyToast('移除失败，请检查浏览器存储权限');
          }
        });
        wrap.append(del);
      }
      return wrap;
    }

    function renderGrid() {
      grid.textContent = '';
      const clips = getAllClips();
      const list = activeCat === '全部' ? clips : clips.filter(c => c.cat === activeCat);
      if (!list.length) {
        const empty = document.createElement('div');
        empty.style.cssText = 'font-size:12.5px;color:var(--muted);padding:8px 2px';
        empty.textContent = '该分类暂无语音，可以导入本地音频试听。';
        grid.append(empty);
        return;
      }
      list.forEach(c => grid.append(makeVoiceItem(c)));
    }

    function renderLocalGrid() {
      const box = document.getElementById('vcPendingBox');
      const pGrid = document.getElementById('vcPendingGrid');
      if (!box || !pGrid) return;
      box.hidden = !localVoices.length;
      pGrid.textContent = '';
      localVoices.forEach(c => pGrid.append(makeVoiceItem(c, true)));
    }

    function renderBiliGrid() {
      const box = document.getElementById('vcBiliBox');
      const bGrid = document.getElementById('vcBiliGrid');
      if (!box || !bGrid) return;
      const all = getBiliVoiceClips();
      const list = activeCat === '全部' ? all : all.filter(c => c.cat === activeCat);
      box.hidden = !list.length;
      bGrid.textContent = '';
      list.forEach(c => {
        const a = document.createElement('a');
        a.className = 'vc-bili-item';
        a.href = c.url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        const meta = document.createElement('span');
        meta.className = 'vc-bili-meta';
        const titleEl = document.createElement('span');
        titleEl.textContent = `${c.emoji || '📺'} ${c.label}`;
        const subEl = document.createElement('small');
        subEl.textContent = (c.cat || '原声应援') + (c.author ? ` · @${c.author}` : '');
        meta.append(titleEl, subEl);
        const badge = document.createElement('span');
        badge.className = 'vc-bili-badge';
        badge.textContent = '去 B 站听 ↗';
        a.append(meta, badge);
        bGrid.append(a);
      });
    }

    function renderCats() {
      const clips = getAllClips().concat(getBiliVoiceClips());
      const cats = ['全部', ...new Set(clips.map(c => c.cat || '原声应援'))];
      if (!cats.includes(activeCat)) activeCat = '全部';
      catsEl.textContent = '';
      cats.forEach(cat => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = cat;
        if (cat === activeCat) b.classList.add('is-on');
        b.addEventListener('click', () => {
          activeCat = cat;
          catsEl.querySelectorAll('button').forEach(x => x.classList.toggle('is-on', x === b));
          renderGrid();
          renderBiliGrid();
        });
        catsEl.append(b);
      });
    }

    syncApprovedVoicesFn = list => {
      if (!Array.isArray(list)) return;
      approvedVoiceClips = [];
      approvedVoiceBili = [];
      const seenBili = new Set();
      const seenAudio = new Set();
      list
        .filter(c => c && c.url && (c.featured == null || Number(c.featured) === 1))
        .forEach(c => {
          const rawTags = String(c.tags || '');
          const tagParts = rawTags.split('|').map(s => s.trim()).filter(Boolean);
          const cat = tagParts.find(t => !/^(voice-clip|voice-link|bili)$/i.test(t)) || '原声应援';
          const label = String(c.title || '粉丝投稿语音')
            .replace(/^\[语音投稿\]\s*/, '')
            .replace(/^\[语音\]\s*/, '')
            .trim();
          const biliHref = safeBiliUrl(c.url);
          if (biliHref || /\bbili\b|voice-link/i.test(rawTags)) {
            if (!biliHref || seenBili.has(biliHref)) return;
            seenBili.add(biliHref);
            approvedVoiceBili.push({
              id: 'vb-ap-' + c.id,
              cat,
              label,
              emoji: '📺',
              url: biliHref,
              author: c.author_nick || ''
            });
          } else {
            const audioUrl = safeSameOriginAudioUrl(c.url);
            if (!audioUrl || seenAudio.has(audioUrl)) return;
            seenAudio.add(audioUrl);
            approvedVoiceClips.push({
              id: 'v-ap-' + c.id,
              cat,
              label,
              emoji: '🎙️',
              audio: audioUrl,
              author: c.author_nick || ''
            });
          }
        });
      renderCats();
      renderGrid();
      renderBiliGrid();
    };

    const submitToggle = document.getElementById('vcSubmitToggle');
    const submitForm = document.getElementById('vcSubmitForm');
    const submitCancel = document.getElementById('vcSubmitCancel');
    const biliSubmitToggle = document.getElementById('vcBiliSubmitToggle');
    const biliSubmitForm = document.getElementById('vcBiliSubmitForm');
    const biliSubmitCancel = document.getElementById('vcBiliSubmitCancel');
    const biliSubmitBtn = document.getElementById('vcBiliSubmitBtn');
    const localFileInp = document.getElementById('vcLocalAudioFile');
    const localFileTip = document.getElementById('vcLocalFileTip');
    const submitBtn = document.getElementById('vcSubmitBtn');

    media.listAudio('voice').then(recs => {
      if (!recs.length) return;
      recs.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      localVoices = recs.map(r => ({
        id: r.id,
        cat: r.cat || '原声应援',
        label: r.label,
        emoji: '🎙️',
        audio: r.blob,
        author: r.nick || ''
      }));
      renderLocalGrid();
    });

    submitToggle?.addEventListener('click', () => {
      if (!submitForm) return;
      submitForm.hidden = !submitForm.hidden;
      if (!submitForm.hidden && biliSubmitForm) biliSubmitForm.hidden = true;
    });
    submitCancel?.addEventListener('click', () => {
      if (submitForm) submitForm.hidden = true;
    });
    biliSubmitToggle?.addEventListener('click', () => {
      if (!biliSubmitForm) return;
      biliSubmitForm.hidden = !biliSubmitForm.hidden;
      if (!biliSubmitForm.hidden && submitForm) submitForm.hidden = true;
    });
    biliSubmitCancel?.addEventListener('click', () => {
      if (biliSubmitForm) biliSubmitForm.hidden = true;
    });
    biliSubmitForm?.addEventListener('submit', async e => {
      e.preventDefault();
      if (biliSubmitBtn?.disabled) return;
      const fd = new FormData(biliSubmitForm);
      const label = String(fd.get('label') || '').trim();
      const nick = String(fd.get('nick') || '').trim();
      const cat = String(fd.get('cat') || '原声应援').trim();
      const rawUrl = String(fd.get('url') || '').trim();
      const url = safeBiliUrl(rawUrl);
      if (!label) { notifyToast('请填写语音标题～'); return; }
      if (!url) { notifyToast('请填写有效的 B 站视频链接（bilibili.com 或 b23.tv）'); return; }
      if (biliSubmitBtn) { biliSubmitBtn.disabled = true; biliSubmitBtn.textContent = '提交中…'; }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      try {
        const res = await fetch('/api/cosmos/submit/clip', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            star_slug: 'huashengmi',
            title: '[语音] ' + label,
            url,
            tags: 'voice-clip|bili|' + cat,
            author_nick: nick || '热心米崽'
          })
        });
        const j = await res.json().catch(() => ({}));
        if (res.status === 409) {
          throw new Error('该 B 站 BV 号已在站内切片库中（含同视频其他分 P）。如需归入语音盒或补充多 P，请联系站长在后台直接标记～');
        }
        if (!res.ok) throw new Error(j.error || '提交失败，请稍后重试');
        biliSubmitForm.reset();
        biliSubmitForm.hidden = true;
        notifyToast('📺 已公开提交为切片！管理员精选后即可收入本页语音盒～');
      } catch (err) {
        notifyToast(err?.name === 'AbortError' ? '提交超时，请刷新确认后再试' : (err.message || '提交失败，请稍后重试'));
      } finally {
        clearTimeout(timer);
        if (biliSubmitBtn) { biliSubmitBtn.disabled = false; biliSubmitBtn.textContent = '公开提交'; }
      }
    });
    localFileInp?.addEventListener('change', e => {
      const f = e.target.files?.[0] || null;
      pendingLocalFile = f;
      const labelInp = submitForm?.querySelector('input[name="label"]');
      if (f && labelInp && !labelInp.value.trim()) {
        labelInp.value = f.name.replace(/\.[^.]+$/, '').slice(0, 40);
      }
      if (localFileTip) {
        if (f) {
          const kb = Math.max(1, Math.round(f.size / 1024));
          localFileTip.textContent = `🎵 已选择本地音频：${f.name}（${kb} KB）`;
          localFileTip.hidden = false;
        } else {
          localFileTip.hidden = true;
        }
      }
    });

    submitForm?.addEventListener('submit', async e => {
      e.preventDefault();
      const fd = new FormData(submitForm);
      const label = String(fd.get('label') || '').trim();
      const nick = String(fd.get('nick') || '').trim();
      const cat = String(fd.get('cat') || '原声应援').trim();
      if (!label) {
        notifyToast('请填写音频名称～');
        return;
      }
      if (!pendingLocalFile) {
        notifyToast('请先点击「📂 选择本地音频」选取音频文件～');
        return;
      }

      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = '保存中…'; }
      try {
        const rec = {
          id: 'local-vc-' + Date.now(),
          kind: 'voice',
          cat,
          label,
          nick,
          fileName: pendingLocalFile.name,
          blob: pendingLocalFile,
          createdAt: Date.now()
        };
        await media.saveAudio(rec);
        localVoices.unshift({
          id: rec.id,
          cat,
          label,
          emoji: '🎙️',
          audio: rec.blob,
          author: nick
        });
        renderLocalGrid();
        notifyToast(`已将「${label}」保存到本机，点击即可试听。`);
        pendingLocalFile = null;
        submitForm.reset();
        if (localFileTip) localFileTip.hidden = true;
        submitForm.hidden = true;
      } catch {
        notifyToast('本地音频保存失败，请换一个小一点的音频文件重试～');
      } finally {
        if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = '保存到本机'; }
      }
    });

    document.getElementById('vcRandomBtn')?.addEventListener('click', () => {
      const clips = getAllClips().concat(localVoices);
      if (!clips.length) return;
      const idx = Math.floor(Math.random() * clips.length);
      playClip(clips[idx]);
    });
    document.getElementById('vcStopBtn')?.addEventListener('click', stopAll);
    dlg.addEventListener('close', stopAll);
    document.getElementById('vcClearQueueBtn')?.addEventListener('click', () => { stopAll(); queue = []; renderQueue(); });
    document.getElementById('vcPlayQueueBtn')?.addEventListener('click', async () => {
      if (!queue.length) { notifyToast('先点语音按钮右侧的「+」加入几句再连播哦～'); return; }
      stopAll();
      const version = queueVersion;
      for (const clip of queue.slice()) {
        if (version !== queueVersion) break;
        await playClip(clip, true);
      }
    });

    updateConfigFn = nextCfg => {
      if (nextCfg && typeof nextCfg === 'object') {
        baseClips = Array.isArray(nextCfg.voiceClips) ? nextCfg.voiceClips.slice() : [];
        baseBiliClips = Array.isArray(nextCfg.voiceBiliClips) ? nextCfg.voiceBiliClips.slice() : [];
        renderCats();
        renderGrid();
        renderBiliGrid();
      }
    };

    renderCats();
    renderGrid();
    renderBiliGrid();
    renderLocalGrid();
    renderQueue();
    return {
      open() {
        if (!dlg.open) dlg.showModal();
      }
    };
  }

  const handle = setupSoundboard() || {};
  return {
    open: handle.open || (() => {}),
    updateConfig: nextCfg => updateConfigFn(nextCfg),
    syncApprovedVoices: list => syncApprovedVoicesFn(list)
  };
});
