// 花生米大战僵尸 · 轻量 Web Audio 合成音效引擎（零外部音频依赖）

export function createSfxEngine(getSettings) {
  let ctx = null;

  function ensureContext() {
    const { sfxEnabled, sfxVolume } = getSettings();
    if (!sfxEnabled || sfxVolume <= 0) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone({
    freq = 440,
    endFreq = freq,
    duration = 0.12,
    type = 'sine',
    gain = 0.22,
    delay = 0,
  }) {
    const c = ensureContext();
    if (!c) return;
    const vol = Math.max(0, Math.min(1, getSettings().sfxVolume ?? 0.65));
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + duration);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain * vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  return {
    playUi() {
      tone({ freq: 520, endFreq: 660, duration: 0.07, type: 'triangle', gain: 0.18 });
    },
    playPlant() {
      tone({ freq: 180, endFreq: 110, duration: 0.09, type: 'triangle', gain: 0.28 });
      tone({ freq: 340, endFreq: 520, duration: 0.11, type: 'sine', gain: 0.18, delay: 0.04 });
    },
    playDew() {
      tone({ freq: 660, endFreq: 880, duration: 0.12, type: 'sine', gain: 0.22 });
      tone({ freq: 990, endFreq: 1320, duration: 0.16, type: 'sine', gain: 0.2, delay: 0.06 });
    },
    playShoot(kind = 'orb') {
      if (kind === 'star') {
        tone({ freq: 720, endFreq: 480, duration: 0.07, type: 'triangle', gain: 0.1 });
      } else if (kind === 'note') {
        tone({ freq: 587, endFreq: 784, duration: 0.1, type: 'sine', gain: 0.12 });
      } else {
        tone({ freq: 420, endFreq: 260, duration: 0.065, type: 'sine', gain: 0.1 });
      }
    },
    playHit() {
      tone({ freq: 190, endFreq: 95, duration: 0.055, type: 'square', gain: 0.06 });
    },
    playChomp() {
      tone({ freq: 145, endFreq: 72, duration: 0.08, type: 'triangle', gain: 0.14 });
      tone({ freq: 220, endFreq: 115, duration: 0.05, type: 'square', gain: 0.05, delay: 0.03 });
    },
    playShovel() {
      tone({ freq: 310, endFreq: 140, duration: 0.11, type: 'sawtooth', gain: 0.14 });
    },
    playBoom() {
      tone({ freq: 150, endFreq: 42, duration: 0.32, type: 'sawtooth', gain: 0.3 });
      tone({ freq: 95, endFreq: 38, duration: 0.36, type: 'triangle', gain: 0.28, delay: 0.03 });
    },
    playResult(win) {
      if (win) {
        [523, 659, 784, 1046].forEach((f, i) =>
          tone({ freq: f, duration: 0.18, type: 'triangle', gain: 0.24, delay: i * 0.1 })
        );
      } else {
        [330, 294, 247, 196].forEach((f, i) =>
          tone({ freq: f, duration: 0.22, type: 'sawtooth', gain: 0.16, delay: i * 0.13 })
        );
      }
    },
    close() {
      if (!ctx) return;
      const toClose = ctx;
      ctx = null;
      try { toClose.close?.().catch?.(() => {}); } catch {}
    },
  };
}
