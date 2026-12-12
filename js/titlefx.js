'use strict';
/* =========================================================================
   Title card: RAGDOLL SPIRITS, cut in two.

   Intro (once, when the menu is ready):
   1. A blade of light streaks left to right across the first line. Each letter
      of RAGDOLL is "cut" into view as the blade passes it: a white flash, a
      spray of sparks, and the letter snaps into place.
   2. SPIRITS slams down from above. The impact kicks the whole logo.
   3. The slash: a diagonal cut flashes across SPIRITS and the word splits along
      it. The top half slides one way and the bottom half the other, and shards
      fly out of the seam. The halves stay a few pixels apart.

   Idle: the seam glows and leaks spirit motes. Now and then a letter of RAGDOLL
   glitches (a quick colour split and jitter). Every few seconds the blade
   glints along the seam again: the halves jolt apart and snap back, more
   shards fly, and a ripple runs back along RAGDOLL.

   The letters and halves are DOM text (index.html .title). This file moves
   them with CSS variables, and draws the blade, seam, shards and sparks on one
   canvas over the home screen. Clicks pass straight through it.
   ========================================================================= */

const TitleFx = (() => {
  const TAU = Math.PI * 2;
  const HOT = '46,242,184', GOLD = '247,201,72', ICE = '170,245,255';
  const LOOP = 7;                      // seconds between re-slashes once idle
  const SPLIT_REST = 3;                // px the halves stay apart

  let cv, ctx, home, title, letters = [], tag, halves = [], raf = 0, last = 0, dpr = 1, reduced = false;
  let T = 0;                           // seconds since the intro started (-1: waiting)
  let phase = 'wait';                  // wait → sweep → slam → split → idle
  let cut = [];                        // letter i already cut in
  let parts = [], shards = [], rings = [], streak = null, slash = null, glint = null;
  let split = { v: 0, x: 0, target: 0 }; // spring for the gap between the halves
  let kick = { x: 0, y: 0, vx: 0, vy: 0 };  // spring that shakes the whole logo
  let nextLoop = LOOP, nextGlitch = 2, moteT = 0;
  let k = 1;                           // scale relative to a 60px logo

  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[(Math.random() * a.length) | 0];
  const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
  const easeOut = t => 1 - Math.pow(1 - clamp01(t), 3);

  /* -------------------------------------------------------------- setup */
  function init() {
    home = document.getElementById('home');
    title = home && home.querySelector('.title');
    if (!title) return;
    letters = [...title.querySelectorAll('.t1 i')];
    tag = title.querySelector('.t2');
    halves = tag ? [...tag.querySelectorAll('.bk')] : [];
    if (!letters.length || halves.length !== 2) return;
    reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    cut = letters.map(() => false);
    if (reduced) { finish(); return; }
    cv = document.createElement('canvas');
    cv.id = 'titleFx';
    cv.setAttribute('aria-hidden', 'true');
    home.appendChild(cv);
    ctx = cv.getContext('2d');
    resize();
    window.addEventListener('resize', resize);
    phase = 'sweep'; T = 0;
    title.classList.add('intro');
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  // the end state, shown at once (reduced motion) or after the intro
  function finish() {
    title.classList.remove('intro');
    title.classList.add('settled');
    letters.forEach(l => l.classList.add('in'));
    tag.classList.add('in');
    setSplit(SPLIT_REST);
  }

  function resize() {
    if (!cv) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr);
  }

  /* ---------------------------------------------------------- geometry */
  const rectOf = el => el.getBoundingClientRect();
  function letterBox(i) { const r = rectOf(letters[i]); return { x: r.left + r.width / 2, y: r.top + r.height * 0.55, w: r.width, h: r.height, l: r.left, r: r.right }; }
  // the cut across SPIRITS runs from 62% down the left edge to 38% down the right edge
  function seam(ext = 0) {
    const r = rectOf(tag);
    const x0 = r.left - ext, x1 = r.right + ext;
    const y0 = r.top + r.height * 0.62, y1 = r.top + r.height * 0.38;
    const slope = (y1 - y0) / (r.width || 1);
    return { x0, y0: y0 - slope * ext, x1, y1: y1 + slope * ext, len: Math.hypot(x1 - x0, (y1 - y0)), r };
  }
  function measureK() { const r = rectOf(letters[0]); k = (r.height / 66) || 1; }

  /* ------------------------------------------------------------ springs */
  function setSplit(v) { tag.style.setProperty('--sp', v.toFixed(2)); }
  function setKick(x, y) { title.style.setProperty('--kx', x.toFixed(2) + 'px'); title.style.setProperty('--ky', y.toFixed(2) + 'px'); }

  /* ------------------------------------------------------------ effects */
  function sparks(x, y, n, rgb, speed = 1, dir = null) {
    for (let j = 0; j < n; j++) {
      const a = dir == null ? rand(0, TAU) : dir + rand(-0.6, 0.6);
      const v = rand(140, 520) * speed * k;
      parts.push({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.25, 0.55), age: 0, rgb, w: rand(1.2, 2.4) * k });
    }
  }
  function shardBurst(n, power = 1) {
    const s = seam();
    for (let j = 0; j < n; j++) {
      const u = Math.random();
      const x = s.x0 + (s.x1 - s.x0) * u, y = s.y0 + (s.y1 - s.y0) * u;
      const up = Math.random() < 0.5 ? -1 : 1;
      const a = Math.atan2(s.y1 - s.y0, s.x1 - s.x0) + up * Math.PI / 2 + rand(-0.7, 0.7);
      const v = rand(160, 460) * power * k;
      const sz = rand(3, 9) * k;
      shards.push({ x, y, vx: Math.cos(a) * v + rand(-60, 60) * k, vy: Math.sin(a) * v - 60 * k, rot: rand(0, TAU), vr: rand(-14, 14), life: rand(0.6, 1.2), age: 0,
        pts: [[0, -sz], [sz * rand(0.5, 1), sz * rand(0.2, 0.8)], [-sz * rand(0.4, 1), sz * rand(0.1, 0.7)]], col: pick([HOT, HOT, GOLD, '255,255,255']) });
    }
  }
  function ring(x, y, r0, r1, rgb, life = 0.45, w = 3) { rings.push({ x, y, r0: r0 * k, r1: r1 * k, rgb, life, age: 0, w: w * k }); }
  function mote() {
    const s = seam(), u = Math.random();
    parts.push({ kind: 'mote', x: s.x0 + (s.x1 - s.x0) * u, y: s.y0 + (s.y1 - s.y0) * u, vx: rand(-14, 14) * k, vy: rand(-46, -18) * k,
      life: rand(1.2, 2.2), age: 0, rgb: Math.random() < 0.7 ? HOT : GOLD, w: rand(1.5, 3.2) * k });
  }

  function cutLetter(i) {
    if (cut[i]) return;
    cut[i] = true;
    letters[i].classList.add('in');
    const b = letterBox(i);
    sparks(b.x, b.y, 7, Math.random() < 0.5 ? '255,255,255' : ICE, 0.8);
    kick.vx += rand(1, 3) * k; kick.vy += rand(-1, 1) * k;
  }
  function slamTag() {
    tag.classList.add('in');
  }
  function impact() {
    const r = rectOf(tag);
    kick.vy += 26 * k; kick.vx += rand(-6, 6) * k;
    ring(r.left + r.width / 2, r.top + r.height * 0.6, 20, 170, GOLD, 0.5, 4);
    for (let j = 0; j < 14; j++) sparks(r.left + rand(0, r.width), r.bottom - 4 * k, 1, GOLD, 0.7, -Math.PI / 2 + rand(-1, 1));
  }
  function doSlash(big) {
    slash = { age: 0, life: big ? 0.5 : 0.32, big };
    split.v += big ? 46 : 30;
    shardBurst(big ? 16 : 7, big ? 1 : 0.7);
    const s = seam();
    sparks(s.x1, s.y1, big ? 14 : 6, '255,255,255', 1.1, Math.atan2(s.y1 - s.y0, s.x1 - s.x0));
    tag.classList.remove('hit'); void tag.offsetWidth; tag.classList.add('hit');
    kick.vx += (big ? 10 : 5) * k;
  }
  function ripple() { letters.forEach((l, i) => setTimeout(() => { l.classList.remove('hop'); void l.offsetWidth; l.classList.add('hop'); }, (letters.length - 1 - i) * 55)); }
  function glitch() {
    const l = pick(letters);
    l.classList.remove('glitch'); void l.offsetWidth; l.classList.add('glitch');
    setTimeout(() => l.classList.remove('glitch'), 260);
  }

  /* ------------------------------------------------------------- update */
  function step(dt) {
    T += dt;
    measureK();
    if (phase === 'sweep') {
      const a = letterBox(0), b = letterBox(letters.length - 1);
      const x0 = a.l - 80 * k, x1 = b.r + 80 * k, y = a.y;
      const u = clamp01(T / 0.5);
      streak = { x: x0 + (x1 - x0) * easeOut(u), y, x0, age: T };
      for (let i = 0; i < letters.length; i++) if (!cut[i] && streak.x >= letterBox(i).x) cutLetter(i);
      if (u >= 1) { phase = 'slam'; T = 0; slamTag(); }
    } else if (phase === 'slam') {
      if (T >= 0.24 && !impactDone) { impactDone = true; impact(); }
      if (T >= 0.55) { phase = 'split'; T = 0; split.target = SPLIT_REST; doSlash(true); }
    } else if (phase === 'split') {
      if (T >= 0.8) { phase = 'idle'; T = 0; title.classList.remove('intro'); title.classList.add('settled'); nextLoop = LOOP; }
    } else if (phase === 'idle') {
      if (T >= nextLoop) { nextLoop = T + LOOP; glint = { age: 0, life: 0.42 }; }
      if (glint && glint.age >= glint.life * 0.85 && !glint.done) { glint.done = true; doSlash(false); ripple(); }
      if (T >= nextGlitch) { nextGlitch = T + rand(1.4, 3.2); glitch(); }
    }
    if (streak && phase !== 'sweep') streak.fade = (streak.fade || 0) + dt;
    if (streak && streak.fade > 0.25) streak = null;

    // split spring (critically-ish damped) and the logo kick
    const sk = 170, sd = 13;
    split.v += (-(split.x - split.target) * sk - split.v * sd) * dt;
    split.x += split.v * dt;
    setSplit(Math.max(0, split.x));
    kick.vx += (-kick.x * 260 - kick.vx * 16) * dt; kick.vy += (-kick.y * 260 - kick.vy * 16) * dt;
    kick.x += kick.vx * dt; kick.y += kick.vy * dt;
    setKick(kick.x, kick.y);

    if (phase === 'idle' || phase === 'split') { moteT -= dt; while (moteT <= 0) { moteT += 0.09; mote(); } }

    for (const p of parts) {
      p.age += dt;
      if (p.kind === 'spark') { p.vx *= 1 - 3.2 * dt; p.vy = p.vy * (1 - 3.2 * dt) + 420 * k * dt; }
      else { p.vx += Math.sin((p.age + p.x) * 3) * 10 * k * dt; }
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    parts = parts.filter(p => p.age < p.life);
    for (const s of shards) { s.age += dt; s.vy += 900 * k * dt; s.vx *= 1 - 1.2 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.rot += s.vr * dt; }
    shards = shards.filter(s => s.age < s.life);
    for (const r of rings) r.age += dt;
    rings = rings.filter(r => r.age < r.life);
    if (slash) { slash.age += dt; if (slash.age > slash.life) slash = null; }
    if (glint) { glint.age += dt; if (glint.age > glint.life + 0.2) glint = null; }
  }
  let impactDone = false;

  /* --------------------------------------------------------------- draw */
  function glow(x, y, r, rgb, a) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  function line(x0, y0, x1, y1, w, style) { ctx.strokeStyle = style; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round';
    ctx.globalCompositeOperation = 'lighter';

    // the seam: a hot hairline between the halves, breathing
    if (phase === 'idle' || phase === 'split') {
      const s = seam(4 * k), pulse = 0.55 + Math.sin(performance.now() / 420) * 0.2;
      line(s.x0, s.y0, s.x1, s.y1, 5 * k, `rgba(${HOT},${0.18 * pulse})`);
      line(s.x0, s.y0, s.x1, s.y1, 1.4 * k, `rgba(255,190,205,${0.75 * pulse})`);
    }

    // intro blade streak
    if (streak) {
      const a = streak.fade ? 1 - streak.fade / 0.25 : 1;
      const g = ctx.createLinearGradient(streak.x0, 0, streak.x, 0);
      g.addColorStop(0, `rgba(${HOT},0)`); g.addColorStop(0.7, `rgba(${HOT},${0.5 * a})`); g.addColorStop(1, `rgba(255,255,255,${a})`);
      line(streak.x0, streak.y, streak.x, streak.y, 3 * k, g);
      glow(streak.x, streak.y, 26 * k, '255,255,255', 0.8 * a);
      glow(streak.x, streak.y, 60 * k, HOT, 0.35 * a);
    }

    // the slash across SPIRITS: a long white cut that opens and fades
    if (slash) {
      const u = slash.age / slash.life, s = seam((slash.big ? 160 : 90) * k);
      const reach = easeOut(u * 2.2), a = 1 - clamp01((u - 0.35) / 0.65);
      const xa = s.x0, ya = s.y0, xb = s.x0 + (s.x1 - s.x0) * reach, yb = s.y0 + (s.y1 - s.y0) * reach;
      line(xa, ya, xb, yb, (slash.big ? 16 : 10) * k * a, `rgba(${HOT},${0.35 * a})`);
      line(xa, ya, xb, yb, (slash.big ? 5 : 3) * k * a + 0.5, `rgba(255,255,255,${0.95 * a})`);
      glow(xb, yb, 40 * k, '255,255,255', 0.5 * a);
    }

    // glint running along the seam before a re-slash
    if (glint) {
      const u = clamp01(glint.age / glint.life), s = seam(10 * k);
      const x = s.x0 + (s.x1 - s.x0) * easeOut(u), y = s.y0 + (s.y1 - s.y0) * easeOut(u);
      glow(x, y, 22 * k, '255,255,255', 0.9);
      glow(x, y, 46 * k, HOT, 0.4);
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillRect(-18 * k, -0.8 * k, 36 * k, 1.6 * k); ctx.fillRect(-0.8 * k, -18 * k, 1.6 * k, 36 * k);
      ctx.restore();
    }

    for (const r of rings) {
      const u = r.age / r.life, rad = r.r0 + (r.r1 - r.r0) * easeOut(u);
      ctx.strokeStyle = `rgba(${r.rgb},${0.7 * (1 - u)})`; ctx.lineWidth = r.w * (1 - u) + 0.5;
      ctx.beginPath(); ctx.ellipse(r.x, r.y, rad, rad * 0.32, 0, 0, TAU); ctx.stroke();
    }

    for (const p of parts) {
      const u = p.age / p.life;
      if (p.kind === 'spark') {
        line(p.x, p.y, p.x - p.vx * 0.03, p.y - p.vy * 0.03, p.w, `rgba(${p.rgb},${1 - u})`);
      } else {
        const a = Math.sin(u * Math.PI) * 0.85;
        glow(p.x, p.y, p.w * 3.2, p.rgb, a * 0.5);
        ctx.fillStyle = `rgba(255,240,245,${a})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.w * 0.5, 0, TAU); ctx.fill();
      }
    }

    ctx.globalCompositeOperation = 'source-over';
    for (const s of shards) {
      const a = 1 - clamp01((s.age - s.life * 0.6) / (s.life * 0.4));
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.rot);
      ctx.fillStyle = `rgba(${s.col},${a})`;
      ctx.beginPath(); ctx.moveTo(s.pts[0][0], s.pts[0][1]); ctx.lineTo(s.pts[1][0], s.pts[1][1]); ctx.lineTo(s.pts[2][0], s.pts[2][1]); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const showing = !home.classList.contains('hidden') && !document.hidden;
    if (!showing) {
      if (cv.dataset.clear !== '1') {
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); cv.dataset.clear = '1';
        parts = []; shards = []; rings = []; streak = null; slash = null; glint = null;
      }
      if (phase !== 'idle') { phase = 'idle'; finish(); split.x = SPLIT_REST; split.target = SPLIT_REST; T = 0; }
      if (phase === 'idle') nextLoop = Math.min(nextLoop, T + 1.2);   // back on the menu, the next slash isn't far off
      return;
    }
    cv.dataset.clear = '';
    step(dt);
    draw();
  }

  return { init, get phase() { return phase; } };
})();
