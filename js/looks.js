'use strict';
/* =========================================================================
   Looks: what the hero (and Arena rivals) look like with each spirit bonded.
   No clothes: a bare spirit-tamer body in the skin palette, painted with the
   spirit's markings, plus a hair silhouette, a hairband style and an eye style
   of its own. The markings are drawn per bone segment in the segment's own
   frame (so they bend with the limbs) and always inside the body's silhouette
   (the caller clips to it), so nothing ever pokes out past the outline.
   ========================================================================= */
const Looks = (() => {
  // mark: body pattern · hair: silhouette · band: hairband style · eyes: idle eye style · glow: eyes lit in the spirit's colour
  const T = {
    wind:      { mark: 'chevrons', hair: 'swept',  band: 'feather', eyes: 'sharp' },
    fire:      { mark: 'flames',   hair: 'spikes', band: 'flame',   eyes: 'sharp', glow: 1 },
    water:     { mark: 'rings',    hair: 'long',   band: 'knot',    eyes: 'round' },
    sand:      { mark: 'scales',   hair: 'crest',  band: 'plain',   eyes: 'slit' },
    earth:     { mark: 'cracks',   hair: 'bun',    band: 'plain',   eyes: 'sleepy' },
    frost:     { mark: 'shards',   hair: 'spikes', band: 'knot',    eyes: 'sharp' },
    lightning: { mark: 'zigzag',   hair: 'crest',  band: 'gem',     eyes: 'round', glow: 1 },
    nature:    { mark: 'leaves',   hair: 'tuft',   band: 'leaf',    eyes: 'round' },
    smoke:     { mark: 'wisps',    hair: 'none',   band: 'knot',    eyes: 'sleepy' },
    steel:     { mark: 'plates',   hair: 'crest',  band: 'plain',   eyes: 'slit' },
    spirit:    { mark: 'eyespots', hair: 'long',   band: 'gem',     eyes: 'sleepy', glow: 1 },
    slime:     { mark: 'bubbles',  hair: 'none',   band: 'plain',   eyes: 'round' },
    venom:     { mark: 'diamonds', hair: 'swept',  band: 'plain',   eyes: 'slit', glow: 1 },
    crimson:   { mark: 'scars',    hair: 'tuft',   band: 'knot',    eyes: 'sharp' },
    void:      { mark: 'veins',    hair: 'swept',  band: 'feather', eyes: 'round', glow: 1 },
    arcane:    { mark: 'runes',    hair: 'long',   band: 'gem',     eyes: 'slit' },
    moon:      { mark: 'crescents', hair: 'bun',   band: 'knot',    eyes: 'round' },
    light:     { mark: 'rays',     hair: 'mane',   band: 'gem',     eyes: 'sharp' },
    shadow:    { mark: 'stripes',  hair: 'swept',  band: 'plain',   eyes: 'round', glow: 1 },
    crystal:   { mark: 'facets',   hair: 'none',   band: 'gem',     eyes: 'sleepy' },
    gravity:   { mark: 'orbits',   hair: 'bun',    band: 'plain',   eyes: 'sleepy' },
    echo:      { mark: 'waves',    hair: 'spikes', band: 'knot',    eyes: 'round' },
    midas:     { mark: 'glyphs',   hair: 'crest',  band: 'gem',     eyes: 'sharp' },
    time:      { mark: 'ticks',    hair: 'tuft',   band: 'feather', eyes: 'round' },
    dragon:    { mark: 'scales',   hair: 'horns',  band: 'flame',   eyes: 'slit', glow: 1 },
  };
  const NONE = { mark: null, hair: 'tuft', band: 'plain', eyes: 'round' };
  const get = el => T[el] || NONE;
  const elDef = el => (typeof ELEMENT_BY_ID !== 'undefined' && ELEMENT_BY_ID[el]) || null;
  // marking / hair colours for a spirit
  function colours(el) {
    const d = elDef(el);
    const c = d ? d.color : '#9aa6bb', deep = d ? d.deep : '#3a3656';
    return { mark: c, markDark: mixHex(c, deep, 0.5), hair: mixHex(deep, '#1a1426', 0.3), hairHi: mixHex(deep, c, 0.45) };
  }

  // a capsule outline (for clipping to the body silhouette): both arcs wind the same way, so a
  // path of several capsules fills (and clips) as their union under the nonzero rule
  function capsule(ctx, A, B, r) {
    const a = Math.atan2(B.y - A.y, B.x - A.x);
    ctx.moveTo(B.x + Math.cos(a - Math.PI / 2) * r, B.y + Math.sin(a - Math.PI / 2) * r);
    ctx.arc(B.x, B.y, r, a - Math.PI / 2, a + Math.PI / 2);
    ctx.arc(A.x, A.y, r, a + Math.PI / 2, a + Math.PI * 1.5);
    ctx.closePath();
  }

  // one segment's markings. role: 'torso' | 'upper' | 'lower'. u: one art pixel in world units.
  function mark(ctx, A, B, W, role, el, u, back) {
    const look = get(el);
    if (!look.mark) return;
    const C = colours(el);
    const col = back ? C.markDark : C.mark, hi = mixHex(C.mark, '#ffffff', 0.45);
    const dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy) || 1, ax = dx / L, ay = dy / L, nx = -ay, ny = ax;
    const P = (s, c) => [A.x + ax * s + nx * c, A.y + ay * s + ny * c];
    const h = W / 2, torso = role === 'torso', lower = role === 'lower';
    const lw = Math.max(u, W * 0.13);
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
    const line = (pts, w) => { ctx.lineWidth = w || lw; ctx.beginPath(); ctx.moveTo(...P(pts[0][0], pts[0][1])); for (let i = 1; i < pts.length; i++) ctx.lineTo(...P(pts[i][0], pts[i][1])); ctx.stroke(); };
    const poly = pts => { ctx.beginPath(); ctx.moveTo(...P(pts[0][0], pts[0][1])); for (let i = 1; i < pts.length; i++) ctx.lineTo(...P(pts[i][0], pts[i][1])); ctx.closePath(); ctx.fill(); };
    const dot = (s, c, r) => { const [x, y] = P(s, c); ctx.beginPath(); ctx.arc(x, y, Math.max(u * 0.75, r), 0, Math.PI * 2); ctx.fill(); };
    const n = torso ? 4 : 2;
    switch (look.mark) {
      case 'stripes': for (let i = 0; i < n + 1; i++) { const s = L * (i + 0.6) / (n + 1.2); line([[s - W * 0.2, -h], [s + W * 0.05, 0], [s - W * 0.12, h * 0.6]], lw * 1.4); } break;
      case 'scars': if (!lower) for (let i = 0; i < (torso ? 3 : 1); i++) { const s = L * (0.3 + i * 0.18); line([[s - W * 0.35, -h * 0.8], [s + W * 0.35, h * 0.8]], lw * 1.3); } break;
      case 'plates': for (let i = 1; i <= (torso ? 4 : 3); i++) line([[L * i / ((torso ? 4 : 3) + 1), -h], [L * i / ((torso ? 4 : 3) + 1), h]], lw); if (torso) line([[0, 0], [L, 0]], lw); break;
      case 'rays': if (torso) { for (let i = -2; i <= 2; i++) line([[L * 0.3, 0], [L * 0.3 + Math.cos(i * 0.6) * W * 0.6, Math.sin(i * 0.6) * h]], lw); dot(L * 0.3, 0, W * 0.12); } else line([[L * 0.25, 0], [L * 0.85, 0]], lw * 1.2); break;
      case 'chevrons': for (let i = 0; i < n; i++) { const s = L * (i + 0.7) / (n + 0.4); line([[s - W * 0.35, -h], [s, 0], [s - W * 0.35, h]], lw * 1.2); } break;
      case 'flames':
        if (torso) { poly([[L, -h * 0.8], [L * 0.45, -h * 0.25], [L * 0.7, 0], [L * 0.35, h * 0.3], [L, h * 0.8]]); ctx.fillStyle = hi; poly([[L, -h * 0.3], [L * 0.7, 0], [L, h * 0.3]]); }
        else if (lower) { poly([[L, -h], [L * 0.3, 0], [L, h]]); ctx.fillStyle = hi; poly([[L, -h * 0.4], [L * 0.65, 0], [L, h * 0.4]]); }
        break;
      case 'rings': for (const t of lower ? [0.4, 0.62] : torso ? [0.7] : [0.5]) line([[L * t, -h], [L * t, h]], lw * 1.8); if (torso) dot(L * 0.3, 0, W * 0.13); break;
      case 'orbits': if (torso) { ctx.beginPath(); const [x, y] = P(L * 0.35, 0); ctx.arc(x, y, W * 0.3, 0, Math.PI * 2); ctx.stroke(); dot(L * 0.35, 0, W * 0.08); dot(L * 0.35 + W * 0.3, -W * 0.15, W * 0.06); } else line([[L * 0.5, -h], [L * 0.5, h]], lw * 1.4); break;
      case 'spots': case 'bubbles': {
        const big = look.mark === 'bubbles';
        const at = torso ? [[0.25, -0.4], [0.45, 0.3], [0.7, -0.2], [0.85, 0.45]] : [[0.3, 0.3], [0.7, -0.35]];
        for (const [t, c] of at) { dot(L * t, c * h, W * (big ? 0.17 : 0.1)); if (big) { ctx.fillStyle = hi; dot(L * t - W * 0.05, c * h - W * 0.05, W * 0.05); ctx.fillStyle = col; } }
        break;
      }
      case 'eyespots': if (torso) { for (const c of [-0.45, 0.45]) { dot(L * 0.4, c * h, W * 0.16); ctx.fillStyle = hi; dot(L * 0.4, c * h, W * 0.07); ctx.fillStyle = col; } } else dot(L * 0.5, 0, W * 0.12); break;
      case 'cracks': case 'veins': {
        const vein = look.mark === 'veins';
        const j = vein ? 0.18 : 0.3, pts = [];
        for (let i = 0; i <= 4; i++) pts.push([L * (0.05 + i * 0.22), (i % 2 ? 1 : -1) * h * j * (1 + (i % 3) * 0.3)]);
        line(pts, lw); if (torso) line([[L * 0.5, pts[2][1]], [L * 0.7, h * 0.75]], lw);
        if (vein) { ctx.strokeStyle = hi; line(pts.slice(1, 3), lw * 0.7); }
        break;
      }
      case 'zigzag': line([[L * 0.08, -h * 0.5], [L * 0.38, h * 0.45], [L * 0.55, -h * 0.25], [L * 0.92, h * 0.5]], lw * 1.5); break;
      case 'shards': for (const t of torso ? [0.3, 0.65] : [0.55]) poly([[L * t - W * 0.25, -h * 0.5], [L * t + W * 0.35, 0], [L * t - W * 0.25, h * 0.5]]); break;
      case 'leaves': line([[0, 0], [L, 0]], lw * 0.8); for (const t of torso ? [0.3, 0.6] : [0.5]) for (const sd of [-1, 1]) poly([[L * t, 0], [L * t + W * 0.15, sd * h * 0.45], [L * t + W * 0.4, sd * h * 0.55], [L * t + W * 0.3, sd * h * 0.15]]); break;
      case 'wisps': for (const t of torso ? [0.25, 0.6] : [0.45]) { ctx.beginPath(); const [x, y] = P(L * t, -h * 0.1); ctx.arc(x, y, W * 0.22, 0.3, 3.6); ctx.lineWidth = lw; ctx.stroke(); } break;
      case 'diamonds': for (const t of torso ? [0.2, 0.45, 0.7] : [0.35, 0.7]) { const s = L * t, r = W * 0.2; poly([[s - r, 0], [s, -r], [s + r, 0], [s, r]]); } break;
      case 'scales': for (let i = 0; i < (torso ? 4 : 2); i++) for (let k = -1; k <= 1; k++) { const s = L * (0.2 + i * (torso ? 0.2 : 0.35)) + (k & 1) * W * 0.12, c = k * h * 0.55; ctx.beginPath(); const [x, y] = P(s, c); ctx.arc(x, y, W * 0.16, Math.atan2(ay, ax) - 1.4, Math.atan2(ay, ax) + 1.4); ctx.lineWidth = lw; ctx.stroke(); } break;
      case 'facets': for (const t of torso ? [0.3, 0.7] : [0.5]) { const s = L * t, r = W * 0.32; line([[s - r, 0], [s, -r * 0.9], [s + r, 0], [s, r * 0.9], [s - r, 0]], lw); line([[s, -r * 0.9], [s, r * 0.9]], lw * 0.7); } break;
      case 'runes': case 'glyphs': for (const t of torso ? [0.3, 0.68] : [0.5]) { const s = L * t, r = W * 0.22; line([[s - r, -r], [s + r, -r], [s + r, r], [s - r, r], [s - r, -r]], lw); if (look.mark === 'glyphs') dot(s, 0, W * 0.07); else line([[s - r, 0], [s + r * 0.4, 0]], lw); } break;
      case 'crescents': if (torso) { const [x, y] = P(L * 0.38, 0); ctx.beginPath(); ctx.arc(x, y, W * 0.26, 0, Math.PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'destination-out'; } else line([[L * 0.5, -h * 0.7], [L * 0.62, 0], [L * 0.5, h * 0.7]], lw * 1.3); if (torso) { ctx.globalCompositeOperation = 'source-over'; const [x2, y2] = P(L * 0.38 - W * 0.1, -W * 0.12); ctx.fillStyle = mixHex(col, '#ffffff', 0.7); ctx.beginPath(); ctx.arc(x2, y2, W * 0.08, 0, Math.PI * 2); ctx.fill(); } break;
      case 'waves': for (let i = 0; i < (torso ? 3 : 2); i++) { const [x, y] = P(L * 0.2, 0); ctx.beginPath(); ctx.arc(x, y, W * (0.3 + i * 0.25), Math.atan2(ay, ax) - 0.7, Math.atan2(ay, ax) + 0.7); ctx.lineWidth = lw; ctx.stroke(); } break;
      case 'ticks': for (let i = 1; i < (torso ? 6 : 4); i++) line([[L * i / (torso ? 6 : 4), h * 0.25], [L * i / (torso ? 6 : 4), h]], lw); if (torso) { const [x, y] = P(L * 0.35, -h * 0.15); ctx.beginPath(); ctx.arc(x, y, W * 0.18, 0, Math.PI * 2); ctx.lineWidth = lw; ctx.stroke(); line([[L * 0.35, -h * 0.15], [L * 0.27, -h * 0.15]], lw); } break;
      default: break;
    }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  }

  // hair that hangs behind the head (long locks, a lion's mane): drawn before the head block
  function hairBack(ctx, hd, hr, f, el) {
    const look = get(el), C = colours(el);
    if (look.hair === 'long') {
      ctx.fillStyle = C.hair;
      ctx.beginPath(); ctx.moveTo(hd.x - f * hr * 0.2, hd.y - hr * 0.9); ctx.lineTo(hd.x - f * hr * 1.25, hd.y - hr * 0.4); ctx.lineTo(hd.x - f * hr * 1.35, hd.y + hr * 1.5); ctx.lineTo(hd.x - f * hr * 0.75, hd.y + hr * 1.25); ctx.lineTo(hd.x - f * hr * 0.3, hd.y + hr * 0.3); ctx.closePath(); ctx.fill();
    } else if (look.hair === 'mane') {
      ctx.fillStyle = C.hair;
      for (let i = 0; i < 9; i++) { const a = -Math.PI * 0.95 + i * (Math.PI * 1.35 / 8) * 1, r = hr * (1.35 + (i % 2) * 0.22); ctx.beginPath(); ctx.arc(hd.x - f * hr * 0.25 + Math.cos(a) * hr * 0.55 * -f, hd.y + Math.sin(a) * hr * 0.6, r * 0.5, 0, Math.PI * 2); ctx.fill(); }
    }
  }

  // hair on top of the head, then the hairband in its style. The band is the one bit of the
  // old tamer outfit that stays.
  function hairFront(ctx, hd, hr, f, el, time, accent) {
    const look = get(el), C = colours(el), x = hd.x, y = hd.y;
    const cap = () => { ctx.beginPath(); ctx.moveTo(x - hr * 0.98, y - hr * 0.42); ctx.quadraticCurveTo(x - hr, y - hr * 1.12, x, y - hr * 1.12); ctx.quadraticCurveTo(x + hr, y - hr * 1.12, x + hr * 0.98, y - hr * 0.42); ctx.closePath(); ctx.fill(); };
    ctx.fillStyle = C.hair;
    switch (look.hair) {
      case 'spikes': cap(); for (let i = 0; i < 3; i++) { const bx = x + (i - 1) * hr * 0.6 - f * hr * 0.1; ctx.beginPath(); ctx.moveTo(bx - hr * 0.32, y - hr * 0.95); ctx.lineTo(bx - f * hr * (0.35 + i * 0.1), y - hr * (1.75 - Math.abs(i - 1) * 0.25)); ctx.lineTo(bx + hr * 0.32, y - hr * 0.95); ctx.closePath(); ctx.fill(); } break;
      case 'swept': cap(); ctx.beginPath(); ctx.moveTo(x + f * hr * 0.85, y - hr * 0.75); ctx.lineTo(x - f * hr * 1.7, y - hr * 1.05); ctx.lineTo(x - f * hr * 1.15, y - hr * 0.35); ctx.lineTo(x + f * hr * 0.1, y - hr * 0.6); ctx.closePath(); ctx.fill(); break;
      case 'tuft': cap(); ctx.beginPath(); ctx.moveTo(x + f * hr * 0.2, y - hr * 1.0); ctx.quadraticCurveTo(x + f * hr * 1.0, y - hr * 1.5, x + f * hr * 0.95, y - hr * 0.6); ctx.lineTo(x + f * hr * 0.55, y - hr * 0.85); ctx.closePath(); ctx.fill(); break;
      case 'crest': ctx.beginPath(); ctx.moveTo(x + f * hr * 0.7, y - hr * 0.9); ctx.lineTo(x + f * hr * 0.3, y - hr * 1.6); ctx.lineTo(x - f * hr * 0.5, y - hr * 1.5); ctx.lineTo(x - f * hr * 1.1, y - hr * 0.9); ctx.lineTo(x - f * hr * 0.6, y - hr * 0.75); ctx.closePath(); ctx.fill(); break;
      case 'bun': cap(); ctx.beginPath(); ctx.arc(x - f * hr * 0.55, y - hr * 1.15, hr * 0.42, 0, Math.PI * 2); ctx.fill(); break;
      case 'long': case 'mane': cap(); break;
      case 'horns': cap(); ctx.fillStyle = mixHex(C.hairHi, '#f2e6c8', 0.45);
        for (const sd of [-0.45, 0.35]) { const bx = x + sd * hr * f; ctx.beginPath(); ctx.moveTo(bx - hr * 0.18, y - hr * 0.95); ctx.quadraticCurveTo(bx - f * hr * 0.6, y - hr * 1.6, bx - f * hr * 1.15, y - hr * 1.55); ctx.quadraticCurveTo(bx - f * hr * 0.4, y - hr * 1.25, bx + hr * 0.18, y - hr * 0.9); ctx.closePath(); ctx.fill(); }
        break;
      default: break;
    }
    if (look.hair && look.hair !== 'none') { ctx.fillStyle = C.hairHi; ctx.fillRect(x - f * hr * 0.1 - hr * 0.3, y - hr * 1.06, hr * 0.6, hr * 0.12); }
    // the band
    const bc = accent || C.mark, by = y - hr * 0.55, bh = hr * 0.3;
    ctx.fillStyle = bc; ctx.fillRect(x - hr, by, hr * 2, bh);
    const bx = x - f * hr;   // the back of the head
    switch (look.band) {
      case 'knot': ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx - f * hr * 0.7, by - hr * 0.25); ctx.lineTo(bx - f * hr * 0.55, by + bh * 0.5); ctx.lineTo(bx - f * hr * 0.75, by + hr * 0.55); ctx.lineTo(bx, by + bh); ctx.closePath(); ctx.fill(); break;
      case 'feather': ctx.fillStyle = mixHex(bc, '#ffffff', 0.3); ctx.beginPath(); ctx.moveTo(bx + f * hr * 0.15, by); ctx.quadraticCurveTo(bx - f * hr * 0.5, by - hr * 1.1, bx - f * hr * 0.25, by - hr * 1.5); ctx.quadraticCurveTo(bx - f * hr * 0.05, by - hr * 0.8, bx + f * hr * 0.4, by); ctx.closePath(); ctx.fill(); break;
      case 'gem': { const gx = x + f * hr * 0.35, gy = by + bh / 2, r = hr * 0.26; ctx.fillStyle = mixHex(bc, '#ffffff', 0.55); ctx.beginPath(); ctx.moveTo(gx, gy - r); ctx.lineTo(gx + r * 0.8, gy); ctx.lineTo(gx, gy + r); ctx.lineTo(gx - r * 0.8, gy); ctx.closePath(); ctx.fill(); break; }
      case 'flame': { const k = Math.sin(time * 9) * hr * 0.12; ctx.fillStyle = mixHex(bc, '#ffd27a', 0.4); ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(bx - f * hr * 0.6, by - hr * 0.2 + k, bx - f * hr * 1.0, by - hr * 0.75 + k); ctx.quadraticCurveTo(bx - f * hr * 0.45, by + bh * 0.2, bx, by + bh); ctx.closePath(); ctx.fill(); break; }
      case 'leaf': ctx.fillStyle = mixHex(bc, '#7bd35a', 0.5); ctx.beginPath(); ctx.ellipse(bx - f * hr * 0.2, by - hr * 0.2, hr * 0.42, hr * 0.2, -f * 0.7, 0, Math.PI * 2); ctx.fill(); break;
      default: break;
    }
  }

  return { get, colours, capsule, mark, hairBack, hairFront };
})();
