'use strict';
/* =========================================================================
   Spirit kits, part 5: the reworked six. Bloodhound, Panther, Scarab,
   Tortoise, Dragon and Sun Lion each get their own poses, art and a
   mechanic nothing else in the roster has (Bleed, shadow echoes,
   ricochet coins and pickups, rolling shell, dive-bombs, shadow bursts).
   ========================================================================= */

/* ---------------------------------------------------------------- helpers */
// Bleed: stacks (max 6) on a foe; ticks every half second and hurts twice as
// much while the foe is moving or airborne. Popping cashes every stack at once.
const BLEED = {
  stacks(t) { return t && t._bleed && t._bleed.T > 0 ? t._bleed.n : 0; },
  add(f, t, n, X) {
    if (!t || !t.alive || t.gone) return;
    const b = t._bleed || (t._bleed = { n: 0, T: 0, ent: null });
    b.n = Math.min(6, (b.T > 0 ? b.n : 0) + n); b.T = 4.5; b.f = f; b.X = X;
    if (b.ent && !b.ent.dead) return;
    b.ent = S_.add({ layer: 'front', life: 600, owner: f, cleanup: true, acc: 0.5,
      update(dt) {
        if (!t.alive || t.gone || b.n <= 0 || !b.f.alive) { b.n = 0; b.T = 0; return false; }
        b.T -= dt;
        if (b.T <= 0) { b.n = 0; return false; }
        this.acc -= dt;
        if (this.acc <= 0) {
          this.acc = 0.5;
          const moving = !t.root.grounded || Math.abs(t.root.vx) > 140;
          S_.hitOne(b.f, t, b.X.o({ dmg: b.n * 0.6 * (moving ? 2 : 1), knock: 0, lift: 0, quiet: true, noGain: true, brk: 0.15 }));
          const c = t.center();
          for (let i = 0; i < 2 + b.n; i++) S_.K.fx.add({ kind: 'drop', x: c.x + rand(-12, 12), y: c.y + rand(-20, 10), vx: rand(-60, 60), vy: rand(-140, -20), g: 900, color: moving ? '#ff2a4c' : '#b8102e', size: moving ? 5 : 4, life: 0.45, add: false });
        }
      },
      draw(c) {
        if (b.n <= 0) return;
        const h = t.pts[P.HEAD];
        for (let i = 0; i < b.n; i++) {
          const x = h.x - (b.n - 1) * 5 + i * 10, y = h.y - 30 * t.s - Math.abs(Math.sin(this.t * 6 + i)) * 2;
          c.fillStyle = '#5a0616'; c.beginPath(); c.moveTo(x, y - 6); c.quadraticCurveTo(x + 5, y + 1, x, y + 4); c.quadraticCurveTo(x - 5, y + 1, x, y - 6); c.fill();
          c.fillStyle = '#e8203f'; c.beginPath(); c.arc(x, y + 0.5, 2.6, 0, TAU); c.fill();
        }
      } });
  },
  // cash every stack in one burst; returns the stacks popped
  pop(f, t, X, mul = 1) {
    const n = BLEED.stacks(t);
    if (!n) return 0;
    t._bleed.n = 0; t._bleed.T = 0;
    S_.hitOne(f, t, X.o({ dmg: n * 3.2 * mul, knock: 120, lift: 0.1, dirX: f.facing, dirY: -0.3, st: { leech: 0.5 } }));
    const c = t.center();
    S_.K.fx.burst(c.x, c.y, '#e8203f', 10 + n * 3, 320);
    S_.K.fx.ring(c.x, c.y, '#ff4d6a', 40 + n * 10, 0.25, 6);
    Sfx.impact('crimson', true);
    return n;
  },
};

// parallel raking arcs centred on (x, y), facing ang; u is 0..1 progress
function clawArcs(c, x, y, ang, R, col, n, u, w = 5) {
  const a = 1 - u, sweep = 1.3;
  for (let i = 0; i < n; i++) {
    const r = R - (i - (n - 1) / 2) * 11;
    const a0 = ang - sweep / 2, a1 = a0 + sweep * Math.min(1, u * 2.2);
    c.strokeStyle = rgba(col, 0.9 * a); c.lineWidth = w * (1 - u * 0.6); c.lineCap = 'round';
    c.beginPath(); c.arc(x, y, Math.max(1, r), a0, a1); c.stroke();
  }
}

// a hooked dragon talon: a curved blade with a thick root and a sharp barb
function talon(c, x, y, ang, len, col, edge) {
  c.save(); c.translate(x, y); c.rotate(ang);
  c.fillStyle = col;
  c.beginPath(); c.moveTo(0, -len * 0.16); c.quadraticCurveTo(len * 0.7, -len * 0.3, len, len * 0.08);
  c.quadraticCurveTo(len * 0.62, -len * 0.04, 0, len * 0.16); c.closePath(); c.fill();
  c.strokeStyle = edge; c.lineWidth = 2; c.beginPath(); c.moveTo(len * 0.12, -len * 0.12); c.quadraticCurveTo(len * 0.7, -len * 0.27, len * 0.98, len * 0.06); c.stroke();
  c.restore();
}

// a faceted crystal shell (dome with plates), centred at x,y
function crystalShell(c, x, y, r, rot, col, deep, a = 1) {
  c.save(); c.globalAlpha = a; c.translate(x, y); c.rotate(rot);
  c.fillStyle = deep; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
  c.fillStyle = col;
  for (let i = 0; i < 6; i++) {
    const q = i / 6 * TAU;
    c.beginPath(); c.moveTo(Math.cos(q) * r * 0.36, Math.sin(q) * r * 0.36);
    c.lineTo(Math.cos(q - 0.42) * r * 0.9, Math.sin(q - 0.42) * r * 0.9); c.lineTo(Math.cos(q + 0.42) * r * 0.9, Math.sin(q + 0.42) * r * 0.9); c.closePath(); c.fill();
  }
  c.fillStyle = mixHex(col, '#ffffff', 0.45);
  c.beginPath(); for (let i = 0; i < 6; i++) { const q = i / 6 * TAU; i ? c.lineTo(Math.cos(q) * r * 0.32, Math.sin(q) * r * 0.32) : c.moveTo(r * 0.32, 0); } c.closePath(); c.fill();
  c.restore(); c.globalAlpha = 1;
}

/* ================================================================ BLOODHOUND */
KIT('crimson', {
  blurb: 'The relentless tracker. Its mauling paws open wounds that Bleed harder the more prey runs, its blood chain drags it onto the hunt and its Red Moon sends it into a frenzy. Unleash: Red Moon Frenzy.',
  moves: [
    {
      id: 'rending_maul', name: 'Rending Maul', melee: true, pose: 'maul', poses: ['maul', 'maul', 'maul'],
      desc: 'Two overhead mauls that each add a Bleed stack (Bleed hurts twice as much while the foe moves), then a crushing maul that pops every stack at once and heals you.',
      cd: 0.32, windup: 0.08, active: 0.12, recover: 0.13, reach: 66, dmg: 7, knock: 240, lift: 0.2, gain: 7,
      svg: `<path d="M5 3c1 5 1 10-1 16M10 3c1 5 1 10-1 17M15 3c1 5 1 10-1 16" ${IS} stroke-width="2.4"/><path d="M19 15c0 2-1 4-2 4s-2-2-2-4 2-4 2-4 2 2 2 4z" ${IF}/>`,
      cast(f, mv, act, X) {
        const fin = act.comboStep === 2, a = f.aim, k = f.facing;
        const frenzy = (f.frenzyUntil || 0) > S_.K.time();
        Sfx.swing('crimson', fin);
        if (fin) S_.dash(f, Math.cos(a) * 520, 0, 0.08);
        S_.swipe(f, { a0: a - k * 1.35, a1: a + k * 0.55, reach: fin ? 74 : 66, r: fin ? 32 : 26, dur: 0.12,
          hit: X.o(fin ? { dmg: mv.dmg * 1.4, knock: 460, lift: 0.35 } : frenzy ? { st: { leech: 0.35 } } : {}),
          draw: (c, e) => S_.drawClaws(c, e, fin ? '#ff2a4c' : X.deep, fin ? 4 : 3, fin ? 11 : 9),
          onHit(t) {
            if (fin) { BLEED.pop(f, t, X, frenzy ? 1.5 : 1); S_.K.shake(6); }
            else BLEED.add(f, t, frenzy ? 2 : 1, X);
          } });
      },
    },
    {
      id: 'blood_trail', name: 'Blood Trail', pose: 'crouch_spring', cost: 25, cd: 5, windup: 0.16, active: 0.2, recover: 0.16,
      dmg: 9, knock: 380, lift: 0.3, ai: { min: 60, max: 420, dy: 120 },
      desc: 'Crouch, then tear straight through the line in front of you, cutting everything you pass. Bleeding foes take double and get another stack.',
      svg: `<path d="M3 15h13" ${IS} stroke-width="2.4"/><path d="M16 11l5 4-5 4z" ${IF}/><circle cx="6" cy="19" r="1.6" ${IF}/><circle cx="11" cy="20" r="1.2" ${IF}/>`,
      cast(f, mv, act, X) {
        const dir = Math.cos(f.aim) >= 0 ? 1 : -1;
        f.facing = dir;
        S_.dash(f, dir * 1350, 0, 0.2); f.invuln = Math.max(f.invuln, 0.24);
        Sfx.dash('crimson');
        const set = new Set(), sx = f.center().x, sy = f.center().y;
        S_.vfx({ life: 0.6, step(e) {
            if (e.t > 0.22) return;
            const c = f.center(); e.x = c.x;
            for (const t of S_.foesIn(f, c.x, c.y, 44)) {
              if (set.has(t)) continue;
              set.add(t);
              const bled = BLEED.stacks(t) > 0;
              S_.hitOne(f, t, X.o({ dmg: mv.dmg * (bled ? 2 : 1), dirX: dir, dirY: -0.5 }));
              BLEED.add(f, t, 1, X);
              if (bled) { S_.K.hitstop(0.05); S_.K.fx.burst(t.center().x, t.center().y, '#ff2a4c', 14, 300); }
            }
          },
          draw(c, e, u) {
            if (e.x == null) return;
            c.globalAlpha = 1 - u;
            c.strokeStyle = '#5a0616'; c.lineWidth = 10; c.lineCap = 'round'; c.beginPath(); c.moveTo(sx, sy + 6); c.lineTo(e.x, sy + 6); c.stroke();
            c.strokeStyle = '#ff2a4c'; c.lineWidth = 3; c.stroke();
            for (let i = 0; i < 6; i++) { const x = lerp(sx, e.x, i / 5); c.fillStyle = '#b8102e'; c.beginPath(); c.arc(x, sy + 14 + (i % 2) * 4 + u * 18, 3, 0, TAU); c.fill(); }
            c.globalAlpha = 1;
          } });
      },
    },
    {
      id: 'crimson_tether', name: 'Crimson Tether', pose: 'whip', cost: 30, cd: 6, windup: 0.1, active: 0.3, recover: 0.18, lock: true,
      dmg: 8, knock: 300, lift: 0.3, ai: { min: 160, max: 620, dy: 260 },
      desc: 'Hurl a chain of blood at the foe nearest your aim. It hooks in, drags you onto it and you bite on arrival for two Bleed stacks.',
      svg: `<circle cx="5" cy="19" r="2.5" ${IF}/><path d="M7 17c3-3 4-1 6-4s4-2 6-6" ${IS} stroke-dasharray="3 2" stroke-width="2"/><path d="M17 4l4 2-3 3z" ${IF}/>`,
      cast(f, mv, act, X) {
        const t = S_.nearest(f, act.tx, act.ty, 640);
        const h = f.hand();
        Sfx.whoosh();
        if (!t) {
          S_.vfx({ life: 0.25, draw(c, e, u) { const L = 260 * Math.sin(u * Math.PI); c.strokeStyle = rgba('#b8102e', 0.9); c.lineWidth = 4; c.beginPath(); c.moveTo(h.x, h.y); c.lineTo(h.x + Math.cos(f.aim) * L, h.y + Math.sin(f.aim) * L); c.stroke(); } });
          return;
        }
        let hooked = false, bit = false;
        f.invuln = Math.max(f.invuln, 0.3);
        S_.vfx({ life: 0.6, step(e) {
            if (!f.alive || !t.alive) { e.dead = true; return; }
            const tc = t.center(), c = f.center();
            if (!hooked && e.t > 0.08) { hooked = true; t.status.root = Math.max(t.status.root, 0.4); Sfx.impact('crimson', false); }
            if (hooked && !bit) {
              const d = dist(c.x, c.y, tc.x, tc.y) || 1;
              f.root.vx = (tc.x - c.x) / d * 1500; f.root.vy = (tc.y - c.y) / d * 1100 - 120; f.root.grounded = false;
              if (d < 64) {
                bit = true; f.root.vx *= 0.15; f.root.vy = -200; f.facing = Math.sign(tc.x - c.x) || f.facing;
                S_.hitOne(f, t, X.o({ dirX: f.facing, dirY: -0.5 }));
                BLEED.add(f, t, 2, X);
                S_.vfx({ life: 0.16, draw(cc, ee, u) { jaws(cc, tc.x, tc.y - 6, f.facing > 0 ? 0 : Math.PI, 46, '#5a0616', u); } });
                S_.K.shake(5);
              }
            }
            e.ax = f.hand().x; e.ay = f.hand().y; e.bx = tc.x; e.by = tc.y;
            if (bit && e.t > 0.4) e.dead = true;
          },
          draw(c, e, u) {
            if (e.ax == null || bit) return;
            const k = Math.min(1, e.t / 0.08), bx = lerp(e.ax, e.bx, k), by = lerp(e.ay, e.by, k);
            const n = 9;
            for (let i = 0; i <= n; i++) {
              const q = i / n, x = lerp(e.ax, bx, q), y = lerp(e.ay, by, q) + Math.sin(q * Math.PI) * 10;
              c.fillStyle = i % 2 ? '#5a0616' : '#e8203f'; c.beginPath(); c.ellipse(x, y, 5, 3.5, Math.atan2(by - e.ay, bx - e.ax), 0, TAU); c.fill();
            }
            void u;
          } });
      },
    },
    {
      id: 'red_moon_frenzy', name: 'Red Moon Frenzy', pose: 'howl', windup: 0.5, active: 0.25, recover: 0.35,
      dmg: 10, knock: 520, lift: 0.5,
      desc: 'Howl beneath a blood-red moon: every nearby foe gets three Bleed stacks, and for six seconds you run faster, your mauls heal you, add two stacks each and pop for half again as much.',
      svg: `<circle cx="15" cy="7" r="5" ${IF}/><path d="M3 21c1-5 3-8 6-9l1-4 2 3 3 1-2 3c0 3-2 5-4 6z" ${IF} opacity=".75"/>`,
      cast(f, mv, act, X) {
        S_.K.tint('#3a0610', 0.4, 1.2);
        S_.K.shake(10); Sfx.boom(0.8);
        f.frenzyUntil = S_.K.time() + 6; S_.speedBuff(f, 1.3, 6);
        const c0 = f.center();
        for (const t of S_.foesIn(f, c0.x, c0.y, 300)) { S_.hitOne(f, t, X.o({ dirX: Math.sign(t.center().x - c0.x) || 1, dirY: -0.5 })); BLEED.add(f, t, 3, X); }
        S_.add({ layer: 'back', life: 6, owner: f, cleanup: true,
          update() { if (!f.alive) { f.frenzyUntil = 0; return false; } if (this.t >= this.life) return false; },
          draw(c) {
            const a = Math.min(1, this.t * 3, (this.life - this.t) * 2);
            // the moon: rises in the sky behind the fight
            const mx = W * 0.5, my = 120 - Math.min(1, this.t * 2) * 30;
            S_.glow(c, '#ff2a4c', mx, my, 200, 0.45 * a);
            c.globalAlpha = a; c.fillStyle = '#c8143a'; c.beginPath(); c.arc(mx, my, 62, 0, TAU); c.fill();
            c.fillStyle = '#8e0c28'; for (const [ox, oy, r] of [[-18, -12, 12], [16, 10, 9], [4, -28, 6], [-6, 22, 7]]) { c.beginPath(); c.arc(mx + ox, my + oy, r, 0, TAU); c.fill(); }
            // a red aura licks round the hunter
            const fc = f.center();
            S_.glow(c, '#ff2a4c', fc.x, fc.y, 70, 0.35 * a);
            for (let i = 0; i < 5; i++) { const q = this.t * 5 + i * 1.26, r = 30 + Math.sin(this.t * 9 + i) * 6; c.fillStyle = rgba('#ff4d6a', 0.6); c.beginPath(); c.arc(fc.x + Math.cos(q) * r, fc.y + Math.sin(q) * r * 1.4, 3, 0, TAU); c.fill(); }
            c.globalAlpha = 1;
          } });
        S_.vfx({ life: 0.6, draw(c, e, u) { for (let i = 0; i < 3; i++) S_.ring(c, c0.x, c0.y, 30 + u * 280 + i * 24, '#ff2a4c', 5 * (1 - u), 1 - u); } });
      },
    },
  ],
});

/* ================================================================ PANTHER */
KIT('shadow', {
  blurb: 'The hunter of moonless nights. A shadow twin strikes a heartbeat after every claw, it surfaces beneath its prey and snares it with the dark. Unleash: the Eclipse, where it strikes from everywhere at once.',
  moves: [
    {
      id: 'twin_claw', name: 'Twin Claw', melee: true, pose: 'rake', poses: ['rake', 'rake', 'maul'],
      desc: 'Every claw is echoed a heartbeat later by your shadow twin where you swung. The third strike is a double-pawed maul and the twin repeats it twice.',
      cd: 0.3, windup: 0.05, active: 0.1, recover: 0.12, reach: 70, dmg: 6.5, knock: 220, lift: 0.18, gain: 7,
      svg: `<path d="M4 19 13 4M8 20l9-15" ${IS} stroke-width="2.2"/><path d="M11 21l9-14M15 22l6-10" ${IS} stroke-width="1.6" opacity=".5"/>`,
      cast(f, mv, act, X) {
        const fin = act.comboStep === 2, a = f.aim, k = f.facing;
        Sfx.swing('shadow', fin);
        S_.swipe(f, { a0: a - k * (fin ? 1.3 : 1.0), a1: a + k * 0.7, reach: 70, r: fin ? 30 : 24, dur: 0.1,
          hit: X.o(fin ? { dmg: mv.dmg * 1.3, knock: 380, lift: 0.3 } : {}), draw: (c, e) => S_.drawClaws(c, e, '#2b2140', fin ? 4 : 3, 9) });
        // the echo: a shadow twin left where you stood repeats the swing
        const n = f.pts[P.NECK], ox = n.x, oy = n.y + 8, root = { x: f.root.x, y: f.root.y }, R = 64 * f.s;
        const echoes = fin ? [0.2, 0.38] : [0.2];
        echoes.forEach((d, i) => S_.after(d, () => {
          if (!f.alive) return;
          const hx = ox + Math.cos(a) * R * 0.7, hy = oy + Math.sin(a) * R * 0.7;
          S_.hitCircle(f, hx, hy, 40, X.o({ dmg: mv.dmg * (fin ? 0.8 : 0.6), knock: fin && i === 1 ? 460 : 140, lift: fin && i === 1 ? 0.5 : 0.1, dirX: k, dirY: -0.3, noGain: true, st: { fear: fin && i === 1 ? 0.5 : 0 } }), new Set());
          Sfx.blink();
          S_.vfx({ life: 0.28, draw(c, e, u) {
            KA.ghost(c, root.x, root.y, f.s, '#120c1c', 0.75 * (1 - u), k);
            S_.glow(c, X.col, hx, hy, 40, 0.5 * (1 - u));
            clawArcs(c, ox, oy, a, R, X.col, fin ? 4 : 3, u, 4);
          } });
        }));
      },
    },
    {
      id: 'umbral_dive', name: 'Umbral Dive', pose: 'crouch_spring', cost: 25, cd: 5, windup: 0.2, active: 0.14, recover: 0.2,
      dmg: 15, knock: 640, lift: 1.3, ai: { min: 80, max: 600, dy: 300 },
      desc: 'Sink into your own shadow and surge up beneath the foe nearest your aim, launching it skyward with an uppercut and leaving it Exposed.',
      svg: `<ellipse cx="12" cy="20" rx="9" ry="2.5" ${IF}/><path d="M12 18V5" ${IS} stroke-width="2.6"/><path d="M8 8l4-5 4 5" ${IS} stroke-width="2.2"/>`,
      cast(f, mv, act, X) {
        const t = S_.nearest(f, act.tx, act.ty, 620);
        const c0 = { x: f.root.x, y: f.root.y };
        Sfx.blink();
        S_.vfx({ life: 0.5, draw(c, e, u) { c.fillStyle = rgba('#0c0814', 0.8 * (1 - u)); c.beginPath(); c.ellipse(c0.x, c0.y + 2, 50 * (1 - u * 0.6), 9, 0, 0, TAU); c.fill(); } });
        S_.K.fx.burst(c0.x, c0.y - 20, '#1a1424', 12, 200, { kind: 'smoke', add: false });
        let tx = clamp(act.tx, 40, W - 40), ty = KA.ground(tx, act.ty - 40);
        if (t) { tx = t.root.x; ty = t.root.grounded ? t.root.y : (KA.ground(tx, t.root.y) ?? t.root.y + 60); }
        if (ty == null) return;
        S_.K.teleport(f, tx - f.facing * 6, ty - 2);
        f.invuln = Math.max(f.invuln, 0.3);
        S_.leap(f, 0, -620);
        S_.after(0.04, () => {
          S_.hitCircle(f, tx, ty - 50, 62, X.o({ dirX: 0.05 * f.facing, dirY: -1 }), new Set()).forEach(tt => { tt.exposed = Math.max(tt.exposed || 0, 4); });
          S_.K.shake(7); Sfx.impact('shadow', true);
        });
        S_.vfx({ life: 0.45, draw(c, e, u) {
          const h = 220 * easeOut(Math.min(1, u * 3)), a = 1 - u;
          c.fillStyle = rgba('#0c0814', 0.85 * a); c.beginPath(); c.ellipse(tx, ty + 2, 60, 10, 0, 0, TAU); c.fill();
          for (let i = 0; i < 5; i++) {
            const px = tx - 32 + i * 16, hh = h * (0.6 + 0.4 * Math.sin(i * 2.1 + 1));
            c.fillStyle = rgba(i % 2 ? X.col : '#120c1c', 0.85 * a);
            c.beginPath(); c.moveTo(px - 7, ty); c.quadraticCurveTo(px + Math.sin(i + u * 6) * 10, ty - hh * 0.6, px, ty - hh); c.quadraticCurveTo(px + 4, ty - hh * 0.5, px + 7, ty); c.fill();
          }
        } });
      },
    },
    {
      id: 'night_snare', name: 'Night Snare', pose: 'summon', cost: 30, cd: 8, windup: 0.12, active: 0.06, recover: 0.2,
      dmg: 5, knock: 0, lift: 0, ai: { min: 0, max: 560, grounded: true },
      desc: 'Shadow tendrils burst from the ground at your aim a moment later, rooting every foe caught for 1.5 seconds and leaving them Exposed.',
      svg: `<path d="M5 21c0-5 3-7 2-11M12 21c0-6-2-9 0-14M19 21c0-5-3-7-2-11" ${IS} stroke-width="2.2"/><path d="M2 21h20" ${IS}/>`,
      cast(f, mv, act, X) {
        const x = clamp(act.tx, 60, W - 60), g = KA.ground(x, act.ty - 40) ?? KA.ground(f.root.x, f.root.y) ?? f.root.y;
        Sfx.rift();
        const R = 120;
        let sprung = false;
        S_.add({ layer: 'front', life: 2.1, owner: f, caught: [],
          update() {
            if (!sprung && this.t > 0.35) {
              sprung = true; S_.K.shake(5); Sfx.impact('shadow', false);
              for (const t of S_.foes(f)) {
                if (Math.abs(t.root.x - x) > R || t.root.y < g - 170 || t.root.y > g + 40) continue;
                S_.hitOne(f, t, X.o({ dirX: 0, dirY: 0.4, st: { root: 1.5 } }));
                t.exposed = Math.max(t.exposed || 0, 4);
                this.caught.push(t);
              }
            }
            if (this.t >= this.life) return false;
          },
          draw(c) {
            const a = Math.min(1, (this.life - this.t) * 3);
            if (!sprung) {
              const u = this.t / 0.35;
              c.fillStyle = rgba('#0c0814', 0.6 * u); c.beginPath(); c.ellipse(x, g + 2, R * u, 12, 0, 0, TAU); c.fill();
              S_.ring(c, x, g, R, rgba(X.col, 0.5), 2, u);
              return;
            }
            c.fillStyle = rgba('#0c0814', 0.7 * a); c.beginPath(); c.ellipse(x, g + 2, R, 12, 0, 0, TAU); c.fill();
            const grow = easeOut(Math.min(1, (this.t - 0.35) * 6));
            const tips = this.caught.filter(t => t.alive).map(t => t.center());
            for (let i = 0; i < 7; i++) {
              const bx = x - R * 0.85 + i * (R * 1.7 / 6), tp = tips[i % Math.max(1, tips.length)];
              const ex = tp ? lerp(bx, tp.x, 0.8) : bx + Math.sin(this.t * 3 + i) * 14, ey = tp ? tp.y : g - 90 - (i % 3) * 18;
              c.strokeStyle = rgba(i % 2 ? '#120c1c' : X.col, 0.9 * a); c.lineWidth = 7 - (i % 3); c.lineCap = 'round';
              c.beginPath(); c.moveTo(bx, g); c.quadraticCurveTo(bx + Math.sin(this.t * 5 + i) * 26, lerp(g, ey, 0.5), lerp(bx, ex, grow), lerp(g, ey, grow)); c.stroke();
            }
          } });
      },
    },
    {
      id: 'eclipse', name: 'Eclipse', pose: 'roar', windup: 0.45, active: 0.2, recover: 0.4,
      dmg: 20, knock: 640, lift: 0.7,
      desc: 'The sun goes black. You blink from foe to foe, striking up to six of them from behind, and each strike leaves a shadow twin that cuts again before it fades.',
      svg: `<circle cx="12" cy="12" r="8" ${IF}/><circle cx="14" cy="10" r="7" fill="#0c0814"/><path d="M3 20 9 14M15 20l6-6" ${IS}/>`,
      cast(f, mv, act, X) {
        S_.K.tint('#000000', 0.6, 2.6);
        const home = { x: f.root.x, y: f.root.y };
        const list = S_.foes(f).slice(0, 6);
        f.invuln = Math.max(f.invuln, 0.4 + list.length * 0.3);
        list.forEach((t, i) => S_.after(0.2 + i * 0.28, () => {
          if (!t.alive || !f.alive) return;
          const tc = t.center(), side = Math.sign(tc.x - f.root.x) || 1;
          const px = clamp(tc.x + side * 56, 30, W - 30);
          const from = f.center();
          S_.K.teleport(f, px, t.root.y - 2); f.facing = -side; f.root.vy = -80;
          Sfx.blink(); S_.K.hitstop(0.05);
          S_.hitOne(f, t, X.o({ dirX: -side, dirY: -0.5, st: { fear: 1.5 } }));
          const gx = px, gy = t.root.y;
          S_.vfx({ life: 0.3, draw(c, e, u) { c.globalAlpha = 1 - u; c.strokeStyle = X.col; c.lineWidth = 3; c.beginPath(); c.moveTo(from.x, from.y); c.lineTo(tc.x, tc.y); c.stroke(); c.globalAlpha = 1; clawArcs(c, tc.x, tc.y, side > 0 ? Math.PI : 0, 50, '#ffffff', 3, u, 4); } });
          // the twin left behind cuts again
          S_.after(0.35, () => {
            if (t.alive) { S_.hitOne(f, t, X.o({ dmg: mv.dmg * 0.4, dirX: -side, dirY: -0.7, quiet: true })); S_.K.fx.burst(t.center().x, t.center().y, X.col, 10, 260); }
          });
          S_.vfx({ life: 0.7, draw(c, e, u) { KA.ghost(c, gx, gy, f.s, '#120c1c', 0.8 * (1 - u), -side); S_.glow(c, X.col, gx, gy - 50, 40, 0.4 * (1 - u)); } });
        }));
        if (!list.length) S_.vfx({ life: 0.6, draw(c, e, u) { S_.ring(c, home.x, home.y - 40, 30 + u * 200, X.col, 4, 1 - u); } });
      },
    },
  ],
});

/* ================================================================ SCARAB */
KIT('midas', {
  blurb: 'The sacred beetle that rolls the sun. Flicks coins that ricochet between foes and drop where you can grab them for energy, throws a sun-disk that comes back and cages foes in gold. Unleash: the Golden Pyramid.',
  moves: [
    {
      id: 'coin_toss', name: 'Coin Toss', pose: 'coin_flip', poses: ['coin_flip', 'coin_flip', 'coin_flip'],
      desc: 'Flick a gold coin that ricochets to a second foe. Spent coins land on the ground: run over them for spirit energy. The third flick fans out three heavy coins that turn foes to gold.',
      cd: 0.3, windup: 0.06, active: 0.06, recover: 0.12, speed: 1200, dmg: 5.5, knock: 160, lift: 0.12, gain: 6,
      svg: `<circle cx="9" cy="14" r="5" ${IF}/><circle cx="17" cy="7" r="3.5" ${IF}/><path d="M9 11v6M17 5v4" stroke="rgba(0,0,0,.35)" stroke-width="1.4"/>`,
      cast(f, mv, act, X) {
        const h = f.hand(), fin = act.comboStep === 2;
        Sfx.pickup();
        const angs = fin ? [-0.14, 0, 0.14] : [0];
        for (const da of angs) KA.tossCoin(f, mv, X, h.x, h.y, f.aim + da, fin ? 1300 : 1200, fin, 1);
      },
    },
    {
      id: 'sun_disk', name: 'Sun Disk', pose: 'lob', cost: 25, cd: 5, windup: 0.1, active: 0.06, recover: 0.2,
      dmg: 8, knock: 260, lift: 0.3, ai: { min: 80, max: 620, dy: 160 },
      desc: 'Hurl a blazing golden disk that carves through every foe on its way out, stops, and cuts through them again as it flies back to you. Catch it for spirit energy.',
      svg: `<circle cx="12" cy="12" r="7" ${IF}/><circle cx="12" cy="12" r="3" ${ID}/><path d="M3 5c3-3 7-3 9-2M21 19c-3 3-7 3-9 2" ${IS}/>`,
      cast(f, mv, act, X) {
        const h = f.hand(), a = f.aim;
        Sfx.whoosh();
        let back = false;
        S_.bolt(f, { x: h.x, y: h.y, vx: Math.cos(a) * 1150, vy: Math.sin(a) * 1150, r: 22, life: 2.6, pierce: true, hitTick: 0.35, ghost: true, spin: 16, hit: X.o({}), reflectable: false,
          tick(p, dt) {
            if (!back) {
              const sp = Math.hypot(p.vx, p.vy), ns = Math.max(0, sp - 1900 * dt);
              p.vx *= ns / (sp || 1); p.vy *= ns / (sp || 1);
              if (ns < 40) { back = true; p.hitSet = new Set(); p.tickT = new Map(); Sfx.whoosh(); }
            } else {
              const c = f.center(), d = dist(c.x, c.y, p.x, p.y) || 1, sp = Math.min(1500, Math.hypot(p.vx, p.vy) + 2600 * dt);
              p.vx = (c.x - p.x) / d * sp; p.vy = (c.y - p.y) / d * sp;
              if (d < 40 || !f.alive) { p.dead = true; if (f.alive) { S_.K.gainEnergy(f, 6); S_.K.fx.ring(c.x, c.y, '#ffd34d', 40, 0.2, 4); } }
            }
          },
          draw(c, p) { S_.trail(c, p, '#ffb52e', 10, 0.4); S_.glow(c, '#ffd34d', p.x, p.y, 50, 0.6); c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.fillStyle = '#ffd34d'; c.beginPath(); for (let i = 0; i < 16; i++) { const q = i / 16 * TAU, r = i % 2 ? 18 : 25; i ? c.lineTo(Math.cos(q) * r, Math.sin(q) * r) : c.moveTo(r, 0); } c.closePath(); c.fill(); c.fillStyle = '#b07a10'; c.beginPath(); c.arc(0, 0, 9, 0, TAU); c.fill(); c.fillStyle = '#fff3b0'; c.beginPath(); c.arc(0, 0, 4, 0, TAU); c.fill(); c.restore(); },
        });
      },
    },
    {
      id: 'gilded_cage', name: 'Gilded Cage', pose: 'summon', cost: 35, cd: 8, windup: 0.14, active: 0.08, recover: 0.2,
      dmg: 10, knock: 480, lift: 0.6, ai: { min: 60, max: 620 },
      desc: 'Golden bars slam down around the foe nearest your aim, turning it to gold for two seconds. When the cage breaks, coins blast out and land for you to collect.',
      svg: `<path d="M5 21V8a7 5 0 0 1 14 0v13M9 21V6M12 21V4M15 21V6" ${IS}/><path d="M3 21h18" ${IS} stroke-width="2.6"/>`,
      cast(f, mv, act, X) {
        const t = S_.nearest(f, act.tx, act.ty, 600);
        if (!t) return;
        KA.gild(t, 2); Sfx.freeze();
        const x = t.root.x, y = t.root.y;
        S_.vfx({ life: 2, draw(c, e, u) { const drop = easeOut(Math.min(1, u * 8)), a = 1 - Math.max(0, u - 0.9) / 0.1; c.globalAlpha = a; c.strokeStyle = '#ffd34d'; c.lineWidth = 5; for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(x + i * 22, y - 220 + 210 * drop - 190); c.lineTo(x + i * 22, y - 220 + 210 * drop + 10); c.stroke(); } c.beginPath(); c.ellipse(x, y - 200 + 210 * drop - 210, 50, 14, 0, 0, TAU); c.stroke(); c.globalAlpha = 1; } });
        S_.after(2, () => {
          S_.hitCircle(f, x, y - 60, 110, X.o({ away: true }), new Set());
          for (let i = 0; i < 4; i++) KA.dropCoin(f, x + (i - 1.5) * 36, y - 60);
          for (let i = 0; i < 14; i++) S_.K.fx.add({ kind: 'star', x, y: y - 60, vx: rand(-420, 420), vy: rand(-520, -100), g: 900, color: '#ffd34d', size: rand(4, 8), life: 0.8, add: true });
          Sfx.pickup(); S_.K.shake(6);
        });
      },
    },
    {
      id: 'golden_pyramid', name: 'Golden Pyramid', pose: 'raise', windup: 0.55, active: 0.2, recover: 0.4,
      dmg: 30, knock: 760, lift: 1,
      desc: 'Raise a golden pyramid out of the sky and bring it down over the biggest crowd of foes. Everything inside is sealed in gold, then the pyramid blows apart in a storm of coins.',
      svg: `<path d="M12 3 22 20H2z" ${IF}/><path d="M12 3v17M7 12h10" stroke="rgba(0,0,0,.3)" stroke-width="1.4"/><circle cx="12" cy="11" r="1.8" ${ID}/>`,
      cast(f, mv, act, X) {
        // centre on the densest crowd (or the aim)
        const fs = S_.foes(f);
        let best = null, bn = -1;
        for (const t of fs) { const c = t.center(); const n = S_.foesIn(f, c.x, c.y, 200).length; if (n > bn) { bn = n; best = t; } }
        const x = clamp(best ? best.center().x : act.tx, 180, W - 180);
        const g = (best && (KA.ground(x, best.root.y - 40) ?? best.root.y)) ?? KA.ground(x, act.ty) ?? f.root.y;
        const HW = 190, HH = 260;
        S_.K.tint('#3a2a04', 0.3, 2.6); Sfx.charge();
        const inside = [];
        S_.add({ layer: 'front', life: 2.4, owner: f, landed: false, blown: false,
          update() {
            const drop = clamp(this.t / 0.55, 0, 1);
            if (!this.landed && drop >= 1) {
              this.landed = true; S_.K.shake(12); Sfx.boom(1);
              for (const t of S_.foes(f)) { const c = t.center(); if (Math.abs(c.x - x) < HW && c.y > g - HH && c.y < g + 30) { inside.push(t); S_.hitOne(f, t, X.o({ dmg: mv.dmg * 0.3, knock: 0, lift: 0, quiet: true })); KA.gild(t, 1.6); } }
            }
            if (this.landed && !this.blown) for (const t of inside) if (t.alive) S_.pull(t, x, g - 80, 300);
            if (!this.blown && this.t > 2.05) {
              this.blown = true;
              S_.hitCircle(f, x, g - 90, 260, X.o({ away: true }), new Set());
              S_.K.shake(16); Sfx.boom(1.3); S_.K.hitstop(0.08);
              S_.K.fx.chunks(x, g - 110, '#ffd34d', 26, 700, 9);
              for (let i = 0; i < 6; i++) KA.dropCoin(f, x + (i - 2.5) * 50, g - 120);
              for (let i = 0; i < 24; i++) S_.K.fx.add({ kind: 'star', x, y: g - 110, vx: rand(-600, 600), vy: rand(-700, -100), g: 900, color: '#ffd34d', size: rand(5, 9), life: 0.9, add: true });
            }
            if (this.t >= this.life) return false;
          },
          draw(c) {
            const drop = easeOut(clamp(this.t / 0.55, 0, 1)), y = lerp(-HH - 60, g, drop);
            const a = this.blown ? Math.max(0, 1 - (this.t - 2.05) * 4) : 1;
            if (a <= 0) return;
            if (!this.landed) { c.fillStyle = rgba('#000000', 0.25 * drop); c.beginPath(); c.ellipse(x, g + 2, HW * drop, 12, 0, 0, TAU); c.fill(); }
            S_.glow(c, '#ffd34d', x, y - HH * 0.5, 280, 0.35 * a);
            c.globalAlpha = a;
            c.fillStyle = rgba('#ffd34d', this.landed ? 0.55 : 0.85);
            c.beginPath(); c.moveTo(x, y - HH); c.lineTo(x + HW, y); c.lineTo(x - HW, y); c.closePath(); c.fill();
            c.fillStyle = rgba('#b07a10', this.landed ? 0.45 : 0.7); c.beginPath(); c.moveTo(x, y - HH); c.lineTo(x + HW, y); c.lineTo(x + HW * 0.25, y); c.closePath(); c.fill();
            c.strokeStyle = rgba('#fff3b0', 0.8); c.lineWidth = 3; c.beginPath(); c.moveTo(x - HW, y); c.lineTo(x, y - HH); c.lineTo(x + HW, y); c.stroke();
            c.strokeStyle = rgba('#b07a10', 0.6); c.lineWidth = 2;
            for (let k = 1; k < 5; k++) { const yy = y - HH * k / 5, w = HW * (1 - k / 5); c.beginPath(); c.moveTo(x - w, yy); c.lineTo(x + w, yy); c.stroke(); }
            // the eye
            const ey = y - HH * 0.62, open = 0.5 + 0.5 * Math.sin(this.t * 3);
            c.fillStyle = '#fff3b0'; c.beginPath(); c.ellipse(x, ey, 22, 10 * open + 2, 0, 0, TAU); c.fill();
            c.fillStyle = '#5a3a06'; c.beginPath(); c.arc(x, ey, 6 * (open * 0.5 + 0.5), 0, TAU); c.fill();
            c.globalAlpha = 1;
          } });
      },
    },
  ],
});

// coin helpers for the Scarab
Object.assign(KA, {
  // a lying coin anyone on the caster's side can grab for spirit energy
  dropCoin(f, x, y) {
    const g = KA.ground(clamp(x, 30, W - 30), y - 20);
    if (g == null) return;
    const cx = clamp(x, 30, W - 30);
    const live = S_.ents.filter(e => e.scarabCoin && !e.dead).length;
    if (live >= 12) return;
    S_.add({ layer: 'back', life: 5, owner: f, cleanup: true, scarabCoin: true, y: y, vy: -260,
      update(dt) {
        if (this.y < g - 7) { this.vy += 1400 * dt; this.y = Math.min(g - 7, this.y + this.vy * dt); }
        if (f.alive && this.t > 0.25) {
          const c = f.center();
          if (Math.abs(c.x - cx) < 42 && Math.abs(f.root.y - g) < 60) {
            S_.K.gainEnergy(f, 5); Sfx.pickup();
            S_.K.fx.burst(cx, g - 10, '#ffd34d', 8, 180, { kind: 'star' });
            return false;
          }
        }
        if (this.t >= this.life) return false;
      },
      draw(c) {
        const a = Math.min(1, (this.life - this.t) * 2), bob = this.y >= g - 7.5 ? Math.sin(this.t * 4) * 1.5 : 0;
        c.globalAlpha = a; S_.glow(c, '#ffd34d', cx, this.y + bob, 18, 0.35);
        KA.coin(c, cx, this.y + bob, 7, this.t * 3); c.globalAlpha = 1;
      } });
  },
  // a flicked coin that ricochets off foes (to the next nearest) and the ground
  tossCoin(f, mv, X, x, y, ang, sp, heavy, hops, skip) {
    let bounces = 0;
    S_.bolt(f, { x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 80, grav: 600, r: heavy ? 11 : 8, life: 1.1, spin: 22,
      hit: X.o(heavy ? { dmg: mv.dmg * 1.25, knock: 300, lift: 0.3 } : {}),
      onHit(p, t) {
        if (heavy) KA.gild(t, 0.5);
        S_.K.fx.burst(p.x, p.y, '#ffd34d', 6, 200, { kind: 'star' });
        if (hops > 0) {
          const set = new Set([t].concat(skip || []));
          const n = S_.nearest(f, p.x, p.y, 300, set);
          if (n) { const c = n.center(); S_.after(0.02, () => KA.tossCoin(f, mv, X, p.x, p.y, Math.atan2(c.y - p.y, c.x - p.x), 1100, heavy, hops - 1, [...set])); return; }
        }
        S_.after(0.02, () => KA.dropCoin(f, p.x, p.y));
      },
      onGround(p, isl) {
        if (bounces++ >= 1) return true;
        p.y = isl.top - 2; p.vy = -Math.abs(p.vy) * 0.45; p.vx *= 0.7;
        return false;
      },
      onEnd(p, ex, ey, why) { if (why !== 'hit') KA.dropCoin(f, ex, ey - 4); },
      draw(c, p) {
        // a spinning gold coin: a gilded ribbon, a glint that rolls over its face as it turns,
        // and twinkling sparkles left hanging in the air behind it
        S_.ribbon(c, p, '#ffb52e', heavy ? 12 : 8, 0.34);
        S_.glow(c, '#ffd34d', p.x, p.y, heavy ? 28 : 22, 0.55);
        KA.coin(c, p.x, p.y, heavy ? 10 : 7, p.rot);
        const g = (p.rot * 0.5) % 2; if (g < 0.5) S_.star(c, p.x + (g - 0.25) * 10, p.y - 2, heavy ? 7 : 5, '#ffffff', p.rot * 0.2, 4, 0.2);
        S_.shed(p, 0.05, () => S_.K.fx.add({ kind: 'star', x: p.x, y: p.y, vx: 0, vy: -10, color: '#ffe68a', size: rand(5, 8), life: 0.35, rot: rand(0, 1) }));
      },
    });
  },
});

/* ================================================================ TORTOISE */
KIT('crystal', {
  blurb: 'The ancient crystal-shelled wanderer. Tucks into its shell and rolls through foes, braces behind a prism that throws spells back as shards and splits the ground into a ladder of spikes. Unleash: the World Shell drops from the sky.',
  moves: [
    {
      id: 'shell_roll', name: 'Shell Roll', melee: true, pose: 'tuck_roll', poses: ['tuck_roll', 'tuck_roll', 'tuck_roll'],
      desc: 'Tuck into your crystal shell and roll forward through foes, twice. The third roll ends in a bounce that bursts crystal spikes out on both sides.',
      cd: 0.42, windup: 0.06, active: 0.2, recover: 0.14, reach: 60, dmg: 8.5, knock: 380, lift: 0.3, gain: 8,
      svg: `<circle cx="12" cy="13" r="7" ${IF}/><path d="M12 6v14M5 13h14M7 8l10 10M17 8 7 18" stroke="rgba(0,0,0,.3)" stroke-width="1.2"/><path d="M2 21h20" ${IS}/>`,
      cast(f, mv, act, X) {
        const fin = act.comboStep === 2, dir = Math.cos(f.aim) >= 0 ? 1 : -1;
        f.facing = dir;
        Sfx.swing('crystal', fin);
        S_.dash(f, dir * (fin ? 820 : 700), 0, fin ? 0.22 : 0.18);
        const set = new Set();
        S_.vfx({ life: fin ? 0.26 : 0.22, step(e) {
            const c = f.center(); e.x = c.x; e.y = c.y + 14;
            S_.hitCircle(f, e.x, e.y, 42, X.o({ dirX: dir, dirY: -0.4 }), set);
          },
          draw(c, e, u) { if (e.x == null) return; crystalShell(c, e.x, e.y, 36 * f.s, e.t * dir * 26, X.col, X.deep, 0.92 - u * 0.3); S_.glow(c, X.col, e.x, e.y, 46, 0.3); } });
        if (fin) S_.after(0.24, () => {
          if (!f.alive) return;
          const x = f.root.x, g = KA.ground(x, f.root.y - 10) ?? f.root.y;
          S_.leap(f, dir * 120, -380);
          S_.hitCircle(f, x, g - 30, 130, X.o({ dmg: mv.dmg * 1.4, knock: 560, lift: 1.1, away: true }), new Set());
          S_.K.shake(8); Sfx.boom(0.6);
          S_.vfx({ life: 0.6, draw(c, e, u) { c.globalAlpha = 1 - Math.max(0, u - 0.6) / 0.4; for (let i = 1; i <= 4; i++) for (const s of [-1, 1]) KA.spike(c, x + s * i * 30, g + 4, (90 - i * 12) * easeOut(Math.min(1, u * 5)), 22, i % 2 ? X.col : X.deep, s * 6); c.globalAlpha = 1; } });
        });
      },
    },
    {
      id: 'prism_ward', name: 'Prism Ward', pose: 'brace', cost: 25, cd: 7, windup: 0.08, active: 1.1, recover: 0.15, lock: true,
      dmg: 7, knock: 420, lift: 0.3, ai: { hurt: 0.9, max: 600 },
      desc: 'Brace behind a crystal prism for a second. You shrug off most damage, and every projectile that strikes the prism is thrown back and split into three shards.',
      svg: `<path d="M12 2 20 8v8l-8 6-8-6V8z" ${IS} stroke-width="2"/><path d="M12 2v20M4 8l16 8M20 8 4 16" ${IS} stroke-width="1" opacity=".6"/>`,
      cast(f, mv, act, X) {
        Sfx.shield();
        f.armorT = Math.max(f.armorT || 0, 1.2); f.armorMul = 0.3; f.armorKnock = 0.1;
        const c0 = f.center();
        S_.hitCircle(f, c0.x + f.facing * 50, c0.y, 50, X.o({ dirX: f.facing, dirY: -0.3 }), new Set());
        S_.add({ layer: 'front', life: 1.15, owner: f, cleanup: true,
          update() {
            if (!f.alive || f.action !== act) return false;
            const c = f.center(), px = c.x + f.facing * 46;
            for (const e of S_.ents) {
              if (e.dead || e.vx == null || !e.team || e.team === f.team || e.reflected) continue;
              if (Math.abs(e.x - px) > 60 || Math.abs(e.y - c.y) > 90) continue;
              S_.reflect(e, f);
              const base = Math.atan2(e.vy, e.vx);
              for (const da of [-0.3, 0.3]) S_.bolt(f, { x: e.x, y: e.y, vx: Math.cos(base + da) * 1000, vy: Math.sin(base + da) * 1000, r: 8, life: 0.5, hit: X.o({ dmg: mv.dmg }),
                draw(cc, pp) { cc.save(); cc.translate(pp.x, pp.y); cc.rotate(Math.atan2(pp.vy, pp.vx)); cc.fillStyle = X.col; cc.beginPath(); cc.moveTo(14, 0); cc.lineTo(-6, -5); cc.lineTo(-10, 0); cc.lineTo(-6, 5); cc.fill(); cc.restore(); } });
              S_.K.fx.burst(e.x, e.y, X.col, 10, 240); Sfx.shield();
            }
            if (this.t >= this.life) return false;
          },
          draw(c) {
            const fc = f.center(), px = fc.x + f.facing * 46, u = easeOut(clamp(this.t / 0.1, 0, 1)), a = Math.min(1, (this.life - this.t) * 5);
            c.globalAlpha = 0.85 * a;
            c.fillStyle = rgba(X.col, 0.35); c.strokeStyle = X.col; c.lineWidth = 3;
            c.beginPath(); c.moveTo(px, fc.y - 80 * u); c.lineTo(px + f.facing * 20, fc.y - 30 * u); c.lineTo(px + f.facing * 20, fc.y + 30 * u); c.lineTo(px, fc.y + 70 * u); c.lineTo(px - f.facing * 10, fc.y); c.closePath(); c.fill(); c.stroke();
            c.strokeStyle = rgba('#ffffff', 0.6); c.lineWidth = 1.5; c.beginPath(); c.moveTo(px, fc.y - 80 * u); c.lineTo(px, fc.y + 70 * u); c.stroke();
            c.globalAlpha = 1; S_.glow(c, X.col, px, fc.y, 60, 0.3 * a);
          } });
      },
    },
    {
      id: 'geode_ladder', name: 'Geode Ladder', pose: 'stomp', cost: 30, cd: 5.5, windup: 0.14, active: 0.08, recover: 0.2,
      dmg: 9, knock: 420, lift: 1.1, ai: { min: 60, max: 520, grounded: true },
      desc: 'Stamp the ground and send a running line of crystal spikes out in front of you. Each spike launches whatever stands over it.',
      svg: `<path d="M3 21 5 15 7 21M9 21l2-9 2 9M15 21l2-12 2 12" ${IF}/><path d="M2 21h20" ${IS}/>`,
      cast(f, mv, act, X) {
        const dir = Math.cos(f.aim) >= 0 ? 1 : -1, set = new Set(), x0 = f.root.x;
        let gy = KA.ground(f.root.x, f.root.y - 10);
        if (gy == null) return;
        S_.K.shake(4); Sfx.cast('crystal');
        for (let i = 1; i <= 10; i++) S_.after(i * 0.06, () => {
          const x = x0 + dir * i * 46;
          const g = KA.ground(x, gy - 30);
          if (g == null || Math.abs(g - gy) > 60 || x < 10 || x > W - 10) return;
          gy = g;
          S_.hitCircle(f, x, g - 40, 40, X.o({ dirX: dir * 0.2, dirY: -1 }), set);
          if (i % 2) Sfx.freeze();
          S_.K.fx.chunks(x, g, X.col, 3, 200, 4);
          const h = 70 + (i % 3) * 22;
          S_.vfx({ life: 0.55, draw(c, e, u) { c.globalAlpha = 1 - Math.max(0, u - 0.6) / 0.4; KA.spike(c, x, g + 4, h * easeOut(Math.min(1, u * 6)), 24, i % 2 ? X.col : X.deep, dir * 4); c.globalAlpha = 1; } });
        });
      },
    },
    {
      id: 'world_shell', name: 'World Shell', pose: 'raise', windup: 0.5, active: 0.2, recover: 0.4,
      dmg: 28, knock: 820, lift: 0.9,
      desc: 'A colossal crystal shell falls from the sky onto the foe nearest your aim, trapping everything under it for two seconds before it bursts apart in a hail of shards.',
      svg: `<path d="M3 19a9 9 0 0 1 18 0z" ${IF}/><path d="M7 19l2-6 3-4 3 4 2 6M12 9v10" stroke="rgba(0,0,0,.3)" stroke-width="1.2" fill="none"/><path d="M12 2v4" ${IS}/>`,
      cast(f, mv, act, X) {
        const t = S_.nearest(f, act.tx, act.ty, 1400);
        const x = clamp(t ? t.center().x : act.tx, 160, W - 160);
        const g = (t ? KA.ground(x, t.root.y - 40) : null) ?? KA.ground(x, act.ty - 40) ?? f.root.y;
        const R = 170;
        Sfx.charge();
        const trapped = [];
        S_.add({ layer: 'front', life: 2.8, owner: f, landed: false, burst: false,
          update() {
            if (!this.landed && this.t >= 0.5) {
              this.landed = true; S_.K.shake(14); Sfx.boom(1.1); S_.K.hitstop(0.06);
              for (const tt of S_.foes(f)) { const c = tt.center(); if (dist(c.x, c.y, x, g) < R + 20 && c.y < g + 30) { trapped.push(tt); S_.hitOne(f, tt, X.o({ dmg: mv.dmg * 0.45, knock: 120, lift: 0, dirX: 0, dirY: 1 })); } }
              S_.eraseBolts(f.team, x, g, R + 10);
            }
            if (this.landed && !this.burst) {
              S_.eraseBolts(f.team, x, g, R + 10);
              for (const tt of trapped) if (tt.alive) { const c = tt.center(), d = dist(c.x, c.y, x, g - 40) || 1; if (d > R - 40) S_.pull(tt, x, g - 40, 380); }
            }
            if (!this.burst && this.t >= 2.4) {
              this.burst = true;
              S_.hitCircle(f, x, g - 60, R + 70, X.o({ away: true }), new Set());
              S_.K.fx.chunks(x, g - 100, X.col, 30, 650, 8); S_.K.shake(14); Sfx.boom(1.2);
              for (let i = 0; i < 10; i++) { const ang = -Math.PI + i / 9 * Math.PI; S_.bolt(f, { x, y: g - 60, vx: Math.cos(ang) * 950, vy: Math.sin(ang) * 950, r: 8, life: 0.5, hit: X.o({ dmg: 4, knock: 200 }),
                draw(cc, pp) { cc.save(); cc.translate(pp.x, pp.y); cc.rotate(Math.atan2(pp.vy, pp.vx)); cc.fillStyle = X.col; cc.beginPath(); cc.moveTo(14, 0); cc.lineTo(-6, -5); cc.lineTo(-10, 0); cc.lineTo(-6, 5); cc.fill(); cc.restore(); } }); }
            }
            if (this.t >= this.life) return false;
          },
          draw(c) {
            const drop = clamp(this.t / 0.5, 0, 1), y = lerp(-R * 1.4, g, drop * drop);
            const a = this.burst ? Math.max(0, 1 - (this.t - 2.4) * 5) : 1;
            if (a <= 0) return;
            if (!this.landed) { c.fillStyle = rgba('#000000', 0.3 * drop); c.beginPath(); c.ellipse(x, g + 2, R * drop, 12, 0, 0, TAU); c.fill(); }
            c.save(); c.globalAlpha = a;
            c.beginPath(); c.arc(x, y, R, Math.PI, TAU); c.closePath();
            c.fillStyle = rgba(X.deep, this.landed ? 0.45 : 0.8); c.fill();
            c.clip();
            // shell plates
            for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 5 + ring; i++) {
              const q = Math.PI + (i + 0.5) / (5 + ring) * Math.PI, rr = R * (0.3 + ring * 0.28);
              const px = x + Math.cos(q) * rr, py = y + Math.sin(q) * rr;
              c.fillStyle = rgba(ring % 2 ? X.col : mixHex(X.col, '#ffffff', 0.3), this.landed ? 0.5 : 0.85);
              c.beginPath(); for (let k = 0; k < 6; k++) { const qq = k / 6 * TAU; k ? c.lineTo(px + Math.cos(qq) * 22, py + Math.sin(qq) * 18) : c.moveTo(px + 22, py); } c.closePath(); c.fill();
            }
            c.restore();
            c.globalAlpha = a; c.strokeStyle = mixHex(X.col, '#ffffff', 0.4); c.lineWidth = 4; c.beginPath(); c.arc(x, y, R, Math.PI, TAU); c.stroke();
            if (this.landed && !this.burst) S_.glow(c, X.col, x, g - 60, R, 0.2 + 0.15 * Math.sin(this.t * 10));
            c.globalAlpha = 1;
          } });
      },
    },
  ],
});

/* ================================================================ DRAGON */
KIT('dragon', {
  blurb: 'The eldest of spirits. Rends with hooked talons trailing embers, breathes a torrent of fire and takes to the sky to dive-bomb its prey. Unleash: the Elder Wyrm coils across the sky breathing a river of fire.',
  moves: [
    {
      id: 'dragon_talon', name: 'Dragon Talon', melee: true, pose: 'rake', poses: ['rake', 'rake', 'maul'],
      desc: 'Two hooked talon rakes that scatter embers, then a crossing double talon that Burns.',
      cd: 0.34, windup: 0.08, active: 0.12, recover: 0.14, reach: 78, dmg: 8.5, knock: 300, lift: 0.22, gain: 7,
      svg: `<path d="M4 20c2-8 6-13 12-15-3 3-5 7-6 12zM10 21c2-6 6-10 11-11-3 2-5 5-6 9z" ${IF}/>`,
      cast(f, mv, act, X) {
        const fin = act.comboStep === 2, a = f.aim, k = f.facing;
        Sfx.swing('dragon', fin);
        const ember = (t) => { const c = t.center(); for (let i = 0; i < 6; i++) S_.K.fx.add({ kind: 'flame', x: c.x, y: c.y, vx: rand(-200, 200), vy: rand(-260, -40), color: pick([X.col, '#ffe08a']), size: rand(5, 9), life: 0.35, drag: 2, add: true }); };
        const draw = (c, e) => {
          const p = e.pts; if (p.length < 2) return;
          const fade = e.t <= e.life ? 1 : Math.max(0, 1 - (e.t - e.life) / 0.12);
          for (let i = 1; i < p.length; i++) { const u = i / p.length; c.strokeStyle = rgba(X.col, 0.4 * u * fade); c.lineWidth = 10 * u; c.lineCap = 'round'; c.beginPath(); c.moveTo(p[i - 1].x, p[i - 1].y); c.lineTo(p[i].x, p[i].y); c.stroke(); }
          if (e.t <= e.life) {
            const last = p[p.length - 1];
            for (const off of [-12, 0, 12]) talon(c, lerp(last.ix, last.x, 0.4) + Math.cos(last.a + Math.PI / 2) * off, lerp(last.iy, last.y, 0.4) + Math.sin(last.a + Math.PI / 2) * off, last.a + k * 0.6, 34, X.deep, '#ffe08a');
            if (Math.random() < 0.7) S_.K.fx.add({ kind: 'flame', x: last.x, y: last.y, vx: rand(-60, 60), vy: rand(-120, -20), color: pick([X.col, '#ffe08a']), size: rand(4, 7), life: 0.3, drag: 2, add: true });
          }
        };
        if (!fin) { S_.swipe(f, { a0: a - k * 1.0, a1: a + k * 0.7, reach: 78, r: 26, dur: 0.12, hit: X.o({}), draw, onHit: ember }); return; }
        for (const [s0, s1, d] of [[-1.2, 0.8, 0], [1.0, -0.9, 0.07]]) S_.after(d, () => S_.swipe(f, { a0: a + k * s0, a1: a + k * s1, reach: 84, r: 30, dur: 0.12, hit: X.o({ dmg: mv.dmg * 0.9, knock: 480, lift: 0.4, st: { burn: { dps: 4, dur: 2 } } }), draw, onHit: ember }));
        S_.K.shake(4);
      },
    },
    {
      id: 'draconic_breath', name: 'Draconic Breath', pose: 'roar', cost: 30, cd: 6, windup: 0.14, active: 0.1, recover: 0.25, lock: true, holdMax: 1.5, aimHold: true,
      dmg: 3, knock: 140, lift: 0.15, ai: { min: 0, max: 300 },
      desc: 'Breathe a roaring cone of dragonfire for up to 1.5 seconds. You can sweep it with your aim. Everything it touches burns.',
      svg: `<path d="M3 12c2-3 5-4 8-3l2-3 1 3c3 0 6 1 8 3-2 2-5 3-8 3l-1 3-2-3c-3 1-6 0-8-3z" ${IF}/>`,
      cast(f, mv, act, X) { act.hold = true; act.tk = new Map(); Sfx.charge(); },
      channel(f, mv, act, dt, X) {
        if (!act.hold) return;
        const n = f.pts[P.HEAD], ang = f.aim;
        f.facing = Math.cos(ang) >= 0 ? 1 : -1;
        for (let i = 0; i < 3; i++) { const q = ang + rand(-0.3, 0.3), v = rand(700, 1000); S_.K.fx.add({ kind: 'flame', x: n.x + Math.cos(ang) * 20, y: n.y + Math.sin(ang) * 20, vx: Math.cos(q) * v, vy: Math.sin(q) * v, color: pick([X.col, X.deep, '#ffe08a']), size: rand(8, 14), life: 0.32, drag: 1.5, add: true }); }
        for (const t of S_.foes(f)) {
          const c = t.center(), d = dist(n.x, n.y, c.x, c.y);
          if (d > 300 || Math.abs(angDiff(ang, Math.atan2(c.y - n.y, c.x - n.x))) > 0.35) continue;
          const last = act.tk.get(t) || -9; if (S_.K.time() - last < 0.15) continue;
          act.tk.set(t, S_.K.time());
          S_.hitOne(f, t, X.o({ quiet: true, dirX: Math.cos(ang), dirY: -0.2, st: { burn: { dps: 5, dur: 2.5 } } }));
        }
      },
    },
    {
      id: 'sky_lift', name: 'Sky Lift', pose: 'wingspread', cost: 30, cd: 6, windup: 0.12, active: 0.4, recover: 0.2, lock: true,
      dmg: 14, knock: 620, lift: 0.7, ai: { min: 0, max: 520, dy: 300 },
      desc: 'Beat your wings and take off, scattering nearby projectiles, then dive-bomb the foe nearest your aim. The impact splashes fire that keeps burning.',
      svg: `<path d="M12 12c-2-5-6-8-10-9 2 3 3 7 3 10 2-2 5-2 7-1zM12 12c2-5 6-8 10-9-2 3-3 7-3 10-2-2-5-2-7-1z" ${IF}/><path d="M12 13v9M9 19l3 3 3-3" ${IS}/>`,
      cast(f, mv, act, X) {
        const c0 = f.center();
        S_.leap(f, f.root.vx * 0.3, -1050);
        S_.eraseBolts(f.team, c0.x, c0.y, 180);
        S_.hitCircle(f, c0.x, c0.y + 20, 110, X.o({ dmg: mv.dmg * 0.3, knock: 360, away: true }), new Set());
        Sfx.whoosh(); S_.K.shake(5);
        S_.K.fx.burst(c0.x, c0.y + 40, X.deep, 14, 380, { kind: 'flame' });
        let diving = false, landed = false;
        S_.vfx({ life: 1.4, step(e) {
            if (!f.alive || landed) { e.dead = true; return; }
            if (!diving && e.t > 0.38) {
              diving = true;
              const t = S_.nearest(f, act.tx, act.ty, 900);
              const tx = t ? t.center().x : act.tx, c = f.center();
              f.facing = Math.sign(tx - c.x) || f.facing;
              S_.dash(f, clamp((tx - c.x) * 2.4, -1200, 1200), 1600, 0.7);
              f.invuln = Math.max(f.invuln, 0.3);
              Sfx.dash('dragon');
            }
            if (diving && (f.root.grounded || e.t > 1.1)) {
              landed = true;
              const x = f.root.x, g = f.root.y;
              f.dash = null;
              S_.hitCircle(f, x, g - 30, 140, X.o({ away: true, st: { burn: { dps: 5, dur: 2.5 } } }), new Set());
              S_.K.shake(10); Sfx.boom(0.8); S_.K.hitstop(0.05);
              S_.K.fx.burst(x, g - 10, X.col, 24, 460, { kind: 'flame' });
              S_.zone(f, { x, y: g, w: 220, h: 70, rect: true, life: 2.2, period: 0.4, hit: X.o({ dmg: 2, knock: 0, lift: 0.2, quiet: true, st: { burn: { dps: 4, dur: 1.5 } } }),
                draw(c, z) { const a = Math.min(1, (z.life - z.t) * 2); for (let k = 0; k < 6; k++) { c.fillStyle = rgba(k % 2 ? '#ffe08a' : X.deep, 0.6 * a); c.beginPath(); c.ellipse(z.x - 90 + k * 36, z.y - 12 - Math.abs(Math.sin(z.t * 8 + k)) * 14, 9, 18, 0, 0, TAU); c.fill(); } } });
            }
          },
          draw(c, e) {
            if (landed) return;
            KA.wings(c, f, X.col, e.t, diving ? 0.7 : 1.5);
            if (diving) { const fc = f.center(); S_.glow(c, X.col, fc.x, fc.y + 20, 60, 0.6); }
          } });
      },
    },
    {
      id: 'elder_wyrm', name: 'Elder Wyrm', pose: 'roar', windup: 0.55, active: 0.2, recover: 0.4,
      dmg: 7, knock: 360, lift: 0.5,
      desc: 'The Elder Wyrm coils across the sky and breathes a river of fire straight down as it passes. Everything under the flame burns, and the ground it scorches keeps burning.',
      svg: `<path d="M2 8c3-3 6 0 8 2s5 3 7 0 3-4 5-3" ${IS} stroke-width="3"/><circle cx="21" cy="7" r="2" ${IF}/><path d="M21 9v4M19 13l2 6 2-6" ${IF}/>`,
      cast(f, mv, act, X) {
        S_.K.tint('#3a0c06', 0.35, 3.2);
        const dir = f.facing, N = 22, LIFE = 3.2, SPD = (W + 1200) / LIFE;
        const scorched = [];
        const pathY = (x, t) => 150 + Math.sin(x * 0.006 + t * 2) * 45;
        Sfx.beam();
        S_.add({ layer: 'front', life: LIFE, owner: f, tick: new Map(), lastScorch: -999,
          update() {
            const hx = (dir > 0 ? -300 : W + 300) + dir * this.t * SPD, hy = pathY(hx, this.t);
            this.hx = hx; this.hy = hy;
            if (hx > -40 && hx < W + 40) {
              const g = KA.ground(hx, hy + 40) ?? H;
              this.g = g;
              for (const t of S_.foes(f)) {
                const c = t.center();
                if (Math.abs(c.x - hx) > 46 || c.y < hy) continue;
                const last = this.tick.get(t) || -9; if (S_.K.time() - last < 0.3) continue;
                this.tick.set(t, S_.K.time());
                S_.hitOne(f, t, X.o({ dirX: dir * 0.4, dirY: -0.6, st: { burn: { dps: 6, dur: 3 } } }));
              }
              if (Math.abs(hx - this.lastScorch) > 130 && g < H) {
                this.lastScorch = hx; scorched.push(hx);
                S_.zone(f, { x: hx, y: g, w: 120, h: 70, rect: true, life: 2.2, period: 0.45, hit: X.o({ dmg: 2, knock: 0, lift: 0.2, quiet: true, st: { burn: { dps: 4, dur: 1.5 } } }),
                  draw(c, z) { const a = Math.min(1, (z.life - z.t) * 2); for (let k = 0; k < 4; k++) { c.fillStyle = rgba(k % 2 ? '#ffe08a' : X.deep, 0.6 * a); c.beginPath(); c.ellipse(z.x - 45 + k * 30, z.y - 12 - Math.abs(Math.sin(z.t * 8 + k)) * 14, 9, 18, 0, 0, TAU); c.fill(); } } });
                S_.K.shake(3);
              }
            } else this.g = null;
            if (this.t >= this.life) return false;
          },
          draw(c) {
            if (this.hx == null) return;
            const a = Math.min(1, this.t * 3, (this.life - this.t) * 3);
            // the breath: a column of fire from the jaws to the ground
            if (this.g != null) {
              const gx = this.hx + dir * 30, top = this.hy + 18;
              c.globalAlpha = 0.55 * a; c.strokeStyle = X.deep; c.lineWidth = 64; c.beginPath(); c.moveTo(gx, top); c.lineTo(gx - dir * 20, this.g); c.stroke();
              c.globalAlpha = 0.85 * a; c.strokeStyle = '#ffe08a'; c.lineWidth = 22; c.stroke();
              c.globalAlpha = 1; S_.glow(c, X.col, gx, this.g, 110, 0.8 * a);
              if (Math.random() < 0.8) S_.K.fx.add({ kind: 'flame', x: gx - dir * 20 + rand(-30, 30), y: this.g - 6, vx: rand(-200, 200), vy: rand(-300, -80), color: pick([X.col, '#ffe08a']), size: rand(8, 14), life: 0.4, drag: 1.5, add: true });
            }
            // body: segments trailing behind the head along the same wave
            c.globalAlpha = a;
            // one continuous body under the scales, thick at the neck and thin at the tail
            const seg = i => { const sx = this.hx - dir * i * 30; return [sx, pathY(sx, this.t - i * 0.02), 38 * (1 - i / (N + 4))]; };
            c.lineCap = 'round'; c.strokeStyle = mixHex(X.deep, '#000000', 0.2);
            for (let i = N; i >= 1; i--) { const [ax, ay, ar] = seg(i), [bx, by] = seg(i - 1); c.lineWidth = ar * 2; c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke(); }
            for (let i = N; i >= 1; i--) {
              const [sx, sy, r] = seg(i);
              c.fillStyle = X.deep; c.beginPath(); c.ellipse(sx, sy - r * 0.2, r * 0.8, r * 0.7, 0, 0, TAU); c.fill();
              // spine plates
              c.fillStyle = X.col; c.beginPath(); c.moveTo(sx - 8, sy - r + 4); c.lineTo(sx, sy - r - 12 * (1 - i / N)); c.lineTo(sx + 8, sy - r + 4); c.fill();
              // belly scales
              c.fillStyle = rgba('#ffe08a', 0.5); c.beginPath(); c.ellipse(sx, sy + r * 0.5, r * 0.6, r * 0.3, 0, 0, TAU); c.fill();
            }
            // head: snout, jaw, horns and an eye
            const hx = this.hx, hy = this.hy;
            c.save(); c.translate(hx, hy); c.scale(dir, 1);
            c.fillStyle = X.deep;
            c.beginPath(); c.moveTo(-30, -24); c.lineTo(40, -14); c.lineTo(62, -2); c.lineTo(36, 6); c.lineTo(-24, 22); c.closePath(); c.fill();
            c.beginPath(); c.moveTo(-14, 14); c.lineTo(48, 20 + Math.sin(this.t * 10) * 4); c.lineTo(30, 30); c.lineTo(-20, 26); c.closePath(); c.fill();
            c.fillStyle = '#ffe08a'; for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(20 + k * 8, 8); c.lineTo(24 + k * 8, 16); c.lineTo(28 + k * 8, 8); c.fill(); }
            c.fillStyle = mixHex(X.col, '#ffffff', 0.2);
            c.beginPath(); c.moveTo(-22, -20); c.quadraticCurveTo(-50, -52, -74, -48); c.quadraticCurveTo(-48, -40, -32, -12); c.fill();
            c.beginPath(); c.moveTo(-6, -20); c.quadraticCurveTo(-24, -58, -44, -62); c.quadraticCurveTo(-26, -46, -16, -16); c.fill();
            c.fillStyle = '#ffe08a'; c.beginPath(); c.ellipse(14, -8, 7, 4, -0.2, 0, TAU); c.fill();
            c.fillStyle = '#1a0604'; c.fillRect(13, -11, 3, 6);
            c.restore();
            S_.glow(c, X.col, hx + dir * 40, hy + 10, 70, 0.6 * a);
            c.globalAlpha = 1;
          } });
      },
    },
  ],
});

/* ================================================================ SUN LION */
KIT('light', {
  blurb: 'The king of the noon sky. Strikes with burning paws, flares its mane to turn attacks back on their owners and hurls lances of pure light. Its curse, Dazzle, blinds and slows. Unleash: High Noon, when every shadow burns.',
  moves: [
    {
      id: 'solar_paw', name: 'Solar Paw', melee: true, pose: 'rake', poses: ['rake', 'maul', 'roar'],
      desc: 'A blazing paw swipe, a two-pawed maul, then a roar of light that blasts and Dazzles everything in front of you.',
      cd: 0.34, windup: 0.07, active: 0.12, recover: 0.12, reach: 72, dmg: 8, knock: 260, lift: 0.22, gain: 7,
      svg: `<circle cx="12" cy="15" r="5" ${IF}/><circle cx="6" cy="9" r="2.2" ${IF}/><circle cx="10" cy="6" r="2.2" ${IF}/><circle cx="14" cy="6" r="2.2" ${IF}/><circle cx="18" cy="9" r="2.2" ${IF}/>`,
      cast(f, mv, act, X) {
        const step = act.comboStep, a = f.aim, k = f.facing;
        Sfx.swing('light', step === 2);
        if (step === 0) { S_.swipe(f, { a0: a - k * 1.0, a1: a + k * 0.7, reach: 72, r: 26, dur: 0.12, hit: X.o({}), draw: (c, e) => { S_.drawClaws(c, e, '#fff3b0', 4, 7); } }); return; }
        if (step === 1) { S_.swipe(f, { a0: a - k * 1.4, a1: a + k * 0.5, reach: 76, r: 30, dur: 0.13, hit: X.o({ dmg: mv.dmg * 1.15, knock: 320, lift: 0.3 }), draw: (c, e) => { S_.drawClaws(c, e, X.deep, 5, 8); } }); return; }
        const n = f.pts[P.HEAD], ang = f.aim;
        KA.cone(f, n.x, n.y, ang, 230, 0.55, X.o({ dmg: mv.dmg * 1.6, knock: 600, lift: 0.4, st: { dazzle: 2, confuse: 0.5 } }), new Set());
        S_.K.shake(6);
        S_.vfx({ life: 0.35, draw(c, e, u) { KA.drawCone(c, n.x, n.y, ang, 60 + 200 * easeOut(u), 0.55, X.deep, 1 - u); for (let i = 0; i < 3; i++) S_.ring(c, n.x, n.y, 40 + u * 200 + i * 30, rgba('#fff3b0', 0.6), 3, 1 - u); } });
      },
    },
    {
      id: 'solar_mane', name: 'Solar Mane', pose: 'mane_flare', cost: 25, cd: 6, windup: 0.06, active: 0.5, recover: 0.16, lock: true,
      dmg: 12, knock: 520, lift: 0.4, ai: { min: 0, max: 260, hurt: 0.9 },
      desc: 'Flare your mane in a burst of noon light. Nearby projectiles are thrown back and close foes are Dazzled; if anything strikes you in the next half second, you take no damage and blast it with sunfire.',
      svg: `<circle cx="12" cy="12" r="4" ${IF}/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M5 19l3-3M16 8l3-3" ${IS}/>`,
      cast(f, mv, act, X) {
        Sfx.shield(); S_.K.tint('#fff3b0', 0.18, 0.25);
        const c0 = f.center();
        for (const e of S_.ents) if (!e.dead && e.vx != null && e.team && e.team !== f.team && !e.reflected && dist(e.x, e.y, c0.x, c0.y) < 220) { S_.reflect(e, f); S_.K.fx.burst(e.x, e.y, '#fff3b0', 8, 200); }
        S_.hitCircle(f, c0.x, c0.y, 130, X.o({ dmg: mv.dmg * 0.4, knock: 280, away: true, st: { dazzle: 1.5 } }), new Set());
        let used = false;
        f.counter = (att, o) => {
          if (used || !att || !att.alive || f.action !== act) return false;
          used = true; f.counter = null;
          f.invuln = Math.max(f.invuln, 0.35);
          S_.K.hitstop(0.08); S_.K.slowmo(0.3); Sfx.boom(0.6);
          const ac = att.center();
          S_.hitOne(f, att, X.o({ dirX: Math.sign(ac.x - f.root.x) || f.facing, dirY: -0.5, st: { dazzle: 2.5, burn: { dps: 4, dur: 2 } } }));
          S_.vfx({ life: 0.4, draw(c, e, u) { c.strokeStyle = rgba('#fffbe6', 1 - u); c.lineWidth = 14 * (1 - u) + 2; c.beginPath(); c.moveTo(f.center().x, f.center().y); c.lineTo(ac.x, ac.y); c.stroke(); S_.glow(c, X.deep, ac.x, ac.y, 90, 0.8 * (1 - u)); } });
          void o;
          return true;
        };
        S_.after(0.55, () => { if (!used) f.counter = null; });
        S_.vfx({ life: 0.5, draw(c, e, u) {
          const n = f.pts[P.HEAD], a = 1 - u;
          S_.glow(c, X.deep, n.x, n.y, 140, 0.55 * a);
          for (let i = 0; i < 16; i++) { const q = i / 16 * TAU, L = 30 + 60 * easeOut(Math.min(1, u * 3)) + (i % 2) * 14; c.fillStyle = rgba(i % 2 ? X.deep : '#fff3b0', a); c.beginPath(); c.moveTo(n.x + Math.cos(q - 0.12) * 16, n.y + Math.sin(q - 0.12) * 16); c.lineTo(n.x + Math.cos(q) * L, n.y + Math.sin(q) * L); c.lineTo(n.x + Math.cos(q + 0.12) * 16, n.y + Math.sin(q + 0.12) * 16); c.fill(); }
          S_.ring(c, c0.x, c0.y, 40 + u * 180, '#fff3b0', 4 * a, a);
        } });
      },
    },
    {
      id: 'halo_lance', name: 'Halo Lance', pose: 'thrust', cost: 35, cd: 5.5, windup: 0.14, active: 0.06, recover: 0.2,
      dmg: 11, knock: 160, lift: 0.1, ai: { min: 140, max: 900 },
      desc: 'Hurl a lance of light that pierces through every foe in its line, pinning each one in place. A moment later every pinned foe detonates in a blinding halo.',
      svg: `<path d="M3 21 17 7" ${IS} stroke-width="2.6"/><path d="M21 3l-6 2 4 4z" ${IF}/><circle cx="17" cy="7" r="5" ${IS} stroke-width="1.4"/>`,
      cast(f, mv, act, X) {
        const h = f.hand(), ang = f.aim;
        Sfx.beam();
        S_.bolt(f, {
          x: h.x, y: h.y, vx: Math.cos(ang) * 1800, vy: Math.sin(ang) * 1800, r: 10, life: 0.6, pierce: true, hit: X.o({ st: { root: 1 } }),
          onHit(p, t) {
            S_.vfx({ life: 0.8, step(e) { if (t.alive) { const c = t.center(); e.x = c.x; e.y = c.y; } },
              draw(c, e, u) { if (e.x == null) return; c.save(); c.translate(e.x, e.y); c.rotate(ang); c.fillStyle = '#fff'; c.fillRect(-40, -2, 46, 4); c.restore(); S_.ring(c, e.x, e.y - 50, 18 + Math.sin(e.t * 20) * 2, X.deep, 3, 0.8); S_.glow(c, X.deep, e.x, e.y, 40 + u * 40, 0.4 + u * 0.4); } });
            S_.after(0.8, () => {
              const c = t.alive ? t.center() : { x: p.x, y: p.y };
              S_.hitCircle(f, c.x, c.y, 95, X.o({ dmg: mv.dmg * 1.5, knock: 560, lift: 0.7, away: true, st: { dazzle: 2.5 } }), new Set());
              S_.K.shake(8); Sfx.boom(0.6); S_.K.fx.ring(c.x, c.y, '#fff3b0', 110, 0.35, 10); S_.K.fx.burst(c.x, c.y, X.deep, 14, 340, { kind: 'star' });
            });
          },
          draw(c, p) { S_.trail(c, p, '#fff3b0', 6, 0.6); c.save(); c.translate(p.x, p.y); c.rotate(Math.atan2(p.vy, p.vx)); c.fillStyle = '#fff'; c.fillRect(-46, -2, 50, 4); c.fillStyle = X.deep; c.beginPath(); c.moveTo(14, 0); c.lineTo(0, -6); c.lineTo(0, 6); c.fill(); c.restore(); S_.glow(c, X.deep, p.x, p.y, 30, 0.6); },
        });
      },
    },
    {
      id: 'high_noon', name: 'High Noon', pose: 'raise', windup: 0.5, active: 0.2, recover: 0.4,
      dmg: 11, knock: 420, lift: 0.8,
      desc: 'The sun drops low over the arena and every foe\'s shadow turns to burning light. Three times the shadows flare and erupt in pillars of sunfire beneath them.',
      svg: `<circle cx="12" cy="7" r="4" ${IF}/><ellipse cx="7" cy="20" rx="4" ry="1.6" ${IF}/><ellipse cx="17" cy="20" rx="4" ry="1.6" ${IF}/><path d="M7 18v-5M17 18v-5" ${IS}/>`,
      cast(f, mv, act, X) {
        Sfx.beam(); S_.K.tint('#fff3b0', 0.22, 3);
        const ROUNDS = [0.9, 1.7, 2.5];
        S_.add({ layer: 'back', life: 2.9, owner: f, fired: 0,
          update() {
            if (this.fired < ROUNDS.length && this.t >= ROUNDS[this.fired]) {
              this.fired++;
              Sfx.boom(0.7); S_.K.shake(8);
              for (const t of S_.foes(f)) {
                const x = t.root.x, g = KA.ground(x, t.root.y - 20) ?? t.root.y;
                S_.hitCircle(f, x, g - 80, 70, X.o({ dirX: 0, dirY: -1, st: { dazzle: 1.5, burn: { dps: 4, dur: 1.5 } } }), new Set());
                S_.vfx({ life: 0.5, draw(c, e, u) { const a = 1 - u, w = 70 * (1 - u * 0.5); c.globalAlpha = 0.6 * a; c.fillStyle = X.deep; c.fillRect(x - w / 2, g - 520, w, 520); c.globalAlpha = 0.9 * a; c.fillStyle = '#fffbe6'; c.fillRect(x - w / 5, g - 520, w * 0.4, 520); c.globalAlpha = 1; S_.glow(c, X.deep, x, g, 100, 0.8 * a); } });
              }
            }
            if (this.t >= this.life) return false;
          },
          draw(c) {
            const a = Math.min(1, this.t * 3, (this.life - this.t) * 3);
            const sy = lerp(-80, 150, easeOut(Math.min(1, this.t / 0.8)));
            S_.glow(c, '#fff3b0', W / 2, sy, 320, 0.6 * a);
            c.globalAlpha = a; c.fillStyle = '#fffbe6'; c.beginPath(); c.arc(W / 2, sy, 54, 0, TAU); c.fill();
            c.fillStyle = X.deep; c.beginPath(); c.arc(W / 2, sy, 42, 0, TAU); c.fill();
            // each foe's shadow glows hotter until the next eruption
            const next = ROUNDS[this.fired] ?? 99, prev = this.fired ? ROUNDS[this.fired - 1] : 0.3;
            const heat = clamp((this.t - prev) / (next - prev), 0, 1);
            for (const t of S_.foes(f)) {
              const x = t.root.x, g = KA.ground(x, t.root.y - 20);
              if (g == null) continue;
              c.fillStyle = rgba(mixHex('#1a1206', '#fff3b0', heat), 0.75); c.beginPath(); c.ellipse(x, g + 1, 34 + heat * 10, 7, 0, 0, TAU); c.fill();
              if (heat > 0.6) S_.ring(c, x, g, 44, '#fff3b0', 2, (heat - 0.6) * 2.5);
            }
            c.globalAlpha = 1;
          } });
      },
    },
  ],
});
