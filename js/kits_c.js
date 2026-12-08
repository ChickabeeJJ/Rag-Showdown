'use strict';
/* =========================================================================
   Spirit kits, part 3: Raven, Sun Lion, Tortoise, Sky Whale, Bat, Dragon,
   Scorpion.
   ========================================================================= */

Object.assign(KA, {
  crow(c, x, y, size, col, t, ph = 0) {
    const f = Math.sin(t * 18 + ph) * 0.6;
    c.strokeStyle = col; c.lineWidth = size * 0.22; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x - size, y - size * f); c.quadraticCurveTo(x - size * 0.4, y - size * 0.2, x, y); c.quadraticCurveTo(x + size * 0.4, y - size * 0.2, x + size, y - size * f); c.stroke();
  },
  bat(c, x, y, size, col, t, ph = 0) {
    const f = Math.sin(t * 24 + ph);
    c.fillStyle = col;
    c.beginPath(); c.moveTo(x, y);
    c.lineTo(x - size, y - size * 0.5 * f); c.lineTo(x - size * 0.7, y + size * 0.15); c.lineTo(x - size * 0.4, y - size * 0.05);
    c.lineTo(x, y + size * 0.25);
    c.lineTo(x + size * 0.4, y - size * 0.05); c.lineTo(x + size * 0.7, y + size * 0.15); c.lineTo(x + size, y - size * 0.5 * f); c.closePath(); c.fill();
  },
  // a fan-shaped cone in front of the caster: hit every foe inside it
  cone(f, x, y, ang, len, spread, o, set) {
    const out = [];
    for (const t of S_.foes(f)) {
      if (set && set.has(t)) continue;
      const c = t.center(), d = dist(x, y, c.x, c.y);
      if (d > len + 20 * t.s) continue;
      if (Math.abs(angDiff(ang, Math.atan2(c.y - y, c.x - x))) > spread && d > 40) continue;
      if (set) set.add(t);
      S_.hitOne(f, t, Object.assign({}, o, { dirX: Math.cos(ang), dirY: Math.min(-0.2, Math.sin(ang)) }));
      out.push(t);
    }
    return out;
  },
  drawCone(c, x, y, ang, len, spread, col, a) {
    const g = c.createRadialGradient(x, y, 10, x, y, len);
    g.addColorStop(0, rgba(col, 0.55 * a)); g.addColorStop(1, rgba(col, 0));
    c.fillStyle = g; c.beginPath(); c.moveTo(x, y); c.arc(x, y, len, ang - spread, ang + spread); c.closePath(); c.fill();
  },
});

/* ================================================================ RAVEN */
KIT('void', {
  blurb: 'The omen-bird of the dark between stars. Fires piercing night feathers, sends crows to feed on foes and melts into a storm of feathers. Its curse, Fear, sends foes running. Unleash: an Event Horizon.',
  moves: [
    {
      id: 'night_feathers', name: 'Night Feathers', pose: 'whip', poses: ['whip', 'whip', 'thrust'],
      desc: 'Two quick black feathers that pierce through foes, then a great quill that pins the first foe it strikes.',
      cd: 0.3, windup: 0.06, active: 0.06, recover: 0.12, speed: 1300, dmg: 5.5, knock: 160, lift: 0.1, gain: 7,
      svg: `<path d="M4 20 18 6" ${IS} stroke-width="1.4"/><path d="M18 6c1 3 0 6-3 8l-2-2c1-3 3-5 5-6zM18 6c-3-1-6 0-8 3l2 2c3-1 5-3 6-5z" ${IF}/>`,
      cast(f, mv, act, X) {
        const h = f.hand(), fin = act.comboStep === 2;
        Sfx.cast('void');
        S_.bolt(f, {
          x: h.x, y: h.y, vx: Math.cos(f.aim) * (fin ? 1500 : 1300), vy: Math.sin(f.aim) * (fin ? 1500 : 1300), r: fin ? 11 : 8, life: 0.7, pierce: !fin,
          hit: X.o(fin ? { dmg: mv.dmg * 1.8, knock: 260, st: { root: 0.8, fear: 0.6 } } : {}),
          draw(c, p) { S_.trail(c, p, X.deep, fin ? 8 : 4, 0.5); S_.feather(c, p.x, p.y, Math.atan2(p.vy, p.vx), fin ? 44 : 28, '#14101e'); S_.feather(c, p.x, p.y, Math.atan2(p.vy, p.vx), fin ? 38 : 22, rgba(X.col, 0.5), 0.2); },
          onEnd(p, x, y) { KA.scatter(x, y, '#1b1426', 4, 160); },
        });
      },
    },
    {
      id: 'murder_of_crows', name: 'Murder of Crows', pose: 'summon', cost: 30, cd: 7, windup: 0.14, active: 0.08, recover: 0.2,
      dmg: 3, knock: 40, lift: 0.05, ai: { min: 80, max: 700 },
      desc: 'Loose a flock of crows on the foe nearest your aim. They circle and peck it for four seconds, feeding its life back to you.',
      svg: `<path d="M3 9c2-1 3 0 4 1 1-1 2-2 4-1M13 6c2-1 3 0 4 1 1-1 2-2 4-1M8 16c2-1 3 0 4 1 1-1 2-2 4-1" ${IS}/>`,
      cast(f, mv, act, X) {
        const t = S_.nearest(f, act.tx, act.ty, 800);
        Sfx.whoosh();
        const birds = Array.from({ length: 9 }, (_, i) => ({ a: i / 9 * TAU, r: rand(40, 70), sp: rand(3, 5), y: rand(-40, 40) }));
        const home = f.center();
        let cx = home.x, cy = home.y;
        S_.add({ layer: 'front', life: 4, owner: f, acc: 0,
          update(dt) {
            const tg = t && t.alive ? t : S_.nearest(f, cx, cy, 800);
            if (tg) { const c = tg.center(); cx = lerp(cx, c.x, 0.1); cy = lerp(cy, c.y - 10, 0.1);
              this.acc -= dt; if (this.acc <= 0 && dist(cx, cy, c.x, c.y) < 90) { this.acc = 0.35; S_.hitOne(f, tg, X.o({ quiet: true, st: { leech: 0.8, fear: 0.3 }, brk: 1.2 })); } }
            for (const b of birds) b.a += b.sp * dt;
            if (this.t >= this.life) return false;
          },
          draw(c) { const a = Math.min(1, this.t * 4, (this.life - this.t) * 2); c.globalAlpha = a; for (const b of birds) KA.crow(c, cx + Math.cos(b.a) * b.r, cy + b.y + Math.sin(b.a) * b.r * 0.4, 11, '#120e1a', this.t, b.a); c.globalAlpha = 1; } });
      },
    },
    {
      id: 'shadow_mantle', name: 'Shadow Mantle', pose: 'spin', cost: 30, cd: 6, windup: 0.06, active: 0.1, recover: 0.12, lock: true, holdMax: 1.4, aimHold: true,
      dmg: 7, knock: 300, lift: 0.3, ai: { hurt: 0.75, max: 500 }, noAI: false,
      desc: 'Burst into a storm of black feathers and fly toward your aim for up to 1.4 seconds, untouchable. Foes you pass through are cut and terrified.',
      svg: `<path d="M12 4c-5 2-8 6-8 12 3-2 5-2 8-1 3-1 5-1 8 1 0-6-3-10-8-12z" ${IF}/><path d="M8 20l1-3M12 21v-4M16 20l-1-3" ${IS} stroke-width="1.6"/>`,
      cast(f, mv, act, X) {
        act.hold = true; f.hidden = true; f.invuln = Math.max(f.invuln, 1.5);
        const set = new Set();
        Sfx.whoosh();
        S_.vfx({ life: 2, step(e) {
            if (f.action !== act || !act.hold || !f.alive) { f.hidden = false; e.dead = true; KA.scatter(f.center().x, f.center().y, '#1b1426', 12, 300); f.invuln = Math.max(f.invuln, 0.2); return; }
            const c = f.center();
            S_.hitCircle(f, c.x, c.y, 50, X.o({ away: true, st: { fear: 1.2 } }), set);
          },
          draw(c, e) { const ce = f.center(); for (let i = 0; i < 16; i++) { const q = i / 16 * TAU + e.t * 9, r = 26 + Math.sin(e.t * 13 + i) * 10; S_.feather(c, ce.x + Math.cos(q) * r, ce.y + Math.sin(q) * r * 1.3, q + 1.6, 26, i % 3 ? '#14101e' : rgba(X.col, 0.7)); } S_.glow(c, X.deep, ce.x, ce.y, 60, 0.5); } });
      },
      channel(f, mv, act) {
        if (!act.hold) return;
        const sp = 720;
        f.root.vx = Math.cos(f.aim) * sp; f.root.vy = Math.sin(f.aim) * sp - 30;
        f.root.grounded = false; f.root.plat = null;
        f.facing = Math.cos(f.aim) >= 0 ? 1 : -1;
      },
    },
    {
      id: 'event_horizon', name: 'Event Horizon', pose: 'summon', windup: 0.5, active: 0.2, recover: 0.4,
      dmg: 34, knock: 900, lift: 0.8,
      desc: 'A black sun opens at your aim and drags every foe toward it for two seconds, then collapses on them. Survivors flee in terror.',
      svg: `<circle cx="12" cy="12" r="5" ${IF}/><path d="M12 12m-9 0a9 4 0 1 0 18 0a9 4 0 1 0-18 0" ${IS}/>`,
      cast(f, mv, act, X) {
        const x = clamp(act.tx, 120, W - 120), y = clamp(act.ty, 120, H - 160);
        Sfx.rift();
        S_.K.tint('#0a0614', 0.4, 2.4);
        S_.zone(f, { x, y, r: 420, life: 2.1, period: 0.3, layer: 'front',
          onTick(z, t) { S_.hitOne(f, t, X.o({ dmg: 2, knock: 0, lift: 0, quiet: true, brk: 1.5 })); },
          step(z) { for (const t of S_.foesIn(f, z.x, z.y, z.r)) S_.pull(t, z.x, z.y, 780); S_.eraseBolts(f.team, z.x, z.y, 90); },
          onEnd(z) { S_.hitCircle(f, z.x, z.y, 180, X.o({ away: true, st: { fear: 2.5 } }), new Set()); S_.K.shake(18); Sfx.boom(1.4); S_.K.fx.ring(z.x, z.y, X.col, 240, 0.5, 14); },
          draw(c, z) {
            const u = clamp(z.t / 0.3, 0, 1), end = z.t > z.life - 0.15 ? (z.life - z.t) / 0.15 : 1, R = 70 * easeOut(u) * end;
            S_.glow(c, X.col, z.x, z.y, R * 4, 0.45);
            c.strokeStyle = rgba(X.col, 0.7); c.lineWidth = 3;
            c.beginPath(); c.ellipse(z.x, z.y, R * 2.4, R * 0.55, z.t * 0.6, 0, TAU); c.stroke();
            for (let i = 0; i < 18; i++) { const q = i / 18 * TAU + z.t * 3, rr = R * (1.4 + ((z.t * 2 + i * 0.37) % 1) * 3); c.fillStyle = rgba(X.col, 0.7); c.fillRect(z.x + Math.cos(q) * rr, z.y + Math.sin(q) * rr * 0.5, 3, 3); }
            c.fillStyle = '#000'; c.beginPath(); c.arc(z.x, z.y, R, 0, TAU); c.fill();
            S_.ring(c, z.x, z.y, R + 2, '#ffffff', 2, 0.8);
          } });
      },
    },
  ],
});

/* ================================================================ SUN LION */
KIT('light', {
  blurb: 'The king of the noon sky. Strikes with burning paws, wears a blazing mane and hurls lances of pure light. Its curse, Dazzle, blinds and slows. Unleash: High Noon.',
  moves: [
    {
      id: 'solar_paw', name: 'Solar Paw', melee: true, pose: 'rake', poses: ['rake', 'rake', 'roar'],
      desc: 'Two blazing paw swipes, then a roar of light that blasts and Dazzles everything in front of you.',
      cd: 0.34, windup: 0.07, active: 0.12, recover: 0.12, reach: 72, dmg: 8, knock: 260, lift: 0.22, gain: 7,
      svg: `<circle cx="12" cy="15" r="5" ${IF}/><circle cx="6" cy="9" r="2.2" ${IF}/><circle cx="10" cy="6" r="2.2" ${IF}/><circle cx="14" cy="6" r="2.2" ${IF}/><circle cx="18" cy="9" r="2.2" ${IF}/>`,
      cast(f, mv, act, X) {
        const fin = act.comboStep === 2, a = f.aim, k = f.facing;
        Sfx.swing('light', fin);
        if (!fin) { S_.swipe(f, { a0: a - k * 1.0, a1: a + k * 0.7, reach: 72, r: 26, dur: 0.12, hit: X.o({}), draw: (c, e) => { S_.drawClaws(c, e, '#fff3b0', 4, 7); } }); return; }
        const n = f.pts[P.HEAD], ang = f.aim;
        KA.cone(f, n.x, n.y, ang, 230, 0.55, X.o({ dmg: mv.dmg * 1.6, knock: 600, lift: 0.4, st: { dazzle: 2, confuse: 0.5 } }), new Set());
        S_.K.shake(6);
        S_.vfx({ life: 0.35, draw(c, e, u) { KA.drawCone(c, n.x, n.y, ang, 60 + 200 * easeOut(u), 0.55, X.deep, 1 - u); for (let i = 0; i < 3; i++) S_.ring(c, n.x, n.y, 40 + u * 200 + i * 30, rgba('#fff3b0', 0.6), 3, 1 - u); } });
      },
    },
    {
      id: 'mane_of_dawn', name: 'Mane of Dawn', pose: 'roar', cost: 30, cd: 10, windup: 0.16, active: 0.1, recover: 0.2,
      dmg: 3, knock: 40, lift: 0.05, ai: { min: 0, max: 300 },
      desc: 'Your mane blazes for six seconds: nearby foes are scorched and Dazzled, and your spirit energy refills twice as fast.',
      svg: `<circle cx="12" cy="12" r="4" ${IF}/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M5 19l3-3M16 8l3-3" ${IS}/>`,
      cast(f, mv, act, X) {
        Sfx.charge();
        S_.add({ layer: 'back', life: 6, owner: f, cleanup: true, acc: 0,
          update(dt) {
            if (!f.alive) return false;
            S_.K.gainEnergy(f, 3 * dt);
            this.acc -= dt;
            if (this.acc <= 0) { this.acc = 0.5; const c = f.center(); for (const t of S_.foesIn(f, c.x, c.y, 115)) S_.hitOne(f, t, X.o({ quiet: true, st: { dazzle: 1, burn: { dps: 3, dur: 1.5 } }, brk: 1.2 })); }
            if (this.t >= this.life) return false;
          },
          draw(c) {
            const n = f.pts[P.HEAD], a = Math.min(1, this.t * 4, (this.life - this.t) * 2);
            S_.glow(c, X.deep, n.x, n.y, 120, 0.4 * a);
            c.globalAlpha = a;
            for (let i = 0; i < 14; i++) { const q = i / 14 * TAU + Math.sin(this.t * 2) * 0.1, L = 34 + Math.sin(this.t * 14 + i * 2) * 8; c.fillStyle = i % 2 ? X.deep : '#fff3b0'; c.beginPath(); c.moveTo(n.x + Math.cos(q - 0.15) * 14, n.y + Math.sin(q - 0.15) * 14); c.lineTo(n.x + Math.cos(q) * L, n.y + Math.sin(q) * L); c.lineTo(n.x + Math.cos(q + 0.15) * 14, n.y + Math.sin(q + 0.15) * 14); c.fill(); }
            S_.ring(c, f.center().x, f.center().y, 115, rgba(X.deep, 0.35), 2, a);
            c.globalAlpha = 1;
          } });
      },
    },
    {
      id: 'halo_lance', name: 'Halo Lance', pose: 'thrust', cost: 35, cd: 5.5, windup: 0.14, active: 0.06, recover: 0.2,
      dmg: 12, knock: 160, lift: 0.1, ai: { min: 140, max: 900 },
      desc: 'Hurl a lance of light that pins the first foe it hits in place, then detonates in a blinding halo a moment later.',
      svg: `<path d="M3 21 17 7" ${IS} stroke-width="2.6"/><path d="M21 3l-6 2 4 4z" ${IF}/><circle cx="17" cy="7" r="5" ${IS} stroke-width="1.4"/>`,
      cast(f, mv, act, X) {
        const h = f.hand();
        Sfx.beam();
        S_.bolt(f, {
          x: h.x, y: h.y, vx: Math.cos(f.aim) * 1700, vy: Math.sin(f.aim) * 1700, r: 10, life: 0.6, hit: X.o({ st: { root: 1 } }),
          draw(c, p) { S_.trail(c, p, '#fff3b0', 6, 0.6); c.save(); c.translate(p.x, p.y); c.rotate(Math.atan2(p.vy, p.vx)); c.fillStyle = '#fff'; c.fillRect(-46, -2, 50, 4); c.fillStyle = X.deep; c.beginPath(); c.moveTo(14, 0); c.lineTo(0, -6); c.lineTo(0, 6); c.fill(); c.restore(); S_.glow(c, X.deep, p.x, p.y, 30, 0.6); },
          onEnd(p, x, y, why, t) {
            const ang = Math.atan2(p.vy, p.vx);
            S_.vfx({ life: 0.8, x, y, step(e) { if (t && t.alive) { const c = t.center(); e.x = c.x; e.y = c.y; } },
              draw(c, e, u) { c.save(); c.translate(e.x, e.y); c.rotate(ang); c.fillStyle = '#fff'; c.fillRect(-40, -2, 46, 4); c.restore(); S_.ring(c, e.x, e.y - 50, 18 + Math.sin(e.t * 20) * 2, X.deep, 3, 0.8); S_.glow(c, X.deep, e.x, e.y, 40 + u * 40, 0.4 + u * 0.4); } });
            S_.after(0.8, () => {
              const c = t && t.alive ? t.center() : { x, y };
              S_.hitCircle(f, c.x, c.y, 95, X.o({ dmg: mv.dmg * 1.6, knock: 560, lift: 0.7, away: true, st: { dazzle: 2.5 } }), new Set());
              S_.K.shake(9); Sfx.boom(0.7); S_.K.fx.ring(c.x, c.y, '#fff3b0', 120, 0.35, 10); S_.K.fx.burst(c.x, c.y, X.deep, 16, 360, { kind: 'star' });
            });
          },
        });
      },
    },
    {
      id: 'high_noon', name: 'High Noon', pose: 'roar', windup: 0.5, active: 0.2, recover: 0.4,
      dmg: 7, knock: 260, lift: 0.5,
      desc: 'The sun stands overhead and three great beams sweep the arena for three seconds, scorching and Dazzling all they touch.',
      svg: `<circle cx="12" cy="5" r="3.5" ${IF}/><path d="M12 9 5 22M12 9v13M12 9l7 13" ${IS} stroke-width="2"/>`,
      cast(f, mv, act, X) {
        Sfx.beam(); S_.K.tint('#fff3b0', 0.22, 3);
        const sun = { x: W / 2, y: -40 };
        const beams = [0, 1, 2].map(i => ({ ph: i * 2.1, sp: i % 2 ? -0.9 : 0.75 }));
        S_.add({ layer: 'front', life: 3, owner: f, tick: new Map(),
          update(dt) {
            for (const b of beams) {
              b.x = W / 2 + Math.sin(this.t * b.sp * 2 + b.ph) * W * 0.48;
              const g = KA.ground(b.x, 100) ?? H;
              b.g = g;
              for (const t of S_.foes(f)) {
                const c = t.center();
                if (segPointDist(sun.x, sun.y, b.x, g, c.x, c.y) > 50) continue;
                const last = this.tick.get(t) || -9;
                if (S_.K.time() - last < 0.25) continue;
                this.tick.set(t, S_.K.time());
                S_.hitOne(f, t, X.o({ dirX: Math.sign(c.x - b.x) || 1, dirY: -0.6, st: { dazzle: 1.5, burn: { dps: 4, dur: 1.5 } } }));
              }
            }
            if (this.t >= this.life) return false;
          },
          draw(c) {
            const a = Math.min(1, this.t * 4, (this.life - this.t) * 3);
            S_.glow(c, '#fff3b0', sun.x, sun.y + 20, 260, 0.6 * a);
            for (const b of beams) {
              if (b.x == null) continue;
              c.globalAlpha = 0.55 * a; c.strokeStyle = X.deep; c.lineWidth = 60; c.beginPath(); c.moveTo(sun.x, sun.y); c.lineTo(b.x, b.g); c.stroke();
              c.globalAlpha = 0.9 * a; c.strokeStyle = '#fffbe6'; c.lineWidth = 18; c.stroke();
              c.globalAlpha = 1; S_.glow(c, X.deep, b.x, b.g, 90, 0.7 * a);
            }
          } });
      },
    },
  ],
});

/* ================================================================ TORTOISE */
KIT('crystal', {
  blurb: 'The ancient crystal-shelled wanderer. Hits like a landslide, raises walls that throw spells back and seeds the ground with bursting geodes. Unleash: the World Shell.',
  moves: [
    {
      id: 'shell_bash', name: 'Shell Bash', melee: true, pose: 'thrust', poses: ['thrust', 'thrust', 'stomp'],
      desc: 'Two heavy shell shoves, then a stomp that bursts crystal spikes out on both sides.',
      cd: 0.46, windup: 0.1, active: 0.12, recover: 0.16, reach: 66, dmg: 10, knock: 420, lift: 0.25, gain: 8,
      svg: `<path d="M3 15c0-6 4-10 9-10s9 4 9 10z" ${IF}/><path d="M7 15l2-5h6l2 5M12 5v5" stroke="rgba(0,0,0,.35)" stroke-width="1.6" fill="none"/><path d="M3 18h18" ${IS}/>`,
      cast(f, mv, act, X) {
        const fin = act.comboStep === 2, a = f.aim, k = f.facing;
        Sfx.swing('crystal', fin);
        if (!fin) { S_.swipe(f, { a0: a - k * 0.25, a1: a + k * 0.15, reach: 66, r: 34, dur: 0.12, hit: X.o({}), col: X.col, width: 30 }); return; }
        const x = f.root.x, g = f.root.y;
        S_.hitCircle(f, x, g - 30, 130, X.o({ dmg: mv.dmg * 1.5, knock: 560, lift: 1.1, away: true }), new Set());
        S_.K.shake(8); Sfx.boom(0.6);
        S_.vfx({ life: 0.6, draw(c, e, u) { c.globalAlpha = 1 - Math.max(0, u - 0.6) / 0.4; for (let i = 1; i <= 4; i++) for (const s of [-1, 1]) KA.spike(c, x + s * i * 30, g + 4, (90 - i * 12) * easeOut(Math.min(1, u * 5)), 22, i % 2 ? X.col : X.deep, s * 6); c.globalAlpha = 1; } });
      },
    },
    {
      id: 'crystal_bulwark', name: 'Crystal Bulwark', pose: 'stomp', cost: 30, cd: 8, windup: 0.14, active: 0.1, recover: 0.2,
      dmg: 8, knock: 500, lift: 0.4, ai: { hurt: 0.85, max: 700 },
      desc: 'Raise a crystal wall in front of you for five seconds. It blocks foes and throws enemy projectiles back at them.',
      svg: `<path d="M5 21V8l3-5 3 5v13M13 21V6l3-4 3 4v15" ${IF}/><path d="M2 21h20" ${IS}/>`,
      cast(f, mv, act, X) {
        const dir = f.facing, x = f.root.x + dir * 80, g = KA.ground(x, f.root.y) ?? f.root.y;
        Sfx.shield(); S_.K.shake(5);
        S_.hitCircle(f, x, g - 60, 50, X.o({ dirX: dir, dirY: -0.5 }), new Set());
        S_.add({ layer: 'front', life: 5, owner: f, cleanup: true, hp: 6,
          update() {
            for (const e of S_.ents) if (!e.dead && e.vx != null && e.team && e.team !== f.team && !e.reflected && Math.abs(e.x - x) < 30 && e.y > g - 190 && e.y < g + 10) { S_.reflect(e, f); S_.K.fx.burst(e.x, e.y, X.col, 8, 200); Sfx.shield(); }
            for (const t of S_.foes(f)) { if (Math.abs(t.root.x - x) < 34 && t.root.y > g - 200 && t.root.y < g + 20) { t.root.vx = Math.sign(t.root.x - x || -dir) * 360; } }
            if (this.t >= this.life) { S_.K.fx.chunks(x, g - 80, X.col, 16, 360, 7); return false; }
          },
          draw(c) {
            const u = easeOut(clamp(this.t / 0.15, 0, 1)), a = Math.min(1, (this.life - this.t) * 3);
            c.globalAlpha = a;
            for (const [ox, h, w] of [[-14, 170, 30], [10, 190, 34], [26, 140, 24]]) KA.spike(c, x + ox * dir, g + 4, h * u, w, rgba(ox === 10 ? X.col : X.deep, 0.78), ox * 0.1 * dir);
            S_.glow(c, X.col, x, g - 100, 90, 0.3);
            c.globalAlpha = 1;
          } });
      },
    },
    {
      id: 'geode_burst', name: 'Geode Burst', pose: 'lob', cost: 30, cd: 5, windup: 0.12, active: 0.06, recover: 0.2,
      dmg: 7, knock: 300, lift: 0.4, ai: { min: 160, max: 620 },
      desc: 'Lob a geode. Where it lands it cracks open and fires eight crystal shards in every direction.',
      svg: `<path d="M12 4 18 8v8l-6 4-6-4V8z" ${IF}/><path d="M12 4v16M6 8l12 8M18 8 6 16" stroke="rgba(0,0,0,.3)" stroke-width="1.2" fill="none"/>`,
      cast(f, mv, act, X) {
        const h = f.hand();
        Sfx.cast('crystal');
        S_.bolt(f, {
          x: h.x, y: h.y, vx: clamp((act.tx - h.x) * 1.4, -900, 900), vy: -560 + (act.ty - h.y) * 0.6, grav: 1500, r: 12, life: 2, hit: X.o({}),
          draw(c, p) { c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.fillStyle = X.deep; c.beginPath(); for (let i = 0; i < 6; i++) { const q = i / 6 * TAU; i ? c.lineTo(Math.cos(q) * 13, Math.sin(q) * 13) : c.moveTo(13, 0); } c.fill(); c.fillStyle = X.col; c.beginPath(); c.arc(0, 0, 6, 0, TAU); c.fill(); c.restore(); },
          onEnd(p, x, y) {
            S_.vfx({ life: 0.35, draw(c, e, u) { S_.glow(c, X.col, x, y - 14, 40 + u * 30, 0.7); } });
            S_.after(0.3, () => {
              Sfx.freeze(); S_.K.fx.chunks(x, y, X.col, 10, 300, 6);
              for (let i = 0; i < 8; i++) { const q = -Math.PI / 2 + (i - 3.5) * 0.4 + (i >= 4 ? 0 : 0); const ang = i / 8 * TAU;
                S_.bolt(f, { x, y: y - 14, vx: Math.cos(ang) * 950, vy: Math.sin(ang) * 950, r: 8, life: 0.45, hit: X.o({ dmg: mv.dmg }),
                  draw(c, pp) { c.save(); c.translate(pp.x, pp.y); c.rotate(Math.atan2(pp.vy, pp.vx)); c.fillStyle = X.col; c.beginPath(); c.moveTo(14, 0); c.lineTo(-6, -5); c.lineTo(-10, 0); c.lineTo(-6, 5); c.fill(); c.restore(); } }); void q; }
            });
          },
        });
      },
    },
    {
      id: 'world_shell', name: 'World Shell', pose: 'stomp', windup: 0.5, active: 0.2, recover: 0.4,
      dmg: 26, knock: 820, lift: 0.9,
      desc: 'A vast crystal dome forms around you for five seconds: it shoves foes out, blocks every projectile and makes you nearly unbreakable. Then it shatters outward.',
      svg: `<path d="M3 19a9 9 0 0 1 18 0z" ${IS} stroke-width="2.4"/><path d="M7 19l2-6 3-4 3 4 2 6M12 9v10" ${IS} stroke-width="1.2"/>`,
      cast(f, mv, act, X) {
        const x = f.root.x, g = f.root.y, R = 210;
        f.armorT = 5; f.armorMul = 0.25; f.armorKnock = 0.05;
        Sfx.shield(); S_.K.shake(8);
        S_.hitCircle(f, x, g, R, X.o({ dmg: mv.dmg * 0.4, knock: 520, away: true }), new Set());
        S_.add({ layer: 'front', life: 5, owner: f,
          update() {
            S_.eraseBolts(f.team, x, g, R + 10);
            for (const t of S_.foes(f)) { const c = t.center(), d = dist(c.x, c.y, x, g); if (d < R && c.y < g + 20) { t.root.vx = (c.x - x) / (d || 1) * 520; t.root.vy = Math.min(t.root.vy, -120); } }
            if (this.t >= this.life) { S_.hitCircle(f, x, g, R + 90, X.o({ away: true }), new Set()); S_.K.fx.chunks(x, g - 100, X.col, 30, 600, 8); S_.K.shake(14); Sfx.boom(1.2); return false; }
          },
          draw(c) {
            const u = easeOut(clamp(this.t / 0.3, 0, 1));
            c.save(); c.beginPath(); c.arc(x, g, R * u, Math.PI, TAU); c.closePath();
            c.fillStyle = rgba(X.col, 0.12); c.fill(); c.strokeStyle = rgba(X.col, 0.8); c.lineWidth = 4; c.stroke();
            c.clip();
            c.strokeStyle = rgba('#ffffff', 0.25); c.lineWidth = 1.5;
            for (let i = 0; i < 9; i++) { const q = Math.PI + i / 8 * Math.PI; c.beginPath(); c.moveTo(x, g); c.lineTo(x + Math.cos(q) * R, g + Math.sin(q) * R); c.stroke(); }
            for (let k = 1; k < 4; k++) { c.beginPath(); c.arc(x, g, R * k / 4, Math.PI, TAU); c.stroke(); }
            c.restore();
          } });
      },
    },
  ],
});

/* ================================================================ SKY WHALE */
KIT('gravity', {
  blurb: 'The leviathan that swims through the sky. Its song lifts foes off their feet, it breaches from on high and its pulses push the world away. Unleash: the Whale Fall.',
  moves: [
    {
      id: 'tidal_pulse', name: 'Tidal Pulse', pose: 'cast', poses: ['cast', 'cast', 'summon'],
      desc: 'Two slow, wide rings of force that shove foes back, then a swell that sets them floating helplessly upward.',
      cd: 0.36, windup: 0.08, active: 0.06, recover: 0.14, speed: 700, dmg: 6, knock: 380, lift: 0.1, gain: 7,
      svg: `<path d="M5 6a9 9 0 0 1 0 12M9 8a6 6 0 0 1 0 8M13 10a3 3 0 0 1 0 4" ${IS}/><path d="M17 12h5" ${IS}/>`,
      cast(f, mv, act, X) {
        const h = f.hand(), fin = act.comboStep === 2;
        Sfx.cast('gravity');
        S_.bolt(f, {
          x: h.x, y: h.y, vx: Math.cos(f.aim) * 700, vy: Math.sin(f.aim) * 700, r: fin ? 34 : 24, life: 0.8, ghost: true, pierce: true,
          hit: X.o(fin ? { dmg: mv.dmg * 1.3, knock: 120, lift: 0 } : {}),
          onHit(p, t) { if (fin && t.mode === 'active' && t.kind !== 'boss') { t.root.vy = -620; t.root.grounded = false; t.root.plat = null; t.slowT = Math.max(t.slowT || 0, 1.5); t.slowMul = 0.5; } },
          draw(c, p) { const ang = Math.atan2(p.vy, p.vx), a = 1 - p.age / 0.8; for (let i = 0; i < 3; i++) { c.strokeStyle = rgba(i ? X.col : '#ffffff', a * (0.8 - i * 0.2)); c.lineWidth = 4 - i; c.beginPath(); c.arc(p.x - Math.cos(ang) * i * 12, p.y - Math.sin(ang) * i * 12, p.r + i * 4, ang - 1.1, ang + 1.1); c.stroke(); } },
        });
      },
    },
    {
      id: 'weightless_song', name: 'Weightless Song', pose: 'roar', cost: 30, cd: 7, windup: 0.18, active: 0.1, recover: 0.2,
      dmg: 4, knock: 0, lift: 0, ai: { min: 40, max: 360 },
      desc: 'Sing a whale-song in front of you. Foes it reaches lose their weight and drift upward for 2.5 seconds, slowed and easy to juggle.',
      svg: `<path d="M3 12c4-5 8-5 12 0 2-2 4-3 6-3-1 2-1 4 0 6-2 0-4-1-6-3-4 5-8 5-12 0z" ${IF}/><path d="M6 4l1 2M10 3v2M14 4l-1 2" ${IS} stroke-width="1.6"/>`,
      cast(f, mv, act, X) {
        const n = f.pts[P.HEAD], ang = f.aim;
        Sfx.portal();
        const got = KA.cone(f, n.x, n.y, ang, 360, 0.5, X.o({ knock: 0, lift: 0, dirY: -1, brk: 1.4 }), new Set());
        for (const t of got) S_.add({ layer: 'back', life: 2.5, owner: f,
          update() { if (!t.alive) return false; if (t.mode === 'active' && t.kind !== 'boss') { t.root.vy = lerp(t.root.vy, -150, 0.12); t.root.grounded = false; t.root.plat = null; t.root.vx *= 0.96; } t.slowT = Math.max(t.slowT || 0, 0.2); t.slowMul = 0.4; if (this.t >= this.life) return false; },
          draw(c) { const c0 = t.center(); for (let i = 0; i < 3; i++) S_.ring(c, c0.x, c0.y + 40 + i * 10, 26 + i * 8 + Math.sin(this.t * 6 + i) * 4, X.col, 2, 0.5); } });
        S_.vfx({ life: 0.6, draw(c, e, u) { for (let i = 0; i < 4; i++) { const r = 50 + ((u + i * 0.25) % 1) * 320; c.strokeStyle = rgba(X.col, (1 - u) * 0.7); c.lineWidth = 3; c.beginPath(); c.arc(n.x, n.y, r, ang - 0.5, ang + 0.5); c.stroke(); } } });
      },
    },
    {
      id: 'breach', name: 'Breach', pose: 'rise', cost: 35, cd: 6, windup: 0.12, active: 0.2, recover: 0.25, lock: true, holdMax: 2,
      dmg: 20, knock: 700, lift: 1.0, ai: { min: 100, max: 600, dy: 300, grounded: true },
      desc: 'Leap impossibly high, then plunge down onto your aim. The splash-down throws a wave of force out both ways along the ground.',
      svg: `<path d="M12 2c2 3 3 6 0 9-3-3-2-6 0-9z" ${IF}/><path d="M12 11v6" ${IS}/><path d="M2 20c3-3 5-3 7 0 2-3 4-3 6 0 2-3 4-3 7 0" ${IS}/>`,
      cast(f, mv, act, X) {
        S_.leap(f, 0, -1700); act.hold = true; act.br = { t: 0, tx: act.tx, phase: 0 };
        Sfx.splash();
        S_.vfx({ life: 2.2, step(e) { if (f.action !== act || !act.hold) e.dead = true; }, draw(c) { const ce = f.center(); S_.glow(c, X.col, ce.x, ce.y, 70, 0.5); KA.bird(c, ce.x, ce.y + 30, f.facing, 70, X.deep, 0); } });
      },
      channel(f, mv, act, dt, X) {
        const B = act.br; if (!B) return;
        B.t += dt;
        if (B.phase === 0 && (f.root.vy > -100 || B.t > 0.6)) { B.phase = 1; f.root.vy = 2000; f.root.vx = clamp((B.tx - f.root.x) * 2, -1000, 1000); }
        if (B.phase === 1 && f.root.grounded) {
          B.phase = 2; act.hold = false;
          const x = f.root.x, g = f.root.y;
          S_.hitCircle(f, x, g - 40, 140, X.o({ away: true }), new Set());
          const set = new Set();
          for (const s of [-1, 1]) S_.add({ layer: 'front', life: 0.6, owner: f, x,
            update(dt2) { this.x += s * 900 * dt2; S_.hitCircle(f, this.x, g - 30, 50, X.o({ dmg: mv.dmg * 0.6, dirX: s, dirY: -1 }), set); if (this.t >= this.life) return false; },
            draw(c) { const a = 1 - this.t / this.life; c.fillStyle = rgba(X.col, 0.6 * a); c.beginPath(); c.moveTo(this.x - s * 60, g); c.quadraticCurveTo(this.x, g - 90 * a, this.x + s * 20, g); c.fill(); } });
          S_.K.shake(14); Sfx.boom(1); S_.K.fx.burst(x, g, X.col, 20, 500, { kind: 'drop', add: false, g: 1200 });
        }
      },
    },
    {
      id: 'whale_fall', name: 'Whale Fall', pose: 'summon', windup: 0.5, active: 0.2, recover: 0.4,
      dmg: 38, knock: 1000, lift: 1.1,
      desc: 'The Sky Whale descends on your aim from the clouds. Its landing flattens a huge area and leaves foes floating in its wake.',
      svg: `<path d="M2 10c5-6 13-6 17 0 1-2 2-3 3-3 0 2 0 4-1 6 1 2 1 4 1 6-1 0-2-1-3-3-4 6-12 6-17 0z" ${IF}/><circle cx="7" cy="11" r="1" ${ID}/>`,
      cast(f, mv, act, X) {
        const x = clamp(act.tx, 160, W - 160), g = KA.ground(x, act.ty) ?? act.ty;
        S_.K.tint('#1a1840', 0.3, 1.6);
        Sfx.rift();
        S_.add({ layer: 'front', life: 1.5, owner: f,
          update() {
            if (this.t >= 0.9 && !this.hit) {
              this.hit = true;
              for (const t of S_.foesIn(f, x, g - 100, 380)) { S_.hitOne(f, t, X.o({ dirX: Math.sign(t.center().x - x) || 1, dirY: -1 })); }
              S_.K.shake(24); Sfx.boom(1.8); S_.K.fx.ring(x, g, X.col, 420, 0.6, 16); S_.K.fx.burst(x, g, X.col, 40, 700, { kind: 'drop', add: false, g: 1200 });
            }
            if (this.t >= this.life) return false;
          },
          draw(c) {
            const u = clamp(this.t / 0.9, 0, 1), y = lerp(-400, g - 120, u * u), a = this.t > 0.9 ? 1 - (this.t - 0.9) / 0.6 : 1;
            S_.ring(c, x, g, 380 * (1 - u * 0.3), rgba(X.col, 0.5), 3, (1 - u) * 0.8 + 0.2);
            c.globalAlpha = a; c.save(); c.translate(x, y); c.rotate(Math.PI / 2 * 0.15);
            c.fillStyle = rgba(X.deep, 0.85); c.beginPath(); c.ellipse(0, 0, 330, 120, 0, 0, TAU); c.fill();
            c.fillStyle = rgba(X.col, 0.6); c.beginPath(); c.ellipse(20, 40, 260, 60, 0, 0, Math.PI); c.fill();
            c.fillStyle = rgba(X.deep, 0.85); c.beginPath(); c.moveTo(-300, 0); c.lineTo(-440, -90); c.lineTo(-400, 0); c.lineTo(-440, 90); c.fill();
            c.fillStyle = '#fff'; c.beginPath(); c.arc(220, -20, 10, 0, TAU); c.fill();
            c.restore(); c.globalAlpha = 1;
          } });
      },
    },
  ],
});

/* ================================================================ BAT */
function sonarMark(t, n = 1) { t.sonar = Math.min(5, (t.sonarT > 0 ? t.sonar || 0 : 0) + n); t.sonarT = 6; }
KIT('echo', {
  blurb: 'The cave-singer that sees with sound. Its pings mark foes, its echoes blow the marks apart and its screech silences spells. Unleash: the whole Colony takes wing.',
  moves: [
    {
      id: 'sonar_ping', name: 'Sonar Ping', pose: 'cast', poses: ['cast', 'cast', 'roar'],
      desc: 'Quick rings of sound that pierce and Mark each foe they pass (up to five Marks). The third ping is wide and Marks twice.',
      cd: 0.28, windup: 0.05, active: 0.06, recover: 0.12, speed: 1150, dmg: 4.5, knock: 140, lift: 0.1, gain: 7,
      svg: `<circle cx="5" cy="12" r="2" ${IF}/><path d="M9 8a6 6 0 0 1 0 8M13 5a10 10 0 0 1 0 14M17 3a13 13 0 0 1 0 18" ${IS}/>`,
      cast(f, mv, act, X) {
        const h = f.hand(), fin = act.comboStep === 2;
        Sfx.telegraph();
        S_.bolt(f, {
          x: h.x, y: h.y, vx: Math.cos(f.aim) * 1150, vy: Math.sin(f.aim) * 1150, r: fin ? 30 : 16, life: 0.6, pierce: true, ghost: true, hit: X.o({}),
          onHit(p, t) { sonarMark(t, fin ? 2 : 1); },
          draw(c, p) { const ang = Math.atan2(p.vy, p.vx); for (let i = 0; i < 3; i++) { c.strokeStyle = rgba(i ? X.col : '#ffffff', 0.8 - i * 0.2); c.lineWidth = 2.5; c.beginPath(); c.arc(p.x - Math.cos(ang) * i * 10, p.y - Math.sin(ang) * i * 10, p.r - i * 3, ang - 0.9, ang + 0.9); c.stroke(); } },
        });
      },
    },
    {
      id: 'echo_burst', name: 'Echo Burst', pose: 'roar', cost: 25, cd: 4, windup: 0.12, active: 0.08, recover: 0.2,
      dmg: 6, knock: 380, lift: 0.5, ai: { min: 0, max: 900 },
      desc: 'Every Marked foe anywhere is hit by its own echo, harder for each Mark it carries. With no Marks out, a shockwave bursts around you.',
      svg: `<circle cx="12" cy="12" r="3" ${IF}/><circle cx="12" cy="12" r="7" ${IS}/><circle cx="12" cy="12" r="10.5" ${IS} stroke-dasharray="3 3"/>`,
      cast(f, mv, act, X) {
        let n = 0;
        for (const t of S_.foes(f)) {
          if (!(t.sonarT > 0) || !t.sonar) continue;
          n++;
          const st = t.sonar, c = t.center();
          t.sonar = 0; t.sonarT = 0;
          S_.hitOne(f, t, X.o({ dmg: mv.dmg + st * 5, knock: 300 + st * 90, lift: 0.4 + st * 0.08, dirY: -0.6, brk: 1 + st * 0.3 }));
          S_.vfx({ life: 0.4, draw(cc, e, u) { for (let i = 0; i < st; i++) S_.ring(cc, c.x, c.y, 20 + u * (60 + i * 25), X.col, 3, 1 - u); } });
        }
        Sfx.boom(0.5 + n * 0.1);
        if (!n) { const c = f.center(); S_.hitCircle(f, c.x, c.y, 140, X.o({ away: true }), new Set()); S_.K.fx.ring(c.x, c.y, X.col, 150, 0.35, 6); }
      },
    },
    {
      id: 'screech', name: 'Screech', pose: 'roar', cost: 30, cd: 7, windup: 0.14, active: 0.1, recover: 0.2,
      dmg: 8, knock: 300, lift: 0.2, ai: { min: 0, max: 320 },
      desc: 'A piercing screech in front of you. It stuns every foe it reaches, Marks them and shatters any projectile in the air there.',
      svg: `<path d="M3 9h3l4-4v14l-4-4H3z" ${IF}/><path d="M14 8l6-3M14 12h7M14 16l6 3" ${IS}/>`,
      cast(f, mv, act, X) {
        const n = f.pts[P.HEAD], ang = f.aim;
        Sfx.beam(); S_.K.shake(5);
        for (let d = 60; d <= 300; d += 60) S_.eraseBolts(f.team, n.x + Math.cos(ang) * d, n.y + Math.sin(ang) * d, 40 + d * 0.4);
        const got = KA.cone(f, n.x, n.y, ang, 320, 0.48, X.o({ st: { shock: 0.9 } }), new Set());
        for (const t of got) sonarMark(t, 1);
        S_.vfx({ life: 0.45, draw(c, e, u) { KA.drawCone(c, n.x, n.y, ang, 320, 0.48, X.col, (1 - u) * 0.7); for (let i = 0; i < 5; i++) { const r = 30 + ((u * 2 + i * 0.2) % 1) * 300; c.strokeStyle = rgba('#ffffff', 1 - u); c.lineWidth = 2; c.beginPath(); c.arc(n.x, n.y, r, ang - 0.48, ang + 0.48); c.stroke(); } } });
      },
    },
    {
      id: 'colony', name: 'Colony', pose: 'summon', windup: 0.45, active: 0.2, recover: 0.4,
      dmg: 4, knock: 120, lift: 0.2,
      desc: 'A colony of hundreds of bats pours across the arena for three seconds, biting every foe again and again, draining them and stacking Marks.',
      svg: `<path d="M12 10 4 6 6 12 2 12 8 16h8l6-4h-4l2-6z" ${IF}/>`,
      cast(f, mv, act, X) {
        S_.K.tint('#120a10', 0.4, 3);
        const bats = Array.from({ length: 120 }, (_, i) => ({ x: (f.facing > 0 ? -100 : W + 100) - f.facing * rand(0, 900), y: rand(60, H - 120), sp: rand(700, 1100), ph: rand(0, 6), sz: rand(8, 16) }));
        S_.add({ layer: 'front', life: 3, owner: f, tick: new Map(),
          update(dt) {
            for (const b of bats) { b.x += f.facing * b.sp * dt; b.y += Math.sin(this.t * 4 + b.ph) * 60 * dt; if (f.facing > 0 && b.x > W + 120) b.x = -120; if (f.facing < 0 && b.x < -120) b.x = W + 120; }
            for (const t of S_.foes(f)) {
              const last = this.tick.get(t) || -9;
              if (S_.K.time() - last < 0.3) continue;
              this.tick.set(t, S_.K.time());
              S_.hitOne(f, t, X.o({ quiet: true, dirX: f.facing, dirY: -0.3, st: { leech: 0.5 } }));
              sonarMark(t, 1);
            }
            if (this.t >= this.life) return false;
          },
          draw(c) { const a = Math.min(1, this.t * 4, (this.life - this.t) * 3); c.globalAlpha = a; for (const b of bats) KA.bat(c, b.x, b.y, b.sz, '#1a1018', this.t, b.ph); c.globalAlpha = 1; } });
      },
    },
  ],
});

/* ================================================================ DRAGON */
KIT('dragon', {
  blurb: 'The eldest of spirits. Rends with dragon claws, breathes a torrent of fire and beats wings that hurl foes away. Unleash: the Elder Wyrm darkens the sky with falling fire.',
  moves: [
    {
      id: 'dragon_claw', name: 'Dragon Claw', melee: true, pose: 'rake', poses: ['rake', 'rake', 'spin'],
      desc: 'Two heavy claw rakes, then a spinning tail lash that sweeps both sides and burns.',
      cd: 0.36, windup: 0.08, active: 0.12, recover: 0.14, reach: 78, dmg: 9, knock: 320, lift: 0.25, gain: 7,
      svg: `<path d="M5 20c0-6 2-11 6-14M10 21c0-6 2-10 6-13M15 21c1-5 3-8 6-10" ${IS} stroke-width="2.8"/>`,
      cast(f, mv, act, X) {
        const fin = act.comboStep === 2, a = f.aim, k = f.facing;
        Sfx.swing('dragon', fin);
        if (!fin) { S_.swipe(f, { a0: a - k * 1.0, a1: a + k * 0.7, reach: 78, r: 26, dur: 0.12, hit: X.o({}), draw: (c, e) => S_.drawClaws(c, e, X.col, 3, 10) }); return; }
        const set = new Set();
        S_.vfx({ life: 0.32, step(e) { const c = f.center(); const ang = e.t / 0.32 * TAU * k + Math.PI * (k > 0 ? 1 : 0); e.ang = ang; e.cx = c.x; e.cy = c.y + 20; S_.hitSeg(f, c.x, c.y + 20, c.x + Math.cos(ang) * 130, c.y + 20 + Math.sin(ang) * 50, 26, X.o({ dmg: mv.dmg * 1.7, knock: 640, lift: 0.5, dirX: Math.sign(Math.cos(ang)) || k, st: { burn: { dps: 4, dur: 2 } } }), set); },
          draw(c, e) { if (e.ang == null) return; S_.limb(c, e.cx, e.cy, e.cx + Math.cos(e.ang) * 130, e.cy + Math.sin(e.ang) * 50, 18, 4, X.deep, 10, e.t * 10); S_.glow(c, X.col, e.cx + Math.cos(e.ang) * 120, e.cy + Math.sin(e.ang) * 46, 40, 0.6); } });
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
      id: 'wing_burst', name: 'Wing Burst', pose: 'rise', cost: 30, cd: 6, windup: 0.12, active: 0.1, recover: 0.2,
      dmg: 12, knock: 760, lift: 0.4, ai: { min: 0, max: 240, hurt: 0.9 },
      desc: 'Beat your dragon wings once and take off. The gust hurls nearby foes away, burning them and scattering their projectiles.',
      svg: `<path d="M12 18c-2-6-6-10-10-11 2 4 3 8 3 11 2-2 5-2 7 0zM12 18c2-6 6-10 10-11-2 4-3 8-3 11-2-2-5-2-7 0z" ${IF}/><path d="M12 18v4" ${IS}/>`,
      cast(f, mv, act, X) {
        const c = f.center();
        S_.leap(f, f.root.vx * 0.5, -950);
        S_.eraseBolts(f.team, c.x, c.y, 200);
        S_.hitCircle(f, c.x, c.y + 20, 170, X.o({ away: true, st: { burn: { dps: 4, dur: 2 } } }), new Set());
        Sfx.whoosh(); S_.K.shake(8);
        S_.vfx({ life: 0.5, draw(cc, e, u) { KA.wings(cc, f, X.col, e.t, 1.6); S_.ring(cc, c.x, c.y + 20, 40 + u * 160, X.deep, 6 * (1 - u), 1 - u); } });
        S_.K.fx.burst(c.x, c.y + 40, X.deep, 18, 420, { kind: 'flame' });
      },
    },
    {
      id: 'elder_wyrm', name: 'Elder Wyrm', pose: 'roar', windup: 0.55, active: 0.2, recover: 0.4,
      dmg: 18, knock: 600, lift: 0.8,
      desc: 'The Elder Wyrm crosses the sky and rains ten meteors of dragonfire on your foes. The ground they strike keeps burning.',
      svg: `<path d="M2 8c4 0 6 2 8 4 2-3 6-5 12-4-4 1-6 3-7 6-2-1-5-1-7 1 0-3-2-5-6-7z" ${IF}/><circle cx="7" cy="19" r="2" ${IF}/><circle cx="15" cy="20" r="1.6" ${IF}/>`,
      cast(f, mv, act, X) {
        S_.K.tint('#3a0c06', 0.35, 3);
        const dir = f.facing;
        S_.add({ layer: 'back', life: 2.6, owner: f, update() { if (this.t >= this.life) return false; },
          draw(c) {
            const x = (dir > 0 ? -400 : W + 400) + dir * this.t * 950, y = 110 + Math.sin(this.t * 3) * 20;
            c.globalAlpha = 0.75;
            S_.limb(c, x, y, x - dir * 520, y + 40, 70, 10, X.deep, 40, this.t * 4);
            KA.bird(c, x, y, dir, 260, X.deep, this.t, 'fire');
            c.globalAlpha = 1;
          } });
        for (let i = 0; i < 10; i++) S_.after(0.3 + i * 0.2, () => {
          const fs = S_.foes(f), t = fs.length ? fs[i % fs.length] : null;
          const tx = t ? t.center().x + rand(-30, 30) : rand(100, W - 100), sx = tx - dir * 260;
          S_.bolt(f, { x: sx, y: -60, vx: dir * 380, vy: 1300, r: 20, life: 2, hit: X.o({ st: { burn: { dps: 5, dur: 2.5 } } }), reflectable: false,
            draw(c, p) { S_.trail(c, p, X.deep, 22, 0.5); S_.glow(c, X.col, p.x, p.y, 60, 0.8); c.fillStyle = '#ffe08a'; c.beginPath(); c.arc(p.x, p.y, 12, 0, TAU); c.fill(); },
            onEnd(p, x, y) {
              S_.hitCircle(f, x, y - 30, 90, X.o({ away: true, st: { burn: { dps: 5, dur: 2.5 } } }), new Set());
              S_.K.shake(8); Sfx.boom(0.6); S_.K.fx.burst(x, y, X.col, 16, 380, { kind: 'flame' });
              S_.zone(f, { x, y, w: 120, h: 80, rect: true, life: 2, period: 0.4, hit: X.o({ dmg: 2, knock: 0, lift: 0.2, quiet: true, st: { burn: { dps: 4, dur: 1.5 } } }),
                draw(c, z) { const a = Math.min(1, (z.life - z.t) * 2); for (let k = 0; k < 4; k++) { c.fillStyle = rgba(k % 2 ? '#ffe08a' : X.deep, 0.6 * a); c.beginPath(); c.ellipse(z.x - 45 + k * 30, z.y - 12 - Math.abs(Math.sin(z.t * 8 + k)) * 14, 9, 18, 0, 0, TAU); c.fill(); } } });
            } });
        });
      },
    },
  ],
});

/* ================================================================ SCORPION */
KIT('sand', {
  blurb: 'The desert\'s armoured stalker. Snaps with pincers, strikes from above with its venom tail and lays quicksand traps that swallow foes. Unleash: the Desert Tyrant.',
  moves: [
    {
      id: 'pincer_snap', name: 'Pincer Snap', melee: true, pose: 'thrust', poses: ['thrust', 'thrust', 'bite'],
      desc: 'Two quick pincer snaps, then a crushing grip that drags the foe in toward you and holds it a moment.',
      cd: 0.32, windup: 0.06, active: 0.1, recover: 0.12, reach: 74, dmg: 7.5, knock: 240, lift: 0.18, gain: 7,
      svg: `<path d="M4 5c5 0 8 3 8 7M4 5c0 4 3 6 6 6M20 5c-5 0-8 3-8 7M20 5c0 4-3 6-6 6M12 12v9" ${IS}/>`,
      cast(f, mv, act, X) {
        const fin = act.comboStep === 2;
        Sfx.swing('sand', fin);
        const set = new Set();
        S_.vfx({ life: 0.14, step(e) {
            const n = f.pts[P.NECK], R = 70 * f.s;
            e.x = n.x + Math.cos(f.aim) * R; e.y = n.y + 8 + Math.sin(f.aim) * R;
            if (e.t > 0.05) {
              const got = S_.hitCircle(f, e.x, e.y, 28, X.o(fin ? { dmg: mv.dmg * 1.4, knock: 60, lift: 0.05, st: { root: 0.6 }, dirX: -f.facing } : {}), set);
              if (fin) for (const t of got) { const c = f.center(); S_.pull(t, c.x + f.facing * 50, c.y, 900); }
            }
          },
          draw(c, e, u) { if (e.x == null) return; c.save(); c.translate(e.x, e.y); c.rotate(f.aim); const open = (1 - u) * 0.7; c.strokeStyle = X.deep; c.lineWidth = 7; c.lineCap = 'round'; for (const s of [-1, 1]) { c.beginPath(); c.arc(-10, 0, 22, s * (0.2 + open), s * (1.6 + open), s < 0); c.stroke(); } c.restore(); } });
      },
    },
    {
      id: 'stinger_strike', name: 'Stinger Strike', pose: 'stomp', cost: 30, cd: 5, windup: 0.18, active: 0.12, recover: 0.2,
      dmg: 15, knock: 420, lift: 0.3, ai: { min: 40, max: 200 },
      desc: 'Your tail arcs over your head and drives its stinger down in front of you, Poisoning the foe and sinking it into the ground.',
      svg: `<path d="M5 21c0-8 2-14 7-16 4-1 7 2 6 6" ${IS} stroke-width="2.6"/><path d="M18 11l-2 4 4-1z" ${IF}/>`,
      cast(f, mv, act, X) {
        const k = f.facing, base = f.pelvis, tx = f.root.x + k * 110, g = KA.ground(tx, f.root.y) ?? f.root.y;
        Sfx.swing('sand', true);
        S_.after(0.08, () => { S_.hitCircle(f, tx, g - 40, 58, X.o({ dirX: k * 0.3, dirY: 1, st: { poison: { dps: 5, dur: 4 }, sink: 1.5, root: 0.8 } }), new Set()); S_.K.shake(7); S_.K.fx.chunks(tx, g, '#d8b878', 8, 260, 5); });
        S_.vfx({ life: 0.4, draw(c, e, u) { const s = u < 0.3 ? easeOut(u / 0.3) : 1, a = 1 - Math.max(0, u - 0.6) / 0.4; c.globalAlpha = a; const b = f.pelvis; const hx = lerp(b.x - k * 30, tx, s), hy = lerp(b.y - 160, g - 30, s); S_.limb(c, b.x - k * 10, b.y, hx, hy, 16, 8, X.deep, 30 * (1 - s), 0); c.fillStyle = mixHex(X.deep, '#000', 0.2); c.beginPath(); c.moveTo(hx, hy + 22); c.lineTo(hx - 8, hy - 4); c.lineTo(hx + 8, hy - 4); c.fill(); c.globalAlpha = 1; } });
        void base;
      },
    },
    {
      id: 'dune_trap', name: 'Dune Trap', pose: 'summon', cost: 30, cd: 7, windup: 0.14, active: 0.08, recover: 0.2,
      dmg: 4, knock: 0, lift: 0, ai: { min: 80, max: 600, grounded: true },
      desc: 'Open a pit of quicksand on the ground at your aim for four seconds. Foes in it sink and are dragged to the centre; then it spits them out in a spray of sand spikes.',
      svg: `<path d="M2 16c4-3 16-3 20 0" ${IS}/><path d="M6 16c2 4 10 4 12 0M9 17c1 2 5 2 6 0" ${IS} stroke-width="1.6"/><path d="M12 4v7M9 8l3 3 3-3" ${IS}/>`,
      cast(f, mv, act, X) {
        const x = clamp(act.tx, 60, W - 60), g = KA.ground(x, act.ty - 40) ?? KA.ground(f.root.x, f.root.y) ?? f.root.y;
        Sfx.rumble();
        S_.zone(f, { x, y: g, r: 120, life: 4, period: 0.4,
          onTick(z, t) { S_.hitOne(f, t, X.o({ quiet: true, knock: 0, lift: 0, st: { sink: 0.6 }, brk: 1.2 })); t.slowT = Math.max(t.slowT || 0, 0.5); t.slowMul = 0.35; },
          step(z) { for (const t of S_.foesIn(f, z.x, z.y - 40, z.r)) if (Math.abs(t.root.y - z.y) < 40 && t.mode === 'active') t.root.vx = lerp(t.root.vx, (z.x - t.root.x) * 3, 0.2); },
          onEnd(z) { S_.hitCircle(f, z.x, z.y - 40, 130, X.o({ dmg: mv.dmg * 3, knock: 560, lift: 1.2, dirY: -1 }), new Set()); S_.K.shake(8); S_.vfx({ life: 0.5, draw(c, e, u) { c.globalAlpha = 1 - u; for (let i = -3; i <= 3; i++) KA.spike(c, z.x + i * 30, z.y + 4, (80 - Math.abs(i) * 14) * easeOut(Math.min(1, u * 5)), 22, '#d8b878', i * 4); c.globalAlpha = 1; } }); },
          draw(c, z) {
            const a = Math.min(1, z.t * 4, (z.life - z.t) * 3);
            c.save(); c.translate(z.x, z.y + 2); c.scale(1, 0.18);
            for (let i = 0; i < 5; i++) { c.strokeStyle = rgba(i % 2 ? '#d8b878' : X.deep, 0.6 * a); c.lineWidth = 10; c.beginPath(); c.arc(0, 0, 120 - i * 22, z.t * (2 + i) , z.t * (2 + i) + 4.5); c.stroke(); }
            c.fillStyle = rgba('#3a2a14', 0.5 * a); c.beginPath(); c.arc(0, 0, 30, 0, TAU); c.fill();
            c.restore();
          } });
      },
    },
    {
      id: 'desert_tyrant', name: 'Desert Tyrant', pose: 'summon', windup: 0.5, active: 0.2, recover: 0.4,
      dmg: 24, knock: 760, lift: 0.9,
      desc: 'A sandstorm buries the arena for four seconds, scouring and blinding every foe, while the giant tail of the Desert Tyrant stabs down three times.',
      svg: `<path d="M3 20c0-8 3-14 9-15 5-1 8 3 7 7" ${IS} stroke-width="2.6"/><path d="M19 12l-3 4 5-1z" ${IF}/><path d="M2 9h5M1 13h4M3 17h3" ${IS} stroke-width="1.4"/>`,
      cast(f, mv, act, X) {
        S_.K.tint('#c2902f', 0.3, 4);
        const grains = Array.from({ length: 140 }, () => ({ x: rand(0, W), y: rand(0, H), s: rand(0.6, 1.6) }));
        S_.add({ layer: 'front', life: 4, owner: f, acc: 0.2,
          update(dt) {
            for (const g of grains) { g.x += 900 * g.s * dt * f.facing; g.y += Math.sin(this.t * 3 + g.x * 0.01) * 40 * dt; if (g.x > W + 20) g.x = -20; if (g.x < -20) g.x = W + 20; }
            this.acc -= dt;
            if (this.acc <= 0) { this.acc = 0.45; for (const t of S_.foes(f)) S_.hitOne(f, t, X.o({ dmg: 2.5, knock: 80, lift: 0.1, quiet: true, dirX: f.facing, st: { confuse: 0.6, dazzle: 0.6 } })); }
            if (this.t >= this.life) return false;
          },
          draw(c) { const a = Math.min(1, this.t * 3, (this.life - this.t) * 2); c.fillStyle = rgba('#e8c88a', 0.7 * a); for (const g of grains) c.fillRect(g.x, g.y, 6 * g.s, 1.5 * g.s); } });
        for (let i = 0; i < 3; i++) S_.after(0.6 + i * 1.0, () => {
          const fs = S_.foes(f), t = fs.length ? fs[i % fs.length] : null;
          const tx = t ? t.center().x : act.tx, g = KA.ground(tx, t ? t.root.y : act.ty) ?? act.ty;
          Sfx.telegraph();
          S_.vfx({ life: 0.75, draw(c, e, u) {
            if (u < 0.45) { S_.ring(c, tx, g, 80, '#ff6b3d', 3, 0.5 + u); return; }
            const s = easeOut(Math.min(1, (u - 0.45) / 0.12)), a = 1 - Math.max(0, u - 0.8) / 0.2;
            c.globalAlpha = a; S_.limb(c, tx + f.facing * -500, -80, tx, lerp(-120, g - 30, s), 70, 24, X.deep, 30, 0);
            c.fillStyle = '#2a1a08'; c.beginPath(); c.moveTo(tx, lerp(-60, g + 10, s)); c.lineTo(tx - 20, lerp(-120, g - 50, s)); c.lineTo(tx + 20, lerp(-120, g - 50, s)); c.fill(); c.globalAlpha = 1;
          } });
          S_.after(0.42, () => { S_.hitCircle(f, tx, g - 40, 85, X.o({ away: true, st: { poison: { dps: 6, dur: 4 }, sink: 1.5 } }), new Set()); S_.K.shake(14); Sfx.boom(1); S_.K.fx.chunks(tx, g, '#d8b878', 16, 420, 7); });
        });
      },
    },
  ],
});
