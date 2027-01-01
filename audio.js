'use strict';

(function (root) {
  let ctx = null;
  let muted = false;
  let bgmTimer = 0;
  let bgmStep = 0;
  // Crisp minimalist 8-bit puzzle arpeggio BGM
  const BGM_LEAD = [392, 0, 494, 587, 659, 0, 587, 494, 330, 0, 440, 523, 587, 0, 523, 0];
  const BGM_BASS = [196, 0, 196, 0, 165, 0, 165, 0, 147, 0, 147, 0, 196, 0, 147, 0];

  function ensureContext() {
    if (muted) return null;
    if (!ctx && typeof AudioContext !== 'undefined') {
      try { ctx = new AudioContext(); } catch { return null; }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, dur, type = 'triangle', gainVal = 0.07, endFreq = null, delay = 0) {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  function startBgm() {
    if (muted || bgmTimer || typeof setInterval !== 'function') return;
    bgmTimer = setInterval(() => {
      if (muted || (typeof document !== 'undefined' && document.hidden)) return;
      const ac = ensureContext();
      if (!ac) return;
      const idx = bgmStep % BGM_LEAD.length;
      if (BGM_LEAD[idx]) tone(BGM_LEAD[idx], 0.14, 'triangle', 0.02);
      if (BGM_BASS[idx]) tone(BGM_BASS[idx], 0.16, 'sine', 0.024);
      bgmStep = (bgmStep + 1) % BGM_LEAD.length;
    }, 220);
  }
  function stopBgm() {
    if (bgmTimer) clearInterval(bgmTimer);
    bgmTimer = 0;
  }

  const api = {
    setMuted(val) { muted = Boolean(val); if (muted) stopBgm(); },
    unlock() { ensureContext(); startBgm(); },
    slide() { tone(280, 0.035, 'triangle', 0.05, 340); },
    merge(gained = 4) {
      const p = Math.min(1100, 320 + Math.log2(Math.max(2, gained)) * 68);
      tone(p, 0.06, 'square', 0.06, p * 1.25);
    },
    win() {
      tone(523, 0.08, 'square', 0.07, null, 0);
      tone(659, 0.08, 'square', 0.07, null, 0.08);
      tone(784, 0.08, 'square', 0.07, null, 0.16);
      tone(1046, 0.2, 'square', 0.08, null, 0.24);
    },
    gameover() { tone(240, 0.16, 'sawtooth', 0.07, 130); },
    release() {
      stopBgm();
      if (!ctx) return;
      try {
        if (typeof ctx.close === 'function') ctx.close().catch(() => {});
        else if (typeof ctx.suspend === 'function') ctx.suspend().catch(() => {});
      } catch {}
      ctx = null;
    }
  };

  if (typeof root.addEventListener === 'function') {
    root.addEventListener('pagehide', () => api.release());
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Tile2048Audio = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
