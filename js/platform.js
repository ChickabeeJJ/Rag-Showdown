'use strict';
/* =========================================================================
   Platform layer: a tiny wrapper around the browser.
   - saves in localStorage (an in-memory fallback when storage is blocked)
   - gameplay start / stop flags the rest of the game can read
   - device type for touch layouts
   There are no ads, no portal SDK, no accounts and no leaderboards: nothing
   about the player leaves the device.
   ========================================================================= */

const Platform = (() => {
  let ready = false;
  let inGameplay = false;
  const PREFIX = 'ragshowdown_spirits_';   // kept so existing saves carry over

  async function init() { ready = true; }

  /* ----------------------------------------------------------- storage */
  function store() {
    try { localStorage.setItem(PREFIX + 't', '1'); return localStorage; } catch (e) { return null; }
  }
  const memory = {};
  function getItem(k) {
    const s = store();
    try { return s ? s.getItem(PREFIX + k) : (memory[k] ?? null); } catch (e) { return memory[k] ?? null; }
  }
  function setItem(k, v) {
    const s = store();
    try { if (s) s.setItem(PREFIX + k, v); else memory[k] = v; } catch (e) { memory[k] = v; }
  }
  function removeItem(k) {
    const s = store();
    try { if (s) s.removeItem(PREFIX + k); } catch (e) { /* ignore */ }
    delete memory[k];
  }

  /* ------------------------------------------------------------ events */
  function loadingStart() {}
  function loadingStop() {}
  function gameplayStart() { inGameplay = true; }
  function gameplayStop() { inGameplay = false; }
  function happytime() {}
  function reportProgress() {}

  function device() { return matchMedia('(pointer: coarse)').matches ? 'mobile' : 'desktop'; }

  return {
    init, getItem, setItem, removeItem, loadingStart, loadingStop, gameplayStart, gameplayStop,
    happytime, reportProgress, device,
    get ready() { return ready; }, get inGameplay() { return inGameplay; },
  };
})();
