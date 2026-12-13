'use strict';
/* =========================================================================
   Unleash gimmicks.

   Every Unleash opens with its own spectacle (the cast in js/kits_*.js) and then
   leaves a timed RULE on its caster: something that changes how the next few
   seconds play, not just a bigger number. Each spirit gets its own:

     Gryphon   TAILWIND       two extra air jumps; every jump throws a gale blade
     Phoenix   REBIRTH        a killing blow instead revives you in a fire nova
     Kraken    UNDERTOW       you are the eye: foes are dragged in, hits splash
     Scorpion  MIRAGE         foes lose sight of you; ambush hits bite deeper
     Behemoth  IMMOVABLE      no knockback, less damage; every hit raises a spike
     Wolf      BILLIARDS      frozen foes you hit slide off as ice, bowling others
     Thunderbird OVERCHARGE   every hit arcs to the next foe
     Stag      SANCTUARY      a grove that heals you and roots foes inside
     Chameleon MIRROR LEGION  two prism copies fire with every spell you cast
     Mantis    LEDGER         hits are written down, then all paid again at once
     Moth      SOUL HARVEST   hits drain life; every kill heals and refuels you
     Frog      GELATINOUS     half damage, and whoever hits you is flung away
     Viper     TOXIC BLOOM    hits poison; poisoned foes burst into venom clouds
     Wolf (red) BLOODLUST     kills stretch the Frenzy
     Raven     ERASURE        hit a weakened foe and it is wiped from existence
     Kitsune   TURNCOAT       foes you hit are charmed and fight for you
     Hare      MOONWALK       low gravity, an extra jump; air hits spike down
     Lion      SPOTLIGHT      a burning sunbeam follows your aim
     Panther   BACKSTAB       hits from behind cut twice; every third hit blinks you behind
     Tortoise  PRISM ARMOR    a crystal shell soaks damage, then bursts with it
     Sky Whale ZERO-G         foes float helplessly and fly twice as far
     Bat       ECHOLOCATION   every hit echoes twice
     Scarab    GOLD RUSH      foes turn to gold; hits pay out and heal
     Owl       TIME STOP      the world is frozen; your hits pile up until it restarts
     Dragon    DRAGONFIRE     every basic breathes a cone of fire

   The game runs the hooks (Spells.gimmick, gimTick, applyHit, kill, fireMove).
   Extra hits a gimmick makes carry gimSrc (they never re-trigger it) and noGain
   (they never refill the Unleash that started them).
   ========================================================================= */
(() => {
  const S = Spells, Kn = () => S.K;
  const ULT = {};
  for (const id in KITS) for (const mv of KITS[id].moves) if (mv.slot === 'ult') ULT[id] = mv;

  // an extra hit from a gimmick: its own slot, never re-triggering, never feeding the bond
  const gx = (X, extra) => X.o(Object.assign({ slot: 'gim', gimSrc: true, noGain: true }, extra));
  const alive = t => t && t.alive && !t.gone;
  const tc = t => t.center();
  let seed = 1;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };   // deterministic (online-safe)

  // a projectile-free travelling wave: moves, hits each foe once, draws itself
  function wave(f, o) {
    const set = new Set();
    return S.add({ layer: 'front', life: o.life || 0.6, owner: f, x: o.x, y: o.y,
      update(dt) {
        this.x += o.vx * dt; this.y += (o.vy || 0) * dt;
        if (f.alive) S.hitCircle(f, this.x, this.y, o.r, o.hit, set);
        if (this.t >= this.life) return false;
      },
      draw(c) { o.draw(c, this, clamp(this.t / this.life, 0, 1)); } });
  }

  // wrap an Unleash: the original cast stays as the opener, then the rule takes over
  function rule(el, name, text, make) {
    const mv = ULT[el];
    if (!mv) return;
    const orig = mv.cast;
    mv.gimName = name; mv.gimText = text;
    mv.desc = mv.desc.replace(/\s*$/, '') + ` Then ${name}: ${text}`;
    mv.cast = function (f, m, act, X) {
      orig.call(this, f, m, act, X);
      const g = make(f, X, m, act);
      if (g) S.gimmick(f, Object.assign({ name, col: X.col }, g));
    };
  }

  /* ----------------------------------------------------------- Gryphon */
  rule('wind', 'TAILWIND', 'for 6s you get two extra air jumps, and every jump hurls a gale blade ahead of you.', (f, X) => {
    f.maxJumps += 2;
    let lastJ = f.root.jumps;
    return { life: 6,
      tick() {
        const j = f.root.jumps;
        if (f.root.grounded) { lastJ = j; return; }
        if (j > lastJ) {
          lastJ = j;
          const c = tc(f), d = f.facing;
          Sfx.whoosh(); Kn().fx.ring(c.x, c.y + 30, X.col, 70, 0.25, 4);
          wave(f, { x: c.x + d * 30, y: c.y, vx: d * 1100, r: 46, life: 0.55,
            hit: gx(X, { dmg: 7, knock: 520, lift: 0.75, dirX: d, dirY: -0.4 }),
            draw(cx, e, u) {
              cx.globalAlpha = 1 - u; cx.strokeStyle = mixHex(X.col, '#ffffff', 0.5); cx.lineCap = 'round';
              for (let k = 0; k < 3; k++) { cx.lineWidth = 7 - k * 2; cx.beginPath(); cx.arc(e.x - d * k * 18, e.y, 44 - k * 8, -1.2, 1.2, d < 0); cx.stroke(); }
              cx.globalAlpha = 1;
            } });
        }
      },
      end() { f.maxJumps = Math.max(1, f.maxJumps - 2); } };
  });

  /* ----------------------------------------------------------- Phoenix */
  rule('fire', 'REBIRTH', 'for 8s a killing blow cannot finish you: you burst into a fire nova and rise again at 40% health.', (f, X) => {
    let ember = 0;
    const g = { life: 8,
      lethal() {
        f.hp = f.maxHp * 0.4; f.invuln = Math.max(f.invuln, 1.4);
        const c = tc(f);
        S.hitCircle(f, c.x, c.y, 280, gx(X, { dmg: 18, knock: 700, lift: 0.7, away: true, st: { burn: { dps: 6, dur: 3 } } }), new Set());
        Kn().fx.text(c.x, c.y - 150, 'REBORN', '#ffd27a', 32, { dur: 1.4 });
        Kn().fx.ring(c.x, c.y, '#ffb347', 300, 0.6, 14); Kn().fx.burst(c.x, c.y, '#ff7a2a', 40, 520); Kn().fx.soul(c.x, c.y, '#ffd27a', 18);
        Kn().shake(18); Kn().slowmo(0.6); Sfx.boom(1.4);
        g.t = g.life;   // one rebirth per Unleash
        return true;
      },
      tick(dt) {
        // an ember trail: the ground you run over burns
        ember -= dt;
        if (ember <= 0 && f.root.grounded && Math.abs(f.root.vx) > 60) {
          ember = 0.16;
          const x = f.root.x, y = f.root.y;
          S.hitCircle(f, x, y - 20, 44, gx(X, { dmg: 2, knock: 80, lift: 0.3, quiet: true, st: { burn: { dps: 4, dur: 2 } } }), new Set());
          for (let i = 0; i < 3; i++) Kn().fx.add({ kind: 'cinder', x: x + (rnd() - 0.5) * 30, y: y - 4, vx: (rnd() - 0.5) * 40, vy: -60 - rnd() * 90, color: ['#ff5a1f', '#ff9a3c', '#ffc05a'][i], size: 4 + rnd() * 4, life: 0.5 + rnd() * 0.4, drag: 1.4, rot: rnd() * 1.6, vr: rnd() * 3 - 1.5, add: false });
        }
      },
      draw(c) {
        const fc = tc(f), u = g.t;
        S.glow(c, '#ff8a2a', fc.x, fc.y - 10, 80, 0.22 + Math.sin(u * 8) * 0.06);
        // phoenix wings folded around the tamer: two flame arcs
        c.strokeStyle = rgba('#ffb347', 0.55); c.lineWidth = 4; c.lineCap = 'round';
        for (const s of [-1, 1]) { c.beginPath(); c.moveTo(fc.x, fc.y - 30); c.quadraticCurveTo(fc.x + s * 70, fc.y - 70 - Math.sin(u * 6) * 8, fc.x + s * 46, fc.y + 30); c.stroke(); }
      } };
    return g;
  });

  /* ----------------------------------------------------------- Kraken */
  rule('water', 'UNDERTOW', 'for 5s you are the eye of the whirlpool: foes nearby are dragged toward you, and every hit splashes the foes around it.', (f, X) => ({ life: 5,
    tick() {
      const c = tc(f);
      for (const t of S.foesIn(f, c.x, c.y, 420)) if (t.mode === 'active' && t.kind !== 'boss') S.pull(t, c.x, c.y, 230);
    },
    hit(t, o, dmg) {
      const c = tc(t), set = new Set([t]);
      S.hitCircle(f, c.x, c.y, 110, gx(X, { dmg: Math.max(2, dmg * 0.4), knock: 260, lift: 0.3, away: true, quiet: true, st: { soak: 2 } }), set);
      Kn().fx.ring(c.x, c.y, '#9ee8ff', 110, 0.3, 4); Kn().fx.burst(c.x, c.y, '#7cd6ff', 8, 240);
    },
    draw(c) {
      const fc = tc(f), u = this.t;
      for (let i = 0; i < 4; i++) {
        const r = 380 - ((u * 220 + i * 95) % 380);
        c.globalAlpha = 0.25 * (r / 380); c.strokeStyle = '#7cd6ff'; c.lineWidth = 3;
        c.beginPath(); c.ellipse(fc.x, fc.y + 20, r, r * 0.35, 0, u * 3 + i, u * 3 + i + 4.2); c.stroke();
      }
      c.globalAlpha = 1;
    } }));

  /* ----------------------------------------------------------- Scorpion */
  rule('sand', 'MIRAGE', 'for 5s foes lose sight of you and wander, and every hit you land is an ambush: half again as hard, and the victim is left reeling.', (f, X) => {
    f.vanish = Math.max(f.vanish || 0, 5);
    return { life: 5,
      hit(t, o, dmg) {
        S.hitOne(f, t, gx(X, { dmg: dmg * 0.5, knock: 120, lift: 0.1, quiet: true }));
        t.status.confuse = Math.max(t.status.confuse, t.kind === 'boss' ? 0.5 : 1.4);
        const c = tc(t); Kn().fx.burst(c.x, c.y, '#e8c87a', 10, 260);
      },
      end() { f.vanish = 0; } };
  });

  /* ----------------------------------------------------------- Behemoth */
  rule('earth', 'IMMOVABLE', 'for 6s nothing can knock you back and you take 40% less damage; every hit you land raises a stone spike under the foe a moment later.', (f, X) => {
    f.armorT = 6; f.armorMul = 0.6; f.armorKnock = 0;
    return { life: 6,
      hit(t) {
        const c = tc(t), isl = S.groundBelow(c.x, c.y - 20), gy = isl ? isl.top : t.root.y;
        S.vfx({ life: 0.3, draw(cx, e, u) { cx.globalAlpha = 0.5 * (1 - u); S.ring(cx, c.x, gy, 20 + u * 40, X.col, 3, 1); cx.globalAlpha = 1; } });
        S.after(0.28, () => {
          if (!f.alive) return;
          S.hitCircle(f, c.x, gy - 50, 60, gx(X, { dmg: 6, knock: 560, lift: 1.1, dirX: 0, dirY: -1 }), new Set());
          Kn().shake(5); Sfx.impact('earth', true);
          S.vfx({ life: 0.5, draw(cx, e, u) {
            const h = (u < 0.2 ? u / 0.2 : 1 - (u - 0.2) / 0.8) * 110;
            cx.fillStyle = '#7a5a3a'; cx.beginPath(); cx.moveTo(c.x - 26, gy); cx.lineTo(c.x - 4, gy - h); cx.lineTo(c.x + 8, gy - h * 0.8); cx.lineTo(c.x + 26, gy); cx.fill();
            cx.fillStyle = '#c9a26a'; cx.beginPath(); cx.moveTo(c.x - 4, gy - h); cx.lineTo(c.x + 8, gy - h * 0.8); cx.lineTo(c.x + 2, gy); cx.fill();
          } });
        });
      },
      draw(c) { const fc = tc(f); c.globalAlpha = 0.35; S.ring(c, fc.x, fc.y, 48 + Math.sin(this.t * 6) * 3, '#c9a26a', 4, 1); c.globalAlpha = 1; },
      end() { f.armorT = 0; f.armorMul = 0.5; f.armorKnock = 0.3; } };
  });

  /* ----------------------------------------------------------- Frost Wolf */
  rule('frost', 'BILLIARDS', 'for 6s every frozen foe you hit is knocked loose as a sliding block of ice that bowls over and freezes whoever it hits.', (f, X) => {
    const sliders = [];
    return { life: 6,
      hit(t, o) {
        if (!(t.status.freeze > 0) || t.slideT > 0 || !alive(t)) return;
        const d = Math.sign(o.dirX) || f.facing;
        t.status.freeze = Math.max(t.status.freeze, 1.3);
        t.knock(d * 1050, -160, P.PELVIS, 0);
        t.slideT = 1.2;
        sliders.push({ t, d, set: new Set([t]) });
        Kn().fx.text(tc(t).x, tc(t).y - 110, 'BREAK!', '#d8f6ff', 22, { dur: 0.7 }); Sfx.freeze();
      },
      tick(dt) {
        for (let i = sliders.length - 1; i >= 0; i--) {
          const s = sliders[i];
          s.t.slideT -= dt;
          if (s.t.slideT <= 0 || !alive(s.t)) { sliders.splice(i, 1); continue; }
          const c = tc(s.t);
          const got = S.hitCircle(f, c.x, c.y, 70, gx(X, { dmg: 9, knock: 640, lift: 0.5, dirX: s.d, dirY: -0.3, st: { freeze: 1.4 } }), s.set);
          if (got.length) { Kn().fx.chunks(c.x, c.y, '#d8f6ff', 14, 420, 8); Kn().shake(7); Sfx.freeze(); }
          if (Math.floor(s.t.slideT * 30) % 2) Kn().fx.add({ kind: 'ring', x: c.x, y: c.y + 30, color: '#bfefff', size: 26, life: 0.25, width: 2 });
        }
      },
      draw(c) {
        for (const s of sliders) {
          const q = tc(s.t);
          c.globalAlpha = 0.45; c.fillStyle = '#bfefff'; c.fillRect(q.x - 34, q.y - 56, 68, 104);
          c.globalAlpha = 0.9; c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.strokeRect(q.x - 34, q.y - 56, 68, 104);
          c.beginPath(); c.moveTo(q.x - 20, q.y - 50); c.lineTo(q.x - 6, q.y - 30); c.stroke();
          c.globalAlpha = 1;
        }
      },
      end() { for (const s of sliders) s.t.slideT = 0; } };
  });

  /* ----------------------------------------------------------- Thunderbird */
  rule('lightning', 'OVERCHARGE', 'for 6s every hit you land arcs on to the nearest other foe, Shocking it.', (f, X) => {
    const cd = new Map();
    return { life: 6,
      hit(t, o, dmg) {
        const now = Kn().time();
        if ((cd.get(t) || 0) > now) return;
        cd.set(t, now + 0.12);
        const c = tc(t), u = S.nearest(f, c.x, c.y, 460, new Set([t]));
        if (!u) return;
        const q = tc(u);
        S.hitOne(f, u, gx(X, { dmg: Math.max(3, dmg * 0.5), knock: 200, lift: 0.25, dirX: Math.sign(q.x - c.x) || 1, quiet: true, st: { shock: 1.2 } }));
        Kn().fx.arc(c.x, c.y, q.x, q.y, '#fff27a', 0.22); Kn().fx.arc(c.x, c.y, q.x, q.y, X.col, 0.3);
        Sfx.impact('lightning', false);
      },
      draw(c) { const fc = tc(f); if (Math.floor(this.t * 14) % 3 === 0) S.bolt2d(c, fc.x - 30, fc.y - 60, fc.x + 30, fc.y + 40, '#fff27a', 2, 14); } };
  });

  /* ----------------------------------------------------------- Stag */
  rule('nature', 'SANCTUARY', 'for 7s a sacred grove stands where you cast it: inside, you regrow 4% health a second and foes are slowed and rooted.', (f, X) => {
    const c0 = tc(f), isl = S.groundBelow(c0.x, c0.y), gy = isl ? isl.top : f.root.y, R = 240;
    let pulse = 0;
    return { life: 7,
      tick(dt) {
        const fc = tc(f);
        if (dist(fc.x, fc.y, c0.x, gy - 60) < R) Kn().heal(f, f.maxHp * 0.04 * dt);
        pulse -= dt;
        for (const t of S.foesIn(f, c0.x, gy - 60, R)) { t.slowT = Math.max(t.slowT || 0, 0.25); t.slowMul = 0.45; }
        if (pulse <= 0) {
          pulse = 1.6;
          for (const t of S.foesIn(f, c0.x, gy - 60, R)) S.hitOne(f, t, gx(X, { dmg: 3, knock: 40, lift: 0, quiet: true, st: { root: 0.9 } }));
          Kn().fx.ring(c0.x, gy - 10, '#9cf07a', R, 0.5, 4);
        }
      },
      draw(c) {
        const u = this.t, a = Math.min(1, u * 3, (this.life - u) * 2);
        c.globalAlpha = 0.18 * a; c.fillStyle = '#7cf06a'; c.beginPath(); c.ellipse(c0.x, gy, R, R * 0.22, 0, 0, TAU); c.fill();
        c.globalAlpha = 0.6 * a; S.ring(c, c0.x, gy - 4, R, '#b6ff8a', 3, 1);
        for (let i = 0; i < 14; i++) {
          const q = i / 14 * TAU + u * 0.4, x = c0.x + Math.cos(q) * R * 0.92, y = gy + Math.sin(q) * R * 0.2;
          c.fillStyle = i % 2 ? '#7cf06a' : '#d8ff9a'; c.beginPath(); c.ellipse(x, y - 8 - Math.sin(u * 3 + i) * 3, 5, 9, q, 0, TAU); c.fill();
        }
        // motes drifting up out of the grove
        for (let i = 0; i < 10; i++) { const k = (u * 0.5 + i / 10) % 1; c.globalAlpha = a * (1 - k) * 0.8; c.fillStyle = '#e6ffb0'; c.fillRect(c0.x + Math.sin(i * 7.3) * R * 0.8 - 2, gy - k * 180 - 2, 4, 4); }
        c.globalAlpha = 1;
      } };
  });

  /* ----------------------------------------------------------- Chameleon */
  rule('smoke', 'MIRROR LEGION', 'for 6s two prism copies hover at your sides, and every basic or spell you cast, they fire a prism ray of their own at the nearest foe, Exposing it.', (f, X) => {
    const side = [-1, 1];
    const pos = s => { const c = tc(f); return { x: c.x + s * 78, y: c.y - 46 }; };
    return { life: 6,
      cast(mv) {
        const base = Math.max(4, (mv.dmg || 8) * 0.55);
        side.forEach((s, i) => S.after(0.08 + i * 0.07, () => {
          if (!f.alive) return;
          const p = pos(s), t = S.nearest(f, p.x, p.y, 700);
          if (!t) return;
          const q = tc(t);
          S.hitOne(f, t, gx(X, { dmg: base, knock: 220, lift: 0.2, dirX: Math.sign(q.x - p.x) || 1, quiet: true }));
          t.exposed = Math.max(t.exposed || 0, 2);
          S.vfx({ life: 0.22, draw(cx, e, u) {
            cx.globalAlpha = 1 - u; cx.lineCap = 'round';
            for (const [w, col] of [[9, X.col], [3, '#ffffff']]) { cx.strokeStyle = col; cx.lineWidth = w * (1 - u * 0.5); cx.beginPath(); cx.moveTo(p.x, p.y); cx.lineTo(q.x, q.y); cx.stroke(); }
            cx.globalAlpha = 1;
          } });
        }));
      },
      draw(c) {
        for (const s of side) {
          const p = pos(s), b = Math.sin(this.t * 4 + s) * 6;
          c.globalAlpha = 0.55; c.fillStyle = X.col;
          c.beginPath(); c.moveTo(p.x, p.y - 26 + b); c.lineTo(p.x + 14, p.y + b); c.lineTo(p.x, p.y + 26 + b); c.lineTo(p.x - 14, p.y + b); c.closePath(); c.fill();
          c.globalAlpha = 0.9; c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.stroke();
          c.globalAlpha = 1;
        }
      } };
  });

  /* ----------------------------------------------------------- Mantis */
  rule('steel', 'LEDGER', 'for 5s every hit you land is written down on the foe; when the time is up, every ledger is paid at once in a second wave of cuts.', (f, X) => {
    const book = new Set();
    return { life: 5,
      hit(t, o, dmg) { t.ledger = (t.ledger || 0) + dmg; book.add(t); },
      draw(c) {
        c.font = '800 16px Oxanium, system-ui, sans-serif'; c.textAlign = 'center';
        for (const t of book) {
          if (!alive(t) || !t.ledger) continue;
          const h = t.pts[P.HEAD];
          c.lineWidth = 3; c.strokeStyle = 'rgba(6,8,14,0.85)'; c.strokeText('✕' + Math.round(t.ledger), h.x, h.y - 40);
          c.fillStyle = '#e8eef8'; c.fillText('✕' + Math.round(t.ledger), h.x, h.y - 40);
        }
      },
      end() {
        let n = 0;
        for (const t of book) {
          const owed = t.ledger || 0; t.ledger = 0;
          if (!alive(t) || !owed || !f.alive) continue;
          const c = tc(t), k = n++;
          S.after(k * 0.07, () => {
            if (!alive(t)) return;
            S.hitOne(f, t, gx(X, { dmg: Math.min(70, owed * 0.6), knock: 620, lift: 0.6, dirX: f.facing, dirY: -0.3 }));
            S.vfx({ life: 0.35, draw(cx, e, u) {
              cx.globalAlpha = 1 - u; cx.strokeStyle = '#ffffff'; cx.lineCap = 'round';
              for (let i = 0; i < 4; i++) { const a = i * 0.8 + 0.4, r = 70 * Math.min(1, u * 4); cx.lineWidth = 4; cx.beginPath(); cx.moveTo(c.x - Math.cos(a) * r, c.y - Math.sin(a) * r); cx.lineTo(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r); cx.stroke(); }
              cx.globalAlpha = 1;
            } });
          });
        }
        book.clear();
        if (n) { Kn().shake(12); Sfx.boom(0.7); const fc = tc(f); Kn().fx.text(fc.x, fc.y - 150, 'PAID IN FULL', '#e8eef8', 24, { dur: 1 }); }
      } };
  });

  /* ----------------------------------------------------------- Moth */
  rule('spirit', 'SOUL HARVEST', 'for 6s your hits drain a fifth of their damage as health, and every foe you defeat gives up its soul: 8% health and a burst of energy.', (f) => ({ life: 6,
    hit(t, o, dmg) { Kn().heal(f, dmg * 0.2); },
    kill(t) {
      const c = tc(t), fc = tc(f);
      Kn().heal(f, f.maxHp * 0.08); Kn().gainEnergy(f, 25);
      Kn().fx.soul(c.x, c.y, '#e6dcff', 14);
      S.vfx({ life: 0.5, draw(cx, e, u) {
        const q = tc(f), x = lerp(c.x, q.x, u * u), y = lerp(c.y, q.y, u * u) - Math.sin(u * Math.PI) * 120;
        S.glow(cx, '#e6dcff', x, y, 40, 0.8 * (1 - u * 0.5)); cx.fillStyle = '#ffffff'; cx.beginPath(); cx.arc(x, y, 7, 0, TAU); cx.fill();
      } });
      void fc;
    } }));

  /* ----------------------------------------------------------- Frog */
  rule('slime', 'GELATINOUS', 'for 6s you turn to rubber: you take half damage, anyone who hits you is flung away, and your hits leave foes stuck in slime.', (f) => {
    f.bouncy = 6; f.bouncyKnock = 760;
    return { life: 6,
      hit(t) { t.slowT = Math.max(t.slowT || 0, 1.5); t.slowMul = 0.4; const c = tc(t); Kn().fx.burst(c.x, c.y + 20, '#9cf07a', 6, 160); },
      end() { f.bouncy = 0; } };
  });

  /* ----------------------------------------------------------- Viper */
  rule('venom', 'TOXIC BLOOM', 'for 6s every hit poisons, and any poisoned foe that falls bursts into a venom cloud that poisons everything near it, so one kill can chain through a crowd.', (f, X) => ({ life: 6,
    hit(t) { t.status.poison = Math.max(t.status.poison, 3); t.status.poisonDps = Math.max(t.status.poisonDps || 0, 4); },
    kill(t) {
      if (!(t.status.poison > 0)) return;
      const c = tc(t);
      S.hitCircle(f, c.x, c.y, 170, gx(X, { dmg: 6, knock: 260, lift: 0.4, away: true, st: { poison: { dps: 5, dur: 3 } } }), new Set());
      Sfx.splash();
      S.vfx({ life: 0.9, draw(cx, e, u) {
        for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, r = 40 + u * 140; cx.globalAlpha = 0.35 * (1 - u); cx.fillStyle = i % 2 ? '#8cf04a' : '#4ab02a'; cx.beginPath(); cx.arc(c.x + Math.cos(a) * r * 0.8, c.y + Math.sin(a) * r * 0.5 - u * 30, 34 * (1 - u * 0.4), 0, TAU); cx.fill(); }
        cx.globalAlpha = 1;
      } });
    } }));

  /* ----------------------------------------------------------- Red Wolf */
  rule('crimson', 'BLOODLUST', 'every foe you kill while the Frenzy runs stretches it by another second and a half.', (f) => ({ life: 6,
    kill() { this.life += 1.5; f.frenzyUntil = (f.frenzyUntil || 0) + 1.5; f.speedBuffT = (f.speedBuffT || 0) + 1.5; const c = tc(f); Kn().fx.text(c.x, c.y - 130, '+1.5s', '#ff4d6a', 20, { dur: 0.8 }); },
    end() { f.frenzyUntil = 0; } }));

  /* ----------------------------------------------------------- Raven */
  rule('void', 'ERASURE', 'for 5s any foe you hit below a fifth of its health is wiped from existence (Great Spirits and tamers resist).', (f, X) => ({ life: 5,
    hit(t) {
      if (!alive(t) || t.kind === 'boss' || t.isPlayer || t.human || (t.ai && t.ai.rival) || t.hp > t.maxHp * 0.2) return;
      const c = tc(t);
      Kn().fx.text(c.x, c.y - 120, 'ERASED', '#c8a8ff', 26, { dur: 1 });
      S.vfx({ life: 0.45, draw(cx, e, u) {
        cx.fillStyle = '#05030c'; cx.beginPath(); cx.arc(c.x, c.y, 80 * (1 - u) * Math.min(1, u * 6), 0, TAU); cx.fill();
        cx.globalAlpha = 1 - u; S.ring(cx, c.x, c.y, 90 * (1 - u), X.col, 4, 1); cx.globalAlpha = 1;
      } });
      Kn().kill(t, f); Sfx.rift();
    } }));

  /* ----------------------------------------------------------- Kitsune */
  rule('arcane', 'TURNCOAT', 'for 6s the foes you hit are charmed for 3 seconds and fight for you (up to three at once; Great Spirits and tamers resist).', (f) => {
    const charmed = new Set();
    return { life: 6,
      hit(t) {
        if (!alive(t) || t.dummy || t.kind === 'boss' || t.isPlayer || t.human || (t.ai && t.ai.rival) || t.puppet || t.team !== 'enemy' || f.team !== 'player') return;
        for (const u of charmed) if (!u.puppet || !alive(u)) charmed.delete(u);
        if (charmed.size >= 3) return;
        t.team = 'player'; t.puppet = { t: 3, owner: f }; t.action = null; charmed.add(t);
        const c = tc(t); Kn().fx.text(c.x, c.y - 110, 'CHARMED', '#ff9ad8', 22, { dur: 0.9 }); Kn().fx.ring(c.x, c.y, '#ff9ad8', 90, 0.35, 5);
      },
      draw(c) { for (const t of charmed) if (t.puppet && alive(t)) { const h = t.pts[P.HEAD]; S.glow(c, '#ff9ad8', h.x, h.y - 30, 22, 0.7); } } };
  });

  /* ----------------------------------------------------------- Hare */
  rule('moon', 'MOONWALK', 'for 6s you move under moon gravity with an extra jump, and every hit you land in the air spikes the foe down for a third more damage.', (f, X) => {
    f.gMul = 0.45 * Kn().lowGrav(); f.maxJumps += 1;
    return { life: 6,
      hit(t, o, dmg) {
        if (f.root.grounded || !alive(t)) return;
        S.hitOne(f, t, gx(X, { dmg: dmg * 0.33, knock: 620, lift: 0, dirX: 0.2 * f.facing, dirY: 1, quiet: true }));
        const c = tc(t); Kn().fx.ring(c.x, c.y, '#e8f0ff', 60, 0.25, 4);
      },
      draw(c) { const fc = tc(f); for (let i = 0; i < 3; i++) { c.globalAlpha = 0.3; S.ring(c, fc.x, f.root.y + 6, 26 + i * 12 + Math.sin(this.t * 5 + i) * 3, '#e8f0ff', 2, 1); } c.globalAlpha = 1; },
      end() { f.gMul = Kn().lowGrav(); f.maxJumps = Math.max(1, f.maxJumps - 1); } };
  });

  /* ----------------------------------------------------------- Lion */
  rule('light', 'SPOTLIGHT', 'for 5s a burning sunbeam follows your aim across the arena, scorching and dazzling every foe it passes over.', (f, X) => {
    const c0 = tc(f); let bx = c0.x, tick = 0;
    return { life: 5,
      tick(dt) {
        const a = Kn().aim(f), t0 = a ? null : S.nearest(f, c0.x, c0.y);
        const tx = a ? a.x : t0 ? tc(t0).x : bx;
        bx += clamp(tx - bx, -950 * dt, 950 * dt);
        tick -= dt;
        if (tick <= 0) {
          tick = 0.22;
          S.hitSeg(f, bx, -600, bx, 1400, 46, gx(X, { dmg: 3.5, knock: 90, lift: 0.15, quiet: true, st: { burn: { dps: 4, dur: 1.5 }, confuse: 0.5 } }), new Set());
        }
      },
      draw(c) {
        const a = Math.min(1, this.t * 4, (this.life - this.t) * 3);
        for (const [w, al, col] of [[120, 0.12, X.col], [64, 0.22, '#fff2b0'], [20, 0.5, '#ffffff']]) { c.globalAlpha = al * a; c.fillStyle = col; c.fillRect(bx - w / 2, -800, w, 2400); }
        c.globalAlpha = 1;
        const isl = S.groundBelow(bx, -400, 2400);
        if (isl) S.glow(c, '#fff2b0', bx, isl.top, 90, 0.6 * a);
      } };
  });

  /* ----------------------------------------------------------- Panther */
  rule('shadow', 'BACKSTAB', 'for 6s hits from behind a foe cut twice, and every third hit you land blinks you behind your target.', (f, X) => {
    let n = 0;
    return { life: 6,
      hit(t, o, dmg) {
        if (!alive(t)) return;
        const c = tc(t);
        if (Math.sign(t.root.x - f.root.x) === t.facing) {
          S.hitOne(f, t, gx(X, { dmg, knock: 300, lift: 0.2, dirX: t.facing, quiet: true }));
          if (!(t.tagCd > 0)) { Kn().fx.text(c.x, c.y - 110, 'BACKSTAB', '#b89cff', 20, { dur: 0.7 }); t.tagCd = 0.4; }
        }
        if (++n % 3 === 0 && t.kind !== 'boss') {
          const x = t.root.x - t.facing * 70;
          Kn().fx.burst(tc(f).x, tc(f).y, '#2b2140', 14, 260);
          Kn().teleport(f, x, t.root.y - 10); f.facing = t.facing;
          Kn().fx.burst(x, t.root.y - 60, '#2b2140', 14, 260); Sfx.whoosh();
        }
      } };
  });

  /* ----------------------------------------------------------- Tortoise */
  rule('crystal', 'PRISM ARMOR', 'for 6s a crystal shell soaks up to a third of your health in damage; when it breaks or the time runs out it bursts, hitting everything near you with what it absorbed.', (f, X) => {
    const cap = f.maxHp * 0.33;
    f.shield = cap; f.shieldT = 6.2;
    let done = false;
    const burst = () => {
      if (done) return; done = true;
      const soaked = Math.max(0, cap - Math.max(0, f.shield)), c = tc(f);
      f.shield = 0; f.shieldT = 0;
      if (!f.alive) return;
      S.hitCircle(f, c.x, c.y, 250, gx(X, { dmg: 8 + soaked * 0.8, knock: 700, lift: 0.6, away: true }), new Set());
      Kn().fx.chunks(c.x, c.y, mixHex(X.col, '#ffffff', 0.4), 30, 620, 10); Kn().fx.ring(c.x, c.y, X.col, 260, 0.5, 10);
      Kn().shake(12); Sfx.boom(1);
      if (soaked > 1) Kn().fx.text(c.x, c.y - 140, 'SHATTER ' + Math.round(soaked), '#e8f6ff', 24, { dur: 1 });
    };
    return { life: 6,
      tick() { if (f.shield <= 0) { burst(); this.t = this.life; } },
      draw(c) {
        if (done) return;
        const fc = tc(f), k = clamp(f.shield / cap, 0, 1);
        c.globalAlpha = 0.18 + 0.2 * k; c.fillStyle = X.col;
        c.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.5, r = 74; c.lineTo(fc.x + Math.cos(a) * r, fc.y + Math.sin(a) * r * 1.25); } c.closePath(); c.fill();
        c.globalAlpha = 0.7; c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.stroke(); c.globalAlpha = 1;
      },
      end: burst };
  });

  /* ----------------------------------------------------------- Sky Whale */
  rule('gravity', 'ZERO-G', 'for 5s every foe floats as if underwater, and your hits fling them twice as far.', (f) => {
    const touched = new Set();
    const lift = () => { for (const t of S.foes(f)) if (!touched.has(t) && t.kind !== 'boss') { touched.add(t); t.gMul = 0.16; t.root.vy -= 120; t.root.grounded = false; t.root.plat = null; } };
    lift();
    return { life: 5,
      tick() { lift(); for (const t of touched) if (alive(t) && t.gMul > 0.2 && !(t.jugFloat > 0)) t.gMul = 0.16; },
      hit(t, o) { if (alive(t)) t.knock((Math.sign(o.dirX) || f.facing) * 300, -240, P.PELVIS, 0.4); },
      draw(c) { for (const t of touched) if (alive(t)) { const q = tc(t); c.globalAlpha = 0.3; S.ring(c, q.x, q.y, 50 + Math.sin(this.t * 4 + q.x) * 4, '#b8a8ff', 2, 1); } c.globalAlpha = 1; },
      end() { const g = Kn().lowGrav(); for (const t of touched) if (t.gMul < g) { t.gMul = g; t.jugFloat = 0; } } };
  });

  /* ----------------------------------------------------------- Bat */
  rule('echo', 'ECHOLOCATION', 'for 6s every hit you land rings out again twice, a beat apart, each echo softer than the last.', (f, X) => ({ life: 6,
    hit(t, o, dmg) {
      [[0.3, 0.45], [0.6, 0.25]].forEach(([at, k]) => S.after(at, () => {
        if (!alive(t) || !f.alive) return;
        const c = tc(t);
        S.hitOne(f, t, gx(X, { dmg: dmg * k, knock: 140, lift: 0.1, dirX: Math.sign(o.dirX) || f.facing, quiet: true }));
        S.vfx({ life: 0.3, draw(cx, e, u) { cx.globalAlpha = (1 - u) * k * 2; S.ring(cx, c.x, c.y, 20 + u * 80, X.col, 3, 1); S.ring(cx, c.x, c.y, 10 + u * 50, '#ffffff', 2, 1); cx.globalAlpha = 1; } });
      }));
    } }));

  /* ----------------------------------------------------------- Scarab */
  rule('midas', 'GOLD RUSH', 'for 6s the foes you hit turn to gold (they pay extra gems when they fall), every hit heals you a little, and every fourth hit spills a gem.', (f, X) => {
    let n = 0;
    return { life: 6,
      hit(t, o, dmg) {
        t.status.gilded = Math.max(t.status.gilded || 0, 4);
        Kn().heal(f, Math.max(0.5, dmg * 0.08));
        const c = tc(t);
        for (let i = 0; i < 4; i++) Kn().fx.add({ x: c.x, y: c.y, vx: (rnd() - 0.5) * 300, vy: -150 - rnd() * 250, g: 900, color: i % 2 ? '#ffd76a' : '#fff1a8', size: 4 + rnd() * 2, life: 0.6, drag: 0.3 });
        if (++n % 4 === 0 && f.isPlayer) Kn().gems(1, c.x, c.y - 60);
      } };
  });

  /* ----------------------------------------------------------- Owl */
  rule('time', 'TIME STOP', 'you alone move while time is stopped, and every hit you land piles up on the frozen foe until the clock restarts.', () => ({ life: 3 }));

  /* ----------------------------------------------------------- Dragon */
  rule('dragon', 'DRAGONFIRE', 'for 5s every basic attack also breathes a cone of fire that burns whatever it touches.', (f, X) => ({ life: 5,
    cast(mv) {
      if (mv.slot !== 'main') return;
      const h = f.hand(), a = f.aim, set = new Set();
      for (let i = 1; i <= 4; i++) {
        const r = 60 * i, x = h.x + Math.cos(a) * r, y = h.y + Math.sin(a) * r;
        S.hitCircle(f, x, y, 26 + i * 8, gx(X, { dmg: 3, knock: 160, lift: 0.2, dirX: Math.cos(a), dirY: Math.sin(a), quiet: true, st: { burn: { dps: 5, dur: 2.5 } } }), set);
      }
      for (let i = 0; i < 14; i++) {
        const sp = 380 + rnd() * 420, aa = a + (rnd() - 0.5) * 0.5;
        Kn().fx.add({ kind: 'cinder', x: h.x, y: h.y, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, color: ['#ff5a1f', '#ff9a3c', '#ffd27a'][i % 3], size: 6 + rnd() * 6, life: 0.4 + rnd() * 0.2, drag: 2.2, rot: rnd() * 1.6, vr: rnd() * 3 - 1.5, add: true });
      }
    } }));
})();
