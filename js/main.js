'use strict';
/* =========================================================================
   Boot, main loop and keyboard/mouse input. Touch controls live in ui.js.
   ========================================================================= */

(async function boot() {
  const canvas = document.getElementById('stage');
  // SDK order: init, loadingStart, load everything, loadingStop, and only then the UI,
  // which may start the tutorial (the first gameplayStart must come after loadingStop)
  await Platform.init();
  Platform.loadingStart();
  Save.load();
  try {
    await Promise.all([
      document.fonts.load('800 20px Oxanium'),
      document.fonts.load('900 20px Rubik'),
      document.fonts.load('600 20px Rubik'),
    ]);
  } catch (e) { /* fonts are optional */ }
  Game.init(canvas);
  Platform.loadingStop();
  UI.init();

  // audio may only start from a user gesture: any tap, click or key anywhere wakes it (not just a few buttons)
  for (const ev of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(ev, () => Sfx.ensure(), { capture: true, passive: true });

  const inFight = () => UI.screen === null && !UI.modalOpen() && Game.state === 'play';

  /* ------------------------------------------------------------ mouse */
  canvas.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') Game.setMouse(e.clientX, e.clientY); });
  canvas.addEventListener('pointerdown', e => {
    Sfx.ensure();
    if (e.pointerType !== 'mouse') { document.body.classList.add('touch'); return; }
    document.body.classList.remove('touch');
    Game.setMouse(e.clientX, e.clientY);
    if (!inFight()) return;
    if (e.button === 0) Game.press('attack');
    else if (e.button === 2) Game.press('ward');
    else if (e.button === 1) { e.preventDefault(); Game.press('ult'); }
  });
  window.addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') return; if (e.button === 0) Game.release('attack'); if (e.button === 2) Game.release('ward'); });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('wheel', e => { if (inFight()) Game.cycleSlot(e.deltaY > 0 ? 1 : -1); }, { passive: true });

  /* --------------------------------------------------------- keyboard */
  const MOVE = { KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
  window.addEventListener('keydown', e => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;   // typing in a search box
    // P pauses. Escape is left to the browser (it leaves fullscreen); it only closes an open pause menu.
    if (e.code === 'KeyP' || (e.code === 'Escape' && UI.modalOpen() && Game.paused)) {
      if (UI.screen !== null) return;
      if (UI.modalOpen()) { if (Game.paused && Game.state === 'play') UI.resume(); }
      else UI.openPause();
      return;
    }
    if (!inFight()) return;
    if (MOVE[e.code]) { Game.setKey(MOVE[e.code], true); e.preventDefault(); return; }
    if (e.repeat) return;
    switch (e.code) {
      case 'KeyW': case 'ArrowUp': Game.setKey('up', true); e.preventDefault(); Game.press('jump'); break;
      case 'Space': e.preventDefault(); Game.press('jump'); break;
      case 'KeyS': case 'ArrowDown': Game.setKey('down', true); e.preventDefault(); Game.press('drop'); break;
      case 'KeyJ': Game.press('attack'); break;
      case 'KeyQ': case 'KeyK': Game.press('p1'); break;
      case 'KeyE': case 'KeyL': Game.press('p2'); break;
      case 'KeyR': case 'KeyI': Game.press('ult'); break;
      case 'ShiftLeft': case 'ShiftRight': case 'KeyO': e.preventDefault(); if (!e.repeat) Game.press('step'); break;
      case 'KeyF': case 'KeyU': e.preventDefault(); if (!e.repeat) Game.press('ward'); break;
      case 'KeyG': Game.press('echo'); break;
      case 'Tab': e.preventDefault(); Game.cycleSlot(1); break;
      case 'Digit1': case 'Digit2': case 'Digit3': Game.selectSlot(+e.code.slice(5) - 1); break;
      default: break;
    }
  });
  window.addEventListener('keyup', e => {
    if (MOVE[e.code]) Game.setKey(MOVE[e.code], false);
    if (e.code === 'KeyW' || e.code === 'ArrowUp') Game.setKey('up', false);
    if (e.code === 'KeyS' || e.code === 'ArrowDown') Game.setKey('down', false);
    if (e.code === 'KeyJ') Game.release('attack');
    if (e.code === 'KeyF' || e.code === 'KeyU') Game.release('ward');
  });
  window.addEventListener('blur', () => { Game.setKey('left', false); Game.setKey('right', false); Game.setKey('up', false); Game.setKey('down', false); Game.release('attack'); Game.release('ward'); });

  window.addEventListener('resize', () => { Game.resize(); UI.checkRotate(); UI.applyUiScale(); });
  document.addEventListener('visibilitychange', () => {
    if (Game.online) UI.netVisibility(document.hidden);   // online duels can't pause: the other side is told instead
    else if (document.hidden) {
      if (UI.screen === null && Game.state === 'play' && !Game.paused && !UI.modalOpen()) UI.openPause();
    }
    if (document.hidden) Sfx.suspend(true); else Sfx.suspend(false);
    if (!Game.online) Game.riftAutosave(document.hidden);   // a Rift run survives the app being closed in the background
  });
  window.addEventListener('pagehide', () => { if (!Game.online) Game.riftAutosave(true); });

  /* ------------------------------------------------------------- loop */
  let last = performance.now();
  // frame-rate watch for automatic quality: averaged frame time over live fights only (menus and
  // pauses don't count), a 6 s settle after any change, and a step down after 5 s well under target
  let ema = 1 / 60, slow = 0, settle = 6;
  function watchPerf(raw) {
    if (UI.screen !== null || UI.modalOpen() || Game.state !== 'play' || Game.paused || raw > 0.25) { slow = 0; return; }
    ema += (raw - ema) * 0.05;
    if (settle > 0) { settle -= raw; return; }
    const q = Save.data.settings.gfx, limit = q === 'high' ? 1 / 42 : q === 'medium' ? 1 / 30 : 0;
    slow = limit && ema > limit ? slow + raw : 0;
    if (slow > 5) { slow = 0; settle = 6; ema = 1 / 60; UI.lowerGfx(); }
  }
  function frame(now) {
    const raw = (now - last) / 1000;
    const dt = Math.min(0.05, raw);
    last = now;
    watchPerf(raw);
    Game.update(dt);
    Game.render();
    UI.tick();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
