'use strict';
/* =========================================================================
   Scenery: one hand-built scene per realm, painted once into the cached
   backdrop (world.js Backdrop.render). Each scene has the same depth plan:

     sky    celestial body, light shafts, cloud banks, auroras, nebulae
     back   the realm's landmark, far behind the first ridge (volcano,
            peaks, sunken temple, sanctum spires...)
     pre[i] things that stand on ridge i-1 and are partly hidden by ridge i
     post[i] things painted on top of ridge i (cracks, crystals, shading)
     shape  optional ridge-shape override (dunes, cloud sea, cave floor)

   Everything is seeded, so a realm always looks the same. Colours come from
   the realm palette so the scene and the islands stay in one key.
   ========================================================================= */
const SCENES = (() => {
  /* ------------------------------------------------------------ helpers */
  function glow(g, x, y, r, col, a) {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, rgba(col, a)); gr.addColorStop(0.3, rgba(col, a * 0.4)); gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function fillFn(g, x0, x1, yb, fn, step = 6) {
    g.beginPath(); g.moveTo(x0 - step, yb);
    for (let x = x0 - step; x <= x1 + step; x += step) g.lineTo(x, fn(x));
    g.lineTo(x1 + step, yb); g.closePath(); g.fill();
  }
  function strokeFn(g, x0, x1, fn, step = 6) {
    g.beginPath(); g.moveTo(x0 - step, fn(x0 - step));
    for (let x = x0; x <= x1 + step; x += step) g.lineTo(x, fn(x));
    g.stroke();
  }
  function stars(g, C, n, yMax, col = '#ffffff', big = 0.04) {
    const r = C.rng;
    for (let i = 0; i < n; i++) {
      const x = lerp(C.x0, C.x1, r()), y = lerp(C.y0, yMax, Math.pow(r(), 1.4)), s = r();
      const fade = 1 - clamp((y - C.y0) / (yMax - C.y0), 0, 1) * 0.7;
      g.globalAlpha = (0.15 + r() * 0.65) * fade;
      g.fillStyle = col;
      const sz = s < 0.7 ? 1.1 : s < 0.95 ? 1.8 : 2.6;
      g.fillRect(x - sz / 2, y - sz / 2, sz, sz);
      if (r() < big) {
        // a bright star with a soft cross glint
        g.globalAlpha = 0.55 * fade;
        glow(g, x, y, 10, col, 0.5);
        g.fillStyle = col; g.fillRect(x - 7, y - 0.5, 14, 1); g.fillRect(x - 0.5, y - 7, 1, 14);
      }
    }
    g.globalAlpha = 1;
  }
  // a fan of god rays from (sx, sy): additive wedges that fade with distance
  function rays(g, sx, sy, col, C, { n = 9, len = 900, a0 = Math.PI * 0.25, a1 = Math.PI * 0.75, alpha = 0.08, w = 0.05 } = {}) {
    const r = C.rng;
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i++) {
      const a = lerp(a0, a1, (i + 0.5 + (r() - 0.5) * 0.8) / n), ww = w * (0.5 + r()), L = len * (0.6 + r() * 0.5);
      const ex = sx + Math.cos(a) * L, ey = sy + Math.sin(a) * L;
      const gr = g.createLinearGradient(sx, sy, ex, ey);
      const al = alpha * (0.5 + r());
      gr.addColorStop(0, rgba(col, al)); gr.addColorStop(0.5, rgba(col, al * 0.45)); gr.addColorStop(1, rgba(col, 0));
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(sx, sy);
      g.lineTo(sx + Math.cos(a - ww) * L, sy + Math.sin(a - ww) * L);
      g.lineTo(sx + Math.cos(a + ww) * L, sy + Math.sin(a + ww) * L);
      g.closePath(); g.fill();
    }
    g.restore();
  }
  // a soft bank of cloud: overlapping puffs, darker underneath, lit along the top toward the light
  function cloudBank(g, C, x0, x1, y, h, col, lit, a = 1, puff = 1) {
    const r = C.rng;
    g.save(); g.globalAlpha = a;
    const puffs = [];
    for (let x = x0; x < x1; x += (28 + r() * 36) * puff) {
      puffs.push([x, y - r() * h * 0.6, (h * 0.35 + r() * h * 0.45) * puff]);
    }
    g.fillStyle = col;
    for (const [px, py, pr] of puffs) { g.beginPath(); g.arc(px, py, pr, 0, TAU); g.fill(); }
    g.fillRect(x0, y, x1 - x0, h * 0.5);
    if (lit) {
      g.globalCompositeOperation = 'source-atop';
      for (const [px, py, pr] of puffs) {
        const gr = g.createRadialGradient(px, py - pr * 0.7, 0, px, py - pr * 0.7, pr * 1.1);
        gr.addColorStop(0, rgba(lit, 0.55)); gr.addColorStop(1, rgba(lit, 0));
        g.fillStyle = gr; g.fillRect(px - pr * 1.2, py - pr * 2, pr * 2.4, pr * 2.4);
      }
    }
    g.restore();
  }
  // a range of stylised peaks: a lit face and a shadow face split by a jagged ridge line, optional snow caps
  function peaks(g, C, { x0, x1, base, hMin, hMax, gap, col, shade, snow, snowShade, sunX, jag = 0.12, wMul = 1 }) {
    const r = C.rng, list = [];
    for (let x = x0 - 120 + r() * gap; x < x1 + 160; x += gap * (0.55 + r() * 0.7)) {
      const h = lerp(hMin, hMax, Math.pow(r(), 0.8));
      list.push({ x, h, wl: h * (0.9 + r() * 0.6) * wMul, wr: h * (0.9 + r() * 0.6) * wMul, s: r() * 1000 });
    }
    list.sort((a, b) => b.h - a.h);
    for (const p of list) {
      const rr = mulberry32(p.s | 0), top = base - p.h;
      const L = [], R = [];
      // shoulders: the slopes break into a few jagged steps on the way down
      const steps = 4;
      for (let k = 1; k <= steps; k++) {
        const t = k / steps;
        L.push([p.x - p.wl * t + (rr() - 0.5) * p.wl * jag, top + p.h * t + (k < steps ? (rr() - 0.5) * p.h * jag : 0)]);
        R.push([p.x + p.wr * t + (rr() - 0.5) * p.wr * jag, top + p.h * t + (k < steps ? (rr() - 0.5) * p.h * jag : 0)]);
      }
      const outline = () => {
        g.beginPath(); g.moveTo(L[steps - 1][0], base + 2);
        for (let k = steps - 1; k >= 0; k--) g.lineTo(L[k][0], L[k][1]);
        g.lineTo(p.x, top);
        for (let k = 0; k < steps; k++) g.lineTo(R[k][0], R[k][1]);
        g.lineTo(R[steps - 1][0], base + 2); g.closePath();
      };
      g.fillStyle = col; outline(); g.fill();
      // the face away from the light, cut by a jagged ridge running down from the apex
      const away = sunX > p.x ? -1 : 1, side = away < 0 ? L : R;
      const ridge = [[p.x, top]];
      for (let k = 1; k <= 4; k++) ridge.push([p.x + away * p.h * 0.06 * k * (0.4 + rr() * 0.8) + (rr() - 0.5) * 10, top + p.h * k / 4]);
      g.fillStyle = shade;
      g.beginPath(); g.moveTo(p.x, top);
      for (const pt of side) g.lineTo(pt[0], pt[1]);
      g.lineTo(side[steps - 1][0], base + 2);
      for (let k = ridge.length - 1; k >= 0; k--) g.lineTo(ridge[k][0], ridge[k][1]);
      g.closePath(); g.fill();
      if (snow && p.h > hMin * 1.1) {
        // snow cap: a zig-zag hem across the upper third, darker on the shadow face
        const d = p.h * (0.26 + rr() * 0.12);
        const yl = top + d, xl = p.x - p.wl * d / p.h, xr = p.x + p.wr * d / p.h;
        const hem = [];
        for (let k = 0; k <= 6; k++) hem.push([lerp(xr, xl, k / 6), yl + (k % 2 ? -d * 0.28 : 0) + (rr() - 0.5) * 6]);
        g.save(); outline(); g.clip();
        g.fillStyle = snow;
        g.beginPath(); g.moveTo(p.x, top - 2); g.lineTo(xr + 4, yl);
        for (const pt of hem) g.lineTo(pt[0], pt[1]);
        g.lineTo(xl - 4, yl); g.closePath(); g.fill();
        // re-shade the snow on the shadow face
        g.fillStyle = snowShade;
        g.beginPath(); g.moveTo(p.x, top - 2);
        for (const pt of ridge) g.lineTo(pt[0], pt[1]);
        g.lineTo(away < 0 ? xl - 40 : xr + 40, ridge[4][1]); g.lineTo(away < 0 ? xl - 40 : xr + 40, top - 2); g.closePath();
        g.globalCompositeOperation = 'source-atop'; g.fill();
        g.restore();
      }
    }
  }
  function pine(g, x, base, h, col, snow) {
    const w = h * 0.36;
    g.fillStyle = col;
    g.fillRect(x - h * 0.03, base - h * 0.2, h * 0.06, h * 0.22);
    for (let k = 0; k < 4; k++) {
      const ty = base - h + k * h * 0.2, bw = w * (0.45 + k * 0.2), by = ty + h * 0.34;
      g.beginPath(); g.moveTo(x, ty); g.lineTo(x + bw, by); g.lineTo(x - bw, by); g.closePath(); g.fill();
      if (snow) {
        g.fillStyle = snow;
        g.beginPath(); g.moveTo(x, ty); g.lineTo(x + bw * 0.55, ty + h * 0.19); g.lineTo(x + bw * 0.1, ty + h * 0.15); g.lineTo(x - bw * 0.35, ty + h * 0.18); g.closePath(); g.fill();
        g.fillStyle = col;
      }
    }
  }
  // a gnarled tree: recursive branches, optional canopy puffs or hanging moss
  function tree(g, rng, x, y, len, ang, wid, depth, col, opts) {
    const ex = x + Math.cos(ang) * len, ey = y + Math.sin(ang) * len;
    g.strokeStyle = col; g.lineWidth = wid; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(ang + 0.3) * len * 0.5, y + Math.sin(ang + 0.3) * len * 0.5, ex, ey); g.stroke();
    if (depth <= 0) {
      if (opts.leaf) opts.leaf(ex, ey);
      if (opts.moss && rng() < 0.7) {
        g.lineWidth = 1.2; g.strokeStyle = opts.moss;
        const ml = 20 + rng() * 50;
        g.beginPath(); g.moveTo(ex, ey); g.quadraticCurveTo(ex + 4, ey + ml * 0.5, ex - 2, ey + ml); g.stroke();
      }
      return;
    }
    const n = rng() < 0.4 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const na = ang + (i - (n - 1) / 2) * (opts.spread || 0.7) + (rng() - 0.5) * 0.4;
      tree(g, rng, ex, ey, len * (0.62 + rng() * 0.2), na, wid * 0.66, depth - 1, col, opts);
    }
  }
  function moon(g, R, C, size = 40, bite = true) {
    const { sx, sy } = C;
    glow(g, sx, sy, 300, R.sun, 0.3);
    g.fillStyle = rgba(R.sun, 0.95); g.beginPath(); g.arc(sx, sy, size, 0, TAU); g.fill();
    // soft maria so it reads as a moon, not a dot
    g.fillStyle = rgba(mixHex(R.sun, R.sky[0], 0.35), 0.35);
    for (const [ox, oy, rr] of [[-12, -8, 9], [8, 10, 12], [14, -14, 6], [-6, 16, 5]]) { g.beginPath(); g.arc(sx + ox * size / 40, sy + oy * size / 40, rr * size / 40, 0, TAU); g.fill(); }
    if (bite) { g.fillStyle = rgba(R.sky[0], 0.5); g.beginPath(); g.arc(sx + size * 0.4, sy - size * 0.22, size * 0.86, 0, TAU); g.fill(); }
  }
  function sigil(g, R, C, rad = 92, a = 1) {
    // the realm's spirit sigil: two thin rune rings with ticks around the sun or moon
    const { sx, sy } = C;
    g.save(); g.translate(sx, sy); g.globalAlpha = a;
    g.strokeStyle = rgba(R.sun, 0.2); g.lineWidth = 1.6;
    g.beginPath(); g.arc(0, 0, rad, 0, TAU); g.stroke();
    g.strokeStyle = rgba(R.sun, 0.1);
    g.beginPath(); g.arc(0, 0, rad * 1.34, 0, TAU); g.stroke();
    g.strokeStyle = rgba(R.sun, 0.18);
    for (let i = 0; i < 48; i++) {
      const an = i / 48 * TAU, r1 = rad * (i % 4 === 0 ? 1.22 : 1.12);
      g.beginPath(); g.moveTo(Math.cos(an) * rad * 1.05, Math.sin(an) * rad * 1.05); g.lineTo(Math.cos(an) * r1, Math.sin(an) * r1); g.stroke();
    }
    g.restore();
  }
  const fogOf = (R, c, t) => mixHex(c, R.fog, t);

  /* ------------------------------------------------------------ scenes */
  const S = {};

  /* Lantern Grove: dusk under a warm sun; colossal old trees strung with lanterns, light falling through the canopy */
  S.verdant = {
    sky(g, R, C) {
      stars(g, C, 90, H * 0.35, '#fff6e0', 0.03);
      rays(g, C.sx, C.sy, R.sun, C, { n: 11, len: 1100, a0: Math.PI * 0.45, a1: Math.PI * 0.98, alpha: 0.07, w: 0.04 });
      mistBand(g, C, H * 0.44, 50, mixHex(R.sky[2], R.sky[1], 0.4), 0.35);
      cloudBank(g, C, C.x0 - 60, C.x1, H * 0.3, 40, mixHex(R.sky[1], R.sky[0], 0.4), R.sun, 0.35, 1.1);
    },
    back(g, R, C) {
      // a far line of misty hills with a pagoda on the highest crest
      const col = fogOf(R, mixHex(R.hills[0], R.sky[1], 0.5), 0.25);
      g.fillStyle = col;
      const f = x => H * 0.5 - Math.sin(x * 0.003 + 1) * 40 - Math.sin(x * 0.011) * 12;
      fillFn(g, C.x0, C.x1, H, f);
      const px = W * 0.26, py = f(px);
      for (let k = 0; k < 4; k++) {
        const w = 70 - k * 14, yy = py - 18 - k * 26;
        g.fillRect(px - w * 0.32, yy, w * 0.64, 26);
        g.beginPath(); g.moveTo(px - w * 0.62, yy + 4); g.quadraticCurveTo(px, yy - 10, px + w * 0.62, yy + 4); g.lineTo(px + w * 0.5, yy - 4); g.lineTo(px - w * 0.5, yy - 4); g.closePath(); g.fill();
      }
      g.fillRect(px - 1.5, py - 150, 3, 40);
      glow(g, px, py - 60, 50, R.tint, 0.25);
    },
    pre: {
      1(g, R, C) {
        // the old trees: trunks rooted on the first ridge, broad layered canopies, lantern strings between them
        const rng = mulberry32(911), trunk = mixHex(R.hills[0], '#0b1418', 0.35);
        const canopy = mixHex(R.hills[0], R.hills[1], 0.4), lit = mixHex(canopy, R.sun, 0.22);
        const trees = [];
        for (let x = C.x0 + 60 + rng() * 120; x < C.x1 + 100; x += 340 + rng() * 280) {
          const by = C.ridgeY(0, x) + 30, h = 230 + rng() * 90;
          // leave the sun clear: the tree nearest it is skipped
          if (Math.abs(x - C.sx) < 170) { rng(); continue; }
          trees.push([x, by, h]);
        }
        for (const [x, by, h] of trees) {
          g.fillStyle = trunk;
          g.beginPath(); g.moveTo(x - 30, by); g.quadraticCurveTo(x - 10, by - h * 0.5, x - 12, by - h); g.lineTo(x + 12, by - h); g.quadraticCurveTo(x + 10, by - h * 0.5, x + 30, by); g.closePath(); g.fill();
          tree(g, rng, x, by - h * 0.62, 70, -Math.PI / 2 - 0.6, 10, 2, trunk, { spread: 0.8 });
          tree(g, rng, x, by - h * 0.7, 70, -Math.PI / 2 + 0.6, 10, 2, trunk, { spread: 0.8 });
          // canopy in three tiers, each lit on its upper sun-ward side
          for (let t = 0; t < 3; t++) {
            const cy = by - h - 20 + t * 46, cw = 150 - t * 10;
            for (let k = 0; k < 7; k++) {
              const ox = (k - 3) * cw / 3.4 + (rng() - 0.5) * 20, oy = cy + Math.abs(k - 3) * 9 + (rng() - 0.5) * 12, pr = 34 + rng() * 22;
              g.fillStyle = canopy; g.beginPath(); g.arc(x + ox, oy, pr, 0, TAU); g.fill();
              g.fillStyle = rgba(lit, 0.5); g.beginPath(); g.arc(x + ox + (C.sx > x ? 6 : -6), oy - 8, pr * 0.72, Math.PI * 1.05, Math.PI * 1.95); g.fill();
            }
          }
        }
        // lantern strings: catenaries between neighbouring trunks with warm paper lanterns
        for (let i = 0; i < trees.length - 1; i++) {
          const [ax, ay, ah] = trees[i], [bx, by, bh] = trees[i + 1];
          const y1 = ay - ah * 0.45, y2 = by - bh * 0.45, sag = 60 + rng() * 40;
          const at = t => [lerp(ax, bx, t), lerp(y1, y2, t) + Math.sin(t * Math.PI) * sag];
          g.strokeStyle = rgba(trunk, 0.9); g.lineWidth = 1.4;
          g.beginPath(); for (let k = 0; k <= 20; k++) { const [px, py] = at(k / 20); k ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke();
          for (let k = 1; k < 7; k++) {
            const [px, py] = at(k / 7);
            glow(g, px, py + 10, 26, R.tint, 0.45);
            g.fillStyle = R.tint; g.beginPath(); g.ellipse(px, py + 10, 4.5, 6, 0, 0, TAU); g.fill();
            g.fillStyle = '#fff4d0'; g.fillRect(px - 1.5, py + 7, 3, 5);
          }
        }
      },
    },
    post: {
      2(g, R, C) {
        // tall grass along the nearest ridge, catching the light
        const rng = mulberry32(77), col = mixHex(R.hills[2], R.top, 0.25);
        g.strokeStyle = col; g.lineWidth = 2;
        for (let x = C.x0; x < C.x1; x += 5 + rng() * 6) {
          const y = C.ridgeY(2, x) + 3, h = 8 + rng() * 18, lean = (rng() - 0.3) * 8;
          g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + lean * 0.4, y - h * 0.6, x + lean, y - h); g.stroke();
        }
      },
    },
  };

  /* Pyre Steppes: a burning sky over a great volcano, lava running down its flanks, a lit smoke plume */
  S.ember = {
    sky(g, R, C) {
      // the horizon burns: a wide glow low in the sky
      glow(g, W * 0.6, H * 0.58, 900, '#ff6a2a', 0.35);
      // smoke ceiling, lit from below
      cloudBank(g, C, C.x0 - 40, C.x1 + 40, H * 0.08, 90, mixHex(R.sky[0], '#2a1010', 0.4), '#ff7a3a', 0.85, 1.6);
      cloudBank(g, C, C.x0, C.x1, H * 0.2, 60, mixHex(R.sky[1], R.sky[0], 0.5), '#ff9a50', 0.55, 1.3);
      // a dim red sun behind the haze
      glow(g, C.sx, C.sy, 260, R.sun, 0.35);
      g.fillStyle = rgba(R.sun, 0.75); g.beginPath(); g.arc(C.sx, C.sy, 42, 0, TAU); g.fill();
      sigil(g, R, C, 90, 0.8);
    },
    back(g, R, C) {
      const volc = (vx, base, h, w, col, a, lava) => {
        g.save(); g.globalAlpha = a;
        const top = base - h, cw = w * 0.11;
        g.fillStyle = col;
        g.beginPath(); g.moveTo(vx - w, base);
        g.quadraticCurveTo(vx - w * 0.35, base - h * 0.35, vx - cw, top);
        g.lineTo(vx - cw * 0.4, top + 8); g.lineTo(vx + cw * 0.4, top + 6); g.lineTo(vx + cw, top);
        g.quadraticCurveTo(vx + w * 0.35, base - h * 0.35, vx + w, base); g.closePath(); g.fill();
        // shadow flank
        g.fillStyle = 'rgba(20,4,8,0.35)';
        g.beginPath(); g.moveTo(vx + cw * 0.2, top + 4); g.lineTo(vx + cw, top); g.quadraticCurveTo(vx + w * 0.35, base - h * 0.35, vx + w, base); g.lineTo(vx + w * 0.15, base); g.closePath(); g.fill();
        if (lava) {
          glow(g, vx, top, 160, '#ff7a2a', 0.6);
          // lava runs: bright braided lines down the flanks
          const rng = mulberry32(31);
          g.lineCap = 'round';
          for (let k = 0; k < 5; k++) {
            let x = vx + (rng() - 0.5) * cw * 1.4, y = top + 6;
            const dir = rng() < 0.5 ? -1 : 1, pts = [[x, y]];
            for (let s = 0; s < 9; s++) { y += h * (0.05 + rng() * 0.05); x += dir * w * (0.03 + rng() * 0.05) + (rng() - 0.5) * 10; pts.push([x, y]); if (y > base - 10) break; }
            for (const [lw, c, al] of [[9, '#ff5a1a', 0.25], [4, '#ff8a2a', 0.7], [1.6, '#ffe08a', 0.9]]) {
              g.strokeStyle = rgba(c, al * (1 - k * 0.08)); g.lineWidth = lw;
              g.beginPath(); pts.forEach(([px, py], i) => i ? g.lineTo(px, py) : g.moveTo(px, py)); g.stroke();
            }
          }
          // the plume: billowing smoke leaning downwind, its underside lit by the crater
          const prng = mulberry32(57);
          for (let k = 0; k < 26; k++) {
            const t = k / 26, px = vx + t * 420 + Math.sin(t * 7) * 30, py = top - 30 - t * 320, pr = 34 + t * 90;
            g.fillStyle = rgba(mixHex('#2a1418', R.sky[1], t * 0.5), 0.55 - t * 0.35);
            g.beginPath(); g.arc(px + (prng() - 0.5) * 30, py, pr, 0, TAU); g.fill();
            if (t < 0.45) { glow(g, px, py + pr * 0.5, pr, '#ff6a2a', 0.18 * (1 - t * 2)); }
          }
        }
        g.restore();
      };
      volc(W * 0.12, H * 0.6, 220, 330, mixHex(R.hills[0], R.sky[1], 0.55), 0.7, false);
      volc(W * 0.7, H * 0.62, 400, 520, mixHex(R.hills[0], '#2a0e14', 0.25), 1, true);
    },
    pre: {
      1(g, R, C) {
        // charred spires and dead trees on the first ridge
        const rng = mulberry32(5), col = mixHex(R.hills[0], '#1a0608', 0.45);
        for (let x = C.x0 + rng() * 100; x < C.x1; x += 90 + rng() * 200) {
          const by = C.ridgeY(0, x) + 20;
          if (rng() < 0.55) {
            const h = 70 + rng() * 120, w = 14 + rng() * 16;
            g.fillStyle = col;
            g.beginPath(); g.moveTo(x - w, by); g.lineTo(x - w * 0.3, by - h); g.lineTo(x + w * 0.2, by - h * 0.92); g.lineTo(x + w, by); g.closePath(); g.fill();
          } else tree(g, rng, x, by, 50 + rng() * 30, -Math.PI / 2 + (rng() - 0.5) * 0.3, 6, 3, col, { spread: 0.6 });
        }
      },
      2(g, R, C) {
        // a lava river in the valley in front of the middle ridge
        g.save();
        const f = x => C.ridgeY(1, x) + 26 + Math.sin(x * 0.01) * 6;
        g.globalCompositeOperation = 'lighter';
        for (const [lw, c, a] of [[26, '#ff4a10', 0.12], [9, '#ff7a20', 0.3], [3, '#ffd070', 0.55]]) { g.strokeStyle = rgba(c, a); g.lineWidth = lw; strokeFn(g, C.x0, C.x1, f, 10); }
        g.restore();
      },
    },
    post: {
      1(g, R, C) {
        // glowing cracks splitting the middle ridge
        const rng = mulberry32(19);
        g.lineCap = 'round';
        for (let x = C.x0 + rng() * 200; x < C.x1; x += 160 + rng() * 240) {
          let px = x, py = C.ridgeY(1, x) + 6;
          const pts = [[px, py]];
          for (let s = 0; s < 6; s++) { px += (rng() - 0.5) * 30; py += 12 + rng() * 16; pts.push([px, py]); }
          for (const [lw, c, a] of [[7, '#ff5a1a', 0.25], [2.2, '#ffa040', 0.8]]) {
            g.strokeStyle = rgba(c, a); g.lineWidth = lw;
            g.beginPath(); pts.forEach(([a1, b1], i) => i ? g.lineTo(a1, b1) : g.moveTo(a1, b1)); g.stroke();
          }
        }
      },
    },
  };

  /* Sunken Shrine: underwater. Light shafts from a rippling surface, a drowned temple with its great bell, kelp forests */
  S.reef = {
    sky(g, R, C) {
      // the surface: a bright, rippling skin of light at the top of the frame
      const sg = g.createLinearGradient(0, C.y0, 0, C.y0 + 220);
      sg.addColorStop(0, rgba('#bff6ff', 0.45)); sg.addColorStop(1, rgba('#bff6ff', 0));
      g.fillStyle = sg; g.fillRect(C.x0, C.y0, C.x1 - C.x0, 220);
      g.strokeStyle = rgba('#e8ffff', 0.35); g.lineWidth = 1.5;
      for (let k = 0; k < 7; k++) {
        const yy = C.y0 + 14 + k * k * 4.5;
        strokeFn(g, C.x0, C.x1, x => yy + Math.sin(x * (0.02 - k * 0.0015) + k * 1.7) * (3 + k) + Math.sin(x * 0.051 + k) * 2, 8);
      }
      rays(g, C.sx, C.y0 - 120, '#d8fbff', C, { n: 16, len: 1100, a0: Math.PI * 0.3, a1: Math.PI * 0.72, alpha: 0.075, w: 0.03 });
      // a far school of fish wheeling in a loose spiral
      const rng = C.rng, fx = W * 0.25, fy = H * 0.3;
      g.fillStyle = rgba(mixHex(R.sky[1], '#02121c', 0.5), 0.7);
      for (let i = 0; i < 46; i++) {
        const a = i * 0.47, rr = 30 + i * 2.6, x = fx + Math.cos(a) * rr * 1.7, y = fy + Math.sin(a) * rr * 0.6;
        g.save(); g.translate(x, y); g.rotate(a + Math.PI / 2);
        g.beginPath(); g.ellipse(0, 0, 6, 2.4, 0, 0, TAU); g.fill();
        g.beginPath(); g.moveTo(-5, 0); g.lineTo(-9, -3); g.lineTo(-9, 3); g.closePath(); g.fill();
        g.restore();
      }
    },
    back(g, R, C) {
      // the drowned shrine: a stepped base, a colonnade with broken columns, a gate with a great bell
      const col = fogOf(R, mixHex(R.hills[0], R.sky[1], 0.45), 0.3), cx = W * 0.62, by = H * 0.6;
      g.fillStyle = col;
      for (let k = 0; k < 3; k++) g.fillRect(cx - 360 + k * 30, by - k * 18, 720 - k * 60, 20);
      const rng = mulberry32(73);
      for (let i = 0; i < 9; i++) {
        const x = cx - 270 + i * 67, broken = i === 2 || i === 6 || i === 7, h = broken ? 90 + rng() * 80 : 230;
        g.fillRect(x - 13, by - 54 - h, 26, h);
        g.fillRect(x - 18, by - 60, 36, 8);
        if (!broken) g.fillRect(x - 18, by - 58 - h, 36, 10);
        else { g.beginPath(); g.moveTo(x - 13, by - 54 - h); g.lineTo(x - 4, by - 54 - h - 16); g.lineTo(x + 6, by - 54 - h - 4); g.lineTo(x + 13, by - 54 - h - 12); g.lineTo(x + 13, by - 54 - h); g.closePath(); g.fill(); }
      }
      // roof fragment, tilted where it slipped
      g.save(); g.translate(cx - 120, by - 300); g.rotate(-0.06);
      g.beginPath(); g.moveTo(-190, 12); g.lineTo(0, -60); g.lineTo(190, 12); g.closePath(); g.fill();
      g.fillRect(-180, 10, 360, 14); g.restore();
      // the bell gate to the right of the colonnade
      const gx = cx + 330;
      g.fillRect(gx - 90, by - 320, 18, 320); g.fillRect(gx + 72, by - 320, 18, 320);
      g.beginPath(); g.moveTo(gx - 130, by - 340); g.quadraticCurveTo(gx, by - 320, gx + 130, by - 340); g.lineTo(gx + 120, by - 316); g.quadraticCurveTo(gx, by - 300, gx - 120, by - 316); g.closePath(); g.fill();
      g.fillRect(gx - 2, by - 310, 4, 40);
      g.beginPath(); g.moveTo(gx - 16, by - 270); g.quadraticCurveTo(gx - 18, by - 230, gx - 44, by - 200); g.lineTo(gx + 44, by - 200); g.quadraticCurveTo(gx + 18, by - 230, gx + 16, by - 270); g.closePath(); g.fill();
      glow(g, gx, by - 220, 90, R.tint, 0.22);
    },
    pre: {
      1(g, R, C) { kelp(g, R, C, 0, 241, mixHex(R.hills[0], '#06303a', 0.35), 0.85); },
      2(g, R, C) { kelp(g, R, C, 1, 242, mixHex(R.hills[1], '#04222c', 0.3), 1); },
    },
    post: {
      2(g, R, C) {
        // coral fans and sea anemones on the nearest reef
        const rng = mulberry32(14);
        for (let x = C.x0 + rng() * 60; x < C.x1; x += 70 + rng() * 140) {
          const y = C.ridgeY(2, x) + 4, c = rng() < 0.5 ? mixHex(R.hills[2], '#ff7aa0', 0.35) : mixHex(R.hills[2], R.tint, 0.35);
          if (rng() < 0.6) tree(g, rng, x, y, 18 + rng() * 14, -Math.PI / 2, 3, 3, c, { spread: 0.55 });
          else { g.fillStyle = c; for (let k = 0; k < 7; k++) { const a = -Math.PI / 2 + (k - 3) * 0.28; g.beginPath(); g.ellipse(x + Math.cos(a) * 10, y + Math.sin(a) * 10, 3, 9, a + Math.PI / 2, 0, TAU); g.fill(); } }
        }
      },
    },
  };
  function kelp(g, R, C, li, seed, col, a) {
    const rng = mulberry32(seed);
    g.save(); g.globalAlpha = a; g.strokeStyle = col; g.fillStyle = col; g.lineCap = 'round';
    for (let x = C.x0 + rng() * 40; x < C.x1; x += 70 + rng() * 150) {
      const by = C.ridgeY(li, x) + 20, h = 110 + rng() * 170, ph = rng() * 6;
      g.lineWidth = 5 + rng() * 3;
      g.beginPath(); g.moveTo(x, by);
      const pts = [];
      for (let k = 1; k <= 12; k++) { const t = k / 12, px = x + Math.sin(t * 4 + ph) * 16 * t, py = by - h * t; g.lineTo(px, py); pts.push([px, py, t]); }
      g.stroke();
      for (const [px, py, t] of pts) if (rng() < 0.85) { const s = rng() < 0.5 ? -1 : 1; g.beginPath(); g.ellipse(px + s * 10, py, 13 * (1.2 - t * 0.5), 5, s * 0.5, 0, TAU); g.fill(); }
    }
    g.restore();
  }

  /* Howling Tundra: a full aurora over a range of snow-capped peaks; snowy pine forests on the ridges */
  S.frost = {
    sky(g, R, C) {
      stars(g, C, 220, H * 0.5, '#ffffff', 0.05);
      // aurora: curtains of colour hanging from slow ribbons
      g.save(); g.globalCompositeOperation = 'lighter';
      const bands = [[H * 0.12, '#5affc0', 0.11, 0.0024, 1.1], [H * 0.2, '#6ac8ff', 0.09, 0.0031, 3.4], [H * 0.08, '#c08aff', 0.06, 0.002, 5.2]];
      for (const [by, c, a, f, ph] of bands) {
        for (let x = C.x0; x < C.x1; x += 3) {
          const y = by + Math.sin(x * f + ph) * 50 + Math.sin(x * f * 3.1 + ph * 2) * 16;
          const len = 110 + Math.sin(x * f * 2 + ph) * 50 + Math.sin(x * 0.05) * 14;
          const inten = a * (0.55 + 0.45 * Math.sin(x * 0.013 + ph));
          const gr = g.createLinearGradient(0, y, 0, y + len);
          gr.addColorStop(0, rgba(c, 0)); gr.addColorStop(0.15, rgba(c, inten)); gr.addColorStop(1, rgba(c, 0));
          g.fillStyle = gr; g.fillRect(x, y, 3, len);
        }
      }
      g.restore();
      moon(g, R, C, 34, true);
      sigil(g, R, C, 80, 0.8);
    },
    back(g, R, C) {
      const col = fogOf(R, mixHex(R.hills[0], R.sky[1], 0.35), 0.15);
      peaks(g, C, { x0: C.x0, x1: C.x1, base: H * 0.62, hMin: 170, hMax: 360, gap: 230, col, shade: mixHex(col, R.sky[0], 0.32),
        snow: mixHex('#ffffff', R.fog, 0.25), snowShade: mixHex('#c8d8f4', R.sky[1], 0.35), sunX: C.sx, jag: 0.14 });
      // valley mist at the feet of the range
      const mg = g.createLinearGradient(0, H * 0.5, 0, H * 0.64);
      mg.addColorStop(0, rgba(R.fog, 0)); mg.addColorStop(1, rgba(R.fog, 0.4));
      g.fillStyle = mg; g.fillRect(C.x0, H * 0.5, C.x1 - C.x0, H * 0.14);
    },
    pre: {
      1(g, R, C) {
        const rng = mulberry32(404), col = mixHex(R.hills[0], '#1d2c4a', 0.45), snow = mixHex('#ffffff', R.hills[0], 0.2);
        for (let x = C.x0; x < C.x1; x += 22 + rng() * 60) { if (Math.sin(x * 0.006) < -0.3) continue; const h = 46 + rng() * 54; pine(g, x, C.ridgeY(0, x) + 12 + rng() * 10, h, col, snow); }
      },
      2(g, R, C) {
        const rng = mulberry32(405), col = mixHex(R.hills[1], '#14203a', 0.5), snow = mixHex('#ffffff', R.hills[1], 0.15);
        for (let x = C.x0 + rng() * 60; x < C.x1; x += 40 + rng() * 120) { const h = 80 + rng() * 80; pine(g, x, C.ridgeY(1, x) + 16, h, col, snow); }
      },
    },
    post: {
      2(g, R, C) {
        // drifts: a pale lit lip on every snow ridge
        g.strokeStyle = rgba('#ffffff', 0.45); g.lineWidth = 2.5;
        strokeFn(g, C.x0, C.x1, x => C.ridgeY(2, x) + 1.5, 8);
      },
    },
  };

  /* Thunder Roost: towering storm anvils lit from within, a fork of lightning, stone roost spires with crackling crowns */
  S.storm = {
    sky(g, R, C) {
      stars(g, C, 70, H * 0.25, '#e8e4ff', 0.02);
      moon(g, R, C, 30, true);
      // two storm anvils: a column of puffs widening into a flat top
      const anvil = (ax, top, base, w, a) => {
        const col = mixHex(R.sky[2], R.sky[1], 0.45), rng = mulberry32(ax | 0);
        g.save(); g.globalAlpha = a;
        g.fillStyle = col;
        for (let k = 0; k < 18; k++) {
          const t = k / 17, y = lerp(base, top, t), wid = t > 0.75 ? w * (0.5 + (t - 0.75) * 3) : w * (0.35 + t * 0.2);
          for (let j = 0; j < 4; j++) { g.beginPath(); g.arc(ax + (rng() - 0.5) * wid, y, wid * 0.28 + rng() * 20, 0, TAU); g.fill(); }
        }
        g.globalCompositeOperation = 'source-atop';
        glow(g, ax - w * 0.1, lerp(base, top, 0.45), w * 0.6, R.tint, 0.28);
        glow(g, ax + w * 0.3, top + 30, w * 0.8, '#b8a8ff', 0.2);
        g.restore();
        // rain curtain hanging under it
        g.strokeStyle = rgba(R.fog, 0.12); g.lineWidth = 1;
        for (let x = ax - w * 0.4; x < ax + w * 0.4; x += 6) { const L = 120 + rng() * 180; g.beginPath(); g.moveTo(x, base + 20); g.lineTo(x - L * 0.25, base + 20 + L); g.stroke(); }
      };
      anvil(W * 0.78, H * 0.04, H * 0.42, 420, 0.95);
      anvil(W * 0.12, H * 0.12, H * 0.46, 300, 0.75);
      // a forked bolt frozen mid-strike between the big anvil and the far crags
      const rng = mulberry32(99);
      const bolt = (x, y, len, ang, w, depth) => {
        const pts = [[x, y]];
        for (let k = 0; k < 8; k++) { ang += (rng() - 0.5) * 0.7; x += Math.cos(ang) * len / 8; y += Math.sin(ang) * len / 8; pts.push([x, y]); if (depth > 0 && rng() < 0.25) bolt(x, y, len * 0.4, ang + (rng() - 0.5) * 1.4, w * 0.5, depth - 1); }
        g.save(); g.globalCompositeOperation = 'lighter';
        for (const [lw, c, a] of [[w * 6, R.tint, 0.08], [w * 2.2, '#d8d0ff', 0.35], [w, '#ffffff', 0.85]]) { g.strokeStyle = rgba(c, a); g.lineWidth = lw; g.beginPath(); pts.forEach(([a1, b1], i) => i ? g.lineTo(a1, b1) : g.moveTo(a1, b1)); g.stroke(); }
        g.restore();
      };
      bolt(W * 0.74, H * 0.42, 260, Math.PI * 0.55, 2.2, 2);
    },
    back(g, R, C) {
      // the roost: tall, cracked stone spires, each crowned with a glowing storm crystal
      const rng = mulberry32(606), col = fogOf(R, mixHex(R.hills[0], R.sky[1], 0.3), 0.15), shade = mixHex(col, R.sky[0], 0.35);
      for (let x = C.x0 + 80 + rng() * 120; x < C.x1; x += 230 + rng() * 280) {
        const base = H * 0.62, h = 220 + rng() * 200, w = 34 + rng() * 26, top = base - h, lean = (rng() - 0.5) * 30;
        g.fillStyle = col;
        g.beginPath(); g.moveTo(x - w, base);
        for (let k = 1; k <= 6; k++) { const t = k / 6; g.lineTo(x - w * (1 - t * 0.45) + lean * t + (rng() - 0.5) * 8, base - h * t); }
        for (let k = 6; k >= 1; k--) { const t = k / 6; g.lineTo(x + w * (1 - t * 0.45) + lean * t + (rng() - 0.5) * 8, base - h * t); }
        g.lineTo(x + w, base); g.closePath(); g.fill();
        g.fillStyle = shade;
        g.beginPath(); g.moveTo(x + lean, top); g.lineTo(x + w * 0.55 + lean, top); g.lineTo(x + w, base); g.lineTo(x + w * 0.2, base); g.closePath(); g.fill();
        // nest of twigs and a glowing crystal crown
        g.strokeStyle = col; g.lineWidth = 2;
        for (let k = 0; k < 8; k++) { g.beginPath(); g.moveTo(x + lean - w * 0.8, top + 4 + rng() * 4); g.lineTo(x + lean + w * 0.8, top + rng() * 8); g.stroke(); }
        glow(g, x + lean, top - 18, 46, R.tint, 0.45);
        g.fillStyle = mixHex(R.tint, '#ffffff', 0.4);
        g.beginPath(); g.moveTo(x + lean, top - 34); g.lineTo(x + lean + 8, top - 14); g.lineTo(x + lean, top - 4); g.lineTo(x + lean - 8, top - 14); g.closePath(); g.fill();
      }
    },
  };

  /* Blight Fen: twisted dead trees hung with moss, layered swamp mist, glowing toadstools */
  S.mire = {
    sky(g, R, C) {
      moon(g, R, C, 44, false);
      sigil(g, R, C, 96, 0.7);
      cloudBank(g, C, C.x0, C.x1, H * 0.3, 50, mixHex(R.sky[1], R.sky[0], 0.4), R.sun, 0.45, 1.5);
    },
    back(g, R, C) {
      // a far dead forest dissolving in the fog
      const rng = mulberry32(808), col = fogOf(R, mixHex(R.hills[0], R.sky[1], 0.5), 0.3);
      g.fillStyle = col;
      fillFn(g, C.x0, C.x1, H, x => H * 0.56 - Math.sin(x * 0.004) * 16, 10);
      for (let x = C.x0; x < C.x1; x += 30 + rng() * 50) tree(g, rng, x, H * 0.57, 40 + rng() * 40, -Math.PI / 2 + (rng() - 0.5) * 0.2, 4, 3, col, { spread: 0.6 });
      mistBand(g, C, H * 0.5, 80, R.fog, 0.28);
    },
    pre: {
      1(g, R, C) {
        const rng = mulberry32(809), col = mixHex(R.hills[0], '#0c1208', 0.4), moss = rgba(mixHex(R.hills[0], R.tint, 0.3), 0.85);
        for (let x = C.x0 + rng() * 100; x < C.x1; x += 220 + rng() * 260) {
          const by = C.ridgeY(0, x) + 26;
          g.fillStyle = col; g.beginPath(); g.moveTo(x - 26, by); g.quadraticCurveTo(x - 4, by - 60, x - 8, by - 120); g.lineTo(x + 8, by - 120); g.quadraticCurveTo(x + 6, by - 60, x + 30, by); g.closePath(); g.fill();
          tree(g, rng, x, by - 110, 80 + rng() * 30, -Math.PI / 2 + (rng() - 0.5) * 0.5, 10, 4, col, { spread: 0.75, moss });
        }
        mistBand(g, C, H * 0.6, 70, R.fog, 0.3);
      },
      2(g, R, C) { mistBand(g, C, H * 0.7, 60, R.fog, 0.25); },
    },
    post: {
      2(g, R, C) {
        // clusters of glowing toadstools along the nearest bank
        const rng = mulberry32(810);
        for (let x = C.x0 + rng() * 100; x < C.x1; x += 120 + rng() * 220) {
          const y = C.ridgeY(2, x) + 3;
          glow(g, x, y - 10, 46, R.tint, 0.35);
          for (let k = 0; k < 3 + (rng() * 3 | 0); k++) {
            const mx = x + (rng() - 0.5) * 34, h = 6 + rng() * 12, cw = 5 + rng() * 6;
            g.fillStyle = mixHex(R.hills[2], '#d8e8b0', 0.4); g.fillRect(mx - 1.2, y - h, 2.4, h);
            g.fillStyle = mixHex(R.tint, '#ffffff', 0.2); g.beginPath(); g.ellipse(mx, y - h, cw, cw * 0.6, 0, Math.PI, TAU); g.fill();
          }
        }
      },
    },
  };
  function mistBand(g, C, y, h, col, a) {
    const rng = C.rng;
    for (let k = 0; k < 14; k++) {
      const x = lerp(C.x0, C.x1, rng()), w = 260 + rng() * 380;
      const gr = g.createRadialGradient(x, y, 0, x, y, w);
      gr.addColorStop(0, rgba(col, a * (0.5 + rng() * 0.5))); gr.addColorStop(1, rgba(col, 0));
      g.save(); g.translate(x, y); g.scale(1, h / w); g.translate(-x, -y);
      g.fillStyle = gr; g.fillRect(x - w, y - w, w * 2, w * 2); g.restore();
    }
  }

  /* The Hollow Dark: deep space. Nebulae, a black eclipse with a burning corona, shattered floating rock with glowing seams */
  S.void = {
    sky(g, R, C) {
      g.save(); g.globalCompositeOperation = 'lighter';
      const rng = C.rng;
      for (const [c, n] of [['#7a2aff', 7], ['#ff4ab0', 5], ['#2a8aff', 5]]) {
        for (let k = 0; k < n; k++) {
          const x = lerp(C.x0, C.x1, rng()), y = lerp(C.y0, H * 0.6, rng()), r = 140 + rng() * 260;
          glow(g, x, y, r, c, 0.12 + rng() * 0.08);
        }
      }
      g.restore();
      stars(g, C, 360, H * 0.75, '#ffffff', 0.05);
      // a far spiral galaxy
      g.save(); g.translate(W * 0.18, H * 0.2); g.rotate(-0.4); g.scale(1, 0.42);
      glow(g, 0, 0, 70, '#ffe0ff', 0.5);
      for (let i = 0; i < 260; i++) {
        const arm = i % 2, t = (i / 260) * 3.2, rr = 8 + t * 30, a = t * 2.2 + arm * Math.PI + (rng() - 0.5) * 0.5;
        g.fillStyle = rgba(arm ? '#c8a8ff' : '#ffd0f0', 0.6 - t * 0.15); g.fillRect(Math.cos(a) * rr, Math.sin(a) * rr, 2, 2);
      }
      g.restore();
      // the eclipse: a black disc with a ragged corona
      const { sx, sy } = C;
      g.save(); g.globalCompositeOperation = 'lighter';
      glow(g, sx, sy, 340, R.sun, 0.32);
      for (let i = 0; i < 90; i++) {
        const a = i / 90 * TAU, l = 56 + rng() * 60;
        const gr = g.createLinearGradient(sx + Math.cos(a) * 50, sy + Math.sin(a) * 50, sx + Math.cos(a) * l, sy + Math.sin(a) * l);
        gr.addColorStop(0, rgba(R.sun, 0.5)); gr.addColorStop(1, rgba(R.sun, 0));
        g.strokeStyle = gr; g.lineWidth = 3;
        g.beginPath(); g.moveTo(sx + Math.cos(a) * 50, sy + Math.sin(a) * 50); g.lineTo(sx + Math.cos(a) * l, sy + Math.sin(a) * l); g.stroke();
      }
      g.restore();
      g.fillStyle = '#05020c'; g.beginPath(); g.arc(sx, sy, 52, 0, TAU); g.fill();
      g.strokeStyle = rgba('#ffffff', 0.85); g.lineWidth = 2; g.beginPath(); g.arc(sx, sy, 52, 0, TAU); g.stroke();
      sigil(g, R, C, 120, 0.9);
    },
    back(g, R, C) {
      // shattered rock adrift at three depths, the nearest with glowing seams
      const rng = mulberry32(1313);
      for (const [n, sMin, sMax, t, seam] of [[9, 18, 40, 0.65, false], [6, 40, 80, 0.4, false], [4, 70, 130, 0.15, true]]) {
        const col = mixHex(R.hills[0], R.sky[1], t);
        for (let i = 0; i < n; i++) {
          const x = lerp(C.x0, C.x1, (i + rng()) / n), y = lerp(H * 0.15, H * 0.5, rng()), s = lerp(sMin, sMax, rng());
          if (Math.hypot(x - C.sx, y - C.sy) < s + 140) continue;
          const pts = [];
          for (let k = 0; k < 7; k++) { const a = k / 7 * TAU + rng() * 0.4; const rr = s * (k > 2 && k < 6 ? 1.1 + rng() * 0.6 : 0.5 + rng() * 0.4); pts.push([x + Math.cos(a) * rr * 1.3, y + Math.sin(a) * rr * (k > 2 && k < 6 ? 1.2 : 0.4)]); }
          g.fillStyle = col; g.beginPath(); pts.forEach(([a1, b1], k) => k ? g.lineTo(a1, b1) : g.moveTo(a1, b1)); g.closePath(); g.fill();
          g.strokeStyle = rgba(mixHex(R.tint, '#ffffff', 0.3), 0.35); g.lineWidth = 1.2;
          g.beginPath(); g.moveTo(pts[6][0], pts[6][1]); g.lineTo(pts[0][0], pts[0][1]); g.lineTo(pts[1][0], pts[1][1]); g.stroke();
          if (seam) {
            g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = rgba(R.tint, 0.8); g.lineWidth = 2;
            g.beginPath(); g.moveTo(x - s * 0.6, y); for (let k = 1; k < 5; k++) g.lineTo(x - s * 0.6 + k * s * 0.3, y + (rng() - 0.3) * s * 0.6); g.stroke();
            glow(g, x, y + s * 0.2, s, R.tint, 0.18); g.restore();
          }
        }
      }
    },
    pre: {
      1(g, R, C) {
        // obelisks of the lost, leaning out of the first ridge
        const rng = mulberry32(1414), col = mixHex(R.hills[0], '#000000', 0.25);
        for (let x = C.x0 + rng() * 200; x < C.x1; x += 260 + rng() * 300) {
          const by = C.ridgeY(0, x) + 20, h = 120 + rng() * 120, w = 16 + rng() * 10, lean = (rng() - 0.5) * 0.3;
          g.save(); g.translate(x, by); g.rotate(lean);
          g.fillStyle = col; g.beginPath(); g.moveTo(-w, 0); g.lineTo(-w * 0.7, -h); g.lineTo(0, -h - w); g.lineTo(w * 0.7, -h); g.lineTo(w, 0); g.closePath(); g.fill();
          glow(g, 0, -h * 0.6, 30, R.tint, 0.4);
          g.fillStyle = rgba(R.tint, 0.9); g.fillRect(-2, -h * 0.6 - 10, 4, 20); g.fillRect(-7, -h * 0.6 - 2, 14, 4);
          g.restore();
        }
      },
    },
  };

  /* Glimmer Deeps: a cavern. A stalactite ceiling with shafts of light through its holes, giant glowing crystal formations */
  S.caverns = {
    sky(g, R, C) {
      // faint bioluminescent specks on the far wall
      stars(g, C, 160, H * 0.7, R.tint, 0.02);
      // light shafts falling through two holes in the ceiling
      rays(g, W * 0.3, C.y0 - 40, '#d8fff8', C, { n: 6, len: 900, a0: Math.PI * 0.46, a1: Math.PI * 0.56, alpha: 0.09, w: 0.02 });
      rays(g, W * 0.76, C.y0 - 40, '#d8fff8', C, { n: 5, len: 800, a0: Math.PI * 0.44, a1: Math.PI * 0.54, alpha: 0.07, w: 0.02 });
    },
    back(g, R, C) {
      // the far crystal formations: clusters of hexagonal prisms with a cold inner light
      const rng = mulberry32(2020);
      for (const [n, sMin, sMax, t] of [[5, 120, 220, 0.5], [4, 200, 320, 0.25]]) {
        for (let i = 0; i < n; i++) {
          const x = lerp(C.x0, C.x1, (i + 0.2 + rng() * 0.6) / n), base = H * 0.64;
          glow(g, x, base - sMax * 0.6, sMax, R.tint, 0.18 * (1 - t));
          for (let k = 0; k < 5; k++) {
            const h = lerp(sMin, sMax, rng()) * (k === 2 ? 1 : 0.55 + rng() * 0.3), w = h * 0.12, ang = (k - 2) * 0.22 + (rng() - 0.5) * 0.1;
            g.save(); g.translate(x + (k - 2) * w * 1.3, base); g.rotate(ang);
            const body = mixHex(mixHex(R.hills[0], R.tint, 0.3), R.sky[1], t);
            g.fillStyle = body;
            g.beginPath(); g.moveTo(-w, 0); g.lineTo(-w, -h); g.lineTo(0, -h - w * 1.6); g.lineTo(w, -h); g.lineTo(w, 0); g.closePath(); g.fill();
            g.fillStyle = rgba(mixHex(R.tint, '#ffffff', 0.4), 0.35 * (1 - t));
            g.beginPath(); g.moveTo(-w, -h); g.lineTo(0, -h - w * 1.6); g.lineTo(0, 0); g.lineTo(-w, 0); g.closePath(); g.fill();
            g.restore();
          }
        }
      }
    },
    pre: {
      1(g, R, C) {
        // stalagmites rising off the first ridge
        const rng = mulberry32(2121), col = mixHex(R.hills[0], '#03141a', 0.3);
        g.fillStyle = col;
        for (let x = C.x0 + rng() * 40; x < C.x1; x += 40 + rng() * 120) {
          const by = C.ridgeY(0, x) + 14, h = 40 + rng() * 120, w = h * (0.14 + rng() * 0.08);
          g.beginPath(); g.moveTo(x - w, by); g.quadraticCurveTo(x - w * 0.3, by - h * 0.6, x, by - h); g.quadraticCurveTo(x + w * 0.3, by - h * 0.6, x + w, by); g.closePath(); g.fill();
        }
      },
    },
    post: {
      2(g, R, C) {
        // small bright crystal sprouts on the nearest ledge
        const rng = mulberry32(2222);
        for (let x = C.x0 + rng() * 80; x < C.x1; x += 110 + rng() * 200) {
          const y = C.ridgeY(2, x) + 4;
          glow(g, x, y - 12, 40, R.tint, 0.35);
          for (let k = 0; k < 4; k++) {
            const h = 14 + rng() * 22, w = 3 + rng() * 3, a = (k - 1.5) * 0.35;
            g.save(); g.translate(x + (k - 1.5) * 6, y); g.rotate(a);
            g.fillStyle = mixHex(R.tint, '#ffffff', 0.25);
            g.beginPath(); g.moveTo(-w, 0); g.lineTo(-w, -h); g.lineTo(0, -h - w * 1.8); g.lineTo(w, -h); g.lineTo(w, 0); g.closePath(); g.fill();
            g.restore();
          }
        }
      },
    },
    front(g, R, C) {
      // the ceiling: a ragged rock lip across the top with hanging stalactites
      const col = mixHex(R.sky[0], '#000000', 0.35), rng = mulberry32(2323);
      g.fillStyle = col;
      fillFn(g, C.x0, C.x1, C.y0 - 10, x => H * 0.03 + Math.sin(x * 0.006 + 1) * 26 + Math.sin(x * 0.021) * 10, 8);
      for (let x = C.x0; x < C.x1; x += 18 + rng() * 50) {
        const top = H * 0.03 + Math.sin(x * 0.006 + 1) * 26 + Math.sin(x * 0.021) * 10 - 2, h = 20 + Math.pow(rng(), 2) * 130, w = 5 + h * 0.12;
        g.beginPath(); g.moveTo(x - w, top); g.quadraticCurveTo(x - w * 0.2, top + h * 0.6, x, top + h); g.quadraticCurveTo(x + w * 0.2, top + h * 0.6, x + w, top); g.closePath(); g.fill();
        if (rng() < 0.15) glow(g, x, top + h, 12, R.tint, 0.5);
      }
      // the two holes the light comes through
      for (const hx of [W * 0.3, W * 0.76]) glow(g, hx, H * 0.02, 70, '#e8fffa', 0.6);
    },
  };

  /* Bone Dunes: sharp-crested dunes with lit and shadowed faces, the half-buried skeleton of a colossal king, far obelisks */
  S.dunes = {
    shape(li, x, ridgeY) {
      // asymmetric dunes: a long windward slope and a steep slip face, sharp at the crest
      const base = H * (0.55 + li * 0.13), period = 520 - li * 90, amp = 70 - li * 14;
      const u = ((x + li * 211) / period) % 1, saw = u < 0.78 ? u / 0.78 : 1 - (u - 0.78) / 0.22;
      return base - Math.pow(saw, 1.4) * amp - Math.sin(x * 0.0021 + li) * 26;
    },
    sky(g, R, C) {
      // thin heat-bands across the low sky and a few wisps
      for (let k = 0; k < 6; k++) {
        const y = H * (0.36 + k * 0.035);
        const gr = g.createLinearGradient(0, y - 6, 0, y + 6);
        gr.addColorStop(0, rgba(R.sun, 0)); gr.addColorStop(0.5, rgba(R.sun, 0.07)); gr.addColorStop(1, rgba(R.sun, 0));
        g.fillStyle = gr; g.fillRect(C.x0, y - 6, C.x1 - C.x0, 12);
      }
      const rng = C.rng;
      g.strokeStyle = rgba('#fff0e0', 0.22); g.lineCap = 'round';
      for (let k = 0; k < 7; k++) {
        const x = lerp(C.x0, C.x1, rng()), y = H * (0.08 + rng() * 0.22), L = 140 + rng() * 260;
        g.lineWidth = 3 + rng() * 6;
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + L / 2, y - 8, x + L, y + 4); g.stroke();
      }
      rays(g, C.sx, C.sy, R.sun, C, { n: 14, len: 800, a0: 0, a1: TAU, alpha: 0.045, w: 0.05 });
      sigil(g, R, C, 92, 0.7);
    },
    back(g, R, C) {
      // far obelisks and a stepped pyramid in the haze
      const col = fogOf(R, mixHex(R.hills[0], R.sky[2], 0.4), 0.35), base = H * 0.58;
      g.fillStyle = col;
      const px = W * 0.2;
      for (let k = 0; k < 6; k++) g.fillRect(px - 150 + k * 25, base - (k + 1) * 26, 300 - k * 50, 27);
      for (const [ox, h] of [[W * 0.44, 150], [W * 0.49, 110], [W * 0.92, 170]]) {
        g.beginPath(); g.moveTo(ox - 12, base); g.lineTo(ox - 8, base - h); g.lineTo(ox, base - h - 14); g.lineTo(ox + 8, base - h); g.lineTo(ox + 12, base); g.closePath(); g.fill();
      }
    },
    pre: {
      1(g, R, C) {
        // the buried king: a vast spine curving out of the dune, ribs arching, the skull resting on its jaw
        const bone = mixHex('#efe2c4', R.hills[0], 0.38), dark = mixHex(bone, R.hills[1], 0.5);
        const sx0 = W * 0.6, by = C.ridgeY(0, sx0) + 40;
        g.lineCap = 'round';
        const spine = t => [sx0 + t * 520, by - Math.sin(t * Math.PI) * 120 - t * 10];
        g.strokeStyle = bone; g.lineWidth = 12;
        g.beginPath(); for (let k = 0; k <= 20; k++) { const [x, y] = spine(k / 20); k ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
        for (let k = 1; k < 11; k++) {
          const t = k / 11, [x, y] = spine(t), L = 150 * Math.sin(t * Math.PI) + 40;
          for (const s of [-1, 1]) {
            g.strokeStyle = s < 0 ? dark : bone; g.lineWidth = 7 - t * 3;
            g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + s * L * 0.6, y - L * 0.1, x + s * L * 0.7, y + L * 0.6, x + s * L * 0.25, y + L * 0.95); g.stroke();
          }
        }
        // skull
        const kx = sx0 - 70, ky = by - 30;
        g.fillStyle = bone;
        g.beginPath(); g.ellipse(kx, ky - 40, 62, 50, -0.2, 0, TAU); g.fill();
        g.beginPath(); g.moveTo(kx - 60, ky - 30); g.lineTo(kx - 110, ky + 4); g.lineTo(kx - 40, ky + 20); g.closePath(); g.fill();
        g.fillStyle = dark;
        g.beginPath(); g.ellipse(kx - 22, ky - 46, 14, 17, -0.2, 0, TAU); g.fill();
        g.beginPath(); g.ellipse(kx - 78, ky - 4, 5, 8, 0.4, 0, TAU); g.fill();
        // horns of a crown
        g.fillStyle = bone;
        for (const a of [-0.9, -0.5, -0.1]) { g.beginPath(); g.moveTo(kx + Math.cos(a - Math.PI / 2) * 50, ky - 40 + Math.sin(a - Math.PI / 2) * 44); g.lineTo(kx + Math.cos(a - Math.PI / 2) * 90, ky - 40 + Math.sin(a - Math.PI / 2) * 84); g.lineTo(kx + Math.cos(a - Math.PI / 2 + 0.12) * 50, ky - 40 + Math.sin(a - Math.PI / 2 + 0.12) * 44); g.closePath(); g.fill(); }
      },
    },
    shadeRidges: true,
  };

  /* Sky Sanctum: above a sea of cloud; floating spires with golden domes, a haloed sun, long golden rays */
  S.citadel = {
    shape(li, x, ridgeY) {
      // the cloud sea: billowing scalloped tops
      const base = H * (0.55 + li * 0.13), amp = 60 - li * 12;
      const n = Math.sin(x * 0.0021 + li * 2) * 0.6 + Math.sin(x * 0.0053 + li) * 0.4;
      return base - n * amp - Math.abs(Math.sin(x * (0.018 - li * 0.003) + li)) * (26 - li * 5);
    },
    sky(g, R, C) {
      stars(g, C, 140, H * 0.4, '#fff6e6', 0.04);
      rays(g, C.sx, C.sy, R.sun, C, { n: 18, len: 1200, a0: 0, a1: TAU, alpha: 0.06, w: 0.035 });
      // halo rings
      g.save(); g.globalCompositeOperation = 'lighter';
      for (const [rr, a, lw] of [[90, 0.3, 2], [140, 0.18, 1.5], [210, 0.1, 1.2], [300, 0.06, 1]]) { g.strokeStyle = rgba(R.tint, a); g.lineWidth = lw; g.beginPath(); g.arc(C.sx, C.sy, rr, 0, TAU); g.stroke(); }
      g.restore();
      cloudBank(g, C, C.x0, C.x1, H * 0.34, 46, mixHex(R.sky[1], R.sky[2], 0.3), R.sun, 0.5, 1.3);
    },
    back(g, R, C) {
      const rng = mulberry32(3030);
      const spire = (x, by, s, t) => {
        const col = mixHex(mixHex(R.hills[0], '#ffffff', 0.15), R.sky[1], t), gold = mixHex(R.tint, R.sky[1], t * 0.8);
        g.fillStyle = col;
        // floating rock root
        g.beginPath(); g.moveTo(x - 90 * s, by); g.lineTo(x + 90 * s, by); g.lineTo(x + 30 * s, by + 70 * s); g.lineTo(x, by + 120 * s); g.lineTo(x - 40 * s, by + 60 * s); g.closePath(); g.fill();
        // towers: a central spire and two flanking
        for (const [ox, h, w] of [[-50, 140, 22], [0, 240, 32], [50, 160, 22]]) {
          const tx = x + ox * s, th = h * s, tw = w * s;
          g.fillStyle = col; g.fillRect(tx - tw / 2, by - th, tw, th);
          g.fillStyle = gold;
          g.beginPath(); g.arc(tx, by - th, tw * 0.62, Math.PI, TAU); g.fill();
          g.fillRect(tx - 1.2 * s, by - th - tw * 0.62 - 26 * s, 2.4 * s, 26 * s);
          g.fillStyle = rgba(R.tint, 0.85 * (1 - t));
          for (let k = 1; k < 4; k++) g.fillRect(tx - 2 * s, by - th + k * th / 4, 4 * s, 7 * s);
        }
        glow(g, x, by - 120 * s, 160 * s, R.tint, 0.15 * (1 - t));
      };
      spire(W * 0.14, H * 0.48, 0.7, 0.55);
      spire(W * 0.86, H * 0.42, 0.9, 0.4);
      spire(W * 0.68, H * 0.52, 0.5, 0.65);
      spire(W * 0.32, H * 0.36, 0.45, 0.7);
      // drifting stepping stones between them
      g.fillStyle = mixHex(R.hills[0], R.sky[1], 0.5);
      for (let i = 0; i < 8; i++) { const x = lerp(C.x0, C.x1, rng()), y = H * (0.25 + rng() * 0.25), s = 8 + rng() * 14; g.beginPath(); g.moveTo(x - s * 2, y); g.lineTo(x + s * 2, y); g.lineTo(x, y + s * 2); g.closePath(); g.fill(); }
    },
  };

  return S;
})();
