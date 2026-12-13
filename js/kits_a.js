'use strict';
/* =========================================================================
   Spirit kits, part 1: the Hollows' own attacks, then Gryphon, Phoenix,
   Kraken, Behemoth and Frost Wolf.
   Each move: data (timings, cost, damage, AI hints, icon) + cast().
   ========================================================================= */

const IF = 'fill="currentColor"';
const ID = 'fill="rgba(0,0,0,.32)"';
const IS = 'fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"';
const S_ = Spells;

/* ---------------------------------------------------------------- shared art */
const KA = {
  // a pair of spectral wings rising off the fighter's back
  wings(c, f, col, t, spread = 1) {
    const n = f.pts[P.NECK], k = f.facing;
    const flap = Math.sin(t * 14) * 0.25;
    c.globalCompositeOperation = 'lighter';
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI / 2 - k * (0.35 + i * 0.2) * spread + side * 0.12 + flap * side;
        const L = (54 - i * 4) * f.s;
        S_.feather(c, n.x - k * 6 * f.s + Math.cos(a) * L * 0.45, n.y + 4 * f.s + Math.sin(a) * L * 0.45, a, L, rgba(col, 0.45 - i * 0.04), 0.28);
      }
    }
    c.globalCompositeOperation = 'source-over';
  },
  // a big stylised bird: body, flapping wings and a streaming tail
  bird(c, x, y, dir, size, col, t, tail = 'feather') {
    c.save(); c.translate(x, y); c.scale(dir, 1);
    c.globalCompositeOperation = 'lighter';
    Glow.draw(c, col, 0, 0, size * 1.4, 0.35);
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    const flap = Math.sin(t * 16);
    c.fillStyle = rgba(mixHex(col, '#ffffff', 0.35), 0.75);
    for (const side of [-1, 1]) {
      c.beginPath(); c.moveTo(size * 0.1, 0);
      c.quadraticCurveTo(-size * 0.1, side * -size * (0.5 + flap * 0.35), -size * 0.6, side * -size * (0.9 + flap * 0.4));
      c.quadraticCurveTo(-size * 0.35, side * -size * 0.35, -size * 0.45, 0); c.closePath(); c.fill();
    }
    c.fillStyle = rgba(col, 0.85);
    c.beginPath(); c.ellipse(0, 0, size * 0.45, size * 0.16, 0, 0, TAU); c.fill();
    c.beginPath(); c.moveTo(size * 0.45, -size * 0.06); c.lineTo(size * 0.72, size * 0.02); c.lineTo(size * 0.45, size * 0.08); c.fill();
    if (tail === 'fire') {
      for (let i = 0; i < 5; i++) { c.fillStyle = rgba(i % 2 ? '#ffd36b' : col, 0.55); c.beginPath(); c.moveTo(-size * 0.4, 0); c.quadraticCurveTo(-size * (0.9 + i * 0.12), (i - 2) * size * 0.14 + Math.sin(t * 12 + i) * 8, -size * (1.4 + i * 0.1), (i - 2) * size * 0.22); c.quadraticCurveTo(-size * 0.8, (i - 2) * size * 0.05, -size * 0.4, 0); c.fill(); }
    } else {
      c.fillStyle = rgba(col, 0.6);
      c.beginPath(); c.moveTo(-size * 0.4, 0); c.lineTo(-size * 0.85, -size * 0.18); c.lineTo(-size * 0.78, 0); c.lineTo(-size * 0.85, size * 0.18); c.closePath(); c.fill();
    }
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(size * 0.32, -size * 0.04, size * 0.035, 0, TAU); c.fill();
    c.restore();
  },
  // a running quadruped silhouette (wolves, hounds, the stampeding behemoth)
  beast(c, x, y, dir, size, col, t, kind = 'wolf') {
    c.save(); c.translate(x, y); c.scale(dir, 1);
    const run = t * 18;
    c.fillStyle = col; c.strokeStyle = col; c.lineCap = 'round';
    c.lineWidth = size * 0.1;
    for (const [lx, ph] of [[-0.32, 0], [-0.22, Math.PI], [0.26, Math.PI * 0.5], [0.36, Math.PI * 1.5]]) {
      const sw = Math.sin(run + ph) * size * 0.16;
      c.beginPath(); c.moveTo(lx * size, -size * 0.32); c.lineTo(lx * size + sw, 0); c.stroke();
    }
    const bulk = kind === 'behemoth' ? 0.3 : 0.18;
    c.beginPath(); c.ellipse(0, -size * 0.42, size * 0.46, size * bulk, -0.05, 0, TAU); c.fill();
    // head
    c.beginPath(); c.ellipse(size * 0.48, -size * (kind === 'behemoth' ? 0.42 : 0.55), size * 0.17, size * 0.12, 0.3, 0, TAU); c.fill();
    if (kind === 'behemoth') {
      c.lineWidth = size * 0.07; c.strokeStyle = mixHex(col, '#ffffff', 0.5);
      c.beginPath(); c.moveTo(size * 0.5, -size * 0.5); c.quadraticCurveTo(size * 0.75, -size * 0.85, size * 0.62, -size * 1.0); c.stroke();
      c.beginPath(); c.moveTo(size * 0.42, -size * 0.52); c.quadraticCurveTo(size * 0.5, -size * 0.85, size * 0.36, -size * 0.95); c.stroke();
    } else {
      c.beginPath(); c.moveTo(size * 0.42, -size * 0.62); c.lineTo(size * 0.45, -size * 0.8); c.lineTo(size * 0.52, -size * 0.64); c.fill();
      c.beginPath(); c.moveTo(size * 0.6, -size * 0.5); c.lineTo(size * 0.74, -size * 0.5); c.lineTo(size * 0.6, -size * 0.46); c.fill();
      c.lineWidth = size * 0.08;
      c.beginPath(); c.moveTo(-size * 0.44, -size * 0.46); c.quadraticCurveTo(-size * 0.7, -size * 0.5 + Math.sin(run) * 6, -size * 0.8, -size * 0.7); c.stroke();
    }
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(size * 0.54, -size * (kind === 'behemoth' ? 0.45 : 0.58), size * 0.025, 0, TAU); c.fill();
    c.restore();
  },
  // a crystal spike growing out of the ground
  spike(c, x, y, h, w, col, lean = 0) {
    c.fillStyle = col;
    c.beginPath(); c.moveTo(x - w / 2, y); c.lineTo(x + lean, y - h); c.lineTo(x + w / 2, y); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.35)';
    c.beginPath(); c.moveTo(x - w * 0.1, y); c.lineTo(x + lean, y - h); c.lineTo(x + w * 0.18, y); c.closePath(); c.fill();
  },
  // gather some feathers or sparks into the fx system
  scatter(x, y, col, n, speed, kind = 'leaf', size = 7) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), v = rand(0.3, 1) * speed;
      S_.K.fx.add({ kind, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, g: kind === 'leaf' ? 300 : 0, drag: 2.4, color: col, size: rand(0.6, 1) * size, life: rand(0.5, 0.9), rot: rand(0, TAU), vr: rand(-8, 8), add: kind !== 'leaf' });
    }
  },
  ground(x, y) { const isl = S_.groundBelow(x, y - 160, 700); return isl ? isl.top : null; },
};

/* ---------------------------------------------------------------- the Hollows' own attacks */
const HOLLOW_CLAW = Spells.define({
  id: 'hollow_claw', name: 'Hollow Claw', slot: 'main', type: 'melee', kind: 'spell', pose: 'rake', icon: 'skull',
  cd: 1.0, windup: 0.12, active: 0.12, recover: 0.2, reach: 64, dmg: 9, knock: 420, lift: 0.3,
  cast(f, mv, act, X) {
    Sfx.swing('none', false);
    S_.swipe(f, { a0: f.aim - f.facing * 0.9, a1: f.aim + f.facing * 0.7, reach: 64, r: 24, dur: 0.12, hit: X.o({ el: 'none' }), draw: (c, e) => S_.drawClaws(c, e, '#b28cff', 3, 8) });
  },
});
const HOLLOW_BOLT = Spells.define({
  id: 'hollow_bolt', name: 'Hollow Bolt', slot: 'main', type: 'ranged', kind: 'spell', pose: 'cast', icon: 'skull',
  cd: 2.2, windup: 0.16, active: 0.06, recover: 0.2, speed: 760, dmg: 9, knock: 360, lift: 0.25,
  cast(f, mv, act, X) {
    const h = f.hand();
    Sfx.cast('void');
    S_.bolt(f, {
      x: h.x, y: h.y, vx: Math.cos(f.aim) * 760, vy: Math.sin(f.aim) * 760, r: 11, life: 1.6, hit: X.o({ el: 'none' }),
      draw(c, p) {
        S_.trail(c, p, '#8a5cff', 10, 0.45);
        S_.glow(c, '#8a5cff', p.x, p.y, 30, 0.6);
        c.fillStyle = '#1b1426'; c.beginPath(); c.arc(p.x, p.y, 9, 0, TAU); c.fill();
        c.strokeStyle = '#c9b0ff'; c.lineWidth = 2; c.beginPath(); c.arc(p.x, p.y, 9, p.rot, p.rot + 4); c.stroke();
      },
      onEnd(p, x, y) { S_.K.fx.burst(x, y, '#8a5cff', 10, 200); },
    });
  },
});

/* ================================================================ GRYPHON */
function gryphonPass(f, X, mv, y, dir) {
  const hitSet = new Set();
  const x0 = dir > 0 ? -400 : W + 400;
  Sfx.whoosh();
  S_.add({
    layer: 'front', life: 1.5, owner: f, x: x0, y,
    update(dt) {
      this.x += dir * 2700 * dt;
      this.y += Math.sin(this.t * 6) * 40 * dt;
      S_.hitSeg(f, this.x - 150, this.y, this.x + 150, this.y, 70, X.o({ dirX: dir, dirY: -1, away: false }), hitSet);
      if (Math.random() < 0.8) S_.K.fx.add({ kind: 'leaf', x: this.x - dir * rand(60, 160), y: this.y + rand(-60, 60), vx: -dir * rand(100, 300), vy: rand(-50, 80), g: 200, color: mixHex(X.aura, '#ffffff', 0.4), size: rand(5, 9), life: 0.7, rot: rand(0, 6), vr: rand(-6, 6), add: false });
      if ((dir > 0 && this.x > W + 500) || (dir < 0 && this.x < -500)) return false;
    },
    draw(c) { KA.bird(c, this.x, this.y, dir, 190, X.aura, this.t); },
  });
}

KIT('wind', {
  blurb: 'A storm-winged hunter. Rakes with its talons, dives on prey from the sky and fires razor feathers that tear back to you. Unleash: three spectral gryphons sweep the arena.',
  moves: [
    {
      id: 'talon_rake', name: 'Talon Rake', melee: true, pose: 'rake', poses: ['rake', 'rake', 'rise'],
      desc: 'Two raking talon swipes, then a rising wing-beat that launches the foe skyward.',
      cd: 0.3, windup: 0.06, active: 0.12, recover: 0.12, reach: 72, dmg: 8, knock: 240, lift: 0.2, gain: 7,
      svg: `<path d="M4 4c3 4 4.5 9 3.5 16M10 3c3 4.5 4.5 10 3.5 17M16 4c3 4 4.5 9 3.5 16" ${IS} stroke-width="2.6"/>`,
      cast(f, mv, act, X) {
        const fin = act.comboStep === 2, a = f.aim, k = f.facing;
        Sfx.swing('wind', fin);
        if (fin) {
          S_.swipe(f, { a0: a + k * 1.1, a1: a - k * 1.35, reach: 86, r: 32, dur: 0.16, hit: X.o({ dmg: mv.dmg * 1.75, knock: 520, lift: 1.15, dirX: k * 0.35, dirY: -1 }), col: X.col, width: 34,
            draw(c, e) { S_.drawSlash(c, e, X.col, 34); if (e.pts.length) KA.wings(c, f, X.aura, e.t, 0.8); } });
          const h = f.hand(); KA.scatter(h.x, h.y - 20, '#ffffff', 6, 260);
        } else {
          S_.swipe(f, { a0: a - k * 0.9, a1: a + k * 0.75, reach: 72, r: 24, dur: 0.12, hit: X.o({ dirY: 0.1 }), draw: (c, e) => S_.drawClaws(c, e, X.col) });
        }
      },
    },
    {
      id: 'skyhook_dive', name: 'Skyhook Dive', pose: 'rise', cost: 30, cd: 4, windup: 0.12, active: 0.2, recover: 0.25, lock: true, holdMax: 1.8,
      dmg: 22, knock: 640, lift: 0.7, ai: { min: 140, max: 560, dy: 260, grounded: true },
      desc: 'Spring into the sky on spirit wings, then dive talons-first where you aimed. The landing bursts in a ring of feathers.',
      svg: `<path d="M12 3v11" ${IS} stroke-width="2.6"/><path d="M7 10l5 6 5-6" ${IS} stroke-width="2.6"/><path d="M3 21h18" ${IS}/><path d="M5 9C3 7 3 4 4 2c1 3 3 4 5 4M19 9c2-2 2-5 1-7-1 3-3 4-5 4" ${IF}/>`,
      cast(f, mv, act, X) {
        S_.leap(f, clamp((act.tx - f.root.x) * 0.6, -520, 520), -1200);
        act.hold = true; act.dive = { t: 0, tx: act.tx, phase: 0 };
        Sfx.whoosh();
        S_.vfx({ life: 2, owner: f, step(e) { if (f.action !== act || !act.hold) e.dead = true; }, draw(c, e) { KA.wings(c, f, X.aura, e.t, 1.2); } });
      },
      channel(f, mv, act, dt, X) {
        const D = act.dive; if (!D) return;
        D.t += dt;
        if (D.phase === 0 && (f.root.vy > -200 || D.t > 0.42)) {
          D.phase = 1; f.root.vx = clamp((D.tx - f.root.x) * 2.4, -950, 950); f.root.vy = 1750;
        }
        if (D.phase === 1) {
          if (Math.random() < 0.7) S_.K.fx.add({ kind: 'spark', x: f.center().x + rand(-10, 10), y: f.center().y - 40, vx: rand(-40, 40), vy: -rand(200, 400), color: X.col, size: rand(4, 8), life: 0.3, add: true });
          if (f.root.grounded) {
            D.phase = 2; act.hold = false;
            const x = f.root.x, y = f.root.y - 30;
            S_.hitCircle(f, x, y, 125, X.o({ away: true }), new Set());
            S_.K.fx.ring(x, y + 20, X.col, 150, 0.4, 10);
            KA.scatter(x, y, '#ffffff', 14, 420);
            S_.K.shake(12); Sfx.boom(0.9);
          }
        }
      },
    },
    {
      id: 'feather_volley', name: 'Feather Volley', pose: 'thrust', cost: 25, cd: 3.2, windup: 0.1, active: 0.08, recover: 0.2,
      dmg: 6, knock: 160, lift: 0.1, ai: { min: 160, max: 720 },
      desc: 'Fan out five razor feathers. Where they stick, they tear free a moment later and rip back to you, cutting through foes again.',
      svg: `<path d="M3 20 20 6M3 20 18 13M3 20 12 4" ${IS} stroke-width="1.4" opacity=".6"/><path d="M20 6l-4 1 2 2zM18 13l-4-1 1 3zM12 4l-2 3 3 1z" ${IF}/>`,
      cast(f, mv, act, X) {
        const h = f.hand();
        Sfx.whoosh();
        for (let i = 0; i < 5; i++) {
          const a = f.aim + (i - 2) * 0.13;
          S_.bolt(f, {
            x: h.x, y: h.y, vx: Math.cos(a) * 1300, vy: Math.sin(a) * 1300, r: 8, life: 0.62, hit: X.o({}),
            draw(c, p) { S_.trail(c, p, X.col, 5, 0.4); S_.feather(c, p.x, p.y, Math.atan2(p.vy, p.vx), 30, mixHex(X.col, '#ffffff', 0.45)); },
            onEnd(p, x, y, why, t) { featherEmbed(f, X, mv, x, y, Math.atan2(p.vy, p.vx), t); },
          });
        }
      },
    },
    {
      id: 'storm_of_wings', name: 'Storm of Wings', pose: 'roar', windup: 0.45, active: 0.2, recover: 0.4,
      dmg: 18, knock: 560, lift: 1.0,
      desc: 'Your gryphon manifests and makes three thunderous passes across the arena, flinging every foe in its path into the sky.',
      svg: `<path d="M2 12c4-1 7-4 9-9 0 5 2 8 4 9-2 1-4 4-4 9-2-5-5-8-9-9z" ${IF}/><path d="M14 8c3 0 5-2 7-4M14 16c3 0 5 2 7 4" ${IS}/>`,
      cast(f, mv, act, X) {
        const cy = f.center().y;
        [cy - 30, cy - 170, cy + 50].forEach((y, i) => S_.after(i * 0.38, () => gryphonPass(f, X, mv, y, i % 2 ? -f.facing : f.facing)));
        S_.K.shake(6);
      },
    },
  ],
});
function featherEmbed(f, X, mv, x, y, ang, t) {
  const off = t ? { dx: x - t.center().x, dy: y - t.center().y } : null;
  S_.add({
    layer: 'front', life: 0.6, owner: f, x, y,
    update() {
      if (t && t.alive) { const c = t.center(); this.x = c.x + off.dx; this.y = c.y + off.dy; }
      if (this.t >= this.life) {
        if (!f.alive) return false;
        // tear free and rip back to the thrower
        S_.bolt(f, {
          x: this.x, y: this.y, vx: 0, vy: 0, r: 9, life: 1.2, pierce: true, ghost: true, reflectable: false,
          hit: X.o({ dmg: mv.dmg * 0.8, knock: 220, lift: 0.1 }),
          tick(p) { const c = f.chest(), d = dist(c.x, c.y, p.x, p.y) || 1; p.vx = (c.x - p.x) / d * 1500; p.vy = (c.y - p.y) / d * 1500; if (d < 34) p.dead = true; },
          onHit(p, tt, hit) { hit.dirX = Math.sign(p.vx) || 1; hit.dirY = 0; },
          draw(c, p) { S_.trail(c, p, X.col, 4, 0.5); S_.feather(c, p.x, p.y, Math.atan2(p.vy, p.vx), 26, '#ffffff'); },
        });
        return false;
      }
    },
    draw(c) { S_.feather(c, this.x, this.y, ang, 26, mixHex(X.col, '#ffffff', 0.3)); },
  });
}

/* ================================================================ PHOENIX */
function flameTongue(c, x, y, ang, len, w, col, t) {
  c.save(); c.translate(x, y); c.rotate(ang);
  const fl = Math.sin(t * 30) * 0.15;
  c.fillStyle = col;
  c.beginPath(); c.moveTo(len * 0.5, 0);
  c.quadraticCurveTo(0, -w * (1 + fl), -len * 0.5, -w * 0.2);
  c.quadraticCurveTo(-len * 0.2, 0, -len * 0.5, w * 0.2);
  c.quadraticCurveTo(0, w * (1 - fl), len * 0.5, 0); c.fill();
  c.restore();
}
KIT('fire', {
  blurb: 'The undying firebird. Flicks cinder darts, wears a wreath of embers and bursts to ash only to rise wherever it wants. Its curse, Scorch, burns over time. Unleash: the Sunfall Phoenix dives and sets the ground ablaze.',
  moves: [
    {
      id: 'cinder_flick', name: 'Cinder Flick', pose: 'whip', poses: ['whip', 'whip', 'lob'],
      desc: 'Two quick cinder darts that weave as they fly, then a curling fire feather that Scorches.',
      cd: 0.32, windup: 0.06, active: 0.06, recover: 0.12, speed: 1100, dmg: 6, knock: 200, lift: 0.15, gain: 7,
      svg: `<path d="M3 18c5 0 7-3 9-6s4-6 9-6" ${IS} stroke-dasharray="3 3"/><path d="M19 3c-2 2-4 3-4 5a3 3 0 0 0 6 0c0-2-1-3-2-5z" ${IF}/>`,
      cast(f, mv, act, X) {
        const h = f.hand(), fin = act.comboStep === 2;
        Sfx.cast('fire');
        const sp = fin ? 900 : 1100;
        S_.bolt(f, {
          x: h.x, y: h.y, vx: Math.cos(f.aim) * sp, vy: Math.sin(f.aim) * sp, r: fin ? 12 : 8, life: 0.9, homing: fin ? 3 : 0, seek: 500,
          hit: X.o(fin ? { dmg: mv.dmg * 1.6, st: { burn: { dps: 4, dur: 2.5 } }, knock: 320 } : {}),
          tick(p, dt) { if (!fin) { const n = -p.vy, m = p.vx, l = Math.hypot(n, m) || 1; const w = Math.cos(p.age * 26) * 260 * dt; p.x += n / l * w; p.y += m / l * w; } },
          draw(c, p) {
            // an ember dart: a heat-haze ribbon, a layered flame head with a white-hot core,
            // and cinders shed behind it; the third is a burning phoenix plume
            const ang = Math.atan2(p.vy, p.vx), ca = Math.cos(ang), sa = Math.sin(ang);
            S_.ribbon(c, p, '#ff5a1f', fin ? 20 : 13, 0.34, 2);
            S_.ribbon(c, p, '#ffc25a', fin ? 9 : 6, 0.5);
            S_.glow(c, '#ff8a3d', p.x, p.y, fin ? 40 : 24, 0.75);
            flameTongue(c, p.x, p.y, ang, fin ? 38 : 26, fin ? 11 : 7, '#ff7a2a', p.age);
            flameTongue(c, p.x, p.y, ang, fin ? 26 : 17, fin ? 7 : 4.5, '#ffd36b', p.age + 0.3);
            if (fin) {
              S_.feather(c, p.x - ca * 6, p.y - sa * 6, ang + Math.PI, 30, '#c8361a', 0.36);
              S_.feather(c, p.x - ca * 6, p.y - sa * 6, ang + Math.PI, 22, '#ff9a3c', 0.28);
              for (let i = 0; i < 2; i++) { const q = p.age * 16 + i * Math.PI; c.fillStyle = '#ffe9a8'; c.fillRect(p.x + Math.cos(q) * 13 - 1.5, p.y + Math.sin(q) * 13 - 1.5, 3, 3); }
            }
            c.fillStyle = '#fff8e0'; c.beginPath(); c.ellipse(p.x + ca * 2, p.y + sa * 2, fin ? 5 : 3.5, fin ? 3.5 : 2.5, ang, 0, TAU); c.fill();
            S_.shed(p, fin ? 0.025 : 0.04, () => S_.K.fx.add({ kind: 'spark', x: p.x, y: p.y, vx: -p.vx * 0.08 + rand(-40, 40), vy: -p.vy * 0.08 - rand(30, 90), color: pick(['#ffd36b', '#ff8a3d', '#ffffff']), size: rand(2, 4), life: rand(0.2, 0.4), drag: 2 }));
          },
          onEnd(p, x, y) { S_.impact(x, y, '#ff8a3d', fin, p); S_.K.fx.burst(x, y, '#ffb347', fin ? 12 : 5, 200); },
        });
      },
    },
    {
      id: 'ember_wreath', name: 'Ember Wreath', pose: 'pray', cost: 30, cd: 6, windup: 0.14, active: 0.1, recover: 0.15,
      dmg: 10, knock: 380, lift: 0.4, ai: { min: 0, max: 260 },
      desc: 'Six embers circle you for five seconds. Each one bursts when it touches a foe, Scorching it.',
      svg: `<circle cx="12" cy="12" r="7" ${IS} stroke-dasharray="2 4"/><circle cx="12" cy="4" r="2.2" ${IF}/><circle cx="19" cy="15" r="2.2" ${IF}/><circle cx="5" cy="15" r="2.2" ${IF}/><path d="M12 9c-1 1-2 2-2 3a2 2 0 0 0 4 0c0-1-1-2-2-3z" ${IF}/>`,
      cast(f, mv, act, X) {
        Sfx.cast('fire');
        const embers = Array.from({ length: 6 }, (_, i) => ({ a: i / 6 * TAU, live: true }));
        S_.add({
          layer: 'front', life: 5, owner: f, cleanup: true,
          update(dt) {
            if (!f.alive) return false;
            const c = f.center();
            let any = false;
            for (const e of embers) {
              if (!e.live) continue;
              any = true;
              e.a += dt * 3.2;
              e.x = c.x + Math.cos(e.a) * 74 * f.s; e.y = c.y + Math.sin(e.a) * 54 * f.s;
              const t = S_.nearest(f, e.x, e.y, 40);
              if (t) {
                e.live = false;
                S_.hitCircle(f, e.x, e.y, 46, X.o({ away: true, st: { burn: { dps: 4, dur: 2.5 } } }), new Set());
                S_.K.fx.burst(e.x, e.y, '#ffb347', 14, 260); S_.K.fx.ring(e.x, e.y, '#ff8a3d', 50, 0.25, 5); Sfx.impact('fire', false);
              }
            }
            if (!any) return false;
          },
          draw(c) {
            for (const e of embers) {
              if (!e.live || e.x == null) continue;
              S_.glow(c, '#ff8a3d', e.x, e.y, 26, 0.7);
              flameTongue(c, e.x, e.y, -Math.PI / 2, 22, 7, '#ffd36b', this.t + e.a);
            }
          },
        });
      },
    },
    {
      id: 'ashen_rebirth', name: 'Ashen Rebirth', pose: 'summon', cost: 35, cd: 5.5, windup: 0.14, active: 0.35, recover: 0.2, lock: true,
      dmg: 20, knock: 620, lift: 0.8, ai: { min: 260, max: 620, dy: 300 },
      desc: 'Burst into ash and drift to where you aim (up to a long stride away), then rise from it in a pillar of fire.',
      svg: `<path d="M12 22c-4 0-6-3-6-6 0-4 4-6 4-11 3 2 4 5 4 7 1-1 2-2 2-4 2 2 2 5 2 8 0 3-2 6-6 6z" ${IF}/><circle cx="6" cy="5" r="1.2" ${IF}/><circle cx="18" cy="3" r="1" ${IF}/><circle cx="20" cy="9" r="1.2" ${IF}/>`,
      cast(f, mv, act, X) {
        const c = f.center();
        let tx = act.tx, ty = act.ty;
        const d = dist(c.x, c.y, tx, ty);
        if (d > 460) { tx = c.x + (tx - c.x) / d * 460; ty = c.y + (ty - c.y) / d * 460; }
        tx = clamp(tx, 40, W - 40);
        const g = KA.ground(tx, ty);
        const ty2 = g != null ? g : ty;
        for (let i = 0; i < 26; i++) S_.K.fx.add({ kind: 'cinder', x: c.x + rand(-20, 20), y: c.y + rand(-50, 40), vx: (tx - c.x) * rand(0.6, 1.2), vy: (ty2 - c.y) * rand(0.6, 1.2) - 60, color: pick(['#3a2a2a', '#ff8a3d', '#6b4a3a']), size: rand(4, 8), life: 0.35, drag: 1, add: false });
        f.hidden = true; f.invuln = Math.max(f.invuln, 0.5);
        Sfx.whoosh();
        S_.after(0.3, () => {
          f.hidden = false;
          if (!f.alive) return;
          S_.K.teleport(f, tx, ty2 - 2);
          S_.hitCircle(f, tx, ty2 - 50, 115, X.o({ away: true, st: { burn: { dps: 4, dur: 2.5 } } }), new Set());
          S_.vfx({ life: 0.6, x: tx, y: ty2, draw(cc, e, u) {
            const a = 1 - u;
            S_.glow(cc, '#ff8a3d', e.x, e.y - 90, 140, 0.6 * a);
            for (let i = 0; i < 7; i++) flameTongue(cc, e.x + (i - 3) * 16, e.y - 60 - Math.abs(i - 3) * -10, -Math.PI / 2, 170 * (1 - Math.abs(i - 3) / 5) * (0.6 + u * 0.6), 18, rgba(i % 2 ? '#ffd36b' : '#ff5a1f', 0.8 * a), e.t + i);
          } });
          S_.K.fx.ring(tx, ty2 - 30, '#ff8a3d', 130, 0.35, 10); S_.K.shake(9); Sfx.boom(0.8);
        });
      },
    },
    {
      id: 'sunfall_phoenix', name: 'Sunfall Phoenix', pose: 'roar', windup: 0.5, active: 0.2, recover: 0.4,
      dmg: 30, knock: 760, lift: 0.9,
      desc: 'The phoenix rises from you and dives through your aim, setting a long stretch of ground ablaze. You are reborn: heal a fifth of your health.',
      svg: `<circle cx="17" cy="6" r="4" ${IF}/><path d="M2 21c3-5 6-8 11-10-2 3-2 5-1 7-3-1-6 0-10 3z" ${IF}/><path d="M14 13l3 3M11 16l2 4" ${IS}/>`,
      cast(f, mv, act, X) {
        K_heal(f, f.maxHp * 0.2);
        const dir = act.tx >= f.root.x ? 1 : -1;
        const g = KA.ground(act.tx, act.ty) ?? f.root.y;
        const sx = act.tx - dir * 700, sy = g - 720;
        const vx = (act.tx - sx), vy = (g - sy), l = Math.hypot(vx, vy);
        const hitSet = new Set();
        let landed = false;
        S_.add({
          layer: 'front', life: 1.4, owner: f, x: sx, y: sy,
          update(dt) {
            this.x += vx / l * 2100 * dt; this.y += vy / l * 2100 * dt;
            if (this.y > g - 20 && !landed) {
              landed = true;
              S_.K.shake(16); Sfx.boom(1.4);
              // the ground burns
              S_.zone(f, { x: this.x, y: g, w: 560, h: 120, rect: true, life: 3.2, period: 0.3, hit: X.o({ dmg: 5, knock: 60, lift: 0.4, st: { burn: { dps: 5, dur: 2 } }, quiet: true, brk: 0.5 }),
                draw(c, z) { const a = Math.min(1, (z.life - z.t) * 2); for (let i = 0; i < 18; i++) { const x = z.x - z.w / 2 + (i + 0.5) * z.w / 18; flameTongue(c, x, z.y - 14, -Math.PI / 2 + Math.sin(z.t * 5 + i) * 0.15, 46 + Math.sin(z.t * 9 + i * 2) * 12, 10, rgba(i % 2 ? '#ffd36b' : '#ff5a1f', 0.75 * a), z.t + i); } } });
              S_.hitCircle(f, this.x, g - 60, 220, X.o({ away: true, st: { burn: { dps: 6, dur: 3 } } }), hitSet);
            }
            S_.hitCircle(f, this.x, this.y, 90, X.o({ dirX: dir, dirY: 0.4, st: { burn: { dps: 6, dur: 3 } } }), hitSet);
            if (this.y > g + 400) return false;
          },
          draw(c) { KA.bird(c, this.x, this.y, dir, 240, '#ff8a3d', this.t, 'fire'); },
        });
      },
    },
  ],
});
function K_heal(f, n) { S_.K.heal(f, n); }

/* ================================================================ KRAKEN */
KIT('water', {
  blurb: 'The deep\'s many-armed lord. Slaps with a whipping tentacle, clouds the water with ink and drags foes from below. Its curse, Drench, soaks foes so lightning bites harder. Unleash: a maelstrom swallows the arena.',
  moves: [
    {
      id: 'tide_slap', name: 'Tide Slap', melee: true, pose: 'whip', poses: ['whip', 'whip', 'thrust'],
      desc: 'Two long tentacle slaps, then a grab that hurls the foe behind you.',
      cd: 0.36, windup: 0.08, active: 0.14, recover: 0.14, reach: 96, dmg: 8, knock: 280, lift: 0.2, gain: 7,
      svg: `<path d="M4 20c2-8 8-6 9-11 1-4-2-6-4-5" ${IS} stroke-width="3"/><circle cx="7" cy="17" r="1" ${ID}/><circle cx="10" cy="13" r="1" ${ID}/><path d="M15 14c3 0 5 2 6 5" ${IS}/>`,
      cast(f, mv, act, X) {
        const fin = act.comboStep === 2, a = f.aim, k = f.facing;
        Sfx.splash();
        const draw = (c, e) => {
          if (!e.pts.length) return;
          const tip = e.pts[e.pts.length - 1];
          const pts = S_.limb(c, e.px, e.py, tip.x, tip.y, 16, 5, rgba(X.deep, 0.9), 12, e.t * 20);
          c.fillStyle = rgba('#ffffff', 0.6);
          for (let i = 3; i < pts.length - 1; i += 3) { c.beginPath(); c.arc(pts[i][0], pts[i][1], 2.2, 0, TAU); c.fill(); }
        };
        if (fin) {
          S_.swipe(f, { a0: a - k * 0.4, a1: a + k * 0.2, reach: 100, r: 28, dur: 0.14, hit: X.o({ dmg: mv.dmg * 1.4, knock: 120, lift: 0.1 }), draw,
            onHit(t) {
              // wrap and hurl behind
              if (t.mode === 'active' && t.kind !== 'boss') { t.root.vx = -k * 760 / (t.weight || 1); t.root.vy = -560; t.root.grounded = false; t.root.plat = null; t.knockT = 0.5; t.status.soak = Math.max(t.status.soak, 2.5); }
            } });
        } else {
          S_.swipe(f, { a0: a - k * 1.0, a1: a + k * 0.6, reach: 96, r: 22, dur: 0.14, hit: X.o({ st: { soak: 2 } }), draw });
        }
      },
    },
    {
      id: 'ink_bomb', name: 'Ink Bomb', pose: 'lob', cost: 25, cd: 5, windup: 0.12, active: 0.06, recover: 0.2,
      dmg: 8, knock: 260, lift: 0.3, ai: { min: 180, max: 620 },
      desc: 'Lob an ink sac that bursts into a cloud. Foes inside are Drenched and lose sight of you; while you stand in it, they can\'t find you.',
      svg: `<path d="M5 16a4 4 0 0 1 1-8 6 6 0 0 1 11 0 4 4 0 0 1 1 8z" ${IF}/><circle cx="9" cy="12" r="1.4" ${ID}/><circle cx="14" cy="11" r="1.1" ${ID}/><path d="M8 19c0 1 1 2 2 2M14 19c0 1 1 2 2 2" ${IS}/>`,
      cast(f, mv, act, X) {
        const h = f.hand(), dx = act.tx - h.x;
        Sfx.cast('water');
        S_.bolt(f, {
          x: h.x, y: h.y, vx: clamp(dx * 1.4, -900, 900), vy: -520 + (act.ty - h.y) * 0.6, grav: 1500, r: 13, life: 2, hit: X.o({ st: { soak: 3 } }),
          draw(c, p) { c.fillStyle = '#1b1430'; c.beginPath(); c.ellipse(p.x, p.y, 13, 11, p.rot, 0, TAU); c.fill(); c.fillStyle = rgba(X.col, 0.6); c.beginPath(); c.arc(p.x - 4, p.y - 4, 3, 0, TAU); c.fill(); },
          onEnd(p, x, y) {
            Sfx.splash();
            const puffs = Array.from({ length: 9 }, () => ({ dx: rand(-110, 110), dy: rand(-90, 50), r: rand(40, 70), ph: rand(0, 6) }));
            S_.zone(f, { x, y: y - 30, r: 135, life: 4, period: 0.4,
              onTick(z, t) { t.status.soak = Math.max(t.status.soak, 2); t.status.confuse = Math.max(t.status.confuse, 0.5 * (t.kind === 'boss' ? 0.4 : 1)); },
              step(z) { if (f.isPlayer && f.alive && dist(f.center().x, f.center().y, z.x, z.y) < z.r) f.vanish = Math.max(f.vanish || 0, 0.15); },
              layer: 'front',
              draw(c, z) { const a = Math.min(1, (z.life - z.t) * 1.5, z.t * 5); for (const q of puffs) { c.fillStyle = rgba('#1b1430', 0.55 * a); c.beginPath(); c.arc(z.x + q.dx + Math.sin(z.t + q.ph) * 8, z.y + q.dy + Math.cos(z.t * 0.8 + q.ph) * 6, q.r, 0, TAU); c.fill(); } },
            });
          },
        });
      },
    },
    {
      id: 'grasping_deep', name: 'Grasping Deep', pose: 'summon', cost: 35, cd: 6, windup: 0.16, active: 0.1, recover: 0.25,
      dmg: 13, knock: 520, lift: 1.1, ai: { min: 60, max: 480, dy: 140, grounded: true },
      desc: 'Three tentacles burst from the ground one after another along your aim. Each one Drenches, holds and then flings its catch upward.',
      svg: `<path d="M5 21c0-6-3-8 0-13M12 21c0-7-3-10 0-17M19 21c0-6-3-8 0-13" ${IS} stroke-width="2.8"/><path d="M2 21h20" ${IS}/>`,
      cast(f, mv, act, X) {
        const dir = act.tx >= f.root.x ? 1 : -1;
        [150, 270, 390].forEach((d, i) => S_.after(i * 0.16, () => {
          const x = f.root.x + dir * d, g = KA.ground(x, f.root.y);
          if (g == null) return;
          tentacleRise(f, X, mv, x, g, i);
        }));
      },
    },
    {
      id: 'maelstrom', name: 'Maelstrom', pose: 'summon', windup: 0.45, active: 0.2, recover: 0.4,
      dmg: 30, knock: 900, lift: 1.2,
      desc: 'A whirlpool opens around you and drags every nearby foe into its spin, then the Kraken\'s arms crash down on the centre.',
      svg: `<path d="M12 12m-2 0a2 2 0 1 0 4 0 4 4 0 1 0-8 0 6 6 0 1 0 12 0 8 8 0 1 0-16 0" ${IS}/>`,
      cast(f, mv, act, X) {
        const c0 = f.center(), x = c0.x, y = c0.y;
        S_.zone(f, {
          x, y, r: 330, life: 2.6, period: 0.25, layer: 'back',
          onTick(z, t) { S_.hitOne(f, t, X.o({ dmg: 3, knock: 0, lift: 0, quiet: true, st: { soak: 2 }, brk: 1.2 })); },
          step(z, dt) { for (const t of S_.foesIn(f, z.x, z.y, z.r)) { const c = t.center(), dx = c.x - z.x, dy = c.y - z.y, d = Math.hypot(dx, dy) || 1; S_.pull(t, z.x - dy / d * 120, z.y + dx / d * 120, 900); } },
          onEnd(z) {
            S_.hitCircle(f, z.x, z.y, 260, X.o({ away: true }), new Set());
            S_.K.shake(18); Sfx.boom(1.5); S_.K.fx.ring(z.x, z.y, X.col, 300, 0.6, 14);
            S_.vfx({ life: 0.5, draw(c, e, u) { for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; const r0 = 360 * (1 - u * 0.8); S_.limb(c, z.x + Math.cos(a) * r0, z.y + Math.sin(a) * r0 - 100, z.x + Math.cos(a) * 30, z.y + Math.sin(a) * 30, 40, 10, rgba(X.deep, 0.85 * (1 - u)), 20, a); } } });
          },
          draw(c, z) {
            const a = Math.min(1, z.t * 3, (z.life - z.t) * 3);
            for (let i = 0; i < 5; i++) {
              const r = z.r * (1 - i * 0.18), sp = z.t * (2 + i);
              c.strokeStyle = rgba(i % 2 ? X.col : X.deep, 0.5 * a); c.lineWidth = 8 - i;
              c.beginPath(); c.ellipse(z.x, z.y, r, r * 0.42, 0, sp, sp + Math.PI * 1.4); c.stroke();
            }
          },
        });
      },
    },
  ],
});
function tentacleRise(f, X, mv, x, g, i) {
  const hitSet = new Set();
  Sfx.splash();
  S_.K.fx.burst(x, g, X.col, 10, 220, { kind: 'drop', add: false, g: 1200 });
  S_.add({
    layer: 'front', life: 0.9, owner: f, x, g,
    update() {
      const u = this.t / this.life;
      if (u > 0.18 && u < 0.5) S_.hitSeg(f, x, g, x, g - 170, 30, X.o({ dirX: 0, dirY: -1, st: { soak: 2.5, root: 0.4 } }), hitSet);
      if (this.t >= this.life) return false;
    },
    draw(c) {
      const u = this.t / this.life, h = 190 * (u < 0.25 ? easeOut(u / 0.25) : u > 0.75 ? (1 - u) / 0.25 : 1);
      const pts = S_.limb(c, x, g + 6, x + Math.sin(this.t * 8 + i) * 30, g - h, 34, 6, rgba(X.deep, 0.92), 18, this.t * 10 + i);
      c.fillStyle = rgba('#ffffff', 0.55);
      for (let k = 2; k < pts.length - 2; k += 2) { c.beginPath(); c.arc(pts[k][0] + 6, pts[k][1], 3, 0, TAU); c.fill(); }
    },
  });
}

/* ================================================================ BEHEMOTH */
KIT('earth', {
  blurb: 'The mountain that walks. Pounds and gores at close range, hardens its hide to shrug off blows and splits the ground in a running fault. Unleash: a titanic stampede flattens the arena.',
  moves: [
    {
      id: 'horn_crush', name: 'Horn Crush', melee: true, pose: 'thrust', poses: ['thrust', 'summon', 'bite'],
      desc: 'A shoving palm, a hammering overhead blow, then a short horned charge that hurls foes far.',
      cd: 0.44, windup: 0.1, active: 0.14, recover: 0.16, reach: 70, dmg: 10, knock: 380, lift: 0.3, gain: 8,
      svg: `<path d="M5 20c0-6 3-10 7-10s7 4 7 10z" ${IF}/><path d="M7 11C5 8 4 5 6 2c1 3 3 5 5 6M17 11c2-3 3-6 1-9-1 3-3 5-5 6" ${IF}/>`,
      cast(f, mv, act, X) {
        const step = act.comboStep, a = f.aim, k = f.facing;
        Sfx.swing('earth', step > 0);
        if (step === 0) S_.swipe(f, { a0: a - k * 0.2, a1: a + k * 0.1, reach: 66, r: 30, dur: 0.1, hit: X.o({}), col: X.col, width: 26 });
        else if (step === 1) {
          S_.swipe(f, { a0: a - k * 1.4, a1: a + k * 0.6, reach: 74, r: 32, dur: 0.14, hit: X.o({ dmg: mv.dmg * 1.25, dirY: 0.6, lift: 0.1 }), col: X.col, width: 30,
            onHit(t, e) { S_.K.fx.chunks(e.tx, e.ty, X.deep, 6, 300, 6); } });
        } else {
          S_.dash(f, k * 980, 0, 0.17);
          const hitSet = new Set();
          S_.vfx({ life: 0.2, step() { const c = f.center(); S_.hitCircle(f, c.x + k * 30, c.y, 44, X.o({ dmg: mv.dmg * 1.7, knock: 880, lift: 0.55, dirX: k, dirY: 0 }), hitSet); },
            draw(c, e, u) { const n = f.pts[P.HEAD]; c.strokeStyle = rgba(mixHex(X.col, '#ffffff', 0.5), 1 - u); c.lineWidth = 5; c.beginPath(); c.moveTo(n.x, n.y - 6); c.quadraticCurveTo(n.x + k * 26, n.y - 26, n.x + k * 18, n.y - 40); c.stroke(); KA.scatter(f.root.x, f.root.y, X.deep, 1, 200, 'chunk', 5); } });
        }
      },
    },
    {
      id: 'stone_hide', name: 'Stone Hide', pose: 'stomp', cost: 30, cd: 9, windup: 0.14, active: 0.1, recover: 0.2,
      dmg: 8, knock: 400, lift: 0.4, ai: { hurt: 0.85, max: 900 },
      desc: 'Plates of stone lock over your hide for 4.5 seconds: take less than half damage, almost no knockback, and you can\'t be knocked down.',
      svg: `<path d="M12 2 20 6v7c0 5-4 8-8 9-4-1-8-4-8-9V6z" ${IF}/><path d="M12 6v12M7 10h10M8 15h8" stroke="rgba(0,0,0,.35)" stroke-width="1.6" fill="none"/>`,
      cast(f, mv, act, X) {
        f.armorT = 4.5; f.armorMul = 0.45; f.armorKnock = 0.15;
        const c = f.center();
        S_.hitCircle(f, c.x, c.y + 20, 90, X.o({ away: true }), new Set());
        S_.K.fx.chunks(c.x, f.root.y, X.deep, 14, 360, 8); S_.K.shake(8); Sfx.rumble();
        const plates = Array.from({ length: 7 }, (_, i) => ({ seg: i % 3, off: rand(-0.3, 0.3), r: rand(7, 11), rot: rand(0, 6) }));
        S_.add({ layer: 'front', life: 4.5, owner: f, cleanup: true,
          update() { if (!f.alive || !(f.armorT > 0)) return false; },
          draw(c2) {
            const pts = f.pts, segs = [[P.NECK, P.PELVIS], [P.NECK, P.FHAND], [P.PELVIS, P.FFOOT]];
            const a = Math.min(1, (this.life - this.t) * 2);
            for (const p of plates) {
              const [i0, i1] = segs[p.seg], u = 0.5 + p.off;
              const x = lerp(pts[i0].x, pts[i1].x, u), y = lerp(pts[i0].y, pts[i1].y, u);
              c2.save(); c2.translate(x, y); c2.rotate(p.rot);
              c2.fillStyle = rgba(mixHex(X.deep, '#6b5a4a', 0.4), 0.9 * a); c2.beginPath();
              for (let k = 0; k < 6; k++) { const q = k / 6 * TAU; k ? c2.lineTo(Math.cos(q) * p.r * f.s, Math.sin(q) * p.r * f.s) : c2.moveTo(Math.cos(q) * p.r * f.s, Math.sin(q) * p.r * f.s); }
              c2.closePath(); c2.fill();
              c2.strokeStyle = rgba(X.col, 0.6 * a); c2.lineWidth = 1.5; c2.stroke();
              c2.restore();
            }
          } });
      },
    },
    {
      id: 'fault_line', name: 'Fault Line', pose: 'stomp', cost: 35, cd: 6, windup: 0.18, active: 0.1, recover: 0.25,
      dmg: 16, knock: 600, lift: 1.2, ai: { min: 60, max: 560, dy: 80, grounded: true },
      desc: 'Stomp to split the ground: a crack races along the island toward your aim, and stone spikes burst up all along it.',
      svg: `<path d="M2 20h20" ${IS}/><path d="M3 20l3-3 2 2 3-4 2 3 3-5 2 3 3-2" ${IS} stroke-width="1.8"/><path d="M8 19l2-8 2 8zM15 19l2-11 2 11z" ${IF}/>`,
      cast(f, mv, act, X) {
        const dir = act.tx >= f.root.x ? 1 : -1;
        let x = f.root.x + dir * 40, y = f.root.y;
        S_.K.shake(8); Sfx.rumble();
        const hitSet = new Set();
        S_.add({
          layer: 'front', life: 0.75, owner: f, acc: 0, spikes: [],
          update(dt) {
            this.acc -= dt;
            if (this.acc <= 0 && !this.stop) {
              this.acc = 0.055;
              x += dir * 62;
              const isl = S_.groundBelow(x, y - 40, 120);
              if (!isl) { this.stop = true; return; }
              y = isl.top;
              this.spikes.push({ x, y, t: 0, h: rand(70, 110), lean: rand(-10, 10) * dir });
              S_.hitCircle(f, x, y - 40, 48, X.o({ dirX: dir * 0.3, dirY: -1 }), hitSet);
              S_.K.fx.chunks(x, y, X.deep, 3, 260, 5);
            }
            for (const s of this.spikes) s.t += dt;
            if (this.t >= this.life + 0.5) return false;
          },
          draw(c) {
            for (const s of this.spikes) {
              const u = clamp(s.t / 0.12, 0, 1), fade = clamp(1 - (s.t - 0.6) / 0.3, 0, 1);
              if (fade <= 0) continue;
              c.globalAlpha = fade;
              KA.spike(c, s.x, s.y + 4, s.h * easeOut(u), 34, mixHex(X.deep, '#5a4636', 0.3), s.lean);
              c.globalAlpha = 1;
            }
          },
        });
      },
    },
    {
      id: 'titans_wake', name: 'Titan\'s Wake', pose: 'roar', windup: 0.5, active: 0.2, recover: 0.4,
      dmg: 34, knock: 1000, lift: 1.3,
      desc: 'A colossal spirit behemoth stampedes across the arena at your feet\' level, launching everything in its path.',
      svg: `<path d="M2 18c2-6 6-9 12-9 4 0 6 2 8 5v4z" ${IF}/><path d="M17 10c1-3 3-5 5-6-1 2-1 4-2 5M14 9c0-3 1-5 3-6" ${IS}/><path d="M5 18v3M9 18v3M15 18v3M19 18v3" ${IS} stroke-width="2.6"/>`,
      cast(f, mv, act, X) {
        const dir = f.facing, gy = f.root.y, x0 = dir > 0 ? -500 : W + 500;
        const hitSet = new Set();
        S_.add({
          layer: 'front', life: 2.2, owner: f, x: x0,
          update(dt) {
            this.x += dir * 2100 * dt;
            S_.K.shake(10);
            for (const t of S_.foes(f)) {
              if (hitSet.has(t)) continue;
              const c = t.center();
              if (Math.abs(c.x - this.x) < 160 && c.y > gy - 320 && c.y < gy + 140) { hitSet.add(t); S_.hitOne(f, t, X.o({ dirX: dir, dirY: -0.5 })); }
            }
            if (Math.random() < 0.9) S_.K.fx.add({ kind: 'smoke', x: this.x - dir * rand(40, 200), y: gy - rand(0, 60), vx: -dir * rand(40, 140), vy: -rand(20, 80), color: '#b9a080', size: rand(20, 36), life: 0.9, drag: 1, add: false });
            if ((dir > 0 && this.x > W + 600) || (dir < 0 && this.x < -600)) return false;
          },
          draw(c) {
            S_.glow(c, X.col, this.x, gy - 150, 280, 0.35);
            c.globalAlpha = 0.85;
            KA.beast(c, this.x, gy + 10, dir, 340, rgba(mixHex(X.deep, '#3a2a20', 0.3), 0.85), this.t, 'behemoth');
            c.globalAlpha = 1;
          },
        });
        Sfx.rumble();
      },
    },
  ],
});

/* ================================================================ FROST WOLF */
// a pair of spectral jaws snapping shut at a point
function jaws(c, x, y, ang, size, col, u) {
  const open = (1 - easeOut(u)) * 0.9 + 0.08;
  c.save(); c.translate(x, y); c.rotate(ang);
  for (const side of [-1, 1]) {
    c.save(); c.rotate(side * open);
    c.fillStyle = col;
    c.beginPath(); c.moveTo(-size * 0.6, 0); c.quadraticCurveTo(0, side * size * 0.5, size * 0.6, side * size * 0.08); c.lineTo(-size * 0.4, side * size * 0.15); c.closePath(); c.fill();
    c.fillStyle = '#ffffff';
    for (let i = 0; i < 4; i++) { const fx = -size * 0.3 + i * size * 0.22; c.beginPath(); c.moveTo(fx, side * size * 0.12); c.lineTo(fx + size * 0.07, -side * size * 0.06); c.lineTo(fx + size * 0.14, side * size * 0.12); c.fill(); }
    c.restore();
  }
  c.restore();
}
KIT('frost', {
  blurb: 'The winter pack-leader. Snaps with icy fangs, carves a slick of frozen ground and sends its spirit pack to hunt. Its curse, Frostbite, slows foes and freezes them solid. Unleash: an endless winter.',
  moves: [
    {
      id: 'rime_fangs', name: 'Rime Fangs', melee: true, pose: 'bite', poses: ['bite', 'bite', 'bite'],
      desc: 'Two fast snapping bites, then a lunging bite that inflicts Frostbite.',
      cd: 0.28, windup: 0.06, active: 0.1, recover: 0.1, reach: 64, dmg: 7, knock: 220, lift: 0.15, gain: 7,
      svg: `<path d="M3 8c4-3 14-3 18 0l-3 3H6z" ${IF}/><path d="M3 16c4 3 14 3 18 0l-3-3H6z" ${IF}/><path d="M7 11l1.5 2L10 11M14 11l1.5 2L17 11" ${IS} stroke-width="1.4"/>`,
      cast(f, mv, act, X) {
        const fin = act.comboStep === 2, k = f.facing;
        if (fin) S_.dash(f, Math.cos(f.aim) * 760, clamp(Math.sin(f.aim), -0.4, 0.4) * 760, 0.12);
        Sfx.swing('frost', fin);
        const hitSet = new Set();
        S_.vfx({ life: fin ? 0.18 : 0.12, step(e) {
            const n = f.pts[P.NECK], R = (fin ? 74 : 62) * f.s;
            e.x = n.x + Math.cos(f.aim) * R; e.y = n.y + 8 * f.s + Math.sin(f.aim) * R;
            if (e.t > e.life * 0.4) S_.hitCircle(f, e.x, e.y, 30 * f.s, X.o(fin ? { dmg: mv.dmg * 1.6, knock: 420, st: { chill: 2.2 } } : { st: { chill: 0.8 } }), hitSet);
          },
          draw(c, e, u) { if (e.x == null) return; S_.glow(c, X.col, e.x, e.y, 34, 0.4 * (1 - u)); jaws(c, e.x, e.y, f.aim, fin ? 46 : 36, rgba(mixHex(X.col, '#ffffff', 0.3), 0.85 * (1 - u * 0.6)), u); } });
      },
    },
    {
      id: 'frozen_path', name: 'Frozen Path', pose: 'dash', cost: 25, cd: 5, windup: 0.08, active: 0.32, recover: 0.12, lock: true,
      dmg: 4, knock: 120, lift: 0.2, ai: { min: 120, max: 520, dy: 60, grounded: true },
      desc: 'Sprint across the ground, freezing it behind you. The ice lasts four seconds: foes on it are Frostbitten and sting each step; you skate on it faster.',
      svg: `<path d="M2 18h20" ${IS} stroke-width="3"/><path d="M5 18l2-3M10 18l2-3M15 18l2-3" ${IS} stroke-width="1.4"/><path d="M14 4l6 5-6 5" ${IS}/><path d="M4 9h14" ${IS}/>`,
      cast(f, mv, act, X) {
        const dir = act.tx >= f.root.x ? 1 : -1;
        S_.dash(f, dir * 1150, 0, 0.32);
        f.invuln = Math.max(f.invuln, 0.2);
        const pts = [];
        Sfx.dash('frost');
        S_.add({
          layer: 'back', life: 4.4, owner: f, acc: 0,
          update(dt) {
            if (this.t < 0.34 && f.alive) {
              const isl = S_.groundBelow(f.root.x, f.root.y - 10, 60);
              if (isl) pts.push({ x: f.root.x, y: isl.top });
            }
            this.acc -= dt;
            if (this.acc <= 0) {
              this.acc = 0.3;
              for (const t of S_.foes(f)) { const c = t.root; if (pts.some(p => Math.abs(p.x - c.x) < 36 && Math.abs(p.y - c.y) < 16)) S_.hitOne(f, t, X.o({ quiet: true, dirX: 0, st: { chill: 1.2 }, brk: 1 })); }
              if (f.alive && pts.some(p => Math.abs(p.x - f.root.x) < 36 && Math.abs(p.y - f.root.y) < 16)) S_.speedBuff(f, 1.35, 0.35);
            }
            if (this.t >= this.life) return false;
          },
          draw(c) {
            const a = Math.min(1, (this.life - this.t) * 2);
            c.fillStyle = rgba('#dff6ff', 0.7 * a); c.strokeStyle = rgba(X.deep, 0.6 * a); c.lineWidth = 1.5;
            for (let i = 0; i < pts.length; i++) {
              const p = pts[i];
              c.beginPath(); c.roundRect(p.x - 22, p.y - 5, 44, 8, 3); c.fill();
              if (i % 3 === 0) KA.spike(c, p.x + 8, p.y - 2, 16, 10, rgba('#ffffff', 0.7 * a), 3);
            }
          },
        });
      },
    },
    {
      id: 'pack_howl', name: 'Pack Howl', pose: 'roar', cost: 35, cd: 7, windup: 0.22, active: 0.1, recover: 0.25,
      dmg: 14, knock: 460, lift: 0.5, ai: { min: 100, max: 760 },
      desc: 'Howl, and two spirit wolves race out to hunt the nearest foes. Their bites freeze solid.',
      svg: `<path d="M4 20c1-6 3-9 6-10l1-6 3 4h3l2 3-3 2c0 3-2 6-5 7z" ${IF}/><path d="M18 3c1 1 2 2 2 4M21 2c1 2 1 4 1 5" ${IS} stroke-width="1.6"/>`,
      cast(f, mv, act, X) {
        Sfx.thunder();
        const taken = new Set();
        for (let i = 0; i < 2; i++) {
          const t = S_.nearest(f, f.root.x, f.root.y, 1400, taken) || S_.nearest(f, f.root.x, f.root.y, 1400);
          if (t) taken.add(t);
          spiritWolf(f, X, mv, t, i);
        }
      },
    },
    {
      id: 'endless_winter', name: 'Endless Winter', pose: 'roar', windup: 0.5, active: 0.2, recover: 0.4,
      dmg: 12, knock: 300, lift: 0.6,
      desc: 'A whiteout blizzard: ice pillars erupt under every foe every half second, freezing them solid, then the storm collapses into a Shatter that blasts every foe (frozen ones twice as hard).',
      svg: `<path d="M12 2v20M3 7l18 10M21 7 3 17" ${IS}/><path d="M12 2l-2 3h4zM12 22l-2-3h4z" ${IF}/>`,
      cast(f, mv, act, X) {
        S_.K.tint('#cfe8ff', 0.26, 3);
        const snow = Array.from({ length: 130 }, () => ({ x: rand(-100, W + 100), y: rand(-200, H), s: rand(1, 3) }));
        S_.add({
          layer: 'front', life: 2.6, owner: f, acc: 0.15,
          update(dt) {
            for (const p of snow) { p.x -= 600 * dt * p.s * 0.6; p.y += 180 * dt * p.s; if (p.x < -120) p.x = W + 100; if (p.y > H + 50) p.y = -100; }
            this.acc -= dt;
            if (this.acc <= 0) {
              this.acc = 0.5;
              for (const t of S_.foes(f)) {
                const c = t.root, g = KA.ground(c.x, c.y) ?? c.y;
                const frozen = t.status.chill > 0;
                S_.hitOne(f, t, X.o({ dirX: 0, dirY: -1, st: frozen ? { freeze: 1.1 } : { chill: 2 } }));
                S_.vfx({ life: 0.6, draw(cc, e, u) { const h = 130 * (u < 0.2 ? easeOut(u / 0.2) : 1); cc.globalAlpha = 1 - Math.max(0, u - 0.6) / 0.4; KA.spike(cc, c.x - 18, g + 4, h * 0.7, 26, '#bfe9ff', -6); KA.spike(cc, c.x, g + 4, h, 34, '#e6f8ff', 0); KA.spike(cc, c.x + 20, g + 4, h * 0.6, 24, '#9fd8f5', 6); } });
              }
            }
            if (this.t >= this.life) {
              // Shatter: the storm implodes; every foe is blasted, frozen ones take the full break
              for (const t of S_.foes(f)) { const c = t.center(), fr = t.status.freeze > 0; S_.hitOne(f, t, X.o({ dmg: fr ? 22 : 11, knock: fr ? 680 : 420, lift: 0.8 })); S_.K.fx.chunks(c.x, c.y, '#d8f6ff', fr ? 18 : 8, 460, 8); S_.K.fx.ring(c.x, c.y, '#e6f8ff', fr ? 150 : 90, 0.4, 6); }
              S_.K.shake(12); Sfx.freeze(); Sfx.boom(0.8);
              return false;
            }
          },
          draw(c) {
            c.strokeStyle = 'rgba(240,250,255,0.55)'; c.lineWidth = 2;
            c.beginPath(); for (const p of snow) { c.moveTo(p.x, p.y); c.lineTo(p.x + 14 * p.s, p.y - 4 * p.s); } c.stroke();
          },
        });
      },
    },
  ],
});
function spiritWolf(f, X, mv, target, i) {
  const c0 = f.center();
  const w = { x: f.root.x, y: f.root.y, vx: 0, vy: 0, dir: f.facing };
  let bit = false;
  S_.add({
    layer: 'front', life: 2.6, owner: f,
    update(dt) {
      if (this.t < i * 0.15) return;
      const tg = target && target.alive ? target : S_.nearest(f, w.x, w.y, 1400);
      if (!tg || bit) { if (bit && this.t > this.bitT + 0.3) return false; if (!tg && this.t > 0.8) return false; return; }
      const c = tg.center();
      const dx = c.x - w.x, dy = c.y - 20 - w.y, d = Math.hypot(dx, dy) || 1;
      w.dir = Math.sign(dx) || w.dir;
      w.vx = lerp(w.vx, dx / d * 1050, 0.15); w.vy = lerp(w.vy, dy / d * 1050, 0.15);
      w.x += w.vx * dt; w.y += w.vy * dt;
      if (d < 50) {
        bit = true; this.bitT = this.t;
        S_.hitOne(f, tg, X.o({ dirX: w.dir, dirY: -0.3, st: { freeze: 1.2 } }));
        S_.K.fx.chunks(c.x, c.y, '#d8f6ff', 10, 380, 6); Sfx.freeze();
      }
      if (this.t >= this.life) return false;
    },
    draw(c) {
      if (this.t < i * 0.15) return;
      const a = bit ? clamp(1 - (this.t - this.bitT) / 0.3, 0, 1) : 1;
      c.globalAlpha = a;
      S_.glow(c, X.col, w.x, w.y - 30, 60, 0.4);
      KA.beast(c, w.x, w.y + 10, w.dir, 90, rgba(mixHex(X.col, '#ffffff', 0.3), 0.85), this.t, 'wolf');
      c.globalAlpha = 1;
    },
  });
}
