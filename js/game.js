'use strict';
/* =========================================================================
   Game: elemental ragdoll brawl. Owns the arena, fighters, every move's
   runtime (projectiles, melee hitboxes, dashes, novas, waves, zones,
   strikes, beams), enemy AI, wave flow and rendering.
   ========================================================================= */

const STEP = 1 / 120;
const RINGOUT_Y = H + 240;
const SWAP_CD = 0.35;

const Game = (() => {
  let canvas, ctx, dpr = 1;
  const view = { x0: 0, y0: 0, w: W, h: H, scale: 1, ox: 0, oy: 0, cw: 1, ch: 1 };
  // camera: on small screens it zooms in and follows the player so fighters stay readable
  const cam = { z: 1, x: W / 2, y: H / 2, k: 1, ox: 0, oy: 0 };
  const fx = new FX();
  const amb = new Ambience();
  let realmIdx = 0, realm = REALMS[0], arena = ARENAS[0];
  let state = 'idle';
  let readyT = 0, readyN = -1;   // arena countdown: nobody can act until FIGHT
  let paused = false;
  let mode = null, stageDef = null, waveIdx = -1, waveTimer = 0, endlessWaveNo = 0;
  let islands = [], player = null, enemies = [];
  let projectiles = [], zones = [], waves = [], strikes = [], spawns = [], pickups = [];
  let eruptions = [], walls = [], mines = [], resonances = [], dragons = [];
  let enemyVines = [];
  let lavas = [], coils = [], links = [], pianos = [], blasts = [];   // newer element powers
  let pads = [], grasps = [], slots = [], geysers = [];
  let clips = [], errors = [], glitchFx = 0;   // Glitch: cut & paste selections, error windows, screen tearing
  let rhythmFreeze = false;   // Tempo's Encore: the world holds still while the song plays
  let dummyTimer = 0;
  let stopVictim = null;   // the fighter that shudders in place during the hit-stop
  let time = 0, timeScale = 1, slowmo = 0, hitstop = 0, shake = 0, hurtFlash = 0, healFlash = 0, acc = 0, endTimer = 0, realmFlash = 0;

  /* ---- cinematic layer: every attack gets camera language on top of its own VFX.
     punch: a quick zoom toward the hit (held through hit-stop), roll: a small camera tilt kick,
     bars: letterbox for Unleashes and finishing blows, lines: radial speed lines,
     imp: an impact frame (the whole screen inverts for a few frames on the biggest hits).
     The punch, roll and impact frames follow the Screen Shake setting and reduced motion. */
  const cine = { z: 0, zx: 0, zy: 0, roll: 0, bars: 0, barsHold: 0, lines: 0, lx: 0, ly: 0, lcol: '#ffffff', imp: 0, ix: 0, iy: 0 };
  const reduceMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cineOn = () => !reduceMotion && Save.data.settings.shake !== false && state !== 'idle';
  function cinePunch(x, y, z, roll = 0) {
    if (!cineOn()) return;
    if (z >= cine.z * 0.8) { cine.zx = x; cine.zy = y; }
    cine.z = Math.max(cine.z, z); cine.roll = clamp(cine.roll + roll, -0.05, 0.05);
  }
  function cineBars(t) { if (state !== 'idle') cine.barsHold = Math.max(cine.barsHold, t); }
  function cineLines(x, y, t, col = '#ffffff') { if (state === 'idle') return; if (t >= cine.lines) { cine.lx = x; cine.ly = y; cine.lcol = col; } cine.lines = Math.max(cine.lines, t); }
  function cineImpact(x, y, t, col) { if (!cineOn()) return; cine.imp = Math.max(cine.imp, t); cine.imax = cine.imp; cine.ix = x; cine.iy = y; cine.icol = col || null; }
  function cineTick(dt) {
    cine.imp = Math.max(0, cine.imp - dt);
    cine.barsHold = Math.max(0, cine.barsHold - dt);
    cine.bars = lerp(cine.bars, cine.barsHold > 0 ? 1 : 0, Math.min(1, dt * (cine.barsHold > 0 ? 10 : 5)));
    if (hitstop > 0) return;                        // the punch holds through the freeze
    cine.z *= Math.exp(-dt * 8); cine.roll *= Math.exp(-dt * 7);
    cine.lines = Math.max(0, cine.lines - dt);
  }
  function cineReset() { cine.z = 0; cine.roll = 0; cine.bars = 0; cine.barsHold = 0; cine.lines = 0; cine.imp = 0; }
  let run = null, pStats = Save.playerStats(), pickupTimer = 8;
  const combo = { n: 0, t: 0, best: 0 };
  const hooks = {};
  const input = { left: false, right: false, joyX: 0, attack: false, mouse: null, dirAim: null, queued: {} };
  let idleDemo = { t: 2, i: 0 };

  /* ------------------------------------------------------------ setup */
  function init(cv) {
    canvas = cv;
    ctx = canvas.getContext('2d');
    Spells.bind(kernel);
    resize();
    if (typeof PixelPipe !== 'undefined') PixelPipe.mount(canvas);
    idleScene(0);
  }

  function resize() {
    // the 2D canvas only carries screen overlays now (the world is composited on its own WebGL
    // canvas), so Performance mode can drop it to 1x without touching the pixel art
    const lite = Save.data.settings && Save.data.settings.perf;
    const maxDpr = lite ? 1 : (typeof document !== 'undefined' && document.body && document.body.classList.contains('touch')) ? 1.5 : 2;
    dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const cw = window.innerWidth, ch = window.innerHeight;
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px';
    if (typeof PixelPipe !== 'undefined') PixelPipe.resize(canvas.width, canvas.height, dpr);
    // fit the arena; allow a slight crop on odd aspect ratios instead of heavy letterboxing
    const scale = Math.min(cw / (W * 0.94), ch / (H * 0.9), Math.max(cw / W, ch / H));
    view.scale = scale; view.cw = cw; view.ch = ch;
    view.ox = (cw - W * scale) / 2; view.oy = (ch - H * scale) / 2;
    view.x0 = -view.ox / scale; view.y0 = -view.oy / scale;
    view.w = cw / scale; view.h = ch / scale;
    updateCam(0, true);
  }

  let shiftX = 0;   // screen-space offset for the menu scene (home menu column)
  function setShift(px) { shiftX = px; }

  // portrait phones: the arena is framed for width, so the camera zooms in further and sits higher,
  // leaving the lower part of the screen for the thumbs (joystick and attack buttons)
  const portraitView = () => view.ch > view.cw * 1.1;
  function wantZoom() {
    if (dev.camOverride) return dev.camOverride.z;
    if (dev.cinematic) return 1;
    if (state === 'idle') return portraitView() ? 1.35 : 1;
    return clamp(0.64 / view.scale, 1, portraitView() ? 2.05 : 1.42);
  }
  function updateCam(dt, snap) {
    const z = wantZoom();
    cam.z = snap ? z : lerp(cam.z, z, Math.min(1, dt * 3));
    let tx = W / 2, ty = H / 2;
    if (dev.camOverride) { tx = dev.camOverride.x; ty = dev.camOverride.y; }
    else if (cam.z > 1.001 && me()) {
      const r = me().root;
      tx = r.x; ty = Math.min(r.y - 70, H * 0.62);
    }
    const vw = view.w / cam.z, vh = view.h / cam.z;
    tx = clamp(tx, view.x0 + vw / 2, view.x0 + view.w - vw / 2);
    ty = clamp(ty, view.y0 + vh / 2, view.y0 + view.h - vh / 2);
    const f = snap ? 1 : Math.min(1, dt * 5);
    cam.x = lerp(cam.x, tx, f); cam.y = lerp(cam.y, ty, f);
    cam.x = clamp(cam.x, view.x0 + vw / 2, view.x0 + view.w - vw / 2);
    cam.y = clamp(cam.y, view.y0 + vh / 2, view.y0 + view.h - vh / 2);
    cam.k = view.scale * cam.z;
    const sx = state === 'idle' ? shiftX : 0;
    cam.sx = snap ? sx : lerp(cam.sx || 0, sx, Math.min(1, dt * 6));
    cam.ox = view.cw / 2 - cam.x * cam.k + cam.sx;
    cam.oy = view.ch * (portraitView() ? (state === 'idle' ? 0.31 : 0.42) : state === 'idle' ? 0.36 : 0.5) - cam.y * cam.k;   // the menu scene sits higher, clear of the mode deck
  }

  function setRealm(i) {
    const def = typeof i === 'object' ? i : null;
    realmIdx = def ? 3 : i; realm = def || REALMS[i];
    Fighter.SUN = { x: W * realm.sunPos[0], y: H * realm.sunPos[1], rim: mixHex(realm.sun || '#ffe2b0', realm.top, 0.35) };
    // outlines catch the light from the sun's side (aimed from a fighter at mid-stage)
    if (typeof PixelPipe !== 'undefined') PixelPipe.setLight(realm.sunPos[0] - 0.5, Math.min(realm.sunPos[1] - 0.62, -0.25), Fighter.SUN.rim);
    if (typeof PixelPipe !== 'undefined' && PixelPipe.setEnv && typeof lightingOf !== 'undefined') PixelPipe.setEnv(lightingOf(realm));
    amb.setRealm(realm, view);
    Sfx.setRealm(realmIdx);
    hooks.onRealm && hooks.onRealm(realmIdx);
  }
  const idleRealm = () => realmIdx;

  // variant reseeds island shapes so each stage looks a little different
  const ISLAND_MIN_W = 200;
  function buildArena(a, variant = 0) {
    arena = a;
    // no island narrower than 200: smaller ones were too hard to stand and fight on
    // floating islands (well above the lowest ground) are built thinner, so their undersides never crowd the fighting below
    const ground = Math.max(...a.isl.map(d => d[1]));
    islands = a.isl.map(([x, y, w, motion, extra], i) => {
      const W = Math.max(ISLAND_MIN_W, w);
      return new Island(x, y, W, { seed: 101 + i * 37 + realmIdx * 11 + variant * 7919, motion, rows: extra && extra.rows, depth: y < ground - 60 ? Math.min(110, W * 0.3 + 50) : 0 });
    });
  }

  const arenaNamed = n => ARENAS.find(a => a.name === n) || ARENAS[0];
  function spawnPoint() { const m = islands[0]; return { x: m.x, y: m.top }; }
  // a standing spot about dx from the spawn: on whichever island lies under that x (the one
  // closest in height to the spawn), else pulled back onto the spawn island
  function standNear(dx) {
    const sp = islands[0], x = sp.x + dx;
    const on = islands.filter(i => x >= i.left + 30 && x <= i.right - 30).sort((a, b) => Math.abs(a.top - sp.top) - Math.abs(b.top - sp.top))[0];
    if (on) return { x, y: on.top };
    return { x: clamp(x, sp.left + 40, sp.right - 40), y: sp.top };
  }

  function makePlayer() {
    const sp = spawnPoint();
    const f = new Fighter({
      x: sp.x - 120, y: sp.y, facing: 1, isPlayer: true, scale: 1.05, body: Cosmetics.colour().body, shade: Cosmetics.shadeOf(Cosmetics.colour().body),
      hp: pStats.hp, speed: 380 * pStats.speedMul, jumpV: 1060 * pStats.jumpMul, maxJumps: 2, weight: 1,
    });
    f.hat = Cosmetics.hat();
    if (run && run.twist === 'lowgrav') f.gMul = LOWGRAV;
    f.root.grounded = true; f.root.plat = islands[0];
    f.team = 'player';
    f.loadout = Save.loadout();
    f.elIdx = 0; f.swapT = 0; f.comboIdx = 0; f.comboT = 0;
    initSpirit(f); initStep(f);
    f.energy = 50; f.baseSpeed = f.speed;
    setPlayerElement(f, f.loadout[0], true);
    return f;
  }

  function setPlayerElement(f, id, quiet) {
    f.el = id;
    f.accent = AURA[id];
    f.capeColor = ELEMENT_BY_ID[id].deep;
    if (!quiet) {
      const h = f.hand();
      fx.burst(h.x, h.y, ELEMENT_BY_ID[id].color, 16, 220, { life: 0.4 });
      fx.ring(f.center().x, f.center().y, ELEMENT_BY_ID[id].color, 70, 0.35);
      Sfx.swap(id);
    }
    if (isMe(f)) hooks.onElement && hooks.onElement(id);
  }

  function clearField() {
    fx.clear();
    enemies = []; projectiles = []; zones = []; waves = []; strikes = []; spawns = []; pickups = [];
    hexes = []; quakes = []; chains = []; tolls = []; yanks = [];
    eruptions = []; walls = []; mines = []; resonances = []; dragons = []; lavas = []; coils = []; links = []; pianos = []; blasts = []; rhythmFreeze = false; pads = []; grasps = []; slots = []; geysers = []; clips = []; errors = []; glitchFx = 0;
    timeScale = 1; slowmo = 0; hitstop = 0; shake = 0; hurtFlash = 0; healFlash = 0; acc = 0; cineReset();
    Spells.clear(); tint = null; volatiles = []; flowReset();
    combo.n = 0; combo.t = 0; combo.best = 0;
    input.attack = false; input.ward = false; input.queued = {}; enemyVines = [];
  }

  /* menu backdrop: the hero shows off moves against a sparring dummy */
  function idleScene(r) {
    stopOnline();
    state = 'idle'; mode = null; paused = false; run = null; preview = null;
    setRealm(r);
    pStats = Save.playerStats();
    buildArena(arenaNamed('Cliffside Steps'));
    clearField();
    player = makePlayer();
    const sp = islands[0];
    const ds = standNear(170), dummy = spawnEnemyAt({ type: 'grunt', element: realm.element, d: 0 }, ds.x, ds.y, true);
    dummy.decor = true; dummy.facing = -1;
    idleDemo = { t: 1.5, i: 0 };
  }

  function start(opts) {
    mode = opts.mode;
    paused = false;
    pStats = Save.playerStats();
    run = { kills: 0, ringouts: 0, hits: 0, essence: 0, essenceRemainder: 0, dmgTaken: 0, r: opts.r || 0, s: opts.s || 0, falls: 0 };
    // armed Shop items are spent on a stage, an Endless run or a Rift run
    run.items = mode === 'stage' || mode === 'endless' || mode === 'rift' ? Cosmetics.consume() : [];
    applyItems(run.items);
    if (mode === 'stage') {
      stageDef = buildStage(opts.r, opts.s);
      run.twist = stageDef.twist || 'none';
      setRealm(opts.r);
      buildArena(stageDef.arena, 1 + opts.r * 16 + opts.s);
      waveIdx = -1;
      initGoal();
    } else if (mode === 'rift') {
      // the Rift: endless floors of rising danger, a relic between each, a tamer or a Great Spirit every few
      run.rift = { floor: 1, relics: [], mods: riftMods([]) };
      if (Save.data.riftRun) { Save.data.riftRun = null; Save.save(); }
      applyRelicStats(run.rift);
      stageDef = riftFloor(1, run.rift.seed = randi(1, 99999));
      run.twist = stageDef.twist;
      setRealm(stageDef.realm);
      buildArena(stageDef.arena, 7000 + run.rift.seed);
      waveIdx = -1;
    } else if (mode === 'tutorial' || mode === 'test') {
      stageDef = null;
      setRealm(0);
      buildArena(ARENAS[0]);
      if (mode === 'tutorial') run.tut = { moved: 0, jumped: 0, attacks: 0, powers: 0, hits: 0 };
    } else {
      stageDef = null;
      setRealm(0);
      buildArena(arenaNamed('Offset Bridges'));
      endlessWaveNo = 0;
    }
    clearField();
    player = makePlayer();
    player.invuln = 1;
    if (mode === 'tutorial') {
      const sp = islands[0];
      const ds = standNear(200), dummy = spawnEnemyAt({ type: 'grunt', element: 'nature', d: 0 }, ds.x, ds.y, true);
      dummy.decor = true; dummy.facing = -1;
    }
    if (mode === 'test') spawnTestDummy();
    waveTimer = 1.0;
    run.clock = 0;
    pickupTimer = rand(9, 13);
    state = 'play';
    readyT = 0; readyN = -1;
    Platform.gameplayStart();
    hooks.onStart && hooks.onStart();
  }

  /* Rogue tamer (the Rift's mid-boss): built like a player (upgrades, three spirits it swaps
     between, energy, ward and dash) and played by the AI; skill scales with the floor */
  function spawnRival(rv) {
    const sp = islands[0];
    const x = clamp(sp.x + 240, sp.left + 70, sp.right - 70);
    const u = rv.stats;
    const f = spawnEnemyAt({ type: 'rival', element: rv.loadout[0], d: rv.d, scale: 1.05, weight: 1, hp: Math.round(u.hp * (rv.hpMul || 1)), rival: true, hat: rv.hat || null, boss: { name: rv.name, title: rv.title.toUpperCase() } }, x, sp.top, true);
    f.body = rv.body; f.shade = mixHex(rv.body, '#10131b', 0.16);
    f.speed = 400 * u.speedMul; f.jumpV = 1060 * u.jumpMul;
    f.facing = -1;
    const ai = f.ai;
    ai.rvSrc = rv;
    ai.rv = u; ai.loadout = rv.loadout; ai.elIdx = 0; ai.swapT = rand(3, 5);
    ai.stats.cdMul = u.cdMul * 0.85;          // attacks come a little quicker than a player's base rate
    ai.stats.think *= 0.7;                    // reads and reacts faster
    ai.thinkT = 1.4;   // a beat to get ready before the first exchange
    initSpirit(f); initStep(f);
    setRivalElement(f, rv.loadout[0], true);
    return f;
  }
  function setRivalElement(f, id, quiet) {
    f.el = id; f.accent = AURA[id]; f.capeColor = ELEMENT_BY_ID[id].deep;
    f.ai.kit = enemyKit(id, 'boss', realm.id);
    if (f.ai.d < 0.55) f.ai.kit.powers = f.ai.kit.powers.slice(0, 1);   // low ranks: one power per element
    if (!quiet) {
      const h = f.hand();
      fx.burst(h.x, h.y, ELEMENT_BY_ID[id].color, 16, 220, { life: 0.4 });
      fx.ring(f.center().x, f.center().y, ELEMENT_BY_ID[id].color, 70, 0.35);
      Sfx.swap(id);
    }
  }


  // lead seconds of the round banner, then 3 · 2 · 1 at COUNT_STEP each, then FIGHT
  const COUNT_STEP = 0.75;
  function startCount(lead) {
    readyT = lead + COUNT_STEP * 3; readyN = 4;
    input.queued = {}; input.attack = false;
  }
  function countTick(dt) {
    readyT = Math.max(0, readyT - dt);
    const n = readyT <= 0 ? 0 : Math.ceil(readyT / COUNT_STEP);
    if (n < readyN && n <= 3) {
      readyN = n;
      hooks.onCount && hooks.onCount(n);
      Sfx.count(n);
      if (n === 0) {
        shake = Math.max(shake, 10);
        input.queued = {}; input.attack = false;   // nothing pressed early fires at the bell
        for (const e of enemies) if (e.ai && e.ai.rival) e.ai.thinkT = 0.35;
        for (const h of humans()) h.invuln = Math.max(h.invuln, 0.5);
      }
    }
  }
  const counting = () => readyT > 0;

  /* Testing ground: a passive dummy that can be killed and comes back */
  function spawnTestDummy() {
    const sp = islands[0];
    const ds = standNear(220), d = spawnEnemyAt({ type: 'grunt', element: 'none', d: 0.4, hpMul: 3 }, ds.x, ds.y, true);
    d.dummy = true; d.facing = -1;
    return d;
  }

  /* -------------------------------------------------------- enemies */
  // Keep rear limbs readable: shaded, but only subtly darker than the torso.
  function bodyColors(el, type) {
    const E = ELEMENT_BY_ID[el] || NEUTRAL;
    const vivid = E.color || E.deep || '#e6e1d6';
    const bodyMix = type === 'boss' ? 0.68 : type === 'brute' ? 0.76 : 0.82;
    if (type === 'boss' || type === 'rival' || el === 'none') {
      const body = mixHex(mixHex(E.deep, vivid, bodyMix), '#2a2238', type === 'boss' ? 0.22 : 0.3);
      return [body, mixHex(body, '#10131b', type === 'boss' ? 0.16 : 0.13)];
    }
    // Hollows are spirits gone dark: deep ink tinted by the spirit they fell from, so they stand out
    // against pale skies and snowfields alike, lit by their own glowing core and veins (ragdoll.js)
    const body = mixHex(mixHex(E.deep, vivid, 0.42), '#110d18', type === 'brute' ? 0.66 : 0.72);
    // rear limbs: a step darker, still clearly a limb
    const shade = mixHex(body, '#0b0911', 0.24);
    return [body, shade];
  }

  const AI_KINDS = new Set(['nova', 'updraft', 'dash', 'wave', 'slam', 'strike', 'zone', 'blink', 'shield', 'heal', 'beam', 'projectile', 'pillars', 'orbit', 'pull', 'crush', 'resonance', 'fatal', 'rhythm']);
  // a foe's kit is its spirit's: the basic attack for everyone, spells for brutes and bosses,
  // and bosses (and Arena rivals) also carry the Unleash. Hollows without a matching basic use
  // the Hollow's own claw and bolt.
  // the Shade Stalker's signature: a long, low lunge through the hero (telegraphed by a line on the ground)
  const HUSK_POUNCE = { id: 'husk_pounce', name: 'Pounce', slot: 'p1', kind: 'dash', pose: 'dash', icon: 'shadowstep', cd: 3.2, windup: 0.36, active: 0.17, recover: 0.42, speed: 1100, dmg: 8, knock: 420, lift: 0.35 };
  const BULWARK_BASH = { id: 'bulwark_bash', name: 'Shield Bash', slot: 'p1', kind: 'dash', pose: 'dash', icon: 'shield', cd: 5, windup: 0.55, active: 0.24, recover: 0.6, speed: 980, dmg: 9, knock: 950, lift: 0.22, roleOnly: true };
  const TITAN_SLAM = { id: 'titan_slam', name: 'Seismic Slam', slot: 'p1', kind: 'foe', foe: 'slam', pose: 'oxslam', cd: 5.5, windup: 0.9, active: 0.1, recover: 0.65, noSigil: true, roleOnly: true };
  const HEX_SIGIL = { id: 'hex_sigil', name: 'Hex Sigil', slot: 'main', kind: 'foe', foe: 'hex', pose: 'cast', type: 'ranged', cd: 3.0, windup: 0.45, active: 0.1, recover: 0.35, noSigil: true, roleOnly: true };
  const SHADE_LUNGE = { id: 'shade_lunge', name: 'Shade Lunge', slot: 'p1', kind: 'dash', pose: 'dash', icon: 'shadowstep', cd: 3.4, windup: 0.4, active: 0.2, recover: 0.42, speed: 1350, dmg: 11, knock: 560, lift: 0.4 };
  // Chain Reaver: hurls a hooked chain along a line it locks on; a caught hero is reeled in and flung toward the nearer drop
  const REAVER_HOOK = { id: 'reaver_hook', name: 'Chain Hook', slot: 'p1', kind: 'foe', foe: 'hook', pose: 'cast', cd: 4.4, windup: 0.42, active: 0.1, recover: 0.55, noSigil: true, roleOnly: true };
  // Tollkeeper: strikes the bell on its back; the ring silences a hero on the ground and hastens the pack
  const TOLL_BELL = { id: 'toll_bell', name: 'Toll', slot: 'p1', kind: 'foe', foe: 'toll', pose: 'oxslam', cd: 6.5, windup: 0.6, active: 0.1, recover: 0.6, noSigil: true, roleOnly: true };
  function enemyKit(el, type) {
    const E = ELEMENT_BY_ID[el];
    const ok = m => m && !m.noAI;
    const shooter = type === 'caster' || type === 'shaman';            // keeps its distance
    const brawler = type === 'stalker' || type === 'warden';           // close-in roles never shoot
    const extra = type === 'stalker' ? [SHADE_LUNGE] : type === 'grunt' ? [HUSK_POUNCE] : [];
    // the new roles carry only their own rule's moves
    if (type === 'caster') return { melee: null, ranged: null, powers: [HEX_SIGIL], ult: null };
    if (type === 'mite' || type === 'flyer') return { melee: null, ranged: null, powers: [], ult: null };
    if (type === 'shaman') return { melee: null, ranged: E && E.moves[0].type === 'ranged' ? E.moves[0] : HOLLOW_BOLT, powers: [], ult: null };
    if (type === 'warden') return { melee: E && E.moves[0].type === 'melee' ? E.moves[0] : HOLLOW_CLAW, ranged: null, powers: [BULWARK_BASH], ult: null };
    if (type === 'brute') return { melee: E && E.moves[0].type === 'melee' ? E.moves[0] : HOLLOW_CLAW, ranged: null, powers: [TITAN_SLAM], ult: null };
    if (type === 'reaver') return { melee: E && E.moves[0].type === 'melee' ? E.moves[0] : HOLLOW_CLAW, ranged: null, powers: [REAVER_HOOK], ult: null };
    if (type === 'toller') return { melee: HOLLOW_CLAW, ranged: null, powers: [TOLL_BELL], ult: null };
    if (!E) return { melee: shooter ? null : HOLLOW_CLAW, ranged: type === 'grunt' || brawler ? null : HOLLOW_BOLT, powers: extra, ult: null };
    const [main, p1, p2, ult] = E.moves;
    const melee = type === 'shaman' ? null : main.type === 'melee' ? main : type === 'caster' ? null : HOLLOW_CLAW;
    const ranged = brawler ? null : main.type === 'ranged' ? main : type === 'grunt' ? null : HOLLOW_BOLT;
    let powers = extra;
    if (type === 'brute' || type === 'caster') powers = [p1, p2].filter(ok).slice(type === 'caster' ? 1 : 0, type === 'caster' ? 2 : 1);
    if (type === 'boss' || type === 'rival') powers = [p1, p2].filter(ok);
    return { melee, ranged, powers, ult: (type === 'boss' || type === 'rival') && ok(ult) ? ult : null };
  }

  function spawnEnemyAt(spec, x, y, instant, isl) {
    const T = ENEMY_TYPES[spec.type];
    const stats = enemyStats(spec.type, spec.d);
    if (spec.dmgBoost) stats.dmgMul *= spec.dmgBoost;
    if (spec.cdMul) { stats.cdMul *= spec.cdMul; stats.think *= spec.cdMul; }
    const [body, shade] = bodyColors(spec.element, spec.type);
    const f = new Fighter({
      x, y: instant ? y : y - 520, facing: player && x > player.root.x ? -1 : 1, scale: (spec.scale || T.scale) * (spec.elite ? 1.2 : 1),
      kind: spec.type, el: spec.element, body, shade, accent: AURA[spec.element], weight: (spec.weight || T.weight) * (spec.elite ? 1.4 : 1),
      speed: T.speed * (1 + Math.min(spec.d, 1.2) * 0.3) * (spec.speedMul || 1), jumpV: 1000, maxJumps: spec.type === 'boss' ? 3 : 2,
      // bosses (and rival bosses) carry 15% less health so the fight ends before it drags
      hp: Math.round((spec.hp || stats.hp * (spec.hpMul || 1)) * (spec.boss ? 0.85 : 1)),
    });
    f.team = 'enemy';
    if (spec.elite) f.elite = true;
    if (spec.hat) f.hat = spec.hat;
    if (spec.frenzy || spec.speedMul > 1) f.frenzy = true;
    if (run && run.twist === 'lowgrav') f.gMul = LOWGRAV;
    f.ai = { stats, thinkT: 0.6, kit: enemyKit(spec.element, spec.type, realm.id), boss: spec.boss || null, rival: !!spec.rival, summoned: 0, d: spec.d, jumpCd: 0, grace: 1, seen: 0 };
    // Spirit-Touched: some Husks and Grave Oxen keep their spirit's power and add a long-range lance
    if (spec.spirit == null && (spec.type === 'grunt' || spec.type === 'brute') && spec.element !== 'none' && !spec.boss && mode !== 'tutorial' && mode !== 'test')
      spec.spirit = rand(0, 1) < (spec.type === 'brute' ? 0.4 : 0.22 + 0.16 * Math.min(1, spec.d || 0));
    if (spec.spirit) { f.spiritTouched = true; f.ai.kit = Object.assign({}, f.ai.kit, { ranged: SPIRIT_LANCE }); }
    initBreak(f);
    if (spec.affix) applyAffix(f, spec.affix);
    if (spec.champion) { f.champion = true; f.ai.boss = spec.boss; }
    if (spec.phases) f.ai.phases = 1;
    f.spec = spec;
    hostSetup(f);
    if (FOE_TIPS[spec.type] && mode !== 'tutorial' && state !== 'idle') {
      const seen = Save.data.seenFoes || (Save.data.seenFoes = {});
      // first sighting: a small NEW tag over its head (the tip itself lives in the Codex and the pause screen)
      if (!seen[spec.type]) { seen[spec.type] = 1; Save.save(); f.newTagT = time + 4; }
    }
    if (instant) { f.root.grounded = true; f.root.plat = islands.find(i => x >= i.left && x <= i.right && Math.abs(i.top - y) < 4) || null; }
    else { f.root.grounded = false; f.root.vy = 600; f.root.ghostTo = isl || null; }
    enemies.push(f);
    if (spec.type === 'boss') { hooks.onBoss && hooks.onBoss(f); shake = Math.max(shake, 12); Sfx.boom(1.5); }
    return f;
  }

  function queueSpawn(spec, placement = null) {
    let isl, x;
    if (placement) {
      isl = placement.isl;
      const margin = Math.min(45, isl.w * 0.18);
      x = clamp(placement.x, isl.left + margin, isl.right - margin);
    } else {
      const away = islands.filter(i => !(player && player.root.plat === i));
      isl = spec.type === 'boss' ? islands[0] : pick(away.length ? away : islands);
      const margin = Math.min(60, isl.w * 0.3);
      // Portals open as far from the hero as the island allows (single-island arenas included).
      x = rand(isl.left + margin, isl.right - margin);
      if (player) for (let k = 0; k < 6; k++) { const c = rand(isl.left + margin, isl.right - margin); if (Math.abs(c - player.root.x) > Math.abs(x - player.root.x)) x = c; }
      if (spec.type === 'boss') x = player.root.x < isl.x ? isl.right - 120 : isl.left + 120;
    }
    spawns.push({ spec, isl, ox: x - isl.x, t: 1.0, el: spec.element });
    Sfx.portal();
  }

  // Allocate portal positions per wave, not per enemy, so independently queued enemies
  // cannot accidentally cluster at the same rough spawn spot.
  function queueSpawnWave(specs) {
    if (!specs.length) return;
    if (specs.some(spec => spec.type === 'boss')) {
      specs.forEach(spec => queueSpawn(spec));
      return;
    }

    const maxPerPosition = specs.length === 2 ? 1 : 2;
    const makePositions = sourceIslands => {
      const positions = [];
      sourceIslands.forEach(isl => {
        const margin = Math.min(45, isl.w * 0.18);
        const left = isl.left + margin, right = isl.right - margin;
        const span = Math.max(0, right - left);
        // Use distinct left/right zones on small islands and three zones on wider islands.
        const ratios = span >= 420 ? [0.18, 0.5, 0.82] : span >= 180 ? [0.14, 0.86] : [0.5];
        ratios.forEach((ratio, zone) => {
          positions.push({ isl, x: left + span * ratio, key: islands.indexOf(isl) + ':' + zone, margin });
        });
      });
      return positions;
    };

    const awayIslands = islands.filter(isl => !(player && player.root.plat === isl));
    const awayPositions = makePositions(awayIslands);
    // Prefer platforms away from the player, but use the whole arena if that would
    // force enemies to reuse a rough position beyond the allowed limit.
    let positions = awayPositions.length * maxPerPosition >= specs.length
      ? awayPositions : makePositions(islands);

    const used = new Map();
    const placements = [];
    for (const spec of specs) {
      let available = positions.filter(pos => (used.get(pos.key) || 0) < maxPerPosition);
      if (!available.length) {
        positions = makePositions(islands);
        available = positions.filter(pos => (used.get(pos.key) || 0) < maxPerPosition);
      }

      // Spread across empty positions before allowing a second enemy into any one area.
      const minUsed = Math.min(...available.map(pos => used.get(pos.key) || 0));
      available = available.filter(pos => (used.get(pos.key) || 0) === minUsed);
      if (player) {
        available.sort((a, b) => {
          const da = Math.hypot(a.x - player.root.x, a.isl.top - player.root.y);
          const db = Math.hypot(b.x - player.root.x, b.isl.top - player.root.y);
          return db - da;
        });
        // Keep some randomness while favouring positions furthest from the player.
        available = available.slice(0, Math.min(3, available.length));
      }
      const pos = pick(available);
      const count = used.get(pos.key) || 0;
      used.set(pos.key, count + 1);
      // If a larger wave needs two enemies in the same rough area, stagger their
      // portal positions a little so they do not appear perfectly stacked.
      const offset = maxPerPosition === 2 ? (count === 0 ? -22 : 22) : rand(-8, 8);
      placements.push({ isl: pos.isl, x: clamp(pos.x + offset, pos.isl.left + pos.margin, pos.isl.right - pos.margin) });
    }

    specs.forEach((spec, i) => queueSpawn(spec, placements[i]));
  }

  const aliveEnemies = () => enemies.filter(e => e.alive && !e.decor);
  // the sparring dummy (menu demo / training) can be hit; elsewhere decor fighters are ignored
  const blocked = t => t.decor && !(mode === 'tutorial' || state === 'idle');
  const opponents = f => (f.team === 'player' ? enemies.filter(e => e !== f && e.team !== 'player') : player ? [player] : []);

  /* ----------------------------------------------------- spirit combat core
     Spirit Energy: basic hits charge it, spells spend it. Weave: the last hit of a basic chain
     empowers the next spell. Ward: hold to guard, start it just before a hit to Perfect Ward
     (no damage, reflect bolts, stagger the attacker). Break: damage fills a foe's seal; when it
     breaks they are stunned and take more, and finishing a Broken foe Purifies it. Bond: fills
     as you fight; at full, Unleash your spirit. */
  const ENERGY_MAX = 100, BOND_MAX = 100, PERFECT_WINDOW = 0.2, WARD_DRAIN = 9, WEAVE_T = 1.5;
  const BRK_BASE = { grunt: 40, caster: 38, brute: 95, stalker: 34, warden: 78, shaman: 40, mite: 20, flyer: 30, boss: 240, rival: 130 };
  let tint = null;   // full-screen wash for Unleashes: { col, a, t, max }
  const kernel = {
    applyHit: (a, t, o) => applyHit(a, t, o), opponents: f => opponents(f), blocked: t => blocked(t),
    islands: () => islands, fx, time: () => time, player: () => player, enemies: () => enemies,
    shake: n => { shake = Math.max(shake, n); }, hitstop: n => { hitstop = Math.max(hitstop, n); }, slowmo: n => { slowmo = Math.max(slowmo, n); },
    teleport: (f, x, y) => teleport(f, x, y), heal: (f, n) => heal(f, n), aim: f => (f.isPlayer ? aimOf(f) : null),
    tint: (col, a, dur) => { tint = { col, a, t: dur, max: dur }; },
    flashText: (x, y, str, col, size) => fx.text(x, y, str, col, size || 26, { dur: 1 }),
    banner: text => hooks.onBanner && hooks.onBanner(text),
    gainEnergy: (f, n) => gainEnergy(f, n),
    breakFoe: t => breakFoe(t),
    nearestIsland: x => nearestIsland(x),
    state: () => state,
    kill: (t, a) => { if (t && t.alive && !t.decor) { const c = t.center(); kill(t, a, Math.sign(c.x - (a ? a.root.x : c.x)) * 400 || 400, -400, P.PELVIS); } },
    gems: (n, x, y) => grantEssence(n, x, y),
    lowGrav: () => (run && run.twist === 'lowgrav' ? LOWGRAV : 1),
    ringOut: t => { if (t && t.alive && !t.gone && !t.isPlayer) ringOut(t); },
  };
  const usesEnergy = f => !!(f && (f.isPlayer || (f.ai && f.ai.rival)) && state === 'play');
  function gainEnergy(f, n) {
    if (!f || f.energy == null) return;
    if (n > 0 && f.spiritFrenzyT > 0) n *= 0.35;   // damp energy gain while Frenzy is active so it cannot chain infinitely
    f.energy = clamp(f.energy + n, 0, ENERGY_MAX);
  }
  function gainBond(f, n) {
    if (!f || f.bond == null || state !== 'play') return;
    const was = f.bond;
    if (f.isPlayer) n *= RM().bondGain;
    f.bond = clamp(f.bond + n, 0, BOND_MAX);
    if (f.isPlayer && was < BOND_MAX && f.bond >= BOND_MAX) { if (isMe(f)) { hooks.onBondFull && hooks.onBondFull(); Sfx.unlock(); } const c = f.center(); fx.ring(c.x, c.y, AURA[f.el], 120, 0.5, 8); fx.text(c.x, c.y - 120, 'UNLEASH READY', AURA[f.el], 22, { dur: 1.1 }); }
  }
  function initSpirit(f) {
    f.energy = 35; f.bond = f.isPlayer ? 0 : 20; f.weaveT = 0; f.ward = null; f.wardLock = 0;
    f.spiritFrenzyT = 0; f.frenzyArmed = true; f.frenzyCd = 0;
  }
  // Spirit Frenzy: a full spirit bar burns down from 100 to 20 over 3.5 s for +15% damage,
  // +10% speed and -30% power cost; enters an 8 s cooldown after ending so it feels earned, not spammy
  const FRENZY_DUR = 3.5, FRENZY_FLOOR = 20, FRENZY_CD = 8;
  function startSpiritFrenzy(f) {
    f.spiritFrenzyT = FRENZY_DUR; f.frenzyArmed = false; f.baseSpeed = f.baseSpeed || f.speed;
    if (!(f.speedBuffT > 0) && !(f.haste > 0)) f.speed = f.baseSpeed * 1.1;
    f.frenzyDur = FRENZY_DUR;
    const c = f.center(), col = AURA[f.el] || '#ffd27a', s = f.s || 1;
    // the eruption: a white flash, two rings racing out and a column of sparks thrown upward
    fx.ring(c.x, c.y, '#ffffff', 46 * s, 0.22, 4);
    fx.ring(c.x, c.y, col, 78 * s, 0.4, 5);
    fx.ring(c.x, c.y + 40 * s, col, 110 * s, 0.55, 3);
    fx.sparks(c.x, c.y, 0, -1, col, FX.lite ? 6 : 12, 520);
    fx.text(c.x, c.y - 92 * s, 'FRENZY', col, 16, { dur: 0.9 });
    if (f.isPlayer && isMe(f)) { Sfx.frenzy(); hooks.onFrenzy && hooks.onFrenzy(true); }
  }
  function endSpiritFrenzy(f) {
    f.spiritFrenzyT = 0;
    f.frenzyCd = FRENZY_CD;
    if (!(f.speedBuffT > 0) && !(f.haste > 0)) f.speed = f.baseSpeed;
    if (f.isPlayer && isMe(f)) hooks.onFrenzy && hooks.onFrenzy(false);
  }
  function spiritFrenzyTick(f, dt) {
    if (!usesEnergy(f) || !f.alive) { if (f.spiritFrenzyT > 0) endSpiritFrenzy(f); return; }
    if (f.frenzyCd > 0) f.frenzyCd = Math.max(0, f.frenzyCd - dt);
    if (f.spiritFrenzyT > 0) {
      f.spiritFrenzyT -= dt;
      if (f.energy > FRENZY_FLOOR) f.energy = Math.max(FRENZY_FLOOR, f.energy - (ENERGY_MAX - FRENZY_FLOOR) / FRENZY_DUR * dt);
      if (f.spiritFrenzyT <= 0) endSpiritFrenzy(f);
      return;
    }
    if (f.energy < ENERGY_MAX - 0.5) f.frenzyArmed = true;
    else if (f.frenzyArmed && !(f.frenzyCd > 0)) startSpiritFrenzy(f);
  }
  function initBreak(e) {
    const base = BRK_BASE[e.kind] || 50;
    e.brkMax = Math.round(base * (1 + Math.min(e.ai ? e.ai.d : 0, 1.5) * 0.45) * (e.elite ? 1.6 : 1));
    e.brk = 0; e.brkT = 0; e.brokenT = 0; e.brkImmune = 0;
  }
  function breakFoe(t) {
    if (!t.alive || t.brokenT > 0 || t.decor || t.dummy) return;
    t.brokenT = t.kind === 'boss' ? 3.4 : t.ai && t.ai.rival ? 2 : 2.6;
    if (run && state === 'play') run.breaks = (run.breaks || 0) + 1;
    t.brk = t.brkMax; t.action = null; t.dash = null;
    t.status.shock = Math.max(t.status.shock, 0.5);
    const c = t.center();
    fx.ring(c.x, c.y, '#ffe9a8', 140, 0.5, 12); fx.stars(c.x, c.y, '#ffe9a8', 12, 420); fx.sigil(c.x, c.y, '#ffe9a8', 70, 0.7);
    fx.text(c.x, c.y - 110, 'BREAK!', '#ffe066', 34, { dur: 1.1 });
    shake = Math.max(shake, 10); hitstop = Math.max(hitstop, 0.09); Sfx.boom(1.1);
    hooks.onBreak && hooks.onBreak(t);
    if (t.plates) {
      // the Grave Ox's stone fists crack and fall away for good
      t.plates = false; t.armorT = 0;
      for (const h of [P.FHAND, P.BHAND]) { const p = t.pts[h]; fx.chunks(p.x, p.y, '#8d8a96', 9, 420, 10); fx.chunks(p.x, p.y, '#5e5a68', 5, 300, 8); }
    }
    if (t.kind === 'flyer') groundFlyer(t, 3);
  }
  // the player's ward: start, drain, break, end
  function wardTick(f, dt) {
    f.wardLock = Math.max(0, (f.wardLock || 0) - dt);
    f.weaveT = Math.max(0, (f.weaveT || 0) - dt);
    if (!f.ward) return;
    f.ward.t += dt;
    if (state === 'play') f.energy = Math.max(0, f.energy - WARD_DRAIN * dt);
    if (!f.alive || f.mode !== 'active' || f.action || f.status.freeze > 0) { endWard(f, true); return; }
    if (state === 'play' && f.energy <= 0) {
      // guard broken: the ward shatters and leaves you dazed
      endWard(f, true); f.wardLock = 1.2; f.status.shock = Math.max(f.status.shock, 0.8);
      const c = f.center(); fx.burst(c.x, c.y, '#cfe8ff', 18, 300, { kind: 'shard' }); fx.text(c.x, c.y - 100, 'WARD BROKEN', '#ff8a8a', 22, { dur: 0.9 }); Sfx.freeze();
    }
  }
  function startWard(f) {
    if (f.ward || f.wardLock > 0 || !f.canAct || f.action) return false;
    if (usesEnergy(f) && f.energy < 4) { Sfx.denied(); return false; }
    f.ward = { t: 0, parried: false };
    Sfx.shield();
    return true;
  }
  function endWard(f, forced) {
    if (!f.ward) return;
    // a tapped ward that caught nothing leaves a short opening, so it can't be mashed
    if (!forced && !f.ward.parried && f.ward.t < PERFECT_WINDOW + 0.05) f.wardLock = 0.45;
    else if (!forced) f.wardLock = 0.12;
    f.ward = null;
  }
  // returns null to let the hit through (modified in o), or 'blocked' when the ward ate it
  function wardHit(att, t, o) {
    const W = t.ward;
    if (!W || o.unblockable || !att || att === t) return null;
    const c = t.center();
    if (t.isPlayer && RM().thorns && att.alive && !att.decor) { const ac = att.center(); applyHit(t, att, { mv: null, el: 'nature', dmg: RM().thorns, knock: 180, lift: 0.1, dirX: Math.sign(ac.x - c.x) || 1, dirY: 0, idx: P.PELVIS, px: ac.x, py: ac.y, quiet: true, noGain: true }); }
    if (W.t <= PERFECT_WINDOW * (t.isPlayer ? RM().parryWin : 1) || W.parried) {
      W.parried = true; W.t = 0;   // a parry refreshes the window, so a quick flurry can be parried in full
      t.invuln = Math.max(t.invuln, 0.12);
      if (o.proj && Spells.reflect(o.proj, t)) fx.text(o.px, o.py - 30, 'REFLECT', '#bfe9ff', 18, { dur: 0.7 });
      else if (att.alive && att.mode === 'active') {
        att.action = null; att.dash = null;
        const d = Math.sign(att.root.x - t.root.x) || 1;
        att.root.vx = d * 420 / (att.weight || 1); att.root.vy = -220; att.root.grounded = false; att.root.plat = null; att.knockT = 0.35;
        if (att.brkMax) { att.brk = Math.min(att.brkMax, att.brk + att.brkMax * 0.45); att.brkT = 2.5; if (att.brk >= att.brkMax) breakFoe(att); }
        att.status.shock = Math.max(att.status.shock, 0.6);
      }
      gainEnergy(t, 14); gainBond(t, 12);
      fx.ring(c.x, c.y, '#fff3c4', 110, 0.35, 10); fx.sigil(c.x, c.y, '#fff3c4', 64, 0.45); fx.stars(o.px, o.py, '#fff3c4', 8, 380);
      fx.text(c.x, c.y - 110, 'PERFECT WARD', '#fff3c4', 24, { dur: 0.9 });
      slowmo = Math.max(slowmo, 0.22); hitstop = Math.max(hitstop, 0.06); Sfx.shield(); Sfx.zap();
      if (isMe(t)) { cineImpact(c.x, c.y, 0.05); cinePunch(c.x, c.y, 0.07, 0); cineLines(c.x, c.y, 0.3, '#fff3c4'); }
      if (run) run.parries = (run.parries || 0) + 1;
      if (t.isPlayer) flowGain(35);
      if (isMe(t)) hooks.onParry && hooks.onParry();
      return 'blocked';
    }
    // a held ward: most of the hit is absorbed, at the cost of energy
    const cost = o.dmg * 0.9;
    t.energy = Math.max(0, t.energy - cost);
    o.dmg *= 0.25; o.knock *= 0.2; o.lift = 0; o.wardChip = true;
    fx.burst(o.px, o.py, '#cfe8ff', 6, 200); fx.ring(c.x, c.y, '#cfe8ff', 70, 0.2, 5);
    return null;
  }

  /* --------------------------------------------- spirit step, flow, relics */
  /* Spirit Step: a short burst dash with two charges. It slips through attacks (a brief
     window of no-hit frames); slipping a real attack is a PERFECT STEP, which drops the foes
     around you into Spirit Time (they crawl for a moment), refunds the charge and primes a
     Counter (the next hit lands for +50%). A step also cancels a basic attack's follow-through. */
  const STEP_SPEED = 1180, STEP_T = 0.17, STEP_IFRAME = 0.17, STEP_RECHARGE = 0.95, STEP_MAX = 2, SPIRIT_SLOW = 0.3;
  // relic mods for the Rift (plain defaults anywhere else)
  const RM = () => (run && run.rift ? run.rift.mods : RIFT_BASE_MODS);
  const stepMax = f => STEP_MAX + (f.isPlayer ? RM().steps : 0);
  function initStep(f) { f.steps = stepMax(f); f.stepCd = 0; f.stepIT = 0; f.airStep = false; f.counterT = 0; f.timeSlow = 0; }
  function canStepCancel(f) {
    const A = f.action;
    if (!A) return true;
    // basic attacks can be cut short once they've swung; the hero's spells can be stepped out of
    // once they've gone off; Unleashes and locked moves commit you
    if (A.move.slot === 'main') return A.fired && !A.lock;
    return !!f.isPlayer && (A.move.slot === 'p1' || A.move.slot === 'p2') && A.fired && !A.lock && !A.hold && A.t > A.move.windup + 0.1;
  }
  function spiritStep(f, dir) {
    if (!f || !f.alive || f.mode !== 'active' || f.status.freeze > 0 || f.brokenT > 0 || f.engulf || f.burrow || f.zip) return false;
    if (state !== 'play' || f.dash || (f.steps | 0) <= 0 || (!f.root.grounded && f.airStep) || !canStepCancel(f)) { if (isMe(f) && (f.steps | 0) <= 0) Sfx.denied(); return false; }
    if (f.action) f.action = null;
    if (f.ward) endWard(f, true);
    f.stepAt = time;
    if (f.steps >= stepMax(f)) f.stepCd = STEP_RECHARGE * (f.isPlayer ? RM().stepCd : 1);
    f.steps--;
    if (!f.root.grounded) f.airStep = true;
    const d = dir || f.facing || 1;
    f.facing = d;
    if (f.hold && f.hold.chain) slipChain(f);   // a Spirit Step slips the Chain Reaver's hook
    f.dash = { t: STEP_T, vx: d * STEP_SPEED, vy: f.root.grounded ? 0 : -40 };
    f.stepIT = STEP_IFRAME * (f.isPlayer ? RM().parryWin : 1);
    f.stepPerfect = false;
    f.knockT = 0;
    const c = f.center();
    fx.ring(c.x, c.y, AURA[f.el] || '#ffffff', 60, 0.22, 4);
    for (let i = 0; i < 10; i++) fx.add({ x: c.x + rand(-16, 16), y: c.y + rand(-50, 40), vx: -d * rand(200, 520), vy: rand(-40, 40), color: pick([AURA[f.el] || '#ffffff', '#ffffff']), size: rand(2.5, 5), life: rand(0.18, 0.32), drag: 2 });
    Sfx.blink();
    if (f.isPlayer && run && run.tut) run.tut.steps = (run.tut.steps || 0) + 1;
    return true;
  }
  // an attack met the step's no-hit window
  function perfectStep(f, att) {
    f.invuln = Math.max(f.invuln, 0.25);
    if (f.stepPerfect) return;
    f.stepPerfect = true;
    const c = f.center(), dur = 1.35 * (f.isPlayer ? RM().spiritTime : 1);
    for (const e of opponents(f)) {
      if (!e.alive || e.decor) continue;
      const ec = e.center();
      if (dist(c.x, c.y, ec.x, ec.y) < 600 || e === att) e.timeSlow = Math.max(e.timeSlow || 0, dur * (e.kind === 'boss' ? 0.55 : 1));
    }
    if (f.steps < stepMax(f)) f.steps++;
    gainEnergy(f, 10); gainBond(f, 8);
    f.counterT = 1.6;
    fx.ring(c.x, c.y, '#c9f3ff', 180, 0.45, 8); fx.sigil(c.x, c.y, '#c9f3ff', 80, 0.5);
    fx.text(c.x, c.y - 120, 'PERFECT STEP', '#c9f3ff', 26, { dur: 1 });
    tint = { col: '#0a2440', a: 0.3, t: 0.6, max: 0.6 };
    slowmo = Math.max(slowmo, 0.18); hitstop = Math.max(hitstop, 0.05); Sfx.zap();
    if (isMe(f)) {
      cinePunch(c.x, c.y, 0.06, -f.facing * 0.02); cineLines(c.x, c.y, 0.35, '#c9f3ff');
      if (run) run.steps = (run.steps || 0) + 1;
      flowGain(40);
      hooks.onPerfectStep && hooks.onPerfectStep();
    }
  }
  function stepTick(f, dt) {
    if (f.steps == null) return;
    f.stepIT = Math.max(0, f.stepIT - dt);
    f.counterT = Math.max(0, f.counterT - dt);
    if (f.root.grounded) f.airStep = false;
    const max = stepMax(f);
    if (f.steps < max) {
      f.stepCd -= dt;
      if (f.stepCd <= 0) { f.steps++; f.stepCd = f.steps < max ? STEP_RECHARGE * (f.isPlayer ? RM().stepCd : 1) : 0; }
    }
    if (f.dash && f.stepIT > 0 && Math.random() < dt * 60) {
      // afterimage sparks along the body while stepping
      const q = f.pts[pick([P.HEAD, P.NECK, P.PELVIS, P.FHAND, P.BHAND, P.FKNEE, P.BKNEE])];
      fx.add({ x: q.x, y: q.y, vx: -f.dash.vx * 0.15, vy: 0, color: AURA[f.el] || '#ffffff', size: rand(4, 7), life: 0.22, drag: 3 });
    }
  }

  /* Style (formerly the Flow rank, now folded into Bond): mixing your moves, perfect wards and
     steps, breaks and purifies fills Bond faster, so varied play reaches Unleash sooner. The
     rank itself is no longer shown; it is only kept for run stats and a small gem bonus. */
  const FLOW_NAMES = ['DRIFT', 'CLASH', 'BLAZE', 'AWAKEN', 'UNBOUND'];
  const FLOW_COLS = ['#9aa6bb', '#7fd4ff', '#8dfc9a', '#ffd166', '#ff6bd6'];
  let flow = { pts: 0, idle: 0, lastSlot: null, best: 0, sCount: 0, rank: -1 };
  const flowRank = () => (flow.pts <= 0 ? -1 : Math.min(4, Math.floor(flow.pts / 100)));
  function flowReset() { flow = { pts: 0, idle: 0, lastSlot: null, best: 0, sCount: 0, rank: -1 }; }
  function flowGain(n, slot) {
    if (!run || state !== 'play' || mode === 'tutorial' || online) return;
    if (slot) { if (slot !== flow.lastSlot) n *= 1.5; flow.lastSlot = slot; }
    flow.pts = Math.min(499, flow.pts + n);
    flow.idle = 0;
    if (player && player.alive) gainBond(player, n * 0.12 * RM().flowKeep);   // style feeds Bond (Flowstone boosts it)
    flowCheck();
  }
  function flowCheck() {
    const r = flowRank();
    if (r !== flow.rank) {
      const up = r > flow.rank;
      flow.rank = r;
      if (up && r >= 0) {
        flow.best = Math.max(flow.best, r);
        if (r === 4) { flow.sCount++; hooks.onFlowS && hooks.onFlowS(); }
      }
      hooks.onFlowRank && hooks.onFlowRank(r, up);
    }
  }
  function flowTick(dt) {
    if (!run || state !== 'play' || flow.pts <= 0) return;
    flow.idle += dt;
    if (flow.idle > 1.4) { const r = Math.max(0, flowRank()); flow.pts = Math.max(0, flow.pts - (10 + r * 7) * dt / RM().flowKeep); flowCheck(); }
  }
  function flowHurt(dmg) {
    if (flow.pts <= 0 || dmg < 1) return;
    flow.pts = Math.max(0, flow.pts - 110 / RM().flowKeep); flow.idle = 0; flowCheck();
  }
  const flowMul = () => 1;   // (style no longer changes damage: one less hidden rule)
  const flowGemMul = () => 1 + Math.max(0, flowRank()) * 0.12;

  /* --------------------------------------------------------- elite affixes */
  let volatiles = [];
  let hexes = [], quakes = [], chains = [], tolls = [], yanks = [];
  function applyAffix(e, id) {
    const A = AFFIXES[id];
    if (!A) return;
    e.affix = id; e.affixCol = A.col;
    e.maxHp = e.hp = Math.round(e.maxHp * 1.3);
    if (e.brkMax) e.brkMax = Math.round(e.brkMax * 1.25);
    if (id === 'warded') { e.affShieldMax = Math.round(e.maxHp * 0.35); e.shield = e.affShieldMax; e.shieldT = 1e9; e.affShieldCd = 0; }
    if (id === 'swift') { e.speed *= 1.3; e.baseSpeed = e.speed; e.ai.stats = Object.assign({}, e.ai.stats, { cdMul: e.ai.stats.cdMul * 0.75, windupMul: e.ai.stats.windupMul * 0.85, think: e.ai.stats.think * 0.75 }); }
  }
  function affixTick(e, dt) {
    if (!e.affix || !e.alive) return;
    if (e.affix === 'warded' && e.shield < e.affShieldMax) {
      e.affShieldCd -= dt;
      if (e.affShieldCd <= 0) { e.shield = Math.min(e.affShieldMax, (e.shield || 0) + e.affShieldMax * 0.12 * dt); e.shieldT = 1e9; }
    }
    if (e.affix === 'enraged' && !e.enraged && e.hp < e.maxHp * 0.5) {
      e.enraged = true;
      e.speed *= 1.2; e.baseSpeed = e.speed;
      e.ai.stats = Object.assign({}, e.ai.stats, { dmgMul: e.ai.stats.dmgMul * 1.35, cdMul: e.ai.stats.cdMul * 0.7, windupMul: e.ai.stats.windupMul * 0.85 });
      const c = e.center();
      fx.ring(c.x, c.y, '#ff4d4d', 120, 0.4, 8); Sfx.charge();
    }
    if (e.enraged && Math.random() < dt * 14) { const q = e.center(); fx.add({ kind: 'flame', x: q.x + rand(-16, 16), y: q.y + rand(-40, 20), vx: rand(-20, 20), vy: -rand(80, 160), color: pick(['#ff4d4d', '#ff9a3c']), size: rand(5, 8), life: 0.35, add: true }); }
  }
  function volatileBurst(e) {
    const c = e.center();
    volatiles.push({ x: c.x, y: c.y, t: 0.9, max: 0.9, r: 190, dmg: 18 + (e.ai ? e.ai.d : 0.5) * 22, col: AFFIXES.volatile.col });
  }
  function volatileTick(dt) {
    for (const v of volatiles) {
      v.t -= dt;
      if (v.t > 0) { if (Math.random() < dt * 8) fx.ring(v.x, v.y, v.col, v.r * (1 - v.t / v.max), 0.15, 3); continue; }
      fx.ring(v.x, v.y, v.col, v.r, 0.4, 12); fx.burst(v.x, v.y, v.col, 30, 520); fx.burst(v.x, v.y, '#ffffff', 10, 300); Sfx.boom(1.2);
      shake = Math.max(shake, 14);
      if (player && player.alive) {
        const c = player.center();
        if (dist(c.x, c.y, v.x, v.y) < v.r + 20) applyHit(null, player, { mv: null, el: 'fire', dmg: v.dmg, knock: 700, lift: 0.6, dirX: Math.sign(c.x - v.x) || 1, dirY: -0.3, idx: P.PELVIS, px: c.x, py: c.y });
      }
    }
    volatiles = volatiles.filter(v => v.t > 0);
  }
  function drawVolatiles(c) {
    for (const v of volatiles) {
      const k = 1 - v.t / v.max;
      c.save();
      c.globalAlpha = 0.18 + k * 0.3; c.fillStyle = v.col;
      c.beginPath(); c.arc(v.x, v.y, v.r, 0, Math.PI * 2); c.fill();
      c.globalAlpha = 0.9; c.strokeStyle = v.col; c.lineWidth = 4; c.setLineDash([14, 10]); c.lineDashOffset = -time * 80;
      c.beginPath(); c.arc(v.x, v.y, v.r * (0.3 + 0.7 * k), 0, Math.PI * 2); c.stroke();
      c.restore();
    }
  }

  /* --------------------------------------------------------------- the Rift */
  function applyRelicStats(R) {
    const f = player;
    if (!f || !R) return;
    if (R.baseHp == null) { R.baseHp = f.maxHp; R.baseSpeed = f.baseSpeed || f.speed; }
    const frac = clamp(f.hp / f.maxHp, 0, 1);
    f.maxHp = Math.round(R.baseHp * R.mods.hpMul);
    f.hp = Math.max(1, Math.min(f.maxHp, frac * f.maxHp));
    f.baseSpeed = R.baseSpeed * R.mods.speedMul;
    if (!(f.haste > 0) && !(f.speedBuffT > 0)) f.speed = f.baseSpeed * (f.spiritFrenzyT > 0 ? 1.15 : 1);
    f.steps = Math.min(stepMax(f), (f.steps || 0) + R.mods.steps);
  }
  function riftFloorCleared() {
    const R = run.rift;
    if (R.picking) return;
    R.picking = true;
    if (player) { heal(player, player.maxHp * 0.15); const c = player.center(); fx.text(c.x, c.y - 130, 'FLOOR ' + R.floor + ' CLEAR', '#ffe9a8', 28, { dur: 1.3 }); }
    grantEssence(6 + R.floor * 2, player ? player.center().x : W / 2, player ? player.center().y - 160 : H / 2);
    run.floorsCleared = R.floor;
    hooks.onRiftFloorClear && hooks.onRiftFloorClear(R.floor);
    R.choices = rollRelics(R.relics);
    Sfx.win();
    // a beat to breathe, then the relic choice
    R.pickT = 1.1;
  }
  function riftChoose(id) {
    const R = run && run.rift;
    if (!R || !R.picking || state !== 'play') return false;
    if (id && RELIC_BY_ID[id]) {
      R.relics.push(id);
      R.mods = riftMods(R.relics);
      applyRelicStats(R);
      if (RELIC_BY_ID[id].now === 'healFull' && player) heal(player, player.maxHp);
    }
    R.floor++;
    R.choices = null; R.picking = false; R.pickT = 0;
    stageDef = riftFloor(R.floor, R.seed);
    run.twist = stageDef.twist;
    if (player) player.gMul = run.twist === 'lowgrav' ? LOWGRAV : 1;
    setRealm(stageDef.realm);
    buildArena(stageDef.arena, 7000 + R.seed + R.floor);
    const sp = spawnPoint();
    teleport(player, sp.x, sp.y - 300);
    player.invuln = 1.2; player.action = null; player.dash = null;
    zones = []; waves = []; pickups = []; volatiles = []; projectiles = []; strikes = [];
    Spells.clear();
    enemies = enemies.filter(e => e.alive);
    realmFlash = 1;
    waveIdx = -1; waveTimer = 1.2;
    hooks.onRiftFloor && hooks.onRiftFloor(R.floor, stageDef);
    return true;
  }
  function riftTick(dt) {
    const R = run && run.rift;
    if (!R || !R.picking || R.pickT <= 0) return;
    R.pickT -= dt;
    if (R.pickT <= 0) {
      if (hooks.onRiftPick) hooks.onRiftPick(R.choices.map(id => RELIC_BY_ID[id]), R.floor);
      else riftChoose(R.choices[0]);
    }
  }

  /* ----------------------------------------------------------- moves */
  function aimFrom(f) { const n = f.pts[P.NECK]; return { x: n.x, y: n.y + 8 * f.s }; }

  // the two lashes are projectiles in code but play as close-range whips, so they keep their pace
  const FOE_SHORT_REACH = new Set(['water_whip', 'vine_lash']);
  // the most oppressive ranged foes get more delay: rapid ice shards, seeking void orbs, the
  // three-pellet slowing sand blast, and the nail gun (a hold-to-spray weapon with a 0.12 s cooldown,
  // which in a foe's hands was a near-constant stream)
  const FOE_MELEE_MIN_CD = 0.7;
  const FOE_RANGED_CD = { ice_shards: 1.45, void_orb: 1.45, sand_blast: 2.4, nail_gun: 7 };
  // a basic that just connected can be cut into a spell or Unleash (the cancel route)
  function canSpellCancel(f, mv) {
    const A = f.action;
    return !!A && !!mv && f.isPlayer && A.move.slot === 'main' && A.fired && !A.lock && mv.slot !== 'main' && time - (f.basicHitAt || -9) < 0.4;
  }
  function tryMove(f, mv, tx, ty) {
    const cancel = canSpellCancel(f, mv);
    if (!mv || !f.canAct || (f.action && !cancel)) return false;
    if ((f.cds[mv.id] || 0) > 0) return false;
    if (f.brokenT > 0) return false;
    if (f.hold && !f.hold.free) return false;   // in an Unleash's grip
    if (f.silenceT > 0 && mv.slot !== 'main') { if (isMe(f)) Sfx.denied(); return false; }   // the Tollkeeper's ring seals spells and the Unleash
    // fair pressure: a fresh foe gets a beat before it may attack, a foe that just whiffed is
    // open to punishment, and nothing shoots or casts until it has been on screen for a moment
    if (f.team === 'enemy' && f.ai && !f.ai.rival && f.kind !== 'boss') {
      if (f.ai.grace > 0 || f.whiffT > 0) return false;
      const ranged = mv.kind === 'projectile' || mv.type === 'ranged' || (mv.slot !== 'main' && mv.kind !== 'melee');
      if (ranged && !(f.ai.seen > 0.5)) return false;
    }
    if (f.ward) endWard(f, true);
    // spirit energy and bond (the player and Arena rivals; foes run on cooldowns alone)
    let woven = false;
    if (usesEnergy(f)) {
      if (mv.slot === 'ult') {
        if (f.bond < BOND_MAX) { if (isMe(f)) Sfx.denied(); return false; }
      } else if (mv.cost) {
        woven = f.weaveT > 0;
        const disc = Math.min(woven ? 0.6 : 1, f.spiritFrenzyT > 0 ? 0.7 : 1);
        const cost = mv.cost * disc * (f.isPlayer ? RM().costMul : 1);
        if (f.energy < cost) { if (isMe(f)) { Sfx.denied(); hooks.onNoEnergy && hooks.onNoEnergy(); } return false; }
        f.energy -= cost;
        if (woven) f.weaveT = 0;
      }
      if (mv.slot === 'ult') f.bond = 0;
    }
    if (cancel) {
      f.action = null;
      const c = f.center();
      fx.ring(c.x, c.y, AURA[f.el] || '#ffffff', 46, 0.16, 3); Sfx.blink();
    }
    const enemy = f.team === 'enemy' && !f.human;
    let cd = mv.cd;
    if (f.isPlayer && mv.slot !== 'main') cd *= pStats.cdMul;
    if (enemy) cd *= f.ai.stats.cdMul;
    // ranged foes fire a little slower than a player would, so their shots don't feel like a hail
    // (Arena rivals mirror a player and keep the normal rate)
    if (enemy && !f.ai.rival && mv.slot === 'main' && (mv.kind === 'projectile' || (mv.kind === 'spell' && mv.type === 'ranged')) && !FOE_SHORT_REACH.has(mv.id)) cd *= FOE_RANGED_CD[mv.id] || 1.5;
    // ...and never swing faster than a beat apart, so a fast blade combo can't chain into a stun-lock
    if (enemy && !f.ai.rival && (mv.kind === 'melee' || (mv.kind === 'spell' && mv.type === 'melee'))) cd = Math.max(cd, FOE_MELEE_MIN_CD);
    if (enemy && !f.ai.rival && mv.slot !== 'main' && mv.slot !== 'ult') cd = Math.max(cd * 1.6, 4.5);   // foes' spells come at a readable pace
    f.cds[mv.id] = cd;
    const o = aimFrom(f);
    const ang = Math.atan2(ty - o.y, tx - o.x);
    f.aim = ang;
    f.facing = Math.cos(ang) >= 0 ? 1 : -1;
    const m = !enemy ? mv : f.ai.rival ? Object.assign({}, mv, { windup: mv.windup * lerp(1.45, 0.95, Math.min(f.ai.d, 1.2)) + 0.02 })
      : Object.assign({}, mv, { windup: Math.max(mv.windup * f.ai.stats.windupMul + 0.08, f.kind === 'boss' ? 0.3 : 0.35) });   // every foe attack has a readable wind-up
    const lockKinds = { dive: 1, dragon: 1, nova: 1, beam: 1, strike: 1, zone: 1, heal: 1, shield: 1, slam: 1, pillars: 1, pull: 1, crush: 1, resonance: 1, wall: 1 };
    let comboStep = 0;
    if (mv.combo) {
      f.comboIdx = f.comboT > 0 ? (f.comboIdx + 1) % mv.combo.n : 0;
      f.comboT = 0.9;
      comboStep = f.comboIdx;
    }
    f.comboAlt ^= 1;
    f.action = { move: m, t: 0, fired: false, tx, ty, el: f.el, alt: !!f.comboAlt, lock: !!lockKinds[mv.kind] || !!mv.lock, hitSet: new Set(), comboStep, woven, wovenMul: f.isPlayer ? RM().weaveMul : 1.25 };
    if (mv.kind === 'spell' && mv.combo && comboStep === mv.combo.n - 1 && f.energy != null) f.weaveT = WEAVE_T * (f.isPlayer ? RM().weaveT : 1);   // the chain's finisher opens a weave
    if (woven) { const c = f.center(); fx.text(c.x, c.y - 120, 'WOVEN', AURA[f.el], 20, { dur: 0.7 }); fx.sigil(c.x, c.y, AURA[f.el], 60, 0.4); }
    if (isMe(f) && (mv.slot === 'p1' || mv.slot === 'p2')) {
      const c = f.center();
      cinePunch(c.x, c.y, 0.045, -f.facing * 0.012); cineLines(c.x, c.y, 0.18, AURA[f.el] || '#ffffff');
    }
    if (mv.slot === 'ult' && (f.isPlayer || (f.ai && (f.ai.rival || f.kind === 'boss')))) {
      const c = f.center();
      cineBars(1.4 + (mv.windup || 0.3)); cinePunch(c.x, c.y, 0.14, 0); cineLines(c.x, c.y, 0.5, AURA[f.el] || '#ffffff');
    }
    if (mv.slot === 'ult') {
      f.ultCast = (f.ultCast || 0) + 1;
      f.invuln = Math.max(f.invuln, (mv.windup || 0.3) + 0.5);
      Spells.manifest(f, { dur: Math.max(1.4, (mv.windup || 0.3) + 1) });
      slowmo = Math.max(slowmo, 0.35);
      if (isMe(f)) { hooks.onUnleash && hooks.onUnleash(mv); if (run) run.unleashes = (run.unleashes || 0) + 1; }
      else { const c = f.center(); fx.text(c.x, c.y - 150, (f.ai && f.ai.rival) || f.human ? 'UNLEASH!' : 'AWAKENING!', '#ff8a8a', 30, { dur: 1.2 }); }
      tint = { col: mixHex(ELEMENT_BY_ID[f.el].deep, '#05040c', 0.6), a: 0.38, t: 1.2, max: 1.2 };
      Sfx.charge();
    }
    if (enemy && !f.ai.rival) Sfx.telegraph();
    return true;
  }

  function updateAction(f, dt) {
    const act = f.action;
    if (!act) return;
    if (f.mode !== 'active') { f.action = null; f.slam = false; return; }
    if (f.status.freeze > 0) return;
    const mv = act.move;
    act.t += dt;
    if (f.isPlayer && mv.kind === 'beam') {
      const a = aimOf(f);
      const o = aimFrom(f);
      f.aim = Math.atan2(a.y - o.y, a.x - o.x);
      f.facing = Math.cos(f.aim) >= 0 ? 1 : -1;
    } else if (f.ai && !f.ai.rival && mv.kind === 'beam' && act.t >= mv.windup) {
      // foes sweep the beam through an arc that starts off-target, so it can be read and dodged
      if (!act.sweep) { const dir = Math.random() < 0.5 ? -1 : 1; act.sweep = { a0: f.aim - dir * 0.55, dir }; }
      const u = clamp((act.t - mv.windup) / mv.active, 0, 1);
      f.aim = act.sweep.a0 + act.sweep.dir * 1.1 * u;
    }
    if (mv.kind === 'spell' && mv.aimHold && f.isPlayer && act.t < mv.windup + mv.active) {
      const a = aimOf(f), o = aimFrom(f);
      f.aim = Math.atan2(a.y - o.y, a.x - o.x); f.facing = Math.cos(f.aim) >= 0 ? 1 : -1; act.tx = a.x; act.ty = a.y;
    }
    if (!act.fired && act.t >= mv.windup) { act.fired = true; fireMove(f, act); }
    if (mv.kind === 'spell' && act.fired) {
      if (act.t < mv.windup + mv.active || act.hold) Spells.active(f, mv, act, dt);
      if (act.hold) {
        act.holdT = (act.holdT == null ? (mv.holdMax || 2.5) : act.holdT) - dt;
        if (act.holdT <= 0) act.hold = false;
        else { act.t = Math.min(act.t, mv.windup + mv.active * 0.5); return; }
      }
    }
    const inActive = act.t >= mv.windup && act.t < mv.windup + mv.active;
    if (inActive) {
      if (mv.kind === 'melee') meleeTick(f, act);
      if (mv.kind === 'beam') beamTick(f, act, dt);
    }
    if (f.dash && mv.kind === 'dash') dashTick(f, act);
    if (mv.kind === 'dive' && f.dive) {
      f.dive.t -= dt;
      if (f.dive.t <= 0 && !f.slam) { f.slam = true; f.root.vy = 1900; f.root.vx = clamp((f.dive.tx - f.root.x) * 2.6, -1000, 1000); }
      act.t = Math.min(act.t, mv.windup + 0.01);
      if (f.slam && f.root.grounded) { f.slam = false; f.dive = null; diveImpact(f, act); act.t = mv.windup + mv.active; }
      return;
    }
    if (mv.kind === 'slam' && f.slam) {
      act.t = Math.min(act.t, mv.windup + 0.01);
      if (f.root.grounded) { f.slam = false; quake(f, act); act.t = mv.windup + mv.active; }
      return;
    }
    if (act.t >= mv.windup + mv.active + mv.recover) {
      // a regular foe's melee swing that hit nothing leaves it open: it stays dimmed and can't act for a moment
      if (f.team === 'enemy' && f.ai && !f.ai.rival && f.kind !== 'boss' && act.hitSet && act.hitSet.size === 0 && (mv.kind === 'melee' || (mv.kind === 'spell' && mv.type === 'melee'))) f.whiffT = 0.5;
      f.action = null;
    }
  }

  function fireMove(f, act) {
    const mv = act.move, el = act.el;
    const o = aimFrom(f);
    const ax = Math.cos(f.aim), ay = Math.sin(f.aim);
    const s = f.s;
    if (mv.kind !== 'melee' && !mv.enemyVine && !(mv.kind === 'spell' && mv.slot === 'main') && !mv.noSigil) {
      const col = AURA[el] || (ELEMENT_BY_ID[el] || NEUTRAL).color || '#e8e0ff';
      const big = mv.type === 'power';
      fx.sigil(o.x + ax * 26 * s, o.y + ay * 26 * s, col, (big ? 46 : 30) * s, big ? 0.55 : 0.32);
      if (big) fx.sigil(f.root.x, f.root.y - 4, col, 70 * s, 0.6, 0.28);   // a ground circle under the caster
    }
    if (mv.kind === 'spell' && mv.slot === 'main' && mv.type === 'melee' && f.root.grounded && (f.isPlayer || (f.ai && f.ai.rival))) {
      const st = act.comboStep || 0, fin = mv.combo && st === mv.combo.n - 1;
      f.root.vx += f.facing * (fin ? 360 : st === 1 ? 240 : 170);
      if (fin) { const h = f.hand(); fx.ring(h.x, h.y, '#ffffff', 40, 0.16, 3); }
    }
    if (f.gim && f.gim.cast && mv.slot !== 'ult') f.gim.cast(mv, act);
    if (mv.kind === 'spell') { Spells.cast(f, mv, act); return; }
    if (mv.kind === 'foe') { foeFire(f, mv, act); return; }
    switch (mv.kind) {
      case 'melee':
        Sfx.swing(el, mv.dmg > 18);
        if (f.root.grounded) f.root.vx += f.facing * (mv.pose === 'heavy' ? 260 : 150);
        break;
      case 'projectile': {
        if (mv.enemyVine && f.team === 'enemy' && !f.human) {
          launchEnemyVine(f, mv);
          Sfx.cast(el);
          break;
        }
        const n = mv.count || 1;
        for (let i = 0; i < n; i++) {
          const a = mv.radial ? i / n * TAU : f.aim + (i - (n - 1) / 2) * (mv.spread || 0);
          let x = o.x + Math.cos(a) * 34 * s, y = o.y + Math.sin(a) * 34 * s;
          let vx = Math.cos(a) * mv.speed, vy = Math.sin(a) * mv.speed;
          if (mv.flat) { x = f.root.x + f.facing * 40; y = f.root.y - 60; vx = f.facing * mv.speed; vy = 0; }
          if (mv.radial) { const c = f.center(); x = c.x + Math.cos(a) * 30; y = c.y + Math.sin(a) * 30; }
          const suit = mv.cards ? Math.floor(Math.random() * 4) : -1;
          const pr = { owner: f, team: f.team, mv, el, x, y, px: x, py: y, vx, vy, r: mv.radius, life: mv.life || 3, hitSet: new Set(), tickT: new Map(), rot: rand(0, 6), trail: [], age: 0, bounces: 0, suit };
          if (mv.spreadTargets) {
            const foes = opponents(f).filter(t => t.alive && !blocked(t)).sort((a, b) => Math.abs(a.root.x - f.root.x) - Math.abs(b.root.x - f.root.x));
            if (foes.length) pr.target = foes[i % foes.length];
          }
          projectiles.push(pr);
        }
        Sfx.cast(el);
        break;
      }
      case 'dash': {
        const dy = clamp(ay, -0.45, 0.45);
        const l = Math.hypot(ax, dy) || 1;
        f.dash = { t: mv.active, vx: (ax / l) * mv.speed, vy: (dy / l) * mv.speed };
        if (mv.invuln) f.invuln = Math.max(f.invuln, mv.active + 0.12);
        f.root.grounded = false; f.root.plat = null;
        Sfx.dash(el);
        break;
      }
      case 'nova':
        nova(f, f.center().x, f.center().y, mv, el);
        break;
      case 'updraft': {
        const c = f.center();
        nova(f, c.x, c.y + 30, mv, el);
        f.root.vy = -mv.selfJump; f.root.grounded = false; f.root.plat = null; f.root.jumps = 1;
        for (let i = 0; i < 24; i++) fx.add({ x: f.root.x + rand(-30, 30), y: f.root.y - rand(0, 40), vx: rand(-60, 60), vy: -rand(300, 700), color: '#dffcf2', size: rand(4, 9), life: rand(0.3, 0.6), drag: 2 });
        break;
      }
      case 'wave':
        spawnWave(f, f.facing, mv, el, f.root.x + f.facing * 30);
        Sfx.splash();
        break;
      case 'slam':
        if (f.root.grounded) quake(f, act);
        else { f.slam = true; f.root.vy = 1500; }
        break;
      case 'shield':
        f.shield = mv.absorb; f.shieldT = mv.dur; f.shieldEl = el;
        heal(f, mv.heal);
        Sfx.shield();
        fx.ring(f.center().x, f.center().y, el === 'steel' ? '#dfe5ee' : el === 'water' ? '#7cc8ff' : (ELEMENT_BY_ID[el] || NEUTRAL).color, 90, 0.4);
        break;
      case 'heal': {
        f.regen = (f.maxHp * mv.heal) / mv.dur; f.regenT = mv.dur;
        if (mv.rebirth) f.rebirth = mv.rebirth;
        const st = f.status; st.burn = st.poison = st.chill = st.soak = st.root = st.shock = 0;
        nova(f, f.center().x, f.center().y, mv, el);
        if (el === 'nature') for (let i = 0; i < 16; i++) fx.add({ kind: 'leaf', x: f.center().x + rand(-40, 40), y: f.center().y + rand(-40, 40), vx: rand(-80, 80), vy: -rand(60, 200), g: 200, vr: rand(-6, 6), color: pick(['#9ae66e', '#c3f08e', '#ffd6e8']), size: rand(4, 7), life: rand(0.8, 1.4), add: false });
        else { const HE = ELEMENT_BY_ID[el] || NEUTRAL; for (let i = 0; i < 18; i++) fx.add({ kind: 'star', x: f.center().x + rand(-40, 40), y: f.center().y + rand(-40, 40), vx: rand(-60, 60), vy: -rand(80, 220), vr: rand(-6, 6), color: pick([HE.color, '#ffffff']), size: rand(4, 7), life: rand(0.6, 1.1), add: true }); }
        Sfx.heal();
        break;
      }
      case 'blink': {
        const c = f.center();
        let tx = act.tx, ty = act.ty;
        const d = dist(c.x, c.y, tx, ty);
        if (d > mv.range) { tx = c.x + (tx - c.x) / d * mv.range; ty = c.y + (ty - c.y) / d * mv.range; }
        tx = clamp(tx, 40, W - 40); ty = clamp(ty, 80, H - 140);
        const BL = el === 'lightning' ? { color: '#fff27a', deep: '#a77bff' } : (ELEMENT_BY_ID[el] || NEUTRAL);
        fx.burst(c.x, c.y, BL.color, 20, 260);
        teleport(f, tx, ty + 30 * f.s);
        f.root.vy = -260;
        const c2 = f.center();
        fx.arc(c.x, c.y, c2.x, c2.y, BL.deep, 0.3);
        nova(f, c2.x, c2.y, mv, el);
        Sfx.blink();
        break;
      }
      case 'strike': {
        const targets = opponents(f).filter(t => t.alive && !blocked(t)).sort((a, b) => dist(a.root.x, a.root.y, act.tx, act.ty) - dist(b.root.x, b.root.y, act.tx, act.ty)).slice(0, mv.targets);
        targets.forEach((t, i) => strikes.push({ owner: f, mv, el, target: t, t: 0.25 + i * mv.delay, x: t.center().x }));
        if (!targets.length) strikes.push({ owner: f, mv, el, target: null, t: 0.25, x: act.tx, y: act.ty });
        Sfx.charge();
        break;
      }
      case 'pillars': {
        // flame pillars march forward along the ground, one after another
        for (let i = 0; i < mv.n; i++) {
          const x = f.root.x + f.facing * (90 + i * mv.gap);
          const isl = islands.filter(q => x >= q.left && x <= q.right && q.top >= f.root.y - 160).sort((a, b) => a.top - b.top)[0];
          if (isl) eruptions.push({ owner: f, mv, el, isl, ox: x - isl.x, x, y: isl.top, t: 0.05 + i * mv.delay, warn: 0.05 + i * mv.delay });
        }
        Sfx.rumble();
        break;
      }
      case 'dive': {
        // leap high, then dive at the aim point on the nearest island under it
        const isl = platformBelow(act.tx, Math.min(act.ty, f.root.y) - 400, 1400) || f.root.plat || nearestIsland(f.root.x);
        f.dive = { t: 0.3, tx: clamp(act.tx, isl.left + 40, isl.right - 40) };
        f.root.vy = -1250; f.root.grounded = false; f.root.plat = null;
        for (let i = 0; i < 16; i++) fx.add({ kind: 'ember', x: f.root.x + rand(-20, 20), y: f.root.y - rand(0, 20), vx: rand(-80, 80), vy: rand(80, 260), color: pick(['#ffcf5a', '#ff8a3d']), size: rand(6, 10), life: rand(0.3, 0.5), drag: 2 });
        Sfx.dash('fire');
        break;
      }
      case 'dragon': {
        // a great serpent dragon sweeps across the arena from behind the caster
        const dir = f.facing;
        const y0 = clamp(f.root.y - 150, 180, 640);
        dragons.push({ owner: f, mv, el, dir, t: 0, x0: dir > 0 ? simView().x0 - 260 : simView().x0 + simView().w + 260, span: simView().w + 520, y0, path: [], hit: new Map() });
        shake = Math.max(shake, 14); realmFlash = Math.max(realmFlash, 0.25); Sfx.boom(1.6); Sfx.rumble();
        break;
      }
      case 'orbit':
        f.orbit = { t: mv.dur, mv, el, a: 0, hit: new Map() };
        Sfx.charge();
        break;
      case 'pull': {
        const c = f.center();
        for (const t of opponents(f)) {
          if (!t.alive || blocked(t)) continue;
          const tc = t.center(), d = dist(c.x, c.y, tc.x, tc.y);
          if (d > mv.radius) continue;
          const dir = Math.sign(c.x - tc.x) || 1;
          applyHit(f, t, { mv, el, dmg: mv.dmg, knock: 0, lift: 0, dirX: dir, dirY: 0, idx: P.PELVIS, px: tc.x, py: tc.y, quiet: true });
          if (t.mode === 'active') { t.root.vx = dir * mv.pullV * clamp(d / mv.radius + 0.35, 0.5, 1.1); t.root.vy = -240; t.root.grounded = false; t.root.plat = null; t.knockT = 0.45; }
          else t.impulse(P.PELVIS, dir * mv.pullV * 0.6, -200, 1);
          t.status.shock = Math.max(t.status.shock, mv.stun);
          fx.arc(tc.x, tc.y, c.x, c.y, (ELEMENT_BY_ID[el] || NEUTRAL).color, 0.25);
          for (let i = 0; i < 6; i++) { const u = rand(0.2, 1); fx.add({ kind: 'spark', x: lerp(c.x, tc.x, u), y: lerp(c.y, tc.y, u) + rand(-14, 14), vx: dir * 700, vy: 0, color: '#e6ebf2', size: 4, life: 0.2 }); }
        }
        fx.ring(c.x, c.y, (ELEMENT_BY_ID[el] || NEUTRAL).color, 70, 0.3, 6);
        Sfx.zap();
        break;
      }
      case 'wall': {
        const x = clamp(f.root.x + f.facing * mv.dist, 30, W - 30);
        const isl = islands.filter(q => x >= q.left - 20 && x <= q.right + 20 && q.top >= f.root.y - 80).sort((a, b) => a.top - b.top)[0];
        const base = isl ? isl.top : f.root.y;
        walls.push({ owner: f, team: f.team, el, isl, ox: isl ? x - isl.x : 0, x, bottom: base, top: base - mv.wallH, t: 0, dur: mv.dur });
        for (let i = 0; i < 18; i++) fx.add({ kind: 'shard', x: x + rand(-14, 14), y: base - rand(0, mv.wallH), vx: rand(-60, 60), vy: -rand(80, 260), color: pick(['#9ff0e8', '#e6fffb']), size: rand(5, 8), life: 0.45, drag: 3 });
        Sfx.shield();
        break;
      }
      case 'mines': {
        for (let i = 0; i < mv.n; i++) {
          const x = f.root.x + f.facing * (70 + i * mv.spreadX);
          const isl = islands.filter(q => x >= q.left + 10 && x <= q.right - 10 && q.top >= f.root.y - 120).sort((a, b) => a.top - b.top)[0];
          if (!isl) continue;
          mines.push({ owner: f, team: f.team, mv, el, isl, ox: x - isl.x, x, y: isl.top, t: 0, arm: 0.6 + i * 0.1 });
          fx.burst(x, isl.top - 10, '#9ff0e8', 8, 160, { kind: 'shard' });
        }
        Sfx.cast(el);
        break;
      }
      case 'crush': {
        const c = f.center();
        for (const t of opponents(f)) {
          if (!t.alive || blocked(t)) continue;
          const tc = t.center();
          if (dist(c.x, c.y, tc.x, tc.y) > mv.radius) continue;
          const air = !t.root.grounded || t.mode !== 'active';
          applyHit(f, t, { mv, el, dmg: air ? mv.airDmg : mv.dmg, knock: 0, lift: 0, dirX: 0, dirY: 1, idx: P.PELVIS, px: tc.x, py: tc.y });
          if (air) {
            if (t.mode === 'active') { t.root.vy = mv.slamV; t.root.vx *= 0.3; } else t.impulse(P.PELVIS, 0, mv.slamV * 0.7, 1);
            for (let i = 0; i < 5; i++) fx.add({ kind: 'spark', x: tc.x + rand(-26, 26), y: tc.y - rand(60, 140), vx: 0, vy: 1400, color: '#b9a6ff', size: 6, life: 0.22 });
          } else t.status.shock = Math.max(t.status.shock, mv.stun);
          fx.ring(t.root.x, t.root.y, '#b9a6ff', 60, 0.35, 6);
        }
        shake = Math.max(shake, 14);
        Sfx.boom(0.9);
        break;
      }
      case 'resonance': {
        const c = f.center();
        for (const t of opponents(f)) {
          if (!t.alive || blocked(t)) continue;
          const tc = t.center();
          if (dist(c.x, c.y, tc.x, tc.y) > mv.radius) continue;
          resonances.push({ owner: f, mv, el, target: t, t: mv.delay, max: mv.delay });
        }
        fx.ring(c.x, c.y, '#ffc6a8', mv.radius, 0.5, 4);
        Sfx.charge();
        break;
      }
      case 'rewind': {
        // snap back to the latest safe (grounded) spot from ~1.5s ago
        const h = f.hist || [];
        let to = null;
        for (const e of h) if (e.t <= time - mv.back) to = e;
        if (!to) to = h[0];
        if (to) {
          const c = f.center();
          for (let i = 0; i < 3; i++) fx.add({ kind: 'ring', x: c.x, y: c.y, color: '#ffc6a8', size: 50 + i * 30, life: 0.3 + i * 0.1, width: 4 });
          teleport(f, to.x, to.y);
          f.root.vx = 0; f.root.vy = 0;
          const st = f.status; st.burn = st.poison = st.chill = st.soak = st.root = st.shock = 0; st.freeze = 0;
          heal(f, f.maxHp * mv.heal);
          f.invuln = Math.max(f.invuln, 0.5);
          const c2 = f.center();
          fx.ring(c2.x, c2.y, '#ffc6a8', 90, 0.4, 8);
          fx.burst(c2.x, c2.y, '#ffc6a8', 20, 280);
        }
        Sfx.blink();
        break;
      }
      case 'zone': {
        const c = f.center();
        let tx = act.tx, ty = act.ty;
        const d = dist(c.x, c.y, tx, ty);
        if (d > mv.range) { tx = c.x + (tx - c.x) / d * mv.range; ty = c.y + (ty - c.y) / d * mv.range; }
        addZone(f, el, mv.zone, tx, ty);
        break;
      }
      case 'beam':
        Sfx.beam();
        break;
      case 'lavafloor': {
        const isl = platformBelow(act.tx, act.ty - 60, 700) || f.root.plat || nearestIsland(act.tx);
        lavas = lavas.filter(l => l.isl !== isl);
        lavas.push({ owner: f, mv, el, isl, t: 0, dur: mv.dur, tick: 0 });
        fx.chunks(isl.x, isl.top, '#ff8a4c', 16, 420, 8);
        shake = Math.max(shake, 10); Sfx.rumble(); Sfx.boom(0.6);
        break;
      }
      case 'backstab': {
        const c = f.center();
        const t = opponents(f).filter(e => e.alive && !blocked(e) && dist(e.root.x, e.root.y, c.x, c.y) < mv.range).sort((a, b) => dist(a.root.x, a.root.y, act.tx, act.ty) - dist(b.root.x, b.root.y, act.tx, act.ty))[0];
        for (let i = 0; i < 14; i++) fx.add({ kind: 'smoke', x: c.x + rand(-30, 30), y: c.y + rand(-40, 30), vy: -rand(20, 60), color: '#7a7488', size: rand(16, 26), life: rand(0.5, 0.8), add: false });
        if (!t) { Sfx.whoosh(); break; }
        const side = t.facing || 1;
        const isl = t.root.plat || platformBelow(t.root.x, t.root.y - 5, 400);
        let bx = t.root.x - side * 60;
        if (isl) bx = clamp(bx, isl.left + 20, isl.right - 20);
        teleport(f, bx, t.root.y);
        f.facing = Math.sign(t.root.x - bx) || side;
        const tc = t.center();
        applyHit(f, t, { mv, el, dmg: mv.dmg, knock: mv.knock, lift: mv.lift, dirX: f.facing, dirY: 0, idx: P.NECK, px: tc.x, py: tc.y });
        fx.text(tc.x, tc.y - 90, 'CRITICAL!', '#ffe066', 26, { dur: 0.9 });
        fx.ring(tc.x, tc.y, '#c9c3d8', 80, 0.3, 6);
        for (let i = 0; i < 10; i++) fx.add({ kind: 'smoke', x: bx + rand(-20, 20), y: t.root.y - rand(20, 90), vy: -rand(20, 50), color: '#9c96aa', size: rand(14, 22), life: rand(0.4, 0.7), add: false });
        Sfx.dash(el);
        break;
      }
      case 'link': {
        const c = f.center();
        const foes = opponents(f).filter(e => e.alive && !blocked(e) && dist(e.center().x, e.center().y, c.x, c.y) < mv.range)
          .sort((a, b) => dist(a.root.x, a.root.y, act.tx, act.ty) - dist(b.root.x, b.root.y, act.tx, act.ty)).slice(0, mv.n);
        if (foes.length < 2) { if (foes[0]) applyHit(f, foes[0], { mv, el, dmg: mv.dmg * 2, knock: 200, lift: 0.2, dirX: f.facing, dirY: 0, idx: P.PELVIS, px: foes[0].center().x, py: foes[0].center().y }); Sfx.cast(el); break; }
        for (const e of foes) { e.link = true; const ec = e.center(); fx.arc(c.x, c.y, ec.x, ec.y, '#b8f5ff', 0.3); applyHit(f, e, { mv, el, dmg: mv.dmg, knock: 120, lift: 0.1, dirX: Math.sign(ec.x - c.x) || 1, dirY: 0, idx: P.PELVIS, px: ec.x, py: ec.y, quiet: true }); }
        links.push({ owner: f, foes, t: mv.dur, share: mv.share });
        Sfx.charge();
        break;
      }
      case 'pact': {
        const cost = f.maxHp * mv.cost;
        f.hp = Math.max(1, f.hp - cost);
        f.pact = mv.dur; f.pactMul = mv.mul; f.pactLeech = mv.leech;
        const c = f.center();
        fx.ring(c.x, c.y, '#ff6f86', 110, 0.45, 10);
        for (let i = 0; i < 24; i++) { const a = rand(0, TAU); fx.add({ kind: 'drop', x: c.x + Math.cos(a) * 70, y: c.y + Math.sin(a) * 70, vx: -Math.cos(a) * 260, vy: -Math.sin(a) * 260, color: pick(['#ff6f86', '#a3173a']), size: rand(3, 6), life: 0.35, add: false }); }
        if (numOn()) fx.text(c.x, c.y - 80, '-' + Math.round(cost), '#ff8a8a', 22);
        hurtFlash = Math.min(1, hurtFlash + 0.3);
        Sfx.charge();
        break;
      }
      case 'turret': {
        const isl = f.root.plat || platformBelow(f.root.x, f.root.y - 5, 600) || nearestIsland(f.root.x);
        const x = clamp(f.root.x + f.facing * 50, isl.left + 20, isl.right - 20);
        coils.push({ owner: f, mv, el, isl, ox: x - isl.x, x, y: isl.top, t: 0, dur: mv.dur, zap: 0.35 });
        fx.burst(x, isl.top - 30, '#7affea', 16, 260);
        Sfx.zap();
        break;
      }
      case 'swap': {
        const c = f.center();
        const t = opponents(f).filter(e => e.alive && !blocked(e) && e.kind !== 'boss' && dist(e.center().x, e.center().y, c.x, c.y) < mv.range)
          .sort((a, b) => dist(a.center().x, a.center().y, act.tx, act.ty) - dist(b.center().x, b.center().y, act.tx, act.ty))[0];
        if (!t) {
          // bosses can't be swapped: say so on the boss instead of failing silently
          const boss = opponents(f).find(e => e.alive && e.kind === 'boss' && dist(e.center().x, e.center().y, c.x, c.y) < mv.range);
          if (boss) fx.text(boss.center().x, boss.center().y - 120, 'IMMUNE', '#dfe1ff', 20, { dur: 0.8 });
          Sfx.denied(); f.cds[mv.id] = 0.5; break;
        }
        const a = { x: f.root.x, y: f.root.y }, b = { x: t.root.x, y: t.root.y };
        fx.ring(c.x, c.y, '#dfe1ff', 70, 0.35, 6); fx.ring(t.center().x, t.center().y, '#dfe1ff', 70, 0.35, 6);
        teleport(f, b.x, b.y - 4);
        teleport(t, a.x, a.y - 4);
        t.status.chill = Math.max(t.status.chill, mv.chill);
        const tc = t.center();
        applyHit(f, t, { mv, el, dmg: mv.dmg, knock: mv.knock, lift: mv.lift, dirX: Math.sign(tc.x - f.root.x) || 1, dirY: 0, idx: P.PELVIS, px: tc.x, py: tc.y });
        fx.arc(f.center().x, f.center().y, tc.x, tc.y, '#6b6fd6', 0.35);
        Sfx.blink();
        break;
      }
      case 'piano': {
        const isl = platformBelow(act.tx, act.ty - 40, 900);
        pianos.push({ owner: f, mv, el, x: act.tx, y: simView().y0 - 160, vy: 300, ground: isl ? isl.top : null, t: 0, landed: false, rot: rand(-0.08, 0.08) });
        Sfx.whoosh();
        break;
      }
      case 'pad': {
        const isl = f.root.plat || platformBelow(f.root.x, f.root.y - 5, 600) || nearestIsland(f.root.x);
        const x = clamp(f.root.x + f.facing * 110, isl.left + 30, isl.right - 30);
        pads.push({ owner: f, mv, el, isl, ox: x - isl.x, x, y: isl.top, t: 0, dur: mv.dur, squish: 0, cool: new Map() });
        fx.burst(x, isl.top - 6, '#8dfc9a', 14, 240, { kind: 'drop', add: false });
        Sfx.splash();
        break;
      }
      case 'engulf': {
        const c = f.center();
        const t = opponents(f).filter(e => e.alive && !blocked(e) && !e.engulf && e.kind !== 'boss' && dist(e.center().x, e.center().y, c.x, c.y) < mv.range)
          .sort((a, b) => dist(a.center().x, a.center().y, act.tx, act.ty) - dist(b.center().x, b.center().y, act.tx, act.ty))[0];
        if (!t) { Sfx.denied(); f.cds[mv.id] = 0.5; break; }
        t.engulf = { owner: f, mv, t: mv.dur, tick: 0.3, x: t.root.x, y0: t.root.y };
        fx.arc(c.x, c.y, t.center().x, t.center().y, '#8dfc9a', 0.25);
        Sfx.splash();
        break;
      }
      case 'grasp': {
        const c = f.center();
        const foes = opponents(f).filter(e => e.alive && !blocked(e) && dist(e.center().x, e.center().y, c.x, c.y) < mv.range)
          .sort((a, b) => dist(a.root.x, a.root.y, act.tx, act.ty) - dist(b.root.x, b.root.y, act.tx, act.ty)).slice(0, mv.n);
        for (const t of foes) {
          const gy = (t.root.plat && t.root.plat.top) || (platformBelow(t.root.x, t.root.y - 5, 400) || { top: t.root.y }).top;
          grasps.push({ target: t, x: t.root.x, y: gy, t: 0, dur: mv.root });
          if (t.mode === 'active') { t.root.vy = Math.max(t.root.vy, 600); t.root.vx *= 0.2; }
          const tc = t.center();
          applyHit(f, t, { mv, el, dmg: mv.dmg, knock: 80, lift: 0, dirX: 0, dirY: 1, idx: P.PELVIS, px: tc.x, py: tc.y });
        }
        if (!foes.length) Sfx.denied(); else Sfx.thorns();
        break;
      }
      case 'gild': {
        const c = f.center();
        const t = opponents(f).filter(e => e.alive && !blocked(e) && dist(e.center().x, e.center().y, c.x, c.y) < mv.range)
          .sort((a, b) => dist(a.center().x, a.center().y, act.tx, act.ty) - dist(b.center().x, b.center().y, act.tx, act.ty))[0];
        if (!t) { Sfx.denied(); f.cds[mv.id] = 0.5; break; }
        const k = t.kind === 'boss' ? 0.4 : t.kind === 'brute' ? 0.7 : 1;
        t.status.gilded = mv.dur * k; t.status.freeze = Math.max(t.status.freeze, mv.dur * k); t.action = null;
        const tc = t.center();
        applyHit(f, t, { mv: null, el, dmg: mv.dmg, knock: 0, lift: 0, dirX: 0, dirY: 0, idx: P.PELVIS, px: tc.x, py: tc.y, quiet: true });
        fx.arc(c.x, c.y, tc.x, tc.y, '#ffd34d', 0.3);
        for (let i = 0; i < 16; i++) fx.add({ kind: 'star', x: tc.x + rand(-30, 30), y: tc.y + rand(-50, 40), vx: rand(-80, 80), vy: -rand(40, 160), vr: rand(-6, 6), color: pick(['#ffd34d', '#fff3b0']), size: rand(4, 7), life: 0.7, add: true });
        Sfx.freeze();
        break;
      }
      case 'rain': {
        for (let i = 0; i < mv.n; i++) {
          const x = act.tx + rand(-mv.spread, mv.spread), y = simView().y0 - rand(20, 420);
          projectiles.push({ owner: f, team: f.team, mv, el, x, y, px: x, py: y, vx: rand(-40, 40), vy: mv.speed, r: mv.radius, life: mv.life, hitSet: new Set(), tickT: new Map(), rot: rand(0, 6), trail: [], age: 0, bounces: 0 });
        }
        Sfx.charge();
        break;
      }
      case 'haste':
        f.baseSpeed = f.baseSpeed || f.speed;
        f.speed = f.baseSpeed * mv.speed; f.haste = mv.dur;
        fx.ring(f.center().x, f.center().y, '#ffe9a8', 100, 0.4, 8);
        Sfx.charge();
        break;
      case 'timestop': {
        const c = f.center();
        let n = 0;
        for (const t of opponents(f)) {
          if (!t.alive || blocked(t) || dist(t.center().x, t.center().y, c.x, c.y) > mv.radius) continue;
          t.stopT = mv.dur * (t.kind === 'boss' ? 0.6 : 1); t.stored = 0; t.stopBonus = mv.bonus; t.stopOwner = f;
          t.status.freeze = t.stopT; t.action = null; n++;
        }
        // time stops: one soft pressure wave, and a dial of clock ticks flung outward that slow to a halt
        fx.ring(c.x, c.y, '#ffe9a8', mv.radius, 0.7, 8);
        for (let i = 0; i < 36; i++) {
          const a = i / 36 * TAU, v = rand(520, 760) * (i % 3 ? 1 : 1.25);
          fx.add({ kind: 'spark', x: c.x + Math.cos(a) * 30, y: c.y + Math.sin(a) * 30, vx: Math.cos(a) * v, vy: Math.sin(a) * v, color: i % 3 ? '#ffe9a8' : '#ffffff', size: i % 3 ? 3 : 5, life: 0.6, drag: 4.5 });
        }
        fx.add({ x: c.x, y: c.y, color: "#fff6d6", size: 90, life: 0.35, grow: 220 });
        realmFlash = Math.max(realmFlash, 0.25); shake = Math.max(shake, 8);
        Sfx.freeze(); Sfx.charge();
        break;
      }
      case 'slingshot': {
        const dy = Math.min(Math.sin(f.aim), -0.25);
        const l = Math.hypot(Math.cos(f.aim), dy) || 1;
        f.root.vx = Math.cos(f.aim) / l * mv.speed; f.root.vy = dy / l * mv.speed;
        f.root.grounded = false; f.root.plat = null;
        f.sling = { t: mv.active, mv, hit: new Set() };
        fx.ring(f.center().x, f.center().y, '#ffb3c7', 60, 0.3, 6);
        Sfx.jump(); Sfx.whoosh();
        break;
      }
      case 'bouncy':
        f.bouncy = mv.dur; f.bouncyKnock = mv.reflect;
        fx.ring(f.center().x, f.center().y, '#ffb3c7', 90, 0.4, 8); Sfx.shield();
        break;
      case 'dice': {
        const roll = 1 + Math.floor(Math.random() * 6), c = f.center();
        slots.push({ owner: f, kind: 'die', face: roll, t: 0, x: c.x, y: c.y - 110 });
        fx.text(c.x, c.y - 160, ['', 'HEAL', '+3 GEMS', 'SHOCK', 'RESET', 'BOOM', 'STRIKE ALL'][roll], '#ff5c8a', 22, { dur: 1.1 });
        if (roll === 1) heal(f, f.maxHp * 0.08);
        else if (roll === 2) { if (f.isPlayer && run) grantEssence(3, c.x, c.y - 80); }
        else if (roll === 3) { const t = opponents(f).filter(e => e.alive && !blocked(e)).sort((a, b) => dist(a.root.x, a.root.y, f.root.x, f.root.y) - dist(b.root.x, b.root.y, f.root.x, f.root.y))[0]; if (t) { const tc = t.center(); fx.arc(c.x, c.y, tc.x, tc.y, '#fff27a', 0.3); applyHit(f, t, { mv: { shock: 1.5 }, el: 'joker', dmg: 12, knock: 300, lift: 0.3, dirX: Math.sign(tc.x - c.x) || 1, dirY: 0, idx: P.HEAD, px: tc.x, py: tc.y }); } }
        else if (roll === 4) { for (const k in f.cds) if (k !== mv.id) f.cds[k] = 0; fx.ring(c.x, c.y, '#ff5c8a', 80, 0.35, 6); }
        else if (roll === 5) nova(f, c.x, c.y, { radius: 200, dmg: 24, knock: 760, lift: 0.7 }, 'joker');
        else for (const t of opponents(f)) { if (!t.alive || blocked(t)) continue; const tc = t.center(); fx.arc(tc.x, tc.y - 300, tc.x, tc.y, '#ff5c8a', 0.3); applyHit(f, t, { mv: null, el: 'joker', dmg: 20, knock: 420, lift: 0.5, dirX: Math.sign(tc.x - c.x) || 1, dirY: 0, idx: P.HEAD, px: tc.x, py: tc.y }); }
        Sfx.click(); Sfx.pickup();
        break;
      }
      case 'cutpaste': startCutPaste(f, mv, act); break;
      case 'fatal': startFatal(f, mv); break;
      case 'jackpot': {
        const SYM = ['cherry', 'bell', 'seven', 'gem'];
        const reels = [0, 1, 2].map(() => SYM[Math.floor(Math.random() * SYM.length)]);
        // a little luck: one time in four the last reel copies the first
        if (Math.random() < 0.25) reels[2] = reels[0];
        slots.push({ owner: f, kind: 'slot', reels, t: 0, paid: false, x: f.center().x, y: f.center().y - 150 });
        Sfx.charge();
        break;
      }
      case 'puppet': {
        const c = f.center();
        const t = opponents(f).filter(e => e.alive && !blocked(e) && e.kind !== 'boss' && dist(e.center().x, e.center().y, c.x, c.y) < mv.range)
          .sort((a, b) => dist(a.center().x, a.center().y, act.tx, act.ty) - dist(b.center().x, b.center().y, act.tx, act.ty))[0];
        if (!t) { Sfx.denied(); f.cds[mv.id] = 0.5; break; }
        if (t.human) { t.stunT = Math.max(t.stunT || 0, 1.1); t.action = null; fx.text(t.center().x, t.center().y - 100, 'PUPPET!', '#f0d2a8', 22, { dur: 0.9 }); Sfx.charge(); break; }
        t.team = 'player'; t.puppet = { t: mv.dur, owner: f }; t.action = null;
        fx.text(t.center().x, t.center().y - 100, 'PUPPET!', '#f0d2a8', 22, { dur: 0.9 });
        Sfx.charge();
        break;
      }
      case 'tether': {
        const c = f.center();
        const t = opponents(f).filter(e => e.alive && !blocked(e) && dist(e.center().x, e.center().y, c.x, c.y) < mv.range)
          .sort((a, b) => dist(a.center().x, a.center().y, c.x, c.y) - dist(b.center().x, b.center().y, c.x, c.y))[0];
        if (!t) { Sfx.denied(); f.cds[mv.id] = 0.5; break; }
        f.tether = { foe: t, t: mv.dur };
        Sfx.thorns();
        break;
      }
      case 'grapple': {
        const o = aimFrom(f), ang = f.aim, ux = Math.cos(ang), uy = Math.sin(ang);
        let hit = null;
        for (let d = 30; d <= mv.range && !hit; d += 14) {
          const x = o.x + ux * d, y = o.y + uy * d;
          const foe = opponents(f).find(e => e.alive && !blocked(e) && dist(e.center().x, e.center().y, x, y) < 40 * e.s);
          if (foe) { hit = { x: foe.center().x, y: foe.center().y, foe }; break; }
          const isl = islands.find(i => x >= i.left && x <= i.right && y >= i.top && y <= i.top + 40);
          if (isl) hit = { x, y: isl.top - 40 };
        }
        if (!hit) { Sfx.denied(); f.cds[mv.id] = 0.6; break; }
        f.zip = { x: hit.x, y: hit.y, foe: hit.foe || null, mv, t: 0.8, x0: o.x, y0: o.y };
        Sfx.whoosh();
        break;
      }
      case 'jetpack':
        f.jet = mv.dur; f.jetDps = mv.dps;
        fx.burst(f.root.x, f.root.y, '#9fd4ff', 16, 260); Sfx.dash('gadget');
        break;
      case 'burrow': {
        const isl = f.root.plat || platformBelow(f.root.x, f.root.y - 5, 400) || nearestIsland(f.root.x);
        const tx = clamp(act.tx, isl.left + 20, isl.right - 20);
        const dir = Math.sign(tx - f.root.x) || f.facing;
        const d = Math.min(Math.abs(tx - f.root.x), mv.range);
        f.burrow = { isl, dir, tx: f.root.x + dir * d, t: d / mv.speed + 0.05, mv };
        f.hidden = true;
        fx.burst(f.root.x, isl.top, '#f2d28b', 20, 300, { kind: 'drop', add: false });
        Sfx.rumble();
        break;
      }
      case 'phases': {
        const ph = (f.moonPhase || 0) % 3, c = f.center();
        f.moonPhase = ph + 1;
        fx.text(c.x, c.y - 120, ['NEW MOON', 'HALF MOON', 'FULL MOON'][ph], '#dfe1ff', 22, { dur: 1 });
        if (ph === 0) { f.vanish = 2.5; fx.burst(c.x, c.y, '#6b6fd6', 20, 260); }
        else if (ph === 1) { heal(f, f.maxHp * 0.15); fx.ring(c.x, c.y, '#dfe1ff', 90, 0.4, 8); Sfx.heal(); }
        else { nova(f, c.x, c.y, mv, 'moon'); realmFlash = Math.max(realmFlash, 0.25); }
        Sfx.blink();
        break;
      }
      case 'secondlife':
        f.secondLife = mv.dur;
        fx.ring(f.center().x, f.center().y, '#b8f5ff', 110, 0.5, 8); Sfx.heal();
        break;
      case 'transfusion': {
        const c = f.center();
        const foes = opponents(f).filter(e => e.alive && !blocked(e) && dist(e.center().x, e.center().y, c.x, c.y) < mv.range).slice(0, mv.n);
        let total = 0;
        for (const t of foes) {
          const amt = t.hp * mv.pct * (t.kind === 'boss' ? 0.4 : 1);
          if (!t.dummy) t.hp -= amt;
          total += amt; t.flash = 1;
          const tc = t.center();
          fx.arc(tc.x, tc.y, c.x, c.y, '#ff6f86', 0.35);
          for (let i = 0; i < 8; i++) { const u = Math.random(); fx.add({ kind: 'drop', x: lerp(tc.x, c.x, u), y: lerp(tc.y, c.y, u) + rand(-10, 10), vx: (c.x - tc.x) * 1.5, vy: (c.y - tc.y) * 1.5, color: '#ff6f86', size: rand(3, 5), life: 0.3, add: false }); }
          if (numOn()) fx.text(tc.x, tc.y - 40, Math.max(1, Math.round(amt)), '#ff8a8a', 22);
          if (t.hp <= 0) kill(t, f, 0, -200, P.PELVIS);
        }
        if (total > 0) heal(f, total); else Sfx.denied();
        Sfx.heal();
        break;
      }
      case 'rhythm':
        if (f.isPlayer && !online && state === 'play' && hooks.onRhythm) {
          rhythmFreeze = true;
          f.cds[mv.id] = 999;   // the real cooldown starts when the song ends
          hooks.onRhythm(mv, { owner: f });
        } else if (f.ai && f.ai.rival && state === 'play' && hooks.onRhythm) {
          // the Arena opponent plays its own Encore: the match pauses and the player watches
          rhythmFreeze = true;
          f.cds[mv.id] = 999;
          hooks.onRhythm(mv, { owner: f, spectate: true, skill: 0.45 + 0.45 * Math.min(f.ai.d, 1) });
        } else soundBlast(f, mv, 0.75);
        break;
      default: break;
    }
  }

  function meleeTick(f, act) {
    const mv = act.move;
    const n = f.pts[P.NECK], h = f.hand();

    // The hit tip follows the animated hand. This is important for the arc of
    // sword-style swings: it restores the moving slash trail instead of turning
    // every melee hit into a fixed straight line along aim.
    let dx = h.x - n.x, dy = h.y - n.y;
    let l = Math.hypot(dx, dy);
    if (l < 1) { dx = Math.cos(f.aim); dy = Math.sin(f.aim); l = 1; }
    const ext = Math.max(0, mv.reach * f.s - l);
    const tx = h.x + dx / l * ext;
    const ty = h.y + dy / l * ext;

    // Keep Gale's crescent VFX aligned with the chosen target, independently
    // of where its palm is during the wind-up.
    let aimDx = (act.tx ?? f.root.x + Math.cos(f.aim) * mv.reach) - n.x;
    let aimDy = (act.ty ?? f.root.y + Math.sin(f.aim) * mv.reach) - n.y;
    let aimLen = Math.hypot(aimDx, aimDy);
    if (aimLen < 1) { aimDx = Math.cos(f.aim); aimDy = Math.sin(f.aim); aimLen = 1; }
    const ux = aimDx / aimLen, uy = aimDy / aimLen;
    act.tip = { x: tx, y: ty, nx: n.x, ny: n.y };
    act.trail = act.trail || [];
    if (!act.gust && act.el === 'wind') {
      act.gust = true;
      // Original layered Gale crescents, emitted low and just ahead of the torso.
      // Their travel follows aim, while the lower origin keeps shallow swings clear of the head.
      const ang = Math.atan2(uy, ux);
      const sx = n.x + ux * 24 * f.s;
      const sy = n.y + uy * 24 * f.s + (27 + Math.max(0, -uy * 52)) * f.s;
      for (let i = 0; i < 3; i++) {
        const speed = 260 + i * 120;
        fx.add({
          kind: 'crescent',
          x: sx, y: sy,
          vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed,
          ang, size: 34 + i * 16, color: '#e6fff7',
          life: 0.28 + i * 0.05, drag: 3, add: true
        });
      }
      for (let i = 0; i < 6; i++) {
        const b = ang + rand(-0.35, 0.35), v = rand(500, 900);
        fx.add({ kind: 'spark', x: sx, y: sy, vx: Math.cos(b) * v, vy: Math.sin(b) * v, color: '#dffcf2', size: rand(4, 7), life: rand(0.18, 0.3), drag: 4, add: true });
      }
    }
    act.trail.push({ x: tx, y: ty, ix: lerp(n.x, tx, 0.45), iy: lerp(n.y, ty, 0.45) });
    if (act.trail.length > 10) act.trail.shift();
    if (!mv.stretch) swingAccent(f, act, tx, ty, ux, uy);
    const r = mv.radius * f.s;
    let mul = 1, kmul = 1;
    if (mv.combo && act.comboStep === mv.combo.n - 1) { mul = mv.combo.dmg; kmul = mv.combo.knock; }
    if (f.ai && !f.ai.rival) { mul = Math.min(mul, 1.4); kmul = Math.min(kmul, 1.4); }   // foes' finishers stay a jab, not a launcher
    for (const t of opponents(f)) {
      if (act.hitSet.has(t) || blocked(t)) continue;
      const hit = t.hitCapsule(n.x, n.y, tx, ty, r);
      if (!hit) continue;
      act.hitSet.add(t);
      fx.ring(hit.px, hit.py, (ELEMENT_BY_ID[act.el] || NEUTRAL).color, 46, 0.25, 5);
      applyHit(f, t, { mv, el: act.el, dmg: mv.dmg * mul, knock: mv.knock * kmul, lift: mv.lift, dirX: f.facing, dirY: Math.sin(f.aim) * 0.6, idx: hit.idx, head: hit.head, px: hit.px, py: hit.py });
    }
    if (f.isPlayer) for (const p of pickups) if (!p.dead && segPointDist(n.x, n.y, tx, ty, p.x, p.y).d < r + 24) collectPickup(p);
  }

  function dashTick(f, act) {
    const mv = act.move;
    const n = f.pts[P.NECK], pv = f.pelvis;
    for (const t of opponents(f)) {
      if (act.hitSet.has(t) || blocked(t)) continue;
      const hit = t.hitCapsule(n.x, n.y, pv.x, pv.y, 30 * f.s);
      if (!hit) continue;
      act.hitSet.add(t);
      applyHit(f, t, { mv, el: act.el, dmg: mv.dmg, knock: mv.knock, lift: mv.lift, dirX: Math.sign(f.dash ? f.dash.vx : f.facing), dirY: 0, idx: hit.idx, px: hit.px, py: hit.py });
    }
    const c = f.center();
    const voidish = act.el === 'void' || act.el === 'smoke';
    const DE = ELEMENT_BY_ID[act.el] || NEUTRAL;
    const col = act.el === 'void' ? pick(['#c08bff', '#2a1250']) : act.el === 'fire' ? pick(['#ffb347', '#ff5a1f', '#ffd76a']) : pick([DE.color, DE.deep, DE.color]);
    for (let i = 0; i < 3; i++) fx.add({ x: c.x + rand(-14, 14), y: c.y + rand(-40, 30), vx: rand(-40, 40), vy: rand(-80, 0), color: col, size: rand(6, 12), life: rand(0.25, 0.45), add: !voidish });
  }

  function beamTick(f, act, dt) {
    const mv = act.move;
    const h = f.hand();
    const ax = Math.cos(f.aim), ay = Math.sin(f.aim);
    const ex = h.x + ax * mv.length, ey = h.y + ay * mv.length;
    act.beam = { x0: h.x, y0: h.y, x1: ex, y1: ey, el: act.el };
    act.tickT = (act.tickT || 0) - dt;
    const tick = act.tickT <= 0;
    if (tick) act.tickT = 0.12;
    for (const t of opponents(f)) {
      if (!t.alive || blocked(t)) continue;
      const hit = t.hitCapsule(h.x, h.y, ex, ey, mv.width);
      if (!hit) continue;
      const pushK = f.ai && !f.ai.rival ? 0.22 : 1;   // a foe's beam stings but doesn't hurl the hero off the island
      if (t.mode === 'active') { t.root.vx += ax * mv.push * pushK * dt * 2 / t.weight; t.root.vy += ay * mv.push * pushK * dt / t.weight - 400 * pushK * dt; }
      if (tick) applyHit(f, t, { mv, el: act.el, dmg: mv.dps * 0.12, knock: 160 * (pushK < 1 ? 0.5 : 1), lift: pushK < 1 ? 0.05 : 0.2, dirX: ax, dirY: ay, idx: hit.idx, px: hit.px, py: hit.py, quiet: true });
    }
    if (Math.random() < 0.6) fx.add({ x: lerp(h.x, ex, Math.random()), y: lerp(h.y, ey, Math.random()), vx: rand(-40, 40), vy: rand(-40, 40), color: act.el === 'light' ? '#fff3b0' : (ELEMENT_BY_ID[act.el] || NEUTRAL).color, size: rand(4, 9), life: 0.3 });
  }

  function nova(f, x, y, mv, el) {
    const col = ELEMENT_BY_ID[el] ? ELEMENT_BY_ID[el].color : '#ffffff';
    fx.ring(x, y, col, mv.radius, 0.45, 8);
    fx.burst(x, y, col, 16, mv.radius * 2.2);
    // each nova leaves its own vapour rolling outward: frost mist, nightmare ink, wind spray
    const VAP = { frost: ['#e6f8ff', '#bfeaff', true], shadow: ['#1b1029', '#3a2160', false], wind: ['#e6fff7', '#bff5e4', true], void: ['#1b1029', '#5b3fa0', false] }[el];
    if (VAP) for (let i = 0; i < 14; i++) {
      const a = i / 14 * TAU + rand(-0.2, 0.2), v = mv.radius * rand(1.6, 2.4);
      fx.add({ kind: 'smoke', x: x + Math.cos(a) * 20, y: y + Math.sin(a) * 20, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7 - 20, color: pick([VAP[0], VAP[1]]), size: rand(12, 20), life: rand(0.5, 0.8), drag: 4, grow: 30, add: false });
    }
    novaShapes(x, y, mv.radius, el, col);
    if (el === 'fire') { for (let i = 0; i < 10; i++) fx.add({ kind: 'smoke', x: x + rand(-50, 50), y: y + rand(-30, 30), vy: -rand(30, 80), color: '#3a2a2a', size: rand(16, 28), life: rand(0.7, 1.2), add: false }); Sfx.boom(0.8); }
    else if (el === 'frost') Sfx.freeze();
    else if (el === 'lightning') { for (let i = 0; i < 5; i++) { const a = rand(0, TAU); fx.arc(x, y, x + Math.cos(a) * mv.radius, y + Math.sin(a) * mv.radius, '#a77bff', 0.2); } Sfx.zap(); }
    else if (el === 'earth') Sfx.boom(0.6);
    else Sfx.whoosh();
    shake = Math.max(shake, 8);
    for (const t of opponents(f)) {
      if (blocked(t)) continue;
      const c = t.center();
      if (dist(x, y, c.x, c.y) > mv.radius + 30 * t.s) continue;
      const dx = c.x - x;
      applyHit(f, t, { mv, el, dmg: mv.dmg || 0, knock: mv.knock, lift: mv.lift, dirX: Math.sign(dx) || f.facing, dirY: 0, idx: P.PELVIS, px: c.x, py: c.y });
    }
  }

  // element-shaped debris for bursts so each nova reads differently
  function novaShapes(x, y, radius, el, col) {
    const n = 18, sp = radius * 3.2;
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + rand(-0.12, 0.12), v = sp * rand(0.75, 1.1);
      const base = { x: x + Math.cos(a) * 14, y: y + Math.sin(a) * 14, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 4.5, life: rand(0.35, 0.5) };
      if (el === 'fire' || el === 'dragon') fx.add(Object.assign(base, { kind: 'flame', color: el === 'dragon' ? pick(['#ffcf5a', '#ff8a3d', '#fff0b0']) : pick(['#ff6a2a', '#ff8a3d', '#ffb347']), size: rand(8, 12), add: true }));
      else if (el === 'frost') fx.add(Object.assign(base, { kind: 'shard', color: pick(['#bfeaff', '#9fe6ff', '#e6f8ff']), size: rand(7, 10), add: true }));
      else if (el === 'arcane' || el === 'light') fx.add(Object.assign(base, { kind: 'star', color: el === 'light' ? '#fff3b0' : pick(['#ff8ad8', '#ffd6f2']), size: rand(7, 11), vr: rand(-8, 8), add: true }));
      else if (el === 'wind') fx.add(Object.assign(base, { kind: 'spark', color: '#e6fff7', size: rand(5, 8), add: true }));
      else if (el === 'crystal') fx.add(Object.assign(base, { kind: 'shard', color: pick(['#9ff0e8', '#e6fffb']), size: rand(7, 10), add: true }));
      else fx.add(Object.assign(base, { kind: 'spark', color: col, size: rand(5, 8), add: true }));
    }
  }

  function diveImpact(f, act) {
    const mv = act.move, x = f.root.x, y = f.root.y;
    nova(f, x, y - 30, { radius: mv.radius, dmg: mv.dmg, knock: mv.knock, lift: mv.lift, burn: mv.burn }, 'dragon');
    const isl = f.root.plat;
    if (isl) for (const k of [-1, 1]) for (let i = 1; i <= 2; i++) {
      const ex = x + k * i * 105;
      if (ex > isl.left + 10 && ex < isl.right - 10) eruptions.push({ owner: f, mv: { radius: 50, dmg: mv.dmg * 0.4, knock: 380, lift: 1.3, burn: mv.burn }, el: 'dragon', isl, ox: ex - isl.x, x: ex, y: isl.top, t: 0.06 * i, warn: 0.06 * i });
    }
    fx.chunks(x, y, '#5c3b37', 14, 520, 9);
    shake = Math.max(shake, 18); Sfx.boom(1.4);
  }

  function quake(f, act) {
    const mv = act.move;
    spawnWave(f, 1, mv, act.el, f.root.x + 20);
    spawnWave(f, -1, mv, act.el, f.root.x - 20);
    fx.chunks(f.root.x, f.root.y, '#b08a66', 20, 520, 10);
    fx.ring(f.root.x, f.root.y, '#e0b98f', 160, 0.4, 10);
    shake = Math.max(shake, 16);
    Sfx.rumble();
  }

  function spawnWave(f, dir, mv, el, x) {
    waves.push({ owner: f, team: f.team, mv, el, x, y: f.root.y, dir, life: mv.life, max: mv.life, hitSet: new Set(), h: mv.height * f.s });
  }

  function addZone(f, el, z, x, y) {
    let gy = y, isl = null;
    if (z.style === 'thorns' || z.style === 'quicksand') {
      isl = islands.filter(i => x >= i.left && x <= i.right && i.top >= y - 40).sort((a, b) => a.top - b.top)[0] || null;
      if (isl) gy = isl.top;
    }
    zones.push(Object.assign({ owner: f, team: f.team, el, x, y: gy, t: 0, tickT: 0, isl, ox: isl ? x - isl.x : 0 }, z));
    if (z.style === 'rift' || z.style === 'antigrav') Sfx.rift(); else Sfx.thorns();
  }

  function teleport(f, x, y) {
    const r = f.root;
    const dx = x - r.x, dy = y - r.y;
    r.x = x; r.y = y; r.vx = 0; r.vy = 0; r.grounded = false; r.plat = null;
    for (const p of f.pts) { p.x += dx; p.y += dy; p.px += dx; p.py += dy; }
    for (const t of f.T) { t.x += dx; t.y += dy; }
    for (const t of f.Tp) { t.x += dx; t.y += dy; }
    if (f.cape) for (const p of f.cape) { p.x += dx; p.y += dy; p.px += dx; p.py += dy; }
  }

  function heal(f, n) {
    if (!f.alive || n <= 0) return;
    if (f.isPlayer) n *= pStats.healMul;
    const before = f.hp;
    f.hp = Math.min(f.maxHp, f.hp + n);
    const got = f.hp - before;
    if (got >= 1 && numOn()) fx.text(f.center().x + 20, f.center().y - 80, '+' + Math.round(got), '#9ae66e', 22);
    if (isMe(f) && got >= 1) healFlash = 0.4;
  }

  /* ------------------------------------------------------------- hits */
  // Spirit Rupture: the Unleash's marks burst in a spirit-coloured detonation once the barrage stops.
  // Rewards landing every hit of an Unleash (stacks scale the burst) and gives each one a clean final beat.
  // an Unleash gimmick: a timed rule left on its caster (Spells.gimmick); it ends on time, on death or
  // when the fight is over, and always runs its end() so anything it changed is put back
  function gimTick(f, dt) {
    const g = f.gim;
    g.t += dt;
    if (g.tick && f.alive) g.tick(dt);
    if (f.gim === g && (g.t >= g.life || !f.alive || f.gone || (state !== 'play' && state !== 'won'))) { f.gim = null; if (g.end) g.end(); }
  }
  function ruptureTick(t) {
    const m = t.ultMark;
    if (!m.by || m.by.gone) { t.ultMark = null; return; }
    if (time - m.last < 0.9) return;
    t.ultMark = null;
    if (!t.alive || t.decor || t.gone) return;
    const by = m.by, n = Math.min(m.n, 12), c = t.center(), bc = by.center(), col = AURA[by.el] || '#ffffff';
    const dir = Math.sign(c.x - bc.x) || by.facing || 1;
    fx.ring(c.x, c.y, '#ffffff', 60 + n * 6, 0.25, 5);
    fx.ring(c.x, c.y, col, 110 + n * 10, 0.45, 7);
    fx.burst(c.x, c.y, col, 14 + n * 2, 420);
    fx.sigil && fx.sigil(c.x, c.y, col, 70 + n * 4, 0.5);
    fx.text(c.x, c.y - 70, 'RUPTURE' + (n >= 6 ? ' x' + n : ''), col, 18 + Math.min(10, n), { dur: 0.8 });
    applyHit(by, t, { mv: null, slot: 'ult', rupture: true, el: by.el, dmg: 6 + n * 2, knock: 360 + n * 25, lift: 0.4, dirX: dir, dirY: -0.45, idx: P.PELVIS, px: c.x, py: c.y });
    gainEnergy(by, 3);
    Sfx.boom();
  }

  function applyHit(att, t, o) {
    if (t.decor) {
      // the menu / training dummy reacts but never dies
      if (run && run.tut && att && att.isPlayer) run.tut.hits++;
      t.flash = 1;
      // in training the dummy flies properly so it can be knocked off; the menu dummy stays tame
      const k = mode === 'tutorial' ? 1.35 : 0.6;
      t.knock(o.dirX * o.knock * k, -Math.max(o.lift, mode === 'tutorial' ? 0.35 : 0) * o.knock * k, o.idx, o.knock * k > (mode === 'tutorial' ? 300 : 360) ? 0.6 : 0);
      fx.burst(o.px, o.py, (ELEMENT_BY_ID[o.el] || NEUTRAL).color, 10, 240);
      return;
    }
    if (!t.alive) { const k = o.knock * 0.9; t.impulse(o.idx, o.dirX * k, (o.dirY - o.lift) * k, 0.6); return; }
    if (t.stepIT > 0 && att !== t && !o.linked) { if (!o.quiet) perfectStep(t, att); return; }
    if (t.invuln > 0) return;
    // a flying Skyfang barely lifts: a combo must never punt it up out of reach
    if (t.kind === 'flyer' && t.flying) o = Object.assign({}, o, { lift: (o.lift || 0) * 0.35, dirY: Math.max(o.dirY || 0, -0.25) });
    if (t.ward) { o = Object.assign({}, o); if (wardHit(att, t, o) === 'blocked') return; }
    if (t.counter && att && att !== t && t.counter(att, o)) return;   // counter stances (the Mantis)
    // online duels: both tamers are 'the hero' to each other (same rules, same scaling both ways)
    const enemyTarget = online ? (t !== att && !!t.human) : t.team === 'enemy';
    if (att && att.isPlayer && enemyTarget) o = Object.assign({}, o, { knock: o.knock * pStats.knockDealtMul });
    let dmg = o.dmg;
    // Spirit Rupture: every Unleash hit stacks a mark; ~1 s after the last one it detonates (ruptureTick)
    if (att && o.slot === 'ult' && !o.rupture && att !== t && att.energy != null) {
      const m = t.ultMark || (t.ultMark = { n: 0, by: null, last: 0 });
      if (m.by !== att) { m.by = att; m.n = 0; }
      m.n++; m.last = time;
    }
    if (att) dmg *= att.isPlayer ? pStats.dmgMul : att.ai && att.ai.rv ? att.ai.rv.dmgMul : att.ai ? att.ai.stats.dmgMul * (att.kind === 'boss' ? 0.5 : 0.66) : 1;   // enemy hit scaling (bosses much gentler)
    if (att && att.pact > 0) dmg *= att.pactMul;
    if (att && att.spiritFrenzyT > 0) dmg *= 1.15;   // Spirit Frenzy
    if (o.el === 'tempo') dmg *= 1.25;   // Tempo hits 25% harder across its whole kit (incl. the rhythm finale)
    if (o.crit) dmg *= 2;
    let counter = false;
    // a guarding foe shrugs off most of a hit from the front (but its seal cracks faster)
    if (t.guardT > 0 && att && att !== t && enemyTarget && o.slot !== 'ult' && t.brokenT <= 0 && Math.sign(att.root.x - t.root.x) === t.guardDir) {
      const wall = t.kind === 'warden';   // the Bulwark's shield stops far more, but its seal cracks just as fast
      dmg *= wall ? 0.15 : 0.35; o = Object.assign({}, o, { knock: o.knock * (wall ? 0.15 : 0.3), lift: 0, brk: (o.brk != null ? o.brk : o.slot === 'main' ? 0.85 : 1.35) * (wall ? 2.2 : 1.8) });
      if (!(t.tagCd > 0)) { fx.text(o.px, o.py - 80, wall ? 'BLOCKED' : 'GUARD', '#e6ecff', 18, { dur: 0.6 }); t.tagCd = 0.4; }
      fx.burst(o.px, o.py, '#e6ecff', 8, 200); Sfx.shield();
    }
    if (att && att.isPlayer && enemyTarget) {
      const M = RM();
      dmg *= M.dmgMul * flowMul() * (o.slot === 'main' ? M.basicDmg : o.slot === 'ult' ? 1 : M.spellDmg);
      if (t.brokenT > 0) dmg *= M.brokenMul;
      if (att.counterT > 0 && !o.quiet) { dmg *= 1.5; att.counterT = 0; counter = true; }
    }
    if (att && att.enraged) dmg *= 1.15;
    if (t.whiffT > 0 && att && att.isPlayer) dmg *= 1.25;   // punishing a whiff hits harder
    // the hero's directional basics (launcher / air string / spike / lunge) and juggle decay
    const bv = att && att.isPlayer && enemyTarget && o.slot === 'main' && att.basicVar && time - att.basicVar.t < 0.9 ? att.basicVar.v : null;
    if (att && att.isPlayer && enemyTarget && o.slot === 'main') att.basicHitAt = time;
    if (bv === 'spike') dmg *= 1.2; else if (bv === 'lunge') dmg *= 1.25; else if (bv === 'launch') dmg *= 1.1;
    if (t.puppet && t.puppet.charm && att && att.team === 'enemy' && att !== t) dmg *= 1.3;   // Foxfire Charm: friends hit the charmed harder
    let jugDecay = 1;
    if (att && att.isPlayer && enemyTarget) {
      if (t.root.grounded && t.mode === 'active') { t.jug = 0; t.jugLast = null; }
      else {
        // every hit on an airborne foe weakens the next lift; repeating the same hit weakens it faster,
        // so mixing launcher, air string and spells carries a juggle further than mashing
        // (one count per swing: a multi-hit basic doesn't burn the juggle on its own)
        const key = bv || o.slot;
        if (time - (t.jugAt || -9) > 0.15) { t.jug = (t.jug || 0) + (key === t.jugLast ? 1.5 : 1); t.jugAt = time; }
        t.jugLast = key;
        jugDecay = clamp(1 - t.jug * 0.13, 0.15, 1);
      }
    }
    if (t.bouncy > 0) {
      // Rubber's Bounce Back: half damage, and the attacker is flung away
      dmg *= 0.5;
      if (att && att !== t && att.alive && !att.decor) {
        const d = Math.sign(att.root.x - t.root.x) || 1;
        if (att.mode === 'active') { att.root.vx = d * t.bouncyKnock / att.weight; att.root.vy = -360; att.root.grounded = false; att.root.plat = null; att.knockT = 0.5; }
        fx.ring(t.center().x, t.center().y, '#ffb3c7', 70, 0.3, 6); Sfx.jump();
      }
    }
    let mul = 1, tag = null;
    if (enemyTarget) mul = affinityMul(t.el, o.el);
    dmg *= mul;
    if (o.head && !o.quiet) dmg *= t.kind === 'boss' || t.kind === 'brute' ? 1.15 : 1.35;
    const mv = o.mv || {};
    if (mv.shatter && t.status.freeze > 0) { dmg *= mv.shatter; t.status.freeze = 0; tag = 'SHATTER'; fx.chunks(o.px, o.py, '#d8f6ff', 18, 460, 9); Sfx.freeze(); }
    for (const cb of COMBOS) {
      if (!cb.when(t.status, o.el, t)) continue;
      dmg *= cb.mul; tag = tag || cb.name.toUpperCase();
      if (cb.knock) o = Object.assign({}, o, { knock: o.knock * cb.knock });
      if (cb.clear) { t.status[cb.clear] = 0; fx.chunks(o.px, o.py, '#d8f6ff', 18, 460, 9); Sfx.freeze(); }
      break;
    }
    if (t.isPlayer) dmg *= pStats.armor;
    else if (t.ai && t.ai.rv) dmg *= t.ai.rv.armor;
    if (t.shield > 0) {
      const ab = Math.min(t.shield, dmg);
      t.shield -= ab; dmg -= ab;
      fx.burst(o.px, o.py, '#bfe6ff', 8, 160);
      if (t.shield <= 0) { t.shieldT = 0; fx.ring(t.center().x, t.center().y, '#7cc8ff', 100, 0.3); Sfx.splash(); }
    }
    if (t.stopT > 0 && !o.release) {
      t.stored = (t.stored || 0) + dmg;
      t.storedDir = Math.sign(o.dirX) || t.storedDir || 1;
      if (numOn() && dmg >= 0.5) fx.text(o.px + rand(-12, 12), o.py - 40, Math.max(1, Math.round(dmg)), '#c9ccd6', 20);
      fx.burst(o.px, o.py, '#ffe9a8', 6, 160);
      return;
    }
    // Broken foes take more; armour buffs (Stone Hide and friends) take less
    if (t.brokenT > 0) { dmg *= 1.5; o = Object.assign({}, o, { knock: o.knock * 1.25 }); }
    if (t.burstArmor > 0) o = Object.assign({}, o, { knock: o.knock * 0.2, lift: (o.lift || 0) * 0.2 });
    if (t.armorT > 0) { dmg *= t.armorMul || 0.5; o = Object.assign({}, o, { knock: o.knock * (t.armorKnock != null ? t.armorKnock : 0.3) }); }
    if (att && att.markT > 0 && att.mark === t) dmg *= 1.3;   // the Bloodhound's Scent Mark
    if (t.exposed > 0) dmg *= 1.2;                            // painted by the Chameleon
    if (t.boundBy && t.boundBy.alive && t.boundBy !== t && !o.linked && dmg > 0) {
      // Soul Link: the Binder takes half of every hit its linked packmate suffers
      const b = t.boundBy, share = dmg * 0.5, bc = b.center();
      dmg -= share; b.hp -= share; b.flash = 1;
      fx.arc(t.center().x, t.center().y, bc.x, bc.y, AURA[b.el] || '#d8c8ff', 0.18);
      if (numOn()) fx.text(bc.x + rand(-10, 10), bc.y - 60, Math.max(1, Math.round(share)), '#d8c8ff', 18);
      if (b.hp <= 0) kill(b, att, Math.sign(bc.x - (att ? att.root.x : bc.x)) * 300 || 300, -300, P.PELVIS);
    }
    if (t.kind === 'toller' && att && att !== t && dmg > 0 && t.brokenT <= 0 && Math.sign(att.root.x - t.root.x) === -t.facing) {
      // the Tollkeeper's bell hangs on its back: hits from behind ring it, hurt more and crack its seal faster
      dmg *= 1.4; o = Object.assign({}, o, { brk: (o.brk != null ? o.brk : o.slot === 'main' ? 0.85 : 1.35) * 1.8 });
      if (!(t.bongCd > 0)) { t.bongCd = 0.22; t.bellSwing = 1; const b = t.bellAt || t.center(); fx.ring(b.x, b.y, '#ffd27a', 70, 0.3, 5); fx.burst(b.x, b.y, '#ffe9a8', 8, 240); Sfx.bell(0.45); }
    }
    if (enemyTarget && dmg > 0) hostHit(t, att, o);
    t.hp -= dmg;
    if (t.affix === 'warded' && t.affShieldMax) t.affShieldCd = 3;
    if (counter) { fx.text(o.px, o.py - 110, 'COUNTER', '#c9f3ff', 26, { dur: 0.9 }); fx.ring(o.px, o.py, '#c9f3ff', 90, 0.3, 6); hitstop = Math.max(hitstop, 0.08); flowGain(20); }
    if (att && att.isPlayer && enemyTarget && dmg > 0) { if (RM().lifesteal) heal(att, dmg * RM().lifesteal); if (!o.quiet) flowGain(o.slot === 'main' ? 6 : o.slot === 'ult' ? 30 : 14, o.slot || 'x'); }
    if (att && att.affix === 'vampiric' && t.isPlayer && dmg > 0) { heal(att, dmg * 1.2); const ac = att.center(); fx.burst(ac.x, ac.y, '#ff6b81', 6, 160); }
    if (t.isPlayer && dmg > 0 && !o.wardChip) flowHurt(dmg);
    if (t.dummy) t.hp = t.maxHp;   // the Testing dummy never runs out of health
    // the seal: damage builds a foe's break bar
    if (t.brkMax && !t.isPlayer && t.brokenT <= 0 && t.brkImmune <= 0 && dmg > 0) {
      const bm = o.brk != null ? o.brk : o.slot === 'ult' ? 2.2 : o.slot === 'main' ? 0.85 : 1.35;
      t.brk += dmg * bm * (att && att.isPlayer ? RM().brkMul * (counter ? 1.5 : 1) : 1); t.brkT = 2.2;
      if (t.brk >= t.brkMax && t.hp > 0) breakFoe(t);
    }
    // charge: basic hits feed spirit energy, every hit feeds the bond
    if (att && att !== t && att.energy != null && dmg > 0 && !o.noGain) {
      if (o.slot === 'main') gainEnergy(att, ((o.mv && o.mv.gain) || 7) * 0.7 * (att.isPlayer ? RM().energyGain : 1));
      if (o.slot !== 'ult') gainBond(att, Math.min(12, dmg * (att.isPlayer ? 0.32 : 0.22)));
    }
    if (t.isPlayer && dmg > 0) gainBond(t, Math.min(6, dmg * 0.15));   // taking hits builds a little bond too
    t.flash = 1;
    if (att && att.pact > 0 && dmg > 0) heal(att, dmg * att.pactLeech);
    // spirit link: part of the hit echoes into every other linked foe
    if (t.link && !o.linked) for (const L of links) if (L.foes.includes(t)) for (const u of L.foes) {
      if (u === t || !u.alive || u.gone) continue;
      const c = u.center();
      fx.arc(t.center().x, t.center().y, c.x, c.y, '#b8f5ff', 0.2);
      applyHit(L.owner, u, { mv: null, el: 'spirit', dmg: dmg * L.share / Math.max(0.01, (att && att.pact > 0 ? att.pactMul : 1) * (att && att.isPlayer ? pStats.dmgMul : 1)), knock: 80, lift: 0.1, dirX: Math.sign(c.x - t.root.x) || 1, dirY: 0, idx: P.PELVIS, px: c.x, py: c.y, quiet: true, linked: true });
    }

    const st = t.status;
    const bossy = t.kind === 'boss' ? 0.4 : t.kind === 'brute' ? 0.7 : 1;
    if (mv.burn) { st.burn = Math.max(st.burn, mv.burn.dur); st.burnDps = mv.burn.dps * (att && att.isPlayer ? pStats.dmgMul : 0.62); }
    if (COMBO_MARKS[o.el] && t.alive) st[COMBO_MARKS[o.el]] = 2.5;
    if (mv.poison) { st.poison = Math.max(st.poison, mv.poison.dur); st.poisonDps = mv.poison.dps * (att && att.isPlayer ? pStats.dmgMul : 0.62); }
    if (mv.chill) st.chill = Math.max(st.chill, mv.chill);
    if (mv.sink) st.sink = Math.max(st.sink, mv.sink);
    if (mv.stitch && t !== att) {
      t.stitches = (t.stitches || 0) + 1;
      if (t.stitches >= mv.stitch) { t.stitches = 0; st.root = Math.max(st.root, 1.2 * bossy); fx.text(o.px, o.py - 70, 'STITCHED!', '#f0d2a8', 18, { dur: 0.7 }); }
    }
    if (mv.fear) st.fear = Math.max(st.fear, mv.fear * (t.kind === 'boss' ? 0.4 : 1));
    if (mv.confuse) st.confuse = Math.max(st.confuse, mv.confuse * (t.kind === 'boss' ? 0.5 : 1));
    if (mv.soak) st.soak = Math.max(st.soak, mv.soak);
    if (mv.root) st.root = Math.max(st.root, mv.root * bossy);
    if (mv.freeze) { st.freeze = Math.max(st.freeze, mv.freeze * bossy); t.action = null; }
    if (mv.shock) st.shock = Math.max(st.shock, mv.shock * bossy);
    if (mv.corrupt) corrupt(att, t, mv.corrupt);
    if (mv.leech && att) {
      heal(att, dmg * mv.leech);
      // life drawn out of the target, streaming back into the attacker
      const ac = att.chest();
      for (let i = 0; i < 7; i++) {
        const tt = rand(0.28, 0.42), sx = o.px + rand(-10, 10), sy = o.py + rand(-10, 10);
        fx.add({ x: sx, y: sy, vx: (ac.x - sx) / tt + rand(-80, 80), vy: (ac.y - sy) / tt - rand(60, 160), g: 500, color: pick(['#ff2e4d', '#c8143a']), size: rand(2.5, 4), life: tt, drag: 0.2 });
      }
    }
    if (o.zoneRoot) st.root = Math.max(st.root, o.zoneRoot * bossy);

    // knockback: foes fly further the more hurt they are
    let K = o.knock;
    K *= t.ai && t.ai.rv ? t.ai.rv.knockMul : enemyTarget ? 1 + (1 - clamp(t.hp / t.maxHp, 0, 1)) * 0.9 : pStats.knockMul;
    K /= t.weight;
    if (t.kind === 'boss' && t.root.plat) {
      // bosses brace against the drop: knockback toward a nearby edge is softened
      const p = t.root.plat, out = o.dirX > 0 ? p.right - t.root.x : t.root.x - p.left;
      if (out < 220) K *= lerp(0.6, 0.85, clamp(out / 220, 0, 1));
    }
    const dl = Math.hypot(o.dirX, o.dirY) || 1;
    let kx = (o.dirX / dl) * K;
    let ky = (o.dirY / dl) * K * 0.5 - (o.lift || 0) * K * 0.85;
    if (t.tether && t.tether.t > 0 && t.tether.foe.alive && !t.tether.foe.gone) {
      // Strings Attached: the knockback runs down the string into the tied foe
      const u = t.tether.foe;
      u.knock(kx, ky, P.PELVIS, Math.hypot(kx, ky) > 620 ? 0.6 : 0);
      fx.arc(t.center().x, t.center().y, u.center().x, u.center().y, '#f0d2a8', 0.2);
      kx *= 0.12; ky *= 0.12; K *= 0.12;
    }
    let tumbleMin = 0, jl = null;
    if (bv) {
      const sgn = Math.sign(o.dirX) || att.facing || 1, wt = Math.sqrt(t.weight), bk = t.kind === 'boss' ? 0.45 : 1;
      if (bv === 'launch') { kx = sgn * 90; ky = -760 * bk * jugDecay / wt; tumbleMin = 0.8 * jugDecay; jl = 0.55; }
      else if (bv === 'air') {
        // hold the foe in place: cancel its fall, then a small lift
        if (t.mode === 'active') t.root.vy = Math.min(t.root.vy, 0);
        else for (const p of t.pts) if (p.y > p.py) p.py = p.y;
        kx = sgn * 120; ky = -560 * bk * jugDecay / wt; tumbleMin = 0.5 * jugDecay; jl = 0.4;
      } else if (bv === 'spike') { kx = sgn * 140; ky = 1150 / wt; tumbleMin = 0.6; t.spikeT = 0.9; t.spikeBy = att; }
      else if (bv === 'lunge') { kx *= 1.25; ky *= 1.1; }
      if (t.kind === 'boss') tumbleMin = 0;
    } else if (jugDecay < 1 && ky < 0) ky *= jugDecay;
    const dead = t.hp <= 0;
    let tumbleFor = 0;
    if (st.freeze <= 0 && (K > 620 || mv.stun || dead) && !o.wardChip && !(t.armorT > 0 && !dead)) tumbleFor = mv.stun || clamp(K / 1150, 0.35, 1.1);
    if (tumbleMin > 0 && st.freeze <= 0 && !o.wardChip && !(t.armorT > 0 && !dead)) tumbleFor = Math.max(tumbleFor, tumbleMin);
    if (t.kind === 'boss' && !dead) tumbleFor *= 0.55;   // bosses get back on their feet fast
    // the hero can't be knocked down again right after getting up (no stun-locks); hits still land
    if (t.isPlayer && !dead && att && att !== t) {
      if (time < (t.tumbleGuard || 0)) tumbleFor = 0;
      else if (tumbleFor > 0) t.tumbleGuard = time + tumbleFor * HITSTUN + 0.9;
    }
    t.knock(kx, ky, o.idx, tumbleFor);
    if (jl && !dead && t.mode === 'tumble') {
      // juggle lifts move the whole body as one (the ragdoll hand-off would otherwise eat the lift),
      // and the foe hangs a little floatier for a moment so the string can follow it up
      t.m = Math.min(t.m, 0.05);   // go limp at once, so the muscles don't fight the lift
      for (const p of t.pts) { p.px = p.x; p.py = p.y; }
      t.impulse(P.PELVIS, kx, ky, 1);
      if (!(t.jugFloat > 0)) t.jugG = t.gMul || 1;
      t.jugFloat = jl; t.gMul = t.jugG * 0.6;
    }

    if (!o.quiet || Math.random() < 0.3) {
      const col = ELEMENT_BY_ID[o.el] ? ELEMENT_BY_ID[o.el].color : '#ffffff';
      fx.burst(o.px, o.py, col, o.quiet ? 4 : 12, 260);
      fx.burst(o.px, o.py, '#ffffff', o.quiet ? 2 : 5, 200, { life: 0.2 });
      if (!o.quiet) fx.stars(o.px, o.py, col, K > 600 ? 5 : 3, K > 600 ? 380 : 260);
      if (!o.quiet) { fx.sparks(o.px, o.py, o.dirX || 1, (o.dirY || 0) - (o.lift || 0) * 0.6, col, K > 600 ? 8 : 5, K > 600 ? 900 : 700); fx.impact(o.px, o.py, K > 600); }
      Sfx.impact(o.el, K > 600);
    }
    if (numOn() && dmg >= 0.5) {
      fx.text(o.px + rand(-12, 12), o.py - 40, Math.max(1, Math.round(dmg)), t.isPlayer ? '#ff8a8a' : tag ? '#ffe066' : mul > 1 ? '#ffd166' : '#ffffff', dmg >= 20 ? 32 : 24);
      if (mul > 1 && !o.quiet) fx.text(o.px + 34, o.py - 70, 'WEAK!', '#ffe066', 18, { dur: 0.8 });
      if (mul < 1 && !o.quiet) fx.text(o.px + 34, o.py - 70, 'RESIST', '#a7adbd', 16, { dur: 0.8 });
      if (tag && !(t.tagCd > 0)) { fx.text(o.px, o.py - 96, tag, '#ffe066', 26, { dur: 1 }); t.tagCd = 0.6; }   // one label per foe at a time
    }
    if (!o.quiet) {
      hitstop = Math.max(hitstop, K > 700 ? 0.1 : 0.05);   // light ~3 frames, heavy ~6
      stopVictim = t;
      shake = Math.max(shake, K > 700 ? 10 : 4);
      cineHit(att, t, o, K);
    }
    if (t.isPlayer) { if (isMe(t)) { hurtFlash = Math.min(1, hurtFlash + 0.5); Sfx.hurt(); } if (run) run.dmgTaken += dmg; }
    if (att && isMe(att) && enemyTarget && !o.quiet) addCombo();
    if (att && att.isPlayer && run) run.hits++;
    // Unleash gimmicks: the caster's timed rule reacts to every hit it lands (gimmick hits don't re-trigger it)
    if (att && att !== t && att.gim && att.gim.hit && dmg > 0 && !o.gimSrc && !o.rupture) att.gim.hit(t, o, dmg);

    if (dead || (t.hp <= 0 && t.alive)) kill(t, att, kx, ky, o.idx);
  }

  // camera language per kind of hit: basic links get a small punch that grows through the chain,
  // the finisher punches hard with speed lines, spells punch, an Unleash lands on an impact frame
  function cineHit(att, t, o, K) {
    if (!att) return;
    const slot = o.slot || (o.mv && o.mv.slot);
    // hit-stop is part of the simulation (both online screens must freeze the same frames);
    // the camera language below is this screen's own
    const a0 = att.action, mv0 = a0 && a0.move;
    const st0 = a0 && mv0 && mv0.slot === 'main' ? a0.comboStep || 0 : 0, fin0 = slot === 'main' && mv0 && mv0.combo && st0 === mv0.combo.n - 1;
    // one impact frame per Unleash (its first connecting hit), not a strobe on every multi-hit
    const ultStop = att.isPlayer && slot === 'ult' && !o.rupture && att.cineUltN !== (att.ultCast || 0);
    if (att.isPlayer && (online ? t !== att : !t.isPlayer)) {
      if (ultStop) { att.cineUltN = att.ultCast || 0; hitstop = Math.max(hitstop, 0.1); }
      else if (fin0) hitstop = Math.max(hitstop, 0.16);   // finisher ~10 frames
    }
    if (isMe(t)) { if (K > 650) cinePunch(o.px, o.py, 0.04, (time * 7919 % 2 < 1 ? -1 : 1) * 0.014); return; }
    if (!isMe(att)) return;
    const col = AURA[att.el] || '#ffffff';
    if (slot === 'ult') {
      if (ultStop) cineImpact(o.px, o.py, 0.09, col);
      cinePunch(o.px, o.py, 0.1, att.facing * 0.02); cineLines(o.px, o.py, 0.3, col);
    } else if (slot === 'main') {
      if (fin0) {
        cinePunch(o.px, o.py, 0.085, att.facing * 0.028); cineLines(o.px, o.py, 0.24, col);
        fx.ring(o.px, o.py, '#ffffff', 70, 0.2, 4);
      } else cinePunch(o.px, o.py, 0.02 + st0 * 0.012, (st0 === 1 ? -1 : 1) * att.facing * 0.008);
    } else if (slot === 'p1' || slot === 'p2') {
      cinePunch(o.px, o.py, K > 600 ? 0.06 : 0.035, att.facing * 0.012);
      if (K > 600) cineLines(o.px, o.py, 0.18, col);
    } else if (K > 650) cinePunch(o.px, o.py, 0.04, att.facing * 0.01);
  }

  function addCombo() {
    combo.n = combo.t > 0 ? combo.n + 1 : 1;
    combo.t = 2.4;
    combo.best = Math.max(combo.best, combo.n);
    hooks.onCombo && hooks.onCombo(combo.n);
  }

  // Shop items: their effects for this run
  function applyItems(ids) {
    const has = id => ids.includes(id);
    if (has('tonic')) pStats.hp = Math.round(pStats.hp * 1.3);
    if (has('charm')) pStats.dmgMul *= 1.2;
    if (has('clover')) pStats.essenceMul *= 1.5;
    if (has('boots')) { pStats.speedMul *= 1.15; pStats.jumpMul *= 1.08; }
    if (has('crystal')) pStats.cdMul *= 0.8;
    run.feather = has('feather');
  }
  // Guardian Feather: the first knock-out or fall of the run is undone
  function useFeather(f) {
    run.feather = false;
    const sp = spawnPoint();
    f.gone = false;
    teleport(f, sp.x, sp.y - 300);
    f.mode = 'active'; f.m = 1; f.stunT = 0; f.action = null; f.dash = null; f.slam = false;
    f.hp = f.maxHp * 0.5; f.invuln = 2.5;
    for (const k in f.status) f.status[k] = 0;
    const c = f.center();
    fx.ring(c.x, c.y, '#e8dcff', 120, 0.5, 10); fx.burst(c.x, c.y, '#ffffff', 30, 380);
    fx.text(c.x, c.y - 120, 'GUARDIAN FEATHER!', '#e8dcff', 30, { dur: 1.4 });
    Sfx.unlock(); hooks.onItemUsed && hooks.onItemUsed('feather');
  }

  function kill(t, att, kx, ky, idx, ringout) {
    if (t.decor) return;
    if (t.mode === 'dead' && !ringout) return;
    if (online && t.human) { onlineDown(t, kx, ky, idx, !!ringout); return; }
    if (t.gim && t.gim.lethal && state === 'play' && !ringout && t.gim.lethal()) return;   // an Unleash gimmick cheats death
    if (t.isPlayer && t.secondLife > 0 && state === 'play' && !ringout) { secondLife(t); return; }
    if (t.isPlayer && run && run.feather && state === 'play') { useFeather(t); return; }
    t.die(kx, ky, idx);
    if (t.isPlayer) { lose(); return; }
    if (t.champion && mode === 'stage' && stageDef && stageDef.goal === 'hunt' && state === 'play') run.pendingWin = 'Champion slain';
    const c = t.center();
    if (t.dummy) {
      fx.burst(c.x, c.y, '#ece6da', 20, 300); fx.ring(c.x, c.y, '#ece6da', 100, 0.45, 8); Sfx.kill();
      if (ringout) t.gone = true;
      dummyTimer = 1.5;
      return;
    }
    if (t.brokenT > 0 && att && att.isPlayer) {
      // finishing a Broken foe purifies it: the soul goes free and rewards the tamer
      fx.text(c.x, c.y - 130, 'PURIFIED', '#bff7ff', 26, { dur: 1.1 });
      fx.soul(c.x - 20, c.y - 30, '#ffffff', 14); fx.soul(c.x + 20, c.y - 20, '#ffffff', 10);
      gainEnergy(att, 13); gainBond(att, 10); flowGain(25);
      if (RM().purifyHeal) heal(att, att.maxHp * RM().purifyHeal);
      if (run) { run.purified = (run.purified || 0) + 1; grantEssence(1, clamp(c.x, 60, W - 60), clamp(c.y - 120, 60, H - 60)); }
      hooks.onPurify && hooks.onPurify();
      grantEcho(att, t);
    }
    if (t.affix === 'volatile') volatileBurst(t);
    hostDeath(t, att);
    if (att && att.isPlayer) flowGain(ringout ? 25 : 10);
    fx.burst(c.x, c.y, t.accent, 18, 360);
    fx.stars(c.x, c.y, t.accent, 10, 420);
    fx.ring(c.x, c.y, t.accent, 110, 0.5, 10);
    // the Hollow's mask cracks and the bound spirit floats free
    fx.chunks(c.x, c.y - 30 * t.s, '#efe6d6', 5, 320, 6);
    fx.soul(c.x, c.y - 20 * t.s, t.accent, t.kind === 'boss' ? 20 : 11);
    if (run) {
      run.kills++;
      Save.data.stats.kills++;
      const reward = t.ai && t.ai.rival ? 0 : (t.kind === 'boss' ? 25 : t.champion ? 16 : t.elite ? 12 : t.affix ? 6 : t.kind === 'brute' ? 4 : t.kind === 'warden' || t.kind === 'stalker' || t.kind === 'shaman' || t.kind === 'flyer' ? 3 : t.kind === 'mite' ? 1 : 2) + (t.status.gilded > 0 ? 5 : 0);   // golden foes pay out; Arena pays on the result screen
      const at = ringout && player ? player.center() : c;
      grantEssence(reward + (ringout ? 1 : 0), clamp(at.x, 60, W - 60), clamp(at.y - 80, 60, H - 60));
    }
    Sfx.kill();
    hitstop = Math.max(hitstop, 0.08);
    shake = Math.max(shake, t.kind === 'boss' ? 24 : 10);
    if (att && att.isPlayer) {
      const last = !enemies.some(e => e !== t && e.alive && !e.decor) && !spawns.length;
      cinePunch(c.x, c.y, last || t.kind === 'boss' ? 0.16 : 0.06, att.facing * (last ? 0.035 : 0.015));
      cineLines(c.x, c.y, last ? 0.5 : 0.2, t.accent);
      if (last || t.kind === 'boss') { cineImpact(c.x, c.y, 0.08); cineBars(t.kind === 'boss' ? 2 : 1.1); hitstop = Math.max(hitstop, 0.13); slowmo = Math.max(slowmo, 0.5); }
    }
    if (t.kind === 'boss') {
      if (!t.happytimeSent) { t.happytimeSent = true; Platform.happytime(); }
      Sfx.boom(2); fx.ring(c.x, c.y, t.accent, 300, 0.9, 16); slowmo = 1.6; if (!(t.ai && t.ai.rival)) Save.data.stats.bosses++;
      // the boss's reinforcements collapse with it
      if (mode === 'stage' || mode === 'rift') {
        spawns.length = 0;
        for (const e of aliveEnemies()) { const ec = e.center(); e.die(0, -300, P.PELVIS); fx.burst(ec.x, ec.y, e.accent, 18, 300); fx.ring(ec.x, ec.y, e.accent, 90, 0.45, 8); }
      }
    }
    if (att && att.gim && att.gim.kill && att !== t) att.gim.kill(t, ringout);
    hooks.onKill && hooks.onKill(t, ringout);
    if (state === 'play' && aliveEnemies().length === 0 && spawns.length === 0) waveCleared();
  }

  function grantEssence(n, x, y) {
    n = Math.round(n);
    if (!run || mode === 'test') return;
    // Carry fractional bonus between rewards so small drops benefit from Scavenger too.
    const scaled = n * pStats.essenceMul * RM().gemMul * flowGemMul() + (run.essenceRemainder || 0);
    n = Math.floor(scaled);
    run.essenceRemainder = scaled - n;
    run.essence += n;
    fx.text(x, y, '+' + n, '#ffd76a', 22, { dur: 1.2, vy: -50 });
  }

  // Spirit's Second Life: the soul pulls the hero back onto the island
  function secondLife(f) {
    f.secondLife = 0;
    const sp = spawnPoint();
    teleport(f, sp.x, sp.y - 120);
    f.mode = 'active'; f.m = 1; f.stunT = 0; f.action = null; f.dash = null; f.invuln = Math.max(f.invuln, 1.2);
    f.hp = Math.max(f.hp, f.maxHp * 0.35);
    const c = f.center();
    fx.ring(c.x, c.y, '#b8f5ff', 160, 0.5, 10); fx.burst(c.x, c.y, '#b8f5ff', 30, 360);
    hooks.onToast && hooks.onToast('SECOND LIFE!');
    shake = 12; Sfx.blink(); Sfx.heal();
  }

  function ringOut(f) {
    if (online && f.human) { if (!f.gone) onlineDown(f, 0, 0, P.PELVIS, true); f.gone = true; return; }
    if (f.isPlayer && (mode === 'tutorial' || mode === 'test')) {
      const sp = spawnPoint();
      teleport(f, sp.x, sp.y - 300);
      f.mode = 'active'; f.m = 1; f.stunT = 0; f.action = null;
      if (mode === 'tutorial') hooks.onToast && hooks.onToast('Careful! In battle, falling ends the run');
      return;
    }
    if (f.isPlayer && f.secondLife > 0 && f.alive && state === 'play') { secondLife(f); return; }
    if (f.isPlayer && run && run.feather && state === 'play') { useFeather(f); return; }
    if (f.isPlayer) {
      f.gone = true;
      if (f.mode === 'dead' || state !== 'play') return;
      // the void is final
      run.falls++;
      Sfx.ringout();
      shake = 14;
      f.hp = 0; f.mode = 'dead';
      hooks.onToast && hooks.onToast('Lost to the void', true);
      lose();
      return;
    }
    if (f.mode !== 'dead') {
      fx.text(clamp(f.root.x, 140, W - 140), H - 130, 'RING OUT!', '#ffd76a', 36, { dur: 1.2 });
      if (run) run.ringouts++;
      Save.data.stats.ringouts++;
      Sfx.ringout();
      kill(f, null, 0, 0, P.PELVIS, true);
    }
    f.gone = true;
  }

  /* ------------------------------------------------------- projectiles */
  function updateProjectiles(dt) {
    for (const p of projectiles) {
      if (p.dead) continue;
      const mv = p.mv;
      p.life -= dt;
      p.age += dt;
      p.px = p.x; p.py = p.y;
      p.rot += dt * 8;
      if (mv.grow) p.r = mv.radius + p.age * mv.grow;
      if (mv.boomerang && p.age > mv.boomerang && p.owner.alive) {
        // fly back to the thrower and vanish on arrival
        const oc = p.owner.center(), d = dist(p.x, p.y, oc.x, oc.y), sp = mv.speed * 1.1;
        if (d < 40) { p.dead = true; continue; }
        p.vx = lerp(p.vx, (oc.x - p.x) / d * sp, 0.18); p.vy = lerp(p.vy, (oc.y - p.y) / d * sp, 0.18);
        if (!p.returning) { p.returning = true; p.tickT.clear(); }
      }
      if (mv.homing) {
        let best = null, bd = 700;
        if (p.target && p.target.alive) best = p.target.chest();
        else for (const t of opponents(p.owner)) { if (!t.alive || blocked(t)) continue; const c = t.chest(); const d = dist(p.x, p.y, c.x, c.y); if (d < bd) { bd = d; best = c; } }
        if (best) {
          const sp = Math.hypot(p.vx, p.vy);
          const want = Math.atan2(best.y - p.y, best.x - p.x), cur = Math.atan2(p.vy, p.vx);
          const na = cur + clamp(angDiff(cur, want), -mv.homing * dt, mv.homing * dt);
          p.vx = Math.cos(na) * sp; p.vy = Math.sin(na) * sp;
        }
      }
      for (const z of zones) if (z.style === 'rift' && z.team !== p.team) {
        const d = dist(z.x, z.y, p.x, p.y);
        if (d < z.r && d > 1) { p.vx += (z.x - p.x) / d * 1800 * dt; p.vy += (z.y - p.y) / d * 1800 * dt; if (d < 30) { p.dead = true; fx.burst(p.x, p.y, '#c08bff', 10, 140); } }
      }
      if (p.dead) continue;
      p.vy += (mv.grav || 0) * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.trail.push(p.x, p.y); if (p.trail.length > 20) p.trail.splice(0, 2);
      emitTrail(p);
      // Check the complete movement segment before a fighter collision can consume the projectile.
      // Bubble Beam can collect a nearby orb even on the same frame its bubble hits an enemy.
      if (p.team === 'player') {
        for (const pk of pickups) {
          if (!pk.dead && segPointDist(p.px, p.py, p.x, p.y, pk.x, pk.y).d < p.r + 24) collectPickup(pk);
        }
      }
      // prism walls send enemy shots back the way they came
      for (const w of walls) {
        if (w.team === p.team) continue;
        if ((p.px - w.x) * (p.x - w.x) <= 0 && p.y > w.top - 6 && p.y < w.bottom) {
          p.vx = -p.vx; p.x = w.x + Math.sign(p.vx) * 16; p.team = w.team; p.owner = w.owner; p.hitSet.clear(); p.tickT.clear();
          fx.burst(w.x, p.y, '#e6fffb', 10, 260, { kind: 'shard' }); Sfx.shield();
        }
      }

      for (const t of opponents(p.owner)) {
        if (blocked(t) || t.gone || (!t.alive && t.deadT > 2)) continue;
        if (mv.pierce) {
          if (mv.tick ? time - (p.tickT.get(t) || -9) < mv.tick : p.hitSet.has(t)) continue;
        }
        const hit = t.hitCapsule(p.px, p.py, p.x, p.y, p.r);
        if (!hit) continue;
        if (!t.alive) { t.impulse(hit.idx, p.vx * 0.4, p.vy * 0.4 - 100, 0.5); if (!mv.pierce) { p.dead = true; break; } continue; }
        if (t.invuln > 0) continue;
        if (t.kind === 'warden' && t.alive && t.guardT > 0 && t.brokenT <= 0 && p.owner && p.owner.team !== t.team && Math.sign(p.x - t.root.x) === t.guardDir) {
          // the Mirror Bulwark's shield throws the shot straight back
          p.vx = -p.vx; p.vy = -p.vy * 0.3; p.team = t.team; p.owner = t; p.hitSet.clear(); p.tickT.clear(); p.x += Math.sign(p.vx) * 20;
          if (!(t.tagCd > 0)) { fx.text(hit.px, hit.py - 70, 'REFLECTED', '#e6fbff', 20, { dur: 0.7 }); t.tagCd = 0.4; }
          fx.burst(hit.px, hit.py, '#e6fbff', 12, 280, { kind: 'shard' }); Sfx.shield();
          break;
        }
        p.hitSet.add(t); p.tickT.set(t, time);
        const sp = Math.hypot(p.vx, p.vy) || 1;
        if (mv.style === 'cyclone') {
          if (t.mode === 'active') { t.root.vx = lerp(t.root.vx, p.vx * 1.1, 0.6); t.root.vy = Math.min(t.root.vy, -380); t.root.grounded = false; t.root.plat = null; }
          applyHit(p.owner, t, { mv, el: p.el, dmg: mv.dmg, knock: 120, lift: 0.2, dirX: Math.sign(p.vx), dirY: 0, idx: hit.idx, px: hit.px, py: hit.py, quiet: true });
          continue;
        }
        applyHit(p.owner, t, { mv, el: p.el, dmg: mv.dmg, knock: mv.knock, lift: mv.lift, dirX: p.vx / sp, dirY: p.vy / sp, idx: hit.idx, head: hit.head, px: hit.px, py: hit.py, crit: p.suit === 1 || p.suit === 2 });
        if (mv.chain) chainFrom(p, t, mv);
        if (mv.hook && t.alive) {
          // reel the caught foe in to the thrower
          const dir = Math.sign(p.owner.root.x - t.root.x) || 1;
          if (t.mode === 'active') { t.root.vx = dir * mv.hook * clamp(Math.abs(p.owner.root.x - t.root.x) / 500 + 0.4, 0.5, 1.2); t.root.vy = -340; t.root.grounded = false; t.root.plat = null; t.knockT = 0.4; }
          else t.impulse(P.PELVIS, dir * mv.hook * 0.6, -260, 1);
          t.status.shock = Math.max(t.status.shock, 0.3);
          fx.arc(hit.px, hit.py, p.owner.hand().x, p.owner.hand().y, '#b9a6ff', 0.2);
        }
        if (!mv.pierce) { p.dead = true; detonate(p, hit.px, hit.py); break; }
      }
      if (p.dead) continue;

      if (!mv.ghost) {
        for (const isl of islands) {
          if (p.x < isl.left || p.x > isl.right) continue;
          if ((p.py <= isl.prevTop && p.y >= isl.top) || (p.y > isl.top + 4 && isl.solidAt(p.x, p.y))) {
            if (mv.bounce && p.bounces < mv.bounce) {
              // ricochet: off the top surface bounce up, otherwise off the side
              p.bounces++;
              if (p.py <= isl.prevTop + 2) { p.y = isl.top - 1; p.vy = -Math.abs(p.vy) * 0.85; }
              else { p.x = p.px; p.vx = -p.vx * 0.9; }
              p.hitSet.clear();
              fx.burst(p.x, p.y, '#9ff0e8', 8, 220, { kind: 'shard' }); Sfx.thud();
              break;
            }
            p.dead = true;
            detonate(p, p.x, Math.min(p.y, isl.top + 2));
            if (!mv.explode && !mv.zone) { fx.burst(p.x, isl.top, '#8d8d8d', 6, 140, { add: false, kind: 'chunk', g: 1200, size: 4, life: 0.5 }); Sfx.thud(); }
            break;
          }
        }
      }
      if (!p.dead && (p.life <= 0 || p.x < -300 || p.x > W + 300 || p.y > H + 300 || p.y < -1200)) {
        p.dead = true;
        if (p.life <= 0) detonate(p, p.x, p.y);
      }
    }
    projectiles = projectiles.filter(p => !p.dead);
  }

  function detonate(p, x, y) {
    const mv = p.mv;
    if (mv.split) {
      const S = mv.split, base = Math.atan2(p.vy, p.vx) + Math.PI;
      for (let i = 0; i < S.n; i++) {
        const a = -Math.PI / 2 + (i - (S.n - 1) / 2) * 1.1;
        const sm = Object.assign({ id: mv.id + '_blob', kind: 'projectile', type: 'ranged' }, S);
        projectiles.push({ owner: p.owner, team: p.team, mv: sm, el: p.el, x, y: y - 6, px: x, py: y - 6, vx: Math.cos(a) * S.speed, vy: Math.sin(a) * S.speed, r: S.radius, life: S.life, hitSet: new Set(p.hitSet), tickT: new Map(), rot: 0, trail: [], age: 0, bounces: 0 });
      }
      fx.burst(x, y, '#8dfc9a', 12, 260, { kind: 'drop', add: false });
    }
    const blast = mv.explode || mv.endBlast;
    if (blast) {
      nova(p.owner, x, y, { radius: blast.r, dmg: blast.dmg, knock: blast.knock, lift: blast.lift != null ? blast.lift : 0.5 }, p.el);
      if (p.el === 'earth') fx.chunks(x, y, '#9b7653', 16, 480, 10);
    }
    if (mv.zone) addZone(p.owner, p.el, mv.zone, x, y);
    if (mv.style === 'shard' || mv.style === 'lance') fx.burst(x, y, '#c9f2ff', 10, 200);
    if (mv.style === 'bolt') fx.burst(x, y, '#fff27a', 10, 300, { kind: 'spark' });
  }

  function chainFrom(p, first, mv) {
    let from = first;
    const hit = new Set([first]);
    for (let n = 0; n < mv.chain.n; n++) {
      const fc = from.center();
      let best = null, bd = mv.chain.r;
      for (const t of opponents(p.owner)) {
        if (hit.has(t) || !t.alive || blocked(t)) continue;
        const c = t.center(), d = dist(fc.x, fc.y, c.x, c.y);
        if (d < bd) { bd = d; best = t; }
      }
      if (!best) break;
      hit.add(best);
      const c = best.center();
      fx.arc(fc.x, fc.y, c.x, c.y, '#a77bff', 0.3);
      applyHit(p.owner, best, { mv, el: p.el, dmg: mv.dmg * mv.chain.mul, knock: mv.knock, lift: mv.lift, dirX: Math.sign(c.x - fc.x) || 1, dirY: 0, idx: P.NECK, px: c.x, py: c.y });
      from = best;
    }
  }

  function emitTrail(p) {
    const r = Math.random();
    switch (p.mv.style) {
      case 'glitch': if (r < 0.9) fx.add({ kind: 'pixel', x: (p.gx ?? p.x) + rand(-10, 10), y: (p.gy ?? p.y) + rand(-10, 10), color: pick(['#ff4fe1', '#19d3ff', '#ffffff']), size: rand(3, 7), life: rand(0.15, 0.3), add: false }); break;
      case 'dragonfire': for (let i = 0; i < 2; i++) fx.add({ kind: 'ember', x: p.x + rand(-8, 8), y: p.y + rand(-8, 8), vx: p.vx * 0.15 + rand(-40, 40), vy: rand(-90, -20), color: pick(['#ffcf5a', '#ff8a3d', '#ff5a1f']), size: rand(7, 12), life: rand(0.25, 0.4), drag: 2 }); break;
      case 'fireball': if (r < 0.8) fx.add({ x: p.x, y: p.y, vx: rand(-30, 30), vy: rand(-60, 0), color: pick(['#ffb347', '#ff6a2a', '#ffd76a']), size: rand(6, 11), life: rand(0.25, 0.45) }); break;
      case 'shard': case 'lance': if (r < 0.4) fx.add({ x: p.x, y: p.y, vx: rand(-20, 20), vy: rand(-20, 20), color: '#c9f2ff', size: rand(3, 5), life: 0.4 }); break;
      case 'voidorb': if (r < 0.7) fx.add({ x: p.x, y: p.y, vx: rand(-40, 40), vy: rand(-40, 40), color: pick(['#c08bff', '#6a35d0']), size: rand(5, 10), life: 0.45 }); break;
      case 'bolt': if (r < 0.6) fx.add({ kind: 'spark', x: p.x, y: p.y, vx: rand(-300, 300), vy: rand(-300, 300), color: '#fff27a', size: 4, life: 0.15 }); break;
      case 'cyclone': if (r < 0.9) { const a = rand(0, TAU); fx.add({ x: p.x + Math.cos(a) * 40, y: p.y + rand(-60, 50), vx: -Math.sin(a) * 200, vy: -rand(80, 200), color: '#e6fff7', size: rand(3, 6), life: 0.35 }); } break;
      case 'spit': if (r < 0.5) fx.add({ kind: 'drop', x: p.x, y: p.y, vx: rand(-30, 30), vy: rand(-20, 20), g: 900, color: pick(['#a6e35b', '#6fbf2e']), size: rand(2, 4), life: 0.45, add: false }); break;
      case 'star': if (r < 0.6) fx.add({ kind: 'star', x: p.x, y: p.y, vx: rand(-30, 30), vy: rand(-30, 30), color: pick(['#ff8ad8', '#ffd6f2']), size: rand(4, 7), vr: rand(-6, 6), life: 0.4, add: true }); break;
      case 'saw': if (r < 0.4) fx.add({ kind: 'spark', x: p.x, y: p.y + 14, vx: rand(-260, 260), vy: -rand(60, 260), color: '#ffe3a6', size: 3, life: 0.2 }); break;
      case 'seed': if (r < 0.2) fx.add({ kind: 'leaf', x: p.x, y: p.y, vx: rand(-40, 40), vy: rand(-40, 10), g: 200, vr: rand(-8, 8), color: '#9ae66e', size: 4, life: 0.7, add: false }); break;
      case 'boulder': case 'rock': if (r < 0.25) fx.add({ kind: 'smoke', x: p.x, y: p.y, vy: -10, color: '#b08a66', size: 7, life: 0.4, add: false }); break;
      default: break;
    }
  }

  /* ----------------------------------------------- waves, zones, strikes */
  function updateWaves(dt) {
    for (const w of waves) {
      w.life -= dt;
      w.x += w.dir * w.mv.speed * dt;
      for (const t of opponents(w.owner)) {
        if (w.hitSet.has(t) || blocked(t) || !t.alive) continue;
        const c = t.center();
        if (Math.abs(c.x - w.x) < 40 && t.root.y > w.y - w.h - 40 && t.root.y < w.y + 30) {
          w.hitSet.add(t);
          applyHit(w.owner, t, { mv: w.mv, el: w.el, dmg: w.mv.dmg, knock: w.mv.knock, lift: w.mv.lift, dirX: w.dir, dirY: 0, idx: P.PELVIS, px: c.x, py: c.y });
        }
      }
      if (w.el === 'water') {
        waveSim(w, dt);
        const ph = 1 - w.life / w.max;
        // spray only once the lip is pitching over: droplets thrown forward that arc and fall
        if (ph > 0.5 && w.lip && Math.random() < 0.45) fx.add({ kind: 'drop', x: w.x + w.dir * (40 + w.lip.x * 0.6), y: w.y - w.h * rand(0.35, 0.7) * (1.2 - ph), vx: w.dir * rand(140, 300), vy: -rand(120, 300), g: 1500, color: pick(['#9fd8ff', '#c9ecff', '#5aaee6']), size: rand(1.5, 3), life: 0.5, add: false });
      }
      if (w.el !== 'water' && Math.random() < 0.6) fx.add({ kind: 'chunk', x: w.x, y: w.y, vx: rand(-60, 60), vy: -rand(200, 450), g: 1600, color: pick(['#9b7653', '#c4a07a']), size: rand(3, 7), life: 0.6, vr: rand(-10, 10), add: false });
    }
    waves = waves.filter(w => w.life > 0);
  }

  function zoneForce(x, y, f) {
    let ox = 0, oy = 0;
    for (const z of zones) {
      if (!(z.style === 'rift' || (z.style === 'aura' && z.pull)) || (f && f.team === z.team)) continue;
      const dx = z.x - x, dy = z.y - y, d = Math.hypot(dx, dy);
      if (d < z.r * 1.25 && d > 6) {
        const k = z.pull * (1 - d / (z.r * 1.25));
        ox += (dx / d) * k; oy += (dy / d) * k - 900 * (1 - d / (z.r * 1.25));
      }
    }
    return { x: ox, y: oy };
  }

  function updateZones(dt) {
    for (const z of zones) {
      z.t += dt;
      if (z.isl) { z.x = z.isl.x + z.ox; z.y = z.isl.top; }
      z.tickT -= dt;
      const tick = z.tickT <= 0;
      if (tick) z.tickT = 0.25;
      for (const t of opponents(z.owner)) {
        if (!t.alive || blocked(t)) continue;
        const c = t.center();
        const inside = z.style === 'thorns' || z.style === 'quicksand' ? Math.abs(t.root.x - z.x) < z.r && Math.abs(t.root.y - z.y) < 40 : dist(c.x, c.y, z.x, z.y) < z.r;
        if (!inside) continue;
        if (z.style === 'quicksand' && t.mode === 'active' && t.root.grounded) { t.root.vx *= 0.6; t.root.vx += Math.sign(z.x - t.root.x) * 60 * dt * 10; }
        if (z.style === 'antigrav') {
          if (t.mode === 'active') { t.root.vy = Math.min(lerp(t.root.vy, -260, 0.25), t.root.vy); t.root.vx *= 0.9; t.root.grounded = false; t.root.plat = null; t.knockT = Math.max(t.knockT, 0.2); }
          else t.impulse(P.PELVIS, 0, -60, 0.3);
        }
        if (tick) applyHit(z.owner, t, { mv: z.fx || null, el: z.el, dmg: z.dps * 0.25, knock: z.style === 'rift' || z.style === 'antigrav' ? 0 : 60, lift: 0, dirX: 0, dirY: 1, idx: P.PELVIS, px: c.x, py: c.y, quiet: true, zoneRoot: z.root });
      }
      if (z.style === 'antigrav' && Math.random() < 0.8) fx.add({ x: z.x + rand(-z.r, z.r) * 0.8, y: z.y + rand(0, z.r) * 0.8, vy: -rand(120, 260), color: pick(['#b9a6ff', '#e4dcff']), size: rand(3, 6), life: 0.6 });
      if (z.style === 'quicksand') {
        if (!z.opened) { z.opened = true; for (let i = 0; i < 26; i++) { const a = rand(-0.3, Math.PI + 0.3); fx.add({ kind: 'smoke', x: z.x + Math.cos(a) * z.r * 0.6, y: z.y - 4, vx: Math.cos(a) * rand(60, 160), vy: -rand(30, 90), color: pick(['#d9b56a', '#c2902f']), size: rand(10, 18), life: rand(0.4, 0.7), add: false }); } Sfx.rumble(); }
        if (Math.random() < 0.9) { const side = Math.random() < 0.5 ? -1 : 1, d = rand(0.6, 1) * z.r; fx.add({ x: z.x + side * d, y: z.y - rand(0, 4), vx: -side * rand(40, 90), vy: rand(-10, 4), color: pick(['#f2d28b', '#e8c070', '#c2902f']), size: rand(2, 4), life: rand(0.6, 1), drag: 0.5, add: false }); }
      }
      if (z.style === 'aura' && Math.random() < 0.7) { const ZE = ELEMENT_BY_ID[z.el] || NEUTRAL; const a = rand(0, TAU), r = rand(0, z.r) * 0.9; fx.add({ x: z.x + Math.cos(a) * r, y: z.y + Math.sin(a) * r * 0.6, vx: z.pull ? -Math.cos(a) * 160 : 0, vy: -rand(40, 140), color: pick([ZE.color, ZE.deep]), size: rand(3, 7), life: 0.6, add: true }); }
      if (z.style === 'toxic' && Math.random() < 0.5) fx.add({ x: z.x + rand(-z.r, z.r) * 0.7, y: z.y + rand(-z.r, z.r) * 0.4, vy: -rand(20, 60), color: pick(['#a6e35b', '#6fbf2e']), size: rand(4, 8), life: 0.6 });
      if (z.style === 'rift') {
        if (Math.random() < 0.9) {
          const a = rand(0, TAU), r = rand(z.r * 0.4, z.r);
          fx.add({ x: z.x + Math.cos(a) * r, y: z.y + Math.sin(a) * r, vx: -Math.cos(a) * r * 2 - Math.sin(a) * 200, vy: -Math.sin(a) * r * 2 + Math.cos(a) * 200, color: pick(['#c08bff', '#7a4ae0', '#ffffff']), size: rand(3, 7), life: 0.45, drag: 1 });
        }
        for (const pk of pickups) { const d = dist(z.x, z.y, pk.x, pk.y); if (d < z.r && z.team === 'player' && d < 40) collectPickup(pk); }
        if (z.t >= z.dur) { fx.ring(z.x, z.y, '#c08bff', 140, 0.4, 10); fx.burst(z.x, z.y, '#c08bff', 24, 320); }
      }
    }
    for (const z of zones) if (z.t >= z.dur && z.endBlast && !z.blasted) {
      z.blasted = true;
      const B = z.endBlast, ZE = ELEMENT_BY_ID[z.el] || NEUTRAL;
      for (const t of opponents(z.owner)) {
        if (!t.alive || blocked(t)) continue;
        const c = t.center();
        const inside = z.style === 'quicksand' ? Math.abs(t.root.x - z.x) < z.r && Math.abs(t.root.y - z.y) < 60 : dist(c.x, c.y, z.x, z.y) < z.r * 1.15;
        if (!inside) continue;
        applyHit(z.owner, t, { mv: null, el: z.el, dmg: B.dmg, knock: B.knock, lift: B.lift, dirX: B.out ? Math.sign(c.x - z.x) || 1 : 0, dirY: B.out ? Math.sign(c.y - z.y) * 0.4 : -1, idx: P.PELVIS, px: c.x, py: c.y });
      }
      if (z.style === 'quicksand') { geysers.push({ x: z.x, y: z.y, w: z.r * 0.4, t: 0 }); for (let i = 0; i < 40; i++) fx.add({ kind: 'drop', x: z.x + rand(-z.r * 0.6, z.r * 0.6), y: z.y, vx: rand(-120, 120), vy: -rand(500, 1100), g: 1500, color: pick(['#f2d28b', '#c2902f', '#e8c070']), size: rand(3, 7), life: rand(0.6, 1), add: false }); Sfx.rumble(); }
      else { fx.ring(z.x, z.y, ZE.color, z.r * 1.4, 0.5, 14); fx.burst(z.x, z.y, ZE.color, 40, 600); realmFlash = Math.max(realmFlash, 0.2); Sfx.boom(1.3); }
      shake = Math.max(shake, 14);
    }
    zones = zones.filter(z => z.t < z.dur);
  }

  /* fire pillars, prism walls, geode mines, resonance tags, orbiting stars, rewind history */
  // Tempo's Encore blast: damage scales with the share of notes hit
  function soundBlast(f, mv, pct) {
    const c = f.center();
    for (const t of opponents(f)) {
      if (!t.alive || blocked(t)) continue;
      const tc = t.center();
      // the 15 s minigame pays off against bosses: triple damage to them
      const bossMul = t.kind === 'boss' ? 3 : 1;
      applyHit(f, t, { mv: { shock: 0.6 * pct }, el: 'tempo', dmg: mv.dmg * pct * bossMul, knock: mv.knock * (0.35 + 0.65 * pct), lift: mv.lift, dirX: Math.sign(tc.x - c.x) || 1, dirY: -0.2, idx: P.PELVIS, px: tc.x, py: tc.y });
    }
    for (let i = 0; i < 5; i++) blasts.push({ x: c.x, y: c.y, t: -i * 0.09, done: false });
    for (let i = 0; i < 26; i++) { const a = rand(0, TAU); fx.add({ kind: 'star', x: c.x, y: c.y, vx: Math.cos(a) * rand(300, 700), vy: Math.sin(a) * rand(300, 700), vr: rand(-6, 6), color: pick(['#b9a8ff', '#ff3d9a', '#ffffff']), size: rand(5, 9), life: 0.7, drag: 2, add: true }); }
    shake = Math.max(shake, 10 + pct * 10); realmFlash = Math.max(realmFlash, 0.15 + pct * 0.2);
    Sfx.chord(0.6 + pct * 0.6); Sfx.boom(0.6 + pct * 0.8);
  }
  function endRhythm(pct, owner) {
    rhythmFreeze = false;
    const f = owner || player;
    if (!f || !f.alive) return;
    const mv = (ELEMENT_BY_ID.tempo || ELEMENT_BY_ID.echo).moves[2];
    f.cds[mv.id] = mv.cd * (f.isPlayer ? pStats.cdMul : f.ai ? f.ai.stats.cdMul : 1);
    soundBlast(f, mv, clamp(pct, 0, 1));
  }

  function payJackpot(sl) {
    const f = sl.owner, c = f.center(), r = sl.reels;
    const counts = {}; for (const x of r) counts[x] = (counts[x] || 0) + 1;
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    const sym = top[0], n = top[1];
    const hitAll = (dmg, shock, knock) => { for (const t of opponents(f)) { if (!t.alive || blocked(t)) continue; const tc = t.center(); fx.arc(tc.x, tc.y - 260, tc.x, tc.y, '#ffd34d', 0.3); applyHit(f, t, { mv: shock ? { shock } : null, el: 'joker', dmg, knock, lift: 0.5, dirX: Math.sign(tc.x - c.x) || 1, dirY: 0, idx: P.HEAD, px: tc.x, py: tc.y }); } };
    if (n === 3) {
      fx.text(c.x, c.y - 200, 'JACKPOT!', '#ffd34d', 34, { dur: 1.4 });
      if (sym === 'cherry') heal(f, f.maxHp * 0.5);
      else if (sym === 'bell') hitAll(30, 2, 300);
      else if (sym === 'seven') hitAll(60, 0, 900);
      else if (f.isPlayer && run) grantEssence(25, c.x, c.y - 80);
      for (let i = 0; i < 40; i++) fx.add({ kind: 'star', x: c.x, y: c.y - 120, vx: rand(-500, 500), vy: -rand(200, 700), g: 900, vr: rand(-8, 8), color: pick(['#ffd34d', '#ff5c8a', '#ffffff']), size: rand(5, 9), life: 1, add: true });
      realmFlash = Math.max(realmFlash, 0.3); shake = Math.max(shake, 14); Sfx.unlock();
    } else if (n === 2) {
      fx.text(c.x, c.y - 200, 'TWO OF A KIND', '#ff5c8a', 24, { dur: 1.1 });
      if (sym === 'cherry') heal(f, f.maxHp * 0.2);
      else if (sym === 'bell') hitAll(15, 1, 200);
      else if (sym === 'seven') hitAll(30, 0, 520);
      else if (f.isPlayer && run) grantEssence(8, c.x, c.y - 80);
      Sfx.pickup();
    } else {
      fx.text(c.x, c.y - 200, 'NO LUCK', '#a4abbf', 20, { dur: 1 });
      nova(f, c.x, c.y, { radius: 160, dmg: 12, knock: 420, lift: 0.4 }, 'joker');
    }
  }

  function updateNewPowers(dt) {
    for (const gz of geysers) gz.t += dt;
    geysers = geysers.filter(gz => gz.t < 0.8);
    for (const sl of slots) {
      sl.t += dt;
      const f = sl.owner;
      if (f.alive) { const c = f.center(); sl.x = c.x; sl.y = c.y - (sl.kind === 'slot' ? 150 : 110); }
      if (sl.kind === 'slot' && !sl.paid && sl.t > 1.5) { sl.paid = true; payJackpot(sl); }
      if (sl.kind === 'slot' && sl.t > 0.3 && sl.t < 1.5 && Math.random() < dt * 14) Sfx.click();
    }
    slots = slots.filter(sl => sl.t < (sl.kind === 'slot' ? 2.4 : 1.2));
    for (const pd of pads) {
      pd.t += dt; pd.squish = Math.max(0, pd.squish - dt * 4);
      pd.x = pd.isl.x + pd.ox; pd.y = pd.isl.top;
      const all = player ? enemies.concat([player]) : enemies;
      for (const t of all) {
        if (!t.alive || t.gone || t.decor || (pd.cool.get(t) || 0) > pd.t) continue;
        if (Math.abs(t.root.x - pd.x) > 44 || Math.abs(t.root.y - pd.y) > 12 || t.root.vy < -100) continue;
        pd.cool.set(t, pd.t + 0.5); pd.squish = 1; pd.hitT = pd.t;
        const foe = t.team !== pd.owner.team;
        if (foe && blocked(t)) continue;
        if (t.mode === 'active') { t.root.vy = -pd.mv.launch * (foe ? 1 : 0.85); t.root.grounded = false; t.root.plat = null; if (foe) t.knockT = Math.max(t.knockT || 0, 0.6); }
        else t.impulse(P.PELVIS, 0, -pd.mv.launch * 0.8, 1);
        if (foe) { const c = t.center(); applyHit(pd.owner, t, { mv: null, el: 'slime', dmg: pd.mv.dmg, knock: 0, lift: 0, dirX: 0, dirY: -1, idx: P.PELVIS, px: c.x, py: c.y, quiet: true }); }
        fx.burst(pd.x, pd.y - 8, '#8dfc9a', 10, 260, { kind: 'drop', add: false });
        Sfx.jump();
      }
    }
    pads = pads.filter(pd => pd.t < pd.dur);
    for (const g of grasps) {
      g.t += dt;
      const t = g.target;
      if (t.alive && t.mode === 'active' && g.t < g.dur) { t.root.vx *= 0.5; t.status.root = Math.max(t.status.root, 0.1); }
    }
    grasps = grasps.filter(g => g.t < g.dur + 0.3);
    for (const b of blasts) { b.t += dt; if (!b.done && b.t >= 0) { b.done = true; fx.ring(b.x, b.y, b.col || pick(['#b9a8ff', '#ff3d9a']), 260 + Math.random() * 380, 0.55, 10); } }
    blasts = blasts.filter(b => !b.done);
    for (const l of lavas) {
      l.t += dt; l.tick -= dt;
      const isl = l.isl;
      if (Math.random() < dt * 30) fx.add({ kind: 'ember', x: rand(isl.left + 10, isl.right - 10), y: isl.top - 4, vx: rand(-20, 20), vy: -rand(120, 320), color: pick(['#ff8a4c', '#ffb347', '#ff5a1f']), size: rand(4, 8), life: rand(0.3, 0.6), drag: 2 });
      if (l.tick > 0) continue;
      l.tick = 0.35;
      for (const t of opponents(l.owner)) {
        if (!t.alive || blocked(t) || t.root.x < isl.left - 10 || t.root.x > isl.right + 10 || Math.abs(t.root.y - isl.top) > 14) continue;
        const c = t.center();
        applyHit(l.owner, t, { mv: { burn: l.mv.burn }, el: l.el, dmg: l.mv.dps * 0.35, knock: l.mv.knock, lift: l.mv.lift, dirX: rand(-0.3, 0.3), dirY: -1, idx: P.PELVIS, px: c.x, py: c.y, quiet: true });
      }
    }
    lavas = lavas.filter(l => l.t < l.dur);
    for (const k of coils) {
      k.t += dt; k.zap -= dt;
      k.x = k.isl.x + k.ox; k.y = k.isl.top;
      if (k.zap > 0) continue;
      k.zap = k.mv.rate;
      const top = { x: k.x, y: k.y - 70 };
      const t = opponents(k.owner).filter(e => e.alive && !blocked(e) && dist(e.center().x, e.center().y, top.x, top.y) < k.mv.range).sort((a, b) => dist(a.center().x, a.center().y, top.x, top.y) - dist(b.center().x, b.center().y, top.x, top.y))[0];
      if (!t) continue;
      const c = t.center();
      fx.arc(top.x, top.y, c.x, c.y, '#7affea', 0.18); fx.arc(top.x, top.y, c.x, c.y, '#ffffff', 0.1);
      applyHit(k.owner, t, { mv: k.mv, el: k.el, dmg: k.mv.dmg, knock: k.mv.knock, lift: k.mv.lift, dirX: Math.sign(c.x - k.x) || 1, dirY: 0, idx: P.NECK, px: c.x, py: c.y });
      Sfx.zap();
    }
    coils = coils.filter(k => k.t < k.dur);
    for (const L of links) { L.t -= dt; L.foes = L.foes.filter(e => e.alive && !e.gone); }
    const live = links.filter(L => L.t > 0 && L.foes.length > 1);
    for (const L of links) if (!live.includes(L)) for (const e of L.foes) if (!live.some(M => M.foes.includes(e))) e.link = false;
    links = live;
    for (const pn of pianos) {
      pn.t += dt;
      if (pn.landed) {
        for (const d of pn.debris || []) {
          d.vy += 2600 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.rot += d.vr * dt;
          if (!d.bounced && pn.ground != null && d.vy > 0 && d.y >= pn.ground - 8 && Math.abs(d.x - pn.x) < 400) { d.bounced = true; d.y = pn.ground - 8; d.vy *= -0.35; d.vx *= 0.6; d.vr *= 0.5; }
        }
        continue;
      }
      pn.vy += 3400 * dt; pn.y += pn.vy * dt;
      let hit = null;
      for (const t of opponents(pn.owner)) { if (!t.alive || blocked(t)) continue; const h = t.pts[P.HEAD]; if (Math.abs(h.x - pn.x) < pn.mv.radius * 0.8 && pn.y > h.y - 10 && pn.y < h.y + 80) { hit = t; break; } }
      if (hit || (pn.ground != null && pn.y >= pn.ground)) {
        pn.landed = true; pn.t = 0;
        if (pn.ground != null && !hit) pn.y = pn.ground;
        for (const t of opponents(pn.owner)) {
          if (!t.alive || blocked(t)) continue;
          const c = t.center();
          if (Math.abs(c.x - pn.x) > pn.mv.radius + 30 * t.s || c.y < pn.y - 220 || c.y > pn.y + 60) continue;
          applyHit(pn.owner, t, { mv: pn.mv, el: pn.el, dmg: pn.mv.dmg, knock: pn.mv.knock, lift: pn.mv.lift, dirX: Math.sign(c.x - pn.x) || 1, dirY: 0.3, idx: P.HEAD, px: c.x, py: c.y });
        }
        // burst apart: every part flies off on its own, lighter parts further
        pn.debris = PIANO_PARTS.map(part => {
          const ox = part.cx * PIANO_SCALE, oy = part.cy * PIANO_SCALE;
          const dir = Math.sign(ox) || (Math.random() < 0.5 ? -1 : 1);
          return { part, x: pn.x + ox, y: pn.y + oy, vx: (dir * rand(140, 360) + ox * 2.2) * part.w, vy: -rand(380, 760) * part.w, rot: pn.rot, vr: rand(-9, 9) * part.w, bounced: false };
        });
        for (let k = 0; k < 14; k++) fx.add({ kind: 'chunk', x: pn.x - 100 + rand(-10, 10), y: pn.y - 55, vx: rand(-320, 120), vy: -rand(250, 600), g: 1500, vr: rand(-12, 12), color: k % 3 ? '#f6f2e8' : '#0b0a10', size: rand(3, 5), life: rand(0.6, 1), add: false });
        fx.chunks(pn.x, pn.y - 30, '#1c1a22', 12, 420, 7);
        for (let i = 0; i < 10; i++) fx.add({ kind: 'star', x: pn.x + rand(-60, 60), y: pn.y - rand(20, 80), vx: rand(-200, 200), vy: -rand(200, 500), g: 900, vr: rand(-8, 8), color: pick(['#b9a8ff', '#ff3d9a', '#ffffff']), size: rand(5, 8), life: 0.8, add: true });
        shake = Math.max(shake, 16); Sfx.chord(1); Sfx.boom(1.1);
      }
    }
    pianos = pianos.filter(pn => (pn.landed ? pn.t < 1.6 : pn.y < simView().y0 + simView().h + 300));
  }

  function updateSpecials(dt) {
    updateNewPowers(dt);
    updateGlitch(dt);
    for (const e of eruptions) {
      e.t -= dt;
      e.x = e.isl.x + e.ox; e.y = e.isl.top;
      if (e.t > 0 || e.done) continue;
      e.done = true;
      const mv = e.mv;
      for (let i = 0; i < 22; i++) fx.add({ kind: 'ember', x: e.x + rand(-mv.radius * 0.5, mv.radius * 0.5), y: e.y - rand(0, 30), vx: rand(-40, 40), vy: -rand(400, 900), color: pick(['#ff6a2a', '#ff8a3d', '#ffb347']), size: rand(9, 15), life: rand(0.35, 0.6), drag: 2.5 });
      fx.add({ kind: 'beam', x: e.x, y: e.y, color: '#ff8a3d', size: mv.radius * 0.7, life: 0.35 });
      fx.chunks(e.x, e.y, '#5c3b37', 6, 420, 7);
      for (const t of opponents(e.owner)) {
        if (!t.alive || blocked(t)) continue;
        // The visible flame beam spans from the top of the playfield to the ground.
        // Test the actual ragdoll points against that full column instead of testing
        // only the fighter's feet/root (which made the upper pillar look harmless).
        const withinPillar = t.pts.some(p =>
          Math.abs(p.x - e.x) <= mv.radius + 10 * t.s &&
          p.y >= -200 - 12 * t.s && p.y <= e.y + 30
        );
        if (!withinPillar) continue;
        const c = t.center();
        applyHit(e.owner, t, { mv, el: e.el, dmg: mv.dmg, knock: mv.knock, lift: mv.lift, dirX: Math.sign(t.root.x - e.owner.root.x) || 1, dirY: -1, idx: P.PELVIS, px: c.x, py: c.y });
      }
      shake = Math.max(shake, 6); Sfx.boom(0.4);
    }
    eruptions = eruptions.filter(e => !e.done || e.t > -0.4);

    for (const w of walls) {
      w.t += dt;
      if (w.isl) { const h = w.bottom - w.top; w.x = w.isl.x + w.ox; w.bottom = w.isl.top; w.top = w.bottom - h; }
      for (const t of opponents(w.owner)) {
        if (!t.alive || t.mode !== 'active') continue;
        if (Math.abs(t.root.x - w.x) < 22 && t.root.y > w.top && t.root.y < w.bottom + 4) {
          const side = Math.sign(t.root.x - w.x) || Math.sign(w.x - w.owner.root.x) || 1;
          t.root.x = w.x + side * 23; t.root.vx = side * Math.max(Math.abs(t.root.vx), 160);
        }
      }
    }
    walls = walls.filter(w => w.t < w.dur);

    for (const m of mines) {
      m.t += dt;
      m.x = m.isl.x + m.ox; m.y = m.isl.top;
      if (m.t < m.arm || m.done) continue;
      const near = opponents(m.owner).some(t => t.alive && !blocked(t) && dist(t.root.x, t.root.y - 30, m.x, m.y - 12) < 80);
      if (near || m.t > m.mv.dur) {
        m.done = true;
        if (near) nova(m.owner, m.x, m.y - 16, { radius: m.mv.radius, dmg: m.mv.dmg, knock: m.mv.knock, lift: m.mv.lift }, m.el);
        else fx.burst(m.x, m.y - 10, '#9ff0e8', 8, 140, { kind: 'shard' });
      }
    }
    mines = mines.filter(m => !m.done);

    for (const r of resonances) {
      r.t -= dt;
      if (r.t > 0 || r.done) continue;
      r.done = true;
      const t = r.target;
      if (!t.alive) continue;
      const c = t.center();
      applyHit(r.owner, t, { mv: r.mv, el: r.el, dmg: r.mv.dmg, knock: r.mv.knock, lift: r.mv.lift, dirX: Math.sign(c.x - r.owner.root.x) || 1, dirY: -1, idx: P.NECK, px: c.x, py: c.y });
      t.status.shock = Math.max(t.status.shock, r.mv.shock);
      for (let i = 0; i < 3; i++) fx.add({ kind: 'ring', x: c.x, y: c.y, color: '#ffc6a8', size: 40 + i * 28, life: 0.25 + i * 0.08, width: 5 });
      fx.burst(c.x, c.y, '#ffe1cf', 14, 300, { kind: 'spark' });
      Sfx.zap();
    }
    resonances = resonances.filter(r => !r.done);

    for (const d of dragons) {
      d.t += dt;
      const u = d.t / d.mv.dur;
      const hx = d.x0 + d.dir * d.span * u;
      const hy = d.y0 + Math.sin(d.t * 4.2) * 85 + Math.sin(d.t * 1.7 + 1) * 35;
      d.path.unshift({ x: hx, y: hy });
      if (d.path.length > 260) d.path.pop();
      d.segs = dragonSegments(d.path, 26, 30);
      for (let i = 0; i < d.segs.length; i += 2) {
        const sg = d.segs[i];
        if (Math.random() < 0.03) fx.add({ kind: 'ember', x: sg.x + rand(-10, 10), y: sg.y + rand(-10, 10), vx: rand(-30, 30), vy: -rand(40, 120), color: pick(['#ffcf5a', '#ff8a3d']), size: rand(5, 9), life: rand(0.3, 0.5), drag: 1.5 });
      }
      for (const t of opponents(d.owner)) {
        if (!t.alive || blocked(t)) continue;
        const tc = t.center();
        if (time - (d.hit.get(t) || -9) < 0.6) continue;
        const hd = d.segs[0], jx = hd.x + Math.cos(hd.a) * 160, jy = hd.y + Math.sin(hd.a) * 160;
        if (!d.segs.some((sg, i) => i % 2 === 0 && dist(sg.x, sg.y, tc.x, tc.y) < 46 * t.s + sg.r) && dist(jx, jy, tc.x, tc.y) > 70) continue;
        d.hit.set(t, time);
        applyHit(d.owner, t, { mv: d.mv, el: d.el, dmg: d.mv.dmg, knock: d.mv.knock, lift: d.mv.lift, dirX: d.dir, dirY: -1, idx: P.PELVIS, px: tc.x, py: tc.y });
        fx.burst(tc.x, tc.y, '#ffcf5a', 14, 320, { kind: 'flame', size: 9 });
      }
    }
    dragons = dragons.filter(d => d.t < d.mv.dur + 0.6);

    const fighters = player ? enemies.concat([player]) : enemies;
    for (const f of fighters) {
      if (f.orbit) {
        const o = f.orbit;
        o.t -= dt; o.a += dt * 4.2;
        if (o.t <= 0 || !f.alive) { f.orbit = null; continue; }
        const c = f.center();
        for (let k = 0; k < o.mv.n; k++) {
          const a = o.a + k * TAU / o.mv.n, sx = c.x + Math.cos(a) * o.mv.orbitR, sy = c.y + Math.sin(a) * o.mv.orbitR * 0.8;
          if (Math.random() < 0.35) fx.add({ kind: 'star', x: sx, y: sy, vx: -Math.sin(a) * 60, vy: Math.cos(a) * 60, color: pick(['#ff8ad8', '#ffd6f2']), size: rand(3, 5), vr: 5, life: 0.3 });
          for (const t of opponents(f)) {
            if (!t.alive || blocked(t)) continue;
            const tc = t.center();
            if (dist(sx, sy, tc.x, tc.y) > 34 * t.s + 12) continue;
            if (time - (o.hit.get(t) || -9) < o.mv.tick) continue;
            o.hit.set(t, time);
            applyHit(f, t, { mv: o.mv, el: o.el, dmg: o.mv.dmg, knock: o.mv.knock, lift: o.mv.lift, dirX: Math.sign(tc.x - c.x) || 1, dirY: 0, idx: P.PELVIS, px: sx, py: sy });
            fx.burst(sx, sy, '#ffd6f2', 6, 200, { kind: 'star', size: 5, vr: 6 });
          }
        }
      }
      if (f.isPlayer && f.alive && f.mode === 'active' && f.root.grounded) {
        f.hist = f.hist || [];
        const last = f.hist[f.hist.length - 1];
        if (!last || time - last.t > 0.1) { f.hist.push({ t: time, x: f.root.x, y: f.root.y }); if (f.hist.length > 40) f.hist.shift(); }
      }
    }
  }

  // body segments placed at fixed spacing along the head's recent path
  function dragonSegments(path, n, gap) {
    const out = [];
    if (!path.length) return out;
    let acc = 0, idx = 0, prev = path[0];
    out.push({ x: prev.x, y: prev.y, a: 0, r: 40 });
    for (let i = 1; i < path.length && out.length < n; i++) {
      const q = path[i], l = dist(prev.x, prev.y, q.x, q.y);
      acc += l;
      while (acc >= gap && out.length < n) {
        acc -= gap; idx = out.length;
        const k = 1 - acc / Math.max(l, 1e-3);
        const x = lerp(prev.x, q.x, k), y = lerp(prev.y, q.y, k);
        const back = out[out.length - 1];
        out.push({ x, y, a: Math.atan2(back.y - y, back.x - x), r: 40 * (1 - idx / n * 0.72) });
      }
      prev = q;
    }
    out[0].a = out.length > 1 ? Math.atan2(out[0].y - out[1].y, out[0].x - out[1].x) : 0;
    return out;
  }

  // the summoned dragon: a smooth obsidian serpent with a molten belly and seams, swept spines
  // trailing fire, beating wings and an angular horned head breathing a jet of flame. No outlines.
  function drawDragon(c, d) {
    const segs = d.segs || [];
    if (segs.length < 4) return;
    const n = segs.length;
    const alpha = Math.min(1, d.t * 4) * clamp((d.mv.dur + 0.6 - d.t) / 0.6, 0, 1);
    const width = i => {
      const u = i / (n - 1);
      return 34 * (i === 0 ? 0.5 : i === 1 ? 0.62 : u < 0.14 ? 0.7 + u * 2.1 : 1 - Math.pow((u - 0.14) / 0.86, 1.15) * 0.9);
    };
    // which side of the spine faces up (spines go on top, belly underneath)
    const up = sg => (Math.cos(sg.a) >= 0 ? 1 : -1);
    const edge = (i, side, k = 1) => { const sg = segs[i], s2 = side * up(sg) * width(i) * k; return { x: sg.x - Math.sin(sg.a) * s2, y: sg.y + Math.cos(sg.a) * s2 }; };
    const ribbon = (k, offs = 0) => {
      const top = [], bot = [];
      for (let i = 0; i < n; i++) {
        const sg = segs[i], o = offs * width(i) * up(sg);
        const nx = -Math.sin(sg.a), ny = Math.cos(sg.a), w = width(i) * k * (k < 1 ? Math.min(1, i / 3) : 1);   // belly stripes taper into the neck
        top.push({ x: sg.x + nx * (o - w * up(sg)), y: sg.y + ny * (o - w * up(sg)) });
        bot.push({ x: sg.x + nx * (o + w * up(sg)), y: sg.y + ny * (o + w * up(sg)) });
      }
      const pts = top.concat(bot.reverse());
      c.beginPath(); c.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) { const p0 = pts[i - 1], p1 = pts[i]; c.quadraticCurveTo(p0.x, p0.y, (p0.x + p1.x) / 2, (p0.y + p1.y) / 2); }
      c.closePath();
    };
    c.save();
    c.globalAlpha = alpha;
    // heat glow on the ground and around the body
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i += 4) Glow.draw(c, '#ff4a12', segs[i].x, segs[i].y, width(i) * 3.2, 0.16);
    c.globalCompositeOperation = 'source-over';

    // far wing (behind the body)
    const wi = Math.min(3, n - 1), ws = segs[wi];
    const flap = Math.sin(d.t * 9);
    const wing = (sideK, shade) => {
      // bat wing: finger bones fanning back from the shoulder, scalloped membrane between them
      const sx = ws.x, sy = ws.y, back = ws.a + Math.PI, lift = up(ws);
      const span = 180 * sideK, ang = back + lift * (1.3 + flap * 0.5);
      const fingers = [[0, 1], [-0.42, 0.86], [-0.8, 0.7], [-1.12, 0.56]].map(([da, l]) => ({ x: sx + Math.cos(ang + da * lift) * span * l, y: sy + Math.sin(ang + da * lift) * span * l }));
      const tail = { x: sx + Math.cos(back) * 120, y: sy + Math.sin(back) * 120 };
      const pts = fingers.concat([tail]);
      c.fillStyle = shade;
      c.beginPath(); c.moveTo(sx, sy); c.lineTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        const p0 = pts[i - 1], p1 = pts[i], mx = (p0.x + p1.x) / 2, my = (p0.y + p1.y) / 2;
        c.quadraticCurveTo(lerp(mx, sx, 0.3), lerp(my, sy, 0.3), p1.x, p1.y);
      }
      c.closePath(); c.fill();
      // bones, with a molten glow along the leading one
      c.fillStyle = '#120404';
      for (const f of fingers) {
        const dx = f.x - sx, dy = f.y - sy, l = Math.hypot(dx, dy) || 1, nx = -dy / l * 3, ny = dx / l * 3;
        c.beginPath(); c.moveTo(sx + nx, sy + ny); c.lineTo(f.x, f.y); c.lineTo(sx - nx, sy - ny); c.closePath(); c.fill();
      }
      c.globalCompositeOperation = 'lighter';
      c.strokeStyle = 'rgba(255, 110, 40, 0.5)'; c.lineWidth = 2.5; c.lineCap = 'round';
      c.beginPath(); c.moveTo(sx, sy); c.lineTo(fingers[0].x, fingers[0].y); c.stroke();
      c.globalCompositeOperation = 'source-over';
    };
    wing(0.85, '#1c0707');

    // body: obsidian ribbon, darker underside shading, molten belly stripe
    ribbon(1); c.fillStyle = '#2a0a09'; c.fill();
    ribbon(0.55, 0.42); c.fillStyle = '#41110d'; c.fill();
    c.globalCompositeOperation = 'lighter';
    ribbon(0.22, 0.62); c.fillStyle = 'rgba(255, 96, 30, 0.75)'; c.fill();
    // molten seams pulsing down the body
    for (let i = 2; i < n - 2; i += 2) {
      const pulse = 0.35 + 0.35 * Math.sin(time * 8 - i * 0.6);
      const a1 = edge(i, -1, 0.75), a2 = edge(i, 1, 0.2), mid = segs[i], fwd = Math.cos(mid.a), fwy = Math.sin(mid.a);
      c.strokeStyle = `rgba(255, 140, 50, ${pulse})`; c.lineWidth = 2.2;
      c.beginPath(); c.moveTo(a1.x, a1.y); c.quadraticCurveTo(mid.x - fwd * 8, mid.y - fwy * 8, a2.x, a2.y); c.stroke();
    }
    c.globalCompositeOperation = 'source-over';

    // swept-back dorsal spines with fire licking off the tips
    for (let i = 1; i < n - 3; i++) {
      const sg = segs[i], base = edge(i, -1, 0.85), w = width(i);
      const back = sg.a + Math.PI, out = -up(sg);
      const len = w * (i < 4 ? 1.5 : 1.1), sweep = 0.75;
      const tip = { x: base.x + (Math.cos(back) * Math.sin(sweep) - Math.sin(sg.a) * out * Math.cos(sweep)) * len, y: base.y + (Math.sin(back) * Math.sin(sweep) + Math.cos(sg.a) * out * Math.cos(sweep)) * len };
      const b1 = { x: base.x + Math.cos(sg.a) * w * 0.35, y: base.y + Math.sin(sg.a) * w * 0.35 }, b2 = { x: base.x - Math.cos(sg.a) * w * 0.35, y: base.y - Math.sin(sg.a) * w * 0.35 };
      c.fillStyle = '#1a0606';
      c.beginPath(); c.moveTo(b1.x, b1.y); c.quadraticCurveTo((b1.x + tip.x) / 2, (b1.y + tip.y) / 2, tip.x, tip.y); c.lineTo(b2.x, b2.y); c.closePath(); c.fill();
      if (i % 3 === 0 && Math.random() < 0.2) fx.add({ kind: 'ember', x: tip.x, y: tip.y, vx: Math.cos(back) * 60 + rand(-20, 20), vy: -rand(80, 180), color: pick(['#ff3a0a', '#e0532d', '#ff5a1f']), size: rand(6, 10), life: rand(0.25, 0.45), drag: 2 });
    }
    // tail: a whip of fire
    const tl = segs[n - 1];
    c.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 4; k++) Glow.draw(c, ['#ff3a0a', '#ff6a1f', '#ffa040', '#ffe0a0'][k], tl.x - Math.cos(tl.a) * (8 + k * 10), tl.y - Math.sin(tl.a) * (8 + k * 10) + Math.sin(time * 16 + k) * 5, 16 - k * 3, 0.8);
    c.globalCompositeOperation = 'source-over';
    if (Math.random() < 0.5) fx.add({ kind: 'smoke', x: tl.x, y: tl.y, vx: rand(-20, 20), vy: -rand(20, 50), color: '#2a1414', size: rand(10, 16), life: rand(0.6, 0.9), add: false });

    // near wing (in front of the body)
    wing(1, '#320c0a');

    // head: angular skull, swept horns, blazing slit eye, open jaw with a roaring jet of flame
    const h = segs[0];
    c.translate(h.x, h.y); c.rotate(h.a);
    if (Math.cos(h.a) < 0) c.scale(1, -1);
    c.scale(1.7, 1.7);
    const jaw = 0.28 + Math.abs(Math.sin(time * 7)) * 0.18;
    // horns
    c.fillStyle = '#140505';
    c.beginPath(); c.moveTo(-4, -16); c.quadraticCurveTo(-34, -30, -74, -26); c.quadraticCurveTo(-40, -20, -14, -8); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(8, -18); c.quadraticCurveTo(-18, -44, -56, -52); c.quadraticCurveTo(-24, -34, 0, -8); c.closePath(); c.fill();
    // lower jaw (open)
    c.save(); c.translate(6, 6); c.rotate(jaw);
    c.fillStyle = '#240807';
    c.beginPath(); c.moveTo(-14, -2); c.lineTo(48, 2); c.lineTo(40, 9); c.lineTo(-10, 10); c.closePath(); c.fill();
    c.fillStyle = '#f4e6d0';
    for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(10 + k * 9, 2); c.lineTo(14 + k * 9, -4); c.lineTo(18 + k * 9, 2); c.closePath(); c.fill(); }
    c.restore();
    // mouth glow
    c.globalCompositeOperation = 'lighter';
    Glow.draw(c, '#ff6a1f', 30, 8, 30, 0.9);
    c.globalCompositeOperation = 'source-over';
    // frill: swept plates behind the skull that hide where the neck joins
    c.fillStyle = '#1a0606';
    c.beginPath(); c.moveTo(-14, -16); c.lineTo(-52, -24); c.lineTo(-34, -8); c.lineTo(-58, 0); c.lineTo(-34, 6); c.lineTo(-50, 18); c.lineTo(-12, 14); c.closePath(); c.fill();
    // skull + snout
    c.fillStyle = '#2a0a09';
    c.beginPath(); c.moveTo(-26, -10); c.lineTo(-6, -22); c.lineTo(26, -16); c.lineTo(62, -4); c.lineTo(58, 4); c.lineTo(20, 6); c.lineTo(-20, 14); c.closePath(); c.fill();
    c.fillStyle = '#41110d';
    c.beginPath(); c.moveTo(-6, -22); c.lineTo(26, -16); c.lineTo(50, -8); c.lineTo(18, -10); c.closePath(); c.fill();
    c.fillStyle = '#f4e6d0';
    for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(22 + k * 9, 4); c.lineTo(25 + k * 9, 11); c.lineTo(29 + k * 9, 4); c.closePath(); c.fill(); }
    // blazing slit eye under a heavy brow
    c.fillStyle = '#140505';
    c.beginPath(); c.moveTo(4, -20); c.lineTo(30, -14); c.lineTo(10, -10); c.closePath(); c.fill();
    c.globalCompositeOperation = 'lighter';
    Glow.draw(c, '#ffb020', 16, -9, 12, 1);
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = '#ffe680';
    c.beginPath(); c.moveTo(8, -9); c.lineTo(24, -11); c.lineTo(10, -6); c.closePath(); c.fill();
    c.restore();

    // roaring jet of flame from the jaws
    const fxh = Math.cos(h.a), fyh = Math.sin(h.a), mx = h.x + fxh * 78, my = h.y + fyh * 78;
    c.save(); c.globalAlpha = alpha; c.globalCompositeOperation = 'lighter';
    const L = 170;
    const g = c.createLinearGradient(mx, my, mx + fxh * L, my + fyh * L);
    g.addColorStop(0, 'rgba(255, 230, 150, 0.85)'); g.addColorStop(0.35, 'rgba(255, 120, 40, 0.55)'); g.addColorStop(1, 'rgba(255, 60, 10, 0)');
    c.fillStyle = g;
    const nxh = -fyh, nyh = fxh, spread = 36 + Math.sin(time * 30) * 6;
    c.beginPath(); c.moveTo(mx + nxh * 6, my + nyh * 6); c.lineTo(mx + fxh * L + nxh * spread, my + fyh * L + nyh * spread);
    c.lineTo(mx + fxh * L - nxh * spread, my + fyh * L - nyh * spread); c.lineTo(mx - nxh * 6, my - nyh * 6); c.closePath(); c.fill();
    c.restore();
    for (let k = 0; k < 2; k++) fx.add({ kind: 'ember', x: mx, y: my, vx: fxh * rand(700, 1000) + rand(-80, 80), vy: fyh * rand(700, 1000) + rand(-80, 80), color: pick(['#ffcf5a', '#ff8a3d', '#ff5a1f']), size: rand(8, 13), life: rand(0.18, 0.3), drag: 2 });
  }

  function drawSlotSymbol(c, sym, x, y) {
    if (sym === 'cherry') {
      c.strokeStyle = '#2f8a3a'; c.lineWidth = 2; c.beginPath(); c.moveTo(x - 6, y + 3); c.quadraticCurveTo(x - 2, y - 10, x + 6, y - 13); c.moveTo(x + 6, y + 5); c.quadraticCurveTo(x + 5, y - 6, x + 6, y - 13); c.stroke();
      c.fillStyle = '#e0243a'; c.beginPath(); c.arc(x - 6, y + 6, 6, 0, TAU); c.arc(x + 6, y + 8, 6, 0, TAU); c.fill();
    } else if (sym === 'bell') {
      c.fillStyle = '#e8b21a'; c.beginPath(); c.moveTo(x - 11, y + 8); c.quadraticCurveTo(x - 9, y - 12, x, y - 12); c.quadraticCurveTo(x + 9, y - 12, x + 11, y + 8); c.closePath(); c.fill();
      c.fillRect(x - 13, y + 7, 26, 3); c.beginPath(); c.arc(x, y + 12, 3, 0, TAU); c.fill();
    } else if (sym === 'seven') {
      c.fillStyle = '#e0243a'; c.font = '900 28px Rubik, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('7', x, y + 2);
    } else {
      c.fillStyle = '#3fa9ff'; c.beginPath(); c.moveTo(x, y - 12); c.lineTo(x + 10, y - 2); c.lineTo(x, y + 12); c.lineTo(x - 10, y - 2); c.closePath(); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.6)'; c.beginPath(); c.moveTo(x, y - 12); c.lineTo(x - 10, y - 2); c.lineTo(x - 3, y - 2); c.closePath(); c.fill();
    }
  }
  // one clawed shadow hand reaching up out of the ground, leaning in and curling over the foe
  // Slime bounce pad: a jelly dome on a gooey puddle. Pops in with an overshoot,
  // wobbles like a spring when something bounces, bubbles inside, and chevrons
  // above hint at the launch. Blinks for its last second.
  function drawBouncePad(c, pd) {
    const life = pd.dur - pd.t;
    let a = Math.min(1, pd.t * 6, life * 3);
    if (life < 1.2) a *= 0.65 + 0.35 * Math.cos(pd.t * 22);
    const pop = Math.min(1, pd.t * 5), grow = 1 + 1.7 * Math.pow(pop - 1, 3) + 0.7 * Math.pow(pop - 1, 2);   // ease-out-back
    const since = pd.t - (pd.hitT ?? -9), wob = since < 1.2 ? Math.exp(-since * 6) * Math.cos(since * 24) : 0;
    const idle = Math.sin(time * 3 + pd.ox) * 0.04;
    const x = pd.x, y = pd.y;
    const w = 42 * grow * (1 + wob * 0.22 - idle), h = 32 * grow * (1 - wob * 0.55 + idle * 1.5);
    c.save(); c.globalAlpha = a;
    // soft glow and contact shadow
    c.globalCompositeOperation = 'lighter'; Glow.draw(c, '#3dff8a', x, y - h * 0.4, 90 * grow, 0.32 + Math.max(0, wob) * 0.4); c.globalCompositeOperation = 'source-over';
    c.fillStyle = 'rgba(20,34,52,0.16)'; c.beginPath(); c.ellipse(x, y + 1, w + 12, 6, 0, 0, TAU); c.fill();
    // gooey puddle with little blobs oozing out around the base
    c.fillStyle = '#16804a'; c.beginPath(); c.ellipse(x, y - 2, w + 9, 6, 0, 0, TAU); c.fill();
    for (const side of [-1, 1]) for (let i = 0; i < 2; i++) {
      const r = (i ? 4 : 6) * grow * (1 + 0.12 * Math.sin(time * 3 + i + side));
      c.fillStyle = i ? '#2fc06a' : '#1f9e5a';
      c.beginPath(); c.arc(x + side * (w + 4 + i * 10), y - r * 0.7, r, 0, TAU); c.fill();
    }
    // jelly dome
    const g = c.createLinearGradient(0, y - h, 0, y);
    g.addColorStop(0, '#d6ffe0'); g.addColorStop(0.35, '#7cf7a0'); g.addColorStop(0.8, '#2fc06a'); g.addColorStop(1, '#1a8f50');
    c.fillStyle = g;
    c.beginPath(); c.moveTo(x - w, y - 2);
    c.bezierCurveTo(x - w, y - h * 1.25, x + w, y - h * 1.25, x + w, y - 2);
    c.quadraticCurveTo(x, y + 3, x - w, y - 2); c.fill();
    // rising bubbles inside, clipped to the dome
    c.save(); c.clip();
    for (let i = 0; i < 5; i++) {
      const ph = (time * 0.6 + i * 0.37 + pd.ox * 0.01) % 1, bx = x + Math.sin(i * 2.4 + time * 1.3) * w * 0.55, by = y - 2 - ph * h * 1.05;
      c.fillStyle = `rgba(230,255,236,${0.55 * (1 - ph)})`; c.beginPath(); c.arc(bx, by, 2 + (i % 3), 0, TAU); c.fill();
    }
    c.restore();
    // rim light and gloss
    c.strokeStyle = 'rgba(235,255,240,0.75)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(x - w * 0.86, y - h * 0.55); c.bezierCurveTo(x - w * 0.6, y - h * 0.98, x + w * 0.6, y - h * 0.98, x + w * 0.86, y - h * 0.55); c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.ellipse(x - w * 0.38, y - h * 0.68, w * 0.18, h * 0.12, -0.35, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.6)'; c.beginPath(); c.arc(x - w * 0.12, y - h * 0.8, 1.8, 0, TAU); c.fill();
    // launch chevrons drifting up
    c.strokeStyle = '#d9ffe2'; c.lineWidth = 4; c.lineCap = 'round'; c.lineJoin = 'round';
    for (let i = 0; i < 2; i++) {
      const ph = (time * 1.4 + i * 0.5) % 1, cy = y - h - 12 - ph * 30, cw = 11 * grow;
      c.globalAlpha = a * Math.sin(ph * Math.PI) * (0.7 + Math.max(0, wob) * 0.3);
      c.beginPath(); c.moveTo(x - cw, cy + 5); c.lineTo(x, cy - 2); c.lineTo(x + cw, cy + 5); c.stroke();
    }
    c.restore();
  }

  function drawShadowHand(c, bx, gy, side, rise, tm) {
    const h = 74 * rise, sway = Math.sin(tm * 3) * 2.5;
    const wx = bx - side * 7 + sway, wy = gy - h;   // wrist leans in toward the foe
    const grad = c.createLinearGradient(0, gy, 0, wy - 40);
    grad.addColorStop(0, '#07040d'); grad.addColorStop(0.55, '#21173a'); grad.addColorStop(1, '#4a3878');
    c.fillStyle = grad;
    // slim, bony forearm
    c.beginPath();
    c.moveTo(bx - 7, gy + 2);
    c.bezierCurveTo(bx - 6, gy - h * 0.4, wx - 6 + side * 2, wy + h * 0.25, wx - 5, wy - 8);
    c.lineTo(wx + 5, wy - 8);
    c.bezierCurveTo(wx + 6 + side * 2, wy + h * 0.25, bx + 6, gy - h * 0.4, bx + 7, gy + 2);
    c.closePath(); c.fill();
    if (rise < 0.3) return;
    // palm, tilted toward the foe
    c.save(); c.translate(wx, wy - 6); c.rotate(-side * 0.35);
    c.beginPath(); c.ellipse(0, 0, 7.5, 9, 0, 0, TAU); c.fill();
    // four long, jointed fingers fanning out then hooking inward
    const curl = 0.35 + rise * 0.55;
    const lens = [19, 25, 24, 18];
    for (let i = 0; i < 4; i++) {
      const fx0 = (i - 1.5) * 4, fy0 = -3;
      const spread = (i - 1.5) * 0.18;
      const len = lens[i];
      const kx = fx0 + Math.sin(spread) * len * 0.55, ky = fy0 - len * 0.55;                       // knuckle
      const tx = kx - side * len * 0.5 * curl, ty = ky - len * 0.45 * (1 - curl * 0.6);            // claw tip
      c.beginPath();
      c.moveTo(fx0 - 2, fy0);
      c.quadraticCurveTo(kx - 2.2, ky + 2, kx - 1.6, ky);
      c.quadraticCurveTo((kx + tx) / 2 - 1, (ky + ty) / 2, tx, ty);
      c.quadraticCurveTo((kx + tx) / 2 + 1.4, (ky + ty) / 2 + 1, kx + 1.6, ky);
      c.quadraticCurveTo(kx + 2.2, ky + 2, fx0 + 2, fy0);
      c.closePath(); c.fill();
      c.fillStyle = '#d6c8ff'; c.beginPath(); c.arc(tx, ty, 1.4, 0, TAU); c.fill(); c.fillStyle = grad;
    }
    // thumb hooking across
    c.beginPath(); c.moveTo(side * 3, 2); c.quadraticCurveTo(side * 13, -6, side * 9 - side * 9 * curl, -18); c.lineTo(side * 1, -6); c.closePath(); c.fill();
    c.restore();
    // faint rim light along the outer edge of the arm
    c.strokeStyle = 'rgba(170,150,230,0.5)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(bx + side * 7, gy); c.bezierCurveTo(bx + side * 6, gy - h * 0.4, wx + side * 6, wy + h * 0.25, wx + side * 4, wy); c.stroke();
    if (Math.random() < 0.25) fx.add({ x: bx + rand(-6, 6), y: gy - rand(0, h), vx: rand(-12, 12), vy: -rand(30, 70), color: pick(['#2b2140', '#6b4fb0']), size: rand(3, 6), life: 0.5 });
  }

  /* ------------------------------------------------------------ Glitch */
  // Corruption, Cut & Paste and Fatal Error. Everything is drawn as pixels,
  // marching-ants selections and little OS windows, with RGB-split edges.
  const GL_M = '#ff4fe1', GL_C = '#19d3ff';
  const glPix = (x, y, o = {}) => fx.add(Object.assign({ kind: 'pixel', x, y, color: pick([GL_M, GL_C, '#ffffff']), size: rand(4, 8), life: rand(0.25, 0.5), add: false }, o));
  function corrupt(att, t, n = 1) {
    if (!t || !t.alive || t.decor || t.gone) return;
    const g = t.glitch || (t.glitch = { n: 0, t: 0, crash: 0 });
    g.n += n; g.t = 4;
    const c = t.center();
    for (let i = 0; i < 6; i++) glPix(c.x + rand(-26, 26), c.y + rand(-50, 40), { vx: rand(-60, 60), vy: rand(-60, 20), size: rand(3, 6) });
    if (g.n >= 3) { g.n = 0; g.crash = 0.07; g.att = att; }
  }
  function crash(t) {
    const g = t.glitch, c = t.center();
    const k = t.kind === 'boss' ? 0.4 : t.kind === 'brute' ? 0.7 : 1;
    t.status.freeze = Math.max(t.status.freeze, 0.75 * k); t.action = null;
    for (let i = 0; i < 34; i++) { const a = rand(0, TAU), v = rand(120, 460); glPix(c.x, c.y, { vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, g: 700, drag: 1.5, size: rand(4, 10), life: rand(0.4, 0.8) }); }
    fx.ring(c.x, c.y, GL_M, 120, 0.35, 8); fx.ring(c.x + 6, c.y, GL_C, 100, 0.3, 6);
    fx.text(c.x, c.y - 110, 'CRASH!', GL_C, 30, { dur: 1 });
    glitchFx = Math.max(glitchFx, 0.16); shake = Math.max(shake, 8); hitstop = Math.max(hitstop, 0.05);
    Sfx.blink();
    applyHit(g.att, t, { mv: null, el: 'glitch', dmg: 16, knock: 380, lift: 0.6, dirX: g.att ? Math.sign(c.x - g.att.root.x) || 1 : 1, dirY: 0, idx: P.PELVIS, px: c.x, py: c.y });
  }
  function startCutPaste(f, mv, act) {
    const c = f.center();
    const t = opponents(f).filter(e => e.alive && !blocked(e) && !e.engulf && !e.gone && dist(e.center().x, e.center().y, c.x, c.y) < mv.range)
      .sort((a, b) => dist(a.center().x, a.center().y, act.tx, act.ty) - dist(b.center().x, b.center().y, act.tx, act.ty))[0];
    if (!t) { Sfx.denied(); f.cds[mv.id] = 0.5; return; }
    const from = t.center();
    const to = { x: act.tx, y: act.ty };
    if (t.kind === 'boss') {   // bosses and rivals only shift a little
      const d = dist(from.x, from.y, to.x, to.y);
      if (d > mv.bossRange) { to.x = from.x + (to.x - from.x) / d * mv.bossRange; to.y = from.y + (to.y - from.y) / d * mv.bossRange; }
    }
    to.x = clamp(to.x, 40, W - 40); to.y = clamp(to.y, 60, H - 40);
    clips.push({ owner: f, mv, target: t, from, to, t: 0, done: false, w: 74 * t.s, h: 150 * t.s });
    t.status.freeze = Math.max(t.status.freeze, 0.5); t.action = null;
    Sfx.charge();
  }
  function startFatal(f, mv) {
    const c = f.center();
    const foes = opponents(f).filter(e => e.alive && !blocked(e) && !e.gone && dist(e.center().x, e.center().y, c.x, c.y) < mv.radius)
      .sort((a, b) => dist(a.center().x, a.center().y, c.x, c.y) - dist(b.center().x, b.center().y, c.x, c.y)).slice(0, mv.n);
    if (!foes.length) { Sfx.denied(); f.cds[mv.id] = 0.5; return; }
    foes.forEach((t, i) => errors.push({ owner: f, mv, target: t, t: -i * 0.13, dur: mv.dur * (t.kind === 'boss' ? 0.55 : 1), x: t.center().x, y: t.center().y, s: t.s, code: '0x' + randi(4096, 65535).toString(16).toUpperCase(), crashed: false, popped: false }));
    glitchFx = Math.max(glitchFx, 0.22);
    Sfx.blink();
  }
  function updateGlitch(dt) {
    glitchFx = Math.max(0, glitchFx - dt);
    const fighters = player ? enemies.concat([player]) : enemies;
    for (const f of fighters) {
      const g = f.glitch;
      if (g) {
        if (g.crash > 0) { g.crash -= dt; if (g.crash <= 0 && f.alive) crash(f); }
        if (g.n > 0 && (g.t -= dt) <= 0) g.n = 0;
        if (g.n > 0 && f.alive && Math.random() < dt * 5 * g.n) { const c = f.center(); glPix(c.x + rand(-24, 24), c.y + rand(-50, 40), { size: rand(3, 5), life: 0.25 }); }
      }
      // a Glitch fighter leaks pixels and occasionally tears
      if (f.el === 'glitch' && f.alive && !f.gone && Math.random() < dt * 9) {
        const q = f.pts[randi(0, f.pts.length - 1)];
        glPix(q.x + rand(-6, 6), q.y + rand(-6, 6), { vx: rand(-30, 30), vy: rand(-50, -10), size: rand(3, 6), life: rand(0.2, 0.4) });
      }
    }
    for (const cl of clips) {
      cl.t += dt;
      const t = cl.target;
      if (cl.done) continue;
      if (t.alive && !t.gone) { cl.from = t.center(); t.status.freeze = Math.max(t.status.freeze, 0.05); t.action = null; }
      if (Math.random() < dt * 40) glPix(cl.from.x + rand(-cl.w / 2, cl.w / 2), cl.from.y + rand(-cl.h / 2, cl.h / 2), { size: rand(3, 6), life: 0.3 });
      if (cl.t < 0.42) continue;
      cl.done = true;
      if (!t.alive || t.gone) continue;
      // dissolve into a stream of pixels, then paste
      for (let i = 0; i < 30; i++) {
        const sx = cl.from.x + rand(-cl.w / 2, cl.w / 2), sy = cl.from.y + rand(-cl.h / 2, cl.h / 2), life = rand(0.18, 0.32);
        glPix(sx, sy, { vx: (cl.to.x - sx) / life, vy: (cl.to.y - sy) / life, life, size: rand(4, 8), add: true });
      }
      const off = t.root.y - t.center().y;
      teleport(t, cl.to.x, cl.to.y + off);
      t.root.vx = 0; t.root.vy = 0; t.knockT = Math.max(t.knockT || 0, 0.3);
      t.status.freeze = Math.max(t.status.freeze, 0.3);
      applyHit(cl.owner, t, { mv: null, el: 'glitch', dmg: cl.mv.dmg, knock: 0, lift: 0, dirX: 0, dirY: 0, idx: P.PELVIS, px: cl.to.x, py: cl.to.y, quiet: true });
      corrupt(cl.owner, t);
      fx.text(cl.to.x, cl.to.y - cl.h / 2 - 30, 'CTRL+V', GL_C, 24, { dur: 0.8 });
      for (let i = 0; i < 18; i++) glPix(cl.to.x + rand(-cl.w / 2, cl.w / 2), cl.to.y + rand(-cl.h / 2, cl.h / 2), { vx: rand(-80, 80), vy: rand(-80, 80) });
      glitchFx = Math.max(glitchFx, 0.2); shake = Math.max(shake, 7);
      Sfx.blink();
    }
    clips = clips.filter(cl => cl.t < 1);
    for (const e of errors) {
      e.t += dt;
      if (e.t < 0) continue;
      const t = e.target;
      if (!e.popped) { e.popped = true; Sfx.click(); glitchFx = Math.max(glitchFx, 0.08); }
      if (t.alive && !t.gone) { const c = t.center(); e.x = c.x; e.y = c.y; }
      if (e.crashed) continue;
      if (t.alive && !t.gone) { t.status.freeze = Math.max(t.status.freeze, 0.05); t.action = null; if (t.mode === 'active') { t.root.vx *= 0.5; t.root.vy = Math.min(t.root.vy, 60); } }
      if (e.t < e.dur) continue;
      e.crashed = true;
      if (!t.alive || t.gone) continue;
      const w = 128 * e.s, h = 176 * e.s;
      for (let i = 0; i < 44; i++) {
        const x = e.x + rand(-w / 2, w / 2), y = e.y + rand(-h / 2, h / 2), a = Math.atan2(y - e.y, x - e.x), v = rand(160, 520);
        glPix(x, y, { vx: Math.cos(a) * v, vy: Math.sin(a) * v - 160, g: 900, drag: 1.2, color: pick([GL_M, GL_C, '#ffffff', '#d7dbe8', '#2a2f45']), size: rand(5, 11), life: rand(0.5, 0.9) });
      }
      fx.ring(e.x, e.y, '#ffffff', 140, 0.3, 6);
      applyHit(e.owner, t, { mv: e.mv, el: 'glitch', dmg: e.mv.dmg, knock: e.mv.knock, lift: e.mv.lift, dirX: Math.sign(e.x - e.owner.root.x) || 1, dirY: 0, idx: P.PELVIS, px: e.x, py: e.y });
      glitchFx = Math.max(glitchFx, 0.28); shake = Math.max(shake, 12); hitstop = Math.max(hitstop, 0.06);
      Sfx.boom(0.7);
    }
    errors = errors.filter(e => e.t < e.dur + 0.4);
  }
  function marchingRect(c, x, y, w, h, a) {
    c.globalAlpha = a; c.lineWidth = 2;
    c.setLineDash([7, 5]);
    c.strokeStyle = '#0b0d14'; c.lineDashOffset = -time * 40; c.strokeRect(x, y, w, h);
    c.strokeStyle = '#ffffff'; c.lineDashOffset = -time * 40 + 6; c.strokeRect(x, y, w, h);
    c.setLineDash([]);
    c.fillStyle = '#ffffff'; c.strokeStyle = '#0b0d14'; c.lineWidth = 1.5;
    for (const [hx, hy] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h], [x + w / 2, y], [x + w / 2, y + h], [x, y + h / 2], [x + w, y + h / 2]]) { c.fillRect(hx - 4, hy - 4, 8, 8); c.strokeRect(hx - 4, hy - 4, 8, 8); }
    c.globalAlpha = 1;
  }
  function glitchLabel(c, text, x, y, color) {
    c.font = '900 13px Rubik, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const w = c.measureText(text).width + 14;
    c.fillStyle = '#0b0d14'; c.fillRect(x - w / 2, y - 11, w, 22);
    c.fillStyle = GL_M; c.fillText(text, x - 1.5, y); c.fillStyle = GL_C; c.fillText(text, x + 1.5, y);
    c.fillStyle = color; c.fillText(text, x, y);
  }
  function drawGlitch(c) {
    for (const cl of clips) {
      const { from, to, w, h } = cl;
      if (!cl.done) {
        const k = Math.min(1, cl.t / 0.12);
        // the selection snaps on with a little overshoot, the paste target pulses where you aim
        const sw = w * (1.25 - 0.25 * easeOutBack(k)), sh = h * (1.25 - 0.25 * easeOutBack(k));
        c.fillStyle = 'rgba(25,211,255,0.10)'; c.fillRect(from.x - sw / 2, from.y - sh / 2, sw, sh);
        marchingRect(c, from.x - sw / 2, from.y - sh / 2, sw, sh, k);
        glitchLabel(c, 'CTRL+X', from.x, from.y - sh / 2 - 20, '#ffffff');
        c.globalAlpha = 0.45 + Math.sin(time * 20) * 0.2;
        c.strokeStyle = GL_C; c.setLineDash([4, 6]); c.lineWidth = 2;
        c.beginPath(); c.moveTo(from.x, from.y); c.lineTo(to.x, to.y); c.stroke();
        c.strokeStyle = GL_M; c.strokeRect(to.x - w / 2, to.y - h / 2, w, h); c.setLineDash([]);
        c.beginPath(); c.moveTo(to.x - 10, to.y); c.lineTo(to.x + 10, to.y); c.moveTo(to.x, to.y - 10); c.lineTo(to.x, to.y + 10); c.stroke();
        c.globalAlpha = 1;
      } else {
        const k = clamp((cl.t - 0.42) / 0.58, 0, 1), a = 1 - k, g = 1 + k * 0.35;
        c.globalCompositeOperation = 'lighter';
        c.strokeStyle = rgba(GL_M, a); c.lineWidth = 3; c.strokeRect(to.x - w * g / 2 - 4, to.y - h * g / 2, w * g, h * g);
        c.strokeStyle = rgba(GL_C, a); c.strokeRect(to.x - w * g / 2 + 4, to.y - h * g / 2, w * g, h * g);
        c.globalCompositeOperation = 'source-over';
        if (k < 0.5) marchingRect(c, to.x - w / 2, to.y - h / 2, w, h, 1 - k * 2);
      }
    }
    for (const e of errors) {
      if (e.t < 0) continue;
      const pop = easeOutBack(Math.min(1, e.t / 0.2));
      const fade = e.crashed ? Math.max(0, 1 - (e.t - e.dur) / 0.15) : 1;
      if (fade <= 0) continue;
      const late = e.crashed ? 1 : clamp((e.t - e.dur + 0.45) / 0.45, 0, 1);
      const w = 128 * e.s, h = 176 * e.s, bar = 20, jx = late > 0 ? rand(-5, 5) * late : 0, jy = late > 0 ? rand(-3, 3) * late : 0;
      c.save(); c.translate(e.x + jx, e.y + jy); c.scale(pop, pop); c.globalAlpha = fade;
      // RGB-split ghosts of the frame tear apart as it is about to crash
      if (late > 0) {
        c.globalCompositeOperation = 'lighter';
        c.strokeStyle = rgba(GL_M, 0.8 * late); c.lineWidth = 3; c.strokeRect(-w / 2 - 6 * late, -h / 2 - bar, w, h + bar);
        c.strokeStyle = rgba(GL_C, 0.8 * late); c.strokeRect(-w / 2 + 6 * late, -h / 2 - bar, w, h + bar);
        c.globalCompositeOperation = 'source-over';
      }
      c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(-w / 2 + 6, -h / 2 - bar + 8, w, h + bar);
      // glass pane: the trapped foe shows through, with scanlines
      c.fillStyle = 'rgba(160,230,255,0.16)'; c.fillRect(-w / 2, -h / 2, w, h);
      c.fillStyle = 'rgba(255,255,255,0.07)';
      for (let y = -h / 2 + ((time * 60) % 6); y < h / 2; y += 6) c.fillRect(-w / 2, y, w, 2);
      c.strokeStyle = '#d7dbe8'; c.lineWidth = 4; c.strokeRect(-w / 2, -h / 2 - bar, w, h + bar);
      // title bar
      const tg = c.createLinearGradient(-w / 2, 0, w / 2, 0); tg.addColorStop(0, '#2b0d6b'); tg.addColorStop(1, '#c0187f');
      c.fillStyle = tg; c.fillRect(-w / 2, -h / 2 - bar, w, bar);
      c.fillStyle = '#ffffff'; c.font = '800 10px Rubik, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle';
      c.fillText('fatal_error.exe', -w / 2 + 6, -h / 2 - bar / 2);
      c.fillStyle = '#ff3b4f'; c.fillRect(w / 2 - 17, -h / 2 - bar + 3, 14, 14);
      c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.beginPath(); c.moveTo(w / 2 - 14, -h / 2 - bar + 6); c.lineTo(w / 2 - 6, -h / 2 - bar + 14); c.moveTo(w / 2 - 6, -h / 2 - bar + 6); c.lineTo(w / 2 - 14, -h / 2 - bar + 14); c.stroke();
      // warning badge and code
      c.fillStyle = '#ffcc33'; c.beginPath(); c.moveTo(-w / 2 + 16, -h / 2 + 6); c.lineTo(-w / 2 + 28, -h / 2 + 26); c.lineTo(-w / 2 + 4, -h / 2 + 26); c.closePath(); c.fill();
      c.fillStyle = '#1a1424'; c.font = '900 13px Rubik, sans-serif'; c.textAlign = 'center'; c.fillText('!', -w / 2 + 16, -h / 2 + 19);
      c.fillStyle = '#ffffff'; c.font = '900 11px Rubik, sans-serif'; c.textAlign = 'left'; c.fillText('FATAL ERROR', -w / 2 + 34, -h / 2 + 12);
      c.fillStyle = 'rgba(255,255,255,0.7)'; c.font = '700 9px Rubik, sans-serif'; c.fillText(e.code, -w / 2 + 34, -h / 2 + 24);
      // crash progress bar
      const pr = clamp(e.t / e.dur, 0, 1);
      c.fillStyle = 'rgba(11,13,20,0.85)'; c.fillRect(-w / 2 + 6, h / 2 - 16, w - 12, 10);
      c.fillStyle = pr > 0.75 ? '#ff3b4f' : GL_C; c.fillRect(-w / 2 + 8, h / 2 - 14, (w - 16) * pr, 6);
      c.restore();
    }
    // corruption pips over each corrupted fighter
    const fighters = player ? enemies.concat([player]) : enemies;
    for (const f of fighters) {
      const g = f.glitch;
      if (!g || g.n <= 0 || !f.alive || f.gone) continue;
      const hd = f.head();
      for (let i = 0; i < 3; i++) {
        const x = hd.x - 16 + i * 12 + (Math.random() < 0.08 ? rand(-3, 3) : 0), y = hd.y - 44 * f.s;
        c.fillStyle = i < g.n ? (i % 2 ? GL_C : GL_M) : 'rgba(255,255,255,0.18)';
        c.fillRect(x - 4, y - 4, 8, 8);
      }
    }
  }
  // screen-space tearing: horizontal slices of the frame slide sideways for a moment
  function drawGlitchScreen(c) {
    if (glitchFx <= 0 || !Save.data.settings.shake) return;
    const cw = view.cw, ch = view.ch, k = Math.min(1, glitchFx / 0.2);
    for (let i = 0; i < 6; i++) {
      const y = Math.random() * ch, h = rand(6, 34), dx = rand(-28, 28) * k;
      try { c.drawImage(canvas, 0, y * dpr, canvas.width, h * dpr, dx, y, cw, h); } catch (err) { /* ignore */ }
    }
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) { c.fillStyle = Math.random() < 0.5 ? `rgba(255,79,225,${0.14 * k})` : `rgba(25,211,255,${0.14 * k})`; c.fillRect(0, Math.random() * ch, cw, rand(2, 10)); }
    c.globalCompositeOperation = 'source-over';
  }

  function drawNewPowers(c) {
    for (const sl of slots) {
      const a = Math.min(1, sl.t * 8, ((sl.kind === 'slot' ? 2.4 : 1.2) - sl.t) * 4);
      c.save(); c.globalAlpha = a; c.translate(sl.x, sl.y);
      if (sl.kind === 'die') {
        const spin = sl.t < 0.35, k = 1 + Math.max(0, 0.35 - sl.t) * 1.5;
        c.rotate(spin ? sl.t * 20 : 0); c.scale(k, k);
        c.fillStyle = '#ffffff'; c.strokeStyle = '#3a2d8f'; c.lineWidth = 3;
        c.beginPath(); c.roundRect(-22, -22, 44, 44, 9); c.fill(); c.stroke();
        const face = spin ? 1 + Math.floor(sl.t * 30) % 6 : sl.face;
        const P6 = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
        c.fillStyle = face === 6 || face === 1 ? '#ff5c8a' : '#2a2340';
        for (const [x, y] of P6[face]) { c.beginPath(); c.arc(x * 11, y * 11, 4.5, 0, TAU); c.fill(); }
      } else {
        const w = 150, h = 62;
        c.fillStyle = '#3a2d8f'; c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, 10); c.fill();
        c.strokeStyle = '#ffd34d'; c.lineWidth = 3; c.stroke();
        c.fillStyle = '#ffd34d'; c.font = '900 11px Rubik, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('JACKPOT', 0, -h / 2 - 9);
        c.font = '900 26px Rubik, sans-serif';
        const SY = ['cherry', 'bell', 'seven', 'gem'];
        for (let i = 0; i < 3; i++) {
          const x = (i - 1) * 46;
          c.fillStyle = '#fff8e6'; c.beginPath(); c.roundRect(x - 20, -22, 40, 44, 6); c.fill();
          const stop = 0.6 + i * 0.4;
          const sym = sl.t < stop ? SY[Math.floor(sl.t * 22 + i * 3) % 4] : sl.reels[i];
          drawSlotSymbol(c, sym, x, 0);
        }
      }
      c.restore();
    }
    const fighters = player ? enemies.concat([player]) : enemies;
    for (const f of fighters) {
      if (f.puppet && f.alive && f.puppet.charm) {
        // foxfire charm: a heart-flame bobbing over the head instead of strings
        const h = f.pts[P.HEAD], bob = Math.sin(time * 6 + f.root.x * 0.01) * 4, col = f.puppet.col || '#ff9ad8';
        c.save(); c.globalCompositeOperation = 'lighter'; Glow.draw(c, col, h.x, h.y - 40 + bob, 26, 0.7); c.restore();
        c.fillStyle = '#ffffff'; c.beginPath(); c.arc(h.x - 4, h.y - 42 + bob, 4.5, 0, TAU); c.arc(h.x + 4, h.y - 42 + bob, 4.5, 0, TAU); c.fill();
        c.beginPath(); c.moveTo(h.x - 8.5, h.y - 40 + bob); c.lineTo(h.x, h.y - 30 + bob); c.lineTo(h.x + 8.5, h.y - 40 + bob); c.fill();
      } else if (f.puppet && f.alive) {
        // marionette strings from the hero's hand to the puppet's limbs
        const h = f.puppet.owner.hand();
        c.strokeStyle = 'rgba(240,210,168,0.75)'; c.lineWidth = 1.5;
        for (const i of [P.HEAD, P.FHAND, P.BHAND]) { const q = f.pts[i]; c.beginPath(); c.moveTo(h.x, h.y); c.quadraticCurveTo((h.x + q.x) / 2, Math.min(h.y, q.y) - 60, q.x, q.y); c.stroke(); }
      }
      if (f.tether && f.tether.foe.alive) {
        const a = f.center(), b = f.tether.foe.center();
        c.strokeStyle = '#f0d2a8'; c.lineWidth = 3; c.setLineDash([6, 4]);
        c.beginPath(); c.moveTo(a.x, a.y); c.quadraticCurveTo((a.x + b.x) / 2, Math.max(a.y, b.y) + 40, b.x, b.y); c.stroke(); c.setLineDash([]);
      }
      if (f.zip) {
        const h = f.hand();
        c.strokeStyle = '#3d5a80'; c.lineWidth = 3; c.beginPath(); c.moveTo(h.x, h.y); c.lineTo(f.zip.x, f.zip.y); c.stroke();
        c.fillStyle = '#9fd4ff'; c.beginPath(); c.arc(f.zip.x, f.zip.y, 6, 0, TAU); c.fill();
      }
      const a = f.action;
      if (a && a.move.stretch && a.tip && a.t >= a.move.windup && a.t < a.move.windup + a.move.active + a.move.recover) {
        // Rubber's arm is a real elastic: it overshoots the target, wobbles, then snaps back
        const mv = a.move, h = f.hand(), sh = f.pts[P.NECK];
        const tt = a.t - mv.windup;
        let e, wob;
        if (tt < mv.active) { const k = tt / mv.active; e = 1 - Math.exp(-6 * k) * Math.cos(k * 9); wob = (1 - k) * 0.6 + 0.4; }
        else { const k = (tt - mv.active) / mv.recover; e = (1 - k) * (1 - k) * (1 + 0.18 * Math.sin(k * 14)); wob = 1 - k; }
        const fxp = h.x + (a.tip.x - h.x) * e, fyp = h.y + (a.tip.y - h.y) * e;
        const dx = fxp - sh.x, dy = fyp - sh.y, L = Math.hypot(dx, dy) || 1;
        const bend = Math.sin(tt * 38) * 16 * wob * Math.min(1, L / 120);
        const cx = (sh.x + fxp) / 2 - dy / L * bend, cy = (sh.y + 6 + fyp) / 2 + dx / L * bend;
        c.strokeStyle = '#ffb3c7'; c.lineWidth = 9 * f.s * clamp(1.25 - L / 320, 0.55, 1); c.lineCap = 'round';   // thins as it stretches
        c.beginPath(); c.moveTo(sh.x, sh.y + 6); c.quadraticCurveTo(cx, cy, fxp, fyp); c.stroke();
        c.fillStyle = '#ffb3c7'; c.beginPath(); c.arc(fxp, fyp, 11 * f.s, 0, TAU); c.fill();
      }
    }
    for (const pd of pads) drawBouncePad(c, pd);
    for (const g of grasps) {
      const rise = Math.min(1, g.t * 7), out = g.t > g.dur ? Math.max(0, 1 - (g.t - g.dur) / 0.3) : 1;
      const t = g.target, x = t.alive ? t.root.x : g.x, gy = g.y;
      c.globalAlpha = out;
      // a pool of shadow under the foe
      const pg = c.createRadialGradient(x, gy, 0, x, gy, 56);
      pg.addColorStop(0, 'rgba(10,6,20,0.95)'); pg.addColorStop(0.7, 'rgba(43,33,64,0.55)'); pg.addColorStop(1, 'rgba(43,33,64,0)');
      c.fillStyle = pg; c.beginPath(); c.ellipse(x, gy + 1, 56, 10, 0, 0, TAU); c.fill();
      c.globalCompositeOperation = 'lighter'; Glow.draw(c, '#6b4fb0', x, gy - 30, 70, 0.35 * out); c.globalCompositeOperation = 'source-over';
      for (const side of [-1, 1]) drawShadowHand(c, x + side * 24, gy, side, rise, time + side);
      c.globalAlpha = 1;
    }
    for (const e of enemies) if (e.engulf && e.alive) {
      const q = e.center(), r = 58 * e.s + Math.sin(time * 6) * 3;
      c.globalCompositeOperation = 'lighter'; Glow.draw(c, '#1f9e5a', q.x, q.y, r * 1.4, 0.4); c.globalCompositeOperation = 'source-over';
      c.fillStyle = 'rgba(141,252,154,0.28)'; c.strokeStyle = 'rgba(200,255,210,0.9)'; c.lineWidth = 2.5;
      c.beginPath(); c.ellipse(q.x, q.y, r, r * 1.08, 0, 0, TAU); c.fill(); c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.8)'; c.beginPath(); c.ellipse(q.x - r * 0.4, q.y - r * 0.5, r * 0.16, r * 0.08, -0.6, 0, TAU); c.fill();
    }
    for (const l of lavas) {
      const isl = l.isl, a = Math.min(1, l.t * 6, (l.dur - l.t) * 3);
      c.globalCompositeOperation = 'lighter';
      for (let x = isl.left + 20; x < isl.right; x += 46) Glow.draw(c, '#ff5a1f', x, isl.top - 2, 46, 0.5 * a);
      c.globalCompositeOperation = 'source-over';
      const g = c.createLinearGradient(0, isl.top - 6, 0, isl.top + 12);
      g.addColorStop(0, rgba('#ffd26a', 0.95 * a)); g.addColorStop(0.5, rgba('#ff6a2a', 0.9 * a)); g.addColorStop(1, rgba('#8a1f0a', 0));
      c.fillStyle = g;
      c.beginPath(); c.moveTo(isl.left, isl.top + 12);
      for (let x = isl.left; x <= isl.right; x += 12) c.lineTo(x, isl.top - 3 - Math.sin(x * 0.07 + time * 6) * 3);
      c.lineTo(isl.right, isl.top + 12); c.closePath(); c.fill();
    }
    for (const k of coils) {
      const a = Math.min(1, (k.dur - k.t) * 3), x = k.x, y = k.y;
      c.globalAlpha = a;
      c.fillStyle = '#20343c'; c.fillRect(x - 12, y - 10, 24, 10);
      c.fillStyle = '#3b5b66'; c.fillRect(x - 5, y - 62, 10, 54);
      c.strokeStyle = '#7affea'; c.lineWidth = 3;
      for (let i = 0; i < 5; i++) { c.beginPath(); c.ellipse(x, y - 18 - i * 10, 11, 3.5, 0, 0, TAU); c.stroke(); }
      c.globalCompositeOperation = 'lighter'; Glow.draw(c, '#1aa6c4', x, y - 70, 40 + Math.sin(time * 20) * 6, 0.9); c.globalCompositeOperation = 'source-over';
      c.fillStyle = '#dffffa'; c.beginPath(); c.arc(x, y - 70, 8, 0, TAU); c.fill();
      c.globalAlpha = 1;
    }
    for (const L of links) {
      const pts = L.foes.map(e => e.center());
      c.strokeStyle = rgba('#b8f5ff', 0.7); c.lineWidth = 3; c.setLineDash([10, 8]); c.lineDashOffset = -time * 60;
      c.beginPath(); pts.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y))); c.stroke(); c.setLineDash([]);
      for (const q of pts) { c.globalCompositeOperation = 'lighter'; Glow.draw(c, '#4aa9c9', q.x, q.y, 34, 0.6); c.globalCompositeOperation = 'source-over'; }
    }
    for (const pn of pianos) {
      if (!pn.landed && pn.ground != null) { c.fillStyle = 'rgba(20,34,52,0.16)'; const k = clamp(1 - (pn.ground - pn.y) / 900, 0.2, 1); c.beginPath(); c.ellipse(pn.x, pn.ground, 80 * k, 9 * k, 0, 0, TAU); c.fill(); }
      if (pn.landed) {
        const a = clamp(1 - (pn.t - 1.1) / 0.5, 0, 1);
        for (const d of pn.debris || []) { c.save(); c.globalAlpha = a; c.translate(d.x, d.y); c.rotate(d.rot); drawPianoPart(c, d.part); c.restore(); }
        continue;
      }
      c.save(); c.translate(pn.x, pn.y); c.rotate(pn.rot);
      drawPiano(c);
      c.restore();
    }
  }
  // a side-on grand piano, origin at the floor under its centre; every part overlaps the
  // part it hangs from so the silhouette reads as one solid instrument
  // the piano is a set of parts; each draws around its own centre (cx, cy in piano space)
  const P_BODY = '#17151f', P_LID = '#2a2636', P_GOLD = '#d9b25a';
  const PIANO_PARTS = [
    { cx: -66, cy: -22, w: 1.0, draw(c) { c.fillStyle = P_BODY; c.beginPath(); c.moveTo(-73, -38); c.lineTo(-59, -38); c.lineTo(-61, -6); c.lineTo(-71, -6); c.closePath(); c.fill(); c.fillStyle = P_GOLD; c.beginPath(); c.arc(-66, -4, 4, 0, TAU); c.fill(); } },
    { cx: 66, cy: -22, w: 1.0, draw(c) { c.fillStyle = P_BODY; c.beginPath(); c.moveTo(59, -38); c.lineTo(73, -38); c.lineTo(71, -6); c.lineTo(61, -6); c.closePath(); c.fill(); c.fillStyle = P_GOLD; c.beginPath(); c.arc(66, -4, 4, 0, TAU); c.fill(); } },
    { cx: -20, cy: -22, w: 1.0, draw(c) { c.fillStyle = P_BODY; c.beginPath(); c.moveTo(-34, -38); c.lineTo(-28, -38); c.lineTo(-26, -12); c.lineTo(-14, -12); c.lineTo(-12, -38); c.lineTo(-6, -38); c.lineTo(-8, -6); c.lineTo(-32, -6); c.closePath(); c.fill(); c.fillStyle = P_GOLD; c.fillRect(-29, -8, 4, 3); c.fillRect(-22, -8, 4, 3); c.fillRect(-15, -8, 4, 3); } },
    { cx: 12, cy: -90, w: 0.6, draw(c) { c.fillStyle = P_LID; c.beginPath(); c.moveTo(-70, -62); c.lineTo(84, -120); c.quadraticCurveTo(96, -122, 95, -110); c.lineTo(-58, -62); c.closePath(); c.fill(); } },
    { cx: 34, cy: -80, w: 1.4, draw(c) { c.fillStyle = P_BODY; c.fillRect(32, -100, 4, 40); } },
    { cx: -66, cy: -72, w: 1.3, draw(c) { c.fillStyle = P_BODY; c.beginPath(); c.moveTo(-74, -61); c.lineTo(-64, -84); c.lineTo(-58, -84); c.lineTo(-66, -61); c.closePath(); c.fill(); } },
    { cx: 5, cy: -49, w: 0.35, draw(c) {
      const g = c.createLinearGradient(0, -64, 0, -34); g.addColorStop(0, '#2e2a3a'); g.addColorStop(1, '#100f16');
      c.fillStyle = g; c.beginPath(); c.moveTo(-82, -64); c.lineTo(62, -64); c.bezierCurveTo(90, -64, 96, -54, 92, -44); c.quadraticCurveTo(88, -34, 72, -34); c.lineTo(-82, -34); c.closePath(); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.14)'; c.fillRect(-80, -62, 140, 2); c.fillStyle = P_GOLD; c.fillRect(-80, -39, 150, 1.4);
    } },
    { cx: -91, cy: -47, w: 1.2, draw(c) { c.fillStyle = P_BODY; c.fillRect(-104, -54, 26, 14); c.fillStyle = '#f6f2e8'; c.fillRect(-102, -52, 20, 6); c.fillStyle = '#0b0a10'; for (let k = 0; k < 4; k++) c.fillRect(-100 + k * 5, -52, 2.2, 3.6); } },
  ];
  const PIANO_SCALE = 1.15;
  // a whole grand piano, origin at the floor under its centre
  function drawPiano(c) {
    c.save(); c.scale(PIANO_SCALE, PIANO_SCALE);
    // back to front: legs and lyre, lid and stick, stand, case, keyboard
    for (const i of [0, 1, 2, 3, 4, 5, 6, 7]) PIANO_PARTS[i].draw(c);
    c.restore();
  }
  // one loose piece, drawn about its own centre
  function drawPianoPart(c, part) {
    c.save(); c.scale(PIANO_SCALE, PIANO_SCALE); c.translate(-part.cx, -part.cy); part.draw(c); c.restore();
  }




  function drawSpecials(c) {
    drawGeysers(c);
    drawNewPowers(c);
    drawGlitch(c);
    for (const d of dragons) drawDragon(c, d);
    for (const e of eruptions) {
      if (e.done) continue;
      // ground crack glows brighter just before the pillar bursts
      const k = 1 - clamp(e.t / Math.max(0.05, e.warn), 0, 1);
      c.globalCompositeOperation = 'lighter';
      Glow.draw(c, '#ff6a2a', e.x, e.y - 4, 30 + k * 30, 0.35 + k * 0.5);
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = rgba('#ffb347', 0.5 + k * 0.5);
      c.beginPath(); c.ellipse(e.x, e.y - 2, 14 + k * 26, 3, 0, 0, TAU); c.fill();
    }
    for (const w of walls) drawPrismWall(c, w);
    for (const m of mines) {
      const armed = m.t >= m.arm;
      c.fillStyle = '#2fb0a8';
      c.beginPath(); c.moveTo(m.x - 12, m.y); c.lineTo(m.x - 8, m.y - 12); c.lineTo(m.x, m.y - 18); c.lineTo(m.x + 9, m.y - 11); c.lineTo(m.x + 12, m.y); c.closePath(); c.fill();
      c.fillStyle = '#9ff0e8';
      c.beginPath(); c.moveTo(m.x - 8, m.y - 12); c.lineTo(m.x, m.y - 18); c.lineTo(m.x + 2, m.y - 6); c.closePath(); c.fill();
      if (armed) { c.globalCompositeOperation = 'lighter'; Glow.draw(c, '#9ff0e8', m.x, m.y - 9, 16, 0.4 + 0.4 * Math.abs(Math.sin(time * 6))); c.globalCompositeOperation = 'source-over'; }
    }
    for (const r of resonances) {
      if (!r.target.alive) continue;
      const tc = r.target.center(), k = r.t / r.max;
      c.strokeStyle = rgba('#ffc6a8', 0.9 - k * 0.5); c.lineWidth = 2.5;
      for (let i = 0; i < 2; i++) { c.beginPath(); c.arc(tc.x, tc.y, 22 + (k * 50 + i * 18) % 60, 0, TAU); c.stroke(); }
    }
    const fighters = player ? enemies.concat([player]) : enemies;
    for (const f of fighters) {
      if (!f.orbit) continue;
      const o = f.orbit, cc = f.center();
      for (let k = 0; k < o.mv.n; k++) {
        const a = o.a + k * TAU / o.mv.n, sx = cc.x + Math.cos(a) * o.mv.orbitR, sy = cc.y + Math.sin(a) * o.mv.orbitR * 0.8;
        c.globalCompositeOperation = 'lighter'; Glow.draw(c, '#ff8ad8', sx, sy, 22, 0.8); c.globalCompositeOperation = 'source-over';
        c.save(); c.translate(sx, sy); c.rotate(time * 6 + k);
        c.fillStyle = '#ffe6f7'; c.beginPath();
        for (let i = 0; i < 10; i++) { const b = i / 10 * TAU, rr = i % 2 ? 5 : 12; c.lineTo(Math.cos(b) * rr, Math.sin(b) * rr); }
        c.closePath(); c.fill(); c.restore();
      }
    }
  }

  function updateStrikes(dt) {
    for (const s of strikes) {
      s.t -= dt;
      if (s.t > 0) { if (s.target && s.target.alive) s.x = lerp(s.x, s.target.center().x, 0.2); continue; }
      s.done = true;
      const t = s.target;
      const tx = t ? t.center().x + (s.owner.isPlayer ? 0 : rand(-30, 30)) : s.x;
      const ty = t ? t.center().y : s.y;
      if (s.mv.style === 'sun') { fx.add({ kind: 'beam', x: tx, y: ty + 70, color: '#ffe48a', size: 34, life: 0.5 }); Sfx.beam(); }
      else if (s.mv.style === 'meteor') { fx.chunks(tx, ty, '#7a4a6e', 18, 520, 10); fx.ring(tx, ty, '#ff8ad8', 120, 0.45, 12); fx.burst(tx, ty, '#ffb36b', 24, 360); Sfx.boom(1); }
      else if (s.mv.style === 'beam') { const SE = ELEMENT_BY_ID[s.el] || NEUTRAL; fx.add({ kind: 'beam', x: tx, y: ty + 70, color: SE.color, size: 30, life: 0.45 }); fx.ring(tx, ty, SE.color, 90, 0.4, 8); Sfx.beam(); }
      else { fx.arc(tx + rand(-60, 60), -80, tx, ty, '#a77bff', 0.35); fx.arc(tx + rand(-40, 40), -80, tx, ty, '#fff27a', 0.25); Sfx.zap(); }
      fx.burst(tx, ty, s.mv.style === 'sun' ? '#fff3b0' : s.mv.style === 'beam' || s.mv.style === 'meteor' && s.el !== 'arcane' ? (ELEMENT_BY_ID[s.el] || NEUTRAL).color : '#fff27a', 22, 320);
      shake = Math.max(shake, 7);
      for (const o of opponents(s.owner)) {
        if (!o.alive || blocked(o)) continue;
        const c = o.center();
        if (Math.abs(c.x - tx) < 48 * o.s && c.y < ty + 120) applyHit(s.owner, o, { mv: s.mv, el: s.el, dmg: s.mv.dmg, knock: s.mv.knock, lift: s.mv.lift, dirX: Math.sign(c.x - tx) || 1, dirY: 0.5, idx: P.HEAD, px: c.x, py: c.y });
      }
    }
    strikes = strikes.filter(s => !s.done);
  }

  /* --------------------------------------------------------- pickups */
  const PICKUPS = { heal: { color: '#ff7a8a' }, power: { color: '#62b6ff' }, essence: { color: '#ffd76a' } };
  function spawnPickup() {
    const r = Math.random();
    const type = r < 0.45 ? 'heal' : r < 0.72 ? 'power' : 'essence';
    const isl = pick(islands);
    pickups.push({ type, isl, ox: rand(-isl.w * 0.35, isl.w * 0.35), oy: -rand(130, 200), x: isl.x, y: isl.top - 150, t: rand(0, 6), life: 12, dead: false });
  }
  function collectPickup(p) {
    if (p.dead || !player || !player.alive) return;
    p.dead = true;
    const def = PICKUPS[p.type];
    fx.burst(p.x, p.y, def.color, 24, 300);
    fx.ring(p.x, p.y, def.color, 70, 0.4);
    Sfx.pickup();
    if (p.type === 'heal') heal(player, player.maxHp * 0.25);
    else if (p.type === 'power') { for (const k in player.cds) player.cds[k] = 0; fx.text(p.x, p.y - 30, 'Spells ready!', def.color, 24); }
    else grantEssence(5, p.x, p.y - 30);
  }

  /* ---------------------------------------------------------- twists */
  // the runtime half of the stage twists (the data half is in realms.js)
  const LOWGRAV = 0.6;
  function updateTwist(dt) {
    if (!run || state !== 'play') return;
    if (run.twist === 'gale') {
      // a gust every few seconds: 1.3 s of warning arrows, then 2.4 s of wind
      const G = run.gust || (run.gust = { t: 3.5, phase: 'calm', dir: 1 });
      G.t -= dt;
      if (G.t <= 0) {
        if (G.phase === 'calm') { G.phase = 'warn'; G.t = 1.3; G.dir = (run.gustN = (run.gustN || 0) + 1) % 3 === 0 ? -G.dir : Math.random() < 0.5 ? 1 : -1; Sfx.whoosh(); }
        else if (G.phase === 'warn') { G.phase = 'blow'; G.t = 2.4; shake = Math.max(shake, 4); }
        else { G.phase = 'calm'; G.t = rand(3.2, 4.6); }
      }
      if (G.phase === 'blow') {
        for (const f of player ? enemies.concat([player]) : enemies) {
          if (!f.alive || f.decor || f.mode !== 'active') continue;
          f.root.vx += G.dir * (f.root.grounded ? 1500 : 1100) * dt / Math.max(0.6, f.weight);
        }
        if (Math.random() < dt * 60) fx.add({ x: G.dir > 0 ? view.x0 - 20 : view.x0 + view.w + 20, y: rand(view.y0 + 60, view.y0 + view.h - 120), vx: G.dir * rand(900, 1400), vy: rand(-20, 20), color: pick(['rgba(255,255,255,0.7)', realm.fog]), size: rand(2, 4), life: 1.4 });
      }
    }
  }
  function drawTwistWorld(c) {
    if (!run) return;
    for (const e of enemies) if (e.alive && e.elite) {
      // Elite: a pulsing aura and a crown marker
      const q = e.center(), pulse = 0.5 + Math.sin(time * 5) * 0.2;
      c.globalCompositeOperation = 'lighter'; Glow.draw(c, e.accent, q.x, q.y, 120 * e.s, 0.35 * pulse); c.globalCompositeOperation = 'source-over';
    }
    const G = run.gust;
    if (run.twist === 'gale' && G && G.phase !== 'calm') {
      // big chevrons sweeping across the top of the arena in the wind's direction
      const a = G.phase === 'warn' ? 0.35 + Math.sin(time * 14) * 0.25 : 0.55;
      c.save(); c.globalAlpha = a; c.fillStyle = '#ffffff'; c.strokeStyle = 'rgba(20,18,28,0.6)'; c.lineWidth = 4; c.lineJoin = 'round';
      const y = view.y0 + 150, span = view.w, off = (time * 420 * G.dir) % 160;
      for (let x = view.x0 - 160; x < view.x0 + span + 160; x += 160) {
        const cx = x + off;
        c.beginPath(); c.moveTo(cx - G.dir * 18, y - 26); c.lineTo(cx + G.dir * 18, y); c.lineTo(cx - G.dir * 18, y + 26); c.lineTo(cx - G.dir * 2, y); c.closePath(); c.stroke(); c.fill();
      }
      c.restore();
    }
  }
  function drawTwistScreen(c) {
    if (!run || run.twist !== 'night' || !player) return;
    // Nightfall: everything dark except a pool of light around the hero (and faint glows on foes)
    const p = player.chest(), sx = p.x * cam.k + cam.ox, sy = p.y * cam.k + cam.oy, R = 260 * cam.k;
    const g = c.createRadialGradient(sx, sy, R * 0.35, sx, sy, R);
    g.addColorStop(0, 'rgba(4,6,16,0)'); g.addColorStop(1, 'rgba(4,6,16,0.86)');
    c.fillStyle = g; c.fillRect(0, 0, view.cw, view.ch);
    c.globalCompositeOperation = 'lighter';
    for (const e of enemies) if (e.alive && !e.decor) { const q = e.head(); Glow.draw(c, e.accent, q.x * cam.k + cam.ox, q.y * cam.k + cam.oy, 26 * cam.k, 0.55); }
    c.globalCompositeOperation = 'source-over';
  }

  /* ----------------------------------------------------------- waves */
  function waveCleared() {
    if (state !== 'play') return;
    if (streaming()) return;
    if ((mode === 'stage' || mode === 'rift') && waveIdx >= stageDef.waves.length - 1) { if (mode === 'rift') riftFloorCleared(); else win(); }
    else waveTimer = 0.8;
  }

  /* ---------------------------------------------------------- stage goals
     Shrine and Onslaught stages don't run on waves: the rift keeps a few foes on the field
     (drawn from the stage's pool, never more than `cap` at once) until the goal is met.
     When any goal is met the rest of the pack is purified. */
  const streaming = () => mode === 'stage' && stageDef && (stageDef.goal === 'shrine' || stageDef.goal === 'survive' || stageDef.goal === 'beacons');
  function pickBeaconIsland(avoid) {
    const pc = player ? player.center() : { x: W / 2, y: H / 2 };
    const cands = islands.filter(i => i !== avoid);
    cands.sort((a, b) => Math.hypot(b.x - pc.x, b.top - pc.y) - Math.hypot(a.x - pc.x, a.top - pc.y));
    return cands[0] || islands[0];
  }
  function initGoal() {
    const G = run.goal = { kind: stageDef.goal, k: 0, t: stageDef.time || 0, spawnT: 1.4, drawn: 0, contested: false, inside: false, lit: 0, need: stageDef.need || 1 };
    if (G.kind === 'shrine') {
      // the shrine stands on the broadest island the hero doesn't start on
      const isl = islands.slice(1).sort((a, b) => b.w - a.w)[0] || islands[0];
      G.isl = isl; G.ox = 0; G.r = Math.min(150, isl.w * 0.42);
    } else if (G.kind === 'beacons') {
      G.isl = pickBeaconIsland(islands[0]);
      G.ox = 0; G.r = 76;
    }
  }
  function goalTick(dt) {
    const G = run.goal, D = stageDef;
    // keep the field stocked; Onslaught tightens as its timer runs down
    const cap = D.cap + (G.kind === 'survive' && G.t < D.time * 0.5 ? 1 : 0);
    G.spawnT -= dt;
    if (G.spawnT <= 0 && aliveEnemies().length + spawns.length < cap) {
      const spec = Object.assign({}, D.pool[G.drawn++ % D.pool.length]);
      queueSpawnWave([spec]);
      G.spawnT = G.kind === 'survive' ? lerp(1.2, 2.6, G.t / D.time) : G.kind === 'beacons' ? 2.2 : 2.4;
    }
    if (G.kind === 'survive') {
      G.t -= dt;
      if (G.t <= 0) goalWon('Onslaught held');
      return;
    }
    if (G.kind === 'beacons') {
      const bx = G.isl.x + G.ox, by = G.isl.top - 52;
      if (player && player.alive) {
        const pc = player.center();
        if (dist(pc.x, pc.y, bx, by) < G.r) {
          // Sanctum Pulse: igniting a Spirit Beacon blasts & breaks nearby foes and boosts the hero upward
          G.lit = (G.lit || 0) + 1;
          G.k = Math.min(1, G.lit / Math.max(1, D.need));
          fx.ring(bx, by, '#2ef2b8', 240, 0.5, 9);
          fx.sigil(bx, by, '#ffe89a', 96, 0.55);
          fx.stars(bx, by, '#fff3c4', 10, 380);
          fx.text(bx, by - 78, `BEACON ${G.lit}/${D.need}`, '#2ef2b8', 24, { dur: 1 });
          Sfx.unlock(); shake = Math.max(shake, 8);
          gainEnergy(player, 14); gainBond(player, 14);
          // buoyant Spirit Updraft launch
          for (const pt of player.pts) pt.oy = Math.max(pt.oy, pt.y + 8.5);
          for (const e of aliveEnemies()) {
            const ec = e.center(), d = dist(bx, by, ec.x, ec.y);
            if (d < 340) {
              const dx = (ec.x - bx) / (d || 1), dy = (ec.y - by) / (d || 1);
              applyHit(player, e, { mv: null, el: player.el, dmg: 16, knock: 420, lift: 0.45, dirX: dx, dirY: dy, idx: P.PELVIS, px: ec.x, py: ec.y, brk: 2.4, noGain: true });
            }
          }
          if (G.lit >= D.need) { goalWon('Beacons ignited'); return; }
          G.isl = pickBeaconIsland(G.isl);
          G.ox = clamp((G.lit % 2 ? 1 : -1) * Math.min(48, G.isl.w * 0.16), -G.isl.w * 0.25, G.isl.w * 0.25);
        }
      }
      return;
    }
    // shrine: fill while the hero stands in the circle, slowed while a foe stands in it too
    const sx = G.isl.x + G.ox, sy = G.isl.top;
    const inCircle = f => Math.abs(f.root.x - sx) < G.r && f.root.y > sy - 160 && f.root.y < sy + 20;
    G.inside = player && player.alive && inCircle(player);
    G.contested = G.inside && aliveEnemies().some(inCircle);
    // purifying takes 25% less time than the stage lists (about 14-21 s in the circle), and a foe in the circle only slows it by 70%
    const need = D.need * 0.75;
    if (G.inside) G.k = Math.min(1, G.k + dt / need * (G.contested ? 0.3 : 1));
    else G.k = Math.max(0, G.k - dt / (need * 6));   // a slow drain while it's left alone
    if (G.k >= 1) goalWon('Shrine purified');
  }
  function goalWon(text) {
    if (state !== 'play') return;
    hooks.onToast && hooks.onToast(text, true);
    // the rest of the pack is purified with the goal
    for (const e of aliveEnemies()) { const c = e.center(); fx.burst(c.x, c.y, '#fff3c4', 18, 320); kill(e, player, 0, -260, P.PELVIS); }
    spawns = [];
    if (run.goal && (run.goal.kind === 'shrine' || run.goal.kind === 'beacons')) { const sx = run.goal.isl.x + run.goal.ox, sy = run.goal.isl.top; fx.ring(sx, sy - 40, '#fff3c4', 260, 0.6, 10); shake = Math.max(shake, 10); }
    win();
  }
  function drawShrine(c) {
    const G = run && run.goal;
    if (!G || (G.kind !== 'shrine' && G.kind !== 'beacons')) return;
    if (G.kind === 'beacons') {
      const bx = G.isl.x + G.ox, by = G.isl.top - 54 + Math.sin(time * 4.5) * 6;
      const col = '#2ef2b8', gold = '#ffe68a';
      c.save();
      c.globalCompositeOperation = 'lighter';
      Glow.draw(c, col, bx, by, 54 + Math.sin(time * 6) * 8, 0.65);
      // pulsing updraft ring on the island top
      const u = (time * 0.9) % 1;
      c.strokeStyle = rgba(col, (1 - u) * 0.7); c.lineWidth = 2.6;
      c.beginPath(); c.ellipse(bx, G.isl.top - 4 - u * 44, 38 * (0.7 + u * 0.5), 8, 0, 0, TAU); c.stroke();
      // rotating outer rune ring around the floating Spirit Beacon
      c.strokeStyle = rgba(gold, 0.85); c.lineWidth = 2.4;
      for (let i = 0; i < 3; i++) { const a = time * 2.2 + i * TAU / 3; c.beginPath(); c.arc(bx, by, 26, a, a + 1.25); c.stroke(); }
      c.restore();
      // floating sanctuary lantern crystal
      c.save(); c.translate(bx, by);
      c.fillStyle = '#537e8f'; c.fillRect(-10, 14, 20, 5);
      c.fillStyle = col;
      c.beginPath(); c.moveTo(0, -22); c.lineTo(13, 0); c.lineTo(0, 16); c.lineTo(-13, 0); c.closePath(); c.fill();
      c.fillStyle = '#e8fff7';
      c.beginPath(); c.moveTo(0, -14); c.lineTo(6, -1); c.lineTo(0, 9); c.lineTo(-6, -1); c.closePath(); c.fill();
      c.restore();
      return;
    }
    const sx = G.isl.x + G.ox, sy = G.isl.top;
    const col = G.contested ? '#ff6b6b' : mixHex('#2ef2b8', '#fff0b8', G.k);
    c.save();
    // sanctuary circle on the ground, sweeping round as it purifies
    c.globalCompositeOperation = 'lighter';
    const pulse = 0.65 + Math.sin(time * 4) * 0.15;
    c.strokeStyle = rgba(col, 0.32 * pulse); c.lineWidth = 3;
    c.beginPath(); c.ellipse(sx, sy - 2, G.r, G.r * 0.16, 0, 0, TAU); c.stroke();
    c.strokeStyle = rgba(col, 0.95); c.lineWidth = 5;
    c.beginPath(); c.ellipse(sx, sy - 2, G.r, G.r * 0.16, 0, -Math.PI / 2, -Math.PI / 2 + TAU * G.k); c.stroke();
    // rising pillar of spirit light as the shrine purifies
    const h = 72 + G.k * 340, gr = c.createLinearGradient(0, sy - h, 0, sy);
    gr.addColorStop(0, rgba(col, 0)); gr.addColorStop(1, rgba(col, 0.18 + G.k * 0.24 + (G.inside ? 0.08 : 0)));
    c.fillStyle = gr; c.fillRect(sx - G.r * 0.68, sy - h, G.r * 1.36, h);
    for (let i = 0; i < 4; i++) {
      const a = time * 1.7 + i * TAU / 4, px = sx + Math.cos(a) * G.r * 0.82, py = sy - 8 + Math.sin(a) * G.r * 0.14;
      Glow.draw(c, col, px, py - 16 - G.k * 36, 15, 0.65);
    }
    c.restore();

    // upgraded Spirit Sanctum Shrine: stepped temple plinth, twin carved pillars, top lintel & floating crystal
    const bob = Math.sin(time * 3.8) * 4;
    const cryY = sy - 46 - G.k * 10 + bob;
    c.save();
    // stepped stone plinth (harmonious slate-teal, zero harsh black)
    c.fillStyle = '#486375'; c.fillRect(sx - 28, sy - 7, 56, 7);
    c.fillStyle = '#628296'; c.fillRect(sx - 26, sy - 8, 52, 2);
    c.fillStyle = '#537082'; c.fillRect(sx - 20, sy - 14, 40, 7);
    c.fillStyle = '#7396ab'; c.fillRect(sx - 18, sy - 15, 36, 2);
    // twin slender torii pillars & carved spirit arch lintel
    c.fillStyle = '#4f6b7d';
    c.fillRect(sx - 18, sy - 58, 6, 44);
    c.fillRect(sx + 12, sy - 58, 6, 44);
    c.fillStyle = '#6c8da3';
    c.fillRect(sx - 18, sy - 58, 2, 44);
    c.fillRect(sx + 12, sy - 58, 2, 44);
    // top curved sanctuary beam with gold-jade trim
    c.fillStyle = '#425b6c'; c.fillRect(sx - 26, sy - 64, 52, 6);
    c.fillStyle = '#7ea3ba'; c.fillRect(sx - 28, sy - 67, 56, 4);
    c.fillStyle = col; c.fillRect(sx - 20, sy - 60, 40, 2);
    // levitating faceted Spirit Crystal at the heart of the shrine
    c.globalCompositeOperation = 'lighter';
    Glow.draw(c, col, sx, cryY, 26 + G.k * 18, 0.85);
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = col;
    c.beginPath(); c.moveTo(sx, cryY - 14); c.lineTo(sx + 9, cryY); c.lineTo(sx, cryY + 12); c.lineTo(sx - 9, cryY); c.closePath(); c.fill();
    c.fillStyle = '#ffffff';
    c.beginPath(); c.moveTo(sx, cryY - 9); c.lineTo(sx + 4, cryY - 1); c.lineTo(sx, cryY + 6); c.lineTo(sx - 4, cryY - 1); c.closePath(); c.fill();
    c.restore();
  }
  // the Shaman's tether while it channels, and the Stalker's lunge line during its wind-up
  // first sighting of a foe type: a small bobbing NEW tag over its head (no toast)
  function drawNewTag(c, e, left) {
    const h = e.head(), a = Math.min(1, left * 2), y = h.y - 86 * e.s + Math.sin(time * 6) * 3;
    c.save();
    c.globalAlpha = a;
    c.fillStyle = '#16121f'; c.fillRect(h.x - 22, y - 9, 44, 18);
    c.fillStyle = '#ffd34a'; c.fillRect(h.x - 22, y - 9, 44, 2); c.fillRect(h.x - 2, y + 9, 4, 5);
    if (typeof PixelFont !== 'undefined') PixelFont.draw(c, 'NEW', h.x, y, 9, '#ffd34a');
    else { c.font = '800 13px Oxanium, Rubik, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffd34a'; c.fillText('NEW', h.x, y + 1); }
    c.restore();
  }
  // a Spirit-Touched Hollow: a wisp of its spirit circling above its head, and while the lance
  // charges, a glowing orb in the hand and a dashed aim line so the shot is readable
  function drawSpiritTouch(c, e, col) {
    const h = e.head(), t = time * 3 + (e.root.x % 7);
    const wx = h.x + Math.cos(t) * 14 * e.s, wy = h.y - 30 * e.s + Math.sin(t * 1.3) * 4;
    c.save(); c.globalCompositeOperation = 'lighter';
    Glow.draw(c, col, wx, wy, 16, 0.7);
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = col; c.fillRect(Math.round(wx) - 3, Math.round(wy) - 3, 6, 6);
    c.fillStyle = '#ffffff'; c.fillRect(Math.round(wx) - 1, Math.round(wy) - 1, 2, 2);
    const A = e.action;
    if (A && A.move && A.move.id === 'spirit_lance' && !A.fired) {
      const k = Math.min(1, A.t / A.move.windup), hd = e.hand(), a = e.aim;
      c.globalCompositeOperation = 'lighter';
      Glow.draw(c, col, hd.x, hd.y, 12 + 26 * k, 0.5 + 0.4 * k);
      c.globalCompositeOperation = 'source-over';
      c.strokeStyle = col; c.globalAlpha = 0.25 + 0.5 * k; c.lineWidth = 2; c.setLineDash([10, 8]);
      c.beginPath(); c.moveTo(hd.x, hd.y); c.lineTo(hd.x + Math.cos(a) * 520, hd.y + Math.sin(a) * 520); c.stroke();
      c.setLineDash([]);
    }
    c.restore();
  }
  // Scorch: a small, faint flame flickers on a burning body and shrinks as the burn runs out
  function drawBurning(c) {
    if (typeof Spells === 'undefined' || !Spells.fire) return;
    const list = player ? enemies.concat([player]) : enemies;
    for (const f of list) {
      if (!f.alive || f.decor || f.veil || !(f.status.burn > 0)) continue;
      if (f._fireSeed == null) f._fireSeed = (drawBurning.n = (drawBurning.n || 0) + 1) * 2.3;
      const k = Math.min(1, f.status.burn / 2) * (f.s || 1), q = f.pts[P.PELVIS], n = f.pts[P.NECK];
      Spells.fire(c, (q.x + n.x) / 2, (q.y + n.y) / 2 + 4, { h: 16 * k + 6, w: 8 * k + 3, n: 2, t: time, seed: f._fireSeed, licks: 0, a: 0.45, glow: false });
    }
  }
  function drawRoleTells(c) {
    for (const e of enemies) {
      if (!e.alive || e.decor || !e.ai) continue;
      const R = e.ai.rite, col = AURA[e.el] || '#d8c8ff';
      if (e.newTagT && time < e.newTagT && !e.veil) drawNewTag(c, e, e.newTagT - time);
      if (e.spiritTouched && !e.veil) drawSpiritTouch(c, e, col);
      if (e.kind === 'shaman') {
        // soul chains to the linked packmates
        const h = e.hand();
        c.save(); c.globalCompositeOperation = 'lighter';
        for (const o of enemies) {
          if (o.boundBy !== e || !o.alive) continue;
          const t = o.center();
          c.strokeStyle = rgba(col, 0.35 + Math.sin(time * 6) * 0.1); c.lineWidth = 3; c.setLineDash([6, 7]); c.lineDashOffset = -time * 50;
          c.beginPath(); c.moveTo(h.x, h.y); c.quadraticCurveTo((h.x + t.x) / 2, Math.min(h.y, t.y) - 60, t.x, t.y); c.stroke();
          c.setLineDash([]); c.fillStyle = rgba(col, 0.6); c.beginPath(); c.arc(t.x, t.y - 4, 5, 0, TAU); c.fill();
        }
        if (R && R.raise) {
          const x = R.raise.isl.x + R.raise.ox, y = R.raise.isl.top, hd = e.head();
          c.strokeStyle = rgba(col, 0.9); c.lineWidth = 4;
          c.beginPath(); c.arc(hd.x, hd.y - 44 * e.s, 13, -Math.PI / 2, -Math.PI / 2 + TAU * R.raise.k); c.stroke();
          c.save(); c.translate(x, y - 2); c.scale(1, 0.3); c.strokeStyle = rgba(col, 0.4 + R.raise.k * 0.5); c.lineWidth = 5;
          c.beginPath(); c.arc(0, 0, 60, 0, TAU * R.raise.k); c.stroke(); c.restore();
        }
        c.restore();
      }
      if (e.kind === 'flyer' && e.ai.fly && e.ai.fly.mode === 'tele') {
        const F = e.ai.fly, cc = e.center(), k = Math.min(1, F.t / 0.6), L = Math.hypot(F.tx - cc.x, F.ty - cc.y) + 160, a = Math.atan2(F.ty - cc.y, F.tx - cc.x);
        c.save(); c.strokeStyle = rgba('#ff4d5e', 0.25 + k * 0.6); c.lineWidth = 2 + k * 7; c.lineCap = 'round'; c.setLineDash([18, 10]);
        c.beginPath(); c.moveTo(cc.x, cc.y); c.lineTo(cc.x + Math.cos(a) * L, cc.y + Math.sin(a) * L); c.stroke(); c.restore();
      }
      if (e.kind === 'mite' && e.fuse > 0 && e.alive) {
        const cc = e.center(), blink = Math.sin(time * (30 - e.fuse * 18)) > 0;
        c.save(); c.globalCompositeOperation = 'lighter';
        c.strokeStyle = rgba(blink ? '#ffdd66' : '#ff5a3a', 0.8); c.lineWidth = 3;
        c.beginPath(); c.arc(cc.x, cc.y, 160, 0, TAU); c.stroke();
        c.fillStyle = rgba('#ff5a3a', 0.08); c.fill(); c.restore();
      }
      if (e.kind === 'stalker' && e.alive && e.veil < 0.5) {
        // the faint tell of a veiled Shade: its mask's seam smoulders red, flickering
        const hd = e.head();
        c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = rgba('#ff4d5e', 0.35 + Math.sin(time * 3 + e.root.x) * 0.15);
        const fl = Math.sin(time * 11 + e.root.x) > 0 ? 1 : 0;
        c.fillRect(hd.x - 1 + fl, hd.y - 9, 3, 7); c.fillRect(hd.x + fl, hd.y - 2, 3, 9); c.restore();
      }
      const A = e.action;
      if (A && !A.fired && A.move.id === 'shade_lunge') {
        const k = Math.min(1, A.t / A.move.windup), cc = e.center(), L = A.move.speed * A.move.active * 1.05;
        const ex = cc.x + Math.cos(e.aim) * L, ey = cc.y + clamp(Math.sin(e.aim), -0.45, 0.45) * L;
        c.save();
        c.strokeStyle = rgba('#ff4d5e', 0.2 + k * 0.6); c.lineWidth = 2 + k * 6; c.lineCap = 'round'; c.setLineDash([16, 10]);
        c.beginPath(); c.moveTo(cc.x, cc.y); c.lineTo(ex, ey); c.stroke();
        c.restore();
      }
      if (A && !A.fired && (A.move.id === 'titan_slam' || A.move.id === 'bulwark_bash')) {
        const k = Math.min(1, A.t / (A.move.windup * (e.ai ? 1 : 1))), r = e.root;
        c.save();
        if (A.move.id === 'titan_slam') {
          // the ground glows along the island where the shockwave will run
          const isl = r.plat;
          if (isl) { c.globalCompositeOperation = 'lighter'; c.fillStyle = rgba('#ffd27a', 0.12 + k * 0.3); c.fillRect(isl.left, isl.top - 5, isl.right - isl.left, 5); }
          c.strokeStyle = rgba('#ffd27a', 0.3 + k * 0.6); c.lineWidth = 4; c.beginPath(); c.arc(r.x, r.y - 120 * e.s, 16 + k * 10, 0, TAU * k); c.stroke();
        } else {
          c.strokeStyle = rgba('#e6fbff', 0.2 + k * 0.6); c.lineWidth = 3 + k * 6; c.setLineDash([14, 9]);
          c.beginPath(); c.moveTo(r.x, r.y - 50 * e.s); c.lineTo(r.x + e.facing * 360, r.y - 50 * e.s); c.stroke();
        }
        c.restore();
      }
    }
  }

  function nextWave() {
    if (mode === 'tutorial' || mode === 'test') return;
    if (run && run.rift && run.rift.picking) return;
    if (mode === 'stage' || mode === 'rift') {
      waveIdx++;
      const wv = stageDef.waves[waveIdx];
      if (wv.some(sp => sp.rogue)) wv.filter(sp => sp.rogue).forEach(sp => spawnRival(sp.rogue));
      queueSpawnWave(wv.filter(sp => !sp.rogue));
      hooks.onWave && hooks.onWave(waveIdx, stageDef.waves.length, stageDef.boss && waveIdx === stageDef.waves.length - 1);
    } else {
      const w = endlessWave(run.kills, endlessWaveNo++);
      if (w.realm !== realmIdx) {
        setRealm(w.realm);
        buildArena(ARENAS[w.realm % ARENAS.length], 200 + w.realm);
        const sp = spawnPoint();
        teleport(player, sp.x, sp.y - 300);
        player.invuln = 1.2;
        zones = []; waves = []; pickups = [];
        enemies = enemies.filter(e => e.alive);
        realmFlash = 1;
        hooks.onToast && hooks.onToast(REALMS[w.realm].name, true);
      }
      queueSpawnWave(w.wave);
      hooks.onWave && hooks.onWave(endlessWaveNo - 1, 0, w.wave.some(s => s.type === 'boss'));
    }
    enemies = enemies.filter(e => e.alive || (e.deadT < 5.5 && !e.gone));
  }

  function summon(boss, n) {
    const reinforcements = Array.from({ length: n }, () => ({ type: 'grunt', element: boss.el, d: boss.ai.d }));
    queueSpawnWave(reinforcements);
    fx.text(boss.head().x, boss.head().y - 90, 'Reinforcements!', boss.accent, 26, { dur: 1.4 });
  }

  function win() {
    state = 'won'; endTimer = 2.2; slowmo = Math.max(slowmo, 1.3);
    Sfx.win();
  }
  function lose(final) {
    if (state !== 'play') return;
    if (mode === 'rift' && Save.data.riftRun) { Save.data.riftRun = null; Save.save(); }
    state = 'lost'; endTimer = 2.0; slowmo = 1.2;
    Sfx.setMusicPaused(true);
    Sfx.lose();
  }

  const fmtClock = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  function finish(won) {
    Platform.gameplayStop();
    const hpRatio = Math.max(0, player.hp) / player.maxHp;
    const res = {
      mode, won, canRevive: false, hpLeft: hpRatio, r: run.r, s: run.s, kills: run.kills, ringouts: run.ringouts, bestCombo: combo.best, parries: run.parries || 0, purified: run.purified || 0, unleashes: run.unleashes || 0, breaks: run.breaks || 0,
      essence: run.essence + Math.round(run.essenceRemainder || 0), stars: 0, unlocked: null, firstClear: false, best: false,
      steps: run.steps || 0, flowBest: flow.best, flowS: flow.sCount,
    };
    const S = Save.data.stats;
    S.parries = (S.parries || 0) + res.parries; S.steps = (S.steps || 0) + res.steps; S.breaks = (S.breaks || 0) + res.breaks; S.flowS = (S.flowS || 0) + res.flowS; S.unleashes = (S.unleashes || 0) + (res.unleashes || 0);
    if (mode === 'stage' && res.won) {
      // stars: the clear, a clean fight (40% health left and no falls), and the stage's bonus (par time or purify target)
      const B = stageDef.bonus || { kind: 'time', par: 1e9 };
      const bonusMet = B.kind === 'kills' ? run.kills >= B.n : run.clock <= B.par;
      res.stars = 1 + (hpRatio >= 0.4 && run.falls === 0 ? 1 : 0) + (bonusMet ? 1 : 0);
      res.goal = stageDef.goal; res.clock = run.clock; res.bonusMet = bonusMet;
      res.bonusText = B.kind === 'kills' ? `Purify ${B.n} foes (${run.kills})` : `Clear in ${fmtClock(B.par)} (${fmtClock(run.clock)})`;
      res.cleanMet = hpRatio >= 0.4 && run.falls === 0;
      const rec = Save.recordClear(run.r, run.s, res.stars);
      res.firstClear = rec.firstClear;
      const levelNumber = run.r * STAGES_PER_REALM + run.s + 1;
      if (rec.firstClear && levelNumber % 10 === 0) Platform.happytime();
      res.bonus = Math.round((14 + run.r * 6 + (rec.firstClear ? 20 : 0) + rec.newStars * 6) * pStats.essenceMul);
      res.essence += res.bonus;
      if (rec.firstClear) res.unlocked = elementUnlockedBy(run.r, run.s);
    }
    if (mode === 'rift') {
      const R = run.rift, best = Save.data.rift;
      res.floor = R.floor; res.relics = R.relics.slice();
      res.best = R.floor > 1 && R.floor > best.best;
      if (res.best) best.best = R.floor;
      best.runs++;
      for (const id of R.relics) best.relics[id] = (best.relics[id] || 0) + 1;
      res.bestFloor = best.best;
      res.bonus = Math.round((R.floor - 1) * 15 * pStats.essenceMul);
      res.essence += res.bonus;
    }
    if (mode === 'endless') {
      res.best = run.kills > Save.data.endlessBest;
      if (res.best) Save.data.endlessBest = run.kills;
      res.bestKills = Save.data.endlessBest;
    }
    Save.data.essence += res.essence;
    Save.save();
    hooks.onEnd && hooks.onEnd(res);
  }


  function quit() {
    stopOnline();
    if (mode === 'rift' && run && run.rift) {
      // a live run is suspended exactly as it stands; a run that is already lost is gone
      Save.data.riftRun = riftCanSuspend() ? riftSnapshot() : null;
      if (Save.data.riftRun) Save.data.riftRun.run.essence = 0;   // banked just below
    }
    if (run && (state === 'play' || state === 'won' || state === 'lost')) {
      Save.data.essence += run.essence + Math.round(run.essenceRemainder || 0);
      if (mode === 'endless' && run.kills > Save.data.endlessBest) Save.data.endlessBest = run.kills;
      Save.save();
    }
    Platform.gameplayStop();
    idleScene(idleRealm());
  }

  /* ----------------------------------------------------- Rift suspend / resume
     Quitting a live Rift run (or the app going to the background) writes the whole run to the save:
     floor, seed, relics, a pending relic choice, the wave, the hero's health, energy, Bond, Steps,
     position and momentum, and every foe still standing (health, Break, boss phase, position).
     Exploit rules: only a living hero mid-fight can be suspended (never during the death beat),
     momentum is kept (a hero falling off the map is still falling when resumed), the save is
     deleted the moment it is resumed, and dying deletes it, so a run can't be rewound. */
  function riftCanSuspend() {
    return mode === 'rift' && !!run && !!run.rift && state === 'play' && !!player && player.alive && player.hp > 0 && !player.gone;
  }
  const RUN_KEYS = ['kills', 'ringouts', 'hits', 'dmgTaken', 'falls', 'clock', 'parries', 'purified', 'unleashes', 'breaks', 'steps', 'items', 'floorsCleared', 'feather', 'essence', 'essenceRemainder'];
  function riftSnapshot() {
    const R = run.rift, sd = stageDef, r = player.root, num = v => (Number.isFinite(v) ? +(+v).toFixed(2) : 0);
    const runOut = {}; for (const k of RUN_KEYS) if (run[k] !== undefined) runOut[k] = run[k];
    return JSON.parse(JSON.stringify({
      v: 1, at: Date.now(),
      rift: { floor: R.floor, seed: R.seed, relics: R.relics.slice(), picking: !!R.picking, choices: R.picking && R.choices ? R.choices.slice() : null },
      stage: { realm: sd.realm, arena: sd.arena && sd.arena.name, waves: sd.waves, d: sd.d, boss: !!sd.boss, twist: sd.twist, floor: sd.floor, rogue: !!sd.rogue },
      waveIdx, waveTimer: num(waveTimer), run: runOut,
      p: { hp: num(player.hp), energy: num(player.energy), bond: num(player.bond), steps: player.steps || 0, loadout: player.loadout.slice(), elIdx: player.elIdx || 0,
        x: num(r.x), y: num(r.y), vx: num(r.vx), vy: num(r.vy), facing: player.facing, frenzyT: num(player.spiritFrenzyT || 0) },
      foes: enemies.filter(e => e.alive && !e.gone && !e.decor && e.spec).map(e => ({
        spec: e.ai && e.ai.rival ? null : e.spec, rival: e.ai && e.ai.rival ? e.ai.rvSrc || null : null,
        hp: num(e.hp), brk: num(e.brk || 0), phase: e.ai ? e.ai.phases || 0 : 0,
        x: num(e.root.x), y: num(e.root.y), vx: num(e.root.vx), vy: num(e.root.vy), facing: e.facing,
      })).filter(o => o.spec || o.rival),
      pending: spawns.map(sp => sp.spec),
    }));
  }
  function resumeRift(snap) {
    if (!snap || snap.v !== 1 || !snap.rift || !snap.stage) return false;
    // consumed at once: whatever happens next, this save can't be loaded again
    Save.data.riftRun = null; Save.save();
    mode = 'rift'; paused = false;
    pStats = Save.playerStats();
    run = { kills: 0, ringouts: 0, hits: 0, essence: 0, essenceRemainder: 0, dmgTaken: 0, r: 0, s: 0, falls: 0 };
    run.items = (snap.run && snap.run.items) || [];
    applyItems(run.items);
    Object.assign(run, snap.run || {});
    const S0 = snap.rift;
    run.rift = { floor: S0.floor, seed: S0.seed, relics: S0.relics.slice(), mods: riftMods(S0.relics), picking: !!S0.picking, choices: S0.choices, pickT: S0.picking ? 0.5 : 0 };
    stageDef = Object.assign({}, snap.stage, { arena: arenaNamed(snap.stage.arena) || ARENAS[0] });
    run.twist = stageDef.twist || 'none';
    setRealm(stageDef.realm);
    buildArena(stageDef.arena, 7000 + S0.seed + (S0.floor > 1 ? S0.floor : 0));
    clearField();
    player = makePlayer();
    const p = snap.p;
    if (p.loadout && p.loadout.length) { player.loadout = p.loadout.slice(); player.elIdx = clamp(p.elIdx || 0, 0, p.loadout.length - 1); setPlayerElement(player, player.loadout[player.elIdx], true); }
    applyRelicStats(run.rift);
    player.hp = clamp(p.hp, 1, player.maxHp);
    player.energy = clamp(p.energy, 0, 100); player.bond = clamp(p.bond, 0, BOND_MAX);
    player.steps = Math.min(stepMax(player), p.steps || 0);
    if (p.frenzyT > 0) player.spiritFrenzyT = p.frenzyT;
    teleport(player, p.x, p.y);
    player.root.vx = p.vx; player.root.vy = p.vy; player.facing = p.facing || 1;
    player.invuln = 0.6;
    waveIdx = snap.waveIdx; waveTimer = snap.waveTimer;
    for (const fo of snap.foes || []) {
      let e;
      if (fo.rival) { spawnRival(fo.rival); e = enemies[enemies.length - 1]; teleport(e, fo.x, fo.y); }
      else e = spawnEnemyAt(fo.spec, fo.x, fo.y, true);
      if (!e) continue;
      e.hp = clamp(fo.hp, 1, e.maxHp); e.brk = fo.brk || 0;
      if (fo.phase && e.ai) e.ai.phases = fo.phase;
      e.facing = fo.facing || e.facing; e.root.vx = fo.vx || 0; e.root.vy = fo.vy || 0;
    }
    if (snap.pending && snap.pending.length) queueSpawnWave(snap.pending);
    pickupTimer = rand(9, 13);
    state = 'play';
    readyT = 0; readyN = -1;
    Platform.gameplayStart();
    hooks.onStart && hooks.onStart();
    return true;
  }
  // the app went to the background mid-run: keep a copy in case it never comes back
  function riftAutosave(hidden) {
    if (mode !== 'rift' || !run || !run.rift) return;
    if (hidden) { if (riftCanSuspend()) { Save.data.riftRun = riftSnapshot(); Save.save(); } }
    else if (state === 'play' && Save.data.riftRun) { Save.data.riftRun = null; Save.save(); }
  }

  /* --------------------------------------------------------------- AI */
  function groundAt(x, y, tol) { return islands.find(i => x >= i.left && x <= i.right && Math.abs(i.top - y) < tol); }
  function islandsTop() { let t = H; for (const i of islands) t = Math.min(t, i.top); return t; }
  function platformBelow(x, y, maxDrop, except) { return islands.filter(i => i !== except && x >= i.left && x <= i.right && i.top > y + 8 && i.top - y < maxDrop).sort((a, b) => a.top - b.top)[0]; }
  function nearestIsland(x) { return islands.slice().sort((a, b) => Math.abs(clamp(x, a.left, a.right) - x) - Math.abs(clamp(x, b.left, b.right) - x))[0]; }

  /* ---------------------------------------------- AI: reading the hero
     Foes watch what the hero does instead of only running their own script:
     - they Guard (raise an arm: much less damage and knockback from the front) or hop back
       when they see a swing winding up in reach;
     - they hop over or step around bolts flying at them;
     - they punish a whiffed swing or a shattered Ward at once;
     - only a few melee foes press in at a time (attack tokens); the rest keep their distance
       and work round to the hero's open side.
     How sharp they are scales with difficulty (d). */
  function incomingBolt(e) {
    const c = e.center();
    let best = null, bd = 1e9;
    const check = p => {
      if (!p || p.dead || p.vx == null || p.team === e.team || !p.owner || p.owner === e) return;
      const d = dist(p.x, p.y, c.x, c.y);
      if (d > 320 || d >= bd) return;
      if ((c.x - p.x) * p.vx + (c.y - p.y) * p.vy <= 0) return;   // moving away
      best = p; bd = d;
    };
    for (const p of Spells.ents) check(p);
    for (const p of projectiles) check(p);
    return best;
  }
  function meleeThreat(e) {
    const A = player && player.action;
    if (!A || A.fired) return null;
    const mv = A.move;
    const melee = mv.kind === 'melee' || (mv.kind === 'spell' && mv.type === 'melee') || mv.kind === 'slam' || mv.kind === 'nova';
    if (!melee) return null;
    const pc = player.center(), ec = e.center();
    const reach = (mv.reach || mv.radius || 160) + 90;
    if (dist(pc.x, pc.y, ec.x, ec.y) > reach) return null;
    if (mv.kind !== 'nova' && Math.sign(ec.x - pc.x) !== player.facing) return null;
    return mv;
  }
  function safeBehind(e, dir, far) { return !!groundAt(e.root.x + dir * (far || 140), e.root.y, 12); }
  function aiReact(e, dt) {
    const ai = e.ai, me = e.root;
    ai.reactT = (ai.reactT || 0) - dt;
    if (ai.reactT > 0 || e.action || !player || !player.alive || player.vanish > 0) return false;
    const skill = clamp(ai.d, 0, 1.6);
    const boss = e.kind === 'boss', rival = ai.rival;
    const pc = player.center(), ec = e.center();
    const away = Math.sign(ec.x - pc.x) || 1;
    // 1) a swing winding up in reach: guard, back off or (tamers) step out
    const mv = meleeThreat(e);
    if (mv) {
      ai.reactT = lerp(0.55, 0.22, skill / 1.6);
      const chance = (rival ? 0.4 : boss ? 0.3 : 0.16) + skill * 0.38;
      if (Math.random() > chance) return false;
      if (rival && e.steps > 0 && safeBehind(e, away, 220)) { spiritStep(e, away); return true; }
      if (!boss && me.grounded && Math.random() < 0.45 && safeBehind(e, away)) {
        e.dash = { t: 0.15, vx: away * 820, vy: -160 }; me.grounded = false; me.plat = null;
        fx.burst(me.x, me.y, '#ffffff', 6, 140, { life: 0.25 });
        return true;
      }
      e.guardT = 0.55 + skill * 0.15; e.guardDir = -away;   // faces the hero
      e.facing = -away;
      fx.ring(ec.x - away * 20, ec.y, '#e6ecff', 46, 0.2, 4);
      return true;
    }
    // 2) a bolt flying at it: jump it or sidestep
    const b = incomingBolt(e);
    if (b) {
      ai.reactT = lerp(0.6, 0.25, skill / 1.6);
      if (Math.random() > (rival ? 0.35 : 0.1) + skill * 0.3) return false;
      if (rival && e.steps > 0 && Math.random() < 0.5) { spiritStep(e, Math.sign(b.vx) || away); return true; }
      if (me.grounded && Math.abs(b.vy) < Math.abs(b.vx)) { e.jump(); ai.jumpCd = 0.4; return true; }
      e.guardT = 0.4; e.guardDir = -Math.sign(b.vx) || -away;
      return true;
    }
    // 3) punish: the hero just whiffed a swing, or their Ward shattered
    const A = player.action;
    const whiff = A && A.fired && A.t > (A.move.windup || 0) + (A.move.active || 0.1) && A.hitSet && A.hitSet.size === 0;
    if ((whiff || player.wardLock > 0.8 || player.brokenT > 0) && Math.random() < 0.25 + skill * 0.4) {
      ai.thinkT = 0; ai.reactT = 0.5;
      ai.punish = 1;
    }
    return false;
  }
  // only the nearest few melee foes press in; recomputed each frame
  function assignTokens(dt) {
    if (!player) return;
    for (const e of enemies) if (e.ai && e.ai.punish > 0) e.ai.punish -= dt;
    const k = cam.k || 1, vx0 = -cam.ox / k, vy0 = -cam.oy / k, vx1 = vx0 + view.cw / k, vy1 = vy0 + view.ch / k;
    for (const e of enemies) {
      if (!e.ai) continue;
      if (e.ai.grace > 0) e.ai.grace -= dt;
      if (e.whiffT > 0) e.whiffT -= dt;
      const c = e.root, inView = c.x > vx0 + 20 && c.x < vx1 - 20 && c.y > vy0 + 20 && c.y < vy1 + 60;
      e.ai.seen = inView ? (e.ai.seen || 0) + dt : 0;
    }
    if (volleyT > 0) volleyT -= dt;
    const pc = player.root;
    const melee = enemies.filter(e => e.alive && e.ai && !e.decor && !e.ai.rival && e.kind !== 'boss' && e.kind !== 'stalker' && e.ai.kit && e.ai.kit.melee);
    melee.sort((a, b) => Math.abs(a.root.x - pc.x) - Math.abs(b.root.x - pc.x));
    const n = 2 + (melee.length && melee[0].ai.d > 1.1 ? 1 : 0);
    melee.forEach((e, i) => { e.ai.token = i < n || e.ai.punish > 0 || e.rageT > 0; });
  }
  // a foe without a token keeps its distance and drifts toward the hero's open side
  function holdBack(e) {
    const me = e.root, pr = player.root;
    const others = enemies.filter(o => o !== e && o.alive && o.ai && o.ai.token);
    const busy = others.length ? Math.sign(others.reduce((t, o) => t + (o.root.x - pr.x), 0)) : 0;
    const side = busy ? -busy : Math.sign(me.x - pr.x) || 1;
    const want = pr.x + side * rand(230, 300);
    let dir = Math.abs(want - me.x) > 30 ? Math.sign(want - me.x) : 0;
    if (dir && !groundAt(me.x + dir * 60, me.y, 12)) dir = 0;
    e.input.x = dir * 0.8;
    e.facing = pr.x >= me.x ? 1 : -1;
  }

  /* ---------------------------------------------- AI: melee tactics
     A melee foe holding an attack token no longer just walks in and swings. Every frame it:
     - hovers just outside its reach (footsies), weaving in and out, and commits only on an opening:
       a whiffed swing, a shattered Ward, a Broken hero, a back turned, a landing, or when its patience runs out;
       it never swings into a Ward that is held up, it waits it out;
     - commits with a short lunge, aiming where the hero will be, then (sharper foes) steps back out of reach;
     - picks its side so the hero stands between it and the drop, and splits with a packmate to pincer;
     - vaults over the hero rather than backing itself off an edge;
     - reads jumps: waits under the landing spot, or meets a low jump with a jumping swing.
     Everything scales with difficulty (d), so early foes stay readable. */
  function openingOn(f) {
    const A = f.action;
    const whiff = A && A.fired && A.t > (A.move.windup || 0) + (A.move.active || 0.1) && A.hitSet && A.hitSet.size === 0;
    return whiff || f.wardLock > 0.5 || f.brokenT > 0 || (f.stopT > 0) || (A && A.fired && A.t > (A.move.windup || 0) + 0.05);
  }
  function meleeTactics(e, dt) {
    const ai = e.ai, me = e.root, kit = ai.kit, mv = kit && kit.melee;
    const pr = player.root;
    if (!mv || ai.rival || e.kind === 'boss' || !ai.token || e.action || !me.grounded || !me.plat) { ai.eng = null; return false; }
    const isl = me.plat;
    const pIsl = pr.grounded ? pr.plat : platformBelow(pr.x, pr.y - 5, 420);
    if (pIsl !== isl) { ai.eng = null; return false; }
    const dx = pr.x - me.x, adx = Math.abs(dx), dy = pr.y - me.y;
    if (adx > 520) { ai.eng = null; return false; }
    const d = clamp(ai.d || 0, 0, 1.3), k = Math.min(d, 1);
    const reach = (mv.reach + 34) * e.s;
    const E = ai.eng || (ai.eng = { mode: 'hover', t: 0, patience: lerp(1.4, 0.45, k) * rand(0.6, 1.3), side: 0, wob: rand(0, TAU), back: 0 });
    E.t += dt;
    const ready = (e.cds[mv.id] || 0) <= 0;
    const pc = player.chest();
    e.facing = dx >= 0 ? 1 : -1;
    const margin = 46;
    const fits = x => x > isl.left + margin && x < isl.right - margin;
    // ---- side: keep the drop behind the hero, and pincer with a packmate already on one side
    if (!E.side || E.t > 1.2 && Math.random() < dt) {
      const mates = enemies.filter(o => o !== e && o.alive && o.ai && o.ai.eng && o.root.plat === isl);
      const centreSide = Math.sign(isl.x - pr.x) || (Math.sign(me.x - pr.x) || 1);
      let side = Math.random() < lerp(0.35, 0.9, k) ? centreSide : (Math.sign(me.x - pr.x) || 1);
      if (mates.some(o => o.ai.eng.side === side) && Math.random() < lerp(0.3, 0.95, k)) side = -side;
      if (!fits(pr.x + side * (reach + 40))) side = -side;
      E.side = side;
    }
    const mySide = Math.sign(me.x - pr.x) || E.side;
    // ---- the hero is in the air above this island: read the landing
    if (!pr.grounded) {
      const tl = clamp((pr.vy > 0 ? (pIsl.top - pr.y) / Math.max(pr.vy, 200) : 0.5), 0, 0.9);
      const landX = clamp(pr.x + (pr.vx || 0) * tl, isl.left + margin, isl.right - margin);
      if (ready && adx < reach * 0.9 && dy > -200 && dy < -40 && d > 0.55 && ai.jumpCd <= 0 && Math.random() < dt * 6) {
        e.jump(); ai.jumpCd = 1; tryMove(e, mv, pc.x, pc.y);   // jumping swing at a low hop
        ai.eng = null; return true;
      }
      const want = landX + mySide * reach * 0.75;
      e.input.x = Math.abs(want - me.x) > 18 ? Math.sign(want - me.x) : 0;
      E.landing = true;
      return true;
    }
    const landed = E.landing; E.landing = false;
    // ---- step back out after a swing (hit and run)
    if (E.back > 0) {
      E.back -= dt;
      let dir = -Math.sign(dx) || 1;
      if (!groundAt(me.x + dir * 60, me.y, 12)) dir = 0;
      e.input.x = dir * 0.9;
      return true;
    }
    // ---- cornered with the drop at its back: vault over the hero instead of backing off the edge
    const backEdge = mySide > 0 ? isl.right - me.x : me.x - isl.left;
    if (backEdge < 70 && adx < 200 && d > 0.4 && ai.jumpCd <= 0 && fits(pr.x - mySide * 120)) {
      e.jump(); me.vx += -mySide * 300; ai.jumpCd = 1.2; E.side = -mySide;
      return true;
    }
    const warding = !!player.ward;
    // the hero walking into its reach is an opening too: it swings first (sharper foes almost always)
    const walkedIn = adx < reach * 0.95 && Math.abs(dy) < 90 && !warding && Math.random() < lerp(0.45, 1, k);
    const open = openingOn(player) || landed || walkedIn || (Math.sign(me.x - pr.x) === -player.facing && Math.random() < lerp(0.4, 0.9, k));
    if (E.mode === 'hover') {
      const timeUp = E.t > E.patience && !(warding && Math.random() < lerp(0.3, 0.95, k));
      if (ready && (open || timeUp || ai.punish > 0)) { E.mode = 'commit'; E.t = 0; }
      else {
        // weave just outside reach, on the chosen side; never overlap a packmate
        E.wob += dt * lerp(2.2, 4, k);
        const hoverD = reach + lerp(30, 60, k) + Math.sin(E.wob) * lerp(10, 34, k);
        let want = pr.x + E.side * hoverD;
        if (!fits(want)) want = clamp(want, isl.left + margin, isl.right - margin);
        for (const o of enemies) if (o !== e && o.alive && o.root.plat === isl && Math.abs(o.root.x - want) < 42) want += Math.sign(want - o.root.x || 1) * 30;
        let dir = Math.abs(want - me.x) > 14 ? Math.sign(want - me.x) : 0;
        // getting round the hero to the chosen side means hopping over them
        if (dir && Math.sign(pr.x - me.x) === dir && adx < 150 && ai.jumpCd <= 0 && d > 0.3) { e.jump(); me.vx += dir * 260; ai.jumpCd = 1.1; }
        if (dir && !groundAt(me.x + dir * 50, me.y, 12)) dir = 0;
        e.input.x = dir * (Math.abs(want - me.x) > 80 ? 1 : 0.7);
        return true;
      }
    }
    // ---- commit: close the gap with a short lunge, then swing where the hero will be
    if (E.t > 0.75 || !ready) { ai.eng = null; return false; }
    const dd = dist(pc.x, pc.y, e.chest().x, e.chest().y);
    if (dd < reach && Math.abs(dy) < 110) {
      const lead = lerp(0, 0.22, k);
      tryMove(e, mv, pc.x + (pr.vx || 0) * lead, pc.y);
      ai.punish = 0;
      ai.eng = { mode: 'hover', t: 0, patience: lerp(1.4, 0.45, k) * rand(0.6, 1.3), side: E.side, wob: E.wob, back: d > 0.6 && Math.random() < lerp(0.2, 0.7, k) ? 0.3 + (mv.windup || 0.3) + 0.25 : 0 };
      return true;
    }
    const dir = Math.sign(dx);
    if (!e.dash && E.t < 0.05 && adx > reach * 0.7 && adx < reach + 140 && d > 0.25 && groundAt(me.x + dir * 70, me.y, 12)) {
      e.dash = { t: 0.12, vx: dir * lerp(560, 860, k), vy: 0 };
      fx.burst(me.x, me.y, '#ffffff', 4, 120, { life: 0.2 });
    }
    e.input.x = groundAt(me.x + dir * 50, me.y, 12) ? dir : 0;
    return true;
  }
  // knocked off: every foe now tries to get back (sharper ones use both jumps early, the way a player does)
  function aiRecover(e, dt) {
    const ai = e.ai, me = e.root;
    const isl = nearestIsland(me.x);
    const ex = clamp(me.x, isl.left + 30, isl.right - 30);
    e.input.x = Math.sign(ex - me.x) || Math.sign(isl.x - me.x);
    const d = clamp(ai.d || 0, 0, 1.2);
    if (me.jumps >= e.maxJumps || ai.jumpCd > 0 || me.vy < -60) return;
    const below = me.y > isl.top - 60, far = Math.abs(ex - me.x) > 90;
    if (below || (far && me.vy > 120 && d > 0.45)) {
      if (Math.random() < lerp(0.55, 1, Math.min(d, 1))) { e.jump(); ai.jumpCd = 0.25; me.vx += Math.sign(ex - me.x) * lerp(80, 200, Math.min(d, 1)); }
      else ai.jumpCd = 0.2;
    }
  }

  /* ------------------------------------------------ AI: pack roles */
  let volleyT = 0;
  // Bulwark: the shield stays up toward where the hero was, and turns slowly; jumping over it opens its back
  function wardenGuard(e, dt) {
    const ai = e.ai;
    if (e.action || e.brokenT > 0 || !player) return;
    const want = Math.sign(player.root.x - e.root.x) || 1;
    if (ai.wf == null) ai.wf = want;
    if (want !== ai.wf) { ai.turnT = (ai.turnT || 0) + dt; if (ai.turnT > lerp(0.75, 0.42, Math.min(ai.d, 1.2))) { ai.wf = want; ai.turnT = 0; } }
    else ai.turnT = 0;
    e.guardT = Math.max(e.guardT || 0, 0.25); e.guardDir = ai.wf;
    // Shield Bash: when the hero stands square in front of the mirror, it charges them toward the edge
    const pr = player.root, adx = Math.abs(pr.x - e.root.x);
    if ((e.cds[BULWARK_BASH.id] || 0) <= 0 && e.root.grounded && pr.grounded && pr.plat === e.root.plat && want === ai.wf && adx > 90 && adx < 340 && Math.random() < dt * 2) {
      e.facing = ai.wf; const pc = player.chest();
      tryMove(e, BULWARK_BASH, pc.x, pc.y + 10);
    }
  }
  // Shade Stalker: work round to the hero's back on their island, then lunge when they commit or look away
  function stalkerAI(e, dt) {
    const ai = e.ai, me = e.root, pr = player.root;
    if (ai.lunged) { ai.lunged = false; ai.retreatT = 0.6; }
    if (!me.grounded || !pr.grounded || me.plat !== pr.plat || !me.plat) return false;
    const isl = me.plat, adx = Math.abs(pr.x - me.x);
    e.facing = pr.x >= me.x ? 1 : -1;
    if (ai.retreatT > 0) {
      ai.retreatT -= dt;
      let dir = -Math.sign(pr.x - me.x) || 1;
      if (!groundAt(me.x + dir * 50, me.y, 12)) dir = 0;
      e.input.x = dir;
      return true;
    }
    ai.stalkT = (ai.stalkT || 0) + dt;
    const behind = Math.sign(me.x - pr.x) === -player.facing;
    const busy = !!player.action || !!player.ward || player.brokenT > 0;
    if ((e.cds[SHADE_LUNGE.id] || 0) <= 0 && adx > 80 && adx < 440 && (behind || busy || ai.stalkT > 3.2)) {
      const pc = player.chest();
      if (tryMove(e, SHADE_LUNGE, pc.x, pc.y + 10)) { ai.stalkT = 0; ai.lunged = true; return true; }
    }
    // up close and facing it: fight with claws like anyone else
    if (adx < 90) return false;
    let side = -player.facing, spot = pr.x + side * 220;
    if (spot < isl.left + 40 || spot > isl.right - 40) { side = -side; spot = pr.x + side * 220; }
    spot = clamp(spot, isl.left + 40, isl.right - 40);
    let dir = Math.abs(spot - me.x) > 26 ? Math.sign(spot - me.x) : 0;
    // to get round the hero it vaults over them
    if (dir && Math.sign(pr.x - me.x) === dir && adx < 170 && ai.jumpCd <= 0) { e.jump(); me.vx += dir * 260; ai.jumpCd = 1.1; }
    if (dir && !groundAt(me.x + dir * 50, me.y, 12)) dir = 0;
    e.input.x = dir * 0.95;
    return true;
  }
  // Soul Binder: keeps its links (hostTick), raises a fallen linked packmate, and keeps well away from the hero
  function shamanAI(e, dt) {
    const ai = e.ai, me = e.root;
    const R = ai.rite || (ai.rite = { linkT: 0, raised: 0, raise: null });
    ai.blinkCd = Math.max(0, (ai.blinkCd || 0) - dt);
    if (R.raise) {
      e.input.x = 0;
      const X = R.raise, x = X.isl.x + X.ox;
      if (e.hp < X.hp0 - 0.5 || e.brokenT > 0 || !islands.includes(X.isl)) {
        const hd = e.head();
        fx.text(hd.x, hd.y - 60, 'INTERRUPTED', '#ffd77a', 20, { dur: 0.8 }); Sfx.denied();
        R.raise = null;
        return true;
      }
      e.facing = x >= me.x ? 1 : -1;
      X.k += dt / 2;
      if (Math.random() < dt * 20) fx.add({ x: x + rand(-30, 30), y: X.isl.top - rand(0, 20), vx: 0, vy: -rand(80, 200), g: 0, color: AURA[e.el] || '#d8c8ff', size: rand(2, 4), life: 0.6 });
      if (X.k >= 1) {
        R.raise = null; R.raised++;
        const spec = Object.assign({}, X.spec, { raised: true, champion: false, boss: null, elite: false, hpMul: (X.spec.hpMul || 1) * 0.5 });
        const f = spawnEnemyAt(spec, x, X.isl.top, true);
        f.flash = 1; fx.ring(x, X.isl.top - 50, AURA[e.el] || '#d8c8ff', 120, 0.45, 10); Sfx.shield();
      }
      return true;
    }
    // too close: back away, and blink to another island when cornered
    const pr = player.root;
    if (me.grounded && pr.grounded && me.plat === pr.plat && Math.abs(pr.x - me.x) < 260) {
      let dir = -Math.sign(pr.x - me.x) || 1;
      if (!groundAt(me.x + dir * 60, me.y, 12)) return blinkAway(e);
      e.input.x = dir;
      return true;
    }
    return false;
  }
  // the Great Spirit changes as it weakens: a phase banner, new escorts, and at the last a frenzy
  function bossPhase(e, n) {
    const ai = e.ai;
    ai.phases = n;
    const hd = e.head();
    hooks.onToast && hooks.onToast(n === 2 ? 'Phase two' : 'Final phase', true);
    fx.ring(hd.x, hd.y + 40, e.accent, 220, 0.5, 10); shake = Math.max(shake, 14); Sfx.boom(1.2);
    e.invuln = Math.max(e.invuln, 0.6);
    const r = realmIdx;
    const esc = n === 2 ? [r >= 2 ? 'shaman' : 'grunt', r >= 1 ? 'warden' : 'mite'] : [r >= 1 ? 'flyer' : 'grunt', r >= 1 ? 'stalker' : 'caster', 'mite'];
    queueSpawnWave(esc.map(type => ({ type, element: e.el, d: ai.d })));
    if (n === 3) {
      e.enraged = true; e.frenzy = true;
      ai.stats.cdMul *= 0.8; ai.stats.think *= 0.8; e.speed *= 1.15;
    }
  }

  /* ------------------------------------------------ the Hollow Host: one rule per role */
  // a hit from a foe's hazard (sigils, shockwaves, fuses, dives) on whoever it catches
  function hazardHit(owner, t, dmg, knock, lift, dirX, x, y, el) {
    if (!t || !t.alive || t.invuln > 0 || blocked(t)) return false;
    applyHit(owner && owner.alive !== undefined ? owner : null, t, { mv: null, el: el || 'none', dmg, knock, lift, dirX: dirX || 1, dirY: -0.4, idx: P.PELVIS, px: x, py: y });
    return true;
  }
  function hostSetup(f) {
    if (f.kind === 'brute') { f.plates = true; f.armorT = 1e9; f.armorMul = 0.7; f.armorKnock = 0.12; }
    if (f.kind === 'stalker') { f.veil = 1; f.revealT = 1.2; }
    if (f.kind === 'flyer') { f.flyT = 0; f.groundT = 0; f.wingHits = 0; f.ai.fly = { mode: 'rise', t: 0, side: Math.random() < 0.5 ? -1 : 1 }; }
    if (f.kind === 'mite') { f.fuse = 0; }
  }
  // every foe hit: the Shade is pulled out of its veil, the Skyfang's wings give, a lit Mite gets batted
  function hostHit(t, att, o) {
    if (t.kind === 'stalker') t.revealT = Math.max(t.revealT || 0, 1.6);
    if (t.kind === 'flyer' && t.groundT <= 0) { t.wingHits++; if (t.wingHits >= 3 || o.knock * (att && att.isPlayer ? 1 : 0) >= 520) groundFlyer(t, 2.6); }
    if (t.kind === 'mite' && att && att.isPlayer) { t.batted = att; if (t.fuse <= 0) t.fuse = 0.9; }
    // Hollow Burst: a foe caught in a long string flares, then bursts free (see hollowBurst)
    const A = t.ai;
    if (att && att.isPlayer && A && !A.rival && t.kind !== 'boss' && t.kind !== 'mite' && !t.dummy && mode !== 'tutorial' && mode !== 'test' && (A.d || 0) > 0.25) {
      if (time - (A.comboAt || -9) > 1.1) A.combo = 0;
      if (time - (A.comboAt || -9) > 0.1) { A.combo = (A.combo || 0) + 1; A.comboAt = time; }
      const need = Math.round(lerp(9, 5, clamp(A.d, 0, 1)));
      if (A.combo >= need && !(A.burstCd > 0) && !(A.burstT > 0) && t.brokenT <= 0) { A.burstT = 0.32; A.combo = 0; }
    }
  }
  // the burst itself: a ring that shoves the hero away; the foe shrugs off knockback for a moment and gets up
  function hollowBurst(e) {
    const c = e.center(), A = e.ai, k = clamp(A.d || 0, 0, 1);
    fx.ring(c.x, c.y, '#ff5a6e', 170, 0.35, 10); fx.ring(c.x, c.y, '#3a0d22', 120, 0.3, 7);
    fx.burst(c.x, c.y, '#ff8a9a', 16, 420, { life: 0.4 });
    Sfx.boom(0.7); shake = Math.max(shake, 6); hitstop = Math.max(hitstop, 0.05);
    if (player && player.alive && dist(player.center().x, player.center().y, c.x, c.y) < 175)
      hazardHit(e, player, 3 + 3 * k, 540, 340, Math.sign(player.root.x - c.x) || 1, c.x, c.y, 'none');
    e.burstArmor = 0.9;
    if (e.mode === 'tumble') e.stunT = Math.min(e.stunT, 0.05);
    A.burstCd = lerp(9, 5.5, k);
  }
  function groundFlyer(t, d) {
    if (t.kind !== 'flyer' || !t.alive) return;
    if (t.groundT <= 0) { const c = t.center(); fx.burst(c.x, c.y - 30, '#ffe9a8', 8, 220); }
    t.flying = false; t.groundT = Math.max(t.groundT, d); t.gMul = run && run.twist === 'lowgrav' ? LOWGRAV : 1; t.dash = null; t.wingHits = 0;
    // a juggle float started mid-flight saved the weightless flight gravity: restore the real one
    // when it ends, or the grounded Skyfang drifts off forever on its launch speed
    if (t.jugFloat > 0) { t.jugG = t.gMul; t.gMul *= 0.6; } else t.jugG = t.gMul;
    t.ai.fly.mode = 'down';
  }
  function hostDeath(t, att) {
    if (t.kind === 'mite' && !t.blown) miteBoom(t, t.batted || (att && att.isPlayer ? att : null), true);
    if (t.kind === 'grunt') {
      // Pack Frenzy: every Husk near a fallen packmate howls and speeds up
      const c = t.center();
      for (const e of enemies) {
        if (e === t || !e.alive || e.kind !== 'grunt' || !e.ai || Math.abs(e.root.x - c.x) > 700) continue;
        if (!(e.rageT > 0)) { e.speed *= 1.3; e.ai.stats.cdMul *= 0.6; e.ai.stats.think *= 0.6; const h = e.head(); fx.ring(h.x, h.y, '#ff6b6b', 60, 0.3, 5); }
        e.rageT = 5;
      }
    }
    // a Soul Binder raises a linked packmate that falls
    if (t.boundBy && t.boundBy.alive && !(t.spec && t.spec.raised) && !t.champion && t.kind !== 'boss' && t.root.plat !== undefined) {
      const b = t.boundBy, R = b.ai.rite;
      const isl = t.root.plat || platformBelow(t.root.x, t.root.y - 5, 600);
      if (R && !R.raise && (R.raised || 0) < 2 && isl) R.raise = { spec: t.spec, isl, ox: clamp(t.root.x, isl.left + 40, isl.right - 40) - isl.x, k: 0, hp0: b.hp };
    }
    for (const e of enemies) if (e.boundBy === t) e.boundBy = null;
  }
  function hostTick(dt) {
    for (const e of enemies) {
      if (!e.ai || e.decor) continue;
      if (e.rageT > 0 && (e.rageT -= dt) <= 0) { e.speed /= 1.3; e.ai.stats.cdMul /= 0.6; e.ai.stats.think /= 0.6; }
      if (e.ai.burstCd > 0) e.ai.burstCd -= dt;
      if (e.burstArmor > 0) e.burstArmor -= dt;
      if (e.ai.burstT > 0) {
        // the tell: dark-red motes rush into the body for a third of a second
        if (!e.alive || e.brokenT > 0) e.ai.burstT = 0;
        else {
          const c = e.center();
          if (Math.random() < dt * 50) { const a = rand(0, TAU), r = rand(70, 110); fx.add({ x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r, vx: -Math.cos(a) * r * 3.2, vy: -Math.sin(a) * r * 3.2, g: 0, color: pick(['#ff5a6e', '#7a1230', '#ffb3bd']), size: rand(2.5, 4), life: 0.3 }); }
          e.flash = Math.max(e.flash, 0.5);
          if ((e.ai.burstT -= dt) <= 0) hollowBurst(e);
        }
      }
      if (e.kind === 'stalker') {
        if (e.revealT > 0) e.revealT -= dt;
        const A = e.action, show = !e.alive || e.revealT > 0 || e.brokenT > 0 || (A && A.move.id === 'shade_lunge') || (player && Math.abs(player.root.x - e.root.x) < 120 && Math.abs(player.root.y - e.root.y) < 100);
        e.veil += ((show ? 1 : 0.1) - e.veil) * Math.min(1, dt * (show ? 12 : 3));
      }
      // safety net: nothing may hang far above the arena out of reach for long
      if (e.alive && e.kind !== 'boss' && !(e.kind === 'flyer' && e.flying)) {
        const top = islandsTop();
        // (a foe still rising fast counts too: a weightless body launched upward would never come back)
        if (e.root.y < top - 420) {
          e.highT = (e.highT || 0) + dt;
          if (e.highT > 1.5 || e.root.y < top - 1400) {
            const g = run && run.twist === 'lowgrav' ? LOWGRAV : 1;
            if (!(e.gMul >= g * 0.5)) { e.gMul = g; e.jugFloat = 0; }
            e.root.vy = Math.max(e.root.vy, 520);
          }
        } else e.highT = 0;
      }
      if (e.kind === 'flyer' && e.alive) {
        const r = e.root;
        if (e.mode !== 'active') { if (e.groundT <= 0) groundFlyer(e, 2.2); }
        else if (e.groundT > 0) {
          if (r.grounded) e.groundT -= dt;
          if (e.groundT <= 0) { e.gMul = 1e-4; r.grounded = false; r.plat = null; r.vy = -520; e.ai.fly.mode = 'rise'; e.ai.fly.t = 0; }
        }
      }
      if (e.kind === 'mite' && e.alive && e.fuse > 0) {
        e.fuse -= dt;
        if (Math.random() < dt * 30) { const c = e.center(); fx.add({ x: c.x, y: c.y - 20 * e.s, vx: rand(-60, 60), vy: rand(-200, -80), g: 300, color: pick(['#ffe08a', '#ff8a3a']), size: rand(2, 3.5), life: 0.3 }); }
        if (e.fuse <= 0) miteBoom(e, e.batted, false);
      }
      // the Soul Binder's links: its two nearest packmates
      if (e.kind === 'shaman' && e.alive) {
        const R = e.ai.rite || (e.ai.rite = { linkT: 0, raised: 0, raise: null });
        R.linkT -= dt;
        if (R.linkT <= 0) {
          R.linkT = 1;
          for (const o of enemies) if (o.boundBy === e) o.boundBy = null;
          enemies.filter(o => o !== e && o.alive && !o.decor && o.ai && o.kind !== 'shaman' && o.kind !== 'boss' && !o.boundBy && Math.hypot(o.root.x - e.root.x, o.root.y - e.root.y) < 900)
            .sort((a, b) => Math.abs(a.root.x - e.root.x) - Math.abs(b.root.x - e.root.x)).slice(0, 2).forEach(o => { o.boundBy = e; });
        }
      }
    }
    for (const e of enemies) {
      if (!e.ai) continue;
      if (e.bongCd > 0) e.bongCd -= dt;
      if (e.bellSwing > 0) e.bellSwing = Math.max(0, e.bellSwing - dt * 1.6);
      if (e.hasteT > 0 && (e.hasteT -= dt) <= 0) { e.speed /= 1.25; e.ai.stats.cdMul /= 0.8; }
      if (e.zip) zipTick(e, dt);
      // the Reaver tracks the hero while it whirls the hook, then the line locks for the last third of the wind-up
      const A = e.action;
      if (e.kind === 'reaver' && A && !A.fired && A.move.id === 'reaver_hook' && player && A.t < A.move.windup * 0.66) {
        const pc = player.chest(), h = e.hand(), lead = clamp((player.root.vx || 0) * 0.12, -90, 90);
        e.aim = Math.atan2(pc.y - h.y, pc.x + lead - h.x); e.facing = Math.cos(e.aim) >= 0 ? 1 : -1;
      }
    }
    if (player && player.silenceT > 0) player.silenceT = Math.max(0, player.silenceT - dt);
    updateHexes(dt); updateQuakes(dt); updateChains(dt); updateTolls(dt);
    for (const Y of yanks) Y.life -= dt;
    yanks = yanks.filter(Y => Y.life > 0);
    if (player && player.echo) {
      player.echoT = (player.echoT || 0) + dt;
      const E = ECHOES[player.echo], a = player.echoT * 3.2, hd = player.head();
      if (E && Math.random() < dt * 14) fx.add({ x: hd.x + Math.cos(a) * 34, y: hd.y - 26 + Math.sin(a) * 12, vx: rand(-20, 20), vy: -rand(20, 60), g: 0, color: E.col, size: rand(1.5, 3), life: 0.5 });
    }
  }
  /* -------------------------------- Chain Reaver: the hook, the reel and the fling */
  function updateChains(dt) {
    for (const C of chains) {
      const f = C.owner;
      C.t += dt;
      if (C.state !== 'back' && (!f.alive || f.mode !== 'active' || f.brokenT > 0)) { C.state = 'back'; if (player && player.hold === C.H) player.hold = null; }
      if (f.alive) { const h = f.hand(); C.x = h.x; C.y = h.y; }
      if (C.state === 'out') {
        const px = C.x + Math.cos(C.a) * C.len, py = C.y + Math.sin(C.a) * C.len;
        C.len = Math.min(C.max, C.len + C.speed * dt);
        const tx = C.x + Math.cos(C.a) * C.len, ty = C.y + Math.sin(C.a) * C.len;
        if (player && player.alive && !player.gone && player.invuln <= 0 && !player.hold && !player.dash) {
          const hit = player.hitCapsule(px, py, tx, ty, 18);
          if (hit) { catchHero(C, hit); continue; }
        }
        if (islands.some(i => tx > i.left && tx < i.right && ty > i.top + 6 && i.solidAt(tx, ty))) { C.state = 'back'; fx.chunks(tx, ty, '#8d8a96', 4, 200, 5); Sfx.thud(); }
        else if (C.len >= C.max) C.state = 'back';
      } else if (C.state === 'reel') {
        const H = player && player.hold;
        if (!H || H !== C.H) C.state = 'back';
        else {
          const ec = f.center();
          H.x = ec.x + f.facing * 46 * f.s; H.y = ec.y - 14 * f.s;
          const pc = player.center();
          C.len = dist(C.x, C.y, pc.x, pc.y); C.a = Math.atan2(pc.y - C.y, pc.x - C.x);
          if (Math.random() < dt * 30) fx.add({ x: pc.x + rand(-10, 10), y: pc.y + rand(-10, 10), vx: rand(-80, 80), vy: rand(-80, 20), color: '#c9c2b4', size: rand(2, 3), life: 0.25 });
        }
      } else {
        C.len -= 2600 * dt;
        if (C.len <= 0) { C.dead = true; if (f) f.hookOut = false; }
      }
    }
    chains = chains.filter(c => !c.dead);
  }
  function catchHero(C, hit) {
    const f = C.owner, k = clamp(f.ai.d || 0, 0, 1), dirX = Math.cos(C.a) >= 0 ? 1 : -1;
    fx.burst(hit.px, hit.py, '#e8e0d0', 10, 300, { kind: 'shard' }); Sfx.thud(); Sfx.chain();
    if (player.ward) {
      // a Ward turns the hook aside (a Perfect Ward also staggers the Reaver and cracks its seal)
      applyHit(f, player, { mv: null, el: 'none', dmg: 4, knock: 120, lift: 0, dirX, dirY: 0, idx: hit.idx, px: hit.px, py: hit.py });
      C.state = 'back';
      return;
    }
    applyHit(f, player, { mv: null, el: 'none', dmg: 3 + 3 * k, knock: 40, lift: 0, dirX, dirY: 0, idx: hit.idx, px: hit.px, py: hit.py });
    if (!player.alive || player.gone) { C.state = 'back'; return; }
    C.state = 'reel';
    const ec = f.center();
    C.H = player.hold = { owner: f, chain: C, t: lerp(0.62, 0.5, k), x: ec.x + f.facing * 46 * f.s, y: ec.y - 14 * f.s, k: 8, end: hero => reaverFling(f, hero) };
    hitstop = Math.max(hitstop, 0.05); shake = Math.max(shake, 5);
    if (isMe(player)) hooks.onHooked && hooks.onHooked();
  }
  // reeled all the way in: the Reaver heaves the hero over toward the nearer drop
  function reaverFling(f, hero) {
    if (!f.alive || f.mode !== 'active' || f.brokenT > 0) return;
    const isl = f.root.plat || nearestIsland(f.root.x), k = clamp(f.ai.d || 0, 0, 1);
    const dir = (f.root.x - isl.left) < (isl.right - f.root.x) ? -1 : 1;
    f.facing = dir;
    const c = hero.center();
    hazardHit(f, hero, 7 + 4 * k, lerp(780, 980, k), 0.85, dir, c.x, c.y, f.el);
    fx.ring(c.x, c.y, '#e8e0d0', 90, 0.3, 6); fx.burst(c.x, c.y, '#c9c2b4', 14, 380); shake = Math.max(shake, 9); Sfx.boom(0.8); Sfx.whoosh();
  }
  // a Spirit Step tears free of the hook mid-reel
  function slipChain(f) {
    const H = f.hold, C = H.chain;
    f.hold = null; if (C) C.state = 'back';
    const c = f.center(); fx.burst(c.x, c.y, '#e8e0d0', 12, 320, { kind: 'shard' }); fx.text(c.x, c.y - 90, 'SLIPPED', '#e8e0d0', 18, { dur: 0.6 }); Sfx.chain();
  }
  // the Reaver crosses a gap by hooking the far island's lip and hauling itself over
  function startZip(e, isl, ax, ay) {
    e.zip = { isl, ax, ay, t: 0, phase: 'throw', len: 0 };
    e.ai.zipCd = rand(3.2, 4.4); e.facing = ax >= e.root.x ? 1 : -1; e.hookOut = true; Sfx.chain();
  }
  function zipTick(e, dt) {
    const Z = e.zip, r = e.root;
    if (!e.alive || e.mode !== 'active' || !islands.includes(Z.isl) || e.brokenT > 0) { e.zip = null; e.hookOut = false; return; }
    Z.t += dt;
    const h = e.hand(), full = dist(h.x, h.y, Z.ax, Z.ay);
    if (Z.phase === 'throw') {
      Z.len += 2300 * dt;
      if (Z.len >= full) { Z.phase = 'pull'; Sfx.thud(); fx.chunks(Z.ax, Z.ay, '#8d8a96', 5, 200, 5); r.grounded = false; r.plat = null; r.ghostTo = Z.isl; }
      return;
    }
    Z.len = full;
    const dx = Z.ax - r.x, dy = (Z.ay - 40) - r.y, d = Math.hypot(dx, dy) || 1;
    r.vx = dx / d * 1150; r.vy = dy / d * 1150; r.grounded = false; e.knockT = Math.max(e.knockT, 0.05);
    if (Math.random() < dt * 30) fx.add({ x: r.x + rand(-8, 8), y: r.y - 50 * e.s, vx: -r.vx * 0.1, vy: -r.vy * 0.1, color: '#8d8a96', size: rand(2, 3), life: 0.3 });
    if (d < 56 || Z.t > 1.6) { r.vy = -420; r.vx = Math.sign(dx) * 180; e.zip = null; e.hookOut = false; }
  }
  /* --------------------------------- Tollkeeper: the ring, silence and the pack's haste */
  function updateTolls(dt) {
    for (const T of tolls) {
      T.t += dt;
      T.r += T.speed * dt * (1 - 0.45 * T.r / T.max);
      if (T.r >= T.max) { T.dead = true; continue; }
      if (!T.hit && player && player.alive && !player.gone) {
        const pc = player.center(), d = dist(pc.x, pc.y, T.x, T.y);
        if (Math.abs(d - T.r) < 36) {
          // the front reaches the hero: airborne or mid-Step, it passes under or through
          if (player.root.grounded && player.invuln <= 0 && !player.dash) { T.hit = true; silenceHero(T); }
        } else if (d < T.r - 36) T.hit = true;
      }
      if (T.mine) continue;
      for (const o of enemies) {
        if (o === T.owner || !o.alive || !o.ai || o.decor || T.hasted.has(o) || o.kind === 'boss' || (o.ai && o.ai.rival)) continue;
        const c = o.center();
        if (dist(c.x, c.y, T.x, T.y) < T.r) { T.hasted.add(o); tollHaste(o); }
      }
    }
    tolls = tolls.filter(t => !t.dead);
  }
  function silenceHero(T) {
    const k = clamp(T.owner.ai ? T.owner.ai.d : 0.5, 0, 1), c = player.center();
    if (player.ward) {
      // a Ward holds the sound off (a perfect one for free, a held one for a little energy)
      const perfect = player.ward.t <= PERFECT_WINDOW * RM().parryWin || player.ward.parried;
      if (!perfect) player.energy = Math.max(0, player.energy - 8);
      fx.ring(c.x, c.y, perfect ? '#fff3c4' : '#cfe8ff', 80, 0.25, 6); Sfx.shield();
      return;
    }
    player.silenceT = lerp(1.8, 2.6, k);
    hazardHit(T.owner, player, 2 + 2 * k, 140, 0.1, Math.sign(player.root.x - T.x) || 1, c.x, c.y, 'none');
    fx.text(c.x, c.y - 120, 'SILENCED', '#ffd27a', 22, { dur: 1 }); fx.ring(c.x, c.y, '#ffd27a', 70, 0.3, 5); Sfx.denied();
    if (isMe(player)) hooks.onSilenced && hooks.onSilenced();
  }
  function tollHaste(o) {
    if (!(o.hasteT > 0)) { o.speed *= 1.25; o.ai.stats.cdMul *= 0.8; }
    o.hasteT = 3.5;
    const h = o.head(); fx.ring(h.x, h.y, '#ffd27a', 40, 0.25, 4);
  }
  // fired moves for the role kits
  function foeFire(f, mv, act) {
    if (mv.foe === 'hex') {
      const at = f.ai.hexAt;
      if (!at || !at.isl) return;
      hexes.push({ isl: at.isl, ox: at.x - at.isl.x, t: 0, arm: lerp(1.25, 0.95, Math.min(f.ai.d, 1.2)), r: 74, owner: f, el: f.el, col: AURA[f.el] || '#c8a8ff', done: 0 });
      Sfx.cast(f.el);
    } else if (mv.foe === 'hook') {
      const h = f.hand();
      chains.push({ owner: f, x: h.x, y: h.y, a: f.aim, len: 0, max: lerp(640, 820, Math.min(f.ai.d, 1)), speed: 1700, state: 'out', t: 0 });
      f.hookOut = true; Sfx.chain(); Sfx.whoosh();
    } else if (mv.foe === 'toll') {
      const b = f.bellAt || f.center(), k = Math.min(f.ai.d, 1);
      tolls.push({ owner: f, x: b.x, y: b.y, r: 24, max: lerp(380, 460, k), speed: 760, hit: false, hasted: new Set(), t: 0 });
      f.bellSwing = 1.4; shake = Math.max(shake, 7); hitstop = Math.max(hitstop, 0.04); Sfx.bell(1); Sfx.boom(0.5);
      fx.burst(b.x, b.y, '#ffe9a8', 14, 360);
    } else if (mv.foe === 'slam') {
      const isl = f.root.plat;
      shake = Math.max(shake, 12); Sfx.boom(1.3);
      const x = f.root.x + f.facing * 30 * f.s;
      fx.ring(x, f.root.y, '#d8d0c0', 160, 0.4, 10); fx.chunks(x, f.root.y - 10, '#8d8a96', 10, 420, 8);
      if (!isl) return;
      for (const dir of [-1, 1]) quakes.push({ isl, ox: x - isl.x, dir, speed: 640, owner: f, el: f.el, hit: false, age: 0 });
    }
  }
  /* ---------------------------------------------- Soul Echo
     Finishing a Broken foe purifies it, and its soul lingers as an echo that circles the hero:
     one free use of that foe's signature move, turned against its own pack (G / the echo orb).
     A newer purify replaces the echo; it fades at the end of the stage. */
  const ECHOES = {
    grunt: { name: 'Husk Pounce', icon: 'claw', col: '#ff9a6b' },
    caster: { name: 'Hex Sigils', icon: 'rift', col: '#c8a8ff' },
    brute: { name: 'Seismic Slam', icon: 'quake', col: '#d8c08a' },
    stalker: { name: 'Shade Lunge', icon: 'shadowstep', col: '#9a96ff' },
    warden: { name: 'Bulwark', icon: 'shield', col: '#7cc8ff' },
    shaman: { name: 'Spirit Mend', icon: 'heal', col: '#8dffb0' },
    mite: { name: 'Rift Fuse', icon: 'mine', col: '#ffb347' },
    flyer: { name: 'Sky Stoop', icon: 'dive', col: '#ffd76b' },
    reaver: { name: 'Chain Yank', icon: 'hook', col: '#c9c2d8' },
    toller: { name: 'Toll Ring', icon: 'resonance', col: '#f0c060' },
  };
  const ECHO_DASH = { id: 'echo_dash', name: 'Echo', slot: 'echo', kind: 'dash', pose: 'dash', icon: 'shadowstep', cd: 0, windup: 0.06, active: 0.2, recover: 0.28, speed: 1250, dmg: 14, knock: 820, lift: 0.4, invuln: true };
  function grantEcho(f, t) {
    const E = ECHOES[t.kind];
    if (!E || !f || !f.isPlayer || online || mode === 'tutorial') return;
    const c = t.center();
    f.echo = t.kind; f.echoT = 0;
    fx.soul(c.x, c.y - 30, E.col, 16);
    fx.text(c.x, c.y - 170, 'ECHO: ' + E.name.toUpperCase(), E.col, 20, { dur: 1.4 });
    hooks.onEcho && hooks.onEcho(E);
  }
  function foesNear(f, r) {
    const c = f.center();
    return opponents(f).filter(t => t.alive && !blocked(t) && !t.decor && dist(t.root.x, t.root.y, c.x, c.y) < r)
      .sort((a, b) => dist(a.root.x, a.root.y, c.x, c.y) - dist(b.root.x, b.root.y, c.x, c.y));
  }
  function castEcho(f) {
    const k = f.echo, E = ECHOES[k];
    if (!E || !f.alive || f.brokenT > 0 || (f.hold && !f.hold.free)) return false;
    if (f.silenceT > 0) { Sfx.denied(); return false; }
    const c = f.center(), near = foesNear(f, 2000), tgt = near[0];
    const dash = (over) => {
      const mv = Object.assign({}, ECHO_DASH, over);
      const tx = tgt ? tgt.center().x : c.x + f.facing * 300, ty = tgt ? tgt.center().y : c.y;
      if (f.action) f.action = null;
      f.cds[mv.id] = 0;
      return tryMove(f, mv, tx, ty);
    };
    const hit = (t, o) => { const tc = t.center(); applyHit(f, t, Object.assign({ mv: null, el: 'spirit', dmg: 12, knock: 600, lift: 0.5, dirX: Math.sign(tc.x - c.x) || f.facing, dirY: -0.4, idx: P.PELVIS, px: tc.x, py: tc.y }, o)); };
    let ok = true;
    switch (k) {
      case 'grunt': ok = dash({ id: 'echo_pounce', speed: 1250 }); break;
      case 'stalker':
        ok = dash({ id: 'echo_lunge', speed: 1550, dmg: 16, knock: 720 });
        if (ok) { f.vanish = Math.max(f.vanish || 0, 1.6); f.counterT = Math.max(f.counterT, 1.6); }
        break;
      case 'flyer': {
        ok = dash({ id: 'echo_stoop', speed: 1450, dmg: 15, knock: 760, lift: 0.7 });
        if (ok && tgt) { const tc = tgt.center(), l = Math.hypot(tc.x - c.x, tc.y - c.y) || 1; f.dash.vx = (tc.x - c.x) / l * 1450; f.dash.vy = (tc.y - c.y) / l * 1450; }
        break;
      }
      case 'warden':
        ok = dash({ id: 'echo_bash', speed: 1050, dmg: 10, knock: 1150, lift: 0.25 });
        f.shield = Math.max(f.shield || 0, f.maxHp * 0.35); f.shieldT = 6;
        fx.ring(c.x, c.y, E.col, 120, 0.4, 10); Sfx.shield(); ok = true;
        break;
      case 'shaman':
        heal(f, f.maxHp * 0.28);
        for (const s in f.status) if (s !== 'shock') f.status[s] = 0;
        fx.ring(c.x, c.y, E.col, 150, 0.5, 10); fx.burst(c.x, c.y, E.col, 26, 300);
        break;
      case 'mite':
        fx.ring(c.x, c.y, E.col, 220, 0.4, 14); fx.burst(c.x, c.y, '#fff1c8', 30, 520); fx.burst(c.x, c.y, E.col, 24, 380);
        shake = Math.max(shake, 12); hitstop = Math.max(hitstop, 0.07); Sfx.boom(1.1);
        for (const t of foesNear(f, 210)) hit(t, { dmg: 18, knock: 960, lift: 0.8 });
        break;
      case 'caster': {
        const picks = near.filter(t => t.root.plat || platformBelow(t.root.x, t.root.y - 20, 700)).slice(0, 3);
        if (!picks.length) { ok = false; break; }
        for (const t of picks) {
          const isl = t.root.plat || platformBelow(t.root.x, t.root.y - 20, 700);
          hexes.push({ isl, ox: clamp(t.root.x, isl.left + 20, isl.right - 20) - isl.x, t: 0, arm: 0.55, r: 86, owner: f, el: 'spirit', col: E.col, done: 0 });
        }
        Sfx.charge();
        break;
      }
      case 'brute': {
        const isl = f.root.grounded ? f.root.plat : platformBelow(f.root.x, f.root.y, 900);
        if (!isl) { ok = false; break; }
        const x = clamp(f.root.x, isl.left + 4, isl.right - 4);
        for (const dir of [-1, 1]) quakes.push({ isl, ox: x - isl.x, dir, speed: 720, owner: f, el: 'spirit', hit: false, age: 0 });
        fx.chunks(x, isl.top - 6, '#8d8a96', 14, 420, 9); fx.ring(x, isl.top - 10, E.col, 140, 0.35, 10);
        shake = Math.max(shake, 10); Sfx.boom(1);
        break;
      }
      case 'reaver': {
        const t = foesNear(f, 720)[0];
        if (!t) { ok = false; break; }
        const tc = t.center();
        yanks.push({ f, t, x: tc.x, y: tc.y, life: 0.35 });
        applyHit(f, t, { mv: { shock: 1.0 }, el: 'spirit', dmg: 10, knock: Math.min(900, Math.abs(tc.x - c.x) * 1.5 + 260), lift: 0.55, dirX: Math.sign(c.x - tc.x) || -f.facing, dirY: -0.5, idx: P.HEAD, px: tc.x, py: tc.y });
        Sfx.chain(); Sfx.thud();
        break;
      }
      case 'toller':
        tolls.push({ x: c.x, y: c.y, r: 20, max: 340, speed: 900, t: 0, hit: true, hasted: new Set(), owner: f, mine: true });
        for (const t of foesNear(f, 330)) hit(t, { mv: { shock: 1.5 }, dmg: 7, knock: 380, lift: 0.4 });
        Sfx.bell(1); shake = Math.max(shake, 8);
        break;
    }
    if (!ok) { Sfx.denied(); return false; }
    fx.soul(c.x, c.y - 20, E.col, 12);
    fx.text(c.x, c.y - 120, E.name.toUpperCase(), E.col, 22, { dur: 0.9 });
    f.echo = null;
    if (run) run.echoes = (run.echoes || 0) + 1;
    return true;
  }
  function updateHexes(dt) {
    for (const h of hexes) {
      h.t += dt;
      const x = h.isl.x + h.ox, y = h.isl.top;
      if (!h.done && (!h.owner.alive || h.owner.gone)) { h.done = 1; h.t = h.arm; h.fizzle = true; continue; }
      if (!h.done && Math.random() < dt * 24) fx.add({ x: x + rand(-h.r, h.r) * 0.8, y: y - 2, vx: 0, vy: -rand(60, 160), g: 0, color: h.col, size: rand(2, 3.5), life: 0.5 });
      if (!h.done && h.t >= h.arm) {
        h.done = 1; h.t = h.arm;
        shake = Math.max(shake, 6); Sfx.boom(0.7);
        fx.burst(x, y - 40, h.col, 22, 420); fx.ring(x, y - 10, h.col, h.r * 1.3, 0.35, 8);
        if (h.owner.isPlayer) {
          for (const t of opponents(h.owner)) if (t.alive && !blocked(t) && Math.abs(t.root.x - x) < h.r && t.root.y <= y + 10 && t.root.y > y - 190)
            applyHit(h.owner, t, { mv: { shock: 0.5 }, el: 'spirit', dmg: 15, knock: 640, lift: 1.1, dirX: Math.sign(t.root.x - x) || 1, dirY: -0.6, idx: P.PELVIS, px: t.root.x, py: y - 60 });
        } else if (player && Math.abs(player.root.x - x) < h.r && player.root.y <= y + 10 && player.root.y > y - 190) hazardHit(h.owner, player, 12, 560, 1.1, Math.sign(player.root.x - x) || 1, player.root.x, y - 60, h.el);
      }
    }
    hexes = hexes.filter(h => !h.done || h.t < h.arm + 0.45);
  }
  function updateQuakes(dt) {
    for (const q of quakes) {
      q.age += dt; q.ox += q.dir * q.speed * dt;
      const x = q.isl.x + q.ox;
      if (x < q.isl.left || x > q.isl.right) { q.dead = true; continue; }
      if (Math.random() < dt * 40) fx.chunks(x, q.isl.top - 4, '#8d8a96', 1, 260, 5);
      if (q.owner.isPlayer) {
        for (const t of opponents(q.owner)) if (t.alive && !blocked(t) && !(q.hitSet || (q.hitSet = new Set())).has(t) && t.root.plat === q.isl && Math.abs(t.root.x - x) < 44) {
          q.hitSet.add(t); applyHit(q.owner, t, { mv: { shock: 0.4 }, el: 'spirit', dmg: 14, knock: 700, lift: 1.1, dirX: q.dir, dirY: -0.6, idx: P.PELVIS, px: x, py: q.isl.top - 40 });
        }
        continue;
      }
      if (!q.hit && player && player.root.grounded && player.root.plat === q.isl && Math.abs(player.root.x - x) < 36) {
        q.hit = true; hazardHit(q.owner, player, 13, 520, 1.15, q.dir, x, q.isl.top - 40, q.el);
      }
    }
    quakes = quakes.filter(q => !q.dead && q.age < 3);
  }
  // an iron chain, link by link, from (x0,y0) to (x1,y1)
  function drawChainLinks(c, x0, y0, x1, y1) {
    const L = Math.hypot(x1 - x0, y1 - y0); if (L < 2) return;
    const a = Math.atan2(y1 - y0, x1 - x0), n = Math.floor(L / 9);
    c.save(); c.lineWidth = 2.6;
    for (let i = 0; i <= n; i++) {
      const u = i / Math.max(1, n), x = lerp(x0, x1, u), y = lerp(y0, y1, u);
      c.strokeStyle = i % 2 ? '#3a3640' : '#8d8a96';
      c.beginPath(); c.ellipse(x, y, 6, i % 2 ? 1.6 : 3.4, a, 0, TAU); c.stroke();
    }
    c.restore();
  }
  // the Reaver's crescent hook, pointing along a
  function drawHookHead(c, x, y, a, sc) {
    c.save(); c.translate(x, y); c.rotate(a); c.scale(sc || 1, sc || 1);
    c.fillStyle = '#3a3640'; c.fillRect(-10, -3, 14, 6);                               // the eye of the hook
    c.lineCap = 'round';
    c.strokeStyle = '#2a2530'; c.lineWidth = 9; c.beginPath(); c.arc(10, -10, 18, Math.PI * 0.55, Math.PI * 1.95); c.stroke();
    c.strokeStyle = '#e8e0d0'; c.lineWidth = 6; c.beginPath(); c.arc(10, -10, 18, Math.PI * 0.6, Math.PI * 1.9); c.stroke();
    c.strokeStyle = '#a89e8a'; c.lineWidth = 2; c.beginPath(); c.arc(10, -10, 15, Math.PI * 0.7, Math.PI * 1.6); c.stroke();
    c.fillStyle = '#e8e0d0'; c.beginPath(); c.moveTo(26, -16); c.lineTo(36, -24); c.lineTo(28, -8); c.closePath(); c.fill();   // barb
    c.restore();
  }
  function drawRoleKit(c) {
    for (const C of chains) {
      const tx = C.x + Math.cos(C.a) * C.len, ty = C.y + Math.sin(C.a) * C.len;
      drawChainLinks(c, C.x, C.y, tx, ty);
      drawHookHead(c, tx, ty, C.a, 1);
    }
    for (const e of enemies) {
      if (e.zip && e.alive) {
        const Z = e.zip, h = e.hand(), full = dist(h.x, h.y, Z.ax, Z.ay), u = Z.phase === 'throw' ? Math.min(1, Z.len / full) : 1;
        const tx = lerp(h.x, Z.ax, u), ty = lerp(h.y, Z.ay, u);
        drawChainLinks(c, h.x, h.y, tx, ty); drawHookHead(c, tx, ty, Math.atan2(Z.ay - h.y, Z.ax - h.x), 0.9);
      }
      if (e.hasteT > 0 && e.alive) {
        // hastened by the toll: a gold sound-arc pulses over its head
        const hd = e.head(), p = (time * 2) % 1;
        c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = rgba('#ffd27a', 0.7 * (1 - p)); c.lineWidth = 3;
        c.beginPath(); c.arc(hd.x, hd.y - 30 * e.s, 10 + p * 18, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); c.restore();
      }
      const A = e.action;
      if (!A || A.fired || !e.alive) continue;
      if (A.move.id === 'reaver_hook') {
        // the tell: the hook whirls overhead, and a chain-dashed line tracks the hero, then locks red
        const k = Math.min(1, A.t / A.move.windup), locked = A.t >= A.move.windup * 0.66, h = e.hand(), hd = e.head();
        const L = lerp(640, 820, Math.min(e.ai.d, 1));
        c.save(); c.strokeStyle = rgba(locked ? '#ff4d5e' : '#e8e0d0', 0.25 + k * 0.6); c.lineWidth = locked ? 3 + k * 5 : 2.5; c.setLineDash([12, 9]); c.lineDashOffset = -time * 90;
        c.beginPath(); c.moveTo(h.x, h.y); c.lineTo(h.x + Math.cos(e.aim) * L, h.y + Math.sin(e.aim) * L); c.stroke(); c.restore();
        const sa = time * 16, sx = hd.x + Math.cos(sa) * 34 * e.s, sy = hd.y - 34 * e.s + Math.sin(sa) * 12 * e.s;
        drawChainLinks(c, h.x, h.y, sx, sy); drawHookHead(c, sx, sy, sa + Math.PI / 2, 0.8);
      } else if (A.move.id === 'toll_bell') {
        // the tell: the bell's rune swells, and the ring's reach shows on the ground as a gold band
        const k = Math.min(1, A.t / A.move.windup), b = e.bellAt || e.center(), R = lerp(380, 460, Math.min(e.ai.d, 1));
        c.save(); c.globalCompositeOperation = 'lighter';
        Glow.draw(c, '#ffd27a', b.x, b.y, 30 + k * 40, 0.3 + k * 0.5);
        c.strokeStyle = rgba('#ffd27a', 0.12 + k * 0.4); c.lineWidth = 3; c.setLineDash([10, 10]); c.lineDashOffset = time * 40;
        c.beginPath(); c.arc(b.x, b.y, R, 0, TAU); c.stroke();
        c.restore();
      }
    }
    for (const T of tolls) {
      // the toll: a hard gold ring of sound with two fading echoes behind it
      const fade = 1 - T.r / T.max;
      c.save(); c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        const r = T.r - i * 26; if (r <= 0) continue;
        c.strokeStyle = rgba(i ? '#ffb347' : '#ffe9a8', (0.9 - i * 0.3) * fade); c.lineWidth = i ? 3 : 7;
        c.beginPath(); c.arc(T.x, T.y, r, 0, TAU); c.stroke();
      }
      c.restore();
    }
    // Chain Yank echoes: a spectral chain from the hero's hand to the yanked foe
    for (const Y of yanks) {
      if (!Y.f.alive) continue;
      const h = Y.f.hand(), tc = Y.t.alive ? Y.t.center() : Y;
      c.save(); c.globalAlpha = Math.min(1, Y.life * 4);
      drawChainLinks(c, h.x, h.y, tc.x, tc.y);
      c.globalCompositeOperation = 'lighter'; c.strokeStyle = rgba('#d8ccff', 0.35); c.lineWidth = 8;
      c.beginPath(); c.moveTo(h.x, h.y); c.lineTo(tc.x, tc.y); c.stroke();
      c.restore();
    }
    // a held Soul Echo: a wisp of the purified foe's soul circling the hero's head
    if (player && player.echo && player.alive && ECHOES[player.echo]) {
      const E = ECHOES[player.echo], hd = player.head(), a = (player.echoT || 0) * 3.2;
      const x = hd.x + Math.cos(a) * 34, y = hd.y - 26 + Math.sin(a) * 12, pulse = 1 + Math.sin((player.echoT || 0) * 7) * 0.12;
      c.save(); c.globalCompositeOperation = 'lighter';
      const g = c.createRadialGradient(x, y, 0, x, y, 22 * pulse);
      g.addColorStop(0, rgba('#ffffff', 0.95)); g.addColorStop(0.3, rgba(E.col, 0.75)); g.addColorStop(1, rgba(E.col, 0));
      c.fillStyle = g; c.beginPath(); c.arc(x, y, 22 * pulse, 0, TAU); c.fill();
      for (let i = 1; i <= 4; i++) {
        const b = a - i * 0.22;
        c.fillStyle = rgba(E.col, 0.5 - i * 0.1); c.beginPath(); c.arc(hd.x + Math.cos(b) * 34, hd.y - 26 + Math.sin(b) * 12, 5 - i, 0, TAU); c.fill();
      }
      c.restore();
    }
    // silenced: a small bell with a seal ring over the hero's head
    if (player && player.silenceT > 0 && player.alive) {
      const hd = player.head(), y = hd.y - 58, a = Math.min(1, player.silenceT * 3);
      c.save(); c.globalAlpha = a;
      c.strokeStyle = '#ffd27a'; c.lineWidth = 3; c.beginPath(); c.arc(hd.x, y, 16, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, player.silenceT / 2.6)); c.stroke();
      c.fillStyle = '#c98a3a'; c.beginPath(); c.moveTo(hd.x - 8, y + 6); c.quadraticCurveTo(hd.x - 8, y - 9, hd.x, y - 9); c.quadraticCurveTo(hd.x + 8, y - 9, hd.x + 8, y + 6); c.closePath(); c.fill();
      c.fillStyle = '#ffe9a8'; c.fillRect(hd.x - 9, y + 5, 18, 2.5); c.beginPath(); c.arc(hd.x, y + 9, 2.4, 0, TAU); c.fill();
      c.strokeStyle = '#ff4d5e'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(hd.x - 12, y + 10); c.lineTo(hd.x + 12, y - 10); c.stroke();
      c.restore();
    }
  }
  function drawHexesQuakes(c) {
    drawRoleKit(c);
    for (const h of hexes) {
      const x = h.isl.x + h.ox, y = h.isl.top, k = Math.min(1, h.t / h.arm);
      c.save(); c.translate(x, y - 3);
      if (!h.done) {
        c.globalCompositeOperation = 'lighter';
        c.scale(1, 0.32);
        c.strokeStyle = rgba(h.col, 0.5 + k * 0.5); c.lineWidth = 6;
        c.beginPath(); c.arc(0, 0, h.r, 0, TAU); c.stroke();
        c.strokeStyle = rgba('#ffffff', 0.25 + k * 0.5); c.lineWidth = 2;
        c.beginPath(); c.arc(0, 0, h.r * 1.08, 0, TAU); c.stroke();
        c.fillStyle = rgba(h.col, 0.15 + k * 0.35); c.beginPath(); c.arc(0, 0, h.r * k, 0, TAU); c.fill();
        c.rotate(time * 1.5);
        c.lineWidth = 3; c.beginPath();
        for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, b = a + TAU / 6 * 2; c.moveTo(Math.cos(a) * h.r * 0.78, Math.sin(a) * h.r * 0.78); c.lineTo(Math.cos(b) * h.r * 0.78, Math.sin(b) * h.r * 0.78); }
        c.stroke();
      } else if (!h.fizzle) {
        // the eruption: a column of the Hexer's light
        const u = (h.t - h.arm) / 0.45, a = 1 - u;
        c.globalCompositeOperation = 'lighter';
        const g = c.createLinearGradient(0, -220, 0, 0);
        g.addColorStop(0, rgba(h.col, 0)); g.addColorStop(1, rgba(h.col, 0.8 * a));
        c.fillStyle = g; c.fillRect(-h.r * 0.6 * (1 - u * 0.5), -220, h.r * 1.2 * (1 - u * 0.5), 220);
        c.fillStyle = rgba('#ffffff', 0.7 * a); c.fillRect(-h.r * 0.15, -200, h.r * 0.3, 200);
      }
      c.restore();
    }
    for (const q of quakes) {
      const x = q.isl.x + q.ox, y = q.isl.top;
      c.save();
      for (let i = 0; i < 5; i++) {
        const px = x - q.dir * i * 16, hgt = (34 - i * 6) * (1 - q.age * 0.2);
        if (px < q.isl.left || px > q.isl.right || hgt <= 0) continue;
        c.fillStyle = i === 0 ? '#c9c2b4' : '#8d8a96';
        c.beginPath(); c.moveTo(px - 9, y); c.lineTo(px - 2 * q.dir, y - hgt); c.lineTo(px + 9, y); c.closePath(); c.fill();
      }
      c.globalCompositeOperation = 'lighter';
      c.fillStyle = rgba(AURA[q.el] || '#ffd27a', 0.35); c.fillRect(x - 20, y - 4, 40, 4);
      c.restore();
    }
  }

  /* role AIs (return true when they have decided this frame) */
  function blinkAway(e) {
    const ai = e.ai, me = e.root, pr = player.root;
    if ((ai.blinkCd || 0) > 0) return false;
    const far = islands.filter(i => i !== me.plat && i.w >= 160).sort((a, b) => Math.abs(b.x - pr.x) - Math.abs(a.x - pr.x))[0];
    if (!far) return false;
    const c = e.center(); fx.burst(c.x, c.y, AURA[e.el] || '#ffffff', 14, 260);
    teleport(e, far.x + rand(-far.w * 0.25, far.w * 0.25), far.top); ai.blinkCd = 6;
    fx.burst(e.root.x, far.top - 50, AURA[e.el] || '#ffffff', 14, 260); Sfx.portal();
    return true;
  }
  // Lantern Hexer: curse the ground where the hero will be, two sigils at most; blink away when cornered
  function hexerAI(e, dt) {
    const ai = e.ai, me = e.root, pr = player.root;
    ai.blinkCd = Math.max(0, (ai.blinkCd || 0) - dt);
    if (me.grounded && pr.grounded && me.plat === pr.plat && Math.abs(pr.x - me.x) < 190 && blinkAway(e)) return true;
    const mine = hexes.filter(h => h.owner === e && !h.done).length;
    if (mine < 2 && (e.cds[HEX_SIGIL.id] || 0) <= 0 && me.grounded) {
      const lead = clamp(player.root.vx * 0.35, -140, 140);
      const isl = (pr.grounded && pr.plat) || platformBelow(pr.x, pr.y - 5, 700);
      if (isl && Math.abs(pr.x - me.x) < 1200) {
        ai.hexAt = { isl, x: clamp(pr.x + lead, isl.left + 30, isl.right - 30) };
        e.facing = pr.x >= me.x ? 1 : -1;
        const pc = player.chest(); e.aim = Math.atan2(pc.y - e.chest().y, pc.x - e.chest().x);
        if (tryMove(e, HEX_SIGIL, pc.x, pc.y)) return true;
      }
    }
    return false;
  }
  // Grave Ox: plods in and slams when the hero shares its island
  function titanAI(e, dt) {
    const me = e.root, pr = player.root;
    if ((e.cds[TITAN_SLAM.id] || 0) <= 0 && me.grounded && pr.grounded && me.plat === pr.plat && Math.abs(pr.x - me.x) < 620 && Math.abs(pr.x - me.x) > 70) {
      e.facing = pr.x >= me.x ? 1 : -1;
      return tryMove(e, TITAN_SLAM, pr.x, pr.y);
    }
    return false;
  }
  // Chain Reaver: hooks from mid range, zips across gaps on its chain, and backs off to hook range when crowded
  function reaverAI(e, dt) {
    const ai = e.ai, me = e.root, pr = player.root;
    ai.zipCd = Math.max(0, (ai.zipCd || 0) - dt);
    if (e.zip) { e.input.x = 0; return true; }
    if (e.hookOut || player.hold) { e.input.x = 0; return !!player.hold; }
    const pc = player.chest(), ec = e.chest(), k = clamp(ai.d, 0, 1);
    const dd = dist(pc.x, pc.y, ec.x, ec.y), dx = pr.x - me.x, adx = Math.abs(dx), dy = pc.y - ec.y;
    const ready = (e.cds[REAVER_HOOK.id] || 0) <= 0;
    if (ready && me.grounded && dd > 170 && dd < lerp(600, 760, k) && dy > -280) {
      e.facing = dx >= 0 ? 1 : -1;
      if (tryMove(e, REAVER_HOOK, pc.x, pc.y)) return true;
    }
    const myIsl = me.grounded ? me.plat : null;
    const goal = (pr.grounded && pr.plat) || platformBelow(pr.x, pr.y - 5, 900);
    if (myIsl && goal && goal !== myIsl && ai.zipCd <= 0) {
      const ax = clamp(me.x, goal.left + 40, goal.right - 40), ay = goal.top;
      const d2 = dist(me.x, me.y, ax, ay);
      if (d2 > 170 && d2 < 760) { startZip(e, goal, ax, ay); return true; }
    }
    // crowded with the hook nearly ready: step back out to hook range (up close it claws like anyone)
    if (me.grounded && myIsl && myIsl === goal && adx < 230 && (e.cds[REAVER_HOOK.id] || 0) < 0.8) {
      let dir = -Math.sign(dx) || 1;
      if (!groundAt(me.x + dir * 60, me.y, 12)) return false;
      e.input.x = dir; e.facing = Math.sign(dx) || 1;
      return true;
    }
    return false;
  }
  // Tollkeeper: turns slowly (its bell, on its back, is its weak point), keeps a middle distance and tolls
  function tollerAI(e, dt) {
    const ai = e.ai, me = e.root, pr = player.root;
    const want = Math.sign(pr.x - me.x) || 1, k = clamp(ai.d, 0, 1.2);
    if (ai.wf == null) ai.wf = want;
    if (want !== ai.wf) { ai.turnT = (ai.turnT || 0) + dt; if (ai.turnT > lerp(1.0, 0.55, Math.min(k, 1))) { ai.wf = want; ai.turnT = 0; } }
    else ai.turnT = 0;
    e.facing = ai.wf;
    const pc = player.chest(), ec = e.chest(), dd = dist(pc.x, pc.y, ec.x, ec.y), adx = Math.abs(pr.x - me.x);
    if ((e.cds[TOLL_BELL.id] || 0) <= 0 && me.grounded && dd < lerp(330, 420, Math.min(k, 1)) && pr.grounded && Math.abs(pr.y - me.y) < 200 && !tolls.some(t => t.owner === e)) {
      if (tryMove(e, TOLL_BELL, pc.x, pc.y)) { e.facing = ai.wf; return true; }
    }
    const mv = ai.kit.melee;
    if (mv && (e.cds[mv.id] || 0) <= 0 && want === ai.wf && dd < (mv.reach + 34) * e.s && Math.abs(pr.y - me.y) < 110) {
      if (tryMove(e, mv, pc.x, pc.y)) { e.facing = ai.wf; return true; }
    }
    if (me.grounded && pr.grounded && me.plat === pr.plat) {
      let dir = adx > 300 ? want : adx < 150 ? -want : 0;
      if (dir && !groundAt(me.x + dir * 60, me.y, 12)) dir = 0;
      e.input.x = dir * 0.7;
      return true;
    }
    return false;
  }
  // Rift Mite: run at the hero and light the fuse when close
  function miteAI(e, dt) {
    const me = e.root, pr = player.root;
    if (e.fuse > 0) { e.input.x = e.batted ? 0 : Math.sign(pr.x - me.x) * 0.25; return true; }
    const pc = player.chest(), ec = e.chest();
    if (Math.hypot(pc.x - ec.x, pc.y - ec.y) < 120) {
      e.fuse = lerp(1.15, 0.85, Math.min(e.ai.d, 1.2));
      fx.text(ec.x, ec.y - 50, '!', '#ff6b4a', 30, { dur: 0.6 }); Sfx.denied();
      return true;
    }
    return false;
  }
  function miteBoom(e, att, popped) {
    if (e.blown) return;
    e.blown = true;
    const c = e.center(), R = popped ? 120 : 160;
    shake = Math.max(shake, popped ? 8 : 12); Sfx.boom(popped ? 0.8 : 1.1);
    fx.ring(c.x, c.y, '#ffb35a', R, 0.35, 12); fx.burst(c.x, c.y, '#ffb35a', 26, 520); fx.burst(c.x, c.y, '#fff0b0', 12, 300);
    // it hurts everyone in reach: the hero if it went off on them, its own pack if it was knocked into them
    for (const t of enemies.concat(player ? [player] : [])) {
      if (t === e || !t.alive || t.decor) continue;
      const tc = t.center(), d = Math.hypot(tc.x - c.x, tc.y - c.y);
      if (d > R) continue;
      if (t.isPlayer) { if (!popped) hazardHit(e, t, 14, 620, 0.9, Math.sign(tc.x - c.x) || 1, tc.x, tc.y, e.el); }
      else hazardHit(att && att.isPlayer ? att : e, t, popped ? 16 : 26, 620, 0.9, Math.sign(tc.x - c.x) || 1, tc.x, tc.y, 'none');
    }
    if (e.alive) kill(e, null, 0, -300, P.PELVIS);
  }
  // Skyfang: hover above and to the side, telegraph a dive along a line, strike through, climb back up
  // a Skyfang's body (root) floats between these heights above the ground under the hero:
  // the hero's single jump lifts its chest ~290 px, so a jump-swing always connects
  const FLY_BAND_HI = 170, FLY_BAND_LO = 110;
  function flyerAI(e, dt) {
    const ai = e.ai, me = e.root, F = ai.fly;
    ai.nav = null;
    if (e.groundT > 0 || e.mode !== 'active' || e.brokenT > 0) return false;
    if (!player || !player.alive || state !== 'play') { e.input.x = 0; me.vy *= 0.9; return true; }
    if (me.grounded) { me.y -= 10; me.vy = Math.min(me.vy, -420); }   // take off: clear the ground before steering
    e.gMul = 1e-4; e.flying = true; me.grounded = false; me.plat = null; me.ghostTo = null;
    const pc = player.chest();
    F.t += dt;
    const steer = (tx, ty, sp) => {
      const dx = tx - me.x, dy = ty - me.y, L = Math.hypot(dx, dy) || 1, v = Math.min(sp, L * 3);
      me.vx += (dx / L * v - me.vx) * Math.min(1, dt * 5); me.vy += (dy / L * v - me.vy) * Math.min(1, dt * 5);
      e.input.x = clamp(me.vx / e.speed, -1, 1);
    };
    // the hover band hangs off the GROUND under the hero, never off the hero's live height, so a
    // jump no longer drags it upward: its body always sits where one jump plus a swing reaches
    const pr = player.root;
    const gIsl = (pr.grounded && pr.plat) || platformBelow(pr.x, pr.y - 10, 1400);
    const gy = gIsl ? gIsl.top : Math.min(pr.y, H - 120);
    const bandTop = gy - FLY_BAND_HI, bandLow = gy - FLY_BAND_LO;
    if (me.y < bandTop - 20) F.highT = (F.highT || 0) + dt; else F.highT = 0;
    if (F.highT > 1.2) { me.vy = Math.max(me.vy, 260); }   // drifted out of reach: sink back into the band
    if (F.mode === 'rise' || F.mode === 'down') { F.mode = 'hover'; F.t = 0; F.hold = rand(1.8, 2.8) * lerp(1.2, 0.8, Math.min(ai.d, 1)); }
    if (F.mode === 'hover') {
      const tx = clamp(pc.x + F.side * 200, 80, W - 80), ty = clamp(lerp(bandTop, bandLow, 0.5) + Math.sin(F.t * 3) * 14, Math.max(110, bandTop), bandLow);
      steer(tx, ty, e.speed);
      e.facing = pc.x >= me.x ? 1 : -1;
      if (F.t > F.hold && !e.action && Math.hypot(pc.x - me.x, pc.y - me.y) < 520) { F.mode = 'tele'; F.t = 0; F.tx = pc.x + player.root.vx * 0.2; F.ty = pc.y; Sfx.denied(); }
    } else if (F.mode === 'tele') {
      me.vx *= 0.85; me.vy *= 0.85; e.input.x = 0;
      const dx = F.tx - me.x, dy = F.ty - me.y; e.aim = Math.atan2(dy, dx); e.facing = dx >= 0 ? 1 : -1;
      if (F.t > lerp(0.7, 0.5, Math.min(ai.d, 1.2))) {
        const L = Math.hypot(dx, dy) || 1, sp = 1150;
        e.dash = { t: (L + 160) / sp, vx: dx / L * sp, vy: dy / L * sp };
        F.mode = 'dive'; F.t = 0; F.hit = false; Sfx.dash(e.el);
      }
    } else if (F.mode === 'dive') {
      if (!F.hit && player.invuln <= 0) {
        const ec = e.center();
        if (Math.hypot(pc.x - ec.x, pc.y - ec.y) < 56 * e.s + 20) { F.hit = true; hazardHit(e, player, 11, 520, 0.45, Math.sign(me.vx) || 1, pc.x, pc.y, e.el); }
      }
      if (!e.dash || F.t > 1) { F.mode = 'climb'; F.t = 0; F.side = -F.side; }
    } else if (F.mode === 'climb') {
      steer(me.x + F.side * 120, Math.max(110, bandTop), e.speed * 1.2);
      if (F.t > 0.7) { F.mode = 'hover'; F.t = 0; F.hold = rand(1.6, 2.6) * lerp(1.2, 0.8, Math.min(ai.d, 1)); }
    }
    me.x = clamp(me.x, 40, W - 40);
    if (F.mode !== 'dive' && me.y < bandTop - 40) me.y = lerp(me.y, bandTop - 40, Math.min(1, dt * 6));   // hard ceiling
    return true;
  }
  // Great Spirit, phase two on: rift sigils open under the hero and across the altar
  function bossRift(e, dt) {
    const ai = e.ai;
    ai.sigilT = (ai.sigilT == null ? 3 : ai.sigilT) - dt;
    if (ai.sigilT <= 0 && player && player.alive) {
      ai.sigilT = ai.phases >= 3 ? 6.5 : 8.5;
      const pr = player.root, isl = (pr.grounded && pr.plat) || platformBelow(pr.x, pr.y - 5, 700);
      const spots = [];
      if (isl) spots.push([isl, clamp(pr.x, isl.left + 40, isl.right - 40)]);
      for (const o of islands) if (o !== isl && Math.random() < 0.6) spots.push([o, o.x + rand(-o.w * 0.3, o.w * 0.3)]);
      for (const [i, x] of spots) hexes.push({ isl: i, ox: x - i.x, t: 0, arm: 1.2, r: 80, owner: e, el: e.el, col: AURA[e.el] || '#c8a8ff', done: 0 });
      Sfx.cast(e.el);
    }
    // the final phase adds the Grave Ox's shockwave
    const me = e.root, pr = player && player.root;
    if (ai.phases >= 3 && pr && !e.action && (e.cds[TITAN_SLAM.id] || 0) <= 0 && me.grounded && pr.grounded && me.plat === pr.plat && Math.abs(pr.x - me.x) > 120 && Math.random() < dt * 0.8) {
      e.facing = pr.x >= me.x ? 1 : -1;
      return tryMove(e, TITAN_SLAM, pr.x, pr.y);
    }
    return false;
  }

  function updateAI(e, dt) {
    const ai = e.ai, me = e.root;
    if (e.decor || e.dummy) { e.input.x = 0; return; }
    ai.jumpCd = Math.max(0, ai.jumpCd - dt);
    // getting up next to the hero: sharper foes roll clear instead of standing into the next string
    if (e.mode === 'active' && ai.lastMode && ai.lastMode !== 'active' && me.grounded && player && player.alive && !ai.rival && e.kind !== 'boss') {
      const away = Math.sign(me.x - player.root.x) || 1;
      if (Math.abs(player.root.x - me.x) < 190 && Math.random() < lerp(0.1, 0.6, clamp(ai.d || 0, 0, 1)) && safeBehind(e, away, 160)) {
        e.dash = { t: 0.16, vx: away * 760, vy: -120 }; me.grounded = false; me.plat = null; e.invuln = Math.max(e.invuln, 0.16);
        fx.burst(me.x, me.y, '#ffffff', 6, 140, { life: 0.25 });
      }
    }
    ai.lastMode = e.mode;
    if (e.mode !== 'active') { e.input.x = 0; return; }
    if (e.engulf || e.stopT > 0) { e.input.x = 0; return; }
    if (e.puppet) { puppetAI(e, dt); return; }
    if (counting()) { e.input.x = 0; return; }
    if (e.kind === 'flyer' && flyerAI(e, dt)) return;
    if (ai.net) { e.input.x = e.netInput || 0; return; }
    if (player && player.vanish > 0 && me.grounded) {
      // New Moon: the hero is gone; mill about where they were last seen
      if (!ai.wander || Math.random() < dt * 1.2) ai.wander = pick([-1, 0, 0, 1]);
      let w = ai.wander;
      if (w && !groundAt(me.x + Math.sign(w) * 50, me.y, 10)) { w = -w; ai.wander = w; }
      e.input.x = w * 0.6;
      return;
    }
    if (e.status.fear > 0 && me.grounded && player) {
      // panic: run from the hero, but not over the edge
      let w = -Math.sign(player.root.x - me.x) || 1;
      if (!groundAt(me.x + w * 50, me.y, 10)) w = 0;
      e.input.x = w;
      return;
    }
    if (e.status.confuse > 0 && me.grounded) {
      // lost in smoke: wander, never attack, but still refuse to walk off an edge
      if (!ai.wander || Math.random() < dt * 1.5) ai.wander = pick([-1, -0.5, 0, 0.5, 1]);
      let w = ai.wander;
      if (w && !groundAt(me.x + Math.sign(w) * 50, me.y, 10)) { w = -w; ai.wander = w; }
      e.input.x = w;
      return;
    }
    if (!me.grounded && !platformBelow(me.x, me.y - 5, 900)) {
      const isl = nearestIsland(me.x);
      e.input.x = Math.sign(isl.x - me.x);
      if (e.kind === 'boss' || ai.rival) {
        // recover like a player: double/triple jump as soon as the fall starts, never at the last moment
        if (me.vy > -60 && me.jumps < e.maxJumps && ai.jumpCd <= 0) { e.jump(); ai.jumpCd = 0.22; me.vx += Math.sign(isl.x - me.x) * 160; }
      } else aiRecover(e, dt);
      return;
    }
    if (!player || !player.alive || state !== 'play') { e.input.x = 0; return; }
    if (e.action) { e.input.x = 0; return; }
    if (e.brokenT > 0) { e.input.x = 0; return; }
    if (ai.boss && e.kind === 'boss' && !ai.rival) {
      const ratio = e.hp / e.maxHp;
      if (ai.phases) {
        if (ai.phases === 1 && ratio < 0.66) bossPhase(e, 2);
        else if (ai.phases === 2 && ratio < 0.33) bossPhase(e, 3);
      } else if (ratio < 0.5 && ai.summoned === 0) { ai.summoned = 1; summon(e, 1); }
    }
    if (ai.rival && ai.loadout.length > 1) {
      // swap elements like a player: on a timer, sooner when this kit's powers are spent
      ai.swapT -= dt;
      const spent = ai.kit.powers.length && ai.kit.powers.every(p => (e.cds[p.id] || 0) > 0);
      if (ai.swapT <= 0 || (spent && ai.swapT < 2.5 && ai.d > 0.5)) {
        ai.elIdx = (ai.elIdx + 1) % ai.loadout.length;
        setRivalElement(e, ai.loadout[ai.elIdx]);
        ai.swapT = rand(3.5, 6) * lerp(1.3, 0.75, Math.min(ai.d, 1));
      }
    }
    if (e.kind === 'warden') wardenGuard(e, dt);
    if (e.kind === 'mite' && miteAI(e, dt)) return;
    if (state === 'play' && e.kind !== 'mite' && aiReact(e, dt)) return;
    if (e.kind === 'stalker' && stalkerAI(e, dt)) return;
    if (e.kind === 'shaman' && shamanAI(e, dt)) return;
    if (e.kind === 'caster' && hexerAI(e, dt)) return;
    if (e.kind === 'brute' && titanAI(e, dt)) return;
    if (e.kind === 'reaver' && reaverAI(e, dt)) return;
    if (e.kind === 'toller' && tollerAI(e, dt)) return;
    if (e.kind === 'boss' && ai.phases >= 2 && bossRift(e, dt)) return;
    const engaged = state === 'play' && meleeTactics(e, dt);
    ai.thinkT -= dt;
    if (ai.thinkT > 0) return;
    ai.thinkT = ai.stats.think * rand(0.45, 0.8);

    const pr = player.mode === 'active' ? player.root : { x: player.pelvis.x, y: player.pelvis.y + 50 };
    const dx = pr.x - me.x, dy = pr.y - me.y, adx = Math.abs(dx);
    const kit = ai.kit;
    const pc = player.chest(), ec = e.chest();
    const dd = dist(pc.x, pc.y, ec.x, ec.y);
    e.facing = dx >= 0 ? 1 : -1;
    e.aim = Math.atan2(pc.y - ec.y, pc.x - ec.x);
    const err = () => (Math.random() - 0.5) * 2 * ai.stats.aimErr * dd;
    const ready = mv => mv && (e.cds[mv.id] || 0) <= 0;

    if (!engaged && kit.melee && ready(kit.melee) && dd < (kit.melee.reach + 34) * e.s && Math.abs(dy) < 110) { tryMove(e, kit.melee, pc.x, pc.y); return; }
    // Unleash: bosses Awaken once below half health; rivals unleash when their bond is full
    if (kit.ult && ready(kit.ult) && (ai.rival ? e.bond >= 100 && dd < 700 : e.kind === 'boss' && !ai.awakened && e.hp < e.maxHp * 0.5)) {
      if (tryMove(e, kit.ult, pc.x, pc.y)) { ai.awakened = true; return; }
    }
    for (const pw of kit.powers) {
      if (pw === SHADE_LUNGE || pw.roleOnly) continue;   // role moves pick their own moment (the role AIs)
      if (!ready(pw) || Math.random() > (ai.rival ? 0.5 + 0.4 * Math.min(ai.d, 1) : e.kind === 'boss' ? 0.45 : 0.8)) continue;
      if (pw.kind === 'spell') {
        const A = pw.ai || {};
        const fine = dd >= (A.min || 0) && dd <= (A.max || 600) && Math.abs(dy) <= (A.dy || 220) && (!A.hurt || e.hp < e.maxHp * A.hurt) && (!A.grounded || me.grounded);
        if (fine && tryMove(e, pw, pc.x + err() * 0.5, pc.y + err() * 0.5)) return;
        continue;
      }
      const k = pw.kind;
      const ok = (k === 'nova' || k === 'updraft') ? dd < (pw.radius || 140) * 0.9
        : k === 'heal' ? e.hp < e.maxHp * 0.5
        : k === 'shield' ? e.hp < e.maxHp * 0.8
        : (k === 'dash' || k === 'wave') ? adx < 520 && Math.abs(dy) < 70
        : k === 'slam' ? me.grounded && adx < 420 && Math.abs(dy) < 60
        : k === 'blink' ? dd > 200
        : k === 'beam' ? adx > 150 && Math.abs(dy) < 160
        : k === 'pillars' ? adx < 520 && Math.abs(dy) < 90
        : k === 'orbit' ? dd < 220
        : k === 'pull' ? dd < 400 && dd > 120
        : k === 'crush' ? !player.root.grounded && dd < 650
        : k === 'resonance' ? dd < 520
        : k === 'fatal' ? dd < 560
        : k === 'rhythm' ? ai.rival && dd < 650
        : true;
      if (ok) { tryMove(e, pw, pc.x + err(), pc.y + err()); return; }
    }
    const turn = ai.rival || e.kind === 'boss' || volleyT <= 0;   // shooters take turns, so shots come as a rhythm, not a hail
    if (turn && kit.ranged && ready(kit.ranged) && adx > 110 && dd < (kit.ranged.long ? 1350 : 950) && (e.kind === 'caster' || e.kind === 'shaman' || !kit.melee || adx > 260 || Math.abs(dy) > 120)) {
      if (!ai.rival && e.kind !== 'boss') volleyT = lerp(0.75, 0.4, Math.min(ai.d, 1.2));
      const sp = kit.ranged.speed || 900;
      const tt = dd / sp;
      const tx = pc.x + player.root.vx * Math.min(0.5, tt) * 0.6 + err();
      let ty = pc.y + err();
      if (kit.ranged.grav) ty -= 0.5 * kit.ranged.grav * tt * tt;
      tryMove(e, kit.ranged, tx, ty);
      return;
    }

    if (engaged) return;   // meleeTactics is steering this frame
    // ---- without an attack token, a melee foe spaces itself out instead of crowding in
    if (kit.melee && !ai.token && !ai.rival && e.kind !== 'boss' && me.grounded && player.root.grounded && me.plat === player.root.plat && adx < 340) { holdBack(e); return; }
    // ---- navigation: chase the hero across islands
    const prefer = e.kind === 'mite' ? 0 : !kit.melee ? (e.kind === 'shaman' ? 420 : e.kind === 'caster' ? 380 : 300) : 30;
    const myIsl = me.grounded ? me.plat : null;
    let goal = (player.root.grounded && player.root.plat) || platformBelow(pr.x, pr.y - 5, 900) || nearestIsland(pr.x);
    let dir = 0;
    // bosses wait for the hero on solid ground; rivals only hold back from really small islands,
    // and good ones chase onto anything they can stand on
    const holdBelow = ai.rival ? (ai.d > 0.8 ? 0 : 220) : 320;
    if ((e.kind === 'boss' || ai.rival) && myIsl && goal && goal !== myIsl && goal.right - goal.left < holdBelow) goal = myIsl;
    if ((e.kind === 'boss' || ai.rival) && myIsl && goal === myIsl) {
      const margin = Math.min(150, (myIsl.right - myIsl.left) * 0.3);
      // rivals take the side nearer the island's middle, so the drop is behind the hero
      const side = ai.rival && Math.abs(pr.x - myIsl.x) > 60 ? Math.sign(pr.x - myIsl.x) : Math.sign(dx || 1);
      const want = clamp(pr.x - side * (kit.melee ? 40 : 260), myIsl.left + margin, myIsl.right - margin);
      dir = Math.abs(want - me.x) > 24 ? Math.sign(want - me.x) : 0;
      // keep the void behind the hero, not behind the boss: step around to the open side
      const toEdge = Math.min(me.x - myIsl.left, myIsl.right - me.x);
      if (toEdge < margin) dir = Math.sign(myIsl.x - me.x);
      if (me.grounded && dy < -140 && adx < 200 && ai.jumpCd <= 0) { e.jump(); ai.jumpCd = 0.6; }
      ai.nav = null;
      e.input.x = dir;
      return;
    }
    if (myIsl && goal && myIsl !== goal) {
      const hop = nextHop(myIsl, goal);
      ai.nav = hop;
      const over = me.x > hop.left + 12 && me.x < hop.right - 12;
      if (hop.top < me.y - 30 && over) {
        // directly beneath: jump straight up through it
        if (ai.jumpCd <= 0) { e.jump(); ai.jumpCd = 0.5; }
        dir = Math.sign(hop.x - me.x) * 0.4;
      } else if (hop.top > me.y + 30 && over) {
        if (ai.jumpCd <= 0) { e.drop(); ai.jumpCd = 0.6; }
      } else {
        const edgeX = hop.x > me.x ? hop.left : hop.right;
        dir = Math.sign(edgeX - me.x);
        const gap = Math.abs(edgeX - me.x);
        const noGround = !groundAt(me.x + dir * 44, me.y, 10);
        const rise = me.y - hop.top;
        if (ai.jumpCd <= 0 && (noGround || (rise > 60 && gap < 260) || (rise > -40 && gap < 140))) { e.jump(); ai.jumpCd = 0.5; }
      }
    } else if (!me.grounded && ai.nav) {
      dir = 0;   // mid-jump: aiAir steers onto the target island
    } else {
      ai.nav = null;
      if (adx > prefer + 20) dir = Math.sign(dx);
      else if (prefer > 100 && adx < prefer - 140) dir = -Math.sign(dx);
      if (me.grounded && dir !== 0 && !groundAt(me.x + dir * 50, me.y, 10)) dir = 0;   // never back off an edge
      // hop at a hero standing on the same island but airborne above
      if (me.grounded && dy < -120 && adx < 160 && ai.jumpCd <= 0) { e.jump(); ai.jumpCd = 0.7; }
    }
    if (!me.grounded && !ai.nav && !platformBelow(me.x + dir * 30, me.y - 5, 900)) dir = Math.sign(nearestIsland(me.x).x - me.x);
    e.input.x = dir;
  }

  // a foe on Puppet Strings hunts its own side
  function puppetAI(e, dt) {
    const ai = e.ai, me = e.root;
    const foes = enemies.filter(x => x !== e && x.alive && x.team !== 'player' && !x.decor);
    const t = foes.sort((a, b) => Math.abs(a.root.x - me.x) - Math.abs(b.root.x - me.x))[0];
    if (!t || e.action) { e.input.x = 0; return; }
    const tc = t.center(), ec = e.chest(), dd = dist(tc.x, tc.y, ec.x, ec.y);
    e.facing = tc.x >= me.x ? 1 : -1;
    const ready = mv => mv && (e.cds[mv.id] || 0) <= 0;
    const kit = ai.kit;
    if (kit.melee && ready(kit.melee) && dd < (kit.melee.reach + 40) * e.s) { tryMove(e, kit.melee, tc.x, tc.y); e.input.x = 0; return; }
    if (kit.ranged && ready(kit.ranged) && dd < 800) { tryMove(e, kit.ranged, tc.x, tc.y); e.input.x = 0; return; }
    let dir = Math.abs(tc.x - me.x) > 60 ? Math.sign(tc.x - me.x) : 0;
    if (me.grounded && dir && !groundAt(me.x + dir * 50, me.y, 10)) dir = 0;
    e.input.x = dir;
  }

  // islands reachable in one jump (with double jump) from a
  function canHop(a, b) {
    const gap = Math.max(0, b.left - a.right, a.left - b.right);
    return gap < 380 && b.top > a.top - 280;
  }
  // breadth-first search over islands; returns the first island to head for
  function nextHop(from, goal) {
    if (canHop(from, goal)) return goal;
    const prev = new Map([[from, null]]), q = [from];
    while (q.length) {
      const c = q.shift();
      if (c === goal) break;
      for (const n of islands) if (!prev.has(n) && canHop(c, n)) { prev.set(n, c); q.push(n); }
    }
    if (!prev.has(goal)) return nearestIsland(goal.x);
    let n = goal;
    while (prev.get(n) !== from) n = prev.get(n);
    return n;
  }

  // per-frame air control: steer onto the island being jumped to, double jump if short
  function aiAir(e) {
    const ai = e.ai, me = e.root, t = ai && ai.nav;
    if (!t || me.grounded || e.mode !== 'active' || e.action) return;
    const tx = clamp(me.x, t.left + 40, t.right - 40);
    e.input.x = Math.abs(tx - me.x) > 8 ? Math.sign(tx - me.x) : 0;
    if (me.vy > -120 && me.y > t.top - 30 && me.jumps < e.maxJumps) e.jump();
  }

  /* ---------------------------------------------------------- input */
  function screenToWorld(sx, sy) { return { x: (sx - cam.ox) / cam.k, y: (sy - cam.oy) / cam.k }; }

  function autoTarget() {
    const player = me();
    if (!player) return null;
    const c = player.chest();
    let best = null, bd = Infinity;
    for (const e of online ? opponents(player) : enemies) {
      if (!e.alive || (e.decor && state !== 'idle')) continue;
      const ec = e.chest();
      const d = dist(c.x, c.y, ec.x, ec.y) * (Math.sign(ec.x - c.x) === player.facing ? 0.8 : 1);
      if (d < bd) { bd = d; best = ec; }
    }
    return best;
  }
  // a spiked foe bounces once off the ground, open for a follow-up (spiked off an edge, it just falls)
  function spikeBounce(f, dt) {
    f.spikeT -= dt;
    const pv = f.pts[P.PELVIS], vy = pv.y - pv.py;
    let hit = f.mode === 'active' ? f.root.grounded : false;
    if (!hit && vy > 0) for (const pl of islands) if (pv.x > pl.left && pv.x < pl.right && pv.y >= pl.top - 16 && pv.y <= pl.top + 34) { hit = true; break; }
    if (!hit) return;
    f.spikeT = 0;
    if (!f.alive) return;
    f.knock(0, -520 / Math.sqrt(f.weight), P.PELVIS, f.kind === 'boss' ? 0 : 0.55);
    const col = mixHex(realm.top, '#ffffff', 0.35);
    for (let i = 0; i < 12; i++) { const sd = i % 2 ? 1 : -1; fx.add({ kind: 'pixel', x: pv.x + sd * rand(4, 20), y: pv.y - rand(0, 8), vx: sd * rand(120, 320), vy: -rand(80, 260), g: 900, color: col, size: rand(4, 7), life: rand(0.3, 0.55), drag: 2 }); }
    fx.ring(pv.x, pv.y, '#ffffff', 60, 0.2, 4);
    shake = Math.max(shake, 10); hitstop = Math.max(hitstop, 0.06); Sfx.thud && Sfx.thud();
  }

  function playerAim() {
    const player = me();
    const c = player.chest();
    if (input.dirAim != null) return { x: c.x + Math.cos(input.dirAim) * 300, y: c.y + Math.sin(input.dirAim) * 300 };
    if (input.mouse) return input.mouse;
    return autoTarget() || { x: c.x + player.facing * 300, y: c.y };
  }

  function vineRopeLength(hand, tip) {
    const d = Math.hypot(tip.x - hand.x, tip.y - hand.y);
    // The original hook distance is the baseline; total rope length may extend by 10%.
    return Math.max(1, d * 1.10);
  }

  function makeVineRope(hand, tip, length) {
    const count = Math.max(8, Math.min(28, Math.ceil(length / 28) + 1));
    const rope = [];
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const x = hand.x + (tip.x - hand.x) * t;
      const y = hand.y + (tip.y - hand.y) * t;
      rope.push({ x, y, px: x, py: y });
    }
    return rope;
  }

  function updateVineRope(v, hand, tip, dt) {
    if (!v.rope || v.rope.length < 3) v.rope = makeVineRope(hand, tip, v.length);
    const rope = v.rope, last = rope.length - 1;
    const segmentLength = v.length / last;

    // Verlet particles give the vine weight and flop; the ends stay attached to the
    // fighter's hand and the current hook point.
    rope[0].x = hand.x; rope[0].y = hand.y;
    rope[last].x = tip.x; rope[last].y = tip.y;
    for (let i = 1; i < last; i++) {
      const p = rope[i];
      const vx = (p.x - p.px) * 0.985;
      const vy = (p.y - p.py) * 0.985;
      p.px = p.x; p.py = p.y;
      p.x += vx;
      p.y += vy + 900 * dt * dt;
    }

    // Distance constraints keep the rope from stretching, while gravity lets it sag.
    for (let iter = 0; iter < 7; iter++) {
      rope[0].x = hand.x; rope[0].y = hand.y;
      rope[last].x = tip.x; rope[last].y = tip.y;
      for (let i = 0; i < last; i++) {
        const a = rope[i], b = rope[i + 1];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d < 0.001) continue;
        const error = (d - segmentLength) / d;
        const cx = dx * error, cy = dy * error;
        if (i === 0) {
          b.x -= cx; b.y -= cy;
        } else if (i === last - 1) {
          a.x += cx; a.y += cy;
        } else {
          a.x += cx * 0.5; a.y += cy * 0.5;
          b.x -= cx * 0.5; b.y -= cy * 0.5;
        }
      }
      rope[0].x = hand.x; rope[0].y = hand.y;
      rope[last].x = tip.x; rope[last].y = tip.y;
    }
    rope[0].px = hand.x; rope[0].py = hand.y;
    rope[last].px = tip.x; rope[last].py = tip.y;
  }

  function collectVinePickups(x1, y1, x2, y2) {
    // Use the same swept-segment pickup radius as ordinary player projectiles.
    for (const pk of pickups) {
      if (!pk.dead && segPointDist(x1, y1, x2, y2, pk.x, pk.y).d < 15 + 24) collectPickup(pk);
    }
  }

  function setVineTravelRope(v, hand) {
    const tip = { x: v.x, y: v.y };
    const d = Math.hypot(tip.x - hand.x, tip.y - hand.y);
    v.length = Math.max(1, d);
    v.rope = makeVineRope(hand, tip, v.length);
    // A little sag keeps the travelling/retracting vine organic without changing its path.
    const sag = Math.min(18, d * 0.045);
    for (let i = 1; i < v.rope.length - 1; i++) {
      const p = v.rope[i], t = i / (v.rope.length - 1);
      p.y += Math.sin(t * Math.PI) * sag;
      p.py = p.y;
    }
  }

  function latchVineEnemy(f, v, target, hit, hand) {
    const tip = { x: hit.px ?? v.x, y: hit.py ?? v.y };
    v.phase = 'attached';
    v.x = tip.x; v.y = tip.y;
    v.target = target;
    v.isl = null;
    v.ox = tip.x - target.root.x;
    v.oy = tip.y - target.root.y;
    v.length = vineRopeLength(hand, tip);
    v.rope = makeVineRope(hand, tip, v.length);
    v.age = 0;
    f.action = null;

    // Only this first contact deals damage. The attached rope never deals repeat hits.
    const move = ELEMENT_BY_ID.nature.moves[0];
    const dmg = move.dmg || 8, knock = move.knock || 160, lift = move.lift || 0.1;
    applyHit(f, target, {
      mv: { dmg, knock, lift }, el: 'nature', dmg, knock, lift,
      dirX: Math.sign(target.root.x - f.root.x) || f.facing, dirY: -0.08,
      idx: hit.idx, head: hit.head, px: tip.x, py: tip.y
    });
    fx.burst(tip.x, tip.y, '#9ae66e', 7, 100, { life: 0.24 });
  }

  function latchVineTerrain(v, isl, x, y, hand) {
    const tip = { x, y };
    v.phase = 'attached';
    v.target = null;
    v.isl = isl;
    v.x = x; v.y = y;
    v.length = vineRopeLength(hand, tip);
    v.rope = makeVineRope(hand, tip, v.length);
    v.age = 0;
    fx.burst(x, y, '#9ae66e', 8, 110, { life: 0.25 });
  }

  function attachVine(f, aim) {
    const hand = f.hand();
    const dx = aim.x - hand.x, dy = aim.y - hand.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;
    // Launch a real travelling vine. Collision checks happen as the tip advances,
    // so it grabs the first enemy or terrain it actually reaches instead of ray-latching instantly.
    const maxRange = 620;
    const startX = hand.x, startY = hand.y;
    f.vineSwing = {
      phase: 'shooting',
      x: startX, y: startY,
      startX, startY, dirX: ux, dirY: uy,
      travelled: 0, maxRange, shotSpeed: 1500, retractSpeed: 2800,
      length: 1, rope: makeVineRope(hand, { x: startX + ux, y: startY + uy }, 1),
      age: 0
    };
    f.action = null;
  }

  function updateVineSwing(f, dt) {
    if (!f || !f.vineSwing || !(f.ctl ? f.ctl.atk : input.attack) || f.el !== 'nature' || !f.alive) { if (f) f.vineSwing = null; return; }
    const v = f.vineSwing, r = f.root;
    const hand = f.hand();

    if (v.phase === 'shooting') {
      const remaining = Math.max(0, v.maxRange - v.travelled);
      const advance = Math.min(v.shotSpeed * dt, remaining);
      const frameStartX = v.x, frameStartY = v.y;
      const samples = Math.max(1, Math.ceil(advance / 8));
      let prevX = frameStartX, prevY = frameStartY;

      // Sweep in short steps so the moving tip catches the first thing along its path.
      for (let i = 1; i <= samples; i++) {
        const fraction = i / samples;
        const x = frameStartX + v.dirX * advance * fraction;
        const y = frameStartY + v.dirY * advance * fraction;
        collectVinePickups(prevX, prevY, x, y);
        let best = null, bestDistance = Infinity;
        for (const target of opponents(f)) {
          if (!target.alive || target.gone || blocked(target)) continue;
          const hit = target.hitCapsule(prevX, prevY, x, y, 15);
          if (!hit) continue;
          const hitDistance = Math.hypot((hit.px ?? x) - prevX, (hit.py ?? y) - prevY);
          if (hitDistance < bestDistance) { best = { target, hit }; bestDistance = hitDistance; }
        }
        if (best) {
          latchVineEnemy(f, v, best.target, best.hit, hand);
          return;
        }
        for (const isl of islands) {
          if (x < isl.left || x > isl.right) continue;
          if (isl.solidAt(x, y) || (Math.abs(y - isl.top) < 12 && v.dirY > 0)) {
            latchVineTerrain(v, isl, x, Math.min(y, isl.top), hand);
            return;
          }
        }
        prevX = x; prevY = y;
      }

      v.travelled += advance;
      v.x = frameStartX + v.dirX * advance;
      v.y = frameStartY + v.dirY * advance;
      setVineTravelRope(v, hand);
      if (v.travelled >= v.maxRange - 0.001) v.phase = 'retracting';
      return;
    }

    if (v.phase === 'retracting') {
      const dx = hand.x - v.x, dy = hand.y - v.y;
      const d = Math.hypot(dx, dy);
      const step = v.retractSpeed * dt;
      if (d <= step + 12) {
        f.vineSwing = null;
        return;
      }
      const previousX = v.x, previousY = v.y;
      v.x += dx / d * step;
      v.y += dy / d * step;
      collectVinePickups(previousX, previousY, v.x, v.y);
      setVineTravelRope(v, hand);
      return;
    }

    if (v.target) {
      if (!v.target.alive || v.target.gone) { if (f) f.vineSwing = null; return; }
      v.x = v.target.root.x + v.ox;
      v.y = v.target.root.y + v.oy;
    }
    v.age += dt;

    if (v.target) {
      // The hooked tip follows the enemy. When the player's movement takes the
      // hand beyond rope length, tension moves the enemy/tip instead of dragging
      // or teleporting the player back toward the enemy.
      const target = v.target;
      let dx = hand.x - v.x, dy = hand.y - v.y;
      const d = Math.hypot(dx, dy);
      if (d > v.length && d > 0.001) {
        const nx = dx / d, ny = dy / d;
        const dragScale = target.kind === 'boss' ? 0.32 : target.kind === 'brute' ? 0.62 : 1;
        const extension = d - v.length;
        target.root.vx = clamp(target.root.vx + nx * (700 + extension * 4) * dragScale * dt, -1250, 1250);
        target.root.vy = clamp(target.root.vy + ny * (700 + extension * 4) * dragScale * dt, -1050, 1050);

        // Hard maximum: the endpoint is repositioned to the rope's 110% length
        // limit. Rope particles still sag and flop; only the hooked endpoint is constrained.
        const correction = extension;
        const correctionX = nx * correction, correctionY = ny * correction;
        target.root.x += correctionX; target.root.y += correctionY;
        for (let i = 0; i < target.pts.length; i++) {
          target.pts[i].x += correctionX; target.pts[i].y += correctionY;
          target.pts[i].px += correctionX; target.pts[i].py += correctionY;
          target.T[i].x += correctionX; target.T[i].y += correctionY;
          target.Tp[i].x += correctionX; target.Tp[i].y += correctionY;
        }
        v.x = target.root.x + v.ox;
        v.y = target.root.y + v.oy;
      }
      updateVineRope(v, hand, { x: v.x, y: v.y }, dt);
      if (Math.random() < dt * 12) fx.add({x:v.x+rand(-4,4),y:v.y+rand(-4,4),vx:rand(-18,18),vy:rand(-18,18),color:'#9ae66e',size:rand(2,4),life:0.25});
      return;
    }

    // Terrain hooks still swing the player when the vine reaches its maximum length.
    let dx = hand.x - v.x, dy = hand.y - v.y;
    let d = Math.hypot(dx, dy);
    if (d < 0.001) { dx = 1; dy = 0; d = 1; }
    const nx = dx / d, ny = dy / d;
    const correctionX = d > v.length ? v.x + nx * v.length - hand.x : 0;
    const correctionY = d > v.length ? v.y + ny * v.length - hand.y : 0;
    if (Math.abs(correctionX) > 0.001 || Math.abs(correctionY) > 0.001) {
      r.x += correctionX; r.y += correctionY;
      for (let i = 0; i < f.pts.length; i++) {
        f.pts[i].x += correctionX; f.pts[i].y += correctionY;
        f.pts[i].px += correctionX; f.pts[i].py += correctionY;
        f.T[i].x += correctionX; f.T[i].y += correctionY;
        f.Tp[i].x += correctionX; f.Tp[i].y += correctionY;
      }
    }
    // Only remove outward velocity when the rope is actually taut.
    if (d >= v.length) {
      const radial = r.vx * nx + r.vy * ny;
      if (radial > 0) { r.vx -= radial * nx; r.vy -= radial * ny; }
      r.grounded = false; r.plat = null;
      r.vy += 520 * dt;
      r.vx += -ny * (f.input.x || 0) * 1150 * dt;
      r.vy += nx * (f.input.x || 0) * 1150 * dt;
    }
    updateVineRope(v, f.hand(), { x: v.x, y: v.y }, dt);
    if (Math.random() < dt * 12) fx.add({x:v.x+rand(-4,4),y:v.y+rand(-4,4),vx:rand(-18,18),vy:rand(-18,18),color:'#9ae66e',size:rand(2,4),life:0.25});
  }

  // Verdant Vale Thorn enemies use the same flexible travelling vine as the player,
  // but as a finite AI attack: shoot, latch once, tug briefly, then retract.
  function launchEnemyVine(f, mv) {
    const hand = f.hand();
    const dx = Math.cos(f.aim), dy = Math.sin(f.aim);
    const tip = { x: hand.x + dx, y: hand.y + dy };
    enemyVines.push({
      owner: f, move: mv, phase: 'shooting',
      x: hand.x, y: hand.y, dirX: dx, dirY: dy,
      travelled: 0, maxRange: mv.reach || 580,
      shotSpeed: mv.speed || 1120, retractSpeed: 2500,
      length: 1, rope: makeVineRope(hand, tip, 1),
      age: 0, attachFor: 0.62,
    });
  }

  function updateEnemyVines(dt) {
    const keep = [];
    for (const v of enemyVines) {
      const owner = v.owner;
      if (!owner || !owner.alive || owner.gone) continue;
      const hand = owner.hand();

      if (v.phase === 'shooting') {
        const remaining = Math.max(0, v.maxRange - v.travelled);
        const advance = Math.min(v.shotSpeed * dt, remaining);
        const frameStartX = v.x, frameStartY = v.y;
        const samples = Math.max(1, Math.ceil(advance / 8));
        let prevX = frameStartX, prevY = frameStartY;

        for (let i = 1; i <= samples; i++) {
          const fraction = i / samples;
          const x = frameStartX + v.dirX * advance * fraction;
          const y = frameStartY + v.dirY * advance * fraction;
          let best = null, bestDistance = Infinity;
          for (const target of opponents(owner)) {
            if (!target.alive || target.gone || target.invuln > 0 || blocked(target)) continue;
            const hit = target.hitCapsule(prevX, prevY, x, y, v.move.radius || 16);
            if (!hit) continue;
            const hitDistance = Math.hypot((hit.px ?? x) - prevX, (hit.py ?? y) - prevY);
            if (hitDistance < bestDistance) { best = { target, hit }; bestDistance = hitDistance; }
          }
          if (best) {
            const target = best.target, hit = best.hit;
            const tip = { x: hit.px ?? x, y: hit.py ?? y };
            v.phase = 'attached';
            v.target = target;
            v.x = tip.x; v.y = tip.y;
            v.ox = tip.x - target.root.x;
            v.oy = tip.y - target.root.y;
            v.length = vineRopeLength(hand, tip);
            v.rope = makeVineRope(hand, tip, v.length);
            v.age = 0;
            applyHit(owner, target, {
              mv: v.move, el: 'nature', dmg: v.move.dmg,
              knock: v.move.knock, lift: v.move.lift,
              dirX: Math.sign(target.root.x - owner.root.x) || owner.facing,
              dirY: -0.08, idx: hit.idx, head: hit.head,
              px: tip.x, py: tip.y,
            });
            fx.burst(tip.x, tip.y, '#9ae66e', 7, 105, { life: 0.25 });
            break;
          }

          let hitTerrain = false;
          for (const isl of islands) {
            if (x < isl.left || x > isl.right) continue;
            if (isl.solidAt(x, y) || (Math.abs(y - isl.top) < 12 && v.dirY > 0)) {
              v.x = x; v.y = Math.min(y, isl.top);
              v.phase = 'retracting';
              hitTerrain = true;
              break;
            }
          }
          if (hitTerrain) break;
          prevX = x; prevY = y;
        }

        if (v.phase === 'shooting') {
          v.travelled += advance;
          v.x = frameStartX + v.dirX * advance;
          v.y = frameStartY + v.dirY * advance;
          setVineTravelRope(v, hand);
          if (v.travelled >= v.maxRange - 0.001) v.phase = 'retracting';
        }
      } else if (v.phase === 'attached') {
        const target = v.target;
        if (!target || !target.alive || target.gone) {
          v.phase = 'retracting';
          v.target = null;
        } else {
          v.x = target.root.x + v.ox;
          v.y = target.root.y + v.oy;
          const dx = hand.x - v.x, dy = hand.y - v.y;
          const d = Math.hypot(dx, dy);
          if (d > v.length && d > 0.001 && target.mode === 'active') {
            const nx = dx / d, ny = dy / d;
            const extension = d - v.length;
            const tug = (420 + Math.min(520, extension * 3)) * 0.46;
            target.root.vx = clamp(target.root.vx + nx * tug * dt, -1050, 1050);
            target.root.vy = clamp(target.root.vy + ny * tug * dt, -850, 850);
            if (d > v.length + 8) { target.root.grounded = false; target.root.plat = null; }
          }
          updateVineRope(v, hand, { x: v.x, y: v.y }, dt);
          v.age += dt;
          if (v.age >= v.attachFor) {
            v.phase = 'retracting';
            v.target = null;
          }
        }
      }

      if (v.phase === 'retracting') {
        const dx = hand.x - v.x, dy = hand.y - v.y;
        const d = Math.hypot(dx, dy);
        const step = v.retractSpeed * dt;
        if (d <= step + 12) continue;
        const safeD = Math.max(d, 0.001);
        const oldX = v.x, oldY = v.y;
        v.x += dx / safeD * step;
        v.y += dy / safeD * step;
        setVineTravelRope(v, hand);
      }
      keep.push(v);
    }
    enemyVines = keep;
  }

  function playerControl(dt) {
    const f = player;
    if (!f) return;
    f.swapT = Math.max(0, f.swapT - dt);
    f.comboT = Math.max(0, f.comboT - dt);
    if (state !== 'play' || counting()) { f.input.x = 0; return; }
    const mx = input.joyX || (input.right ? 1 : 0) - (input.left ? 1 : 0);
    f.input.x = mx;
    const q = input.queued;
    if (run && run.tut && mx) run.tut.moved += dt;   // any steer input counts as moving
    if (q.jump) { if (f.jump()) { if (run && run.tut) run.tut.jumped++; Sfx.jump(); fx.burst(f.root.x, f.root.y, '#ffffff', 8, 140, { life: 0.3 }); } q.jump = false; }
    if (q.drop) {
      // only drop through when there is an island below to land on, never into the void
      if (f.root.grounded && platformBelow(f.root.x, f.root.y, 900, f.root.plat)) f.drop();
      q.drop = false;
    }
    const a = playerAim();
    const o = aimFrom(f);
    if (!f.action) {
      f.aim = Math.atan2(a.y - o.y, a.x - o.x);
      if (mx !== 0) f.facing = mx > 0 ? 1 : -1;
      else if (input.mouse) f.facing = a.x >= f.root.x ? 1 : -1;
    }
    const kit = ELEMENT_BY_ID[f.el].moves;
    const count = mv => { if (run && run.tut) { if (mv === kit[0]) run.tut.attacks++; else if (mv === kit[3]) run.tut.unleashes = (run.tut.unleashes || 0) + 1; else run.tut.powers++; } };
    // Ward: held; it can't start mid-move, so a press waits a moment for the move to finish
    if (input.ward && !f.ward) { if (startWard(f) && run && run.tut) run.tut.wards = (run.tut.wards || 0) + 1; }
    else if (!input.ward && f.ward) endWard(f, false);
    if (f.ward) { q.attack = false; q.p1 = false; q.p2 = false; }
    if (q.ult && kit[3]) {
      if (tryMove(f, kit[3], a.x, a.y)) count(kit[3]);
      q.ult = false;
    }
    if (q.echo) { castEcho(f); q.echo = false; }
    for (const [key, mv] of [['p1', kit[1]], ['p2', kit[2]]]) {
      if (!q[key]) continue;
      // a power pressed while another move is still finishing waits briefly instead of being dropped
      const held = (q[key + 'T'] || 0) + dt;
      if (tryMove(f, mv, a.x, a.y)) { count(mv); q[key] = false; }
      else if ((f.cds[mv.id] || 0) > 0.15) { Sfx.denied(); q[key] = false; }
      else if (held > 0.45) q[key] = false;
      q[key + 'T'] = q[key] ? held : 0;
    }
    if (f.el === 'nature' && kit[0].vineSwing) {
      if (input.attack || q.attack) {
        if (!f.vineSwing) attachVine(f, a);
        q.attack = false;
      } else if (f.vineSwing) f.vineSwing = null;
    } else if (input.attack || q.attack) {
      const v = basicVariant(f, a, o);
      if (tryMove(f, kit[0], a.x, a.y)) { count(kit[0]); startVariant(f, kit[0], v); }
      q.attack = false;
    }
  }

  // Directional basics: the same basic attack changes shape with intent.
  //   up (or aiming steeply up) on the ground / rising  -> LAUNCHER: pops the foe into the air
  //   in the air                                        -> AIR STRING: keeps the foe (and you) aloft
  //   down (or aiming steeply down) in the air          -> SPIKE: drives the foe into the ground
  //   right after a Step                                -> LUNGE: a fast, harder-hitting thrust
  function basicVariant(f, a, o) {
    const s = Math.sin(Math.atan2(a.y - o.y, a.x - o.x));
    const air = !f.root.grounded;
    if (time - (f.stepAt || -9) < 0.32) return 'lunge';
    const I = f.ctl || input;
    if (air && (I.down || s > 0.85)) return 'spike';
    if ((I.up || s < -0.85) && (!air || f.root.vy < -150)) return 'launch';
    return air ? 'air' : null;
  }
  function startVariant(f, mv, v) {
    f.basicVar = v ? { v, t: time } : null;
    if (!v) return;
    const melee = mv.kind === 'melee' || (mv.kind === 'spell' && mv.type === 'melee');
    const r = f.root, c = f.center(), col = AURA[f.el] || '#ffffff';
    if (v === 'lunge') { r.vx = f.facing * 760; fx.ring(c.x, c.y, col, 40, 0.15, 3); }
    else if (v === 'launch' && r.grounded) { r.vy = -f.jumpV * 0.9; r.grounded = false; r.plat = null; }   // a rising strike: the hero goes up with it
    else if (v === 'spike' && melee) r.vy = Math.max(r.vy, 260);
    else if (v === 'air') {
      // a short hang on each air swing, fading the longer the string runs
      f.airHang = (f.airHang || 0) + 1;
      if (f.airHang <= 4 && r.vy > -260) r.vy = Math.min(r.vy * 0.2, -260 + f.airHang * 40);   // only catch a fall, never stall a rise
    }
  }

  function press(action) {
    if (state !== 'play' || paused || !player || (counting() && !online)) return;
    if (action === 'attack') input.attack = true;
    if (action === 'ward') { input.ward = true; return; }
    if (action === 'step') {
      if (online) { input.queued.step = true; return; }
      const mx = input.joyX ? Math.sign(input.joyX) : (input.right ? 1 : 0) - (input.left ? 1 : 0);
      spiritStep(player, mx || player.facing);
      return;
    }
    input.queued[action] = true;
  }
  function release(action) { if (action === 'attack') input.attack = false; if (action === 'ward') input.ward = false; }
  function setKey(dir, on) { input[dir] = on; }
  function setJoy(x) { input.joyX = x; }
  function setDirAim(a) { input.dirAim = a; }
  function setMouse(sx, sy) { input.mouse = sx == null ? null : screenToWorld(sx, sy); }

  function selectSlot(i) {
    if (online) return false;
    const f = player;
    if (!f || state !== 'play' || counting() || i >= f.loadout.length || f.elIdx === i || f.swapT > 0) return false;
    f.elIdx = i; f.swapT = SWAP_CD;
    setPlayerElement(f, f.loadout[i]);
    return true;
  }
  function cycleSlot(d) { if (player && player.loadout.length > 1) selectSlot((player.elIdx + d + player.loadout.length) % player.loadout.length); }

  /* =====================================================================
     Online 1v1: deterministic lockstep. Both browsers run the identical
     simulation from the same per-tick inputs: a seeded random source is
     swapped in only while the simulation steps, ticks are a fixed 1/60 s,
     each side's input is scheduled D ticks ahead (input delay), and the
     host corrects the guest from a state snapshot if a hash check ever
     disagrees (e.g. two browser engines rounding a sine differently).
     player = the host's tamer (index 0), online.opp = the guest's (index 1);
     viewer = the tamer on this screen (camera, HUD, sounds, hurt flash).
     ===================================================================== */
  let online = null, viewer = null;
  const me = () => viewer || player;
  const isMe = f => !!f && f === me();
  const humans = () => (online ? [player, online.opp].filter(Boolean) : player ? [player] : []);
  const numOn = () => !!online || Save.data.settings.numbers;
  const SIM_VIEW = { x0: -60, y0: -60, w: W + 120, h: H + 120 };
  const simView = () => (online ? SIM_VIEW : view);
  const aimOf = f => (f && f.ctl ? { x: f.ctl.ax, y: f.ctl.ay } : playerAim());
  const ONLINE_TICK = 1 / 60, ROUND_TIME = 90, ROUND_WINS = 2, DUEL_HP = 200;
  const NEUTRAL_REC = [0, 0, 0, 0];

  let simSeed = 1;
  function simRand() {
    simSeed = (simSeed + 0x6D2B79F5) | 0;
    let t = simSeed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    if (dev.rngLog && online) { const st = new Error().stack.split('\n').slice(2, 5).map(l => l.trim().replace(/^at /, '').replace(/https?:\/\/[^/]+\//, '').replace(/\?v=\d+/, '')).join(' < '); (dev.rngLog[online.tick] || (dev.rngLog[online.tick] = [])).push(st); }
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  // run fn with the seeded source; UI hooks fired from inside the sim get the real one back,
  // so a local-only reaction (a toast animation, a sound) never shifts the shared sequence
  function withSim(fn) {
    if (!online) return fn();
    const real = Math.random, saved = {};
    for (const k in hooks) {
      const h = hooks[k];
      if (typeof h !== 'function') continue;
      saved[k] = h;
      hooks[k] = (...a) => { const r = Math.random; Math.random = real; try { return h(...a); } finally { Math.random = r; } };
    }
    Math.random = simRand;
    try { return fn(); } finally { Math.random = real; for (const k in saved) hooks[k] = saved[k]; }
  }

  // one tick of this screen's controls, packed as [moveX, flags, aimX, aimY]
  const QB = { jump: 1, drop: 2, attack: 4, p1: 8, p2: 16, ult: 32, step: 64 };
  function localInput() {
    const f = me();
    const mx = Math.round((input.joyX || (input.right ? 1 : 0) - (input.left ? 1 : 0)) * 100) / 100;
    let b = 0;
    for (const k in QB) if (input.queued[k]) b |= QB[k];
    input.queued = {};
    if (input.attack) b |= 128;
    if (input.ward) b |= 256;
    if (input.up) b |= 512;
    if (input.down) b |= 1024;
    if (input.mouse) b |= 2048;
    const a = f && f.alive ? playerAim() : { x: 0, y: 0 };
    return [mx, b, Math.round(a.x), Math.round(a.y)];
  }
  function decodeInput(f, rec) {
    const [mx, b, ax, ay] = Array.isArray(rec) ? rec : NEUTRAL_REC;
    f.ctl = { mx: +mx || 0, atk: !!(b & 128), ward: !!(b & 256), up: !!(b & 512), down: !!(b & 1024), mouse: !!(b & 2048), ax: +ax || 0, ay: +ay || 0 };
    for (const k in QB) if (b & QB[k]) f.q[k] = true;
  }

  // playerControl for a tamer driven by an input record (both tamers online)
  function pilotControl(f, dt) {
    if (!f || !f.alive) return;
    f.swapT = Math.max(0, f.swapT - dt);
    f.comboT = Math.max(0, f.comboT - dt);
    const c = f.ctl || {}, q = f.q;
    if (state !== 'play' || counting() || online.phase !== 'fight') { f.input.x = 0; for (const k in q) q[k] = false; return; }
    const mx = c.mx || 0;
    f.input.x = mx;
    if (q.step) { spiritStep(f, Math.sign(mx) || f.facing); q.step = false; }
    if (q.jump) { if (f.jump()) { if (isMe(f)) Sfx.jump(); fx.burst(f.root.x, f.root.y, '#ffffff', 8, 140, { life: 0.3 }); } q.jump = false; }
    if (q.drop) { if (f.root.grounded && platformBelow(f.root.x, f.root.y, 900, f.root.plat)) f.drop(); q.drop = false; }
    const a = { x: c.ax, y: c.ay }, o = aimFrom(f);
    if (!f.action) {
      f.aim = Math.atan2(a.y - o.y, a.x - o.x);
      if (mx !== 0) f.facing = mx > 0 ? 1 : -1;
      else if (c.mouse) f.facing = a.x >= f.root.x ? 1 : -1;
    }
    const kit = ELEMENT_BY_ID[f.el].moves;
    if (c.ward && !f.ward) startWard(f);
    else if (!c.ward && f.ward) endWard(f, false);
    if (f.ward) { q.attack = false; q.p1 = false; q.p2 = false; }
    if (q.ult && kit[3]) { tryMove(f, kit[3], a.x, a.y); q.ult = false; }
    for (const [key, mv] of [['p1', kit[1]], ['p2', kit[2]]]) {
      if (!q[key]) continue;
      const held = (q[key + 'T'] || 0) + dt;
      if (tryMove(f, mv, a.x, a.y)) q[key] = false;
      else if ((f.cds[mv.id] || 0) > 0.15) { if (isMe(f)) Sfx.denied(); q[key] = false; }
      else if (held > 0.45) q[key] = false;
      q[key + 'T'] = q[key] ? held : 0;
    }
    if (f.el === 'nature' && kit[0].vineSwing) {
      if (c.atk || q.attack) { if (!f.vineSwing) attachVine(f, a); q.attack = false; }
      else if (f.vineSwing) f.vineSwing = null;
    } else if (c.atk || q.attack) {
      const v = basicVariant(f, a, o);
      if (tryMove(f, kit[0], a.x, a.y)) startVariant(f, kit[0], v);
      q.attack = false;
    }
  }

  // a duel tamer: base stats only (no upgrades, relics or items), the chosen spirit and look
  function makeHuman(i) {
    const P_ = online.players[i], isl = islands[i];
    const x = isl.x + (i ? 40 : -40);
    const body = /^#[0-9a-f]{6}$/i.test(P_.body || '') ? P_.body : '#e8e2d4';
    const f = new Fighter({ x, y: isl.top, facing: i ? -1 : 1, isPlayer: true, scale: 1.05, body, shade: Cosmetics.shadeOf(body), hp: pStats.hp, speed: 380 * pStats.speedMul, jumpV: 1060 * pStats.jumpMul, maxJumps: 2, weight: 1 });
    f.hat = typeof P_.hat === 'string' && /^[a-z]{2,16}$/.test(P_.hat) ? P_.hat : null;
    f.human = true; f.netIdx = i; f.netName = P_.name;
    f.root.grounded = true; f.root.plat = isl;
    f.team = i ? 'enemy' : 'player';
    f.loadout = [P_.spirit]; f.elIdx = 0; f.swapT = 0; f.comboIdx = 0; f.comboT = 0;
    f.q = {}; decodeInput(f, NEUTRAL_REC);
    initSpirit(f); initStep(f);
    f.energy = 50; f.baseSpeed = f.speed;
    if (i === online.me) viewer = f;
    setPlayerElement(f, P_.spirit, true);
    return f;
  }
  function onlineRound() {
    const O = online;
    clearField();
    player = makeHuman(0);
    O.opp = makeHuman(1);
    enemies = [O.opp];
    if (online.me === 0) viewer = player;
    O.phase = 'count'; O.roundT = 0; O.koT = 0; O.downAt = -1;
    state = 'play';
    startCount(O.round === 1 ? 1.3 : 0.9);
    hooks.onOnline && hooks.onOnline('round', { round: O.round, wins: O.wins.slice() });
  }

  /* cfg: { role, me, seed, arena, realm, D, players: [{name, spirit, body, hat}, ...], send } */
  function startOnline(cfg) {
    const spirits = cfg.players.map(p => (ELEMENT_BY_ID[p.spirit] ? p.spirit : 'fire'));
    cfg.players.forEach((p, i) => { p.spirit = spirits[i]; p.name = String(p.name || 'Tamer').slice(0, 16); });
    online = {
      role: cfg.role, me: cfg.me, players: cfg.players, send: cfg.send, D: clamp(cfg.D | 0, 2, 10),
      tick: 0, sent: 0, inp: [{}, {}], acc: 0, waitT: 0, round: 1, wins: [0, 0], phase: 'count', roundT: 0, koT: 0,
      myHash: {}, theirHash: {}, fix: null, fixes: 0, over: null, opp: null, downAt: -1,
      oppAway: false, resync: false, syncs: 0,
    };
    for (let k = 0; k < online.D; k++) { online.inp[0][k] = NEUTRAL_REC; online.inp[1][k] = NEUTRAL_REC; }
    online.sent = online.D;
    mode = 'online'; paused = false; run = null; stageDef = null; preview = null; waveTimer = 0; waveIdx = -1;
    // even footing: no upgrades on either side, a duel-sized health pool
    pStats = Object.assign(Save.statsFor({ vitality: 0, might: 0, ward: 0, focus: 0, swift: 0, anchor: 0, recovery: 0, impact: 0, scavenger: 0 }), { hp: dev.duelHp || DUEL_HP });
    simSeed = cfg.seed | 0;
    time = 0;
    withSim(() => {
      setRealm(clamp(cfg.realm | 0, 0, REALMS.length - 1));
      buildArena(DUEL_ARENAS[(cfg.arena | 0) % DUEL_ARENAS.length], 9000 + (cfg.seed & 1023));
      onlineRound();
    });
    updateCam(0, true);
    Platform.gameplayStart();
    hooks.onStart && hooks.onStart();
  }
  function stopOnline() {
    if (!online) return;
    online = null; viewer = null;
    Platform.gameplayStop();
  }

  // a tamer is down (KO or the void): the round goes to the other one
  function onlineDown(t, kx, ky, idx, ringout) {
    const O = online;
    if (ringout) { t.gone = true; t.hp = 0; t.mode = 'dead'; Sfx.ringout(); shake = Math.max(shake, 14); }
    else if (t.mode !== 'dead') t.die(kx, ky, idx);
    if (O.phase === 'ko' && O.downAt === O.tick) { O.koWinner = -1; return; }   // both fell on the same tick: a draw
    if (O.phase !== 'fight') return;
    O.phase = 'ko'; O.koT = 2.4; O.downAt = O.tick;
    O.koWinner = t.netIdx ? 0 : 1;
    O.koHow = ringout ? 'ringout' : 'ko';
    slowmo = Math.max(slowmo, 0.6);
    const c = t.center();
    fx.text(clamp(c.x, 160, W - 160), ringout ? H - 140 : c.y - 120, ringout ? 'RING OUT!' : 'K.O.!', '#ffd76a', 44, { dur: 1.6 });
  }
  function onlineRoundTick(dt) {
    const O = online;
    if (O.phase === 'count' && !counting()) { O.phase = 'fight'; hooks.onOnline && hooks.onOnline('fight', {}); }
    else if (O.phase === 'fight') {
      O.roundT += dt;
      if (O.roundT >= ROUND_TIME) {
        // time: the healthier tamer takes the round; even health replays it
        const a = player.hp / player.maxHp, b = O.opp.hp / O.opp.maxHp;
        O.phase = 'ko'; O.koT = 2; O.downAt = O.tick;
        O.koWinner = Math.abs(a - b) < 0.005 ? -1 : a > b ? 0 : 1; O.koHow = 'time';
        fx.text(W / 2, H * 0.36, 'TIME!', '#ffd76a', 44, { dur: 1.4 });
      }
    } else if (O.phase === 'ko') {
      if (O.koT === (O.koHow === 'time' ? 2 : 2.4)) hooks.onOnline && hooks.onOnline('ko', { winner: O.koWinner, how: O.koHow, round: O.round });
      O.koT -= dt;
      if (O.koT <= 0) {
        if (O.koWinner >= 0) O.wins[O.koWinner]++;
        if (O.wins[0] >= ROUND_WINS || O.wins[1] >= ROUND_WINS) {
          O.phase = 'over';
          O.over = { winner: O.wins[0] >= ROUND_WINS ? 0 : 1, wins: O.wins.slice(), reason: 'rounds' };
          hooks.onOnline && hooks.onOnline('over', O.over);
        } else { O.round++; onlineRound(); }
      }
    }
  }

  // the deterministic part of update(): exactly one fixed tick
  function simTick(dt) {
    time += dt;
    if (readyT > 0 && state === 'play') countTick(dt);
    if (hitstop > 0) { hitstop -= dt; onlineRoundTick(dt); return; }
    if (slowmo > 0) { slowmo -= dt; timeScale = lerp(timeScale, 0.3, 0.2); } else timeScale = lerp(timeScale, 1, 0.1);
    acc += dt * timeScale;
    let n = 0;
    while (acc >= STEP && n < 10) { acc -= STEP; n++; step(STEP); }
    if (n >= 10) acc = 0;
    onlineRoundTick(dt);
  }
  function simHash() {
    let h = simSeed | 0;
    const mix = v => { h = (Math.imul(h ^ (Math.round(v * 8) | 0), 0x9E3779B1) + 0x7F4A7C15) | 0; };
    for (const f of [player, online.opp]) {
      if (!f) continue;
      for (const p of f.pts) { mix(p.x); mix(p.y); }
      mix(f.hp * 4); mix(f.energy || 0); mix(f.bond || 0); mix(f.root.vx); mix(f.root.vy);
    }
    mix(projectiles.length); mix(online.wins[0] * 3 + online.wins[1]);
    return h >>> 0;
  }
  const ready = T => online.inp[0][T] !== undefined && online.inp[1][T] !== undefined;
  function runTick() {
    const O = online, T = O.tick;
    if (O.fix && O.fix.at === T) { applySnapshot(O.fix.s); O.fix = null; O.fixes++; }
    decodeInput(player, O.inp[0][T]); decodeInput(O.opp, O.inp[1][T]);
    delete O.inp[0][T]; delete O.inp[1][T];
    withSim(() => simTick(ONLINE_TICK));
    O.tick++;
    if (dev.netTrace) dev.netTrace.push([T, simHash(), simSeed, Math.round(player.root.x * 100), Math.round(O.opp.root.x * 100), +player.hp.toFixed(3), +O.opp.hp.toFixed(3), projectiles.length, time, hitstop, slowmo, timeScale, acc, readyT]);
    if (T % 60 === 0) {
      const h = simHash();
      if (O.role === 'guest') O.send({ t: 'h', k: T, h });
      else { O.myHash[T] = h; checkHash(T); }
    }
  }
  function checkHash(T) {
    const O = online;
    if (O.myHash[T] === undefined || O.theirHash[T] === undefined) return;
    const bad = O.myHash[T] !== O.theirHash[T];
    delete O.myHash[T]; delete O.theirHash[T];
    if (!bad || O.fix || O.phase === 'over') return;
    // out of step: both sides load the same snapshot a few ticks from now
    const at = O.tick + O.D + 1, s = snapshot();
    O.fix = { at, s };
    O.send({ t: 'fix', at, s });
  }

  // snapshot: everything in the two tamers that steers the simulation, plus the clocks
  const SNAP_RESET = ['gim', 'hold', 'ward', 'action', 'tether', 'engulf', 'zip', 'burrow', 'sling', 'puppet', 'vineSwing', 'basicVar', 'dash', 'stopOwner', 'mark', 'spikeBy', 'boundBy', 'link', 'hist'];
  const enc = v => (typeof v === 'number' && !isFinite(v) ? (v > 0 ? 'Inf' : v < 0 ? '-Inf' : 'NaN') : v);
  const dec = v => (v === 'Inf' ? Infinity : v === '-Inf' ? -Infinity : v === 'NaN' ? NaN : v);
  function snapFighter(f) {
    const o = { _: {} };
    for (const k of Object.keys(f)) {
      const v = f[k];
      if (v === null || typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string') o._[k] = enc(v);
    }
    o.pts = f.pts.map(p => [p.x, p.y, p.px, p.py].map(enc));
    const r = f.root;
    o.root = { x: r.x, y: r.y, vx: r.vx, vy: r.vy, grounded: r.grounded, plat: islands.indexOf(r.plat), dropPlat: islands.indexOf(r.dropPlat), dropT: r.dropT, jumps: r.jumps };
    o.status = Object.assign({}, f.status); o.cds = Object.assign({}, f.cds); o.inp = Object.assign({}, f.input); o.q = Object.assign({}, f.q);
    return o;
  }
  function loadFighter(f, o) {
    for (const k in o._) f[k] = dec(o._[k]);
    o.pts.forEach((a, i) => { const p = f.pts[i]; if (p) { p.x = dec(a[0]); p.y = dec(a[1]); p.px = dec(a[2]); p.py = dec(a[3]); } });
    Object.assign(f.root, o.root, { plat: islands[o.root.plat] || null, dropPlat: islands[o.root.dropPlat] || null });
    f.status = Object.assign({}, o.status); f.cds = Object.assign({}, o.cds); f.input = Object.assign({}, o.inp); f.q = Object.assign({}, o.q);
    for (const k of SNAP_RESET) if (f[k] != null) f[k] = null;
  }
  function snapshot() {
    const O = online;
    return {
      g: [simSeed, time, timeScale, slowmo, hitstop, acc, readyT, readyN].map(enc),
      o: { round: O.round, wins: O.wins.slice(), phase: O.phase, roundT: O.roundT, koT: O.koT, koWinner: O.koWinner, koHow: O.koHow, downAt: O.downAt },
      f: [snapFighter(player), snapFighter(O.opp)],
    };
  }
  function applySnapshot(s) {
    const O = online;
    if (!s || !s.f || !player || !O.opp) return;
    [simSeed, time, timeScale, slowmo, hitstop, acc, readyT, readyN] = s.g.map(dec);
    Object.assign(O, s.o);
    loadFighter(player, s.f[0]); loadFighter(O.opp, s.f[1]);
    // in-flight effects can't be rebuilt from a snapshot: both sides drop them the same way
    projectiles = []; zones = []; waves = []; strikes = []; eruptions = []; walls = []; mines = []; resonances = []; dragons = [];
    lavas = []; coils = []; links = []; pianos = []; blasts = []; pads = []; grasps = []; slots = []; geysers = []; clips = []; errors = []; enemyVines = [];
    hexes = []; quakes = []; chains = []; tolls = []; yanks = []; volatiles = [];
    Spells.clear(); tint = null; rhythmFreeze = false;
  }

  function onlineMessage(m) {
    const O = online;
    if (!O || !m) return;
    if (m.t === 'i' && Number.isInteger(m.k) && Array.isArray(m.d)) { const other = 1 - O.me; if (m.k >= O.tick) O.inp[other][m.k] = m.d.slice(0, 4); }
    else if (m.t === 'h' && O.role === 'host') { O.theirHash[m.k] = m.h >>> 0; checkHash(m.k); }
    else if (m.t === 'fix' && O.role === 'guest' && m.s && Number.isInteger(m.at)) O.fix = { at: m.at, s: m.s };
    else if (m.t === 'sync' && O.resync && m.s && Number.isInteger(m.at) && Number.isInteger(m.r)) {
      // back from away: jump to the live match exactly where the other screen is
      const other = 1 - O.me;
      O.inp = [{}, {}];
      for (const k in (m.mine || {})) if (+k >= m.at) O.inp[other][+k] = m.mine[k];
      for (let k = m.at; k < m.r; k++) O.inp[O.me][k] = NEUTRAL_REC;
      withSim(() => applySnapshot(m.s));
      O.tick = m.at; O.sent = m.r; O.acc = 0; O.fix = null; O.myHash = {}; O.theirHash = {};
      O.resync = false; O.syncs++;
    }
  }
  // the match never waits for a hidden tab: the away tamer stands idle until they return
  function onlineAway(on) {
    const O = online;
    if (!O || O.phase === 'over') return;
    if (on) { O.oppAway = true; return; }
    // they're back: hand them the live state, starting a few ticks ahead so their inputs can catch up
    if (O.resync && O.role === 'guest') return;     // both were away: the host's state wins
    O.oppAway = false; O.resync = false;
    const other = 1 - O.me, T = O.tick, R = T + O.D + 2;
    for (const k in O.inp[other]) if (+k >= T) delete O.inp[other][k];
    for (let k = T; k < R; k++) O.inp[other][k] = NEUTRAL_REC;
    const s = snapshot();
    withSim(() => applySnapshot(s));
    O.fix = null; O.myHash = {}; O.theirHash = {}; O.syncs++;
    const mine = {};
    for (const k in O.inp[O.me]) if (+k >= T) mine[k] = O.inp[O.me][k];
    O.send({ t: 'sync', at: T, r: R, s, mine });
  }
  // this tab was hidden: hold the simulation until the live state arrives
  function onlineReturn() { if (online && online.phase !== 'over') { online.resync = true; online.acc = 0; } }
  // called every frame in place of update() while a duel is on
  function onlineFrame(realDt) {
    const O = online;
    cineTick(realDt);
    shake = Math.max(0, shake - realDt * 40);
    if (tint) { tint.t -= realDt; if (tint.t <= 0) tint = null; }
    hurtFlash = Math.max(0, hurtFlash - realDt * 1.6);
    healFlash = Math.max(0, healFlash - realDt * 1.5);
    realmFlash = Math.max(0, realmFlash - realDt * 1.2);
    combo.t = Math.max(0, combo.t - realDt);
    if (combo.t <= 0 && combo.n) { combo.n = 0; hooks.onCombo && hooks.onCombo(0); }
    if (O.phase !== 'over' && !O.halt && !O.resync) {
      O.acc = Math.min(O.acc + realDt, 0.25);
      let n = 0, stalled = false;
      while (O.acc >= ONLINE_TICK && n < 4) {
        // schedule this screen's input D ticks ahead, then run the tick once both inputs are in
        while (O.sent <= O.tick + O.D) { const rec = localInput(); O.inp[O.me][O.sent] = rec; O.send({ t: 'i', k: O.sent, d: rec }); O.sent++; }
        if (O.oppAway && O.inp[1 - O.me][O.tick] === undefined) O.inp[1 - O.me][O.tick] = NEUTRAL_REC;
        if (!ready(O.tick)) { stalled = true; break; }
        O.acc -= ONLINE_TICK; n++;
        runTick();
        if (O.phase === 'over') break;
      }
      O.waitT = stalled ? O.waitT + realDt : 0;
      if (stalled) O.acc = Math.min(O.acc, ONLINE_TICK * 2);
    }
    amb.update(realDt * timeScale, view);
    updateCam(realDt, false);
  }
  function onlineInfo() {
    const O = online;
    if (!O) return null;
    const foe = me() === player ? O.opp : player;
    return {
      role: O.role, me: O.me, round: O.round, wins: O.wins.slice(), phase: O.phase, timeLeft: Math.max(0, ROUND_TIME - O.roundT), waitT: O.waitT, fixes: O.fixes, syncs: O.syncs, resync: O.resync, oppAway: O.oppAway, tick: O.tick, D: O.D,
      names: O.players.map(p => p.name), spirits: O.players.map(p => p.spirit), over: O.over,
      foe: foe ? { name: O.players[foe.netIdx].name, hp: Math.max(0, foe.hp), maxHp: foe.maxHp, el: foe.el, energy: foe.energy || 0, bond: foe.bond || 0 } : null,
      hash: player && O.opp ? simHash() : 0,
    };
  }

  /* ---------------------------------------------------------- update */
  function update(realDt) {
    if (online) { onlineFrame(realDt); return; }
    time += realDt;
    if (paused || rhythmFreeze) return;
    if (readyT > 0 && state === 'play') countTick(realDt);
    cineTick(realDt);
    if (hitstop > 0) { hitstop -= realDt; return; }
    if (slowmo > 0) { slowmo -= realDt; timeScale = lerp(timeScale, 0.3, 0.2); } else timeScale = lerp(timeScale, 1, 0.1);
    shake = Math.max(0, shake - realDt * 40);
    if (tint) { tint.t -= realDt; if (tint.t <= 0) tint = null; }
    hurtFlash = Math.max(0, hurtFlash - realDt * 1.6);
    healFlash = Math.max(0, healFlash - realDt * 1.5);
    realmFlash = Math.max(0, realmFlash - realDt * 1.2);
    combo.t = Math.max(0, combo.t - realDt);
    if (combo.t <= 0 && combo.n) { combo.n = 0; hooks.onCombo && hooks.onCombo(0); }

    if (state === 'won' || state === 'lost') {
      endTimer -= realDt;
      if (endTimer <= 0) { const won = state === 'won'; state = 'done'; finish(won); }
    }
    if (state === 'idle') demoTick(realDt);
    // the training ground keeps the Unleash charged so every ultimate can be tried back to back
    if (mode === 'test' && player && state === 'play' && !player.action) player.bond = BOND_MAX;
    if (mode === 'test' && dummyTimer > 0 && state === 'play') {
      dummyTimer -= realDt;
      if (dummyTimer <= 0) { const d = spawnTestDummy(); fx.ring(d.center().x, d.center().y, '#ece6da', 90, 0.4, 8); Sfx.portal(); }
    }

    acc += realDt * timeScale;
    let steps = 0;
    while (acc >= STEP && steps < 10) { acc -= STEP; steps++; step(STEP); }
    if (steps >= 10) acc = 0;
    amb.update(realDt * timeScale, view);
    updateCam(realDt, false);
  }

  /* element preview: the hero runs through every move of an element against sparring dummies */
  let preview = null;
  const PREVIEW_SEQ = [0, 0, 0, 1, 0, 2, 3];
  function startPreview(id) {
    idleScene(idleRealm());
    player.loadout = [id];
    setPlayerElement(player, id, true);
    const sp = islands[0];
    for (const dx of [320, -230]) { const ds = standNear(dx), d = spawnEnemyAt({ type: 'grunt', element: realm.element, d: 0 }, ds.x, ds.y, true); d.decor = true; d.previewDummy = true; d.facing = dx > 0 ? -1 : 1; }
    preview = { el: id, i: 0, t: 0.7 };
  }
  function stopPreview() {
    preview = null; idleDemo.t = 0.6;
    // the preview's extra sparring dummies leave, and the hero goes back to the lead spirit
    for (const e of enemies) if (e.previewDummy) { e.hp = 0; e.gone = true; }
    enemies = enemies.filter(e => !e.previewDummy);
    if (player && state === 'idle') {
      const lo = Save.loadout();
      player.loadout = lo.slice();
      if (lo[0] && player.el !== lo[0]) setPlayerElement(player, lo[0], true);
    }
  }
  function previewTick(dt) {
    preview.t -= dt;
    if (preview.t > 0 || !player || !player.canAct || player.action) return;
    const slot = PREVIEW_SEQ[preview.i % PREVIEW_SEQ.length];
    const mv = ELEMENT_BY_ID[preview.el].moves[slot];
    const foes = enemies.filter(e => e.alive).sort((a, b) => Math.abs(a.root.x - player.root.x) - Math.abs(b.root.x - player.root.x));
    const t = foes[0];
    const tc = t ? t.chest() : { x: player.root.x + player.facing * 300, y: player.root.y - 80 };
    for (const k in player.cds) player.cds[k] = 0;
    player.facing = tc.x >= player.root.x ? 1 : -1;
    if (!tryMove(player, mv, tc.x, tc.y)) { preview.t = 0.2; return; }
    hooks.onPreviewMove && hooks.onPreviewMove(slot, preview.i % PREVIEW_SEQ.length);
    preview.i++;
    preview.t = slot === 0 ? 0.9 : 2.1;
  }

  function demoTick(dt) {
    if (preview) { previewTick(dt); return; }
    if (dev.noDemo) return;
    idleDemo.t -= dt;
    if (idleDemo.t > 0 || !player || !player.canAct) return;
    const kit = ELEMENT_BY_ID[player.el].moves;
    const target = enemies[0];
    const tc = target ? target.chest() : { x: player.root.x + 300, y: player.root.y - 80 };
    const mv = kit[[0, 0, 1, 0, 2][idleDemo.i++ % 5]];
    const safe = { melee: 1, projectile: 1, nova: 1, shield: 1, heal: 1, strike: 1, beam: 1, zone: 1, wave: 1 };
    if (!safe[mv.kind] || mv.flat || mv.vineSwing) { idleDemo.t = 0.4; return; }
    player.facing = tc.x >= player.root.x ? 1 : -1;
    tryMove(player, mv, tc.x, tc.y);
    idleDemo.t = rand(1.1, 1.8);
  }

  function step(dt) {
    for (const isl of islands) isl.update(dt);
    if (online) { pilotControl(player, dt); pilotControl(online.opp, dt); } else playerControl(dt);
    // Spirit Time: foes caught by a Perfect Step run at a crawl
    const tdt = f => (f.timeSlow > 0 ? dt * SPIRIT_SLOW : dt);
    assignTokens(dt);
    for (const e of enemies) if (e.ai) { updateAI(e, tdt(e)); aiAir(e); }
    hostTick(dt);
    flowTick(dt); volatileTick(dt); riftTick(dt);
    const fighters = player ? enemies.concat([player]) : enemies;
    for (const f of fighters) {
      if (f.gone) continue;
      if (f.tagCd > 0) f.tagCd -= dt;
      if (!f.isPlayer) f.comboT = Math.max(0, (f.comboT || 0) - dt);
      if (f.ultMark) ruptureTick(f);
      if (f.gim) gimTick(f, dt);
      if (f.energy != null) { wardTick(f, dt); spiritFrenzyTick(f, dt); if (state === 'play' && !f.ward && !(f.spiritFrenzyT > 0)) gainEnergy(f, (f.energyRegen || 1.6) * dt); }
      stepTick(f, dt);
      if (f.guardT > 0) f.guardT -= dt;
      if (f.timeSlow > 0) { f.timeSlow -= dt; if (Math.random() < dt * 10) { const q = f.center(); fx.add({ kind: 'ring', x: q.x, y: q.y, color: '#c9f3ff', size: 50, life: 0.3, width: 2 }); } }
      if (f.affix) affixTick(f, dt);
      if (f.armorT > 0) f.armorT -= dt;
      if (f.slowT > 0) f.slowT -= dt;
      if (f.markT > 0) f.markT -= dt;
      if (f.exposed > 0) f.exposed -= dt;
      if (f.speedBuffT > 0) { f.speedBuffT -= dt; if (f.speedBuffT <= 0) f.speed = f.baseSpeed * (f.spiritFrenzyT > 0 ? 1.15 : 1); }
      if (f.brkMax) {
        f.brkImmune = Math.max(0, f.brkImmune - dt);
        if (f.brokenT > 0) {
          f.brokenT -= dt; f.input.x = 0; f.action = null;
          if (f.brokenT <= 0) { f.brk = 0; f.brkImmune = 3; }
        } else if (f.brkT > 0) f.brkT -= dt;
        else f.brk = Math.max(0, f.brk - f.brkMax * 0.16 * dt);
      }
      if (f.dummy) f.hp = f.maxHp;
      if (f.pact > 0) { f.pact -= dt; if (Math.random() < dt * 20) { const q = f.center(); fx.add({ x: q.x + rand(-20, 20), y: q.y + rand(-40, 30), vy: -rand(40, 120), color: pick(['#ff6f86', '#a3173a']), size: rand(3, 6), life: 0.5 }); } }
      if (f.haste > 0) {
        f.haste -= dt;
        for (const k in f.cds) if (f.cds[k] > 0 && f.cds[k] < 900) f.cds[k] -= dt;   // cooldowns run twice as fast
        if (Math.random() < dt * 25) { const q = f.center(); fx.add({ x: q.x - f.facing * rand(10, 30), y: q.y + rand(-40, 40), vx: -f.facing * rand(80, 200), color: pick(['#ffe9a8', '#ffffff']), size: rand(3, 6), life: 0.3 }); }
        if (f.haste <= 0) f.speed = f.baseSpeed * (f.spiritFrenzyT > 0 ? 1.15 : 1);
      }
      if (f.stopT > 0) {
        f.stopT -= dt;
        if (f.stopT <= 0) {
          f.status.freeze = 0;
          const c = f.center(), dmg = (f.stored || 0) * (f.stopBonus || 1);
          fx.ring(c.x, c.y, '#ffe9a8', 90, 0.35, 8);
          if (dmg > 0 && f.alive) {
            applyHit(f.stopOwner, f, { mv: null, el: 'time', dmg, knock: 300 + Math.min(900, dmg * 14), lift: 0.5, dirX: f.storedDir || 1, dirY: 0, idx: P.PELVIS, px: c.x, py: c.y, release: true });
            fx.text(c.x, c.y - 100, 'TIME RESUMES!', '#ffe9a8', 22, { dur: 0.9 });
          }
          f.stored = 0;
        } else f.status.freeze = Math.max(f.status.freeze, 0.1);
      }
      if (f.engulf) {
        const E = f.engulf;
        E.t -= dt; E.tick -= dt;
        f.status.freeze = 0;
        const by = E.y0 - 130 - Math.sin(time * 3) * 8;
        teleport(f, E.x + Math.sin(time * 2) * 10, by + 60 * f.s);
        f.action = null;
        if (E.tick <= 0) { E.tick = 0.3; applyHit(E.owner, f, { mv: null, el: 'slime', dmg: E.mv.dps * 0.3, knock: 0, lift: 0, dirX: 0, dirY: 0, idx: P.PELVIS, px: f.center().x, py: f.center().y, quiet: true }); }
        if (E.t <= 0 || !f.alive) {
          f.engulf = null;
          const c = f.center();
          fx.burst(c.x, c.y, '#8dfc9a', 30, 420, { kind: 'drop', add: false });
          fx.ring(c.x, c.y, '#8dfc9a', 90, 0.35, 8);
          if (f.alive) applyHit(E.owner, f, { mv: E.mv, el: 'slime', dmg: E.mv.dmg, knock: E.mv.knock, lift: E.mv.lift, dirX: Math.sign(c.x - E.owner.root.x) || 1, dirY: 0, idx: P.PELVIS, px: c.x, py: c.y });
          Sfx.splash();
        }
      }
      if (f.hold) {
        // an Unleash has this fighter in its grip (lifted, sunk, orbiting, cocooned...): the move
        // steers H.x/H.y (the target for its centre) and the body follows; it lets go on its own
        const H = f.hold;
        H.t -= dt;
        if (H.t <= 0 || !f.alive || f.gone || (H.owner && !H.owner.alive)) { f.hold = null; if (H.end && f.alive) H.end(f); }
        else {
          const c = f.center(), k = H.snap ? 1 : 1 - Math.exp(-(H.k || 12) * dt);
          teleport(f, f.root.x + (H.x - c.x) * k, f.root.y + (H.y - c.y) * k);
          f.action = null; if (f.input) { f.input.x = 0; f.input.jump = false; }
        }
      }
      if (f.secondLife > 0) { f.secondLife -= dt; if (Math.random() < dt * 12) { const q = f.center(); fx.add({ x: q.x + rand(-18, 18), y: q.y + rand(-30, 30), vy: -rand(40, 100), color: pick(['#b8f5ff', '#ffffff']), size: rand(3, 6), life: 0.5 }); } }
      if (f.vanish > 0) f.vanish -= dt;
      if (f.bouncy > 0) { f.bouncy -= dt; if (Math.random() < dt * 10) { const q = f.center(); fx.add({ kind: 'ring', x: q.x, y: q.y, color: '#ffb3c7', size: 40, life: 0.3, width: 2 }); } }
      if (f.tether) { f.tether.t -= dt; if (f.tether.t <= 0 || !f.tether.foe.alive) f.tether = null; }
      if (f.jet > 0) {
        f.jet -= dt; f.root.jumps = 0;   // jump as often as you like
        const q = f.pts[P.PELVIS];
        if (Math.random() < dt * 40) fx.add({ kind: 'flame', x: q.x - f.facing * 10, y: q.y + 10, vx: rand(-30, 30), vy: rand(200, 360), color: pick(['#ffd36b', '#ff8a3d', '#9fd4ff']), size: rand(6, 10), life: 0.25, add: true });
        f.jetTick = (f.jetTick || 0) - dt;
        if (f.jetTick <= 0 && !f.root.grounded) {
          f.jetTick = 0.2;
          for (const t of opponents(f)) { if (!t.alive || blocked(t)) continue; const c = t.center(); if (Math.abs(c.x - q.x) < 50 && c.y > q.y && c.y - q.y < 260) applyHit(f, t, { mv: { burn: { dps: 3, dur: 1.5 } }, el: 'gadget', dmg: f.jetDps * 0.2, knock: 200, lift: 0, dirX: 0, dirY: 1, idx: P.HEAD, px: c.x, py: c.y, quiet: true }); }
        }
      }
      if (f.zip) {
        const Z = f.zip, c = f.center(), dx = Z.x - c.x, dy = Z.y - c.y, d = Math.hypot(dx, dy);
        Z.t -= dt;
        if (d < 50 || Z.t <= 0) {
          f.zip = null; f.root.vx *= 0.3; f.root.vy = -300;
          if (Z.foe && Z.foe.alive) { const tc = Z.foe.center(); applyHit(f, Z.foe, { mv: Z.mv, el: 'gadget', dmg: Z.mv.dmg, knock: Z.mv.knock, lift: Z.mv.lift, dirX: f.facing, dirY: 0, idx: P.PELVIS, px: tc.x, py: tc.y }); }
        } else { f.root.vx = dx / d * Z.mv.speed; f.root.vy = dy / d * Z.mv.speed; f.root.grounded = false; f.root.plat = null; if (Z.foe) { Z.x = Z.foe.center().x; Z.y = Z.foe.center().y; } }
      }
      if (f.burrow) {
        const B = f.burrow;
        B.t -= dt;
        const isl = B.isl, nx = clamp(f.root.x + B.dir * B.mv.speed * dt, isl.left + 20, isl.right - 20);
        teleport(f, nx, isl.top);
        f.invuln = Math.max(f.invuln, 0.1); f.action = null;
        if (Math.random() < dt * 40) fx.add({ kind: 'drop', x: nx + rand(-14, 14), y: isl.top - 2, vx: rand(-80, 80), vy: -rand(120, 300), g: 1400, color: pick(['#f2d28b', '#c2902f']), size: rand(3, 6), life: 0.5, add: false });
        if (B.t <= 0 || Math.abs(nx - B.tx) < 12 || nx <= isl.left + 21 || nx >= isl.right - 21) {
          f.burrow = null; f.hidden = false;
          f.root.vy = -900; f.root.grounded = false; f.root.plat = null;
          nova(f, nx, isl.top - 20, B.mv, 'sand');
          for (let i = 0; i < 30; i++) fx.add({ kind: 'drop', x: nx + rand(-40, 40), y: isl.top, vx: rand(-200, 200), vy: -rand(400, 900), g: 1500, color: pick(['#f2d28b', '#c2902f', '#e8c070']), size: rand(3, 7), life: 0.8, add: false });
        }
      }
      if (f.sling) {
        f.sling.t -= dt;
        const c = f.center();
        for (const t of opponents(f)) {
          if (!t.alive || blocked(t) || f.sling.hit.has(t)) continue;
          const tc = t.center();
          if (dist(c.x, c.y, tc.x, tc.y) > 60 * t.s) continue;
          f.sling.hit.add(t);
          applyHit(f, t, { mv: f.sling.mv, el: 'rubber', dmg: f.sling.mv.dmg, knock: f.sling.mv.knock, lift: f.sling.mv.lift, dirX: Math.sign(f.root.vx) || f.facing, dirY: 0, idx: P.PELVIS, px: tc.x, py: tc.y });
        }
        if (f.sling.t <= 0 || f.root.grounded) f.sling = null;
      }
      if (f.puppet) {
        f.puppet.t -= dt;
        if (f.puppet.t <= 0 || !f.alive) { f.team = 'enemy'; f.puppet = null; fx.burst(f.center().x, f.center().y, '#f0d2a8', 14, 220); }
      }
      updateAction(f, tdt(f));
      if (f.status.burn > 0 && f.alive && !f.decor) {
        f.hp -= f.status.burnDps * dt * (f.isPlayer ? pStats.armor : 1);
        if (Math.random() < dt * 12) {   // a few translucent embers drifting up off the body
          const q = f.pts[pick([P.HEAD, P.NECK, P.PELVIS, P.FELB, P.BELB, P.FKNEE, P.BKNEE, P.FHAND, P.BHAND])];
          fx.add({ kind: 'cinder', x: q.x + rand(-7, 7), y: q.y + rand(-7, 5), vx: rand(-25, 25), vy: -rand(70, 150), color: pick(['#ff5a1f', '#ff7a2a', '#ff9a3c', '#ffc05a']), size: rand(3, 5), life: rand(0.3, 0.55), drag: 1.4, rot: rand(0, 1.6), vr: rand(-3, 3), add: false });
        }
        if (f.hp <= 0) kill(f, null, 0, -200, P.PELVIS);
      }
      if (f.status.poison > 0 && f.alive && !f.decor) {
        f.hp -= f.status.poisonDps * dt * (f.isPlayer ? pStats.armor : 1);
        if (Math.random() < dt * 14) { const c = f.center(); fx.add({ x: c.x + rand(-14, 14), y: c.y + rand(-30, 20), vy: -rand(30, 80), color: pick(['#a6e35b', '#6fbf2e']), size: rand(4, 7), life: rand(0.4, 0.7) }); }
        if (f.hp <= 0) kill(f, null, 0, -200, P.PELVIS);
      }
      f.update(tdt(f), islands, zoneForce);
      if (f.root.grounded) f.airHang = 0;
      if (f.spikeT > 0) spikeBounce(f, dt);
      if (f.jugFloat > 0 && (f.jugFloat -= dt) <= 0) f.gMul = f.jugG || 1;
      if (f.landPuff) {
        // landing dust: hard pixel puffs that roll out to both sides along the ground
        const r = f.root, k = f.landPuff, col = mixHex(realm.top, '#ffffff', 0.35);
        for (let i = 0; i < 4 + Math.round(k * 6); i++) { const sd = i % 2 ? 1 : -1; fx.add({ kind: 'pixel', x: r.x + sd * rand(4, 14), y: r.y - rand(1, 5), vx: sd * rand(60, 200) * (0.6 + k), vy: -rand(10, 60), drag: 5, g: 120, color: i % 3 ? col : '#ffffff', size: rand(3, 5.5), life: rand(0.2, 0.38), add: false }); }
        f.landPuff = 0;
      }
      if (f.isPlayer && f.vineSwing) updateVineSwing(f, dt);
      if (f.decor) {
        f.hp = f.maxHp;
        if (f.mode === 'active' && mode !== 'tutorial') f.root.x = clamp(f.root.x, islands[0].left + 60, islands[0].right - 60);
      }
      const yy = f.alive ? Math.min(f.root.y, f.pelvis.y + 60) : f.pelvis.y;
      if (yy > RINGOUT_Y) {
        if (f.decor || (state === 'idle' && f.isPlayer)) {
          const isl = islands[0];
          if (f.decor && run && run.tut) { run.tut.ringouts = (run.tut.ringouts || 0) + 1; Sfx.kill(); hooks.onToast && hooks.onToast('RING OUT!'); }
          teleport(f, isl.x + (f.decor ? 170 : -120), isl.top - 300);
          f.mode = 'active'; f.m = 1; f.stunT = 0;
        } else ringOut(f);
      }
    }
    updateEnemyVines(dt);
    for (let i = 0; i < fighters.length; i++) for (let j = i + 1; j < fighters.length; j++) {
      const a = fighters[i], b = fighters[j];
      if (!a.alive || !b.alive || a.mode !== 'active' || b.mode !== 'active') continue;
      const dx = b.root.x - a.root.x;
      if (Math.abs(dx) < 34 && Math.abs(b.root.y - a.root.y) < 60) { const push = (34 - Math.abs(dx)) * 4 * (Math.sign(dx) || 1); a.root.vx -= push; b.root.vx += push; }
    }

    updateTwist(dt);
    updateProjectiles(dt);
    Spells.update(dt);
    updateWaves(dt);
    updateZones(dt);
    updateStrikes(dt);
    updateSpecials(dt);

    for (const s of spawns) {
      s.t -= dt;
      if (Math.random() < 0.5) fx.add({ x: s.isl.x + s.ox + rand(-30, 30), y: s.isl.top - rand(0, 20), vy: -rand(80, 220), color: AURA[s.el], size: rand(4, 8), life: 0.5 });
      if (s.t <= 0) {
        // step out of the portal standing on the marked island (no drop, so no landing bounce)
        s.done = true;
        const e = spawnEnemyAt(s.spec, s.isl.x + s.ox, s.isl.top, true, s.isl);
        const c = e.center(), col = (ELEMENT_BY_ID[s.el] || NEUTRAL).color;
        fx.ring(c.x, c.y, col, 80, 0.35, 8); fx.burst(c.x, c.y, col, 14, 240);
      }
    }
    spawns = spawns.filter(s => !s.done);

    if (state === 'play' && !online && !(run && run.rift && run.rift.picking)) {
      pickupTimer -= dt;
      if (pickupTimer <= 0 && pickups.length < 2) { spawnPickup(); pickupTimer = rand(11, 17); }
    }
    for (const pk of pickups) {
      pk.t += dt; pk.life -= dt;
      pk.x = pk.isl.x + pk.ox; pk.y = pk.isl.top + pk.oy + Math.sin(pk.t * 2) * 12;
      if (player && player.alive && dist(player.chest().x, player.chest().y, pk.x, pk.y) < 55) collectPickup(pk);
      if (pk.life <= 0) pk.dead = true;
    }
    pickups = pickups.filter(p => !p.dead);

    if (run && state === 'play') run.clock += dt;
    if (run && run.pendingWin && state === 'play') { const t = run.pendingWin; run.pendingWin = null; goalWon(t); }
    if (streaming()) { if (state === 'play') goalTick(dt); }
    else if (state === 'play' && waveTimer > 0 && aliveEnemies().length === 0 && spawns.length === 0) {
      waveTimer -= dt;
      if (waveTimer <= 0) nextWave();
    }
    fx.update(dt);
  }

  /* ---------------------------------------------------------- render */
  function drawVineRope(c, v, owner) {
    if (!v || !owner || !owner.alive) return;
    const hand = owner.hand();
    const rope = v.rope;
    c.save();
    c.strokeStyle = '#6ebd51'; c.lineWidth = 4; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath();
    if (rope && rope.length > 2) {
      c.moveTo(hand.x, hand.y);
      for (let i = 1; i < rope.length - 1; i++) {
        const midX = (rope[i].x + rope[i + 1].x) * 0.5;
        const midY = (rope[i].y + rope[i + 1].y) * 0.5;
        c.quadraticCurveTo(rope[i].x, rope[i].y, midX, midY);
      }
      c.lineTo(v.x, v.y);
    } else {
      c.moveTo(hand.x, hand.y); c.lineTo(v.x, v.y);
    }
    c.stroke();

    // The same small leaves used by the player's original vine grow along enemy lashes.
    if (rope && rope.length > 3) {
      const stride = Math.max(2, Math.floor(rope.length / 7));
      c.save();
      c.lineWidth = 1.15;
      for (let i = stride, leafIndex = 0; i < rope.length - 1; i += stride, leafIndex++) {
        const prev = rope[Math.max(0, i - 1)];
        const p = rope[i];
        const next = rope[Math.min(rope.length - 1, i + 1)];
        const tangent = Math.atan2(next.y - prev.y, next.x - prev.x);
        const side = leafIndex % 2 === 0 ? -1 : 1;
        const angle = tangent + side * 0.92;
        const size = 0.82 + (leafIndex % 3) * 0.12;
        c.save();
        c.translate(p.x, p.y);
        c.rotate(angle);
        c.scale(size, size);
        c.fillStyle = '#6ebd51';
        c.beginPath();
        c.moveTo(-1, 0);
        c.quadraticCurveTo(1, -4.5, 9, -5.5);
        c.quadraticCurveTo(8.5, 0.5, -1, 0);
        c.fill();
        c.restore();
      }
      c.restore();
    }
    c.globalCompositeOperation = 'lighter';
    Glow.draw(c, '#9ae66e', v.x, v.y, 15, 0.55);
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = '#d8ffb7';
    c.beginPath(); c.arc(v.x, v.y, 6, 0, TAU); c.fill();
    c.restore();
  }

  // the world is drawn into the pixel pipeline's low-res buffers (scene + actors/glow), composited
  // and scaled up; screen-space overlays (tints, vignettes, cine bars, off-screen arrows) then go on top
  // of the visible canvas at full resolution
  const PIX = typeof PixelPipe !== 'undefined';
  function render() {
    if (!PIX || !PixelPipe.enabled) { PixelPipe.hide(); ctx.setTransform(1, 0, 0, 1, 0, 0); if (drawWorld(ctx, ctx)) drawScreen(ctx); return; }
    const realDpr = dpr, realCanvas = canvas;
    PixelPipe.begin();
    dpr = realDpr / PixelPipe.P; canvas = PixelPipe.scene.canvas;
    let more = true;
    try { more = drawWorld(PixelPipe.scene, PixelPipe.actors); } finally { dpr = realDpr; canvas = realCanvas; }
    // a heavy hit kicks the lens (off with screen shake turned off)
    PixelPipe.impact = Save.data.settings && Save.data.settings.shake === false ? 0 : (shake - 5) / 9;
    PixelPipe.present(ctx);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (more) drawScreen(ctx);
  }
  // the backdrop in the pixel pipeline: painted once per stage at exactly 2 buffer pixels per art pixel
  // (a touch chunkier than the fighters, as distance should be), slightly larger than the screen so the
  // camera can pan across it for parallax. It never zooms with the camera: whole pixels only.
  const BG_MARGIN = 0.1, BG_PAR = 0.35;
  let pxBg = null;
  function drawPixelBackdrop(c) {
    const pxw = 2 / (view.scale * dpr);                    // world units per backdrop pixel (dpr is the buffer's here)
    const box = { x0: view.x0 - view.w * BG_MARGIN, y0: view.y0 - view.h * BG_MARGIN, w: view.w * (1 + 2 * BG_MARGIN), h: view.h * (1 + 2 * BG_MARGIN) };
    const key = realm.id + '|' + pxw.toFixed(4) + '|' + box.x0.toFixed(1) + '|' + box.y0.toFixed(1) + '|' + box.w.toFixed(1) + '|' + box.h.toFixed(1);
    if (!pxBg || pxBg.key !== key) {
      const art = Pixelscape.render(realm, box, pxw);
      if (!art) return false;
      pxBg = { key, art };
    }
    const art = pxBg.art, k = view.scale * dpr;
    const mx = view.w * BG_MARGIN * k, my = view.h * BG_MARGIN * k;
    // parallax: the backdrop follows a fraction of the camera's travel from the arena's centre
    const lockX = realm.decor === 'citadel';
    const px = lockX ? 0 : clamp((cam.x - (view.x0 + view.w / 2)) * cam.k * dpr * BG_PAR, -mx, mx);
    const py = clamp((cam.y - (view.y0 + view.h / 2)) * cam.k * dpr * BG_PAR, -my, my);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.imageSmoothingEnabled = false;
    const bx = Math.round(-mx - px), by = Math.round(-my - py);
    c.drawImage(art, bx, by, art.width * 2, art.height * 2);
    const A = art.anim;
    if (A) { Pixelscape.animate(A, performance.now() / 1000); c.drawImage(A.cv, bx + A.ox * 2, by + A.oy * 2, A.cv.width * 2, A.cv.height * 2); }
    // the painted sun's spot on screen (world -> backdrop pixel -> buffer), for god rays and flare
    if (PixelPipe.setBgOffset) PixelPipe.setBgOffset(bx, by);
    if (PixelPipe.setSun) PixelPipe.setSun((bx + 2 * (W * realm.sunPos[0] - box.x0) / pxw) / PixelPipe.w, (by + 2 * (H * realm.sunPos[1] - box.y0) / pxw) / PixelPipe.h);
    return true;
  }
  function drawWorld(sc, ac) {
    let c = sc;
    c.setTransform(1, 0, 0, 1, 0, 0);
    const pxScale = Math.min(view.scale * dpr, 1.5);
    const plate = dev.plate;   // store-art capture: 'black' / 'white' flat plates (actors only) or 'bg' (backdrop only)
    PixelPipe.plate = plate === 'black' || plate === 'white';
    if (plate === 'black' || plate === 'white') { c.fillStyle = plate === 'black' ? '#000' : '#fff'; c.fillRect(0, 0, c.canvas.width, c.canvas.height); }
    else if (ac !== sc && typeof Pixelscape !== 'undefined' && drawPixelBackdrop(c)) { /* pixel art backdrop drawn */ }
    else {
    const bg = Backdrop.render(realm, view, pxScale);
    if (cam.z > 1.001) {
      // backdrop zooms less than the play field for a little parallax depth
      const zp = 1 + (cam.z - 1) * 0.4;
      const sw = bg.width / zp, sh = bg.height / zp;
      const fx = (cam.x * view.scale + view.ox) / view.cw, fy = (cam.y * view.scale + view.oy) / view.ch;
      // a backdrop built around a centrepiece (the Radiant Citadel's castle) never pans sideways,
      // so the centrepiece stays dead centre on screen
      const lockX = realm.decor === 'citadel';
      const sx = lockX ? (bg.width - sw) / 2 : clamp(fx * bg.width - sw / 2, 0, bg.width - sw), sy = clamp(fy * bg.height - sh / 2, 0, bg.height - sh);
      c.imageSmoothingEnabled = false;
      c.drawImage(bg, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      c.imageSmoothingEnabled = true;
      drawLiveSand(c, bg, pxScale, sx, sy, sw, sh);
    } else { c.imageSmoothingEnabled = false; c.drawImage(bg, 0, 0, canvas.width, canvas.height); c.imageSmoothingEnabled = true; drawLiveSand(c, bg, pxScale, 0, 0, bg.width, bg.height); }
    }
    const sk = shake > 0 && Save.data.settings.shake ? shake * 0.6 : 0;
    const k = cam.k * dpr;
    const shakeX = rand(-sk, sk), shakeY = rand(-sk, sk);
    const worldTop = -(cam.oy + shakeY) / cam.k;
    if (cine.z > 0.001 || Math.abs(cine.roll) > 0.0005) {
      // zoom toward the hit and tilt around it, on top of the follow camera
      const fsx = clamp(cine.zx * cam.k + cam.ox, view.cw * 0.2, view.cw * 0.8), fsy = clamp(cine.zy * cam.k + cam.oy, view.ch * 0.2, view.ch * 0.8);
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.translate(fsx + shakeX, fsy + shakeY); c.rotate(cine.roll); c.scale(1 + cine.z, 1 + cine.z); c.translate(-fsx, -fsy);
      c.translate(cam.ox, cam.oy); c.scale(cam.k, cam.k);
    } else c.setTransform(k, 0, 0, k, Math.round((cam.ox + shakeX) * dpr), Math.round((cam.oy + shakeY) * dpr));   // whole pixels: no shimmer as the camera glides

    if (!plate) amb.drawBack(c, view, time);
    for (const z of zones) drawZone(c, z, true);
    if (plate !== 'black' && plate !== 'white') for (const isl of islands) isl.draw(c, realm, time);
    if (plate === 'bg') return false;
    for (const z of zones) drawZone(c, z, false);

    // everything from here on is actors and props (crisp alpha, a pixel outline) and their light
    if (ac !== sc) { const T = sc.getTransform(); c = ac; c.setTransform(T.a, T.b, T.c, T.d, T.e, T.f); }
    drawVolatiles(c);
    Spells.draw(c, 'back');
    for (const s of spawns) drawPortal(c, s, worldTop);
    drawShrine(c);
    drawGoalGuide(c);
    drawCastShadows(c);
    for (const p of pickups) drawPickup(c, p);

    c.globalCompositeOperation = 'lighter';
    for (const e of enemies) if (e.alive && e.action && !e.action.fired && !e.decor && !e.human) Glow.draw(c, e.accent, e.hand().x, e.hand().y, 22 + 26 * Math.min(1, e.action.t / e.action.move.windup), 0.7);
    c.globalCompositeOperation = 'source-over';

    for (const e of enemies) if (!e.alive && !e.gone) e.draw(c, time);
    for (const e of enemies) if (e.alive && e.brokenT > 0) drawBrokenSeal(c, e, true);
    for (const e of enemies) if (e.alive) drawShudder(c, e);
    for (const e of enemies) if (e.alive && e.brokenT > 0) drawBrokenSeal(c, e, false);
    for (const e of enemies) if (e.alive && (e.kind === 'boss' || (e.ai && e.ai.rival))) { trackGhosts(e); drawGhosts(c, e); }
    if (player && !player.gone) { trackGhosts(player); drawGhosts(c, player); drawShudder(c, player); drawSwipe(c, player); drawMeleeWeapon(c, player); if (player.ward) drawWard(c, player); }
    for (const e of enemies) if (e.alive) { drawSwipe(c, e); drawMeleeWeapon(c, e); }

    for (const w of waves) drawWave(c, w);
    for (const p of projectiles) drawProjectile(c, p);
    Spells.draw(c, 'front');
    for (const h of humans()) if (h.vineSwing && (h.ctl ? h.ctl.atk : input.attack)) drawVineRope(c, h.vineSwing, h);
    for (const v of enemyVines) drawVineRope(c, v, v.owner);
    for (const f of player ? enemies.concat([player]) : enemies) {
      const a = f.action;
      if (a && a.beam && a.move.kind === 'beam' && a.t < a.move.windup + a.move.active) drawBeam(c, a.beam);
    }

    drawStrikeMarkers(c);
    drawSpecials(c);
    drawTwistWorld(c);
    drawBurning(c);
    fx.draw(c);
    if (dev.cinematic) { amb.drawFront(sc, view, time); c.setTransform(dpr, 0, 0, dpr, 0, 0); return false; }
    for (const e of enemies) if (e.alive && !e.decor && e.kind !== 'boss' && !e.champion && !isMe(e)) drawEnemyBar(c, e);
    if (online && player && player.alive && !isMe(player)) drawEnemyBar(c, player);
    if (me() && me().alive && state !== 'idle') drawPlayerMarker(c);
    for (const e of enemies) if (e.alive && e.action && !e.action.fired && !e.decor && !e.human) drawTelegraph(c, e);
    drawHexesQuakes(c);
    drawRoleTells(c);
    if (me() && me().alive && state === 'play' && input.mouse) drawReticle(c);

    amb.drawFront(sc, view, time);
    fx.drawTexts(c);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    return true;
  }
  function drawScreen(c) {
    if (tint && tint.t > 0) {
      const u = tint.t / tint.max, a = tint.a * Math.min(1, u * 3) * Math.min(1, (1 - u) * 8 + 0.2);
      c.fillStyle = rgba(tint.col, a); c.fillRect(0, 0, view.cw, view.ch);
    }
    drawTwistScreen(c);
    if (cam.z > 1.001 && state === 'play') drawOffscreen(c);
    if (state === 'play') drawGoalEdge(c);
    drawVignettes(c);
    drawCine(c);
  }

  // afterimages: a fading spirit-coloured silhouette trails every basic swing, Unleash and step
  const GHOST_LIFE = 0.2;
  function trackGhosts(f) {
    if (FX.lite) { if (f.ghosts) f.ghosts.length = 0; return; }   // Performance mode: no afterimages
    const a = f.action, mv = a && a.move;
    const swing = mv && (mv.slot === 'main' || mv.slot === 'ult') && a.t > mv.windup * 0.5 && a.t < mv.windup + mv.active + mv.recover * 0.35;
    const on = swing || f.stepIT > 0 || !!f.dash;
    const g = f.ghosts || (f.ghosts = []);
    if (on && f.alive && time - (f.ghostAt || 0) > 0.028) {
      f.ghostAt = time;
      g.push({ t: time, p: f.pts.map(q => [q.x, q.y]), col: AURA[f.el] || f.accent || '#ffffff', m: swing && mv.slot === 'main' ? 0.62 : 1 });
      if (g.length > 6) g.shift();
    }
    while (g.length && time - g[0].t > GHOST_LIFE) g.shift();
  }
  function drawGhosts(c, f) {
    const g = f.ghosts;
    if (!g || !g.length) return;
    c.save();
    c.globalCompositeOperation = 'lighter'; c.lineCap = 'round'; c.lineJoin = 'round';
    for (const q of g) {
      const k = 1 - (time - q.t) / GHOST_LIFE;
      if (k <= 0) continue;
      c.globalAlpha = 0.3 * (q.m || 1) * k * k; c.strokeStyle = q.col; c.fillStyle = q.col; c.lineWidth = 10 * f.s;
      c.beginPath();
      for (const [a, b] of SEGS) { c.moveTo(q.p[a][0], q.p[a][1]); c.lineTo(q.p[b][0], q.p[b][1]); }
      c.stroke();
      c.beginPath(); c.arc(q.p[0][0], q.p[0][1], 13 * f.s, 0, TAU); c.fill();
    }
    c.restore();
  }

  // screen-space overlays of the cinematic layer (drawn last, under the DOM HUD)
  function drawCine(c) {
    const cw = view.cw, ch = view.ch;
    if (cine.lines > 0) {
      const a = Math.min(1, cine.lines / 0.12);
      const sx = cine.lx * cam.k + cam.ox, sy = cine.ly * cam.k + cam.oy, R = Math.hypot(cw, ch);
      c.save();
      for (let pass = 0; pass < 2; pass++) {
        c.globalAlpha = (pass ? 0.5 : 0.28) * a; c.fillStyle = pass ? '#ffffff' : cine.lcol;
        c.beginPath();
        for (let i = 0, n = pass ? 30 : 22; i < n; i++) {
          const ang = rand(0, TAU), w = rand(0.003, pass ? 0.009 : 0.02), r0 = R * rand(0.24, 0.42);
          c.moveTo(sx + Math.cos(ang) * r0, sy + Math.sin(ang) * r0);
          c.lineTo(sx + Math.cos(ang - w) * R, sy + Math.sin(ang - w) * R);
          c.lineTo(sx + Math.cos(ang + w) * R, sy + Math.sin(ang + w) * R);
        }
        c.fill();
      }
      c.restore();
    }
    if (cine.imp > 0) {
      const sx = cine.ix * cam.k + cam.ox, sy = cine.iy * cam.k + cam.oy, R = Math.hypot(cw, ch);
      c.save();
      if (cine.icol) {
        // Unleash impact frame: a spirit-tinted duotone hold (no full-screen white invert), ink spikes,
        // and a hot core with a ring, all read in two or three frames
        const u = 1 - cine.imp / (cine.imax || 0.09);
        // this overlay sits above the composited frame, so the grade is a translucent wash, not a blend mode
        c.fillStyle = rgba(mixHex(cine.icol, '#0a0614', 0.72), 0.62); c.fillRect(0, 0, cw, ch);
        c.fillStyle = 'rgba(6, 4, 12, 0.82)';
        c.beginPath();
        for (let i = 0; i < 22; i++) {
          const ang = i / 22 * TAU + Math.sin(i * 7.3) * 0.1, w = 0.018 + (i % 3) * 0.012, r0 = R * (0.1 + (i % 4) * 0.035 + u * 0.05);
          c.moveTo(sx + Math.cos(ang) * r0, sy + Math.sin(ang) * r0);
          c.lineTo(sx + Math.cos(ang - w) * R, sy + Math.sin(ang - w) * R);
          c.lineTo(sx + Math.cos(ang + w) * R, sy + Math.sin(ang + w) * R);
        }
        c.fill();
        c.globalCompositeOperation = 'lighter';
        const rr = Math.min(cw, ch) * (0.08 + u * 0.22);
        Glow.draw(c, cine.icol, sx, sy, rr * 1.6, 0.9);
        c.strokeStyle = '#ffffff'; c.lineWidth = Math.max(2, 7 * (1 - u)); c.beginPath(); c.arc(sx, sy, rr, 0, TAU); c.stroke();
        c.restore();
      } else {
      // impact frame (kills): a pale flash wash, then a burst of ink spikes out of the hit
      c.fillStyle = 'rgba(244, 240, 230, 0.55)'; c.fillRect(0, 0, cw, ch);
      c.fillStyle = 'rgba(8, 6, 14, 0.85)';
      c.beginPath();
      for (let i = 0; i < 18; i++) {
        const ang = i / 18 * TAU + rand(-0.12, 0.12), w = rand(0.02, 0.05), r0 = R * rand(0.08, 0.2);
        c.moveTo(sx + Math.cos(ang) * r0, sy + Math.sin(ang) * r0);
        c.lineTo(sx + Math.cos(ang - w) * R, sy + Math.sin(ang - w) * R);
        c.lineTo(sx + Math.cos(ang + w) * R, sy + Math.sin(ang + w) * R);
      }
      c.fill();
      c.restore();
      }
    }
    if (cine.bars > 0.01) {
      const h = Math.round(ch * 0.09 * easeInOut(Math.min(1, cine.bars)));
      c.fillStyle = '#05040a'; c.fillRect(0, 0, cw, h); c.fillRect(0, ch - h, cw, h);
      c.fillStyle = 'rgba(255, 46, 99, 0.75)'; c.fillRect(0, h - 2, cw, 2); c.fillRect(0, ch - h, cw, 2);
    }
  }

  // edge arrows for foes outside the zoomed camera
  // soft graduated ground shadows under every fighter: nested ellipses in stepped alpha (a
  // pixel-art gradient once the pipeline quantises it), shrinking and fading with height
  function castShadow(c, x, y, w) {
    let best = null;
    for (const isl of islands) {
      if (x < isl.left || x > isl.right || isl.top < y - 6 || isl.top - y > 340) continue;
      if (!best || isl.top < best.top) best = isl;
    }
    if (!best) return;
    const k = clamp(1 - (best.top - y) / 340, 0, 1);
    if (k <= 0.02) return;
    const W = w * (0.5 + 0.5 * k), cx = clamp(x, best.left + W * 0.3, best.right - W * 0.3);
    c.fillStyle = '#0a0b16';
    for (const [r, a] of [[1, 0.08], [0.82, 0.09], [0.62, 0.1], [0.42, 0.13], [0.24, 0.12]]) {
      c.globalAlpha = a * k;
      c.beginPath(); c.ellipse(cx, best.top + 1, W * r, W * r * 0.2, 0, 0, TAU); c.fill();
    }
  }
  function drawCastShadows(c) {
    c.save();
    const one = f => { if (!f || f.gone || f.decor === 'ghost' || f.mode === 'dead') return; castShadow(c, f.root.x, f.root.y, 30 * (f.s || 1) * (f.kind === 'boss' || f.kind === 'brute' ? 1.5 : 1)); };
    for (const e of enemies) if (e.alive || e.mode !== 'dead') one(e);
    one(player);
    c.restore();
  }
  // where the current beacon / shrine is (null when the stage has none)
  function goalSpot() {
    const G = run && run.goal;
    if (!G || !G.isl || (G.kind !== 'shrine' && G.kind !== 'beacons') || mode !== 'stage') return null;
    return { x: G.isl.x + G.ox, y: G.isl.top - (G.kind === 'beacons' ? 54 : 30) };
  }
  // three small chevrons marching from the hero toward the beacon (world space)
  function drawGoalGuide(c) {
    const g = goalSpot();
    if (!g || !player || !player.alive || state !== 'play' || dev.cinematic) return;
    const pc = player.center(), dx = g.x - pc.x, dy = g.y - pc.y, d = Math.hypot(dx, dy);
    if (d < 140) return;
    const ux = dx / d, uy = dy / d, a = Math.atan2(dy, dx), fade = clamp((d - 140) / 120, 0, 1);
    c.save();
    for (let i = 0; i < 3; i++) {
      const k = ((time * 1.6 + i / 3) % 1), r = 62 + k * 60;
      const x = pc.x + ux * r, y = pc.y - 10 + uy * r;
      c.globalAlpha = fade * Math.sin(k * Math.PI) * 0.95;
      c.save(); c.translate(x, y); c.rotate(a); c.scale(1.45, 1.45);
      c.fillStyle = 'rgba(10, 26, 30, 0.85)';
      c.beginPath(); c.moveTo(10, 0); c.lineTo(-4, -9); c.lineTo(-1, 0); c.lineTo(-4, 9); c.closePath(); c.fill();
      c.fillStyle = '#2ef2b8';
      c.beginPath(); c.moveTo(7.5, 0); c.lineTo(-3, -6.5); c.lineTo(-0.5, 0); c.lineTo(-3, 6.5); c.closePath(); c.fill();
      c.restore();
    }
    c.restore();
  }
  // a teal edge arrow with a beacon gem when the goal is off screen (screen space)
  function drawGoalEdge(c) {
    const g = goalSpot();
    if (!g) return;
    const cw = view.cw, ch = view.ch, m = 30;
    const sx = g.x * cam.k + cam.ox, sy = g.y * cam.k + cam.oy;
    if (sx > 0 && sx < cw && sy > 0 && sy < ch) return;
    const x = clamp(sx, m, cw - m), y = clamp(sy, m + 110, ch - m - 60), a = Math.atan2(sy - y, sx - x);
    const pulse = 1 + Math.sin(time * 6) * 0.08;
    c.save(); c.translate(x, y);
    c.fillStyle = 'rgba(10, 26, 30, 0.82)'; c.beginPath(); c.arc(0, 0, 18 * pulse, 0, TAU); c.fill();
    c.strokeStyle = '#2ef2b8'; c.lineWidth = 2; c.stroke();
    c.fillStyle = '#2ef2b8';
    c.beginPath(); c.moveTo(0, -8); c.lineTo(5.5, 0); c.lineTo(0, 8); c.lineTo(-5.5, 0); c.closePath(); c.fill();
    c.rotate(a);
    c.beginPath(); c.moveTo(29 * pulse, 0); c.lineTo(20, -7); c.lineTo(20, 7); c.closePath(); c.fill();
    c.restore();
  }
  function drawOffscreen(c) {
    const cw = view.cw, ch = view.ch, m = 26;
    for (const e of enemies) {
      if (!e.alive || e.decor) continue;
      const p = e.chest();
      const sx = p.x * cam.k + cam.ox, sy = p.y * cam.k + cam.oy;
      if (sx > 0 && sx < cw && sy > 0 && sy < ch) continue;
      const x = clamp(sx, m, cw - m), y = clamp(sy, m + 110, ch - m);
      const a = Math.atan2(sy - y, sx - x);
      c.save(); c.translate(x, y); c.rotate(a);
      c.fillStyle = 'rgba(16, 19, 31, 0.75)';
      c.beginPath(); c.arc(0, 0, 15, 0, TAU); c.fill();
      c.fillStyle = e.kind === 'boss' ? '#ffcf5a' : '#ff5a6a';
      c.beginPath(); c.moveTo(11, 0); c.lineTo(-5, -8); c.lineTo(-2, 0); c.lineTo(-5, 8); c.closePath(); c.fill();
      c.restore();
    }
  }

  // Melee looks, one per element: body/edge colours, ribbon width, how long it lingers and an
  // accent emitted along the edge while the swing is live (see swingAccent)
  const SWING_LOOK = {
    light:   { body: '#f2b41c', edge: '#fffbe5', w: 0.5, hold: 1.0, accent: 'glint', echo: 2 },
    crimson: { body: '#7a0c24', edge: '#ff2e4d', w: 0.46, hold: 1.0, accent: 'blood', echo: 1, dark: true },
    moon:    { body: '#6f7fc4', edge: '#eef2ff', w: 0.38, hold: 1.4, accent: 'mote', echo: 1 },
    shadow:  { body: '#2a1840', edge: '#b48cff', w: 0.62, hold: 1.1, accent: 'ink', echo: 0, dark: true },
    time:    { body: '#b88a2e', edge: '#fff1c4', w: 0.32, hold: 1.0, accent: 'tick', echo: 3 },
    steel:   { body: '#7f8ea3', edge: '#ffffff', w: 0.3, hold: 0.8, accent: 'spark', echo: 0 },
    smoke:   { body: '#6f6a7c', edge: '#d9d5e2', w: 0.4, hold: 0.6, accent: 'puff', echo: 0 },
    arcane:  { body: '#7a3fd0', edge: '#f4e7ff', w: 0.48, hold: 1.1, accent: 'glint', echo: 1 },
  };
  const swingLook = el => SWING_LOOK[el] || { body: (ELEMENT_BY_ID[el] || NEUTRAL).deep, edge: mixHex((ELEMENT_BY_ID[el] || NEUTRAL).color, '#ffffff', 0.5), w: 0.45, hold: 1.0, accent: null, echo: 0 };

  // particles thrown off the edge of a live swing or the head of a live punch
  function swingAccent(f, act, x, y, ux, uy) {
    const el = act.el, L = swingLook(el), E = ELEMENT_BY_ID[el] || NEUTRAL;
    switch (L.accent) {
      case 'glint': if (Math.random() < 0.7) fx.add({ kind: 'spark', x, y, vx: ux * rand(80, 220) + rand(-60, 60), vy: uy * rand(80, 220) + rand(-90, 20), color: L.edge, size: rand(3, 5), life: rand(0.18, 0.32), drag: 5 }); break;
      case 'blood':
        if (Math.random() < 0.5) fx.add({ kind: 'smoke', x, y, vx: ux * rand(20, 60), vy: uy * rand(20, 60) - rand(10, 30), color: pick(['#a3122f', '#c8143a']), size: rand(3, 5), life: rand(0.25, 0.4), grow: 8, add: false });
        if (Math.random() < 0.35) fx.add({ kind: 'drop', x, y, vx: ux * rand(120, 320) + rand(-50, 50), vy: uy * rand(60, 200) - rand(40, 160), g: 1400, color: pick(['#8e0f2a', '#b3163a', '#5e0a1c']), size: rand(2.5, 4), life: rand(0.35, 0.55), add: false }); break;
      case 'mote': if (Math.random() < 0.6) fx.add({ x, y, vx: rand(-30, 30), vy: rand(-50, -10), color: '#dfe6ff', size: rand(2.5, 4), life: rand(0.5, 0.9), drag: 1.5 }); break;
      case 'ink': fx.add({ kind: 'smoke', x: x + rand(-6, 6), y: y + rand(-6, 6), vx: ux * 40 + rand(-25, 25), vy: rand(-60, -20), color: pick(['#1b1029', '#2a1840']), size: rand(5, 9), life: rand(0.45, 0.7), grow: 14, add: false }); break;
      case 'puff':   // a brief smoke trail: soft puffs left in the fist's wake, drifting up and thinning out
        for (let i = 0; i < 3; i++) { const k = rand(0, 1); fx.add({ kind: 'smoke', x: x - ux * k * 22 + rand(-2, 2), y: y - uy * k * 22 + rand(-2, 2), vx: -ux * rand(20, 60) + rand(-8, 8), vy: -rand(10, 30), drag: 3, color: pick(['#c9c5d3', '#b3aebf', '#9d98aa']), size: rand(2.5, 4.5), life: rand(0.28, 0.42), grow: 34, add: false }); }
        break;
      case 'tick': if (Math.random() < 0.5) fx.add({ kind: 'spark', x, y, vx: -uy * rand(120, 200), vy: ux * rand(120, 200), color: '#ffe7a8', size: rand(2.5, 3.5), life: 0.16, drag: 8 }); break;
      case 'spark': if (Math.random() < 0.55) fx.add({ kind: 'spark', x, y, vx: ux * rand(250, 520) + rand(-120, 120), vy: uy * rand(250, 520) - rand(0, 200), g: 900, color: pick(['#ffffff', '#ffe9b0', '#cfd8e6']), size: rand(2.5, 4), life: rand(0.15, 0.3), drag: 2 }); break;
      default:
        if (Math.random() < 0.4) fx.add({ x, y, vx: ux * rand(40, 140), vy: uy * rand(40, 140) - 30, color: E.color, size: rand(3, 5), life: rand(0.2, 0.35), drag: 4 });
    }
  }

  // Prism Wall: a tall cut-crystal slab seen edge-on. Three faces (shaded left, bright front, cool
  // right) under a bevelled point, crisp edge highlights, a specular sheen that sweeps up the face,
  // a thin spectral sliver along one edge, and a soft glow where it meets the ground.
  function drawPrismWall(c, w) {
    const a = Math.min(1, w.t * 6) * Math.min(1, (w.dur - w.t) * 3);
    const grow = 1 - Math.pow(1 - Math.min(1, w.t * 6), 3);                     // rises with an eased snap
    const h = (w.bottom - w.top) * grow;
    if (h < 2) return;
    const x = w.x, B = w.bottom, T = B - h;
    const path = pts => { c.beginPath(); pts.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.closePath(); };
    // a crystal: translucent, slightly asymmetric, with a jagged off-centre point and two small shards at its foot
    const main = [[x - 17, B], [x - 15, T + h * 0.3], [x - 9, T + h * 0.1], [x + 2, T], [x + 11, T + h * 0.14], [x + 16, T + h * 0.36], [x + 15, B]];
    const shardL = [[x - 30, B], [x - 27, B - h * 0.3], [x - 21, B - h * 0.42], [x - 15, B - h * 0.2], [x - 14, B]];
    const shardR = [[x + 13, B], [x + 18, B - h * 0.24], [x + 25, B - h * 0.3], [x + 28, B]];
    c.save(); c.globalAlpha = a;
    // ground glow
    c.globalCompositeOperation = 'lighter';
    c.save(); c.translate(x, B); c.scale(1, 0.42); c.translate(-x, -B);
    const gg = c.createRadialGradient(x, B, 0, x, B, 64); gg.addColorStop(0, 'rgba(159,240,232,0.4)'); gg.addColorStop(1, 'rgba(159,240,232,0)');
    c.fillStyle = gg; c.beginPath(); c.arc(x, B, 64, 0, TAU); c.fill(); c.restore();
    c.globalCompositeOperation = 'source-over';
    const body = (pts, x0, x1) => {
      const g = c.createLinearGradient(x0, T, x1, B);
      g.addColorStop(0, 'rgba(214,255,250,0.5)'); g.addColorStop(0.45, 'rgba(140,232,222,0.3)'); g.addColorStop(1, 'rgba(70,170,180,0.42)');
      path(pts); c.fillStyle = g; c.fill();
    };
    body(shardL, x - 30, x - 14); body(shardR, x + 13, x + 28); body(main, x - 17, x + 16);
    // facets: the lit left plane and the shaded right plane, both still see-through
    c.fillStyle = 'rgba(235,255,252,0.22)'; path([[x - 17, B], [x - 15, T + h * 0.3], [x - 9, T + h * 0.1], [x + 2, T], [x - 3, B]]); c.fill();
    c.fillStyle = 'rgba(30,110,130,0.18)'; path([[x + 2, T], [x + 11, T + h * 0.14], [x + 16, T + h * 0.36], [x + 15, B], [x + 6, B]]); c.fill();
    c.save(); path(main); c.clip();
    // facet edges inside the crystal: every line runs from a corner of the outline to a point on the central
    // ridge, each at its own point (staggered, never sharing one), kept faint so they read as depth
    const ridge = f => [lerp(x + 2, x - 3, f), T + h * f];
    const leftAt = f => [lerp(x - 15, x - 17, (f - 0.3) / 0.7), T + h * f], rightAt = f => [lerp(x + 16, x + 15, (f - 0.36) / 0.64), T + h * f];
    const seg = (p0, p1) => { c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); };
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = 'rgba(240,255,253,0.32)'; c.lineWidth = 1;
    c.beginPath(); seg([x + 2, T], [x - 3, B]); c.stroke();                        // the central ridge
    c.strokeStyle = 'rgba(240,255,253,0.2)'; c.lineWidth = 0.9;
    c.beginPath();
    seg([x - 9, T + h * 0.1], ridge(0.22)); seg([x + 11, T + h * 0.14], ridge(0.33));
    seg([x - 15, T + h * 0.3], ridge(0.47)); seg([x + 16, T + h * 0.36], ridge(0.6));
    seg(leftAt(0.72), ridge(0.8)); seg(rightAt(0.68), ridge(0.9));
    c.stroke();
    // a sheen sweeping up through it, and a thin spectral sliver along the right edge (light split by the prism)
    c.globalCompositeOperation = 'lighter';
    const sy = B - ((time * 0.55 + w.x * 0.001) % 1.4) * (h + 80);
    const sg = c.createLinearGradient(x - 17, sy + 26, x + 16, sy - 26);
    sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.5, 'rgba(255,255,255,0.45)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = sg; c.fillRect(x - 18, sy - 40, 36, 80);
    const sp = c.createLinearGradient(0, T, 0, B);
    sp.addColorStop(0, 'rgba(255,120,200,0.4)'); sp.addColorStop(0.35, 'rgba(255,230,120,0.32)'); sp.addColorStop(0.65, 'rgba(120,255,190,0.32)'); sp.addColorStop(1, 'rgba(120,170,255,0.4)');
    c.fillStyle = sp; c.fillRect(x + 11, T, 4, h);
    c.restore();
    // crisp bright edges
    c.lineJoin = 'round'; c.strokeStyle = 'rgba(236,255,252,0.95)'; c.lineWidth = 1.8;
    path(main); c.stroke();
    c.lineWidth = 1.3; c.strokeStyle = 'rgba(236,255,252,0.75)'; path(shardL); c.stroke(); path(shardR); c.stroke();
    c.restore();
  }

  // the backdrop's living sand, drawn in world units through the same crop/scale as the backdrop
  let sandT = 0;
  function drawLiveSand(c, bg, pxScale, sx, sy, sw, sh) {
    if (realm.decor !== 'citadel') return;
    const dt = sandT ? Math.max(0, Math.min(0.05, time - sandT)) : 0; sandT = time;
    const kx = canvas.width / sw, ky = canvas.height / sh;
    c.save();
    c.setTransform(pxScale * kx, 0, 0, pxScale * ky, (-view.x0 * pxScale - sx) * kx, (-view.y0 * pxScale - sy) * ky);
    Backdrop.drawSand(c, dt);
    c.restore();
  }

  // melee slash: a tapered ribbon swept through the recent tip positions, bright at the leading
  // edge and dissolving toward the tail, with faint after-images for the faster blades
  function drawSwipe(c, f) {
    const act = f.action;
    // kit moves draw their own slash (Spells.swipe), so the engine ribbon is skipped for them:
    // drawing both left two overlapping trails on every swing
    if (!act || act.move.kind !== 'melee' || act.move.stretch || act.move.cast || !act.trail || act.trail.length < 2) return;
    const mv = act.move;
    const u = (act.t - mv.windup) / mv.active;
    const L = swingLook(act.el);
    if (u < 0 || u > 1 + L.hold) return;
    if (mv.pose === 'punch' || mv.pose === 'heavy') { drawThrust(c, f, act, u, L); return; }
    const tr = act.trail, n = tr.length;
    const fade = clamp((1 + L.hold - u) / L.hold, 0, 1);
    const finisher = mv.combo && act.comboStep === mv.combo.n - 1;
    const inner = (i, k) => {
      const w = L.w * (finisher ? 1.35 : 1) * Math.pow(k, 0.7);
      return [lerp(tr[i].x, tr[i].ix, w), lerp(tr[i].y, tr[i].iy, w)];
    };
    c.save();
    c.lineCap = 'round'; c.lineJoin = 'round';
    // smear frames: for the first beats of the cut, a solid crescent along the newest part of
    // the arc (hard-edged and outlined by the pixel pass), the classic animation smear
    if (u < 0.5 && n >= 3) {
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
      c.fillStyle = L.dark ? L.body : mixHex(L.edge, '#ffffff', 0.45);
      const i0 = Math.max(1, Math.floor(n * 0.4));
      for (let i = i0; i < n; i++) {
        const k = (i - i0 + 1) / (n - i0), k0 = (i - i0) / (n - i0);
        const w = L.w * (finisher ? 0.8 : 0.55);
        const ax = lerp(tr[i - 1].x, tr[i - 1].ix, w * k0), ay = lerp(tr[i - 1].y, tr[i - 1].iy, w * k0);
        const bx = lerp(tr[i].x, tr[i].ix, w * k), by = lerp(tr[i].y, tr[i].iy, w * k);
        c.beginPath(); c.moveTo(tr[i - 1].x, tr[i - 1].y); c.lineTo(tr[i].x, tr[i].y); c.lineTo(bx, by); c.lineTo(ax, ay); c.closePath(); c.fill();
      }
    }
    // after-images: the same arc a beat behind, thinner and fainter
    for (let e = L.echo; e >= 0; e--) {
      const off = e * 1;
      if (n - off < 2) continue;
      const ea = e ? 0.22 / e : 1;
      c.globalCompositeOperation = L.dark ? 'source-over' : 'lighter';
      // body: one quad per trail step, alpha rising toward the head of the swing
      for (let i = 1; i < n - off; i++) {
        const k = i / (n - 1), k0 = (i - 1) / (n - 1);
        const [ax, ay] = inner(i - 1, k0), [bx, by] = inner(i, k);
        c.globalAlpha = fade * ea * Math.pow(k, 1.6) * (L.dark ? 0.7 : 0.44);
        c.fillStyle = L.body;
        c.beginPath(); c.moveTo(tr[i - 1].x, tr[i - 1].y); c.lineTo(tr[i].x, tr[i].y); c.lineTo(bx, by); c.lineTo(ax, ay); c.closePath(); c.fill();
      }
      // the edge: a hairline that thickens toward the head, white-hot at the tip
      c.globalCompositeOperation = 'lighter';
      for (let i = 1; i < n - off; i++) {
        const k = i / (n - 1);
        c.globalAlpha = fade * ea * Math.pow(k, 1.2);
        c.strokeStyle = k > 0.8 ? '#ffffff' : L.edge;
        c.lineWidth = (0.6 + k * (finisher ? 4.2 : 3)) * f.s;
        c.beginPath(); c.moveTo(tr[i - 1].x, tr[i - 1].y); c.lineTo(tr[i].x, tr[i].y); c.stroke();
      }
    }
    // a soft bloom at the blade's head while it is cutting
    if (u <= 1) {
      const h = tr[n - 1];
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.4 * fade;
      Glow.draw(c, L.edge, h.x, h.y, (finisher ? 34 : 24) * f.s, 1);
    }
    c.restore();
  }

  // punches: a short spear of displaced air along the strike, a pressure cone at the fist and
  // speed lines peeling back, instead of a slash arc
  function drawThrust(c, f, act, u, L) {
    const h = f.hand(), sh = f.pts[P.FELB];
    let dx = h.x - sh.x, dy = h.y - sh.y; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    const heavy = act.move.pose === 'heavy';
    const fade = clamp((1 + L.hold * 0.6 - u) / (L.hold * 0.6 + 0.4), 0, 1);
    const len = (heavy ? 120 : 90) * f.s * clamp(u * 1.8, 0.2, 1), wid = (heavy ? 16 : 10) * f.s;
    const nx = -dy, ny = dx;
    const tipX = h.x + dx * 18 * f.s, tipY = h.y + dy * 18 * f.s;
    c.save();
    c.globalCompositeOperation = L.dark ? 'source-over' : 'lighter';
    // the spear: widest just behind the fist, tapering to nothing behind the shoulder
    const g = c.createLinearGradient(tipX - dx * len, tipY - dy * len, tipX, tipY);
    g.addColorStop(0, rgba(L.body, 0)); g.addColorStop(0.7, rgba(L.body, 0.45 * fade)); g.addColorStop(1, rgba(L.edge, 0.8 * fade));
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(tipX - dx * len, tipY - dy * len);
    c.quadraticCurveTo(tipX - dx * len * 0.3 + nx * wid, tipY - dy * len * 0.3 + ny * wid, tipX, tipY);
    c.quadraticCurveTo(tipX - dx * len * 0.3 - nx * wid, tipY - dy * len * 0.3 - ny * wid, tipX - dx * len, tipY - dy * len);
    c.fill();
    // pressure cone in front of the fist: two thin curved fronts that expand and thin out
    c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    for (let i = 0; i < (heavy ? 3 : 2); i++) {
      const r = (14 + i * 11 + u * 26) * f.s, a = Math.atan2(dy, dx);
      c.globalAlpha = fade * (0.7 - i * 0.2); c.strokeStyle = L.edge; c.lineWidth = (2.2 - i * 0.5) * f.s * fade;
      c.beginPath(); c.arc(tipX - dx * 10 * f.s, tipY - dy * 10 * f.s, r, a - 0.6 + i * 0.1, a + 0.6 - i * 0.1); c.stroke();
    }
    // speed lines peeling back from the strike
    c.globalAlpha = fade * 0.6; c.strokeStyle = L.edge; c.lineWidth = 1.2 * f.s;
    for (let i = -2; i <= 2; i++) {
      const o = i * 7 * f.s, l = (40 - Math.abs(i) * 8) * f.s;
      const x0 = tipX - dx * (20 * f.s) + nx * o, y0 = tipY - dy * (20 * f.s) + ny * o;
      c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0 - dx * l, y0 - dy * l); c.stroke();
    }
    c.globalAlpha = fade * 0.42; Glow.draw(c, L.edge, tipX, tipY, (heavy ? 26 : 17) * f.s, 1);
    c.restore();
  }

  // Visible weapon silhouettes for sword-style melee; their angle follows the live forearm.
  function drawMeleeWeapon(c, f) {
    const act = f.action;
    if (!act || act.move.kind !== 'melee' || act.move.pose !== 'swing') return;
    const mv = act.move;
    const style = mv.style || (mv.id === 'blade_arc' ? 'steel' : mv.id === 'radiant_blade' ? 'light' : act.el);
    const palettes = {
      steel:  { blade: '#d7e0ec', edge: '#f8fbff', core: '#8797ac', hilt: '#39485b', guard: '#9aa8bb', glow: null },
      light:  { blade: '#ffe88d', edge: '#fffbe5', core: '#fff6c0', hilt: '#94651c', guard: '#f6c64a', glow: '#ffe58a' },
      arcane: { blade: '#bd8aff', edge: '#f4e7ff', core: '#e9caff', hilt: '#513078', guard: '#a76aff', glow: '#a96cff' }
    };
    const pal = palettes[style];
    if (!pal) return;
    const u = (act.t - mv.windup) / Math.max(0.001, mv.active);
    if (u < -0.7 || u > 1.8) return;

    const hand = f.pts[P.FHAND], elbow = f.pts[P.FELB];
    const dx = hand.x - elbow.x, dy = hand.y - elbow.y;
    const angle = Math.hypot(dx, dy) > 1 ? Math.atan2(dy, dx) : f.aim;
    const s = f.s, length = (style === 'steel' ? 46 : 41) * s;
    c.save();
    c.translate(hand.x, hand.y);
    c.rotate(angle);
    c.lineCap = 'round';
    c.lineJoin = 'round';

    // Glow first (fast additive sprite, no shadowBlur), followed by the crisp blade so it stays readable on every realm.
    if (pal.glow) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      Glow.draw(c, pal.glow, length * 0.48, 0, length * 0.62, 0.52);
      c.fillStyle = pal.glow;
      c.globalAlpha = 0.42;
      c.beginPath();
      c.moveTo(-1 * s, -5.2 * s);
      c.lineTo(length * 0.78, -5.2 * s);
      c.lineTo(length + 3 * s, 0);
      c.lineTo(length * 0.78, 5.2 * s);
      c.lineTo(-1 * s, 5.2 * s);
      c.closePath();
      c.fill();
      c.restore();
    }

    // Hilt and crossguard.
    c.strokeStyle = pal.hilt;
    c.lineWidth = 4.5 * s;
    c.beginPath(); c.moveTo(-12 * s, 0); c.lineTo(1.5 * s, 0); c.stroke();
    c.strokeStyle = pal.guard;
    c.lineWidth = 3 * s;
    c.beginPath(); c.moveTo(-1.5 * s, -7 * s); c.lineTo(2.5 * s, 7 * s); c.stroke();

    // Tapered blade, with a bright edge and a centre ridge.
    c.fillStyle = pal.blade;
    c.beginPath();
    c.moveTo(0, -3.2 * s);
    c.lineTo(length * 0.78, -2.7 * s);
    c.lineTo(length, 0);
    c.lineTo(length * 0.78, 2.7 * s);
    c.lineTo(0, 3.2 * s);
    c.closePath();
    c.fill();
    c.strokeStyle = pal.edge;
    c.lineWidth = 1.1 * s;
    c.beginPath();
    c.moveTo(1 * s, -2.2 * s);
    c.lineTo(length * 0.78, -1.7 * s);
    c.lineTo(length * 0.96, 0);
    c.stroke();
    c.strokeStyle = pal.core;
    c.lineWidth = 1 * s;
    c.beginPath(); c.moveTo(4 * s, 0); c.lineTo(length * 0.78, 0); c.stroke();
    c.restore();
  }

  function drawStrikeMarkers(c) {
    for (const s of strikes) {
      const t = s.target;
      const x = s.x, y = t && t.alive ? t.root.y : (s.y || 0);
      const col = s.mv.style === 'sun' ? '#ffe48a' : s.mv.style === 'meteor' ? '#ff8ad8' : '#fff27a';
      const k = clamp(1 - s.t / 0.6, 0, 1);
      c.strokeStyle = col; c.lineWidth = 3;
      c.globalAlpha = 0.5 + k * 0.5;
      c.beginPath(); c.ellipse(x, y, 34 - k * 10, 9 - k * 3, 0, 0, TAU); c.stroke();
      c.globalAlpha = 0.25 * k;
      c.fillStyle = col; c.fillRect(x - 2, y - 600, 4, 600);
      c.globalAlpha = 1;
    }
  }

  function drawProjectile(c, p) {
    const st = p.mv.style;
    const ang = Math.atan2(p.vy, p.vx);
    const tr = p.trail;
    const el = ELEMENT_BY_ID[p.el] || NEUTRAL;
    if (p.mv.hook && p.owner.alive) {
      const h = p.owner.hand();
      c.strokeStyle = rgba('#b9a6ff', 0.85); c.lineWidth = 3; c.setLineDash([8, 6]);
      c.beginPath(); c.moveTo(h.x, h.y); c.lineTo(p.x, p.y); c.stroke(); c.setLineDash([]);
    }
    if (tr.length >= 4 && !['cyclone', 'halo', 'sonic', 'hook', 'fly', 'dragonfire', 'bubble', 'soundwave', 'coin', 'card', 'needle', 'glitch', 'grit'].includes(st)) {
      c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
      if (st === 'bolt') {
        c.strokeStyle = rgba(el.deep, 0.9); c.lineWidth = 5;
        c.beginPath(); c.moveTo(tr[0], tr[1]);
        for (let i = 2; i < tr.length; i += 2) { const j = rand(-6, 6); c.lineTo(tr[i] + j, tr[i + 1] + j); }
        c.stroke();
      } else {
        // spirit ribbon: tapers from the head back, with a bright core and a slow sway
        const n = tr.length / 2;
        for (let i = 2; i < tr.length; i += 2) {
          const u = (i / 2) / n, sw = Math.sin(time * 14 + i * 0.6 + p.rot) * 3 * u;
          c.strokeStyle = rgba(el.deep, 0.12 + 0.4 * u); c.lineWidth = Math.max(1, p.r * (0.25 + 1.1 * u));
          c.beginPath(); c.moveTo(tr[i - 2] + sw, tr[i - 1] - sw); c.lineTo(tr[i] + sw, tr[i + 1] - sw); c.stroke();
        }
        c.strokeStyle = rgba(mixHex(el.color || '#ffffff', '#ffffff', 0.6), 0.45); c.lineWidth = Math.max(1, p.r * 0.22);
        c.beginPath(); c.moveTo(tr[Math.floor(n / 2) * 2], tr[Math.floor(n / 2) * 2 + 1]);
        for (let i = Math.floor(n / 2) * 2 + 2; i < tr.length; i += 2) c.lineTo(tr[i], tr[i + 1]);
        c.stroke();
      }
      c.globalCompositeOperation = 'source-over';
    }
    if (p.owner && p.owner.isPlayer && p.r >= 8 && !['glitch', 'coin', 'card', 'needle', 'grit', 'soundwave'].includes(st)) {
      // the spell's binding: a small rune halo turning around the head of the shot
      const hr = p.r * 1.9 + 6, q = time * 5 + p.rot;
      c.globalCompositeOperation = 'lighter';
      c.strokeStyle = rgba(el.color || '#ffffff', 0.55); c.lineWidth = 1.6;
      for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(p.x, p.y, hr, q + i * TAU / 3, q + i * TAU / 3 + 1.1); c.stroke(); }
      c.globalCompositeOperation = 'source-over';
    }
    c.save(); c.translate(p.x, p.y);
    switch (st) {
      case 'glitch': {
        // the packet skips: it is drawn at a position that only updates every few frames
        if (p.gt == null || time - p.gt > 0.045) { p.gt = time; p.gx = p.x; p.gy = p.y; p.j1 = rand(-4, 4); p.j2 = rand(-4, 4); }
        c.translate(p.gx - p.x, p.gy - p.y);
        const r = p.r;
        c.globalCompositeOperation = 'lighter'; Glow.draw(c, '#ff4fe1', 0, 0, r * 2.8, 0.5);
        c.fillStyle = 'rgba(255,79,225,0.9)'; c.fillRect(-r - 4 + p.j1, -r, r * 2, r * 2);
        c.fillStyle = 'rgba(25,211,255,0.9)'; c.fillRect(-r + 4 + p.j2, -r, r * 2, r * 2);
        c.globalCompositeOperation = 'source-over';
        c.fillStyle = '#ffffff'; c.fillRect(-r * 0.75, -r * 0.75, r * 1.5, r * 1.5);
        c.fillStyle = '#16121f'; c.fillRect(-r * 0.35, -r * 0.35, r * 0.4, r * 0.4); c.fillRect(r * 0.1, r * 0.05, r * 0.3, r * 0.3);
        break;
      }
      case 'bubble': {
        const pulse = 0.85 + Math.sin(time * 12 + p.rot) * 0.12;
        c.globalCompositeOperation = 'lighter'; Glow.draw(c, '#7cc8ff', 0, 0, p.r * 2.5, 0.45); c.globalCompositeOperation = 'source-over';
        c.fillStyle = 'rgba(124,200,255,0.42)'; c.strokeStyle = '#d9f5ff'; c.lineWidth = 2;
        c.beginPath(); c.arc(0, 0, p.r * pulse, 0, TAU); c.fill(); c.stroke();
        c.fillStyle = 'rgba(255,255,255,0.9)'; c.beginPath(); c.arc(-p.r*0.3, -p.r*0.35, p.r*0.24, 0, TAU); c.fill();
        break;
      }
      case 'dragonfire': {
        const a = clamp(p.life / (p.mv.life || 1), 0, 1);
        c.globalCompositeOperation = 'lighter';
        Glow.draw(c, '#ff5a1f', 0, 0, p.r * (3.4 - a * 1.4), 0.75); Glow.draw(c, '#ffcf5a', 0, 0, p.r * 1.6, 0.9);
        c.globalCompositeOperation = 'source-over';
        break;
      }
      case 'crystal':
        c.rotate(ang);
        c.globalCompositeOperation = 'lighter'; Glow.draw(c, '#2fb0a8', 0, 0, 22, 0.7); c.globalCompositeOperation = 'source-over';
        c.fillStyle = '#9ff0e8'; c.beginPath(); c.moveTo(16, 0); c.lineTo(0, -7); c.lineTo(-10, 0); c.lineTo(0, 7); c.closePath(); c.fill();
        c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(16, 0); c.lineTo(0, -7); c.lineTo(2, 0); c.closePath(); c.fill();
        break;
      case 'hook':
        c.rotate(ang);
        c.globalCompositeOperation = 'lighter'; Glow.draw(c, '#5b45c9', 0, 0, 22, 0.8); c.globalCompositeOperation = 'source-over';
        c.strokeStyle = '#e4dcff'; c.lineWidth = 4; c.lineCap = 'round';
        c.beginPath(); c.arc(-2, 0, 9, -1.9, 1.9); c.stroke();
        c.fillStyle = '#b9a6ff'; c.beginPath(); c.arc(-4, 0, 5, 0, TAU); c.fill();
        break;
      case 'sonic': {
        c.rotate(ang);
        const a = clamp(p.life / (p.mv.life || 1), 0, 1);
        c.lineCap = 'round';
        for (let i = 0; i < 3; i++) {
          c.globalAlpha = a * (0.9 - i * 0.25); c.strokeStyle = i ? '#ffc6a8' : '#fff1e8'; c.lineWidth = 5 - i;
          c.beginPath(); c.arc(-i * 12 - p.r * 0.6, 0, p.r, -0.8, 0.8); c.stroke();
        }
        c.globalAlpha = 1;
        break;
      }
      case 'halo':
        c.globalCompositeOperation = 'lighter'; Glow.draw(c, '#ffd76a', 0, 0, p.r * 1.6, 0.7); c.globalCompositeOperation = 'source-over';
        c.rotate(time * 14);
        c.strokeStyle = '#fff6cf'; c.lineWidth = 6; c.beginPath(); c.ellipse(0, 0, p.r, p.r * 0.45, 0, 0, TAU); c.stroke();
        c.strokeStyle = '#f2b41c'; c.lineWidth = 2; c.beginPath(); c.ellipse(0, 0, p.r - 5, p.r * 0.45 - 3, 0, 0, TAU); c.stroke();
        break;
      case 'fly': {
        c.rotate(ang);
        const flap = Math.sin(time * 50 + p.rot) * 0.6;
        c.fillStyle = 'rgba(230,255,200,0.6)';
        c.beginPath(); c.ellipse(-1, -5, 6, 3, -0.6 + flap, 0, TAU); c.fill();
        c.beginPath(); c.ellipse(-1, 5, 6, 3, 0.6 - flap, 0, TAU); c.fill();
        c.fillStyle = '#4f8a23'; c.beginPath(); c.ellipse(0, 0, 7, 4.5, 0, 0, TAU); c.fill();
        c.fillStyle = '#a6e35b'; c.beginPath(); c.arc(5, 0, 3, 0, TAU); c.fill();
        break;
      }
      case 'fireball':
        c.globalCompositeOperation = 'lighter'; Glow.draw(c, '#ff5a1f', 0, 0, p.r * 3.4, 0.9); Glow.draw(c, '#ffd76a', 0, 0, p.r * 1.8, 1); c.globalCompositeOperation = 'source-over';
        c.fillStyle = '#fff3c4'; c.beginPath(); c.arc(0, 0, p.r * 0.6, 0, TAU); c.fill(); break;
      case 'cyclone':
        c.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 6; i++) {
          const y = 40 - i * 18, w = 14 + i * 7;
          c.strokeStyle = `rgba(220,255,245,${0.35 + i * 0.07})`; c.lineWidth = 3;
          c.beginPath(); c.ellipse(Math.sin(time * 9 + i) * 6, y, w, 5 + i, 0, time * 12 + i, time * 12 + i + 4.5); c.stroke();
        }
        c.globalCompositeOperation = 'source-over'; break;
      case 'shard': case 'lance': {
        const L = st === 'lance' ? 46 : 18, Wd = st === 'lance' ? 7 : 5;
        c.rotate(ang);
        c.globalCompositeOperation = 'lighter'; Glow.draw(c, '#4fb6e0', 0, 0, L, 0.6); c.globalCompositeOperation = 'source-over';
        c.fillStyle = '#e6fbff';
        c.beginPath(); c.moveTo(L * 0.6, 0); c.lineTo(-L * 0.4, -Wd); c.lineTo(-L * 0.6, 0); c.lineTo(-L * 0.4, Wd); c.closePath(); c.fill();
        c.fillStyle = '#9fe6ff'; c.beginPath(); c.moveTo(L * 0.6, 0); c.lineTo(-L * 0.4, -Wd); c.lineTo(-L * 0.2, 0); c.closePath(); c.fill();
        break;
      }
      case 'bolt':
        c.globalCompositeOperation = 'lighter'; Glow.draw(c, '#fff27a', 0, 0, 30, 1); Glow.draw(c, '#a77bff', 0, 0, 56, 0.5); c.globalCompositeOperation = 'source-over';
        c.fillStyle = '#ffffff'; c.beginPath(); c.arc(0, 0, 5, 0, TAU); c.fill(); break;
      case 'boulder': case 'rock': {
        c.rotate(p.rot);
        const R = p.r;
        c.fillStyle = st === 'boulder' ? '#9b7653' : '#8c8c96';
        c.beginPath();
        for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, rr = R * (0.82 + ((i * 37) % 7) / 30); i ? c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : c.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
        c.closePath(); c.fill();
        c.fillStyle = 'rgba(0,0,0,0.22)'; c.beginPath(); c.arc(R * 0.25, R * 0.2, R * 0.45, 0, TAU); c.fill();
        break;
      }
      case 'saw': {
        c.rotate(time * 22);
        c.fillStyle = '#cfd6e0';
        c.beginPath();
        for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, rr = i % 2 ? p.r : p.r * 0.78; i ? c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : c.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
        c.closePath(); c.fill();
        c.fillStyle = '#6d7a8c'; c.beginPath(); c.arc(0, 0, p.r * 0.32, 0, TAU); c.fill();
        break;
      }
      case 'spit':
        c.rotate(ang);
        c.fillStyle = '#a6e35b';
        c.beginPath(); c.ellipse(0, 0, p.r * 1.25, p.r * 0.85, 0, 0, TAU); c.fill();
        c.fillStyle = '#d9ff9c'; c.beginPath(); c.arc(p.r * 0.35, -p.r * 0.3, p.r * 0.3, 0, TAU); c.fill();
        break;
      case 'star':
        c.globalCompositeOperation = 'lighter'; Glow.draw(c, '#ff8ad8', 0, 0, 26, 0.9); c.globalCompositeOperation = 'source-over';
        c.rotate(time * 8);
        c.fillStyle = '#ffe6f7';
        c.beginPath();
        for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, rr = i % 2 ? 6.5 : 16; i ? c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : c.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
        c.closePath(); c.fill();
        break;
      case 'seed':
        c.fillStyle = '#6b4a2b'; c.beginPath(); c.arc(0, 0, p.r * 0.8, 0, TAU); c.fill();
        c.fillStyle = '#9ae66e'; c.beginPath(); c.ellipse(4, -8, 7, 3.5, -0.6, 0, TAU); c.fill(); break;
      case 'card': {
        c.rotate(p.rot + p.age * 18);
        c.fillStyle = '#ffffff'; c.strokeStyle = '#3a2d8f'; c.lineWidth = 1.5;
        c.beginPath(); c.roundRect(-7, -10, 14, 20, 3); c.fill(); c.stroke();
        c.fillStyle = p.suit === 1 || p.suit === 2 ? '#e0243a' : '#1d1a2e';
        c.font = '900 11px Rubik, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(['♠', '♥', '♦', '♣'][Math.max(0, p.suit)], 0, 1);
        break;
      }
      case 'needle':
        c.rotate(ang);
        c.strokeStyle = '#e8e8f0'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(-14, 0); c.lineTo(10, 0); c.stroke();
        c.strokeStyle = '#d1495b'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-14, 0); c.quadraticCurveTo(-24, -6, -32, 2); c.stroke();
        break;
      case 'nail':
        c.rotate(ang);
        c.fillStyle = '#c9d6e3'; c.fillRect(-8, -1.5, 14, 3); c.fillRect(-9, -3.5, 2.5, 7);
        c.globalCompositeOperation = 'lighter'; Glow.draw(c, '#9fd4ff', -10, 0, 10, 0.5); c.globalCompositeOperation = 'source-over';
        break;
      case 'slime': {
        c.globalCompositeOperation = 'lighter'; Glow.draw(c, '#1f9e5a', 0, 0, p.r * 2.2, 0.5); c.globalCompositeOperation = 'source-over';
        const sq = 1 + Math.sin(time * 18 + p.rot) * 0.12;
        c.fillStyle = '#8dfc9a'; c.beginPath(); c.ellipse(0, 0, p.r * sq, p.r / sq, ang, 0, TAU); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.arc(-p.r * 0.3, -p.r * 0.35, p.r * 0.25, 0, TAU); c.fill();
        break;
      }
      case 'coin': {
        const w = Math.abs(Math.cos(time * 10 + p.rot));
        c.fillStyle = '#b07a10'; c.beginPath(); c.ellipse(0, 1.5, p.r * Math.max(0.15, w), p.r, 0, 0, TAU); c.fill();
        c.fillStyle = '#ffd34d'; c.beginPath(); c.ellipse(0, 0, p.r * Math.max(0.15, w), p.r, 0, 0, TAU); c.fill();
        c.fillStyle = '#fff3b0'; c.beginPath(); c.ellipse(-p.r * 0.25 * w, -p.r * 0.3, p.r * 0.2 * w + 0.5, p.r * 0.25, 0, 0, TAU); c.fill();
        break;
      }
      case 'soundwave': {
        c.rotate(ang);
        c.globalCompositeOperation = 'lighter'; Glow.draw(c, '#ff3d9a', 0, 0, p.r * 2.4, 0.5); c.globalCompositeOperation = 'source-over';
        for (let i = 0; i < 3; i++) {
          const rr = p.r * (0.55 + i * 0.4) * (1 + p.age * 0.8);
          c.strokeStyle = rgba(i % 2 ? '#ff3d9a' : '#b9a8ff', 0.95 - i * 0.22); c.lineWidth = 4 - i;
          c.beginPath(); c.arc(-i * 6, 0, rr, -0.9, 0.9); c.stroke();
        }
        c.rotate(-ang);
        c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(-6, 6, 5, 3.6, -0.4, 0, TAU); c.fill();
        c.fillRect(-2, -12, 2.4, 18); c.fillRect(-2, -12, 8, 2.6);
        break;
      }
      case 'voidorb':
        c.globalCompositeOperation = 'lighter'; Glow.draw(c, '#7a4ae0', 0, 0, p.r * 3.6, 0.9); c.globalCompositeOperation = 'source-over';
        c.fillStyle = '#0b0614'; c.beginPath(); c.arc(0, 0, p.r * 0.75, 0, TAU); c.fill();
        c.strokeStyle = '#c08bff'; c.lineWidth = 2.5; c.beginPath(); c.arc(0, 0, p.r, time * 6, time * 6 + 4); c.stroke(); break;
      case 'grit': {
        // a loose clump of sand grains, tumbling, with a few stragglers sprinkled along its path
        const GR = ['#f2d28b', '#a8701f', '#e0b562', '#7a4e16', '#fff0c4'];
        const seed = p.rot * 1000;
        c.rotate(time * 9 + p.rot);
        for (let i = 0; i < 9; i++) {
          const a = i * 2.4 + seed, rr = (i % 3 + 1) * p.r * 0.32;
          const gs = 2.8 + ((i * 7 + seed) % 2.4);
          c.fillStyle = GR[i % GR.length];
          c.fillRect(Math.cos(a) * rr - gs / 2, Math.sin(a) * rr - gs / 2, gs, gs);
        }
        c.restore(); c.save();
        // stragglers along the trail, smaller and fading
        for (let i = 2; i < tr.length - 2; i += 4) {
          const k = i / tr.length, gs = 2 + k * 1.6;
          c.globalAlpha = 0.25 + k * 0.6;
          c.fillStyle = GR[(i >> 2) % GR.length];
          c.fillRect(tr[i] - gs / 2 + Math.sin(i * 3.1 + seed) * 4, tr[i + 1] - gs / 2 + Math.cos(i * 2.3 + seed) * 4, gs, gs);
        }
        c.globalAlpha = 1;
        break;
      }
      default:
        c.globalCompositeOperation = 'lighter'; Glow.draw(c, el.deep, 0, 0, p.r * 3, 0.9); c.globalCompositeOperation = 'source-over';
        c.fillStyle = el.color; c.beginPath(); c.arc(0, 0, p.r, 0, TAU); c.fill();
    }
    c.restore();
  }

  // Tide: a breaking wave simulated as a row of water columns. Each column is a damped spring
  // pulled toward the wave's shape and coupled to its neighbours, so the surface ripples, sloshes
  // and settles like water. Over its life the wave rises, rolls, peaks, pitches its lip forward and
  // collapses into a spreading wash.
  const WAVE_COLS = 34;
  function waveShape(w, i, phase) {
    // column i spans from far behind the crest (0) to just ahead of it (WAVE_COLS-1)
    const u = i / (WAVE_COLS - 1);
    const grow = clamp(phase / 0.18, 0, 1), fall = clamp((phase - 0.6) / 0.4, 0, 1);
    const crestU = 0.72 + fall * 0.1;                               // the crest pitches forward as it breaks
    let hgt;
    if (u <= crestU) hgt = Math.pow(u / crestU, 2.4);               // long gentle back slope
    else hgt = Math.max(0, 1 - Math.pow((u - crestU) / (1 - crestU), 0.6) * (1.05 - fall * 0.4));   // steep face, flattening as it falls
    const amp = w.h * grow * (1 - fall * 0.75);                     // collapses into a low wash
    return amp * hgt;
  }
  function waveSim(w, dt) {
    if (!w.cols) {
      w.cols = Array.from({ length: WAVE_COLS }, () => ({ h: 0, v: 0 }));
      w.len = 260 * (w.h / 95);
    }
    const phase = 1 - w.life / w.max;
    w.len += dt * 60 * clamp((phase - 0.55) * 4, 0, 1);              // the wash spreads as it collapses
    const C = w.cols, K = 140, NB = 900, D = 7;
    for (let it = 0; it < 2; it++) {
      const sdt = dt / 2;
      for (let i = 0; i < C.length; i++) {
        const c = C[i], l = C[i - 1] || c, r = C[i + 1] || c;
        const a = (waveShape(w, i, phase) - c.h) * K + (l.h + r.h - 2 * c.h) * NB - c.v * D;
        c.v += a * sdt;
      }
      for (const c of C) c.h += c.v * sdt;
    }
    // the lip: a weighted tip on a spring, thrown forward off the crest, then hooking over and
    // plunging under gravity as the wave breaks (positions relative to the crest top)
    let crest = 0; for (let i = 1; i < C.length; i++) if (C[i].h > C[crest].h) crest = i;
    const Hc = Math.max(1, C[crest].h);
    const lip = w.lip || (w.lip = { x: 0, y: 0, vx: 0, vy: 0 });
    const reach = Hc * (0.22 + clamp(phase * 1.2, 0, 0.26)), drop = Hc * (0.15 + clamp((phase - 0.35) * 1.6, 0, 0.6));   // a short, hooked lip
    const ax = (reach - lip.x) * 60 - lip.vx * 9, ay = (drop - lip.y) * 60 - lip.vy * 9 + (phase > 0.45 ? 260 : 0);
    lip.vx += ax * dt; lip.vy += ay * dt; lip.x += lip.vx * dt; lip.y += lip.vy * dt;
    lip.y = Math.min(lip.y, Hc * 0.98);   // the lip lands on the water, never through the ground
    w.crest = crest;
  }
  function drawWaterWave(c, w, h, k) {
    if (!w.cols || !w.lip) return;
    const d = w.dir, X = w.x, Y = w.y, C = w.cols, n = C.length, L = w.len;
    const px = i => X - d * L * (1 - i / (n - 1)) + d * 40;
    const cr = w.crest || 0, H = Math.max(1, C[cr].h);
    if (H < 4) return;
    // The classic breaking wave: a long back slope climbs to the crest, the lip throws forward and curls down
    // into a big open C, its point hooking back into the hollow; the trough water runs on out in front.
    // The simulated columns set the height and position, the spring-driven lip sets how far it has curled.
    const ph = clamp((w.lip.x / H - 0.22) / 0.26, 0, 1);
    const rh = H * (0.13 + 0.19 * ph);                          // the hollow, opening as it curls
    const Oy = Y - H * 0.1 - rh;                                // its floor stays at the trough
    const ro = Oy - (Y - H);                                    // crest top sits at Y - H: the lip thins as it throws
    const thick = ro - rh;
    const Ox = px(cr);
    const P = (A, r) => [Ox + d * Math.cos(A) * r, Oy + Math.sin(A) * r];
    const As = -Math.PI / 2 - 0.75;                             // where the back slope meets the curl
    const E = -0.75 + ph * 0.5;                                 // the lip's end angle (0 = straight ahead)
    // the outline across the top: back slope (a smooth curve from the tail, tangent to the curl) + outer curl
    const tail = [px(0), Y], s0 = P(As, ro);
    const tg = [-d * Math.sin(As), Math.cos(As)];               // direction of travel along the curl at its start
    const reach = Math.max(30, Math.abs(s0[0] - tail[0]));
    const c1 = [tail[0] + d * reach * 0.45, Y - H * 0.04], c2 = [s0[0] - tg[0] * reach * 0.35, s0[1] - tg[1] * reach * 0.35];
    const top = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24, u = 1 - t;
      top.push([u * u * u * tail[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * s0[0],
                u * u * u * tail[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * s0[1]]);
    }
    const nSlope = top.length;
    const NA = 34, inner = [];
    for (let i = 1; i <= NA; i++) {
      const u = i / NA, A = As + (E - As) * u;
      const bl = clamp((A + Math.PI / 2 + 0.4) / 0.8, 0, 1), sm = bl * bl * (3 - 2 * bl);
      const roA = ro - (ro - rh) * Math.pow(u, 2.2) * (0.4 + 0.6 * sm);   // the lip thins toward its point (smoothly, no step)
      top.push(P(A, Math.max(rh * 0.9, roA)));
    }
    const tip = top[top.length - 1];
    // the hollow's edge, from the tip back round the C to the trough (the point hooks slightly inward)
    const Cend = Math.PI / 2 - 0.55;                            // where the C opens into the trough in front
    for (let i = 0; i <= 40; i++) {
      const u = i / 40, A = E + (Cend - Math.PI * 2 - E) * u;   // runs backwards (up, back, down, forward)
      const r = rh * (u < 0.12 ? 0.82 + 1.5 * u : 1);
      inner.push(P(A, r));
    }
    const lipOff = inner[inner.length - 1];
    const front = [Ox + d * (rh * 1.6 + thick * 0.4), Y - H * 0.06], toe = [Ox + d * (rh * 2.6 + thick), Y];
    const outline = () => {
      c.beginPath(); c.moveTo(tail[0], tail[1]);
      for (const q of top) c.lineTo(q[0], q[1]);
      for (const q of inner) c.lineTo(q[0], q[1]);
      c.quadraticCurveTo(lerp(lipOff[0], front[0], 0.6), lipOff[1] + (Y - lipOff[1]) * 0.15, front[0], front[1]);
      c.quadraticCurveTo(lerp(front[0], toe[0], 0.5), front[1], toe[0], toe[1]);
      c.closePath();
    };
    // a filled ribbon along a polyline, offset into the water by depth with a width per point
    const normal = (pts, j) => {
      const a0 = pts[Math.max(0, j - 2)], a1 = pts[Math.min(pts.length - 1, j + 2)];
      const tx = a1[0] - a0[0], ty = a1[1] - a0[1], l = Math.hypot(tx, ty) || 1;
      return [d * -ty / l, d * tx / l];                          // points into the water
    };
    const ribbon = (pts, i0, i1, depth, wf, fill) => {
      const A = [], B = [];
      for (let j = i0; j <= i1; j++) {
        const nn = normal(pts, j), u = (j - i0) / Math.max(1, i1 - i0), wd = wf(u), dd = depth(u);
        A.push([pts[j][0] + nn[0] * dd, pts[j][1] + nn[1] * dd]);
        B.push([pts[j][0] + nn[0] * (dd + wd), pts[j][1] + nn[1] * (dd + wd)]);
      }
      c.fillStyle = fill; c.beginPath(); c.moveTo(A[0][0], A[0][1]);
      for (const q of A) c.lineTo(q[0], q[1]);
      for (let j = B.length - 1; j >= 0; j--) c.lineTo(B[j][0], B[j][1]);
      c.closePath(); c.fill();
    };
    c.save();
    // 1. the water body, one shape
    const g = c.createLinearGradient(0, Y - H, 0, Y);
    g.addColorStop(0, rgba('#5ed0e6', 0.95 * k)); g.addColorStop(0.55, rgba('#2f9fd0', 0.95 * k)); g.addColorStop(1, rgba('#1a6db0', 0.95 * k));
    c.fillStyle = g; outline(); c.fill();
    c.save(); outline(); c.clip();
    // 2. streaks that follow the water's motion: up the back slope and round into the curl
    const T = top.length - 1, sw = (m, p) => u => H * m * Math.pow(Math.sin(Math.PI * u), p);
    ribbon(top, Math.floor(nSlope * 0.35), T - 8, u => H * (0.07 + 0.02 * u), sw(0.045, 0.7), rgba('#1c64b4', 0.55 * k));
    ribbon(top, Math.floor(nSlope * 0.5), T - 13, u => H * (0.15 + 0.03 * u), sw(0.035, 0.7), rgba('#8fe6f5', 0.5 * k));
    ribbon(top, Math.floor(nSlope * 0.25), T - 18, u => H * (0.23 + 0.02 * u), sw(0.04, 0.7), rgba('#1c64b4', 0.45 * k));
    // the hollow's rim reads darker where the water curves away from the light
    ribbon(inner, 6, inner.length - 4, () => 0, sw(0.06, 0.6), rgba('#165a9e', 0.45 * k));
    c.restore();
    // 3. light through the thin lip
    c.globalCompositeOperation = 'lighter';
    const lp = P(-0.3, ro * 0.9), lg = c.createRadialGradient(lp[0], lp[1], 1, lp[0], lp[1], ro);
    lg.addColorStop(0, rgba('#b4f2ff', 0.2 * k)); lg.addColorStop(1, rgba('#b4f2ff', 0));
    c.fillStyle = lg; c.fillRect(lp[0] - ro, lp[1] - ro, ro * 2, ro * 2);
    c.globalCompositeOperation = 'source-over';
    // 4. the foam cap: piled on the crest and over the lip, with a soft billowing underside
    const f0 = nSlope - 9, f1 = Math.min(T - 2, nSlope + Math.floor(NA * (0.55 + 0.35 * ph)));
    const foamW = u => H * (0.13 + 0.09 * ph) * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.05)), 0.9) * (1 + 0.3 * Math.sin(u * 17 + time * 3) * Math.sin(Math.PI * u));
    ribbon(top, f0, f1, () => -H * 0.012, u => foamW(u) * 1.08, rgba('#cdeefa', 0.95 * k));
    ribbon(top, f0, f1, () => -H * 0.012, u => foamW(u) * 0.8, rgba('#ffffff', 0.95 * k));
    // 5. where the lip lands: a soft mist, only once it has plunged
    if (ph > 0.75) { c.globalAlpha = (ph - 0.75) * 4 * k * 0.3; Glow.draw(c, '#eaf8ff', tip[0], Y - 6, H * 0.4, 1); }
    c.restore();
  }



  function drawWave(c, w) {
    const k = clamp(w.life / w.max * 1.6, 0, 1);
    const h = w.h * (0.4 + k * 0.6);
    if (w.el === 'water') { drawWaterWave(c, w, h, k); return; }
    if (w.el !== 'earth') {
      const WE = ELEMENT_BY_ID[w.el] || NEUTRAL;
      const g = c.createLinearGradient(0, w.y - h, 0, w.y);
      if (w.el === 'water') { g.addColorStop(0, 'rgba(214,239,255,0.95)'); g.addColorStop(1, 'rgba(47,127,224,0.8)'); }
      else { g.addColorStop(0, rgba(WE.color, 0.95)); g.addColorStop(1, rgba(WE.deep, 0.82)); }
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(w.x - w.dir * 90, w.y);
      c.quadraticCurveTo(w.x - w.dir * 40, w.y - h * 0.5, w.x, w.y - h);
      c.quadraticCurveTo(w.x + w.dir * 30, w.y - h * 0.95, w.x + w.dir * 22, w.y - h * 0.62);
      c.quadraticCurveTo(w.x + w.dir * 30, w.y - h * 0.3, w.x + w.dir * 36, w.y);
      c.closePath(); c.fill();
    } else {
      c.fillStyle = '#8a6a4c';
      for (let i = 0; i < 4; i++) {
        const x = w.x - w.dir * i * 26, hh = h * (1 - i * 0.22);
        c.beginPath(); c.moveTo(x - 14, w.y + 4); c.lineTo(x + w.dir * 4, w.y - hh); c.lineTo(x + 14, w.y + 4); c.closePath(); c.fill();
      }
      c.fillStyle = '#c4a07a';
      c.beginPath(); c.moveTo(w.x - 9, w.y); c.lineTo(w.x + w.dir * 4, w.y - h); c.lineTo(w.x - 2, w.y); c.closePath(); c.fill();
    }
  }

  function drawBeam(c, b) {
    const ang = Math.atan2(b.y1 - b.y0, b.x1 - b.x0);
    const len = dist(b.x0, b.y0, b.x1, b.y1);
    c.save(); c.translate(b.x0, b.y0); c.rotate(ang);
    c.globalCompositeOperation = 'lighter';
    const w = 26 + Math.sin(time * 40) * 4;
    const BE = b.el && b.el !== 'light' && ELEMENT_BY_ID[b.el];
    const outer = BE ? BE.deep : '#ffc93c', inner = BE ? BE.color : '#fff3b0';
    const g = c.createLinearGradient(0, -w, 0, w);
    g.addColorStop(0, rgba(outer, 0)); g.addColorStop(0.5, rgba(inner, 0.95)); g.addColorStop(1, rgba(outer, 0));
    c.fillStyle = g; c.fillRect(0, -w, len, w * 2);
    c.fillStyle = 'rgba(255,255,255,0.9)'; c.fillRect(0, -4, len, 8);
    Glow.draw(c, outer, 0, 0, 60, 0.9);
    c.globalCompositeOperation = 'source-over';
    c.restore();
  }

  // Quicksand: a sunken, swirling sand pit that bulges up just before its geyser
  function drawQuicksand(c, z, back, grow, k) {
    const r = z.r * grow, ry = Math.max(6, r * 0.14), x = z.x, y = z.y + 2;
    const bulge = clamp((k - 0.78) / 0.22, 0, 1);
    if (back) {
      // the pit floor: darker toward the sucking centre
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, '#5a3a14'); g.addColorStop(0.35, '#8a6224'); g.addColorStop(0.75, '#c2902f'); g.addColorStop(1, 'rgba(226,190,120,0)');
      c.fillStyle = g; c.beginPath(); c.ellipse(x, y, r, ry, 0, 0, TAU); c.fill();
      // three spiral arms of lighter sand winding inward
      c.lineCap = 'round';
      for (let arm = 0; arm < 3; arm++) {
        c.beginPath();
        for (let q = 0; q <= 24; q++) {
          const u = q / 24, th = time * 2.2 + arm * TAU / 3 + u * 4.2, rr = r * 0.95 * (1 - u);
          const px = x + Math.cos(th) * rr, py = y + Math.sin(th) * rr * (ry / r);
          q ? c.lineTo(px, py) : c.moveTo(px, py);
        }
        c.strokeStyle = 'rgba(242,210,139,0.55)'; c.lineWidth = 2.4; c.stroke();
      }
      // as the geyser builds, the middle heaves up
      if (bulge > 0) {
        const bh = 22 * bulge + Math.sin(time * 40) * 2 * bulge;
        const bg = c.createLinearGradient(0, y - bh, 0, y);
        bg.addColorStop(0, '#f2d28b'); bg.addColorStop(1, '#a57427');
        c.fillStyle = bg; c.beginPath(); c.ellipse(x, y, r * 0.32, bh, 0, Math.PI, TAU); c.fill();
      }
      return;
    }
    // near lip of the pit, drawn over the foes' feet so they look sunk in
    const lg = c.createLinearGradient(0, y, 0, y + ry + 6);
    lg.addColorStop(0, '#e8c27a'); lg.addColorStop(1, '#b07f2a');
    c.fillStyle = lg;
    c.beginPath(); c.ellipse(x, y, r, ry, 0, 0, Math.PI); c.ellipse(x, y + 1, r * 0.92, ry * 0.55, 0, Math.PI, 0, true); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,240,200,0.45)';
    c.beginPath(); c.ellipse(x, y + ry * 0.55, r * 0.7, 1.6, 0, 0, TAU); c.fill();
  }

  function drawGeysers(c) {
    for (const gz of geysers) {
      const k = gz.t / 0.75, up = Math.min(1, gz.t / 0.12), h = 260 * up * (1 - Math.max(0, k - 0.5) * 0.6), a = 1 - Math.max(0, (k - 0.45) / 0.55);
      if (a <= 0) continue;
      c.globalAlpha = a;
      const w0 = gz.w, w1 = gz.w * 0.35;
      const g = c.createLinearGradient(0, gz.y - h, 0, gz.y);
      g.addColorStop(0, 'rgba(242,210,139,0.2)'); g.addColorStop(0.25, '#f2d28b'); g.addColorStop(1, '#a57427');
      c.fillStyle = g;
      c.beginPath(); c.moveTo(gz.x - w0, gz.y);
      c.quadraticCurveTo(gz.x - w1 - Math.sin(gz.t * 30) * 4, gz.y - h * 0.6, gz.x - w1 * 0.6, gz.y - h);
      c.quadraticCurveTo(gz.x, gz.y - h - 30 * up, gz.x + w1 * 0.6, gz.y - h);
      c.quadraticCurveTo(gz.x + w1 + Math.sin(gz.t * 30) * 4, gz.y - h * 0.6, gz.x + w0, gz.y);
      c.closePath(); c.fill();
      c.globalAlpha = 1;
    }
  }

  function drawZone(c, z, back) {
    const k = z.t / z.dur;
    const grow = Math.min(1, z.t * 5) * (k > 0.85 ? (1 - k) / 0.15 : 1);
    if (z.style === 'antigrav') {
      if (!back) return;
      const g = c.createRadialGradient(z.x, z.y, 0, z.x, z.y, z.r * grow);
      g.addColorStop(0, 'rgba(185,166,255,0.05)'); g.addColorStop(0.8, 'rgba(185,166,255,0.16)'); g.addColorStop(1, 'rgba(185,166,255,0.35)');
      c.fillStyle = g; c.beginPath(); c.arc(z.x, z.y, z.r * grow, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(228,220,255,0.8)'; c.lineWidth = 2;
      for (let i = 0; i < 3; i++) { const u = ((time * 0.6 + i / 3) % 1); c.globalAlpha = 1 - u; c.beginPath(); c.arc(z.x, z.y, z.r * grow * u, 0, TAU); c.stroke(); }
      c.globalAlpha = 1;
      return;
    }
    if (z.style === 'quicksand') { drawQuicksand(c, z, back, grow, k); return; }
    if (z.style === 'aura') {
      if (!back) return;
      const ZE = ELEMENT_BY_ID[z.el] || NEUTRAL, r = z.r * grow;
      const g = c.createRadialGradient(z.x, z.y, 0, z.x, z.y, r);
      g.addColorStop(0, rgba(ZE.color, 0.28)); g.addColorStop(0.75, rgba(ZE.deep, 0.18)); g.addColorStop(1, rgba(ZE.deep, 0));
      c.fillStyle = g; c.beginPath(); c.arc(z.x, z.y, r, 0, TAU); c.fill();
      c.strokeStyle = rgba(ZE.color, 0.7); c.lineWidth = 2;
      for (let i = 0; i < 2; i++) { const u = (time * (z.pull ? -0.7 : 0.7) + i / 2) % 1, uu = u < 0 ? u + 1 : u; c.globalAlpha = 1 - uu; c.beginPath(); c.arc(z.x, z.y, r * uu, 0, TAU); c.stroke(); }
      c.globalAlpha = 1;
      return;
    }
    if (z.style === 'rift') {
      if (!back) return;
      c.globalCompositeOperation = 'lighter';
      Glow.draw(c, '#7a4ae0', z.x, z.y, z.r * 1.1 * grow, 0.5);
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = '#05020a';
      c.beginPath(); c.arc(z.x, z.y, 34 * grow, 0, TAU); c.fill();
      c.strokeStyle = '#c08bff'; c.lineWidth = 3;
      for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(z.x, z.y, (40 + i * 18) * grow, time * (4 - i) + i, time * (4 - i) + i + 2.2); c.stroke(); }
    } else if (z.style === 'toxic') {
      if (back) return;
      c.fillStyle = '#8fd14a';
      for (let i = 0; i < 7; i++) {
        const a = i / 7 * TAU + time * 0.4, rr = z.r * 0.55;
        c.globalAlpha = 0.22 * grow;
        c.beginPath(); c.arc(z.x + Math.cos(a) * rr * 0.6, z.y + Math.sin(a) * rr * 0.35, z.r * 0.48, 0, TAU); c.fill();
      }
      c.globalAlpha = 0.3 * grow;
      c.beginPath(); c.arc(z.x, z.y, z.r * 0.55, 0, TAU); c.fill();
      c.globalAlpha = 1;
    } else if (z.style === 'thorns') {
      if (back) return;
      // curved thorn stalks that burst up from the centre outward, with side thorns, leaves and buds
      if (!z.spikes) {
        const rng = mulberry32(Math.floor(z.x * 7 + z.y * 3));
        const n = Math.floor(z.r / 17);
        z.spikes = [];
        for (let i = -n; i <= n; i++) {
          const e = Math.abs(i) / (n + 1);
          z.spikes.push({ dx: i * 17 + (rng() - 0.5) * 8, h: (30 + rng() * 22) * (1 - e * 0.45), lean: i / (n + 1) * 0.55 + (rng() - 0.5) * 0.25, d: e * 0.22, w: 5.5 + rng() * 2.5, leaf: rng() < 0.35, bud: rng() < 0.22 });
        }
      }
      const fade = k > 0.85 ? (1 - k) / 0.15 : 1;
      c.globalAlpha = 0.45 * fade; c.fillStyle = '#1f3d1a';
      c.beginPath(); c.ellipse(z.x, z.y + 2, z.r * 0.95, 6, 0, 0, TAU); c.fill();
      c.globalAlpha = fade;
      for (const sp of z.spikes) {
        const u = clamp((z.t - sp.d) * 7, 0, 1), g = 1 - Math.pow(1 - u, 3);
        if (g <= 0) continue;
        const h = sp.h * g, x = z.x + sp.dx, y = z.y + 2;
        const lean = sp.lean + Math.sin(time * 2 + sp.dx) * 0.04;
        const tx = x + Math.sin(lean) * h, ty = y - Math.cos(lean) * h;
        const mx = (x + tx) / 2 + Math.cos(lean) * sp.w * 0.6, my = (y + ty) / 2;
        // stalk: dark body with a lit left edge
        c.fillStyle = '#2f6b2a';
        c.beginPath(); c.moveTo(x - sp.w, y); c.quadraticCurveTo(mx - sp.w * 0.5, my, tx, ty); c.quadraticCurveTo(mx + sp.w * 0.5, my, x + sp.w, y); c.closePath(); c.fill();
        c.fillStyle = '#5fa84a';
        c.beginPath(); c.moveTo(x - sp.w, y); c.quadraticCurveTo(mx - sp.w * 0.5, my, tx, ty); c.quadraticCurveTo(mx - sp.w * 0.1, my, x - sp.w * 0.2, y); c.closePath(); c.fill();
        // side thorns
        c.fillStyle = '#2f6b2a';
        for (const [t, side] of [[0.38, -1], [0.62, 1]]) {
          const px = lerp(x, tx, t), py = lerp(y, ty, t), w = sp.w * (1 - t) + 1.5;
          const ox = Math.cos(lean) * side, oy = Math.sin(lean) * side;
          c.beginPath(); c.moveTo(px - Math.sin(lean) * 3, py + Math.cos(lean) * 3); c.lineTo(px + ox * (w + 7) - Math.sin(lean) * 4, py + oy * (w + 7) - Math.cos(lean) * 4); c.lineTo(px + Math.sin(lean) * 3, py - Math.cos(lean) * 3); c.closePath(); c.fill();
        }
        if (sp.leaf && g > 0.6) {
          c.fillStyle = '#7cc95a';
          c.beginPath(); c.ellipse(lerp(x, tx, 0.5) - Math.cos(lean) * 8, lerp(y, ty, 0.5), 7, 3.2, lean - 0.9, 0, TAU); c.fill();
        }
        if (sp.bud && g > 0.85) {
          c.fillStyle = '#ff7aa8';
          c.beginPath(); c.arc(tx, ty + 1, 4, 0, TAU); c.fill();
          c.fillStyle = '#ffd1e3';
          c.beginPath(); c.arc(tx - 1.2, ty - 0.3, 1.6, 0, TAU); c.fill();
        }
      }
      c.globalAlpha = 1;
    }
  }

  function drawPortal(c, s, worldTop) {
    const x = s.isl.x + s.ox, y = s.isl.top;
    const k = 1 - s.t;
    c.globalCompositeOperation = 'lighter';
    Glow.draw(c, AURA[s.el], x, y - 10, 60 + k * 50, 0.6);
    c.globalCompositeOperation = 'source-over';
    c.strokeStyle = AURA[s.el]; c.lineWidth = 3;
    c.beginPath(); c.ellipse(x, y - 2, 40 * (0.5 + k * 0.5), 8, 0, 0, TAU); c.stroke();
    // Convert the actual viewport top to world space so the spawn beam always
    // meets the top edge, regardless of camera zoom, vertical offset or shake.
    const beamTop = Math.min(worldTop, y);
    c.globalAlpha = 0.25 + k * 0.4;
    c.fillStyle = AURA[s.el];
    c.fillRect(x - 3, beamTop, 6, Math.max(0, y - beamTop));
    c.globalAlpha = 1;
  }

  // floating relic: soft halo, two-tone hex gem with an icon, an orbiting glint and a
  // shadow on the island below. Fades (not blinks) when about to expire.
  function drawPickup(c, p) {
    const def = PICKUPS[p.type];
    const x = p.x, y = p.y + Math.sin(p.t * 3) * 4;
    const k = p.life < 2 ? 0.45 + 0.55 * Math.abs(Math.sin(time * 6)) : 1;
    const dark = mixHex(def.color, '#1d2233', 0.45), light = mixHex(def.color, '#ffffff', 0.35);
    if (p.isl) {
      c.globalAlpha = 0.25 * k; c.fillStyle = '#000';
      c.beginPath(); c.ellipse(x, p.isl.top + 2, 16, 4, 0, 0, TAU); c.fill();
    }
    c.globalAlpha = k;
    c.globalCompositeOperation = 'lighter';
    Glow.draw(c, def.color, x, y, 34, 0.55);
    c.globalCompositeOperation = 'source-over';
    const R = 15, hexPath = r => { c.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * TAU / 6; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.closePath(); };
    c.fillStyle = dark; hexPath(R + 3); c.fill();
    c.fillStyle = def.color; hexPath(R); c.fill();
    // upper facet
    c.fillStyle = light;
    c.beginPath(); c.moveTo(x - R * 0.866, y - R * 0.5); c.lineTo(x, y - R); c.lineTo(x + R * 0.866, y - R * 0.5); c.lineTo(x, y - R * 0.1); c.closePath(); c.fill();
    // icon
    c.fillStyle = '#ffffff';
    if (p.type === 'heal') { c.fillRect(x - 2.2, y - 6.5, 4.4, 13); c.fillRect(x - 6.5, y - 2.2, 13, 4.4); }
    else if (p.type === 'power') { c.beginPath(); c.moveTo(x + 2, y - 8); c.lineTo(x - 5, y + 1.5); c.lineTo(x, y + 1.5); c.lineTo(x - 2, y + 8); c.lineTo(x + 5, y - 1.5); c.lineTo(x, y - 1.5); c.closePath(); c.fill(); }
    else { c.beginPath(); c.moveTo(x, y - 7); c.lineTo(x + 6, y - 1.5); c.lineTo(x, y + 7); c.lineTo(x - 6, y - 1.5); c.closePath(); c.fill(); }
    // orbiting glint
    const a = p.t * 2.6;
    c.globalCompositeOperation = 'lighter';
    Glow.draw(c, light, x + Math.cos(a) * 24, y + Math.sin(a) * 9, 7, 0.9);
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
  }

  // one clean bar style for every fighter: dark rounded track, single fill colour
  function drawHeadBar(c, f, fill, w) {
    const hd = f.head();
    const h = 8, x = hd.x - w / 2, y = hd.y - 24 * f.s - 18;
    const r = clamp(f.hp / f.maxHp, 0, 1);
    c.fillStyle = 'rgba(20,18,28,0.72)';
    c.beginPath(); c.roundRect(x - 2, y - 2, w + 4, h + 4, 6); c.fill();
    if (r > 0) { c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, Math.max(h, w * r), h, 4); c.fill(); }
    if (f.shield > 0) { c.fillStyle = 'rgba(160,215,255,0.9)'; c.beginPath(); c.roundRect(x, y, Math.max(4, w * clamp(f.shield / f.maxHp, 0, 1)), h / 2, 2); c.fill(); }
    return y;
  }
  // the player's ward: a hexagonal rune shell; it flares gold during the perfect window
  function drawWard(c, f) {
    const cc = f.center(), W0 = f.ward, perfect = W0.t <= PERFECT_WINDOW;
    const R = 62 * f.s, col = perfect ? '#fff3c4' : '#bfe0ff';
    c.save(); c.translate(cc.x, cc.y);
    c.globalCompositeOperation = 'lighter';
    Glow.draw(c, col, 0, 0, R * 1.5, perfect ? 0.5 : 0.25);
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    c.rotate(time * 0.8);
    c.fillStyle = rgba(col, perfect ? 0.22 : 0.12); c.strokeStyle = rgba(col, perfect ? 0.95 : 0.7); c.lineWidth = perfect ? 3.5 : 2.5;
    c.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; i ? c.lineTo(Math.cos(a) * R, Math.sin(a) * R) : c.moveTo(Math.cos(a) * R, Math.sin(a) * R); } c.closePath(); c.fill(); c.stroke();
    c.lineWidth = 1.5; c.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + Math.PI / 6; i ? c.lineTo(Math.cos(a) * R * 0.7, Math.sin(a) * R * 0.7) : c.moveTo(Math.cos(a) * R * 0.7, Math.sin(a) * R * 0.7); } c.closePath(); c.stroke();
    c.restore();
  }
  // a Broken foe kneels inside a golden seal: back half behind the body, front half over it
  function drawBrokenSeal(c, e, back) {
    const cc = e.center(), R = 58 * e.s, k = Math.min(1, e.brokenT * 2);
    c.save(); c.translate(cc.x, cc.y + 10 * e.s); c.scale(1, 0.38);
    c.globalAlpha = 0.85 * k; c.strokeStyle = '#ffe9a8'; c.lineWidth = 4;
    const a0 = back ? Math.PI : 0, a1 = back ? TAU : Math.PI;
    c.beginPath(); c.arc(0, 0, R, a0, a1); c.stroke();
    c.lineWidth = 2; c.beginPath(); c.arc(0, 0, R * 0.78, a0, a1); c.stroke();
    c.restore();
    if (!back) {
      c.save(); c.translate(cc.x, e.head().y - 40 * e.s); c.rotate(time * 2);
      c.globalAlpha = k; c.strokeStyle = '#ffe9a8'; c.lineWidth = 2.5;
      for (let i = 0; i < 3; i++) { c.rotate(TAU / 3); c.beginPath(); c.arc(16, 0, 5, 0, TAU); c.stroke(); }
      c.restore();
    }
  }
  function drawEnemyBar(c, e) {
    if (e.kind === 'stalker' && e.veil < 0.6) return;   // a veiled Shade shows no bar
    const y = drawHeadBar(c, e, e.elite ? '#ffcf4a' : '#e5484d', 50 * Math.max(1, e.s * 0.9));
    if (e.brkMax && (e.brk > 0 || e.brokenT > 0)) {
      // the seal (break) gauge sits right under the health bar
      // shown as 5 square pips: each one lit is a fifth of the way to a Break
      const w = 50 * Math.max(1, e.s * 0.9), yy = y + 10, r = e.brokenT > 0 ? 1 : clamp(e.brk / e.brkMax, 0, 1);
      const N = 5, gap = 3, pw = Math.floor((w - gap * (N - 1)) / N), x0 = Math.round(e.head().x - (pw * N + gap * (N - 1)) / 2);
      const lit = Math.floor(r * N + 1e-6), part = r * N - lit, flash = Math.sin(time * 16) > 0;
      for (let i = 0; i < N; i++) {
        const x = x0 + i * (pw + gap);
        c.fillStyle = 'rgba(20,18,28,0.85)'; c.fillRect(x - 1, yy - 1, pw + 2, 6);
        if (i < lit) { c.fillStyle = e.brokenT > 0 ? (flash ? '#fff3c4' : '#ffcf4a') : '#ffd77a'; c.fillRect(x, yy, pw, 4); }
        else if (i === lit && part > 0) { c.fillStyle = 'rgba(255,215,122,0.45)'; c.fillRect(x, yy, Math.max(1, Math.round(pw * part)), 4); }
      }
    }
    if (e.elite) {   // a small crown over the Elite's bar
      const x = e.head().x, yy = y - 10;
      c.fillStyle = '#ffcf4a'; c.strokeStyle = 'rgba(20,18,28,0.85)'; c.lineWidth = 3; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(x - 11, yy + 5); c.lineTo(x - 11, yy - 5); c.lineTo(x - 5, yy); c.lineTo(x, yy - 8); c.lineTo(x + 5, yy); c.lineTo(x + 11, yy - 5); c.lineTo(x + 11, yy + 5); c.closePath(); c.stroke(); c.fill();
    }
    if (e.affix) {   // the affix's name over the bar
      const A = AFFIXES[e.affix], x = e.head().x, yy = y - (e.elite ? 24 : 12);
      c.font = '900 13px Rubik, Impact, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = 4; c.lineJoin = 'round'; c.strokeStyle = 'rgba(14,12,22,0.9)';
      const t = (e.enraged ? 'ENRAGED' : A.name.toUpperCase());
      c.strokeText(t, x, yy); c.fillStyle = A.col; c.fillText(t, x, yy);
    }
    if (e.kind === 'warden') {   // the Mirror Bulwark's shield is part of its body (ragdoll.js)
    } else if (e.guardT > 0 && e.alive) {   // a raised guard: a bright arc on the side facing the hero
      const cc = e.center(), a0 = e.guardDir > 0 ? 0 : Math.PI;
      c.save(); c.globalAlpha = Math.min(1, e.guardT * 3) * 0.85;
      c.strokeStyle = '#e6ecff'; c.lineWidth = 5; c.lineCap = 'round';
      c.beginPath(); c.arc(cc.x, cc.y, 58 * e.s, a0 - 0.9, a0 + 0.9); c.stroke();
      c.restore();
    }
  }
  function drawPlayerMarker(c) {
    const f = me();
    const y = drawHeadBar(c, f, '#56d364', 62);
    // bobbing arrow so you can always find yourself
    const ax = f.head().x, ay = y - 14 + Math.sin(time * 5) * 3;
    c.fillStyle = ELEMENT_BY_ID[f.el].color;
    c.strokeStyle = 'rgba(20,18,28,0.85)'; c.lineWidth = 3; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(ax - 10, ay - 10); c.lineTo(ax + 10, ay - 10); c.lineTo(ax, ay + 2); c.closePath();
    c.stroke(); c.fill();
  }

  // the victim of a hit shudders in place while the hit-stop holds everything still
  function drawShudder(c, f) {
    if (hitstop > 0 && f === stopVictim) { c.save(); c.translate(rand(-3, 3), rand(-1.2, 1.2)); f.draw(c, time); c.restore(); }
    else f.draw(c, time);
  }
  function drawTelegraph(c, e) {
    if (hooks.onThreat && !online && player && Math.abs(e.root.x - player.root.x) < 420) hooks.onThreat();
    const hd = e.head();
    const k = Math.min(1, e.action.t / e.action.move.windup);
    if (typeof PixelFont !== 'undefined') {
      // a pixel '!' in the same spot over every foe: amber while it winds up, red just before it lands
      const y = hd.y - 62 * e.s - (k > 0.7 ? Math.sin(time * 40) * 2 : 0);
      PixelFont.draw(c, '!', hd.x, y, 15 + k * 5, k > 0.7 ? '#ff5a5a' : '#f5b041');
      return;
    }
    c.font = `900 ${Math.round(24 + k * 10)}px Rubik, Impact, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 5; c.lineJoin = 'round'; c.strokeStyle = 'rgba(24,16,8,0.9)';
    const y = hd.y - 62 * e.s;
    c.strokeText('!', hd.x, y);
    c.fillStyle = k > 0.7 ? '#ff5a5a' : '#f5b041';
    c.fillText('!', hd.x, y);
  }

  // element-coloured reticle over a dark outline so it reads on any background
  function drawReticle(c) {
    const m = input.mouse;
    const el = ELEMENT_BY_ID[me().el];
    const shape = () => {
      c.beginPath(); c.arc(m.x, m.y, 12, 0, TAU); c.stroke();
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + time * 1.5;
        c.beginPath(); c.moveTo(m.x + Math.cos(a) * 16, m.y + Math.sin(a) * 16); c.lineTo(m.x + Math.cos(a) * 22, m.y + Math.sin(a) * 22); c.stroke();
      }
    };
    c.lineCap = 'round';
    c.strokeStyle = 'rgba(12, 14, 26, 0.7)'; c.lineWidth = 5.5; shape();
    c.strokeStyle = el.color; c.lineWidth = 2.5; shape();
    c.fillStyle = 'rgba(12, 14, 26, 0.7)'; c.beginPath(); c.arc(m.x, m.y, 4.2, 0, TAU); c.fill();
    c.fillStyle = el.color; c.beginPath(); c.arc(m.x, m.y, 2.5, 0, TAU); c.fill();
  }

  let _vigCache = null;
  function drawVignettes(c) {
    const cw = view.cw, ch = view.ch, player = me();
    if (!_vigCache || _vigCache.w !== cw || _vigCache.h !== ch) {
      const hurt = c.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.35, cw / 2, ch / 2, Math.max(cw, ch) * 0.75);
      hurt.addColorStop(0, 'rgba(255,40,60,0)'); hurt.addColorStop(1, 'rgba(200,20,40,1)');
      const healG = c.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.4, cw / 2, ch / 2, Math.max(cw, ch) * 0.75);
      healG.addColorStop(0, 'rgba(120,255,140,0)'); healG.addColorStop(1, 'rgba(120,255,140,1)');
      _vigCache = { w: cw, h: ch, hurt, heal: healG };
    }
    const low = player && player.alive && state === 'play' && player.hp / player.maxHp < 0.3 ? (0.25 + Math.sin(time * 5) * 0.12) : 0;
    const a = Math.max(hurtFlash * 0.55, low);
    if (a > 0.01) {
      c.save(); c.globalAlpha = a; c.fillStyle = _vigCache.hurt; c.fillRect(0, 0, cw, ch); c.restore();
    }
    if (healFlash > 0.01) {
      c.save(); c.globalAlpha = healFlash * 0.3; c.fillStyle = _vigCache.heal; c.fillRect(0, 0, cw, ch); c.restore();
    }
    if (realmFlash > 0) { c.fillStyle = `rgba(255,255,255,${realmFlash * 0.6})`; c.fillRect(0, 0, cw, ch); }
    drawGlitchScreen(c);
  }

  /* ------------------------------------------------------------- api */
  function hud() {
    const player = me();
    if (!player) return null;
    const boss = online ? null : enemies.find(e => (e.kind === 'boss' || e.champion || (e.ai && e.ai.rival)) && e.alive && !e.decor);
    const kit = ELEMENT_BY_ID[player.el].moves;
    return {
      hp: Math.max(0, player.hp), maxHp: player.maxHp, shield: player.shield, el: player.el, elIdx: player.elIdx, loadout: player.loadout,
      swap: player.swapT / SWAP_CD,
      moves: kit.map(mv => ({ mv, left: player.cds[mv.id] || 0, full: mv.cd * (mv.slot !== 'main' && mv.slot !== 'ult' ? pStats.cdMul : 1),
        cost: mv.slot === 'ult' ? 0 : (mv.cost || 0) * Math.min(player.weaveT > 0 ? 0.6 : 1, player.spiritFrenzyT > 0 ? 0.7 : 1) * RM().costMul })),
      energy: player.energy || 0, energyMax: ENERGY_MAX, silence: player.silenceT > 0, echo: player.echo && ECHOES[player.echo] ? ECHOES[player.echo] : null, bond: player.bond || 0, bondMax: BOND_MAX, weave: player.weaveT > 0, frenzy: player.spiritFrenzyT > 0,
      ward: player.ward ? (player.ward.t <= PERFECT_WINDOW * RM().parryWin ? 2 : 1) : player.wardLock > 0 ? -1 : 0,
      steps: player.steps || 0, stepMax: stepMax(player), stepCharge: player.steps < stepMax(player) ? 1 - player.stepCd / (STEP_RECHARGE * RM().stepCd) : 1, counter: player.counterT > 0,
      flow: { rank: flowRank(), frac: flow.pts > 0 ? (flow.pts % 100) / 100 : 0, pts: flow.pts, idle: flow.idle },
      kills: run ? run.kills : 0, essence: run ? run.essence : 0, combo: combo.n,
      wave: waveIdx, waves: stageDef ? stageDef.waves.length : 0,
      left: aliveEnemies().length + spawns.length + (stageDef && waveIdx >= 0 ? stageDef.waves.slice(waveIdx + 1).reduce((n, w) => n + w.length, 0) : 0),
      boss: boss ? { name: boss.ai.boss.name, title: boss.ai.boss.title, ratio: boss.hp / boss.maxHp, el: boss.el, brk: boss.brokenT > 0 ? 1 : boss.brkMax ? boss.brk / boss.brkMax : 0, broken: boss.brokenT > 0 } : null,
      status: player.status,
      rift: run && run.rift ? { floor: run.rift.floor, relics: run.rift.relics.slice(), picking: !!run.rift.picking, rogue: !!stageDef.rogue, boss: !!stageDef.boss } : null,
      twist: run ? run.twist : null, items: run ? run.items : [],
      goal: run && run.goal ? { kind: run.goal.kind, k: run.goal.k, t: Math.max(0, run.goal.t), lit: run.goal.lit || 0, need: run.goal.need || 1, contested: run.goal.contested, inside: run.goal.inside, total: stageDef.time || 0 } : stageDef && stageDef.goal ? { kind: stageDef.goal } : null,
      clock: run ? run.clock : 0, par: stageDef && stageDef.bonus ? stageDef.bonus : null,
      duel: online ? onlineInfo() : null,
    };
  }

  /* test hook used by automated playtests */
  const dev = {
    cinematic: false,            // capture mode for store art: no bars, markers or combat text
    camOverride: null,           // {z, x, y} framing for store art
    plate: null,                 // store art: 'black' | 'white' (actors on a flat plate, for matting) | 'bg' (backdrop only)
    all: () => enemies,
    toScreen: (x, y) => ({ x: x * cam.k + cam.ox, y: y * cam.k + cam.oy }),
    enemies: () => aliveEnemies(),
    player: () => player,
    use: (slot, x, y) => tryMove(player, ELEMENT_BY_ID[player.el].moves[slot], x, y),
    islands: () => islands,
    arena: a => { buildArena(a); Backdrop.invalidate && Backdrop.invalidate(); },
    spawnPickup: () => spawnPickup(),
    setEl: id => { setPlayerElement(player, id, true); for (const k in player.cds) player.cds[k] = 0; },
    spawn: (spec, x, y) => spawnEnemyAt(Object.assign({ type: 'grunt', element: realm.element, d: 0.3 }, spec), x, y, true),
    hold: () => { waveTimer = 1e9; spawns = []; },   // stop the stage's own waves (staged scenes)
    tp: (x, y) => teleport(player, x, y),
    clearWave: () => { for (const e of aliveEnemies()) kill(e, player, 0, -200, P.PELVIS); },   // test helper
    kill: e => kill(e, player, 0, -200, P.PELVIS),   // test helper
    w2s: (x, y) => ({ x: x * cam.k + cam.ox, y: y * cam.k + cam.oy }),   // world to CSS px (capture tools)
  };

  return {
    dev, init, resize, update, render, start, quit, idleScene, hud, hooks, setShift, riftChoose, FLOW_NAMES, FLOW_COLS,
    resumeRift, riftAutosave, get riftSave() { const r = Save.data.riftRun; return r && r.v === 1 ? r : null; },
    // the foe roles alive right now (the pause screen lists their tips)
    fieldFoes: () => [...new Set(enemies.filter(e => e.alive && !e.decor && e.spec && FOE_TIPS[e.spec.type]).map(e => e.spec.type))],
    press, release, setKey, setJoy, setDirAim, setMouse, selectSlot, cycleSlot,
    startPreview, stopPreview, get previewing() { return !!preview; }, endRhythm, get rhythm() { return rhythmFreeze; },
    setPreviewElement(id) { if (player && state === 'idle') { player.loadout = [id]; setPlayerElement(player, id, true); idleDemo.t = 0.3; } },
    get state() { return state; }, get mode() { return mode; }, get realmIdx() { return realmIdx; },
    get paused() { return paused; },
    set paused(v) { if (online) return; paused = v; if (v) { input.attack = false; input.left = input.right = input.up = input.down = false; input.joyX = 0; } },
    get run() { return run; },
    // online 1v1 (lockstep): js/net.js carries the messages, ui.js the lobby and overlays
    startOnline, stopOnline, onlineMessage, onlineAway, onlineReturn, onlineInfo, get online() { return !!online; },
    setOnlineHalt(v) { if (online) online.halt = !!v; },
  };
})();
