'use strict';
/* =========================================================================
   Cosmetics and items (the Shop)
   - COLOURS: skins, the hero's bare body colour (shade is derived)
   - HATS:    charms that float around the hero's head, drawn on the ragdoll in play
   - ITEMS:   one-run boosts, bought with gems and armed for the next run
   Everything is bought with gems.
   ========================================================================= */

// skins: the hero's bare body in a spirit-world palette (the shade is derived). A few carry a
// faint aura. 'snow' keeps its id (it is every save's free default) but is now Moonpale.
const COLOURS = [
  { id: 'snow', name: 'Moonpale', body: '#f1eff6', price: 0 },
  { id: 'ashveil', name: 'Ash Veil', body: '#948fa3', price: 120 },
  { id: 'tidal', name: 'Tidal', body: '#8fcbe6', price: 150 },
  { id: 'mossborn', name: 'Mossborn', body: '#a6d6a0', price: 150 },
  { id: 'emberkin', name: 'Emberkin', body: '#f3b08f', price: 150 },
  { id: 'blossom', name: 'Blossom', body: '#efb6d2', price: 180 },
  { id: 'duskveil', name: 'Duskveil', body: '#b6a6e2', price: 180 },
  { id: 'sunlit', name: 'Sunlit', body: '#f2d98f', price: 200 },
  { id: 'jadeheart', name: 'Jadeheart', body: '#6cc49d', price: 240 },
  { id: 'cinder', name: 'Cinder', body: '#d9714f', price: 260 },
  { id: 'starlit', name: 'Starlit', body: '#6f85dc', price: 280, glow: '#a9b8ff' },
  { id: 'bloodmoon', name: 'Blood Moon', body: '#c2394f', price: 320 },
  { id: 'grovekeeper', name: 'Grovekeeper', body: '#3f8a5c', price: 320 },
  { id: 'voidtouched', name: 'Void-touched', body: '#3d3553', price: 360, glow: '#9a6cff' },
  { id: 'lantern', name: 'Lantern', body: '#d99a52', price: 400, glow: '#ffcf7a' },
  { id: 'glacier', name: 'Glacier', body: '#c6f0fb', price: 460, glow: '#7fe0ff' },
];

// charms: small spirit companions and marks that float around the hero's head. Nothing is
// worn like a hat, so the bonded spirit's hair and hairband always show.
const HATS = [
  { id: 'wisp', name: 'Lantern Wisp', price: 140 },
  { id: 'leafling', name: 'Leafling', price: 160 },
  { id: 'moonchip', name: 'Moon Chip', price: 200 },
  { id: 'starshard', name: 'Star Shard', price: 220 },
  { id: 'frostmotes', name: 'Frost Motes', price: 240 },
  { id: 'petals', name: 'Petal Drift', price: 260 },
  { id: 'koi', name: 'Sky Koi', price: 300 },
  { id: 'spiriteye', name: 'Third Eye', price: 300 },
  { id: 'emberwreath', name: 'Ember Wreath', price: 340 },
  { id: 'sigil', name: 'Rune Sigil', price: 380 },
  { id: 'inkwings', name: 'Ink Wings', price: 420 },
  { id: 'twinorbs', name: 'Twin Orbs', price: 480 },
  { id: 'dawnring', name: 'Dawn Ring', price: 520 },
];
// the old colour and hat ids with what they cost, so a save that bought them gets the gems back once
const RETIRED_COSMETICS = {
  colours: { ash: 120, sky: 150, mint: 150, peach: 150, rose: 180, lilac: 180, sun: 200, jade: 240, cobalt: 260, ember: 260, onyx: 320, holly: 320, evergreen: 320, gingerbread: 380, frostbite: 460 },
  hats: { party: 140, cat: 160, headphones: 200, cowboy: 240, viking: 300, wizard: 340, crown: 450, halo: 520, elf: 260, antlers: 340, tophat: 300, santa: 220, beanie: 200 },
};

// one-run boosts: arm up to two, they are used up when the next stage, Endless run or
// Rift run starts
const ITEMS = [
  { id: 'tonic', name: 'Health Tonic', desc: '+30% max health for one run', price: 60, icon: 'heart', color: '#ff6b81' },
  { id: 'charm', name: 'Power Charm', desc: '+20% damage for one run', price: 80, icon: 'burst', color: '#ffb347' },
  { id: 'clover', name: 'Lucky Clover', desc: '+50% gems from one run', price: 70, icon: 'gem', color: '#7ee081' },
  { id: 'boots', name: 'Swift Boots', desc: '+15% speed and jump for one run', price: 60, icon: 'wing', color: '#59d0ff' },
  { id: 'feather', name: 'Guardian Feather', desc: 'Once, when you would be knocked out or fall, you come back at half health', price: 120, icon: 'heal', color: '#e8dcff' },
  { id: 'crystal', name: 'Focus Crystal', desc: 'Abilities recharge 20% faster for one run', price: 90, icon: 'prism', color: '#a98bff' },
];
const ITEM_ARM_MAX = 2;

const COLOUR_BY_ID = Object.fromEntries(COLOURS.map(c => [c.id, c]));
const HAT_BY_ID = Object.fromEntries(HATS.map(h => [h.id, h]));
const ITEM_BY_ID = Object.fromEntries(ITEMS.map(i => [i.id, i]));

const Cosmetics = (() => {
  const st = () => Save.data.cos;
  const inv = () => Save.data.items;

  /* --------------------------------------------------------- ownership */
  const ownsColour = id => id === 'snow' || st().colours.includes(id);
  const ownsHat = id => st().hats.includes(id);
  function grant(kind, id) {
    const list = kind === 'hat' ? st().hats : st().colours;
    if (list.includes(id)) return false;
    list.push(id); Save.save(); return true;
  }
  function buy(kind, id) {
    const def = kind === 'hat' ? HAT_BY_ID[id] : COLOUR_BY_ID[id];
    if (!def || (kind === 'hat' ? ownsHat(id) : ownsColour(id)) || Save.data.essence < def.price) return false;
    Save.data.essence -= def.price;
    return grant(kind, id);
  }
  function equip(kind, id) {
    if (kind === 'hat') { if (id && !ownsHat(id)) return false; st().hat = id || null; }
    else { if (!ownsColour(id)) return false; st().colour = id; }
    Save.save(); return true;
  }
  const colour = () => COLOUR_BY_ID[st().colour] || COLOURS[0];
  const hat = () => (st().hat && ownsHat(st().hat) ? st().hat : null);
  const shadeOf = body => mixHex(body, '#000000', 0.2);

  /* ------------------------------------------------------------- items */
  const count = id => inv().n[id] || 0;
  function buyItem(id) {
    const it = ITEM_BY_ID[id];
    if (!it || Save.data.essence < it.price) return false;
    Save.data.essence -= it.price; inv().n[id] = count(id) + 1; Save.save(); return true;
  }
  const armed = () => inv().armed.filter(id => count(id) > 0);
  function toggleArm(id) {
    const a = inv().armed;
    if (a.includes(id)) { inv().armed = a.filter(x => x !== id); Save.save(); return true; }
    if (count(id) <= 0 || armed().length >= ITEM_ARM_MAX) return false;
    a.push(id); Save.save(); return true;
  }
  // called when a run starts: spends the armed items and returns their effects
  function consume() {
    const used = armed();
    for (const id of used) inv().n[id] = count(id) - 1;
    inv().armed = inv().armed.filter(id => count(id) > 0);
    if (used.length) Save.save();
    return used;
  }

  /* ---------------------------------------------------------- charms */
  // draws a charm around a head centred at (x, y) of radius hr, facing f (1 right, -1 left).
  // Charms are flat pixel shapes (the pixel pass outlines them like the fighter) in their own
  // light colours, bobbing on their own clock so they read as alive.
  function drawHat(ctx, id, x, y, hr, f, time, s = 1) {
    if (!id) return;
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const bob = Math.sin(time * 2.4) * hr * 0.12;
    const disc = (cx, cy, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill(); };
    const star = (cx, cy, r, c, rot = 0) => { ctx.fillStyle = c; ctx.beginPath(); for (let i = 0; i < 8; i++) { const a = rot + i * Math.PI / 4, rr = i % 2 ? r * 0.38 : r; ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); };
    const bx = x - f * hr * 1.45, by = y - hr * 1.2 + bob;   // the spot behind and above the head where companions hover
    switch (id) {
      case 'wisp': {   // a little paper-lantern spirit with a flame heart, trailing a tail
        const t = Math.sin(time * 5) * hr * 0.12;
        ctx.fillStyle = '#ffb85c'; ctx.beginPath(); ctx.moveTo(bx - f * hr * 0.2, by + hr * 0.35); ctx.quadraticCurveTo(bx + f * hr * 0.35, by + hr * 0.75 + t, bx + f * hr * 0.75, by + hr * 0.6 - t); ctx.lineTo(bx + f * hr * 0.15, by + hr * 0.2); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffdf9a'; ctx.beginPath(); ctx.roundRect(bx - hr * 0.42, by - hr * 0.5, hr * 0.84, hr * 0.95, hr * 0.35); ctx.fill();
        ctx.fillStyle = '#c0503a'; ctx.fillRect(bx - hr * 0.3, by - hr * 0.62, hr * 0.6, hr * 0.14); ctx.fillRect(bx - hr * 0.3, by + hr * 0.4, hr * 0.6, hr * 0.12);
        disc(bx, by, hr * 0.2, '#ff7a3a'); disc(bx, by - hr * 0.04, hr * 0.09, '#fff2c0');
        break;
      }
      case 'leafling': {   // a leaf sprite with two dot eyes, flapping its leaf-wings
        const fl = Math.abs(Math.sin(time * 9)) * 0.6 + 0.4;
        ctx.fillStyle = '#7fd36a';
        for (const sd of [-1, 1]) { ctx.beginPath(); ctx.ellipse(bx + sd * hr * 0.42, by - hr * 0.08, hr * 0.42, hr * 0.17 * fl, sd * -0.5, 0, TAU); ctx.fill(); }
        ctx.fillStyle = '#4fa856'; ctx.beginPath(); ctx.ellipse(bx, by, hr * 0.3, hr * 0.36, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#c6f2a4'; ctx.beginPath(); ctx.ellipse(bx - hr * 0.08, by - hr * 0.12, hr * 0.1, hr * 0.12, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#1a1426'; ctx.fillRect(bx + f * hr * 0.02, by - hr * 0.02, hr * 0.08, hr * 0.12); ctx.fillRect(bx + f * hr * 0.16, by - hr * 0.02, hr * 0.08, hr * 0.12);
        ctx.strokeStyle = '#4fa856'; ctx.lineWidth = hr * 0.08; ctx.beginPath(); ctx.moveTo(bx, by - hr * 0.34); ctx.quadraticCurveTo(bx + f * hr * 0.1, by - hr * 0.6, bx + f * hr * 0.3, by - hr * 0.6); ctx.stroke();
        break;
      }
      case 'moonchip': {   // a crescent moon chip drifting over the head, a star beside it
        const mx = x + f * hr * 0.2, my = y - hr * 1.85 + bob;
        ctx.fillStyle = '#f2ecc8'; ctx.beginPath(); ctx.arc(mx, my, hr * 0.48, 0, TAU); ctx.arc(mx + hr * 0.22, my - hr * 0.12, hr * 0.42, 0, TAU, true); ctx.fill('evenodd');
        ctx.fillStyle = '#cfc59a'; ctx.fillRect(mx - hr * 0.3, my + hr * 0.05, hr * 0.12, hr * 0.12);
        star(mx + hr * 0.75, my - hr * 0.45, hr * 0.2 * (0.8 + Math.sin(time * 4) * 0.2), '#fff6cf');
        break;
      }
      case 'starshard': {   // a spinning four-point star circling the head
        const a = time * 1.8, ox = x + Math.cos(a) * hr * 1.5, oy = y - hr * 0.9 + Math.sin(a) * hr * 0.5;
        star(ox, oy, hr * 0.42, '#ffe27a', time * 3);
        star(ox, oy, hr * 0.2, '#fffbe6', time * 3);
        break;
      }
      case 'frostmotes': {   // three snow crystals orbiting on a tilted ring
        for (let i = 0; i < 3; i++) {
          const a = time * 1.4 + i * TAU / 3, ox = x + Math.cos(a) * hr * 1.45, oy = y - hr * 0.7 + Math.sin(a) * hr * 0.45;
          ctx.strokeStyle = '#d8f6ff'; ctx.lineWidth = hr * 0.1;
          for (let k = 0; k < 3; k++) { const b = k * Math.PI / 3 + time; ctx.beginPath(); ctx.moveTo(ox - Math.cos(b) * hr * 0.26, oy - Math.sin(b) * hr * 0.26); ctx.lineTo(ox + Math.cos(b) * hr * 0.26, oy + Math.sin(b) * hr * 0.26); ctx.stroke(); }
          disc(ox, oy, hr * 0.08, '#8ee6ff');
        }
        break;
      }
      case 'petals': {   // pink petals drifting down past the head, on a loop
        for (let i = 0; i < 4; i++) {
          const k = (time * 0.35 + i / 4) % 1, px = x - f * hr * (0.3 + i * 0.35) + Math.sin(time * 2 + i * 2) * hr * 0.4, py = y - hr * 1.6 + k * hr * 2.6;
          ctx.globalAlpha *= 1; ctx.fillStyle = i % 2 ? '#ffb6d4' : '#ffd6e6';
          ctx.beginPath(); ctx.ellipse(px, py, hr * 0.2, hr * 0.11, time * 2 + i, 0, TAU); ctx.fill();
        }
        break;
      }
      case 'koi': {   // a little sky koi swimming a loop round the head
        const a = time * 1.3, ox = x + Math.cos(a) * hr * 1.55, oy = y - hr * 0.9 + Math.sin(a) * hr * 0.55, dir = Math.cos(a + Math.PI / 2) * 1 >= 0 ? 1 : -1;
        const sw = Math.sin(time * 10) * hr * 0.12;
        ctx.fillStyle = '#ff8a4a'; ctx.beginPath(); ctx.moveTo(ox - dir * hr * 0.35, oy); ctx.lineTo(ox - dir * hr * 0.75, oy - hr * 0.25 + sw); ctx.lineTo(ox - dir * hr * 0.75, oy + hr * 0.25 + sw); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#fff1e6'; ctx.beginPath(); ctx.ellipse(ox, oy, hr * 0.48, hr * 0.24, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ff6a3a'; ctx.beginPath(); ctx.ellipse(ox - dir * hr * 0.05, oy - hr * 0.06, hr * 0.2, hr * 0.12, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#1a1426'; ctx.fillRect(ox + dir * hr * 0.28 - hr * 0.04, oy - hr * 0.08, hr * 0.08, hr * 0.08);
        break;
      }
      case 'spiriteye': {   // a glowing third eye opened on the brow
        const ex = x + f * hr * 0.38, ey = y - hr * 0.78, open = (time % 4.2) < 0.15 ? 0.2 : 1;
        ctx.fillStyle = '#7a5cff'; ctx.beginPath(); ctx.ellipse(ex, ey, hr * 0.3, hr * 0.17 * open, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#e8dcff'; ctx.beginPath(); ctx.ellipse(ex, ey, hr * 0.2, hr * 0.1 * open, 0, 0, TAU); ctx.fill();
        if (open > 0.5) disc(ex + f * hr * 0.03, ey, hr * 0.07, '#2a1a5a');
        break;
      }
      case 'emberwreath': {   // a ring of small flames hovering above the head
        for (let i = 0; i < 5; i++) {
          const a = -Math.PI + (i + 0.5) * Math.PI / 5, fx = x + Math.cos(a) * hr * 0.95, fy = y - hr * 1.3 + Math.sin(a) * hr * 0.3 + bob * 0.5;
          const k = Math.sin(time * 9 + i * 1.7) * hr * 0.08;
          ctx.fillStyle = '#ff6a2a'; ctx.beginPath(); ctx.moveTo(fx - hr * 0.16, fy); ctx.quadraticCurveTo(fx - hr * 0.1, fy - hr * 0.3, fx + k, fy - hr * 0.5); ctx.quadraticCurveTo(fx + hr * 0.12, fy - hr * 0.25, fx + hr * 0.16, fy); ctx.closePath(); ctx.fill();
          disc(fx, fy - hr * 0.08, hr * 0.08, '#ffd36a');
        }
        break;
      }
      case 'sigil': {   // a turning rune circle behind the head
        const cx = x - f * hr * 0.15, cy = y - hr * 0.1, R = hr * 1.45;
        ctx.strokeStyle = '#9ff2e0'; ctx.lineWidth = hr * 0.09;
        ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke();
        ctx.fillStyle = '#9ff2e0';
        for (let i = 0; i < 6; i++) { const a = time * 0.8 + i * TAU / 6; ctx.save(); ctx.translate(cx + Math.cos(a) * R, cy + Math.sin(a) * R); ctx.rotate(a); ctx.fillRect(-hr * 0.13, -hr * 0.13, hr * 0.26, hr * 0.26); ctx.restore(); }
        break;
      }
      case 'inkwings': {   // small brush-ink wings at the back of the head, beating
        const beat = Math.sin(time * 6) * 0.35;
        for (const [k, c] of [[1, '#2a2440'], [0.7, '#4a3f6e']]) {
          ctx.fillStyle = c; ctx.save(); ctx.translate(x - f * hr * 0.85, y - hr * 0.3); ctx.scale(-f, 1); ctx.rotate(-0.5 - beat * k);
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(hr * 0.6 * k, -hr * 1.2 * k, hr * 1.4 * k, -hr * 0.9 * k); ctx.quadraticCurveTo(hr * 1.0 * k, -hr * 0.55 * k, hr * 1.2 * k, -hr * 0.2 * k); ctx.quadraticCurveTo(hr * 0.6 * k, -hr * 0.1 * k, 0, 0); ctx.fill();
          ctx.restore();
        }
        break;
      }
      case 'twinorbs': {   // two spirit orbs, warm and cool, orbiting opposite each other
        for (let i = 0; i < 2; i++) {
          const a = time * 2 + i * Math.PI, ox = x + Math.cos(a) * hr * 1.5, oy = y - hr * 0.6 + Math.sin(a) * hr * 0.5;
          disc(ox, oy, hr * 0.3, i ? '#7fd8ff' : '#ffb15c'); disc(ox - hr * 0.08, oy - hr * 0.08, hr * 0.12, '#ffffff');
        }
        break;
      }
      case 'dawnring': {   // a floating ring of light points above the head, slowly turning
        const cy = y - hr * 1.55 + bob * 0.5;
        ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = hr * 0.1; ctx.beginPath(); ctx.ellipse(x, cy, hr * 0.95, hr * 0.26, 0, 0, TAU); ctx.stroke();
        for (let i = 0; i < 6; i++) { const a = time * 1.2 + i * TAU / 6, s2 = Math.sin(a); if (s2 < -0.2) continue; star(x + Math.cos(a) * hr * 0.95, cy + s2 * hr * 0.26, hr * 0.17, '#fff6d6', time * 2); }
        break;
      }
      default: break;
    }
    ctx.restore();
  }

  /* ---------------------------------------------------------- mannequin */
  // the hero in a relaxed stance, for the shop previews (same look as in play)
  // the shop / profile hero: a fighting stance (feet apart, both arms forward, the rear one behind the body), breathing gently
  function drawMannequin(ctx, cx, cy, sc, colourId, hatId, time, accent = '#bdf3e4', el = null) {
    const body = (COLOUR_BY_ID[colourId] || COLOURS[0]).body, shade = shadeOf(body), ink = '#1a1426';
    const br = Math.sin(time * 2.2), sway = Math.sin(time * 1.1);
    // y < -44 (above the hips) rises and falls with the breath; arms bob a touch more
    const p = (x, y, k = 1) => [cx + x * sc, cy + (y + (y < -44 ? br * 1.4 * k : 0)) * sc];
    const lx = -0.6, ly = -0.8;                                  // key light from the upper left, like the in-game sun
    const u = 2;                                                 // one art pixel (the canvas is drawn at half scale)
    const hasLooks = typeof Looks !== 'undefined' && el;
    // a part is a polyline limb in a colour, with marking roles per segment (same look as in play:
    // a bare body painted with the bonded spirit's markings, no clothes)
    const parts = [];
    const limb = (pts, w, col, k, roles, back) => parts.push({ pts: pts.map(q => p(q[0], q[1], k)), w: w * sc, col, roles: roles || [], back });
    const shadeLimb = q => {
      const P = q.pts, W0 = q.w, col = q.col;
      const R = typeof Fighter !== 'undefined' ? Fighter.ramp(col) : { dark: shadeOf(col), hi: col, rim: col };
      ctx.strokeStyle = R.dark; ctx.lineWidth = W0; ctx.beginPath(); ctx.moveTo(...P[0]); for (let i = 1; i < P.length; i++) ctx.lineTo(...P[i]); ctx.stroke();
      // highlight and markings stay inside the limb's silhouette (no stray caps past the outline)
      ctx.save(); ctx.beginPath();
      for (let i = 1; i < P.length; i++) Looks.capsule(ctx, { x: P[i - 1][0], y: P[i - 1][1] }, { x: P[i][0], y: P[i][1] }, W0 / 2);
      ctx.clip();
      for (let pass = 1; pass < 3; pass++) {
        for (let i = 1; i < P.length; i++) {
          const [ax, ay] = P[i - 1], [bx, by] = P[i];
          let nx = -(by - ay), ny = bx - ax; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
          if (nx * lx + ny * ly < 0) { nx = -nx; ny = -ny; }
          const [c, wd, o] = pass === 1 ? [col, W0 * 0.7, W0 * 0.14] : [R.hi, W0 * 0.24, W0 * 0.3];
          ctx.strokeStyle = c; ctx.lineWidth = wd;
          ctx.beginPath(); ctx.moveTo(ax + nx * o, ay + ny * o); ctx.lineTo(bx + nx * o, by + ny * o); ctx.stroke();
        }
        if (pass === 1 && hasLooks) for (let i = 1; i < P.length; i++) if (q.roles[i - 1]) Looks.mark(ctx, { x: P[i - 1][0], y: P[i - 1][1] }, { x: P[i][0], y: P[i][1] }, W0, q.roles[i - 1], el, u, q.back);
      }
      ctx.restore();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    };
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const glow = (COLOUR_BY_ID[colourId] || {}).glow;
    if (glow) { const g = ctx.createRadialGradient(cx, cy - 50 * sc, 0, cx, cy - 50 * sc, 85 * sc); g.addColorStop(0, glow + '55'); g.addColorStop(1, glow + '00'); ctx.fillStyle = g; ctx.fillRect(cx - 85 * sc, cy - 135 * sc, 170 * sc, 170 * sc); }
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(cx, cy + 2 * sc, 32 * sc, 6 * sc, 0, 0, TAU); ctx.fill();
    // back leg and back arm, in shade
    limb([[-3, -47], [-12, -24], [-17, -1]], 12.5, shade, 1, ['upper', 'lower'], true);
    limb([[-3, -77], [6, -64], [19, -66 + sway]], 10.5, shade, 1.3, ['upper', 'lower'], true);
    // torso, then the front leg
    limb([[0, -80], [-1, -50]], 23, body, 1, ['torso']);
    limb([[3, -47], [12, -25], [15, -1]], 13, body, 1, ['upper', 'lower']);
    const pre = parts.length;
    // front arm
    const fy = -73 - sway * 0.8;
    limb([[4, -77], [17, -71], [30, fy]], 11, body, 1.3, ['upper', 'lower']);
    const [hx, hy] = p(2, -100), hr = 13 * sc;
    // ink outline under everything (the in-game pixel pass does this for fighters)
    ctx.strokeStyle = ink;
    for (const q of parts) { ctx.lineWidth = q.w + 2 * u * 2; ctx.beginPath(); ctx.moveTo(...q.pts[0]); for (let i = 1; i < q.pts.length; i++) ctx.lineTo(...q.pts[i]); ctx.stroke(); }
    ctx.fillStyle = ink; ctx.beginPath(); ctx.roundRect(hx - hr - 2 * u, hy - hr * 1.05 - 2 * u, hr * 2 + 4 * u, hr * 2.1 + 4 * u, hr * 0.9); ctx.fill();
    parts.slice(0, pre).forEach(shadeLimb);
    // head: shaded block, the spirit's hair and band, then a pixel face
    const R = typeof Fighter !== 'undefined' ? Fighter.ramp(body) : { dark: shade, hi: body };
    if (hasLooks) Looks.hairBack(ctx, { x: hx, y: hy }, hr, 1, el);
    ctx.save();
    ctx.beginPath(); ctx.roundRect(hx - hr, hy - hr * 1.05, hr * 2, hr * 2.1, hr * 0.8); ctx.fillStyle = R.dark; ctx.fill(); ctx.clip();
    ctx.fillStyle = body; ctx.beginPath(); ctx.roundRect(hx - hr * 0.86 + lx * hr * 0.2, hy - hr * 0.9 + ly * hr * 0.2, hr * 1.72, hr * 1.8, hr * 0.7); ctx.fill();
    ctx.fillStyle = R.hi; ctx.beginPath(); ctx.arc(hx + lx * hr * 0.62, hy + ly * hr * 0.62, hr * 0.3, 0, TAU); ctx.fill();
    ctx.restore();
    if (hasLooks) Looks.hairFront(ctx, { x: hx, y: hy }, hr, 1, el, time, accent);
    else { ctx.fillStyle = accent; ctx.fillRect(hx - hr, hy - hr * 0.55, hr * 2, hr * 0.38); }
    const look = hasLooks ? Looks.get(el) : { eyes: 'round' };
    const iris = look.glow && typeof ELEMENT_BY_ID !== 'undefined' && ELEMENT_BY_ID[el] ? ELEMENT_BY_ID[el].color : ink;
    const E = Math.max(u, Math.round(hr * 0.09 / u) * u), blink = (time % 3.6) < 0.12;
    let k = 0;
    for (const ex of [hx + hr * 0.12, hx + hr * 0.62]) {
      const x = Math.round(ex / u) * u, y = Math.round((hy + hr * 0.02) / u) * u;
      if (blink) { ctx.fillStyle = ink; ctx.fillRect(x - E, y + E, E * 3, E); k++; continue; }
      if (look.eyes === 'slit') { ctx.fillStyle = iris === ink ? '#e8c860' : iris; ctx.fillRect(x, y - E, E * 2, E * 3); ctx.fillStyle = ink; ctx.fillRect(x + E, y - E, E, E * 3); }
      else if (look.eyes === 'sharp') { ctx.fillStyle = iris; ctx.fillRect(x, y, E * 2, E * 2); ctx.fillStyle = '#ffffff'; ctx.fillRect(x + E, y, E, E); ctx.fillStyle = ink; ctx.fillRect(x - E, y - E - (k === 0 ? E : 0), E * 2, E); ctx.fillRect(x + E, y - E - (k === 0 ? 0 : E), E * 2, E); }
      else if (look.eyes === 'sleepy') { ctx.fillStyle = ink; ctx.fillRect(x - E, y - E, E * 4, E); ctx.fillStyle = iris; ctx.fillRect(x, y, E * 2, E); }
      else { ctx.fillStyle = iris; ctx.fillRect(x, y - E, E * 2, E * 3); ctx.fillStyle = '#ffffff'; ctx.fillRect(x + E, y - E, E, E); }
      k++;
    }
    drawHat(ctx, hatId, hx, hy, hr, 1, time, sc);
    parts.slice(pre).forEach(shadeLimb);
    const [hx2, hy2] = p(30, fy, 1.3);
    ctx.fillStyle = body; ctx.beginPath(); ctx.arc(hx2, hy2, 6.2 * sc, 0, TAU); ctx.fill();
    ctx.restore();
  }

  // shop item art: drawn, not icon-font, centred at (cx, cy), about 2r across
  function drawItem(ctx, id, cx, cy, r, time = 0) {
    const it = ITEM_BY_ID[id]; if (!it) return;
    ctx.save(); ctx.translate(cx, cy); ctx.scale(r / 50, r / 50); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const lg = (y0, y1, a, b) => { const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
    const shine = (x, y, w, h, rot = -0.5) => { ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.ellipse(x, y, w, h, rot, 0, TAU); ctx.fill(); };
    switch (id) {
      case 'tonic': {   // a round flask of red tonic with a cork
        ctx.fillStyle = 'rgba(220,235,255,0.25)'; ctx.beginPath(); ctx.arc(0, 12, 28, 0, TAU); ctx.fill();
        ctx.fillRect(-9, -26, 18, 12);
        ctx.save(); ctx.beginPath(); ctx.arc(0, 12, 25, 0, TAU); ctx.clip();
        ctx.fillStyle = lg(0, 38, '#ff6b81', '#c42747'); ctx.fillRect(-30, 2 + Math.sin(time * 3) * 1.5, 60, 40);
        ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(-30, 2 + Math.sin(time * 3) * 1.5, 60, 3);
        ctx.restore();
        ctx.strokeStyle = 'rgba(235,245,255,0.85)'; ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.moveTo(-9, -14.5); ctx.lineTo(-9, -24); ctx.moveTo(9, -24); ctx.lineTo(9, -14.5); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 12, 28, -Math.PI / 2 + 0.33, -Math.PI / 2 - 0.33 + TAU); ctx.stroke();
        ctx.fillStyle = lg(-38, -22, '#d9a067', '#9c6a3c'); ctx.beginPath(); ctx.roundRect(-11, -38, 22, 14, 4); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.roundRect(-3.5, 11, 7, 19, 2); ctx.roundRect(-9.5, 17, 19, 7, 2); ctx.fill();
        break;
      }
      case 'charm': {   // a gold amulet holding a fiery gem, on a cord
        ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.moveTo(-24, -40); ctx.quadraticCurveTo(-20, -16, -6, -14); ctx.moveTo(24, -40); ctx.quadraticCurveTo(20, -16, 6, -14); ctx.stroke();
        ctx.fillStyle = lg(-20, 40, '#ffe08a', '#c98a1c');
        ctx.beginPath(); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, rr = i % 2 ? 26 : 32; ctx.lineTo(Math.cos(a) * rr, 10 + Math.sin(a) * rr); } ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#a56d12'; ctx.beginPath(); ctx.arc(0, 10, 21, 0, TAU); ctx.fill();
        ctx.fillStyle = lg(-6, 28, '#ffcf6a', '#ff6a2b');
        ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(15, 4); ctx.lineTo(10, 24); ctx.lineTo(-10, 24); ctx.lineTo(-15, 4); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(15, 4); ctx.lineTo(0, 8); ctx.lineTo(-15, 4); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#c98a1c'; ctx.beginPath(); ctx.arc(0, -16, 5, 0, TAU); ctx.fill();
        break;
      }
      case 'clover': {   // a four-leaf clover with a curling stem
        ctx.strokeStyle = '#3c9a52'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(2, 4); ctx.bezierCurveTo(6, 22, 18, 30, 14, 42); ctx.stroke();
        for (let k = 0; k < 4; k++) {
          ctx.save(); ctx.rotate(k * Math.PI / 2 + Math.PI / 4);
          ctx.fillStyle = lg(-36, 0, '#9cf0a6', '#3fb35a');
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(-24, -10, -20, -38, -4, -32); ctx.quadraticCurveTo(0, -30, 0, -26); ctx.quadraticCurveTo(0, -30, 4, -32); ctx.bezierCurveTo(20, -38, 24, -10, 0, 0); ctx.fill();
          ctx.strokeStyle = 'rgba(30,100,50,0.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -2); ctx.lineTo(0, -24); ctx.stroke();
          ctx.restore();
        }
        ctx.fillStyle = '#2f8a48'; ctx.beginPath(); ctx.arc(0, 0, 4, 0, TAU); ctx.fill();
        shine(-16, -16, 5, 3);
        break;
      }
      case 'boots': {   // a sleek boot with a swept wing at the ankle
        // wing first, so its root tucks behind the boot
        for (const [rot, len, w, c0, c1] of [[0.95, 46, 9, '#ffffff', '#d6f1ff'], [0.6, 42, 8.5, '#f4fbff', '#bfe8ff'], [0.28, 34, 8, '#e8f7ff', '#a6ddff']]) {
          ctx.save(); ctx.translate(-15, -12); ctx.rotate(Math.PI + rot);
          ctx.fillStyle = lg(-w, w, c0, c1);
          ctx.beginPath(); ctx.moveTo(0, -w * 0.4); ctx.quadraticCurveTo(len * 0.5, w * 1.4, len, w * 0.3); ctx.quadraticCurveTo(len * 0.55, -w * 0.9, 0, -w * 0.4); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = 'rgba(80,140,200,0.35)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(2, 0); ctx.quadraticCurveTo(len * 0.5, w * 0.35, len * 0.88, w * 0.25); ctx.stroke();
          ctx.restore();
        }
        const boot = () => { ctx.beginPath(); ctx.moveTo(-17, -30); ctx.lineTo(9, -30); ctx.lineTo(11, -1); ctx.bezierCurveTo(24, 1, 38, 8, 39, 21); ctx.lineTo(39, 27); ctx.quadraticCurveTo(39, 32, 34, 32); ctx.lineTo(-16, 32); ctx.quadraticCurveTo(-21, 32, -21, 27); ctx.lineTo(-21, -4); ctx.quadraticCurveTo(-21, -20, -17, -30); ctx.closePath(); };
        boot(); ctx.fillStyle = lg(-30, 32, '#6fd6ff', '#2a86d1'); ctx.fill();
        ctx.save(); boot(); ctx.clip();
        ctx.fillStyle = 'rgba(0,30,80,0.18)'; ctx.fillRect(-22, -32, 9, 60);                  // shaded heel side
        ctx.fillStyle = '#f2f8ff'; ctx.fillRect(-22, 24, 64, 9);                               // sole
        ctx.fillStyle = '#c9dcef'; ctx.fillRect(-22, 30, 64, 3);
        ctx.restore();
        ctx.fillStyle = lg(-38, -28, '#ffffff', '#d6ecff'); ctx.beginPath(); ctx.roundRect(-20, -38, 32, 10, 4); ctx.fill();   // cuff
        ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2;                        // speed stripe
        ctx.beginPath(); ctx.moveTo(-14, 16); ctx.quadraticCurveTo(6, 10, 22, 18); ctx.stroke();
        break;
      }
      case 'feather': {   // a long pale feather with a gold quill
        ctx.rotate(0.5);
        ctx.fillStyle = lg(-44, 30, '#ffffff', '#c9b6ff');
        ctx.beginPath(); ctx.moveTo(0, 34); ctx.bezierCurveTo(-22, 14, -22, -26, 0, -44); ctx.bezierCurveTo(20, -26, 22, 14, 0, 34); ctx.fill();
        ctx.strokeStyle = 'rgba(120,100,190,0.35)'; ctx.lineWidth = 1.6;
        for (let y = -30; y < 24; y += 7) { ctx.beginPath(); ctx.moveTo(0, y + 4); ctx.lineTo(-14 + Math.abs(y) * 0.15, y - 4); ctx.moveTo(0, y + 4); ctx.lineTo(14 - Math.abs(y) * 0.15, y - 4); ctx.stroke(); }
        ctx.strokeStyle = '#e0b84a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, 44); ctx.lineTo(0, -38); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.arc(-24, -24, 2.5, 0, TAU); ctx.arc(22, -6, 2, 0, TAU); ctx.fill();
        break;
      }
      case 'crystal': {   // a faceted focus crystal floating over a ring
        const f = Math.sin(time * 2) * 2;
        ctx.strokeStyle = 'rgba(200,180,255,0.6)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(0, 30, 24, 6, 0, 0, TAU); ctx.stroke();
        ctx.translate(0, f);
        const P = [[0, -42], [18, -14], [12, 22], [0, 30], [-12, 22], [-18, -14]];
        ctx.fillStyle = lg(-42, 30, '#e6dcff', '#6a4fd8'); ctx.beginPath(); P.forEach(q => ctx.lineTo(...q)); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.moveTo(0, -42); ctx.lineTo(-18, -14); ctx.lineTo(-4, -8); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(60,30,150,0.3)'; ctx.beginPath(); ctx.moveTo(0, -42); ctx.lineTo(18, -14); ctx.lineTo(12, 22); ctx.lineTo(4, -6); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-4, -8); ctx.lineTo(0, 30); ctx.moveTo(-4, -8); ctx.lineTo(4, -6); ctx.stroke();
        break;
      }
    }
    ctx.restore();
  }

  // a canvas element that keeps animating its mannequin while it's on the page
  function liveMannequin(cv, get) {
    const w = cv.clientWidth || cv.width, h = cv.clientHeight || cv.height;
    // pixel art: one art pixel per 2 CSS px, scaled up without smoothing
    const ctx = PixelPipe.pixCanvas(cv, w, h);
    const t0 = performance.now();
    const tick = now => {
      if (!cv.isConnected) return;
      const o = get();
      ctx.setTransform(0.5, 0, 0, 0.5, 0, 0); ctx.clearRect(0, 0, w, h);
      drawMannequin(ctx, w / 2, h * 0.9, Math.min(w / 110, h / 150), o.colour, o.hat, (now - t0) / 1000, o.accent, o.el);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  return {
    ownsColour, ownsHat, grant, buy, equip, colour, hat, shadeOf,
    count, buyItem, armed, toggleArm, consume,
    drawHat, drawMannequin, liveMannequin, drawItem,
  };
})();
