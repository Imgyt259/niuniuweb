/* 乔乔首页进入语音
 * ------------------------------------------------------------------
 * 打开 /stars/qiaoqiao/ 页面时播放一次 assets/audio/entry-voice.mp3。
 * 受右上角声音开关（window.QiaoSound）控制：关闭时不播放，播放中途关闭会立即停掉。
 * 浏览器默认禁止「无交互自动播放」：能自动播就直接播；
 * 被拦截时，等用户第一次点击 / 按键 / 滚动页面再播放（只播一次）。
 * 想换音频：替换 assets/audio/entry-voice.mp3；想临时停用：注释掉 index.html 里引用本文件的脚本标签。
 */
(() => {
  'use strict';

  const SRC = '/stars/qiaoqiao/assets/audio/entry-voice.mp3';
  const VOLUME = 0.8; // 0~1，可按需调整音量
  const GESTURES = ['click', 'keydown', 'scroll'];

  let audio = null;
  let played = false;
  let armed = false;

  const soundOn = () => !window.QiaoSound || window.QiaoSound.isOn();

  try {
    audio = new Audio(SRC);
    audio.preload = 'none';
    audio.volume = VOLUME;
  } catch (e) {
    return;
  }

  function clearGesture() {
    if (!armed) return;
    armed = false;
    GESTURES.forEach((name) => window.removeEventListener(name, play));
  }

  function armGesture() {
    if (armed || played) return;
    armed = true;
    GESTURES.forEach((name) => window.addEventListener(name, play, { passive: true }));
  }

  function stop() {
    try {
      audio.pause();
      audio.currentTime = 0;
    } catch (e) {}
  }

  function play() {
    if (!soundOn()) {
      clearGesture();
      return Promise.resolve(false);
    }
    if (played || !audio) return Promise.resolve(false);
    clearGesture();
    try {
      const p = audio.play();
      if (p && typeof p.then === 'function') {
        return p.then(
          () => { played = true; return true; },
          () => { armGesture(); return false; },
        );
      }
      played = true;
      return Promise.resolve(true);
    } catch (e) {
      armGesture();
      return Promise.resolve(false);
    }
  }

  function start() {
    if (!soundOn()) return;
    play();
  }

  // 开关切换：关掉时立即停止入场语音并取消待触发的播放
  if (window.QiaoSound && typeof window.QiaoSound.onChange === 'function') {
    window.QiaoSound.onChange((isOn) => {
      if (!isOn) {
        clearGesture();
        stop();
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }

  window.QiaoEntryVoice = { play, stop };
})();
