'use strict';
/* =========================================================================
   Spirit kits, part 3: Raven, Sky Whale, Bat, Scorpion (Sun Lion, Tortoise
   and Dragon live in kits_e.js).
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
          draw(c, p) {
            // a night feather: a violet slipstream, an ink-black vane rimmed with starlight and a
            // bright shaft, shedding barbs; the great quill wears a dark halo
            const ang = Math.atan2(p.vy, p.vx), L = fin ? 48 : 30;
            S_.ribbon(c, p, X.deep, fin ? 14 : 9, 0.36);
            S_.ribbon(c, p, X.col, fin ? 4 : 2.5, 0.55);
            if (fin) S_.glow(c, X.deep, p.x, p.y, 40, 0.6);
            S_.feather(c, p.x, p.y, ang, L + 4, mixHex(X.col, '#ffffff', 0.2), 0.36);
            S_.feather(c, p.x, p.y, ang, L, '#120d1c', 0.32);
            c.save(); c.translate(p.x, p.y); c.rotate(ang);
            c.strokeStyle = mixHex(X.col, '#ffffff', 0.55); c.lineWidth = 1.6; c.beginPath(); c.moveTo(-L * 0.55, 0); c.lineTo(L * 0.52, 0); c.stroke();
            c.fillStyle = '#ffffff'; c.fillRect(L * 0.38, -1, 4, 2);
            c.restore();
            S_.shed(p, 0.035, () => S_.K.fx.add({ kind: 'spark', x: p.x, y: p.y, vx: -p.vx * 0.05 + rand(-30, 30), vy: rand(-30, 30), color: pick([X.col, '#2a1d40', '#ffffff']), size: rand(2, 3), life: 0.3, add: false, drag: 3 }));
          },
          onEnd(p, x, y) { S_.impact(x, y, X.col, fin, p); KA.scatter(x, y, '#1b1426', 4, 160); },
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
          draw(c, p) {
            // a gravity swell: a dark singularity with a bright event rim, stones caught in its
            // orbit, and translucent crescents of bent space rolling out ahead of it
            const ang = Math.atan2(p.vy, p.vx), a = Math.max(0, 1 - p.age / 0.8);
            c.save(); c.globalAlpha *= a;
            for (let i = 0; i < 3; i++) {
              const ox = p.x - Math.cos(ang) * i * 13, oy = p.y - Math.sin(ang) * i * 13, R = p.r + i * 5;
              c.globalAlpha = a * (0.42 - i * 0.1); c.fillStyle = i ? X.col : '#ffffff';
              c.beginPath(); c.arc(ox, oy, R, ang - 1.05, ang + 1.05); c.arc(ox - Math.cos(ang) * 5, oy - Math.sin(ang) * 5, R - 2, ang + 1.0, ang - 1.0, true); c.closePath(); c.fill();
            }
            c.globalAlpha = a;
            S_.glow(c, X.col, p.x, p.y, p.r * 1.4, 0.5);
            c.globalAlpha = a;
            c.fillStyle = X.deep; c.beginPath(); c.arc(p.x, p.y, p.r * 0.36, 0, TAU); c.fill();
            c.fillStyle = '#0c0820'; c.beginPath(); c.arc(p.x, p.y, p.r * 0.24, 0, TAU); c.fill();
            c.strokeStyle = mixHex(X.col, '#ffffff', 0.5); c.lineWidth = 1.6; c.beginPath(); c.arc(p.x, p.y, p.r * 0.36, 0, TAU); c.stroke();
            for (let i = 0; i < 3; i++) { const q = p.age * 9 + i * TAU / 3, rr = p.r * 0.7; c.fillStyle = i ? '#8e82b8' : '#c9c0ee'; c.fillRect(p.x + Math.cos(q) * rr - 2, p.y + Math.sin(q) * rr * 0.55 - 2, 4, 4); }
            c.restore();
          },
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
      cd: 0.28, windup: 0.05, active: 0.06, recover: 0.12, speed: 1150, dmg: 5, knock: 140, lift: 0.1, gain: 7,
      svg: `<circle cx="5" cy="12" r="2" ${IF}/><path d="M9 8a6 6 0 0 1 0 8M13 5a10 10 0 0 1 0 14M17 3a13 13 0 0 1 0 18" ${IS}/>`,
      cast(f, mv, act, X) {
        const h = f.hand(), fin = act.comboStep === 2;
        Sfx.telegraph();
        S_.bolt(f, {
          x: h.x, y: h.y, vx: Math.cos(f.aim) * 1150, vy: Math.sin(f.aim) * 1150, r: fin ? 30 : 16, life: 0.6, pierce: true, ghost: true, hit: X.o({}),
          onHit(p, t) { sonarMark(t, fin ? 2 : 1); },
          draw(c, p) {
            // a sonar ping: a bright leading wavefront and echoes behind it as translucent
            // crescents, each opening wider the further it has travelled
            const ang = Math.atan2(p.vy, p.vx), open = 0.7 + Math.min(0.5, p.age * 1.2);
            for (let i = 3; i >= 0; i--) {
              const ox = p.x - Math.cos(ang) * i * 11, oy = p.y - Math.sin(ang) * i * 11, R = p.r - i * 2.5;
              c.save(); c.globalAlpha *= i ? 0.42 - i * 0.09 : 1; c.fillStyle = i ? X.col : '#ffffff';
              c.beginPath(); c.arc(ox, oy, R, ang - open, ang + open); c.arc(ox - Math.cos(ang) * 3.5, oy - Math.sin(ang) * 3.5, R - 1, ang + open - 0.05, ang - open + 0.05, true); c.closePath(); c.fill(); c.restore();
            }
            S_.glow(c, X.col, p.x, p.y, p.r * 1.3, 0.35);
          },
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
      desc: 'The Colony takes wing as one hunting swarm: it dives from foe to foe, biting, draining and Marking everything it engulfs, then bursts apart in a sonic blast that detonates every Mark.',
      svg: `<path d="M12 10 4 6 6 12 2 12 8 16h8l6-4h-4l2-6z" ${IF}/>`,
      cast(f, mv, act, X) {
        S_.K.tint('#120a10', 0.4, 2.6);
        const c0 = f.center();
        const sw = { x: c0.x, y: c0.y - 40, vx: f.facing * 400, vy: -200, tgt: null, hop: 0 };
        const bats = Array.from({ length: 90 }, (_, i) => ({ a: i / 90 * TAU * 7, r: 30 + (i * 37 % 100), sp: 3 + (i % 5) * 0.6, ph: i * 0.7, sz: 7 + (i % 4) * 2, x: c0.x, y: c0.y }));
        const life = 2.4;
        S_.add({ layer: 'front', life, owner: f, tick: new Map(),
          update(dt) {
            // the swarm hops to a new prey every 0.55 s (nearest unvisited first)
            this.hopT = (this.hopT || 0) - dt;
            if (this.hopT <= 0 || !sw.tgt || !sw.tgt.alive) { this.hopT = 0.55; const fs = S_.foes(f).sort((a, b) => (this.tick.has(a) ? 1 : 0) - (this.tick.has(b) ? 1 : 0) || dist(a.center().x, a.center().y, sw.x, sw.y) - dist(b.center().x, b.center().y, sw.x, sw.y)); sw.tgt = fs[0] || null; }
            const tc = sw.tgt ? sw.tgt.center() : { x: act.tx, y: act.ty };
            sw.vx += ((tc.x - sw.x) * 14 - sw.vx * 3.2) * dt; sw.vy += ((tc.y - sw.y) * 14 - sw.vy * 3.2) * dt;
            sw.x += sw.vx * dt; sw.y += sw.vy * dt;
            const R = this.t > life - 0.3 ? 1 + (this.t - (life - 0.3)) / 0.3 * 3 : 1;
            for (const b of bats) { b.a += b.sp * dt; const tx = sw.x + Math.cos(b.a) * b.r * R, ty = sw.y + Math.sin(b.a * 1.3 + b.ph) * b.r * 0.6 * R; b.x += (tx - b.x) * Math.min(1, dt * 10); b.y += (ty - b.y) * Math.min(1, dt * 10); }
            for (const t of S_.foesIn(f, sw.x, sw.y, 150)) {
              const last = this.tick.get(t) || -9;
              if (S_.K.time() - last < 0.2) continue;
              this.tick.set(t, S_.K.time());
              const tcc = t.center();
              S_.hitOne(f, t, X.o({ quiet: true, dirX: Math.sign(sw.vx) || f.facing, dirY: -0.3, st: { leech: 0.5 } }));
              sonarMark(t, 1);
              S_.K.fx.burst(tcc.x, tcc.y, '#ff5a7a', 3, 160);
            }
            if (this.t >= this.life) {
              // sonic burst: every Marked foe on the field takes a blast per Mark
              S_.K.fx.ring(sw.x, sw.y, X.col, 260, 0.45, 8); S_.K.fx.ring(sw.x, sw.y, '#ffffff', 150, 0.3, 4);
              for (const t of S_.foes(f)) { const n = t.sonarT > 0 ? t.sonar || 0 : 0; if (!n) continue; const q = t.center(); S_.hitOne(f, t, X.o({ dmg: 4 + n * 4, knock: 300 + n * 70, lift: 0.6, dirX: Math.sign(q.x - sw.x) || 1, dirY: -0.5 })); t.sonar = 0; S_.K.fx.ring(q.x, q.y, X.col, 60 + n * 14, 0.35, 5); }
              S_.K.shake(10); Sfx.boom(0.7);
              return false;
            }
          },
          draw(c) { const a = Math.min(1, this.t * 4, (this.life - this.t) * 6 + 0.3); S_.glow(c, '#ff2a55', sw.x, sw.y, 170, 0.22 * a); c.globalAlpha = a; for (const b of bats) KA.bat(c, b.x, b.y, b.sz, '#1a1018', this.t, b.ph); c.globalAlpha = 1; } });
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
      desc: 'A sandstorm scours and blinds every foe while the Desert Tyrant hunts: four tail stabs whose shadow tracks their prey until the moment it falls, the last one a huge venom-flooding crush.',
      svg: `<path d="M3 20c0-8 3-14 9-15 5-1 8 3 7 7" ${IS} stroke-width="2.6"/><path d="M19 12l-3 4 5-1z" ${IF}/><path d="M2 9h5M1 13h4M3 17h3" ${IS} stroke-width="1.4"/>`,
      cast(f, mv, act, X) {
        S_.K.tint('#c2902f', 0.3, 3.2);
        const grains = Array.from({ length: 140 }, () => ({ x: rand(0, W), y: rand(0, H), s: rand(0.6, 1.6) }));
        S_.add({ layer: 'front', life: 3.1, owner: f, acc: 0.2,
          update(dt) {
            for (const g of grains) { g.x += 900 * g.s * dt * f.facing; g.y += Math.sin(this.t * 3 + g.x * 0.01) * 40 * dt; if (g.x > W + 20) g.x = -20; if (g.x < -20) g.x = W + 20; }
            this.acc -= dt;
            if (this.acc <= 0) { this.acc = 0.45; for (const t of S_.foes(f)) S_.hitOne(f, t, X.o({ dmg: 2.5, knock: 80, lift: 0.1, quiet: true, dirX: f.facing, st: { confuse: 0.6, dazzle: 0.6 } })); }
            if (this.t >= this.life) return false;
          },
          draw(c) { const a = Math.min(1, this.t * 3, (this.life - this.t) * 2); c.fillStyle = rgba('#e8c88a', 0.7 * a); for (const g of grains) c.fillRect(g.x, g.y, 6 * g.s, 1.5 * g.s); } });
        for (let i = 0; i < 4; i++) S_.after(0.45 + i * 0.62, () => {
          const big = i === 3, fs = S_.foes(f).sort((a, b) => Math.abs(a.center().x - act.tx) - Math.abs(b.center().x - act.tx));
          const t = fs.length ? fs[i % fs.length] : null;
          // the shadow follows its prey for 0.32 s, then locks: step out at the last moment or eat it
          const mark = { x: t ? t.center().x : act.tx, g: 0, lock: false };
          mark.g = KA.ground(mark.x, t ? t.root.y : act.ty) ?? act.ty;
          const R = big ? 135 : 85;
          Sfx.telegraph();
          S_.add({ layer: 'back', life: 0.32, owner: f, update(dt) { if (t && t.alive && !t.gone) { const q = t.center(); mark.x += (q.x - mark.x) * Math.min(1, dt * 12); mark.g = KA.ground(mark.x, t.root.y) ?? mark.g; } if (this.t >= this.life) return false; }, draw() {} });
          S_.vfx({ life: 0.75, draw(c, e, u) {
            const tx = mark.x, g = mark.g;
            if (u < 0.45) { S_.ring(c, tx, g, R * (1.15 - u * 0.4), '#ff6b3d', 3, 0.5 + u); c.fillStyle = 'rgba(40,20,5,' + (0.25 + u * 0.4) + ')'; c.beginPath(); c.ellipse(tx, g, R * 0.7, R * 0.18, 0, 0, TAU); c.fill(); return; }
            const s = easeOut(Math.min(1, (u - 0.45) / 0.12)), a = 1 - Math.max(0, u - 0.8) / 0.2, w = big ? 1.5 : 1;
            c.globalAlpha = a; S_.limb(c, tx + f.facing * -500, -80, tx, lerp(-120, g - 30, s), 70 * w, 24 * w, X.deep, 30 * w, 0);
            c.fillStyle = '#2a1a08'; c.beginPath(); c.moveTo(tx, lerp(-60, g + 10, s)); c.lineTo(tx - 20 * w, lerp(-120, g - 50 * w, s)); c.lineTo(tx + 20 * w, lerp(-120, g - 50 * w, s)); c.fill(); c.globalAlpha = 1;
          } });
          S_.after(0.42, () => {
            const tx = mark.x, g = mark.g;
            S_.hitCircle(f, tx, g - 40, R, X.o(big ? { dmg: 34, knock: 900, lift: 1, away: true, st: { poison: { dps: 8, dur: 4 }, sink: 1.5 } } : { away: true, st: { poison: { dps: 6, dur: 4 }, sink: 1.5 } }), new Set());
            S_.K.shake(big ? 20 : 14); Sfx.boom(big ? 1.4 : 1); S_.K.fx.chunks(tx, g, '#d8b878', big ? 26 : 16, 420, 7);
            if (big) { S_.K.fx.ring(tx, g - 20, '#ffcf6a', 220, 0.45, 9); S_.K.fx.ring(tx, g - 20, '#7ac943', 160, 0.6, 5); }
          });
        });
      },
    },
  ],
});
