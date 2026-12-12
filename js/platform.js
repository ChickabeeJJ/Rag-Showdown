'use strict';
/* =========================================================================
   Platform layer: CrazyGames HTML5 SDK v3 (full integration + multiplayer).
   - init, environment & device detection (safe offline / adblock fallback)
   - loadingStart / loadingStop, gameplayStart / gameplayStop, happytime,
     reportGameCompletedPercentage
   - live game settings: muteAudio (overrides in-game audio) & disableChat
   - multiplayer SDK: isInstantMultiplayer, inviteLink, showInviteButton /
     hideInviteButton, getInviteParam / inviteParams, addJoinRoomListener,
     updateRoom / leftRoom
   - midgame & rewarded ads with tap-blocker, audio mute & watchdog timers
   - user accounts (optional sign-in, never gates play) & cloud data module
   ========================================================================= */

const Platform = (() => {
  let sdk = null;
  let env = 'standalone';
  let ready = false;
  let inGameplay = false;
  let adInFlight = false;
  let adWaitOverlay = null;
  let adBlock = false;
  let accountsOk = false;
  let user = null;
  let lastProgress = null;
  let settings = { muteAudio: false, disableChat: false };
  let inviteBtnShown = false;
  let activeRoomId = null;
  let pendingJoinRoom = null;

  const authListeners = [];
  const settingsListeners = [];
  const joinRoomListeners = [];
  const PREFIX = 'ragshowdown_spirits_';   // kept so existing saves carry over

  // Ads run only on CrazyGames (off-portal / standalone never requests ads).
  const ADS_ENABLED = true;
  const safe = (fn, fallback) => { try { return fn(); } catch (e) { return fallback; } };
  const cleanRoomCode = v => {
    const c = String(v || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5);
    return c.length === 5 ? c : '';
  };

  async function init() {
    try {
      if (window.CrazyGames && window.CrazyGames.SDK) {
        await window.CrazyGames.SDK.init();
        sdk = window.CrazyGames.SDK;
        env = sdk.environment || 'crazygames';
        if (env === 'disabled') sdk = null;
      }
    } catch (e) { sdk = null; }
    ready = true;
    if (!sdk) return;

    // Platform settings (muteAudio, disableChat) take priority over in-game toggles
    safe(() => {
      applySettings(sdk.game && sdk.game.settings);
      if (sdk.game && typeof sdk.game.addSettingsChangeListener === 'function') {
        sdk.game.addSettingsChangeListener(applySettings);
      }
    });

    // Live room join listener (CrazyGames Friends Drawer / invite notifications while in-game)
    safe(() => {
      if (sdk.game && typeof sdk.game.addJoinRoomListener === 'function') {
        sdk.game.addJoinRoomListener(params => {
          const code = cleanRoomCode(params && (params.room || params.roomId || params.code));
          if (!code) return;
          if (joinRoomListeners.length) joinRoomListeners.forEach(cb => safe(() => cb(code, params)));
          else pendingJoinRoom = { code, params };
        });
      }
    });

    // User accounts (checked once at init, never forces login)
    safe(() => {
      if (sdk.user && typeof sdk.user.addAuthListener === 'function') {
        sdk.user.addAuthListener(u => {
          user = u || null;
          lastProgress = null;
          authListeners.forEach(cb => safe(() => cb(user)));
        });
      }
    });
    accountsOk = !!safe(() => sdk.user && sdk.user.isUserAccountAvailable, false);
    if (accountsOk) {
      try { user = await sdk.user.getUser(); } catch (e) { user = null; }
    }
    if (ADS_ENABLED) {
      try { adBlock = !!(sdk.ad && await sdk.ad.hasAdblock()); } catch (e) { adBlock = false; }
    }
  }

  function applySettings(s) {
    if (!s || typeof s !== 'object') return;
    settings = {
      muteAudio: !!s.muteAudio,
      disableChat: !!s.disableChat,
    };
    if (typeof Sfx !== 'undefined' && Sfx.setPlatformMute) Sfx.setPlatformMute(settings.muteAudio);
    settingsListeners.forEach(cb => safe(() => cb(settings)));
  }

  /* ----------------------------------------------------------- storage */
  function store() {
    if (sdk && sdk.data) return sdk.data;
    try { localStorage.setItem(PREFIX + 't', '1'); return localStorage; } catch (e) { return null; }
  }
  const memory = {};
  function getItem(k) {
    const s = store();
    try {
      const v = s ? s.getItem(PREFIX + k) : (memory[k] ?? null);
      return v == null ? (memory[k] ?? null) : v;
    } catch (e) { return memory[k] ?? null; }
  }
  function setItem(k, v) {
    memory[k] = v;
    const s = store();
    try { if (s) s.setItem(PREFIX + k, v); } catch (e) { /* fallback already in memory */ }
  }
  function removeItem(k) {
    delete memory[k];
    const s = store();
    try { if (s) s.removeItem(PREFIX + k); } catch (e) { /* ignore */ }
  }

  /* ------------------------------------------------------------ events */
  function loadingStart() { safe(() => sdk && sdk.game && sdk.game.loadingStart && sdk.game.loadingStart()); }
  function loadingStop() { safe(() => sdk && sdk.game && sdk.game.loadingStop && sdk.game.loadingStop()); }
  function gameplayStart() {
    if (inGameplay) return;
    inGameplay = true;
    safe(() => sdk && sdk.game && sdk.game.gameplayStart && sdk.game.gameplayStart());
  }
  function gameplayStop() {
    if (!inGameplay) return;
    inGameplay = false;
    safe(() => sdk && sdk.game && sdk.game.gameplayStop && sdk.game.gameplayStop());
  }
  function happytime() { safe(() => sdk && sdk.game && sdk.game.happytime && sdk.game.happytime()); }
  function reportProgress(percent) {
    const value = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
    if (value === lastProgress) return;
    lastProgress = value;
    safe(() => sdk && sdk.game && typeof sdk.game.reportGameCompletedPercentage === 'function' && sdk.game.reportGameCompletedPercentage(value));
  }

  /* ------------------------------------------------------- multiplayer */
  function getInviteRoom() {
    const fromSdk = safe(() => {
      if (!sdk || !sdk.game) return '';
      if (typeof sdk.game.getInviteParam === 'function') {
        const p = sdk.game.getInviteParam('room') || sdk.game.getInviteParam('roomId');
        if (p) return cleanRoomCode(p);
      }
      if (sdk.game.inviteParams) {
        const p = sdk.game.inviteParams.room || sdk.game.inviteParams.roomId;
        if (p) return cleanRoomCode(p);
      }
      return '';
    }, '');
    if (fromSdk) return fromSdk;
    try {
      const u = new URLSearchParams(location.search);
      return cleanRoomCode(u.get('room') || u.get('roomId'));
    } catch (e) { return ''; }
  }

  function inviteLink(code) {
    const clean = cleanRoomCode(code);
    const params = clean ? { room: clean } : {};
    const url = safe(() => sdk && sdk.game && typeof sdk.game.inviteLink === 'function' ? sdk.game.inviteLink(params) : '', '');
    if (url) return url;
    return location.origin + location.pathname + (clean ? '?room=' + clean : '');
  }

  function showInviteButton(code) {
    const clean = cleanRoomCode(code);
    if (!clean || !sdk || !sdk.game || typeof sdk.game.showInviteButton !== 'function') return;
    safe(() => { sdk.game.showInviteButton({ room: clean }); inviteBtnShown = true; });
  }

  function hideInviteButton() {
    if (!inviteBtnShown) return;
    inviteBtnShown = false;
    safe(() => sdk && sdk.game && typeof sdk.game.hideInviteButton === 'function' && sdk.game.hideInviteButton());
  }

  function updateRoom(roomId, isJoinable, inviteParams) {
    if (!sdk || !sdk.game || typeof sdk.game.updateRoom !== 'function') return;
    activeRoomId = roomId || null;
    safe(() => {
      const payload = { roomId: String(roomId || ''), isJoinable: !!isJoinable };
      if (inviteParams) payload.inviteParams = inviteParams;
      sdk.game.updateRoom(payload);
    });
  }

  function leftRoom() {
    hideInviteButton();
    if (!activeRoomId) return;
    activeRoomId = null;
    safe(() => sdk && sdk.game && typeof sdk.game.leftRoom === 'function' && sdk.game.leftRoom());
  }

  function onJoinRoom(cb) {
    joinRoomListeners.push(cb);
    if (pendingJoinRoom) {
      const p = pendingJoinRoom;
      pendingJoinRoom = null;
      safe(() => cb(p.code, p.params));
    }
  }

  /* --------------------------------------------------------------- ads */
  function setAdWaitOverlay(visible) {
    if (!visible) {
      if (adWaitOverlay) adWaitOverlay.remove();
      adWaitOverlay = null;
      return;
    }
    if (adWaitOverlay || !document.body) return;
    const overlay = document.createElement('div');
    overlay.setAttribute('aria-hidden', 'true');
    Object.assign(overlay.style, {
      position: 'fixed', inset: '0', zIndex: '2147483647', background: 'transparent',
      pointerEvents: 'auto', touchAction: 'none', userSelect: 'none',
    });
    document.body.appendChild(overlay);
    adWaitOverlay = overlay;
  }

  function requestAd(kind, cb) {
    if (!ADS_ENABLED || !sdk || !sdk.ad || typeof sdk.ad.requestAd !== 'function') { cb && cb(false); return; }
    if (adInFlight) { cb && cb(false); return; }
    adInFlight = true;
    setAdWaitOverlay(true);
    let done = false, started = false, watchdog = 0;
    const wasPlaying = inGameplay;
    const finish = ok => {
      if (done) return;
      done = true; adInFlight = false;
      clearTimeout(watchdog); clearTimeout(unblock);
      setAdWaitOverlay(false);
      if (typeof Sfx !== 'undefined' && Sfx.setAdMuted) Sfx.setAdMuted(false);
      if (wasPlaying) gameplayStart();
      cb && cb(ok);
    };
    const START_WAIT = kind === 'rewarded' ? 30000 : 5000;
    watchdog = setTimeout(() => finish(false), START_WAIT);
    const unblock = setTimeout(() => { if (!done && !started) setAdWaitOverlay(false); }, 8000);
    gameplayStop();
    try {
      const p = sdk.ad.requestAd(kind, {
        adStarted: () => {
          if (done) { if (typeof Sfx !== 'undefined' && Sfx.setAdMuted) Sfx.setAdMuted(true); return; }
          started = true;
          clearTimeout(watchdog); watchdog = setTimeout(() => finish(false), 75000);
          setAdWaitOverlay(false);
          if (typeof Sfx !== 'undefined' && Sfx.setAdMuted) Sfx.setAdMuted(true);
        },
        adFinished: () => { if (done) { if (typeof Sfx !== 'undefined' && Sfx.setAdMuted) Sfx.setAdMuted(false); return; } finish(true); },
        adError: () => { if (done) { if (typeof Sfx !== 'undefined' && Sfx.setAdMuted) Sfx.setAdMuted(false); return; } finish(false); },
      });
      if (p && p.catch) p.catch(() => { if (!started) finish(false); });
    } catch (e) { finish(false); }
  }

  const MIDGAME_GRACE = 90000, loadedAt = Date.now();
  const ENTRY_CHANCE = 0.35, RETRY_START = 0.05, RETRY_STEP = 0.18;
  const CHAPTER1_FACTOR = 0.6;
  let retryChance = RETRY_START, retrySkip = false;
  function wantsMidgame(kind, f = 1) {
    if (kind === 'boss') return f >= 1 || Math.random() < 0.75;
    if (kind === 'retry') {
      if (retrySkip) { retrySkip = false; retryChance = RETRY_START; return false; }
      if (Math.random() < retryChance * f) { retrySkip = true; retryChance = RETRY_START; return true; }
      retryChance = Math.min(1, retryChance + RETRY_STEP * f);
      return false;
    }
    return Math.random() < ENTRY_CHANCE * f;
  }
  function maybeMidgame(cb, opts) {
    const o = opts || {};
    const grace = !!o.grace && Date.now() - loadedAt < MIDGAME_GRACE;
    if (!ADS_ENABLED || !sdk || grace || !wantsMidgame(o.kind, o.light ? CHAPTER1_FACTOR : 1)) { cb && cb(); return; }
    requestAd('midgame', () => cb && cb());
  }
  function rewarded(cb) { requestAd('rewarded', cb); }

  /* -------------------------------------------------------------- user */
  async function login() {
    if (!sdk || !accountsOk || !sdk.user) return null;
    try { user = await sdk.user.showAuthPrompt(); } catch (e) { /* cancelled */ }
    return user;
  }
  function onAuth(cb) { authListeners.push(cb); }
  function onSettings(cb) { settingsListeners.push(cb); }

  function device() {
    const t = safe(() => sdk && sdk.user && sdk.user.systemInfo && sdk.user.systemInfo.device && sdk.user.systemInfo.device.type, null);
    if (t) return t;
    return matchMedia('(pointer: coarse)').matches ? 'mobile' : 'desktop';
  }

  return {
    init, getItem, setItem, removeItem,
    loadingStart, loadingStop, gameplayStart, gameplayStop, happytime, reportProgress,
    getInviteRoom, inviteLink, showInviteButton, hideInviteButton, updateRoom, leftRoom, onJoinRoom,
    requestAd, maybeMidgame, rewarded,
    login, onAuth, onSettings, device,
    get hasSdk() { return !!sdk; },
    get ready() { return ready; },
    get env() { return env; },
    get inGameplay() { return inGameplay; },
    get adBlock() { return adBlock; },
    get adsEnabled() { return ADS_ENABLED && !!sdk; },
    get rewardedAvailable() { return ADS_ENABLED && !!sdk && !adBlock; },
    get user() { return user; },
    get accountsAvailable() { return !!sdk && accountsOk; },
    get isInstantMultiplayer() { return !!safe(() => sdk && sdk.game && sdk.game.isInstantMultiplayer, false); },
    get isOfflineMode() { return !!safe(() => sdk && sdk.game && sdk.game.isOfflineMode, false); },
    get muteAudio() { return settings.muteAudio; },
    get disableChat() { return settings.disableChat; },
  };
})();
