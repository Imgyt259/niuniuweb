// 生产站的图片策略允许 data:，音频策略只允许同源资源。用户选择的文件始终留在本机。
window.HuashengmiMedia = (() => {
  'use strict';

  function imageData(file) {
    return new Promise((resolve, reject) => {
      if (!/^image\/(png|jpeg|webp|gif|avif)$/i.test(file.type)) {
        reject(new Error('请选择浏览器支持的图片文件'));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reader.onabort = () => reject(new Error('读取图片失败，请重新选择'));
      reader.readAsDataURL(file);
    });
  }

  // 留声机与语音盒共用原有数据库。事务完成后才向用户报告成功。
  async function transaction(mode, operation) {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('hm_local_audio_db_v1', 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('items')) {
          req.result.createObjectStore('items', { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction('items', mode);
        const req = operation(tx.objectStore('items'));
        tx.oncomplete = () => resolve(req.result);
        tx.onabort = tx.onerror = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  }

  async function listAudio(kind) {
    try {
      const all = await transaction('readonly', store => store.getAll());
      return all.filter(r => r?.kind === kind && r.blob instanceof Blob);
    } catch {
      // 隐私模式可能禁止持久化。内置的歌单、语音仍可播放。
      return [];
    }
  }

  function saveAudio(record) {
    if (!record.blob?.size || (record.blob.type && !record.blob.type.startsWith('audio/'))) {
      throw new Error('请选择有效音频');
    }
    return transaction('readwrite', store => store.put(record));
  }

  function deleteAudio(id) {
    return transaction('readwrite', store => store.delete(id));
  }

  // 站内曲目使用原生流式播放。只在用户点击本机文件后解码，避免为所有收藏创建常驻 URL。
  let context;
  function player(media) {
    if (!(media instanceof Blob)) return new Audio(media);
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) throw new Error('浏览器不支持本机音频');
    context ||= new AudioCtx();
    const gain = context.createGain();
    let source, decoded, started = 0, offset = 0, version = 0;
    return {
      onended: null,
      set volume(value) { gain.gain.value = value; },
      pause() {
        version++;
        if (!source) return;
        offset += Math.max(0, context.currentTime - started);
        source.onended = null;
        try { source.stop(); } catch {}
        try { gain.disconnect(); } catch {}
        source = null;
      },
      async play() {
        if (source) return;
        const next = ++version;
        if (context.state !== 'running') await context.resume();
        decoded ||= media.arrayBuffer()
          .then(buf => context.decodeAudioData(buf))
          .catch(err => { decoded = null; throw err; });
        const buffer = await decoded;
        if (next !== version) return;
        if (!buffer || !(buffer.duration > 0)) {
          throw new Error('音频文件为空或时长异常，无法播放');
        }
        source = context.createBufferSource();
        source.buffer = buffer;
        source.connect(gain);
        gain.connect(context.destination);
        source.onended = () => {
          try { gain.disconnect(); } catch {}
          source = null;
          offset = 0;
          this.onended?.();
        };
        started = context.currentTime;
        source.start(0, offset % buffer.duration);
      }
    };
  }

  return { imageData, listAudio, saveAudio, deleteAudio, player };
})();
