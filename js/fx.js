'use strict';
/* =========================================================================
   Effects: particles, shockwave rings, lightning arcs, sunbeams, floating
   combat text. Everything lives in world space.
   ========================================================================= */

// particles draw from their own random source: online matches swap Math.random for a seeded
// one during the simulation, and visual noise must never consume (or depend on) that stream
const FX_RNG = Math.random;
const fxRand = (a, b) => a + FX_RNG() * (b - a);
const fxPick = arr => arr[Math.floor(FX_RNG() * arr.length)];

class FX {
  // FX.lite (Performance mode) halves bursts and lowers the particle cap
  constructor() { this.p = []; this.texts = []; this.arcs = []; }

  clear() { this.p.length = 0; this.texts.length = 0; this.arcs.length = 0; }

  add(o) {
    // particle budget: smaller on touch devices and in Performance mode (checked once, not per particle)
    if (FX.touch === undefined && typeof document !== 'undefined' && document.body) FX.touch = document.body.classList.contains('touch');
    const cap = FX.lite ? 150 : FX.touch ? 280 : 460;
    if (this.p.length >= cap) this.p.shift();
    const p = Object.assign({ x: 0, y: 0, vx: 0, vy: 0, g: 0, drag: 0, life: 0.6, size: 6, color: '#fff', kind: 'glow', rot: 0, vr: 0, add: true, grow: 0 }, o);
    p.max = p.life;
    this.p.push(p);
    return p;
  }

  burst(x, y, color, n, speed = 260, opts = {}) {
    if (FX.lite) n = Math.ceil(n * 0.5);
    for (let i = 0; i < n; i++) {
      const a = fxRand(0, TAU), v = fxRand(0.25, 1) * speed;
      this.add(Object.assign({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, color, life: fxRand(0.3, 0.7), size: fxRand(4, 10), drag: 3 }, opts));
    }
  }

  ring(x, y, color, r = 80, life = 0.4, width = 6) {
    this.add({ kind: 'ring', x, y, color, size: r, life, width, add: true });
  }

  sigil(x, y, color, r = 42, life = 0.45, flat = 1) {
    this.add({ kind: 'sigil', x, y, color, size: r, life, flat, vr: fxRand(3, 5) * (FX_RNG() < 0.5 ? -1 : 1), rot: fxRand(0, TAU), add: true });
  }

  stars(x, y, color, n, speed = 320) {
    for (let i = 0; i < n; i++) {
      const a = fxRand(0, TAU), v = fxRand(0.35, 1) * speed;
      this.add({ kind: 'star', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 4, color, size: fxRand(7, 14), life: fxRand(0.25, 0.5), rot: fxRand(0, 1), vr: fxRand(-6, 6), add: true });
    }
  }

  // directional hit sparks: hard-edged shards sprayed along the hit, white-hot and element-tinted
  sparks(x, y, dx, dy, color, n = 5, speed = 760) {
    const base = Math.atan2(dy, dx || 1e-4);
    for (let i = 0; i < n; i++) {
      const a = base + fxRand(-0.6, 0.6), v = fxRand(0.45, 1) * speed;
      this.add({ kind: 'shard', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 7, color: i % 2 ? color : '#ffffff', size: fxRand(2, 3.2), life: fxRand(0.1, 0.2), add: false });
    }
  }
  // a one-beat four-point impact star at the contact point
  impact(x, y, big = false) {
    this.add({ kind: 'impact', x, y, size: big ? 34 : 22, life: big ? 0.11 : 0.08, color: '#ffffff', add: false, rot: fxRand(-0.3, 0.3) });
  }

  soul(x, y, color, size = 11) {
    this.add({ kind: 'soul', x, y, vx: fxRand(-20, 20), vy: -130, drag: 0.4, color, size, life: 1.4, rot: fxRand(0, 6), add: true });
  }

  chunks(x, y, color, n, speed = 380, size = 7) {
    for (let i = 0; i < n; i++) {
      const a = fxRand(-Math.PI, 0), v = fxRand(0.3, 1) * speed;
      this.add({ kind: 'chunk', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 1500, color, size: fxRand(0.5, 1) * size, life: fxRand(0.6, 1.1), vr: fxRand(-12, 12), add: false });
    }
  }

  arc(x0, y0, x1, y1, color, life = 0.22) {
    const pts = [[x0, y0]];
    const n = Math.max(3, Math.floor(dist(x0, y0, x1, y1) / 26));
    for (let i = 1; i < n; i++) {
      const t = i / n;
      pts.push([lerp(x0, x1, t) + fxRand(-16, 16), lerp(y0, y1, t) + fxRand(-16, 16)]);
    }
    pts.push([x1, y1]);
    this.arcs.push({ pts, color, life, max: life });
  }

  text(x, y, str, color = '#fff', size = 26, opts = {}) {
    // word callouts are rationed: two on screen at once, and the same word not again within 1.5 s
    // (numbers and short tags are never held back)
    const word = typeof str === 'string' && /[A-Z]{3}/.test(str);
    if (word && !opts.force) {
      const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
      const seen = this.wordAt || (this.wordAt = {});
      if (now - (seen[str] || -9) < 1.5) return;
      if (this.texts.filter(t => t.word && t.life > 0.25).length >= 2) return;
      seen[str] = now;
    }
    this.texts.push(Object.assign({ word, x, y, str, color, size, life: 1, max: 1, vy: -70 }, opts));
  }

  update(dt) {
    for (let i = this.p.length - 1; i >= 0; i--) {
      const p = this.p[i];
      p.life -= dt;
      if (p.life <= 0) { this.p.splice(i, 1); continue; }
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy = p.vy * k + p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.vr * dt;
      p.size += p.grow * dt;
    }
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt / (t.dur || 1);
      t.y += t.vy * dt; t.vy *= Math.exp(-2.4 * dt);
      if (t.life <= 0) this.texts.splice(i, 1);
    }
    for (let i = this.arcs.length - 1; i >= 0; i--) {
      this.arcs[i].life -= dt;
      if (this.arcs[i].life <= 0) this.arcs.splice(i, 1);
    }
  }

  draw(ctx) {
    // normal-blend first, then additive
    for (const p of this.p) {
      if (p.add) continue;
      const a = clamp(p.life / p.max, 0, 1);
      ctx.globalAlpha = p.kind === 'smoke' ? a * 0.35 : Math.min(1, a * 2);
      ctx.fillStyle = p.color;
      if (p.kind === 'drop') {
        // a falling droplet, stretched along its motion
        const sp = Math.hypot(p.vx, p.vy) || 1, L = Math.min(p.size * 3, p.size + sp * 0.012);
        ctx.strokeStyle = p.color; ctx.lineWidth = p.size; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx / sp * L, p.y - p.vy / sp * L); ctx.stroke();
      } else if (p.kind === 'chunk') {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.beginPath(); ctx.moveTo(-p.size, -p.size * 0.6); ctx.lineTo(p.size * 0.8, -p.size * 0.8); ctx.lineTo(p.size, p.size * 0.5); ctx.lineTo(-p.size * 0.4, p.size); ctx.closePath(); ctx.fill();
        ctx.restore();
      } else if (p.kind === 'leaf') {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.beginPath(); ctx.ellipse(0, 0, p.size, p.size * 0.4, 0, 0, TAU); ctx.fill();
        ctx.restore();
      } else if (p.kind === 'bow') {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.strokeStyle = p.color; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(0, 18, 36, -Math.PI * 0.8, -Math.PI * 0.2); ctx.stroke();
        ctx.restore();
      } else if (p.kind === 'shard') {
        const sp = Math.hypot(p.vx, p.vy) || 1, L = Math.max(p.size * 1.5, sp * 0.03);
        ctx.globalAlpha = 1; ctx.strokeStyle = p.color; ctx.lineWidth = p.size; ctx.lineCap = 'butt';
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx / sp * L, p.y - p.vy / sp * L); ctx.stroke();
      } else if (p.kind === 'impact') {
        const r = p.size * (0.55 + 0.45 * a), w = r * 0.22;
        ctx.globalAlpha = 1;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(w, -w); ctx.lineTo(r, 0); ctx.lineTo(w, w); ctx.lineTo(0, r); ctx.lineTo(-w, w); ctx.lineTo(-r, 0); ctx.lineTo(-w, -w); ctx.closePath(); ctx.fill();
        ctx.restore();
      } else if (p.kind === 'pixel') {
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      } else if (p.kind === 'cinder') {
        // translucent square that shrinks and fades as it rises
        const r = p.size * (0.4 + a * 0.6);
        ctx.globalAlpha = a * 0.55;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot || 0);
        ctx.fillRect(-r / 2, -r / 2, r, r);
        ctx.restore();
      } else if (p.kind === 'smoke') {
        // soft-edged puff using cached radial sprite (zero per-frame gradient allocations)
        const r = p.size * (1 + (1 - a)) * 1.45;
        Glow.draw(ctx, p.color, p.x, p.y, r, a * 0.42);
      } else {
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.p) {
      if (!p.add) continue;
      const a = clamp(p.life / p.max, 0, 1);
      if (p.kind === 'ring') {
        // shockwave: soft pressure band + broken leading edge (zero per-frame gradient allocations)
        const r = p.size * (1 - a * a) + 4;
        const seed = p.seed || (p.seed = FX_RNG() * 100);
        ctx.strokeStyle = p.color;
        ctx.globalAlpha = 0.16 * a;
        ctx.lineWidth = Math.max(4, r * 0.24);
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1, r * 0.88), 0, TAU); ctx.stroke();
        const edge = mixHex(p.color, '#ffffff', 0.3), N = 18, big = clamp((p.size - 120) / 360, 0, 1);
        ctx.strokeStyle = edge; ctx.lineCap = 'round';
        for (let i = 0; i < N; i++) {
          const n = Math.sin(seed + i * 1.7) * 0.5 + Math.sin(seed * 2.3 + i * 0.63) * 0.5;
          if (n < big * 0.6 - 0.55) continue;
          const a0 = (i / N) * TAU, a1 = a0 + TAU / N * 0.85, rr = r * (1 + n * 0.025);
          ctx.globalAlpha = a * (0.35 + 0.35 * (n + 1) / 2) * (1 - big * 0.55);
          ctx.lineWidth = (p.width * 0.55 * a + 0.8) * (0.6 + 0.6 * (n + 1) / 2);
          ctx.beginPath(); ctx.arc(p.x, p.y, rr, a0, a1); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      } else if (p.kind === 'sigil') {
        // spell circle: two counter-rotating rune rings that bloom open and fade
        const u = 1 - a, r = p.size * (0.55 + 0.45 * Math.sqrt(u));
        ctx.save(); ctx.translate(p.x, p.y); ctx.scale(1, p.flat || 1);
        ctx.globalAlpha = a * 0.9; ctx.strokeStyle = p.color; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();
        ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(0, 0, r * 0.7, 0, TAU); ctx.stroke();
        ctx.rotate(p.rot);
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {   // inscribed triangle: the spell's binding mark
          const q = i / 3 * TAU - Math.PI / 2; i ? ctx.lineTo(Math.cos(q) * r * 0.7, Math.sin(q) * r * 0.7) : ctx.moveTo(Math.cos(q) * r * 0.7, Math.sin(q) * r * 0.7);
        }
        ctx.closePath(); ctx.stroke();
        ctx.fillStyle = mixHex(p.color, '#ffffff', 0.5);
        for (let i = 0; i < 8; i++) {   // rune ticks
          const q = i / 8 * TAU, rx = Math.cos(q) * r * 0.85, ry = Math.sin(q) * r * 0.85;
          ctx.save(); ctx.translate(rx, ry); ctx.rotate(q); ctx.fillRect(-1.5, -4, 3, 8); ctx.restore();
        }
        ctx.restore(); ctx.globalAlpha = 1;
      } else if (p.kind === 'star') {
        // four-point spirit spark
        const r = p.size * (0.4 + a * 0.6);
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.globalAlpha = a; ctx.fillStyle = mixHex(p.color, '#ffffff', 0.45);
        ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * 0.2, -r * 0.2); ctx.lineTo(r, 0); ctx.lineTo(r * 0.2, r * 0.2);
        ctx.lineTo(0, r); ctx.lineTo(-r * 0.2, r * 0.2); ctx.lineTo(-r, 0); ctx.lineTo(-r * 0.2, -r * 0.2); ctx.closePath(); ctx.fill();
        ctx.restore(); ctx.globalAlpha = 1;
      } else if (p.kind === 'soul') {
        // a freed soul: a glowing wisp that rises, sways and trails a tapering tail
        const sway = Math.sin(p.life * 7 + p.rot) * 10, x = p.x + sway;
        ctx.globalAlpha = Math.min(1, a * 1.6);
        Glow.draw(ctx, p.color, x, p.y, p.size * 2.4, 0.7);
        ctx.fillStyle = mixHex(p.color, '#ffffff', 0.6);
        ctx.beginPath();
        ctx.moveTo(x - p.size * 0.6, p.y);
        ctx.quadraticCurveTo(x - p.size * 0.7, p.y - p.size * 0.9, x, p.y - p.size * 0.9);
        ctx.quadraticCurveTo(x + p.size * 0.7, p.y - p.size * 0.9, x + p.size * 0.6, p.y);
        ctx.quadraticCurveTo(x + Math.sin(p.life * 9 + p.rot) * p.size, p.y + p.size * 1.6, x - sway * 0.3, p.y + p.size * 2.8);
        ctx.quadraticCurveTo(x - p.size * 0.2, p.y + p.size, x - p.size * 0.6, p.y);
        ctx.fill();
        ctx.fillStyle = 'rgba(20,16,30,0.7)';
        ctx.beginPath(); ctx.arc(x - p.size * 0.25, p.y - p.size * 0.3, p.size * 0.13, 0, TAU); ctx.arc(x + p.size * 0.25, p.y - p.size * 0.3, p.size * 0.13, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
      } else if (p.kind === 'flame' || p.kind === 'shard') {
        // oriented along velocity: flame tongues and ice shards
        const ang = Math.atan2(p.vy, p.vx), L = p.size * (p.kind === 'flame' ? 2.6 : 3.2) * (0.5 + a * 0.5), Wd = p.size * (p.kind === 'flame' ? 0.9 : 0.55);
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(ang);
        ctx.globalAlpha = a * (p.kind === 'flame' ? 0.65 : 1);
        // flames cool to a deep ember red as they die
        ctx.fillStyle = p.kind === 'flame' && a < 0.4 ? '#b8300f' : p.color;
        ctx.beginPath();
        if (p.kind === 'flame') { ctx.moveTo(L, 0); ctx.quadraticCurveTo(0, -Wd * 1.4, -Wd, 0); ctx.quadraticCurveTo(0, Wd * 1.4, L, 0); }
        else { ctx.moveTo(L, 0); ctx.lineTo(0, -Wd); ctx.lineTo(-L * 0.35, 0); ctx.lineTo(0, Wd); ctx.closePath(); }
        ctx.fill();
        ctx.fillStyle = p.kind === 'flame' ? '#ffe08a' : '#ffffff';
        ctx.beginPath(); ctx.moveTo(L * 0.7, 0); ctx.lineTo(0, -Wd * 0.4); ctx.lineTo(-Wd * 0.3, 0); ctx.lineTo(0, Wd * 0.4); ctx.closePath(); ctx.fill();
        ctx.restore(); ctx.globalAlpha = 1;
      } else if (p.kind === 'ember') {
        // soft translucent flame wisp that shrinks and cools as it rises
        const r = p.size * (0.35 + a * 0.65);
        ctx.globalAlpha = a * 0.55;
        ctx.fillStyle = a > 0.55 ? p.color : '#ff5a2a';
        ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 0.7, r * 1.25, 0, 0, TAU); ctx.fill();
        ctx.globalAlpha = a * 0.45; ctx.fillStyle = '#ffe08a';
        ctx.beginPath(); ctx.ellipse(p.x, p.y + r * 0.25, r * 0.3, r * 0.55, 0, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
      } else if (p.kind === 'star') {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.globalAlpha = a; ctx.fillStyle = p.color;
        const R = p.size * (0.6 + a * 0.4);
        ctx.beginPath();
        for (let i = 0; i < 10; i++) { const b = i / 10 * TAU - Math.PI / 2, rr = i % 2 ? R * 0.42 : R; ctx.lineTo(Math.cos(b) * rr, Math.sin(b) * rr); }
        ctx.closePath(); ctx.fill();
        ctx.restore(); ctx.globalAlpha = 1;
      } else if (p.kind === 'crescent') {
        // wind gust: a tapered blade of air, thick in the middle and vanishing at both tips
        const r = p.size * (1.2 - a * 0.6), span = 0.8, N = 14;
        ctx.strokeStyle = p.color; ctx.lineCap = 'round';
        for (let i = 0; i < N; i++) {
          const t0 = i / N, t1 = (i + 1) / N, mid = Math.sin(((t0 + t1) / 2) * Math.PI);
          ctx.globalAlpha = a * 0.75 * mid; ctx.lineWidth = 0.6 + a * 5 * mid;
          ctx.beginPath(); ctx.arc(p.x, p.y, r, p.ang - span + t0 * span * 2, p.ang - span + t1 * span * 2); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      } else if (p.kind === 'beam') {
        const w = p.size * (0.4 + a * 0.6);
        const grd = ctx.createLinearGradient(p.x - w, 0, p.x + w, 0);
        grd.addColorStop(0, rgba(p.color, 0));
        grd.addColorStop(0.5, rgba(p.color, a * 0.9));
        grd.addColorStop(1, rgba(p.color, 0));
        ctx.fillStyle = grd;
        ctx.fillRect(p.x - w, -200, w * 2, p.y + 200);
        Glow.draw(ctx, p.color, p.x, p.y, w * 3, a);
      } else if (p.kind === 'spark') {
        ctx.globalAlpha = a;
        ctx.strokeStyle = p.color; ctx.lineWidth = p.size * 0.5;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); ctx.stroke();
        ctx.globalAlpha = 1;
      } else {
        Glow.draw(ctx, p.color, p.x, p.y, p.size * (0.6 + a * 0.6) * 2, a);
      }
    }
    for (const a of this.arcs) {
      const k = a.life / a.max;
      for (const [w, col, al] of [[9, a.color, 0.35], [3, '#ffffff', 1]]) {
        ctx.globalAlpha = k * al;
        ctx.strokeStyle = col; ctx.lineWidth = w;
        ctx.beginPath(); a.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  drawTexts(ctx) {
    // pixel text on the art grid (see PixelFont in pixelpipe.js)
    if (typeof PixelFont !== 'undefined') {
      for (const t of this.texts) {
        const pop = t.life > 0.85 ? easeOutBack((1 - t.life) / 0.15) : 1;
        ctx.globalAlpha = clamp(t.life * 2.5, 0, 1);
        PixelFont.draw(ctx, String(t.str), t.x, t.y, t.size * pop * 0.62, t.color);
      }
      ctx.globalAlpha = 1;
      return;
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const t of this.texts) {
      const a = clamp(t.life * 2.5, 0, 1);
      const pop = t.life > 0.85 ? easeOutBack((1 - t.life) / 0.15) : 1;
      ctx.globalAlpha = a;
      ctx.font = `900 ${Math.round(t.size * pop * 0.9)}px Rubik, Impact, sans-serif`;
      ctx.lineWidth = Math.max(3, t.size * 0.2); ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(40,40,40,0.9)';
      ctx.strokeText(t.str, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.str, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }
}
