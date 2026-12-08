'use strict';
/* =========================================================================
   Spirit kits, part 4: Chameleon, Moth, Bloodhound, Moon Hare, Frog,
   Panther, Scarab, Owl.
   ========================================================================= */

Object.assign(KA, {
  // a sticky tongue from a to b with a round tip
  tongue(c, ax, ay, bx, by, col, w = 7) {
    c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round';
    const mx = (ax + bx) / 2, my = (ay + by) / 2 - 18;
    c.beginPath(); c.moveTo(ax, ay); c.quadraticCurveTo(mx, my, bx, by); c.stroke();
    c.fillStyle = mixHex(col, '#ffffff', 0.2); c.beginPath(); c.arc(bx, by, w * 1.3, 0, TAU); c.fill();
  },
  // a person-shaped light silhouette (afterimages, prism copies)
  ghost(c, x, y, s, col, a, dir = 1) {
    c.globalAlpha = a; c.strokeStyle = col; c.lineWidth = 9 * s; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x, y - 78 * s); c.lineTo(x, y - 34 * s); c.lineTo(x - 12 * s, y); c.moveTo(x, y - 34 * s); c.lineTo(x + 12 * s, y);
    c.moveTo(x, y - 70 * s); c.lineTo(x + dir * 22 * s, y - 52 * s); c.stroke();
    c.fillStyle = col; c.beginPath(); c.arc(x, y - 92 * s, 12 * s, 0, TAU); c.fill(); c.globalAlpha = 1;
  },
  coin(c, x, y, r, rot) {
    const w = Math.abs(Math.cos(rot)) * r + 1;
    c.fillStyle = '#ffd34d'; c.beginPath(); c.ellipse(x, y, w, r, 0, 0, TAU); c.fill();
    c.strokeStyle = '#b07a10'; c.lineWidth = 1.5; c.stroke();
  },
  clockHand(c, x, y, ang, len, col, w = 8) {
    c.save(); c.translate(x, y); c.rotate(ang);
    c.fillStyle = col; c.beginPath(); c.moveTo(-10, 0); c.lineTo(len * 0.7, -w / 2); c.lineTo(len, 0); c.lineTo(len * 0.7, w / 2); c.closePath(); c.fill();
    c.beginPath(); c.arc(len * 0.55, 0, w * 0.9, 0, TAU); c.fill();
    c.restore();
  },
  gild(t, d) { const k = t.kind === 'boss' ? 0.4 : t.kind === 'brute' ? 0.7 : 1; t.status.gilded = Math.max(t.status.gilded, d * k); t.status.freeze = Math.max(t.status.freeze, d * k); t.action = null; },
});

/* ================================================================ CHAMELEON */
KIT('smoke', {
  blurb: 'The ambusher you never see coming. Lashes out with a sticky tongue, fades from sight and splashes foes with blinding colour that leaves them Exposed. Unleash: Prism Ambush.',
  moves: [
    {
      id: 'tongue_lash', name: 'Tongue Lash', melee: true, pose: 'thrust', poses: ['thrust', 'thrust', 'whip'],
      desc: 'Two long-reaching tongue strikes, then a lash that sticks to the foe and yanks it to you. Striking from Vanish deals double damage.',
      cd: 0.34, windup: 0.06, active: 0.12, recover: 0.14, reach: 130, dmg: 6.5, knock: 220, lift: 0.15, gain: 7,
      svg: `<path d="M3 12c4-4 8-4 11 0s5 4 7 1" ${IS} stroke-width="2.8"/><circle cx="20" cy="13" r="2.4" ${IF}/>`,
      cast(f, mv, act, X) {
        const fin = act.comboStep === 2;
        const amb = f.ambushT > 0; if (amb) { f.ambushT = 0; f.vanish = 0; }
        const mul = amb ? 2 : 1;
        Sfx.swing('smoke', fin);
        const set = new Set();
        S_.vfx({ life: 0.2, step(e) {
            const n = f.pts[P.HEAD], u = e.t / 0.2, ext = u < 0.5 ? easeOut(u * 2) : 1 - (u - 0.5) * 2;
            const R = 140 * ext;
            e.ax = n.x; e.ay = n.y + 6; e.bx = n.x + Math.cos(f.aim) * R; e.by = n.y + 6 + Math.sin(f.aim) * R;
            const got = S_.hitSeg(f, e.ax, e.ay, e.bx, e.by, 16, X.o(fin ? { dmg: mv.dmg * 1.3 * mul, knock: 80, lift: 0.1, dirX: -f.facing } : { dmg: mv.dmg * mul, st: amb ? { shock: 0.6 } : {} }), set);
            if (fin) for (const t of got) { e.stuck = t; }
            if (e.stuck && e.stuck.alive) { const c = f.center(); S_.pull(e.stuck, c.x + f.facing * 46, c.y, 1300); }
          },
          draw(c, e) { if (e.ax == null) return; KA.tongue(c, e.ax, e.ay, e.stuck && e.stuck.alive ? e.stuck.center().x : e.bx, e.stuck && e.stuck.alive ? e.stuck.center().y : e.by, '#ff7aa8', fin ? 8 : 6); } });
      },
    },
    {
      id: 'vanish', name: 'Vanish', pose: 'pray', cost: 25, cd: 8, windup: 0.06, active: 0.08, recover: 0.1,
      dmg: 0, knock: 0, lift: 0, ai: { hurt: 0.7, max: 900 },
      desc: 'Blend into your surroundings for four seconds: foes lose track of you and you move faster. Your next Tongue Lash deals double damage and stuns.',
      svg: `<path d="M4 16c0-5 4-9 9-9 4 0 7 3 7 6s-3 4-5 4H9" ${IS} stroke-dasharray="3 2"/><circle cx="15" cy="11" r="1.6" ${IF}/>`,
      cast(f, mv, act, X) {
        f.vanish = 4; f.ambushT = 4; S_.speedBuff(f, 1.35, 4);
        const c = f.center(); S_.K.fx.burst(c.x, c.y, X.col, 18, 260, { kind: 'smoke', add: false });
        Sfx.blink();
      },
    },
    {
      id: 'color_burst', name: 'Color Burst', pose: 'lob', cost: 30, cd: 6, windup: 0.12, active: 0.06, recover: 0.2,
      dmg: 8, knock: 340, lift: 0.4, ai: { min: 120, max: 600 },
      desc: 'Throw a pod of pigment that bursts into a rainbow splash. Foes caught in it are Confused and Exposed, taking 20% more damage for five seconds.',
      svg: `<circle cx="9" cy="10" r="4" ${IF}/><circle cx="16" cy="9" r="3" ${IF} opacity=".7"/><circle cx="14" cy="16" r="3.5" ${IF} opacity=".5"/><circle cx="6" cy="17" r="2" ${IF}/>`,
      cast(f, mv, act, X) {
        const h = f.hand(), cols = ['#ff5a7a', '#ffd34d', '#5affb0', '#5ab4ff', '#c07aff'];
        Sfx.cast('smoke');
        S_.bolt(f, {
          x: h.x, y: h.y, vx: clamp((act.tx - h.x) * 1.5, -950, 950), vy: -460 + (act.ty - h.y) * 0.6, grav: 1400, r: 12, life: 2, hit: X.o({}),
          draw(c, p) { c.fillStyle = cols[Math.floor(p.age * 12) % 5]; c.beginPath(); c.arc(p.x, p.y, 11, 0, TAU); c.fill(); },
          onEnd(p, x, y) {
            for (const t of S_.hitCircle(f, x, y - 30, 120, X.o({ away: true, st: { confuse: 2 } }), new Set())) t.exposed = Math.max(t.exposed || 0, 5);
            Sfx.splash();
            const blobs = Array.from({ length: 16 }, () => ({ dx: rand(-120, 120), dy: rand(-110, 30), r: rand(10, 30), c: pick(cols) }));
            S_.vfx({ life: 1.2, draw(c, e, u) { const a = 1 - Math.max(0, u - 0.4) / 0.6; for (const b of blobs) { c.fillStyle = rgba(b.c, 0.75 * a); c.beginPath(); c.arc(x + b.dx * easeOut(Math.min(1, u * 5)), y - 30 + b.dy * easeOut(Math.min(1, u * 5)), b.r, 0, TAU); c.fill(); } } });
          },
        });
      },
    },
    {
      id: 'prism_ambush', name: 'Prism Ambush', pose: 'whip', windup: 0.45, active: 0.2, recover: 0.4,
      dmg: 16, knock: 520, lift: 0.6,
      desc: 'Five prism copies of you appear beside your foes and lash out together, Exposing them. You step out of the last one.',
      svg: `<path d="M12 3 21 20H3z" ${IS}/><path d="M12 3v17M7 12l10 0" ${IS} stroke-width="1.2"/>`,
      cast(f, mv, act, X) {
        const cols = ['#ff5a7a', '#ffd34d', '#5affb0', '#5ab4ff', '#c07aff'];
        const fs = S_.foes(f);
        const spots = [];
        for (let i = 0; i < 5; i++) { const t = fs.length ? fs[i % fs.length] : null; if (!t) break; const s = i % 2 ? 1 : -1; spots.push({ t, x: t.root.x - s * 120, y: t.root.y, dir: s, col: cols[i] }); }
        Sfx.portal();
        S_.vfx({ life: 1.1, draw(c, e, u) {
          for (const s of spots) {
            const a = u < 0.15 ? u / 0.15 : 1 - Math.max(0, u - 0.7) / 0.3;
            KA.ghost(c, s.x, s.y, 1, s.col, 0.7 * a, s.dir);
            if (u > 0.35 && u < 0.7 && s.t.alive) { const tc = s.t.center(); c.globalAlpha = a; KA.tongue(c, s.x + s.dir * 10, s.y - 90, tc.x, tc.y, s.col, 6); c.globalAlpha = 1; }
          }
        } });
        S_.after(0.4, () => {
          for (const s of spots) if (s.t.alive) { S_.hitOne(f, s.t, X.o({ dirX: s.dir, dirY: -0.5, st: { confuse: 1.5 } })); s.t.exposed = Math.max(s.t.exposed || 0, 6); }
          const last = spots[spots.length - 1]; if (last && f.alive) { S_.K.teleport(f, last.x, last.y - 2); f.facing = last.dir; }
          S_.K.shake(10); Sfx.boom(0.7);
        });
      },
    },
  ],
});

/* ================================================================ MOTH */
KIT('spirit', {
  blurb: 'The moth that carries souls toward the light. Its wing-dust slows, its lantern lures, its cocoon heals. Unleash: the Soul Moon lulls every foe into a trance.',
  moves: [
    {
      id: 'dust_wing', name: 'Dust Wing', pose: 'cast', poses: ['cast', 'cast', 'whip'],
      desc: 'Two drifting puffs of glittering dust that slow foes, then a wing-flap that sprays a cone of dust and slows them heavily.',
      cd: 0.32, windup: 0.06, active: 0.06, recover: 0.12, speed: 760, dmg: 6, knock: 150, lift: 0.12, gain: 7,
      svg: `<path d="M12 12C8 6 3 6 3 10s4 6 9 2zM12 12c4-6 9-6 9-2s-4 6-9 2zM12 12c-3 4-6 7-4 9 2 1 3-3 4-9zM12 12c3 4 6 7 4 9-2 1-3-3-4-9z" ${IF}/>`,
      cast(f, mv, act, X) {
        const h = f.hand();
        Sfx.cast('spirit');
        if (act.comboStep === 2) {
          const n = f.pts[P.NECK], ang = f.aim;
          for (const t of KA.cone(f, n.x, n.y, ang, 200, 0.6, X.o({ dmg: mv.dmg * 1.4, knock: 300 }), new Set())) { t.slowT = Math.max(t.slowT || 0, 2.2); t.slowMul = 0.45; }
          for (let i = 0; i < 26; i++) { const q = ang + rand(-0.6, 0.6), v = rand(300, 700); S_.K.fx.add({ kind: 'spark', x: n.x, y: n.y, vx: Math.cos(q) * v, vy: Math.sin(q) * v, color: pick([X.col, '#ffffff', '#fff3b0']), size: rand(3, 6), life: 0.5, drag: 3, add: true }); }
          S_.vfx({ life: 0.3, draw(c, e, u) { KA.wings(c, f, X.col, e.t * 3, 1.4); } });
          return;
        }
        S_.bolt(f, {
          x: h.x, y: h.y, vx: Math.cos(f.aim) * 760, vy: Math.sin(f.aim) * 760, r: 16, life: 0.7, hit: X.o({}),
          onHit(p, t) { t.slowT = Math.max(t.slowT || 0, 1.2); t.slowMul = 0.65; },
          tick(p, dt) { p.vx *= 1 - dt * 0.8; p.vy *= 1 - dt * 0.8; },
          draw(c, p) { S_.glow(c, X.col, p.x, p.y, 34, 0.5); for (let i = 0; i < 6; i++) { const q = i + p.age * 4; c.fillStyle = i % 2 ? '#ffffff' : X.col; c.fillRect(p.x + Math.cos(q) * 10, p.y + Math.sin(q * 1.3) * 10, 3, 3); } },
        });
      },
    },
    {
      id: 'lantern_lure', name: 'Lantern Lure', pose: 'lob', cost: 25, cd: 7, windup: 0.1, active: 0.06, recover: 0.2,
      dmg: 14, knock: 520, lift: 0.7, ai: { min: 140, max: 640 },
      desc: 'Hang a soul-lantern in the air at your aim. For three seconds foes are drawn toward its light, then it bursts.',
      svg: `<path d="M12 2v3M8 5h8l-1 3H9z" ${IS}/><path d="M8 8h8v9a4 4 0 0 1-8 0z" ${IF}/><path d="M12 11c-1 1-2 2-2 3a2 2 0 0 0 4 0c0-1-1-2-2-3z" ${ID}/>`,
      cast(f, mv, act, X) {
        const x = clamp(act.tx, 60, W - 60), y = clamp(act.ty, 120, H - 150);
        Sfx.portal();
        S_.zone(f, { x, y, r: 340, life: 3, period: 0.5, layer: 'front',
          onTick(z, t) { t.status.confuse = Math.max(t.status.confuse, 0.6 * (t.kind === 'boss' ? 0.4 : 1)); },
          step(z) { for (const t of S_.foesIn(f, z.x, z.y, z.r)) if (t.kind !== 'boss') { const c = t.center(); t.root.vx = lerp(t.root.vx, Math.sign(z.x - c.x) * 260, 0.08); } },
          onEnd(z) { S_.hitCircle(f, z.x, z.y, 120, X.o({ away: true, st: { dazzle: 1.5 } }), new Set()); S_.K.fx.ring(z.x, z.y, X.col, 140, 0.4, 8); S_.K.fx.burst(z.x, z.y, '#fff3b0', 20, 360, { kind: 'star' }); Sfx.boom(0.7); },
          draw(c, z) {
            const sw = Math.sin(z.t * 3) * 0.12;
            S_.glow(c, '#fff3b0', z.x, z.y, 120 + Math.sin(z.t * 8) * 10, 0.55);
            S_.ring(c, z.x, z.y, z.r, rgba(X.col, 0.25), 1.5, 0.5);
            c.save(); c.translate(z.x, z.y - 40); c.rotate(sw);
            c.strokeStyle = X.deep; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -60); c.lineTo(0, 0); c.stroke();
            c.fillStyle = rgba(X.deep, 0.9); c.fillRect(-14, 0, 28, 6); c.fillRect(-14, 36, 28, 6);
            c.fillStyle = 'rgba(255,243,176,0.9)'; c.fillRect(-11, 6, 22, 30);
            c.restore();
          } });
      },
    },
    {
      id: 'cocoon', name: 'Cocoon', pose: 'pray', cost: 35, cd: 10, windup: 0.08, active: 1.2, recover: 0.1, lock: true,
      dmg: 14, knock: 680, lift: 0.7, ai: { hurt: 0.5, max: 900 },
      desc: 'Wrap yourself in a silken cocoon for 1.2 seconds: untouchable, healing 15% of your health. You emerge in a burst of wings that blows foes away.',
      svg: `<path d="M12 2c4 3 5 7 5 10s-1 7-5 10c-4-3-5-7-5-10s1-7 5-10z" ${IF}/><path d="M8 7c3 1 5 1 8 0M7 12c3 1 7 1 10 0M8 17c3 1 5 1 8 0" stroke="rgba(0,0,0,.3)" stroke-width="1.2" fill="none"/>`,
      cast(f, mv, act, X) {
        f.invuln = Math.max(f.invuln, 1.3); f.hidden = true;
        Sfx.shield();
        S_.K.heal(f, f.maxHp * 0.15);
        const x = f.center().x, y = f.center().y;
        S_.vfx({ life: 1.2, draw(c, e, u) { const ce = f.center(); c.fillStyle = mixHex(X.col, '#ffffff', 0.5); c.beginPath(); c.ellipse(ce.x, ce.y + 4, 30, 62, Math.sin(e.t * 3) * 0.05, 0, TAU); c.fill(); c.strokeStyle = rgba(X.deep, 0.5); c.lineWidth = 1.5; for (let i = -3; i <= 3; i++) { c.beginPath(); c.ellipse(ce.x, ce.y + 4 + i * 14, 28 - Math.abs(i) * 3, 4, 0, 0, Math.PI); c.stroke(); } S_.glow(c, X.col, ce.x, ce.y, 70, 0.3 + u * 0.4); } });
        S_.after(1.15, () => {
          f.hidden = false;
          const c = f.center();
          S_.hitCircle(f, c.x, c.y, 160, X.o({ away: true }), new Set());
          S_.vfx({ life: 0.5, draw(cc, e, u) { KA.wings(cc, f, X.col, e.t, 1.8 - u); S_.ring(cc, c.x, c.y, 40 + u * 140, X.col, 5 * (1 - u), 1 - u); } });
          S_.K.shake(8); Sfx.heal();
        });
        void x; void y;
      },
    },
    {
      id: 'soul_moon', name: 'Soul Moon', pose: 'pray', windup: 0.5, active: 0.2, recover: 0.4,
      dmg: 10, knock: 160, lift: 0.4,
      desc: 'A giant moth spreads its wings across the sky. Every foe falls into a three-second trance, frozen in place and Exposed, as soul-light drains from them to heal you.',
      svg: `<circle cx="12" cy="7" r="4" ${IF}/><path d="M12 12c-4-3-9-2-9 2s5 6 9 2zM12 12c4-3 9-2 9 2s-5 6-9 2z" ${IF}/>`,
      cast(f, mv, act, X) {
        S_.K.tint('#0c1830', 0.4, 3.2);
        Sfx.portal();
        for (const t of S_.foes(f)) {
          S_.hitOne(f, t, X.o({ knock: 0, lift: 0, st: { root: 3, dazzle: 3, leech: 0.5 } }));
          t.exposed = Math.max(t.exposed || 0, 4);
          const tc = t.center();
          S_.vfx({ life: 3, draw(c, e) { if (!t.alive) return; const cc = t.center(); for (let i = 0; i < 3; i++) { const q = e.t * 3 + i * 2.1; c.fillStyle = '#fff3b0'; c.beginPath(); c.arc(cc.x + Math.cos(q) * 26, cc.y - 70 + Math.sin(q) * 8, 3, 0, TAU); c.fill(); } } });
          void tc;
        }
        S_.K.heal(f, f.maxHp * 0.15);
        S_.add({ layer: 'back', life: 3, owner: f, update() { if (this.t >= this.life) return false; },
          draw(c) {
            const a = Math.min(1, this.t * 2, (this.life - this.t) * 2);
            S_.glow(c, '#fff3b0', W / 2, 150, 200, 0.5 * a);
            c.globalAlpha = 0.5 * a; c.fillStyle = X.col;
            const fl = Math.sin(this.t * 2) * 0.1;
            for (const s of [-1, 1]) { c.beginPath(); c.moveTo(W / 2, 170); c.bezierCurveTo(W / 2 + s * 300, 20 - fl * 200, W / 2 + s * 620, 120, W / 2 + s * 520, 300); c.bezierCurveTo(W / 2 + s * 380, 380, W / 2 + s * 120, 300, W / 2, 190); c.fill(); }
            c.globalAlpha = a; c.fillStyle = '#fffbe6'; c.beginPath(); c.arc(W / 2, 150, 60, 0, TAU); c.fill(); c.globalAlpha = 1;
          } });
      },
    },
  ],
});

/* ================================================================ BLOODHOUND */
KIT('crimson', {
  blurb: 'The relentless tracker. Its bites feed it, its scent-mark makes prey easier to bring down and its pounce pins foes to the ground. Unleash: the Wild Hunt.',
  moves: [
    {
      id: 'hunters_bite', name: 'Hunter\'s Bite', melee: true, pose: 'bite', poses: ['bite', 'bite', 'bite'],
      desc: 'Two savage bites, then a tearing bite that heals you for a share of the damage.',
      cd: 0.3, windup: 0.06, active: 0.1, recover: 0.12, reach: 62, dmg: 7.5, knock: 220, lift: 0.18, gain: 7,
      svg: `<path d="M4 9c3-4 13-4 16 0l-3 3H7z" ${IF}/><path d="M4 15c3 4 13 4 16 0l-3-3H7z" ${IF}/><circle cx="18" cy="5" r="1.6" ${IF}/>`,
      cast(f, mv, act, X) {
        const fin = act.comboStep === 2;
        if (fin) S_.dash(f, Math.cos(f.aim) * 620, 0, 0.1);
        Sfx.swing('crimson', fin);
        const set = new Set();
        S_.vfx({ life: 0.14, step(e) {
            const n = f.pts[P.NECK], R = 60 * f.s;
            e.x = n.x + Math.cos(f.aim) * R; e.y = n.y + 8 + Math.sin(f.aim) * R;
            if (e.t > 0.06) S_.hitCircle(f, e.x, e.y, 30, X.o(fin ? { dmg: mv.dmg * 1.5, knock: 420, st: { leech: 0.5 } } : {}), set);
          },
          draw(c, e, u) { if (e.x == null) return; jaws(c, e.x, e.y, f.aim, fin ? 44 : 34, rgba(X.deep, 0.9), u); if (fin && u > 0.5) S_.K.fx.add({ kind: 'drop', x: e.x, y: e.y, vx: rand(-80, 80), vy: rand(-120, 0), g: 900, color: '#c8143a', size: 4, life: 0.4, add: false }); } });
      },
    },
    {
      id: 'scent_mark', name: 'Scent Mark', pose: 'roar', cost: 20, cd: 6, windup: 0.08, active: 0.06, recover: 0.15,
      dmg: 0, knock: 0, lift: 0, ai: { min: 0, max: 900 },
      desc: 'Mark the foe nearest your aim for eight seconds. You deal 30% more damage to it and run faster while the hunt is on.',
      svg: `<circle cx="12" cy="12" r="7" ${IS}/><circle cx="12" cy="12" r="2.5" ${IF}/><path d="M12 2v4M12 18v4M2 12h4M18 12h4" ${IS}/>`,
      cast(f, mv, act, X) {
        const t = S_.nearest(f, act.tx, act.ty, 900);
        if (!t) return;
        f.mark = t; f.markT = 8; S_.speedBuff(f, 1.25, 8);
        Sfx.telegraph();
        S_.add({ layer: 'front', life: 8, owner: f, cleanup: true,
          update() { if (!t.alive || f.mark !== t || !(f.markT > 0)) return false; },
          draw(c) {
            const tc = t.center(), a = Math.min(1, this.t * 5);
            c.globalAlpha = a; c.strokeStyle = X.deep; c.lineWidth = 2.5;
            const r = 30 + Math.sin(this.t * 6) * 3;
            c.beginPath(); c.arc(tc.x, tc.y - 10, r, 0, TAU); c.stroke();
            for (let i = 0; i < 4; i++) { const q = i * Math.PI / 2 + this.t; c.beginPath(); c.moveTo(tc.x + Math.cos(q) * (r - 8), tc.y - 10 + Math.sin(q) * (r - 8)); c.lineTo(tc.x + Math.cos(q) * (r + 8), tc.y - 10 + Math.sin(q) * (r + 8)); c.stroke(); }
            if (Math.random() < 0.3) S_.K.fx.add({ kind: 'smoke', x: tc.x + rand(-20, 20), y: tc.y + rand(-30, 30), vx: 0, vy: -30, color: '#ff6f86', size: 12, life: 0.6, add: false });
            c.globalAlpha = 1;
          } });
      },
    },
    {
      id: 'pounce', name: 'Pounce', pose: 'dash', cost: 30, cd: 5.5, windup: 0.1, active: 0.3, recover: 0.2, lock: true,
      dmg: 7, knock: 500, lift: 0.6, ai: { min: 120, max: 520, dy: 200 },
      desc: 'Leap onto the foe nearest your aim, pin it to the ground and bite three times, healing yourself with each bite.',
      svg: `<path d="M3 18c4-1 6-5 8-9 2 3 5 4 9 4" ${IS} stroke-width="2.4"/><path d="M17 9l3 4-4 1z" ${IF}/><path d="M3 21h18" ${IS}/>`,
      cast(f, mv, act, X) {
        const t = S_.nearest(f, act.tx, act.ty, 560);
        const tx = t ? t.center().x : act.tx, ty = t ? t.root.y : act.ty;
        S_.leap(f, clamp((tx - f.root.x) * 2.2, -1100, 1100), -520);
        f.invuln = Math.max(f.invuln, 0.35);
        Sfx.dash('crimson');
        let pinned = false;
        S_.vfx({ life: 0.6, step(e) {
          if (pinned || !t || !t.alive) return;
          const c = f.center(), tc = t.center();
          if (dist(c.x, c.y, tc.x, tc.y) < 70) {
            pinned = true; e.dead = true;
            t.status.root = Math.max(t.status.root, 1.1 * (t.kind === 'boss' ? 0.4 : 1));
            for (let i = 0; i < 3; i++) S_.after(i * 0.22, () => { if (!t.alive) return; const last = i === 2; S_.hitOne(f, t, X.o(last ? { dirX: f.facing, dirY: -0.6, st: { leech: 0.5 } } : { knock: 40, lift: 0, quiet: false, st: { leech: 0.5 } })); const p = t.center(); S_.vfx({ life: 0.14, draw(cc, ee, u) { jaws(cc, p.x, p.y - 10, f.facing > 0 ? 0 : Math.PI, 40, X.deep, u); } }); Sfx.impact('crimson', last); });
          }
        } });
        void ty;
      },
    },
    {
      id: 'wild_hunt', name: 'Wild Hunt', pose: 'roar', windup: 0.5, active: 0.2, recover: 0.4,
      dmg: 16, knock: 560, lift: 0.7,
      desc: 'Three waves of spectral hounds tear across the arena from both sides. Each hound that bites drains life back to you.',
      svg: `<path d="M2 16c1-4 3-6 6-6l1-4 2 3h2l2 2-2 2c0 2-2 4-4 4z" ${IF}/><path d="M13 18c1-3 3-5 5-5l1-3 2 2h1l-1 3-2 1c0 2-1 3-3 3z" ${IF} opacity=".6"/>`,
      cast(f, mv, act, X) {
        S_.K.tint('#3a0610', 0.35, 2.6);
        for (let w = 0; w < 3; w++) S_.after(w * 0.6, () => {
          for (let i = 0; i < 4; i++) {
            const dir = (i + w) % 2 ? 1 : -1, x0 = dir > 0 ? -150 - i * 90 : W + 150 + i * 90;
            const set = new Set();
            const isl = S_.K.islands()[i % S_.K.islands().length];
            const gy = isl ? isl.top : H - 200;
            Sfx.whoosh();
            S_.add({ layer: 'front', life: 1.8, owner: f, x: x0, y: gy,
              update(dt) {
                this.x += dir * 1500 * dt;
                for (const t of S_.foes(f)) { if (set.has(t)) continue; const c = t.center(); if (Math.abs(c.x - this.x) < 50 && Math.abs(c.y - (this.y - 40)) < 90) { set.add(t); S_.hitOne(f, t, X.o({ dirX: dir, dirY: -0.5, st: { leech: 0.35 } })); } }
                if (this.t >= this.life) return false;
              },
              draw(c) { c.globalAlpha = 0.8; S_.glow(c, X.deep, this.x, this.y - 30, 50, 0.4); KA.beast(c, this.x, this.y + 4, dir, 95, rgba(mixHex(X.deep, X.col, 0.3), 0.9), this.t, 'wolf'); c.globalAlpha = 1; } });
          }
        });
      },
    },
  ],
});

/* ================================================================ MOON HARE */
KIT('moon', {
  blurb: 'The hare who lives on the moon. Fights with flying kicks, hops on moonlight in mid-air and pounds foes with a mochi mallet. Unleash: Full Moon crescents rain down.',
  moves: [
    {
      id: 'moon_kick', name: 'Moon Kick', melee: true, pose: 'kick', poses: ['kick', 'kick', 'rise'],
      desc: 'Two fast kicks trailing moonlight, then a flip kick that launches the foe high into the air.',
      cd: 0.28, windup: 0.05, active: 0.1, recover: 0.1, reach: 70, dmg: 7, knock: 230, lift: 0.2, gain: 7,
      svg: `<path d="M6 3c3 3 4 7 3 11l5 4h6" ${IS} stroke-width="2.6"/><path d="M17 4a5 5 0 1 0 3 8 4 4 0 1 1-3-8z" ${IF}/>`,
      cast(f, mv, act, X) {
        const fin = act.comboStep === 2, a = f.aim, k = f.facing;
        Sfx.swing('moon', fin);
        const moonDraw = (c, e) => { S_.drawSlash(c, e, X.col, fin ? 22 : 14); if (e.pts.length) { const p = e.pts[e.pts.length - 1]; KA.crescent(c, p.x, p.y, e.ang, 12, '#ffffff'); } };
        if (fin) { S_.leap(f, f.root.vx, -620); S_.swipe(f, { a0: a + k * 1.4, a1: a - k * 1.6, reach: 78, r: 28, dur: 0.16, hit: X.o({ dmg: mv.dmg * 1.6, knock: 500, lift: 1.3, dirX: k * 0.2, dirY: -1 }), draw: moonDraw }); return; }
        S_.swipe(f, { a0: a + k * 0.5, a1: a - k * 0.4, reach: 70, r: 24, dur: 0.1, oy: 40, hit: X.o({}), draw: moonDraw });
      },
    },
    {
      id: 'lunar_hop', name: 'Lunar Hop', pose: 'spin', cost: 20, cd: 2.5, windup: 0.04, active: 0.08, recover: 0.08,
      dmg: 7, knock: 300, lift: 0.4, ai: { min: 0, max: 400, dy: 300 },
      desc: 'Hop off a disc of moonlight wherever you are, even in mid-air, and refresh your jumps. Two crescents fly out from the hop.',
      svg: `<ellipse cx="12" cy="19" rx="7" ry="2" ${IF}/><path d="M12 16V4M8 8l4-4 4 4" ${IS}/>`,
      cast(f, mv, act, X) {
        const x = f.root.x, y = f.root.y;
        S_.leap(f, f.root.vx * 0.6 + (act.tx > x ? 120 : -120), -1050);
        f.root.jumps = 0;
        Sfx.jump();
        S_.vfx({ life: 0.4, draw(c, e, u) { c.globalAlpha = 1 - u; c.fillStyle = X.col; c.beginPath(); c.ellipse(x, y + 4, 50 + u * 20, 8, 0, 0, TAU); c.fill(); c.globalAlpha = 1; } });
        for (const s of [-1, 1]) S_.bolt(f, { x, y: y - 10, vx: s * 900, vy: 120, r: 14, life: 0.5, hit: X.o({ dirX: s }), draw(c, p) { S_.trail(c, p, X.col, 6, 0.4); KA.crescent(c, p.x, p.y, p.vx > 0 ? 0 : Math.PI, 18, '#ffffff'); } });
      },
    },
    {
      id: 'mochi_mallet', name: 'Mochi Mallet', pose: 'stomp', cost: 30, cd: 5, windup: 0.22, active: 0.12, recover: 0.22,
      dmg: 18, knock: 520, lift: 0.5, ai: { min: 0, max: 180 },
      desc: 'Swing a huge mochi mallet overhead and pound the ground in front of you. Anything under it is stunned flat.',
      svg: `<rect x="3" y="4" width="13" height="8" rx="2" ${IF}/><path d="M10 12v9" ${IS} stroke-width="2.6"/><ellipse cx="18" cy="20" rx="4" ry="1.6" ${IF}/>`,
      cast(f, mv, act, X) {
        const k = f.facing, x = f.root.x + k * 90, g = KA.ground(x, f.root.y) ?? f.root.y;
        Sfx.swing('moon', true);
        S_.after(0.06, () => { S_.hitCircle(f, x, g - 40, 80, X.o({ dirX: k * 0.3, dirY: 1, st: { shock: 1.0 } }), new Set()); S_.K.shake(10); Sfx.boom(0.6); S_.K.fx.ring(x, g, '#ffffff', 100, 0.3, 6); });
        S_.vfx({ life: 0.4, draw(c, e, u) {
          const n = f.pts[P.NECK], s = u < 0.18 ? easeOut(u / 0.18) : 1, ang = lerp(-Math.PI / 2 - k * 0.6, k > 0 ? 0.6 : Math.PI - 0.6, s);
          const hx = n.x + Math.cos(ang) * 110, hy = n.y + Math.sin(ang) * 110;
          c.globalAlpha = 1 - Math.max(0, u - 0.7) / 0.3;
          c.strokeStyle = '#a87a4a'; c.lineWidth = 7; c.beginPath(); c.moveTo(n.x, n.y); c.lineTo(hx, hy); c.stroke();
          c.save(); c.translate(hx, hy); c.rotate(ang + Math.PI / 2); c.fillStyle = '#f7f0e6'; c.beginPath(); c.roundRect(-34, -22, 68, 44, 10); c.fill(); c.strokeStyle = X.deep; c.lineWidth = 3; c.stroke(); c.restore();
          c.globalAlpha = 1;
        } });
      },
    },
    {
      id: 'full_moon', name: 'Full Moon', pose: 'rise', windup: 0.5, active: 0.2, recover: 0.4,
      dmg: 12, knock: 420, lift: 0.7,
      desc: 'The full moon rises and fourteen crescents fall from it, each one seeking a foe.',
      svg: `<circle cx="12" cy="9" r="6" ${IF}/><path d="M5 19a3 3 0 0 0 4 2M11 20a3 3 0 0 0 4 2M17 18a3 3 0 0 0 4 2" ${IS}/>`,
      cast(f, mv, act, X) {
        S_.K.tint('#101438', 0.35, 3);
        const mx = W / 2, my = 120;
        S_.add({ layer: 'back', life: 3, owner: f, update() { if (this.t >= this.life) return false; },
          draw(c) { const a = Math.min(1, this.t * 2, (this.life - this.t) * 2), y = my + (1 - easeOut(Math.min(1, this.t * 1.5))) * 200; S_.glow(c, X.col, mx, y, 260, 0.5 * a); c.globalAlpha = a; c.fillStyle = '#f2f4ff'; c.beginPath(); c.arc(mx, y, 90, 0, TAU); c.fill(); c.fillStyle = 'rgba(160,165,220,0.5)'; for (const [dx, dy, r] of [[-30, -20, 16], [25, 10, 22], [-10, 35, 10]]) { c.beginPath(); c.arc(mx + dx, y + dy, r, 0, TAU); c.fill(); } c.globalAlpha = 1; } });
        for (let i = 0; i < 14; i++) S_.after(0.4 + i * 0.14, () => {
          const ang = Math.PI / 2 + rand(-0.8, 0.8);
          S_.bolt(f, { x: mx + rand(-60, 60), y: my + 40, vx: Math.cos(ang) * 900, vy: Math.sin(ang) * 900, r: 16, life: 1.6, homing: 5, seek: 1600, hit: X.o({}), reflectable: false,
            draw(c, p) { S_.trail(c, p, X.col, 8, 0.4); KA.crescent(c, p.x, p.y, Math.atan2(p.vy, p.vx), 20, '#ffffff'); },
            onEnd(p, x, y) { S_.K.fx.burst(x, y, X.col, 8, 200, { kind: 'star' }); } });
          Sfx.whoosh();
        });
      },
    },
  ],
});

/* ================================================================ FROG */
KIT('slime', {
  blurb: 'The swamp king. Spits bouncing bog-slime, springs off foes\' heads and belches clouds of marsh gas. Unleash: the Great Toad rises and swallows its prey whole.',
  moves: [
    {
      id: 'bog_spit', name: 'Bog Spit', pose: 'whip', poses: ['whip', 'whip', 'lob'],
      desc: 'Two globs of slime that bounce once off the ground, then a heavy glob that splatters and slows everything nearby.',
      cd: 0.32, windup: 0.06, active: 0.06, recover: 0.12, speed: 900, grav: 1300, dmg: 6, knock: 200, lift: 0.2, gain: 7,
      svg: `<path d="M5 14c0-4 3-6 7-6s7 2 7 6c0 2-2 3-3 2s-2 2-4 2-3-3-4-2-3 0-3-2z" ${IF}/><circle cx="9" cy="5" r="1.6" ${IF}/><circle cx="15" cy="4" r="1.2" ${IF}/>`,
      cast(f, mv, act, X) {
        const h = f.hand(), fin = act.comboStep === 2;
        Sfx.splash();
        S_.bolt(f, {
          x: h.x, y: h.y, vx: Math.cos(f.aim) * (fin ? 760 : 900), vy: Math.sin(f.aim) * 900 - 200, grav: 1300, r: fin ? 15 : 10, life: 1.6, bounces: fin ? 0 : 1,
          hit: X.o(fin ? { dmg: mv.dmg * 1.4 } : {}),
          onGround(p, isl) { if (p.bounces > 0) { p.bounces--; p.y = isl.top - p.r; p.vy = -Math.abs(p.vy) * 0.65; S_.K.fx.burst(p.x, isl.top, X.col, 4, 120, { kind: 'drop', add: false, g: 900 }); return false; } },
          draw(c, p) { c.fillStyle = X.col; c.beginPath(); c.ellipse(p.x, p.y, p.r * 1.15, p.r * 0.9, p.rot * 0.2, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,255,255,0.55)'; c.beginPath(); c.arc(p.x - p.r * 0.3, p.y - p.r * 0.3, p.r * 0.25, 0, TAU); c.fill(); },
          onEnd(p, x, y) {
            S_.K.fx.burst(x, y, X.col, fin ? 14 : 6, 200, { kind: 'drop', add: false, g: 900 });
            if (fin) for (const t of S_.hitCircle(f, x, y - 20, 90, X.o({ dmg: mv.dmg * 0.6, away: true }), new Set())) { t.slowT = Math.max(t.slowT || 0, 2); t.slowMul = 0.5; }
          },
        });
      },
    },
    {
      id: 'leap_frog', name: 'Leap Frog', pose: 'kick', cost: 25, cd: 5, windup: 0.08, active: 0.12, recover: 0.15,
      dmg: 11, knock: 300, lift: 0.1, ai: { min: 100, max: 500, dy: 200 },
      desc: 'A huge springing leap toward your aim. Land on a foe\'s head to stomp it and bounce off again, up to three times.',
      svg: `<path d="M3 20c3-10 7-14 9-14s6 4 9 14" ${IS} stroke-dasharray="3 2"/><path d="M9 6c0-2 1-3 3-3s3 1 3 3-1 3-3 3-3-1-3-3z" ${IF}/>`,
      cast(f, mv, act, X) {
        S_.leap(f, clamp((act.tx - f.root.x) * 1.5, -900, 900), -1050);
        Sfx.jump();
        let n = 0;
        const hit = new Map();
        S_.vfx({ life: 2.4, step(e) {
          if (!f.alive || n >= 3 || (e.t > 0.2 && f.root.grounded)) { e.dead = true; return; }
          if (f.root.vy <= 0) return;
          for (const t of S_.foes(f)) {
            if (S_.K.time() - (hit.get(t) || -9) < 0.4) continue;
            const hd = t.pts[P.HEAD];
            if (Math.abs(hd.x - f.root.x) < 36 && f.root.y > hd.y - 30 && f.root.y < hd.y + 26) {
              hit.set(t, S_.K.time()); n++;
              S_.hitOne(f, t, X.o({ dmg: mv.dmg * (1 + n * 0.25), dirX: 0, dirY: 1, st: { shock: 0.4 } }));
              f.root.vy = -980; f.root.jumps = 0;
              S_.K.fx.ring(hd.x, hd.y, X.col, 50, 0.25, 6); Sfx.impact('slime', true); S_.K.shake(5);
              break;
            }
          }
        } });
      },
    },
    {
      id: 'swamp_bloat', name: 'Swamp Bloat', pose: 'roar', cost: 30, cd: 6, windup: 0.3, active: 0.1, recover: 0.25,
      dmg: 13, knock: 720, lift: 0.5, ai: { min: 0, max: 260 },
      desc: 'Puff up your throat and belch a blast of marsh gas: a cone that blows foes away and Poisons them.',
      svg: `<circle cx="9" cy="13" r="6" ${IF}/><path d="M15 11c3-2 6-1 7 1-1 2-4 3-7 1M16 16c3 0 5 1 6 3" ${IS}/>`,
      cast(f, mv, act, X) {
        const n = f.pts[P.HEAD], ang = f.aim;
        Sfx.boom(0.4); S_.K.shake(6);
        KA.cone(f, n.x, n.y, ang, 260, 0.5, X.o({ st: { poison: { dps: 4, dur: 3 } } }), new Set());
        for (let i = 0; i < 22; i++) { const q = ang + rand(-0.5, 0.5), v = rand(250, 600); S_.K.fx.add({ kind: 'smoke', x: n.x, y: n.y, vx: Math.cos(q) * v, vy: Math.sin(q) * v, color: pick([X.col, X.deep, '#c8e86a']), size: rand(16, 30), life: 0.8, drag: 2.5, add: false }); }
      },
    },
    {
      id: 'great_toad', name: 'Great Toad', pose: 'summon', windup: 0.5, active: 0.2, recover: 0.4,
      dmg: 28, knock: 820, lift: 1.0,
      desc: 'A colossal toad heaves out of the ground behind you. Its tongue snatches up to three foes one by one, swallows them, and spits them out hard.',
      svg: `<path d="M2 18c0-6 4-10 10-10s10 4 10 10z" ${IF}/><circle cx="7" cy="8" r="3" ${IF}/><circle cx="17" cy="8" r="3" ${IF}/><path d="M6 15h12" stroke="rgba(0,0,0,.35)" stroke-width="2" fill="none"/>`,
      cast(f, mv, act, X) {
        const bx = f.root.x - f.facing * 140, by = f.root.y, mouth = { x: bx + f.facing * 70, y: by - 150 };
        Sfx.rumble(); S_.K.shake(8);
        const grabs = [];
        S_.foes(f).slice(0, 3).forEach((t, i) => S_.after(0.45 + i * 0.6, () => {
          if (!t.alive) return;
          const g = { t, u: 0 }; grabs.push(g);
          Sfx.whoosh();
          S_.after(0.22, () => { if (!t.alive) return; t.hidden = true; t.status.freeze = Math.max(t.status.freeze, 0.7); t.action = null; S_.K.teleport(t, mouth.x, mouth.y + 60); });
          S_.after(0.8, () => { if (!t.alive) { t.hidden = false; return; } t.hidden = false; S_.hitOne(f, t, X.o({ dirX: f.facing, dirY: -0.7, st: { poison: { dps: 5, dur: 3 } } })); Sfx.splash(); S_.K.fx.burst(mouth.x, mouth.y, X.col, 18, 380, { kind: 'drop', add: false, g: 900 }); });
        }));
        S_.add({ layer: 'back', life: 2.6, owner: f,
          update(dt) { for (const g of grabs) g.u += dt; if (this.t >= this.life) { for (const g of grabs) if (g.t.hidden) g.t.hidden = false; return false; } },
          draw(c) {
            const rise = easeOut(clamp(this.t / 0.4, 0, 1)), a = Math.min(1, (this.life - this.t) * 3), y = by + (1 - rise) * 220;
            c.globalAlpha = a;
            c.fillStyle = mixHex(X.deep, '#1a3a1a', 0.3); c.beginPath(); c.ellipse(bx, y - 90, 170, 110, 0, Math.PI, TAU); c.fill();
            c.beginPath(); c.ellipse(bx, y - 10, 170, 40, 0, 0, Math.PI); c.fill();
            for (const s of [-1, 1]) { c.fillStyle = mixHex(X.deep, '#1a3a1a', 0.3); c.beginPath(); c.arc(bx + s * 70, y - 190, 34, 0, TAU); c.fill(); c.fillStyle = '#ffe94d'; c.beginPath(); c.arc(bx + s * 70, y - 192, 20, 0, TAU); c.fill(); c.fillStyle = '#000'; c.fillRect(bx + s * 70 - 3, y - 206, 6, 28); }
            c.strokeStyle = 'rgba(0,0,0,0.4)'; c.lineWidth = 4; c.beginPath(); c.moveTo(bx - 120, y - 120); c.quadraticCurveTo(bx, y - 90, bx + 120, y - 120); c.stroke();
            for (const g of grabs) {
              if (g.u > 0.3 || !g.t.alive) continue;
              const tc = g.t.center(), s = g.u < 0.15 ? g.u / 0.15 : 1 - (g.u - 0.15) / 0.15;
              KA.tongue(c, mouth.x, mouth.y, lerp(mouth.x, tc.x, s), lerp(mouth.y, tc.y, s), '#ff7aa8', 14);
            }
            c.globalAlpha = 1;
          } });
      },
    },
  ],
});

/* ================================================================ PANTHER */
KIT('shadow', {
  blurb: 'The hunter of moonless nights. Claws in the dark, appears behind its prey and pools shadow where it hunts. Unleash: the Eclipse, where every foe meets the jaws of the dark.',
  moves: [
    {
      id: 'night_claw', name: 'Night Claw', melee: true, pose: 'rake', poses: ['rake', 'rake', 'dash'],
      desc: 'Two shadow claw swipes, then a lunge straight through the foe, cutting as you pass and coming out the other side.',
      cd: 0.3, windup: 0.05, active: 0.1, recover: 0.12, reach: 70, dmg: 7.5, knock: 230, lift: 0.18, gain: 7,
      svg: `<path d="M5 20 15 4M9 21 19 6M13 22l8-12" ${IS} stroke-width="2.2"/>`,
      cast(f, mv, act, X) {
        const fin = act.comboStep === 2, a = f.aim, k = f.facing;
        Sfx.swing('shadow', fin);
        if (!fin) { S_.swipe(f, { a0: a - k * 1.0, a1: a + k * 0.7, reach: 70, r: 24, dur: 0.1, hit: X.o({}), draw: (c, e) => S_.drawClaws(c, e, '#2b2140', 3, 9) }); return; }
        S_.dash(f, k * 1250, 0, 0.18); f.invuln = Math.max(f.invuln, 0.22);
        const set = new Set(), sx = f.center().x, sy = f.center().y;
        S_.vfx({ life: 0.35, step(e) { if (e.t < 0.2) { const c = f.center(); e.x = c.x; S_.hitCircle(f, c.x, c.y, 40, X.o({ dmg: mv.dmg * 1.7, knock: 520, dirX: k, dirY: -0.4, brk: 1.4 }), set); } },
          draw(c, e, u) { if (e.x == null) return; c.globalAlpha = 1 - u; c.strokeStyle = X.col; c.lineWidth = 6; c.beginPath(); c.moveTo(sx, sy); c.lineTo(e.x, sy); c.stroke(); c.strokeStyle = '#000'; c.lineWidth = 2; c.stroke(); c.globalAlpha = 1; } });
      },
    },
    {
      id: 'shadow_pounce', name: 'Shadow Pounce', pose: 'rake', cost: 25, cd: 5, windup: 0.08, active: 0.1, recover: 0.18,
      dmg: 16, knock: 560, lift: 0.5, ai: { min: 140, max: 560, dy: 260 },
      desc: 'Melt into shadow and reappear behind the foe nearest your aim, striking its back for heavy damage and leaving it Exposed.',
      svg: `<path d="M4 18c3-6 6-9 10-9" ${IS} stroke-dasharray="2 3"/><circle cx="17" cy="8" r="3" ${IF}/><path d="M17 12v5l-2 4M17 17l2 4" ${IS}/>`,
      cast(f, mv, act, X) {
        const t = S_.nearest(f, act.tx, act.ty, 560);
        const c0 = f.center();
        S_.K.fx.burst(c0.x, c0.y, '#1a1424', 14, 220, { kind: 'smoke', add: false });
        Sfx.blink();
        if (!t) { const x = clamp(act.tx, 40, W - 40), g = KA.ground(x, act.ty); if (g != null) S_.K.teleport(f, x, g - 2); return; }
        const side = t.facing || 1;
        S_.K.teleport(f, t.root.x - side * 56, t.root.y - 2); f.facing = side;
        S_.swipe(f, { a0: -side * 0 + (side > 0 ? -0.9 : Math.PI + 0.9), a1: side > 0 ? 0.7 : Math.PI - 0.7, reach: 80, r: 30, dur: 0.12, hit: X.o({ dirX: side, dirY: -0.4 }), draw: (c, e) => S_.drawClaws(c, e, X.col, 4, 9),
          onHit(tt) { tt.exposed = Math.max(tt.exposed || 0, 4); } });
      },
    },
    {
      id: 'shadow_pool', name: 'Shadow Pool', pose: 'summon', cost: 30, cd: 8, windup: 0.12, active: 0.06, recover: 0.2,
      dmg: 3, knock: 0, lift: 0, ai: { min: 0, max: 500, grounded: true },
      desc: 'Spill a pool of living shadow on the ground at your aim for five seconds. Foes in it are slowed and Exposed; while you stand in it you are hidden and your energy flows back fast.',
      svg: `<ellipse cx="12" cy="17" rx="10" ry="4" ${IF}/><path d="M7 15c0-4 2-8 5-10M17 15c0-3-1-6-3-8" ${IS} stroke-width="1.6"/>`,
      cast(f, mv, act, X) {
        const x = clamp(act.tx, 60, W - 60), g = KA.ground(x, act.ty - 40) ?? KA.ground(f.root.x, f.root.y) ?? f.root.y;
        Sfx.rift();
        S_.zone(f, { x, y: g, r: 140, life: 5, period: 0.5,
          onTick(z, t) { if (Math.abs(t.root.y - z.y) < 60) { t.slowT = Math.max(t.slowT || 0, 0.6); t.slowMul = 0.5; t.exposed = Math.max(t.exposed || 0, 0.8); S_.hitOne(f, t, X.o({ quiet: true, knock: 0, lift: 0, noGain: true })); } },
          step(z, dt) { if (f.alive && Math.abs(f.root.x - z.x) < 140 && Math.abs(f.root.y - z.y) < 40) { f.vanish = Math.max(f.vanish || 0, 0.2); S_.K.gainEnergy(f, 8 * dt); } },
          draw(c, z) {
            const a = Math.min(1, z.t * 4, (z.life - z.t) * 2);
            c.fillStyle = rgba('#0c0814', 0.75 * a); c.beginPath(); c.ellipse(z.x, z.y + 2, 140, 16, 0, 0, TAU); c.fill();
            c.fillStyle = rgba(X.col, 0.5 * a);
            for (let i = 0; i < 7; i++) { const px = z.x - 110 + i * 37, h = 18 + Math.sin(z.t * 4 + i * 1.7) * 12; c.beginPath(); c.moveTo(px - 6, z.y); c.quadraticCurveTo(px, z.y - h * 1.5, px + 6, z.y); c.fill(); }
          } });
      },
    },
    {
      id: 'eclipse_fang', name: 'Eclipse Fang', pose: 'roar', windup: 0.5, active: 0.2, recover: 0.4,
      dmg: 24, knock: 700, lift: 0.8,
      desc: 'The sun goes black. Giant jaws of darkness close on every foe one after another, and those they release are struck with Fear.',
      svg: `<circle cx="12" cy="12" r="8" ${IF}/><path d="M6 8l2 3 2-3 2 3 2-3 2 3 2-3M6 16l2-3 2 3 2-3 2 3 2-3 2 3" stroke="rgba(0,0,0,.45)" stroke-width="1.5" fill="none"/>`,
      cast(f, mv, act, X) {
        S_.K.tint('#000000', 0.55, 2.8);
        S_.foes(f).slice(0, 6).forEach((t, i) => S_.after(0.3 + i * 0.32, () => {
          if (!t.alive) return;
          const c = t.center();
          Sfx.impact('shadow', true);
          S_.vfx({ life: 0.35, draw(cc, e, u) { S_.glow(cc, X.col, c.x, c.y, 120, 0.4 * (1 - u)); jaws(cc, c.x, c.y, Math.PI / 2, 150, rgba('#0c0814', 0.95), Math.min(1, u * 2.5)); } });
          S_.after(0.14, () => { if (t.alive) S_.hitOne(f, t, X.o({ dirX: Math.sign(c.x - f.root.x) || 1, dirY: -0.6, st: { fear: 2 } })); S_.K.shake(10); });
        }));
      },
    },
  ],
});

/* ================================================================ SCARAB */
KIT('midas', {
  blurb: 'The sacred beetle that rolls the sun. Its golden jabs turn flesh to gold, its sun-disk carves through lines of foes and its cage traps them in treasure. Unleash: the Pharaoh\'s Treasury.',
  moves: [
    {
      id: 'golden_jab', name: 'Golden Jab', melee: true, pose: 'thrust', poses: ['thrust', 'thrust', 'thrust'],
      desc: 'Two quick golden jabs that shower coins, then a heavy jab that turns the foe to gold for a moment.',
      cd: 0.3, windup: 0.05, active: 0.1, recover: 0.12, reach: 64, dmg: 7, knock: 220, lift: 0.15, gain: 7,
      svg: `<path d="M4 14h8l3-3h4a2 2 0 0 1 0 4h-2l-2 3H4z" ${IF}/><circle cx="7" cy="7" r="2.5" ${IF}/><circle cx="13" cy="5" r="1.8" ${IF}/>`,
      cast(f, mv, act, X) {
        const fin = act.comboStep === 2, a = f.aim, k = f.facing;
        Sfx.swing('midas', fin);
        S_.swipe(f, { a0: a - k * 0.15, a1: a + k * 0.1, reach: fin ? 72 : 64, r: fin ? 30 : 24, dur: 0.1, col: '#ffd34d', width: fin ? 30 : 20,
          hit: X.o(fin ? { dmg: mv.dmg * 1.5, knock: 360 } : {}),
          onHit(t) { const c = t.center(); for (let i = 0; i < (fin ? 8 : 3); i++) S_.K.fx.add({ kind: 'star', x: c.x, y: c.y, vx: rand(-200, 200), vy: rand(-380, -120), g: 900, color: '#ffd34d', size: rand(4, 7), life: 0.6, add: true }); if (fin) KA.gild(t, 0.9); } });
      },
    },
    {
      id: 'sun_disk', name: 'Sun Disk', pose: 'lob', cost: 30, cd: 5, windup: 0.1, active: 0.06, recover: 0.2,
      dmg: 9, knock: 300, lift: 0.4, ai: { min: 80, max: 800, dy: 80, grounded: true },
      desc: 'Roll a blazing golden disk along the ground. It carves through every foe in its path and rebounds once off the arena edge.',
      svg: `<circle cx="12" cy="12" r="7" ${IF}/><circle cx="12" cy="12" r="3" ${ID}/><path d="M2 21h20" ${IS}/>`,
      cast(f, mv, act, X) {
        const dir = act.tx >= f.root.x ? 1 : -1, g = KA.ground(f.root.x, f.root.y) ?? f.root.y;
        Sfx.whoosh();
        let rb = 1;
        S_.bolt(f, { x: f.root.x + dir * 30, y: g - 26, vx: dir * 900, vy: 0, r: 24, life: 2.6, pierce: true, hitTick: 0.4, ghost: true, spin: dir * 14, hit: X.o({}),
          tick(p) {
            const isl = S_.groundBelow(p.x, p.y - 10, 200);
            if (isl) p.y = lerp(p.y, isl.top - 26, 0.5); else p.vy += 40;
            if ((p.x < 30 || p.x > W - 30) && rb > 0) { rb--; p.vx = -p.vx; p.hitSet = new Set(); p.tickT = new Map(); }
          },
          draw(c, p) { S_.glow(c, '#ffd34d', p.x, p.y, 50, 0.6); c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.fillStyle = '#ffd34d'; c.beginPath(); c.arc(0, 0, 24, 0, TAU); c.fill(); c.strokeStyle = '#b07a10'; c.lineWidth = 3; for (let i = 0; i < 8; i++) { c.beginPath(); c.moveTo(Math.cos(i * TAU / 8) * 8, Math.sin(i * TAU / 8) * 8); c.lineTo(Math.cos(i * TAU / 8) * 22, Math.sin(i * TAU / 8) * 22); c.stroke(); } c.restore(); },
        });
      },
    },
    {
      id: 'gilded_cage', name: 'Gilded Cage', pose: 'summon', cost: 35, cd: 8, windup: 0.14, active: 0.08, recover: 0.2,
      dmg: 10, knock: 480, lift: 0.6, ai: { min: 60, max: 620 },
      desc: 'Golden bars slam down around the foe nearest your aim, turning it to gold for two seconds. When the cage breaks, coins blast out.',
      svg: `<path d="M5 21V8a7 5 0 0 1 14 0v13M9 21V6M12 21V4M15 21V6" ${IS}/><path d="M3 21h18" ${IS} stroke-width="2.6"/>`,
      cast(f, mv, act, X) {
        const t = S_.nearest(f, act.tx, act.ty, 600);
        if (!t) return;
        KA.gild(t, 2); Sfx.freeze();
        const x = t.root.x, y = t.root.y;
        S_.vfx({ life: 2, draw(c, e, u) { const drop = easeOut(Math.min(1, u * 8)), a = 1 - Math.max(0, u - 0.9) / 0.1; c.globalAlpha = a; c.strokeStyle = '#ffd34d'; c.lineWidth = 5; for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(x + i * 22, y - 220 + 210 * drop - 190); c.lineTo(x + i * 22, y - 220 + 210 * drop + 10); c.stroke(); } c.beginPath(); c.ellipse(x, y - 200 + 210 * drop - 210, 50, 14, 0, 0, TAU); c.stroke(); c.globalAlpha = 1; } });
        S_.after(2, () => { S_.hitCircle(f, x, y - 60, 110, X.o({ away: true }), new Set()); for (let i = 0; i < 18; i++) S_.K.fx.add({ kind: 'star', x, y: y - 60, vx: rand(-420, 420), vy: rand(-520, -100), g: 900, color: '#ffd34d', size: rand(4, 8), life: 0.8, add: true }); Sfx.pickup(); S_.K.shake(6); });
      },
    },
    {
      id: 'pharaohs_treasury', name: 'Pharaoh\'s Treasury', pose: 'pray', windup: 0.5, active: 0.2, recover: 0.4,
      dmg: 6, knock: 260, lift: 0.4,
      desc: 'A golden sun-scarab rises over the arena and a fortune rains down: three seconds of hammering coins, and every foe still standing is turned to gold.',
      svg: `<ellipse cx="12" cy="13" rx="5" ry="7" ${IF}/><circle cx="12" cy="4" r="2.5" ${IF}/><path d="M7 10 3 7M7 15l-4 2M17 10l4-3M17 15l4 2" ${IS}/>`,
      cast(f, mv, act, X) {
        S_.K.tint('#3a2a04', 0.3, 3.2);
        const coins = [];
        S_.add({ layer: 'front', life: 3.2, owner: f, tick: new Map(),
          update(dt) {
            if (this.t < 2.8) for (let i = 0; i < 4; i++) coins.push({ x: rand(0, W), y: rand(-80, -20), vy: rand(700, 1000), rot: rand(0, 6) });
            for (const c of coins) { c.y += c.vy * dt; c.rot += dt * 10; }
            for (let i = coins.length - 1; i >= 0; i--) if (coins[i].y > H + 40) coins.splice(i, 1);
            for (const t of S_.foes(f)) { const last = this.tick.get(t) || -9; if (S_.K.time() - last < 0.3) continue; this.tick.set(t, S_.K.time()); S_.hitOne(f, t, X.o({ quiet: true, dirX: 0, dirY: 1 })); }
            if (this.t >= this.life) { for (const t of S_.foes(f)) KA.gild(t, 2); Sfx.unlock(); return false; }
          },
          draw(c) {
            const a = Math.min(1, this.t * 2, (this.life - this.t) * 3);
            S_.glow(c, '#ffd34d', W / 2, 140, 220, 0.5 * a);
            c.globalAlpha = a; c.fillStyle = '#ffd34d'; c.beginPath(); c.ellipse(W / 2, 150, 50, 70, 0, 0, TAU); c.fill(); c.fillStyle = '#b07a10'; c.fillRect(W / 2 - 2, 90, 4, 120); c.globalAlpha = 1;
            for (const k of coins) KA.coin(c, k.x, k.y, 7, k.rot);
          } });
      },
    },
  ],
});

/* ================================================================ OWL */
KIT('time', {
  blurb: 'The keeper of hours. Its clock-hand blade strikes twice through time, it can rewind its own wounds and slow the world around foes. Unleash: the Clockwork Owl stops time itself.',
  moves: [
    {
      id: 'hour_hand', name: 'Hour Hand', melee: true, pose: 'rake', poses: ['rake', 'rake', 'thrust'],
      desc: 'Two sweeps of a clock-hand blade, then a thrust whose damage strikes the foe again one second later.',
      cd: 0.32, windup: 0.06, active: 0.12, recover: 0.12, reach: 76, dmg: 7.5, knock: 240, lift: 0.18, gain: 7,
      svg: `<circle cx="12" cy="12" r="9" ${IS}/><path d="M12 12V5M12 12l5 3" ${IS} stroke-width="2.6"/>`,
      cast(f, mv, act, X) {
        const fin = act.comboStep === 2, a = f.aim, k = f.facing;
        Sfx.swing('time', fin);
        const hand = (c, e) => { S_.drawSlash(c, e, X.col, 12); if (e.px != null) KA.clockHand(c, e.px, e.py, e.ang, 80, mixHex(X.col, '#ffffff', 0.4), 8); };
        if (!fin) { S_.swipe(f, { a0: a - k * 1.0, a1: a + k * 0.7, reach: 76, r: 24, dur: 0.12, hit: X.o({}), draw: hand }); return; }
        S_.swipe(f, { a0: a - k * 0.1, a1: a + k * 0.05, reach: 82, r: 26, dur: 0.1, hit: X.o({ dmg: mv.dmg * 1.3, knock: 300 }), draw: hand,
          onHit(t) {
            const c = t.center();
            S_.vfx({ life: 1, draw(cc, e, u) { if (!t.alive) return; const tc = t.center(); S_.ring(cc, tc.x, tc.y - 80, 14, X.col, 2, 0.8); KA.clockHand(cc, tc.x, tc.y - 80, -Math.PI / 2 + u * TAU, 12, X.col, 3); } });
            S_.after(1, () => { if (t.alive) { S_.hitOne(f, t, X.o({ dmg: mv.dmg * 1.3, knock: 380, lift: 0.4, dirX: k, dirY: -0.5 })); S_.K.fx.ring(t.center().x, t.center().y, X.col, 60, 0.3, 5); Sfx.telegraph(); } });
            void c;
          } });
      },
    },
    {
      id: 'rewind', name: 'Rewind', pose: 'pray', cost: 25, cd: 9, windup: 0.06, active: 0.06, recover: 0.1,
      dmg: 12, knock: 480, lift: 0.5, ai: { hurt: 0.75, max: 900 },
      desc: 'Mark this moment. Three seconds later you snap back to where you stood, recovering the health you lost since, and the spot you leave bursts.',
      svg: `<path d="M4 12a8 8 0 1 0 3-6" ${IS}/><path d="M3 3v5h5" ${IS}/><path d="M12 8v4l3 2" ${IS}/>`,
      cast(f, mv, act, X) {
        const snap = { x: f.root.x, y: f.root.y, hp: f.hp };
        Sfx.portal();
        S_.add({ layer: 'back', life: 3, owner: f, cleanup: true,
          update() {
            if (!f.alive) return false;
            if (this.t >= this.life) {
              const from = f.center();
              S_.hitCircle(f, from.x, from.y, 110, X.o({ away: true }), new Set());
              S_.K.fx.ring(from.x, from.y, X.col, 120, 0.35, 6);
              S_.K.teleport(f, snap.x, snap.y);
              if (f.hp < snap.hp) S_.K.heal(f, snap.hp - f.hp);
              f.invuln = Math.max(f.invuln, 0.4);
              Sfx.blink();
              return false;
            }
          },
          draw(c) {
            const u = this.t / this.life;
            KA.ghost(c, snap.x, snap.y, f.s, X.col, 0.35 + Math.sin(this.t * 10) * 0.1, f.facing);
            S_.ring(c, snap.x, snap.y - 120, 16, X.col, 2, 0.9);
            c.strokeStyle = X.col; c.lineWidth = 3; c.beginPath(); c.arc(snap.x, snap.y - 120, 16, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - u)); c.stroke();
          } });
      },
    },
    {
      id: 'slow_field', name: 'Slow Field', pose: 'summon', cost: 30, cd: 8, windup: 0.12, active: 0.06, recover: 0.2,
      dmg: 2, knock: 0, lift: 0, ai: { min: 0, max: 600 },
      desc: 'Open a field of slowed time at your aim for five seconds. Foes inside crawl, and enemy projectiles that enter it nearly stop.',
      svg: `<circle cx="12" cy="12" r="9" ${IS} stroke-dasharray="3 2"/><path d="M8 7h8l-4 5 4 5H8l4-5z" ${IF}/>`,
      cast(f, mv, act, X) {
        const x = clamp(act.tx, 80, W - 80), y = clamp(act.ty, 120, H - 150);
        const fld = { x, y, r: 170, k: 0.3, team: f.team, dead: false };
        S_.fields.push(fld);
        Sfx.portal();
        S_.zone(f, { x, y, r: 170, life: 5, period: 0.25,
          onTick(z, t) { t.slowT = Math.max(t.slowT || 0, 0.35); t.slowMul = 0.3; if (t.root.vy > 0) t.root.vy *= 0.6; },
          onEnd() { fld.dead = true; },
          draw(c, z) {
            const a = Math.min(1, z.t * 4, (z.life - z.t) * 2);
            c.fillStyle = rgba(X.col, 0.08 * a); c.beginPath(); c.arc(z.x, z.y, z.r, 0, TAU); c.fill();
            S_.ring(c, z.x, z.y, z.r, X.col, 2, 0.6 * a);
            c.globalAlpha = 0.5 * a;
            for (let i = 0; i < 12; i++) { const q = i / 12 * TAU; c.fillStyle = X.col; c.fillRect(z.x + Math.cos(q) * (z.r - 12) - 2, z.y + Math.sin(q) * (z.r - 12) - 2, 4, 4); }
            KA.clockHand(c, z.x, z.y, z.t * 0.6 - Math.PI / 2, z.r * 0.55, X.col, 8);
            KA.clockHand(c, z.x, z.y, z.t * 0.15, z.r * 0.35, X.deep, 10);
            c.globalAlpha = 1;
          } });
      },
    },
    {
      id: 'clockwork_owl', name: 'Clockwork Owl', pose: 'pray', windup: 0.5, active: 0.2, recover: 0.4,
      dmg: 7, knock: 200, lift: 0.3,
      desc: 'Time stops for every foe for three seconds while a great clock\'s hands sweep the arena twelve times. Damage piles up while time is stopped, then lands all at once.',
      svg: `<circle cx="12" cy="13" r="8" ${IS}/><path d="M12 13V8M12 13l4 2" ${IS} stroke-width="2.4"/><path d="M7 5 5 2M17 5l2-3" ${IS}/>`,
      cast(f, mv, act, X) {
        S_.K.tint('#2a2414', 0.4, 3.2);
        Sfx.rift();
        for (const t of S_.foes(f)) { t.stopT = 3 * (t.kind === 'boss' ? 0.6 : 1); t.stored = 0; t.stopBonus = 1.3; t.stopOwner = f; t.status.freeze = t.stopT; t.action = null; }
        const cx = W / 2, cy = H / 2 - 40, R = 520;
        S_.add({ layer: 'back', life: 3, owner: f, n: 0,
          update() {
            const turn = this.t / 0.25;
            if (Math.floor(turn) > this.n && this.n < 12) {
              this.n++;
              for (const t of S_.foes(f)) S_.hitOne(f, t, X.o({ quiet: true, brk: 1.4 }));
              Sfx.telegraph();
            }
            if (this.t >= this.life) return false;
          },
          draw(c) {
            const a = Math.min(1, this.t * 3, (this.life - this.t) * 3);
            c.globalAlpha = 0.45 * a;
            S_.ring(c, cx, cy, R, X.col, 6, 1);
            for (let i = 0; i < 12; i++) { const q = i / 12 * TAU; c.fillStyle = X.col; c.beginPath(); c.arc(cx + Math.cos(q) * (R - 30), cy + Math.sin(q) * (R - 30), i % 3 ? 6 : 12, 0, TAU); c.fill(); }
            KA.clockHand(c, cx, cy, this.t * TAU / 0.25 / 12 * 1 - Math.PI / 2 + this.t * TAU / 3, R * 0.9, mixHex(X.col, '#ffffff', 0.4), 22);
            KA.clockHand(c, cx, cy, this.t * TAU / 3 - Math.PI / 2, R * 0.55, X.deep, 30);
            c.globalAlpha = 0.6 * a;
            const owl = typeof familiarImage === 'function' ? familiarImage('time', mixHex(X.col, '#ffffff', 0.3)) : null;
            if (owl && owl.complete && owl.naturalWidth) c.drawImage(owl, cx - 110, cy - 110, 220, 220);
            c.globalAlpha = 1;
          } });
      },
    },
  ],
});
