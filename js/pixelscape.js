'use strict';
/* =========================================================================
   Pixelscape: every realm's backdrop is painted pixel by pixel.

   Nothing here draws a vector shape. Each art pixel (PX world units square)
   is evaluated by functions: terrain heightfields lit per pixel from the
   realm's light, noise clouds lit toward the sun, sphere-shaded moons with
   craters, god rays, auroras and nebulae, atmospheric fog by depth. The
   finished image is then reduced to a limited palette (median cut) with
   ordered Bayer dithering, which gives the hard pixel edges and dithered
   gradients of hand-made pixel art. The result is a small canvas that the
   game scales up with smoothing off.
   ========================================================================= */
const Pixelscape = (() => {
  let PX = 4;                   // world units per art pixel (set per render to match the screen's pixel grid)
  const COLORS = 56;            // palette size after quantizing

  /* ------------------------------------------------------------ colour */
  const C = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const sat = t => (t < 0 ? 0 : t > 1 ? 1 : t);
  const smooth = (a, b, t) => { const u = sat((t - a) / (b - a)); return u * u * (3 - 2 * u); };

  /* ------------------------------------------------------------ noise */
  function hash(i, s) {
    let h = Math.imul(i | 0, 374761393) ^ Math.imul(s | 0, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  const hash2 = (i, j, s) => hash(Math.imul(i | 0, 73856093) ^ Math.imul(j | 0, 19349663), s);
  const sm = t => t * t * (3 - 2 * t);
  function n1(x, s) { const i = Math.floor(x), f = x - i; return hash(i, s) + (hash(i + 1, s) - hash(i, s)) * sm(f); }
  function n2(x, y, s) {
    const i = Math.floor(x), j = Math.floor(y), fx = sm(x - i), fy = sm(y - j);
    const a = hash2(i, j, s), b = hash2(i + 1, j, s), c = hash2(i, j + 1, s), d = hash2(i + 1, j + 1, s);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }
  function fbm1(x, s, o = 4) { let v = 0, a = 0.5, t = 0; for (let k = 0; k < o; k++) { v += n1(x, s + k * 31) * a; t += a; x *= 2.03; a *= 0.5; } return v / t; }
  function fbm2(x, y, s, o = 4) { let v = 0, a = 0.5, t = 0; for (let k = 0; k < o; k++) { v += n2(x, y, s + k * 31) * a; t += a; x *= 2.03; y *= 2.03; a *= 0.5; } return v / t; }
  function ridged1(x, s, o = 5) { let v = 0, a = 0.5, t = 0; for (let k = 0; k < o; k++) { const r = 1 - Math.abs(n1(x, s + k * 17) * 2 - 1); v += r * r * a; t += a; x *= 2.1; a *= 0.5; } return v / t; }

  /* ------------------------------------------------------------ canvas */
  function surface(w, h, x0, y0) {
    const R = new Float32Array(w * h), G = new Float32Array(w * h), B = new Float32Array(w * h);
    const S = {
      w, h, x0, y0, R, G, B, tag: new Uint8Array(w * h),   // tag: animated pixels (1 star, 2 lava, 3 water glint, 4 crystal)
      X: i => x0 + (i + 0.5) * PX, Y: j => y0 + (j + 0.5) * PX,
      I: x => Math.floor((x - x0) / PX), J: y => Math.floor((y - y0) / PX),
      put(i, j, c, a = 1) {
        if (i < 0 || j < 0 || i >= w || j >= h || a <= 0) return;
        const k = j * w + i;
        if (a >= 1) { R[k] = c[0]; G[k] = c[1]; B[k] = c[2]; return; }
        R[k] += (c[0] - R[k]) * a; G[k] += (c[1] - G[k]) * a; B[k] += (c[2] - B[k]) * a;
      },
      add(i, j, c, a) {
        if (i < 0 || j < 0 || i >= w || j >= h || a <= 0) return;
        const k = j * w + i; R[k] += c[0] * a; G[k] += c[1] * a; B[k] += c[2] * a;
      },
      get(i, j) { i = Math.max(0, Math.min(w - 1, i)); j = Math.max(0, Math.min(h - 1, j)); const k = j * w + i; return [R[k], G[k], B[k]]; },
      // world-space helpers
      putW(x, y, c, a) { S.put(S.I(x), S.J(y), c, a); },
      addW(x, y, c, a) { S.add(S.I(x), S.J(y), c, a); },
    };
    return S;
  }
  // every pixel in a world-space box, as (i, j, x, y)
  function each(S, bx0, by0, bx1, by1, fn) {
    const i0 = Math.max(0, S.I(bx0)), i1 = Math.min(S.w - 1, S.I(bx1)), j0 = Math.max(0, S.J(by0)), j1 = Math.min(S.h - 1, S.J(by1));
    for (let j = j0; j <= j1; j++) { const y = S.Y(j); for (let i = i0; i <= i1; i++) fn(i, j, S.X(i), y); }
  }
  const all = (S, fn) => each(S, S.x0, S.y0, S.x0 + S.w * PX, S.y0 + S.h * PX, fn);
  // a pixel line of a given thickness (in art pixels), for branches, kelp, ribs, rain, bolts
  function line(S, ax, ay, bx, by, c, th = 1, a = 1, add = false) {
    const n = Math.ceil(Math.hypot(bx - ax, by - ay) / (PX * 0.5)) + 1;
    const r = (th - 1) / 2;
    for (let k = 0; k <= n; k++) {
      const t = k / n, i = S.I(ax + (bx - ax) * t), j = S.J(ay + (by - ay) * t);
      for (let dj = -Math.floor(r); dj <= Math.ceil(r); dj++) for (let di = -Math.floor(r); di <= Math.ceil(r); di++) {
        if (di * di + dj * dj > r * r + 0.5) continue;
        add ? S.add(i + di, j + dj, c, a) : S.put(i + di, j + dj, c, a);
      }
    }
  }

  /* ------------------------------------------------------------ primitives */
  function sky(S, stops, yTop, yBot) {
    all(S, (i, j, x, y) => {
      const t = sat((y - yTop) / (yBot - yTop));
      let k = 0; while (k < stops.length - 2 && t > stops[k + 1][0]) k++;
      const [ta, ca] = stops[k], [tb, cb] = stops[k + 1];
      S.put(i, j, mix(ca, cb, sat((t - ta) / (tb - ta))));
    });
  }
  function glow(S, x, y, r, c, a, pow = 2) {
    each(S, x - r, y - r, x + r, y + r, (i, j, px, py) => {
      const d = Math.hypot(px - x, py - y) / r;
      if (d < 1) S.add(i, j, c, a * Math.pow(1 - d, pow));
    });
  }
  function stars(S, density, yMax, seed, tint = [255, 255, 255]) {
    all(S, (i, j, x, y) => {
      if (y > yMax) return;
      const h = hash2(i, j, seed), fade = 1 - sat((y - S.y0) / (yMax - S.y0));
      if (h < density * fade) {
        const b = 0.35 + hash2(i, j, seed + 1) * 0.65;
        S.put(i, j, mix(S.get(i, j), tint, b));
        S.tag[j * S.w + i] = 1;
        if (h < density * fade * 0.05) {   // a bright one with a cross
          for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) S.put(i + di, j + dj, mix(S.get(i + di, j + dj), tint, 0.45));
        }
      }
    });
  }
  // a lit sphere: the light comes from (lx, ly); craters are dents in a noise field
  function moon(S, x, y, r, lit, dark, lx, ly, seed, craters = true) {
    each(S, x - r, y - r, x + r, y + r, (i, j, px, py) => {
      const dx = (px - x) / r, dy = (py - y) / r, d2 = dx * dx + dy * dy;
      if (d2 > 1) return;
      const nz = Math.sqrt(1 - d2);
      let l = sat(dx * lx + dy * ly + nz * 0.55);
      if (craters) { const c = fbm2(dx * 3 + 7, dy * 3 + 3, seed, 3); l *= c > 0.56 ? 0.7 : c > 0.5 ? 0.86 : 1; }
      S.put(i, j, mix(dark, lit, l));
    });
  }
  function disc(S, x, y, r, c, rim) {
    each(S, x - r, y - r, x + r, y + r, (i, j, px, py) => {
      const d = Math.hypot(px - x, py - y);
      if (d <= r) S.put(i, j, rim && d > r - PX * 1.2 ? rim : c);
    });
  }
  // god rays: a fan of light from (sx, sy) broken up by angular noise, fading with distance
  function rays(S, sx, sy, c, strength, reach, scale = 14, a0 = -Math.PI, a1 = Math.PI, seed = 5) {
    all(S, (i, j, x, y) => {
      const ang = Math.atan2(y - sy, x - sx);
      if (ang < a0 || ang > a1) return;
      const n = n1(ang * scale + 10, seed) * 0.7 + n1(ang * scale * 2.7, seed + 9) * 0.3;
      const band = smooth(0.48, 0.72, n);
      const d = Math.hypot(x - sx, y - sy);
      S.add(i, j, c, strength * band * Math.exp(-d / reach));
    });
  }
  // noise clouds in a band, lit on the side facing (lx, ly)
  function clouds(S, o) {
    const { y0, y1, scale = 0.004, stretch = 2.4, cover = 0.5, col, shade, lit, lx = 0, ly = -1, seed = 3, alpha = 1, off = 10 } = o;
    const mid = (y0 + y1) / 2, half = (y1 - y0) / 2;
    const dens = (x, y) => {
      const env = 1 - Math.pow(Math.abs(y - mid) / half, 2);
      return fbm2(x * scale, y * scale * stretch, seed, 5) + env * 0.35 - (1 - cover) * 0.9 - 0.12;
    };
    each(S, S.x0, y0, S.x0 + S.w * PX, y1, (i, j, x, y) => {
      const d = dens(x, y);
      if (d <= 0) return;
      const dl = dens(x + lx * off, y + ly * off);
      const light = sat(0.5 + (d - dl) * 6);
      let c = mix(shade, col, light);
      if (lit && light > 0.72) c = mix(c, lit, (light - 0.72) * 2.4);
      S.put(i, j, c, alpha * smooth(0, 0.08, d));
    });
  }
  /* land: everything under surf(x) is ground, lit per pixel.
     Faces are found by sampling the slope a little up-slope of the pixel (toward the crest that made
     it), so a peak splits into a lit face and a shadow face instead of vertical stripes. */
  function land(S, surf, o) {
    const { top, mid: midC, low, sunX, facet = 0.55, tex = 0.08, rim, rimW = 1.5, fog, fogT = 0, depth = 260, snow, litK = 2.4, shadow = 0.62, seed = 11, yMax, fade = [50, 150] } = o;
    const yEnd = yMax != null ? yMax : S.y0 + S.h * PX;
    for (let i = 0; i < S.w; i++) {
      const x = S.X(i), sy = surf(x);
      const L = sunX > x ? 1 : -1;
      for (let j = Math.max(0, S.J(sy)); j < S.h; j++) {
        const y = S.Y(j);
        if (y < sy || y > yEnd) continue;
        const d = y - sy;
        const xs = x + L * Math.min(d, 90) * facet;
        const sl = (surf(xs + PX * 5) - surf(xs - PX * 5)) / (10 * PX);
        let lit = Math.max(-1, Math.min(1, sl * L * litK));
        lit = lit > 0.35 ? 1 : lit > -0.15 ? 0.2 : lit > -0.5 ? -0.5 : -1;          // banded, like hand-shaded pixel art
        lit = lit + (0.2 - lit) * smooth(fade[0], fade[1], d);                                   // faces soften with depth into the ground
        const t = sat(d / depth);
        let c = t < 0.5 ? mix(top, midC, t * 2) : mix(midC, low, (t - 0.5) * 2);
        c = mul(c, lit >= 0 ? 1 + lit * 0.22 : 1 + lit * (1 - shadow));
        if (tex) c = mul(c, 1 + (fbm2(x * 0.03, y * 0.03, seed, 3) - 0.5) * tex * 2);
        if (snow && sy < snow.line + (n1(x * 0.02, seed) - 0.5) * 60 && d < snow.depth * (0.5 + n1(x * 0.05, seed + 3))) c = lit >= -0.1 ? snow.col : snow.shade;
        if (rim && d < rimW * PX && lit > -0.2) c = mix(c, rim, 0.75);
        if (fog) c = mix(c, fog, fogT * (0.75 + 0.25 * t));
        S.put(i, j, c);
      }
    }
  }
  // pine forest rooted on surf(x)
  function pines(S, surf, o) {
    const { cell = 26, density = 0.7, hMin = 40, hMax = 90, col, lit, snow, sunX, seed = 21, yOff = 6, fog, fogT = 0 } = o;
    const c0 = Math.floor(S.x0 / cell) - 1, c1 = Math.ceil((S.x0 + S.w * PX) / cell) + 1;
    // snow on a pine sits on the tops of its branch shelves: a lit cap where open air is just above,
    // a cooler shade on the far side, clumps that hang past the shelf tips, and a dark underside line
    const snowShade = snow && mix(snow, [96, 118, 170], 0.45), under = mul(col, 0.7);
    for (let c = c0; c <= c1; c++) {
      if (hash(c, seed) > density) continue;
      const cx = (c + 0.2 + hash(c, seed + 1) * 0.6) * cell, base = surf(cx) + yOff, th = hMin + (hMax - hMin) * hash(c, seed + 2);
      const L = sunX > cx ? 1 : -1;
      const tiers = 4 + Math.floor(hash(c, seed + 3) * 2);
      const halfW = y => {
        const rel = (base - y) / th;
        if (rel < 0 || rel > 1) return -1;
        if (rel < 0.08) return th * 0.04;
        const tier = (rel * tiers) % 1;
        return th * 0.36 * (1 - rel * 0.9) * (0.58 + 0.42 * (1 - tier));
      };
      each(S, cx - th * 0.42, base - th - PX * 2, cx + th * 0.42, base, (i, j, x, y) => {
        const rel = (base - y) / th, w = halfW(y), dx = x - cx, ax = Math.abs(dx);
        if (w < 0 || ax > w) return;
        let k = Math.sign(dx) === L ? lit : col;
        if (snow && rel >= 0.1) {
          // snow lies in lumps on top of each shelf, inside the silhouette: the outermost pixel stays dark,
          // so the tree keeps a clean outline against the snowfield behind it
          const tier = (rel * tiers) % 1;
          const inset = ax <= w - PX * 0.9;
          if (rel > 0.9 && inset) k = snow;
          else if (inset && tier > 0.16 && tier < 0.5 && ax > w * (0.15 + tier * 0.5)) k = Math.sign(dx) === L ? snow : snowShade;
          else if (tier <= 0.16 && ax > w * 0.3) k = under;           // the dark underside of each shelf
        }
        if (fog) k = mix(k, fog, fogT);
        S.put(i, j, k);
      });
      // clumps drooping past the shelf tips
      if (snow) for (let t = 1; t < tiers; t++) {
        const y = base - th * (t / tiers) + PX, w = halfW(y + PX);
        if (w <= 0) continue;
        for (const sd of [-1, 1]) {
          if (hash(c * 7 + t, seed + sd + 9) > 0.7) continue;
          const x = cx + sd * (w + PX * 0.5);
          let k = sd === L ? snow : snowShade;
          if (fog) k = mix(k, fog, fogT);
          each(S, x - PX, y - PX, x + PX, y + PX * (1 + hash(c, t + sd) * 1.5), (i, j) => S.put(i, j, k));
        }
      }
    }
  }
  // fog: soft banks that thicken and thin along the band
  function mist(S, y, h, c, a, seed = 4) {
    each(S, S.x0, y - h, S.x0 + S.w * PX, y + h, (i, j, x, py) => {
      const v = 1 - Math.abs(py - y) / h;
      if (v <= 0) return;
      S.put(i, j, c, a * v * v * (0.45 + 0.55 * fbm2(x * 0.004, py * 0.012, seed, 3)));
    });
  }
  // a mirror below yW: the image above, rippled and tinted
  function water(S, yW, tint, k, ripple = 1.5) {
    const jW = S.J(yW);
    for (let j = Math.max(0, jW); j < S.h; j++) {
      const dj = j - jW, src = jW - dj - 1;
      for (let i = 0; i < S.w; i++) {
        const off = Math.round(Math.sin(j * 1.7 + Math.sin(i * 0.11) * 2) * ripple * (1 + dj * 0.04));
        const c = mix(S.get(i + off, src), tint, sat(k + dj * 0.012));
        // a few bright ripple lines catch the light
        const glint = n2(S.X(i) * 0.02, j * 0.9, 77) > 0.8 ? 0.25 : 0;
        S.put(i, j, glint ? mix(c, [255, 255, 255], glint * (1 - dj / 60)) : c);
        if (glint && dj < 60) S.tag[j * S.w + i] = 3;
      }
    }
  }
  // a gnarled tree or root system out of pixel lines
  function branch(S, rng, x, y, len, ang, th, depth, c, o = {}) {
    const ex = x + Math.cos(ang) * len, ey = y + Math.sin(ang) * len;
    const mx = x + Math.cos(ang + (rng() - 0.5) * 0.6) * len * 0.5, my = y + Math.sin(ang + (rng() - 0.5) * 0.6) * len * 0.5;
    line(S, x, y, mx, my, c, Math.max(1, th)); line(S, mx, my, ex, ey, c, Math.max(1, th * 0.85));
    if (o.moss && depth <= 1 && rng() < 0.7) { const ml = 16 + rng() * 40; line(S, ex, ey, ex + 2, ey + ml, o.moss, 1); }
    if (depth <= 0) { o.leaf && o.leaf(ex, ey); return; }
    const n = rng() < 0.35 ? 3 : 2;
    for (let k = 0; k < n; k++) branch(S, rng, ex, ey, len * (0.62 + rng() * 0.2), ang + (k - (n - 1) / 2) * (o.spread || 0.7) + (rng() - 0.5) * 0.4, th * 0.68, depth - 1, c, o);
  }
  function rngOf(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // a solid region with left / right faces lit or shaded toward the light
  function solid(S, bx0, by0, bx1, by1, inside, base, sunX, fog, fogT = 0) {
    each(S, bx0, by0, bx1, by1, (i, j, x, y) => {
      const r = inside(x, y);
      if (!r) return;
      let c = r === 2 ? mul(base, 0.72) : r === 3 ? mul(base, 1.18) : base;
      if (fog) c = mix(c, fog, fogT);
      S.put(i, j, c);
    });
  }

  /* ------------------------------------------------------------ quantize */
  // median cut over the finished image, then ordered (Bayer 4x4) dithering into that palette
  function palette(S, n) {
    const px = [];
    const step = Math.max(3, Math.floor(S.w * S.h / 24000));   // ~24k samples whatever the size
    for (let k = 0; k < S.w * S.h; k += step) px.push([S.R[k], S.G[k], S.B[k]].map(v => Math.max(0, Math.min(255, v || 0))));
    let boxes = [px];
    while (boxes.length < n) {
      let bi = -1, best = -1, ch = 0;
      boxes.forEach((b, i) => {
        if (b.length < 2) return;
        for (let c = 0; c < 3; c++) {
          let lo = 255, hi = 0;
          for (const p of b) { if (p[c] < lo) lo = p[c]; if (p[c] > hi) hi = p[c]; }
          const r = (hi - lo) * Math.sqrt(b.length);
          if (r > best) { best = r; bi = i; ch = c; }
        }
      });
      if (bi < 0) break;
      const b = boxes[bi].sort((p, q) => p[ch] - q[ch]), m = b.length >> 1;
      boxes.splice(bi, 1, b.slice(0, m), b.slice(m));
    }
    return boxes.filter(b => b.length).map(b => { const s = [0, 0, 0]; for (const p of b) { s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; } return s.map(v => v / b.length); });
  }
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function toCanvas(S) {
    const pal = palette(S, COLORS), cache = new Int16Array(1 << 18).fill(-1);   // 6 bits per channel -> palette index
    const cv = document.createElement('canvas'); cv.width = S.w; cv.height = S.h;
    const g = cv.getContext('2d'), img = g.createImageData(S.w, S.h), D = img.data;
    for (let j = 0; j < S.h; j++) for (let i = 0; i < S.w; i++) {
      const k = j * S.w + i, d = (BAYER[(j & 3) * 4 + (i & 3)] / 16 - 0.47) * 13;
      const r = Math.max(0, Math.min(255, (S.R[k] || 0) + d)), gg = Math.max(0, Math.min(255, (S.G[k] || 0) + d)), b = Math.max(0, Math.min(255, (S.B[k] || 0) + d));
      const key = (r >> 2) << 12 | (gg >> 2) << 6 | (b >> 2);
      let pi = cache[key];
      if (pi < 0) {
        let bd = 1e9;
        for (let n = 0; n < pal.length; n++) { const q = pal[n], e = (q[0] - r) ** 2 * 0.9 + (q[1] - gg) ** 2 * 1.2 + (q[2] - b) ** 2 * 0.8; if (e < bd) { bd = e; pi = n; } }
        cache[key] = pi;
      }
      const p = pal[pi];
      D[k * 4] = p[0]; D[k * 4 + 1] = p[1]; D[k * 4 + 2] = p[2]; D[k * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return cv;
  }

  /* ------------------------------------------------------------ the realms */
  const SC = {};

  /* Lantern Grove: dusk. A warm sun low on the right, god rays through cloud, layered hills,
     colossal trees with chunky cauliflower crowns of sphere-lit lobes, a pagoda on the far crest. */
  SC.verdant = (S, R, k) => {
    const sun = C(R.sun), sx = W * R.sunPos[0], sy = H * R.sunPos[1];
    sky(S, [[0, C('#141c38')], [0.35, C('#3a4a7a')], [0.62, C('#c48a7a')], [0.8, C('#f0c08a')], [1, C('#f6d6a0')]], S.y0, H * 0.62);
    stars(S, 0.006, H * 0.3, 3, [255, 240, 220]);
    glow(S, sx, sy, 700, [255, 180, 120], 0.35, 2.2);
    glow(S, sx, sy, 160, sun, 0.6);
    disc(S, sx, sy, 34, C('#fff2d0'));
    clouds(S, { y0: H * 0.18, y1: H * 0.42, scale: 0.0032, cover: 0.42, col: C('#f6b890'), shade: C('#6a5a8a'), lit: C('#fff0d0'), lx: 1, ly: -0.4, seed: 8 });
    rays(S, sx, sy, [255, 210, 150], 0.22, 700, 18, Math.PI * 0.35, Math.PI * 1.05, 6);
    const far = x => H * 0.52 - fbm1(x * 0.003, 4) * 90;
    land(S, far, { top: C('#8a8aa8'), mid: C('#6e7090'), low: C('#5a5c7c'), sunX: sx, tex: 0.03, fog: C('#c8a8a0'), fogT: 0.45, rim: C('#ffd8b0'), seed: 4 });
    // the pagoda on the far crest
    const px = W * 0.24, pb = far(px);
    solid(S, px - 60, pb - 190, px + 60, pb + 4, (x, y) => {
      const h = pb - y;
      if (h < 0) return 0;
      if (h > 150) return Math.abs(x - px) < 2 ? 1 : 0;                    // spire
      const tier = Math.floor(h / 36), f = (h % 36) / 36, w = 34 - tier * 6;
      const eave = f > 0.78 ? w + 12 - (1 - f) * 20 : w * 0.7;
      return Math.abs(x - px) < eave ? (x > px ? 3 : 1) : 0;
    }, C('#4a4a68'), sx, C('#c8a8a0'), 0.3);
    glow(S, px, pb - 70, 46, [255, 200, 120], 0.35);
    const mid = x => H * 0.62 - fbm1(x * 0.0042, 9) * 80;
    // colossal trees standing behind the middle hills
    const rng = rngOf(91), trees = [];
    for (let x = S.x0 + 80; x < S.x0 + S.w * PX; x += 330 + rng() * 260) if (Math.abs(x - sx) > 160) trees.push([x, mid(x) + 20, 240 + rng() * 80]);
    // trees drawn as chunky pixel sprites (twice the scene's art pixel): a straight dark trunk and a
    // cauliflower crown of overlapping round lobes, each shaded as a lit sphere in four dithered greens
    const G = PX * 2, sn = v => (Math.floor(v / G) + 0.5) * G;
    const LEAF = [C('#1a3530'), C('#24493a'), C('#2f6044'), C('#45804e'), C('#6aa25c')], LOUT = C('#14262a');
    const bark = C('#1c2830'), barkLit = C('#33434a');
    for (const [tx, tb, th] of trees) {
      const lx = sx > tx ? 1 : -1, trng = rngOf(Math.floor(tx));
      const cy = tb - th - 30, CR = 128 + trng() * 26;
      // lobes: a broad base row, a middle row, a top row and a crown; z pushes front lobes forward
      const lobes = [];
      const row = (n, yo, rr, spread, z) => { for (let q = 0; q < n; q++) { const u = n === 1 ? 0 : q / (n - 1) - 0.5; lobes.push({ x: tx + u * spread * CR + (trng() - 0.5) * 18, y: cy + yo * CR + (trng() - 0.5) * 14, r: rr * CR * (0.85 + trng() * 0.3), z: z + trng() * 0.15 }); } };
      row(4, 0.32, 0.42, 1.55, 0.1); row(4, 0.0, 0.46, 1.35, 0.3); row(3, -0.34, 0.42, 1.0, 0.45); row(1, -0.6, 0.36, 0, 0.55);
      lobes.push({ x: tx, y: cy + 0.05 * CR, r: 0.6 * CR, z: 0.6 });
      // trunk, with a lit strip on the sun side and a root flare
      each(S, tx - 34, cy, tx + 34, tb, (i, j, x, y) => {
        const xs = sn(x), ys = sn(y), u = (tb - ys) / (tb - cy), w = 19 - u * 5 + (u < 0.1 ? (0.1 - u) * 120 : 0);
        if (Math.abs(xs - tx) > w) return;
        S.put(i, j, (xs - tx) * lx > w * 0.35 ? barkLit : bark);
      });
      const Lx = lx * 0.55, Ly = -0.62, Lz = 0.56;
      each(S, tx - CR * 1.4, cy - CR * 1.05, tx + CR * 1.4, cy + CR * 0.85, (i, j, x, y) => {
        const xs = sn(x), ys = sn(y);
        let best = null, bz = -1e9, outline = false;
        for (const L of lobes) {
          const wob = 1 + (fbm2(Math.atan2(ys - L.y, xs - L.x) * 1.6 + L.x * 0.01, L.y * 0.01, 77, 2) - 0.5) * 0.22;
          const dx = (xs - L.x) / (L.r * wob), dy = (ys - L.y) / (L.r * wob), d2 = dx * dx + dy * dy;
          if (d2 >= 1) { if (d2 < (1 + G * 1.6 / L.r) ** 2) outline = true; continue; }
          const nz = Math.sqrt(1 - d2), zz = nz * L.r * 0.012 + L.z;
          if (zz > bz) { bz = zz; best = [dx, dy, nz]; }
        }
        if (!best) { if (outline && ys > cy - CR) S.put(i, j, LOUT); return; }
        const [nx, ny, nz] = best;
        let l = nx * Lx + ny * Ly + nz * Lz;                 // -1..1
        l = l * 0.5 + 0.5 - (ys > cy + CR * 0.35 ? 0.18 : 0); // underside of the crown sits in shade
        l += (fbm2(xs * 0.045, ys * 0.045, 53, 3) - 0.5) * 0.42;   // leaf clusters break up the spheres
        const tq = sat(l) * (LEAF.length - 1) + (BAYER[(gi4(xs) & 3) * 4 + (gi4(ys) & 3)] / 16 - 0.5) * 0.7;
        S.put(i, j, LEAF[Math.max(0, Math.min(LEAF.length - 1, Math.round(tq)))]);
      });
      function gi4(v) { return Math.floor(v / G); }
    }
    land(S, mid, { top: C('#4f7f70'), mid: C('#3c6462'), low: C('#2c4a52'), sunX: sx, tex: 0.06, rim: C('#e8d890'), fog: C('#c8a8a0'), fogT: 0.15, seed: 9 });
    mist(S, H * 0.66, 50, C('#e0b8a0'), 0.35, 5);
    const near = x => H * 0.74 - fbm1(x * 0.005, 13) * 60;
    land(S, near, { top: C('#3c6a58'), mid: C('#2a4a46'), low: C('#1c3038'), sunX: sx, tex: 0.08, rim: C('#c8e090'), seed: 13 });
    // grass blades along the near crest
    for (let i = 0; i < S.w; i++) { const x = S.X(i), y = near(x), h = Math.floor(hash(i, 5) * 4); for (let q = 1; q <= h; q++) S.put(i, S.J(y) - q, C('#4a8a5a')); }
    const nearest = x => H * 0.86 - fbm1(x * 0.006, 15) * 40;
    land(S, nearest, { top: C('#22403a'), mid: C('#18302e'), low: C('#0e1c22'), sunX: sx, tex: 0.08, rim: C('#7aa070'), seed: 15 });
    // fireflies
    for (let q = 0; q < 70; q++) { const x = S.x0 + hash(q, 3) * S.w * PX, y = H * 0.5 + hash(q, 4) * H * 0.4; glow(S, x, y, 10, [255, 220, 120], 0.5); S.putW(x, y, C('#fff0a0')); }
  };

  /* Pyre Steppes: a burning sky and a coarse-grid pixel volcano (winding branching lava veins, patchy ridged
     rock, a dark ash plume from the whole crater rim); dark steppes and a lava river in the valley below. */
  SC.ember = (S, R) => {
    const sx = W * R.sunPos[0], sy = H * R.sunPos[1];
    sky(S, [[0, C('#12060c')], [0.4, C('#4a1420')], [0.75, C('#b8402a')], [1, C('#f08a40')]], S.y0, H * 0.66);
    glow(S, sx, sy, 260, [255, 150, 90], 0.4);
    disc(S, sx, sy, 30, C('#ffc890'));
    clouds(S, { y0: S.y0, y1: H * 0.26, scale: 0.003, cover: 0.62, col: C('#5a2228'), shade: C('#1c0a10'), lit: C('#ff8a4a'), lx: 0, ly: 1, seed: 12 });
    const vx = W * 0.7, vb = H * 0.66, vh = 360, hb = 430, topHalf = 34, yTop = vb - vh;
    const vfar = x => H * 0.6 - ridged1(x * 0.0025, 2, 4) * 200 * (0.4 + 0.6 * smooth(0, 1, 1 - Math.abs(x - W * 0.15) / 700));
    land(S, vfar, { top: C('#6a2a30'), mid: C('#5a2228'), low: C('#4a1a22'), sunX: sx, fog: C('#c85a3a'), fogT: 0.4, tex: 0.04, seed: 2 });
    /* The volcano, drawn like a hand-made pixel sprite on a coarse grid (2x the scene's art pixel, so it reads as
       chunky as the platforms): a broad cone with concave flanks and a narrow summit, a stepped dark outline, rock
       in blotchy brown patches with a few shaded ridges (no radial stripes), an overflowing lava cap round the
       crater, five winding lava veins that branch, swell and pinch with jagged crusted edges, and one wide plume
       of dark ash rising from the whole crater rim, lit orange-grey from below, billowing and fading out. */
    const G = PX * 2, sn = v => (Math.floor(v / G) + 0.5) * G, gi = v => Math.floor(v / G);
    const halfW = t => topHalf + (hb - topHalf) * Math.pow(Math.max(0, t), 1.45);
    const CONE = [C('#2a130f'), C('#3e1f17'), C('#53301f'), C('#673d27'), C('#7e4e31')];
    const LV = { hot: C('#ffd84a'), yel: C('#f8a822'), org: C('#ee661a'), dk: C('#d2441a'), red: C('#a8200e') };
    const OUT = C('#1a0a0a');
    const lightSide = Math.sign(sx - vx) || -1;
    // ---- the ash plume (drawn first: the cone and its lava pool sit over its base)
    let ash = null;
    { const ASH = [C('#1f1819'), C('#2e2324'), C('#40302c'), C('#554038'), C('#6b5244')], GLOWC = C('#8e4a30'), HOTC = C('#b8643a');
      const PH = 300, cxAt = h => vx + h * 0.24 + Math.sin(h * 0.016) * 18;
      const hwAt = h => topHalf * 1.15 + h * 0.95 + (fbm1(h * 0.02, 3, 3) - 0.5) * 40;
      ash = (xs, ys, extra) => {
        const h = yTop - ys;
        if (h < (extra ? -G * 2.5 : -1)) return null;
        const hh = Math.max(0, h), cx = cxAt(hh), hw = hwAt(hh), u = (xs - cx) / hw;
        const e = Math.abs(u) + (fbm2(xs * 0.009, ys * 0.009, 17, 3) - 0.5) * 0.9 * Math.min(1, hh / 50 + 0.25);
        if (e > 1) return null;
        const dens = (1 - smooth(0.5, 1, hh / PH)) * (extra || 1);
        if (BAYER[(gi(ys) & 3) * 4 + (gi(xs) & 3)] / 16 >= dens) return null;     // dithered fade
        const n = fbm2(xs * 0.013 + 3, ys * 0.016, 23, 4);
        let tone = n < 0.42 ? 0 : n < 0.52 ? 1 : n < 0.62 ? 2 : 3;
        if (u * lightSide > 0.45) tone += 1;
        if (e > 0.86 && u * lightSide > 0) tone += 1;
        if (u * lightSide < -0.6) tone -= 1;
        let col = ASH[clamp(tone, 0, 4)];
        if (hh < 80) col = mix(col, GLOWC, (1 - hh / 80) * 0.75);
        if (hh < 22 && Math.abs(u) < 0.6) col = mix(col, HOTC, 0.6);
        return col;
      };
      each(S, vx - 360, Math.max(S.y0, yTop - PH), vx + 440, yTop + 2, (i, j, x, y) => { const c = ash(sn(x), sn(y), 0); if (c) S.put(i, j, c); }); }
    // ---- lava veins: [start r, drift, end t, base width (cells), phase, branches [start t, spread, end t]]
    // [start r, drift, end t, base width (cells), phase, branches [start t, spread, end t], start t]: two pour from the
    // crater, the others break out of cracks part-way down the slope
    const VEINS = [[-0.34, -0.3, 0.9, 1.7, 2, [[0.52, 0.34, 0.8]], 0], [0.3, 0.22, 0.78, 1.3, 4, [], 0],
      [-0.66, 0.1, 0.84, 1.2, 1, [], 0.46], [0.62, -0.12, 0.95, 1.5, 6, [[0.7, 0.3, 0.92]], 0.4], [0.05, 0.06, 0.68, 0.9, 3, [], 0.5]];
    const vr = (V, t) => V[0] + V[1] * t + 0.11 * Math.sin(t * 5.5 + V[4]) + 0.04 * Math.sin(t * 15 + V[4] * 2.3) + (n1(t * 9, V[4] * 13) - 0.5) * 0.14;
    const vw = (V, t, end, k) => V[3] * k * (0.35 + 1.15 * n1(t * 8, V[4] * 7 + k * 3)) * (1 - 0.45 * t / end) * (V[6] ? Math.min(1, (t - V[6]) / 0.06) : 1);
    // the cap's lower edge (in t) per radial column: a smooth lobe plus jagged drips
    const capT = r => { const col = Math.floor((r + 1) * 34), h = hash(col, 91); return 0.2 + 0.06 * Math.cos(r * 2.2) + (h > 0.58 ? (h - 0.58) * 0.4 : 0) + (hash(col >> 1, 92) - 0.5) * 0.03; };
    // the crater rim: crag height per grid column (higher on the left lip), and magma bubbles on the pool
    const BASALT = C('#170b0a');
    const cragH = xs => { const a = Math.abs((xs - vx) / topHalf); if (a <= 0.3 || a >= 1.55) return 0; const p = a < 0.58 ? (a - 0.3) / 0.28 : Math.max(0, 1 - Math.pow((a - 0.58) / 0.97, 1.4));
      return Math.round(topHalf * (0.35 + 0.75 * hash(gi(xs), 301) + 0.5 * hash(gi(xs) >> 1, 303)) * p * (xs < vx ? 1.15 : 0.85) / G) * G; };
    const BUB = [[-8, 1.6], [7, 2.2], [-1, 1.2]];
    const bub = xs => { let m = 0; for (const [ox, r] of BUB) { const d = Math.abs(xs - (vx + ox)) / (r * G); if (d < 1) m = Math.max(m, Math.sqrt(1 - d * d) * r * G); } return m; };
    each(S, vx - hb - 8, yTop - G * 9, vx + hb + 8, vb + 40, (i, j, x, y) => {
      const xs = sn(x), ys = sn(y), t = (ys - yTop) / vh, dx = xs - vx;
      if (t < 0) {   // above the summit line: jagged basalt crags framing the glowing crater, magma welling between
        const k = dx / topHalf, a = Math.abs(k), ch = cragH(xs);
        if (a > 0.3 && a < 1.55 && ys >= yTop - ch) {
          const inner = a < 0.42 + hash(gi(xs), 304) * 0.06;
          const top = ys < yTop - ch + G;
          S.put(i, j, inner ? (top ? C('#c8501e') : C('#6a2210')) : top ? C('#3a1c14') : hash2(gi(xs), gi(ys), 305) < 0.3 ? C('#24110d') : BASALT);
          return;
        }
        if (a < 0.62) {
          const surf = yTop - G * (1.6 + 0.8 * Math.sin(xs * 0.11) + hash(gi(xs), 307)) - bub(xs);
          if (ys >= surf) { S.put(i, j, ys < surf + G ? LV.hot : hash2(gi(xs), gi(ys), 306) < 0.3 ? LV.org : LV.yel); S.tag[j * S.w + i] = 2; }
        }
        return;
      }
      if (t > 1.12) return;
      const hw = halfW(Math.min(t, 1) + Math.max(0, t - 1) * 1.6);
      if (Math.abs(dx) > hw) return;
      if ((hw - Math.abs(dx)) / G < 1) { S.put(i, j, OUT); return; }
      const r = dx / hw, ct = capT(r);
      // the crater wall: dark basalt reaching down into the summit on both sides, so the magma shows only
      // through a ragged notch and the top never reads as a flat cut
      const wallT = (0.05 + 0.09 * hash(gi(xs), 308) + 0.05 * hash(gi(xs) >> 1, 309)) * smooth(0.3, 0.75, Math.abs(r));
      if (t < wallT && Math.abs(r) > 0.34 + 0.08 * hash(gi(ys), 310)) {
        const lip = Math.abs(r) < 0.46;
        S.put(i, j, lip ? C('#7a2c12') : hash2(gi(xs), gi(ys), 305) < 0.3 ? C('#24110d') : BASALT); return;
      }
      if (t < ct) {   // the lava cap
        if (t > ct - 1.1 * G / vh) { S.put(i, j, LV.red); return; }
        const inner = t < ct * 0.5 && Math.abs(r) < 0.75;
        let col = t < 0.035 ? LV.hot : inner ? LV.yel : LV.org;
        if (!inner && hash(Math.floor((r + 1) * 30), 93) < 0.22 && t > ct * 0.45) col = LV.dk;
        S.put(i, j, col); S.tag[j * S.w + i] = 2; return;
      }
      // nearest vein (or branch), in grid cells, against its local width with a jagged edge
      const jag = (hash2(gi(xs), gi(ys), 77) - 0.5) * 1.1;
      let best = 99, bw = 0, bend = 1, bt = 0, bq = 0;
      for (let q = 0; q < VEINS.length; q++) {
        const V = VEINS[q];
        if (t <= V[2] && t >= V[6]) { const d = Math.abs(r - vr(V, t)) * hw / G, w = vw(V, t, V[2], 1); if (d - w < best - bw) { best = d; bw = w; bend = V[2]; bt = t; bq = q; } }
        for (const B of V[5]) {
          if (t < B[0] || t > B[2]) continue;
          const rb = vr(V, B[0]) + B[1] * (t - B[0]) * 1.6 + 0.04 * Math.sin(t * 13 + q), d = Math.abs(r - rb) * hw / G, w = vw(V, t, B[2], 0.6) * (1 - 0.5 * (t - B[0]) / (B[2] - B[0]));
          if (d - w < best - bw) { best = d; bw = w; bend = B[2]; bt = t; bq = q + 10; }
        }
      }
      const edge = best - (bw + jag * 0.6);
      const cooled = bt > bend - 0.1 && hash2(gi(xs), gi(ys) >> 1, 70 + bq) < 0.5;
      if (edge < 0 && !cooled) {
        if (best < bw * 0.42) { S.put(i, j, t < ct + 0.08 ? LV.yel : (hash2(gi(xs), gi(ys), 5) < 0.15 ? LV.yel : LV.org)); S.tag[j * S.w + i] = 5; }
        else if (edge > -0.9) S.put(i, j, LV.red);
        else { S.put(i, j, LV.org); S.tag[j * S.w + i] = 5; }
        return;
      }
      // rock: light from the sun's side with a noisy terminator, blotchy patches, a few shaded ridges
      const rn = r * -lightSide + (fbm2(xs * 0.009, ys * 0.009, 5, 3) - 0.5) * 0.45;
      let tone = rn < -0.45 ? 3 : rn < 0.05 ? 2 : rn < 0.55 ? 1 : 0;
      const pn = fbm2(xs * 0.02, ys * 0.034, 9, 3);
      if (pn > 0.63) tone += 1; else if (pn < 0.37) tone -= 1;
      for (let g = 0; g < 4; g++) {   // ridges: a dark gully with a lit lip beside it
        const gr = -0.7 + g * 0.45 + 0.08 * Math.sin(t * 5 + g * 2) + (n1(t * 6, 40 + g) - 0.5) * 0.08, gd = (r - gr) * hw / G;
        if (t > 0.26 + g * 0.05 && t < 0.97) { if (gd > -0.6 && gd < 0.6) tone -= 1; else if (gd * lightSide < 0 && Math.abs(gd) < 1.6) tone += 1; }
      }
      if (t > 0.9) tone -= 1;                                             // the shadowed foot
      if (edge < 1.6 && t < 0.92) tone += 1;                              // lava light on the crust beside a vein
      if (edge < 0) tone = 0;                                             // a cooled break: dark crust
      S.put(i, j, CONE[clamp(tone, 0, 4)]);
    });
    glow(S, vx, yTop - G * 2, 90, [255, 150, 60], 0.4);
    // smoke rolling over the crags, so the peak blends into the plume
    each(S, vx - topHalf * 2, yTop - G * 14, vx + topHalf * 2.4, yTop + G * 2, (i, j, x, y) => {
      const xs = sn(x), ys = sn(y), h = yTop - ys;
      if (Math.abs(xs - vx) < topHalf * 0.4 && h < G * 4) return;   // keep the magma pool clear
      if (h < cragH(xs) - G) return;   // crag faces stay readable; smoke only laps over their tips
      const c = ash(xs, ys, h < G * 4 ? 0.3 : 0.55); if (c) S.put(i, j, c);
    });
    // bright sparks spitting just over the rim
    for (let q = 0; q < 12; q++) {
      const bx = sn(vx + (hash(q, 311) - 0.5) * topHalf * 2.2), by = sn(yTop - G * (2 + hash(q, 312) * 7));
      S.putW(bx, by, hash(q, 313) < 0.5 ? LV.hot : LV.yel);
    }
    // ejecta: chunky red and orange clots tossed above the vent
    for (let q = 0; q < 10; q++) {
      const bx = sn(vx + (hash(q, 41) - 0.5) * 160), by = sn(yTop - 14 - hash(q, 42) * 90), c = hash(q, 44) < 0.5 ? LV.org : C('#d8301a');
      for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) S.putW(bx - PX / 2 + a * PX, by - PX / 2 + b * PX, c);
    }
    const steppe = x => H * 0.68 - ridged1(x * 0.0025, 19, 3) * 110;
    land(S, steppe, { top: C('#3a1a1e'), mid: C('#2c1418'), low: C('#1e0c10'), sunX: sx, tex: 0.1, rim: C('#ff7a3a'), seed: 19, litK: 3 });
    // the lava river and its glow
    // the lava river: banks that swell and pinch, dark crust floes riding the current, glowing seams
    const river = x => H * 0.79 + Math.sin(x * 0.006) * 10 + (fbm1(x * 0.004, 51) - 0.5) * 18;
    const rw = x => 5 + fbm1(x * 0.009, 53) * 8;
    each(S, S.x0, H * 0.7, S.x0 + S.w * PX, H * 0.86, (i, j, x, y) => {
      const w = rw(x), d = Math.abs(y - river(x)) / w;
      if (d < 1) {
        const fl = fbm2(x * 0.03 - y * 0.02, y * 0.12, 57, 3), heat = 1 - d;
        if (fl > 0.64 && d < 0.6) { S.put(i, j, C('#4a160e')); return; }   // rounded crust floes riding the current
        S.put(i, j, d > 0.85 ? C('#2a0c0a') : d > 0.62 ? C('#d8341a') : d > 0.3 ? C('#ff8a1e') : C('#ffd23a'));
        if (d <= 0.62) S.tag[j * S.w + i] = 2;
      } else if (d < 6) S.add(i, j, [255, 90, 30], 0.4 * (1 - d / 6) ** 1.5);
    });
    const near = x => H * 0.85 - fbm1(x * 0.006, 31) * 50;
    land(S, near, { top: C('#24100e'), mid: C('#180a0c'), low: C('#0c0406'), sunX: sx, tex: 0.1, rim: C('#ff6a2a'), seed: 31 });
    for (let q = 0; q < 140; q++) { const x = S.x0 + hash(q, 7) * S.w * PX, y = S.y0 + hash(q, 8) * H; S.putW(x, y, hash(q, 9) < 0.5 ? C('#ffb060') : C('#ff6a2a')); }
  };

  /* Sunken Shrine: underwater. A rippling bright surface, caustic shafts, a drowned temple with
     its great bell lost in the blue, kelp forests and a coral floor. */
  SC.reef = (S, R) => {
    const sx = W * R.sunPos[0];
    sky(S, [[0, C('#6ad8e0')], [0.18, C('#2a9ab0')], [0.55, C('#0e5070')], [1, C('#06243a')]], S.y0, H);
    // the surface: bright wavering skin with caustic net
    each(S, S.x0, S.y0, S.x0 + S.w * PX, H * 0.12, (i, j, x, y) => {
      const v = Math.abs(Math.sin(x * 0.025 + fbm2(x * 0.01, y * 0.05, 5, 3) * 6)) * Math.abs(Math.sin(y * 0.08 + x * 0.004));
      if (v > 0.7) S.add(i, j, [220, 255, 255], (v - 0.7) * 2.2 * (1 - (y - S.y0) / (H * 0.12 - S.y0)));
    });
    rays(S, sx, S.y0 - 300, [200, 250, 255], 0.3, 900, 40, Math.PI * 0.32, Math.PI * 0.68, 9);
    // the drowned shrine, far off in the blue
    const deep = C('#1a6a84'), tc = W * 0.62, tb = H * 0.6;
    solid(S, tc - 380, tb - 330, tc + 520, tb + 30, (x, y) => {
      const step = tb - y;
      if (step < 0) return 0;
      if (step < 60 && Math.abs(x - tc) < 360 - Math.floor(step / 20) * 30) return 1;         // stepped base
      for (let c = 0; c < 9; c++) {                                                              // the colonnade
        const cx = tc - 270 + c * 67, broken = c === 2 || c === 6 || c === 7, ch = broken ? 80 + hash(c, 3) * 90 : 240;
        if (Math.abs(x - cx) < 13 && step < 60 + ch) return x > cx ? 3 : 2;
        if (Math.abs(x - cx) < 18 && (Math.abs(step - 64) < 5 || (!broken && Math.abs(step - 60 - ch) < 6))) return 1;
      }
      const rx = (x - (tc - 120)) / 200, ry = step - 300;                                       // a slipped pediment
      if (Math.abs(rx) < 1 && ry > -6 && ry < 60 * (1 - Math.abs(rx)) - (x - tc) * 0.06) return 1;
      const gx = tc + 340;                                                                       // the bell gate
      if ((Math.abs(x - gx + 85) < 9 || Math.abs(x - gx - 85) < 9) && step < 320) return 2;
      if (Math.abs(x - gx) < 130 && step > 310 && step < 330 + (1 - Math.abs(x - gx) / 130) * 10) return 3;
      const by = step - 200, bw = 16 + Math.max(0, 70 - by) * 0.4;
      if (by > 0 && by < 70 && Math.abs(x - gx) < bw) return x > gx ? 2 : 3;
      return 0;
    }, deep, sx, C('#2a8aa0'), 0.35);
    glow(S, tc + 340, tb - 240, 100, [140, 230, 255], 0.3);
    mist(S, H * 0.55, 90, C('#2a90a8'), 0.4, 6);
    const kelp = (base, col, colLit, seed, gap) => {
      const rng = rngOf(seed);
      for (let x = S.x0 + rng() * gap; x < S.x0 + S.w * PX; x += gap * (0.5 + rng())) {
        const b = base(x) + 20, h = 120 + rng() * 200, ph = rng() * 6;
        let px = x, py = b;
        for (let t = 0.04; t <= 1; t += 0.04) {
          const nx = x + Math.sin(t * 4 + ph) * 16 * t, ny = b - h * t;
          line(S, px, py, nx, ny, col, 2);
          if (rng() < 0.6) { const s = rng() < 0.5 ? -1 : 1; line(S, nx, ny, nx + s * 14 * (1.2 - t), ny - 6, colLit, 2); }
          px = nx; py = ny;
        }
      }
    };
    const bed1 = x => H * 0.66 - fbm1(x * 0.004, 3) * 70;
    kelp(bed1, C('#155a5a'), C('#2a7a6a'), 241, 120);
    land(S, bed1, { top: C('#2a7a80'), mid: C('#1e5a6a'), low: C('#123e52'), sunX: sx, tex: 0.08, rim: C('#7ae0d8'), fog: C('#1a6a84'), fogT: 0.25, seed: 3 });
    const bed2 = x => H * 0.77 - fbm1(x * 0.005, 5) * 60;
    kelp(bed2, C('#0e4a46'), C('#1e6a56'), 242, 150);
    land(S, bed2, { top: C('#3a8a80'), mid: C('#1e5a60'), low: C('#0c3444'), sunX: sx, tex: 0.1, rim: C('#9ef0e0'), seed: 5 });
    // coral fans and anemones on the near reef
    const rng = rngOf(14);
    for (let x = S.x0 + rng() * 60; x < S.x0 + S.w * PX; x += 70 + rng() * 120) {
      const y = bed2(x) + 6, col = rng() < 0.5 ? C('#ff7aa0') : C('#ffc46a');
      branch(S, rng, x, y, 14 + rng() * 10, -Math.PI / 2, 2, 3, mix(col, C('#1e5a60'), 0.25), { spread: 0.55 });
    }
    const near = x => H * 0.87 - fbm1(x * 0.006, 7) * 40;
    land(S, near, { top: C('#1e5a5a'), mid: C('#123e48'), low: C('#08243a'), sunX: sx, tex: 0.1, rim: C('#7ae0d8'), seed: 7 });
    // a school of fish wheeling far off
    for (let q = 0; q < 60; q++) { const a = q * 0.47, r = 30 + q * 2.4, x = W * 0.22 + Math.cos(a) * r * 1.7, y = H * 0.3 + Math.sin(a) * r * 0.6; S.putW(x, y, C('#0e3a50')); S.putW(x + PX, y, C('#0e3a50')); }
    for (let q = 0; q < 220; q++) S.putW(S.x0 + hash(q, 11) * S.w * PX, S.y0 + hash(q, 12) * H, C('#bff0f0'), 0.6);
  };

  /* Howling Tundra: night under a full aurora; snow-capped peaks lit by the moon, pine forests, snowfields. */
  SC.frost = (S, R) => {
    const sx = W * R.sunPos[0], sy = H * R.sunPos[1];
    sky(S, [[0, C('#060a1e')], [0.45, C('#16245a')], [0.8, C('#3a5a9a')], [1, C('#8ab0e0')]], S.y0, H * 0.62);
    stars(S, 0.0255, H * 0.6, 9);   // 15% fewer than before: the sky twinkles without reading as a blizzard
    // the aurora: curtains hanging from a slow wave, brighter at the hem
    all(S, (i, j, x, y) => {
      for (const [by, col, a, f, ph] of [[H * 0.12, [80, 255, 170], 0.55, 0.0022, 1.1], [H * 0.2, [90, 190, 255], 0.4, 0.003, 3.4], [H * 0.06, [190, 120, 255], 0.3, 0.0018, 5.2]]) {
        const top = by + Math.sin(x * f + ph) * 60 + (fbm1(x * 0.01, ph * 10) - 0.5) * 50;
        const d = y - top;
        if (d < -10 || d > 170) continue;
        const curtain = 0.4 + 0.6 * fbm1(x * 0.06 + ph, 3);
        const v = d < 0 ? 1 + d / 10 : Math.exp(-d / 70);
        S.add(i, j, col, a * v * curtain);
      }
    });
    glow(S, sx, sy, 220, [200, 220, 255], 0.35);
    moon(S, sx, sy, 34, C('#f4f8ff'), C('#5a6a9a'), -0.6, -0.4, 4);
    const peaksF = x => H * 0.6 - ridged1(x * 0.0022, 41, 4) * 340;
    land(S, peaksF, { top: C('#9ab0d8'), mid: C('#6a80b0'), low: C('#4a6090'), sunX: sx, facet: 0.7, litK: 3, shadow: 0.55, tex: 0.04, fog: C('#9ab4e0'), fogT: 0.3, rim: C('#ffffff'), rimW: 1, seed: 41,
      snow: { line: H * 0.47, depth: 120, col: C('#f0f6ff'), shade: C('#9aaedc') } });
    mist(S, H * 0.6, 50, C('#c8d8f4'), 0.5, 8);
    const ridge = x => H * 0.67 - fbm1(x * 0.004, 43) * 80;
    pines(S, ridge, { cell: 18, density: 0.8, hMin: 34, hMax: 70, col: C('#2a3a5a'), lit: C('#3a5078'), snow: C('#dce8ff'), sunX: sx, seed: 44, yOff: 8 });
    land(S, ridge, { top: C('#c8d8f0'), mid: C('#90a8d0'), low: C('#6a84b4'), sunX: sx, tex: 0.04, rim: C('#ffffff'), seed: 43, facet: 0.1, litK: 1.6, fade: [3, 14] });
    const near = x => H * 0.78 - fbm1(x * 0.005, 45) * 60;
    pines(S, near, { cell: 60, density: 0.55, hMin: 70, hMax: 130, col: C('#1a2440'), lit: C('#2a3a5c'), snow: C('#e8f0ff'), sunX: sx, seed: 46, yOff: 10 });
    land(S, near, { top: C('#e8f0ff'), mid: C('#b0c4e4'), low: C('#7a90c0'), sunX: sx, tex: 0.04, rim: C('#ffffff'), seed: 45, facet: 0.1, litK: 1.6, fade: [3, 14] });
    for (let q = 0; q < 160; q++) { const x = S.x0 + hash(q, 2) * S.w * PX, y = near(x) + 4 + hash(q, 3) * 160; S.putW(x, y, C('#ffffff')); }
  };

  /* Thunder Roost: towering storm cells lit from within, a fork of lightning, roost spires crowned with storm crystals, rain curtains. */
  SC.storm = (S, R) => {
    const sx = W * R.sunPos[0], sy = H * R.sunPos[1];
    sky(S, [[0, C('#05060f')], [0.5, C('#151838')], [1, C('#3a3470')]], S.y0, H * 0.7);
    stars(S, 0.008, H * 0.3, 5);
    moon(S, sx, sy, 26, C('#e8e4ff'), C('#3a3a6a'), -0.7, -0.3, 6);
    // two storm cells: noise inside an anvil envelope, flickering light deep inside
    for (const [ax, top, base, w, seed] of [[W * 0.78, H * 0.02, H * 0.5, 420, 13], [W * 0.14, H * 0.1, H * 0.48, 300, 14]]) {
      each(S, ax - w * 1.1, top - 40, ax + w * 1.1, base + 20, (i, j, x, y) => {
        const t = sat((base - y) / (base - top));
        const half = t > 0.78 ? w * (0.55 + (t - 0.78) * 2.6) : w * (0.32 + t * 0.25);
        const n = fbm2(x * 0.005, y * 0.007, seed, 4);
        const edge = 1 - Math.abs(x - ax) / half;
        const dens = edge * 1.1 + n - 0.7 - (t > 0.97 ? (t - 0.97) * 20 : 0);
        if (dens <= 0) return;
        const nl = fbm2((x - 14) * 0.005, (y - 20) * 0.007, seed, 4);
        const lit = sat(0.45 + (n - nl) * 7);
        let c = mix(C('#1a1a3c'), C('#6a64a8'), lit);
        const core = Math.exp(-((x - ax + w * 0.1) ** 2 + (y - (base + top) / 2) ** 2) / (w * w * 0.25));
        c = mix(c, C('#fff6b0'), core * 0.55 * fbm2(x * 0.02, y * 0.02, seed + 5, 2));
        S.put(i, j, c, smooth(0, 0.08, dens));
      });
      // rain hanging under it
      each(S, ax - w * 0.4, base, ax + w * 0.4, H * 0.95, (i, j, x, y) => { if (hash2(i + Math.floor((y - base) * 0.12), 0, seed) < 0.12 && hash2(i, j, seed + 2) < 0.6) S.add(i, j, [150, 150, 220], 0.12 * (1 - (y - base) / (H * 0.5))); });
    }
    // the bolt
    { const rng = rngOf(99); const bolt = (x, y, len, ang, th, dep) => { for (let k = 0; k < 9; k++) { ang += (rng() - 0.5) * 0.7; const nx = x + Math.cos(ang) * len / 9, ny = y + Math.sin(ang) * len / 9; glowLine(nx, ny); line(S, x, y, nx, ny, C('#ffffff'), th); x = nx; y = ny; if (dep > 0 && rng() < 0.25) bolt(x, y, len * 0.4, ang + (rng() - 0.5) * 1.4, 1, dep - 1); } };
      const glowLine = (x, y) => glow(S, x, y, 40, [200, 190, 255], 0.12);
      bolt(W * 0.74, H * 0.48, 300, Math.PI * 0.55, 2, 2); }
    // the roost: tall cracked spires with glowing storm crystals
    const rng = rngOf(606), col = C('#3a3a6e');
    for (let x = S.x0 + 100 + rng() * 120; x < S.x0 + S.w * PX; x += 240 + rng() * 260) {
      const base = H * 0.64, h = 220 + rng() * 200, w = 30 + rng() * 22, lean = (rng() - 0.5) * 40, seed = rng() * 99;
      each(S, x - w - 30, base - h - 40, x + w + 30, base, (i, j, px, py) => {
        const t = (base - py) / h;
        if (t > 1) return;
        const cx = x + lean * t, hw = w * (1 - t * 0.45) + (fbm1(py * 0.05, seed) - 0.5) * 10;
        if (Math.abs(px - cx) > hw) return;
        let c = px > cx + hw * 0.2 ? mul(col, 0.7) : px < cx - hw * 0.6 ? mul(col, 1.25) : col;
        if (fbm2(px * 0.05, py * 0.02, seed, 2) > 0.66) c = mul(c, 0.8);
        S.put(i, j, mix(c, C('#4a4a88'), 0.25));
      });
      const tx = x + lean, ty = base - h;
      glow(S, tx, ty - 16, 60, [255, 240, 120], 0.5);
      each(S, tx - 10, ty - 36, tx + 10, ty, (i, j, px, py) => { if (Math.abs(px - tx) / 8 + Math.abs(py - ty + 18) / 18 < 1) S.put(i, j, px < tx ? C('#fff6b0') : C('#e0c84a')); });
    }
    const r1 = x => H * 0.66 - ridged1(x * 0.003, 51, 3) * 90;
    land(S, r1, { top: C('#3a3a72'), mid: C('#2a2a58'), low: C('#1a1a3c'), sunX: sx, tex: 0.08, rim: C('#b8b0ff'), seed: 51, litK: 3 });
    const r2 = x => H * 0.8 - ridged1(x * 0.004, 53, 3) * 70;
    land(S, r2, { top: C('#262650'), mid: C('#1a1a3a'), low: C('#0c0c20'), sunX: sx, tex: 0.08, rim: C('#9a90e8'), seed: 53, litK: 3 });
    // rain over everything
    all(S, (i, j) => { const k = i + Math.floor(j * 0.35); if (hash(k, 71) < 0.05 && hash2(i, j, 72) < 0.5) S.add(i, j, [160, 160, 230], 0.18); });
  };

  /* Blight Fen: a sickly moon over a dead forest, mossy giants, swamp water that mirrors it all, glowing toadstools. */
  /* Blight Fen: a toxic swamp at dusk. A bruised violet sky over an acid-green horizon, a colossal dead
     tree as the landmark, gnarled acid trees with buttress roots, glowing veins in their bark, clumped
     canopies lit acid-green at the rim, hanging pods that drip, and a luminous acid mire below. */
  SC.mire = (S, R) => {
    const sx = W * R.sunPos[0], sy = H * R.sunPos[1];
    sky(S, [[0, C('#0e0818')], [0.35, C('#2a1a3a')], [0.62, C('#24403a')], [0.85, C('#6a8a3a')], [1, C('#b8d860')]], S.y0, H * 0.62);
    stars(S, 0.005, H * 0.3, 8, [230, 210, 255]);
    glow(S, sx, sy, 360, [190, 255, 120], 0.3);
    moon(S, sx, sy, 48, C('#e6ffb0'), C('#4a5a3a'), 0.6, -0.4, 8);
    clouds(S, { y0: H * 0.14, y1: H * 0.4, scale: 0.0032, cover: 0.45, col: C('#4a3a5a'), shade: C('#1c1428'), lit: C('#b8e07a'), lx: -1, ly: -0.3, seed: 18, alpha: 0.85 });
    const BARK = { dark: C('#140c1c'), mid: C('#2a1e34'), lit: C('#4a4250'), rim: C('#b8f05a'), vein: C('#a6ff3a') };
    const ACID = [180, 255, 90];
    // a gnarled acid tree: twisting trunk shaded toward the moon, bark grain, a few glowing veins,
    // buttress roots, twisted limbs, clumped canopy with lit rims, hanging pods dripping acid
    const tree = (x, base, h, seed, o = {}) => {
      const rng = rngOf(seed), fog = o.fog || 0, fc = o.fogC || C('#2a3a34');
      const F = c => fog ? mix(c, fc, fog) : c;
      const lean = (rng() - 0.5) * h * 0.25, ph = rng() * 6, w0 = h * (o.thick || 0.075);
      const cxAt = t => x + lean * t * t + Math.sin(t * 3.2 + ph) * h * 0.06 * t;
      const wAt = t => w0 * (1 - t * 0.6) * (1 + (t < 0.12 ? (0.12 - t) * 5 : 0)) * (0.85 + fbm1(t * 6 + seed, seed) * 0.3);
      const top = base - h * 0.78, lightDir = Math.sign(sx - x) || 1;
      // buttress roots
      for (let k = 0; k < 5; k++) {
        const side = k % 2 ? 1 : -1, reach = w0 * (1.6 + rng() * 2.2), rx = x + side * reach, rw = w0 * (0.45 - k * 0.05);
        for (let s2 = 0; s2 <= 10; s2++) {
          const u = s2 / 10, px = lerp(x + side * w0 * 0.3, rx, u), py = base - h * 0.1 * (1 - u) * (1 - u) + Math.sin(u * 3 + k) * 2;
          line(S, px, py, px, base + 2, F(u < 0.5 ? BARK.mid : BARK.dark), Math.max(1, rw * (1 - u * 0.8)));
        }
      }
      // trunk
      each(S, x - w0 * 2 - Math.abs(lean), top - 4, x + w0 * 2 + Math.abs(lean), base + 2, (i, j, px, py) => {
        const t = (base - py) / (h * 0.78);
        if (t < 0 || t > 1) return;
        const cx = cxAt(t), w = wAt(t), dx = (px - cx) / w;
        if (Math.abs(dx) > 1) return;
        const lit = dx * lightDir, grain = fbm2(px * 0.12, py * 0.03, seed + 3, 3);
        let c = lit > 0.55 ? BARK.lit : lit > -0.2 ? BARK.mid : BARK.dark;
        if (grain > 0.62) c = mul(c, 0.7);
        if (lit > 0.82) c = mix(BARK.lit, BARK.rim, 0.55);
        const vein = Math.abs(fbm2(px * 0.03, py * 0.012, seed + 9, 2) - 0.5) < 0.012 && t > 0.08 && t < 0.85;
        if (vein && !fog) { S.put(i, j, BARK.vein); S.tag[j * S.w + i] = 2; return; }
        S.put(i, j, F(c));
      });
      // twisted limbs and their canopy clumps
      const clumps = [];
      const limbs = o.limbs || 4;
      for (let k = 0; k < limbs; k++) {
        const t = 0.55 + k / limbs * 0.45, bx = cxAt(t), by = base - h * 0.78 * t;
        const ang = -Math.PI / 2 + (k % 2 ? 1 : -1) * (0.5 + rng() * 0.6);
        branch(S, rng, bx, by, h * (0.2 + rng() * 0.1), ang, Math.max(2, w0 * 0.45), 1, F(BARK.mid), { spread: 0.8, leaf: (ex, ey) => { if (rng() < 0.75) clumps.push([ex, ey]); } });
      }
      clumps.push([cxAt(1), top]);
      // canopy: lumpy clumps, dark violet-green underneath, lit acid on the top and the moon side
      for (const [cx, cy] of clumps) {
        const r = h * (0.075 + rng() * 0.045);
        // a cluster of 3-5 overlapping round puffs, shaded as one volume (dithered between tones)
        const puffs = Array.from({ length: 3 + (rng() * 3 | 0) }, () => [cx + (rng() - 0.5) * r * 1.6, cy + (rng() - 0.6) * r * 0.9, r * (0.55 + rng() * 0.45)]);
        each(S, cx - r * 2, cy - r * 1.6, cx + r * 2, cy + r * 1.3, (i, j, px, py) => {
          let best = 9, bp = null;
          for (const pf of puffs) { const d = ((px - pf[0]) ** 2 + (py - pf[1]) ** 2) / (pf[2] * pf[2]) - (fbm2(px * 0.09, py * 0.09, seed + 5, 2) - 0.5) * 0.7; if (d < best) { best = d; bp = pf; } }
          if (best > 1) return;
          const nx = (px - bp[0]) / bp[2], ny = (py - bp[1]) / bp[2];
          const up = -ny * 0.75 + nx * lightDir * 0.45 + ((i + j) % 2 ? 0.06 : -0.06);
          let c = up > 0.62 ? C('#b2e23c') : up > 0.25 ? C('#64902a') : up > -0.2 ? C('#2e4232') : C('#1e1a2e');
          if (best > 0.72 && up > 0.35) c = C('#e6ff7a');
          S.put(i, j, F(c));
        });
        // drooping moss tufts and an acid pod
        if (!fog) for (let m = 0; m < 1; m++) {
          const mx = cx + (rng() - 0.5) * r * 2.2, my = cy + r * 0.5, ml = r * (0.6 + rng() * 1.4);
          for (let q = 0; q <= 8; q++) { const u = q / 8; line(S, mx + Math.sin(u * 4 + m) * 2, my + ml * u, mx + Math.sin((u + 0.12) * 4 + m) * 2, my + ml * (u + 0.12), mix(C('#3e5a2e'), C('#22202e'), u), Math.max(1, 2.4 * (1 - u))); }
          if (rng() < 0.35) { const py = my + ml + 6; glow(S, mx, py, 16, ACID, 0.5); disc(S, mx, py, 3.2, C('#c8ff5a')); S.putW(mx, py - 1, C('#f4ffd0'));
            if (rng() < 0.6) line(S, mx, py + 4, mx, py + 10 + rng() * 14, C('#9aff3a'), 1, 0.7); }
        }
      }
    };
    // far: a misty tree line, and the colossal dead tree that anchors the scene
    const far = x => H * 0.55 - fbm1(x * 0.004, 61) * 26;
    const rng = rngOf(808);
    for (let x = S.x0; x < S.x0 + S.w * PX; x += 40 + rng() * 60) branch(S, rng, x, far(x) + 6, 30 + rng() * 40, -Math.PI / 2 + (rng() - 0.5) * 0.3, 2, 3, C('#24343a'), { spread: 0.65 });
    land(S, far, { top: C('#24343a'), mid: C('#24343a'), low: C('#24343a'), sunX: sx, tex: 0.02, seed: 61 });
    tree(W * 0.72, H * 0.57, 400, 4242, { thick: 0.08, limbs: 5, fog: 0.66, fogC: C('#2e4440') });
    mist(S, H * 0.55, 70, C('#8ab070'), 0.5, 9);
    // mid: the acid trees, framing the arena
    const mid = x => H * 0.645 - fbm1(x * 0.004, 63) * 40;
    land(S, mid, { top: C('#2a3424'), mid: C('#1e2418'), low: C('#141810'), sunX: sx, tex: 0.08, rim: C('#a8d860'), seed: 63 });
    for (let x = S.x0 + 60 + rng() * 80, k = 0; x < S.x0 + S.w * PX; x += 420 + rng() * 260, k++) tree(x, mid(x) + 6, 210 + rng() * 80, 900 + k * 37, { limbs: 3 + (k % 2) });
    mist(S, H * 0.68, 46, C('#9ac060'), 0.42, 10);
    // the mire: dark acid water that reflects the scene, stained green, with glowing slicks and bubbles
    water(S, H * 0.74, C('#162a18'), 0.5, 1.5);
    each(S, S.x0, H * 0.74, S.x0 + S.w * PX, H * 0.84, (i, j, x, y) => {
      const n = fbm2(x * 0.006, y * 0.03, 71, 3);
      if (Math.abs(n - 0.52) < 0.01) { S.put(i, j, C('#9aff4a')); S.tag[j * S.w + i] = 2; }
      else if (n > 0.6) S.add(i, j, ACID, (n - 0.6) * 0.9);
    });
    for (let q = 0; q < 26; q++) { const x = S.x0 + hash(q, 21) * S.w * PX, y = H * 0.75 + hash(q, 22) * H * 0.08, r = 2 + hash(q, 23) * 4;
      each(S, x - r - 1, y - r * 0.5 - 1, x + r + 1, y + r * 0.5 + 1, (i, j, px, py) => { const d = ((px - x) / r) ** 2 + ((py - y) / (r * 0.5)) ** 2; if (d < 1 && d > 0.45) { S.put(i, j, C('#c8ff7a')); S.tag[j * S.w + i] = 2; } }); }
    // the near bank: reeds and glowing toadstools
    const bank = x => H * 0.83 - fbm1(x * 0.006, 65) * 40;
    land(S, bank, { top: C('#22301a'), mid: C('#161e10'), low: C('#0a0e08'), sunX: sx, tex: 0.08, rim: C('#9ac850'), seed: 65 });
    for (let x = S.x0; x < S.x0 + S.w * PX; x += 7 + hash(x | 0, 9) * 16) {
      const y = bank(x), hgt = 14 + hash(x | 0, 10) * 30, bend = (hash(x | 0, 11) - 0.5) * 8;
      line(S, x, y + 2, x + bend, y - hgt, hash(x | 0, 12) < 0.5 ? C('#1a2412') : C('#2a3a1a'), 1);
      if (hash(x | 0, 13) < 0.12) { line(S, x + bend, y - hgt, x + bend, y - hgt - 6, C('#5a3a20'), 2); }
    }
    for (let x = S.x0 + 40; x < S.x0 + S.w * PX; x += 140 + hash(x | 0, 3) * 220) {
      const y = bank(x);
      glow(S, x, y - 10, 46, ACID, 0.45);
      for (let k = 0; k < 4; k++) {
        const mx = x + (hash(k, x | 0) - 0.5) * 40, h = 6 + hash(k, (x | 0) + 1) * 14, cw = 5 + hash(k, (x | 0) + 2) * 6;
        line(S, mx, y, mx, y - h, C('#d8d0b0'), 1);
        each(S, mx - cw, y - h - cw * 0.6, mx + cw, y - h, (i, j, px, py) => { if (((px - mx) / cw) ** 2 + ((py - y + h) / (cw * 0.6)) ** 2 < 1) S.put(i, j, py < y - h - cw * 0.3 ? C('#d8ff8a') : C('#7ab040')); });
      }
    }
    for (let q = 0; q < 50; q++) { const x = S.x0 + hash(q, 13) * S.w * PX, y = H * 0.45 + hash(q, 14) * H * 0.35; glow(S, x, y, 8, [190, 255, 120], 0.45); S.putW(x, y, C('#e8ffb0')); }
  };

  /* The Hollow Dark: deep space. Nebulae, a black eclipse with a ragged corona, a far spiral, shards of rock adrift with glowing seams. */
  SC.void = (S, R) => {
    const sx = W * R.sunPos[0], sy = H * R.sunPos[1];
    sky(S, [[0, C('#020108')], [0.6, C('#0c0620')], [1, C('#24104a')]], S.y0, H * 0.8);
    // nebula: two warped noise fields in violet and magenta, a cool blue rim
    all(S, (i, j, x, y) => {
      const wx = x * 0.0025 + fbm2(x * 0.002, y * 0.002, 3, 3) * 2, wy = y * 0.0035;
      const a = fbm2(wx, wy, 81, 5), b = fbm2(wx + 5, wy + 2, 82, 5);
      S.add(i, j, [120, 40, 255], smooth(0.5, 0.85, a) * 0.6);
      S.add(i, j, [255, 60, 170], smooth(0.58, 0.9, b) * 0.5);
      S.add(i, j, [60, 140, 255], smooth(0.62, 0.8, a * b * 1.8) * 0.35);
    });
    stars(S, 0.05, H * 0.85, 13);
    // a far spiral galaxy
    for (let q = 0; q < 500; q++) { const arm = q % 2, t = (q / 500) * 3.4, r = 6 + t * 30, a = t * 2.2 + arm * Math.PI + (hash(q, 5) - 0.5) * 0.5; const x = W * 0.16 + Math.cos(a) * r * Math.cos(-0.4) - Math.sin(a) * r * 0.42 * Math.sin(-0.4), y = H * 0.2 + Math.cos(a) * r * Math.sin(-0.4) + Math.sin(a) * r * 0.42 * Math.cos(-0.4); S.addW(x, y, arm ? [200, 170, 255] : [255, 200, 240], 0.7 - t * 0.15); }
    glow(S, W * 0.16, H * 0.2, 40, [255, 230, 255], 0.7);
    // the eclipse
    glow(S, sx, sy, 380, [210, 150, 255], 0.35);
    each(S, sx - 140, sy - 140, sx + 140, sy + 140, (i, j, x, y) => {
      const d = Math.hypot(x - sx, y - sy), a = Math.atan2(y - sy, x - sx);
      if (d < 54) { S.put(i, j, d > 51 ? C('#ffffff') : C('#04020a')); return; }
      const flare = 56 + fbm1(a * 6 + 20, 4) * 70;
      if (d < flare) S.add(i, j, [235, 200, 255], Math.pow(1 - (d - 54) / (flare - 54), 1.5) * 0.9);
    });
    // shards adrift at three depths, the nearest with glowing seams
    for (const [n, sMin, sMax, fogT, seam, seed] of [[10, 16, 36, 0.6, false, 1], [7, 36, 70, 0.35, false, 2], [4, 70, 120, 0.1, true, 3]]) {
      for (let q = 0; q < n; q++) {
        const x = S.x0 + (q + hash(q, seed)) / n * S.w * PX, y = H * (0.15 + hash(q, seed + 9) * 0.38), s = sMin + (sMax - sMin) * hash(q, seed + 4);
        if (Math.hypot(x - sx, y - sy) < s + 160) continue;
        each(S, x - s * 1.6, y - s * 0.6, x + s * 1.6, y + s * 1.8, (i, j, px, py) => {
          const u = (px - x) / (s * 1.5), top = y - s * 0.3 + Math.abs(u) * s * 0.2 + (fbm1(px * 0.05, q + seed) - 0.5) * s * 0.3;
          const bot = y + s * 1.6 * (1 - Math.abs(u) ** 1.4) * (0.7 + fbm1(px * 0.04, q + seed + 3) * 0.5);
          if (Math.abs(u) > 1 || py < top || py > bot) return;
          let c = py - top < PX * 1.5 ? C('#b088ff') : px > x ? C('#2a1a4a') : C('#3a2660');
          if (seam && Math.abs(fbm2(px * 0.012, py * 0.012, q, 2) - 0.5) < 0.015) c = C('#e0b0ff');
          S.put(i, j, mix(c, C('#2a1450'), fogT));
        });
        if (seam) glow(S, x, y + s * 0.3, s * 1.4, [190, 120, 255], 0.18);
      }
    }
    const cliffs = x => H * 0.68 - ridged1(x * 0.003, 87, 3) * 90;
    land(S, cliffs, { top: C('#2a1a48'), mid: C('#1c1034'), low: C('#0c061a'), sunX: sx, tex: 0.1, rim: C('#c08aff'), seed: 87, litK: 3 });
        const near = x => H * 0.82 - fbm1(x * 0.006, 89) * 40;
    land(S, near, { top: C('#160c2a'), mid: C('#0c0618'), low: C('#04020a'), sunX: sx, tex: 0.1, rim: C('#9a6ae0'), seed: 89 });
  };

  /* Glimmer Deeps: a vast cave. A stalactite ceiling, light through holes in it, giant glowing crystal formations, stalagmites. */
  SC.caverns = (S, R) => {
    const sx = W * R.sunPos[0];
    sky(S, [[0, C('#03080e')], [0.5, C('#0a2430')], [1, C('#1a5058')]], S.y0, H * 0.8);
    all(S, (i, j, x, y) => S.put(i, j, mul(S.get(i, j), 0.75 + fbm2(x * 0.006, y * 0.01, 91, 4) * 0.5)));   // the far wall's rock
    stars(S, 0.012, H * 0.75, 15, [160, 255, 240]);
    for (const hx of [W * 0.3, W * 0.76]) { rays(S, hx, S.y0 - 60, [210, 255, 250], 0.38, 650, 16, Math.PI * 0.4, Math.PI * 0.6, 3); glow(S, hx, S.y0, 160, [190, 255, 245], 0.35); }
    // crystal formations: clusters of hexagonal prisms with a lit face, a dark face and an inner glow
    const crystal = (x, base, h, w, ang, fogT) => {
      const ca = Math.cos(ang), sa = Math.sin(ang);
      each(S, x - h, base - h - w * 2, x + h, base + 4, (i, j, px, py) => {
        const lx = (px - x) * ca + (py - base) * sa, ly = -(px - x) * sa + (py - base) * ca;
        const t = -ly;
        if (t < 0 || t > h + w * 1.6) return;
        const hw = t > h ? w * (1 - (t - h) / (w * 1.6)) : w;
        if (Math.abs(lx) > hw) return;
        let c = lx < -hw * 0.35 ? C('#b8fff4') : lx > hw * 0.4 ? C('#2a8a90') : C('#5ad0c8');
        c = mix(c, C('#e8fffc'), Math.max(0, 0.6 - t / h) * 0.4 * (lx < 0 ? 1 : 0.3));
        S.put(i, j, mix(c, C('#1a5058'), fogT));
      });
    };
    const rng = rngOf(2020);
    for (const [n, hMin, hMax, fogT] of [[6, 100, 200, 0.55], [4, 180, 320, 0.25]]) {
      for (let q = 0; q < n; q++) {
        const x = S.x0 + (q + 0.2 + rng() * 0.6) / n * S.w * PX, base = H * 0.66;
        glow(S, x, base - hMax * 0.5, hMax, [120, 255, 230], 0.2 * (1 - fogT));
        for (let k = 0; k < 5; k++) { const h = (hMin + (hMax - hMin) * rng()) * (k === 2 ? 1 : 0.55 + rng() * 0.3); crystal(x + (k - 2) * 26, base, h, h * 0.11, (k - 2) * 0.22, fogT); }
      }
    }
    const floor1 = x => H * 0.68 - fbm1(x * 0.004, 93) * 60;
    // stalagmites rising off the first floor
    for (let x = S.x0 + rng() * 40; x < S.x0 + S.w * PX; x += 40 + rng() * 110) {
      const b = floor1(x) + 10, h = 40 + rng() * 120, w = h * (0.14 + rng() * 0.08);
      each(S, x - w, b - h, x + w, b, (i, j, px, py) => { const u = (b - py) / h; if (Math.abs(px - x) < w * Math.pow(1 - u, 0.8)) S.put(i, j, px < x === sx < x ? C('#2a5a62') : C('#16343c')); });
    }
    land(S, floor1, { top: C('#2a5a62'), mid: C('#1a3e48'), low: C('#0e2630'), sunX: sx, tex: 0.1, rim: C('#9ff0e8'), seed: 93 });
    const floor2 = x => H * 0.82 - fbm1(x * 0.005, 95) * 50;
    land(S, floor2, { top: C('#1a3e48'), mid: C('#0e2630'), low: C('#041016'), sunX: sx, tex: 0.1, rim: C('#7ad8d0'), seed: 95 });
    for (let x = S.x0 + rng() * 80; x < S.x0 + S.w * PX; x += 110 + rng() * 200) { const y = floor2(x) + 4; glow(S, x, y - 12, 44, [140, 255, 235], 0.4); for (let k = 0; k < 4; k++) crystal(x + (k - 1.5) * 7, y, 12 + rng() * 20, 3 + rng() * 2, (k - 1.5) * 0.35, 0); }
    // the ceiling: a ragged lip with hanging stalactites, holes where the light comes in
    const roof = x => H * 0.05 + Math.sin(x * 0.006 + 1) * 26 + fbm1(x * 0.02, 97) * 30;
    all(S, (i, j, x, y) => {
      const r = roof(x), cell = Math.floor(x / 34), cx = (cell + 0.5) * 34, hgt = Math.pow(hash(cell, 98), 2) * 150;
      const spike = hgt * Math.max(0, 1 - Math.abs(x - cx) / (5 + hgt * 0.12));
      if (y > r + spike) return;
      if ((Math.abs(x - W * 0.3) < 46 || Math.abs(x - W * 0.76) < 38) && y < r - 4) return;
      S.put(i, j, y > r + spike - PX * 1.5 ? C('#1a4a50') : x > cx ? C('#040c12') : C('#0a1a22'));
    });
  };

  /* Bone Dunes: a vast sun, heat shimmer, sharp-crested dunes with lit windward and shadowed slip faces,
     the half-buried skeleton of a colossal king, a stepped pyramid and obelisks in the haze. */
  SC.dunes = (S, R) => {
    const sx = W * R.sunPos[0], sy = H * R.sunPos[1];
    sky(S, [[0, C('#2a1438')], [0.4, C('#8a4a5a')], [0.7, C('#e8905a')], [1, C('#f8d08a')]], S.y0, H * 0.6);
    glow(S, sx, sy, 600, [255, 200, 130], 0.4, 2.4);
    disc(S, sx, sy, 52, C('#fff6d8'), C('#ffe0a0'));
    for (let k = 0; k < 7; k++) { const y = H * (0.34 + k * 0.032); each(S, S.x0, y - 3, S.x0 + S.w * PX, y + 3, (i, j, x) => S.add(i, j, [255, 220, 170], 0.08 * (0.5 + 0.5 * Math.sin(x * 0.01 + k)))); }
    clouds(S, { y0: H * 0.06, y1: H * 0.24, scale: 0.0025, stretch: 6, cover: 0.38, col: C('#ffd8b8'), shade: C('#a86a7a'), lit: C('#fff4e0'), lx: 1, ly: 0, seed: 22, alpha: 0.85 });
    const haze = C('#e8a87a'), base = H * 0.54;
    solid(S, W * 0.06, base - 170, W * 0.34, base, (x, y) => { const k = Math.floor((base - y) / 27); return Math.abs(x - W * 0.2) < 150 - k * 25 ? (x > W * 0.2 ? 2 : 1) : 0; }, C('#b87a5a'), sx, haze, 0.45);
    for (const [ox, h] of [[W * 0.44, 150], [W * 0.49, 110], [W * 0.92, 170]]) solid(S, ox - 14, base - h - 16, ox + 14, base, (x, y) => { const t = (base - y); const w = t > h ? 8 * (1 - (t - h) / 16) : 12 - t / h * 4; return Math.abs(x - ox) < w ? (x > ox ? 2 : 1) : 0; }, C('#b87a5a'), sx, haze, 0.45);
    const dune = (li, x) => { const period = 620 - li * 110, amp = 70 - li * 12, u = (((x + li * 211) / period) % 1 + 1) % 1, saw = u < 0.75 ? smooth(0, 1, u / 0.75) : 1 - smooth(0, 1, (u - 0.75) / 0.25) * 0.85; return H * (0.6 + li * 0.12) - saw * amp - Math.sin(x * 0.0021 + li) * 26 - fbm1(x * 0.004, li + 50) * 30; };
    const sand = [[C('#e8b07a'), C('#d0905e'), C('#b87448')], [C('#d89a62'), C('#b8784a'), C('#8a5434')], [C('#c07c4a'), C('#94583a'), C('#5a3222')]];
    for (let li = 0; li < 3; li++) {
      if (li === 1) {
        // the buried king: a crowned skull lying in the sand, its neck and spine running off into
        // the dune and its ribs arching up out of it, in a 4-tone bone ramp lit from the sun
        const B = [C('#fbf0d8'), C('#e4cfa6'), C('#b8976e'), C('#7a5a42')], sock = C('#3a2018'), sockD = C('#1e0e0c');
        const sandC = C('#e0a670');
        const hz = (c, k) => mix(c, haze, k);
        const x0 = W * 0.6, by = dune(0, x0) + 40;
        const spine = t => [x0 + t * 520, by - Math.sin(t * Math.PI) * 120 - t * 10];
        // light direction toward the sun, in 3D (z toward the viewer)
        const kx = x0 - 78, ky = by - 72, r = 62;
        let Lx = sx - kx, Ly = sy - ky; const Ll = Math.hypot(Lx, Ly) || 1; Lx /= Ll; Ly /= Ll;
        const L3 = [Lx * 0.75, Ly * 0.75, 0.66];
        const tone = (nx, ny, nz, bias = 0) => { const d = nx * L3[0] + ny * L3[1] + nz * L3[2] + bias; return d > 0.62 ? 0 : d > 0.3 ? 1 : d > 0.02 ? 2 : 3; };
        // ribs first (behind the skull): far side in shade, near side lit along the upper edge, each
        // tapering from the spine to its tip
        for (let k = 1; k < 11; k++) {
          const t = k / 11, [x, y] = spine(t), Lr = 150 * Math.sin(t * Math.PI) + 40;
          for (const sd of [-1, 1]) {
            let px = x, py = y;
            for (let u = 0.04; u <= 1.001; u += 0.04) {
              const nx = x + sd * Lr * (Math.sin(u * 2.4) * 0.6), ny = y + Lr * (u * u * 0.95 - Math.sin(u * 3) * 0.05);
              const th = Math.max(1, Math.round((sd < 0 ? 3 : 4) * (1 - u * 0.6)));
              if (sd < 0) line(S, px, py, nx, ny, hz(B[3], 0.25), th);
              else { line(S, px, py, nx, ny, hz(B[2], 0.2), th + 1); line(S, px, py - PX * 0.6, nx, ny - PX * 0.6, hz(u < 0.5 ? B[0] : B[1], 0.2), Math.max(1, th - 1)); }
              px = nx; py = ny;
            }
          }
        }
        // spine: a shaded rod with a knob for every vertebra
        for (let t = 0; t < 1; t += 0.01) { const [a, b] = spine(t), [c, d] = spine(t + 0.01); line(S, a, b + PX, c, d + PX, hz(B[3], 0.2), 4); line(S, a, b, c, d, hz(B[1], 0.2), 3); }
        for (let t = 0.02; t < 1; t += 0.045) { const [a, b] = spine(t); line(S, a, b - 6, a, b + 4, hz(B[0], 0.2), 4); line(S, a + PX, b - 4, a + PX, b + 5, hz(B[2], 0.2), 2); }
        // neck: vertebrae stepping from the spine up into the base of the skull
        for (let k = 0; k <= 4; k++) { const t = k / 4, nx = lerp(x0, kx + r * 0.55, t), ny = lerp(by, ky + r * 0.6, t); line(S, nx - 5, ny, nx + 5, ny, hz(B[2], 0.2), 5); line(S, nx - 4, ny - PX * 0.6, nx + 4, ny - PX * 0.6, hz(B[1], 0.2), 3); }
        // the skull, facing left: every pixel classified into cranium, snout, cheekbone, socket,
        // nasal cavity, teeth, jaw or crown spike, then lit from a fake surface normal
        const spikes = [[-0.95, 0.62], [-0.55, 0.85], [-0.12, 0.95], [0.3, 0.75], [0.62, 0.5]];
        const cracks = [[[0.1, -0.85], [0.18, -0.55], [0.05, -0.35], [0.14, -0.15]], [[0.55, -0.5], [0.72, -0.3], [0.66, -0.1]]];
        const near = (u, v, P, w) => { for (let q = 1; q < P.length; q++) { const [ax, ay] = P[q - 1], [bx, bY] = P[q]; const dx = bx - ax, dy = bY - ay, tt = Math.max(0, Math.min(1, ((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy))); if (Math.hypot(u - ax - dx * tt, v - ay - dy * tt) < w) return true; } return false; };
        each(S, kx - r * 1.4, ky - r * 1.9, kx + r * 1.3, ky + r * 1.15, (i, j, x, y) => {
          const u = (x - kx) / r, v = (y - ky) / r;
          // cranium: an egg wider at the back
          const cu = 0.18, cv = -0.12, ru = 0.98, rv = 0.8, eu = (u - cu) / ru, ev = (v - cv) / rv, ed = eu * eu + ev * ev;
          // snout: from the cranium forward, its top line sloping down to the nose
          const inSnout = u > -1.18 && u < 0 && v < 0.44 && v > -0.18 - (u + 1.18) * 0.22 - (u > -0.45 ? (u + 0.45) * 0.4 : 0);
          // cheekbone bar under the socket
          const cheek = near(u, v, [[-0.62, 0.2], [-0.15, 0.26], [0.38, 0.22]], 0.09);
          // upper teeth hanging below the snout
          const tq = (u + 1.12) / 0.13, tooth = u > -1.12 && u < -0.2 && v >= 0.44 && v < 0.44 + 0.13 * (1 - Math.abs((tq % 1) - 0.4) * 1.6) && (tq % 1) < 0.78;
          // the jaw, fallen a little open at the front
          const tilt = (0.38 - u) * 0.2, jv = v - tilt;
          const jaw = (u > -1.05 && u < 0.38 && jv > 0.6 && jv < 0.84 - (u < -0.7 ? (-0.7 - u) * 0.35 : 0)) || (u > 0.14 && u < 0.4 && v > 0.22 && v < 0.84);
          const ljq = (u + 1.0) / 0.13, ltooth = u > -1.0 && u < -0.25 && jv >= 0.5 && jv < 0.6 && (ljq % 1) < 0.7 && jv > 0.6 - 0.1 * (1 - Math.abs((ljq % 1) - 0.35) * 1.8);
          // crown: tapering bone spikes rising from the cranium
          let spike = -1;
          for (const [a, len] of spikes) {
            const ang = a - Math.PI / 2, ax = cu + Math.cos(ang) * ru * 0.86, ay = cv + Math.sin(ang) * rv * 0.86, ux = Math.cos(ang), uy = Math.sin(ang);
            const tt = (u - ax) * ux + (v - ay) * uy, nn = -(u - ax) * uy + (v - ay) * ux, half = 0.12 * (1 - tt / len);
            if (tt > 0 && tt < len && Math.abs(nn) < half) { spike = nn / half; break; }
          }
          const cran = ed < 1;
          if (!cran && !inSnout && !cheek && !tooth && !jaw && !ltooth && spike === -1 && !(spike > -1)) return;
          let c;
          if (cran || inSnout || cheek) {
            // surface normal: the cranium as an ellipsoid, the snout as a rounded box
            let nx, ny, nz;
            if (cran && !(inSnout && u < -0.5)) { nx = eu; ny = ev; nz = Math.sqrt(Math.max(0, 1 - ed)); }
            else { const mv = (v - 0.12) / 0.34; nx = -0.25; ny = Math.max(-1, Math.min(1, mv)) * 0.8; nz = Math.sqrt(Math.max(0.05, 1 - ny * ny - 0.06)); }
            c = B[tone(nx, ny, nz)];
            if (cheek) c = B[Math.min(3, tone(0, 0.2, 0.9) + (v > 0.24 ? 1 : 0))];
            // rim light on the sun-facing silhouette of the cranium
            if (cran && ed > 0.8 && eu * Lx + ev * Ly > 0.45) c = mix(B[0], [255, 250, 235], 0.5);
            // eye socket: deep, darker toward its upper back, half-filled with drifted sand
            const sd = ((u + 0.36) / 0.25) ** 2 + ((v + 0.04) / 0.23) ** 2;
            if (sd < 1) c = v > 0.07 ? mix(sandC, B[2], (v - 0.07) * 2) : sd < 0.55 && u > -0.4 ? sockD : sock;
            else if (sd < 1.35 && (u + 0.36) * Lx + (v + 0.04) * Ly < 0) c = B[3];   // the brow's shadow on the far rim
            // nasal cavity: an inverted teardrop near the snout tip
            const nd = ((u + 0.95) / 0.08) ** 2 + ((v - 0.12) / (v < 0.12 ? 0.16 : 0.1)) ** 2;
            if (nd < 1) c = sockD;
            // temple hollow behind the socket
            if (((u - 0.12) / 0.16) ** 2 + ((v - 0.1) / 0.13) ** 2 < 1 && !cheek) c = B[Math.min(3, tone(0.3, 0.1, 0.8) + 1)];
            if (cran && (near(u, v, cracks[0], 0.018) || near(u, v, cracks[1], 0.018))) c = B[3];
          } else if (tooth || ltooth) c = (tq % 1) < 0.3 || (ljq % 1) < 0.25 ? B[0] : B[1];
          else if (jaw) {
            const mv = (jv - 0.72) / 0.12; c = B[Math.min(3, tone(-0.2, Math.max(-1, Math.min(1, mv)) * 0.8, 0.6) + (u > 0.14 && v < 0.6 ? 1 : 0))];
            if (Math.abs(jv - 0.6) < 0.025 && u < 0.14) c = B[0];
          } else c = B[spike * Lx > 0.1 ? 0 : spike * Lx < -0.4 ? 2 : 1];
          S.put(i, j, hz(c, 0.2));
        });
      }
      const [top, mid, low] = sand[li];
      land(S, x => dune(li, x), { top, mid, low, sunX: sx, facet: 0.2, litK: 5, shadow: 0.6, fade: [4, 26], tex: 0.03, rim: C('#fff0c8'), rimW: 1, fog: haze, fogT: 0.3 - li * 0.12, seed: 100 + li, depth: 200 });
      // wind ripples on the dune faces
      each(S, S.x0, H * 0.4, S.x0 + S.w * PX, H, (i, j, x, y) => { const d = y - dune(li, x); if (d > 6 && d < 120 && Math.sin((x * 0.9 + y * 2.2) * 0.12 + fbm1(x * 0.01, li) * 4) > 0.93 && (li === 2 || dune(li + 1, x) > y)) S.put(i, j, mul(S.get(i, j), 0.9)); });
    }
    each(S, S.x0, H * 0.5, S.x0 + S.w * PX, H, (i, j, x, y) => S.put(i, j, C('#f0c090'), 0.12 * fbm2(x * 0.004, y * 0.02, 7, 3)));
  };

  /* Sky Sanctum: above a sea of cloud at sunset. A haloed sun, golden rays, floating spires with golden domes. */
  SC.citadel = (S, R) => {
    const sx = W * R.sunPos[0], sy = H * R.sunPos[1];
    sky(S, [[0, C('#140c38')], [0.4, C('#4a3088')], [0.75, C('#c87aa8')], [1, C('#f8c0b8')]], S.y0, H * 0.62);
    stars(S, 0.012, H * 0.4, 21, [255, 240, 230]);
    rays(S, sx, sy, [255, 230, 190], 0.28, 800, 22, -Math.PI, Math.PI, 12);
    glow(S, sx, sy, 300, [255, 220, 180], 0.4);
    each(S, sx - 320, sy - 320, sx + 320, sy + 320, (i, j, x, y) => { const d = Math.hypot(x - sx, y - sy); if (Math.abs(d - 120) < PX * 0.6) S.add(i, j, [255, 240, 190], 0.3); });
    disc(S, sx, sy, 44, C('#fff6e0'), C('#ffe4b0'));
    clouds(S, { y0: H * 0.26, y1: H * 0.44, scale: 0.0032, cover: 0.45, col: C('#f8c8d8'), shade: C('#7a5aa0'), lit: C('#fff4e8'), lx: 0, ly: -1, seed: 31 });
    const spire = (x, by, s, fogT) => {
      const stone = C('#c8b8e8'), gold = C('#ffd27a'), fog = C('#a088c8');
      each(S, x - 100 * s, by - 290 * s, x + 100 * s, by + 130 * s, (i, j, px, py) => {
        const dx = px - x, up = by - py;
        let c = null;
        if (up < 0) { const u = Math.abs(dx) / (90 * s); if (u < 1 && -up < 120 * s * (1 - u) * (0.7 + fbm1(px * 0.05, 3) * 0.5)) c = dx > 0 ? C('#6a5a90') : C('#8a7ab0'); }
        for (const [ox, h, w] of [[-50, 140, 22], [0, 240, 32], [50, 160, 22]]) {
          const tx = x + ox * s, th = h * s, tw = w * s / 2, ddx = px - tx;
          if (up >= 0 && up < th && Math.abs(ddx) < tw) { c = ddx > tw * 0.3 ? mul(stone, 0.78) : stone; if (Math.abs(ddx) < 2 && (up % (th / 4)) < 6 * s) c = gold; }
          const dr = tw * 1.25;
          if (up >= th && ddx * ddx + (up - th) ** 2 < dr * dr) c = ddx > dr * 0.3 ? C('#d8a050') : gold;
          if (Math.abs(ddx) < 1.5 && up >= th + dr && up < th + dr + 24 * s) c = gold;
        }
        if (c) S.put(i, j, mix(c, fog, fogT));
      });
      glow(S, x, by - 120 * s, 150 * s, [255, 230, 160], 0.18 * (1 - fogT));
    };
    spire(W * 0.32, H * 0.36, 0.45, 0.6); spire(W * 0.14, H * 0.48, 0.7, 0.45); spire(W * 0.68, H * 0.52, 0.5, 0.5); spire(W * 0.86, H * 0.42, 0.9, 0.3);
    // the cloud sea: billowing tops lit from above, lilac in their folds
    const sea = (li, x) => H * (0.58 + li * 0.12) - (fbm1(x * 0.003, 40 + li) - 0.5) * 120 - Math.abs(Math.sin(x * (0.018 - li * 0.003) + li)) * (30 - li * 6);
    const tones = [[C('#f8e0f0'), C('#c8a8d8'), C('#9a80c0')], [C('#f0d0e8'), C('#a888c8'), C('#7a60a8')], [C('#e0c0e0'), C('#8a70b0'), C('#5a4888')]];
    for (let li = 0; li < 3; li++) {
      const [top, mid, low] = tones[li];
      land(S, x => sea(li, x), { top, mid, low, sunX: sx, facet: 0, litK: 0.6, shadow: 0.9, tex: 0.12, rim: C('#fff8f0'), rimW: 2, depth: 90, seed: 200 + li });
    }
  };

  /* ------------------------------------------------------------ entry */
  // view: the world box to paint ({x0, y0, w, h}); px: world units per art pixel (default 4)
  function render(realm, view, px) {
    const scene = SC[realm.id];
    if (!scene) return null;
    PX = px || 4;
    const t0 = performance.now();
    const w = Math.max(1, Math.ceil(view.w / PX)), h = Math.max(1, Math.ceil(view.h / PX));
    const S = surface(w, h, view.x0, view.y0);
    scene(S, realm);
    // the glowing bits come alive: lava pulses, crystals breathe (tagged by colour, per realm)
    const auto = AUTO[realm.id];
    if (auto) for (let k = 0; k < w * h; k++) if (!S.tag[k] && auto.f(S.R[k], S.G[k], S.B[k])) S.tag[k] = auto.t;
    // the abyss under the islands: everything sinks to the deepest hill colour
    const deep = mul(C(realm.hills[2]), 0.45);
    each(S, S.x0, H * 0.8, S.x0 + w * PX, S.y0 + h * PX, (i, j, x, y) => S.put(i, j, deep, sat((y - H * 0.8) / (S.y0 + h * PX - H * 0.8)) * 0.9));
    // the frame's edges fall away so the eye stays on the fight
    const cx = view.x0 + view.w / 2, cy = view.y0 + view.h / 2, rr = Math.hypot(view.w, view.h) / 2;
    all(S, (i, j, x, y) => { const d = Math.hypot(x - cx, y - cy) / rr; if (d > 0.5) { const k = 1 - (d - 0.5) * 0.7; S.R[j * w + i] *= k; S.G[j * w + i] *= k; S.B[j * w + i] *= k; } });
    const t1 = performance.now(), cv = toCanvas(S);
    cv.anim = buildAnim(S, cv);
    if (cv.anim && realm.id === 'frost') cv.anim.calm = true;
    last = { paint: t1 - t0, pal: performance.now() - t1, w: S.w, h: S.h };
    return cv;
  }
  const AUTO = {
    ember: { t: 2, f: (r, g, b) => r > 225 && g > 60 && b < 140 && r - b > 120 },
    caverns: { t: 4, f: (r, g, b) => g > 190 && b > 185 && r < 200 },
    void: { t: 4, f: (r, g, b) => r > 165 && b > 215 && g < 200 },
    storm: { t: 4, f: (r, g, b) => b > 235 && g > 200 && r < 215 },
  };
  // the animated overlay: only the tagged pixels, inside their bounding box, recoloured on a
  // stepped 8 fps clock (palette-cycle style) and drawn over the still backdrop
  function buildAnim(S, cv) {
    let n = 0, i0 = S.w, j0 = S.h, i1 = -1, j1 = -1;
    for (let j = 0; j < S.h; j++) for (let i = 0; i < S.w; i++) if (S.tag[j * S.w + i]) { n++; if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j; }
    if (!n) return null;
    const bw = i1 - i0 + 1, bh = j1 - j0 + 1, D = cv.getContext('2d').getImageData(0, 0, S.w, S.h).data;
    const idx = new Int32Array(n), typ = new Uint8Array(n), base = new Uint8Array(n * 3), ph = new Float32Array(n);
    let q = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * S.w + i, t = S.tag[k];
      if (!t) continue;
      idx[q] = (j - j0) * bw + (i - i0); typ[q] = t;
      base[q * 3] = D[k * 4]; base[q * 3 + 1] = D[k * 4 + 1]; base[q * 3 + 2] = D[k * 4 + 2];
      ph[q] = t === 4 ? hash2(i >> 3, j >> 3, 61) : t === 5 ? hash2(i >> 2, 0, 71) * 0.3 : t === 6 ? hash2(i >> 2, j >> 2, 63) : hash2(i, j, 59);
      q++;
    }
    const ov = document.createElement('canvas'); ov.width = bw; ov.height = bh;
    const g = ov.getContext('2d');
    return { cv: ov, g, img: g.createImageData(bw, bh), ox: i0, oy: j0, bw, n, idx, typ, base, ph, f: -1 };
  }
  function animate(A, t) {
    const f = Math.floor(t * 8);
    if (!A || f === A.f) return;
    A.f = f;
    const D = A.img.data, tt = f / 8;
    for (let q = 0; q < A.n; q++) {
      const k = A.idx[q], o = k * 4, i = k % A.bw + A.ox, j = (k / A.bw | 0) + A.oy;
      let m = 1, s;
      switch (A.typ[q]) {
        case 1: s = Math.sin(tt * 1.7 + A.ph[q] * 40); m = s > 0.82 ? 1.45 : s < -0.85 ? (A.calm ? 1 : 0.5) : 1; break;   // calm skies only brighten, never blink off
        case 2: s = Math.sin(i * 0.33 + j * 0.21 - tt * 5); m = s > 0.45 ? 1.25 : s < -0.55 ? 0.78 : 1; break;
        case 5: s = Math.sin(j * 0.42 - tt * 6.5 + A.ph[q] * 6.28 + i * 0.07); m = s > 0.62 ? 1.28 : s < -0.7 ? 0.8 : 1; break;   // lava sliding downhill
        case 6: s = Math.sin(tt * 2.1 + A.ph[q] * 37); m = s > 0.74 ? 1.22 : s < -0.82 ? 0.84 : 1; break;   // crust cracks breathing
        case 3: m = (i + j * 2 + f) % 9 < 2 ? 1.4 : (i + j * 2 + f) % 9 === 4 ? 0.85 : 1; break;
        case 4: s = Math.sin(tt * 1.4 - i * 0.045 - j * 0.03); m = s > 0.8 ? 1.3 : s > 0.6 ? 1.12 : 1; break;   // a glint sweeping across
      }
      if (m === 1) { D[o + 3] = 0; continue; }
      for (let c = 0; c < 3; c++) { const b = A.base[q * 3 + c]; D[o + c] = m > 1 ? Math.min(255, b * m + (255 - b) * (m - 1) * 0.5) : b * m; }
      D[o + 3] = 255;
    }
    A.g.putImageData(A.img, 0, 0);
  }
  let last = null;
  return { get last() { return last; }, render, animate, get PX() { return PX; } };
})();
