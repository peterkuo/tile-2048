'use strict';

(function () {
  const E = window.Tile2048Engine;
  const A = window.Tile2048Audio;
  if (!E || !A) return;

  const STORAGE_THEME = 'tile-2048:theme';
  const STORAGE_MUTE = 'tile-2048:mute';
  const STORAGE_BEST = 'tile-2048:best';
  const STORAGE_LANG = 'tile-2048:lang';
  const THEMES = ['geo', 'night', 'lcd'];
  const THEME_LABELS = { geo: 'GEO', night: 'DARK', lcd: 'LCD' };

  const $ = (id) => document.getElementById(id);
  const canvas = $('board');
  const ctx = canvas.getContext('2d');
  const DIALOG = document.querySelector('dialog');
  const LANG_SEL = $('language');

  const els = {
    themeToggle: $('themeToggle'),
    muteBtn: $('muteBtn'),
    iconSoundOn: $('iconSoundOn'),
    iconSoundOff: $('iconSoundOff'),
    help: $('help'),
    mScoreVal: $('mScoreVal'),
    mBestVal: $('mBestVal'),
    mMaxVal: $('mMaxVal'),
    scoreVal: $('scoreVal'),
    bestVal: $('bestVal'),
    maxVal: $('maxVal'),
    movesVal: $('movesVal'),
    undoBtn: $('undoBtn'),
    resetBtn: $('resetBtn'),
    share: $('share'),
    resultOverlay: $('resultOverlay'),
    resultTitle: $('resultTitle'),
    finalScoreVal: $('finalScoreVal'),
    finalMaxVal: $('finalMaxVal'),
    continueBtn: $('continueBtn'),
    playAgainBtn: $('playAgainBtn'),
    toast: $('toast')
  };

  let activeLang = 'en';
  let theme = 'geo';
  let muted = false;
  let bestScore = 0;
  let runCounter = 1;
  let state = null;
  let touchStart = null;
  let toastTimer = 0;

  function readStorage(key, fallback) {
    try { const v = localStorage.getItem(key); return v == null ? fallback : v; } catch { return fallback; }
  }
  function writeStorage(key, val) {
    try { localStorage.setItem(key, val); } catch { /* ignore */ }
  }
  function t(key, fallback) {
    const dict = (typeof messages !== 'undefined' && (messages[activeLang] || messages.en)) || {};
    return dict[key] || fallback || key;
  }
  function showToast(msg) {
    if (!els.toast) return;
    els.toast.textContent = msg;
    try { els.toast.showPopover(); } catch { els.toast.hidden = false; }
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      try { els.toast.hidePopover(); } catch { els.toast.hidden = true; }
    }, 2200);
  }

  function applyLanguage(code) {
    const chosen = (typeof messages !== 'undefined' && messages[code])
      ? code
      : (typeof detectLanguage === 'function' ? detectLanguage(navigator.languages, navigator.language) : 'en');
    activeLang = chosen;
    document.documentElement.lang = chosen;
    document.documentElement.dir = chosen === 'ar' ? 'rtl' : 'ltr';
    const dict = (typeof messages !== 'undefined' && (messages[chosen] || messages.en)) || {};
    document.querySelectorAll('[data-text]').forEach((el) => {
      const key = el.getAttribute('data-text');
      if (dict[key]) el.textContent = dict[key];
    });
    if (dict.appTitle) document.title = dict.appTitle;
    if (LANG_SEL && LANG_SEL.options[0] && dict.auto) LANG_SEL.options[0].textContent = dict.auto;
    const fb = $('feedback');
    if (fb) fb.href = `https://peterkuo.github.io/webApps/feedback/?app=tile-2048&lang=${encodeURIComponent(chosen)}`;
  }

  function initLanguageAndDialog() {
    const verEl = $('version');
    if (verEl && typeof RELEASE !== 'undefined') verEl.textContent = RELEASE;
    const actVer = $('activeVersion');
    if (actVer && typeof RELEASE !== 'undefined') actVer.textContent = RELEASE;

    if (LANG_SEL && typeof messages !== 'undefined') {
      LANG_SEL.textContent = '';
      const autoOpt = document.createElement('option');
      autoOpt.value = 'auto';
      autoOpt.textContent = messages.en.auto || 'Automatic';
      LANG_SEL.appendChild(autoOpt);
      for (const [code, obj] of Object.entries(messages)) {
        const opt = document.createElement('option');
        opt.value = code;
        opt.textContent = obj.name || code;
        LANG_SEL.appendChild(opt);
      }
      const urlLang = new URLSearchParams(location.search).get('lang');
      const saved = readStorage(STORAGE_LANG, 'auto');
      const initial = (urlLang && messages[urlLang]) ? urlLang : saved;
      LANG_SEL.value = (initial === 'auto' || messages[initial]) ? initial : 'auto';
      applyLanguage(LANG_SEL.value === 'auto' ? '' : LANG_SEL.value);
      LANG_SEL.addEventListener('change', () => {
        writeStorage(STORAGE_LANG, LANG_SEL.value);
        applyLanguage(LANG_SEL.value === 'auto' ? '' : LANG_SEL.value);
      });
    } else {
      applyLanguage('en');
    }

    if (els.help && DIALOG) {
      els.help.addEventListener('click', () => { if (!DIALOG.open) DIALOG.showModal(); });
      DIALOG.addEventListener('click', (e) => { if (e.target === DIALOG) DIALOG.close(); });
    }
  }

  function applyTheme(next) {
    theme = THEMES.includes(next) ? next : 'geo';
    document.body.dataset.theme = theme;
    els.themeToggle.textContent = THEME_LABELS[theme];
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = theme === 'geo' ? '#f4f1ea' : (theme === 'night' ? '#111827' : '#c9d4b5');
    writeStorage(STORAGE_THEME, theme);
    draw();
  }

  function applyMute(next) {
    muted = Boolean(next);
    A.setMuted(muted);
    els.muteBtn.setAttribute('aria-pressed', String(muted));
    els.iconSoundOn.hidden = muted;
    els.iconSoundOff.hidden = !muted;
    writeStorage(STORAGE_MUTE, muted ? '1' : '0');
  }

  function startNew(customSeed) {
    const params = new URLSearchParams(location.search);
    const seed = customSeed || params.get('seed') || `${E.todaySeed()}-${runCounter}`;
    state = E.createInitialState({ seed });
    els.resultOverlay.hidden = true;
    syncUI();
    draw();
  }

  function syncUI() {
    if (!state) return;
    els.mScoreVal.textContent = String(state.score);
    els.scoreVal.textContent = String(state.score);
    els.mBestVal.textContent = String(bestScore);
    els.bestVal.textContent = String(bestScore);
    els.mMaxVal.textContent = String(state.maxTile);
    els.maxVal.textContent = String(state.maxTile);
    els.movesVal.textContent = String(state.moves);
    els.undoBtn.disabled = state.history.length === 0;

    if (state.status === 'won') {
      els.resultTitle.textContent = t('youWin', '2048 Reached!');
      els.finalScoreVal.textContent = String(state.score);
      els.finalMaxVal.textContent = String(state.maxTile);
      els.continueBtn.hidden = false;
      els.resultOverlay.hidden = false;
    } else if (state.status === 'gameover') {
      els.resultTitle.textContent = t('gameOver', 'No More Moves');
      els.finalScoreVal.textContent = String(state.score);
      els.finalMaxVal.textContent = String(state.maxTile);
      els.continueBtn.hidden = true;
      els.resultOverlay.hidden = false;
    }
  }

  function tileColors(v) {
    if (theme === 'lcd') {
      if (v === 0) return ['#bcc9a6', '#1a2618'];
      return v >= 64 ? ['#1a2618', '#c9d4b5'] : ['#aebd96', '#1a2618'];
    }
    const map = {
      0:    theme === 'night' ? ['#374151', '#9ca3af'] : ['#cdc1b4', '#776e65'],
      2:    ['#eee4da', '#776e65'],
      4:    ['#ede0c8', '#776e65'],
      8:    ['#f2b179', '#f9f6f2'],
      16:   ['#f59563', '#f9f6f2'],
      32:   ['#f67c5f', '#f9f6f2'],
      64:   ['#f65e3b', '#f9f6f2'],
      128:  ['#edcf72', '#f9f6f2'],
      256:  ['#edcc61', '#f9f6f2'],
      512:  ['#edc850', '#f9f6f2'],
      1024: ['#edc53f', '#f9f6f2'],
      2048: ['#edc22e', '#f9f6f2']
    };
    return map[v] || ['#3c3a32', '#f9f6f2'];
  }

  function draw() {
    if (!state) return;
    const S = 420;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== S * dpr || canvas.height !== S * dpr) { canvas.width = S * dpr; canvas.height = S * dpr; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = theme === 'night' ? '#1f2937' : (theme === 'lcd' ? '#3a4a34' : '#bbada0');
    ctx.fillRect(0, 0, S, S);

    const pad = 12;
    const cell = (S - pad * 5) / 4;

    for (let i = 0; i < 16; i++) {
      const r = Math.floor(i / 4);
      const c = i % 4;
      const x = pad + c * (cell + pad);
      const y = pad + r * (cell + pad);
      const v = state.board[i];
      const [bg, fg] = tileColors(v);

      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(x, y, cell, cell, 8);
      ctx.fill();

      if (theme === 'lcd' && v > 0) {
        ctx.strokeStyle = '#1a2618';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      if (v > 0) {
        ctx.fillStyle = fg;
        const fSize = v >= 1024 ? 26 : (v >= 128 ? 32 : 38);
        ctx.font = `900 ${fSize}px ui-monospace, Consolas, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(v), x + cell / 2, y + cell / 2 + 1);
      }
    }
  }

  function doMove(dir) {
    if (state.status !== 'playing') return;
    A.unlock();
    if (!E.move(state, dir)) return;
    for (const ev of state.events.splice(0)) {
      if (ev.type === 'merge') A.merge(ev.gained);
      else if (ev.type === 'slide') A.slide();
      else if (ev.type === 'won') A.win();
      else if (ev.type === 'gameover') A.gameover();
    }
    if (state.score > bestScore) {
      bestScore = state.score;
      writeStorage(STORAGE_BEST, String(bestScore));
    }
    syncUI();
    draw();
  }

  canvas.addEventListener('pointerdown', (e) => {
    A.unlock();
    touchStart = { x: e.clientX, y: e.clientY };
    try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!touchStart) return;
    const dx = e.clientX - touchStart.x;
    const dy = e.clientY - touchStart.y;
    touchStart = null;
    if (Math.hypot(dx, dy) < 22) return;
    if (Math.abs(dx) > Math.abs(dy)) doMove(dx > 0 ? 'right' : 'left');
    else doMove(dy > 0 ? 'down' : 'up');
  });
  canvas.addEventListener('pointercancel', () => { touchStart = null; });

  els.undoBtn.addEventListener('click', () => {
    A.unlock();
    if (E.undo(state)) { A.slide(); els.resultOverlay.hidden = true; syncUI(); draw(); }
  });
  const restart = () => { runCounter += 1; startNew(`${E.todaySeed()}-${runCounter}`); };
  els.resetBtn.addEventListener('click', restart);
  els.playAgainBtn.addEventListener('click', restart);
  els.continueBtn.addEventListener('click', () => {
    E.continueEndless(state);
    els.resultOverlay.hidden = true;
    syncUI();
    draw();
  });

  els.themeToggle.addEventListener('click', () => applyTheme(THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length]));
  els.muteBtn.addEventListener('click', () => applyMute(!muted));

  async function doShare() {
    const url = new URL(location.href);
    url.searchParams.set('seed', state.seed);
    const text = `${t('appTitle', 'Tile 2048')} · Max ${state.maxTile} · ${state.score}\n${url.href}`;
    try { if (navigator.share) { await navigator.share({ title: t('appTitle', 'Tile 2048'), text, url: url.href }); return; } } catch { /* fallback */ }
    try { await navigator.clipboard.writeText(text); showToast(t('shareCopied', 'Link copied.')); return; } catch { /* fallback */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy'); ta.remove();
      showToast(ok ? t('shareCopied', 'Link copied.') : t('shareFailed', 'Unable to share or copy the link.'));
    } catch { showToast(t('shareFailed', 'Unable to share or copy the link.')); }
  }
  els.share.addEventListener('click', doShare);

  window.addEventListener('keydown', (e) => {
    if (DIALOG && DIALOG.open) return;
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { e.preventDefault(); doMove('left'); }
    else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { e.preventDefault(); doMove('right'); }
    else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { e.preventDefault(); doMove('up'); }
    else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') { e.preventDefault(); doMove('down'); }
    else if (e.key === 'z' || e.key === 'Z') { if (E.undo(state)) { els.resultOverlay.hidden = true; syncUI(); draw(); } }
    else if (e.key === 'r' || e.key === 'R') { restart(); }
  });

  bestScore = Number(readStorage(STORAGE_BEST, '0')) || 0;
  initLanguageAndDialog();
  applyTheme(readStorage(STORAGE_THEME, 'geo'));
  applyMute(readStorage(STORAGE_MUTE, '0') === '1');
  startNew();
})();

;(function () {
  const fsBtn = document.getElementById('fullscreenBtn');
  const fsExitBtn = document.getElementById('fsExitBtn');
  const fsTarget = document.querySelector('.play-col, .stage-col, main');
  if (!fsBtn || !fsTarget) return;
  if (!document.fullscreenEnabled) {
    fsBtn.hidden = true;
    return;
  }
  function toggleFs() {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(function () {});
    } else {
      fsTarget.requestFullscreen().catch(function () {});
    }
  }
  function syncFs() {
    const isFs = !!document.fullscreenElement;
    if (fsExitBtn) fsExitBtn.hidden = !isFs;
  }
  fsBtn.addEventListener('click', toggleFs);
  if (fsExitBtn) fsExitBtn.addEventListener('click', toggleFs);
  document.addEventListener('fullscreenchange', syncFs);
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (document.querySelector('dialog[open]')) return;
    if (e.key && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      toggleFs();
    }
  });
})();

/* Retro Encyclopedia Fullscreen Max-Fill Fit v2 */
;(function () {
  function fitFsCanvas() {
    const fsEl = document.fullscreenElement;
    const all = document.querySelectorAll('canvas:not(#contactSheet)');
    if (!fsEl) {
      all.forEach(function (cv) {
        cv.style.removeProperty('width');
        cv.style.removeProperty('height');
      });
      return;
    }
    const cv = fsEl.querySelector('canvas:not(#contactSheet)');
    if (!cv) return;
    const wrap = cv.parentElement || fsEl;
    const availW = Math.max(100, wrap.clientWidth);
    const availH = Math.max(100, wrap.clientHeight);
    const cw = cv.width || 480;
    const ch = cv.height || 320;
    const scale = Math.min(availW / cw, availH / ch);
    cv.style.setProperty('width', Math.floor(cw * scale) + 'px', 'important');
    cv.style.setProperty('height', Math.floor(ch * scale) + 'px', 'important');
  }
  function scheduleFit() {
    fitFsCanvas();
    requestAnimationFrame(fitFsCanvas);
    setTimeout(fitFsCanvas, 120);
  }
  document.addEventListener('fullscreenchange', scheduleFit);
  window.addEventListener('resize', function () {
    if (document.fullscreenElement) fitFsCanvas();
  });
})();
