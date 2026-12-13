'use strict';
/* =========================================================================
   Companion beasts. Every tamer (the hero, rival tamers, online duelists)
   fights beside its spirit beast: it prowls the air behind the shoulder,
   lunges in on every basic-chain ender (the Assist), can be sent out by a
   Command move, and is knocked dizzy when its tamer is sent flying.

   All sim state lives on the fighter as plain numbers/strings (cx, cy,
   cvx, cvy, cst, ct, ccd, cface, cax, cay, cdmg), so online snapshots and
   the lockstep hash carry it with no extra work. No Math.random here.
   ========================================================================= */

// mythic name, body plan and feature set per spirit (ids are save keys and never change)
const SPECIES = {
  wind:      { title: 'Aeris',    body: 'bird',    feat: 'gryphon',  size: 1.05 },
  fire:      { title: 'Cindra',   body: 'bird',    feat: 'phoenix',  size: 1 },
  water:     { title: 'Thalass',  body: 'squid',   feat: 'kraken',   size: 1.05 },
  earth:     { title: 'Gorrum',   body: 'quad',    feat: 'behemoth', size: 1.15 },
  frost:     { title: 'Hrimvar',  body: 'quad',    feat: 'wolf',     size: 1 },
  lightning: { title: 'Skarra',   body: 'bird',    feat: 'thunder',  size: 1 },
  nature:    { title: 'Verdan',   body: 'quad',    feat: 'stag',     size: 1.05 },
  steel:     { title: 'Kesh',     body: 'small',   feat: 'mantis',   size: 1 },
  venom:     { title: 'Sythe',    body: 'serpent', feat: 'viper',    size: 1 },
  arcane:    { title: 'Kuyo',     body: 'quad',    feat: 'fox',      size: 0.95 },
  void:      { title: 'Morrow',   body: 'bird',    feat: 'raven',    size: 0.95 },
  light:     { title: 'Solenne',  body: 'quad',    feat: 'lion',     size: 1.05 },
  crystal:   { title: 'Quarion',  body: 'quad',    feat: 'tortoise', size: 1 },
  gravity:   { title: 'Oro',      body: 'whale',   feat: 'whale',    size: 1.2 },
  echo:      { title: 'Chirra',   body: 'small',   feat: 'bat',      size: 1 },
  dragon:    { title: 'Vharos',   body: 'serpent', feat: 'dragon',   size: 1.15 },
  sand:      { title: 'Sekhet',   body: 'small',   feat: 'scorpion', size: 1 },
  smoke:     { title: 'Mirreth',  body: 'small',   feat: 'chameleon', size: 1 },
  spirit:    { title: 'Velis',    body: 'small',   feat: 'moth',     size: 1.05 },
  crimson:   { title: 'Ruskar',   body: 'quad',    feat: 'hound',    size: 1 },
  moon:      { title: 'Selka',    body: 'quad',    feat: 'hare',     size: 0.9 },
  slime:     { title: 'Bogwen',   body: 'small',   feat: 'frog',     size: 1 },
  shadow:    { title: 'Noctis',   body: 'quad',    feat: 'panther',  size: 1 },
  midas:     { title: 'Aurex',    body: 'small',   feat: 'scarab',   size: 1 },
  time:      { title: 'Orrin',    body: 'bird',    feat: 'owl',      size: 0.95 },
};

const Companion = (() => {
  let K = null;
  const bind = k => { K = k; };
  const ASSIST_CD = 0.55, STAGGER_T = 1.5;

  function init(f) {
    if (!f || !SPECIES[f.el]) { if (f) f.hasComp = false; return; }
    const c = f.center(), d = f.facing || 1;
    f.hasComp = true;
    f.cx = c.x - d * 46; f.cy = c.y - 54; f.cvx = 0; f.cvy = 0;
    f.cst = 'follow'; f.ct = 0; f.ccd = 0; f.cface = d; f.cax = 0; f.cay = 0; f.cdmg = 0;
    f.cmdDur = 0; f.cmdSp = 0;
  }
  const active = f => !!(f && f.hasComp && f.alive && !f.gone && SPECIES[f.el]);

  // the nearest live foe to a point (within r), in the deterministic opponents() order
  function foeNear(f, x, y, r) {
    let best = null, bd = r;
    for (const e of K.opponents(f)) {
      if (!e.alive || e.gone) continue;
      const ec = e.center(), d = Math.hypot(ec.x - x, ec.y - y);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  // basic-chain ender landed: the beast lunges in
  function trigger(f, t, o) {
    if (!active(f) || f.ccd > 0 || !(f.cst === 'follow' || f.cst === 'back') || !t || !t.alive) return false;
    const c = t.center();
    f.cst = 'assist'; f.ct = 0; f.cax = c.x; f.cay = c.y - 8;
    f.cdmg = Math.max(3, (o && o.dmg || 8) * 0.45) * Traits.assistMul(f);
    return true;
  }

  function strike(f) {
    const t = foeNear(f, f.cx, f.cy, 80);
    f.cst = 'back'; f.ct = 0; f.ccd = ASSIST_CD;
    if (!t) return;
    const tc = t.center(), dir = Math.sign(tc.x - f.cx) || f.cface || 1;
    K.applyHit(f, t, { mv: null, el: f.el, dmg: f.cdmg, knock: 300, lift: 0.3, dirX: dir, dirY: 0, idx: P.PELVIS, px: tc.x, py: tc.y - 8, slot: 'assist', assist: true, noGain: true });
    Traits.assist(f, t);
    const E = ELEMENT_BY_ID[f.el];
    K.fx.burst(tc.x, tc.y - 8, E.color, 10, 300);
    K.fx.ring(tc.x, tc.y - 8, E.color, 46, 0.18, 4);
    f.cvx = -dir * 380; f.cvy = -260;   // recoil off the hit
  }

  // the tamer got sent flying: the beast is knocked dizzy and drifts back
  function stagger(f) {
    if (!active(f) || f.cst === 'stagger') return;
    f.cst = 'stagger'; f.ct = 0; f.cvy -= 200;
  }

  // Command moves (the kits): send the beast to a point at a speed for a time
  function command(f, x, y, dur, speed) {
    if (!active(f)) return false;
    f.cst = 'cmd'; f.ct = 0; f.cax = x; f.cay = y; f.cmdDur = dur; f.cmdSp = speed || 1400;
    return true;
  }
  const pos = f => ({ x: f.cx, y: f.cy, face: f.cface });

  function tick(f, dt) {
    if (!f.hasComp) return;
    if (!active(f)) { if (f.cst !== 'follow') { f.cst = 'follow'; f.ct = 0; } return; }
    f.ct += dt; if (f.ccd > 0) f.ccd = Math.max(0, f.ccd - dt);
    const c = f.center(), s = f.s || 1, d = f.facing || 1;
    let tx = c.x - d * 46 * s, ty = c.y - 54 * s, k = 46, damp = 10;
    if (f.cst === 'assist' || f.cst === 'cmd') {
      if (f.cst === 'assist') {
        const t = foeNear(f, f.cax, f.cay, 140);
        if (t) { const tc = t.center(); f.cax = tc.x; f.cay = tc.y - 8; }
      }
      const dx = f.cax - f.cx, dy = f.cay - f.cy, L = Math.hypot(dx, dy) || 1;
      const sp = f.cst === 'assist' ? 1700 : f.cmdSp, stepL = sp * dt;
      if (Math.abs(dx) > 4) f.cface = Math.sign(dx);
      if (L <= stepL) { f.cx = f.cax; f.cy = f.cay; f.cvx = dx / dt * 0.2; f.cvy = dy / dt * 0.2; }
      else { f.cvx = dx / L * sp; f.cvy = dy / L * sp; f.cx += f.cvx * dt; f.cy += f.cvy * dt; }
      if (f.cst === 'assist' && (L < 30 || f.ct > 0.34)) strike(f);
      else if (f.cst === 'cmd' && f.ct >= f.cmdDur) { f.cst = 'back'; f.ct = 0; }
      return;
    }
    if (f.cst === 'back') { k = 80; damp = 13; if (f.ct > 0.4) { f.cst = 'follow'; f.ct = 0; } }
    else if (f.cst === 'stagger') { k = 9; damp = 3.2; ty += 24; if (f.ct > STAGGER_T) { f.cst = 'follow'; f.ct = 0; } }
    // spring follow behind and above the shoulder
    f.cvx += ((tx - f.cx) * k - f.cvx * damp) * dt;
    f.cvy += ((ty - f.cy) * k - f.cvy * damp) * dt;
    f.cx += f.cvx * dt; f.cy += f.cvy * dt;
    // never trail too far (teleports, respawns, ring-outs)
    if (Math.abs(f.cx - tx) > 700 || Math.abs(f.cy - ty) > 700) { f.cx = tx; f.cy = ty; f.cvx = f.cvy = 0; }
    if (f.cst === 'stagger') f.cface = d;
    else if (Math.abs(f.cvx) > 160) f.cface = Math.sign(f.cvx);
    else f.cface = d;
  }

  /* ------------------------------------------------------------------ art */
  const pal = el => {
    const E = ELEMENT_BY_ID[el] || NEUTRAL;
    return { base: E.deep, lite: E.color, dark: mixHex(E.deep, '#0b0d16', 0.45), glow: AURA[el] || E.color, pale: mixHex(E.color, '#ffffff', 0.45) };
  };
  const ell = (c, x, y, rx, ry, rot = 0) => { c.beginPath(); c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, TAU); c.fill(); };
  const tri = (c, a, b, d) => { c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(d[0], d[1]); c.closePath(); c.fill(); };
  const line = (c, pts, w) => { c.lineWidth = w; c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.stroke(); };
  const eye = (c, x, y, r) => { c.fillStyle = '#ffffff'; ell(c, x, y, r, r); };

  function wing(c, S, t, P, front, span, round) {
    const f = Math.sin(t * 9) * 0.5 + 0.5, up = front ? 1 : 0.8;
    c.fillStyle = front ? P.lite : P.dark;
    c.beginPath(); c.moveTo(-S * 0.05, -S * 0.08);
    const tipX = -S * (0.35 + span * 0.2), tipY = -S * (0.25 + span * (0.4 + f * 0.5)) * up;
    if (round) c.quadraticCurveTo(-S * 0.6, tipY - S * 0.1, tipX, tipY + S * 0.2);
    else c.quadraticCurveTo(-S * 0.1, tipY * 0.9, tipX, tipY);
    c.quadraticCurveTo(-S * 0.45, -S * 0.12, -S * 0.32, S * 0.02); c.closePath(); c.fill();
    if (!round) { c.fillStyle = front ? P.pale : P.base; for (let i = 0; i < 3; i++) tri(c, [tipX + i * S * 0.08, tipY + i * S * 0.12], [tipX + S * 0.12 + i * S * 0.08, tipY + S * 0.05 + i * S * 0.12], [tipX - S * 0.04 + i * S * 0.08, tipY + S * 0.14 + i * S * 0.12]); }
  }

  function bird(c, S, t, P, feat) {
    const owl = feat === 'owl';
    wing(c, S, t + 0.15, P, false, owl ? 0.6 : 1, owl);
    // tail
    c.fillStyle = P.base;
    if (feat === 'phoenix') for (let i = 0; i < 4; i++) { c.fillStyle = i % 2 ? P.lite : '#ffd36b'; const w = Math.sin(t * 7 + i) * S * 0.08; tri(c, [-S * 0.3, -S * 0.04], [-S * (0.95 + i * 0.12), (i - 1.5) * S * 0.16 + w], [-S * 0.3, S * 0.08]); }
    else if (feat === 'thunder') { c.strokeStyle = P.lite; c.lineCap = 'round'; for (const k of [-1, 1]) line(c, [[-S * 0.3, 0], [-S * 0.55, k * S * 0.12], [-S * 0.7, -k * S * 0.02], [-S * 0.95, k * S * 0.16]], S * 0.07); }
    else if (feat === 'gryphon') { c.strokeStyle = P.base; c.lineCap = 'round'; const sw = Math.sin(t * 4) * S * 0.08; line(c, [[-S * 0.3, S * 0.05], [-S * 0.6, S * 0.12 + sw], [-S * 0.78, S * 0.02 + sw]], S * 0.07); c.fillStyle = P.dark; ell(c, -S * 0.8, sw, S * 0.09, S * 0.07); }
    else if (!owl) tri(c, [-S * 0.28, -S * 0.08], [-S * 0.75, feat === 'raven' ? S * 0.05 : -S * 0.1], [-S * 0.28, S * 0.1]);
    // body
    c.fillStyle = P.base; ell(c, 0, 0, S * (owl ? 0.34 : 0.4), S * (owl ? 0.34 : 0.24), owl ? 0 : -0.15);
    c.fillStyle = P.lite; ell(c, S * 0.08, S * 0.08, S * (owl ? 0.22 : 0.24), S * (owl ? 0.22 : 0.12), -0.15);
    if (feat === 'gryphon') { c.strokeStyle = P.dark; c.lineCap = 'round'; const k = Math.sin(t * 6) * S * 0.04; line(c, [[S * 0.12, S * 0.18], [S * 0.18, S * 0.36 + k]], S * 0.08); line(c, [[-S * 0.12, S * 0.18], [-S * 0.1, S * 0.36 - k]], S * 0.08); }
    // head
    const hx = owl ? S * 0.04 : S * 0.36, hy = owl ? -S * 0.34 : -S * 0.2, hr = S * (owl ? 0.24 : 0.17);
    c.fillStyle = P.base; ell(c, hx, hy, hr, hr);
    if (owl) {
      c.fillStyle = P.dark; tri(c, [hx - hr * 0.9, hy - hr * 0.5], [hx - hr * 0.7, hy - hr * 1.5], [hx - hr * 0.2, hy - hr * 0.8]); tri(c, [hx + hr * 0.9, hy - hr * 0.5], [hx + hr * 0.7, hy - hr * 1.5], [hx + hr * 0.2, hy - hr * 0.8]);
      c.fillStyle = P.pale; ell(c, hx - hr * 0.42, hy, hr * 0.38, hr * 0.38); ell(c, hx + hr * 0.42, hy, hr * 0.38, hr * 0.38);
      c.fillStyle = P.dark; ell(c, hx - hr * 0.42, hy, hr * 0.14, hr * 0.14); ell(c, hx + hr * 0.42, hy, hr * 0.14, hr * 0.14);
      c.fillStyle = '#ffd36b'; tri(c, [hx - hr * 0.12, hy + hr * 0.25], [hx + hr * 0.12, hy + hr * 0.25], [hx, hy + hr * 0.6]);
    } else {
      c.fillStyle = feat === 'raven' ? P.dark : '#ffd36b';
      tri(c, [hx + hr * 0.7, hy - hr * 0.35], [hx + hr * (feat === 'raven' ? 2.1 : 1.8), hy + hr * 0.15], [hx + hr * 0.7, hy + hr * 0.4]);
      if (feat === 'phoenix' || feat === 'thunder' || feat === 'gryphon') { c.fillStyle = feat === 'phoenix' ? '#ffd36b' : P.lite; for (let i = 0; i < 3; i++) tri(c, [hx - hr * 0.6 + i * hr * 0.3, hy - hr * 0.7], [hx - hr * (1.4 - i * 0.25), hy - hr * (1.6 - i * 0.2) + Math.sin(t * 6 + i) * 2], [hx - hr * 0.2 + i * hr * 0.3, hy - hr * 0.9]); }
      eye(c, hx + hr * 0.3, hy - hr * 0.15, hr * 0.2);
    }
    wing(c, S, t, P, true, owl ? 0.6 : 1, owl);
  }

  function quad(c, S, t, P, feat) {
    const big = feat === 'behemoth', tort = feat === 'tortoise', hare = feat === 'hare';
    const run = t * (hare ? 9 : 6), bw = S * (big ? 0.5 : tort ? 0.42 : hare ? 0.3 : 0.42), bh = S * (big ? 0.3 : tort ? 0.2 : hare ? 0.22 : 0.18);
    // tail(s) behind
    c.fillStyle = P.base; c.strokeStyle = P.base; c.lineCap = 'round';
    if (feat === 'fox') for (let i = 0; i < 3; i++) { const a = -0.5 + i * 0.45 + Math.sin(t * 3 + i) * 0.12; c.save(); c.translate(-bw * 0.8, -S * 0.05); c.rotate(Math.PI + a); c.fillStyle = i === 1 ? P.lite : P.base; ell(c, S * 0.32, 0, S * 0.32, S * 0.1); c.fillStyle = P.pale; ell(c, S * 0.58, 0, S * 0.08, S * 0.07); c.restore(); }
    else if (feat === 'wolf') { c.save(); c.translate(-bw * 0.85, -S * 0.04); c.rotate(Math.PI - 0.35 + Math.sin(t * 4) * 0.15); ell(c, S * 0.22, 0, S * 0.24, S * 0.09); c.restore(); }
    else if (feat === 'panther' || feat === 'lion') { const sw = Math.sin(t * 3) * S * 0.12; line(c, [[-bw * 0.85, -S * 0.02], [-bw * 1.4, S * 0.1 + sw], [-bw * 1.75, -S * 0.12 + sw]], S * 0.06); if (feat === 'lion') { c.fillStyle = P.dark; ell(c, -bw * 1.78, -S * 0.12 + sw, S * 0.07, S * 0.06); } }
    else if (feat === 'hound') line(c, [[-bw * 0.85, -S * 0.05], [-bw * 1.3, -S * 0.25 + Math.sin(t * 8) * S * 0.06]], S * 0.06);
    else if (hare) { c.fillStyle = P.pale; ell(c, -bw * 0.95, -S * 0.08, S * 0.09, S * 0.09); }
    // far legs
    c.strokeStyle = P.dark; const lw = S * (big ? 0.14 : tort ? 0.12 : 0.08), ll = S * (tort ? 0.14 : big ? 0.24 : feat === 'stag' ? 0.34 : 0.26);
    for (const [lx, ph] of [[-0.55, Math.PI], [0.55, 0]]) { const sw = Math.sin(run + ph) * S * 0.1; line(c, [[lx * bw, bh * 0.4], [lx * bw + sw, bh * 0.4 + ll]], lw); }
    // body
    c.fillStyle = P.base; ell(c, 0, 0, bw, bh);
    c.fillStyle = P.lite; ell(c, bw * 0.1, bh * 0.45, bw * 0.7, bh * 0.4);
    if (tort) {
      c.fillStyle = P.dark; ell(c, -bw * 0.05, -bh * 0.55, bw * 1.0, bh * 1.5);
      c.fillStyle = P.lite; for (let i = -1; i <= 1; i++) { c.beginPath(); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; c.lineTo(i * bw * 0.55 + Math.cos(a) * S * 0.13, -bh * 0.9 + Math.sin(a) * S * 0.11 + Math.abs(i) * S * 0.08); } c.closePath(); c.fill(); }
    }
    if (big) { c.fillStyle = P.dark; ell(c, -bw * 0.1, -bh * 0.65, bw * 0.75, bh * 0.45); }
    if (feat === 'panther') { c.fillStyle = P.dark; for (let i = 0; i < 3; i++) ell(c, -bw * 0.4 + i * bw * 0.35, -bh * 0.3, S * 0.04, S * 0.03); }
    // near legs
    c.strokeStyle = P.base;
    for (const [lx, ph] of [[-0.7, 0], [0.7, Math.PI]]) { const sw = Math.sin(run + ph) * S * 0.12; line(c, [[lx * bw, bh * 0.3], [lx * bw + sw, bh * 0.35 + ll]], lw); c.fillStyle = P.dark; ell(c, lx * bw + sw, bh * 0.35 + ll, lw * 0.6, lw * 0.4); }
    // head
    const hx = bw * (tort ? 1.05 : 1.0), hy = -bh * (big ? 0.3 : tort ? 0.1 : 0.9), hr = S * (big ? 0.2 : tort ? 0.12 : hare ? 0.13 : 0.15);
    if (feat === 'lion') { c.fillStyle = P.dark; for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + t * 0.5; tri(c, [hx + Math.cos(a) * hr * 0.6, hy + Math.sin(a) * hr * 0.6], [hx + Math.cos(a + 0.35) * hr * 1.75, hy + Math.sin(a + 0.35) * hr * 1.75], [hx + Math.cos(a + 0.7) * hr * 0.6, hy + Math.sin(a + 0.7) * hr * 0.6]); } }
    c.fillStyle = P.base; ell(c, hx, hy, hr, hr * 0.9);
    const snout = feat === 'hound' ? 1.1 : feat === 'wolf' || feat === 'fox' ? 0.95 : 0.6;
    ell(c, hx + hr * snout * 0.9, hy + hr * 0.25, hr * snout * 0.6, hr * 0.45);
    c.fillStyle = P.dark; ell(c, hx + hr * snout * 1.4, hy + hr * 0.15, hr * 0.15, hr * 0.12);
    // ears / horns / antlers
    if (feat === 'wolf' || feat === 'fox' || feat === 'panther') { c.fillStyle = P.base; tri(c, [hx - hr * 0.5, hy - hr * 0.5], [hx - hr * 0.2, hy - hr * (feat === 'fox' ? 1.9 : 1.5)], [hx + hr * 0.2, hy - hr * 0.6]); c.fillStyle = P.pale; tri(c, [hx - hr * 0.35, hy - hr * 0.6], [hx - hr * 0.2, hy - hr * (feat === 'fox' ? 1.55 : 1.2)], [hx + hr * 0.05, hy - hr * 0.65]); }
    else if (hare) { c.fillStyle = P.base; for (const k of [0, 1]) { c.save(); c.translate(hx - hr * 0.2 + k * hr * 0.3, hy - hr * 0.6); c.rotate(-0.3 - k * 0.25 + Math.sin(t * 3 + k) * 0.08); ell(c, 0, -hr * 1.1, hr * 0.28, hr * 1.1); c.fillStyle = P.pale; ell(c, 0, -hr * 1.1, hr * 0.12, hr * 0.8); c.fillStyle = P.base; c.restore(); } }
    else if (feat === 'hound') { c.fillStyle = P.dark; ell(c, hx - hr * 0.3, hy + hr * 0.3, hr * 0.3, hr * 0.65, 0.3); }
    else if (feat === 'stag') { c.strokeStyle = P.pale; c.lineCap = 'round'; for (const k of [-1, 1]) { const bx = hx - hr * 0.1 + k * hr * 0.25; line(c, [[bx, hy - hr * 0.6], [bx - hr * 0.6, hy - hr * 2.0], [bx - hr * 1.3, hy - hr * 2.6]], S * 0.04); line(c, [[bx - hr * 0.35, hy - hr * 1.3], [bx + hr * 0.3, hy - hr * 2.1]], S * 0.035); line(c, [[bx - hr * 0.75, hy - hr * 2.15], [bx - hr * 0.5, hy - hr * 2.9]], S * 0.03); } }
    else if (big) { c.strokeStyle = P.pale; c.lineCap = 'round'; line(c, [[hx - hr * 0.2, hy - hr * 0.5], [hx + hr * 0.4, hy - hr * 1.5], [hx + hr * 1.1, hy - hr * 1.6]], S * 0.07); }
    else if (feat === 'lion') { c.fillStyle = P.base; ell(c, hx - hr * 0.5, hy - hr * 0.8, hr * 0.25, hr * 0.25); }
    eye(c, hx + hr * 0.35, hy - hr * 0.2, hr * 0.16);
  }

  function serpent(c, S, t, P, feat) {
    const drag = feat === 'dragon', n = 9, th = S * (drag ? 0.15 : 0.11);
    const pts = [];
    for (let i = 0; i < n; i++) { const u = i / (n - 1); pts.push([S * 0.45 - u * S * 1.25, Math.sin(t * 5 - u * 5) * S * 0.16 * u + u * S * 0.1]); }
    if (drag) { // small wings off the shoulders
      c.fillStyle = P.dark; const fl = Math.sin(t * 8) * S * 0.15;
      tri(c, [pts[2][0], pts[2][1] - th], [pts[2][0] - S * 0.45, pts[2][1] - S * 0.6 - fl], [pts[4][0], pts[4][1] - th * 0.5]);
    }
    for (let i = n - 1; i >= 0; i--) { const u = i / (n - 1), r = th * (1 - u * 0.75); c.fillStyle = i % 2 ? P.base : P.lite; ell(c, pts[i][0], pts[i][1], r * 1.2, r); if (drag && i > 0 && i < n - 1) { c.fillStyle = P.pale; tri(c, [pts[i][0] - r * 0.4, pts[i][1] - r * 0.8], [pts[i][0], pts[i][1] - r * 1.6], [pts[i][0] + r * 0.4, pts[i][1] - r * 0.8]); } }
    const hx = S * 0.52, hy = pts[0][1] - S * 0.04, hr = S * (drag ? 0.18 : 0.14);
    if (feat === 'viper') { c.fillStyle = P.dark; ell(c, hx - hr * 0.5, hy + hr * 0.1, hr * 0.8, hr * 1.25); }
    c.fillStyle = P.base; ell(c, hx, hy, hr * 1.3, hr * 0.85);
    const jaw = Math.max(0, Math.sin(t * 2.4)) * hr * 0.5;
    c.fillStyle = P.dark; tri(c, [hx + hr * 0.2, hy + hr * 0.3], [hx + hr * 1.4, hy + hr * 0.25 + jaw], [hx + hr * 0.2, hy + hr * 0.75]);
    if (drag) { c.strokeStyle = P.pale; c.lineCap = 'round'; line(c, [[hx - hr * 0.3, hy - hr * 0.6], [hx - hr * 1.2, hy - hr * 1.6]], S * 0.05); line(c, [[hx + hr * 0.1, hy - hr * 0.7], [hx - hr * 0.6, hy - hr * 1.8]], S * 0.04); c.strokeStyle = P.lite; line(c, [[hx + hr * 1.1, hy], [hx + hr * 1.6, hy + hr * 0.6 + Math.sin(t * 3) * hr * 0.3]], S * 0.025); }
    else { c.strokeStyle = '#ff5a7a'; c.lineCap = 'round'; const fl = (t * 3 % 1) < 0.5 ? hr * 0.7 : 0; if (fl) line(c, [[hx + hr * 1.3, hy + hr * 0.1], [hx + hr * 1.3 + fl, hy + hr * 0.15]], S * 0.025); }
    eye(c, hx + hr * 0.45, hy - hr * 0.3, hr * 0.2);
  }

  function squid(c, S, t, P) {
    c.strokeStyle = P.base; c.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const bx = -S * 0.2 + i * S * 0.08, ph = t * 4 + i;
      const pts = []; for (let k = 0; k <= 4; k++) pts.push([bx - k * S * 0.12 + Math.sin(ph + k) * S * 0.06 * k * 0.4, S * 0.12 + k * S * 0.1 + Math.cos(ph + k * 0.8) * S * 0.04]);
      c.strokeStyle = i % 2 ? P.base : P.lite; line(c, pts, S * (0.09 - 0.004 * i));
    }
    c.fillStyle = P.base; ell(c, 0, -S * 0.1, S * 0.34, S * 0.28, -0.5);
    c.fillStyle = P.dark; tri(c, [-S * 0.25, -S * 0.32], [-S * 0.6, -S * 0.55], [-S * 0.35, -S * 0.1]);
    c.fillStyle = P.lite; for (let i = 0; i < 4; i++) ell(c, -S * 0.15 + i * S * 0.1, -S * 0.18 - i * S * 0.03, S * 0.035, S * 0.035);
    eye(c, S * 0.18, S * 0.02, S * 0.07); c.fillStyle = P.dark; ell(c, S * 0.2, S * 0.02, S * 0.035, S * 0.05);
  }

  function whale(c, S, t, P) {
    const sw = Math.sin(t * 2.2);
    c.fillStyle = P.dark; c.save(); c.translate(-S * 0.75, -S * 0.02); c.rotate(sw * 0.25); tri(c, [0, 0], [-S * 0.35, -S * 0.3], [-S * 0.2, 0]); tri(c, [0, 0], [-S * 0.35, S * 0.25], [-S * 0.2, 0]); c.restore();
    c.fillStyle = P.base; ell(c, -S * 0.1, 0, S * 0.7, S * 0.3);
    c.fillStyle = P.pale; ell(c, -S * 0.05, S * 0.14, S * 0.58, S * 0.14);
    c.strokeStyle = P.lite; c.lineCap = 'round'; for (let i = 0; i < 4; i++) line(c, [[-S * 0.35 + i * S * 0.18, S * 0.08], [-S * 0.3 + i * S * 0.18, S * 0.24]], S * 0.025);
    c.fillStyle = P.dark; c.save(); c.translate(S * 0.05, S * 0.15); c.rotate(0.5 + sw * 0.3); ell(c, 0, S * 0.12, S * 0.08, S * 0.18); c.restore();
    c.fillStyle = P.lite; for (let i = 0; i < 5; i++) ell(c, -S * 0.5 + i * S * 0.2, -S * 0.2 + Math.abs(i - 2) * S * 0.03, S * 0.03, S * 0.03);
    eye(c, S * 0.38, -S * 0.02, S * 0.05);
  }

  function small(c, S, t, P, feat) {
    if (feat === 'bat') {
      const f = Math.sin(t * 14);
      c.fillStyle = P.dark;
      for (const k of [-1, 1]) { c.beginPath(); c.moveTo(0, -S * 0.05); c.lineTo(k * S * 0.25, -S * 0.3 - f * S * 0.2); c.lineTo(k * S * 0.65, -S * 0.15 - f * S * 0.3); c.lineTo(k * S * 0.5, S * 0.05 - f * S * 0.1); c.lineTo(k * S * 0.35, -S * 0.02); c.lineTo(k * S * 0.2, S * 0.08); c.closePath(); c.fill(); }
      c.fillStyle = P.base; ell(c, 0, 0, S * 0.17, S * 0.2);
      tri(c, [-S * 0.1, -S * 0.12], [-S * 0.06, -S * 0.36], [S * 0.02, -S * 0.15]); tri(c, [S * 0.1, -S * 0.12], [S * 0.12, -S * 0.36], [S * 0.0, -S * 0.15]);
      eye(c, S * 0.07, -S * 0.05, S * 0.035); return;
    }
    if (feat === 'moth') {
      const f = Math.sin(t * 6) * 0.3;
      for (const [k, col] of [[0, P.dark], [1, P.lite]]) {
        c.fillStyle = col; c.save(); c.rotate(-0.2 - f * (k ? 1 : 0.6)); ell(c, -S * 0.2, -S * 0.3, S * 0.3, S * 0.22, -0.4); ell(c, -S * 0.15, S * 0.14, S * 0.2, S * 0.15, 0.4);
        if (k) { c.fillStyle = P.pale; ell(c, -S * 0.25, -S * 0.32, S * 0.09, S * 0.09); c.fillStyle = P.dark; ell(c, -S * 0.25, -S * 0.32, S * 0.04, S * 0.04); }
        c.restore();
      }
      c.fillStyle = P.base; ell(c, 0, 0, S * 0.24, S * 0.1);
      c.fillStyle = P.pale; ell(c, S * 0.2, -S * 0.04, S * 0.09, S * 0.09);
      c.strokeStyle = P.pale; c.lineCap = 'round'; line(c, [[S * 0.24, -S * 0.1], [S * 0.36, -S * 0.32], [S * 0.46, -S * 0.34]], S * 0.025); line(c, [[S * 0.2, -S * 0.1], [S * 0.26, -S * 0.34], [S * 0.36, -S * 0.4]], S * 0.025);
      eye(c, S * 0.24, -S * 0.05, S * 0.03); return;
    }
    if (feat === 'mantis') {
      c.fillStyle = P.pale; c.globalAlpha *= 0.7; ell(c, -S * 0.25, -S * 0.12, S * 0.3, S * 0.1, -0.2); c.globalAlpha /= 0.7;
      c.fillStyle = P.base; ell(c, -S * 0.25, 0, S * 0.32, S * 0.09, -0.1); ell(c, S * 0.12, -S * 0.12, S * 0.16, S * 0.05, -0.8);
      c.strokeStyle = P.dark; c.lineCap = 'round'; for (const lx of [-0.4, -0.15]) line(c, [[lx * S, S * 0.04], [lx * S - S * 0.06, S * 0.28]], S * 0.035);
      const sl = Math.sin(t * 5) * 0.3;
      c.strokeStyle = P.lite; line(c, [[S * 0.18, -S * 0.15], [S * 0.36, -S * 0.02 + sl * S * 0.1], [S * 0.32, -S * 0.3 + sl * S * 0.1]], S * 0.05);
      c.fillStyle = P.base; tri(c, [S * 0.2, -S * 0.32], [S * 0.42, -S * 0.3], [S * 0.3, -S * 0.18]);
      eye(c, S * 0.28, -S * 0.29, S * 0.04); return;
    }
    if (feat === 'scarab') {
      c.strokeStyle = P.dark; c.lineCap = 'round'; for (let i = 0; i < 3; i++) { const sw = Math.sin(t * 10 + i * 2) * S * 0.05; line(c, [[-S * 0.18 + i * S * 0.16, S * 0.1], [-S * 0.24 + i * S * 0.16 + sw, S * 0.3]], S * 0.04); }
      const fl = Math.sin(t * 20) * S * 0.08; c.fillStyle = P.pale; c.globalAlpha *= 0.6; ell(c, -S * 0.15, -S * 0.3 + fl, S * 0.28, S * 0.08, -0.4); c.globalAlpha /= 0.6;
      c.fillStyle = P.base; ell(c, 0, 0, S * 0.32, S * 0.22);
      c.fillStyle = P.lite; ell(c, -S * 0.05, -S * 0.06, S * 0.22, S * 0.12);
      c.strokeStyle = P.dark; line(c, [[-S * 0.3, -S * 0.02], [S * 0.22, -S * 0.02]], S * 0.025);
      c.fillStyle = P.dark; ell(c, S * 0.32, S * 0.02, S * 0.1, S * 0.09);
      c.strokeStyle = P.lite; line(c, [[S * 0.38, -S * 0.04], [S * 0.5, -S * 0.22]], S * 0.04); return;
    }
    if (feat === 'scorpion') {
      c.strokeStyle = P.dark; c.lineCap = 'round'; for (let i = 0; i < 3; i++) { const sw = Math.sin(t * 9 + i * 2) * S * 0.04; line(c, [[-S * 0.15 + i * S * 0.12, S * 0.05], [-S * 0.22 + i * S * 0.12 + sw, S * 0.22]], S * 0.035); }
      // tail curls over the back
      const cu = Math.sin(t * 2.5) * 0.15, tp = [];
      for (let i = 0; i < 6; i++) { const a = Math.PI + i * 0.5 + cu * i * 0.3; tp.push([-S * 0.28 + Math.cos(a) * S * 0.08 * (1 + i * 0.5), -S * 0.05 + Math.sin(a) * S * 0.1 * i * 0.7 - i * S * 0.05]); }
      for (let i = 0; i < tp.length; i++) { c.fillStyle = i % 2 ? P.base : P.lite; ell(c, tp[i][0], tp[i][1], S * 0.07, S * 0.06); }
      const e = tp[tp.length - 1]; c.fillStyle = P.dark; tri(c, [e[0] - S * 0.05, e[1]], [e[0] + S * 0.16, e[1] + S * 0.06], [e[0] + S * 0.02, e[1] + S * 0.1]);
      c.fillStyle = P.base; ell(c, 0, 0, S * 0.28, S * 0.12);
      c.strokeStyle = P.base; line(c, [[S * 0.22, 0], [S * 0.4, -S * 0.08]], S * 0.05);
      c.fillStyle = P.lite; const pin = Math.abs(Math.sin(t * 4)) * S * 0.04; tri(c, [S * 0.38, -S * 0.12 - pin], [S * 0.58, -S * 0.1], [S * 0.4, -S * 0.04]); tri(c, [S * 0.38, -S * 0.04], [S * 0.56, -S * 0.02 + pin], [S * 0.38, S * 0.0]);
      eye(c, S * 0.2, -S * 0.06, S * 0.025); return;
    }
    if (feat === 'frog') {
      const hop = Math.max(0, Math.sin(t * 3)) * 0.6;
      c.fillStyle = P.dark; c.save(); c.translate(-S * 0.18, S * 0.08); c.rotate(0.4 + hop); ell(c, S * 0.12, 0, S * 0.18, S * 0.07); c.restore();
      c.fillStyle = P.base; ell(c, 0, 0, S * 0.3, S * 0.22);
      c.fillStyle = P.pale; ell(c, S * 0.08, S * 0.08, S * 0.2, S * 0.1);
      c.fillStyle = P.base; ell(c, S * 0.12, -S * 0.2, S * 0.09, S * 0.09); ell(c, -S * 0.06, -S * 0.21, S * 0.08, S * 0.08);
      c.fillStyle = P.dark; for (let i = 0; i < 3; i++) ell(c, -S * 0.15 + i * S * 0.1, -S * 0.04 + (i % 2) * S * 0.05, S * 0.03, S * 0.03);
      c.strokeStyle = P.dark; c.lineCap = 'round'; line(c, [[S * 0.12, S * 0.02], [S * 0.28, S * 0.03]], S * 0.02);
      eye(c, S * 0.13, -S * 0.21, S * 0.045); return;
    }
    // chameleon
    const shift = mixHex(P.base, P.lite, Math.sin(t * 1.5) * 0.5 + 0.5);
    c.strokeStyle = shift; c.lineCap = 'round';
    const tp = []; for (let i = 0; i < 8; i++) { const a = i * 0.8 + Math.sin(t * 2) * 0.1, r = S * (0.22 - i * 0.022); tp.push([-S * 0.42 + Math.cos(a) * r, S * 0.12 + Math.sin(a) * r]); }
    line(c, [[-S * 0.25, 0]].concat(tp), S * 0.05);
    c.strokeStyle = P.dark; for (const lx of [-0.15, 0.15]) line(c, [[lx * S, S * 0.06], [lx * S + S * 0.04, S * 0.22]], S * 0.04);
    c.fillStyle = shift; ell(c, 0, 0, S * 0.3, S * 0.14);
    c.fillStyle = P.pale; for (let i = 0; i < 5; i++) tri(c, [-S * 0.2 + i * S * 0.09, -S * 0.12], [-S * 0.16 + i * S * 0.09, -S * 0.2], [-S * 0.12 + i * S * 0.09, -S * 0.12]);
    c.fillStyle = shift; ell(c, S * 0.3, -S * 0.04, S * 0.13, S * 0.1); tri(c, [S * 0.2, -S * 0.1], [S * 0.26, -S * 0.24], [S * 0.36, -S * 0.1]);
    c.fillStyle = P.lite; ell(c, S * 0.32, -S * 0.07, S * 0.06, S * 0.06);
    c.fillStyle = P.dark; ell(c, S * 0.34 + Math.sin(t * 2.7) * S * 0.015, -S * 0.07, S * 0.025, S * 0.025);
  }

  const BODY = { bird, quad, serpent, squid, whale, small };

  // draw one beast at (x, y) facing dir; usable from the codex / menus too
  function art(c, el, x, y, dir, S, t, opts) {
    const sp = SPECIES[el]; if (!sp) return;
    const P = pal(el);
    c.save(); c.translate(x, y); c.scale(dir || 1, 1);
    if (opts && opts.rot) c.rotate(opts.rot);
    if (!(opts && opts.noGlow) && typeof Glow !== 'undefined') { c.globalCompositeOperation = 'lighter'; Glow.draw(c, P.glow, 0, 0, S * 1.35, 0.28); c.globalCompositeOperation = 'source-over'; }
    c.lineJoin = 'round';
    BODY[sp.body](c, S * sp.size, t, P, sp.feat);
    c.restore();
  }

  function draw(c, f, time) {
    if (!f || !f.hasComp || !SPECIES[f.el]) return;
    // fade out while dead and while the Unleash manifests the beast in full
    const ult = f.action && f.action.move && f.action.move.slot === 'ult';
    const want = !f.alive || f.gone ? 0 : ult ? 0.15 : 1;
    f.cAlpha = f.cAlpha == null ? want : f.cAlpha + (want - f.cAlpha) * 0.2;
    if (f.cAlpha < 0.03) return;
    const ph = (f.netIdx || 0) * 1.7 + (f.team === 'enemy' ? 2.1 : 0);
    const bob = f.cst === 'follow' ? Math.sin(time * 2.6 + ph) * 5 : 0;
    const x = f.cx, y = f.cy + bob, S = 34 * (f.s || 1);
    c.save(); c.globalAlpha = f.cAlpha;
    // a faint tether to the tamer while it hunts
    if (f.cst === 'assist' || f.cst === 'cmd') {
      const E = ELEMENT_BY_ID[f.el];
      c.globalCompositeOperation = 'lighter';
      for (let i = 1; i <= 3; i++) { c.globalAlpha = f.cAlpha * (0.32 - i * 0.08); art(c, f.el, x - f.cvx * 0.012 * i, y - f.cvy * 0.012 * i, f.cface, S, time, { noGlow: true }); }
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = f.cAlpha;
      void E;
    }
    const rot = f.cst === 'stagger' ? Math.sin(time * 9) * 0.35 : f.cst === 'assist' ? Math.atan2(f.cvy, Math.abs(f.cvx) + 1) * 0.6 : 0;
    art(c, f.el, x, y, f.cface || 1, S, time, { rot });
    if (f.cst === 'stagger') {
      c.fillStyle = '#ffe066';
      for (let i = 0; i < 3; i++) { const a = time * 5 + i * TAU / 3; Spells.star(c, x + Math.cos(a) * S * 0.6, y - S * 0.55 + Math.sin(a) * S * 0.18, 5, '#ffe066'); }
    }
    c.restore();
  }

  return { bind, init, tick, trigger, stagger, command, pos, draw, art, active };
})();
