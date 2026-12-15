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
      id: 'rending_maul', name: 'Rending Maul', melee: true, pose: 'maul', poses: ['maul', 'maul', 'oxslam'],
      desc: 'Two overhead mauls that each add a Bleed stack (Bleed hurts twice as much while the foe moves), then a crushing maul that pops every stack at once and heals you.',
      cd: 0.32, windup: 0.08, active: 0.12, recover: 0.13, reach: 66, dmg: 7, knock: 240, lift: 0.2, gain: 7,
      svg: `<path d="M5 3c1 5 1 10-1 16M10 3c1 5 1 10-1 17M15 3c1 5 1 10-1 16" ${IS} stroke-width="2.4"/><path d="M19 15c0 2-1 4-2 4s-2-2-2-4 2-4 2-4 2 2 2 4z" ${IF}/>`,
      cast(f, mv, act, X) {
        const fin = act.comboStep === 2, a = f.aim, k = f.facing;
        const frenzy = (f.frenzyUntil || 0) > S_.K.time();
        Sfx.swing('crimson', fin);
        if (fin) S_.dash(f, Math.cos(a) * 520, 0, 0.08);
        // a rend: claws come down from overhead and tear through to the ground, flicking blood behind them
        const top = -Math.PI / 2 - k * 0.35, bottom = Math.PI / 2 - k * 0.5;
        const rend = (c, e) => {
          S_.drawClaws(c, e, fin ? '#ff2a4c' : '#c0102e', fin ? 4 : 3, fin ? 12 : 9);
          if (e.px == null || e.t > e.life) return;
          if (Math.random() < 0.8) S_.K.fx.add({ kind: 'spark', x: e.tx, y: e.ty, vx: rand(-90, 90) - k * 120, vy: rand(-220, -60), g: 900, color: pick(['#ff2a4c', '#8a0a1e', '#ff6b7f']), size: rand(2.5, 4.5), life: 0.45 });
        };
        S_.swipe(f, { a0: top, a1: bottom, reach: fin ? 80 : 70, r: fin ? 34 : 28, dur: 0.12,
          hit: X.o(fin ? { dmg: mv.dmg * 1.4, knock: 460, lift: 0.35 } : Object.assign({ knock: 200, lift: -0.2, dirY: 0.6 }, frenzy ? { st: { leech: 0.35 } } : {})),
          draw: rend,
          onHit(t) {
            if (fin) { BLEED.pop(f, t, X, frenzy ? 1.5 : 1); S_.K.shake(6); const g = t.root; S_.K.fx.ring(g.x, g.y - 6, '#ff2a4c', 70, 0.3, 6); }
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
  ],
});

/* ================================================================ PANTHER */
KIT('shadow', {
  blurb: 'The hunter of moonless nights. A shadow twin strikes a heartbeat after every claw, it surfaces beneath its prey and snares it with the dark. Unleash: the Eclipse, where it strikes from everywhere at once.',
  moves: [
    {
      id: 'twin_claw', name: 'Twin Claw', melee: true, pose: 'dash', poses: ['dash', 'dash', 'maul'],
      desc: 'You blink forward through the foe in a single ink-black cut, and your shadow twin repeats it a heartbeat later where you stood. The third strike is a double-pawed maul and the twin repeats it twice.',
      cd: 0.3, windup: 0.05, active: 0.1, recover: 0.12, reach: 70, dmg: 6.5, knock: 220, lift: 0.18, gain: 7,
      svg: `<path d="M4 19 13 4M8 20l9-15" ${IS} stroke-width="2.2"/><path d="M11 21l9-14M15 22l6-10" ${IS} stroke-width="1.6" opacity=".5"/>`,
      cast(f, mv, act, X) {
        const fin = act.comboStep === 2, a = f.aim, k = f.facing;
        Sfx.swing('shadow', fin);
        if (fin) S_.swipe(f, { a0: a - k * 1.3, a1: a + k * 0.7, reach: 70, r: 30, dur: 0.1, hit: X.o({ dmg: mv.dmg * 1.3, knock: 380, lift: 0.3 }), draw: (c, e) => S_.drawClaws(c, e, '#2b2140', 4, 9) });
        else {
          // the cut: a short blink-dash through the foe; one razor line of ink with a violet edge hangs behind
          const sx = f.center().x, sy = f.center().y, dx = Math.cos(a) * k * k, dy = clamp(Math.sin(a), -0.35, 0.35);
          S_.dash(f, Math.sign(Math.cos(a) || k) * 1400, dy * 900, 0.075);
          f.invuln = Math.max(f.invuln || 0, 0.1);
          const hs = new Set();
          S_.vfx({ life: 0.4, step(e) { if (f.alive && e.t < 0.16) { const c = f.center(); S_.hitSeg(f, sx, sy, c.x, c.y, 26 * f.s, X.o({ knock: 200, lift: 0.18 }), hs); } },
            draw(c, e, u) {
              const ex = f.center().x, ey = f.center().y, L = Math.hypot(ex - sx, ey - sy) || 1;
              const x1 = sx + (ex - sx) * Math.min(1, u * 4), y1 = sy + (ey - sy) * Math.min(1, u * 4);
              c.save(); c.lineCap = 'round';
              c.strokeStyle = rgba('#0b0712', 0.9 * (1 - u)); c.lineWidth = 9 * (1 - u * 0.6); c.beginPath(); c.moveTo(sx, sy); c.lineTo(x1, y1); c.stroke();
              c.globalCompositeOperation = 'lighter'; c.strokeStyle = rgba(X.col, 0.85 * (1 - u)); c.lineWidth = 2; c.stroke();
              c.restore();
              KA.ghost(c, sx, f.root.y, f.s, '#120c1c', 0.5 * (1 - u), k);
              void L; void dx;
            } });
        }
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
  ],
});

/* ================================================================ DRAGON */
/* Art direction for the Dragon: the eldest spirit, so its moves manifest pieces of a huge spectral
   wyrm around the tamer rather than effects. Gold scale over ember-red, horn ivory talons, a soot
   shadow edge; triangles and hooks everywhere (horns, talons, spines), lit warm from inside. */
const DRG = {
  gold: '#ffcf5a', ember: '#ffe08a', red: '#e0532d', scale: '#9a2c14', soot: '#2a0b06', horn: '#f3e2b8',
  // a spectral foreleg ending in a four-talon claw, pointing along +x from (x, y); curl 0..1 closes the talons
  claw(c, x, y, ang, s = 1, a = 1, curl = 0.3) {
    c.save(); c.translate(x, y); c.rotate(ang); c.scale(s, s); c.globalAlpha = a;
    c.globalCompositeOperation = 'lighter';
    const g = c.createRadialGradient(0, 0, 4, 0, 0, 70); g.addColorStop(0, rgba(DRG.ember, 0.55)); g.addColorStop(1, rgba(DRG.red, 0));
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, 70, 0, TAU); c.fill();
    c.globalCompositeOperation = 'source-over';
    // the foreleg: a tapered, plated limb running back from the palm
    c.fillStyle = DRG.scale; c.strokeStyle = DRG.soot; c.lineWidth = 2.5; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(-74, -11); c.quadraticCurveTo(-34, -22, -4, -17); c.lineTo(-4, 17); c.quadraticCurveTo(-34, 22, -74, 11); c.closePath(); c.fill(); c.stroke();
    c.strokeStyle = rgba(DRG.ember, 0.9); c.lineWidth = 1.4; c.stroke(); c.strokeStyle = DRG.soot; c.lineWidth = 2.5;
    c.fillStyle = DRG.gold;
    for (let i = 0; i < 4; i++) { const px = -64 + i * 15; c.beginPath(); c.moveTo(px, -9); c.quadraticCurveTo(px + 9, -16, px + 13, -6); c.quadraticCurveTo(px + 6, -3, px, -9); c.fill(); }
    // palm
    c.fillStyle = DRG.red; c.beginPath(); c.ellipse(4, 0, 19, 17, 0, 0, TAU); c.fill(); c.stroke(); c.strokeStyle = rgba(DRG.ember, 0.9); c.lineWidth = 1.4; c.stroke();
    // four fingers, each ending in an ivory hook
    for (const [fa, len] of [[-0.62, 30], [-0.2, 36], [0.22, 35], [0.68, 26]]) {
      const bx = 4 + Math.cos(fa) * 14, by = Math.sin(fa) * 14, tx = bx + Math.cos(fa) * len, ty = by + Math.sin(fa) * len;
      c.strokeStyle = DRG.soot; c.lineWidth = 10; c.lineCap = 'round'; c.beginPath(); c.moveTo(bx, by); c.lineTo(tx, ty); c.stroke();
      c.strokeStyle = DRG.red; c.lineWidth = 6.5; c.stroke();
      const ha = fa + 0.9 * curl + 0.25, hl = 20;
      c.fillStyle = DRG.horn; c.strokeStyle = DRG.soot; c.lineWidth = 1.8;
      c.beginPath(); c.moveTo(tx + Math.cos(fa - 1.57) * 5, ty + Math.sin(fa - 1.57) * 5);
      c.quadraticCurveTo(tx + Math.cos(fa) * hl * 0.9, ty + Math.sin(fa) * hl * 0.9, tx + Math.cos(ha) * hl, ty + Math.sin(ha) * hl);
      c.quadraticCurveTo(tx + Math.cos(fa) * hl * 0.3, ty + Math.sin(fa) * hl * 0.3, tx + Math.cos(fa + 1.57) * 5, ty + Math.sin(fa + 1.57) * 5);
      c.closePath(); c.fill(); c.stroke();
    }
    c.restore();
  },
  // a horned dragon head in profile facing +x; jaw 0..1 opens the mouth
  head(c, x, y, ang, s = 1, jaw = 0, a = 1) {
    c.save(); c.translate(x, y); c.rotate(ang);
    if (Math.cos(ang) < 0) c.scale(s, -s); else c.scale(s, s);
    c.globalAlpha = a; c.lineJoin = 'round'; c.strokeStyle = DRG.soot; c.lineWidth = 2.5;
    const J = jaw * 0.55;
    // swept-back horns and a spined crest
    c.fillStyle = DRG.horn;
    c.beginPath(); c.moveTo(-14, -16); c.quadraticCurveTo(-40, -34, -66, -30); c.quadraticCurveTo(-42, -24, -24, -8); c.closePath(); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(-8, -18); c.quadraticCurveTo(-26, -44, -50, -50); c.quadraticCurveTo(-30, -34, -18, -10); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = DRG.gold;
    for (let i = 0; i < 4; i++) { const sx = -30 - i * 13; c.beginPath(); c.moveTo(sx + 6, -6); c.lineTo(sx - 4, -20 + i * 2); c.lineTo(sx - 6, -2); c.fill(); }
    // lower jaw, hinged at the back of the head
    c.save(); c.translate(-12, 6); c.rotate(J);
    c.fillStyle = DRG.scale; c.beginPath(); c.moveTo(0, 0); c.lineTo(56, 2); c.quadraticCurveTo(60, 10, 50, 13); c.lineTo(4, 14); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = DRG.horn; for (let i = 0; i < 5; i++) { const tx = 12 + i * 9; c.beginPath(); c.moveTo(tx, 2); c.lineTo(tx + 3, -6); c.lineTo(tx + 6, 2); c.fill(); }
    c.restore();
    // mouth glow when open
    if (jaw > 0.05) { c.globalCompositeOperation = 'lighter'; const g = c.createRadialGradient(18, 8, 2, 18, 8, 30); g.addColorStop(0, rgba('#ffffff', 0.9 * jaw)); g.addColorStop(0.4, rgba(DRG.ember, 0.8 * jaw)); g.addColorStop(1, rgba(DRG.red, 0)); c.fillStyle = g; c.beginPath(); c.arc(18, 8, 30, 0, TAU); c.fill(); c.globalCompositeOperation = 'source-over'; }
    // skull and upper snout
    c.fillStyle = DRG.red;
    c.beginPath(); c.moveTo(-30, -2); c.quadraticCurveTo(-24, -24, 6, -20); c.quadraticCurveTo(38, -16, 66, -6); c.quadraticCurveTo(72, 0, 64, 6); c.lineTo(-6, 8); c.quadraticCurveTo(-26, 10, -30, -2); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = DRG.horn; for (let i = 0; i < 5; i++) { const tx = 14 + i * 9; c.beginPath(); c.moveTo(tx, 6); c.lineTo(tx + 3, 13); c.lineTo(tx + 6, 6); c.fill(); }
    // brow plate, gold scales and the burning eye
    c.fillStyle = DRG.gold; c.beginPath(); c.moveTo(-8, -18); c.quadraticCurveTo(14, -24, 30, -12); c.quadraticCurveTo(12, -12, -4, -8); c.closePath(); c.fill();
    for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(38 + i * 9, -6 + i, 3, Math.PI, 0); c.fill(); }
    c.globalCompositeOperation = 'lighter'; S_.glow(c, DRG.ember, 6, -8, 16, 0.9 * a); c.globalCompositeOperation = 'source-over';
    c.fillStyle = '#fff6d6'; c.beginPath(); c.ellipse(6, -8, 6, 3.4, -0.2, 0, TAU); c.fill();
    c.fillStyle = DRG.soot; c.beginPath(); c.ellipse(7, -8, 1.4, 3, 0, 0, TAU); c.fill();
    c.fillStyle = DRG.ember; c.beginPath(); c.arc(62, -3, 2.4, 0, TAU); c.fill();
    c.restore();
  },
  // one membrane wing rooted at (x, y), spreading toward dir; spread 0 = folded, 1 = fully open
  wing(c, x, y, dir, spread, s = 1, a = 1) {
    c.save(); c.translate(x, y); c.scale(dir * s, s); c.globalAlpha = a; c.lineJoin = 'round';
    const op = clamp(spread, 0, 1);
    const elbow = { x: 34 + op * 26, y: -40 - op * 34 };
    const tips = [0, 1, 2, 3].map(i => { const fa = -1.75 + op * (0.55 + i * 0.42) - (1 - op) * (0.2 - i * 0.08); const L = (118 - i * 14) * (0.55 + op * 0.45); return { x: elbow.x + Math.cos(fa) * L, y: elbow.y + Math.sin(fa) * L }; });
    // membrane: scalloped between finger tips, down to the body
    const mg = c.createLinearGradient(0, -150, 0, 20); mg.addColorStop(0, rgba(DRG.red, 0.85)); mg.addColorStop(1, rgba(DRG.scale, 0.75));
    c.fillStyle = mg; c.strokeStyle = DRG.soot; c.lineWidth = 2;
    c.beginPath(); c.moveTo(0, 0); c.lineTo(elbow.x, elbow.y); c.lineTo(tips[0].x, tips[0].y);
    for (let i = 1; i < tips.length; i++) { const p0 = tips[i - 1], p1 = tips[i], mx = (p0.x + p1.x) / 2, my = (p0.y + p1.y) / 2; c.quadraticCurveTo(lerp(mx, elbow.x, 0.35), lerp(my, elbow.y, 0.35), p1.x, p1.y); }
    c.quadraticCurveTo(lerp(tips[3].x, 0, 0.5) + 10, lerp(tips[3].y, 0, 0.5) + 16, 6, 12);
    c.closePath(); c.fill(); c.stroke();
    // glowing veins and the finger bones
    c.globalCompositeOperation = 'lighter'; c.strokeStyle = rgba(DRG.ember, 0.45); c.lineWidth = 1.5;
    for (const t of tips) { c.beginPath(); c.moveTo(elbow.x, elbow.y); c.quadraticCurveTo(lerp(elbow.x, t.x, 0.5) + 6, lerp(elbow.y, t.y, 0.5) + 6, t.x, t.y); c.stroke(); }
    c.globalCompositeOperation = 'source-over';
    c.strokeStyle = DRG.soot; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 0); c.lineTo(elbow.x, elbow.y); c.stroke();
    c.strokeStyle = DRG.gold; c.lineWidth = 3.5; c.stroke();
    c.lineWidth = 2.4; c.strokeStyle = DRG.horn; for (const t of tips) { c.beginPath(); c.moveTo(elbow.x, elbow.y); c.lineTo(t.x, t.y); c.stroke(); }
    c.fillStyle = DRG.horn; c.beginPath(); c.moveTo(elbow.x - 4, elbow.y); c.lineTo(elbow.x + 2, elbow.y - 14); c.lineTo(elbow.x + 6, elbow.y + 2); c.fill();
    c.restore();
  },
  // a serpent body along spine points (head first): tapered, gold back, pale belly, ember spines
  body(c, pts, w0, w1, a = 1) {
    const n = pts.length; if (n < 3) return;
    const L = [], R = [], B = [];
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[Math.min(n - 1, i + 1)], o = pts[Math.max(0, i - 1)];
      let dx = q.x - o.x, dy = q.y - o.y; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
      const w = lerp(w0, w1, i / (n - 1)), nx = -dy, ny = dx;
      L.push({ x: p.x + nx * w, y: p.y + ny * w }); R.push({ x: p.x - nx * w, y: p.y - ny * w }); B.push({ x: p.x - nx * w * 0.45, y: p.y - ny * w * 0.45, w, nx, ny });
    }
    c.save(); c.globalAlpha = a; c.lineJoin = 'round';
    c.fillStyle = DRG.scale; c.strokeStyle = DRG.soot; c.lineWidth = 3;
    c.beginPath(); c.moveTo(L[0].x, L[0].y); for (const p of L) c.lineTo(p.x, p.y); for (let i = n - 1; i >= 0; i--) c.lineTo(R[i].x, R[i].y); c.closePath(); c.fill(); c.stroke();
    // pale belly plates
    c.strokeStyle = rgba(DRG.ember, 0.85); c.lineCap = 'round';
    for (let i = 1; i < n - 1; i++) { const b = B[i]; c.lineWidth = Math.max(2, b.w * 0.5); c.beginPath(); c.moveTo(b.x - b.ny * 3, b.y + b.nx * 3); c.lineTo(b.x + b.ny * 3, b.y - b.nx * 3); c.stroke(); }
    // gold scale rows along the back
    c.fillStyle = DRG.gold;
    for (let i = 1; i < n - 1; i += 1) { const p = pts[i], w = lerp(w0, w1, i / (n - 1)) * 0.5, l = L[i]; c.beginPath(); c.arc(lerp(p.x, l.x, 0.5), lerp(p.y, l.y, 0.5), w * 0.55, 0, TAU); c.fill(); }
    // dorsal spines
    c.fillStyle = DRG.horn; c.strokeStyle = DRG.soot; c.lineWidth = 1.5;
    for (let i = 2; i < n - 1; i += 2) { const l = L[i], p = pts[i], dx = l.x - p.x, dy = l.y - p.y, h = 0.9; c.beginPath(); c.moveTo(l.x - dy * 0.25, l.y + dx * 0.25); c.lineTo(l.x + dx * h, l.y + dy * h); c.lineTo(l.x + dy * 0.25, l.y - dx * 0.25); c.closePath(); c.fill(); c.stroke(); }
    c.restore();
  },
};
KIT('dragon', {
  blurb: 'The eldest of spirits. Rakes with a giant spectral claw and finishes with a dragon-head bite, breathes a torrent of fire, and unfolds great wings to dive as a molten comet. Unleash: the Elder Wyrm coils across the sky breathing a river of fire.',
  moves: [
    {
      id: 'dragon_talon', name: 'Wyrm Claw', melee: true, pose: 'maul', poses: ['maul', 'swing', 'roar'],
      desc: 'A giant spectral dragon claw rakes down through the foe, then back up, and on the third strike the wyrm\'s head lunges out of you and snaps its jaws shut, Burning what it bites.',
      cd: 0.34, windup: 0.08, active: 0.12, recover: 0.14, reach: 92, dmg: 8.5, knock: 300, lift: 0.22, gain: 7,
      svg: `<path d="M5 20c1-6 4-10 9-12M9 21c1-5 4-8 8-9M13 21c1-3 3-5 6-6" ${IS} stroke-width="2.4"/><path d="M14 8l4-5-1 6M17 12l5-3-3 5M19 15l4 0-4 2" ${IF}/>`,
      cast(f, mv, act, X) {
        const step = act.comboStep, a = f.aim, k = f.facing;
        Sfx.swing('dragon', step === 2);
        const ember = (t) => { const c = t.center(); for (let i = 0; i < 7; i++) S_.K.fx.add({ kind: 'flame', x: c.x, y: c.y, vx: rand(-220, 220), vy: rand(-280, -40), color: pick([DRG.gold, DRG.ember, DRG.red]), size: rand(5, 9), life: 0.35, drag: 2, add: true }); };
        if (step < 2) {
          // the claw: a spectral foreleg twice the fighter's reach rakes through, talons closing as it passes
          const down = step === 0;
          const claw = (c, e) => {
            const p = e.pts; if (p.length < 2 || e.px == null) return;
            const fade = e.t <= e.life ? 1 : Math.max(0, 1 - (e.t - e.life) / 0.14);
            // four glowing rake lines left in the air behind the talons
            c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
            for (let r = 0; r < 4; r++) {
              const off = (r - 1.5) * 11;
              c.strokeStyle = rgba(r % 2 ? DRG.gold : DRG.red, 0.7 * fade); c.lineWidth = 4;
              c.beginPath();
              for (let i = 0; i < p.length; i++) { const q = p[i], nx = -Math.sin(q.a), ny = Math.cos(q.a); i ? c.lineTo(q.x + nx * off, q.y + ny * off) : c.moveTo(q.x + nx * off, q.y + ny * off); }
              c.stroke();
            }
            c.restore();
            if (e.t <= e.life + 0.05) DRG.claw(c, lerp(e.px, e.tx, 0.62), lerp(e.py, e.ty, 0.62), e.ang, 0.82 * f.s, 0.95 * fade, clamp(e.t / e.life, 0, 1));
            if (Math.random() < 0.6 && e.t <= e.life) S_.K.fx.add({ kind: 'flame', x: e.tx, y: e.ty, vx: rand(-60, 60), vy: rand(-140, -30), color: pick([DRG.gold, DRG.ember]), size: rand(4, 7), life: 0.3, drag: 2, add: true });
          };
          S_.swipe(f, { a0: a - k * (down ? 1.45 : -0.95), a1: a + k * (down ? 0.65 : -1.25), reach: 96, r: 30, dur: 0.14,
            hit: X.o(down ? { knock: 280, lift: 0.1, dirY: 0.3 } : { knock: 320, lift: 0.7, dirY: -1 }), draw: claw, onHit: ember });
          return;
        }
        // the bite: the wyrm's head lunges out from your chest, jaws wide, and snaps shut on the foe
        const set = new Set(), n0 = f.pts[P.NECK];
        let snapped = false;
        S_.vfx({ life: 0.42, owner: f,
          step(e) {
            const u = e.t / e.life;
            if (!snapped && u > 0.38 && f.alive) {
              snapped = true;
              const n = f.pts[P.NECK], hx = n.x + Math.cos(a) * 104 * f.s, hy = n.y + 6 + Math.sin(a) * 104 * f.s;
              const hits = S_.hitCircle(f, hx, hy, 52, X.o({ dmg: mv.dmg * 1.7, knock: 560, lift: 0.45, dirX: Math.cos(a), dirY: -0.4, st: { burn: { dps: 4, dur: 2.2 } } }), set);
              for (const t of hits) ember(t);
              S_.K.shake(hits.length ? 7 : 3); Sfx.boom(0.5);
              S_.K.fx.burst(hx, hy, DRG.ember, 14, 320, { kind: 'flame' });
            }
          },
          draw(c, e, u) {
            if (!f.alive) return;
            const n = f.pts[P.NECK], reach = (u < 0.38 ? easeOut(u / 0.38) : 1) * 104 * f.s;
            const hx = n.x + Math.cos(a) * reach, hy = n.y + 6 + Math.sin(a) * reach;
            const jaw = u < 0.3 ? u / 0.3 : u < 0.4 ? 1 - (u - 0.3) / 0.1 : 0;
            const fade = u < 0.7 ? 1 : 1 - (u - 0.7) / 0.3;
            // a short serpent neck from the fighter to the head
            const pts = []; for (let i = 0; i <= 6; i++) { const w = i / 6; pts.push({ x: lerp(hx, n.x, w), y: lerp(hy, n.y + 6, w) + Math.sin(w * Math.PI) * 10 * k }); }
            DRG.body(c, pts, 15 * f.s, 7 * f.s, 0.9 * fade);
            DRG.head(c, hx, hy, a, 0.7 * f.s, jaw, fade);
            if (snapped && u < 0.6) { c.save(); c.globalCompositeOperation = 'lighter'; S_.ring(c, hx + Math.cos(a) * 30, hy + Math.sin(a) * 30, 20 + (u - 0.38) * 260, rgba(DRG.ember, 0.9), 4, 1 - (u - 0.38) / 0.22); c.restore(); }
          } });
        void n0;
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
      id: 'sky_lift', name: 'Wyrmwing Dive', pose: 'wingspread', cost: 30, cd: 6, windup: 0.12, active: 0.4, recover: 0.2, lock: true,
      dmg: 14, knock: 620, lift: 0.7, ai: { min: 0, max: 520, dy: 300 },
      desc: 'Great membrane wings unfold from your back and beat once, blasting nearby foes and projectiles away as you take off. Then you fold them and fall on the foe nearest your aim as a molten comet. The impact cracks the ground into a pool of magma that keeps burning.',
      svg: `<path d="M12 11C9 6 5 4 2 4c2 2 2 5 1 8 2-1 4 0 5 1 1-1 3-2 4-2zM12 11c3-5 7-7 10-7-2 2-2 5-1 8-2-1-4 0-5 1-1-1-3-2-4-2z" ${IF}/><path d="M12 13v8M9 18l3 3 3-3" ${IS}/>`,
      cast(f, mv, act, X) {
        const c0 = f.center();
        S_.leap(f, f.root.vx * 0.3, -1050);
        S_.eraseBolts(f.team, c0.x, c0.y, 190);
        S_.hitCircle(f, c0.x, c0.y + 20, 120, X.o({ dmg: mv.dmg * 0.3, knock: 420, away: true }), new Set());
        Sfx.whoosh(); S_.K.shake(6);
        // the downbeat: a flattened gust ring and dust thrown out along the ground
        S_.vfx({ life: 0.4, draw(c, e, u) {
          c.save(); c.globalCompositeOperation = 'lighter';
          for (let r = 0; r < 3; r++) { c.strokeStyle = rgba(r ? DRG.gold : '#ffffff', 0.7 * (1 - u)); c.lineWidth = 5 - r; c.beginPath(); c.ellipse(c0.x, c0.y + 50, 40 + u * (180 + r * 40), 12 + u * 26, 0, 0, TAU); c.stroke(); }
          c.restore();
        } });
        S_.K.fx.burst(c0.x, c0.y + 50, '#b9a58a', 16, 420);
        let diving = false, landed = false;
        const trail = [];
        S_.vfx({ life: 1.4, step(e) {
            if (!f.alive || landed) { e.dead = true; return; }
            const fc = f.center();
            if (diving) { trail.push({ x: fc.x, y: fc.y, t: e.t }); if (trail.length > 14) trail.shift(); }
            if (!diving && e.t > 0.38) {
              diving = true;
              const t = S_.nearest(f, act.tx, act.ty, 900);
              const tx = t ? t.center().x : act.tx;
              f.facing = Math.sign(tx - fc.x) || f.facing;
              S_.dash(f, clamp((tx - fc.x) * 2.4, -1200, 1200), 1600, 0.7);
              f.invuln = Math.max(f.invuln, 0.3);
              Sfx.dash('dragon');
            }
            if (diving && (f.root.grounded || e.t > 1.1)) {
              landed = true;
              const x = f.root.x, g = f.root.y;
              S_.hitCircle(f, x, g - 30, 130, X.o({ away: true, st: { burn: { dps: 4, dur: 2 } } }), new Set());
              S_.K.shake(14); Sfx.boom(1.1); S_.K.hitstop && S_.K.hitstop(0.05);
              S_.K.fx.chunks(x, g - 4, '#5a2a1a', 14, 520, 9);
              S_.K.fx.burst(x, g - 20, DRG.ember, 22, 460, { kind: 'flame' });
              // the crater: jagged glowing cracks run out from the impact, then a magma pool sits and burns
              const cracks = [];
              for (let k = 0; k < 7; k++) { const dir = k < 3 ? -1 : k < 6 ? 1 : (Math.random() < 0.5 ? -1 : 1); const pts = [{ x, y: g }]; let px = x, py = g; const L = rand(60, 130); for (let q = 0; q < 5; q++) { px += dir * L / 5; py = g + rand(-1, 7); pts.push({ x: px, y: py }); } cracks.push(pts); }
              S_.vfx({ life: 2.4, draw(c, e2, u) {
                const a2 = u < 0.85 ? 1 : 1 - (u - 0.85) / 0.15, grow = Math.min(1, e2.t * 6);
                c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
                for (const pts of cracks) {
                  const m = Math.max(2, Math.ceil(pts.length * grow));
                  c.strokeStyle = rgba(DRG.soot, 0.9 * a2); c.lineWidth = 6; c.beginPath(); c.moveTo(pts[0].x, pts[0].y); for (let q = 1; q < m; q++) c.lineTo(pts[q].x, pts[q].y); c.stroke();
                  c.globalCompositeOperation = 'lighter'; c.strokeStyle = rgba(DRG.ember, (0.7 + 0.3 * Math.sin(e2.t * 9)) * a2); c.lineWidth = 2.2; c.stroke(); c.globalCompositeOperation = 'source-over';
                }
                c.restore();
              } });
              S_.zone(f, { x, y: g, w: 220, h: 70, rect: true, life: 2.2, period: 0.4, hit: X.o({ dmg: 2, knock: 0, lift: 0.2, quiet: true, st: { burn: { dps: 4, dur: 1.5 } } }),
                draw(c, z) {
                  const a = Math.min(1, (z.life - z.t) * 2);
                  const gr = c.createRadialGradient(z.x, z.y - 2, 4, z.x, z.y - 2, 100);
                  gr.addColorStop(0, rgba('#fff1b0', 0.85 * a)); gr.addColorStop(0.35, rgba(DRG.gold, 0.75 * a)); gr.addColorStop(0.75, rgba(DRG.red, 0.6 * a)); gr.addColorStop(1, rgba(DRG.soot, 0));
                  c.fillStyle = gr; c.beginPath(); c.ellipse(z.x, z.y - 2, 100, 14, 0, 0, TAU); c.fill();
                  // bubbles welling and popping
                  for (let k = 0; k < 6; k++) { const ph = (z.t * 1.3 + k * 0.37) % 1, bx = z.x - 75 + k * 30 + Math.sin(k * 7) * 8, r = 3 + ph * 6; c.strokeStyle = rgba(DRG.ember, (1 - ph) * a); c.lineWidth = 2; c.beginPath(); c.arc(bx, z.y - 4 - ph * 6, r, Math.PI, 0); c.stroke(); }
                  if (Math.random() < 0.25) S_.K.fx.add({ kind: 'flame', x: z.x + rand(-80, 80), y: z.y - 6, vx: rand(-20, 20), vy: -rand(60, 140), color: pick([DRG.gold, DRG.red]), size: rand(3, 6), life: 0.4, drag: 2, add: true });
                } });
            }
          },
          draw(c, e) {
            if (landed || !f.alive) return;
            const fc = f.center(), back = f.pts[P.NECK];
            if (!diving) {
              // wings unfold, then beat down once and hold
              const u = e.t / 0.38, spread = u < 0.4 ? easeOut(u / 0.4) : u < 0.7 ? 1 - (u - 0.4) / 0.3 * 0.55 : 0.45 + (u - 0.7) / 0.3 * 0.4;
              for (const d of [-1, 1]) DRG.wing(c, back.x - d * 4, back.y + 24, d, spread, 0.78 * f.s, 0.95);
            } else {
              // a molten comet: the trail cools from white through gold to ember red
              c.save(); c.globalCompositeOperation = 'lighter';
              for (let i = 0; i < trail.length; i++) { const p = trail[i], w = (i + 1) / trail.length; S_.glow(c, i > trail.length - 4 ? '#fff1b0' : i % 2 ? DRG.gold : DRG.red, p.x, p.y, 18 + w * 34, 0.55 * w); }
              c.restore();
              for (const d of [-1, 1]) DRG.wing(c, back.x - d * 2, back.y + 10, d, 0.1, 0.6 * f.s, 0.9);
              S_.glow(c, DRG.ember, fc.x, fc.y + 26, 60, 0.7);
              if (Math.random() < 0.8) S_.K.fx.add({ kind: 'flame', x: fc.x + rand(-14, 14), y: fc.y - 20, vx: rand(-60, 60), vy: -rand(200, 420), color: pick([DRG.gold, DRG.red, DRG.ember]), size: rand(5, 9), life: 0.3, drag: 2, add: true });
            }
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
      id: 'solar_paw', name: 'Solar Paw', melee: true, pose: 'punch', poses: ['punch', 'punch', 'roar'],
      desc: 'Two palm strikes that flare a blazing sun disc at your paw and shove foes away, then a roar of light that blasts and Dazzles everything in front of you.',
      cd: 0.34, windup: 0.07, active: 0.12, recover: 0.12, reach: 72, dmg: 8, knock: 260, lift: 0.22, gain: 7,
      svg: `<circle cx="12" cy="15" r="5" ${IF}/><circle cx="6" cy="9" r="2.2" ${IF}/><circle cx="10" cy="6" r="2.2" ${IF}/><circle cx="14" cy="6" r="2.2" ${IF}/><circle cx="18" cy="9" r="2.2" ${IF}/>`,
      cast(f, mv, act, X) {
        const step = act.comboStep, a = f.aim, k = f.facing;
        Sfx.swing('light', step === 2);
        if (step < 2) {
          // a palm: no swing; a sun disc flares at the paw with rays, and the hit is a shove straight out
          const n = f.pts[P.NECK], px = n.x + Math.cos(a) * 62 * f.s, py = n.y + 8 + Math.sin(a) * 62 * f.s, R = (step ? 46 : 40);
          S_.hitCircle(f, px, py, R, X.o({ dmg: mv.dmg * (step ? 1.15 : 1), knock: step ? 520 : 440, lift: 0.18, dirX: Math.cos(a), dirY: Math.min(0, Math.sin(a)) - 0.1 }), new Set());
          S_.vfx({ life: 0.3, draw(c, e, u) {
            const r = R * (0.6 + easeOut(u) * 0.8);
            S_.glow(c, '#fff3b0', px, py, r * 1.8, 0.9 * (1 - u));
            c.save(); c.globalCompositeOperation = 'lighter'; c.translate(px, py); c.rotate(u * 0.8);
            c.strokeStyle = rgba('#ffe08a', 0.9 * (1 - u)); c.lineWidth = 3;
            for (let i = 0; i < 10; i++) { const b = i / 10 * TAU; c.beginPath(); c.moveTo(Math.cos(b) * r * 0.7, Math.sin(b) * r * 0.7); c.lineTo(Math.cos(b) * (r * 1.25 + (i % 2) * 10), Math.sin(b) * (r * 1.25 + (i % 2) * 10)); c.stroke(); }
            c.fillStyle = rgba('#ffffff', 0.9 * (1 - u)); c.beginPath(); c.arc(0, 0, r * 0.55 * (1 - u * 0.5), 0, TAU); c.fill();
            c.restore();
            S_.ring(c, px, py, r * 1.1, rgba(X.col, 0.8), 3, 1 - u);
          } });
          if (step) S_.K.shake(3);
          return;
        }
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
  ],
});
