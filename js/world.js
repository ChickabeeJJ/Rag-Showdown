'use strict';
/* =========================================================================
   World: floating islands, the parallax realm backdrop (pre-rendered), and
   ambient weather (leaves, embers, snow, rain + lightning, void motes).
   ========================================================================= */

class Island {
  static PAD = 4;
  constructor(x, y, w, opts = {}) {
    this.x = x; this.y = y; this.w = w;
    this.baseX = x; this.baseY = y; this.opts = opts;
    this.depth = opts.depth || Math.min(240, w * 0.42 + 70);
    this.seed = opts.seed || Math.floor(Math.random() * 1e6);
    this.motion = opts.motion || null;    // {ax, ay, speed, phase}
    this.t = 0;
    this.dx = 0; this.dy = 0;
    this.prevTop = y;
    this.cells = this.layout();
    this.solids = this.cells.rows.map(() => ({ l: 0, r: 0, t: 0, b: 0 }));
    this.syncSolids();
  }

  get top() { return this.y; }
  get left() { return this.x - this.w / 2; }
  get right() { return this.x + this.w / 2; }

  update(dt) {
    this.t += dt;
    this.prevTop = this.y;
    const px = this.x, py = this.y;
    let x = this.baseX, y = this.baseY;
    if (this.motion) {
      const m = this.motion;
      x += Math.sin(this.t * m.speed + m.phase) * m.ax;
      y += Math.sin(this.t * m.speed * 0.8 + m.phase) * m.ay;
    }
    this.x = x; this.y = y;
    this.dx = x - px; this.dy = y - py;
    this.syncSolids();
  }

  // blocky island: a stepped pyramid of tiles. The tile rows are also the collision
  // shape, so what looks solid is solid (the top can still be jumped up through).
  // Islands sit on a 40-unit tile grid. The top row spans the full width (that's what
  // gameplay uses); every row below steps in on both sides so the silhouette always
  // tapers. The seed varies depth and step sizes (gentle slopes vs steep wedges, a
  // little asymmetry) and rows never narrow to a lone block.
  layout() {
    const n = Math.max(4, Math.round(this.w / 40)), t = this.w / n;
    const rng = mulberry32(Math.imul(this.seed, 2654435761) ^ 0x9e3779b9);
    rng(); rng();
    const want = clamp(Math.round(this.depth / t) + (rng() < 0.35 ? -1 : rng() < 0.3 ? 1 : 0), 2, 5);
    const forced = this.opts && this.opts.rows;   // a layout can ask for an exact number of rock layers
    const minW = Math.max(2, Math.ceil(n * 0.25));
    const maxStep = n >= 12 ? 2 : 1;
    const rows = [[0, n]];
    const goal = forced || want;
    while (rows.length < goal) {
      const [a, b] = rows[rows.length - 1];
      const sl = maxStep > 1 && rng() < 0.6 ? 2 : 1, sr = maxStep > 1 && rng() < 0.6 ? 2 : 1;
      if (b - a - sl - sr < minW) {
        if (b - a - 2 >= minW) { rows.push([a + 1, b - 1]); continue; }
        if (forced && b - a - 1 >= minW) { rows.push(rows.length % 2 ? [a + 1, b] : [a, b - 1]); continue; }   // step one side only
        if (forced) { rows.push([a, b]); continue; }
        break;
      }
      rows.push([a + sl, b - sr]);
    }
    return { n, t, rows };
  }

  syncSolids() {
    const { t, rows } = this.cells, x0 = this.x - this.w / 2;
    rows.forEach(([a, b], r) => {
      const q = this.solids[r];
      q.l = x0 + a * t; q.r = x0 + b * t; q.t = this.y + r * t; q.b = this.y + (r + 1) * t;
    });
  }

  solidAt(x, y) {
    for (const q of this.solids) if (x > q.l && x < q.r && y > q.t && y < q.b) return true;
    return false;
  }

  // Pixel-art island, painted one art pixel at a time at the scene buffer's own density
  // (1 art pixel = 1 buffer pixel), so tiles, lips and strata stay crisp. Each realm has
  // its own top lip (grass, snow, sand, ash, crystal, marble …) and its own hanging
  // growth (roots, icicles, crystals, drips, kelp). The sprite is rebuilt only when the
  // zoom settles at a new density; brief zoom punches just scale the existing one.
  draw(ctx, realm, time) {
    const T = ctx.getTransform();
    const k = Math.hypot(T.a, T.b) || 1;
    const ap = Math.max(1, 1 / k), now = performance.now();
    const off = this.sprite ? Math.abs(this.spriteAp / ap - 1) : 1;   // compare with the (clamped) wanted density
    if (!this.sprite || this.spriteRealm !== realm.id || off > 0.25 || (off > 0.03 && now - (this.spriteAt || 0) > 400)) {
      this.renderSprite(realm, ap); this.spriteAt = now;
    }
    const g = this.spriteGeo, a = this.spriteAp;
    let x = this.x - this.w / 2 - g.pl * a, y = this.y - g.pt * a;
    if (!T.b && !T.c) { x = (Math.round(x * T.a + T.e) - T.e) / T.a; y = (Math.round(y * T.d + T.f) - T.f) / T.d; }
    const sm = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = Math.abs(a * k - Math.round(a * k)) > 0.03;   // whole-number scales stay crisp
    ctx.drawImage(this.sprite, x, y, this.sprite.width * a, this.sprite.height * a);
    if (this.grass) {
      // grass sways in slow gusts that roll across the arena (MEDIUM and HIGH); LOW stays upright
      const F = this.grass, bw = F[1].width, bh = F[1].height, t = time || now / 1000;
      if (!Island.wind) ctx.drawImage(F[1], x, y, bw * a, bh * a);
      else for (let cx = 0; cx < bw; cx += 10) {
        const wx = this.x - this.w / 2 + cx * a;
        const w = Math.sin(t * 1.6 - wx * 0.008) + 0.45 * Math.sin(t * 2.7 - wx * 0.021 + 1.3);
        const f = w > 0.55 ? 2 : w < -0.9 ? 0 : 1, cw = Math.min(10, bw - cx);
        ctx.drawImage(F[f], cx, 0, cw, bh, x + cx * a, y, cw * a, bh * a);
      }
    }
    ctx.imageSmoothingEnabled = sm;
  }

  renderSprite(realm, ap = 2) {
    const { t, rows } = this.cells;
    const st = Island.style(realm);
    const tp = t / ap;                                  // tile size in art pixels
    const pl = 6, pr = 6, pt = 8, pb = Math.ceil(tp * 0.9) + 10;
    const iw = Math.ceil(this.w / ap), ih = Math.ceil(rows.length * t / ap);
    const W = iw + pl + pr, H = ih + pt + pb;
    const cv = this.sprite || document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    const img = g.createImageData(W, H), buf = new Uint32Array(img.data.buffer);
    const seed = this.seed >>> 0;
    const h1 = (i, s = 0) => { let v = Math.imul(i ^ seed, 0x27d4eb2d) ^ Math.imul(s + 0x165667b1, 0x9e3779b1); v ^= v >>> 15; v = Math.imul(v, 0x85ebca77); v ^= v >>> 13; return (v >>> 0) / 4294967296; };
    const vn = (x, s) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return h1(i, s) * (1 - u) + h1(i + 1, s) * u; };
    const BY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    const dz = (x, y) => (BY[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
    const pack = c => (255 << 24 | c[2] << 16 | c[1] << 8 | c[0]) >>> 0;
    const C = {}; for (const k in st.c) C[k] = pack(st.c[k]);
    const ramp = st.rock.map(pack);                     // light → rich shaded rock tones (no black)
    const solid = new Uint8Array(W * H);
    const colTop = new Int16Array(W).fill(-1), colBot = new Int16Array(W).fill(-1);
    const cap = Math.max(3, Math.round(tp * st.cap));
    const half = iw / 2;

    // --- body: lit stone masonry. Every brick is its own stone: a sun-facing bevel, a turned-away
    // edge, fine grain and soft mottling, the odd chipped corner. Light comes from the realm's sun
    // (warm on the lit side, cool in shade); mortar seams, the space under every overhang and the
    // underside fall into soft ambient occlusion; moss gathers in the seams near the top and on the
    // shaded side; the grass above bounces a little green light onto the stone just below it.
    const M = st.m;
    const sunR = (realm.sunPos ? realm.sunPos[0] : 0.3) >= 0.5 ? 1 : -1;
    const n2 = (x, y, s) => {
      const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
      const a = h1(i + j * 157, s), b = h1(i + 1 + j * 157, s), c = h1(i + (j + 1) * 157, s), d = h1(i + 1 + (j + 1) * 157, s);
      return (a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy;
    };
    // ordered-dither each channel onto 1/28 steps: smooth light, still crisp pixels
    const out = (X, Y, r, g, b) => {
      const d = dz(X, Y) - 0.5, q = v => Math.max(0, Math.min(255, Math.round(Math.round(v * 28 + d * 0.9) / 28 * 255)));
      buf[Y * W + X] = (255 << 24 | q(b) << 16 | q(g) << 8 | q(r)) >>> 0;
    };
    const courseH = Math.max(5, Math.round(tp * 0.5));
    const blockW = Math.max(9, Math.round(tp * 0.85));
    const nRows = rows.length;
    for (let py = 0; py < ih; py++) {
      const ly = (py + 0.5) * ap, r = Math.floor(ly / t);
      if (r >= nRows) continue;
      const [a, b] = rows[r], next = rows[r + 1], prev = rows[r - 1];
      const dt = Math.floor(py - r * tp), db = Math.floor((r + 1) * tp - py - 0.5);
      const course = Math.floor(py / courseH);
      const cy = py % courseH;
      const stagger = (course & 1) ? Math.floor(blockW * 0.5) : 0;
      for (let px = 0; px < iw; px++) {
        const lx = (px + 0.5) * ap;
        if (lx < a * t || lx >= b * t) continue;
        const dl = Math.floor(px - a * tp), dr = Math.floor(b * tp - px - 0.5);
        const exB = !next || lx < next[0] * t || lx >= next[1] * t;
        const exT = !prev || lx < prev[0] * t || lx >= prev[1] * t;
        if (exB && (dl + db < 2 || dr + db < 2)) continue;
        if (exT && (dl + dt < 2 || dr + dt < 2)) continue;
        const X = px + pl, Y = py + pt, i = Y * W + X;
        solid[i] = 1;
        if (colTop[X] < 0) colTop[X] = Y;
        colBot[X] = Y;

        const bx = (px + stagger) % blockW, ex = blockW - 1 - bx;
        const bi = Math.floor((px + stagger) / blockW) + course * 31;
        const mortar = cy === 0 || bx === 0;
        const chip = !mortar && (cy === 1 || cy === courseH - 1) && (bx === 1 || ex === 0) && h1(bi * 7 + bx + cy * 3, 8) < 0.3;
        const depth = Y - pt;                                   // art pixels below the island's top
        const sideK = (px + 0.5 - half) / half * sunR;          // +1 on the sun's side
        let L;
        const crackC = !mortar && h1(bi, 15) < M.cracks;
        const crack = crackC && Math.abs(bx - (cy - 1) * (h1(bi, 16) < 0.5 ? 1 : -1) * 0.8 - (2 + h1(bi, 17) * (blockW - 5))) < 0.6;
        if (mortar || chip) L = M.mortarL + (h1(i, 9) - 0.5) * 0.05;
        else if (crack) L = M.mortarL + 0.04;
        else {
          L = 0.76 + (h1(bi, 5) - 0.5) * 0.17;
          if (cy === 1) L += 0.15; else if (cy === courseH - 1) L -= 0.11;
          const lit = sunR > 0 ? ex : bx - 1, away = sunR > 0 ? bx - 1 : ex;
          if (lit === 0) L += 0.08; else if (away === 0) L -= 0.09;
          L += (h1(i, 9) - 0.5) * 0.07 + (n2(px / 4, py / 4, 11) - 0.5) * 0.13;
        }
        L *= 1 + sideK * 0.1;
        if (dl < 2) L *= sunR < 0 ? 1.16 : 0.8;
        if (dr < 2) L *= sunR > 0 ? 1.16 : 0.8;
        // occlusion: under the grass cap, under each overhanging tier, and toward the underside
        let ao = 1 - 0.4 * Math.exp(-Math.max(0, depth - cap) / 3);
        if (r > 0) ao *= 1 - 0.3 * Math.exp(-dt / 2.4);
        ao *= 1 - 0.06 * r;
        if (exB && db < 3) ao *= 0.74 + db * 0.06;
        L *= ao;
        let cr = M.stone[0] * L, cg = M.stone[1] * L, cb = M.stone[2] * L;
        const hj = (h1(bi, 6) - 0.5) * 0.06; cr *= 1 + hj; cb *= 1 - hj;
        // warm key light on lit stone, cool sky fill in shade
        const wk = Math.max(0, Math.min(1, (L - 0.72) * 2.6)), ck = Math.max(0, Math.min(1, (0.7 - L) * 2));
        cr *= 1 + wk * 0.09; cb *= 1 - wk * 0.1;
        cr *= 1 - ck * 0.1; cg *= 1 - ck * 0.03; cb *= 1 + ck * 0.1;
        // bounce from below (lava, water, crystal light) grows toward the underside
        if (M.under) { const k = M.under[3] * Math.min(1, (py + 4) / ih) ** 1.5; cr *= 1 + (M.under[0] - 1) * k; cg *= 1 + (M.under[1] - 1) * k; cb *= 1 + (M.under[2] - 1) * k; }
        // wet or icy stone: a sharp specular glint on the lit top bevel
        if (M.wet && cy === 1 && !mortar && h1(i, 18) < M.wet) { cr = cr * 1.3 + 0.1; cg = cg * 1.3 + 0.12; cb = cb * 1.3 + 0.14; }
        // frost: pale crystals settle on the faces, thickest near the top
        if (M.frost && !mortar && h1(i, 19) < M.frost * (0.4 + Math.exp(-depth / 10))) { cr = cr * 0.4 + 0.58; cg = cg * 0.4 + 0.62; cb = cb * 0.4 + 0.7; }
        // green bounce from the grass just above
        if (M.bounce) { const k = 0.32 * Math.exp(-Math.max(0, depth - cap) / 5); cr *= 1 - k * 0.12; cg *= 1 + k * 0.1; cb *= 1 - k * 0.14; }
        // moss: in the seams, near the top, a little more on the shaded side
        if (M.moss) {
          const m = M.mossAmt + n2(px / 7, py / 5, 13) * 0.75 + (mortar ? 0.2 : 0) + 0.4 * Math.exp(-depth / 7) + (sideK < 0 ? 0.07 : 0) - (r > 1 ? 0.12 : 0);
          if (m > 0.78 || (mortar && m > 0.64)) {
            const mo = h1(i, 14) < 0.22 && !mortar ? M.moss[1] : M.moss[0], k = 0.65 + 0.45 * Math.min(1.2, L / 0.76);
            cr = mo[0] * k; cg = mo[1] * k; cb = mo[2] * k;
          }
        }
        // glowing seams (magma, void light, crystal veins) in a few mortar lines
        if (M.seam && (mortar || crack) && n2(px / 9, py / 6, 20) > 1 - M.seam[3]) { const f = 0.75 + h1(i, 21) * 0.35; cr = M.seam[0] * f; cg = M.seam[1] * f; cb = M.seam[2] * f; }
        out(X, Y, cr, cg, cb);
      }
    }

    // --- grass cap (grassy realms): layered turf with sunlit tips, a ragged lower edge with strands
    // hanging over the stone, and a soft contact shadow where it overhangs
    const shadeAt = (i, f) => { const v = buf[i]; const r = (v & 255) * f, g = (v >>> 8 & 255) * f, b = (v >>> 16 & 255) * f; buf[i] = (255 << 24 | b << 16 | g << 8 | r) >>> 0; };
    const grassy = st.lip === 'grass' && M.grass;
    if (grassy) {
      const Gs = M.grass;
      for (let X = 0; X < W; X++) {
        if (colTop[X] !== pt) continue;
        const px = X - pl, sideK = (px + 0.5 - half) / half * sunR;
        let d = Math.max(2, Math.round(cap * (0.8 + 0.4 * vn(px / st.lump, 1))));
        const hang = h1(X, 41) < 0.2 ? 1 + Math.floor(h1(X, 42) * 3) : 0;
        for (let k = 0; k < d + hang; k++) {
          const Y = pt + k, i = Y * W + X;
          if (!solid[i]) break;
          const f = k / d, sp = h1(i, 43);
          let c;
          if (k >= d) c = Gs[0];
          else if (k === 0) c = sideK > -0.2 && sp < 0.6 ? Gs[3] : Gs[2];
          else if (f < 0.45) c = sp < 0.12 ? Gs[3] : sp < 0.62 ? Gs[2] : Gs[1];
          else c = sp < 0.2 ? Gs[2] : f < 0.8 ? Gs[1] : Gs[0];
          buf[i] = pack(c); solid[i] = 1;
        }
        for (let k = 0; k < 3; k++) { const i = (pt + d + hang + k) * W + X; if (solid[i] === 1) shadeAt(i, 0.62 + k * 0.12); }
      }
    }

    // --- top lip: tidy coping with crisp sunlit highlight edge and clean underside trim
    const lipCol = new Int16Array(W);
    for (let X = 0; X < W; X++) {
      if (grassy || colTop[X] < 0 || colTop[X] !== pt) continue;
      const px = X - pl;
      let d = Math.round(cap * (0.86 + 0.28 * vn(px / st.lump, 1)));
      if (st.lip === 'snow') d += Math.round(Math.max(0, Math.sin(px * 0.55 + seed) * 1.3));
      d = Math.max(2, d);
      lipCol[X] = d;
      for (let k = 0; k < d; k++) {
        const Y = pt + k, i = Y * W + X;
        if (!solid[i]) break;
        let c;
        if (k === 0) c = C.hi;
        else if (k >= d - 1) c = C.lipDark;
        else c = C.lip;
        // snow keeps texture: soft blue hollows, a few sparkles, never one flat white
        if (st.lip === 'snow') { const nz = vn(px / 3 + k * 1.7, 27); if (k > 0 && k < d - 1) c = nz > 0.66 ? C.hi : nz < 0.3 ? C.lip2 : C.lip; if (k === 0 && h1(i, 28) < 0.12) c = C.lip; }
        if (st.lip === 'ash' && k > 0 && k < d - 1 && h1(i, 21) < 0.05) c = C.glow;
        if (st.lip === 'marble' && k === d - 2) c = C.trim;
        buf[i] = c;
      }
      // clean 1px cast shadow right beneath the lip
      const Y = pt + d, i = Y * W + X;
      if (solid[i]) buf[i] = ramp[ramp.length - 2];
    }

    // --- growth on top: tufts, snow mounds, crystals, coral
    const put = (X, Y, c) => { if (X >= 0 && X < W && Y >= 0 && Y < H && !solid[Y * W + X]) { buf[Y * W + X] = c; solid[Y * W + X] = 2; } };
    // grass blades are not baked: they go into a separate band so they can sway in the wind
    const blades = [];
    for (let X = 0; X < W; X++) {
      if (colTop[X] !== pt) continue;
      const r = h1(X, 31);
      if (st.top === 'grass' && grassy) {
        // blade clusters: denser in patches, darker at the root, sunlit tips (warmest on the sun's side)
        const Gs = M.grass, cl = vn((X - pl) / 5, 33), sideK = (X - pl + 0.5 - half) / half * sunR;
        if (r < 0.3 + cl * 0.5) {
          const hgt = 1 + Math.floor(h1(X, 32) * (1.5 + cl * 4));
          const cols = []; for (let k = 1; k <= hgt; k++) cols.push(pack(k === hgt ? (sideK > -0.3 ? Gs[3] : Gs[2]) : k > hgt * 0.5 ? Gs[2] : Gs[1]));
          blades.push({ X, cols });
        }
        if (r > 0.972) { const fl = M.flowers[Math.floor(h1(X, 34) * M.flowers.length)]; blades.push({ X, cols: [pack(Gs[1]), pack(Gs[1]), pack(fl)] }); }
      } else if (st.top === 'grass') {
        if (r < 0.42) { const hgt = 1 + Math.floor(h1(X, 32) * 3); for (let k = 1; k <= hgt; k++) put(X, pt - k, k === hgt ? C.hi : C.lip); }
        if (r > 0.965) { put(X, pt - 1, C.lip); put(X, pt - 2, C.flower); }
      } else if (st.top === 'snow') {
        const m = vn((X - pl) / 5, 9);
        if (m > 0.62) put(X, pt - 1, C.hi);
        if (m > 0.86) put(X, pt - 2, C.hi);
      } else if (st.top === 'shard') {
        if (r < 0.06 && colTop[X + 2] === pt) {
          const hh = 2 + Math.floor(h1(X, 33) * 4);
          for (let k = 1; k <= hh; k++) { put(X, pt - k, C.glow); if (k < hh - 1) put(X + 1, pt - k, C.lip2); }
        }
      } else if (st.top === 'coral') {
        if (r < 0.08) { const hh = 1 + Math.floor(h1(X, 33) * 3); for (let k = 1; k <= hh; k++) put(X, pt - k, k === hh ? C.flower : C.lip2); }
      } else if (st.top === 'dune') {
        const m = vn((X - pl) / 11, 9);
        if (m > 0.7) put(X, pt - 1, C.lip);
      } else if (st.top === 'ember') {
        if (r < 0.05) put(X, pt - 1, C.glow);
      }
    }

    // (no hanging growth: island undersides stay clean)

    // --- 1 px subtle, nearly invisible non-black realm-tinted edge (soft translucent alpha, ZERO black)
    const packA = (c, a) => ((a & 255) << 24 | c[2] << 16 | c[1] << 8 | c[0]) >>> 0;
    const rimLit = packA(st.c.rimLit, 122), rimShade = packA(st.c.rimShade, 108);
    for (let Y = 1; Y < H - 1; Y++) for (let X = 1; X < W - 1; X++) {
      const i = Y * W + X;
      if (solid[i]) continue;
      const hasRight = solid[i + 1] === 1;
      const hasLeft = solid[i - 1] === 1;
      const hasAbove = solid[i - W] === 1;
      const hasBelow = solid[i + W] === 1;
      if ((hasRight || hasBelow) && !hasAbove) buf[i] = rimLit;
      else if (hasLeft || hasAbove) buf[i] = rimShade;
    }
    g.putImageData(img, 0, 0);
    // the island's soft shadow and faint realm light on the air beneath it, fitted inside the sprite
    // (the old glow ran past the canvas and was cut off in a hard line)
    g.save();
    g.globalCompositeOperation = 'destination-over';
    const gx = pl + iw * 0.5, gy = pt + ih * 0.55, rx = iw * 0.5, ry = Math.max(4, Math.min(ih * 0.9, H - gy - 1));
    g.translate(gx, gy); g.scale(1, ry / rx);
    const gr = g.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
    gr.addColorStop(0, rgba(realm.tint || realm.top, 0.12));
    gr.addColorStop(0.6, rgba(realm.tint || realm.top, 0.05));
    gr.addColorStop(1, rgba(realm.tint || realm.top, 0));
    g.fillStyle = gr; g.fillRect(-rx, -rx, rx * 2, rx * 2);
    g.restore();
    // wind frames: three copies of the blade band with the tips leaning left, upright and right
    this.grass = null;
    if (blades.length) {
      const frames = [-1, 0, 1].map(lean => {
        const c = document.createElement('canvas'); c.width = W; c.height = pt;
        const bg = c.getContext('2d'), im = bg.createImageData(W, pt), bb = new Uint32Array(im.data.buffer);
        for (const bl of blades) bl.cols.forEach((col, k) => {
          const Y = pt - 1 - k, X = bl.X + (k >= 2 || (k >= 1 && bl.cols.length <= 2) ? lean : 0);
          if (Y >= 0 && X >= 0 && X < W) bb[Y * W + X] = col;
        });
        bg.putImageData(im, 0, 0); return c;
      });
      this.grass = frames;
    }
    this.sprite = cv; this.spriteRealm = realm.id; this.spriteAp = ap;
    this.spriteGeo = { pl, pt };
  }

  // realm look for islands: lip material, top growth, hanging growth, subtle non-black rims & rune trim
  static style(realm) {
    const cache = Island._st || (Island._st = {});
    if (cache[realm.id]) return cache[realm.id];
    const rgb = h => hexToRgb(h);
    const mix = (a, b, f) => a.map((v, i) => Math.round(v + (b[i] - v) * f));
    const rockRaw = rgb(realm.rock), darkRaw = rgb(realm.rockDark);
    // lip colours lose a quarter of their chroma outside the green realms, so tops read as a
    // material (moss, frost, ash, crystal) instead of a neon strip
    const calm = c => { const l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11, f = realm.id === 'verdant' || realm.id === 'mire' ? 0 : 0.25; return c.map(v => Math.round(v + (l - v) * f)); };
    const top = calm(rgb(realm.top)), topD = calm(rgb(realm.topDark));
    const tint = rgb(realm.tint || realm.top), white = [255, 255, 255];
    const S = {
      verdant: { lip: 'grass', top: 'grass', hang: 'root', flower: [255, 214, 120],
        stone: [92, 100, 96], grass: [[34, 66, 34], [60, 112, 44], [104, 160, 58], [206, 228, 112]],
        moss: [[46, 84, 40], [82, 124, 52]], flowers: [[255, 242, 200], [255, 212, 110], [242, 162, 192]], hangC: [86, 158, 124], hangHi: [158, 236, 190], drip: true, rim: [94, 198, 174] },
      ember:   { stone: [74, 60, 58], cracks: 0.3, seam: [255, 122, 40, 0.1], under: [1.3, 0.92, 0.78, 0.4], lip: 'ash', top: 'ember', hang: 'drip', glow: [255, 148, 62], hangC: [255, 112, 48], hangHi: [255, 214, 126], rim: [238, 132, 74] },
      reef:    { stone: [86, 108, 116], wet: 0.28, moss: [[38, 94, 86], [70, 138, 118]], under: [0.86, 1.05, 1.16, 0.3], lip: 'grass', top: 'coral', hang: 'kelp', flower: [255, 136, 162], hangC: [56, 176, 148], hangHi: [132, 238, 206], drip: true, rim: [78, 212, 224] },
      frost:   { stone: [118, 130, 152], frost: 0.14, wet: 0.12, under: [0.95, 1.0, 1.1, 0.2], lip: 'snow', top: 'snow', hang: 'icicle', hangC: [158, 212, 248], hangHi: [238, 250, 255], drip: true, lump: 5, rim: [142, 204, 248] },
      storm:   { stone: [86, 84, 106], cracks: 0.12, wet: 0.06, under: [1.0, 0.9, 1.16, 0.3], lip: 'grass', top: 'grass', hang: 'root', flower: [216, 234, 255], hangC: [108, 102, 196], hangHi: [172, 164, 248], rim: [152, 142, 242] },
      mire:    { stone: [78, 90, 72], mossAmt: 0.12, under: [0.95, 1.08, 0.9, 0.25], lip: 'grass', top: 'grass', hang: 'drip', flower: [226, 134, 255], hangC: [134, 192, 68], hangHi: [204, 246, 126], drip: true, rim: [134, 202, 86] },
      void:    { stone: [60, 54, 84], cracks: 0.22, seam: [196, 140, 255, 0.07], under: [1.04, 0.9, 1.2, 0.35], lip: 'grass', top: 'shard', hang: 'tendril', glow: [218, 172, 255], hangC: [144, 96, 224], hangHi: [230, 196, 255], rim: [182, 126, 248] },
      caverns: { stone: [62, 80, 90], wet: 0.24, seam: [120, 255, 236, 0.05], under: [0.86, 1.12, 1.14, 0.4], lip: 'grass', top: 'shard', hang: 'crystal', glow: [176, 255, 244], hangC: [94, 216, 206], hangHi: [218, 255, 252], rim: [96, 232, 220] },
      dunes:   { stone: [196, 166, 124], mortarL: 0.58, cracks: 0.16, lip: 'sand', top: 'dune', hang: 'trickle', hangC: [228, 190, 132], hangHi: [248, 222, 166], lump: 14, rim: [228, 164, 94] },
      citadel: { stone: [186, 180, 200], mortarL: 0.62, cracks: 0.04, lip: 'marble', top: 'none', hang: 'none', trim: [246, 206, 102], hangC: [246, 206, 102], hangHi: [255, 236, 174], rim: [194, 176, 244] },
    }[realm.id] || { lip: 'grass', top: 'grass', hang: 'root', hangC: darkRaw, hangHi: rockRaw, rim: mix(rockRaw, tint, 0.5) };
    // lift rock tones with the realm's spirit rim so islands read richly colored and never muddy or black
    const rock = mix(rockRaw, S.rim, 0.24);
    const dark = mix(darkRaw, S.rim, 0.30);
    const lit = mix(rock, white, 0.28);
    const deepChroma = mix(dark, S.rim, 0.38);
    // stone material: the realm's rock pulled toward a natural grey (no flat tinted tiles), scaled so a
    // brick face at normal light lands on the rock colour; grassy realms add a turf ramp, moss and bounce
    const grey = c => { const l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; return [l, l, l]; };
    const stoneRgb = S.stone || mix(rockRaw, grey(rockRaw), 0.3);
    const grassLip = S.lip === 'grass' && (S.top === 'grass' || S.top === 'coral');
    const m = {
      stone: stoneRgb.map(v => v / 255 / 0.76),
      grass: S.grass || (grassLip ? [mix(topD, [0, 0, 0], 0.4), topD, top, mix(top, white, 0.2)] : null),
      moss: grassLip ? (S.moss || [mix(topD, darkRaw, 0.35), mix(topD, top, 0.3)]).map(c => c.map(v => v / 255)) : null,
      bounce: grassLip, flowers: S.flowers || [S.flower || white],
      mossAmt: S.mossAmt || 0, mortarL: S.mortarL || 0.4, cracks: S.cracks || 0.06,
      wet: S.wet || 0, frost: S.frost || 0,
      under: S.under || null, seam: S.seam ? [...S.seam.slice(0, 3).map(v => v / 255), S.seam[3]] : null,
    };
    const st = {
      m,
      lip: S.lip, top: S.top, hang: S.hang, drip: !!S.drip,
      cap: S.lip === 'snow' ? 0.4 : S.lip === 'sand' ? 0.36 : 0.32,
      lump: S.lump || 7, speck: S.lip === 'sand' ? 0.18 : 0.12,
      hangP: S.hang === 'none' ? -1 : S.hang === 'icicle' || S.hang === 'crystal' ? 0.32 : 0.4,
      hangLen: S.hang === 'trickle' ? 8 : 12,
      rock: [lit, mix(rock, lit, 0.45), rock, mix(rock, dark, 0.45), dark, deepChroma],
      c: {
        hi: S.lip === 'snow' ? [240, 246, 255] : mix(top, white, 0.26), lip: top, lip2: mix(top, topD, 0.45), lipDark: topD,
        flower: S.flower || white, glow: S.glow || mix(top, white, 0.5), trim: S.trim || topD,
        hang: S.hangC, hangHi: S.hangHi,
        rune: mix(tint, white, 0.2), runeHi: mix(tint, white, 0.65),
        rimLit: mix(rock, top, 0.55), rimShade: mix(dark, S.rim, 0.42),
      },
    };
    return (cache[realm.id] = st);
  }
}

/* ------------------------------------------------------------- backdrop decor
   Realm-specific scenery painted into the pre-rendered backdrop (drawn once per realm
   and view size, so it costs nothing per frame). sky: after the sun; far: on the
   farthest ridge; near: over the nearest ridge. */
// the Radiant Citadel's painted castle: once it loads, the cached backdrop is redrawn with it
const CITADEL_IMG = new Image();
CITADEL_IMG.decoding = 'async';
CITADEL_IMG.onload = () => { if (typeof Backdrop !== 'undefined') Backdrop.invalidate(); };
// (Ragdoll Spirits paints its own sky sanctums in code: no castle image is loaded)

// the castle, prepared once: lifted slightly to hold up under the backdrop's dimming, and its bottom
// 10% faded to nothing, so no hard image edge can ever show
let citadelCv = null;
function citadelFaded(realm) {
  if (citadelCv) return citadelCv;
  const im = CITADEL_IMG, cv = document.createElement('canvas');
  cv.width = im.naturalWidth; cv.height = im.naturalHeight;
  const c = cv.getContext('2d');
  // the art is already painted in this realm's palette: just lift it a little so it holds up
  // under the backdrop's overall dimming
  c.filter = 'saturate(1.28) brightness(1.22) contrast(1.04)';
  c.drawImage(im, 0, 0);
  c.filter = 'none';
  c.globalCompositeOperation = 'destination-in';
  const m = c.createLinearGradient(0, 0, 0, cv.height);
  m.addColorStop(0, '#000'); m.addColorStop(0.985, '#000'); m.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = m; c.fillRect(0, 0, cv.width, cv.height);
  citadelCv = cv;
  return cv;
}

// where the castle's bottom edge sits: just below the nearer dune's lowest point across its width
const CITADEL_W = 648;
const SAND_RESERVE = 6;   // px of the front dune that is live, drifting sand instead of baked into the backdrop
function citadelFoot(realm, rawRidge) {
  const cx = W * realm.sunPos[0];
  let foot = 0;
  for (let x = cx - CITADEL_W / 2 - 20; x <= cx + CITADEL_W / 2 + 20; x += 6) foot = Math.max(foot, rawRidge(1, x));
  return foot + 7;
}

// the snowfield backdrop's focal tree (painted) and where the mid treeline's pines stand (the trailer's eyes peek
// out from some of them)
const XMAS_TREE = new Image();
XMAS_TREE.decoding = 'async';
XMAS_TREE.onload = () => { if (typeof Backdrop !== 'undefined') Backdrop.invalidate(); };
XMAS_TREE.src = 'assets/img/xmas_tree.webp';
const WINTER_TREES = [];
// the painted tree graded into the night: a little less saturated and bright, a cool moonlit cast over
// the greens and snow, while its lights and star keep their warmth
let xmasCv = null;
function xmasTreeGraded(realm) {
  if (xmasCv) return xmasCv;
  const im = XMAS_TREE, cv = document.createElement('canvas');
  cv.width = im.naturalWidth; cv.height = im.naturalHeight;
  const c = cv.getContext('2d');
  c.filter = 'saturate(0.78) brightness(0.86) contrast(0.95)';
  c.drawImage(im, 0, 0);
  c.filter = 'none';
  c.globalCompositeOperation = 'source-atop';
  const tint = c.createLinearGradient(0, 0, 0, cv.height);
  tint.addColorStop(0, rgba(realm.sky[1], 0.12)); tint.addColorStop(1, rgba(realm.sky[1], 0.26));
  c.fillStyle = tint; c.fillRect(0, 0, cv.width, cv.height);
  // bring the lights and star back up so they still glow against the cooler tree
  c.globalCompositeOperation = 'lighter';
  c.filter = 'brightness(0.9)';
  const lum = document.createElement('canvas'); lum.width = cv.width; lum.height = cv.height;
  const lc = lum.getContext('2d'); lc.drawImage(im, 0, 0);
  const d = lc.getImageData(0, 0, lum.width, lum.height), px = d.data;
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i], g = px[i + 1], b = px[i + 2], warm = r > 200 && g > 150 && b < 170 && r - b > 50;
    if (!warm) px[i + 3] = 0; else px[i + 3] = Math.min(px[i + 3], 120);
  }
  lc.putImageData(d, 0, 0);
  c.drawImage(lum, 0, 0);
  c.filter = 'none';
  xmasCv = cv;
  return cv;
}

// a flat, clean pine: three tiers, no outline or noise; optional snow resting along each tier
function flatPine(g, x, base, h, col, snow) {
  g.fillStyle = col;
  g.fillRect(x - h * 0.025, base - h * 0.1, h * 0.05, h * 0.1);
  for (let k = 0; k < 3; k++) {
    const by = base - h * 0.08 - k * h * 0.24, tw = h * 0.36 * (1 - k * 0.24), top = by - h * (0.42 - k * 0.04);
    g.fillStyle = col;
    g.beginPath(); g.moveTo(x - tw, by); g.lineTo(x, top); g.lineTo(x + tw, by); g.closePath(); g.fill();
    if (snow) {
      g.fillStyle = 'rgba(240,247,255,0.9)';
      g.beginPath(); g.moveTo(x - tw, by); g.quadraticCurveTo(x, by - h * 0.07, x + tw, by); g.quadraticCurveTo(x, by - h * 0.02, x - tw, by); g.closePath(); g.fill();
    }
  }
}

const DECOR = {
  // Spirit realms: every world sits under a great spirit sigil (a rune ring around its sun or moon),
  // distant floating isles trail their roots in the haze, and shrine gates and rune stones stand on
  // the far ridge with a faint glow in the realm's tint. Placed on a seeded rhythm, never at random.
  spirit: {
    sky(g, realm, x0, x1, y0, y1) {
      const rng = mulberry32(realm.id.length * 131 + realm.name.length * 7);
      const sx = W * realm.sunPos[0], sy = H * realm.sunPos[1];
      if (!realm.showSun) {
        // a pale spirit moon with a darker crescent bite
        const mg = g.createRadialGradient(sx, sy, 0, sx, sy, 260);
        mg.addColorStop(0, rgba(realm.sun, 0.34)); mg.addColorStop(0.25, rgba(realm.sun, 0.1)); mg.addColorStop(1, rgba(realm.sun, 0));
        g.fillStyle = mg; g.fillRect(x0, y0, x1 - x0, y1 - y0);
        g.fillStyle = rgba(realm.sun, 0.9);
        g.beginPath(); g.arc(sx, sy, 40, 0, TAU); g.fill();
        g.fillStyle = rgba(realm.sky[0], 0.55);
        g.beginPath(); g.arc(sx + 15, sy - 8, 34, 0, TAU); g.fill();
      }
      // the sigil: two rune rings, tick marks and four small glyph diamonds
      g.save(); g.translate(sx, sy);
      g.strokeStyle = rgba(realm.sun, 0.22); g.lineWidth = 2;
      g.beginPath(); g.arc(0, 0, 92, 0, TAU); g.stroke();
      g.strokeStyle = rgba(realm.sun, 0.13); g.lineWidth = 1.5;
      g.beginPath(); g.arc(0, 0, 124, 0, TAU); g.stroke();
      g.strokeStyle = rgba(realm.sun, 0.2); g.lineWidth = 2;
      for (let i = 0; i < 36; i++) {
        const a = i / 36 * TAU, r0 = 98, r1 = i % 3 === 0 ? 116 : 106;
        g.beginPath(); g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); g.stroke();
      }
      g.fillStyle = rgba(realm.sun, 0.3);
      for (let i = 0; i < 4; i++) {
        const a = i / 4 * TAU + Math.PI / 4, cx = Math.cos(a) * 124, cy = Math.sin(a) * 124;
        g.beginPath(); g.moveTo(cx, cy - 9); g.lineTo(cx + 6, cy); g.lineTo(cx, cy + 9); g.lineTo(cx - 6, cy); g.closePath(); g.fill();
      }
      g.restore();
      // far floating isles with hanging roots
      const isleCol = mixHex(realm.hills[0], realm.sky[1], 0.55);
      for (let i = 0; i < 5; i++) {
        const ix = lerp(x0, x1, (i + 0.2 + rng() * 0.6) / 5), iy = H * (0.2 + rng() * 0.2), iw = 70 + rng() * 90;
        if (Math.abs(ix - sx) < 170 && Math.abs(iy - sy) < 150) continue;
        g.globalAlpha = 0.55 + rng() * 0.25;
        g.fillStyle = isleCol;
        g.beginPath(); g.moveTo(ix - iw / 2, iy);
        g.quadraticCurveTo(ix, iy - iw * 0.12, ix + iw / 2, iy);
        g.lineTo(ix + iw * 0.12, iy + iw * 0.5); g.lineTo(ix - iw * 0.08, iy + iw * 0.42); g.closePath(); g.fill();
        g.strokeStyle = isleCol; g.lineWidth = 1.5;
        for (let k = 0; k < 4; k++) {
          const rx = ix - iw * 0.3 + k * iw * 0.2, rl = iw * (0.25 + rng() * 0.35);
          g.beginPath(); g.moveTo(rx, iy + 6); g.quadraticCurveTo(rx + 6, iy + rl * 0.6, rx - 3, iy + rl); g.stroke();
        }
        // a tiny shrine on top
        g.fillRect(ix - 2, iy - iw * 0.18, 4, iw * 0.12);
        g.fillRect(ix - 9, iy - iw * 0.2, 18, 3);
      }
      g.globalAlpha = 1;
    },
    far(g, realm, x0, x1, y0, y1, ridgeY) {
      const rng = mulberry32(realm.name.length * 977 + 3);
      const col = mixHex(realm.hills[0], realm.hills[1], 0.55);
      for (let x = x0 + 120 + rng() * 200; x < x1; x += 380 + rng() * 360) {
        const gy = ridgeY(1, x) + 14, kind = rng();
        g.fillStyle = col;
        if (kind < 0.5) {
          // shrine gate: two posts, an upswept top beam and a tie beam
          const h = 120 + rng() * 80, w = h * 0.85, pw = h * 0.08;
          g.fillRect(x - w * 0.36 - pw / 2, gy - h, pw, h);
          g.fillRect(x + w * 0.36 - pw / 2, gy - h, pw, h);
          g.fillRect(x - w * 0.45, gy - h * 0.78, w * 0.9, h * 0.06);
          g.beginPath();
          g.moveTo(x - w * 0.62, gy - h * 1.08);
          g.quadraticCurveTo(x, gy - h * 0.98, x + w * 0.62, gy - h * 1.08);
          g.lineTo(x + w * 0.56, gy - h * 0.95); g.quadraticCurveTo(x, gy - h * 0.89, x - w * 0.56, gy - h * 0.95);
          g.closePath(); g.fill();
        } else {
          // rune stone with a softly glowing glyph
          const h = 80 + rng() * 90, w = h * 0.32;
          g.beginPath(); g.moveTo(x - w / 2, gy); g.lineTo(x - w * 0.38, gy - h); g.quadraticCurveTo(x, gy - h * 1.12, x + w * 0.38, gy - h); g.lineTo(x + w / 2, gy); g.closePath(); g.fill();
          const ry = gy - h * 0.62, gl = g.createRadialGradient(x, ry, 0, x, ry, 30);
          gl.addColorStop(0, rgba(realm.tint, 0.55)); gl.addColorStop(1, rgba(realm.tint, 0));
          g.fillStyle = gl; g.fillRect(x - 30, ry - 30, 60, 60);
          g.strokeStyle = rgba(realm.tint, 0.85); g.lineWidth = 2;
          g.beginPath(); g.moveTo(x, ry - 11); g.lineTo(x, ry + 11); g.moveTo(x - 7, ry - 4); g.lineTo(x, ry + 3); g.lineTo(x + 7, ry - 4); g.stroke();
        }
      }
    },
  },
  // Snowfield backdrop (unused by the realms): a calm, composed night. One focal point (the lit tree, dead centre), mirrored cabins,
  // pines in an even rhythm whose heights rise toward the tree, three depth values (far / mid / near)
  // and one warm accent. Nothing is scattered at random.
  winter: {
    sky(g, realm, x0, x1, y0, y1) {
      // sparse stars on a golden-ratio sequence: even, never clumped; they fade toward the horizon
      for (let i = 1; i <= 42; i++) {
        const u = (i * 0.6180339887) % 1, v = (i * 0.7548776662) % 1;
        const x = lerp(x0, x1, u), y = lerp(y0 + 20, H * 0.46, v * v);
        const k = 1 - v * 0.85, big = i % 7 === 0;
        g.globalAlpha = 0.18 + k * 0.5; g.fillStyle = '#eef4ff';
        g.beginPath(); g.arc(x, y, big ? 1.7 : 1.1, 0, TAU); g.fill();
      }
      g.globalAlpha = 1;
      // a single aurora band: one smooth, faint ribbon arcing across the sky
      g.save(); g.globalCompositeOperation = 'lighter';
      const band = (x) => H * 0.2 + Math.sin(x * 0.0024 + 0.6) * 34;
      const gr = g.createLinearGradient(0, H * 0.06, 0, H * 0.3);
      gr.addColorStop(0, 'rgba(110,240,200,0.02)'); gr.addColorStop(0.65, 'rgba(110,240,200,0.09)'); gr.addColorStop(1, 'rgba(110,240,200,0)');
      g.filter = 'blur(28px)';   // no edges: the band dissolves into the sky
      g.fillStyle = gr; g.beginPath(); g.moveTo(x0, band(x0) - 90);
      for (let x = x0; x <= x1 + 20; x += 20) g.lineTo(x, band(x) - 90);
      for (let x = x1 + 20; x >= x0; x -= 20) g.lineTo(x, band(x) + 14);
      g.closePath(); g.fill();
      g.filter = 'none';
      g.restore();
    },
    far(g, realm, x0, x1, y0, y1, ridgeY) {
      const cx = W * 0.5, base = H * 0.64;
      WINTER_TREES.length = 0;
      // each treeline stands on its own rolling snow bank: trunks are planted in snow, and the
      // gentle roll of the bank keeps the row from reading as a ruler-straight line
      const row = (y, gap, h0, h1, col, bank, roll, skip, keep) => {
        const ground = x => y + Math.sin((x - cx) * 0.0062) * roll + Math.sin((x - cx) * 0.0151 + 1.1) * roll * 0.35;
        for (let k = -16; k <= 16; k++) {
          const x = cx + k * gap; if (x < x0 - 80 || x > x1 + 80 || Math.abs(k) < skip) continue;
          const t = Math.cos(Math.min(1, Math.abs(x - cx) / (W * 0.62)) * Math.PI / 2);
          const h = lerp(h0, h1, t) * (k % 2 ? 0.88 : 1);                      // a gentle tall-short rhythm
          flatPine(g, x, ground(x) + 6, h, col, false);
          if (keep) WINTER_TREES.push({ x, y: ground(x), h });
        }
        // the bank: a soft snow surface just above the trunks' feet, fading into the hill below
        const gr = g.createLinearGradient(0, y - roll, 0, y + 90);
        gr.addColorStop(0, bank); gr.addColorStop(1, rgba(bank, 0));
        g.fillStyle = gr; g.beginPath(); g.moveTo(x0 - 20, y + 120);
        for (let x = x0 - 20; x <= x1 + 20; x += 16) g.lineTo(x, ground(x) - 1);
        g.lineTo(x1 + 20, y + 120); g.closePath(); g.fill();
      };
      row(base + 8, 54, 44, 74, '#8ea7c8', '#c3d6ec', 9, 2, false);
      row(base + 34, 78, 60, 100, '#5f7898', '#a9c3df', 12, 2, true);
      // two cabins, mirrored either side of the tree
      for (const side of [-1, 1]) {
        const hx = cx + side * 215, w = 88, h = 50, by = base + 40, peak = by - h - 36;
        g.fillStyle = '#3f4c67'; g.fillRect(hx - w / 2, by - h, w, h);                      // walls
        g.fillStyle = '#35405a'; g.fillRect(hx + side * 22 - 5, peak + 8, 10, 26);           // chimney
        g.fillStyle = '#eef4fb'; g.fillRect(hx + side * 22 - 7, peak + 5, 14, 5);
        g.fillStyle = '#eef4fb';                                                              // snow-laden roof with a soft overhang
        g.beginPath(); g.moveTo(hx - w / 2 - 10, by - h + 4); g.lineTo(hx, peak); g.lineTo(hx + w / 2 + 10, by - h + 4);
        g.quadraticCurveTo(hx + w / 2, by - h + 9, hx + w / 2 - 6, by - h + 4); g.lineTo(hx - w / 2 + 6, by - h + 4);
        g.quadraticCurveTo(hx - w / 2, by - h + 9, hx - w / 2 - 10, by - h + 4); g.closePath(); g.fill();
        const wx = hx - side * 16 - 9;                                                        // one warm window, a door
        g.fillStyle = '#ffcf7a'; g.fillRect(wx, by - h + 15, 18, 15);
        g.fillStyle = '#2d3650'; g.fillRect(hx + side * 16 - 7, by - 24, 14, 24);
        g.save(); g.globalCompositeOperation = 'lighter';
        const wg = g.createRadialGradient(wx + 9, by - h + 22, 0, wx + 9, by - h + 22, 64);
        wg.addColorStop(0, 'rgba(255,190,110,0.22)'); wg.addColorStop(1, 'rgba(255,190,110,0)');
        g.fillStyle = wg; g.fillRect(wx - 64, by - h - 42, 146, 146); g.restore();
      }
      // the focal tree (painted), planted in its own small drift
      // the tree's foot sinks behind the next snow layer (drawn after this), like the citadel's castle:
      // the trunk sits just below that layer's highest point across the trunk, so it is hidden
      const th = 300;
      let ridgeTop = Infinity;
      for (let x = cx - 30; x <= cx + 30; x += 5) ridgeTop = Math.min(ridgeTop, ridgeY(1, x));
      const tb = ridgeTop + th * 0.11;
      if (XMAS_TREE.complete && XMAS_TREE.naturalWidth) {
        const tw = th * XMAS_TREE.naturalWidth / XMAS_TREE.naturalHeight;
        g.drawImage(xmasTreeGraded(realm), cx - tw * 0.502, tb - th * 0.985, tw, th);
      } else flatPine(g, cx, tb, th * 0.9, '#24584a', true);
    },
    near(g, realm, x0, x1, y0, y1) {
      // dark pines framing the edges, mirrored, each planted in a dark snow drift
      for (const side of [-1, 1]) {
        for (const [d, h] of [[0.47, 380], [0.4, 280]]) flatPine(g, W * (0.5 + side * d), H * 0.98, h, '#16283a', false);
        const ex = side < 0 ? x0 - 40 : x1 + 40, ix = W * (0.5 + side * 0.3);
        const dg = g.createLinearGradient(0, H * 0.9, 0, H);
        dg.addColorStop(0, '#3a526e'); dg.addColorStop(1, '#22364c');
        g.fillStyle = dg;
        g.beginPath(); g.moveTo(ex, H * 0.915); g.quadraticCurveTo(W * (0.5 + side * 0.42), H * 0.9, ix, H * 0.99); g.lineTo(ix, y1 + 10); g.lineTo(ex, y1 + 10); g.closePath(); g.fill();
      }
    },
  },
  citadel: {
    // the dune in front of the castle dips to just above the image's bottom edge, so it hides the
    // cut and as little of the castle as possible, easing back into its natural shape either side
    shapeRidge(realm, li, x, raw, cache) {
      const yy = raw(li, x);
      if (li !== 1 || !(CITADEL_IMG.complete && CITADEL_IMG.naturalWidth)) return yy;
      if (cache.foot == null) cache.foot = citadelFoot(realm, raw);
      const cx = W * realm.sunPos[0], half = CITADEL_W / 2 + 10, ease = 150;
      const dx = Math.abs(x - cx), t = clamp((half + ease - dx) / ease, 0, 1), wgt = t * t * (3 - 2 * t);
      const lip = cache.foot - 9 - (Math.sin(x * 0.011) * 0.5 + 0.5) * 3;   // a gentle sandy roll, always above the cut
      // polynomial soft max: rounds the corner where the dip meets the dune, overshooting at most k/4 = 2.5 px
      const k = 10, q = Math.max(k - Math.abs(yy - lip), 0) / k, smax = Math.max(yy, lip) + q * q * k / 4;
      const shaped = lerp(yy, smax, wgt);
      // the live sand (Backdrop.drawSand) sits on top of this baked layer: a thinner reserve in front of the
      // castle (so the cut stays covered with the sand at its lowest), easing to the full reserve elsewhere
      return shaped + lerp(SAND_RESERVE, 2.5, wgt);
    },
    sky(g, realm, x0, x1, y0, y1) {
      const sx = W * realm.sunPos[0], sy = H * realm.sunPos[1];
      // god rays fanning down from the sun
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 11; i++) {
        const a = Math.PI * (0.14 + i * 0.072), len = 1300, w = 0.022 + (i % 3) * 0.012;
        const gr = g.createLinearGradient(sx, sy, sx + Math.cos(a) * len, sy + Math.sin(a) * len);
        gr.addColorStop(0, 'rgba(255,236,180,0.22)'); gr.addColorStop(1, 'rgba(255,236,180,0)');
        g.fillStyle = gr;
        g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + Math.cos(a - w) * len, sy + Math.sin(a - w) * len); g.lineTo(sx + Math.cos(a + w) * len, sy + Math.sin(a + w) * len); g.closePath(); g.fill();
      }
      // a golden halo ring around the sun
      g.strokeStyle = 'rgba(255,226,150,0.55)'; g.lineWidth = 3;
      g.beginPath(); g.ellipse(sx, sy, 92, 92, 0, 0, TAU); g.stroke();
      g.strokeStyle = 'rgba(255,240,200,0.25)'; g.lineWidth = 10;
      g.beginPath(); g.ellipse(sx, sy, 128, 128, 0, 0, TAU); g.stroke();
      g.restore();
      // soft cream cloud banks low in the sky
      const rng = mulberry32(4242);
      for (let i = 0; i < 9; i++) {
        const cx = lerp(x0, x1, rng()), cy = H * (0.36 + rng() * 0.12), rw = 140 + rng() * 160;
        for (let k = 0; k < 4; k++) {
          const gx = cx + (k - 1.5) * rw * 0.4, gy = cy + Math.sin(k * 1.7) * 10, rr = rw * (0.35 + 0.15 * Math.sin(k * 2.3 + i));
          const cg = g.createRadialGradient(gx, gy, 0, gx, gy, rr);
          cg.addColorStop(0, 'rgba(255,240,214,0.42)'); cg.addColorStop(1, 'rgba(255,240,214,0)');
          g.fillStyle = cg; g.fillRect(gx - rr, gy - rr, rr * 2, rr * 2);
        }
      }
      // distant floating sky-islands: stepped rock like the arena's, a golden rim, a little shrine
      for (const [fx, fy, fw, shrine] of [[0.12, 0.3, 150, true], [0.86, 0.24, 110, true]]) {
        const ix = W * fx, iy = H * fy, t = fw / 5;
        const rows = [[0, 5], [0.6, 4.4], [1.3, 3.7], [2, 3]];
        rows.forEach(([a, bb], r) => {
          g.fillStyle = mixHex('#b48aa8', '#6d4f74', r / 3);
          g.beginPath(); g.roundRect(ix - fw / 2 + a * t, iy + r * t * 0.8, (bb - a) * t, t * 0.8 + 1, r ? 0 : 4); g.fill();
        });
        g.fillStyle = 'rgba(255,233,170,0.9)'; g.beginPath(); g.roundRect(ix - fw / 2, iy - 3, fw, 6, 3); g.fill();
        if (shrine) {
          const sx2 = ix + fw * 0.12, sw = fw * 0.16, sh = fw * 0.32;
          g.fillStyle = '#f4e2c2'; g.fillRect(sx2 - sw / 2, iy - sh, sw, sh);
          g.fillStyle = '#ffd36e'; g.beginPath(); g.moveTo(sx2 - sw / 2 - 3, iy - sh); g.quadraticCurveTo(sx2, iy - sh - sw * 1.1, sx2 + sw / 2 + 3, iy - sh); g.closePath(); g.fill();
          g.fillStyle = '#fff3c8'; g.fillRect(sx2 - sw * 0.15, iy - sh * 0.7, sw * 0.3, sh * 0.35);
        }
        const lg = g.createLinearGradient(0, iy + t * 3, 0, iy + t * 7);
        lg.addColorStop(0, 'rgba(255,236,180,0.32)'); lg.addColorStop(1, 'rgba(255,236,180,0)');
        g.fillStyle = lg; g.fillRect(ix - 2, iy + t * 3, 4, t * 4);
      }
    },
    // the citadel itself, rising from the farthest ridge under the sun: the painted castle
    // (assets/img/citadel.webp), with the drawn one below as a stand-in until it has loaded
    far(g, realm, x0, x1, y0, y1, ridgeY) {
      const cx = W * realm.sunPos[0], base = H * 0.6;
      if (CITADEL_IMG.complete && CITADEL_IMG.naturalWidth) {
        // the painted castle sits BETWEEN the sand layers, dead centre: drawn after the farthest
        // (lightest) dune and before the next one, its foot sunk into that nearer layer
        const w = CITADEL_W, h = w * CITADEL_IMG.naturalHeight / CITADEL_IMG.naturalWidth;
        // the foot goes below the nearer dune's LOWEST point across the castle's full width (plus a
        // margin), so the image's bottom edge is always under sand; its last strip also fades out
        const foot = citadelFoot(realm, ridgeY);
        const gl = g.createRadialGradient(cx, foot - h * 0.55, 0, cx, foot - h * 0.55, 480);
        gl.addColorStop(0, 'rgba(255,232,175,0.48)'); gl.addColorStop(1, 'rgba(255,230,170,0)');
        g.fillStyle = gl; g.fillRect(cx - 480, foot - h - 140, 960, h + 260);
        g.globalAlpha = 0.95;
        g.drawImage(citadelFaded(realm), cx - w / 2, foot - h, w, h);
        g.globalAlpha = 1;
        return;
      }
      const stone = '#f4e2c2', shadow = '#d9bd92', gold = '#ffd36e', win = '#fff3c8';
      const tower = (x, w, h, roof, domeH) => {
        // body with a lit left and shaded right face
        g.fillStyle = stone; g.fillRect(x - w / 2, base - h, w, h);
        g.fillStyle = shadow; g.fillRect(x + w * 0.12, base - h, w * 0.38, h);
        // gold trim bands
        g.fillStyle = gold; g.fillRect(x - w / 2 - 2, base - h, w + 4, 5); g.fillRect(x - w / 2, base - h * 0.55, w, 3);
        // tall arched windows, glowing
        for (let wy = base - h + 22; wy < base - 26; wy += 34) {
          g.fillStyle = win; g.beginPath(); g.roundRect(x - w * 0.12, wy, w * 0.24, 18, [w * 0.12, w * 0.12, 0, 0]); g.fill();
        }
        // roof: dome or spire
        if (roof === 'dome') {
          g.fillStyle = gold;
          g.beginPath(); g.moveTo(x - w / 2 - 4, base - h); g.bezierCurveTo(x - w / 2, base - h - domeH, x + w / 2, base - h - domeH, x + w / 2 + 4, base - h); g.closePath(); g.fill();
          g.fillStyle = 'rgba(255,255,255,0.45)'; g.beginPath(); g.ellipse(x - w * 0.18, base - h - domeH * 0.5, w * 0.1, domeH * 0.25, -0.4, 0, TAU); g.fill();
          g.fillStyle = gold; g.fillRect(x - 2, base - h - domeH - 30, 4, 34);
          g.beginPath(); g.arc(x, base - h - domeH - 32, 5, 0, TAU); g.fill();
        } else {
          g.fillStyle = gold;
          g.beginPath(); g.moveTo(x - w / 2 - 3, base - h); g.lineTo(x, base - h - domeH); g.lineTo(x + w / 2 + 3, base - h); g.closePath(); g.fill();
          g.fillStyle = shadow; g.beginPath(); g.moveTo(x, base - h - domeH); g.lineTo(x + w / 2 + 3, base - h); g.lineTo(x + w * 0.1, base - h); g.closePath(); g.globalAlpha = 0.35; g.fill(); g.globalAlpha = 1;
          // a pennant
          g.strokeStyle = '#c9a46a'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, base - h - domeH); g.lineTo(x, base - h - domeH - 26); g.stroke();
          g.fillStyle = '#ff9d6e'; g.beginPath(); g.moveTo(x, base - h - domeH - 26); g.lineTo(x + 20, base - h - domeH - 20); g.lineTo(x, base - h - domeH - 14); g.closePath(); g.fill();
        }
      };
      // a soft glow behind the whole citadel
      const gl = g.createRadialGradient(cx, base - 160, 0, cx, base - 160, 420);
      gl.addColorStop(0, 'rgba(255,230,170,0.4)'); gl.addColorStop(1, 'rgba(255,230,170,0)');
      g.fillStyle = gl; g.fillRect(cx - 420, base - 580, 840, 600);
      // curtain wall with arches
      g.fillStyle = stone; g.fillRect(cx - 330, base - 80, 660, 80);
      g.fillStyle = 'rgba(120,80,60,0.35)';
      for (let i = -4; i <= 4; i++) { g.beginPath(); g.roundRect(cx + i * 70 - 18, base - 58, 36, 58, [18, 18, 0, 0]); g.fill(); }
      g.fillStyle = gold; g.fillRect(cx - 332, base - 82, 664, 5);
      for (let i = -11; i <= 11; i++) g.fillRect(cx + i * 29 - 7, base - 96, 14, 14);
      tower(cx - 300, 46, 200, 'spire', 70);
      tower(cx + 300, 46, 200, 'spire', 70);
      tower(cx - 165, 62, 280, 'spire', 96);
      tower(cx + 165, 62, 280, 'spire', 96);
      tower(cx, 96, 360, 'dome', 92);
      // distance haze so it sits behind the action: an elliptical veil with no hard edges
      g.save(); g.translate(cx, base - 170); g.scale(1.35, 1);
      const hz = g.createRadialGradient(0, 0, 60, 0, 0, 340);
      hz.addColorStop(0, rgba(realm.fog, 0.22)); hz.addColorStop(0.75, rgba(realm.fog, 0.12)); hz.addColorStop(1, rgba(realm.fog, 0));
      g.fillStyle = hz; g.beginPath(); g.arc(0, 0, 340, 0, TAU); g.fill(); g.restore();
    },
  },
};

/* ------------------------------------------------------------------ backdrop */
const Backdrop = (() => {
  let canvas = null, key = '';
  function render(realm, view, pxScale) {
    const k = realm.id + view.x0 + view.y0 + view.w + view.h + pxScale;
    if (k === key && canvas) return canvas;
    key = k;
    canvas = canvas || document.createElement('canvas');
    const cw = Math.max(1, Math.ceil(view.w * pxScale)), ch = Math.max(1, Math.ceil(view.h * pxScale));
    canvas.width = cw; canvas.height = ch;
    const g = canvas.getContext('2d');
    g.setTransform(pxScale, 0, 0, pxScale, -view.x0 * pxScale, -view.y0 * pxScale);
    const x0 = view.x0, x1 = view.x0 + view.w, y0 = view.y0, y1 = view.y0 + view.h;

    // pixel-art realms: painted per pixel at low resolution, then scaled up with hard edges
    if (typeof Pixelscape !== 'undefined') {
      const art = Pixelscape.render(realm, view);
      if (art) {
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.imageSmoothingEnabled = false;
        g.drawImage(art, 0, 0, art.width * Pixelscape.PX * pxScale, art.height * Pixelscape.PX * pxScale);
        sand = null;
        return canvas;
      }
    }

    // sky
    const sky = g.createLinearGradient(0, y0, 0, y1);
    sky.addColorStop(0, realm.sky[0]);
    sky.addColorStop(0.55, realm.sky[1]);
    sky.addColorStop(1, realm.sky[2]);
    g.fillStyle = sky; g.fillRect(x0, y0, view.w, view.h);

    const SC = typeof SCENES !== 'undefined' ? SCENES[realm.id] : null;
    const rng = mulberry32(realm.id.length * 977);
    // a wide glow along the horizon: the light the sky is lit by
    { const hg = g.createRadialGradient(W * realm.sunPos[0], H * 0.56, 0, W * realm.sunPos[0], H * 0.56, 1100);
      hg.addColorStop(0, rgba(realm.sky[2], 0.35)); hg.addColorStop(1, rgba(realm.sky[2], 0));
      g.fillStyle = hg; g.fillRect(x0, y0, view.w, view.h); }

    // stars in dark realms (scenes paint their own)
    if (!SC && ['void', 'storm', 'verdant', 'frost', 'citadel', 'caverns'].includes(realm.id)) {
      for (let i = 0; i < 160; i++) {
        const sx = lerp(x0, x1, rng()), sy = lerp(y0, H * 0.6, rng());
        g.globalAlpha = 0.2 + rng() * 0.6;
        g.fillStyle = '#ffffff';
        g.fillRect(sx, sy, 1.6, 1.6);
      }
      g.globalAlpha = 1;
    }

    // sun (only realms that ask for one; night realms stay clean)
    if (realm.showSun) {
      const sx = W * realm.sunPos[0], sy = H * realm.sunPos[1];
      const R = realm.softGlow ? 560 : 380, sun = g.createRadialGradient(sx, sy, 0, sx, sy, R);
      if (realm.softGlow) {
        // a long, eased falloff: no visible edge where the glow ends
        for (let i = 0; i <= 12; i++) { const u = i / 12; sun.addColorStop(u, rgba(realm.sun, 0.42 * Math.pow(1 - u, 2.6))); }
      } else {
        sun.addColorStop(0, rgba(realm.sun, 0.9));
        sun.addColorStop(0.12, rgba(realm.sun, 0.55));
        sun.addColorStop(0.4, rgba(realm.sun, 0.12));
        sun.addColorStop(1, rgba(realm.sun, 0));
      }
      g.globalAlpha = realm.sunAlpha || 1;
      g.fillStyle = sun; g.fillRect(x0, y0, view.w, view.h);
      g.fillStyle = realm.sun;
      g.beginPath(); g.arc(sx, sy, 46, 0, TAU); g.fill();
      g.globalAlpha = 1;
    }

    // layered ridges (their shapes are worked out first, so decor can tuck itself behind them)
    const layers = realm.hills;
    const phs = layers.map(() => [rng() * 10, rng() * 10, rng() * 10]);
    const baseRidge = (li, x) => {
      const ph = phs[li], base = H * (0.55 + li * 0.13), amp = 110 - li * 22;
      const n = Math.sin(x * 0.0021 + ph[0]) * 0.55 + Math.sin(x * 0.0057 + ph[1]) * 0.3 + Math.sin(x * 0.013 + ph[2]) * 0.15;
      let yy = base - n * amp;
      if (realm.id === 'frost' || realm.id === 'storm') yy -= Math.abs(Math.sin(x * 0.009 + ph[1])) * 40 * (1 - li * 0.3);
      return yy;
    };
    const ridgeY = SC && SC.shape ? (li, x) => SC.shape(li, x, baseRidge) : baseRidge;
    const C = { x0, x1, y0, y1, sx: W * realm.sunPos[0], sy: H * realm.sunPos[1], rng: mulberry32(realm.id.length * 7919 + 17), ridgeY };
    const D = !SC && realm.decor && DECOR[realm.decor], rcache = {};
    if (SC) { SC.sky && SC.sky(g, realm, C); SC.back && SC.back(g, realm, C); }
    else if (D) { D.sky(g, realm, x0, x1, y0, y1); D.back && D.back(g, realm, x0, x1, y0, y1, ridgeY); }
    const drawRidge = D && D.shapeRidge ? (li, x) => D.shapeRidge(realm, li, x, ridgeY, rcache) : ridgeY;
    const lightX = C.sx;
    for (let li = 0; li < layers.length; li++) {
      if (li === 1 && D && D.far) D.far(g, realm, x0, x1, y0, y1, ridgeY);
      if (SC && SC.pre && SC.pre[li]) SC.pre[li](g, realm, C);
      const base = H * (0.55 + li * 0.13);
      const amp = 110 - li * 22;
      // each ridge is lit at its crest and sinks into its own colour below (atmospheric perspective)
      const rg = g.createLinearGradient(0, base - amp, 0, base + 220);
      rg.addColorStop(0, mixHex(layers[li], realm.fog, 0.2 - li * 0.05));
      rg.addColorStop(0.45, layers[li]);
      rg.addColorStop(1, mixHex(layers[li], '#000000', 0.25));
      g.fillStyle = rg;
      const ridgePath = () => {
        g.beginPath();
        g.moveTo(x0, y1);
        let px = x0, py = drawRidge(li, x0); g.lineTo(px, py);
        for (let x = x0 + 12; x <= x1 + 24; x += 12) { const y = drawRidge(li, x); g.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2); px = x; py = y; }
        g.lineTo(px, py);
        g.lineTo(x1, y1);
        g.closePath();
      };
      ridgePath(); g.fill();
      if (SC && SC.shadeRidges) {
        // slip faces turned from the sun fall into shadow, fading with depth
        g.save(); ridgePath(); g.clip();
        for (let x = x0; x < x1 + 8; x += 4) {
          const y = drawRidge(li, x), d = drawRidge(li, x + 6) - drawRidge(li, x - 6);
          const away = lightX > x ? d > 1.5 : d < -1.5;
          if (!away) continue;
          const sg = g.createLinearGradient(0, y, 0, y + 140);
          sg.addColorStop(0, 'rgba(40,14,20,0.32)'); sg.addColorStop(1, 'rgba(40,14,20,0)');
          g.fillStyle = sg; g.fillRect(x, y - 2, 4.5, 142);
        }
        g.restore();
      }
      // rim light along the crest, brightest toward the light source
      { const rl = g.createLinearGradient(x0, 0, x1, 0), a = 0.34 - li * 0.09;
        const u = clamp((lightX - x0) / (x1 - x0), 0, 1);
        rl.addColorStop(0, rgba(realm.sun, a * (0.35 + 0.65 * (1 - u))));
        rl.addColorStop(u, rgba(realm.sun, a));
        rl.addColorStop(1, rgba(realm.sun, a * (0.35 + 0.65 * u)));
        g.strokeStyle = rl; g.lineWidth = 2 - li * 0.4;
        g.beginPath(); for (let x = x0; x <= x1 + 12; x += 6) { const y = drawRidge(li, x) + 1; x === x0 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke(); }
      // haze between layers
      const fog = g.createLinearGradient(0, base - amp, 0, y1);
      fog.addColorStop(0, rgba(realm.fog, 0));
      fog.addColorStop(1, rgba(realm.fog, 0.22 - li * 0.05));
      g.fillStyle = fog; g.fillRect(x0, base - amp, view.w, y1 - base + amp);
      if (SC && SC.post && SC.post[li]) SC.post[li](g, realm, C);
    }
    if (SC && SC.front) SC.front(g, realm, C);
    if (D && D.near) D.near(g, realm, x0, x1, y0, y1);
    // abyss fade at the bottom
    const abyss = g.createLinearGradient(0, H * 0.75, 0, y1);
    abyss.addColorStop(0, rgba(realm.hills[2], 0));
    abyss.addColorStop(1, rgba(mixHex(realm.hills[2], '#000000', 0.5), 0.95));
    g.fillStyle = abyss; g.fillRect(x0, H * 0.75, view.w, y1 - H * 0.75);
    // overall dim so fighters and islands pop against the sky
    g.fillStyle = 'rgba(10, 12, 26, 0.2)'; g.fillRect(x0, y0, view.w, view.h);
    // vignette: the frame's edges fall away so the eye stays on the fight
    { const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rr = Math.hypot(view.w, view.h) / 2;
      const vg = g.createRadialGradient(cx, cy, rr * 0.45, cx, cy, rr);
      vg.addColorStop(0, 'rgba(4,4,12,0)'); vg.addColorStop(1, 'rgba(4,4,12,0.42)');
      g.fillStyle = vg; g.fillRect(x0, y0, view.w, view.h); }
    buildSand(realm, view, ridgeY, D, rcache, canvas, pxScale, x0, y0);
    return canvas;
  }
  /* ---------------------------------------------------------- living sand
     The citadel's front dune keeps SAND_RESERVE px of loose sand on top of its baked shape. It is a
     1D height field: the wind carries it downwind (so ripples creep slowly along), slopes steeper
     than the angle of repose slump, and it relaxes back toward its resting depth. Grains lift off the
     ripple crests and drift on the wind before settling. Drawn every frame over the cached backdrop. */
  let sand = null;
  function buildSand(realm, view, ridge, D, rcache, cv, pxScale, x0, y0) {
    sand = null;
    if (!D || !D.shapeRidge) return;
    const step = 6, xs = [], s1 = [], r2 = [], col = [];
    let img = null;
    try { img = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height); } catch (e) { return; }
    const foot = rcache.foot;
    for (let x = view.x0 - step; x <= view.x0 + view.w + step; x += step) {
      const a = D.shapeRidge(realm, 1, x, ridge, rcache), b = ridge(2, x);
      xs.push(x); s1.push(a); r2.push(b);
      // the dune's own colour just below its baked surface, so the live sand matches exactly
      const px = clamp(Math.round((x - x0) * pxScale), 0, cv.width - 1), py = clamp(Math.round((a + 4 - y0) * pxScale), 0, cv.height - 1);
      const i = (py * cv.width + px) * 4;
      col.push([img.data[i], img.data[i + 1], img.data[i + 2]]);
    }
    const cx = W * realm.sunPos[0], half = CITADEL_W / 2 + 10;
    const h = xs.map(x => SAND_RESERVE + Math.sin(x * 0.045) * 1.6 + Math.sin(x * 0.11 + 1.3) * 0.9);
    // inside the castle zone the surface must stay at least 6 px above the image's bottom edge
    const minH = xs.map((x, i) => Math.abs(x - cx) < half + 20 && foot != null ? Math.max(0, s1[i] - (foot - 6)) : 0);
    sand = { step, xs, s1, r2, col, h, minH, grains: [], t: 0 };
  }
  function stepSand(dt) {
    const S = sand, n = S.h.length, h = S.h;
    S.t += dt;
    const wind = 0.65 + 0.35 * Math.sin(S.t * 0.11) + 0.15 * Math.sin(S.t * 0.37);   // slow gusts, always blowing right
    const speed = 7 * wind;                                                            // ripples creep ~5-10 px/s
    const adv = speed * dt / S.step, nh = h.slice();
    for (let i = 0; i < n; i++) {
      const l = h[(i - 1 + n) % n];
      nh[i] = h[i] - adv * (h[i] - l);                                                  // carried downwind
    }
    for (let i = 0; i < n; i++) {                                                       // angle of repose: steep faces slump
      const j = (i + 1) % n, slope = (nh[i] - nh[j]) / S.step;
      if (Math.abs(slope) > 0.32) { const m = (Math.abs(slope) - 0.32) * S.step * 0.25 * Math.sign(slope); nh[i] -= m; nh[j] += m; }
    }
    for (let i = 0; i < n; i++) {
      nh[i] += (SAND_RESERVE - nh[i]) * 0.02 * dt + Math.sin(S.xs[i] * 0.07 - S.t * 0.6) * 0.25 * dt;   // rest depth + ripple growth
      h[i] = Math.max(S.minH[i], Math.max(0, nh[i]));
    }
    // grains lifted off ripple crests on the stronger gusts
    if (S.grains.length < 70 && Math.random() < dt * 22 * wind * wind) {
      const i = 1 + Math.floor(Math.random() * (n - 2));
      if (h[i] >= h[i - 1] && h[i] >= h[i + 1] && S.s1[i] - h[i] < S.r2[i] - 2) {
        S.grains.push({ x: S.xs[i], y: S.s1[i] - h[i], vx: 18 + 30 * wind, vy: -(4 + Math.random() * 10), life: 1.6 + Math.random() * 1.6, max: 0, c: S.col[i] });
        S.grains[S.grains.length - 1].max = S.grains[S.grains.length - 1].life;
      }
    }
    for (const g of S.grains) { g.life -= dt; g.vy += 14 * dt; g.vx += (18 + 30 * wind - g.vx) * dt; g.x += g.vx * dt; g.y += g.vy * dt; }
    S.grains = S.grains.filter(g => g.life > 0);
  }
  function drawSand(c, dt) {
    if (!sand) return;
    stepSand(Math.min(dt, 0.05));
    const S = sand, n = S.xs.length;
    // the live sand: between its moving surface and the baked layer, never over the nearer dune
    for (let i = 0; i < n - 1; i++) {
      const xa = S.xs[i], xb = S.xs[i + 1];
      const ta = S.s1[i] - S.h[i], tb = S.s1[i + 1] - S.h[i + 1];
      const ba = Math.min(S.s1[i], S.r2[i]) + 0.6, bb = Math.min(S.s1[i + 1], S.r2[i + 1]) + 0.6;
      if (ta >= ba && tb >= bb) continue;
      const [r, g, b] = S.col[i];
      c.fillStyle = `rgb(${r},${g},${b})`;
      c.beginPath(); c.moveTo(xa, Math.min(ta, ba)); c.lineTo(xb + 0.5, Math.min(tb, bb)); c.lineTo(xb + 0.5, bb); c.lineTo(xa, ba); c.closePath(); c.fill();
    }
    // a faint lit rim on the windward faces of the ripples
    c.lineWidth = 1.2; c.lineCap = 'round';
    for (let i = 1; i < n; i++) {
      const rise = S.h[i] - S.h[i - 1];
      if (rise <= 0.05) continue;
      const y0 = S.s1[i - 1] - S.h[i - 1], y1 = S.s1[i] - S.h[i];
      if (y1 > S.r2[i] - 1) continue;
      const [r, g, b] = S.col[i];
      c.strokeStyle = `rgba(${Math.min(255, r + 40)},${Math.min(255, g + 34)},${Math.min(255, b + 24)},${Math.min(0.5, rise * 0.6)})`;
      c.beginPath(); c.moveTo(S.xs[i - 1], y0); c.lineTo(S.xs[i], y1); c.stroke();
    }
    for (const g of S.grains) {
      const a = Math.sin(Math.PI * (1 - g.life / g.max)) * 0.8;
      const [r, gg, b] = g.c;
      c.fillStyle = `rgba(${Math.min(255, r + 50)},${Math.min(255, gg + 44)},${Math.min(255, b + 30)},${a})`;
      c.fillRect(g.x - 0.8, g.y - 0.8, 1.6, 1.6);
    }
  }

  return { render, drawSand, get sand() { return sand; }, invalidate() { key = ''; } };
})();

/* --------------------------------------------------------------- ambience */
class Ambience {
  constructor() { this.parts = []; this.clouds = []; this.flash = 0; this.bolt = null; this.realm = null; }

  setRealm(realm, view) {
    if (this.realm === realm) return;
    this.realm = realm;
    this.parts.length = 0;
    this.clouds = [];
    for (let i = 0; i < (realm.clouds ? 7 : 0); i++) {
      this.clouds.push({ x: rand(view.x0, view.x0 + view.w), y: rand(60, 420), s: rand(0.6, 1.4), v: rand(6, 18) });
    }
  }

  update(dt, view) {
    const r = this.realm;
    if (!r) return;
    for (const c of this.clouds) {
      c.x += c.v * dt;
      if (c.x - 260 * c.s > view.x0 + view.w) c.x = view.x0 - 260 * c.s;
    }
    const want = r.ambientN || { lantern: 48, leaf: 26, ember: 60, snow: 110, rain: 150, mote: 70, bubble: 45, spore: 55, shard: 60, grit: 120, glimmer: 55 }[r.ambient] || 0;
    const n = typeof FX !== 'undefined' && FX.lite ? Math.round(want * 0.45) : want;   // Performance mode: lighter weather
    if (this.parts.length > n) this.parts.length = n;
    while (this.parts.length < n) this.parts.push(this.spawn(view, true, this.parts.length));
    for (let i = 0; i < this.parts.length; i++) {
      const p = this.parts[i];
      p.t += dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.k === 'leaf' || p.k === 'snow') p.x += Math.sin(p.t * p.f + p.ph) * (p.k === 'snow' ? 9 : 22) * dt;
      else if (p.k === 'pollen') { p.x += Math.sin(p.t * p.f + p.ph) * 6 * dt; p.y += Math.cos(p.t * p.f * 0.7 + p.ph) * 4 * dt; }
      if (p.y > view.y0 + view.h + 20 || p.y < view.y0 - 40 || p.x > view.x0 + view.w + 40 || p.x < view.x0 - 60) Object.assign(p, this.spawn(view, false, i));
    }
    if (r.flashes) {
      this.flash = Math.max(0, this.flash - dt * 3);
      if (Math.random() < dt * 0.12) {
        this.flash = 1;
        const bx = rand(view.x0, view.x0 + view.w);
        const pts = [[bx, view.y0]];
        let y = view.y0;
        while (y < H * 0.62) { y += rand(30, 70); pts.push([pts[pts.length - 1][0] + rand(-40, 40), y]); }
        this.bolt = { pts, life: 0.35 };
        Sfx.thunder();
      }
      if (this.bolt) { this.bolt.life -= dt; if (this.bolt.life <= 0) this.bolt = null; }
    }
  }

  spawn(view, anywhere, idx = 0) {
    // the Lantern Grove mixes three: rising paper lanterns, drifting pollen and dust, a few falling leaves
    let r = this.realm.ambient;
    if (r === 'lantern') r = idx % 24 < 11 ? 'lantern' : idx % 6 === 0 ? 'leaf' : 'pollen';
    const x = rand(view.x0 - 40, view.x0 + view.w);
    const top = view.y0 - 20, bot = view.y0 + view.h + 10;
    const p = { x, y: anywhere ? rand(top, bot) : top, t: 0, f: rand(0.8, 2), ph: rand(0, 6), s: rand(0.6, 1.4), rot: rand(0, 6) };
    p.k = r;
    if (r === 'leaf') { p.vx = rand(20, 60); p.vy = rand(30, 60); }
    else if (r === 'pollen') { p.y = anywhere ? rand(top, bot) : rand(top, bot); p.x = anywhere ? x : view.x0 - 30; p.vx = rand(4, 14); p.vy = rand(-5, 3); }
    else if (r === 'snow') { p.vx = 6 + p.s * 6; p.vy = 26 + p.s * 42; }   // nearer (bigger) flakes fall faster: reads as depth, not noise
    else if (r === 'rain') { p.vx = -180; p.vy = rand(900, 1200); }
    else if (r === 'grit') { p.x = anywhere ? x : view.x0 - 50; p.y = rand(top, bot); p.vx = rand(260, 520); p.vy = rand(-20, 30); }   // wind-blown sand
    else { // embers + motes rise
      p.y = anywhere ? rand(top, bot) : bot; p.vx = rand(-12, 12); p.vy = r === 'ember' ? rand(-70, -30) : rand(-40, -15);
    }
    return p;
  }

  drawBack(ctx, view, time) {
    const r = this.realm;
    if (!r) return;
    // drifting clouds / smoke
    for (const c of this.clouds) {
      // long, thin wisps: stretched soft glows rather than round puffs
      const a = r.id === 'void' ? 0.08 : r.id === 'ember' ? 0.12 : 0.16;
      for (let k = 0; k < 3; k++) {
        ctx.save(); ctx.translate(c.x + k * 120 * c.s, c.y + Math.sin(k * 2) * 10 * c.s); ctx.scale(2.8, 0.42);
        Glow.draw(ctx, r.fog, 0, 0, 80 * c.s, a);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
    if (this.bolt) {
      ctx.strokeStyle = rgba('#e8e4ff', this.bolt.life * 2);
      ctx.lineWidth = 3;
      ctx.beginPath();
      this.bolt.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    }
  }

  // weather as crisp pixel sprites: every particle is snapped to the buffer's pixel grid and
  // drawn from whole pixels (u = one buffer pixel in world units), so nothing turns to mush
  drawFront(ctx, view, time) {
    const r = this.realm;
    if (!r) return;
    const kind = r.ambient;
    const T = ctx.getTransform(), u = 1 / (Math.hypot(T.a, T.b) || 1);
    const q = v => Math.round(v / u) * u;
    const px = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(q(x), q(y), w * u, h * u); };
    if (kind === 'rain') {
      // short slanted streaks: a 1-px column that steps sideways once, far drops dimmer
      for (const p of this.parts) {
        const L = Math.round(4 + p.s * 5), x = q(p.x), y = q(p.y), c = p.s > 1 ? 'rgba(214,224,255,0.75)' : 'rgba(170,186,236,0.55)';
        const h = Math.ceil(L / 2);
        px(x, y, 1, h, c); px(x + u, y - h * u, 1, L - h, c);
      }
    } else if (kind === 'snow') {
      for (const p of this.parts) {
        const x = p.x + Math.sin(p.t * p.f + p.ph) * 3;
        if (p.s > 1.15) { px(x, p.y - u, 1, 3, '#ffffff'); px(x - u, p.y, 3, 1, '#ffffff'); }
        else px(x, p.y, p.s > 0.85 ? 2 : 1, p.s > 0.85 ? 2 : 1, p.s > 0.85 ? '#f2f6ff' : '#b8c8ec');
      }
    } else if (kind === 'leaf') {
      // four tumbling frames on twos: flat, tilted, edge-on, tilted back
      for (const p of this.parts) {
        const f = Math.floor((p.rot + p.t * p.f) * 2.5) & 3, c = p.s > 1 ? '#7cc95a' : '#a8de7a', d = p.s > 1 ? '#4f9a3c' : '#6fb04f';
        const x = q(p.x), y = q(p.y);
        if (f === 0) { px(x - u, y, 3, 1, c); px(x, y + u, 2, 1, d); }
        else if (f === 1) { px(x - u, y - u, 2, 1, c); px(x, y, 2, 1, d); }
        else if (f === 2) { px(x, y - u, 1, 3, d); }
        else { px(x, y - u, 2, 1, c); px(x - u, y, 2, 1, d); }
      }
    } else if (kind === 'grit') {
      // grains streaking sideways on the desert wind, plus a few slow dust puffs
      for (const p of this.parts) {
        if (p.s > 1.2) { Glow.draw(ctx, '#f7deaa', p.x, p.y, 16 * p.s, 0.12); continue; }
        px(p.x, p.y, Math.round(2 + p.s * 3), 1, p.s > 0.9 ? 'rgba(255,236,190,0.8)' : 'rgba(214,160,90,0.75)');
      }
    } else if (kind === 'glimmer') {
      // golden motes rising past the sanctum, twinkling into four-point pixel stars
      for (const p of this.parts) {
        const tw = Math.abs(Math.sin(p.t * 2 + p.ph)), x = q(p.x), y = q(p.y);
        ctx.globalCompositeOperation = 'lighter'; Glow.draw(ctx, '#ffe39a', p.x, p.y, 10 * p.s, 0.3 * (0.4 + tw)); ctx.globalCompositeOperation = 'source-over';
        px(x, y, 1, 1, '#fffae0');
        if (tw > 0.45) { px(x - u, y, 3, 1, '#ffe39a'); px(x, y - u, 1, 3, '#ffe39a'); px(x, y, 1, 1, '#ffffff'); }
        if (tw > 0.85 && p.s > 1) { px(x - 2 * u, y, 1, 1, '#ffd070'); px(x + 2 * u, y, 1, 1, '#ffd070'); px(x, y - 2 * u, 1, 1, '#ffd070'); px(x, y + 2 * u, 1, 1, '#ffd070'); }
      }
    } else if (kind === 'lantern') {
      // paper spirit lanterns drifting upward: a 3x4 body, dark caps, a lit core; between them slow
      // pollen and dust motes catch the low sun, and the odd leaf tumbles past
      for (const p of this.parts) {
        if (p.k === 'pollen') {
          const tw = 0.5 + 0.5 * Math.sin(p.t * 1.7 + p.ph), x = q(p.x), y = q(p.y);
          if (p.s > 1.1) { ctx.globalCompositeOperation = 'lighter'; Glow.draw(ctx, '#ffe7a0', p.x, p.y, 7 * p.s, 0.18 * tw); ctx.globalCompositeOperation = 'source-over'; }
          px(x, y, 1, 1, p.s > 1 ? `rgba(255,240,190,${0.45 + 0.45 * tw})` : `rgba(226,236,200,${0.3 + 0.3 * tw})`);
          continue;
        }
        if (p.k === 'leaf') {
          const f = Math.floor((p.rot + p.t * p.f) * 2.5) & 3, c = p.s > 1 ? '#6f9a3e' : '#8fb04c', d = p.s > 1 ? '#3f6a2c' : '#557a34';
          const x = q(p.x), y = q(p.y);
          if (f === 0) { px(x - u, y, 3, 1, c); px(x, y + u, 2, 1, d); }
          else if (f === 1) { px(x - u, y - u, 2, 1, c); px(x, y, 2, 1, d); }
          else if (f === 2) { px(x, y - u, 1, 3, d); }
          else { px(x, y - u, 2, 1, c); px(x - u, y, 2, 1, d); }
          continue;
        }
        const x = q(p.x + Math.sin(p.t * p.f + p.ph) * 10), y = q(p.y), big = p.s > 1;
        ctx.globalCompositeOperation = 'lighter';
        Glow.draw(ctx, '#ffb45a', x, y, 22 * p.s, 0.35 + Math.sin(p.t * 3 + p.ph) * 0.08);
        ctx.globalCompositeOperation = 'source-over';
        const w = big ? 3 : 2, h = big ? 4 : 3;
        px(x - u, y - 2 * u, w, h, big ? '#ffcf86' : '#f6a65a');
        px(x - u, y - 3 * u, w, 1, '#7a2c22'); px(x - u, y + (h - 2) * u, w, 1, '#7a2c22');
        if (big) px(x, y - u, 1, 2, '#fff4d0');
      }
    } else if (kind === 'shard') {
      // glinting crystal flecks: a tiny pixel diamond that flashes white on the twinkle
      for (const p of this.parts) {
        const tw = Math.abs(Math.sin(p.t * 2.5 + p.ph)), x = q(p.x), y = q(p.y);
        const c = tw > 0.8 ? '#ffffff' : p.s > 1 ? '#c9fff7' : '#7fe0d6';
        px(x, y - u, 1, 3, c); if (p.s > 0.9) px(x - u, y, 3, 1, c);
      }
    } else {
      const col = { ember: '#ff9a4a', bubble: '#cfefff', spore: '#c8ef6a' }[kind] || '#b58cff';
      const core = { ember: '#ffe0a0', bubble: '#ffffff', spore: '#f0ffc0' }[kind] || '#e8d8ff';
      ctx.globalCompositeOperation = 'lighter';
      for (const p of this.parts) Glow.draw(ctx, col, p.x, p.y, 6 * p.s, 0.35 + Math.sin(p.t * 3 + p.ph) * 0.2);
      ctx.globalCompositeOperation = 'source-over';
      for (const p of this.parts) {
        const on = Math.sin(p.t * 3 + p.ph) > -0.4, x = q(p.x), y = q(p.y);
        if (kind === 'bubble') { if (p.s > 1) { px(x - u, y, 1, 1, col); px(x + u, y, 1, 1, col); px(x, y - u, 1, 1, col); px(x, y + u, 1, 1, col); px(x, y - u, 1, 1, core); } else px(x, y, 1, 1, col); }
        else px(x, y, p.s > 1 ? 2 : 1, p.s > 1 ? 2 : 1, on ? core : col);
      }
    }
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(220,220,255,${this.flash * 0.18})`;
      ctx.fillRect(view.x0, view.y0, view.w, view.h);
    }
  }
}
