'use strict';
/* =========================================================================
   Spirit kits, part 2: Thunderbird, Stag, Mantis, Viper, Kitsune.
   ========================================================================= */

/* ---------------------------------------------------------------- more shared art */
Object.assign(KA, {
  // a spectral fox: slim body, pointed ears and a big brush tail
  fox(c, x, y, dir, size, col, t, tails = 1) {
    c.save(); c.translate(x, y); c.scale(dir, 1);
    c.fillStyle = col; c.strokeStyle = col; c.lineCap = 'round';
    for (let i = 0; i < tails; i++) {
      const sp = (i - (tails - 1) / 2) * 0.35;
      c.lineWidth = size * 0.16;
      c.beginPath(); c.moveTo(-size * 0.3, -size * 0.32);
      c.quadraticCurveTo(-size * 0.8, -size * (0.4 + sp) + Math.sin(t * 6 + i) * size * 0.1, -size * 0.75, -size * (0.9 + sp)); c.stroke();
    }
    c.beginPath(); c.ellipse(0, -size * 0.35, size * 0.36, size * 0.14, -0.1, 0, TAU); c.fill();
    c.beginPath(); c.moveTo(size * 0.25, -size * 0.45); c.lineTo(size * 0.62, -size * 0.42); c.lineTo(size * 0.3, -size * 0.32); c.fill();
    c.beginPath(); c.moveTo(size * 0.28, -size * 0.45); c.lineTo(size * 0.3, -size * 0.66); c.lineTo(size * 0.4, -size * 0.47); c.fill();
    c.lineWidth = size * 0.06;
    const run = t * 16;
    for (const [lx, ph] of [[-0.2, 0], [0.2, Math.PI]]) { c.beginPath(); c.moveTo(lx * size, -size * 0.3); c.lineTo(lx * size + Math.sin(run + ph) * size * 0.12, 0); c.stroke(); }
    c.restore();
  },
  // a serpent head with open jaws at the end of a neck
  serpentHead(c, x, y, ang, size, col, open) {
    c.save(); c.translate(x, y); c.rotate(ang);
    c.fillStyle = col;
    for (const s of [-1, 1]) {
      c.save(); c.rotate(s * open * 0.6);
      c.beginPath(); c.moveTo(-size * 0.3, 0); c.quadraticCurveTo(size * 0.1, s * size * 0.32, size * 0.62, s * size * 0.06); c.lineTo(-size * 0.2, s * size * 0.05); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.moveTo(size * 0.4, s * size * 0.08); c.lineTo(size * 0.45, -s * size * 0.08); c.lineTo(size * 0.5, s * size * 0.08); c.fill();
      c.fillStyle = col; c.restore();
    }
    c.fillStyle = '#ffe94d'; c.beginPath(); c.arc(size * 0.05, -size * 0.12, size * 0.05, 0, TAU); c.fill();
    c.restore();
  },
  // a thin crescent blade
  crescent(c, x, y, ang, r, col, w = 0.35) {
    c.save(); c.translate(x, y); c.rotate(ang);
    c.fillStyle = col;
    c.beginPath(); c.arc(0, 0, r, -1.3, 1.3); c.arc(-r * w, 0, r * (1 - w * 0.4), 1.15, -1.15, true); c.closePath(); c.fill();
    c.restore();
  },
  // a lightning strike falling from the sky
  skyBolt(c, x, y, col, a, w = 5) {
    c.globalAlpha = a;
    S_.bolt2d(c, x + rand(-30, 30), -100, x, y, '#ffffff', w, 40);
    S_.bolt2d(c, x + rand(-40, 40), -100, x, y, col, w * 2.2, 50);
    c.globalAlpha = 1;
  },
  // vines wrapping a target
  vines(c, t, col, u) {
    const r = t.root, h = 90 * t.s * Math.min(1, u * 3);
    c.strokeStyle = col; c.lineWidth = 3.5; c.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      for (let k = 0; k <= 10; k++) { const yy = r.y - h * k / 10, xx = r.x + Math.sin(k * 1.3 + i * 2.1) * 16 * t.s; k ? c.lineTo(xx, yy) : c.moveTo(xx, yy); }
      c.stroke();
    }
    c.fillStyle = '#ff8ad8';
    c.beginPath(); c.arc(r.x + 12, r.y - h * 0.7, 4, 0, TAU); c.fill();
  },
});

/* ================================================================ THUNDERBIRD */
function chainZap(f, X, from, n, range, o, seen = new Set()) {
  let cur = from;
  seen.add(from);
  for (let i = 0; i < n; i++) {
    const c = cur.center(), nx = S_.nearest(f, c.x, c.y, range, seen);
    if (!nx) break;
    seen.add(nx);
    const d = nx.center();
    S_.vfx({ life: 0.22, draw(cc, e, u) { cc.globalAlpha = 1 - u; S_.bolt2d(cc, c.x, c.y, d.x, d.y, X.col, 4, 22); S_.bolt2d(cc, c.x, c.y, d.x, d.y, '#ffffff', 1.5, 14); cc.globalAlpha = 1; } });
    S_.hitOne(f, nx, X.o(o));
    cur = nx;
  }
}
KIT('lightning', {
  blurb: 'The storm-caller. Its talons crackle with static, its wingbeat is a thunderclap and it plants rods that call lightning down. Its curse, Shock, stuns. Unleash: the sky passes judgment.',
  moves: [
    {
      id: 'static_talons', name: 'Static Talons', melee: true, pose: 'rake', poses: ['rake', 'rake', 'thrust'],
      desc: 'Two crackling talon strikes, then a thrust that forks lightning into up to three nearby foes.',
      cd: 0.3, windup: 0.06, active: 0.1, recover: 0.12, reach: 70, dmg: 7, knock: 240, lift: 0.2, gain: 7,
      svg: `<path d="M5 3l3 8-3 1 4 9M12 3l3 8-3 1 4 9" ${IS}/><path d="M18 4l-2 6h3l-3 7" ${IS} stroke-width="1.6"/>`,
      cast(f, mv, act, X) {
        const fin = act.comboStep === 2, a = f.aim, k = f.facing;
        Sfx.zap && Sfx.swing('lightning', fin);
        const zapDraw = (c, e) => {
          S_.drawClaws(c, e, X.col, 3, 8);
          if (e.pts.length > 1) { const p0 = e.pts[0], p1 = e.pts[e.pts.length - 1]; c.globalAlpha = 0.8; S_.bolt2d(c, p0.x, p0.y, p1.x, p1.y, '#ffffff', 1.5, 10); c.globalAlpha = 1; }
        };
        if (!fin) { S_.swipe(f, { a0: a - k * 0.9, a1: a + k * 0.7, reach: 70, r: 24, dur: 0.1, hit: X.o({ st: { shock: 0.08 } }), draw: zapDraw }); return; }
        S_.swipe(f, { a0: a - k * 0.2, a1: a + k * 0.15, reach: 84, r: 26, dur: 0.1, hit: X.o({ dmg: mv.dmg * 1.5, knock: 460, st: { shock: 0.35 } }), draw: zapDraw,
          onHit(t) { chainZap(f, X, t, 3, 300, { dmg: mv.dmg * 0.8, knock: 200, lift: 0.2, st: { shock: 0.25 } }); Sfx.zap(); } });
      },
    },
    {
      id: 'thunderclap', name: 'Thunderclap', pose: 'roar', cost: 30, cd: 6, windup: 0.16, active: 0.1, recover: 0.22,
      dmg: 12, knock: 620, lift: 0.6, ai: { min: 0, max: 200, hurt: 0.95 },
      desc: 'A wingbeat of pure thunder. Blasts nearby foes away, Shocks them and destroys enemy projectiles around you.',
      svg: `<path d="M12 12m-9 0a9 9 0 1 0 18 0" ${IS}/><path d="M13 4l-4 8h4l-3 8" ${IS} stroke-width="2.6"/>`,
      cast(f, mv, act, X) {
        const c = f.center();
        S_.eraseBolts(f.team, c.x, c.y, 220);
        S_.hitCircle(f, c.x, c.y, 165, X.o({ away: true, st: { shock: 0.6 } }), new Set());
        S_.K.shake(10); Sfx.boom(0.7); Sfx.zap();
        S_.vfx({ life: 0.45, draw(cc, e, u) {
          const r = 60 + 170 * easeOut(u), a = 1 - u;
          S_.glow(cc, X.col, c.x, c.y, r * 1.2, 0.5 * a);
          S_.ring(cc, c.x, c.y, r, '#ffffff', 5 * a + 1, a);
          cc.globalAlpha = a;
          for (let i = 0; i < 7; i++) { const q = i / 7 * TAU + u * 2; S_.bolt2d(cc, c.x + Math.cos(q) * r * 0.3, c.y + Math.sin(q) * r * 0.3, c.x + Math.cos(q) * r, c.y + Math.sin(q) * r, X.col, 2.5, 16); }
          cc.globalAlpha = 1;
        } });
      },
    },
    {
      id: 'storm_rod', name: 'Storm Rod', pose: 'lob', cost: 30, cd: 7, windup: 0.12, active: 0.06, recover: 0.2,
      dmg: 5, knock: 160, lift: 0.3, ai: { min: 140, max: 620 },
      desc: 'Hurl a copper rod that sticks where it lands. For five seconds it calls lightning onto the nearest foe every half second.',
      svg: `<path d="M12 21V7" ${IS} stroke-width="2.6"/><path d="M9 21h6M12 7l-2-4h4z" ${IS}/><path d="M6 6l-3 3 3 1-2 3M18 6l3 3-3 1 2 3" ${IS} stroke-width="1.5"/>`,
      cast(f, mv, act, X) {
        const h = f.hand(), dx = act.tx - h.x;
        Sfx.cast('lightning');
        S_.bolt(f, {
          x: h.x, y: h.y, vx: clamp(dx * 1.6, -1000, 1000), vy: -480 + (act.ty - h.y) * 0.7, grav: 1600, r: 10, life: 2, hit: X.o({ st: { shock: 0.2 } }),
          draw(c, p) { c.save(); c.translate(p.x, p.y); c.rotate(Math.atan2(p.vy, p.vx) + Math.PI / 2); c.fillStyle = '#d98a4a'; c.fillRect(-2.5, -22, 5, 44); c.fillStyle = X.col; c.fillRect(-4, -26, 8, 6); c.restore(); S_.glow(c, X.col, p.x, p.y, 22, 0.5); },
          onEnd(p, x, y) {
            const gy = (KA.ground(x, y) ?? y);
            Sfx.zap();
            S_.zone(f, { x, y: gy, r: 280, life: 5, period: 0.5, layer: 'front',
              onTick() {},
              step(z, dt) {
                z.zt = (z.zt || 0) - dt;
                if (z.zt > 0) return;
                const t = S_.nearest(f, z.x, z.y - 44, 290);
                if (!t) return;
                z.zt = 0.5;
                const tc = t.center();
                S_.hitOne(f, t, X.o({ quiet: true, st: { shock: 0.18 }, brk: 1.4 }));
                Sfx.zap();
                S_.vfx({ life: 0.18, draw(cc, e, u) { cc.globalAlpha = 1 - u; S_.bolt2d(cc, z.x, z.y - 44, tc.x, tc.y, X.col, 3.5, 20); S_.bolt2d(cc, z.x, z.y - 44, tc.x, tc.y, '#fff', 1.2, 12); cc.globalAlpha = 1; } });
              },
              draw(c, z) {
                const a = Math.min(1, (z.life - z.t) * 3);
                c.globalAlpha = a;
                c.fillStyle = '#d98a4a'; c.fillRect(z.x - 3, z.y - 48, 6, 48);
                c.fillStyle = X.col; c.fillRect(z.x - 6, z.y - 54, 12, 7);
                S_.glow(c, X.col, z.x, z.y - 50, 40 + Math.sin(z.t * 30) * 6, 0.6);
                S_.ring(c, z.x, z.y - 20, 280, rgba(X.col, 0.25), 1.5, a * 0.6);
                if (Math.random() < 0.5) S_.bolt2d(c, z.x, z.y - 50, z.x + rand(-30, 30), z.y - rand(70, 100), '#fff', 1, 8);
                c.globalAlpha = 1;
              } });
          },
        });
      },
    },
    {
      id: 'sky_judgment', name: 'Sky Judgment', pose: 'summon', windup: 0.5, active: 0.2, recover: 0.4,
      dmg: 20, knock: 560, lift: 0.9,
      desc: 'Eight lightning strikes hunt foes in a rapid barrage, every one Shocking, then the Judgment: one bolt chains from you through every foe on the field.',
      svg: `<path d="M3 6a5 3 0 0 1 9-1 4 3 0 0 1 8 2c0 2-2 3-4 3H6C4 10 3 8 3 6z" ${IF}/><path d="M8 12l-2 5h3l-2 5M15 12l-2 5h3l-2 5" ${IS} stroke-width="1.8"/>`,
      cast(f, mv, act, X) {
        S_.K.tint('#2a2448', 0.35, 2.8);
        S_.after(0.12 + 8 * 0.17 + 0.35, () => {
          // the Judgment: a chain from the tamer through every foe, nearest first
          let from = f.center(); const left = S_.foes(f).slice(); const chain = [];
          while (left.length && chain.length < 8) { left.sort((a, b) => dist(a.center().x, a.center().y, from.x, from.y) - dist(b.center().x, b.center().y, from.x, from.y)); const t = left.shift(); chain.push([from, t.center()]); S_.hitOne(f, t, X.o({ dmg: 14, knock: 520, lift: 0.7, st: { shock: 1 } })); from = t.center(); }
          for (const [p, q] of chain) { S_.K.fx.arc(p.x, p.y, q.x, q.y, '#ffffff', 0.3); S_.K.fx.arc(p.x, p.y, q.x, q.y, X.col, 0.45); }
          if (chain.length) { S_.K.shake(14); Sfx.zap(); Sfx.boom(0.9); }
        });
        for (let i = 0; i < 8; i++) S_.after(0.12 + i * 0.17, () => {
          const fs = S_.foes(f);
          const t = fs.length ? fs[i % fs.length] : null;
          const x = t ? t.center().x + rand(-20, 20) : act.tx + rand(-200, 200);
          const g = KA.ground(x, t ? t.root.y : act.ty) ?? (t ? t.root.y : act.ty);
          Sfx.telegraph();
          S_.vfx({ life: 0.3, draw(c, e, u) { S_.ring(c, x, g, 70 * (1 - u * 0.5), X.col, 3, 0.4 + u * 0.6); c.fillStyle = rgba(X.col, 0.15 + u * 0.2); c.fillRect(x - 6, -100, 12, g + 100); } });
          S_.after(0.3, () => {
            S_.hitCircle(f, x, g - 50, 80, X.o({ away: true, st: { shock: 0.6 } }), new Set());
            S_.K.shake(9); Sfx.zap(); Sfx.boom(0.5);
            S_.K.fx.burst(x, g, '#ffffff', 14, 380, { kind: 'spark' });
            S_.vfx({ life: 0.28, draw(c, e, u) { KA.skyBolt(c, x, g, X.col, 1 - u, 6); S_.glow(c, X.col, x, g - 30, 120, 0.7 * (1 - u)); } });
          });
        });
      },
    },
  ],
});

/* ================================================================ STAG */
KIT('nature', {
  blurb: 'The forest\'s antlered guardian. Sweeps with branching antlers, grows a healing glade and binds foes with briar. Its curse, Root, pins foes in place. Unleash: the Forest Heart awakens.',
  moves: [
    {
      id: 'antler_sweep', name: 'Antler Sweep', melee: true, pose: 'rake', poses: ['rake', 'whip', 'bite'],
      desc: 'Two wide antler sweeps, then a goring charge that Roots the foe in a burst of vines.',
      cd: 0.38, windup: 0.08, active: 0.14, recover: 0.14, reach: 80, dmg: 8, knock: 300, lift: 0.25, gain: 7,
      svg: `<path d="M12 21v-7M12 14c-4 0-6-3-6-7M12 14c4 0 6-3 6-7M6 7 3 4M6 7l1-4M18 7l3-3M18 7l-1-4M9 11 6 11M15 11l3 0" ${IS}/>`,
      cast(f, mv, act, X) {
        const fin = act.comboStep === 2, a = f.aim, k = f.facing;
        Sfx.swing('nature', fin);
        const antler = (c, e) => {
          S_.drawSlash(c, e, X.col, fin ? 26 : 18);
          if (!e.pts.length) return;
          const p = e.pts[e.pts.length - 1];
          c.strokeStyle = mixHex(X.deep, '#c8a27a', 0.5); c.lineWidth = 3; c.lineCap = 'round';
          for (const s of [-1, 1]) { c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x + Math.cos(e.ang + s * 0.7) * 14, p.y + Math.sin(e.ang + s * 0.7) * 14); c.stroke(); }
        };
        if (!fin) { S_.swipe(f, { a0: a - k * 1.1, a1: a + k * 0.8, reach: 80, r: 26, dur: 0.14, hit: X.o({}), draw: antler }); return; }
        S_.dash(f, k * 700, 0, 0.12);
        S_.swipe(f, { a0: a - k * 0.15, a1: a + k * 0.1, reach: 78, r: 30, dur: 0.14, hit: X.o({ dmg: mv.dmg * 1.6, knock: 340, lift: 0.1, st: { root: 1.1 } }), draw: antler,
          onHit(t) { S_.vfx({ life: 1.1, draw(c, e, u) { if (t.alive) { c.globalAlpha = 1 - Math.max(0, u - 0.7) / 0.3; KA.vines(c, t, X.deep, u); c.globalAlpha = 1; } } }); KA.scatter(t.center().x, t.center().y, X.col, 6, 220); } });
      },
    },
    {
      id: 'wild_growth', name: 'Wild Growth', pose: 'pray', cost: 30, cd: 9, windup: 0.16, active: 0.1, recover: 0.2,
      dmg: 3, knock: 0, lift: 0, ai: { hurt: 0.7, max: 900 },
      desc: 'A glade blooms around your feet for six seconds. Standing in it heals you steadily; foes in it are tangled and slowed.',
      svg: `<path d="M3 21h18" ${IS}/><path d="M12 20c0-5-4-6-6-6 0 3 2 6 6 6zM12 20c0-6 3-8 6-8 0 4-2 8-6 8zM12 20V9" ${IF}/><circle cx="12" cy="6" r="3" ${IF}/>`,
      cast(f, mv, act, X) {
        const g = KA.ground(f.root.x, f.root.y) ?? f.root.y;
        Sfx.heal();
        const blooms = Array.from({ length: 14 }, (_, i) => ({ x: (i / 13 - 0.5) * 230 + rand(-8, 8), h: rand(14, 34), d: rand(0, 0.5), col: pick(['#ff8ad8', '#fff3b0', '#ffffff', X.col]) }));
        S_.zone(f, { x: f.root.x, y: g, r: 125, life: 6, period: 0.5, layer: 'back',
          onTick(z, t) { S_.hitOne(f, t, X.o({ quiet: true, dmg: 2, knock: 0, lift: 0, st: { root: 0.3 }, noGain: true })); t.slowT = Math.max(t.slowT || 0, 0.6); t.slowMul = 0.55; },
          step(z, dt) { z.ht = (z.ht || 0) - dt; if (z.ht <= 0 && f.alive) { z.ht = 0.5; if (Math.abs(f.root.x - z.x) < 125 && Math.abs(f.root.y - z.y) < 60) { S_.K.heal(f, f.maxHp * 0.025); S_.K.fx.add({ kind: 'leaf', x: f.center().x + rand(-20, 20), y: f.root.y, vx: 0, vy: -90, color: '#9ae66e', size: 7, life: 0.8, add: false }); } } },
          draw(c, z) {
            const a = Math.min(1, z.t * 3, (z.life - z.t) * 2);
            c.fillStyle = rgba(X.deep, 0.35 * a); c.beginPath(); c.ellipse(z.x, z.y, 125, 14, 0, 0, TAU); c.fill();
            for (const b of blooms) {
              const u = clamp((z.t - b.d) * 3, 0, 1) * a, x = z.x + b.x, h = b.h * u;
              c.strokeStyle = X.deep; c.lineWidth = 2; c.beginPath(); c.moveTo(x, z.y); c.quadraticCurveTo(x + 4, z.y - h * 0.5, x + Math.sin(z.t * 2 + b.x) * 3, z.y - h); c.stroke();
              c.fillStyle = b.col; c.beginPath(); c.arc(x + Math.sin(z.t * 2 + b.x) * 3, z.y - h, 4 * u, 0, TAU); c.fill();
            }
          } });
      },
    },
    {
      id: 'briar_lance', name: 'Briar Lance', pose: 'thrust', cost: 30, cd: 5.5, windup: 0.14, active: 0.06, recover: 0.2,
      dmg: 11, knock: 120, lift: 0.1, ai: { min: 140, max: 700 },
      desc: 'Throw a thorned lance that pierces every foe in its path and drags them along on briar, then Roots them where it lands.',
      svg: `<path d="M3 21 20 4" ${IS} stroke-width="2.6"/><path d="M20 4l-6 1 5 5z" ${IF}/><path d="M8 13l-2-1M11 10l-2-1M7 17l-1-2M10 14l-1-2" ${IS} stroke-width="1.6"/>`,
      cast(f, mv, act, X) {
        const h = f.hand(), caught = [];
        Sfx.whoosh();
        S_.bolt(f, {
          x: h.x, y: h.y, vx: Math.cos(f.aim) * 1250, vy: Math.sin(f.aim) * 1250, r: 12, life: 0.5, pierce: true, hit: X.o({}),
          onHit(p, t) { caught.push(t); },
          tick(p) { for (const t of caught) if (t.alive) S_.pull(t, p.x, p.y, 1100); },
          draw(c, p) {
            for (const t of caught) if (t.alive) { const tc = t.center(); c.strokeStyle = X.deep; c.lineWidth = 3; c.setLineDash([6, 4]); c.beginPath(); c.moveTo(tc.x, tc.y); c.lineTo(p.x, p.y); c.stroke(); c.setLineDash([]); }
            c.save(); c.translate(p.x, p.y); c.rotate(Math.atan2(p.vy, p.vx));
            c.strokeStyle = mixHex(X.deep, '#6b4a2a', 0.4); c.lineWidth = 5; c.beginPath(); c.moveTo(-50, 0); c.lineTo(10, 0); c.stroke();
            c.fillStyle = X.col; c.beginPath(); c.moveTo(22, 0); c.lineTo(6, -7); c.lineTo(6, 7); c.fill();
            c.strokeStyle = X.deep; c.lineWidth = 2; for (let i = -40; i < 0; i += 10) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i - 5, -7); c.moveTo(i + 4, 0); c.lineTo(i - 1, 7); c.stroke(); }
            c.restore();
          },
          onEnd(p, x, y) {
            for (const t of caught) if (t.alive) { S_.hitOne(f, t, X.o({ dmg: mv.dmg * 0.6, knock: 80, st: { root: 1.4 } })); S_.vfx({ life: 1.4, draw(c, e, u) { if (t.alive) { c.globalAlpha = 1 - Math.max(0, u - 0.75) / 0.25; KA.vines(c, t, X.deep, u); c.globalAlpha = 1; } } }); }
            KA.scatter(x, y, X.col, 8, 200);
          },
        });
      },
    },
    {
      id: 'forest_heart', name: 'Forest Heart', pose: 'pray', windup: 0.55, active: 0.2, recover: 0.4,
      dmg: 18, knock: 420, lift: 1.1,
      desc: 'An ancient tree rises behind you and its sap heals you for a quarter of your health. Its roots burst under every foe, Rooting them, then Uproot: the roots heave and hurl every caught foe into the air.',
      svg: `<path d="M12 22v-8M12 14 8 18M12 15l4 3" ${IS}/><circle cx="12" cy="8" r="6" ${IF}/><circle cx="7" cy="11" r="3" ${IF}/><circle cx="17" cy="11" r="3" ${IF}/>`,
      cast(f, mv, act, X) {
        S_.K.heal(f, f.maxHp * 0.25); Sfx.heal(); Sfx.rumble();
        const bx = f.root.x - f.facing * 60, by = f.root.y;
        S_.add({ layer: 'back', life: 2.6, owner: f, update() { if (this.t >= this.life) return false; },
          draw(c) {
            const u = clamp(this.t / 0.5, 0, 1), a = Math.min(1, (this.life - this.t) * 2), H = 420 * easeOut(u);
            c.globalAlpha = 0.8 * a;
            c.fillStyle = mixHex(X.deep, '#3a2a1a', 0.5);
            c.beginPath(); c.moveTo(bx - 40, by); c.quadraticCurveTo(bx - 20, by - H * 0.5, bx - 14, by - H * 0.75); c.lineTo(bx + 14, by - H * 0.75); c.quadraticCurveTo(bx + 20, by - H * 0.5, bx + 40, by); c.fill();
            S_.glow(c, X.col, bx, by - H * 0.85, 260 * u, 0.5 * a);
            for (let i = 0; i < 9; i++) { c.fillStyle = rgba(i % 2 ? X.col : X.deep, 0.7); c.beginPath(); c.arc(bx + Math.cos(i * 0.7) * 120 * u, by - H * 0.85 + Math.sin(i * 1.3) * 70 * u, 70 * u, 0, TAU); c.fill(); }
            c.globalAlpha = 1;
          } });
        S_.after(0.45, () => {
          for (const t of S_.foes(f)) {
            const tc = t.root, g = KA.ground(tc.x, tc.y) ?? tc.y;
            S_.hitOne(f, t, X.o({ dirX: 0, dirY: -1, st: { root: 1.3 } }));
            // Uproot: the roots heave the caught foe skyward
            S_.after(1.25, () => { if (!t.alive || t.gone) return; const q = t.center(); S_.hitOne(f, t, X.o({ dmg: 14, knock: 640, lift: 1.3, dirX: Math.sign(q.x - f.center().x) || 1, dirY: -1 })); S_.K.fx.chunks(tc.x, g, '#6a4a2a', 12, 420, 7); S_.K.fx.ring(tc.x, g - 20, X.col, 100, 0.35, 6); S_.K.shake(8); Sfx.thud && Sfx.thud(); });
            S_.vfx({ life: 1.4, draw(c, e, u) { if (!t.alive) return; c.globalAlpha = 1 - Math.max(0, u - 0.8) / 0.2; KA.vines(c, t, X.deep, u); KA.spike(c, tc.x - 16, g + 3, 50 * Math.min(1, u * 8), 14, mixHex(X.deep, '#5a3a1a', 0.5), -8); KA.spike(c, tc.x + 14, g + 3, 40 * Math.min(1, u * 8), 12, mixHex(X.deep, '#5a3a1a', 0.5), 8); c.globalAlpha = 1; } });
          }
          S_.K.shake(10);
        });
      },
    },
  ],
});

/* ================================================================ MANTIS */
KIT('steel', {
  blurb: 'The patient blade. Its scythes strike faster than the eye, it waits in a stance that punishes any attacker and throws a whirling razor that returns. Unleash: a thousand cuts in a heartbeat.',
  moves: [
    {
      id: 'scythe_flurry', name: 'Scythe Flurry', melee: true, pose: 'rake', poses: ['rake', 'rake', 'spin'],
      desc: 'Paired scythe cuts that each strike twice, then a spinning reap that cuts on both sides.',
      cd: 0.26, windup: 0.05, active: 0.1, recover: 0.1, reach: 82, dmg: 4.5, knock: 160, lift: 0.12, gain: 6,
      svg: `<path d="M4 20 10 9c1-2 4-4 8-5-2 3-4 5-7 6" ${IS}/><path d="M20 20 14 9" ${IS} stroke-width="1.6" opacity=".6"/>`,
      cast(f, mv, act, X) {
        const fin = act.comboStep === 2, a = f.aim, k = f.facing;
        Sfx.swing('steel', fin);
        const thin = (c, e) => { S_.drawSlash(c, e, '#ffffff', 6); S_.drawSlash(c, e, X.col, 3); };
        if (fin) {
          for (const s of [1, -1]) S_.swipe(f, { a0: (s > 0 ? a : a + Math.PI) - 1.5, a1: (s > 0 ? a : a + Math.PI) + 1.5, reach: 90, r: 22, dur: 0.16, ease: 'lin', hit: X.o({ dmg: mv.dmg * 2, knock: 420, lift: 0.5, dirX: s * k }), draw: thin });
          return;
        }
        S_.swipe(f, { a0: a - k * 0.95, a1: a + k * 0.6, reach: 82, r: 20, dur: 0.08, hit: X.o({}), draw: thin });
        S_.after(0.06, () => { if (f.alive) S_.swipe(f, { a0: a + k * 0.7, a1: a - k * 0.75, reach: 78, r: 20, dur: 0.08, hit: X.o({ dmg: mv.dmg * 0.8 }), draw: thin }); });
      },
    },
    {
      id: 'mantis_stance', name: 'Mantis Stance', pose: 'pray', cost: 25, cd: 5, windup: 0.04, active: 1.1, recover: 0.12, lock: true,
      dmg: 26, knock: 720, lift: 0.7, ai: { min: 0, max: 220, hurt: 0.9 },
      desc: 'Freeze into a guarded stance for a second. If anything strikes you, you take no damage and instantly cut back from behind it.',
      svg: `<path d="M6 21 9 10M18 21l-3-11" ${IS}/><path d="M9 10C7 7 6 4 7 2c3 2 4 5 3 8M15 10c2-3 3-6 2-8-3 2-4 5-3 8" ${IF}/><circle cx="12" cy="13" r="2" ${IF}/>`,
      cast(f, mv, act, X) {
        let used = false;
        f.counter = (att, o) => {
          if (used || !att || !att.alive || f.action !== act) return false;
          used = true; f.counter = null;
          const ac = att.center(), side = att.facing || 1;
          S_.K.teleport(f, ac.x - side * 70, att.root.y - 2);
          f.facing = side; f.invuln = Math.max(f.invuln, 0.4);
          S_.K.slowmo(0.35); S_.K.hitstop(0.08); Sfx.blink();
          S_.hitOne(f, att, X.o({ dirX: side, dirY: -0.4 }));
          S_.vfx({ life: 0.35, draw(c, e, u) { c.globalAlpha = 1 - u; for (const s of [-1, 1]) { c.strokeStyle = '#ffffff'; c.lineWidth = 4 * (1 - u) + 1; c.beginPath(); c.moveTo(ac.x - 90, ac.y + s * 40); c.lineTo(ac.x + 90, ac.y - s * 40); c.stroke(); } c.globalAlpha = 1; } });
          f.action = null;
          return true;
        };
        S_.after(1.2, () => { if (!used) f.counter = null; });
        Sfx.shield();
        S_.vfx({ life: 1.1, step(e) { if (used || f.action !== act) e.dead = true; }, draw(c, e) { const n = f.pts[P.NECK]; S_.glow(c, X.col, n.x, n.y, 50, 0.4 + Math.sin(e.t * 20) * 0.15); for (const s of [-1, 1]) KA.crescent(c, n.x + s * 16, n.y - 24, -Math.PI / 2 + s * 0.5, 22, rgba('#ffffff', 0.7)); } });
      },
    },
    {
      id: 'razor_arc', name: 'Razor Arc', pose: 'whip', cost: 30, cd: 4.5, windup: 0.1, active: 0.06, recover: 0.18,
      dmg: 7, knock: 220, lift: 0.2, ai: { min: 120, max: 640 },
      desc: 'Throw a whirling crescent blade. It cuts on the way out, hangs for a moment and cuts again as it flies back to you.',
      svg: `<path d="M5 15a8 8 0 0 1 14-8" ${IS} stroke-width="2.8"/><path d="M19 7l-4 0 2-3z" ${IF}/><path d="M7 19a8 8 0 0 0 10-2" ${IS} stroke-dasharray="2 3"/>`,
      cast(f, mv, act, X) {
        const h = f.hand(), a = f.aim;
        Sfx.whoosh();
        S_.bolt(f, {
          x: h.x, y: h.y, vx: Math.cos(a) * 1150, vy: Math.sin(a) * 1150, r: 20, life: 2.2, pierce: true, hitTick: 0.35, ghost: true, spin: 22, reflectable: false, hit: X.o({}),
          tick(p, dt) {
            if (p.age < 0.42) { p.vx *= 0.97; p.vy *= 0.97; return; }
            if (!f.alive) { p.dead = true; return; }
            const c = f.chest(), d = dist(c.x, c.y, p.x, p.y) || 1, sp = Math.min(1300, 200 + (p.age - 0.42) * 2600);
            p.vx = (c.x - p.x) / d * sp; p.vy = (c.y - p.y) / d * sp;
            if (d < 36 && p.age > 0.55) p.dead = true;
          },
          draw(c, p) { S_.trail(c, p, X.col, 8, 0.35); KA.crescent(c, p.x, p.y, p.rot, 24, '#ffffff'); KA.crescent(c, p.x, p.y, p.rot + Math.PI, 24, rgba(X.col, 0.9)); },
        });
      },
    },
    {
      id: 'thousand_cuts', name: 'Thousand Cuts', pose: 'spin', windup: 0.4, active: 0.2, recover: 0.3, lock: true,
      dmg: 9, knock: 300, lift: 0.4,
      desc: 'Vanish and blink between foes, cutting eight times. A heartbeat later every cut opens at once.',
      svg: `<path d="M3 5 21 19M3 19 21 5M12 2v20M2 12h20" ${IS} stroke-width="1.6"/>`,
      cast(f, mv, act, X) {
        S_.K.tint('#0b0d14', 0.5, 1.8);
        f.invuln = Math.max(f.invuln, 1.8);
        const cuts = [], home = { x: f.root.x, y: f.root.y };
        for (let i = 0; i < 8; i++) S_.after(i * 0.11, () => {
          if (!f.alive) return;
          const fs = S_.foes(f), t = fs.length ? fs[i % fs.length] : null;
          if (!t) return;
          const c = t.center(), s = i % 2 ? 1 : -1, ang = rand(-0.6, 0.6);
          S_.K.teleport(f, c.x + s * 60, t.root.y - 2); f.facing = -s;
          cuts.push({ t, x: c.x, y: c.y, ang, s });
          S_.hitOne(f, t, X.o({ dmg: mv.dmg * 0.4, knock: 40, lift: 0.05, quiet: true, brk: 1.5 }));
          Sfx.swing('steel', false);
        });
        S_.after(0.95, () => {
          for (const k of cuts) if (k.t.alive) S_.hitOne(f, k.t, X.o({ dirX: k.s * -1, dirY: -0.5 }));
          S_.K.shake(14); Sfx.boom(0.8); S_.K.slowmo(0.3);
          if (f.alive && !cuts.length) S_.K.teleport(f, home.x, home.y);
        });
        S_.vfx({ life: 1.3, draw(c, e) {
          for (const k of cuts) {
            const open = e.t > 0.95 ? 1 - (e.t - 0.95) / 0.35 : 0.6;
            c.save(); c.translate(k.x, k.y); c.rotate(k.ang);
            c.strokeStyle = e.t > 0.95 ? X.col : '#ffffff'; c.globalAlpha = Math.max(0, open); c.lineWidth = e.t > 0.95 ? 8 : 2;
            c.beginPath(); c.moveTo(-110, 0); c.lineTo(110, 0); c.stroke();
            c.restore(); c.globalAlpha = 1;
          }
        } });
      },
    },
  ],
});

/* ================================================================ VIPER */
const VENOM = { poison: { dps: 4, dur: 3 } };
KIT('venom', {
  blurb: 'The coiled hunter. Spits venom from range, lunges to wrap and drain its prey and sheds its skin to slip away. Its curse, Poison, eats away health. Unleash: a three-headed hydra rises.',
  moves: [
    {
      id: 'fang_spit', name: 'Fang Spit', pose: 'whip', poses: ['whip', 'whip', 'thrust'],
      desc: 'Two arcing globs of venom, then a three-way spray that Poisons everything it touches.',
      cd: 0.34, windup: 0.06, active: 0.06, recover: 0.12, speed: 980, grav: 900, dmg: 6, knock: 180, lift: 0.15, gain: 7,
      svg: `<path d="M3 12c3-6 9-7 13-5" ${IS}/><circle cx="18" cy="8" r="2.4" ${IF}/><circle cx="21" cy="12" r="1.6" ${IF}/><circle cx="17" cy="14" r="1.8" ${IF}/>`,
      cast(f, mv, act, X) {
        const h = f.hand(), fin = act.comboStep === 2;
        Sfx.cast('venom');
        const spread = fin ? [-0.18, 0, 0.18] : [0];
        for (const s of spread) {
          const a = f.aim + s - 0.06 * f.facing * 0;
          S_.bolt(f, {
            x: h.x, y: h.y, vx: Math.cos(a) * 980, vy: Math.sin(a) * 980 - 120, grav: 900, r: fin ? 9 : 8, life: 1.2,
            hit: X.o(fin ? { dmg: mv.dmg * 0.9, st: VENOM } : { st: { poison: { dps: 2, dur: 1.5 } } }),
            draw(c, p) {
              // a venom glob: stretched along its flight, a dark toxic heart, a wet highlight,
              // a translucent slick behind and drips falling off it
              const ang = Math.atan2(p.vy, p.vx), sp = Math.hypot(p.vx, p.vy), st = Math.min(0.45, sp / 2600);
              S_.ribbon(c, p, X.deep, p.r * 1.6, 0.3);
              S_.glow(c, X.col, p.x, p.y, p.r * 2.6, 0.45);
              c.save(); c.translate(p.x, p.y); c.rotate(ang);
              c.fillStyle = X.deep; c.beginPath(); c.ellipse(-1, 0, p.r * (1.25 + st), p.r * (0.95 - st * 0.5), 0, 0, TAU); c.fill();
              c.fillStyle = X.col; c.beginPath(); c.ellipse(0, -0.5, p.r * (1.05 + st), p.r * (0.78 - st * 0.45), 0, 0, TAU); c.fill();
              c.fillStyle = mixHex(X.deep, '#14240a', 0.4); c.beginPath(); c.arc(-p.r * 0.2, p.r * 0.12, p.r * 0.38, 0, TAU); c.fill();
              c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.ellipse(p.r * 0.35, -p.r * 0.35, p.r * 0.3, p.r * 0.16, 0, 0, TAU); c.fill();
              c.restore();
              S_.shed(p, 0.05, () => S_.K.fx.add({ kind: 'drop', x: p.x, y: p.y + p.r * 0.6, vx: p.vx * 0.05, vy: 60, g: 900, color: X.col, size: rand(2.5, 4), life: 0.45, add: false }));
            },
            onEnd(p, x, y) { S_.impact(x, y, X.col, fin, p); S_.K.fx.burst(x, y, X.col, 8, 180, { kind: 'drop', add: false, g: 900 }); },
          });
        }
      },
    },
    {
      id: 'coil_strike', name: 'Coil Strike', pose: 'dash', cost: 30, cd: 5, windup: 0.08, active: 0.28, recover: 0.2, lock: true,
      dmg: 6, knock: 640, lift: 1.0, ai: { min: 60, max: 420, dy: 120 },
      desc: 'Lunge and coil around the first foe you reach. Squeeze three times, draining their life into yours, then fling them skyward.',
      svg: `<path d="M12 4c5 0 7 3 7 5s-3 4-7 4-7 2-7 4 2 4 7 4" ${IS} stroke-width="2.8"/><path d="M12 4l3-2M12 4l3 2" ${IS} stroke-width="1.4"/>`,
      cast(f, mv, act, X) {
        const a = Math.atan2(act.ty - f.center().y, act.tx - f.center().x);
        S_.dash(f, Math.cos(a) * 1150, Math.sin(a) * 900, 0.28);
        Sfx.dash('venom');
        let got = null;
        S_.vfx({ life: 0.3, step(e) {
          if (got || !f.alive) return;
          const c = f.center(), t = S_.nearest(f, c.x + f.facing * 20, c.y, 70);
          if (!t) return;
          got = t; f.dash = null; e.dead = true;
          f.invuln = Math.max(f.invuln, 1.1);
          t.status.root = Math.max(t.status.root, 1.0);
          for (let i = 0; i < 3; i++) S_.after(0.2 + i * 0.25, () => { if (t.alive) S_.hitOne(f, t, X.o({ knock: 0, lift: 0, quiet: true, st: { poison: { dps: 3, dur: 3 }, leech: 0.6 } })); });
          S_.after(0.95, () => { if (t.alive) S_.hitOne(f, t, X.o({ dmg: mv.dmg * 1.6, dirX: f.facing, dirY: -1 })); S_.K.shake(8); Sfx.impact('venom', true); });
          S_.vfx({ life: 0.95, draw(cc, e2) {
            if (!t.alive) return;
            const tc = t.center();
            cc.strokeStyle = X.deep; cc.lineWidth = 9; cc.lineCap = 'round';
            cc.beginPath();
            for (let k = 0; k <= 40; k++) { const q = k / 40, ang = q * TAU * 2.5 + e2.t * 6, y = tc.y + 40 - q * 90, r = 26 - Math.sin(e2.t * 20) * 3; const x = tc.x + Math.cos(ang) * r; k ? cc.lineTo(x, y + Math.sin(ang) * 6) : cc.moveTo(x, y); }
            cc.stroke();
            cc.strokeStyle = X.col; cc.lineWidth = 3; cc.stroke();
            KA.serpentHead(cc, tc.x + 18, tc.y - 54, -0.6, 34, X.deep, 0.3 + Math.sin(e2.t * 10) * 0.2);
          } });
        } });
      },
    },
    {
      id: 'toxic_shed', name: 'Toxic Shed', pose: 'dash', cost: 25, cd: 6, windup: 0.06, active: 0.22, recover: 0.12, lock: true,
      dmg: 10, knock: 380, lift: 0.5, ai: { hurt: 0.8, max: 260 },
      desc: 'Shed your skin and slither backward, unseen for a moment. The empty skin bursts into a cloud of poison when a foe comes near.',
      svg: `<path d="M6 20c-2-4 0-7 3-8s5-3 4-6c-1-2-3-2-4-1" ${IS} stroke-dasharray="3 2"/><path d="M15 20c3-1 5-4 4-8" ${IS}/><circle cx="17" cy="6" r="3" ${ID}/>`,
      cast(f, mv, act, X) {
        const sx = f.root.x, sy = f.root.y, fc = f.facing;
        S_.dash(f, -fc * 980, -200, 0.22);
        f.vanish = Math.max(f.vanish || 0, 1.2); f.invuln = Math.max(f.invuln, 0.25);
        Sfx.dash('venom');
        let popped = false;
        const pop = (z) => {
          if (popped) return; popped = true;
          Sfx.splash();
          S_.hitCircle(f, sx, sy - 50, 90, X.o({ away: true, st: VENOM }), new Set());
          S_.zone(f, { x: sx, y: sy - 40, r: 120, life: 3, period: 0.5, hit: X.o({ dmg: 2, knock: 0, lift: 0, st: VENOM, quiet: true }),
            draw(c, zz) { const a = Math.min(1, (zz.life - zz.t) * 1.5); for (let i = 0; i < 8; i++) { c.fillStyle = rgba(i % 2 ? X.col : X.deep, 0.25 * a); c.beginPath(); c.arc(zz.x + Math.cos(i * 1.7 + zz.t) * 60, zz.y + Math.sin(i * 2.3 + zz.t * 0.7) * 30, 50, 0, TAU); c.fill(); } } });
          z.dead = true;
        };
        S_.zone(f, { x: sx, y: sy - 50, r: 70, life: 3.5, period: 0.1, layer: 'front',
          onTick(z) { if (z.t > 0.3) pop(z); },
          onEnd(z) { pop(z); },
          draw(c, z) {
            if (popped) return;
            c.save(); c.translate(sx, sy); c.scale(fc, 1);
            c.strokeStyle = rgba(X.col, 0.8); c.lineWidth = 2; c.setLineDash([4, 3]);
            c.beginPath(); c.arc(0, -98, 11, 0, TAU); c.moveTo(0, -86); c.lineTo(0, -40); c.lineTo(-10, 0); c.moveTo(0, -40); c.lineTo(10, 0); c.moveTo(0, -76); c.lineTo(16, -56); c.moveTo(0, -76); c.lineTo(-14, -58); c.stroke();
            c.setLineDash([]); c.restore();
          } });
      },
    },
    {
      id: 'hydra', name: 'Hydra', pose: 'summon', windup: 0.5, active: 0.2, recover: 0.4,
      dmg: 22, knock: 640, lift: 0.8,
      desc: 'Three great serpent heads burst from the ground behind you and strike at foes one after another, drenching them in venom.',
      svg: `<path d="M12 22v-8c0-3-2-5-2-8M12 14c-3 0-6-2-7-6M12 14c3 0 6-2 7-6" ${IS} stroke-width="2.4"/><circle cx="10" cy="5" r="2" ${IF}/><circle cx="5" cy="7" r="2" ${IF}/><circle cx="19" cy="7" r="2" ${IF}/>`,
      cast(f, mv, act, X) {
        const base = { x: f.root.x - f.facing * 50, y: f.root.y };
        Sfx.rumble();
        const heads = [-1, 0, 1].map(i => ({ ox: i * 60, tx: null, ty: null, u: 0, strike: -1 }));
        heads.forEach((hd, i) => S_.after(0.35 + i * 0.35, () => {
          const fs = S_.foes(f); const t = fs.length ? fs[i % fs.length] : null;
          const c = t ? t.center() : { x: act.tx, y: act.ty };
          hd.tx = c.x; hd.ty = c.y; hd.strike = 0;
          S_.after(0.14, () => { S_.hitCircle(f, hd.tx, hd.ty, 85, X.o({ away: true, st: { poison: { dps: 6, dur: 4 } } }), new Set()); S_.K.shake(8); Sfx.impact('venom', true); S_.K.fx.burst(hd.tx, hd.ty, X.col, 14, 300, { kind: 'drop', add: false, g: 900 }); });
        }));
        S_.add({ layer: 'back', life: 2, owner: f, update() { for (const hd of heads) if (hd.strike >= 0) hd.strike += 1 / 60; if (this.t >= this.life) return false; },
          draw(c) {
            const rise = easeOut(clamp(this.t / 0.35, 0, 1)), a = Math.min(1, (this.life - this.t) * 3);
            c.globalAlpha = a;
            heads.forEach((hd, i) => {
              const rx = base.x + hd.ox, ry = base.y - 220 * rise - (i === 1 ? 60 : 0);
              let hx = rx + Math.sin(this.t * 3 + i) * 14, hy = ry;
              if (hd.strike >= 0) { const s = hd.strike < 0.14 ? easeOut(hd.strike / 0.14) : Math.max(0, 1 - (hd.strike - 0.3) / 0.4); hx = lerp(hx, hd.tx, s); hy = lerp(hy, hd.ty, s); }
              S_.limb(c, base.x + hd.ox * 0.4, base.y + 10, hx, hy, 34, 18, X.deep, 18, this.t * 4 + i);
              KA.serpentHead(c, hx, hy, Math.atan2(hy - ry + 1, hx - rx + f.facing) || (f.facing > 0 ? 0 : Math.PI), 70, mixHex(X.deep, X.col, 0.3), hd.strike >= 0 && hd.strike < 0.2 ? 0.7 : 0.25);
            });
            c.globalAlpha = 1;
          } });
      },
    },
  ],
});

/* ================================================================ KITSUNE */
function foxfire(f, X, x, y, ang, o = {}) {
  return S_.bolt(f, Object.assign({
    x, y, vx: Math.cos(ang) * 820, vy: Math.sin(ang) * 820, r: 10, life: 1.1, hit: X.o(o.hitO || {}),
    tick(p, dt) { if (!o.homing) { const n = -p.vy, m = p.vx, l = Math.hypot(n, m) || 1, w = Math.sin(p.age * 16) * 340 * dt; p.x += n / l * w; p.y += m / l * w; } },
    draw(c, p) {
      // a foxfire wisp: a weaving ghost-ribbon, a three-tongued spirit flame streaming back off a
      // white heart, and two sparks circling it like a fox chasing its tail
      const ang = Math.atan2(p.vy, p.vx) + Math.PI;
      S_.ribbon(c, p, X.col, 16, 0.3, 3);
      S_.glow(c, X.col, p.x, p.y, 32, 0.7);
      for (let i = -1; i <= 1; i++) {
        const fl = 1 + Math.sin(p.age * 30 + i * 2) * 0.18, a2 = ang + i * 0.45, L = (i ? 13 : 19) * fl;
        c.fillStyle = i ? mixHex(X.col, X.deep, 0.35) : X.col;
        c.beginPath(); c.moveTo(p.x + Math.cos(a2 + 1.4) * 5, p.y + Math.sin(a2 + 1.4) * 5);
        c.quadraticCurveTo(p.x + Math.cos(a2) * L * 0.6 + Math.cos(a2 + 1.6) * 4, p.y + Math.sin(a2) * L * 0.6 + Math.sin(a2 + 1.6) * 4, p.x + Math.cos(a2) * L, p.y + Math.sin(a2) * L);
        c.quadraticCurveTo(p.x + Math.cos(a2) * L * 0.5, p.y + Math.sin(a2) * L * 0.5, p.x + Math.cos(a2 - 1.4) * 5, p.y + Math.sin(a2 - 1.4) * 5);
        c.closePath(); c.fill();
      }
      c.fillStyle = mixHex(X.col, '#ffffff', 0.6); c.beginPath(); c.arc(p.x, p.y, 6, 0, TAU); c.fill();
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(p.x, p.y, 3.2, 0, TAU); c.fill();
      for (let i = 0; i < 2; i++) { const q = p.age * 14 + i * Math.PI; c.fillStyle = i ? '#ffffff' : X.col; c.fillRect(p.x + Math.cos(q) * 12 - 1.5, p.y + Math.sin(q) * 8 - 1.5, 3, 3); }
    },
    onEnd(p, xx, yy) { S_.impact(xx, yy, X.col, false, p); S_.K.fx.burst(xx, yy, X.col, 6, 160); },
  }, o));
}
KIT('arcane', {
  blurb: 'The nine-tailed trickster. Plays with foxfire, sends mirage foxes to fight for it and swaps places with its foes in a blink. Its curse, Confuse, turns foes around. Unleash: Nine-Tailed Night.',
  moves: [
    {
      id: 'foxfire_orbs', name: 'Foxfire Orbs', pose: 'cast', poses: ['cast', 'cast', 'summon'],
      desc: 'Two weaving wisps of foxfire, then three homing wisps that chase down foes.',
      cd: 0.3, windup: 0.06, active: 0.06, recover: 0.12, speed: 820, dmg: 6, knock: 180, lift: 0.15, gain: 7,
      svg: `<path d="M12 3c3 4 5 6 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-6 1-9z" ${IF}/><circle cx="12" cy="15" r="1.8" ${ID}/>`,
      cast(f, mv, act, X) {
        const h = f.hand();
        Sfx.cast('arcane');
        if (act.comboStep < 2) { foxfire(f, X, h.x, h.y, f.aim); return; }
        for (let i = -1; i <= 1; i++) foxfire(f, X, h.x, h.y - 10, f.aim + i * 0.6, { homing: 7, seek: 700, life: 1.4, hitO: { dmg: mv.dmg * 0.9, st: { confuse: 0.6 } } });
      },
    },
    {
      id: 'mirage_tails', name: 'Mirage Tails', pose: 'summon', cost: 30, cd: 8, windup: 0.14, active: 0.1, recover: 0.2,
      dmg: 5, knock: 160, lift: 0.15, ai: { min: 80, max: 900 },
      desc: 'Two mirage foxes leap out to flank you for six seconds, each spitting foxfire at the nearest foe.',
      svg: `<path d="M4 18c0-4 2-6 5-6l1-4 2 3 2-3 1 4c3 0 5 2 5 6z" ${IF}/><path d="M2 12c1-3 3-4 5-4M22 12c-1-3-3-4-5-4" ${IS} stroke-dasharray="2 2"/>`,
      cast(f, mv, act, X) {
        Sfx.portal();
        [-1, 1].forEach((s, i) => {
          const m = { x: f.root.x, y: f.root.y - 70, cd: 0.4 + i * 0.4 };
          S_.add({ layer: 'front', life: 6, owner: f, cleanup: true,
            update(dt) {
              if (!f.alive) return false;
              const tx = f.root.x + s * 90, ty = f.root.y - 90 + Math.sin(this.t * 3 + i) * 12;
              m.x = lerp(m.x, tx, 0.12); m.y = lerp(m.y, ty, 0.12);
              m.cd -= dt;
              const t = S_.nearest(f, m.x, m.y, 700);
              m.dir = t ? Math.sign(t.center().x - m.x) || 1 : f.facing;
              if (t && m.cd <= 0) { m.cd = 0.9; const c = t.chest(); foxfire(f, X, m.x, m.y, Math.atan2(c.y - m.y, c.x - m.x), { r: 8, hitO: { dmg: mv.dmg, quiet: false } }); }
              if (this.t >= this.life) { S_.K.fx.burst(m.x, m.y, X.col, 10, 200); return false; }
            },
            draw(c) { const a = Math.min(1, this.t * 4, (this.life - this.t) * 3) * (0.7 + Math.sin(this.t * 9) * 0.1); c.globalAlpha = a; S_.glow(c, X.col, m.x, m.y - 20, 50, 0.4); KA.fox(c, m.x, m.y + 20, m.dir || 1, 64, rgba(mixHex(X.col, '#ffffff', 0.3), 0.85), this.t, 2); c.globalAlpha = 1; },
          });
        });
      },
    },
    {
      id: 'trickster_swap', name: 'Trickster Swap', pose: 'summon', cost: 30, cd: 6, windup: 0.12, active: 0.06, recover: 0.2,
      dmg: 10, knock: 360, lift: 0.4, ai: { min: 100, max: 560, dy: 300 },
      desc: 'Trade places with the foe nearest your aim. Both spots burst with foxfire that Confuses anyone caught in it.',
      svg: `<path d="M4 8h13l-3-3M20 16H7l3 3" ${IS}/><circle cx="4" cy="16" r="2.4" ${IF}/><circle cx="20" cy="8" r="2.4" ${IF}/>`,
      cast(f, mv, act, X) {
        const t = S_.nearest(f, act.tx, act.ty, 520);
        const a = { x: f.root.x, y: f.root.y };
        const burst = (x, y) => { S_.hitCircle(f, x, y - 50, 95, X.o({ away: true, st: { confuse: 2.2 } }), new Set()); S_.K.fx.burst(x, y - 50, X.col, 18, 320); S_.K.fx.ring(x, y - 50, X.col, 100, 0.3, 6); };
        Sfx.swap('arcane');
        if (t && t.kind !== 'boss') {
          const b = { x: t.root.x, y: t.root.y };
          S_.K.teleport(f, b.x, b.y - 2); S_.K.teleport(t, a.x, a.y - 2);
          f.invuln = Math.max(f.invuln, 0.3);
          burst(a.x, a.y); burst(b.x, b.y);
        } else {
          let x = clamp(act.tx, 40, W - 40); const g = KA.ground(x, act.ty);
          S_.K.teleport(f, x, (g ?? act.ty) - 2); burst(a.x, a.y); burst(x, g ?? act.ty);
        }
      },
    },
    {
      id: 'nine_tailed_night', name: 'Nine-Tailed Night', pose: 'spin', windup: 0.5, active: 0.2, recover: 0.4,
      dmg: 13, knock: 480, lift: 0.7,
      desc: 'Night falls and nine colossal tails unfurl from you, sweeping out one after another. Every tail Confuses.',
      svg: `<path d="M12 14c-6 0-9-4-9-9M12 14c6 0 9-4 9-9M12 14c-4 2-7 4-8 8M12 14c4 2 7 4 8 8M12 14V4" ${IS} stroke-width="2.2"/><circle cx="12" cy="14" r="2.6" ${IF}/>`,
      cast(f, mv, act, X) {
        S_.K.tint('#2a0f3a', 0.45, 2.6);
        const tails = [];
        for (let i = 0; i < 9; i++) S_.after(i * 0.15, () => {
          if (!f.alive) return;
          const a0 = -Math.PI / 2 + (i % 2 ? 1 : -1) * (0.3 + i * 0.12), sweep = (i % 2 ? 1 : -1) * 1.9;
          const tail = { a0, sweep, t: 0, set: new Set() };
          tails.push(tail);
          Sfx.whoosh();
        });
        S_.add({ layer: 'back', life: 2.2, owner: f,
          update(dt) {
            if (!f.alive) return false;
            const c = f.center();
            for (const tl of tails) {
              tl.t += dt;
              const u = clamp(tl.t / 0.35, 0, 1);
              tl.ang = tl.a0 + tl.sweep * easeInOut(u);
              if (u < 1) S_.hitSeg(f, c.x, c.y, c.x + Math.cos(tl.ang) * 330, c.y + Math.sin(tl.ang) * 330, 40, X.o({ away: false, dirX: Math.sign(Math.cos(tl.ang)) || 1, dirY: -0.6, st: { confuse: 1.6 } }), tl.set);
            }
            if (this.t >= this.life) return false;
          },
          draw(c) {
            const ce = f.center();
            for (const tl of tails) {
              if (tl.ang == null) continue;
              const a = clamp(1 - (tl.t - 0.6) / 0.5, 0, 1);
              if (a <= 0) continue;
              c.globalAlpha = a;
              S_.limb(c, ce.x, ce.y, ce.x + Math.cos(tl.ang) * 330, ce.y + Math.sin(tl.ang) * 330, 46, 8, rgba(mixHex(X.col, '#ffffff', 0.25), 0.7), 26, tl.t * 6);
              S_.glow(c, X.col, ce.x + Math.cos(tl.ang) * 300, ce.y + Math.sin(tl.ang) * 300, 50, 0.6);
              c.globalAlpha = 1;
            }
          } });
      },
    },
  ],
});
