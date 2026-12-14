'use strict';
/* =========================================================================
   Fighter: an active ragdoll. Eleven verlet points joined by bones are
   pulled toward an animated pose by "muscles". Hits shove the points
   around; big hits drop muscle strength to zero (tumble) and the body
   flies limp until it settles and stands itself back up.
   A light platformer "root" (feet position) drives movement while active.
   ========================================================================= */

const HOST_KINDS = new Set(['grunt', 'caster', 'brute', 'stalker', 'warden', 'shaman', 'mite', 'flyer', 'reaver', 'toller']);
const P = { HEAD: 0, NECK: 1, PELVIS: 2, FELB: 3, FHAND: 4, BELB: 5, BHAND: 6, FKNEE: 7, FFOOT: 8, BKNEE: 9, BFOOT: 10 };
// bones: [a, b, hurt radius]
const SEGS = [
  [1, 0, 0], [1, 2, 9],
  [1, 3, 6], [3, 4, 6], [1, 5, 6], [5, 6, 6],
  [2, 7, 7], [7, 8, 6], [2, 9, 7], [9, 10, 6],
];
const BONE_LEN = [17, 45, 24, 24, 24, 24, 29, 28, 29, 28];
const MUSCLE = [0.15, 0.22, 0.27, 0.16, 0.24, 0.16, 0.23, 0.15, 0.24, 0.15, 0.24];
const MUSCLE_DAMP = 0.22;
// inverse masses: heavy trunk, light extremities, so limbs whip around the body
const INV_MASS = [0.8, 0.35, 0.3, 0.88, 0.92, 0.88, 0.92, 0.75, 1, 0.75, 1];
// soft joint limits [a, b, minLen, maxLen] in unscaled units
const JOINT_LIMITS = [
  [2, 8, 36, 58], [2, 10, 36, 58],     // knees never fold flat
  [1, 4, 18, 49], [1, 6, 18, 49],      // elbows never fold flat
  [1, 7, 52, 80], [1, 9, 52, 80],      // thighs stay below the chest
  [0, 2, 56, 64],                      // head stays on the spine
  [0, 3, 22, 60], [0, 5, 22, 60],      // arms can't fold over the face
];
const HEAD_R = 13;
const ROOT_G = 2700;
const BODY_G = 2700;

// hit stun scale: how long a hit takes control away (the knock-back stagger and the tumble)
const HITSTUN = 0.8;

class Fighter {
  // the world-space point light comes from (the realm's sun), and the realm's rim-light tint
  static SUN = { x: 1200, y: 200, rim: '#ffd7a0' };
  static _ramps = new Map();
  static PASSES = 4;   // limbPass bands, darkest-wide first; the base tone is pass 4 (no thin streak lines on top)
  static BASE_PASS = 4;
  static MARKINGS = false;   // spirit body markings on tamers: off, bodies stay clean
  // a 3-step ramp for a body colour: shadows shift cool, highlights warm, rim in realm light
  static ramp(col) {
    const key = col + Fighter.SUN.rim;
    let R = Fighter._ramps.get(key);
    if (!R) {
      // a soft, luminous hue-shifted ramp: gentle cool shadows (never harsh dark), warm highlights,
      // and a bright reflected bounce picking up the realm's rim light on the shadow side
      // graduated: every band sits only a small step from its neighbour, so the form turns
      // smoothly from the lit edge to the shadow side instead of jumping between three tones
      const dark = mixHex(col, '#4c5683', 0.15), half = mixHex(col, '#646e99', 0.07), hi = mixHex(col, '#fff6e0', 0.38);
      R = { dark, core: mixHex(col, '#4a527c', 0.18), half, hi,
        q1: mixHex(dark, half, 0.5), q2: mixHex(half, col, 0.5), q3: mixHex(col, hi, 0.4),
        rim: mixHex(col, Fighter.SUN.rim, 0.7), bounce: mixHex(dark, Fighter.SUN.rim, 0.44) };
      if (Fighter._ramps.size > 400) Fighter._ramps.clear();
      Fighter._ramps.set(key, R);
    }
    return R;
  }
  // one lit pass over a limb bone (A→B, width W0, light direction lx,ly), shared by the in-game
  // fighters and the shop mannequin. Across the limb, from the lit side: a short soft highlight,
  // the base tone, a halftone, the core shadow, then a thin reflected light at the shadow edge.
  static limbPass(ctx, ax, ay, bx, by, W0, col, lx, ly, pass) {
    let nx = -(by - ay), ny = bx - ax; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
    if (nx * lx + ny * ly < 0) { nx = -nx; ny = -ny; }
    const R = Fighter.ramp(col);
    let c, wd, o, t0 = 0, t1 = 1;
    if (pass === 1) { c = R.q1; wd = W0 * 0.86; o = W0 * 0.07; }
    else if (pass === 2) { c = R.half; wd = W0 * 0.72; o = W0 * 0.14; }
    else if (pass === 3) { c = R.q2; wd = W0 * 0.61; o = W0 * 0.195; }
    else if (pass === 4) { c = col; wd = W0 * 0.5; o = W0 * 0.25; }
    else if (pass === 5) { if (W0 <= 7) return; c = R.q3; wd = W0 * 0.27; o = W0 * 0.3; t0 = 0.08; t1 = 0.7; }
    else if (pass === 6) { if (W0 <= 7) return; c = R.core; wd = W0 * 0.14; o = -W0 * 0.3; }
    else if (pass === 7) { if (W0 <= 8 || nl < W0 * 0.6) return; c = R.bounce; wd = W0 * 0.1; o = -W0 * 0.45; }
    else { if (W0 <= 7 || nl < W0 * 0.9) return; c = R.hi; wd = W0 * 0.14; o = W0 * 0.32; t0 = 0.2; t1 = 0.52; }
    ctx.strokeStyle = c; ctx.lineWidth = wd;
    const dx = bx - ax, dy = by - ay;
    const ga = ctx.globalAlpha; if (pass === 5) ctx.globalAlpha = ga * 0.6;   // the soft lit band lets markings show through
    ctx.beginPath(); ctx.moveTo(ax + dx * t0 + nx * o, ay + dy * t0 + ny * o); ctx.lineTo(ax + dx * t1 + nx * o, ay + dy * t1 + ny * o); ctx.stroke();
    ctx.globalAlpha = ga;
  }
  constructor(o) {
    this.s = o.scale || 1;
    this.facing = o.facing || 1;
    this.isPlayer = !!o.isPlayer;
    this.kind = o.kind || 'grunt';
    this.el = o.el || 'none';
    this.body = o.body || '#f7f2e7';
    this.shade = o.shade || '#d6cab4';
    this.accent = o.accent || AURA[this.el];
    this.weight = o.weight || 1;
    this.speed = o.speed || 340;
    this.jumpV = o.jumpV || 1020;
    this.maxJumps = o.maxJumps || 1;
    this.maxHp = this.hp = o.hp || 100;
    this.root = { x: o.x, y: o.y, vx: 0, vy: 0, grounded: false, plat: null, dropPlat: null, dropT: 0, jumps: 0, coyote: 0 };
    this.mode = 'active';           // active | tumble | rising | dead
    this.m = 1;                     // muscle strength 0..1
    this.stunT = 0;
    this.t = Math.random() * 10;
    this.walkPh = 0;
    this.aim = this.facing > 0 ? 0 : Math.PI;
    this.input = { x: 0 };
    this.action = null;
    this.cds = {};
    this.status = { burn: 0, burnDps: 0, poison: 0, poisonDps: 0, freeze: 0, chill: 0, soak: 0, root: 0, shock: 0, glint: 0, dazzle: 0, drain: 0, confuse: 0, fear: 0, gilded: 0, sink: 0 };
    this.shield = 0; this.shieldT = 0;
    this.regen = 0; this.regenT = 0;
    this.invuln = 0;
    this.flash = 0;
    this.knockT = 0;
    this.deadT = 0;
    this.comboAlt = 0;
    this.dash = null;
    this.slam = false;
    this.pts = []; this.T = []; this.Tp = [];
    for (let i = 0; i < 11; i++) { this.pts.push({ x: o.x, y: o.y, px: o.x, py: o.y }); this.T.push({ x: o.x, y: o.y }); this.Tp.push({ x: o.x, y: o.y }); }
    this.computeTargets();
    for (let i = 0; i < 11; i++) { const p = this.pts[i]; p.x = p.px = this.T[i].x; p.y = p.py = this.T[i].y; this.Tp[i].x = this.T[i].x; this.Tp[i].y = this.T[i].y; }
    this.cape = null;
    if (this.kind === 'boss') {   // tamers go bare now: only the Great Spirit keeps its mantle
      this.cape = [];
      for (let i = 0; i < 7; i++) this.cape.push({ x: o.x, y: o.y - 90, px: o.x, py: o.y - 90 });
    }
  }

  get alive() { return this.mode !== 'dead'; }
  get canAct() { return (this.mode === 'active') && this.status.freeze <= 0 && !this.dash; }
  get pelvis() { return this.pts[P.PELVIS]; }

  center() { const a = this.pts[P.NECK], b = this.pts[P.PELVIS]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
  chest() { const a = this.pts[P.NECK], b = this.pts[P.PELVIS]; return { x: lerp(a.x, b.x, 0.3), y: lerp(a.y, b.y, 0.3) }; }
  head() { return this.pts[P.HEAD]; }
  hand() { return this.pts[P.FHAND]; }

  /* ------------------------------------------------------------ control */
  jump() {
    const r = this.root;
    if (!this.canAct || this.status.root > 0) return false;
    const onGround = r.grounded || r.coyote > 0;
    if (onGround) { r.jumps = 1; }
    else if (r.jumps < this.maxJumps) { r.jumps++; }
    else return false;
    // dazzled (Radiance / Arcane / Joker mark): weighed down, jumps reach ~28% less high
    const jv = this.jumpV * (this.status.dazzle > 0 ? 0.85 : 1);
    r.vy = -(onGround ? jv : jv * 0.92);
    r.grounded = false; r.plat = null; r.coyote = 0;
    return true;
  }
  drop() {
    const r = this.root;
    if (!this.canAct || !r.grounded || !r.plat) return false;
    r.dropPlat = r.plat; r.dropT = 0.3; r.grounded = false; r.plat = null; r.y += 3;
    return true;
  }

  /* -------------------------------------------------------------- hits */
  // push the body; spread decides how much the rest of the body moves with the struck point
  impulse(idx, vx, vy, spread = 0.45) {
    const dt = STEP;
    for (let i = 0; i < 11; i++) {
      const k = i === idx ? 1 : spread;
      this.pts[i].px -= vx * k * dt;
      this.pts[i].py -= vy * k * dt;
    }
  }

  knock(kx, ky, idx, tumbleFor) {
    const r = this.root;
    if (this.mode === 'active' || this.mode === 'rising') {
      r.vx += kx; r.vy += ky;
      if (ky < -50) { r.grounded = false; r.plat = null; }
      this.knockT = 0.35 * HITSTUN;
    }
    this.impulse(idx != null ? idx : P.PELVIS, kx * 0.9, ky * 0.9, 0.5);
    if (tumbleFor > 0) this.tumble(tumbleFor * HITSTUN, kx, ky);
  }

  tumble(dur, kx = 0, ky = 0) {
    if (this.mode === 'dead') return;
    if (this.mode === 'active' || this.mode === 'rising') {
      // hand the root's momentum over to the body
      const dt = STEP, r = this.root;
      for (const p of this.pts) { p.px -= r.vx * dt * 0.6; p.py -= r.vy * dt * 0.6; }
    }
    // heavy hits set the body spinning: head and feet pushed opposite ways
    const kick = Math.hypot(kx, ky);
    if (kick > 300) {
      const dir = Math.sign(kx || 1) * Math.min(1, kick / 1400) * 260 * STEP;
      this.pts[P.HEAD].px -= dir; this.pts[P.NECK].px -= dir * 0.5;
      for (const i of [P.FFOOT, P.BFOOT]) this.pts[i].px += dir;
    }
    this.mode = 'tumble';
    this.stunT = Math.max(this.stunT, dur);
    this.action = null;
    this.dash = null;
    this.slam = false;
  }

  die(kx, ky, idx) {
    if (this.mode === 'dead') return;
    this.tumble(1, kx, ky);
    this.mode = 'dead';
    this.m = 0;
    this.deadT = 0;
    this.hp = 0;
  }

  /* ------------------------------------------------------------ update */
  update(dt, plats, forces) {
    const st = this.status;
    for (const k of ['burn', 'poison', 'chill', 'soak', 'root', 'shock', 'glint', 'dazzle', 'drain', 'confuse', 'fear', 'gilded', 'sink']) st[k] = Math.max(0, st[k] - dt);
    if (st.freeze > 0) st.freeze = Math.max(0, st.freeze - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    this.flash = Math.max(0, this.flash - dt * 4);
    this.knockT = Math.max(0, this.knockT - dt);
    this.root.dropT = Math.max(0, this.root.dropT - dt);
    if (this.shieldT > 0) { this.shieldT -= dt; if (this.shieldT <= 0) this.shield = 0; }
    if (this.regenT > 0) { this.regenT -= dt; this.hp = Math.min(this.maxHp, this.hp + this.regen * dt); }
    for (const k in this.cds) this.cds[k] = Math.max(0, this.cds[k] - dt);

    if (this.mode === 'dead') this.deadT += dt;

    if (this.mode === 'active' || this.mode === 'rising') {
      if (this.mode === 'rising') {
        this.m = Math.min(1, this.m + dt / 0.7);
        if (this.m >= 0.85) this.mode = 'active';
      } else {
        this.m = st.shock > 0 ? 0.4 : Math.min(1, this.m + dt * 3);
      }
      const rx0 = this.root.x, ry0 = this.root.y;
      this.stepRoot(dt, plats, forces);
      if (st.freeze <= 0) { this.t += dt; this.computeTargets(); }
      else {
        // frozen: the pose is locked but travels with the root as one solid statue,
        // so knockback and gravity move the whole body instead of tearing it from its feet
        const dx = this.root.x - rx0, dy = this.root.y - ry0;
        for (let i = 0; i < 11; i++) {
          this.T[i].x += dx; this.T[i].y += dy;
          this.Tp[i].x = this.T[i].x; this.Tp[i].y = this.T[i].y;
          const q = this.pts[i]; q.x += dx; q.y += dy; q.px += dx; q.py += dy;
        }
      }
    } else {
      this.m = Math.max(0, this.m - dt * 8);
      if (this.mode === 'tumble') {
        this.stunT -= dt;
        if (st.freeze > 0) this.stunT = Math.max(this.stunT, 0.05);
      }
    }
    this.stepBody(dt, plats, forces);

    if (this.mode === 'tumble') this.followBody(dt, plats);
    if (this.cape) this.stepCape(dt);
  }

  stepRoot(dt, plats, forces) {
    const r = this.root, st = this.status;
    const control = this.mode === 'active' && st.freeze <= 0;
    // ride moving platforms
    if (r.grounded && r.plat) { r.x += r.plat.dx; r.y = r.plat.top; }

    if (this.dash) {
      this.dash.t -= dt;
      r.vx = this.dash.vx; r.vy = this.dash.vy;
      if (this.dash.t <= 0) { r.vx *= 0.35; r.vy = Math.min(r.vy, 0) * 0.3; this.dash = null; }
    } else {
      let want = control && st.root <= 0 && !(this.action && this.action.lock) && !(this.brokenT > 0) ? this.input.x * this.speed * (st.chill > 0 ? 0.55 : 1) * (st.sink > 0 ? 0.4 : 1) * (this.ward ? 0.35 : 1) * (this.slowT > 0 ? this.slowMul || 0.5 : 1) : 0;
      if (this.action && !this.action.lock) want *= 0.45;
      let acc = r.grounded ? 14 : 6;
      if (this.knockT > 0) acc *= 0.15;
      r.vx += (want - r.vx) * Math.min(1, acc * dt);
      r.vy += ROOT_G * dt * (this.slam ? 1.8 : 1) * (this.gMul || 1);
      if (forces) { const f = forces(r.x, r.y - 50 * this.s, this); r.vx += f.x * dt * 0.5; r.vy += f.y * dt * 0.5; }
    }
    const prevY = r.y;
    r.x += r.vx * dt;
    r.y += r.vy * dt;
    const wasGrounded = r.grounded;
    r.grounded = false;
    if (r.vy >= 0 && !this.flying) {
      for (const pl of plats) {
        if (r.dropT > 0 && pl === r.dropPlat) continue;
        if (r.ghostTo && pl !== r.ghostTo) continue;   // spawning: fall straight to the marked island
        if (r.x < pl.left - 4 || r.x > pl.right + 4) continue;
        // solid landing band: anything that was at most a few px inside still lands
        if (prevY <= pl.prevTop + 10 && r.y >= pl.top && r.y <= pl.top + 60) {
          const impact = r.vy;
          r.y = pl.top; r.vy = 0; r.grounded = true; r.plat = pl; r.jumps = 0;
          if (!wasGrounded && impact > 900) this.landT = Math.min(1, impact / 2000);
          if (!wasGrounded && impact > 520) this.landPuff = Math.min(1, impact / 1800);   // the game kicks up dust
          break;
        }
      }
    }
    // island bodies are solid: rising through them is allowed, but a fighter that ends up
    // inside one climbs onto the top if near it, otherwise gets pushed out of the side
    for (const pl of plats) {
      if (this.flying || pl === r.plat || (r.dropT > 0 && pl === r.dropPlat) || !pl.solids || (r.ghostTo && pl !== r.ghostTo)) continue;
      if (r.x <= pl.left || r.x >= pl.right) continue;
      for (const q of pl.solids) {
        if (r.x <= q.l || r.x >= q.r || r.y <= q.t || r.y >= q.b) continue;
        if (!r.grounded && r.vy < 0) break;
        if (!r.grounded && r.y - pl.top < pl.cells.t * 1.5) {
          r.y = pl.top; r.vy = 0; r.grounded = true; r.plat = pl; r.jumps = 0;
        } else {
          const dl = r.x - q.l, dr = q.r - r.x, db = r.grounded ? Infinity : q.b - r.y;
          if (db < dl && db < dr) { r.y = q.b + 0.5; r.vy = Math.max(r.vy, 0); }
          else {
            const left = dl < dr;
            r.x = left ? q.l - 0.5 : q.r + 0.5;
            if (left ? r.vx > 0 : r.vx < 0) r.vx = 0;
          }
        }
        break;
      }
    }
    if (r.grounded) { r.ghostTo = null; r.coyote = 0.11; }
    else {
      r.plat = null;
      if (r.coyote > 0) r.coyote = Math.max(0, r.coyote - dt);
      if (r.coyote <= 0 && r.jumps === 0) r.jumps = 1;
    }
    if (r.grounded && Math.abs(r.vx) > 20) this.walkPh += Math.abs(r.vx) * dt * 0.05 / this.s;
    if (this.landT) this.landT = Math.max(0, this.landT - dt * 3);
  }

  computeTargets() {
    const s = this.s, f = this.facing, r = this.root, T = this.T, Tp = this.Tp;
    for (let i = 0; i < 11; i++) { Tp[i].x = T[i].x; Tp[i].y = T[i].y; }
    const air = !r.grounded;
    const moving = r.grounded && Math.abs(r.vx) > 40;
    const bob = Math.sin(this.t * 3) * 1.4 * s;
    const ax = Math.cos(this.aim), ay = Math.sin(this.aim);
    let lean = clamp(r.vx * 0.012, -7, 7) * s;
    let crouch = (this.landT || 0) * 14 * s;
    let hands = null;   // [fx, fy, bx, by] relative to neck
    let elbowDownPose = false;
    let uppercutPose = false;
    let straightAttack = false;
    let rangedRelaxBack = false;
    let kickFoot = null;   // [dx, dy] from the pelvis: kicks and stomps lift the front foot
    const act = this.action;
    if (!act && this.ward) {
      // warding: forearms crossed in front of the chest, knees bent
      hands = [f * 27 * s, -4 * s, f * 21 * s, 9 * s];
      crouch += 5 * s; elbowDownPose = true;
    } else if (!act && this.brokenT > 0) {
      // broken: slumped forward on bent knees, arms hanging
      hands = [f * 14 * s + Math.sin(this.t * 5) * 2 * s, 42 * s, -f * 6 * s, 40 * s];
      crouch += 16 * s; lean += f * 6 * s;
    }
    if (act) {
      const mv = act.move;
      const w = mv.windup, a = mv.active, rc = mv.recover;
      const t = act.t;
      const phase = t < w ? 0 : t < w + a ? 1 : 2;
      const u = phase === 0
        ? clamp(t / Math.max(w, 1e-3), 0, 1)
        : phase === 1
          ? clamp((t - w) / Math.max(a, 1e-3), 0, 1)
          : clamp((t - w - a) / Math.max(rc, 1e-3), 0, 1);

      // Continuous attack poses: settle into wind-up, drive through the active
      // frames, then return to guard instead of snapping between static targets.
      const guard = [f * 23 * s, 20 * s + bob, -f * 13 * s, 18 * s + bob];
      const poseLerp = (from, to, k) => from.map((v, i) => lerp(v, to[i], k));
      const actionPose = (wind, strike) => {
        if (phase === 0) return poseLerp(guard, wind, easeInOut(u));
        if (phase === 1) return poseLerp(wind, strike, easeOut(clamp(u / 0.3, 0, 1)));
        return poseLerp(strike, guard, easeInOut(u));
      };
      const poseName = (mv.poses && mv.poses[act.comboStep || 0]) || mv.pose;
      const isRanged = (mv.kind !== 'spell' || poseName === 'cast') && (mv.type === 'ranged' || poseName === 'cast' || mv.kind === 'projectile' || mv.kind === 'beam');
      const px = -ay, py = ax;
      const front = (distance, spread = 0) => [ax * distance + px * spread, ay * distance + py * spread];

      switch (poseName) {
        case 'rake': {
          // a clawing rake: the leading hand on one swing, the rear hand on the next
          const alt = act.alt;
          const wind = alt ? [f * 16 * s, 16 * s, f * 4 * s, -34 * s] : [f * 10 * s, -34 * s, -f * 12 * s, 14 * s];
          const strike = alt ? [-f * 4 * s, 14 * s, ...front(44 * s, 10 * s).map((v, i) => i ? v + 18 * s : v)] : [...front(44 * s, -10 * s).map((v, i) => i ? v + 18 * s : v), -f * 18 * s, 4 * s];
          hands = actionPose(wind, strike);
          lean += f * (phase === 0 ? -2 : phase === 1 ? 9 : 2) * s;
          crouch += phase === 1 ? 3 * s : 0;
          break;
        }
        case 'rise': {
          const wind = [f * 18 * s, 30 * s, f * 6 * s, 30 * s];
          const strike = [f * 26 * s, -44 * s, f * 12 * s, -40 * s];
          hands = actionPose(wind, strike);
          crouch += phase === 0 ? 8 * s : 0;
          lean += f * (phase === 1 ? 6 : 0) * s;
          break;
        }
        case 'kick': {
          hands = [-f * 10 * s, 4 * s, -f * 26 * s, 0];
          const kx = clamp(ax, f > 0 ? 0.2 : -1, f > 0 ? 1 : -0.2), ky = clamp(ay, -0.8, 0.5);
          if (phase === 0) kickFoot = [f * 14 * s, 18 * s - 22 * s * easeInOut(u)];
          else if (phase === 1) kickFoot = [lerp(f * 14 * s, kx * 64 * s, easeOut(Math.min(1, u * 3))), lerp(-4 * s, ky * 60 * s + 10 * s, easeOut(Math.min(1, u * 3)))];
          else kickFoot = [lerp(kx * 64 * s, f * 12 * s, easeInOut(u)), lerp(ky * 60 * s + 10 * s, 48 * s, easeInOut(u))];
          lean -= f * (phase === 1 ? 7 : 3) * s;
          break;
        }
        case 'spin': {
          const k = phase === 0 ? 0 : phase === 1 ? easeOut(u) : 1;
          const a = k * TAU * 1.25 + (f > 0 ? 0 : Math.PI);
          hands = [Math.cos(a) * 44 * s, Math.sin(a) * 14 * s + 6 * s, -Math.cos(a) * 44 * s, -Math.sin(a) * 14 * s + 6 * s];
          crouch += 4 * s;
          break;
        }
        case 'summon': {
          const wind = [f * 10 * s, -46 * s, -f * 8 * s, -46 * s];
          const strike = [...front(40 * s, 12 * s).map((v, i) => i ? v + 14 * s : v), ...front(40 * s, -12 * s).map((v, i) => i ? v + 14 * s : v)];
          hands = actionPose(wind, strike);
          crouch += phase === 1 ? 8 * s : 0;
          lean += f * (phase === 0 ? -4 : phase === 1 ? 7 : 0) * s;
          break;
        }
        case 'thrust': {
          const wind = [-f * 6 * s, 10 * s, -f * 14 * s, 12 * s];
          const strike = [...front(46 * s, 7 * s), ...front(44 * s, -7 * s)];
          hands = actionPose(wind, strike);
          lean += f * (phase === 0 ? -4 : phase === 1 ? 9 : 2) * s;
          break;
        }
        case 'oxslam': {
          // the Grave Ox heaves both stone fists high overhead, then hammers them into the ground
          const wind = [f * 6 * s, -62 * s, -f * 4 * s, -58 * s];
          const strike = [f * 40 * s, 46 * s, f * 24 * s, 48 * s];
          hands = actionPose(wind, strike);
          lean += f * (phase === 0 ? -5 : 10) * s;
          crouch += phase === 0 ? -4 * s * u : phase === 1 ? 14 * s : 14 * s * (1 - u);
          break;
        }
        case 'stomp': {
          const wind = [f * 22 * s, -22 * s, -f * 22 * s, -22 * s];
          const strike = [f * 32 * s, 24 * s, -f * 30 * s, 24 * s];
          hands = actionPose(wind, strike);
          if (phase === 0) kickFoot = [f * 12 * s, 48 * s - 40 * s * easeInOut(u)];
          crouch += phase === 1 ? 12 * s * (1 - u) : phase === 2 ? 0 : 0;
          break;
        }
        // --- poses for the reworked spirits
        case 'maul': {
          // both paws raised high behind the head, then raked down and through together
          const wind = [-f * 4 * s, -50 * s, -f * 16 * s, -44 * s];
          const strike = [...front(42 * s, 8 * s).map((v, i) => i ? v + 26 * s : v), ...front(38 * s, -8 * s).map((v, i) => i ? v + 32 * s : v)];
          hands = actionPose(wind, strike);
          lean += f * (phase === 0 ? -6 : phase === 1 ? 13 : 3) * s;
          crouch += phase === 1 ? 8 * s : phase === 0 ? 2 * s : 0;
          break;
        }
        case 'howl': {
          // head thrown back, arms flung wide and low
          const wind = [f * 12 * s, 24 * s, -f * 10 * s, 24 * s];
          const strike = [f * 34 * s, 10 * s + Math.sin(t * 30) * 2 * s, -f * 34 * s, 12 * s];
          hands = actionPose(wind, strike);
          lean -= f * (phase === 1 ? 11 : phase === 0 ? 3 : 4) * s;
          crouch += phase === 0 ? 6 * s : 0;
          break;
        }
        case 'crouch_spring': {
          // coils right down to the ground, then springs up with both arms thrown overhead
          if (phase === 0) { hands = poseLerp(guard, [f * 18 * s, 40 * s, -f * 4 * s, 42 * s], easeInOut(u)); crouch += 26 * s * easeInOut(u); lean += f * 8 * s * u; }
          else if (phase === 1) { hands = poseLerp([f * 18 * s, 40 * s, -f * 4 * s, 42 * s], [f * 16 * s, -54 * s, f * 4 * s, -52 * s], easeOut(clamp(u / 0.4, 0, 1))); crouch += 26 * s * (1 - easeOut(clamp(u / 0.3, 0, 1))); }
          else hands = poseLerp([f * 16 * s, -54 * s, f * 4 * s, -52 * s], guard, easeInOut(u));
          break;
        }
        case 'coin_flip': {
          // the front hand dips to the hip and flicks up and out with the thumb; the back hand rests on the hip
          const wind = [f * 6 * s, 22 * s, -f * 12 * s, 26 * s];
          const strike = [f * 30 * s, -28 * s, -f * 12 * s, 26 * s];
          hands = actionPose(wind, strike);
          lean += f * (phase === 1 ? 4 : -2) * s;
          break;
        }
        case 'raise': {
          // both arms lift slowly overhead, palms up, as if raising something huge
          const wind = [f * 16 * s, 16 * s, -f * 14 * s, 16 * s];
          const strike = [f * 22 * s, -62 * s, -f * 18 * s, -60 * s];
          hands = phase === 1 ? poseLerp(wind, strike, easeInOut(u)) : actionPose(wind, strike);
          crouch += phase === 0 ? 10 * s * u : 0;
          lean -= f * (phase === 1 ? 4 : 0) * s;
          break;
        }
        case 'tuck_roll': {
          // balled up tight, arms wrapped round the knees, rolling forward
          hands = [f * 14 * s, 26 * s, f * 6 * s, 30 * s];
          crouch += 28 * s; lean += f * 14 * s;
          kickFoot = [f * 18 * s, 22 * s];
          break;
        }
        case 'brace': {
          // planted wide, both forearms raised in front like a shield
          hands = [f * 30 * s, -14 * s, f * 26 * s, 2 * s];
          crouch += 12 * s; lean -= f * 3 * s; elbowDownPose = true;
          break;
        }
        case 'wingspread': {
          // arms swept out and up like opening wings, then beaten down
          const wind = [f * 40 * s, -40 * s, -f * 40 * s, -38 * s];
          const strike = [f * 34 * s, 22 * s, -f * 34 * s, 24 * s];
          hands = actionPose(wind, strike);
          crouch += phase === 1 ? 10 * s : 0;
          break;
        }
        case 'mane_flare': {
          // hands frame the face, then burst outward as the mane flares
          const wind = [f * 16 * s, -26 * s, f * 4 * s, -28 * s];
          const strike = [f * 44 * s, -30 * s, -f * 40 * s, -32 * s];
          hands = actionPose(wind, strike);
          lean -= f * (phase === 1 ? 6 : 0) * s;
          crouch += phase === 0 ? 6 * s : 0;
          break;
        }
        case 'roar': {
          const wind = [-f * 14 * s, 22 * s, -f * 26 * s, 20 * s];
          const strike = [f * 40 * s, -24 * s, -f * 34 * s, -26 * s];
          hands = actionPose(wind, strike);
          lean += f * (phase === 0 ? -8 : phase === 1 ? 8 : 0) * s;
          break;
        }
        case 'lob': {
          const wind = [-f * 20 * s, 32 * s, -f * 10 * s, 14 * s];
          const strike = [f * 30 * s, -32 * s, -f * 12 * s, 12 * s];
          hands = actionPose(wind, strike);
          lean += f * (phase === 0 ? -3 : phase === 1 ? 5 : 0) * s;
          break;
        }
        case 'whip': {
          const wind = [-f * 12 * s, -42 * s, -f * 10 * s, 14 * s];
          const strike = [...front(46 * s), -f * 12 * s, 10 * s];
          hands = actionPose(wind, strike);
          lean += f * (phase === 1 ? 6 : -2) * s;
          break;
        }
        case 'bite': {
          const wind = [f * 14 * s, -16 * s, f * 14 * s, 26 * s];
          const strike = [...front(44 * s, 12 * s), ...front(44 * s, -12 * s)];
          hands = actionPose(wind, strike);
          lean += f * (phase === 1 ? 11 : 0) * s;
          crouch += phase === 1 ? 4 * s : 0;
          break;
        }
        case 'pray': {
          const pulse = Math.sin(t * 10) * 1.5 * s;
          hands = [f * 16 * s, 2 * s + pulse, f * 13 * s, 5 * s - pulse];
          crouch += 3 * s;
          break;
        }
        case 'punch': {
          if (isRanged) {
            // Ranged palm/clap: gather both hands at the chest, then project together.
            const wind = [-f * 8 * s, 2 * s, -f * 18 * s, 8 * s];
            const strike = [...front(39 * s, 7 * s), ...front(32 * s, -8 * s)];
            hands = actionPose(wind, strike);
            lean += f * (phase === 1 ? 3 : -1) * s;
          } else if (ay < -0.42) {
            // Aimed-high punches become an uppercut: load low, then drive the
            // lead fist up in front of the face while the rear hand stays guarding.
            elbowDownPose = true;
            uppercutPose = true;
            const wind = [f * 10 * s, 18 * s, -f * 15 * s, 17 * s];
            // Punch up through the target: the lead fist finishes high and forward,
            // with the elbow kept below/in front of the shoulder rather than behind the head.
            const strike = [f * 22 * s, -33 * s, -f * 13 * s, 17 * s];
            hands = actionPose(wind, strike);
            lean += f * (phase === 0 ? -2 : phase === 1 ? 6 : 0) * s;
            crouch += phase === 0 ? 2 * s : 0;
          } else {
            // Ordinary shallow punches also keep the elbow below the fist.
            elbowDownPose = true;
            const wind = [-f * 14 * s, 5 * s, -f * 22 * s, 8 * s];
            // Extend the lead hand almost straight on the impact frames, while
            // keeping the rear fist in guard and the elbow bent slightly downward.
            const strike = [...front(44 * s), -f * 11 * s, 8 * s];

            hands = actionPose(wind, strike);
            lean += f * (phase === 1 ? 7 : -3) * s;
          }
          break;
        }
        case 'heavy': {
          if (isRanged) {
            // Heavy projectiles (e.g. boulders): draw the arms back, then throw forward.
            const wind = [-f * 21 * s, -24 * s, -f * 12 * s, -18 * s];
            const strike = [...front(42 * s, 5 * s), ...front(27 * s, -8 * s)];
            hands = actionPose(wind, strike);
            lean += f * (phase === 0 ? -6 : phase === 1 ? 10 : 1) * s;
          } else {
            const wind = [-f * 18 * s, -26 * s, -f * 10 * s, -22 * s];
            const strike = [...front(43 * s, 6 * s), ...front(32 * s, -8 * s)];
            hands = actionPose(wind, strike);
            lean += f * (phase === 0 ? -5 : phase === 1 ? 9 : 1) * s;
            crouch += phase === 1 ? 5 * s : 0;
          }
          break;
        }
        case 'swing': {
          // Original weapon swing: sweep the lead hand through a broad arc.
          // This stays move-specific instead of becoming a straight punch.
          const dir = act.alt ? -1 : 1;
          const a0 = this.aim - f * 1.6 * dir, a1 = this.aim + f * 0.9 * dir;
          const ang = phase === 0 ? a0 : lerp(a0, a1, easeOut(Math.min(1, phase === 1 ? u : 1)));
          hands = [Math.cos(ang) * 50 * s, Math.sin(ang) * 50 * s, -f * 14 * s, 12 * s];
          lean += f * (phase === 1 ? 5 : 0) * s;
          break;
        }
        case 'cast': {
          // Ranged casts gather both arms, then release with the off-hand bracing.
          const wind = [-f * 8 * s, -7 * s, -f * 18 * s, 5 * s];
          const strike = [...front(43 * s, 8 * s), ...front(29 * s, -9 * s)];
          hands = actionPose(wind, strike);
          const charge = phase === 0 ? Math.sin(u * Math.PI) * 2.2 : phase === 1 ? Math.sin(u * Math.PI * 2) * 1.2 : 0;
          hands[1] += charge * s;
          hands[3] -= charge * s * 0.55;
          lean += f * (phase === 1 ? 2.5 : 0) * s;
          break;
        }
        case 'channel': {
          const pulse = Math.sin(t * 12) * 1.7 * s;
          const spread = 8 * s + pulse;
          hands = [...front(40 * s, spread), ...front(36 * s, -spread)];
          lean -= f * 2.5 * s;
          break;
        }
        case 'raise': {
          const wind = [f * 8 * s, -24 * s, -f * 8 * s, -22 * s];
          const strike = [f * 14 * s, -43 * s, -f * 12 * s, -40 * s];
          hands = phase === 0 ? poseLerp(guard, wind, easeInOut(u)) :
            phase === 1 ? poseLerp(wind, strike, easeOut(clamp(u / 0.45, 0, 1))) :
            poseLerp(strike, guard, easeInOut(u));
          break;
        }
        case 'nova': {
          const wind = [f * 7 * s, 13 * s, -f * 6 * s, 16 * s];
          const strike = [f * 36 * s, -8 * s, -f * 36 * s, -8 * s];
          hands = actionPose(wind, strike);
          crouch += phase === 0 ? 6 * s : 0;
          break;
        }
        case 'dash': {
          const tuck = [-f * 29 * s, 12 * s, -f * 24 * s, 18 * s];
          const launch = [-f * 36 * s, 8 * s, -f * 30 * s, 14 * s];
          hands = phase === 2 ? poseLerp(launch, guard, easeInOut(u)) :
            poseLerp(tuck, launch, phase === 1 ? easeOut(u) : easeInOut(u));
          lean += f * 12 * s;
          break;
        }
        default: break;
      }

      // Keep ranged firing hands aligned with their shots. Only Gale's ordinary
      // palm strike gets the straight extension; swords and heavy melee retain
      // their own sweeping / loaded poses. High Gale punches stay uppercuts.
      const galePalm = act.el === 'wind' && mv.id === 'gust_palm' && !uppercutPose;
      if (phase === 1 && (isRanged || galePalm)) {
        straightAttack = true;
        if (!hands) hands = [f * 23 * s, 20 * s + bob, -f * 13 * s, 18 * s + bob];
        hands[0] = ax * 47.5 * s;
        hands[1] = ay * 47.5 * s;
      }

      // Ranged attacks use one active firing arm; let the rear arm hang relaxed
      // beside the torso throughout wind-up, shot, and recovery.
      if (isRanged) {
        rangedRelaxBack = true;
        if (!hands) hands = [f * 23 * s, 20 * s + bob, -f * 8 * s, 34 * s];
        hands[2] = -f * 8 * s;
        hands[3] = 34 * s;
      }

      // Basic chains (M1): the whole body sells every swing on top of the arm pose.
      // Coil back on the wind-up, explode through the strike with an overshoot, then settle with a
      // follow-through. Link 1 leans in high, link 2 drops low into a sweeping lunge, and the
      // finisher loads deepest and drives up and through. Shots get a lighter version of the same.
      if (mv.slot === 'main' && !this.decor) {
        const st = act.comboStep || 0, fin = !!mv.combo && st === mv.combo.n - 1;
        const amp = (fin ? 1.6 : 1) * (isRanged ? 0.5 : 1);
        const coil = phase === 0 ? easeInOut(u) : phase === 1 ? 1 - clamp(u / 0.2, 0, 1) : 0;
        const drive = phase === 1 ? Math.sin(clamp(u / 0.45, 0, 1) * Math.PI / 2) * (1 + 0.22 * Math.sin(u * Math.PI))
          : phase === 2 ? (1 - easeInOut(u)) * (1 + 0.15 * Math.sin(u * Math.PI)) : 0;
        lean += f * s * (-7 * coil + 12 * drive) * amp;
        if (fin) crouch += s * (11 * coil - 7 * drive) * amp * (isRanged ? 0.6 : 1);
        else crouch += s * (5 * coil + (st === 1 ? 9 : 2) * drive) * amp;
        // the off hand counter-swings, so the arms read as a full-body motion and not a single limb
        if (hands && !isRanged) { hands[2] -= f * 10 * s * drive * amp; hands[3] += (fin ? -8 : 4) * s * drive; }
      }
    }

    const gx = r.x, gy = r.y;
    let ff, bf;
    if (air) {
      const tuck = clamp(-r.vy * 0.01, -6, 14) * s;
      ff = [gx + f * 13 * s, gy - 12 * s - tuck];
      bf = [gx - f * 11 * s, gy - 4 * s - tuck * 0.5];
    } else if (moving) {
      const dir = Math.sign(r.vx), a1 = this.walkPh;
      ff = [gx + dir * Math.sin(a1) * 19 * s, gy - Math.max(0, Math.cos(a1)) * 14 * s];
      bf = [gx + dir * Math.sin(a1 + Math.PI) * 19 * s, gy - Math.max(0, Math.cos(a1 + Math.PI)) * 14 * s];
    } else {
      ff = [gx + f * 15 * s, gy];
      bf = [gx - f * 13 * s, gy];
    }
    const px = gx + lean * 0.35, py = gy - 52 * s + bob + crouch;
    if (kickFoot) ff = [px + kickFoot[0], py + kickFoot[1]];
    // the Grave Ox stands hunched: shoulders rolled forward, head carried low and out front
    const ox = this.kind === 'brute' && !this.isPlayer;
    const nx = px + lean + (ox ? f * 9 * s : 0), ny = py - 45 * s + (ox ? 7 * s : 0);
    T[P.PELVIS].x = px; T[P.PELVIS].y = py;
    T[P.NECK].x = nx; T[P.NECK].y = ny;
    T[P.HEAD].x = nx + f * (ox ? 12 : 2) * s + lean * 0.3; T[P.HEAD].y = ny - (ox ? 10 : 17) * s;
    T[P.FFOOT].x = ff[0]; T[P.FFOOT].y = ff[1];
    T[P.BFOOT].x = bf[0]; T[P.BFOOT].y = bf[1];
    T[P.FKNEE].x = (px + ff[0]) / 2 + f * 9 * s; T[P.FKNEE].y = (py + ff[1]) / 2;
    T[P.BKNEE].x = (px + bf[0]) / 2 + f * 9 * s; T[P.BKNEE].y = (py + bf[1]) / 2;

    if (!hands) {
      const sw = moving ? Math.sin(this.walkPh) * 8 * s : 0;
      // Grounded stance: keep both hands around the torso, with the lead hand slightly forward.
      // Let the arms hang naturally during jumps instead of locking into idle guard.
      // Small counter-swings keep them loose without letting the hands fly across the body.
      hands = air
        ? [f * 12 * s + Math.sin(this.t * 3.2) * 2 * s, 30 * s, -f * 10 * s - Math.sin(this.t * 2.6) * 1.5 * s, 29 * s]
        : [f * 23 * s + sw, 20 * s + bob, -f * 13 * s - sw * 0.45, 18 * s + bob];
    }
    const setArm = (hi, ei, hx, hy) => {
      // Keep visual hand targets within arm reach, but allow real sweep distance
      // for weapon swings and heavy strikes.
      const rawLen = Math.hypot(hx, hy) || 1;
      const move = this.action && this.action.move;
      const meleeReach = move && move.kind === 'melee' && move.pose !== 'punch';
      const maxReach = straightAttack && hi === P.FHAND ? 47.5 * s : meleeReach ? 47.5 * s : 41 * s;
      if (rawLen > maxReach) { const k = maxReach / rawLen; hx *= k; hy *= k; }
      T[hi].x = nx + hx; T[hi].y = ny + hy;
      const mx = nx + hx / 2, my = ny + hy / 2;
      const l = Math.hypot(hx, hy) || 1;
      // Pick the elbow side deliberately: lead elbow bends forward/up, rear elbow
      // bends back/down. This gives the arms a readable L-shaped bend instead of
      // making both elbows fold to the same upside-down angle.
      let bx = -hy / l, by = hx / l;
      const leadArm = hi === P.FHAND;
      // During any melee punch, bias the lead elbow down and forward.
      // The old upward preference folded the arm above the wrist and across the head.
      const preferredX = rangedRelaxBack && !leadArm ? -f : elbowDownPose && leadArm ? f : leadArm ? -f : f;
      const preferredY = rangedRelaxBack && !leadArm ? 0.85 : elbowDownPose && leadArm ? 0.95 : -0.42;
      if (bx * preferredX + by * preferredY < 0) { bx = -bx; by = -by; }
      const armLen = 24 * s;
      const half = Math.min(armLen, l / 2);
      const bend = straightAttack && hi === P.FHAND ? 1.5 * s : Math.sqrt(Math.max(0, armLen * armLen - half * half));
      T[ei].x = mx + bx * bend; T[ei].y = my + by * bend;
    };
    setArm(P.FHAND, P.FELB, hands[0], hands[1]);
    setArm(P.BHAND, P.BELB, hands[2], hands[3]);
  }

  stepBody(dt, plats, forces) {
    const m = this.m, pts = this.pts, T = this.T, Tp = this.Tp;
    const g = BODY_G * dt * dt * (1 - 0.9 * m) * (this.gMul || 1);
    const air = m < 0.5 ? 0.998 : 0.99;
    for (let i = 0; i < 11; i++) {
      const p = pts[i];
      let vx = (p.x - p.px) * air, vy = (p.y - p.py) * air;
      if (forces && m < 0.5) { const f = forces(p.x, p.y, this); vx += f.x * dt * dt; vy += f.y * dt * dt; }
      p.px = p.x; p.py = p.y;
      p.x += vx; p.y += vy + g;
      if (m > 0.01) {
        let k = MUSCLE[i] * m;
        const isArmPoint = i === P.FELB || i === P.FHAND || i === P.BELB || i === P.BHAND;
        let damping = MUSCLE_DAMP;
        if (isArmPoint && this.mode === 'active') {
          // Hands follow the animated targets firmly during combat and jumps,
          // but still go loose when the fighter is stunned or tumbling.
          const control = this.action ? 2.1 : !this.root.grounded ? 1.65 : 1.3;
          k = Math.min(this.action ? 0.56 : 0.46, k * control);
          damping += this.action ? 0.12 : !this.root.grounded ? 0.08 : 0.04;
        }
        const tvx = T[i].x - Tp[i].x, tvy = T[i].y - Tp[i].y;
        p.x += (T[i].x - p.x) * k - (vx - tvx) * damping * m;
        p.y += (T[i].y - p.y) * k - (vy - tvy) * damping * m;
      }
    }
    const s = this.s;
    const solve = (A, B, wa, wb, d0, d1, stiff) => {
      const dx = B.x - A.x, dy = B.y - A.y;
      const d = Math.hypot(dx, dy) || 1e-4;
      const target = d < d0 ? d0 : d > d1 ? d1 : d;
      if (target === d) return;
      const k = ((d - target) / d) * stiff / (wa + wb);
      A.x += dx * k * wa; A.y += dy * k * wa;
      B.x -= dx * k * wb; B.y -= dy * k * wb;
    };
    const collide = this.mode !== 'active' || this.root.dropT <= 0;
    for (let it = 0; it < 6; it++) {
      for (let b = 0; b < SEGS.length; b++) {
        const ia = SEGS[b][0], ib = SEGS[b][1], L = BONE_LEN[b] * s;
        solve(pts[ia], pts[ib], INV_MASS[ia], INV_MASS[ib], L, L, 1);
      }
      for (const [ia, ib, lo, hi] of JOINT_LIMITS) solve(pts[ia], pts[ib], INV_MASS[ia], INV_MASS[ib], lo * s, hi * s, 0.6);
      if (collide && this.mode !== 'active') for (const p of pts) for (const pl of plats) { if (this.root.ghostTo && pl !== this.root.ghostTo) continue; landPoint(p, pl); solidPoint(p, pl); }
    }
    if (collide && this.mode === 'active') for (const i of [P.FFOOT, P.BFOOT, P.FKNEE, P.BKNEE]) for (const pl of plats) { if (this.root.ghostTo && pl !== this.root.ghostTo) continue; landPoint(pts[i], pl); }
  }

  followBody(dt, plats) {
    const r = this.root, pv = this.pelvis;
    r.vx = (pv.x - pv.px) / dt; r.vy = (pv.y - pv.py) / dt;
    r.x = pv.x; r.y = pv.y + 50 * this.s;
    r.grounded = false; r.plat = null;
    if (this.stunT > 0) return;
    const speed = Math.hypot(r.vx, r.vy);
    if (speed > 260 && this.stunT > -2) return;
    // stand up from whatever platform the pelvis is lying on
    let best = null;
    for (const pl of plats) {
      if (pv.x < pl.left || pv.x > pl.right) continue;
      const d = pl.top - pv.y;
      if (d > -6 && d < 70 * this.s && (!best || pl.top < best.top)) best = pl;
    }
    // wedged against an island's side just under its lip (a hard knock into the corner) and lying still:
    // climb out onto the top rather than lie there forever
    if (!best && this.stunT < -1.2 && speed < 140) {
      for (const pl of plats) {
        const d = pl.top - pv.y;
        if (pv.x > pl.left - 36 && pv.x < pl.right + 36 && d <= -6 && d > -110 * this.s) { best = pl; break; }
      }
    }
    if (!best) return;
    r.x = clamp(pv.x, best.left + 10, best.right - 10); r.y = best.top; r.vx = 0; r.vy = 0;
    r.grounded = true; r.plat = best; r.jumps = 0;
    this.mode = 'rising';
    this.m = 0.05;
    this.facing = Math.cos(this.aim) >= 0 ? 1 : -1;
  }

  stepCape(dt) {
    const c = this.cape, n = this.pts[P.NECK];
    const L = 9 * this.s;
    c[0].x = n.x - this.facing * 2; c[0].y = n.y + 2;
    const g = 900 * dt * dt;
    const wind = Math.sin(this.t * 1.7) * 0.05 - this.facing * 0.1;
    for (let i = 1; i < c.length; i++) {
      const p = c[i];
      const vx = (p.x - p.px) * 0.93, vy = (p.y - p.py) * 0.93;
      p.px = p.x; p.py = p.y;
      p.x += vx + wind; p.y += vy + g;
    }
    for (let it = 0; it < 4; it++) {
      for (let i = 1; i < c.length; i++) {
        const a = c[i - 1], b = c[i];
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-4;
        const diff = (d - L) / d;
        if (i === 1) { b.x -= dx * diff; b.y -= dy * diff; }
        else { a.x += dx * diff * 0.5; a.y += dy * diff * 0.5; b.x -= dx * diff * 0.5; b.y -= dy * diff * 0.5; }
      }
      c[0].x = n.x - this.facing * 2; c[0].y = n.y + 2;
    }
  }

  /* ---------------------------------------------------------- hurtbox */
  // closest bone touched by a capsule (ax,ay)-(bx,by) of radius r
  hitCapsule(ax, ay, bx, by, r) {
    const s = this.s, pts = this.pts;
    const h = pts[P.HEAD];
    const hr = segPointDist(ax, ay, bx, by, h.x, h.y);
    if (hr.d < HEAD_R * s + r) return { seg: 0, idx: P.HEAD, head: true, px: h.x, py: h.y, t: hr.t };
    let best = null;
    for (let i = 1; i < SEGS.length; i++) {
      const [a, b, br] = SEGS[i];
      const A = pts[a], B = pts[b];
      const res = segSegDist(ax, ay, bx, by, A.x, A.y, B.x, B.y);
      if (res.d < br * s + r && (!best || res.t < best.t)) best = { seg: i, idx: res.u > 0.5 ? b : a, head: false, px: lerp(A.x, B.x, res.u), py: lerp(A.y, B.y, res.u), t: res.t };
    }
    return best;
  }
  hitCircle(x, y, r) { return this.hitCapsule(x, y, x + 0.01, y, r); }

  /* --------------------------------------------------------------- draw */
  // flat, chunky mannequin: thick rounded limbs, no outlines, no faces
  draw(ctx, time) {
    const s = this.s, pts = this.pts, st = this.status;
    const fade = (this.mode === 'dead' ? clamp(1 - (this.deadT - 4) / 1.2, 0, 1) : 1) * (this.vanish > 0 ? 0.25 : 1) * (this.veil != null ? this.veil : 1);   // New Moon / the Shade's veil
    if (fade <= 0 || this.hidden) return;
    // i-frames read as a white shimmer, not a see-through flicker: a body faded under the dither
    // threshold would lose its outline and break up into holes
    const shimmer = this.invuln > 0 && this.isPlayer && !this.dash ? 0.12 + (0.5 + Math.sin(time * 30) * 0.5) * 0.3 : 0;
    ctx.globalAlpha = fade;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (this.cape) this.drawCape(ctx);
    if (!this.isPlayer && HOST_KINDS.has(this.kind)) this.drawHostBack(ctx, time);
    const frz = this.spiritFrenzyT > 0 && this.alive && this.el !== 'none' && !(this.stopT > 0);
    if (frz) this.drawFrenzyBack(ctx, time, fade);

    const fl = this.flash;
    const stopped = this.stopT > 0;   // Chrono's Time Stop: drained of all colour
    const gold = st.gilded > 0 && st.freeze > 0;   // Midas: turned to solid gold
    const baseBody = stopped ? '#a3a3ab' : gold ? '#e2b13c' : this.body, baseShade = stopped ? '#86868e' : gold ? '#a8741c' : this.shade;
    // an open foe (it whiffed) flickers dim: the punish window, readable at a glance
    const open = this.whiffT > 0 && Math.floor(time * 12) % 2 === 0;
    const wl = Math.max(fl, shimmer);
    const body0 = wl > 0 ? mixHex(baseBody, '#ffffff', wl) : open ? mixHex(baseBody, '#3a3656', 0.4) : baseBody;
    // Spirit Frenzy: the skin warms toward the spirit's light, pulsing
    const body = frz && wl <= 0 ? mixHex(body0, AURA[this.el], 0.14 + Math.sin(time * 9) * 0.05) : body0;
    const shade = wl > 0 ? mixHex(baseShade, '#ffffff', wl) : baseShade;
    // key light from the realm's sun, a realm-tinted rim on the far side
    const ch = pts[P.NECK], SUN = Fighter.SUN;
    let lx = SUN.x - ch.x, ly = SUN.y - ch.y; const ll = Math.hypot(lx, ly) || 1; lx /= ll; ly /= ll;
    const shaded = !stopped && fl < 0.5;
    // spirit tamers (the hero, Arena rivals) are bare and painted with their spirit's markings
    const tamer = this.isPlayer || this.kind === 'rival';
    const marked = tamer && !stopped && !gold && fl < 0.5 && typeof Looks !== 'undefined';
    const XT = ctx.getTransform(), u = 1 / (Math.hypot(XT.a, XT.b) || 1);
    // a limb as a lit capsule: cool shadow ramp underneath, base tone shifted toward the light,
    // a warm highlight along the lit edge and a thin rim of realm light on the dark edge.
    // Limbs are drawn in groups, pass by pass (all shadows, then base tones, then light), so a
    // joint never gets a dark seam cut across it by the next segment's shadow. Everything after
    // the shadow pass is clipped to the group's silhouette, so no highlight cap, rim sliver or
    // marking can poke out past the body as a stray line.
    const pt = a => typeof a === 'number' ? pts[a] : a;
    const segs = (list, role) => {
      if (!shaded) { for (const [a, b, w, col] of list) { const A = pt(a), B = pt(b); ctx.strokeStyle = col; ctx.lineWidth = w * s; ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke(); } return; }
      for (const [a, b, w, col] of list) { const A = pt(a), B = pt(b); ctx.strokeStyle = Fighter.ramp(col).dark; ctx.lineWidth = w * s; ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke(); }
      ctx.save();
      ctx.beginPath();
      for (const [a, b, w] of list) Looks.capsule(ctx, pt(a), pt(b), w * s / 2);
      ctx.clip();
      for (let pass = 1; pass <= Fighter.PASSES; pass++) {
        for (const [a, b, w, col] of list) { const A = pt(a), B = pt(b); Fighter.limbPass(ctx, A.x, A.y, B.x, B.y, w * s, col, lx, ly, pass); }
        // the spirit's markings sit on the skin, under the form shadow and highlight;
        // marked per body chain (torso; shoulder-elbow-hand; hip-knee-foot), so patterns run
        // unbroken across the joints
        if (pass === Fighter.BASE_PASS && marked && role && Fighter.MARKINGS) {
          let ch = null;
          const flush = () => { if (ch) Looks.mark(ctx, ch.pts, ch.w * s, 'limb', this.el, u, role === 'back'); ch = null; };
          for (const it of list) {
            if (!it[4]) { flush(); continue; }
            if (it[4] === 'torso') { flush(); Looks.mark(ctx, [pt(it[0]), pt(it[1])], it[2] * s, 'torso', this.el, u, role === 'back'); continue; }
            if (ch && ch.last === it[0]) { ch.pts.push(pt(it[1])); ch.w = Math.min(ch.w, it[2]); ch.last = it[1]; }
            else { flush(); ch = { pts: [pt(it[0]), pt(it[1])], w: it[2], last: it[1] }; }
          }
          flush();
        }
      }
      ctx.restore();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    };
    const seg = (a, b, w, col) => segs([[a, b, w, col]]);
    // back limbs in the shade tone
    segs([[2, 9, 13, shade, 'upper'], [9, 10, 11, shade, 'lower']], 'back');
    segs([[1, 5, 11, shade, 'upper'], [5, 6, 9.5, shade, 'lower']], 'back');
    // Hollow wrist bands: shaded like the limb under them and only a touch wider, so they read
    // as part of the arm rather than a separate flat stroke laid over it
    // muted into the body tone: the chest core is a Hollow's only light, its bands are plain
    const bandColor = gold ? '#f6d77a' : stopped ? '#b8b8c0' : this.el === 'none' ? '#aeb8c8' : mixHex(this.accent, this.body, 0.62);
    const cuff = (e, h, w) => {
      if (tamer || (this.kind === 'brute' && this.plates)) return;
      const brute = this.kind === 'brute', E = pts[e], Hh = pts[h];
      const a0 = brute ? 0.43 : 0.56;
      segs([[{ x: lerp(E.x, Hh.x, a0), y: lerp(E.y, Hh.y, a0) }, { x: lerp(E.x, Hh.x, 0.83), y: lerp(E.y, Hh.y, 0.83) }, w + (brute ? 4.5 : 1.5), fl > 0 ? mixHex(bandColor, '#ffffff', fl) : bandColor]]);
    };
    cuff(P.BELB, P.BHAND, 9.5);
    // Small rounded hand endpoints clarify where the rear arms finish.
    ctx.fillStyle = shade;
    ctx.beginPath(); ctx.arc(pts[P.BHAND].x, pts[P.BHAND].y, 5.3 * s, 0, TAU); ctx.fill();
    const stoneFists = this.kind === 'brute' && this.plates && !this.isPlayer;
    if (stoneFists) this.drawStoneFist(ctx, P.BELB, P.BHAND, true, lx, ly);
    // torso and front leg, lit as one piece
    segs([[1, 2, 22, body, 'torso'], [2, 7, 13.5, body, 'upper'], [7, 8, 11.5, body, 'lower']], 'front');
    // ambient occlusion on the torso: a soft contact shadow under the chin, clipped to the torso
    const aoTorso = draw => {
      if (!shaded || this.kind === 'mite') return;
      ctx.save(); ctx.beginPath(); Looks.capsule(ctx, pts[1], pts[2], 11 * s); ctx.clip();
      ctx.globalAlpha = fade * 0.12; ctx.fillStyle = Fighter.ramp(body).core; draw(); ctx.restore();
    };
    aoTorso(() => { const n = pts[P.NECK], h = pts[P.HEAD]; ctx.beginPath(); ctx.ellipse(n.x + (n.x - h.x) * 0.1, n.y + 1 * s, 8 * s, 3.5 * s, 0, 0, TAU); ctx.fill(); });
    const hollow = !this.isPlayer && HOST_KINDS.has(this.kind) && this.el !== 'none';
    if (hollow) this.drawHollowCore(ctx, time, fade, fl, false);
    // head: rounded block
    const hd = pts[P.HEAD];
    ctx.fillStyle = body;
    const hr = HEAD_R * s;
    if (tamer && marked) Looks.hairBack(ctx, hd, hr, this.facing, this.el);
    if (this.kind !== 'mite') {   // the Mite is all shell
      if (shaded) {
        const R = Fighter.ramp(body);
        ctx.save();
        ctx.beginPath(); ctx.roundRect(hd.x - hr, hd.y - hr * 1.05, hr * 2, hr * 2.1, hr * 0.8); ctx.fillStyle = R.dark; ctx.fill(); ctx.clip();
        // nested tones, each a small step lighter and shifted toward the light: a smooth turn
        for (const [col, k, o] of [[R.q1, 0.96, 0.06], [R.half, 0.9, 0.13], [R.q2, 0.82, 0.21], [body, 0.72, 0.3]]) {
          ctx.fillStyle = col; ctx.beginPath();
          ctx.roundRect(hd.x - hr * k + lx * hr * o, hd.y - hr * k * 1.05 + ly * hr * o, hr * k * 2, hr * k * 2.1, hr * k * 0.8); ctx.fill();
        }
        ctx.globalAlpha *= 0.6; ctx.fillStyle = R.q3; ctx.beginPath(); ctx.arc(hd.x + lx * hr * 0.45, hd.y + ly * hr * 0.45, hr * 0.42, 0, TAU); ctx.fill(); ctx.globalAlpha /= 0.6;
        ctx.fillStyle = R.hi; ctx.beginPath(); ctx.arc(hd.x + lx * hr * 0.6, hd.y + ly * hr * 0.6, hr * 0.18, 0, TAU); ctx.fill();
        ctx.restore();
      } else { ctx.beginPath(); ctx.roundRect(hd.x - hr, hd.y - hr * 1.05, hr * 2, hr * 2.1, hr * 0.8); ctx.fill(); }
    }
    this.drawHeadgear(ctx, hd, time);
    // front arm on top
    segs([[1, 3, 11, body, 'upper'], [3, 4, 9.5, body, 'lower']], 'front');
    cuff(P.FELB, P.FHAND, 9.5);
    // Keep the leading hand visibly attached to the forearm during fast attacks.
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.arc(pts[P.FHAND].x, pts[P.FHAND].y, 5.8 * s, 0, TAU); ctx.fill();
    if (stoneFists) this.drawStoneFist(ctx, P.FELB, P.FHAND, false, lx, ly);
    if (this.kind === 'warden' && !this.isPlayer && this.alive) this.drawMirror(ctx, time);
    if ((this.isPlayer || (this.kind === 'rival' && this.ai)) && this.alive && this.el !== 'none' && !(this.stopT > 0)) this.drawFamiliar(ctx, time);
    if (this.isPlayer && this.alive && this.el !== 'none') {
      ctx.globalCompositeOperation = 'lighter';
      if (!(this.stopT > 0)) Glow.draw(ctx, AURA[this.el], pts[P.FHAND].x, pts[P.FHAND].y, 16 * s, 0.55);
      ctx.globalCompositeOperation = 'source-over';
    }

    if (frz) this.drawFrenzyFront(ctx, time, fade);
    this.drawStatus(ctx, time, fade, seg, hd, hr);
    ctx.globalAlpha = 1;
  }

  // Spirit Frenzy is drawn as a translucent spirit mantle. Every layer of it (the ghost body
  // that hugs the silhouette, the rising flame tongues, the spiral wisps and the sigil ring at
  // the feet) is painted at full strength into a private offscreen buffer and then laid over the
  // fight at half opacity in one go. Overlapping shapes therefore never stack up into a solid
  // block: the whole mantle reads as one clear sheet of spirit-light that the pixel pass blends
  // (alpha under its solid threshold) instead of outlining.
  frenzyLayer(ctx, x0, y0, x1, y1, alpha, paint) {
    const T = ctx.getTransform();
    // device-space bounds of the box
    let mx = Infinity, my = Infinity, Mx = -Infinity, My = -Infinity;
    for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) {
      const dx = T.a * x + T.c * y + T.e, dy = T.b * x + T.d * y + T.f;
      if (dx < mx) mx = dx; if (dx > Mx) Mx = dx; if (dy < my) my = dy; if (dy > My) My = dy;
    }
    const cw = ctx.canvas.width, chh = ctx.canvas.height;
    mx = Math.max(0, Math.floor(mx)); my = Math.max(0, Math.floor(my));
    Mx = Math.min(cw, Math.ceil(Mx)); My = Math.min(chh, Math.ceil(My));
    const w = Mx - mx, h = My - my;
    if (w <= 0 || h <= 0) return;
    let L = Fighter._frzBuf;
    if (!L) { const c = document.createElement('canvas'); L = Fighter._frzBuf = { c, x: c.getContext('2d') }; }
    if (L.c.width < cw || L.c.height < chh) { L.c.width = Math.max(L.c.width, cw); L.c.height = Math.max(L.c.height, chh); }
    const o = L.x;
    o.setTransform(1, 0, 0, 1, 0, 0);
    o.globalAlpha = 1; o.globalCompositeOperation = 'source-over';
    o.clearRect(mx, my, w, h);
    o.setTransform(T.a, T.b, T.c, T.d, T.e, T.f);
    o.lineCap = 'round'; o.lineJoin = 'round';
    paint(o);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = alpha;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(L.c, mx, my, w, h, mx, my, w, h);
    ctx.restore();
  }

  // a flame tongue: a tapered teardrop rising from (bx, by) along angle a, tip bent by `bend`
  static tongue(c, bx, by, a, hh, ww, bend, col) {
    const dx = Math.cos(a), dy = Math.sin(a), nx = -dy, ny = dx;
    const tx = bx + dx * hh + nx * hh * bend * 0.3, ty = by + dy * hh + ny * hh * bend * 0.3;
    c.fillStyle = col; c.beginPath();
    c.moveTo(bx - nx * ww, by - ny * ww);
    c.quadraticCurveTo(bx - nx * ww * 1.15 + dx * hh * 0.5, by - ny * ww * 1.15 + dy * hh * 0.5, tx, ty);
    c.quadraticCurveTo(bx + nx * ww * 0.95 + dx * hh * 0.45, by + ny * ww * 0.95 + dy * hh * 0.45, bx + nx * ww, by + ny * ww);
    c.closePath(); c.fill();
  }

  // Spirit Frenzy, behind the body: light, after-images and the translucent mantle
  drawFrenzyBack(ctx, time, fade) {
    const s = this.s, pts = this.pts, col = AURA[this.el] || '#ffb347';
    const ramp = Fighter.ramp ? Fighter.ramp(col) : null;
    const deep = ramp ? ramp.dark : mixHex(col, '#200818', 0.55);
    const mid = mixHex(col, deep, 0.35), core = mixHex(col, '#fff6d8', 0.62);
    const nk = pts[P.NECK], pv = pts[P.PELVIS], hd = pts[P.HEAD];
    const cx = (nk.x + pv.x) / 2, cy = (nk.y + pv.y) / 2;
    const pulse = 0.5 + Math.sin(time * 7) * 0.5, end = Math.min(1, this.spiritFrenzyT / 0.6);
    // the first moments: the mantle erupts upward out of the body
    const since = (this.frenzyDur || 8) - this.spiritFrenzyT, rise = since < 0.45 ? 1 - Math.pow(1 - since / 0.45, 3) : 1;
    const surge = since < 0.45 ? 1 + (1 - since / 0.45) * 0.6 : 1;
    const bones = [[0, 1], [1, 2], [1, 3], [3, 4], [1, 5], [5, 6], [2, 7], [7, 8], [2, 9], [9, 10]];
    const lite = typeof FX !== 'undefined' && FX.lite;
    // light: a soft halo through the additive layer (unaffected by the mantle's opacity)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = fade * end;
    Glow.draw(ctx, col, cx, cy - 10 * s, (100 + pulse * 18) * s * surge, 0.045 + pulse * 0.03);
    // after-images: the last few poses, kept while moving (skipped in performance mode)
    const tr = this._frzTrail || (this._frzTrail = []);
    if (!lite) {
      const sp = Math.hypot(this.root.vx || 0, this.root.vy || 0);
      if (!this._frzLast || time - this._frzLast > 0.045) {
        this._frzLast = time;
        if (sp > 160) tr.unshift(pts.map(p => ({ x: p.x, y: p.y })));
        else tr.pop();
        if (tr.length > 4) tr.length = 4;
      }
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      tr.forEach((q, i) => {
        ctx.globalAlpha = fade * end * (0.16 - i * 0.035);
        ctx.strokeStyle = col; ctx.lineWidth = 9 * s;
        ctx.beginPath();
        for (const [a, b] of bones) { ctx.moveTo(q[a].x, q[a].y); ctx.lineTo(q[b].x, q[b].y); }
        ctx.stroke();
      });
    } else tr.length = 0;
    ctx.restore();

    // the mantle's box: the body plus room for the flames above and the ring below
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of pts) { if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y; }
    const foot = Math.max(pts[P.FFOOT] ? pts[P.FFOOT].y : y1, pts[P.BFOOT] ? pts[P.BFOOT].y : y1);
    const ringR = 46 * s;
    const vx = this.root.vx || 0;
    this.frenzyLayer(ctx, x0 - 60 * s, y0 - 95 * s, x1 + 60 * s, Math.max(y1, foot) + 22 * s, fade * end * 0.5, c => {
      // 1. sigil ring at the feet: a tilted double ellipse with rune ticks turning around it
      const fx0 = (pts[P.FFOOT] ? (pts[P.FFOOT].x + pts[P.BFOOT].x) / 2 : pv.x);
      const ry = ringR * 0.26, spin = time * 1.6;
      c.strokeStyle = deep; c.lineWidth = 6 * s;
      c.beginPath(); c.ellipse(fx0, foot + 2 * s, ringR * rise, ry * rise, 0, 0, TAU); c.stroke();
      c.strokeStyle = col; c.lineWidth = 2.5 * s;
      c.beginPath(); c.ellipse(fx0, foot + 2 * s, ringR * rise, ry * rise, 0, 0, TAU); c.stroke();
      c.beginPath(); c.ellipse(fx0, foot + 2 * s, ringR * 0.7 * rise, ry * 0.7 * rise, 0, 0, TAU); c.stroke();
      c.fillStyle = core;
      for (let i = 0; i < 8; i++) {
        const a = spin + i * TAU / 8, rx = Math.cos(a) * ringR * 0.86 * rise, rr = Math.sin(a) * ry * 0.86 * rise;
        const z = (i % 2 ? 2.2 : 3.4) * s;
        c.fillRect(fx0 + rx - z / 2, foot + 2 * s + rr - z / 2, z, z);
      }
      // 2. the ghost body: a wide spirit silhouette around the limbs, shifted up and to the
      // trailing side as if the spirit is pulling free of its host
      const gx = -vx * 0.012 * s, gy = -4 * s * rise;
      c.strokeStyle = deep; c.lineWidth = 30 * s * (0.9 + pulse * 0.1);
      c.beginPath();
      for (const [a, b] of bones) { c.moveTo(pts[a].x + gx, pts[a].y + gy); c.lineTo(pts[b].x + gx, pts[b].y + gy); }
      c.stroke();
      c.strokeStyle = mid; c.lineWidth = 21 * s;
      c.beginPath();
      for (const [a, b] of bones) { c.moveTo(pts[a].x + gx, pts[a].y + gy); c.lineTo(pts[b].x + gx, pts[b].y + gy); }
      c.stroke();
      c.fillStyle = mid; c.beginPath(); c.arc(hd.x + gx, hd.y + gy, 17 * s, 0, TAU); c.fill();
      // 3. flame tongues off the crown, shoulders, back and forearms: each one three tones,
      // flickering in height, leaning against the motion
      const roots = [[hd, 0, -5, 0, 1.35], [hd, -9, -3, -0.5, 1], [hd, 9, -3, 0.5, 1.05], [nk, -14, 2, -0.85, 0.9], [nk, 14, 2, 0.85, 0.95],
        [nk, -6, 4, -0.3, 0.8], [nk, 7, 4, 0.3, 0.85], [pts[3], 0, 0, -0.2, 0.6], [pts[5], 0, 0, 0.2, 0.55], [pv, -10, 0, -0.6, 0.6], [pv, 10, 0, 0.6, 0.6]];
      roots.forEach(([p, ox, oy, lean, k], i) => {
        const ph = time * (6 + i * 0.9) + i * 2.1;
        const hh = (32 + Math.sin(ph) * 10 + Math.sin(ph * 2.7) * 6) * k * s * rise * surge;
        const ww = (6 + Math.sin(ph * 1.9) * 1.3) * k * s;
        const a = -Math.PI / 2 + lean * 0.6 + Math.sin(ph * 0.7) * 0.12 - vx * 0.0004;
        const bend = Math.sin(ph * 1.3) * 0.3;
        const bx = p.x + ox * s, by = p.y + oy * s;
        Fighter.tongue(c, bx, by, a, hh, ww, bend, deep);
        Fighter.tongue(c, bx, by, a, hh * 0.72, ww * 0.64, bend, col);
        Fighter.tongue(c, bx, by, a, hh * 0.4, ww * 0.32, bend, core);
      });
      // 4. two spiral wisps winding up the body: dashes of light along a helix
      for (let w = 0; w < 2; w++) {
        for (let i = 0; i < 14; i++) {
          const t = i / 14, ph = time * 3.2 + w * Math.PI + t * 7;
          const x = lerp(pv.x, hd.x, t) + Math.cos(ph) * (24 - t * 10) * s;
          const y = lerp(foot, hd.y - 30 * s, t);
          if (Math.sin(ph) < -0.2) continue;   // the far side of the spiral is behind the body
          const z = (1 - t * 0.5) * 3.6 * s;
          c.fillStyle = i % 3 ? col : core;
          c.fillRect(x - z / 2, y - z / 2, z, z);
        }
      }
    });
  }

  // Spirit Frenzy, in front: translucent hand flames and the near side of the wisps, plus
  // glowing hands and embers drifting up off the body
  drawFrenzyFront(ctx, time, fade) {
    const s = this.s, pts = this.pts, col = AURA[this.el] || '#ffb347', core = mixHex(col, '#ffffff', 0.55);
    const ramp = Fighter.ramp ? Fighter.ramp(col) : null;
    const deep = ramp ? ramp.dark : mixHex(col, '#200818', 0.55);
    const end = Math.min(1, this.spiritFrenzyT / 0.6);
    const nk = pts[P.NECK], pv = pts[P.PELVIS], hd = pts[P.HEAD];
    const fh = pts[P.FHAND], bh = pts[P.BHAND];
    const foot = Math.max(pts[P.FFOOT] ? pts[P.FFOOT].y : pv.y, pts[P.BFOOT] ? pts[P.BFOOT].y : pv.y);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of pts) { if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y; }
    this.frenzyLayer(ctx, x0 - 40 * s, y0 - 70 * s, x1 + 40 * s, Math.max(y1, foot) + 10 * s, fade * end * 0.32, c => {
      // flames wrapping the fists
      for (const [hp, i] of [[fh, 0], [bh, 1]]) {
        const ph = time * 8 + i * 1.7;
        const hh = (20 + Math.sin(ph) * 6) * s, ww = 5.5 * s, a = -Math.PI / 2 + Math.sin(ph * 0.6) * 0.25 - (this.root.vx || 0) * 0.0005;
        Fighter.tongue(c, hp.x, hp.y + 3 * s, a, hh, ww, Math.sin(ph * 1.2) * 0.3, deep);
        Fighter.tongue(c, hp.x, hp.y + 3 * s, a, hh * 0.65, ww * 0.6, Math.sin(ph * 1.2) * 0.3, col);
        c.fillStyle = core; c.beginPath(); c.arc(hp.x, hp.y, 4 * s, 0, TAU); c.fill();
      }
      // the near half of the wisps
      for (let w = 0; w < 2; w++) {
        for (let i = 0; i < 14; i++) {
          const t = i / 14, ph = time * 3.2 + w * Math.PI + t * 7;
          if (Math.sin(ph) >= -0.2) continue;
          const x = lerp(pv.x, hd.x, t) + Math.cos(ph) * (24 - t * 10) * s;
          const y = lerp(foot, hd.y - 30 * s, t);
          const z = (1 - t * 0.5) * 4 * s;
          c.fillStyle = i % 3 ? col : core;
          c.fillRect(x - z / 2, y - z / 2, z, z);
        }
      }
    });
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = fade * end;
    for (const p of [fh, bh]) Glow.draw(ctx, col, p.x, p.y, 16 * s, 0.2);
    const T = ctx.getTransform(), u = 1 / (Math.hypot(T.a, T.b) || 1);
    const n = typeof FX !== 'undefined' && FX.lite ? 5 : 10;
    for (let i = 0; i < n; i++) {
      const life = (time * (0.9 + (i % 3) * 0.25) + i * 0.137) % 1;
      const seed = Math.sin(i * 91.7) * 0.5 + 0.5;
      const bx = lerp(pv.x, nk.x, seed) + (seed - 0.5) * 44 * s + Math.sin(time * 3 + i) * 6 * s;
      const by = lerp(pv.y, nk.y, seed) - life * 90 * s;
      ctx.globalAlpha = fade * end * (1 - life) * 0.9;
      ctx.fillStyle = i % 3 ? col : core;
      const z = (i % 2 ? 2 : 3) * u;
      ctx.fillRect(Math.round(bx / u) * u, Math.round(by / u) * u, z, z);
    }
    ctx.restore();
  }

  /* status visuals: each effect reads at a glance and differs in shape, not just colour */
  drawStatus(ctx, time, fade, seg, hd, hr) {
    const s = this.s, pts = this.pts, st = this.status;
    const c = this.center();
    // poison: sickly tint on the limbs
    if (st.poison > 0) {
      ctx.globalAlpha = fade * 0.2 * Math.min(1, st.poison * 2);
      for (const [a, b] of SEGS) seg(a, b, 9, '#9be04a');
      ctx.globalAlpha = fade;
    }
    // soak: water sheen on the limbs and drips from the hands
    if (st.soak > 0) {
      ctx.globalAlpha = fade * 0.3 * Math.min(1, st.soak * 2);
      for (const [a, b] of SEGS) seg(a, b, 7, '#9fd8ff');
      ctx.globalAlpha = fade * 0.85;
      ctx.fillStyle = '#7cc8ff';
      for (const h of [P.FHAND, P.BHAND, P.HEAD]) {
        const q = pts[h], ph = (time * 1.6 + h * 0.37) % 1;
        const y = q.y + 6 * s + ph * 22 * s, r = 3.2 * s * (1 - ph * 0.5);
        ctx.beginPath(); ctx.moveTo(q.x, y - r * 2); ctx.quadraticCurveTo(q.x + r, y, q.x, y + r); ctx.quadraticCurveTo(q.x - r, y, q.x, y - r * 2); ctx.fill();
      }
      ctx.globalAlpha = fade;
    }
    // chill: frost rim on the limbs and slow drifting sparkles
    if (st.chill > 0 && st.freeze <= 0) {
      ctx.globalAlpha = fade * 0.45 * Math.min(1, st.chill * 2);
      for (const [a, b] of SEGS) seg(a, b, 5, '#e6f8ff');
      ctx.globalAlpha = fade;
      ctx.strokeStyle = '#e6f8ff'; ctx.lineWidth = 1.8;
      for (let i = 0; i < 3; i++) {
        const a = time * 1.3 + i * 2.1, x = c.x + Math.cos(a) * 26 * s, y = c.y + Math.sin(a * 1.4) * 40 * s, r = 4 * s;
        ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x + r, y); ctx.moveTo(x, y - r); ctx.lineTo(x, y + r); ctx.stroke();
      }
    }
    // freeze: faceted ice shell around the whole body
    if (st.gilded > 0 && st.freeze > 0) {
      // solid gold: a polished sheen sliding head to toe, and a glint catching the light
      const a = fade * clamp(st.freeze * 2, 0, 1), y0 = pts[P.HEAD].y - 20 * s, y1 = Math.max(pts[P.FFOOT].y, pts[P.BFOOT].y), band = (time * 0.7) % 1.6 - 0.3;
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
      for (const [A, B, w] of [[1, 2, 22], [2, 7, 13.5], [7, 8, 11.5], [1, 3, 11], [3, 4, 9.5], [2, 9, 13], [9, 10, 11], [1, 5, 11], [5, 6, 9.5]]) {
        const my = (pts[A].y + pts[B].y) / 2, u = (my - y0) / Math.max(1, y1 - y0), k = Math.max(0, 1 - Math.abs(u - band) * 5);
        if (k <= 0) continue;
        ctx.globalAlpha = a * k * 0.75; ctx.strokeStyle = '#fff3c4'; ctx.lineWidth = w * s * 0.45;
        ctx.beginPath(); ctx.moveTo(pts[A].x - 2 * s, pts[A].y); ctx.lineTo(pts[B].x - 2 * s, pts[B].y); ctx.stroke();
      }
      ctx.globalAlpha = a * (0.5 + 0.5 * Math.sin(time * 5)); Glow.draw(ctx, '#fff6d6', pts[P.HEAD].x - 5 * s, pts[P.HEAD].y - 6 * s, 9 * s, 1);
      ctx.restore(); ctx.globalAlpha = fade;
    }
    if (st.freeze > 0 && !(this.stopT > 0) && !(st.gilded > 0)) {
      const a = fade * clamp(st.freeze * 2, 0, 1);
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const q of pts) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
      x0 -= 16 * s; x1 += 16 * s; y0 -= 22 * s; y1 += 8 * s;
      const mx = (x0 + x1) / 2, ch = (x1 - x0) * 0.22;
      const poly = [[x0 + ch, y0], [mx + ch * 0.4, y0 - 8 * s], [x1, y0 + ch], [x1 - 4 * s, y1 - ch], [x1 - ch, y1], [x0 + ch * 0.6, y1], [x0, y1 - ch * 1.2], [x0 + 3 * s, y0 + ch * 1.4]];
      // the same shell reads as ice, as gold (Midas) or as stopped time (Chrono)
      const shell = st.gilded > 0 ? ['#ffd34d', '#fff3b0', 0.75] : this.stopT > 0 ? ['#c9ccd6', '#ffffff', 0.5] : ['#bfeaff', '#f2fbff', 0.45];
      ctx.globalAlpha = a * shell[2]; ctx.fillStyle = shell[0];
      ctx.beginPath(); poly.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = a * 0.9; ctx.strokeStyle = shell[1]; ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.globalAlpha = a * 0.55; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(poly[0][0], poly[0][1]); ctx.lineTo(mx, (y0 + y1) / 2); ctx.lineTo(poly[4][0], poly[4][1]);
      ctx.moveTo(mx, (y0 + y1) / 2); ctx.lineTo(poly[2][0], poly[2][1]); ctx.stroke();
      ctx.globalAlpha = a * 0.8; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x0 + 8 * s, y0 + ch * 1.6); ctx.lineTo(x0 + 8 * s, y0 + ch * 2.6); ctx.stroke();
      ctx.globalAlpha = fade;
    }
    // root: thorny vines coiling up the legs
    // sink (Sand): the foe is sunk to the shins in a dune, with ripples, a swirl and trickling grains
    if (st.sink > 0) {
      const a = fade * Math.min(1, st.sink * 3);
      const ff = pts[P.FFOOT], bf = pts[P.BFOOT], fk = pts[P.FKNEE], bk = pts[P.BKNEE];
      const gx = (ff.x + bf.x) / 2, gy = Math.max(ff.y, bf.y) + 3 * s;
      const depth = Math.min(1, st.sink * 2.2);                   // rises in, sinks away as it wears off
      const wdt = Math.abs(ff.x - bf.x) / 2 + 26 * s;
      const hgt = (gy - Math.min(fk.y, bk.y)) * (0.45 + 0.55 * depth);
      // sand-caked shins under the dune
      ctx.globalAlpha = a * 0.7;
      for (const [k, f] of [[P.FKNEE, P.FFOOT], [P.BKNEE, P.BFOOT]]) seg(k, f, 2.5, '#c99a45');
      // ripples spreading out over the ground
      ctx.strokeStyle = '#e8c27a'; ctx.lineWidth = 1.6 * s;
      for (let i = 0; i < 2; i++) {
        const u = (time * 0.9 + i * 0.5) % 1;
        ctx.globalAlpha = a * (1 - u) * 0.8;
        ctx.beginPath(); ctx.ellipse(gx, gy, wdt * (1 + u * 1.2), 5 * s * (1 + u), 0, 0, TAU); ctx.stroke();
      }
      // back dune, darker
      ctx.globalAlpha = a;
      ctx.fillStyle = '#a57427';
      ctx.beginPath(); ctx.moveTo(gx - wdt * 1.05, gy); ctx.quadraticCurveTo(gx - wdt * 0.2, gy - hgt * 1.05, gx + wdt * 0.35, gy - hgt * 0.8); ctx.quadraticCurveTo(gx + wdt * 0.8, gy - hgt * 0.5, gx + wdt * 1.05, gy); ctx.closePath(); ctx.fill();
      // front dune, lit from above, with a soft ridge highlight
      const g = ctx.createLinearGradient(0, gy - hgt, 0, gy);
      g.addColorStop(0, '#f6dc9c'); g.addColorStop(0.6, '#d9ae5c'); g.addColorStop(1, '#b07f2a');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(gx - wdt, gy + 1); ctx.quadraticCurveTo(gx - wdt * 0.55, gy - hgt * 0.95, gx, gy - hgt); ctx.quadraticCurveTo(gx + wdt * 0.55, gy - hgt * 0.92, gx + wdt, gy + 1); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,245,215,0.7)'; ctx.lineWidth = 1.5 * s;
      ctx.beginPath(); ctx.moveTo(gx - wdt * 0.5, gy - hgt * 0.7); ctx.quadraticCurveTo(gx - wdt * 0.15, gy - hgt * 0.98, gx + wdt * 0.25, gy - hgt * 0.9); ctx.stroke();
      // speckles of darker grit, fixed per fighter so they don't flicker
      ctx.fillStyle = 'rgba(120,80,30,0.45)';
      for (let i = 0; i < 6; i++) { const u = ((i * 0.37 + this.s * 0.13) % 1) * 2 - 1, v = (i * 0.61) % 1; ctx.fillRect(gx + u * wdt * 0.7, gy - hgt * v * 0.7 - 2, 1.6 * s, 1.6 * s); }
      // a swirl of sand round the shins, pulling down
      ctx.strokeStyle = 'rgba(242,210,139,0.85)'; ctx.lineWidth = 2 * s;
      for (let i = 0; i < 2; i++) {
        const ph = time * 5 + i * Math.PI, yy = gy - hgt * (0.85 + 0.3 * i);
        ctx.beginPath(); ctx.ellipse(gx, yy, wdt * 0.55, 4 * s, 0, ph, ph + 2.2); ctx.stroke();
      }
      // grains trickling down the dune's sides
      ctx.fillStyle = '#f2d28b';
      for (let i = 0; i < 6; i++) {
        const u = (time * 1.2 + i / 6) % 1, side = i % 2 ? 1 : -1;
        ctx.globalAlpha = a * (1 - u);
        ctx.fillRect(gx + side * wdt * (0.1 + u * 0.85), gy - hgt * (1 - u) * 0.95, 2 * s, 2 * s);
      }
      ctx.globalAlpha = fade;
    }
    if (st.root > 0) {
      ctx.globalAlpha = fade * Math.min(1, st.root * 3);
      for (const [a, b] of [[P.FKNEE, P.FFOOT], [P.BKNEE, P.BFOOT]]) {
        const A = pts[a], B = pts[b];
        ctx.strokeStyle = '#3f7a2e'; ctx.lineWidth = 4 * s;
        ctx.beginPath();
        for (let i = 0; i <= 12; i++) {
          const u = i / 12, w = Math.sin(u * 13 + time * 2) * 7 * s;
          const x = lerp(B.x, A.x, u) + w, y = lerp(B.y + 4 * s, A.y, u);
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.stroke();
        ctx.fillStyle = '#7cc95a';
        for (let i = 1; i < 4; i++) {
          const u = i / 4, w = Math.sin(u * 13 + time * 2) * 7 * s, x = lerp(B.x, A.x, u) + w, y = lerp(B.y, A.y, u), d = i % 2 ? 1 : -1;
          ctx.beginPath(); ctx.ellipse(x + d * 5 * s, y, 5 * s, 2.4 * s, d * 0.6, 0, TAU); ctx.fill();
        }
      }
      ctx.globalAlpha = fade;
    }
    // burn: just a faint warm glow; the fire itself is translucent square particles (game.js)
    if (st.burn > 0) {
      ctx.globalCompositeOperation = 'lighter';
      Glow.draw(ctx, '#ff7a2a', c.x, c.y, 46 * s, 0.22 * Math.min(1, st.burn * 2) * fade);
      ctx.globalCompositeOperation = 'source-over';
    }
    // combo marks: crystal glint, radiant dazzle, void drain
    if (st.glint > 0) {
      ctx.globalAlpha = fade * Math.min(1, st.glint * 2); ctx.fillStyle = '#e6fffb';
      for (let i = 0; i < 3; i++) {
        const q = pts[[P.HEAD, P.FELB, P.BKNEE][i]], tw = Math.abs(Math.sin(time * 5 + i * 2.1)), r = (2 + tw * 4) * s;
        ctx.beginPath(); ctx.moveTo(q.x, q.y - r * 1.6); ctx.lineTo(q.x + r * 0.45, q.y); ctx.lineTo(q.x, q.y + r * 1.6); ctx.lineTo(q.x - r * 0.45, q.y); ctx.closePath(); ctx.fill();
      }
      ctx.globalAlpha = fade;
    }
    if (st.dazzle > 0) {
      // dazzled: a halo that bobs down, and golden motes sinking around the body (jumps are lower)
      const k = Math.min(1, st.dazzle * 2), bob = Math.abs(Math.sin(time * 3.2)) * 3 * s;
      ctx.globalAlpha = fade * k * 0.9; ctx.strokeStyle = '#ffe28a'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(hd.x, hd.y - hr * 1.6 + bob, hr * 1.1, hr * 0.35, 0, 0, TAU); ctx.stroke();
      const top = hd.y - hr * 2.4, foot = this.root.y + 4 * s, span = foot - top, seed = this.s * 97;
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 8; i++) {
        const ph = (time * 0.85 + i / 8 + (seed % 1)) % 1;                 // each mote falls head to feet once a cycle
        const ease = ph * ph * (3 - 2 * ph);                                // speeds up, then settles: reads as weight
        const x = c.x + Math.sin(i * 2.39 + seed) * 26 * s + Math.sin(time * 2 + i) * 3 * s;
        const y = top + ease * span;
        const a = Math.sin(ph * Math.PI);                                   // fade in, then out
        if (a <= 0.02) continue;
        const r = (1.6 + (i % 3) * 0.7) * s;
        ctx.globalAlpha = fade * k * a * 0.35;
        Glow.draw(ctx, '#f2b41c', x, y, r * 5, 1);
        // a short streak trailing above it shows the pull downward
        ctx.globalAlpha = fade * k * a * 0.55; ctx.strokeStyle = '#ffcf4a'; ctx.lineWidth = r * 0.9; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x, y - r * (3 + ph * 5)); ctx.lineTo(x, y); ctx.stroke();
        ctx.globalAlpha = fade * k * a; ctx.fillStyle = '#ffe9a8';
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = fade;
    }
    if (st.drain > 0) {
      ctx.globalAlpha = fade * Math.min(1, st.drain * 2) * 0.55; ctx.strokeStyle = '#c08bff'; ctx.lineWidth = 2;
      for (let i = 0; i < 2; i++) { const a = time * 3 + i * Math.PI; ctx.beginPath(); ctx.arc(c.x, c.y, (30 + i * 8) * s, a, a + 1.6); ctx.stroke(); }
      ctx.globalAlpha = fade;
    }
    // shock: crackling arcs between joints
    if (st.shock > 0) {
      ctx.globalAlpha = fade * 0.9; ctx.strokeStyle = '#fff27a'; ctx.lineWidth = 2;
      const seed = Math.floor(time * 18);
      for (let i = 0; i < 2; i++) {
        const A = pts[(seed + i * 5) % 11], B = pts[(seed * 3 + i * 7 + 4) % 11];
        ctx.beginPath(); ctx.moveTo(A.x, A.y);
        for (let j = 1; j < 5; j++) { const u = j / 5; ctx.lineTo(lerp(A.x, B.x, u) + Math.sin(seed * 7.1 + j * 3.3 + i) * 9 * s, lerp(A.y, B.y, u) + Math.cos(seed * 5.3 + j * 2.1) * 9 * s); }
        ctx.lineTo(B.x, B.y); ctx.stroke();
      }
      ctx.globalAlpha = fade;
    }
    // shields: a water bubble (Tide) or orbiting iron plates (Steel)
    if (this.shield > 0) {
      const cy = c.y - 10 * s, R = 72 * s;
      if (this.shieldEl === 'steel') {
        const n = 6;
        for (let i = 0; i < n; i++) {
          const a = time * 1.2 + i * TAU / n, x = c.x + Math.cos(a) * R * 0.78, y = cy + Math.sin(a) * R * 0.95;
          ctx.save(); ctx.translate(x, y); ctx.rotate(a + Math.PI / 2);
          ctx.globalAlpha = fade * 0.95; ctx.fillStyle = '#c9d2df';
          ctx.beginPath();
          for (let j = 0; j < 6; j++) { const b = j * TAU / 6; ctx.lineTo(Math.cos(b) * 13 * s, Math.sin(b) * 13 * s); }
          ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#eef2f8'; ctx.beginPath(); ctx.arc(-3 * s, -3 * s, 4 * s, 0, TAU); ctx.fill();
          ctx.restore();
        }
        ctx.globalAlpha = fade * 0.12; ctx.fillStyle = '#dfe5ee';
        ctx.beginPath(); ctx.arc(c.x, cy, R * 0.9, 0, TAU); ctx.fill();
      } else {
        const wob = Math.sin(time * 3) * 2 * s;
        const g = ctx.createRadialGradient(c.x, cy, R * 0.55, c.x, cy, R);
        g.addColorStop(0, 'rgba(124,200,255,0)'); g.addColorStop(0.8, 'rgba(124,200,255,0.18)'); g.addColorStop(1, 'rgba(170,225,255,0.45)');
        ctx.globalAlpha = fade; ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(c.x, cy, R + wob, R - wob, 0, 0, TAU); ctx.fill();
        // a thin water film: the rim brightens and fades as light slides round it (no solid outline)
        ctx.lineCap = 'round';
        for (let i = 0; i < 24; i++) {
          const a0 = i / 24 * TAU, lit = 0.5 + 0.5 * Math.sin(a0 * 2 - time * 2.2);
          ctx.globalAlpha = fade * (0.12 + 0.55 * lit * lit);
          ctx.strokeStyle = lit > 0.8 ? '#ffffff' : '#bfe6ff'; ctx.lineWidth = (1 + lit * 1.6) * s;
          ctx.beginPath(); ctx.ellipse(c.x, cy, R + wob, R - wob, 0, a0, a0 + TAU / 24 * 0.9); ctx.stroke();
        }
        // caustic glints drifting over the surface
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 3; i++) {
          const a = time * (0.6 + i * 0.25) + i * 2.1;
          ctx.globalAlpha = fade * 0.5; Glow.draw(ctx, '#dff4ff', c.x + Math.cos(a) * R * 0.6, cy + Math.sin(a * 1.3) * R * 0.55, 10 * s, 1);
        }
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.globalAlpha = fade;
    }
  }

  /* the bonded spirit: a glowing orb carrying the beast's emblem that trails the hero and lunges
     toward the casting hand whenever a spell goes off */
  drawFamiliar(ctx, time) {
    const s = this.s, f = this.facing, n = this.pts[P.NECK], h = this.pts[P.FHAND];
    const casting = !!this.action;
    let tx = n.x - f * 40 * s, ty = n.y - 46 * s + Math.sin(time * 2.6) * 6 * s;
    if (casting) { tx = lerp(tx, h.x, 0.55); ty = lerp(ty, h.y - 12 * s, 0.55); }
    if (this.famX == null || Math.abs(this.famX - tx) > 400 || Math.abs(this.famY - ty) > 400) { this.famX = tx; this.famY = ty; }
    const k = casting ? 0.35 : 0.12;
    this.famX += (tx - this.famX) * k; this.famY += (ty - this.famY) * k;
    const x = this.famX, y = this.famY, R = 15 * s, col = this.accent;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    Glow.draw(ctx, col, x, y, R * (casting ? 3.2 : 2.4), casting ? 0.8 : 0.5);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = rgba(mixHex(col, '#10131b', 0.55), 0.72);
    ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.fill();
    ctx.strokeStyle = rgba(mixHex(col, '#ffffff', 0.5), 0.9); ctx.lineWidth = 1.8 * s;
    const q = time * 2;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(x, y, R + 3 * s, q + i * TAU / 3, q + i * TAU / 3 + 1.3); ctx.stroke(); }
    const img = familiarImage(this.el, mixHex(col, '#ffffff', 0.6));
    if (img && img.complete && img.naturalWidth) {
      const E = R * 1.5;
      ctx.translate(x, y); if (f < 0) ctx.scale(-1, 1);
      ctx.drawImage(img, -E / 2, -E / 2, E, E);
    }
    ctx.restore();
  }

  drawHeadgear(ctx, hd, time) {
    const s = this.s, f = this.facing, hr = HEAD_R * s;
    if (this.isPlayer || this.kind === 'rival') {
      // spirit tamers: no hood or ears, just the bonded spirit's hair and the hairband
      const grey = this.stopT > 0, gold = this.status.gilded > 0 && this.status.freeze > 0;
      if (typeof Looks !== 'undefined' && !grey && !gold) Looks.hairFront(ctx, hd, hr, f, this.el, time, this.accent);
      else { ctx.fillStyle = grey ? '#b8b8c0' : gold ? '#f6d77a' : this.accent; ctx.fillRect(hd.x - hr, hd.y - hr * 0.55, hr * 2, hr * 0.38); }
      if (this.hat) Cosmetics.drawHat(ctx, this.hat, hd.x, hd.y, hr, f, time, s);   // shop accessory
      return;
    }
    if (HOST_KINDS.has(this.kind)) { this.drawHost(ctx, hd, time); if (this.hat) Cosmetics.drawHat(ctx, this.hat, hd.x, hd.y, hr, f, time, s); return; }
    // Hollows: corrupted spirits behind cracked bone masks. Each rank reads by silhouette:
    // Hollow = horn nubs, Wisp Caller = hood + floating wisp, Golem = ram horns + rune plate,
    // Great Spirit = antler crown + spectral mane + an eyeless bone mask.
    const grey = this.stopT > 0, eye = grey ? '#d0d0d8' : this.accent;
    const bone = grey ? '#bdbdc4' : '#efe6d6', boneDark = grey ? '#9a9aa2' : '#c9b89a';
    const n = this.pts[P.NECK], pv = this.pts[P.PELVIS];
    if (this.kind === 'boss' && !grey) {
      // spectral mane flickering behind the head
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI / 2 - f * (0.5 + i * 0.28), L = (22 + Math.sin(time * 9 + i * 1.7) * 6) * s;
        ctx.strokeStyle = rgba(this.accent, 0.35); ctx.lineWidth = 7 * s;
        ctx.beginPath(); ctx.moveTo(hd.x, hd.y); ctx.quadraticCurveTo(hd.x + Math.cos(a) * L * 0.7 - f * 6 * s, hd.y + Math.sin(a) * L * 0.7, hd.x + Math.cos(a) * L * 1.4, hd.y + Math.sin(a) * L * 1.4); ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    if (this.kind === 'brute' && !grey) {
      // the Grave Ox: a soft rune glowing through the fur of its chest
      const rx = lerp(n.x, pv.x, 0.3), ry = lerp(n.y, pv.y, 0.3);
      ctx.globalCompositeOperation = 'lighter'; Glow.draw(ctx, eye, rx, ry, 16 * s, 0.4 + Math.sin(time * 3) * 0.1); ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = mixHex(eye, '#ffffff', 0.3); ctx.lineWidth = 2 * s;
      ctx.beginPath(); ctx.moveTo(rx, ry - 6 * s); ctx.lineTo(rx, ry + 6 * s); ctx.moveTo(rx - 5 * s, ry - 2 * s); ctx.lineTo(rx, ry + 2 * s); ctx.lineTo(rx + 5 * s, ry - 2 * s); ctx.stroke();
    }
    if (this.kind === 'boss' || this.kind === 'warden') {
      // rune-carved stone plate over the chest
      ctx.strokeStyle = grey ? '#8c8c92' : mixHex(this.shade, '#3a3448', 0.5); ctx.lineWidth = 22 * s;
      ctx.beginPath(); ctx.moveTo(n.x, n.y + 4 * s); ctx.lineTo(lerp(n.x, pv.x, 0.42), lerp(n.y, pv.y, 0.42)); ctx.stroke();
      const rx = lerp(n.x, pv.x, 0.22), ry = lerp(n.y, pv.y, 0.22);
      ctx.strokeStyle = eye; ctx.lineWidth = 2.2 * s;
      ctx.beginPath(); ctx.moveTo(rx, ry - 6 * s); ctx.lineTo(rx, ry + 6 * s); ctx.moveTo(rx - 5 * s, ry - 2 * s); ctx.lineTo(rx, ry + 2 * s); ctx.lineTo(rx + 5 * s, ry - 2 * s); ctx.stroke();
    }
    if (this.kind === 'shaman' && !grey) {
      // three motes circling over the Shaman's head: its bound spirits
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        const a = time * 2.2 + i * TAU / 3, mx = hd.x + Math.cos(a) * hr * 1.6, my = hd.y - hr * 2.1 + Math.sin(a) * hr * 0.45;
        Glow.draw(ctx, this.accent, mx, my, 10 * s, 0.75);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    if (this.kind === 'stalker' && !grey && this.alive) {
      // smoke streaming off the Stalker's head
      ctx.fillStyle = rgba(this.shade, 0.55);
      for (let i = 0; i < 4; i++) {
        const u = ((time * 1.6 + i * 0.25) % 1), px = hd.x - f * (10 + u * 34) * s, py = hd.y - hr * 0.6 - u * 14 * s;
        ctx.beginPath(); ctx.arc(px, py, (6 - u * 4) * s, 0, TAU); ctx.fill();
      }
    }
    if (this.kind === 'caster' || this.kind === 'shaman') {
      // ragged hood
      ctx.fillStyle = this.shade;
      ctx.beginPath();
      ctx.moveTo(hd.x - hr - 4 * s, hd.y + hr * 0.6);
      ctx.quadraticCurveTo(hd.x - hr * 0.5, hd.y - hr * 1.9, hd.x - f * hr * 1.2, hd.y - hr * 2.2);
      ctx.quadraticCurveTo(hd.x + hr * 0.7, hd.y - hr * 1.3, hd.x + hr + 4 * s, hd.y + hr * 0.6);
      ctx.lineTo(hd.x + hr * 0.5, hd.y + hr * 0.3); ctx.lineTo(hd.x, hd.y + hr * 0.8); ctx.lineTo(hd.x - hr * 0.5, hd.y + hr * 0.3);
      ctx.closePath(); ctx.fill();
      // its bound wisp bobbing above the off shoulder
      if (this.kind === 'caster') {
      const wx = hd.x - f * 26 * s, wy = hd.y - 30 * s + Math.sin(time * 3 + this.t) * 5 * s;
      if (!grey) { ctx.globalCompositeOperation = 'lighter'; Glow.draw(ctx, this.accent, wx, wy, 16 * s, 0.7); ctx.globalCompositeOperation = 'source-over'; }
      ctx.fillStyle = grey ? '#d0d0d8' : mixHex(this.accent, '#ffffff', 0.55);
      ctx.beginPath(); ctx.arc(wx, wy, 4.5 * s, 0, TAU); ctx.fill();
      }
    }
    // horns / antlers (drawn behind the mask)
    ctx.strokeStyle = this.kind === 'boss' ? eye : bone; ctx.lineCap = 'round';
    if (this.kind === 'grunt') {
      ctx.lineWidth = 4 * s;
      for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(hd.x + sd * hr * 0.5, hd.y - hr * 0.8); ctx.lineTo(hd.x + sd * hr * 0.75, hd.y - hr * 1.45); ctx.stroke(); }
    } else if (this.kind === 'stalker') {
      // long horns swept straight back
      ctx.lineWidth = 3.6 * s;
      for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(hd.x + sd * hr * 0.35, hd.y - hr * 0.8); ctx.quadraticCurveTo(hd.x - f * hr * 0.6, hd.y - hr * 1.6, hd.x - f * hr * 2.3 + sd * hr * 0.2, hd.y - hr * 1.5); ctx.stroke(); }
    } else if (this.kind === 'warden') {
      // a flat-topped helm crest
      ctx.fillStyle = boneDark;
      ctx.beginPath(); ctx.moveTo(hd.x - hr * 1.05, hd.y - hr * 0.55); ctx.lineTo(hd.x - hr * 0.7, hd.y - hr * 1.35); ctx.lineTo(hd.x + hr * 0.7, hd.y - hr * 1.35); ctx.lineTo(hd.x + hr * 1.05, hd.y - hr * 0.55); ctx.closePath(); ctx.fill();
      ctx.lineWidth = 3 * s; ctx.beginPath(); ctx.moveTo(hd.x, hd.y - hr * 1.35); ctx.lineTo(hd.x, hd.y - hr * 1.9); ctx.stroke();
    } else if (this.kind === 'brute') {
      // (the Grave Ox's horns grow from its skull mask)
    } else if (this.kind === 'boss') {
      ctx.lineWidth = 4 * s;
      for (const sd of [-1, 1]) {
        const bx = hd.x + sd * hr * 0.55, by = hd.y - hr * 0.8, tx = hd.x + sd * hr * 1.7, ty = hd.y - hr * 2.6;
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(hd.x + sd * hr * 1.5, by - hr * 0.4, tx, ty); ctx.stroke();
        for (let k = 1; k <= 3; k++) {
          const u = k / 4, px = lerp(bx, tx, u) + sd * hr * 0.15, py = lerp(by, ty, u);
          ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - sd * hr * 0.35, py - hr * 0.7); ctx.stroke();
        }
      }
    }
    if (this.kind !== 'rival') {
      // bone mask over the face, shifted toward where it looks, with a crack (no eyes)
      const mx = hd.x + f * hr * 0.28, my = hd.y + hr * 0.05, mw = hr * 1.25, mh = hr * 1.4;
      ctx.fillStyle = bone;
      ctx.beginPath();
      ctx.moveTo(mx - mw, my - mh * 0.75);
      ctx.quadraticCurveTo(mx, my - mh * 1.05, mx + mw, my - mh * 0.75);
      ctx.quadraticCurveTo(mx + mw * 1.05, my + mh * 0.35, mx, my + mh);
      ctx.quadraticCurveTo(mx - mw * 1.05, my + mh * 0.35, mx - mw, my - mh * 0.75);
      ctx.fill();
      ctx.strokeStyle = boneDark; ctx.lineWidth = 1.6 * s;
      ctx.beginPath(); ctx.moveTo(mx - f * mw * 0.2, my - mh * 0.9); ctx.lineTo(mx - f * mw * 0.05, my - mh * 0.45); ctx.lineTo(mx - f * mw * 0.3, my - mh * 0.1); ctx.stroke();
      if (this.kind === 'brute' || this.kind === 'boss') {
        // jagged mouth slit
        ctx.strokeStyle = '#3a3448'; ctx.lineWidth = 1.8 * s;
        ctx.beginPath(); ctx.moveTo(mx - mw * 0.45, my + mh * 0.42);
        for (let k = 1; k <= 4; k++) ctx.lineTo(mx - mw * 0.45 + k * mw * 0.225, my + mh * (k % 2 ? 0.52 : 0.4));
        ctx.stroke();
      }
    }
    if (this.hat) Cosmetics.drawHat(ctx, this.hat, hd.x, hd.y, hr, f, time, s);   // festive foes
  }

  /* The Hollow Host, one silhouette per role (the Great Spirit and rivals keep their own look).
     Back layer: wings, cloaks, spines and stone slabs drawn before the body. */
  // the Grave Ox's stone fists: a stone bracer over the forearm and a boulder gauntlet round the
  // hand, lit on top, cracked. They are what keeps it from flinching, and they fall off on Break.
  drawStoneFist(ctx, e, h, back, lx, ly) {
    const s = this.s, E = this.pts[e], Hh = this.pts[h], grey = this.stopT > 0;
    const stone = grey ? '#9a9aa2' : back ? '#5e5a68' : '#757080', lit = grey ? '#c0c0c8' : back ? '#8a8696' : '#aaa5b6', deep = grey ? '#6a6a72' : back ? '#3e3a48' : '#4e4a5a';
    const bx = lerp(E.x, Hh.x, 0.4), byy = lerp(E.y, Hh.y, 0.4);
    ctx.lineCap = 'round';
    ctx.strokeStyle = deep; ctx.lineWidth = 15 * s; ctx.beginPath(); ctx.moveTo(bx, byy); ctx.lineTo(Hh.x, Hh.y); ctx.stroke();
    ctx.strokeStyle = stone; ctx.lineWidth = 11 * s; ctx.beginPath(); ctx.moveTo(bx + lx * 2 * s, byy + ly * 2 * s); ctx.lineTo(Hh.x + lx * 2 * s, Hh.y + ly * 2 * s); ctx.stroke();
    // the boulder: an irregular octagon, a dark base, a mid face and a lit facet toward the light
    const R = 12.5 * s, rot = (this.t * 0.0 + (back ? 0.4 : 0));
    const ring = k => { ctx.beginPath(); for (let i = 0; i < 8; i++) { const a = rot + i / 8 * TAU, rr = R * k * (1 + Math.sin(i * 2.7 + (back ? 1 : 0)) * 0.12); ctx[i ? 'lineTo' : 'moveTo'](Hh.x + Math.cos(a) * rr, Hh.y + Math.sin(a) * rr); } ctx.closePath(); };
    ctx.fillStyle = deep; ring(1); ctx.fill();
    ctx.save(); ring(1); ctx.clip();
    ctx.fillStyle = stone; ctx.beginPath(); ctx.arc(Hh.x + lx * R * 0.25, Hh.y + ly * R * 0.25, R * 0.85, 0, TAU); ctx.fill();
    ctx.fillStyle = lit; ctx.beginPath(); ctx.arc(Hh.x + lx * R * 0.6, Hh.y + ly * R * 0.6, R * 0.45, 0, TAU); ctx.fill();
    ctx.strokeStyle = deep; ctx.lineWidth = 1.4 * s;
    ctx.beginPath(); ctx.moveTo(Hh.x - R * 0.5, Hh.y - R * 0.6); ctx.lineTo(Hh.x - R * 0.1, Hh.y - R * 0.05); ctx.lineTo(Hh.x + R * 0.45, Hh.y + R * 0.2); ctx.stroke();
    ctx.restore();
  }
  // Hollow marks: a soul core burning in the chest with two faint veins cracking out of it, in the
  // fallen spirit's colour. The light is see-through: veins and core are laid over the dark body at
  // partial alpha, so they read as light glowing under the skin rather than painted lines. Only
  // the chest carries them; limbs, wings and armour stay plain.
  drawHollowCore(ctx, time, fade, fl, front) {
    if (!this.alive || this.stopT > 0 || this.kind === 'mite') return;
    const s = this.s, pts = this.pts, f = this.facing;
    const acc = this.rageT > 0 ? '#ff4a3a' : this.accent || '#ffffff';
    const hot = mixHex(acc, '#ffffff', 0.45), vein = mixHex(acc, '#ffffff', 0.12);
    const pulse = 0.5 + 0.5 * Math.sin(time * 3.2 + this.t * 1.7);
    const T = ctx.getTransform(), u = 1 / (Math.hypot(T.a, T.b) || 1);
    const crack = (A, B, w, seed) => {
      // a jagged line from A to B, kinked at fixed points so it reads as a crack, not a stripe
      const dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
      ctx.beginPath(); ctx.moveTo(A.x, A.y);
      for (let i = 1; i < 4; i++) { const t = i / 4, j = Math.sin(seed * 7.1 + i * 2.3) * 3.2 * s; ctx.lineTo(A.x + dx * t + nx * j, A.y + dy * t + ny * j); }
      ctx.lineTo(B.x, B.y);
      ctx.lineWidth = Math.max(u * 1.2, w * s); ctx.stroke();
    };
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = fl > 0 ? mixHex(vein, '#ffffff', fl) : vein;
    const nk = pts[P.NECK], pv = pts[P.PELVIS];
    const cx = lerp(nk.x, pv.x, 0.3) + f * 2 * s, cy = lerp(nk.y, pv.y, 0.3);
    const C = { x: cx, y: cy };
    if (!front) {
      // two veins, up to the collar and down toward the hip, faint and pulsing with the core
      ctx.globalAlpha = fade * (0.32 + pulse * 0.14);
      crack(C, { x: lerp(nk.x, cx, 0.2) - f * 5 * s, y: nk.y + 2 * s }, 1.5, 1);
      crack(C, { x: lerp(cx, pv.x, 0.75) + f * 4 * s, y: lerp(cy, pv.y, 0.75) }, 1.4, 2);
      ctx.globalAlpha = fade;
      // the core: a faceted soul-shard, bright centre in a darker cradle
      const r = (this.kind === 'brute' ? 7.5 : 5.5) * s * (1 + pulse * 0.08);
      ctx.fillStyle = mixHex(this.shade || '#151020', '#000000', 0.3);
      ctx.beginPath(); ctx.moveTo(cx, cy - r * 1.55); ctx.lineTo(cx + r * 1.15, cy); ctx.lineTo(cx, cy + r * 1.45); ctx.lineTo(cx - r * 1.15, cy); ctx.closePath(); ctx.fill();
      // the shard's light: a see-through facet over the dark cradle, then a smaller hot heart
      ctx.globalAlpha = fade * (0.42 + pulse * 0.12);
      ctx.fillStyle = fl > 0 ? '#ffffff' : vein;
      ctx.beginPath(); ctx.moveTo(cx, cy - r * 1.1); ctx.lineTo(cx + r * 0.75, cy); ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r * 0.75, cy); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = fade * (0.55 + pulse * 0.2);
      ctx.fillStyle = hot;
      ctx.beginPath(); ctx.moveTo(cx, cy - r * 0.55); ctx.lineTo(cx + r * 0.34, cy); ctx.lineTo(cx, cy + r * 0.45); ctx.lineTo(cx - r * 0.34, cy); ctx.closePath(); ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = fade;
      Glow.draw(ctx, acc, cx, cy, (13 + pulse * 5) * s * (this.kind === 'brute' ? 1.3 : 1), 0.12 + pulse * 0.1);
    }
    ctx.restore();
  }
  // shadow wisps: translucent smoke curling up off a Hollow's shoulders and crown. Drawn at low
  // alpha into the actor layer, so the pixel pass blends it as real see-through smoke.
  drawHollowWisps(ctx, time) {
    if (!this.alive || this.stopT > 0) return;
    const s = this.s, pts = this.pts, f = this.facing, n = pts[P.NECK], hd = pts[P.HEAD];
    const smoke = mixHex(this.shade || '#151020', '#05040a', 0.35);
    const T = ctx.getTransform(), u = 1 / (Math.hypot(T.a, T.b) || 1);
    const t12 = Math.floor(time * 12) / 12;   // smoke animates on twos
    ctx.save();
    ctx.fillStyle = smoke;
    for (let i = 0; i < 6; i++) {
      const life = (t12 * (0.55 + (i % 3) * 0.12) + i * 0.173 + this.t * 0.1) % 1;
      const root = i % 3 === 0 ? hd : n;
      const side = (i % 2 ? 1 : -1) * (6 + (i % 3) * 4) * s;
      const x = root.x + side - f * life * 18 * s + Math.sin(time * 2 + i * 1.7) * 5 * s - this.root.vx * 0.02 * life;
      const y = root.y - (root === hd ? 8 : 2) * s - life * 46 * s;
      const r = (7 - life * 4.5) * s * (this.kind === 'brute' ? 1.4 : 1);
      ctx.globalAlpha = (1 - life) * 0.42;
      ctx.beginPath(); ctx.arc(Math.round(x / u) * u, Math.round(y / u) * u, Math.max(u, r), 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  drawHostBack(ctx, time) {
    const s = this.s, f = this.facing, pts = this.pts, n = pts[P.NECK], pv = pts[P.PELVIS], k = this.kind;
    const grey = this.stopT > 0, dark = grey ? '#8a8a92' : mixHex(this.shade, '#2d3452', 0.24), acc = grey ? '#c8c8d0' : this.accent;
    const back = -f;
    if (this.el !== 'none' && k !== 'mite') this.drawHollowWisps(ctx, time);
    if (k === 'flyer') {
      // two membrane wings off the shoulders, beating
      const beat = Math.sin(time * (this.dash ? 4 : 13) + this.t) * (this.groundT > 0 ? 0.15 : 1);
      for (const sd of [1, -1]) {
        const span = (sd === 1 ? 74 : 62) * s, up = (0.5 + beat * 0.7) * span;
        const bx = n.x + back * 4 * s, by = n.y + 6 * s;
        const tipX = bx + back * span * 0.55 + sd * f * span * 0.35, tipY = by - up;
        ctx.fillStyle = sd === 1 ? mixHex(dark, acc, 0.15) : dark;
        ctx.beginPath(); ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(bx + back * span * 0.2, tipY - 10 * s, tipX, tipY);
        for (let i = 1; i <= 3; i++) { const u = i / 3; ctx.quadraticCurveTo(lerp(tipX, bx, u) + back * 6 * s, lerp(tipY, by + 30 * s, u) + 2 * s, lerp(tipX, bx + back * 8 * s, u + 0.15), lerp(tipY, by + 34 * s, u + 0.1)); }
        ctx.closePath(); ctx.fill();
        // the wing's bone and two struts: plain structure, a shade darker than the membrane
        ctx.strokeStyle = grey ? '#a0a0a8' : mixHex(dark, '#05040a', sd === 1 ? 0.35 : 0.5);
        ctx.lineWidth = (sd === 1 ? 2.2 : 1.6) * s;
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tipX, tipY);
        for (const v of [0.45, 0.75]) { const mxv = lerp(bx, tipX, v), myv = lerp(by, tipY, v); ctx.moveTo(mxv, myv); ctx.lineTo(lerp(mxv, bx + back * 8 * s, 0.55), lerp(myv, by + 32 * s, 0.55)); }
        ctx.stroke();
      }
    } else if (k === 'stalker' || k === 'caster') {
      // a ragged cloak streaming from the shoulders
      ctx.fillStyle = grey ? '#7a7a82' : mixHex(this.shade, '#2d3452', k === 'stalker' ? 0.32 : 0.18);
      ctx.beginPath(); ctx.moveTo(n.x - 10 * s, n.y); ctx.lineTo(n.x + 10 * s, n.y);
      const L = (k === 'stalker' ? 70 : 58) * s, sway = Math.sin(time * 4 + this.t) * 6 * s - this.root.vx * 0.03;
      for (let i = 0; i <= 5; i++) { const u = i / 5; ctx.lineTo(pv.x + back * (18 + u * 10) * s + sway * u + (u - 0.5) * 24 * s, pv.y + (i % 2 ? 4 : 18) * s + L * 0.25 - Math.abs(u - 0.5) * 20 * s); }
      ctx.closePath(); ctx.fill();
    } else if (k === 'grunt') {
      // bone spurs along the hunched spine
      ctx.fillStyle = grey ? '#bdbdc4' : '#e6dcc8';
      for (let i = 0; i < 3; i++) {
        const u = 0.15 + i * 0.28, x = lerp(n.x, pv.x, u) + back * 9 * s, y = lerp(n.y, pv.y, u);
        ctx.beginPath(); ctx.moveTo(x, y - 5 * s); ctx.lineTo(x + back * (14 - i * 3) * s, y - (9 - i * 2) * s); ctx.lineTo(x, y + 5 * s); ctx.closePath(); ctx.fill();
      }
    } else if (k === 'brute') {
      // a shaggy mane of layered fur tufts over the neck, shoulders and back, swaying as it moves
      const fur = grey ? '#7a7a82' : mixHex(this.shade, '#3a2d36', 0.36), furHi = grey ? '#9a9aa2' : mixHex(fur, '#8a6a4a', 0.35), furD = grey ? '#5a5a62' : mixHex(fur, '#2d3452', 0.22);
      const sway = Math.sin(time * 3 + this.t) * 3 * s - this.root.vx * 0.012 * s;
      const tuft = (x, y, len, ang, w, c) => {
        const tx = x + Math.cos(ang) * len + sway, ty = y + Math.sin(ang) * len;
        ctx.fillStyle = c; ctx.beginPath();
        ctx.moveTo(x - Math.sin(ang) * w, y + Math.cos(ang) * w);
        ctx.quadraticCurveTo(x + Math.cos(ang) * len * 0.6 - Math.sin(ang) * w * 0.6, y + Math.sin(ang) * len * 0.6 + Math.cos(ang) * w * 0.6, tx, ty);
        ctx.quadraticCurveTo(x + Math.cos(ang) * len * 0.5 + Math.sin(ang) * w * 0.8, y + Math.sin(ang) * len * 0.5 - Math.cos(ang) * w * 0.8, x + Math.sin(ang) * w, y - Math.cos(ang) * w);
        ctx.closePath(); ctx.fill();
      };
      // three layers, back to front: dark under-fur, mid, lit tips on top
      for (let layer = 0; layer < 3; layer++) {
        const c = layer === 0 ? furD : layer === 1 ? fur : furHi;
        for (let i = 0; i < 6; i++) {
          const u = i / 5, x = lerp(n.x + f * 2 * s, lerp(n.x, pv.x, 0.65), u) + back * (13 + layer * 2) * s, y = lerp(n.y - 14 * s, lerp(n.y, pv.y, 0.65), u) - layer * 2 * s;
          const ang = Math.atan2(1, back * 0.9) + (i % 2 ? 0.18 : -0.12) + layer * 0.08;
          tuft(x, y, (36 - u * 12 - layer * 7) * s, ang, (12 - layer * 2.5) * s, c);
        }
      }
      // a ruff of fur over the shoulders, under the head
      for (let i = 0; i < 6; i++) tuft(n.x + back * 4 * s + (i - 2.5) * 7 * s, n.y - 10 * s, (22 - Math.abs(i - 2.5) * 3) * s, Math.PI / 2 + (i - 2.5) * 0.28, 8 * s, i % 2 ? fur : furD);
    } else if (k === 'reaver') {
      // Chain Reaver: a pointed hood peaks behind the cage helm, a coil of chain hangs on its back,
      // and a long shroud in ragged strips streams from its shoulders
      const cloth = grey ? '#6a6a72' : mixHex(this.shade, '#1c1826', 0.45), clothHi = grey ? '#8a8a92' : mixHex(cloth, '#5a4f66', 0.35);
      const hd = pts[P.HEAD], sway = Math.sin(time * 3.4 + this.t) * 5 * s - this.root.vx * 0.025;
      ctx.fillStyle = cloth;
      ctx.beginPath(); ctx.moveTo(hd.x + f * 14 * s, hd.y + 4 * s); ctx.quadraticCurveTo(hd.x + f * 6 * s, hd.y - 30 * s, hd.x + back * 20 * s, hd.y - 36 * s + sway * 0.3);
      ctx.quadraticCurveTo(hd.x + back * 18 * s, hd.y - 6 * s, hd.x + back * 14 * s, hd.y + 16 * s); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(n.x + f * 8 * s, n.y - 4 * s); ctx.lineTo(n.x + back * 12 * s, n.y - 6 * s);
      const L = 84 * s;
      for (let i = 0; i <= 7; i++) { const u = i / 7; ctx.lineTo(pv.x + back * (16 + u * 16) * s + sway * (0.4 + u) + (u - 0.5) * 30 * s, pv.y + L * 0.35 + (i % 2 ? -8 : 10) * s - Math.abs(u - 0.5) * 16 * s); }
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = clothHi; ctx.lineWidth = 1.6 * s;
      for (const u of [0.3, 0.6]) { ctx.beginPath(); ctx.moveTo(lerp(n.x, pv.x, 0.2) + back * 10 * s, lerp(n.y, pv.y, 0.2)); ctx.lineTo(pv.x + back * (18 + u * 20) * s + sway * u, pv.y + L * 0.3); ctx.stroke(); }
      // the coil of chain over the back shoulder
      const cx = lerp(n.x, pv.x, 0.3) + back * 16 * s, cy = lerp(n.y, pv.y, 0.3);
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * TAU + time * 0.3, x = cx + Math.cos(a) * 15 * s, y = cy + Math.sin(a) * 19 * s;
        ctx.strokeStyle = i % 2 ? (grey ? '#7a7a82' : '#3a3640') : (grey ? '#b0b0b8' : '#8d8a96'); ctx.lineWidth = 2.2 * s;
        ctx.beginPath(); ctx.ellipse(x, y, 4 * s, (i % 2 ? 1.4 : 2.8) * s, a + Math.PI / 2, 0, TAU); ctx.stroke();
      }
    } else if (k === 'toller') {
      // Tollkeeper: a bronze temple bell hangs from a wooden yoke across its shoulders, mouth down.
      // It sways as it walks and swings hard when it tolls or is struck (bellSwing).
      const hx = lerp(n.x, pv.x, 0.2) + back * 34 * s, hy = n.y - 10 * s;   // where the bell hangs from the yoke
      const sw = Math.sin(time * 2 + this.t) * 0.05 + (this.bellSwing || 0) * Math.sin(time * 15) * 0.2 + this.root.vx * -0.0002;
      // the yoke: a beam over the shoulders with a rope knot at its end
      ctx.strokeStyle = grey ? '#7a7a82' : '#5e3f24'; ctx.lineWidth = 7 * s; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(n.x + f * 12 * s, n.y - 4 * s); ctx.lineTo(hx + back * 16 * s, hy - 6 * s); ctx.stroke();
      ctx.strokeStyle = grey ? '#9a9aa2' : '#8a6238'; ctx.lineWidth = 2.5 * s; ctx.beginPath(); ctx.moveTo(n.x + f * 10 * s, n.y - 6.5 * s); ctx.lineTo(hx + back * 14 * s, hy - 8.5 * s); ctx.stroke();
      ctx.save(); ctx.translate(hx, hy); ctx.rotate(sw);
      const W0 = 15 * s, W1 = 30 * s, H = 64 * s, top = 8 * s;
      ctx.strokeStyle = grey ? '#a0a0a8' : '#c9a66b'; ctx.lineWidth = 3 * s; ctx.beginPath(); ctx.moveTo(-5 * s, -4 * s); ctx.lineTo(0, top); ctx.lineTo(5 * s, -4 * s); ctx.stroke();   // rope
      const bellPath = () => { ctx.beginPath(); ctx.moveTo(-W0, top + 8 * s); ctx.quadraticCurveTo(-W0, top, 0, top); ctx.quadraticCurveTo(W0, top, W0, top + 8 * s); ctx.quadraticCurveTo(W0 * 1.05, top + H * 0.7, W1, top + H); ctx.lineTo(-W1, top + H); ctx.quadraticCurveTo(-W0 * 1.05, top + H * 0.7, -W0, top + 8 * s); ctx.closePath(); };
      const lit = -back;   // the side facing forward catches the light
      const g = ctx.createLinearGradient(-W1 * lit, 0, W1 * lit, 0);
      g.addColorStop(0, grey ? '#6a6a72' : '#5a3414'); g.addColorStop(0.55, grey ? '#9a9aa2' : '#b0712c'); g.addColorStop(1, grey ? '#c8c8d0' : '#e7b25c');
      bellPath(); ctx.fillStyle = g; ctx.fill();
      ctx.save(); bellPath(); ctx.clip();
      ctx.fillStyle = grey ? 'rgba(220,220,230,0.4)' : 'rgba(255,226,160,0.55)';
      for (const yy of [top + 14 * s, top + H * 0.66]) ctx.fillRect(-W1, yy, W1 * 2, 2.6 * s);   // raised bands
      ctx.fillStyle = grey ? 'rgba(40,40,50,0.4)' : 'rgba(60,30,8,0.45)';
      for (const yy of [top + 17 * s, top + H * 0.69]) ctx.fillRect(-W1, yy, W1 * 2, 1.6 * s);
      ctx.fillStyle = grey ? '#b8b8c0' : '#d89a48';   // the studs of a temple bell, three rows
      for (let r = 0; r < 3; r++) for (let c2 = -1; c2 <= 1; c2++) { ctx.beginPath(); ctx.arc(c2 * 7 * s + lit * 3 * s, top + (22 + r * 6) * s, 1.8 * s, 0, TAU); ctx.fill(); }
      ctx.restore();
      ctx.fillStyle = grey ? '#d0d0d8' : '#f0c070'; ctx.fillRect(-W1 - 1 * s, top + H - 4 * s, W1 * 2 + 2 * s, 4.5 * s);   // flared lip
      ctx.fillStyle = grey ? '#4a4a52' : '#2a1a10'; ctx.beginPath(); ctx.ellipse(0, top + H + 1 * s, W1 * 0.8, 3 * s, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = grey ? '#6a6a72' : '#3a2616'; ctx.beginPath(); ctx.arc(Math.sin(time * 3) * 4 * s, top + H + 5 * s, 4 * s, 0, TAU); ctx.fill();   // clapper
      // the rune: the toll's power glowing out of the bronze (brighter while it winds up)
      const tolling = this.action && this.action.move.id === 'toll_bell' && !this.action.fired;
      if (!grey && this.alive) {
        ctx.globalCompositeOperation = 'lighter'; Glow.draw(ctx, acc, 0, top + H * 0.47, (14 + (tolling ? 18 : 0)) * s, tolling ? 0.9 : 0.5); ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = mixHex(acc, '#ffffff', 0.45); ctx.lineWidth = 2 * s;
        ctx.beginPath(); ctx.arc(0, top + H * 0.47, 6 * s, 0, TAU); ctx.moveTo(0, top + H * 0.47 - 9 * s); ctx.lineTo(0, top + H * 0.47 + 9 * s); ctx.stroke();
      }
      ctx.restore();
      this.bellAt = { x: hx + Math.sin(sw) * -H * 0.5, y: hy + top + H * 0.5 };
    } else if (k === 'shaman') {
      // a hanging chain of soul-beads behind it
      ctx.fillStyle = grey ? '#c0c0c8' : mixHex(acc, '#ffffff', 0.3);
      for (let i = 0; i < 6; i++) { const u = i / 5; ctx.beginPath(); ctx.arc(n.x + back * (8 + u * 6) * s + Math.sin(time * 2 + i) * 2 * s, n.y + u * 46 * s, 3 * s, 0, TAU); ctx.fill(); }
    }
  }
  // the Mirror Bulwark's tower shield: a pane of silvered glass held toward its guard side
  drawMirror(ctx, time) {
    const s = this.s, c = this.pts[P.NECK], pv = this.pts[P.PELVIS], d = this.guardT > 0 ? this.guardDir : this.facing;
    const col = this.stopT > 0 ? '#c8c8d0' : this.accent, hgt = 112 * s, wid = 20 * s, x = (c.x + pv.x) / 2 + d * 30 * s, y0 = (c.y + pv.y) / 2 - hgt * 0.5;
    const broken = this.brokenT > 0;
    ctx.save();
    if (broken) { ctx.translate(x, y0 + hgt); ctx.rotate(d * 0.5); ctx.translate(-x, -(y0 + hgt)); }
    ctx.fillStyle = '#2a3346'; ctx.beginPath(); ctx.roundRect(x - wid / 2 - 4 * s, y0 - 4 * s, wid + 8 * s, hgt + 8 * s, 6 * s); ctx.fill();
    const g = ctx.createLinearGradient(x - wid / 2, y0, x + wid / 2, y0 + hgt);
    g.addColorStop(0, '#f4fbff'); g.addColorStop(0.35, mixHex(col, '#cfe6ff', 0.6)); g.addColorStop(0.6, '#7d93b8'); g.addColorStop(1, '#dbe8ff');
    ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(x - wid / 2, y0, wid, hgt, 4 * s); ctx.fill();
    const gy = y0 + ((time * 0.6 + this.root.x * 0.001) % 1) * hgt;
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.moveTo(x - wid / 2, gy); ctx.lineTo(x + wid / 2, gy - 14 * s); ctx.lineTo(x + wid / 2, gy - 6 * s); ctx.lineTo(x - wid / 2, gy + 8 * s); ctx.closePath(); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = col; ctx.lineWidth = 2 * s; ctx.beginPath(); ctx.roundRect(x - wid / 2, y0, wid, hgt, 4 * s); ctx.stroke();
    if (broken) { ctx.strokeStyle = '#2a3346'; ctx.lineWidth = 1.6 * s; ctx.beginPath(); ctx.moveTo(x - wid / 2, y0 + hgt * 0.3); ctx.lineTo(x + 2 * s, y0 + hgt * 0.45); ctx.lineTo(x - 3 * s, y0 + hgt * 0.6); ctx.lineTo(x + wid / 2, y0 + hgt * 0.7); ctx.stroke(); }
    ctx.restore();
  }
  // front layer: each role's mask and headdress
  drawHost(ctx, hd, time) {   // eslint-disable-line no-param-reassign
    const s = this.s, f = this.facing, hr = HEAD_R * s, k = this.kind, pts = this.pts;
    const grey = this.stopT > 0, eye = grey ? '#d0d0d8' : this.rageT > 0 ? '#ff4040' : this.accent;
    const bone = grey ? '#bdbdc4' : '#efe6d6', boneDark = grey ? '#9a9aa2' : '#c9b89a', ink = '#241e30';
    const lit = !grey && this.alive;
    const glowEye = (x, y, r, a) => { if (!lit) return; ctx.globalCompositeOperation = 'lighter'; Glow.draw(ctx, eye, x, y, r, a); ctx.globalCompositeOperation = 'source-over'; };
    const mx = hd.x + f * hr * 0.28, my = hd.y + hr * 0.05;
    if (k === 'grunt') {
      // Husk: a cracked, eyeless skull-mask with an open, fanged jaw
      ctx.fillStyle = bone;
      ctx.beginPath(); ctx.ellipse(mx, my - hr * 0.2, hr * 1.2, hr * 1.05, 0, Math.PI * 0.95, Math.PI * 2.05); ctx.lineTo(mx + f * hr * 1.15, my + hr * 0.2); ctx.lineTo(mx - f * hr * 1.1, my + hr * 0.2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = boneDark;   // the lower jaw hangs open
      ctx.beginPath(); ctx.moveTo(mx - f * hr * 0.9, my + hr * 0.45); ctx.lineTo(mx + f * hr * 1.25, my + hr * 0.55); ctx.lineTo(mx + f * hr * 0.9, my + hr * 1.15); ctx.lineTo(mx - f * hr * 0.6, my + hr * 1.05); ctx.closePath(); ctx.fill();
      ctx.fillStyle = bone;
      for (let i = 0; i < 4; i++) { const x = mx - f * hr * 0.6 + f * i * hr * 0.5; ctx.beginPath(); ctx.moveTo(x - 3 * s, my + hr * 0.2); ctx.lineTo(x, my + hr * 0.5); ctx.lineTo(x + 3 * s, my + hr * 0.2); ctx.fill(); ctx.beginPath(); ctx.moveTo(x - 3 * s, my + hr * 0.62); ctx.lineTo(x + f * 1 * s, my + hr * 0.38); ctx.lineTo(x + 3 * s, my + hr * 0.62); ctx.fill(); }
      ctx.strokeStyle = boneDark; ctx.lineWidth = 1.6 * s; ctx.beginPath(); ctx.moveTo(mx - f * hr * 0.1, my - hr * 1.2); ctx.lineTo(mx - f * hr * 0.2, my - hr * 0.6); ctx.lineTo(mx, my - hr * 0.4); ctx.stroke();
      // spirit-fire smoulders in the open jaw (and flares while it winds up a strike)
      if (lit) {
        const wind = this.action && !this.action.fired ? 1 : 0;
        ctx.fillStyle = mixHex(eye, '#ffffff', 0.3); ctx.fillRect(mx - f * hr * 0.55 - (f < 0 ? hr * 1.4 : 0), my + hr * 0.34, hr * 1.4, hr * 0.14);
        glowEye(mx + f * hr * 0.15, my + hr * 0.45, (14 + wind * 10) * s, 0.45 + wind * 0.35);
      }
    } else if (k === 'caster') {
      // Lantern Hexer: its head is a paper lantern hung from a crook, a candle flame burning inside
      const lx = hd.x, ly = hd.y + Math.sin(time * 2.5 + this.t) * 1.5 * s;
      ctx.strokeStyle = ink; ctx.lineWidth = 3 * s; ctx.beginPath(); ctx.moveTo(lx - f * hr * 0.2, ly - hr * 1.3); ctx.quadraticCurveTo(lx - f * hr * 0.2, ly - hr * 2.1, lx + f * hr * 0.6, ly - hr * 2.1); ctx.stroke();
      if (lit) { ctx.globalCompositeOperation = 'lighter'; Glow.draw(ctx, eye, lx, ly, 34 * s, 0.6); ctx.globalCompositeOperation = 'source-over'; }
      ctx.fillStyle = grey ? '#d8d8de' : mixHex(eye, '#fff3d6', 0.55);
      ctx.beginPath(); ctx.roundRect(lx - hr * 1.05, ly - hr * 1.2, hr * 2.1, hr * 2.4, hr * 0.9); ctx.fill();
      ctx.strokeStyle = grey ? '#9a9aa2' : mixHex(eye, '#3a2a20', 0.55); ctx.lineWidth = 1.4 * s;
      for (const u of [-0.5, 0, 0.5]) { ctx.beginPath(); ctx.ellipse(lx, ly + u * hr * 1.4, hr * 1.02, hr * 0.12, 0, 0, Math.PI); ctx.stroke(); }
      ctx.fillStyle = ink; ctx.fillRect(lx - hr * 0.7, ly - hr * 1.38, hr * 1.4, hr * 0.28); ctx.fillRect(lx - hr * 0.7, ly + hr * 1.12, hr * 1.4, hr * 0.28);
      if (lit) { const fh = hr * (0.75 + Math.sin(time * 13 + this.t) * 0.12); ctx.fillStyle = mixHex(eye, '#ffe9a8', 0.35); ctx.beginPath(); ctx.moveTo(lx - hr * 0.26, ly + hr * 0.35); ctx.quadraticCurveTo(lx - hr * 0.3, ly - fh * 0.2, lx + Math.sin(time * 9) * hr * 0.08, ly - fh); ctx.quadraticCurveTo(lx + hr * 0.3, ly - fh * 0.2, lx + hr * 0.26, ly + hr * 0.35); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#fff6d0'; ctx.beginPath(); ctx.ellipse(lx, ly + hr * 0.1, hr * 0.12, hr * 0.26, 0, 0, TAU); ctx.fill(); }
      // talisman strips hanging under it
      ctx.fillStyle = grey ? '#c8c8cc' : '#e9dcbf';
      for (const u of [-0.4, 0.15]) { const sw = Math.sin(time * 3 + u * 5) * 3 * s; ctx.save(); ctx.translate(lx + u * hr * 2, ly + hr * 1.4); ctx.rotate(sw * 0.02); ctx.fillRect(-2.5 * s, 0, 5 * s, 16 * s); ctx.restore(); }
    } else if (k === 'brute') {
      // Grave Ox: a great horned ox skull worn as a mask, its long snout thrust forward and
      // cracked, nostril pits dark, horns sweeping out and curling forward. No eyes.
      const bn = bone, bd = boneDark, bdd = grey ? '#7a7a82' : '#9a8668';
      const sx = hd.x - f * hr * 0.1, sy = hd.y - hr * 0.1;
      // horns first, behind the skull: a thick base tapering to a forward-curling tip
      for (const sd of [-1, 1]) {
        const far = sd === -f;   // the horn on the far side sits a touch higher and darker
        const bx = sx + sd * hr * 0.55, byy = sy - hr * 0.7 - (far ? 2 * s : 0);
        const c1x = sx + sd * hr * 2.4, c1y = sy - hr * 1.5, tx = sx + f * hr * 1.2 + sd * hr * 1.4, ty = sy - hr * 2.5;
        for (let q = 0; q < 8; q++) {
          const t0 = q / 8, t1 = (q + 1) / 8;
          const P0 = [(1 - t0) ** 2 * bx + 2 * (1 - t0) * t0 * c1x + t0 * t0 * tx, (1 - t0) ** 2 * byy + 2 * (1 - t0) * t0 * c1y + t0 * t0 * ty];
          const P1 = [(1 - t1) ** 2 * bx + 2 * (1 - t1) * t1 * c1x + t1 * t1 * tx, (1 - t1) ** 2 * byy + 2 * (1 - t1) * t1 * c1y + t1 * t1 * ty];
          ctx.strokeStyle = far ? bdd : q > 5 ? bn : bd; ctx.lineWidth = (11 - q * 1.2) * s; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(P0[0], P0[1]); ctx.lineTo(P1[0], P1[1]); ctx.stroke();
          if (!far && q < 6 && q % 2 === 0) { ctx.strokeStyle = bdd; ctx.lineWidth = 1.2 * s; const mx2 = (P0[0] + P1[0]) / 2, my2 = (P0[1] + P1[1]) / 2; ctx.beginPath(); ctx.moveTo(mx2 - 3 * s, my2 - 2 * s); ctx.lineTo(mx2 + 3 * s, my2 + 2 * s); ctx.stroke(); }   // ridges
        }
      }
      // the skull: a broad brow, the face narrowing into a long snout that points ahead and down
      ctx.fillStyle = bd;
      ctx.beginPath();
      ctx.moveTo(sx - f * hr * 1.0, sy - hr * 0.95);
      ctx.quadraticCurveTo(sx + f * hr * 0.2, sy - hr * 1.35, sx + f * hr * 1.05, sy - hr * 0.8);
      ctx.quadraticCurveTo(sx + f * hr * 1.9, sy - hr * 0.1, sx + f * hr * 2.05, sy + hr * 0.75);
      ctx.quadraticCurveTo(sx + f * hr * 1.95, sy + hr * 1.25, sx + f * hr * 1.35, sy + hr * 1.2);
      ctx.quadraticCurveTo(sx + f * hr * 0.4, sy + hr * 0.9, sx - f * hr * 0.3, sy + hr * 0.6);
      ctx.quadraticCurveTo(sx - f * hr * 1.1, sy + hr * 0.2, sx - f * hr * 1.0, sy - hr * 0.95);
      ctx.closePath(); ctx.fill();
      // lit upper planes: the brow and the bridge of the snout catch the light
      ctx.fillStyle = bn;
      ctx.beginPath();
      ctx.moveTo(sx - f * hr * 0.8, sy - hr * 0.88);
      ctx.quadraticCurveTo(sx + f * hr * 0.2, sy - hr * 1.22, sx + f * hr * 0.95, sy - hr * 0.72);
      ctx.quadraticCurveTo(sx + f * hr * 1.7, sy - hr * 0.05, sx + f * hr * 1.85, sy + hr * 0.6);
      ctx.quadraticCurveTo(sx + f * hr * 1.2, sy + hr * 0.25, sx + f * hr * 0.4, sy - hr * 0.05);
      ctx.quadraticCurveTo(sx - f * hr * 0.4, sy - hr * 0.2, sx - f * hr * 0.8, sy - hr * 0.88);
      ctx.closePath(); ctx.fill();
      // brow ridge shadow where an eye would be: a shallow hollow, no eye in it
      ctx.fillStyle = bdd; ctx.beginPath(); ctx.ellipse(sx + f * hr * 0.55, sy - hr * 0.05, hr * 0.32, hr * 0.16, f * 0.5, 0, TAU); ctx.fill();
      // nostril pits at the snout tip
      ctx.fillStyle = ink;
      for (const o of [0, 0.22]) { ctx.beginPath(); ctx.ellipse(sx + f * hr * (1.75 - o), sy + hr * (0.9 + o * 0.2), hr * 0.12, hr * 0.2, f * 0.4, 0, TAU); ctx.fill(); }
      // a crack running down the snout, wider once it has been Broken
      ctx.strokeStyle = ink; ctx.lineWidth = (this.plates ? 1.2 : 2) * s; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(sx + f * hr * 0.15, sy - hr * 1.15); ctx.lineTo(sx + f * hr * 0.45, sy - hr * 0.6); ctx.lineTo(sx + f * hr * 0.35, sy - hr * 0.25); ctx.lineTo(sx + f * hr * 0.9, sy + hr * 0.3);
      if (!this.plates) { ctx.moveTo(sx + f * hr * 0.45, sy - hr * 0.6); ctx.lineTo(sx + f * hr * 1.0, sy - hr * 0.55); }
      ctx.stroke();
    } else if (k === 'stalker') {
      // Veil Shade: a narrow blank mask split by a seam, horns swept straight back, smoke off its crown
      ctx.fillStyle = rgba(this.shade, 0.55);
      for (let i = 0; i < 4; i++) { const u = ((time * 1.6 + i * 0.25) % 1); ctx.beginPath(); ctx.arc(hd.x - f * (10 + u * 34) * s, hd.y - hr * 0.6 - u * 14 * s, (6 - u * 4) * s, 0, TAU); ctx.fill(); }
      ctx.strokeStyle = bone; ctx.lineWidth = 3.6 * s; ctx.lineCap = 'round';
      for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(hd.x + sd * hr * 0.35, hd.y - hr * 0.8); ctx.quadraticCurveTo(hd.x - f * hr * 0.6, hd.y - hr * 1.6, hd.x - f * hr * 2.6 + sd * hr * 0.2, hd.y - hr * 1.4); ctx.stroke(); }
      ctx.fillStyle = bone; ctx.beginPath(); ctx.moveTo(mx - hr * 0.8, my - hr * 1.05); ctx.lineTo(mx + hr * 0.8, my - hr * 1.05); ctx.lineTo(mx + f * hr * 0.4, my + hr * 1.35); ctx.lineTo(mx - f * hr * 0.1, my + hr * 1.35); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = boneDark; ctx.lineWidth = 1.4 * s; ctx.beginPath(); ctx.moveTo(mx + f * hr * 0.1, my - hr * 0.95); ctx.lineTo(mx + f * hr * 0.2, my + hr * 1.2); ctx.stroke();
    } else if (k === 'warden') {
      // Mirror Bulwark: a great-helm with a cross visor and a crest of silvered plates
      ctx.fillStyle = grey ? '#a8a8b0' : '#8d9ab4';
      ctx.beginPath(); ctx.roundRect(hd.x - hr * 1.15, hd.y - hr * 1.25, hr * 2.3, hr * 2.45, [hr * 1.1, hr * 1.1, hr * 0.3, hr * 0.3]); ctx.fill();
      ctx.fillStyle = grey ? '#c8c8d0' : '#d6e2f6'; ctx.fillRect(hd.x - hr * 1.15, hd.y - hr * 0.95, hr * 2.3, hr * 0.22);
      for (let i = 0; i < 4; i++) { ctx.fillStyle = i % 2 ? '#e8f1ff' : '#b8c8e4'; ctx.beginPath(); ctx.moveTo(hd.x - f * (i * 6 - 6) * s, hd.y - hr * 1.2); ctx.lineTo(hd.x - f * (i * 6 + 8) * s, hd.y - hr * (2.1 - i * 0.12)); ctx.lineTo(hd.x - f * (i * 6 + 2) * s, hd.y - hr * 1.2); ctx.fill(); }
      ctx.fillStyle = ink; ctx.fillRect(mx - hr * 0.85, my - hr * 0.3, hr * 1.7, hr * 0.26); ctx.fillRect(mx + f * hr * 0.05 - hr * 0.13, my - hr * 0.3, hr * 0.26, hr * 1.05);
      // the visor slit glows, and a layered pauldron caps the leading shoulder
      if (lit) { ctx.fillStyle = mixHex(eye, '#ffffff', 0.35); ctx.fillRect(mx - hr * 0.7, my - hr * 0.24, hr * 1.4, hr * 0.12); glowEye(mx, my - hr * 0.18, 12 * s, 0.45); }
      const sh = pts[P.NECK], fa = pts[1];
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = i === 2 ? (grey ? '#c8c8d0' : '#dbe6f8') : i === 1 ? (grey ? '#a8a8b0' : '#9fb0cc') : (grey ? '#8a8a92' : '#6d7d9c');
        ctx.beginPath(); ctx.ellipse(lerp(sh.x, fa.x, 0.6) + f * 3 * s, fa.y - (6 - i * 3) * s + 4 * s, (14 - i * 2.5) * s, (8 - i * 1.5) * s, f * 0.35, Math.PI, TAU); ctx.fill();
      }
      ctx.strokeStyle = grey ? '#8a8a92' : '#4e5c78'; ctx.lineWidth = 1.4 * s;
      ctx.beginPath(); ctx.ellipse(lerp(sh.x, fa.x, 0.6) + f * 3 * s, fa.y - 2 * s, 14 * s, 8 * s, f * 0.35, Math.PI, TAU); ctx.stroke();
    } else if (k === 'shaman') {
      // Soul Binder: a stag skull with branching antlers, motes of the souls it holds circling it
      ctx.strokeStyle = bone; ctx.lineCap = 'round'; ctx.lineWidth = 3.4 * s;
      for (const sd of [-1, 1]) {
        const bx = hd.x + sd * hr * 0.5, by = hd.y - hr * 0.8, tx = hd.x + sd * hr * 2.0, ty = hd.y - hr * 2.4;
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(hd.x + sd * hr * 1.7, by, tx, ty); ctx.stroke();
        for (let i = 1; i <= 2; i++) { const u = i / 3, px = lerp(bx, tx, u) + sd * hr * 0.3, py = lerp(by, ty, u); ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - sd * hr * 0.2, py - hr * 0.8); ctx.stroke(); }
      }
      ctx.fillStyle = bone; ctx.beginPath(); ctx.moveTo(mx - hr * 0.95, my - hr * 0.9); ctx.quadraticCurveTo(mx, my - hr * 1.3, mx + hr * 0.95, my - hr * 0.9); ctx.lineTo(mx + f * hr * 0.55, my + hr * 1.3); ctx.lineTo(mx - f * hr * 0.15, my + hr * 1.3); ctx.closePath(); ctx.fill();
      ctx.fillStyle = ink;
      ctx.fillRect(mx + f * hr * 0.12 - 1.5 * s, my + hr * 0.4, 3 * s, hr * 0.5);
      if (lit) {
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 3; i++) { const a = time * 2.2 + i * TAU / 3; Glow.draw(ctx, eye, hd.x + Math.cos(a) * hr * 1.8, hd.y - hr * 2.4 + Math.sin(a) * hr * 0.5, 9 * s, 0.75); }
        ctx.globalCompositeOperation = 'source-over';
      }
    } else if (k === 'reaver') {
      // Chain Reaver: an iron cage for a helm with a caged ember burning inside, a chain slung across
      // the chest like a bandolier, and the crescent hook in its hand (gone while it is thrown)
      const iron = grey ? '#8a8a92' : '#5b5662', ironHi = grey ? '#c0c0c8' : '#a8a2b2', ironD = grey ? '#5a5a62' : '#2e2a36';
      const cw = hr * 1.15, ch = hr * 1.3, cx = hd.x + f * hr * 0.1, cy = hd.y - hr * 0.05;
      ctx.fillStyle = ink; ctx.beginPath(); ctx.roundRect(cx - cw, cy - ch, cw * 2, ch * 2.1, [cw, cw, hr * 0.3, hr * 0.3]); ctx.fill();
      if (lit) {
        const fl = Math.sin(time * 12 + this.t) * 0.15, wind = this.action && !this.action.fired ? 1 : 0;
        ctx.globalCompositeOperation = 'lighter'; Glow.draw(ctx, eye, cx, cy + hr * 0.2, (16 + wind * 10) * s, 0.55 + wind * 0.3); ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = mixHex(eye, '#ffe9a8', 0.35);
        ctx.beginPath(); ctx.moveTo(cx - hr * 0.32, cy + hr * 0.6); ctx.quadraticCurveTo(cx - hr * 0.4, cy - hr * 0.1, cx + hr * fl, cy - hr * (0.55 + fl)); ctx.quadraticCurveTo(cx + hr * 0.4, cy - hr * 0.1, cx + hr * 0.32, cy + hr * 0.6); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#fff6d0'; ctx.beginPath(); ctx.ellipse(cx, cy + hr * 0.3, hr * 0.12, hr * 0.22, 0, 0, TAU); ctx.fill();
      }
      ctx.strokeStyle = iron; ctx.lineWidth = 2.6 * s; ctx.lineCap = 'round';
      for (let i = -2; i <= 2; i++) { const x = cx + i * cw * 0.45; const y0 = cy - ch * Math.sqrt(Math.max(0, 1 - (i * 0.45) ** 2)) * 0.95; ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, cy + ch * 1.05); ctx.stroke(); }
      ctx.lineWidth = 3.2 * s; ctx.beginPath(); ctx.roundRect(cx - cw, cy - ch, cw * 2, ch * 2.1, [cw, cw, hr * 0.3, hr * 0.3]); ctx.stroke();
      ctx.strokeStyle = ironHi; ctx.lineWidth = 1.4 * s; ctx.beginPath(); ctx.arc(cx, cy - ch + cw, cw * 0.92, Math.PI * (f > 0 ? 1.55 : 1.05), Math.PI * (f > 0 ? 1.95 : 1.45)); ctx.stroke();
      ctx.fillStyle = iron; ctx.fillRect(cx - cw, cy + hr * 0.15, cw * 2, 3 * s); ctx.fillRect(cx - cw, cy + ch * 0.95, cw * 2, 3.4 * s);
      ctx.strokeStyle = iron; ctx.lineWidth = 2.6 * s; ctx.beginPath(); ctx.arc(cx, cy - ch - 4 * s, 4 * s, 0, TAU); ctx.stroke();   // hanging ring
      // bandolier chain: front shoulder down to the back hip
      const sh = pts[P.NECK], hip = pts[P.PELVIS];
      const ax = sh.x + f * 9 * s, ay = sh.y + 4 * s, bx = hip.x - f * 11 * s, by = hip.y - 2 * s;
      const nL = 9;
      for (let i = 0; i <= nL; i++) {
        const u = i / nL, x = lerp(ax, bx, u), y = lerp(ay, by, u) + Math.sin(u * Math.PI) * 5 * s;
        ctx.strokeStyle = i % 2 ? ironD : ironHi; ctx.lineWidth = 2 * s;
        ctx.beginPath(); ctx.ellipse(x, y, 3.8 * s, (i % 2 ? 1.3 : 2.6) * s, Math.atan2(by - ay, bx - ax), 0, TAU); ctx.stroke();
      }
      if (!this.hookOut) {
        // the hook: a short iron haft and a broad bone-white crescent
        const hand = pts[P.FHAND], el = pts[P.FELB], a = Math.atan2(hand.y - el.y, hand.x - el.x);
        ctx.save(); ctx.translate(hand.x, hand.y); ctx.rotate(a); ctx.scale(s, s * f);
        ctx.strokeStyle = iron; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(14, 0); ctx.stroke();
        ctx.strokeStyle = '#2a2530'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(22, -10, 14, Math.PI * 0.5, Math.PI * 1.9); ctx.stroke();
        ctx.strokeStyle = grey ? '#d0d0d8' : '#e8e0d0'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(22, -10, 14, Math.PI * 0.55, Math.PI * 1.85); ctx.stroke();
        ctx.fillStyle = grey ? '#d0d0d8' : '#e8e0d0'; ctx.beginPath(); ctx.moveTo(34, -15); ctx.lineTo(42, -22); ctx.lineTo(35, -7); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    } else if (k === 'toller') {
      // Tollkeeper: a broad woven straw hat, a veil of prayer strips hiding the face, and a striker
      const sway = Math.sin(time * 2.6 + this.t) * 2 * s - this.root.vx * 0.01;
      const by = hd.y - hr * 0.3, bw = hr * 2.5;
      ctx.fillStyle = ink; ctx.beginPath(); ctx.ellipse(hd.x, hd.y + hr * 0.2, hr * 1.0, hr * 1.05, 0, 0, TAU); ctx.fill();   // shadowed face
      // the veil: paper strips hanging from the brim, each with a red ink mark
      for (let i = 0; i < 7; i++) {
        const u = i / 6, x = hd.x - bw * 0.62 + u * bw * 1.24, len = (hr * (1.5 + (i % 2) * 0.35)) * (1 - Math.abs(u - 0.5) * 0.5);
        const sw = sway * (0.6 + (i % 3) * 0.3);
        ctx.fillStyle = grey ? '#d0d0d8' : (i % 2 ? '#efe6d0' : '#e2d6b8');
        ctx.beginPath(); ctx.moveTo(x - 3.2 * s, by); ctx.lineTo(x + 3.2 * s, by); ctx.lineTo(x + 3.2 * s + sw, by + len); ctx.lineTo(x - 3.2 * s + sw, by + len); ctx.closePath(); ctx.fill();
        if (!grey) { ctx.fillStyle = '#c4243e'; ctx.fillRect(x - 1.2 * s + sw * 0.6, by + len * 0.45, 2.4 * s, 5 * s); }
      }
      // the hat: a wide shallow cone of woven straw
      const ax = hd.x - f * hr * 0.1, ay = hd.y - hr * 1.75;
      ctx.fillStyle = grey ? '#a8a8b0' : '#b99456';
      ctx.beginPath(); ctx.ellipse(hd.x, by + 1.5 * s, bw, hr * 0.32, 0, 0, Math.PI); ctx.fill();   // underside of the brim
      ctx.fillStyle = grey ? '#c8c8d0' : '#d9b878';
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(hd.x + bw, by); ctx.quadraticCurveTo(hd.x, by + hr * 0.3, hd.x - bw, by); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = grey ? '#909098' : '#9c7a42'; ctx.lineWidth = 1.2 * s;
      for (let i = 1; i < 8; i++) { const u = i / 8; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(hd.x - bw + u * bw * 2, by + Math.sin(u * Math.PI) * hr * 0.15); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(lerp(ax, hd.x - bw, 0.55), lerp(ay, by, 0.55)); ctx.quadraticCurveTo(hd.x, by - hr * 0.1, lerp(ax, hd.x + bw, 0.55), lerp(ay, by, 0.55)); ctx.stroke();
      ctx.fillStyle = grey ? '#e0e0e8' : '#f0d898'; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + f * bw * 0.45, by - hr * 0.2); ctx.lineTo(ax + f * bw * 0.2, by - hr * 0.1); ctx.closePath(); ctx.fill();   // sunlit facet
      ctx.fillStyle = grey ? '#909098' : '#7a5a2e'; ctx.beginPath(); ctx.arc(ax, ay, 2.6 * s, 0, TAU); ctx.fill();
      // the striker: a short wooden log bound with rope, gripped in the front hand
      const hand = pts[P.FHAND], el = pts[P.FELB], a = Math.atan2(hand.y - el.y, hand.x - el.x);
      ctx.save(); ctx.translate(hand.x, hand.y); ctx.rotate(a);
      ctx.fillStyle = grey ? '#8a8a92' : '#7a4f2c'; ctx.beginPath(); ctx.roundRect(-6 * s, -5 * s, 44 * s, 10 * s, 4 * s); ctx.fill();
      ctx.fillStyle = grey ? '#a8a8b0' : '#9a6a3e'; ctx.fillRect(-4 * s, -5 * s, 40 * s, 3 * s);
      ctx.fillStyle = grey ? '#c0c0c8' : '#d9c08a'; for (const x of [4, 9, 28]) ctx.fillRect(x * s, -5.5 * s, 2.4 * s, 11 * s);
      ctx.restore();
    } else if (k === 'mite') {
      // Rift Mite: a spined shell with a cracked core that burns brighter as the fuse runs down
      const fuse = this.fuse > 0, pulse = fuse ? 0.5 + 0.5 * Math.sin(time * (34 - this.fuse * 18)) : 0.3;
      // the shell swallows the whole upper body: a bug-ball on legs
      const pv = pts[P.PELVIS]; hd = { x: lerp(hd.x, pv.x, 0.35), y: lerp(hd.y, pv.y, 0.35) };
      const hr2 = hr * 2.0, hrS = hr; { const hr = hr2;
      ctx.fillStyle = grey ? '#9a9aa2' : '#3a2e44';
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.2; ctx.beginPath(); ctx.moveTo(hd.x + Math.cos(a - 0.25) * hr * 1.2, hd.y + Math.sin(a - 0.25) * hr * 1.2); ctx.lineTo(hd.x + Math.cos(a) * hr * 2.0, hd.y + Math.sin(a) * hr * 2.0); ctx.lineTo(hd.x + Math.cos(a + 0.25) * hr * 1.2, hd.y + Math.sin(a + 0.25) * hr * 1.2); ctx.fill(); }
      ctx.beginPath(); ctx.arc(hd.x, hd.y, hr * 1.35, 0, TAU); ctx.fill();
      const core = fuse ? mixHex('#ffb35a', '#ffffff', pulse) : (grey ? '#c8c8d0' : '#ff8a3a');
      if (lit) { ctx.globalCompositeOperation = 'lighter'; Glow.draw(ctx, core, hd.x, hd.y, (fuse ? 30 : 18) * s, fuse ? 0.5 + pulse * 0.5 : 0.5); ctx.globalCompositeOperation = 'source-over'; }
      ctx.strokeStyle = core; ctx.lineWidth = 2.4 * s;
      ctx.beginPath(); ctx.moveTo(hd.x - hr * 0.8, hd.y - hr * 0.5); ctx.lineTo(hd.x - hr * 0.1, hd.y); ctx.lineTo(hd.x - hr * 0.4, hd.y + hr * 0.7); ctx.moveTo(hd.x - hr * 0.1, hd.y); ctx.lineTo(hd.x + hr * 0.8, hd.y - hr * 0.2); ctx.stroke();
      }
    } else if (k === 'flyer') {
      // Skyfang: a long beaked skull with a feathered crest
      ctx.fillStyle = grey ? '#9a9aa2' : mixHex(this.shade, '#2d3452', 0.18);
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(hd.x - f * hr * 0.2, hd.y - hr * 0.8); ctx.lineTo(hd.x - f * hr * (1.8 + i * 0.3), hd.y - hr * (1.6 - i * 0.5)); ctx.lineTo(hd.x - f * hr * 0.6, hd.y - hr * 0.2); ctx.fill(); }
      ctx.fillStyle = bone; ctx.beginPath(); ctx.ellipse(hd.x, hd.y - hr * 0.1, hr * 1.0, hr * 0.95, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(hd.x + f * hr * 0.6, hd.y - hr * 0.5); ctx.lineTo(hd.x + f * hr * 2.4, hd.y + hr * 0.25); ctx.lineTo(hd.x + f * hr * 0.6, hd.y + hr * 0.55); ctx.closePath(); ctx.fill();
      ctx.fillStyle = boneDark; ctx.beginPath(); ctx.moveTo(hd.x + f * hr * 0.6, hd.y + hr * 0.2); ctx.lineTo(hd.x + f * hr * 2.0, hd.y + hr * 0.35); ctx.lineTo(hd.x + f * hr * 0.6, hd.y + hr * 0.55); ctx.closePath(); ctx.fill();
    }
  }

  drawCape(ctx) {
    // cloth animates on twos (12 fps): a stepped snapshot of the chain, held relative to its
    // anchor so it never comes loose from the shoulders between steps
    const live = this.cape, fr = Math.floor(performance.now() / 83);
    if (this._capeF !== fr || !this._capeRel) { this._capeF = fr; this._capeRel = live.map(p => ({ x: p.x - live[0].x, y: p.y - live[0].y })); }
    const c = this._capeRel.map(p => ({ x: p.x + live[0].x, y: p.y + live[0].y }));
    ctx.fillStyle = this.capeColor || (this.stopT > 0 ? '#b8b8c0' : this.accent);
    ctx.beginPath();
    const w0 = 8 * this.s;
    const left = [], right = [];
    for (let i = 0; i < c.length; i++) {
      const a = c[Math.max(0, i - 1)], b = c[Math.min(c.length - 1, i + 1)];
      const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
      const w = w0 * (1 - i / c.length * 0.4);
      left.push([c[i].x - dy / l * w, c[i].y + dx / l * w]);
      right.push([c[i].x + dy / l * w, c[i].y - dx / l * w]);
    }
    ctx.moveTo(left[0][0], left[0][1]);
    for (const p of left) ctx.lineTo(p[0], p[1]);
    for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
    ctx.closePath(); ctx.fill();
  }
}

/* push a loose ragdoll point out of an island's tile rows through the nearest open
   face (top only on the first row), killing the velocity into that face. */
// spirit emblems as images (rendered once per kit and colour) so the familiar can carry them
const FAMILIAR_CACHE = {};
function familiarImage(id, col) {
  const key = id + col;
  if (key in FAMILIAR_CACHE) return FAMILIAR_CACHE[key];
  const src = typeof ICON_PATHS !== 'undefined' && ICON_PATHS[id];
  let img = null;
  if (src && typeof Image !== 'undefined') {
    img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="96" height="96" style="color:${col}">${src}</svg>`);
  }
  return (FAMILIAR_CACHE[key] = img);
}

function solidPoint(p, pl) {
  if (!pl.solids || p.x <= pl.left || p.x >= pl.right) return;
  for (const q of pl.solids) {
    if (p.x <= q.l || p.x >= q.r || p.y <= q.t || p.y >= q.b) continue;
    const dl = p.x - q.l, dr = q.r - p.x, db = q.b - p.y, du = q === pl.solids[0] ? p.y - q.t : Infinity;
    const m = Math.min(dl, dr, db, du);
    if (m === du) { p.y = q.t; p.px = lerp(p.px, p.x, 0.5); p.py = p.y + Math.min(0, p.py - p.y) * 0.15; }
    else if (m === db) { p.y = q.b; p.py = p.y + Math.max(0, p.py - p.y) * 0.2; }
    else if (m === dl) { p.x = q.l; p.px = p.x + Math.max(0, p.px - p.x) * 0.2; }
    else { p.x = q.r; p.px = p.x + Math.min(0, p.px - p.x) * 0.2; }
    return;
  }
}

/* one-way platform contact for a single verlet point. The band below the
   top surface is treated as solid so points nudged slightly into the
   platform by the solver are pushed back up instead of falling through. */
function landPoint(p, pl) {
  if (p.x < pl.left || p.x > pl.right) return;
  if (p.y > pl.top && p.y < pl.top + 30 && p.py <= pl.prevTop + 14) {
    p.y = pl.top;
    p.px = lerp(p.px, p.x, 0.5);           // friction
    p.py = p.y + Math.min(0, p.py - p.y) * 0.15;
  }
}
