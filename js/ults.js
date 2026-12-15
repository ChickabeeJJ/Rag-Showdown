'use strict';
/* =========================================================================
   Unleashes: the 25 ultimates.

   Each spirit's Unleash is one set piece built around one mechanic of its own,
   not a bigger version of its spells: ride the gryphon, sink foes in
   quicksand, orbit them around a whale, rewind time... The game summons the
   beast (Spells.manifest) and makes the caster untouchable for the opening;
   everything after that lives here.

   Shared pieces:
     grip(f, t, dur, x, y)  the engine's hold: t's centre follows H.x/H.y until
                            H.t runs out (or the caster falls), then lets go.
                            Players and Great Spirits are held for less.
     scene(f, o)            a timed entity that runs o.run(dt) each frame and
                            o.done() at the end; it stops if the caster falls.
   Every change a move makes to a fighter (holds, puppets, shields, statues,
   vanish) has a timer, so nothing outlives the Unleash.
   ========================================================================= */
const ULTS = (() => {
  const S = Spells, Kn = () => S.K;
  const alive = t => t && t.alive && !t.gone;
  // foes that resist the outright removal effects (banish, charm): Great Spirits, tamers, players, dummies
  const tough = t => t.kind === 'boss' || t.isPlayer || t.human || (t.ai && t.ai.rival) || t.dummy;
  const aimAt = (f, act) => { const a = Kn().aim(f); return a ? { x: a.x, y: a.y } : { x: act.tx, y: act.ty }; };
  const ez = u => 1 - Math.pow(1 - clamp(u, 0, 1), 3);
  const ezIn = u => clamp(u, 0, 1) ** 2;
  const fade = (t, life, a = 4, b = 3) => clamp(Math.min(t * a, (life - t) * b), 0, 1);
  const hot = col => mixHex(col, '#ffffff', 0.55);

  function grip(f, t, dur, x, y, o) {
    if (!alive(t)) return null;
    const c = t.center();
    const k = t.isPlayer || t.human ? 0.55 : t.kind === 'boss' ? 0.7 : 1;
    const H = Object.assign({ owner: f, t: dur * k, x: x != null ? x : c.x, y: y != null ? y : c.y, k: 12 }, o);
    t.hold = H;
    return H;
  }
  const held = (t, H) => alive(t) && t.hold === H;
  function letGo(t, H) { if (t && t.hold === H) t.hold = null; }

  function scene(f, o) {
    return S.add(Object.assign({ layer: 'front', owner: f, life: 3 }, o, {
      update(dt) {
        if (!f.alive || f.gone) { if (o.stop) o.stop.call(this); return false; }
        if (o.run) o.run.call(this, dt);
        if (this.dead) return false;
        if (this.t >= this.life) { if (o.done) o.done.call(this); return false; }
      },
      draw(c) { if (o.draw) o.draw.call(this, c, clamp(this.t / this.life, 0, 1)); },
    }));
  }
  // the centre height of a standing fighter above its feet, so a held foe can be placed by its feet
  const midOff = t => t.center().y - t.root.y;
  const arenaX = x => clamp(x, 90, W - 90);
  const groundY = (x, y) => { const g = S.groundBelow(x, y - 160, 900); return g ? g.top : null; };

  const D = {};
  function U(el, mv) { D[el] = mv; }

  /* =============================================================== GRYPHON */
  U('wind', {
    id: 'skyrider', name: 'Skyrider', pose: 'roar', windup: 0.35, active: 0.2, recover: 0.3,
    dmg: 36, knock: 1100, lift: 0.6,
    blurb: 'you ride the gryphon across the sky, dragging foes in its slipstream.',
    desc: 'Mount your gryphon and fly where you aim for three seconds. Foes you pass are caught in the slipstream and dragged along behind you, then flung the way you were flying.',
    svg: `<path d="M3 14c4-1 6-3 8-7 1 3 3 5 6 5-2 2-5 3-8 3z" ${IF}/><path d="M2 18h9M5 21h10" ${IS}/><path d="M17 7l4-3M18 10l4-1" ${IS}/>`,
    cast(f, mv, act, X) {
      const caught = new Map();
      let vx = f.facing * 500, vy = -200, tick = 0, dir = f.facing;
      const ME = grip(f, f, 3.4, null, null, { k: 18 });
      f.invuln = Math.max(f.invuln, 3.4);
      Sfx.whoosh(); Kn().shake(6);
      const trail = [];
      scene(f, { life: 3.2,
        run(dt) {
          if (f.hold !== ME) { this.t = this.life; return; }
          const c = f.center(), a = f.isPlayer ? aimAt(f, act) : (() => { const t = S.nearest(f, c.x, c.y, 1e9, caught); return t ? t.center() : { x: c.x + dir * 300, y: c.y }; })();
          const dx = a.x - c.x, dy = a.y - c.y, d = Math.hypot(dx, dy) || 1, sp = 820;
          vx = lerp(vx, d > 30 ? dx / d * sp : vx * 0.9, 1 - Math.exp(-4 * dt));
          vy = lerp(vy, d > 30 ? dy / d * sp : vy * 0.9, 1 - Math.exp(-4 * dt));
          if (Math.abs(vx) > 40) dir = Math.sign(vx);
          ME.x = clamp(c.x + vx * dt, 80, W - 80); ME.y = clamp(c.y + vy * dt, 90, H_MAX());
          f.facing = dir;
          trail.push({ x: c.x, y: c.y }); if (trail.length > 26) trail.shift();
          // the slipstream: anything near the gryphon is swept up and towed behind it
          for (const t of S.foesIn(f, c.x, c.y + 30, 175)) if (!caught.has(t) && caught.size < 6) {
            caught.set(t, { H: grip(f, t, 3.4), i: caught.size });
            const q = t.center(); Kn().fx.ring(q.x, q.y, X.col, 70, 0.25, 4); Sfx.whoosh();
          }
          let i = 0;
          for (const [t, C] of caught) {
            if (!held(t, C.H)) continue;
            const back = trail[Math.max(0, trail.length - 1 - (C.i + 1) * 4)] || c;
            C.H.x = back.x - dir * 20; C.H.y = back.y + 10 + Math.sin(this.t * 9 + i++) * 14;
          }
          tick -= dt;
          if (tick <= 0) { tick = 0.3; for (const [t] of caught) if (alive(t)) S.hitOne(f, t, X.o({ dmg: 4, knock: 0, lift: 0, quiet: true, brk: 0.4 })); }
        },
        done() { fling(); },
        stop() { fling(); },
        draw(c, u) {
          const fc = f.center(), a = fade(this.t, this.life, 6, 5);
          c.globalAlpha = a;
          for (let k = 1; k < trail.length; k++) {
            const p0 = trail[k - 1], p1 = trail[k];
            c.strokeStyle = rgba(k % 3 ? X.col : '#ffffff', 0.08 + k / trail.length * 0.35); c.lineWidth = 2 + k * 0.5;
            c.beginPath(); c.moveTo(p0.x, p0.y - 40 + (k % 2) * 60); c.lineTo(p1.x, p1.y - 40 + (k % 2) * 60); c.stroke();
          }
          KA.bird(c, fc.x, fc.y + 44, dir, 120, X.col, this.t);
          c.globalAlpha = 1;
          for (const [t, C] of caught) if (held(t, C.H)) { const q = t.center(); S.ring(c, q.x, q.y, 38 + Math.sin(this.t * 14) * 4, rgba(X.col, 0.6), 3, a); }
        } });
      function fling() {
        letGo(f, ME); f.root.vy = -260; f.invuln = Math.max(f.invuln, 0.4);
        for (const [t, C] of caught) {
          letGo(t, C.H);
          if (alive(t)) S.hitOne(f, t, X.o({ dirX: dir, dirY: -0.35 }));
        }
        if (caught.size) { const c = f.center(); Kn().shake(12); Sfx.boom(1.1); Kn().fx.ring(c.x, c.y, X.col, 240, 0.4, 8); }
        caught.clear();
      }
    },
  });
  const H_MAX = () => H - 170;

  /* =============================================================== PHOENIX */
  U('fire', {
    id: 'pyre_egg', name: 'Pyre Egg', pose: 'summon', windup: 0.35, active: 0.2, recover: 0.4,
    dmg: 26, knock: 900, lift: 0.9,
    blurb: 'you burn down into an egg of fire that hatches harder the closer you are to death.',
    desc: 'Curl into an egg of flame that draws foes in, then hatch in a fire nova. The nova hits harder the more health you have lost, and you heal for every foe it burns.',
    svg: `<path d="M12 3c4 0 6 6 6 10a6 6 0 0 1-12 0c0-4 2-10 6-10z" ${IF}/><path d="M9 13l2 2 1-3 2 3 1-2" ${IS} stroke="rgba(0,0,0,.45)"/><path d="M2 8l3 1M22 8l-3 1M4 3l2 3M20 3l-2 3" ${IS}/>`,
    cast(f, mv, act, X) {
      const c0 = f.center(), ME = grip(f, f, 1.1, c0.x, c0.y - 20, { k: 6 });
      f.invuln = Math.max(f.invuln, 1.3);
      Sfx.charge();
      scene(f, { life: 1.05, layer: 'front',
        run(dt) { const c = f.center(); for (const t of S.foesIn(f, c.x, c.y, 520)) S.pull(t, c.x, c.y, 380); },
        done() {
          letGo(f, ME);
          const c = f.center(), miss = 1 - clamp(f.hp / f.maxHp, 0, 1);
          const hitN = S.hitCircle(f, c.x, c.y, 430, X.o({ dmg: mv.dmg * (1 + miss * 1.6), away: true, st: { burn: { dps: 5, dur: 3 } } }), new Set()).length;
          if (hitN) { Kn().heal(f, f.maxHp * Math.min(0.4, 0.1 * hitN)); const fc = f.center(); Kn().fx.text(fc.x, fc.y - 120, 'REBORN', '#ffd36b', 26, { dur: 1 }); Sfx.heal(); }
          S.after(0.25, () => { if (f.alive) S.hitCircle(f, c.x, c.y, 560, X.o({ dmg: 8, knock: 400, lift: 0.4, away: true, quiet: true }), new Set()); });
          Kn().shake(20); Sfx.boom(1.6); Kn().fx.ring(c.x, c.y, '#ffd36b', 440, 0.55, 14); Kn().fx.ring(c.x, c.y, X.col, 560, 0.8, 8);
          Kn().fx.chunks(c.x, c.y, '#ffe9b0', 16, 600, 8);
          KA.scatter(c.x, c.y, '#ffb347', 30, 700, 'ember', 8);
          S.vfx({ life: 0.75, draw(cx, e, u) { const rr = 70 + ez(Math.min(1, u * 1.6)) * 300, a = 1 - u; for (let k = 0; k < 14; k++) { const an = k / 14 * TAU; S.fire(cx, c.x + Math.cos(an) * rr, c.y + Math.sin(an) * rr * 0.75, { ang: an, h: 130 * (1 - u * 0.7), w: 46, n: 3, t: e.t, seed: k * 3, licks: 1, a, glow: k % 2 === 0 }); } } });
          S.vfx({ life: 0.9, draw(cx, e, u) { cx.globalCompositeOperation = 'lighter'; for (const s of [-1, 1]) for (let i = 0; i < 7; i++) S.feather(cx, c.x + s * (40 + i * 26) * ez(u * 2), c.y - 30 - i * 12 * ez(u * 2), -Math.PI / 2 + s * (0.5 + i * 0.16), 120 - i * 8, rgba(i % 2 ? '#ffd36b' : X.col, 0.7 * (1 - u)), 0.3); cx.globalCompositeOperation = 'source-over'; } });
        },
        stop() { letGo(f, ME); },
        draw(c, u) {
          const fc = f.center(), r = 70 + Math.sin(this.t * 22) * 3 * u, crack = u > 0.55;
          S.glow(c, '#ff8a3d', fc.x, fc.y, 190 + u * 80, 0.5 + u * 0.4);
          // a shell of roaring flame wraps the egg and grows fiercer as it nears hatching
          S.fire(c, fc.x, fc.y + r * 0.7, { h: r * (2.1 + u * 0.9), w: r * 1.2, n: 7, t: this.t, seed: 2, licks: 5 });
          c.save(); c.translate(fc.x, fc.y);
          c.fillStyle = rgba('#c8300f', 0.9); c.beginPath(); c.ellipse(0, 0, r * 0.84, r * 1.1, 0, 0, TAU); c.fill();
          c.fillStyle = rgba('#ff8a2a', 0.95); c.beginPath(); c.ellipse(-r * 0.05, -r * 0.04, r * 0.72, r * 0.98, 0, 0, TAU); c.fill();
          c.fillStyle = rgba('#ffc65a', 0.75 + u * 0.2); c.beginPath(); c.ellipse(-r * 0.12, -r * 0.12, r * 0.5, r * 0.72, 0, 0, TAU); c.fill();
          c.fillStyle = rgba('#fff2c0', 0.45 + u * 0.4); c.beginPath(); c.ellipse(-r * 0.26, -r * 0.36, r * 0.2, r * 0.32, -0.3, 0, TAU); c.fill();
          if (crack) {
            const k = (u - 0.55) / 0.45;
            c.globalCompositeOperation = 'lighter'; c.strokeStyle = '#fff8e0'; c.lineWidth = 2 + k * 3; c.lineJoin = 'miter';
            c.beginPath(); c.moveTo(-r * 0.78, -2); for (let i = 1; i <= 6; i++) c.lineTo(-r * 0.78 + i * r * 0.26, (i % 2 ? -12 : 9) * (0.5 + k));
            c.moveTo(r * 0.02, -6); c.lineTo(r * 0.1, -r * 0.4 * k); c.lineTo(-r * 0.05, -r * 0.7 * k); c.stroke();
            c.globalCompositeOperation = 'source-over';
          }
          c.restore();
          // embers spiral inward, feeding the egg
          for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + this.t * 2, q = (this.t * 1.4 + i * 0.083) % 1, rr = 280 * (1 - q); c.fillStyle = rgba(q > 0.6 ? '#fff0b0' : '#ffb347', 0.85); c.fillRect(fc.x + Math.cos(a) * rr - 3, fc.y + Math.sin(a) * rr * 0.7 - 3, 6, 6); }
        } });
    },
  });

  /* =============================================================== KRAKEN */
  U('water', {
    id: 'tentacle_crush', name: 'Tentacle Crush', pose: 'summon', windup: 0.4, active: 0.2, recover: 0.4,
    dmg: 38, knock: 900, lift: 0.5,
    blurb: 'tentacles seize every foe and smash them together.',
    desc: 'A tentacle bursts up under each of the six foes nearest your aim, hoists it into the air and slams them all together at your aim point. Every other foe in the pile adds to the crash.',
    svg: `<path d="M4 21c0-5 5-7 8-10M20 21c0-5-5-7-8-10" ${IS} stroke-width="2.8"/><circle cx="12" cy="9" r="3.5" ${IF}/><path d="M9 4l1.5 2M15 4l-1.5 2M12 2v2.5" ${IS}/>`,
    cast(f, mv, act, X) {
      const A = aimAt(f, act); A.x = arenaX(A.x); A.y = clamp(A.y, 160, H - 220);
      const list = S.foes(f).map(t => ({ t, d: dist(t.center().x, t.center().y, A.x, A.y) })).filter(o => o.d < 1100).sort((a, b) => a.d - b.d).slice(0, 6);
      const arms = list.map(({ t }, i) => {
        const c = t.center(), gx = c.x, gy = groundY(c.x, t.root.y) ?? (t.root.y + 10);
        return { t, gx, gy, H: grip(f, t, 2.2, c.x, c.y, { k: 9 }), off: { x: (i % 3 - 1) * 34, y: (Math.floor(i / 3) - 0.5) * 40 }, sx: c.x, sy: c.y };
      });
      Sfx.splash(); Kn().tint('#06243a', 0.3, 1.8);
      for (const a of arms) Kn().fx.burst(a.gx, a.gy, X.col, 12, 260, { kind: 'drop', add: false, g: 1200 });
      let crashed = false;
      scene(f, { life: 2.0,
        run() {
          const u = this.t;
          for (const a of arms) {
            if (!held(a.t, a.H)) continue;
            if (u < 0.55) { a.H.x = a.sx; a.H.y = a.sy - ez(u / 0.55) * 170; }
            else if (u < 1.15) { const k = ezIn((u - 0.55) / 0.6); a.H.x = lerp(a.sx, A.x + a.off.x, k); a.H.y = lerp(a.sy - 170, A.y + a.off.y, k) - Math.sin(k * Math.PI) * 120; }
            else { a.H.x = A.x + a.off.x * 0.5; a.H.y = A.y + a.off.y * 0.5; }
          }
          if (u >= 1.15 && !crashed) {
            crashed = true;
            const pile = arms.filter(a => alive(a.t));
            for (const a of pile) { letGo(a.t, a.H); S.hitOne(f, a.t, X.o({ dmg: mv.dmg + 11 * (pile.length - 1), dirX: Math.sign(a.off.x) || (Math.random() < 0.5 ? -1 : 1), dirY: -0.6, st: { soak: 3 } })); }
            Kn().shake(22); Kn().hitstop(0.08); Sfx.boom(1.6); Sfx.splash();
            Kn().fx.ring(A.x, A.y, X.col, 260, 0.5, 12); Kn().fx.burst(A.x, A.y, X.col, 40, 700, { kind: 'drop', add: false, g: 1200 });
            if (pile.length > 1) Kn().fx.text(A.x, A.y - 140, 'CRUSH x' + pile.length, hot(X.col), 28, { dur: 1 });
          }
        },
        stop() { for (const a of arms) letGo(a.t, a.H); },
        draw(c) {
          const a0 = fade(this.t, this.life, 5, 3);
          for (const a of arms) {
            const live = held(a.t, a.H), q = live ? a.t.center() : { x: A.x, y: A.y };
            const tipX = crashed ? lerp(q.x, a.gx, ez((this.t - 1.15) / 0.8)) : q.x, tipY = crashed ? lerp(q.y, a.gy, ez((this.t - 1.15) / 0.8)) : q.y;
            const pts = S.limb(c, a.gx, a.gy + 10, tipX, tipY + 10, 46, 12, rgba(X.deep, 0.92 * a0), 26, this.t * 7 + a.gx);
            c.fillStyle = rgba('#ffffff', 0.5 * a0);
            for (let k = 2; k < pts.length - 2; k += 2) { c.beginPath(); c.arc(pts[k][0] + 8, pts[k][1], 4, 0, TAU); c.fill(); }
            if (live) S.ring(c, q.x, q.y, 34, rgba(X.col, 0.8), 4, a0);
          }
          if (!crashed) { S.ring(c, A.x, A.y, 60 + Math.sin(this.t * 10) * 6, X.col, 3, 0.6); S.glow(c, X.col, A.x, A.y, 90, 0.4); }
        } });
    },
  });

  /* =============================================================== SCORPION */
  U('sand', {
    id: 'quicksand', name: 'Quicksand', pose: 'summon', windup: 0.4, active: 0.2, recover: 0.4,
    dmg: 16, knock: 700, lift: 1.1,
    blurb: 'the ground turns to quicksand and the tail strikes whoever sinks deepest.',
    desc: 'The ground under your aim turns to quicksand for three seconds. Foes caught in it sink deeper every moment, the tail strikes whoever is deepest, and anyone fully sunk at the end is crushed and spat out.',
    svg: `<path d="M2 15c3 2 6 2 10 0s7-2 10 0" ${IS}/><path d="M4 19c3 1.5 5 1.5 8 0s5-1.5 8 0" ${IS}/><path d="M12 13c0-5 3-9 7-9-1 2-1 4 1 5-3 0-5 1-6 4z" ${IF}/>`,
    cast(f, mv, act, X) {
      const A = aimAt(f, act), x = arenaX(A.x), g = groundY(x, A.y) ?? groundY(f.root.x, f.root.y) ?? f.root.y, R = 300;
      const sunk = new Map();
      const strikes = [];
      let beat = 0.5;
      Sfx.rumble(); Kn().shake(8);
      scene(f, { life: 3.0, layer: 'back',
        run(dt) {
          for (const t of S.foes(f)) {
            if (sunk.has(t)) continue;
            const c = t.center();
            if (Math.abs(c.x - x) < R && c.y > g - 220 && c.y < g + 40) sunk.set(t, { H: grip(f, t, 3.2 - this.t, c.x, c.y, { k: 10 }), d: 0, off: midOff(t), x: c.x });
          }
          for (const [t, s] of sunk) {
            if (!held(t, s.H)) continue;
            s.d = Math.min(95, s.d + dt * 34);
            s.x = lerp(s.x, x, 1 - Math.exp(-0.6 * dt));   // the pit swirls them toward its middle
            s.H.x = s.x; s.H.y = g + s.off + s.d;
          }
          beat -= dt;
          if (beat <= 0) {
            beat = 0.7;
            let deep = null; for (const [t, s] of sunk) if (held(t, s.H) && (!deep || s.d > sunk.get(deep).d)) deep = t;
            if (deep) { strikes.push({ t: 0, x: deep.center().x, y: deep.center().y }); S.hitOne(f, deep, X.o({ dmg: 12, knock: 0, lift: 0, st: { poison: { dps: 3, dur: 3 } } })); Sfx.impact(); Kn().shake(5); }
          }
          for (const s of strikes) s.t += dt;
        },
        done() {
          for (const [t, s] of sunk) {
            letGo(t, s.H);
            if (!alive(t)) continue;
            const full = s.d > 80;
            S.hitOne(f, t, X.o({ dmg: full ? 34 : 14, dirX: Math.sign(t.center().x - x) * 0.3, dirY: -1 }));
            if (full) { const q = t.center(); Kn().fx.text(q.x, q.y - 110, 'CRUSHED', '#ffe2a0', 22, { dur: 0.8 }); }
          }
          Kn().shake(16); Sfx.boom(1.3); Kn().fx.burst(x, g, '#e8c27a', 40, 640, { kind: 'drop', add: false, g: 1300 });
        },
        stop() { for (const [t, s] of sunk) letGo(t, s.H); },
        draw(c, u) {
          const a = fade(this.t, this.life, 4, 4);
          c.save(); c.translate(x, g); c.scale(1, 0.22);
          for (let i = 0; i < 6; i++) {
            const r = R * (1 - i * 0.15), sp = this.t * (1.5 + i * 0.6);
            c.strokeStyle = rgba(i % 2 ? '#c99a4a' : '#f2d28b', 0.7 * a); c.lineWidth = 14 - i;
            c.beginPath(); c.arc(0, 0, r, sp, sp + Math.PI * 1.3); c.stroke();
          }
          c.fillStyle = rgba('#5a3d1a', 0.55 * a); c.beginPath(); c.arc(0, 0, R * 0.32, 0, TAU); c.fill();
          c.restore();
          // sand closing over the sinking: a mound in front of each held foe
          for (const [t, s] of sunk) if (held(t, s.H)) { const q = t.center(); c.fillStyle = rgba('#d9b26a', 0.95 * a); c.beginPath(); c.ellipse(q.x, g + 4, 46, 10 + s.d * 0.55, 0, Math.PI, TAU); c.fill(); }
          for (const s of strikes) if (s.t < 0.4) {
            const k = s.t / 0.4, tx = x + (s.x > x ? -1 : 1) * R * 0.9;
            const pts = S.limb(c, tx, g, lerp(tx, s.x, ez(k * 2)), lerp(g - 260, s.y, ez(k * 2)), 30, 8, rgba('#7a4a1c', 0.95 * (1 - k)), 30, 1);
            const tip = pts[pts.length - 1]; S.glow(c, '#b8ff6a', tip[0], tip[1], 40, 0.6 * (1 - k));
          }
        } });
    },
  });

  /* =============================================================== BEHEMOTH */
  U('earth', {
    id: 'tectonic_slam', name: 'Tectonic Slam', pose: 'roar', windup: 0.4, active: 0.2, recover: 0.4,
    dmg: 15, knock: 820, lift: 1.4,
    blurb: 'three stomps that launch foes off the ground and spike them back down.',
    desc: 'The Behemoth stamps three times and the shock runs through every island. Foes on the ground are launched straight up, foes in the air are spiked back down, so the stomps juggle the whole arena.',
    svg: `<path d="M3 20h18" ${IS}/><path d="M6 20l2-4 2 2 2-5 2 4 2-2 2 5" ${IS}/><rect x="8" y="3" width="8" height="7" rx="2" ${IF}/><path d="M12 10v3" ${IS}/>`,
    cast(f, mv, act, X) {
      const stomps = [0.15, 0.75, 1.35];
      const cracks = [];
      stomps.forEach((at, n) => S.after(at, () => {
        if (!f.alive) return;
        const big = n === 2;
        for (const t of S.foes(f)) {
          const c = t.center(), air = !t.root.grounded;
          S.hitOne(f, t, X.o(air
            ? { dmg: mv.dmg * (big ? 1.6 : 1.1), knock: 1100, lift: 0, dirX: 0.15 * (Math.sign(c.x - f.root.x) || 1), dirY: 1 }
            : { dmg: mv.dmg * (big ? 1.5 : 1), knock: big ? 1000 : 820, lift: 1.4, dirX: 0.1 * (Math.sign(c.x - f.root.x) || 1), dirY: -1 }));
          const gy = groundY(c.x, t.root.y);
          if (gy != null) cracks.push({ x: c.x, y: gy, t: 0, s: rand(0.8, 1.2) });
        }
        const fc = f.center();
        cracks.push({ x: fc.x, y: f.root.y, t: 0, s: 1.6 });
        Kn().shake(big ? 26 : 14); Sfx.boom(big ? 1.8 : 1.1); Sfx.rumble();
        Kn().fx.ring(fc.x, f.root.y, X.col, big ? 520 : 340, 0.5, big ? 14 : 9);
        for (const isl of Kn().islands()) Kn().fx.burst(rand(isl.left + 20, isl.right - 20), isl.top, '#b89a6a', 6, 300, { kind: 'drop', add: false, g: 1400 });
      }));
      scene(f, { life: 2.1, layer: 'back',
        run(dt) { for (const k of cracks) k.t += dt; },
        draw(c) {
          const fc = f.center(), a = fade(this.t, this.life, 6, 3);
          // the Behemoth rears up between stomps and slams down on each beat
          let lift = 0; for (const at of stomps) { const d = this.t - at; if (d > -0.3 && d < 0) lift = Math.max(lift, ez((d + 0.3) / 0.3)); }
          c.globalAlpha = 0.55 * a;
          c.save(); c.translate(fc.x - f.facing * 40, f.root.y); c.rotate(-f.facing * lift * 0.35);
          KA.beast(c, 0, 0, f.facing, 300, X.deep, this.t * 0.2, 'behemoth');
          c.restore(); c.globalAlpha = 1;
          for (const k of cracks) {
            if (k.t > 1.2) continue;
            const al = 1 - k.t / 1.2;
            c.strokeStyle = rgba('#2a1a0c', al); c.lineWidth = 4;
            for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(k.x, k.y); c.lineTo(k.x + i * 22 * k.s, k.y + 8 + Math.abs(i) * 3); c.lineTo(k.x + i * 40 * k.s, k.y + 4); c.stroke(); }
            c.fillStyle = rgba(X.col, 0.7 * al);
            for (let i = 0; i < 4; i++) { const ox = (i - 1.5) * 26 * k.s; c.beginPath(); c.moveTo(k.x + ox - 10, k.y); c.lineTo(k.x + ox, k.y - (40 + i * 7) * ez(k.t * 5) * k.s); c.lineTo(k.x + ox + 10, k.y); c.fill(); }
          }
        } });
    },
  });

  /* =============================================================== FROST WOLF */
  U('frost', {
    id: 'avalanche', name: 'Avalanche', pose: 'roar', windup: 0.4, active: 0.2, recover: 0.4,
    dmg: 18, knock: 1000, lift: 0.8,
    blurb: 'an avalanche rolls every foe into one snowball and smashes it.',
    desc: 'A wall of snow thunders across the arena from behind you, rolling every foe it reaches into one growing snowball. When it smashes into the far side, everyone inside takes more damage for every foe packed in with them.',
    svg: `<circle cx="15" cy="14" r="6" ${IF}/><path d="M2 20c2-6 4-9 7-11M5 21c1-3 2-5 4-6" ${IS}/><path d="M13 12l2 2M17 12l-2 4" ${IS} stroke="rgba(0,0,0,.35)"/>`,
    cast(f, mv, act, X) {
      const dir = f.isPlayer ? (aimAt(f, act).x >= f.root.x ? 1 : -1) : (act.tx >= f.root.x ? 1 : -1);
      const y0 = clamp(f.center().y, 200, H - 200);
      const ball = { x: dir > 0 ? 40 : W - 40, y: y0, r: 50, rot: 0, n: 0 };
      const caught = new Map();
      let tick = 0.25, smashed = false;
      Sfx.rumble(); Kn().shake(10); Sfx.freeze();
      scene(f, { life: 2.9, layer: 'front',
        run(dt) {
          if (smashed) return;
          ball.x += dir * 760 * dt; ball.rot += dir * dt * 7;
          ball.r = 55 + caught.size * 24;
          for (const t of S.foes(f)) {
            if (caught.has(t)) continue;
            const c = t.center();
            if (Math.abs(c.x - ball.x) < ball.r + 50) { caught.set(t, { H: grip(f, t, 3, c.x, c.y, { k: 14 }), a: rand(0, TAU) }); Sfx.thud(); Kn().fx.burst(c.x, c.y, '#ffffff', 10, 260); }
          }
          for (const [t, C] of caught) if (held(t, C.H)) { const a = C.a + ball.rot; C.H.x = ball.x + Math.cos(a) * ball.r * 0.45; C.H.y = ball.y + Math.sin(a) * ball.r * 0.45; }
          tick -= dt;
          if (tick <= 0) { tick = 0.3; for (const [t] of caught) if (alive(t)) S.hitOne(f, t, X.o({ dmg: 2, knock: 0, lift: 0, quiet: true, st: { chill: 2 } })); }
          if ((dir > 0 && ball.x > W - 60) || (dir < 0 && ball.x < 60) || this.t > 2.4) smash();
        },
        done() { smash(); },
        stop() { for (const [t, C] of caught) letGo(t, C.H); },
        draw(c) {
          const a = fade(this.t, this.life, 6, 4);
          if (!smashed) {
            // the wall of snow behind the ball
            const back = ball.x - dir * 40, gr = c.createLinearGradient(back - dir * 260, 0, back, 0);
            gr.addColorStop(0, 'rgba(230,244,255,0)'); gr.addColorStop(1, rgba('#eaf6ff', 0.8 * a));
            c.fillStyle = gr; c.fillRect(Math.min(back, back - dir * 260), 0, 260, H);
            for (let i = 0; i < 8; i++) { const yy = (i / 8) * H + Math.sin(this.t * 6 + i) * 20; c.fillStyle = rgba('#ffffff', 0.7 * a); c.beginPath(); c.arc(back + dir * 10, yy, 40 + (i % 3) * 14, 0, TAU); c.fill(); }
            c.save(); c.translate(ball.x, ball.y); c.rotate(ball.rot);
            c.fillStyle = rgba('#f4fbff', 0.92 * a); c.beginPath(); c.arc(0, 0, ball.r, 0, TAU); c.fill();
            c.strokeStyle = rgba('#a9d4f2', 0.9 * a); c.lineWidth = 5;
            for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(0, 0, ball.r * (0.45 + i * 0.18), i, i + 2.2); c.stroke(); }
            c.restore();
            S.glow(c, X.col, ball.x, ball.y, ball.r * 1.6, 0.25 * a);
          }
        } });
      function smash() {
        if (smashed) return; smashed = true;
        const n = caught.size;
        for (const [t, C] of caught) { letGo(t, C.H); if (alive(t)) S.hitOne(f, t, X.o({ dmg: mv.dmg + 11 * n, dirX: -dir * 0.6, dirY: -0.8, st: { freeze: 0.8 } })); }
        Kn().shake(20); Sfx.boom(1.5); Sfx.freeze();
        Kn().fx.ring(ball.x, ball.y, '#eaf6ff', 260 + n * 30, 0.5, 12); Kn().fx.chunks(ball.x, ball.y, '#eaf6ff', 26, 640, 10);
        if (n > 1) Kn().fx.text(ball.x, ball.y - ball.r - 50, 'AVALANCHE x' + n, '#eaf6ff', 26, { dur: 1 });
      }
    },
  });

  /* =============================================================== THUNDERBIRD */
  U('lightning', {
    id: 'storm_web', name: 'Storm Web', pose: 'summon', windup: 0.35, active: 0.2, recover: 0.4,
    dmg: 10, knock: 600, lift: 0.5,
    blurb: 'lightning webs every foe together; the more links, the bigger the blast.',
    desc: 'Lightning tethers every foe to its two nearest neighbours and to you, holding them in place. After a short charge the web discharges: each foe takes damage for every link it holds, so a crowd fries itself.',
    svg: `<circle cx="5" cy="6" r="2.2" ${IF}/><circle cx="19" cy="7" r="2.2" ${IF}/><circle cx="12" cy="19" r="2.2" ${IF}/><path d="M5 6l14 1-7 12z" ${IS}/><path d="M11 9l-2 4h3l-2 4" ${IS}/>`,
    cast(f, mv, act, X) {
      const nodes = [f].concat(S.foes(f).sort((a, b) => dist(a.root.x, a.root.y, f.root.x, f.root.y) - dist(b.root.x, b.root.y, f.root.x, f.root.y)).slice(0, 8));
      const holds = new Map(), edges = [], key = (a, b) => [a, b].sort((p, q) => nodes.indexOf(p) - nodes.indexOf(q)).map(o => nodes.indexOf(o)).join('-');
      const seen = new Set();
      const link = (a, b) => { const k = key(a, b); if (a === b || seen.has(k)) return; seen.add(k); edges.push([a, b]); };
      for (const t of nodes.slice(1)) {
        holds.set(t, grip(f, t, 1.4));
        link(t, f);
        const c = t.center();
        nodes.slice(1).filter(o => o !== t).sort((a, b) => dist(a.center().x, a.center().y, c.x, c.y) - dist(b.center().x, b.center().y, c.x, c.y)).slice(0, 2).forEach(o => link(t, o));
      }
      const deg = t => edges.reduce((n, [a, b]) => n + (a === t || b === t ? 1 : 0), 0);
      Sfx.zap(); Kn().tint('#0a1030', 0.35, 1.6);
      let fired = 0;
      scene(f, { life: 1.6,
        run() {
          if (fired === 0 && this.t >= 0.8) { fired = 1; discharge(1); }
          if (fired === 1 && this.t >= 1.3) { fired = 2; discharge(0.45); }
        },
        stop() { for (const [t, Hh] of holds) letGo(t, Hh); },
        draw(c) {
          const charging = this.t < 0.8, a = fade(this.t, this.life, 6, 3);
          for (const [p, q] of edges) {
            if (!alive(p) || !alive(q)) continue;
            const A = p.center(), B = q.center();
            if (charging) { c.globalAlpha = (0.3 + 0.5 * (Math.floor(this.t * 30) % 2)) * a; S.bolt2d(c, A.x, A.y, B.x, B.y, X.col, 2, 12); }
            else if (this.t < 1.0 || (this.t > 1.3 && this.t < 1.45)) { c.globalAlpha = a; S.bolt2d(c, A.x, A.y, B.x, B.y, '#ffffff', 6, 26); S.bolt2d(c, A.x, A.y, B.x, B.y, X.col, 3, 30); }
          }
          c.globalAlpha = 1;
          for (const t of nodes.slice(1)) if (alive(t)) { const q = t.center(), n = deg(t); S.glow(c, X.col, q.x, q.y, 40 + n * 14, charging ? 0.3 + this.t : 0.4 * a); }
          if (charging) { const fc = f.center(); KA.bird(c, fc.x, fc.y - 200, f.facing, 150, X.col, this.t); }
        } });
      function discharge(k) {
        for (const t of nodes.slice(1)) {
          if (!alive(t)) continue;
          const n = deg(t);
          if (k === 1) letGo(t, holds.get(t));
          S.hitOne(f, t, X.o({ dmg: (8 + mv.dmg * n) * k, dirX: Math.sign(t.center().x - f.root.x) || 1, dirY: -0.5, st: { shock: 2 }, quiet: k < 1 }));
          const q = t.center(); if (k === 1 && n > 1) Kn().fx.text(q.x, q.y - 100, n + ' LINKS', '#f6f0a0', 20, { dur: 0.8 });
        }
        Kn().shake(k === 1 ? 20 : 8); Sfx.thunder(); Kn().hitstop(0.06 * k);
      }
    },
  });

  /* =============================================================== STAG */
  U('nature', {
    id: 'overgrowth', name: 'Overgrowth', pose: 'summon', windup: 0.4, active: 0.2, recover: 0.4,
    dmg: 44, knock: 700, lift: 1.0,
    blurb: 'vines race across every island, cocoon foes and burst into healing petals.',
    desc: 'Vines race out from your feet along every island. Foes on the ground are wrapped in cocoons that burst into bloom, and every bloom leaves a healing petal you collect by touching it.',
    svg: `<path d="M3 20c4 0 6-3 9-3s5 3 9 3" ${IS}/><path d="M7 18c0-5 2-8 5-10M17 18c0-4-2-7-5-10" ${IS}/><path d="M12 8c-2-3-1-6 2-6 0 3-1 5-2 6z" ${IF}/>`,
    cast(f, mv, act, X) {
      const ox = f.root.x, cocoons = new Map(), petals = [];
      let R = 0;
      Sfx.thorns(); Kn().shake(6);
      scene(f, { life: 2.4, layer: 'back',
        run(dt) {
          R = Math.min(1800, R + dt * 1100);
          for (const t of S.foes(f)) {
            if (cocoons.has(t) || Math.abs(t.root.x - ox) > R) continue;
            const gy = groundY(t.root.x, t.root.y);
            if (gy == null || t.root.y < gy - 60) continue;   // only what stands on the ground
            const c = t.center();
            cocoons.set(t, { H: grip(f, t, 1.1, c.x, c.y), t: 0 });
            Sfx.thorns();
          }
          for (const [t, C] of cocoons) {
            C.t += dt;
            if (C.t >= 1.0 && !C.burst) {
              C.burst = true; letGo(t, C.H);
              const q = alive(t) ? t.center() : null;
              if (q) {
                S.hitOne(f, t, X.o({ dirX: 0, dirY: -1, st: { root: 1 } }));
                Kn().fx.burst(q.x, q.y, '#ff9ad8', 16, 380); KA.scatter(q.x, q.y, X.col, 10, 300, 'leaf', 8);
                petals.push({ x: q.x, y: q.y - 20, t: 0, got: false });
              }
            }
          }
          const fc = f.center();
          for (const p of petals) {
            if (p.got) continue;
            p.t += dt; p.y += Math.sin(p.t * 3) * 0.4;
            if (dist(p.x, p.y, fc.x, fc.y) < 80 || (!f.isPlayer && p.t > 0.6)) { p.got = true; Kn().heal(f, f.maxHp * 0.06); Kn().fx.ring(fc.x, fc.y, '#9dff9a', 70, 0.3, 5); Sfx.heal(); }
          }
          if (this.t > 2.3) for (const p of petals) if (!p.got) p.keep = true;
        },
        done() { const left = petals.filter(p => !p.got); if (left.length) lingerPetals(f, left); },
        stop() { for (const [t, C] of cocoons) letGo(t, C.H); },
        draw(c) {
          const a = fade(this.t, this.life, 6, 2);
          for (const isl of Kn().islands()) {
            const l = Math.max(isl.left, ox - R), r = Math.min(isl.right, ox + R);
            if (r <= l) continue;
            c.strokeStyle = rgba(X.deep, 0.9 * a); c.lineWidth = 6;
            c.beginPath(); for (let x = l; x <= r; x += 12) { const y = isl.top - 3 + Math.sin(x * 0.08) * 3; x === l ? c.moveTo(x, y) : c.lineTo(x, y); } c.stroke();
            c.fillStyle = rgba(X.col, 0.9 * a);
            for (let x = l + 8; x < r; x += 26) { c.beginPath(); c.ellipse(x, isl.top - 7, 6, 3, -0.6, 0, TAU); c.fill(); }
          }
          for (const [t, C] of cocoons) if (!C.burst && alive(t)) {
            const q = t.center(), k = ez(C.t / 0.3);
            c.fillStyle = rgba(X.deep, 0.85); c.beginPath(); c.ellipse(q.x, q.y, 36 * k, 66 * k, 0, 0, TAU); c.fill();
            c.strokeStyle = rgba(X.col, 0.9); c.lineWidth = 3;
            for (let i = 0; i < 5; i++) { c.beginPath(); c.ellipse(q.x, q.y - 40 + i * 20, 36 * k, 8, Math.sin(i + C.t * 3) * 0.3, 0, TAU); c.stroke(); }
            if (C.t > 0.7) S.glow(c, '#ff9ad8', q.x, q.y, 60 + (C.t - 0.7) * 120, 0.7);
          }
          for (const p of petals) if (!p.got) drawPetal(c, p);
        } });
    },
  });
  function drawPetal(c, p) {
    S.glow(c, '#9dff9a', p.x, p.y, 34, 0.5);
    c.save(); c.translate(p.x, p.y); c.rotate(Math.sin(p.t * 2) * 0.5);
    for (let i = 0; i < 5; i++) { c.rotate(TAU / 5); c.fillStyle = '#ffc2e6'; c.beginPath(); c.ellipse(0, -8, 5, 9, 0, 0, TAU); c.fill(); }
    c.fillStyle = '#fff6a8'; c.beginPath(); c.arc(0, 0, 4, 0, TAU); c.fill(); c.restore();
  }
  function lingerPetals(f, list) {
    S.add({ layer: 'front', life: 5, owner: f,
      update(dt) {
        if (!f.alive) return false;
        const fc = f.center();
        for (const p of list) if (!p.got) { p.t += dt; if (dist(p.x, p.y, fc.x, fc.y) < 80) { p.got = true; Kn().heal(f, f.maxHp * 0.06); Kn().fx.ring(fc.x, fc.y, '#9dff9a', 70, 0.3, 5); Sfx.heal(); } }
        if (this.t >= this.life || list.every(p => p.got)) return false;
      },
      draw(c) { c.globalAlpha = Math.min(1, (this.life - this.t) * 2); for (const p of list) if (!p.got) drawPetal(c, p); } });
  }

  /* =============================================================== CHAMELEON */
  U('smoke', {
    id: 'hall_of_mirrors', name: 'Hall of Mirrors', pose: 'summon', windup: 0.3, active: 0.2, recover: 0.3,
    dmg: 26, knock: 700, lift: 0.6,
    blurb: 'you vanish behind four prism decoys that explode when foes go for them.',
    desc: 'You vanish and four prism copies of you appear among your foes. Foes are drawn to the copies, and each copy explodes in a prism burst when a foe reaches it or after three seconds.',
    svg: `<path d="M12 3l3 5-3 13-3-13z" ${IF}/><path d="M5 6l2 4-2 8M19 6l-2 4 2 8" ${IS}/>`,
    cast(f, mv, act, X) {
      f.vanish = Math.max(f.vanish || 0, 3.2);
      const fc = f.center(), foes = S.foes(f);
      const spots = [];
      for (let i = 0; i < 4; i++) {
        const t = foes[i % Math.max(1, foes.length)], base = t ? t.root.x + (i % 2 ? -1 : 1) * (110 + i * 20) : fc.x + (i - 1.5) * 220;
        const x = arenaX(base), gy = groundY(x, t ? t.root.y : f.root.y);
        spots.push({ x, y: (gy != null ? gy : f.root.y) - 70, live: true, t: 0, ph: i, hue: ['#ff7ad8', '#7af0ff', '#fff27a', '#9dff7a'][i] });
      }
      Sfx.blink(); Kn().fx.burst(fc.x, fc.y, X.col, 24, 300);
      for (const s of spots) Kn().fx.ring(s.x, s.y, s.hue, 80, 0.3, 4);
      scene(f, { life: 3.0,
        run(dt) {
          for (const s of spots) {
            if (!s.live) continue;
            s.t += dt;
            for (const t of S.foesIn(f, s.x, s.y, 520)) { if (t.hold) continue; S.pull(t, s.x, s.y, 260); t.facing = s.x >= t.root.x ? 1 : -1; }
            if (S.foesIn(f, s.x, s.y, 46).length && s.t > 0.35) pop(s);
          }
        },
        done() { for (const s of spots) if (s.live) pop(s); },
        draw(c) {
          for (const s of spots) if (s.live) drawDecoy(c, s, f, X, this.t);
        } });
      function pop(s) {
        s.live = false;
        S.hitCircle(f, s.x, s.y, 190, X.o({ away: true, st: { confuse: 1.5, dazzle: 1.5 } }), new Set());
        Kn().shake(10); Sfx.boom(1); Kn().fx.chunks(s.x, s.y, s.hue, 18, 520, 8); Kn().fx.ring(s.x, s.y, s.hue, 200, 0.4, 8);
        S.vfx({ life: 0.4, draw(c, e, u) { c.globalCompositeOperation = 'lighter'; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; c.strokeStyle = rgba(i % 2 ? s.hue : '#ffffff', 1 - u); c.lineWidth = 6 * (1 - u); c.beginPath(); c.moveTo(s.x, s.y); c.lineTo(s.x + Math.cos(a) * 220 * ez(u), s.y + Math.sin(a) * 220 * ez(u)); c.stroke(); } c.globalCompositeOperation = 'source-over'; } });
      }
    },
  });
  function drawDecoy(c, s, f, X, t) {
    // a crystal silhouette of the tamer, shimmering through the prism colours
    const x = s.x, y = s.y, k = ez(s.t / 0.25), w = Math.sin(t * 6 + s.ph) * 2;
    c.save(); c.globalAlpha = 0.75 * k;
    const g = c.createLinearGradient(x - 20, y - 60, x + 20, y + 60);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, s.hue); g.addColorStop(1, X.col);
    c.fillStyle = g;
    c.beginPath(); c.arc(x, y - 52 + w, 13, 0, TAU); c.fill();
    c.beginPath(); c.moveTo(x - 16, y - 36); c.lineTo(x + 16, y - 36); c.lineTo(x + 11, y + 10); c.lineTo(x - 11, y + 10); c.fill();
    c.lineWidth = 8; c.strokeStyle = g; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x - 6, y + 8); c.lineTo(x - 12, y + 62); c.moveTo(x + 6, y + 8); c.lineTo(x + 12, y + 62); c.moveTo(x - 15, y - 30); c.lineTo(x - 26, y + 4 + w); c.moveTo(x + 15, y - 30); c.lineTo(x + 26, y + 4 - w); c.stroke();
    c.globalAlpha = 0.5 * k; c.strokeStyle = '#ffffff'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x - 4, y - 36); c.lineTo(x + 6, y + 6); c.stroke();
    c.restore();
    S.glow(c, s.hue, x, y - 10, 70, 0.35 + 0.15 * Math.sin(t * 9 + s.ph));
  }

  /* =============================================================== MANTIS */
  U('steel', {
    id: 'iaido_lines', name: 'Iaido Lines', pose: 'roar', windup: 0.25, active: 0.2, recover: 0.3,
    dmg: 22, knock: 800, lift: 0.5,
    blurb: 'time slows while you trace three cuts, then every one lands at once.',
    desc: 'Time slows while you trace three cutting lines with your aim. You blink along each line in turn, and when the blade goes back in its sheath every foe a line crossed is cut once per line.',
    svg: `<path d="M3 21L21 3" ${IS} stroke-width="2.6"/><path d="M3 12l7-2M14 20l2-7" ${IS}/><path d="M16 3h5v5" ${IS}/>`,
    cast(f, mv, act, X) {
      const c0 = f.center(), pts = [{ x: c0.x, y: c0.y }];
      const ME = grip(f, f, 2.4, c0.x, c0.y, { snap: true });
      f.invuln = Math.max(f.invuln, 2.6);
      Kn().slowmo(1.3); Sfx.charge(); Kn().tint('#0b0b14', 0.4, 1.4);
      const cuts = new Map(); let phase = 0, blinkI = 0, bt = 0;
      let preview = null, flash = 0;
      const pick = () => {
        if (f.isPlayer) { const a = aimAt(f, act); return { x: arenaX(a.x), y: clamp(a.y, 100, H_MAX()) }; }
        const last = pts[pts.length - 1], t = S.nearest(f, last.x + rand(-60, 60), last.y, 1e9);
        return t ? (q => ({ x: arenaX(q.x + (q.x - last.x) * 0.4), y: clamp(q.y, 100, H_MAX()) }))(t.center()) : { x: arenaX(last.x + f.facing * 300), y: last.y };
      };
      scene(f, { life: 2.3,
        run(dt) {
          if (phase === 0) {
            const want = Math.min(3, Math.floor(this.t / 0.33));
            while (pts.length - 1 < want) pts.push(pick());
            preview = pick();
            if (pts.length === 4) { phase = 1; bt = 0; }
          } else if (phase === 1) {
            bt += dt;
            if (bt >= 0.09) {
              bt = 0; blinkI++;
              const a = pts[blinkI - 1], b = pts[blinkI];
              for (const t of S.foes(f)) if (t.hitCapsule(a.x, a.y, b.x, b.y, 40)) cuts.set(t, (cuts.get(t) || 0) + 1);
              ME.x = b.x; ME.y = b.y; Sfx.whoosh(); Kn().fx.burst(b.x, b.y, '#ffffff', 8, 260);
              if (blinkI >= 3) { phase = 2; bt = 0; }
            }
          } else if (phase === 2) {
            bt += dt;
            if (bt >= 0.35) {
              phase = 3; letGo(f, ME);
              const end = f.center();
              if (groundY(end.x, end.y) == null) Kn().teleport(f, c0.x, c0.y + (f.root.y - f.center().y));
              for (const [t, n] of cuts) if (alive(t)) S.hitOne(f, t, X.o({ dmg: mv.dmg * n + 6, dirX: Math.sign(t.center().x - end.x) || 1, dirY: -0.4 }));
              Kn().shake(cuts.size ? 22 : 6); Kn().hitstop(cuts.size ? 0.1 : 0); Sfx.boom(1.3);
              flash = 0.01;
            }
          }
          if (flash) flash += dt;
        },
        stop() { letGo(f, ME); },
        draw(c) {
          const a = phase < 3 ? 1 : clamp(1 - flash / 0.5, 0, 1);
          c.lineCap = 'round';
          for (let i = 1; i < pts.length; i++) {
            const p = pts[i - 1], q = pts[i];
            if (phase < 3) { c.setLineDash([14, 10]); c.strokeStyle = rgba(X.col, 0.8); c.lineWidth = 3; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); c.stroke(); c.setLineDash([]); }
            else { c.strokeStyle = rgba('#ffffff', a); c.lineWidth = 10 * a; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); c.stroke(); c.strokeStyle = rgba(X.col, a); c.lineWidth = 4; c.stroke(); }
          }
          if (phase === 0 && preview) { const p = pts[pts.length - 1]; c.globalAlpha = 0.4; c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(preview.x, preview.y); c.stroke(); c.globalAlpha = 1; }
          for (const [t, n] of cuts) if (alive(t) && phase < 3) { const q = t.center(); for (let i = 0; i < n; i++) S.star(c, q.x - 12 * (n - 1) + i * 24, q.y - 90, 9, '#ffffff', 0, 4, 0.3); }
        } });
    },
  });

  /* =============================================================== MOTH */
  U('spirit', {
    id: 'soul_lanterns', name: 'Soul Lanterns', pose: 'summon', windup: 0.35, active: 0.2, recover: 0.3,
    dmg: 48, knock: 600, lift: 0.6,
    blurb: 'souls are drawn out into lanterns; catch one and its owner pays.',
    desc: 'Every foe\'s soul is drawn out into a floating lantern while its body hangs limp. Touch a lantern to burst it for heavy damage to its owner. Lanterns drift toward you, and any left after four seconds burst on their own for less.',
    svg: `<path d="M9 7h6l1 9H8z" ${IF}/><path d="M12 3v4M8 16l-1 4h10l-1-4" ${IS}/><circle cx="12" cy="11.5" r="1.6" fill="#fff"/>`,
    cast(f, mv, act, X) {
      const lan = S.foes(f).slice(0, 6).map((t, i) => {
        const c = t.center();
        return { t, H: grip(f, t, 4.1, c.x, c.y + 6, { k: 6 }), x: c.x, y: c.y, tx: c.x + (i % 2 ? -1 : 1) * 60, ty: Math.max(110, c.y - 190), live: true, ph: i };
      });
      Sfx.portal(); Kn().tint('#140c26', 0.35, 1.8);
      scene(f, { life: 4.0,
        run(dt) {
          const fc = f.center();
          for (const L of lan) {
            if (!L.live) continue;
            if (!alive(L.t)) { L.live = false; continue; }
            const k = this.t < 0.6 ? 1 - Math.exp(-6 * dt) : 1 - Math.exp(-(f.isPlayer ? 0.55 : 2.2) * dt);
            const gx = this.t < 0.6 ? L.tx : fc.x + Math.sin(this.t * 2 + L.ph) * 40, gy = this.t < 0.6 ? L.ty : fc.y - 40;
            L.x = lerp(L.x, gx, k); L.y = lerp(L.y, gy + Math.sin(this.t * 4 + L.ph) * 8, k);
            if (this.t > 0.6 && dist(L.x, L.y, fc.x, fc.y) < 80) burst(L, 1);
          }
        },
        done() { for (const L of lan) if (L.live) burst(L, 0.6); },
        stop() { for (const L of lan) letGo(L.t, L.H); },
        draw(c) {
          for (const L of lan) {
            if (!L.live || !alive(L.t)) continue;
            const q = L.t.center();
            c.strokeStyle = rgba(X.col, 0.35); c.lineWidth = 2; c.setLineDash([4, 6]);
            c.beginPath(); c.moveTo(q.x, q.y - 30); c.quadraticCurveTo((q.x + L.x) / 2, Math.min(q.y, L.y) - 50, L.x, L.y); c.stroke(); c.setLineDash([]);
            S.glow(c, X.col, L.x, L.y, 60, 0.6);
            c.fillStyle = rgba(X.deep, 0.9); c.fillRect(L.x - 13, L.y - 20, 26, 6); c.fillRect(L.x - 10, L.y + 16, 20, 5);
            c.fillStyle = rgba('#fff2c8', 0.92); c.beginPath(); c.ellipse(L.x, L.y, 14, 18, 0, 0, TAU); c.fill();
            c.fillStyle = rgba(X.col, 0.9); c.beginPath(); c.arc(L.x, L.y + Math.sin(this.t * 8 + L.ph) * 2, 6, 0, TAU); c.fill();
          }
        } });
      function burst(L, k) {
        L.live = false; letGo(L.t, L.H);
        if (alive(L.t)) S.hitOne(f, L.t, X.o({ dmg: mv.dmg * k, dirX: Math.sign(L.t.center().x - f.root.x) || 1, dirY: -0.6, st: { drain: 2 } }));
        Kn().fx.burst(L.x, L.y, X.col, 18, 380); Kn().fx.ring(L.x, L.y, '#fff2c8', 90, 0.3, 5); Sfx.blink();
        if (L.t.alive) { const q = L.t.center(); Kn().fx.arc(L.x, L.y, q.x, q.y, X.col, 0.25); }
      }
    },
  });

  /* =============================================================== FROG */
  U('slime', {
    id: 'bounce_house', name: 'Bounce House', pose: 'roar', windup: 0.35, active: 0.2, recover: 0.3,
    dmg: 7, knock: 700, lift: 1.2,
    blurb: 'every island turns to jelly and foes bounce higher every landing.',
    desc: 'For four seconds every island turns to bouncy slime. Foes that touch the ground are bounced higher each time and take more damage with every bounce, while you stay sure-footed and can juggle them.',
    svg: `<path d="M3 19c3-3 15-3 18 0" ${IS}/><circle cx="12" cy="9" r="4" ${IF}/><path d="M12 14v2M8 16l-1 1M16 16l1 1" ${IS}/>`,
    cast(f, mv, act, X) {
      const n = new Map(), cd = new Map();
      Sfx.splash(); Kn().shake(6);
      scene(f, { life: 4.0, layer: 'back',
        run(dt) {
          for (const [t, v] of cd) cd.set(t, v - dt);
          for (const t of S.foes(f)) {
            if (t.hold || !(t.root.grounded) || (cd.get(t) || 0) > 0) continue;
            const k = Math.min(6, (n.get(t) || 0) + 1);
            n.set(t, k); cd.set(t, 0.25);
            const c = t.center();
            S.hitOne(f, t, X.o({ dmg: mv.dmg + k * 2.5, knock: 520 + k * 120, lift: 1.3, dirX: rand(-0.25, 0.25), dirY: -1, quiet: k < 3 }));
            Kn().fx.ring(c.x, t.root.y, X.col, 50 + k * 14, 0.3, 5); Kn().fx.burst(c.x, t.root.y, X.col, 6 + k * 2, 260, { kind: 'drop', add: false, g: 1200 }); Sfx.jump();
            if (k >= 3) Kn().fx.text(c.x, c.y - 100, 'BOING x' + k, hot(X.col), 16 + k * 2, { dur: 0.6 });
          }
        },
        draw(c) {
          const a = fade(this.t, this.life, 5, 3);
          for (const isl of Kn().islands()) {
            const w = isl.right - isl.left;
            c.fillStyle = rgba(X.col, 0.55 * a);
            c.beginPath(); c.moveTo(isl.left, isl.top + 4);
            for (let i = 0; i <= 16; i++) { const x = isl.left + w * i / 16; c.lineTo(x, isl.top - 6 - Math.abs(Math.sin(this.t * 6 + i * 0.9)) * 7); }
            c.lineTo(isl.right, isl.top + 4); c.closePath(); c.fill();
            c.fillStyle = rgba('#ffffff', 0.45 * a);
            for (let i = 1; i < 6; i++) { c.beginPath(); c.ellipse(isl.left + w * i / 6, isl.top - 7, 8, 3, 0, 0, TAU); c.fill(); }
          }
        } });
    },
  });

  /* =============================================================== VIPER */
  U('venom', {
    id: 'constrictor', name: 'Constrictor', pose: 'summon', windup: 0.4, active: 0.2, recover: 0.4,
    dmg: 11, knock: 900, lift: 1.0,
    blurb: 'a giant serpent coils around the biggest crowd and squeezes three times.',
    desc: 'A giant serpent coils around the biggest group of foes and squeezes three times, pulling them tighter and hitting harder each time. The first squeeze poisons, and poisoned foes take double from the rest.',
    svg: `<ellipse cx="12" cy="13" rx="8" ry="5" ${IS} stroke-width="2.8"/><ellipse cx="12" cy="13" rx="4" ry="2.2" ${IS}/><path d="M19 9c2-2 3-4 2-6-2 0-3 1-4 3" ${IF}/>`,
    cast(f, mv, act, X) {
      const foes = S.foes(f);
      let best = null, bn = 0;
      for (const t of foes) { const c = t.center(), m = foes.filter(o => dist(o.center().x, o.center().y, c.x, c.y) < 300).length; if (m > bn) { bn = m; best = t; } }
      const cc = best ? best.center() : aimAt(f, act);
      const grp = foes.filter(o => dist(o.center().x, o.center().y, cc.x, cc.y) < 340);
      const cx = grp.length ? grp.reduce((s, o) => s + o.center().x, 0) / grp.length : cc.x, cy = grp.length ? grp.reduce((s, o) => s + o.center().y, 0) / grp.length : cc.y;
      const R0 = 280, ring = grp.map(t => { const q = t.center(); return { t, dx: q.x - cx, dy: q.y - cy, H: grip(f, t, 2.6, q.x, q.y) }; });
      let R = R0;
      const beats = [0.6, 1.3, 2.0];
      Sfx.whoosh();
      beats.forEach((at, i) => S.after(at, () => {
        if (!f.alive) return;
        for (const r of ring) {
          if (!alive(r.t)) continue;
          const pois = r.t.status.poison > 0;
          if (i === 2) letGo(r.t, r.H);
          S.hitOne(f, r.t, X.o({ dmg: (mv.dmg + i * 5) * (pois && i > 0 ? 2 : 1), knock: i === 2 ? 900 : 0, lift: i === 2 ? 1.2 : 0, dirX: Math.sign(r.dx) * 0.4 || 0.3, dirY: -1, quiet: i < 2, st: i === 0 ? { poison: { dps: 4, dur: 4 } } : undefined }));
          if (pois && i > 0) { const q = r.t.center(); Kn().fx.text(q.x, q.y - 90, 'x2', '#b8ff6a', 20, { dur: 0.5 }); }
        }
        Kn().shake(8 + i * 6); Sfx.impact(); if (i === 2) Sfx.boom(1.3);
      }));
      scene(f, { life: 2.4,
        run() {
          const k = this.t < 0.6 ? 1 : this.t < 1.3 ? 0.7 : this.t < 2.0 ? 0.45 : 0.25;
          R = lerp(R, R0 * k, 0.2);
          for (const r of ring) if (held(r.t, r.H)) { r.H.x = cx + r.dx * (R / R0); r.H.y = cy + r.dy * (R / R0); }
        },
        stop() { for (const r of ring) letGo(r.t, r.H); },
        draw(c) {
          const a = fade(this.t, this.life, 5, 3), rr = Math.max(60, R);
          const segs = 36, wind = ez(this.t / 0.5);
          for (let layer = 0; layer < 2; layer++) {
            for (let i = 0; i < segs * wind; i++) {
              const ang = i / segs * TAU * 1.15 + this.t * 0.6 + layer * 0.12;
              const x = cx + Math.cos(ang) * rr, y = cy + Math.sin(ang) * rr * 0.55 + layer * 34 - 17;
              const w = 26 - i / segs * 8;
              c.fillStyle = rgba(i % 2 ? X.deep : X.col, 0.85 * a); c.beginPath(); c.arc(x, y, w, 0, TAU); c.fill();
              if (i % 3 === 0) { c.fillStyle = rgba('#ffffff', 0.25 * a); c.beginPath(); c.arc(x - 6, y - 8, 5, 0, TAU); c.fill(); }
            }
          }
          const ha = this.t * 0.6 + TAU * 1.15 * wind, hx = cx + Math.cos(ha) * rr, hy = cy + Math.sin(ha) * rr * 0.55 - 30;
          c.fillStyle = rgba(X.deep, a); c.beginPath(); c.ellipse(hx, hy, 40, 26, ha, 0, TAU); c.fill();
          c.fillStyle = '#ffffff'; c.beginPath(); c.arc(hx + Math.cos(ha + 1.2) * 18, hy - 8, 4, 0, TAU); c.fill();
          S.glow(c, '#b8ff6a', cx, cy, rr, 0.12 * a);
        } });
    },
  });

  /* =============================================================== BLOODHOUND */
  U('crimson', {
    id: 'blood_hunt', name: 'Blood Hunt', pose: 'roar', windup: 0.3, active: 0.2, recover: 0.3,
    dmg: 17, knock: 520, lift: 0.4,
    blurb: 'you dash from foe to foe, mauling each; every kill earns another dash.',
    desc: 'Hunt on your own: you dash from foe to foe, mauling each one and stacking Bleed, for five dashes. Every foe you kill during the hunt grants an extra dash, and your mauls drain life for a few seconds after.',
    svg: `<path d="M3 18l5-6 4 3 5-8 4 3" ${IS} stroke-width="2.6"/><path d="M17 7l4-1-1 4" ${IS}/><path d="M6 21c1-1 1-2 0-3" ${IS}/>`,
    cast(f, mv, act, X) {
      let left = 5, extra = 0, prev = null, cool = 0.05;
      f.frenzyUntil = Kn().time() + 10;   // the hunt's blood-rush: basic mauls drain life for a while after
      const ME = grip(f, f, 5, null, null, { k: 22 });
      const trail = [];
      f.invuln = Math.max(f.invuln, 5);
      scene(f, { life: 4.5,
        run(dt) {
          if (f.hold !== ME) { this.t = this.life; return; }
          const fc = f.center(); trail.push({ x: fc.x, y: fc.y }); if (trail.length > 18) trail.shift();
          cool -= dt;
          if (cool > 0) return;
          if (left <= 0) { this.t = this.life; return; }
          const set = new Set(prev && S.foes(f).length > 1 ? [prev] : []);
          const t = S.nearest(f, fc.x, fc.y, 1400, set);
          if (!t) { this.t = this.life; return; }
          left--; prev = t;
          const q = t.center(), side = q.x >= fc.x ? 1 : -1;
          ME.x = q.x - side * 30; ME.y = q.y; f.facing = side;
          cool = 0.24;
          S.after(0.1, () => {
            if (!f.alive || !alive(t)) return;
            const was = t.alive;
            S.hitOne(f, t, X.o({ dirX: side, dirY: -0.3 }));
            BLEED.add(f, t, 2, X);
            const c = t.center(); Kn().fx.burst(c.x, c.y, '#ff2a4c', 14, 360); Sfx.impact(); Kn().shake(7);
            S.vfx({ life: 0.25, draw(cx, e, u) { cx.globalAlpha = 1 - u; for (let i = 0; i < 3; i++) { cx.strokeStyle = i === 1 ? '#ffffff' : X.col; cx.lineWidth = 5; cx.beginPath(); cx.moveTo(c.x - 40 * side, c.y - 40 + i * 18); cx.lineTo(c.x + 40 * side, c.y - 10 + i * 18); cx.stroke(); } cx.globalAlpha = 1; } });
            if (was && !t.alive && extra < 3) { extra++; left++; Kn().fx.text(c.x, c.y - 110, '+1 HUNT', '#ff6f86', 22, { dur: 0.8 }); }
          });
        },
        done() { letGo(f, ME); f.root.vy = -250; f.invuln = Math.max(f.invuln, 0.4); },
        stop() { letGo(f, ME); },
        draw(c) {
          for (let i = 1; i < trail.length; i++) { const p = trail[i - 1], q = trail[i]; c.strokeStyle = rgba(i % 2 ? '#ff2a4c' : X.col, i / trail.length * 0.7); c.lineWidth = 3 + i; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); c.stroke(); }
          const fc = f.center(); S.glow(c, '#ff2a4c', fc.x, fc.y, 70, 0.4);
          for (let i = 0; i < left; i++) S.star(c, fc.x - (left - 1) * 9 + i * 18, fc.y - 110, 6, '#ff6f86', 0, 4, 0.4);
        } });
    },
  });

  /* =============================================================== RAVEN */
  U('void', {
    id: 'banishing_rift', name: 'Banishing Rift', pose: 'summon', windup: 0.4, active: 0.2, recover: 0.4,
    dmg: 40, knock: 600, lift: 0.4,
    blurb: 'a rift swallows foes and spits them out beneath the arena.',
    desc: 'A rift opens at your aim and swallows up to three nearby foes, then spits them out of a second rift below the arena, into the abyss. Great Spirits and tamers are thrown back out, badly hurt.',
    svg: `<ellipse cx="12" cy="7" rx="7" ry="3" ${IF}/><ellipse cx="12" cy="20" rx="5" ry="2" ${IS}/><path d="M12 10v6M9 13l3 3 3-3" ${IS}/>`,
    cast(f, mv, act, X) {
      const A = aimAt(f, act); A.x = arenaX(A.x); A.y = clamp(A.y, 140, H - 260);
      const bx = A.x, by = H + 40;
      const swallow = new Map(); let open = 0;
      Sfx.rift(); Kn().tint('#05030c', 0.45, 2.4);
      scene(f, { life: 2.4,
        run(dt) {
          if (this.t > 0.3 && this.t < 1.4) {
            for (const t of S.foesIn(f, A.x, A.y, 420)) {
              if (swallow.has(t)) continue;
              if (swallow.size >= 3) { S.pull(t, A.x, A.y, 300); continue; }
              swallow.set(t, { H: grip(f, t, 2.4, null, null, { k: 3.5 }), in: false });
            }
            for (const [t, s] of swallow) if (held(t, s.H)) { s.H.x = A.x; s.H.y = A.y; if (!s.in && dist(t.center().x, t.center().y, A.x, A.y) < 50) { s.in = true; Kn().fx.ring(A.x, A.y, X.col, 80, 0.25, 4); Sfx.blink(); } }
          }
          if (this.t >= 1.4 && !open) {
            open = 1;
            for (const [t, s] of swallow) {
              letGo(t, s.H);
              if (!alive(t)) continue;
              if (tough(t)) { S.hitOne(f, t, X.o({ dmg: mv.dmg * (t.isPlayer ? 0.6 : 1), dirX: rand(-0.4, 0.4), dirY: -1 })); continue; }
              Kn().teleport(t, bx, by + 120);
              t.root.vy = 900;
              S.hitOne(f, t, X.o({ dmg: 10, knock: 0, lift: 0, quiet: true }));
              Kn().ringOut(t);
            }
            for (const t of S.foesIn(f, A.x, A.y, 300)) if (!swallow.has(t)) S.hitOne(f, t, X.o({ dmg: 16, away: true }));
            Kn().shake(18); Sfx.boom(1.4); Sfx.rift();
          }
        },
        stop() { for (const [t, s] of swallow) letGo(t, s.H); },
        draw(c) {
          const a = fade(this.t, this.life, 4, 2.5), op = ez(this.t / 0.3) * (this.t > 1.6 ? clamp(1 - (this.t - 1.6) / 0.6, 0, 1) : 1);
          drawRift(c, A.x, A.y, 120 * op, 46 * op, X, this.t);
          for (const [t, s] of swallow) if (s.in && held(t, s.H)) { const q = t.center(); c.fillStyle = rgba('#05030c', 0.85); c.beginPath(); c.arc(q.x, q.y, 60, 0, TAU); c.fill(); }
          if (this.t > 1.2) { const k = ez((this.t - 1.2) / 0.3); drawRift(c, bx, H - 30, 150 * k * a, 40 * k * a, X, this.t); }
        } });
    },
  });
  function drawRift(c, x, y, rx, ry, X, t) {
    if (rx < 1) return;
    S.glow(c, X.col, x, y, rx * 1.8, 0.5);
    c.fillStyle = '#05030c'; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill();
    c.strokeStyle = X.col; c.lineWidth = 4; c.stroke();
    c.strokeStyle = rgba('#ffffff', 0.6); c.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) { c.beginPath(); c.ellipse(x, y, rx * (0.4 + i * 0.2), ry * (0.4 + i * 0.2), 0, t * (2 + i), t * (2 + i) + 2); c.stroke(); }
  }

  /* =============================================================== KITSUNE */
  U('arcane', {
    id: 'foxfire_charm', name: 'Foxfire Charm', pose: 'summon', windup: 0.35, active: 0.2, recover: 0.3,
    dmg: 18, knock: 600, lift: 0.5,
    blurb: 'foxfire charms a crowd into fighting itself.',
    desc: 'Nine tails fan out toward your aim and foxfire charms up to four foes for four seconds: they turn and fight their friends, who hit them 30% harder. Great Spirits and tamers resist and are dazed instead. When the charm breaks, the foxfire bursts.',
    svg: `<path d="M12 20c-4-2-6-6-5-11 2 2 3 3 5 3s3-1 5-3c1 5-1 9-5 11z" ${IF}/><path d="M5 4c1 2 2 3 4 4M19 4c-1 2-2 3-4 4M12 2v4" ${IS}/>`,
    cast(f, mv, act, X) {
      const c0 = f.center(), A = aimAt(f, act), ang = Math.atan2(A.y - c0.y, A.x - c0.x);
      const inFan = S.foes(f).filter(t => { const q = t.center(), d = dist(q.x, q.y, c0.x, c0.y); let da = Math.atan2(q.y - c0.y, q.x - c0.x) - ang; da = Math.atan2(Math.sin(da), Math.cos(da)); return d < 760 && Math.abs(da) < 0.95; }).sort((a, b) => dist(a.root.x, a.root.y, c0.x, c0.y) - dist(b.root.x, b.root.y, c0.x, c0.y));
      const charmed = [];
      const orbs = [];
      Sfx.portal();
      for (const t of inFan) {
        const canCharm = f.team === 'player' && t.team === 'enemy' && !tough(t) && !t.puppet && charmed.length < 4 && S.foes(f).length > 1;
        const q = t.center();
        orbs.push({ x: c0.x, y: c0.y, t, k: 0 });
        if (canCharm) { t.team = 'player'; t.puppet = { t: 4, owner: f, charm: true, col: X.col }; t.action = null; charmed.push(t); Kn().fx.text(q.x, q.y - 110, 'CHARMED', '#ff9ad8', 22, { dur: 0.9 }); }
        else S.hitOne(f, t, X.o({ st: { confuse: 2, dazzle: 1.5 } }));
      }
      scene(f, { life: 4.0,
        run(dt) { for (const o of orbs) o.k = Math.min(1, o.k + dt * 3); },
        done() {
          for (const t of charmed) {
            if (t.puppet && t.puppet.charm) { t.puppet = null; t.team = 'enemy'; }
            if (!alive(t)) continue;
            const q = t.center();
            S.hitOne(f, t, X.o({ dirX: Math.sign(q.x - f.root.x) || 1, dirY: -0.6 }));
            Kn().fx.burst(q.x, q.y, X.col, 18, 380); Kn().fx.ring(q.x, q.y, '#ff9ad8', 100, 0.35, 6);
          }
          if (charmed.length) Sfx.boom(1);
        },
        stop() { for (const t of charmed) if (t.puppet && t.puppet.charm) { t.puppet = null; t.team = 'enemy'; } },
        draw(c) {
          const fc = f.center(), a = clamp(1 - this.t / 0.8, 0, 1);
          if (a > 0) for (let i = 0; i < 9; i++) {
            const da = ang + (i - 4) * 0.22 * ez(this.t / 0.3);
            c.strokeStyle = rgba(i % 2 ? X.col : '#ffd0ec', 0.6 * a); c.lineWidth = 16 - Math.abs(i - 4) * 2; c.lineCap = 'round';
            c.beginPath(); c.moveTo(fc.x, fc.y); c.quadraticCurveTo(fc.x + Math.cos(da) * 160, fc.y + Math.sin(da) * 160 - 40, fc.x + Math.cos(da) * 300, fc.y + Math.sin(da) * 300); c.stroke();
          }
          for (const o of orbs) if (o.k < 1 && alive(o.t)) { const q = o.t.center(), x = lerp(o.x, q.x, ez(o.k)), y = lerp(o.y, q.y, ez(o.k)) - Math.sin(o.k * Math.PI) * 80; S.glow(c, X.col, x, y, 30, 0.9); c.fillStyle = '#ffffff'; c.beginPath(); c.arc(x, y, 5, 0, TAU); c.fill(); }
        } });
    },
  });

  /* =============================================================== MOON HARE */
  U('moon', {
    id: 'moonfall', name: 'Moonfall', pose: 'roar', windup: 0.4, active: 0.2, recover: 0.4,
    dmg: 34, knock: 1300, lift: 0,
    blurb: 'gravity flips and every foe falls into the sky, then crashes down.',
    desc: 'Gravity flips for your foes: they fall up toward the moon, then it snaps back and they crash down. The higher a foe fell, the harder it lands, and each landing sends out a crescent shockwave.',
    svg: `<path d="M15 3a8 8 0 1 0 6 13A7 7 0 0 1 15 3z" ${IF}/><path d="M5 21v-5M3 18l2-2 2 2M10 21v-3M8 20l2-2 2 2" ${IS}/>`,
    cast(f, mv, act, X) {
      const up = S.foes(f).map(t => { const c = t.center(); return { t, y0: c.y, x: c.x, H: grip(f, t, 1.6, c.x, c.y, { k: 7 }), top: Math.max(70, c.y - (tough(t) ? 220 : 380)), landed: false, fall: false, spin: rand(-1, 1) }; });
      Sfx.portal(); Kn().tint('#0d1230', 0.35, 2.4);
      const crescents = [];
      scene(f, { life: 2.6,
        run(dt) {
          for (const u of up) {
            if (!alive(u.t)) continue;
            if (this.t < 1.2) { if (held(u.t, u.H)) { u.H.x = u.x + Math.sin(this.t * 3 + u.spin * 4) * 14; u.H.y = lerp(u.y0, u.top, ezIn(this.t / 1.2)); } }
            else if (!u.fall) {
              u.fall = true; letGo(u.t, u.H);
              const h = u.y0 - u.t.center().y;
              u.h = Math.max(0, h);
              S.hitOne(f, u.t, X.o({ dmg: mv.dmg + u.h * 0.07, dirX: 0, dirY: 1 }));
            } else if (!u.landed && (u.t.root.grounded || this.t > 2.4)) {
              u.landed = true;
              const c = u.t.center();
              crescents.push({ x: c.x, y: u.t.root.y, t: 0, set: new Set([u.t]), dmg: 10 + u.h * 0.03 });
              Kn().shake(8 + u.h * 0.02); Sfx.thud(); Kn().fx.ring(c.x, u.t.root.y, X.col, 120, 0.4, 8);
            }
          }
          for (const cr of crescents) {
            cr.t += dt;
            if (cr.t < 0.45) for (const s of [-1, 1]) S.hitCircle(f, cr.x + s * cr.t * 700, cr.y - 30, 44, X.o({ dmg: cr.dmg, knock: 500, lift: 0.8, dirX: s, dirY: -0.6, quiet: true }), cr.set);
          }
        },
        stop() { for (const u of up) letGo(u.t, u.H); },
        draw(c) {
          const a = fade(this.t, this.life, 4, 3), mx = f.center().x, my = 130 - 30 * ez(this.t);
          S.glow(c, '#e8f0ff', mx, my, 260, 0.35 * a);
          c.fillStyle = rgba('#f4f6ff', 0.75 * a); c.beginPath(); c.arc(mx, my, 90, 0, TAU); c.fill();
          c.fillStyle = rgba('#c8cfe6', 0.6 * a); for (const [ox, oy, r] of [[-30, -10, 18], [24, 20, 12], [10, -34, 9]]) { c.beginPath(); c.arc(mx + ox, my + oy, r, 0, TAU); c.fill(); }
          if (this.t < 1.2) for (const u of up) if (alive(u.t)) { const q = u.t.center(); for (let i = 0; i < 3; i++) { const yy = q.y + 60 + ((this.t * 300 + i * 40) % 120); c.fillStyle = rgba(X.col, 0.6); c.fillRect(q.x - 30 + i * 30, yy, 4, 14); } }
          for (const cr of crescents) if (cr.t < 0.45) for (const s of [-1, 1]) {
            const x = cr.x + s * cr.t * 700, al = 1 - cr.t / 0.45;
            c.strokeStyle = rgba('#f4f6ff', al); c.lineWidth = 6; c.beginPath(); c.arc(x - s * 30, cr.y - 30, 44, s > 0 ? -1.2 : Math.PI - 1.2 + 2.4 - 2.4, s > 0 ? 1.2 : Math.PI + 1.2); c.stroke();
          }
        } });
    },
  });

  /* =============================================================== SUN LION */
  U('light', {
    id: 'solar_lens', name: 'Solar Lens', pose: 'cast', windup: 0.3, active: 0.2, recover: 0.3,
    dmg: 3, knock: 120, lift: 0.1,
    blurb: 'a sunbeam you steer burns hotter the longer a foe stays in it.',
    desc: 'The sun focuses into a beam you steer with your aim for three seconds. It burns hotter the longer a foe stays in the light, and ends in a solar flare where the beam last fell.',
    svg: `<circle cx="12" cy="5" r="3" ${IF}/><path d="M9 9h6l-2 12h-2z" ${IF}/><path d="M4 4l2 1M20 4l-2 1M3 9h2M21 9h-2" ${IS}/>`,
    cast(f, mv, act, X) {
      const c0 = f.center(), heat = new Map();
      let bx = aimAt(f, act).x, tick = 0;
      Sfx.beam(); Kn().tint('#2a1a00', 0.25, 3.2);
      scene(f, { life: 3.0,
        run(dt) {
          const a = Kn().aim(f), t0 = a ? null : S.nearest(f, bx, c0.y);
          const tx = a ? a.x : t0 ? t0.center().x : bx;
          bx = arenaX(bx + clamp(tx - bx, -900 * dt, 900 * dt));
          for (const t of S.foes(f)) { const q = t.center(); if (Math.abs(q.x - bx) < 60) heat.set(t, Math.min(3, (heat.get(t) || 0) + dt)); else if (heat.has(t)) heat.set(t, Math.max(0, heat.get(t) - dt * 1.5)); }
          tick -= dt;
          if (tick <= 0) {
            tick = 0.2;
            for (const t of S.foes(f)) { const q = t.center(), h = heat.get(t) || 0; if (Math.abs(q.x - bx) < 60) S.hitOne(f, t, X.o({ dmg: mv.dmg + h * 3.6, knock: 60, lift: 0.05, dirX: 0, dirY: -0.2, quiet: true, st: { burn: { dps: 3, dur: 1.5 }, dazzle: 0.6 } })); }
          }
        },
        done() {
          const gy = groundY(bx, c0.y) ?? (H - 200);
          S.hitCircle(f, bx, gy - 80, 230, X.o({ dmg: 28, knock: 900, lift: 0.9, away: true, st: { burn: { dps: 5, dur: 3 } } }), new Set());
          Kn().shake(18); Sfx.boom(1.5); Kn().fx.ring(bx, gy - 60, '#fff2b0', 260, 0.5, 12); KA.scatter(bx, gy - 60, '#ffd36b', 24, 600, 'ember', 8);
        },
        draw(c) {
          const a = fade(this.t, this.life, 5, 6), gy = groundY(bx, c0.y) ?? H;
          for (const [w, al, col] of [[150, 0.12, X.col], [80, 0.22, '#fff2b0'], [26, 0.6, '#ffffff']]) { c.globalAlpha = al * a; c.fillStyle = col; c.fillRect(bx - w / 2, -400, w, gy + 400); }
          c.globalAlpha = 1;
          S.glow(c, '#fff2b0', bx, gy, 110, 0.7 * a);
          // the lens up in the sky
          S.glow(c, '#ffd36b', bx, 40, 120, 0.6 * a); S.ring(c, bx, 40, 46, '#ffffff', 4, a);
          for (const [t, h] of heat) if (alive(t) && h > 0.3) { const q = t.center(); S.ring(c, q.x, q.y, 30 + h * 10, rgba('#ff8a3d', 0.8), 2 + h, Math.min(1, h)); }
        } });
    },
  });

  /* =============================================================== PANTHER */
  U('shadow', {
    id: 'shadow_bind', name: 'Shadow Bind', pose: 'summon', windup: 0.35, active: 0.2, recover: 0.3,
    dmg: 46, knock: 1000, lift: 0.7,
    blurb: 'your shadow pins every foe\'s shadow and hauls them in for one maul.',
    desc: 'Your shadow stretches across the ground and pins every foe\'s shadow, holding them in place. Then it hauls them all in to you for one huge maul.',
    svg: `<path d="M2 20h20" ${IS}/><path d="M12 20c-3-1-6-1-9 0M12 20c3-1 6-1 9 0" ${IS} stroke-width="3"/><path d="M8 4l1 6M12 3v7M16 4l-1 6" ${IS} stroke-width="2.6"/>`,
    cast(f, mv, act, X) {
      const fc0 = f.center();
      const binds = S.foes(f).filter(t => dist(t.center().x, t.center().y, fc0.x, fc0.y) < 1000).map((t, i) => { const q = t.center(); return { t, H: grip(f, t, 1.6, q.x, q.y, { k: 8 }), sx: q.x, sy: q.y, side: q.x >= fc0.x ? 1 : -1, i }; });
      Sfx.portal(); Kn().tint('#08060f', 0.45, 1.8);
      let mauled = false;
      scene(f, { life: 1.7,
        run() {
          const fc = f.center();
          for (const b of binds) {
            if (!held(b.t, b.H)) continue;
            if (this.t > 0.55) { const k = ezIn((this.t - 0.55) / 0.55); b.H.x = lerp(b.sx, fc.x + b.side * (70 + (b.i >> 1) * 26), k); b.H.y = lerp(b.sy, fc.y, k); }
          }
          if (this.t >= 1.15 && !mauled) {
            mauled = true;
            for (const b of binds) { letGo(b.t, b.H); if (alive(b.t)) S.hitOne(f, b.t, X.o({ dirX: b.side, dirY: -0.5 })); }
            Kn().shake(24); Kn().hitstop(0.1); Sfx.boom(1.6);
            S.vfx({ life: 0.35, draw(c, e, u) { const q = f.center(); for (const s of [-1, 1]) S.drawClaws(c, { x: q.x + s * 60, y: q.y, a: s > 0 ? 0.3 : Math.PI - 0.3, r: 150, t: u, life: 1 }, X.col, 4, 16); } });
          }
        },
        stop() { for (const b of binds) letGo(b.t, b.H); },
        draw(c) {
          const a = fade(this.t, this.life, 6, 4), fc = f.center(), gy = f.root.y;
          for (const b of binds) {
            if (!alive(b.t)) continue;
            const q = b.t.center(), ty = groundY(q.x, b.t.root.y) ?? b.t.root.y, reach = ez(this.t / 0.4);
            c.strokeStyle = rgba('#05030c', 0.85 * a); c.lineWidth = 16; c.lineCap = 'round';
            c.beginPath(); c.moveTo(fc.x, gy); c.quadraticCurveTo((fc.x + q.x) / 2, Math.max(gy, ty) + 30, lerp(fc.x, q.x, reach), lerp(gy, ty, reach)); c.stroke();
            c.strokeStyle = rgba(X.col, 0.5 * a); c.lineWidth = 3; c.stroke();
            if (reach >= 1 && !mauled) { c.fillStyle = rgba('#05030c', 0.8 * a); c.beginPath(); c.ellipse(q.x, ty, 46, 10, 0, 0, TAU); c.fill(); S.ring(c, q.x, q.y, 32, X.col, 3, a); }
          }
        } });
    },
  });

  /* =============================================================== TORTOISE */
  U('crystal', {
    id: 'crystal_bastion', name: 'Crystal Bastion', pose: 'roar', windup: 0.3, active: 0.2, recover: 0.3,
    dmg: 24, knock: 900, lift: 0.7,
    blurb: 'a crystal dome stores every blow, reflects every shot and bursts with it all.',
    desc: 'A crystal dome closes over you for three seconds. It absorbs every hit, throws enemy projectiles back and shoves foes that touch it, then shatters outward with everything it absorbed.',
    svg: `<path d="M3 19a9 9 0 0 1 18 0z" ${IF}/><path d="M7 19l2-6 3 6 3-6 2 6M9 13l3-4 3 4" ${IS} stroke="rgba(0,0,0,.35)"/>`,
    cast(f, mv, act, X) {
      const cap = 99999, shield0 = f.shield || 0, shieldT0 = f.shieldT || 0;
      f.shield = cap; f.shieldT = 3.3;
      let stored = 0, bounce = 0, done = false, push = 0;
      Sfx.shield(); Sfx.freeze();
      scene(f, { life: 3.0,
        run(dt) {
          const fc = f.center();
          stored = cap - Math.max(0, f.shield);
          for (const e of S.ents) if (!e.dead && e.vx != null && e.team && e.team !== f.team && dist(e.x, e.y, fc.x, fc.y) < 150 && e.reflectable !== false) { if (S.reflect(e, f)) { bounce++; Kn().fx.ring(e.x, e.y, '#ffffff', 40, 0.2, 3); Sfx.shield(); } }
          push -= dt;
          if (push <= 0) { push = 0.3; S.hitCircle(f, fc.x, fc.y, 140, X.o({ dmg: 3, knock: 520, lift: 0.3, away: true, quiet: true }), new Set()); }
        },
        done() { shatter(); },
        stop() { shatter(); },
        draw(c) {
          const fc = f.center(), k = ez(this.t / 0.25), r = 150 * k, glow = Math.min(1, (stored + bounce * 10) / 60);
          c.save(); c.translate(fc.x, f.root.y);
          c.fillStyle = rgba(X.col, 0.16 + glow * 0.16); c.strokeStyle = rgba('#ffffff', 0.8); c.lineWidth = 3;
          c.beginPath(); c.arc(0, 0, r, Math.PI, TAU); c.closePath(); c.fill(); c.stroke();
          c.strokeStyle = rgba(X.col, 0.6); c.lineWidth = 2;
          for (let i = 1; i < 6; i++) { const a = Math.PI + i / 6 * Math.PI; c.beginPath(); c.moveTo(0, -r * 0.25); c.lineTo(Math.cos(a) * r, Math.sin(a) * r); c.stroke(); }
          c.beginPath(); c.arc(0, 0, r * 0.6, Math.PI, TAU); c.stroke();
          c.restore();
          S.glow(c, X.col, fc.x, f.root.y - 60, 140 + glow * 80, 0.2 + glow * 0.4);
          if (stored + bounce > 0) { c.font = '800 18px Oxanium, system-ui, sans-serif'; c.textAlign = 'center'; c.fillStyle = '#ffffff'; c.fillText(Math.round(stored + bounce * 8), fc.x, f.root.y - r - 12); }
        } });
      function shatter() {
        if (done) return; done = true;
        stored = cap - Math.max(0, f.shield);
        f.shield = shield0; f.shieldT = shieldT0;
        if (!f.alive) return;
        const fc = f.center(), total = stored + bounce * 8;
        S.hitCircle(f, fc.x, fc.y, 330, X.o({ dmg: mv.dmg + Math.min(60, total * 1.2), away: true }), new Set());
        Kn().fx.chunks(fc.x, fc.y, mixHex(X.col, '#ffffff', 0.4), 34, 700, 10); Kn().fx.ring(fc.x, fc.y, X.col, 340, 0.5, 12);
        Kn().shake(16); Sfx.boom(1.3);
        if (total > 1) Kn().fx.text(fc.x, fc.y - 150, 'SHATTER ' + Math.round(total), '#e8f6ff', 24, { dur: 1 });
      }
    },
  });

  /* =============================================================== SKY WHALE */
  U('gravity', {
    id: 'leviathan_orbit', name: 'Leviathan Orbit', pose: 'summon', windup: 0.4, active: 0.2, recover: 0.4,
    dmg: 56, knock: 1300, lift: 0,
    blurb: 'the Sky Whale swims overhead, pulls foes into orbit and dives.',
    desc: 'The Sky Whale swims across the sky and its gravity pulls every foe into orbit around it, where they smash into each other. Then it breaches and dives, driving them all into the ground.',
    svg: `<path d="M3 12c4-5 11-5 15 0 1-2 2-3 3-3 0 2 0 4-1 5 1 2 1 4 1 5-1 0-2-1-3-3-4 5-11 5-15 0z" ${IF}/><circle cx="12" cy="12" r="10" ${IS} stroke-dasharray="2 3"/>`,
    cast(f, mv, act, X) {
      const dir = f.facing, x0 = clamp(f.center().x - dir * 520, 120, W - 120), x1 = clamp(f.center().x + dir * 520, 120, W - 120);
      const wy = 250;
      const wh = { x: x0, y: wy, a: 0 };
      const orb = S.foes(f).slice(0, 8).map((t, i) => { const q = t.center(); return { t, H: grip(f, t, 3.4, q.x, q.y, { k: 5 }), r: i % 2 ? 150 : 235, w: (i % 2 ? -1 : 1) * (2.6 + (i >> 1) * 0.3), ph: i * 1.7 }; });
      const pairCd = new Map();
      let dove = false, tick = 0.4;
      Sfx.rift(); Kn().tint('#140c30', 0.35, 3.4);
      scene(f, { life: 3.3,
        run(dt) {
          const u = clamp(this.t / 2.5, 0, 1);
          if (!dove) { wh.x = lerp(x0, x1, u); wh.y = wy + Math.sin(u * Math.PI * 2) * 30; wh.a = Math.cos(u * Math.PI * 2) * 0.08; }
          for (const o of orb) if (held(o.t, o.H)) { const ang = o.ph + this.t * o.w; o.H.x = wh.x + Math.cos(ang) * o.r; o.H.y = wh.y + Math.sin(ang) * o.r * 0.7; }
          // orbiting foes collide with each other
          for (let i = 0; i < orb.length; i++) for (let j = i + 1; j < orb.length; j++) {
            const A = orb[i], B = orb[j];
            if (!held(A.t, A.H) || !held(B.t, B.H)) continue;
            const qa = A.t.center(), qb = B.t.center(), key = i * 16 + j;
            if (dist(qa.x, qa.y, qb.x, qb.y) < 70 && (pairCd.get(key) || 0) < this.t) {
              pairCd.set(key, this.t + 0.5);
              for (const t of [A.t, B.t]) S.hitOne(f, t, X.o({ dmg: 16, knock: 0, lift: 0, quiet: true, brk: 1 }));
              const mx = (qa.x + qb.x) / 2, my = (qa.y + qb.y) / 2; Kn().fx.ring(mx, my, '#ffffff', 70, 0.25, 5); Kn().fx.burst(mx, my, X.col, 10, 300); Sfx.impact(); Kn().shake(5);
            }
          }
          tick -= dt;
          if (tick <= 0) { tick = 0.4; for (const o of orb) if (held(o.t, o.H)) S.hitOne(f, o.t, X.o({ dmg: 3.5, knock: 0, lift: 0, quiet: true })); }
          if (this.t >= 2.5 && !dove) {
            dove = true;
            for (const o of orb) { letGo(o.t, o.H); if (alive(o.t)) S.hitOne(f, o.t, X.o({ dirX: Math.sign(o.t.center().x - wh.x) * 0.2, dirY: 1 })); }
            Kn().shake(26); Kn().hitstop(0.08); Sfx.boom(1.9); Sfx.splash();
            const gy = groundY(wh.x, wh.y) ?? H - 160;
            Kn().fx.ring(wh.x, gy, X.col, 460, 0.6, 16); Kn().fx.burst(wh.x, gy, X.col, 40, 760, { kind: 'drop', add: false, g: 1200 });
            S.hitCircle(f, wh.x, gy - 60, 260, X.o({ dmg: 12, knock: 900, lift: 1.0, away: true }), new Set(orb.map(o => o.t)));
          }
          if (dove) { wh.y += 2400 * dt; wh.a = lerp(wh.a, dir * 1.2, 0.2); }
        },
        stop() { for (const o of orb) letGo(o.t, o.H); },
        draw(c) {
          const a = fade(this.t, this.life, 3, 4);
          for (const o of orb) if (held(o.t, o.H)) { c.globalAlpha = 0.35 * a; c.strokeStyle = X.col; c.lineWidth = 2; c.setLineDash([6, 8]); c.beginPath(); c.ellipse(wh.x, wh.y, o.r, o.r * 0.7, 0, 0, TAU); c.stroke(); c.setLineDash([]); }
          c.globalAlpha = a;
          drawWhale(c, wh.x, wh.y, dove ? dir : (x1 >= x0 ? 1 : -1), wh.a, X, this.t);
          c.globalAlpha = 1;
        } });
    },
  });
  // a celestial sky whale: gradient hide, dorsal ridge, throat pleats, mouth line, two pectoral fins, barnacles,
  // a glowing constellation along its back and a wake of star-dust bubbles shed from the flukes
  function drawWhale(c, x, y, dir, rot, X, t) {
    S.glow(c, X.col, x, y, 360, 0.3);
    c.save(); c.translate(x, y); c.scale(dir, 1); c.rotate(rot);
    const tail = Math.sin(t * 4) * 0.3, A = 0.8;
    const back = mixHex(X.deep, '#000000', 0.35), pale = mixHex(X.col, '#ffffff', 0.55);
    // star-dust wake streaming off the tail
    for (let i = 0; i < 14; i++) {
      const k = ((t * 0.9 + i / 14) % 1), bx = -300 - k * 260, by = Math.sin(i * 2.3 + t * 2) * (20 + k * 60);
      c.fillStyle = rgba(i % 3 ? X.col : '#ffffff', (1 - k) * 0.55);
      c.beginPath(); c.arc(bx, by, (1 - k) * (3 + (i % 4) * 2), 0, TAU); c.fill();
    }
    // far pectoral fin, tucked behind the body in shade
    c.save(); c.translate(70, 40); c.rotate(-0.2 + Math.sin(t * 3 + 1) * 0.2);
    c.fillStyle = rgba(back, A); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(40, 50, 20, 110); c.quadraticCurveTo(-10, 60, -20, 0); c.fill(); c.restore();
    // flukes, notched, with a lit edge
    c.save(); c.translate(-250, 0); c.rotate(tail);
    const fl = new Path2D(); fl.moveTo(0, -6); fl.quadraticCurveTo(-60, -84, -140, -92); fl.quadraticCurveTo(-118, -50, -96, -14); fl.lineTo(-108, 0); fl.lineTo(-96, 14);
    fl.quadraticCurveTo(-118, 50, -140, 92); fl.quadraticCurveTo(-60, 84, 0, 6); fl.closePath();
    c.fillStyle = rgba(X.deep, A); c.fill(fl);
    c.strokeStyle = rgba(pale, 0.5); c.lineWidth = 2.5; c.stroke(fl);
    c.restore();
    // body: dark back fading to a pale belly
    const body = new Path2D(); body.moveTo(-262, 0); body.quadraticCurveTo(-120, -112, 120, -96); body.quadraticCurveTo(262, -82, 272, -4);
    body.quadraticCurveTo(255, 78, 100, 92); body.quadraticCurveTo(-120, 82, -262, 0); body.closePath();
    const g = c.createLinearGradient(0, -100, 0, 92);
    g.addColorStop(0, rgba(back, A)); g.addColorStop(0.45, rgba(X.deep, A)); g.addColorStop(0.75, rgba(mixHex(X.deep, X.col, 0.5), A)); g.addColorStop(1, rgba(pale, A));
    c.fillStyle = g; c.fill(body);
    c.save(); c.clip(body);
    // throat pleats: long grooves sweeping back from the jaw along the belly
    c.strokeStyle = rgba(X.deep, 0.45); c.lineWidth = 2;
    for (let i = 0; i < 7; i++) { const yy = 30 + i * 9; c.beginPath(); c.moveTo(245 - i * 6, yy - 8); c.quadraticCurveTo(80, yy + 14, -90 + i * 10, yy - 4 - i * 3); c.stroke(); }
    // a moonlit sheen along the back
    c.strokeStyle = rgba(pale, 0.35); c.lineWidth = 5; c.beginPath(); c.moveTo(-200, -40); c.quadraticCurveTo(-40, -98, 160, -78); c.stroke();
    c.restore();
    c.strokeStyle = rgba(back, 0.85); c.lineWidth = 3; c.stroke(body);
    // dorsal ridge: a row of small knobbed plates
    c.fillStyle = rgba(back, 0.9);
    for (let i = 0; i < 7; i++) { const u = i / 6, rx = -170 + u * 260, ry = -62 - Math.sin(u * Math.PI) * 32; c.beginPath(); c.moveTo(rx - 9, ry + 6); c.lineTo(rx, ry - 9 - (i === 3 ? 6 : 0)); c.lineTo(rx + 9, ry + 6); c.fill(); }
    // mouth line curving back from the snout, and the eye under a heavy brow
    c.strokeStyle = rgba(back, 0.9); c.lineWidth = 3; c.beginPath(); c.moveTo(270, 6); c.quadraticCurveTo(225, 22, 168, 14); c.stroke();
    c.fillStyle = rgba(back, 0.9); c.beginPath(); c.ellipse(190, -28, 18, 6, -0.15, 0, TAU); c.fill();
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(190, -16, 9, 0, TAU); c.fill();
    c.fillStyle = rgba(X.deep, 1); c.beginPath(); c.arc(193, -16, 4.5, 0, TAU); c.fill();
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(191, -19, 1.8, 0, TAU); c.fill();
    // barnacle clusters on the head and jaw
    for (const [bx, by, r] of [[222, -52, 6], [232, -44, 4], [212, -60, 3.5], [150, 34, 4], [160, 40, 3], [-60, -84, 3.5]]) {
      c.fillStyle = rgba(pale, 0.75); c.beginPath(); c.arc(bx, by, r, 0, TAU); c.fill();
      c.fillStyle = rgba(back, 0.8); c.beginPath(); c.arc(bx, by, r * 0.4, 0, TAU); c.fill();
    }
    // constellation along the flank: glowing stars joined by faint lines, twinkling in turn
    const stars = [[-170, -18], [-118, -44], [-60, -58], [0, -46], [48, -62], [104, -50], [-30, -18]];
    c.strokeStyle = rgba(X.col, 0.45); c.lineWidth = 1.5; c.beginPath();
    c.moveTo(stars[0][0], stars[0][1]); for (let i = 1; i < 6; i++) c.lineTo(stars[i][0], stars[i][1]); c.moveTo(stars[2][0], stars[2][1]); c.lineTo(stars[6][0], stars[6][1]); c.stroke();
    stars.forEach(([sx, sy], i) => {
      const tw = 0.6 + 0.4 * Math.sin(t * 5 + i * 1.7), r = (i % 3 === 1 ? 5 : 3.5) * tw;
      c.fillStyle = rgba(X.col, 0.35 * tw); c.beginPath(); c.arc(sx, sy, r * 2.6, 0, TAU); c.fill();
      c.fillStyle = rgba('#ffffff', 0.9); c.beginPath(); c.moveTo(sx, sy - r * 1.6); c.lineTo(sx + r * 0.45, sy); c.lineTo(sx, sy + r * 1.6); c.lineTo(sx - r * 0.45, sy); c.fill();
      c.beginPath(); c.moveTo(sx - r * 1.6, sy); c.lineTo(sx, sy + r * 0.45); c.lineTo(sx + r * 1.6, sy); c.lineTo(sx, sy - r * 0.45); c.fill();
    });
    // near pectoral fin, in front, with its own bones
    c.save(); c.translate(40, 52); c.rotate(0.5 + Math.sin(t * 3) * 0.25);
    const fin = new Path2D(); fin.moveTo(-14, -6); fin.quadraticCurveTo(34, 40, 10, 118); fin.quadraticCurveTo(-26, 60, -22, 0); fin.closePath();
    c.fillStyle = rgba(mixHex(X.deep, X.col, 0.55), 0.85); c.fill(fin);
    c.strokeStyle = rgba(back, 0.8); c.lineWidth = 2.5; c.stroke(fin);
    c.strokeStyle = rgba(pale, 0.45); c.lineWidth = 1.5; for (const o of [-6, 2]) { c.beginPath(); c.moveTo(o - 4, 8); c.quadraticCurveTo(o + 10, 50, o + 4, 96); c.stroke(); }
    c.restore();
    c.restore();
  }

  /* =============================================================== BAT */
  U('echo', {
    id: 'sonar_return', name: 'Sonar Return', pose: 'roar', windup: 0.35, active: 0.2, recover: 0.3,
    dmg: 15, knock: 700, lift: 0.4,
    blurb: 'a sonar wave rolls out, and the echo hits hardest the farther it went.',
    desc: 'A sonar wave rolls out across the arena and marks every foe. When the echo returns, each foe is hit harder the farther away it was marked, and pulled back toward you.',
    svg: `<circle cx="12" cy="12" r="2.5" ${IF}/><path d="M7 7a7 7 0 0 0 0 10M17 7a7 7 0 0 1 0 10" ${IS}/><path d="M3 4a12 12 0 0 0 0 16M21 4a12 12 0 0 1 0 16" ${IS} stroke-dasharray="2 3"/>`,
    cast(f, mv, act, X) {
      const c0 = f.center(), marks = new Map(), RM = 1400;
      Sfx.zap();
      scene(f, { life: 2.0,
        run() {
          const fc = f.center();
          if (this.t < 0.8) { const r = RM * ez(this.t / 0.8); for (const t of S.foes(f)) { if (marks.has(t)) continue; const q = t.center(), d = dist(q.x, q.y, c0.x, c0.y); if (d < r) { marks.set(t, { d, hit: false }); if (typeof sonarMark === 'function') sonarMark(t, 1); Kn().fx.ring(q.x, q.y, X.col, 50, 0.3, 3); } } }
          else if (this.t > 1.1) {
            const r = RM * (1 - ez((this.t - 1.1) / 0.8));
            for (const [t, m] of marks) {
              if (m.hit || !alive(t)) continue;
              const q = t.center();
              if (dist(q.x, q.y, fc.x, fc.y) >= r) {
                m.hit = true;
                S.hitOne(f, t, X.o({ dmg: mv.dmg + m.d * 0.05, knock: 500 + m.d * 0.3, dirX: Math.sign(fc.x - q.x) || 1, dirY: -0.4, st: { confuse: 1 } }));
                if (m.d > 500) Kn().fx.text(q.x, q.y - 100, Math.round(m.d / 10) + 'm', hot(X.col), 18, { dur: 0.6 });
              }
            }
          }
        },
        draw(c) {
          const fc = f.center();
          if (this.t < 0.8) { const u = this.t / 0.8, r = RM * ez(u); for (let i = 0; i < 3; i++) S.ring(c, c0.x, c0.y, Math.max(1, r - i * 30), i ? X.col : '#ffffff', 5 - i, (1 - u) * 0.8); }
          else if (this.t > 1.1) { const u = (this.t - 1.1) / 0.8, r = RM * (1 - ez(u)); for (let i = 0; i < 3; i++) S.ring(c, fc.x, fc.y, Math.max(1, r + i * 30), i ? X.col : '#ffffff', 5 - i, 0.3 + u * 0.6); }
          for (const [t, m] of marks) if (!m.hit && alive(t)) { const q = t.center(); S.ring(c, q.x, q.y, 26 + Math.sin(this.t * 12) * 4, X.col, 2, 0.8); }
          // the colony wheels around you while the wave is out
          for (let i = 0; i < 10; i++) { const a = this.t * 4 + i / 10 * TAU, r = 90 + (i % 3) * 20; const x = fc.x + Math.cos(a) * r, y = fc.y - 30 + Math.sin(a) * r * 0.5; c.fillStyle = rgba(X.deep, 0.9); c.beginPath(); c.moveTo(x - 10, y); c.lineTo(x, y + Math.sin(this.t * 30 + i) * 5); c.lineTo(x + 10, y); c.lineTo(x, y + 4); c.fill(); }
        } });
    },
  });

  /* =============================================================== SCARAB */
  U('midas', {
    id: 'midas_touch', name: 'Midas Touch', pose: 'cast', windup: 0.3, active: 0.2, recover: 0.3,
    dmg: 18, knock: 900, lift: 0.8,
    blurb: 'every foe turns to gold; chip the statues for damage and gems.',
    desc: 'Every foe is turned into a gold statue for three seconds. Each hit you land chips gold off for extra damage and spills gems, and a statue chipped bare shatters. Statues you leave alone turn back.',
    svg: `<path d="M9 3h6v4l2 2v12H7V9l2-2z" ${IF}/><circle cx="12" cy="13" r="2.5" ${ID}/><path d="M4 5l1 1M20 5l-1 1M12 0v2" ${IS}/>`,
    cast(f, mv, act, X) {
      const statues = new Map();
      for (const t of S.foes(f).slice(0, 8)) {
        const q = t.center(), dur = 3 * (t.isPlayer || t.human ? 0.5 : t.kind === 'boss' ? 0.7 : 1);
        t.status.gilded = Math.max(t.status.gilded || 0, dur); t.status.freeze = Math.max(t.status.freeze, dur); t.action = null;
        statues.set(t, { gold: 3 + Math.round(t.maxHp / 200), H: grip(f, t, dur, q.x, q.y, { snap: true }), chip: 0 });
        Kn().fx.ring(q.x, q.y, '#ffd34d', 90, 0.35, 6);
      }
      Sfx.pickup(); Kn().tint('#2a1d00', 0.3, 1.2);
      const g = S.gimmick(f, { name: 'MIDAS', silent: true, life: 3.1,
        hit(t, o) {
          const s = statues.get(t);
          if (!s || s.gold <= 0 || !held(t, s.H)) return;
          s.gold--; s.chip++;
          const q = t.center();
          S.hitOne(f, t, X.o({ slot: 'ult', gimSrc: true, noGain: true, dmg: 9, knock: 0, lift: 0, quiet: true }));
          Kn().fx.chunks(q.x, q.y, '#ffd34d', 6, 320, 6);
          if (f.isPlayer && s.chip % 2 === 0) Kn().gems(1, q.x, q.y - 40);
          if (s.gold <= 0) shatter(t, s, true);
        },
        end() { for (const [t, s] of statues) if (held(t, s.H)) shatter(t, s, false); },
      });
      function shatter(t, s, broke) {
        letGo(t, s.H); t.status.freeze = 0; t.status.gilded = 0;
        if (!alive(t)) return;
        const q = t.center();
        S.hitOne(f, t, X.o({ slot: 'ult', gimSrc: true, dmg: broke ? 30 : mv.dmg, dirX: Math.sign(q.x - f.root.x) || 1, dirY: -0.6 }));
        Kn().fx.chunks(q.x, q.y, '#ffd34d', broke ? 26 : 10, 560, 9);
        if (broke) { Kn().fx.text(q.x, q.y - 110, 'SHATTERED', '#ffd34d', 24, { dur: 0.9 }); if (f.isPlayer) Kn().gems(3, q.x, q.y - 40); Sfx.boom(1); }
      }
      return g;
    },
  });

  /* =============================================================== OWL */
  U('time', {
    id: 'hour_reversal', name: 'Hour Reversal', pose: 'cast', windup: 0.3, active: 0.2, recover: 0.3,
    dmg: 14, knock: 600, lift: 0.5,
    blurb: 'mark a moment, fight on, then snap back to it while your hits land again.',
    desc: 'The Owl marks this moment. Fight on for three seconds, then time snaps back: you return to where you stood with the health you had then, while every hit you landed in between replays on the foes.',
    svg: `<circle cx="12" cy="12" r="8.5" ${IS}/><path d="M12 7v5l-3 2" ${IS}/><path d="M3 6V2M3 6h4" ${IS}/><path d="M3.5 6A9 9 0 0 1 8 3.6" ${IS}/>`,
    cast(f, mv, act, X) {
      const mark = { x: f.root.x, y: f.root.y, hp: f.hp }, c0 = f.center(), log = [];
      S.hitCircle(f, c0.x, c0.y, 240, X.o({ away: true, st: { chill: 1 } }), new Set());
      Sfx.charge(); Kn().fx.ring(c0.x, c0.y, '#ffe9a8', 240, 0.5, 8);
      const ghost = S.add({ layer: 'back', life: 3.2, owner: f,
        update() { if (!f.alive || f.gim !== g) return false; if (this.t >= this.life) return false; },
        draw(c) {
          const k = clamp(this.t / 3, 0, 1);
          // the marked spot: a ticking clock face where you will return
          c.globalAlpha = 0.6; S.ring(c, c0.x, c0.y, 70, '#ffe9a8', 3, 1); S.ring(c, c0.x, c0.y, 76, X.col, 2, 1);
          c.strokeStyle = '#ffffff'; c.lineWidth = 3; c.lineCap = 'round';
          c.beginPath(); c.moveTo(c0.x, c0.y); c.lineTo(c0.x + Math.cos(-Math.PI / 2 + k * TAU) * 56, c0.y + Math.sin(-Math.PI / 2 + k * TAU) * 56); c.stroke();
          c.beginPath(); c.moveTo(c0.x, c0.y); c.lineTo(c0.x + Math.cos(-Math.PI / 2 + k * 1.2) * 36, c0.y + Math.sin(-Math.PI / 2 + k * 1.2) * 36); c.stroke();
          for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; c.fillStyle = i / 12 < k ? '#ffe9a8' : rgba('#ffffff', 0.35); c.fillRect(c0.x + Math.cos(a) * 64 - 2, c0.y + Math.sin(a) * 64 - 2, 4, 4); }
          c.globalAlpha = 1;
          const fc = f.center(); c.strokeStyle = rgba('#ffe9a8', 0.35); c.setLineDash([5, 7]); c.lineWidth = 2; c.beginPath(); c.moveTo(fc.x, fc.y); c.lineTo(c0.x, c0.y); c.stroke(); c.setLineDash([]);
        } });
      const g = S.gimmick(f, { name: 'REVERSAL', silent: true, life: 3,
        hit(t, o, dmg) { if (log.length < 30) log.push({ t, dmg, dirX: Math.sign(o.dirX) || f.facing }); },
        end() {
          if (!f.alive || f.gone) return;
          const from = f.center();
          Kn().teleport(f, mark.x, mark.y - 4);
          if (f.hp < mark.hp) f.hp = mark.hp;
          f.invuln = Math.max(f.invuln, 0.5);
          const to = f.center();
          Kn().fx.arc(from.x, from.y, to.x, to.y, '#ffe9a8', 0.3); Kn().fx.ring(to.x, to.y, '#ffe9a8', 160, 0.45, 8); Sfx.blink();
          Kn().fx.text(to.x, to.y - 130, 'REVERSAL', '#ffe9a8', 26, { dur: 1 });
          log.forEach((h, i) => S.after(0.15 + i * 0.05, () => {
            if (!f.alive || !alive(h.t)) return;
            const q = h.t.center();
            S.hitOne(f, h.t, X.o({ slot: 'ult', gimSrc: true, noGain: true, dmg: h.dmg * 0.85, knock: 260, lift: 0.2, dirX: h.dirX, quiet: i > 0 }));
            Kn().fx.ring(q.x, q.y, '#ffe9a8', 60, 0.25, 4);
          }));
        },
      });
      return ghost;
    },
  });

  /* =============================================================== DRAGON */
  U('dragon', {
    id: 'wyrm_ring', name: 'Ring of the Wyrm', pose: 'roar', windup: 0.4, active: 0.2, recover: 0.4,
    dmg: 38, knock: 1000, lift: 1.4,
    blurb: 'the wyrm coils a closing ring of fire around your foes, then it erupts.',
    desc: 'The Elder Wyrm coils around your aim in a ring of fire that closes in for three seconds, burning and herding every foe toward the middle. When the ring closes, the centre erupts in a pillar of fire.',
    svg: `<circle cx="12" cy="12" r="8" ${IS} stroke-width="2.8" stroke-dasharray="4 2"/><path d="M12 15c-2 0-3-2-2-4 1 1 2 1 2-1 1 1 3 2 2 4-.4 1-1 1-2 1z" ${IF}/><path d="M19 6l3-2-1 3" ${IF}/>`,
    cast(f, mv, act, X) {
      const A = aimAt(f, act), cx = arenaX(A.x), cy = clamp(A.y, 180, H - 220);
      const R0 = 640, R1 = 110;
      let R = R0, tick = 0;
      Sfx.cast('dragon'); Kn().tint('#2a0800', 0.3, 3.4);
      scene(f, { life: 3.0,
        run(dt) {
          R = lerp(R0, R1, ezIn(this.t / 3));
          tick -= dt;
          for (const t of S.foes(f)) {
            const q = t.center(), d = dist(q.x, q.y, cx, cy);
            if (d > R - 40) { S.pull(t, cx, cy, 700 + (d - R) * 2); if (tick <= 0) S.hitOne(f, t, X.o({ dmg: 4, knock: 0, lift: 0, quiet: true, st: { burn: { dps: 4, dur: 2 } } })); }
          }
          if (tick <= 0) tick = 0.3;
        },
        done() {
          S.hitCircle(f, cx, cy, 240, X.o({ dirX: 0, dirY: -1, st: { burn: { dps: 6, dur: 3 } } }), new Set());
          Kn().shake(26); Kn().hitstop(0.08); Sfx.boom(2);
          Kn().fx.ring(cx, cy, '#ffd36b', 300, 0.6, 16); KA.scatter(cx, cy, '#ff8a3d', 34, 800, 'ember', 9);
          S.vfx({ life: 0.8, draw(c, e, u) { const w = 200 * (1 - u * 0.5); const gr = c.createLinearGradient(0, cy + 80, 0, -200); gr.addColorStop(0, rgba('#ffffff', 1 - u)); gr.addColorStop(0.3, rgba('#ffd36b', 0.9 * (1 - u))); gr.addColorStop(1, 'rgba(255,90,20,0)'); c.globalCompositeOperation = 'lighter'; c.fillStyle = gr; c.fillRect(cx - w / 2, -200, w, cy + 280); c.globalCompositeOperation = 'source-over'; } });
        },
        draw(c) {
          const a = fade(this.t, this.life, 4, 8), t = this.t;
          // the floor of the ring: a dark scorched band under a molten rim
          c.save(); c.lineWidth = 26; c.strokeStyle = rgba(DRG.soot, 0.5 * a); c.beginPath(); c.ellipse(cx, cy, R, R * 0.62, 0, 0, TAU); c.stroke();
          c.globalCompositeOperation = 'lighter';
          c.lineWidth = 6; c.strokeStyle = rgba(DRG.red, 0.7 * a); c.stroke();
          c.lineWidth = 2; c.strokeStyle = rgba(DRG.ember, 0.9 * a); c.stroke();
          // flame tongues: tall, layered and licking inward, each with a white-hot core
          for (let i = 0; i < 56; i++) {
            const ang = i / 56 * TAU, x = cx + Math.cos(ang) * R, y = cy + Math.sin(ang) * R * 0.62;
            const fl = Math.sin(t * 17 + i * 2.3) * 0.5 + 0.5, h = 34 + fl * 34 + (i % 4 === 0 ? 18 : 0), lean = -Math.cos(ang) * 10;
            c.fillStyle = rgba(i % 2 ? DRG.red : '#ff7a24', 0.55 * a);
            c.beginPath(); c.moveTo(x - 13, y); c.quadraticCurveTo(x - 6 + lean * 0.5, y - h * 0.6, x + lean, y - h); c.quadraticCurveTo(x + 6 + lean * 0.5, y - h * 0.5, x + 13, y); c.fill();
            c.fillStyle = rgba(DRG.ember, 0.6 * a);
            c.beginPath(); c.moveTo(x - 5, y); c.quadraticCurveTo(x + lean * 0.4, y - h * 0.55, x + lean * 0.6, y - h * 0.6); c.quadraticCurveTo(x + 3, y - h * 0.3, x + 5, y); c.fill();
          }
          c.restore();
          // the Elder Wyrm: a plated serpent body swimming the ring, its head always turned to the prey inside
          const head = t * 2.4, n = 34, pts = [];
          for (let i = 0; i < n; i++) { const g = head - i * 0.12; pts.push({ x: cx + Math.cos(g) * R + Math.sin(t * 6 - i * 0.6) * 4, y: cy + Math.sin(g) * R * 0.62 - 22 + Math.cos(t * 6 - i * 0.6) * 5 }); }
          DRG.body(c, pts, 26 * Math.min(1, R / 300 + 0.5), 5, 0.96 * a);
          const hx = pts[0].x, hy = pts[0].y, tang = Math.atan2(Math.cos(head) * 0.62, -Math.sin(head));
          const toC = Math.atan2(cy - hy, cx - hx), hang = tang + clamp(((toC - tang + Math.PI * 3) % TAU) - Math.PI, -0.7, 0.7);
          const jaw = 0.55 + 0.45 * Math.sin(t * 9);
          // a stream of embers poured from the jaws toward the centre
          c.save(); c.globalCompositeOperation = 'lighter';
          const mx = hx + Math.cos(hang) * 44, my = hy + Math.sin(hang) * 44;
          for (let k = 0; k < 7; k++) { const q = ((t * 2.2 + k / 7) % 1), px = lerp(mx, cx, q * 0.55), py = lerp(my, cy, q * 0.55) + Math.sin(t * 13 + k) * 6; S.glow(c, k % 2 ? DRG.gold : DRG.ember, px, py, 22 - q * 12, 0.6 * (1 - q) * a); }
          c.restore();
          DRG.head(c, hx, hy, hang, 1.05, jaw, a);
          // the heat collecting at the heart of the ring before it erupts
          const charge = t / 3;
          c.save(); c.globalCompositeOperation = 'lighter';
          S.glow(c, DRG.red, cx, cy, R * 0.85, 0.1 * a);
          S.glow(c, DRG.ember, cx, cy, 30 + charge * 70, (0.25 + charge * 0.5) * a);
          c.restore();
          S.ring(c, cx, cy, 30 + 20 * Math.sin(t * 8), DRG.ember, 3, 0.5 * a);
        } });
    },
  });

  /* ----------------------------------------------------------- install into the kits */
  for (const el in D) {
    const K = KITS[el];
    if (!K) continue;
    const mv = D[el];
    mv.slot = 'ult'; mv.kind = 'spell'; mv.type = 'unleash';
    if (mv.cd == null) mv.cd = 1;
    if (mv.svg) { AB_ICONS['ab_' + mv.id] = mv.svg; mv.icon = 'ab_' + mv.id; }
    S.define(mv);
    K.moves[3] = mv;
    if (mv.blurb) K.blurb = K.blurb.replace(/\s*Unleash:[^]*$/, '') + ' Unleash: ' + mv.blurb.charAt(0).toUpperCase() + mv.blurb.slice(1);
  }
  return D;
})();
