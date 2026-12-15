'use strict';
/* =========================================================================
   Spells: the combat runtime for spirit kits.

   Every ability in Ragdoll Spirits is a small program: data (timings, cost,
   damage) plus a cast() that builds whatever it needs out of a few
   primitives: sweeping swipes, bolts, zones, delayed strikes and
   fighter motion. Each ability brings its own draw code, so nothing looks
   like anything else. Kits live in js/kits_*.js and call KIT() to register.

   The game hands this module a kernel (bind) with the few internals it
   needs: applyHit, opponents, islands, fx, camera shake and so on.
   ========================================================================= */

const AB_ICONS = {};            // ability icons, filled in by the kits (Icons.svg falls back to these)
const KITS = {};                // spirit id -> { blurb, moves }

const Spells = (() => {
  let K = null;
  let ents = [];
  const ABIL = {};

  function bind(k) { K = k; }
  function clear() { ents = []; }
  function add(e) {
    e.t = 0;
    if (e.life == null) e.life = 1;
    ents.push(e);
    return e;
  }

  /* ----------------------------------------------------------- registry */
  function define(mv) { ABIL[mv.id] = mv; return mv; }
  function has(mv) { return !!(mv && ABIL[mv.id] && ABIL[mv.id].cast); }
  function cast(f, mv, act) {
    const A = ABIL[mv.id];
    if (!A || !A.cast) return;
    A.cast(f, act.move, act, ctxFor(f, act));
  }
  function active(f, mv, act, dt) {
    const A = ABIL[mv.id];
    if (A && typeof A.channel === "function") A.channel(f, act.move, act, dt, ctxFor(f, act));
  }

  // a per-cast helper bag: colours, the hit-option builder and the weave bonus
  function ctxFor(f, act) {
    const el = act.el || f.el;
    const E = ELEMENT_BY_ID[el] || NEUTRAL;
    const mul = (act.woven ? act.wovenMul || 1.25 : 1) * (act.mul || 1);
    return {
      el, col: E.color, deep: E.deep, aura: AURA[el] || E.color, mul,
      // hit options: damage scaled by weave, statuses from extra
      o(extra = {}) {
        const mv = act.move;
        const st = extra.st ? Object.assign({}, mv, extra.st) : mv;
        return Object.assign({ mv: st, el, dmg: (extra.dmg != null ? extra.dmg : mv.dmg) * mul, knock: mv.knock || 300, lift: mv.lift || 0.2, dirX: f.facing, dirY: 0, slot: mv.slot }, extra, { mv: st, dmg: (extra.dmg != null ? extra.dmg : mv.dmg) * mul });
      },
    };
  }

  /* ----------------------------------------------------------- queries */
  function foes(f) { return K.opponents(f).filter(t => t.alive && !t.gone && !K.blocked(t)); }
  function foesIn(f, x, y, r) { return foes(f).filter(t => { const c = t.center(); return dist(c.x, c.y, x, y) < r + 26 * t.s; }); }
  function nearest(f, x, y, maxD = 1e9, except) {
    let best = null, bd = maxD;
    for (const t of foes(f)) {
      if (except && except.has && except.has(t)) continue;
      const c = t.center(), d = dist(c.x, c.y, x, y);
      if (d < bd) { bd = d; best = t; }
    }
    return best;
  }

  // hit every foe a circle touches (once per set), knocking away from the centre unless told otherwise
  function hitCircle(f, x, y, r, o, set) {
    const out = [];
    for (const t of foes(f)) {
      if (set && set.has(t)) continue;
      const h = t.hitCircle(x, y, r);
      if (!h || t.invuln > 0) continue;
      if (set) set.add(t);
      const oo = Object.assign({ idx: h.idx, head: h.head, px: h.px, py: h.py }, o);
      if (o.away) { const c = t.center(), d = dist(c.x, c.y, x, y) || 1; oo.dirX = (c.x - x) / d || f.facing; oo.dirY = (c.y - y) / d; }
      K.applyHit(f, t, oo);
      out.push(t);
    }
    return out;
  }
  function hitSeg(f, x1, y1, x2, y2, r, o, set) {
    const out = [];
    for (const t of foes(f)) {
      if (set && set.has(t)) continue;
      const h = t.hitCapsule(x1, y1, x2, y2, r);
      if (!h || t.invuln > 0) continue;
      if (set) set.add(t);
      K.applyHit(f, t, Object.assign({ idx: h.idx, head: h.head, px: h.px, py: h.py }, o));
      out.push(t);
    }
    return out;
  }
  function hitOne(f, t, o) {
    if (!t || !t.alive || t.invuln > 0) return false;
    const c = t.center();
    K.applyHit(f, t, Object.assign({ idx: P.PELVIS, px: c.x, py: c.y }, o));
    return true;
  }

  /* ----------------------------------------------------------- terrain */
  function solidAt(x, y) {
    for (const isl of K.islands()) {
      if (x < isl.left || x > isl.right) continue;
      if (y >= isl.top && (y <= isl.top + 6 || isl.solidAt(x, y))) return isl;
    }
    return null;
  }
  function groundBelow(x, y, maxDrop = 900) {
    let best = null;
    for (const isl of K.islands()) {
      if (x < isl.left || x > isl.right || isl.top < y - 4 || isl.top - y > maxDrop) continue;
      if (!best || isl.top < best.top) best = isl;
    }
    return best;
  }

  /* ----------------------------------------------------------- primitives */
  // a swipe: an arc swept around a pivot that follows the fighter, hitting once per foe
  function swipe(f, o) {
    const s = f.s;
    const e = add({
      layer: 'front', life: o.dur || 0.16, owner: f, hitSet: new Set(), pts: [],
      update(dt) {
        const u = clamp(this.t / this.life, 0, 1), k = o.ease === 'lin' ? u : o.ease === 'tick' ? Math.min(1, (Math.floor(u * 3) + easeOut(clamp((u * 3) % 1 * 3, 0, 1))) / 3) : easeOut(u);   // 'tick': three snapping clock steps
        const n = f.pts[P.NECK];
        const px = n.x + (o.ox || 0) * f.facing * s, py = n.y + (o.oy || 8) * s;
        const ang = lerp(o.a0, o.a1, k);
        const R = o.reach * s;
        const tx = px + Math.cos(ang) * R, ty = py + Math.sin(ang) * R;
        this.pts.push({ x: tx, y: ty, ix: px + Math.cos(ang) * R * (o.inner || 0.45), iy: py + Math.sin(ang) * R * (o.inner || 0.45), a: ang });
        if (this.pts.length > 14) this.pts.shift();
        this.px = px; this.py = py; this.tx = tx; this.ty = ty; this.ang = ang;
        if (f.alive && f.mode === 'active') {
          const hits = hitSeg(f, px, py, tx, ty, (o.r || 24) * s, o.hit, this.hitSet);
          if (hits.length && o.onHit) for (const t of hits) o.onHit(t, this);
        }
        // the swing ends with its life: without this the faded trail stayed glued to the fighter
        if (this.t >= this.life + (o.linger ?? 0.12) || !f.alive || f.gone) return false;
      },
      draw(c) { o.draw ? o.draw(c, this) : drawSlash(c, this, o.col || '#ffffff', o.width || 18); },
    });
    return e;
  }

  // a bolt: a projectile with its own look and behaviour
  function bolt(f, o) {
    const col = o.col || (o.hit && o.hit.el && AURA[o.hit.el]) || (f && AURA[f.el]) || '#7ce8ff';
    // crisp muzzle-cast flare on ranged shot release
    if (K && K.fx && !o.noMuzzle && o.x != null && o.y != null && (o.vx || o.vy)) {
      const sp = Math.hypot(o.vx || 0, o.vy || 0) || 1;
      const dx = (o.vx || 0) / sp, dy = (o.vy || 0) / sp;
      K.fx.ring(o.x, o.y, col, Math.max(18, (o.r || 10) * 2.1), 0.16, 3);
      K.fx.sparks(o.x, o.y, dx, dy, col, 3, Math.min(420, sp * 0.45));
    }
    const p = add(Object.assign({
      layer: 'front', owner: f, team: f.team, x: 0, y: 0, vx: 0, vy: 0, r: 10, grav: 0, life: 2, pierce: false,
      ghost: false, homing: 0, hitSet: new Set(), tickT: new Map(), trail: [], rot: rand(0, TAU), tl: 11, reflectable: true, col,
    }, o, {
      update(dt) {
        const sc = timeScaleAt(this.x, this.y, this.team);
        dt *= sc;
        this.age = (this.age || 0) + dt;
        this.px = this.x; this.py = this.y;
        this.rot += dt * (o.spin || 6);
        if (o.tick) o.tick(this, dt);
        if (this.dead) return false;
        if (this.homing) {
          const tg = (this.target && this.target.alive && !this.target.gone) ? this.target : nearest(this.owner, this.x, this.y, o.seek || 720);
          if (tg) {
            const c = tg.chest(), sp = Math.hypot(this.vx, this.vy);
            const want = Math.atan2(c.y - this.y, c.x - this.x), cur = Math.atan2(this.vy, this.vx);
            const na = cur + clamp(angDiff(cur, want), -this.homing * dt, this.homing * dt);
            this.vx = Math.cos(na) * sp; this.vy = Math.sin(na) * sp;
          }
        }
        this.vy += this.grav * dt;
        this.x += this.vx * dt; this.y += this.vy * dt;
        this.trail.push(this.x, this.y); if (this.trail.length > this.tl * 2) this.trail.splice(0, 2);
        // fighters
        for (const t of foes(this.owner)) {
          if (this.pierce) {
            if (this.hitTick ? K.time() - (this.tickT.get(t) || -9) < this.hitTick : this.hitSet.has(t)) continue;
          } else if (this.hitSet.has(t)) continue;
          const h = t.hitCapsule(this.px, this.py, this.x, this.y, this.r);
          if (!h || t.invuln > 0) continue;
          this.hitSet.add(t); this.tickT.set(t, K.time());
          const sp = Math.hypot(this.vx, this.vy) || 1;
          const hit = Object.assign({ idx: h.idx, head: h.head, px: h.px, py: h.py, dirX: this.vx / sp, dirY: this.vy / sp, proj: this.reflectable ? this : null }, this.hit);
          if (o.onHit) { if (o.onHit(this, t, hit) !== false) K.applyHit(this.owner, t, hit); }
          else K.applyHit(this.owner, t, hit);
          if (this.dead) return false;
          if (!this.pierce) {
            this.dead = true;
            if (o.onEnd) o.onEnd(this, h.px, h.py, 'hit', t);
            else if (K && K.fx) { K.fx.ring(h.px, h.py, this.col, Math.max(24, this.r * 2.8), 0.2, 3.5); K.fx.sparks(h.px, h.py, -hit.dirX, -hit.dirY, this.col, 4, 480); }
            return false;
          }
        }
        // terrain
        if (!this.ghost) {
          const isl = solidAt(this.x, this.y);
          if (isl) {
            if (o.onGround && o.onGround(this, isl) === false) { /* handled: keep flying */ }
            else {
              this.dead = true;
              const gy = Math.min(this.y, isl.top + 2);
              if (o.onEnd) o.onEnd(this, this.x, gy, 'ground');
              else if (K && K.fx) { K.fx.ring(this.x, gy, this.col, Math.max(20, this.r * 2.2), 0.18, 2.5); K.fx.burst(this.x, gy, this.col, 4, 180, { size: 3.5, life: 0.25 }); }
              return false;
            }
          }
        }
        if (this.age >= this.life || this.x < -600 || this.x > W + 600 || this.y > H + 500 || this.y < -1400) {
          this.dead = true;
          if (o.onEnd) o.onEnd(this, this.x, this.y, 'expire');
          return false;
        }
      },
      draw(c) {
        if (o.draw) o.draw(c, this);
        else drawBoltDefault(c, this, this.col);
      },
    }));
    return p;
  }

  // a zone: lives a while, ticks on foes inside, draws itself (behind fighters by default)
  function zone(f, o) {
    return add(Object.assign({ layer: 'back', owner: f, team: f.team, x: 0, y: 0, r: 100, life: 3, period: 0.5, acc: 0, hitSet: new Set() }, o, {
      update(dt) {
        if (o.follow) { const c = o.follow(); this.x = c.x; this.y = c.y; }
        if (o.step) o.step(this, dt);
        if (this.dead) return false;
        this.acc -= dt;
        if (this.acc <= 0 && this.period > 0) {
          this.acc = this.period;
          for (const t of foes(this.owner)) {
            const c = t.center();
            const inside = o.rect ? Math.abs(c.x - this.x) < this.w / 2 && c.y > this.y - this.h && c.y < this.y + 30 : dist(c.x, c.y, this.x, this.y) < this.r + 20 * t.s;
            if (inside) { if (o.onTick) o.onTick(this, t); else hitOne(this.owner, t, Object.assign({ quiet: true }, this.hit)); }
          }
        }
        if (this.t >= this.life) { if (o.onEnd) o.onEnd(this); return false; }
      },
      draw(c) { if (o.draw) o.draw(c, this); },
    }));
  }

  // run fn after a delay (in game time)
  function after(sec, fn) { return add({ layer: 'none', life: sec, update() { if (this.t >= this.life) { fn(); return false; } }, draw() {} }); }
  // a visual-only effect: draw(c, e, u) with u = 0..1 over its life
  function vfx(o) {
    return add(Object.assign({ layer: 'front', life: 0.5 }, o, {
      update(dt) { if (o.step) o.step(this, dt); if (this.t >= this.life) return false; },
      draw(c) { o.draw(c, this, clamp(this.t / this.life, 0, 1)); },
    }));
  }

  /* ----------------------------------------------------------- Unleash gimmicks
     Every Unleash leaves a timed rule on its caster after the opening spectacle: { name, life, col,
     hit(t, o, dmg), kill(t), lethal(), cast(mv, act), tick(dt), end(), draw(c) }. The game calls the
     hooks (gimTick, applyHit, kill, fireMove); this draws its banner and a draining crest over the
     caster so the player always knows the rule is live and how long it has left. */
  function gimmick(f, g) {
    if (f.gim) { const old = f.gim; f.gim = null; if (old.end) old.end(); }
    g.t = 0; g.f = f; f.gim = g;
    const col = g.col || AURA[f.el] || '#ffffff', hot = mixHex(col, '#ffffff', 0.6);
    const c0 = f.center();
    if (g.silent) return g;                                   // internal window: no banner, no crest
    if (K && K.fx) { K.fx.text(c0.x, c0.y - 160, g.name, hot, 26, { dur: 1.3 }); K.fx.ring(c0.x, c0.y, col, 150, 0.45, 6); }
    add({ layer: 'front', life: g.life + 1, owner: f,
      update() { if (f.gim !== g || !f.alive) return false; },
      draw(c) {
        const h = f.pts[P.HEAD], x = h.x, y = h.y - 46 * f.s, left = clamp(1 - g.t / g.life, 0, 1);
        const a = Math.min(1, g.t * 4) * (left < 0.15 && Math.floor(g.t * 8) % 2 ? 0.45 : 1);   // blinks as it runs out
        c.save(); c.globalAlpha = a;
        // the crest: a diamond with a draining rim and the rule's name
        c.fillStyle = 'rgba(8,10,18,0.7)'; c.beginPath(); c.moveTo(x, y - 11); c.lineTo(x + 11, y); c.lineTo(x, y + 11); c.lineTo(x - 11, y); c.closePath(); c.fill();
        c.lineWidth = 3; c.strokeStyle = rgba(col, 0.35); c.stroke();
        c.strokeStyle = hot; c.lineCap = 'round'; c.beginPath(); c.arc(x, y, 15, -Math.PI / 2, -Math.PI / 2 + TAU * left); c.stroke();
        c.fillStyle = hot; c.beginPath(); c.arc(x, y, 3.5 + Math.sin(g.t * 10) * 1, 0, TAU); c.fill();
        c.font = '800 11px Oxanium, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'bottom';
        c.lineWidth = 3; c.strokeStyle = 'rgba(6,8,14,0.85)'; c.strokeText(g.name, x, y - 18); c.fillStyle = hot; c.fillText(g.name, x, y - 18);
        c.restore();
        if (g.draw) g.draw(c);
      } });
    return g;
  }

  /* ----------------------------------------------------------- motion */
  function dash(f, vx, vy, t) { f.dash = { t, vx, vy }; f.root.grounded = false; f.root.plat = null; }
  function leap(f, vx, vy) { f.root.vx = vx; f.root.vy = vy; f.root.grounded = false; f.root.plat = null; }
  function speedBuff(f, mul, t) { f.baseSpeed = f.baseSpeed || f.speed; f.speed = f.baseSpeed * mul; f.speedBuffT = t; }
  function pull(t, x, y, k) {
    if (!t.alive) return;
    if (t.mode === 'active') { const c = t.center(), d = dist(c.x, c.y, x, y) || 1; t.root.vx = lerp(t.root.vx, (x - c.x) / d * k, 0.25); t.root.vy = lerp(t.root.vy, (y - c.y) / d * k * 0.6, 0.25); if (t.root.vy < -40) { t.root.grounded = false; t.root.plat = null; } }
  }

  /* ----------------------------------------------------------- time fields (the Owl) */
  const fields = [];
  function timeScaleAt(x, y, team) {
    let k = 1;
    for (const z of fields) if (!z.dead && z.team !== team && dist(x, y, z.x, z.y) < z.r) k = Math.min(k, z.k);
    return k;
  }

  /* ----------------------------------------------------------- manifestation
     The bonded spirit appears full size behind its tamer for an Unleash (or a boss Awakening):
     the beast's emblem, huge and translucent, rising with a halo of runes. */
  function manifest(f, o = {}) {
    const col = AURA[f.el] || '#fff', hot = mixHex(col, '#ffffff', 0.55), deep = mixHex(col, '#05040c', 0.55);
    const motes = [];
    for (let i = 0; i < 26; i++) motes.push({ a: i / 26 * TAU + Math.sin(i * 12.9) * 0.4, r: 0.75 + ((i * 37) % 11) / 11 * 0.55, d: ((i * 53) % 17) / 17 * 0.35, s: 2 + (i % 3) });
    return add({
      layer: 'back', life: o.dur || 1.6, owner: f,
      update() { if (this.t >= this.life) return false; },
      draw(c) {
        const u = clamp(this.t / this.life, 0, 1);
        const a = u < 0.15 ? u / 0.15 : u > 0.78 ? (1 - u) / 0.22 : 1;
        const fc = f.center();
        const gx = o.x != null ? o.x : fc.x, gy = (o.ground != null ? o.ground : fc.y + 70);
        // the beast rises above and behind its tamer so the hero stays readable in front of it
        const cx = o.x != null ? o.x : gx - f.facing * 70, cy = (o.y != null ? o.y : fc.y - 200) - easeOut(Math.min(1, u * 1.6)) * 30;
        const S = (o.size || 300) * (0.7 + 0.3 * easeOut(Math.min(1, u * 2.2)));
        const rise = easeOut(Math.min(1, u * 2.5));
        c.save();
        // 1) ground sigil: a squashed, slowly turning rune circle under the tamer
        c.save(); c.translate(gx, gy); c.scale(1, 0.28);
        const R0 = S * 0.55 * rise;
        c.globalAlpha = 0.55 * a; c.strokeStyle = col; c.lineWidth = 3;
        c.beginPath(); c.arc(0, 0, R0, 0, TAU); c.stroke();
        c.globalAlpha = 0.35 * a; c.lineWidth = 2;
        c.beginPath(); c.arc(0, 0, R0 * 0.72, 0, TAU); c.stroke();
        c.rotate(this.t * 1.4);
        c.beginPath();
        for (let i = 0; i <= 6; i++) { const q = i * TAU * 2 / 6; const px = Math.cos(q) * R0 * 0.72, py = Math.sin(q) * R0 * 0.72; i ? c.lineTo(px, py) : c.moveTo(px, py); }
        c.stroke();
        c.globalAlpha = 0.7 * a; c.fillStyle = hot;
        for (let i = 0; i < 10; i++) { const q = i / 10 * TAU; c.save(); c.translate(Math.cos(q) * R0 * 0.86, Math.sin(q) * R0 * 0.86); c.rotate(q); c.fillRect(-5, -3, 10, 6); c.restore(); }
        c.restore();
        // 2) light pillar rising out of the sigil
        c.globalCompositeOperation = 'lighter';
        const ph = S * 1.25 * rise, pw = S * 0.16 * (1 - 0.4 * u);
        const g = c.createLinearGradient(0, gy - ph, 0, gy);
        g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.55, col); g.addColorStop(1, hot);
        c.globalAlpha = 0.1 * a; c.fillStyle = g; c.fillRect(gx - pw, gy - ph, pw * 2, ph);
        c.globalAlpha = 0.16 * a; c.fillRect(gx - pw * 0.2, gy - ph, pw * 0.4, ph);
        Glow.draw(c, col, cx, cy, S * 0.7, 0.16 * a);
        // 3) motes spiral in toward the beast while it forms, then burst out on release
        for (const m of motes) {
          const k = clamp((u - m.d) / 0.5, 0, 1);
          const rr = (u < 0.7 ? (1 - easeOut(k)) * m.r : 0.15 + (u - 0.7) / 0.3 * m.r * 1.4) * S * 0.75;
          const ang = m.a + u * 3.2;
          c.globalAlpha = (u < 0.7 ? k : 1 - (u - 0.7) / 0.3) * 0.9;
          c.fillStyle = m.s > 3 ? '#ffffff' : hot;
          c.fillRect(cx + Math.cos(ang) * rr - m.s / 2, cy + Math.sin(ang) * rr * 0.8 - m.s / 2, m.s, m.s);
        }
        // 4) the beast itself: translucent, larger, with a bright rim echo behind it
        c.globalCompositeOperation = 'source-over';
        const img = typeof familiarImage === 'function' ? familiarImage(f.el, mixHex(col, '#ffffff', 0.35)) : null;
        if (img && img.complete && img.naturalWidth) {
          c.save(); c.translate(cx, cy); if (f.facing < 0) c.scale(-1, 1);
          const sw = 1 + 0.03 * Math.sin(this.t * 9);
          c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.18 * a;
          c.drawImage(img, -S * 0.56 * sw, -S * 0.56 * sw, S * 1.12 * sw, S * 1.12 * sw);
          c.globalCompositeOperation = 'source-over'; c.globalAlpha = 0.45 * a * rise;
          c.drawImage(img, -S / 2, -S / 2, S, S);
          c.restore();
        }
        // 5) release: a shock ring as the beast lunges forward
        if (u > 0.62) {
          const r = (u - 0.62) / 0.38;
          c.globalCompositeOperation = 'lighter'; c.globalAlpha = (1 - r) * 0.7; c.strokeStyle = hot; c.lineWidth = 6 * (1 - r) + 1;
          c.beginPath(); c.ellipse(cx, cy, S * (0.3 + r * 0.6), S * (0.3 + r * 0.6) * 0.75, 0, 0, TAU); c.stroke();
          c.strokeStyle = deep; c.globalCompositeOperation = 'source-over'; c.globalAlpha = (1 - r) * 0.35; c.lineWidth = 2;
          c.beginPath(); c.ellipse(cx, cy, S * (0.36 + r * 0.7), S * (0.36 + r * 0.7) * 0.75, 0, 0, TAU); c.stroke();
        }
        c.restore();
      },
    });
  }

  /* ----------------------------------------------------------- update / draw */
  function update(dt) {
    for (let i = fields.length - 1; i >= 0; i--) if (fields[i].dead) fields.splice(i, 1);
    const keep = [];
    for (const e of ents) {
      if (e.dead) continue;
      e.t += dt;
      const r = e.update(dt);
      if (r === false || e.dead) { e.dead = true; continue; }
      keep.push(e);
    }
    ents = keep;
  }
  function draw(c, layer) {
    for (const e of ents) {
      if (e.dead || (e.layer || 'front') !== layer) continue;
      c.save();
      try { e.draw(c); } catch (err) { /* a broken draw must never stop the frame */ }
      c.restore();
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }
  // reflect a bolt back at its owner (Perfect Ward)
  function reflect(p, by) {
    if (!p || p.dead) return false;
    p.owner = by; p.team = by.team;
    p.vx = -p.vx * 1.15; p.vy = -p.vy * 0.6 - 60;
    p.hitSet = new Set(); p.tickT = new Map();
    p.age = 0; p.life = Math.max(1.2, p.life * 0.6);
    p.reflected = true;
    return true;
  }
  // wipe enemy bolts in a radius (counters such as Thunderclap and Screech)
  function eraseBolts(team, x, y, r) {
    let n = 0;
    for (const e of ents) if (!e.dead && e.vx != null && e.team && e.team !== team && e.owner && dist(e.x, e.y, x, y) < r) { e.dead = true; n++; K.fx.burst(e.x, e.y, '#ffffff', 6, 160); }
    return n;
  }
  function removeOwnedBy(f) { for (const e of ents) if (e.owner === f && e.cleanup) e.dead = true; }

  /* ----------------------------------------------------------- drawing kit */
  function glow(c, col, x, y, r, a = 1) { c.globalCompositeOperation = 'lighter'; Glow.draw(c, col, x, y, r, a); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; }
  function drawOrb(c, x, y, r, col) {
    glow(c, col, x, y, r * 2.8, 0.72);
    c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    c.fillStyle = mixHex(col, '#ffffff', 0.68); c.beginPath(); c.arc(x, y, r * 0.66, 0, TAU); c.fill();
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(x - r * 0.2, y - r * 0.2, r * 0.28, 0, TAU); c.fill();
  }
  function drawBoltDefault(c, p, col) {
    const r = p.r || 10, ang = Math.atan2(p.vy || 0, p.vx || 1);
    trail(c, p, col, Math.max(4, r * 1.15), 0.65);
    glow(c, col, p.x, p.y, r * 3.0, 0.72);
    c.save(); c.translate(p.x, p.y); c.rotate(ang);
    // directional spirit spearhead with luminous core
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(r * 1.85, 0);
    c.quadraticCurveTo(r * 0.3, -r * 0.92, -r * 1.1, 0);
    c.quadraticCurveTo(r * 0.3, r * 0.92, r * 1.85, 0);
    c.closePath(); c.fill();
    c.fillStyle = mixHex(col, '#ffffff', 0.78);
    c.beginPath();
    c.moveTo(r * 1.35, 0);
    c.quadraticCurveTo(r * 0.25, -r * 0.48, -r * 0.55, 0);
    c.quadraticCurveTo(r * 0.25, r * 0.48, r * 1.35, 0);
    c.closePath(); c.fill();
    // orbiting binding arcs
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = rgba(mixHex(col, '#ffffff', 0.4), 0.65); c.lineWidth = 1.5;
    c.beginPath(); c.arc(0, 0, r * 1.25, p.rot, p.rot + 1.2); c.stroke();
    c.beginPath(); c.arc(0, 0, r * 1.25, p.rot + Math.PI, p.rot + Math.PI + 1.2); c.stroke();
    c.restore();
  }
  // a swept slash: a crescent ribbon through the swipe's recent tips
  function drawSlash(c, e, col, width) {
    const pts = e.pts;
    if (pts.length < 2) return;
    const a = e.t <= e.life ? 1 - clamp(e.t / e.life, 0, 1) * 0.5 : 0.5 * (1 - clamp((e.t - e.life) / 0.12, 0, 1));
    c.globalCompositeOperation = 'lighter';
    for (let i = 1; i < pts.length; i++) {
      const u = i / pts.length;
      c.strokeStyle = rgba(col, 0.55 * u * a); c.lineWidth = width * u; c.lineCap = 'round';
      c.beginPath(); c.moveTo(pts[i - 1].x, pts[i - 1].y); c.lineTo(pts[i].x, pts[i].y); c.stroke();
    }
    c.strokeStyle = rgba('#ffffff', 0.8 * a); c.lineWidth = width * 0.22;
    c.beginPath(); c.moveTo(pts[0].x, pts[0].y); for (const p of pts) c.lineTo(p.x, p.y); c.stroke();
    c.globalCompositeOperation = 'source-over';
  }
  // three parallel rake lines (claws): drawn across a swipe's path
  function drawClaws(c, e, col, n = 3, gap = 9) {
    const pts = e.pts;
    if (pts.length < 2) return;
    const a = 1 - clamp(e.t / e.life, 0, 1) * 0.4;
    const p0 = pts[0], p1 = pts[pts.length - 1];
    const dx = p1.x - p0.x, dy = p1.y - p0.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    for (let k = 0; k < n; k++) {
      const off = (k - (n - 1) / 2) * gap;
      c.strokeStyle = rgba(col, 0.75 * a); c.lineWidth = 5;
      c.beginPath();
      for (let i = 0; i < pts.length; i++) { const p = pts[i], w = Math.sin(i / (pts.length - 1) * Math.PI); const q = off * (0.6 + 0.4 * w); i ? c.lineTo(p.x + nx * q, p.y + ny * q) : c.moveTo(p.x + nx * q, p.y + ny * q); }
      c.stroke();
      c.strokeStyle = rgba('#ffffff', 0.85 * a); c.lineWidth = 1.6; c.stroke();
    }
    c.globalCompositeOperation = 'source-over';
  }
  function feather(c, x, y, ang, len, col, w = 0.32) {
    c.save(); c.translate(x, y); c.rotate(ang);
    c.fillStyle = col;
    c.beginPath(); c.moveTo(len * 0.55, 0);
    c.quadraticCurveTo(0, -len * w, -len * 0.5, -len * 0.05);
    c.lineTo(-len * 0.45, len * 0.05);
    c.quadraticCurveTo(0, len * w, len * 0.55, 0); c.fill();
    c.strokeStyle = rgba(mixHex(col, '#ffffff', 0.55), 0.45); c.lineWidth = 1.1;
    c.beginPath(); c.moveTo(-len * 0.6, 0); c.lineTo(len * 0.5, 0); c.stroke();
    c.restore();
  }
  /* Layered living flame: a cluster of tongues in four heat bands (ember red rim, orange body,
     gold, white-hot core) that flicker and sway independently, with licks that tear off the tips.
     Drawn pointing along `ang` (default straight up) from its base at (x, y). */
  const FIRE_BANDS = [['#9e1f0b', 1, 1], ['#ff5418', 0.8, 0.86], ['#ffa62c', 0.58, 0.7], ['#fff2b8', 0.32, 0.5]];
  function fire(c, x, y, o = {}) {
    const h = o.h || 80, w = o.w || 30, t = o.t || 0, a = o.a == null ? 1 : o.a, n = Math.max(1, o.n || 5), sd = o.seed || 0;
    if (a <= 0.02 || h < 2) return;
    c.save(); c.translate(x, y); c.rotate((o.ang == null ? -Math.PI / 2 : o.ang) + Math.PI / 2);
    if (o.glow !== false) glow(c, '#ff7a2a', 0, -h * 0.35, Math.max(h, w) * 0.95, 0.55 * a);
    for (let L = 0; L < FIRE_BANDS.length; L++) {
      const [col, sh, sw] = FIRE_BANDS[L];
      c.globalCompositeOperation = L >= 2 ? 'lighter' : 'source-over';
      c.globalAlpha = a * (L === 0 ? 0.85 : L === 3 ? 0.9 : 0.95);
      c.fillStyle = col;
      c.beginPath();
      for (let i = 0; i < n; i++) {
        const k = n === 1 ? 0 : i / (n - 1) - 0.5, edge = Math.abs(k) * 2;
        if (L === 3 && edge > 0.7) continue;
        const bx = k * w * 1.05 * (1 - L * 0.12);
        const hi = h * sh * (1 - edge * 0.55) * (0.72 + 0.28 * Math.sin(t * 13 + i * 2.3 + sd) * Math.sin(t * 7.1 + i * 1.3 + sd * 0.7));
        const wi = w * (n === 1 ? 0.5 : 0.34) * sw * (1 - edge * 0.25);
        const sway = (Math.sin(t * 9 + i * 1.7 + sd) * 0.6 + Math.sin(t * 17 + i) * 0.25) * w * 0.32 + k * w * 0.25;
        c.moveTo(bx - wi, 0);
        c.bezierCurveTo(bx - wi * 1.05, -hi * 0.45, bx + sway * 0.4 - wi * 0.35, -hi * 0.75, bx + sway, -hi);
        c.bezierCurveTo(bx + sway * 0.4 + wi * 0.35, -hi * 0.75, bx + wi * 1.05, -hi * 0.45, bx + wi, 0);
        c.quadraticCurveTo(bx, wi * 0.9, bx - wi, 0);
      }
      c.fill();
    }
    // licks that tear off the tips and rise away, shrinking and cooling
    c.globalCompositeOperation = 'lighter';
    const licks = o.licks == null ? Math.min(4, n) : o.licks;
    for (let i = 0; i < licks; i++) {
      const ph = (t * 2.4 + i * 0.37 + sd * 0.13) % 1, k = (((i * 0.618 + sd * 0.31) % 1) - 0.5) * w * 0.9;
      const ly = -h * (0.72 + ph * 0.6), r = w * 0.16 * (1 - ph);
      if (r < 0.8) continue;
      c.globalAlpha = a * (1 - ph) * 0.85; c.fillStyle = ph < 0.4 ? '#ffb238' : '#ff5418';
      c.beginPath(); c.ellipse(k + Math.sin(t * 8 + i) * w * 0.15, ly, r, r * 1.7, 0, 0, TAU); c.fill();
    }
    c.restore(); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }
  function star(c, x, y, r, col, rot = 0, pts = 4, inner = 0.25) {
    c.save(); c.translate(x, y); c.rotate(rot); c.fillStyle = col; c.beginPath();
    for (let i = 0; i < pts * 2; i++) { const a = i / (pts * 2) * TAU, rr = i % 2 ? r * inner : r; i ? c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : c.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    c.closePath(); c.fill(); c.restore();
  }
  function ring(c, x, y, r, col, w, a = 1) { c.globalAlpha = a; c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.arc(x, y, Math.max(0.1, r), 0, TAU); c.stroke(); c.globalAlpha = 1; }
  function trail(c, p, col, w, a = 0.5) {
    const tr = p.trail; if (tr.length < 4) return;
    c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    const n = tr.length / 2;
    for (let i = 2; i < tr.length; i += 2) {
      const u = (i / 2) / n;
      c.strokeStyle = rgba(col, a * (0.18 + 0.82 * u)); c.lineWidth = Math.max(1.2, w * (0.22 + 0.92 * u));
      c.beginPath(); c.moveTo(tr[i - 2], tr[i - 1]); c.lineTo(tr[i], tr[i + 1]); c.stroke();
    }
    const mid = Math.floor(n * 0.35) * 2;
    if (tr.length - mid >= 4) {
      c.strokeStyle = rgba(mixHex(col, '#ffffff', 0.72), Math.min(0.85, a * 1.1));
      c.lineWidth = Math.max(1, w * 0.28);
      c.beginPath(); c.moveTo(tr[mid], tr[mid + 1]);
      for (let i = mid + 2; i < tr.length; i += 2) c.lineTo(tr[i], tr[i + 1]);
      c.stroke();
    }
    c.globalCompositeOperation = 'source-over';
  }
  /* ---- basic-shot kit: every ranged basic is built from these, so they share one anatomy:
     a translucent tapered ribbon (solid colour at low alpha: the pixel pass blends it as real
     see-through light), a shaped head with a hot core, things shed along the path, and a
     layered impact. */
  // tapered ribbon along the shot's trail: thin and faint at the tail, full width at the head
  function ribbon(c, p, col, w, a = 0.42, sway = 0) {
    const tr = p.trail, n = tr.length / 2; if (n < 3) return;
    const L = [], R = [];
    for (let i = 0; i < n; i++) {
      const j = Math.max(1, Math.min(n - 1, i)), dx = tr[j * 2] - tr[j * 2 - 2], dy = tr[j * 2 + 1] - tr[j * 2 - 1], l = Math.hypot(dx, dy) || 1;
      const nx = -dy / l, ny = dx / l, u = i / (n - 1), ww = w * 0.5 * Math.pow(u, 0.75);
      const sw = sway ? Math.sin((p.age || 0) * 18 + i * 0.9) * sway * u : 0;
      L.push(tr[i * 2] + nx * (ww + sw), tr[i * 2 + 1] + ny * (ww + sw)); R.push(tr[i * 2] - nx * (ww - sw), tr[i * 2 + 1] - ny * (ww - sw));
    }
    c.save(); c.globalAlpha *= a; c.fillStyle = col; c.beginPath(); c.moveTo(L[0], L[1]);
    for (let i = 2; i < L.length; i += 2) c.lineTo(L[i], L[i + 1]);
    for (let i = R.length - 2; i >= 0; i -= 2) c.lineTo(R[i], R[i + 1]);
    c.closePath(); c.fill(); c.restore();
  }
  // shed something along the path every `gap` seconds (embers, drips, glitter, fragments)
  function shed(p, gap, fn) { const t = p.age || 0; if (t - (p._shedT || 0) >= gap) { p._shedT = t; fn(); } }
  // a layered impact: a flash star, a ring and sparks thrown back along the shot's path
  function impact(x, y, col, big, p) {
    if (!K || !K.fx) return;
    const s = big ? 1.5 : 1;
    K.fx.ring(x, y, col, 26 * s, 0.22, 3 * s);
    K.fx.ring(x, y, '#ffffff', 14 * s, 0.12, 2);
    K.fx.add({ kind: 'star', x, y, color: mixHex(col, '#ffffff', 0.5), size: 16 * s, life: 0.14, grow: 1.5 });
    const sp = p ? Math.hypot(p.vx, p.vy) || 1 : 1;
    K.fx.sparks(x, y, p ? -p.vx / sp : 0, p ? -p.vy / sp : -1, col, big ? 7 : 4, 520);
  }
  // a wobbling, tapered limb (tentacles, tails, vines, tongues)
  function limb(c, x0, y0, x1, y1, w0, w1, col, wob = 0, ph = 0, n = 14) {
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    const L = [], R = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, wv = Math.sin(u * Math.PI * 2 + ph) * wob * Math.sin(u * Math.PI);
      const x = x0 + dx * u + nx * wv, y = y0 + dy * u + ny * wv, w = lerp(w0, w1, u) / 2;
      L.push([x + nx * w, y + ny * w]); R.push([x - nx * w, y - ny * w]);
    }
    c.fillStyle = col; c.beginPath(); c.moveTo(L[0][0], L[0][1]);
    for (const p of L) c.lineTo(p[0], p[1]);
    for (let i = R.length - 1; i >= 0; i--) c.lineTo(R[i][0], R[i][1]);
    c.closePath(); c.fill();
    return L.map((p, i) => [(p[0] + R[i][0]) / 2, (p[1] + R[i][1]) / 2]);
  }
  function bolt2d(c, x0, y0, x1, y1, col, w = 3, jag = 18) {
    const n = Math.max(3, Math.floor(dist(x0, y0, x1, y1) / 24));
    c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(x0, y0);
    for (let i = 1; i < n; i++) { const u = i / n; c.lineTo(lerp(x0, x1, u) + rand(-jag, jag), lerp(y0, y1, u) + rand(-jag, jag)); }
    c.lineTo(x1, y1); c.stroke();
  }

  return {
    bind, clear, add, define, has, cast, active, update, draw, reflect, eraseBolts, removeOwnedBy,
    foes, foesIn, nearest, hitCircle, hitSeg, hitOne, solidAt, groundBelow,
    swipe, bolt, zone, after, vfx, dash, leap, pull, speedBuff, manifest, gimmick, fields, timeScaleAt,
    glow, fire, drawOrb, drawSlash, drawClaws, feather, star, ring, trail, limb, bolt2d, ribbon, shed, impact,
    get K() { return K; }, get ents() { return ents; },
  };
})();

/* ------------------------------------------------------------------ KIT
   Register a spirit's kit. moves: [basic, spell 1, spell 2, unleash].
   Each move: data + cast(f, mv, act, X) (+ optional active(f, mv, act, dt, X)).
   icon: inner SVG (24x24) for the ability. */
function KIT(id, def) {
  const slots = ['main', 'p1', 'p2', 'ult'];
  const isRangedKit = def.moves[0] && !def.moves[0].melee;
  def.moves.forEach((mv, i) => {
    mv.slot = slots[i];
    mv.kind = 'spell';
    if (!mv.type) mv.type = i === 0 ? (mv.melee ? 'melee' : 'ranged') : i === 3 ? 'unleash' : 'power';
    if (mv.svg) { AB_ICONS['ab_' + mv.id] = mv.svg; mv.icon = 'ab_' + mv.id; }
    if (mv.windup == null) mv.windup = 0.1;
    if (mv.active == null) mv.active = 0.1;
    if (mv.recover == null) mv.recover = 0.2;
    if (mv.cd == null) mv.cd = i === 0 ? 0.4 : i === 3 ? 1 : 4;
    if (i === 0 && !mv.combo) mv.combo = { n: 3 };
    // Ranged spirit balance: trade safe distance for fairer fire rate, damage, knockback & energy gain vs melee
    if (i === 0 && mv.type === 'ranged') {
      // (about 55% of a melee basic's damage per second: range and safety pay for the rest)
      mv.cd = Math.max(mv.cd, 0.42) * 1.05;
      mv.windup = Math.max(mv.windup, 0.12);
      if (mv.dmg != null) mv.dmg = Math.max(1, Math.round(mv.dmg * 0.9 * 10) / 10);
      if (mv.knock != null) mv.knock = Math.round(mv.knock * 0.82);
      if (mv.gain != null) mv.gain = Math.round(mv.gain * 0.85 * 10) / 10;
    } else if (isRangedKit && (i === 1 || i === 2)) {
      mv.cd = Math.round(mv.cd * 1.08 * 100) / 100;
    }
    Spells.define(mv);
  });
  KITS[id] = def;
}
