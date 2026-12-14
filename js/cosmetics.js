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
  { id: 'tonic', name: 'Health Tonic', desc: '+30% max health for one run', price: 60, icon: 'it_flask', color: '#ff6b81' },
  { id: 'charm', name: 'Power Charm', desc: '+20% damage for one run', price: 80, icon: 'it_fang', color: '#ffb347' },
  { id: 'clover', name: 'Lucky Clover', desc: '+50% gems from one run', price: 70, icon: 'it_clover', color: '#7ee081' },
  { id: 'boots', name: 'Swift Boots', desc: '+15% speed and jump for one run', price: 60, icon: 'it_boot', color: '#59d0ff' },
  { id: 'feather', name: 'Guardian Feather', desc: 'Once, when you would be knocked out or fall, you come back at half health', price: 120, icon: 'it_quill', color: '#e8dcff' },
  { id: 'crystal', name: 'Focus Crystal', desc: 'Abilities recharge 20% faster for one run', price: 90, icon: 'it_focus', color: '#a98bff' },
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
      for (let pass = 1; pass <= (typeof Fighter !== 'undefined' ? Fighter.PASSES : 5); pass++) {
        for (let i = 1; i < P.length; i++) {
          if (typeof Fighter !== 'undefined') Fighter.limbPass(ctx, P[i - 1][0], P[i - 1][1], P[i][0], P[i][1], W0, col, lx, ly, pass);
        }
        if (pass === (typeof Fighter !== 'undefined' ? Fighter.BASE_PASS : 2) && hasLooks && typeof Fighter !== 'undefined' && Fighter.MARKINGS && q.roles.length) Looks.mark(ctx, P.map(v => ({ x: v[0], y: v[1] })), W0, q.roles[0] === 'torso' ? 'torso' : 'limb', el, u, q.back);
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
    const poly = pts => { ctx.beginPath(); pts.forEach(q => ctx.lineTo(q[0], q[1])); ctx.closePath(); };
    const tassel = (x, y, c, sw) => {   // a knotted cord tassel, swaying a little when animated
      const k = Math.sin(time * 2.4) * (sw || 0);
      ctx.strokeStyle = c; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + k, y + 8); ctx.stroke();
      ctx.fillStyle = '#ffd36b'; ctx.beginPath(); ctx.arc(x + k, y + 9, 2.6, 0, TAU); ctx.fill();
      ctx.fillStyle = c; poly([[x + k - 4, y + 11], [x + k + 4, y + 11], [x + k * 1.6 + 5, y + 26], [x + k * 1.6 - 5, y + 26]]); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x + k, y + 13); ctx.lineTo(x + k * 1.6, y + 25); ctx.stroke();
    };
    switch (id) {
      case 'tonic': {   // a lacquered spirit gourd, gold rope at the waist, a talisman tag and a tassel
        ctx.fillStyle = lg(-40, -30, '#e0b071', '#8f5e2e'); ctx.beginPath(); ctx.roundRect(-5, -44, 10, 12, 3); ctx.fill();   // stopper
        const gourd = () => { ctx.beginPath(); ctx.ellipse(0, -18, 13, 14, 0, 0, TAU); ctx.moveTo(26, 18); ctx.ellipse(0, 18, 26, 25, 0, 0, TAU); };
        gourd(); ctx.fillStyle = lg(-32, 44, '#ff7b6b', '#9e1630'); ctx.fill();
        ctx.save(); gourd(); ctx.clip();
        ctx.fillStyle = 'rgba(60,0,20,0.28)'; ctx.beginPath(); ctx.ellipse(12, 22, 20, 26, 0, 0, TAU); ctx.ellipse(7, -16, 9, 14, 0, 0, TAU); ctx.fill();   // core shadow
        ctx.restore();
        shine(-13, 8, 5, 10, 0.3); shine(-5, -24, 2.5, 5, 0.3);
        ctx.fillStyle = lg(-8, -2, '#ffe9a0', '#c08a22'); ctx.beginPath(); ctx.roundRect(-12, -6, 24, 6, 3); ctx.fill();   // gold rope
        ctx.strokeStyle = 'rgba(120,70,10,0.6)'; ctx.lineWidth = 1.2; for (let x = -9; x < 11; x += 4) { ctx.beginPath(); ctx.moveTo(x, -6); ctx.lineTo(x + 3, 0); ctx.stroke(); }
        tassel(11, -3, '#ffcf5a', 1.5);
        ctx.save(); ctx.translate(-2, 22); ctx.rotate(-0.12);                                  // paper talisman
        ctx.fillStyle = '#fbf1d6'; ctx.fillRect(-7, -13, 14, 26);
        ctx.strokeStyle = '#c4243e'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-3, -8); ctx.lineTo(3, -8); ctx.moveTo(0, -10); ctx.lineTo(0, 8); ctx.moveTo(-4, 1); ctx.lineTo(4, -2); ctx.moveTo(-4, 6); ctx.lineTo(4, 6); ctx.stroke();
        ctx.restore();
        break;
      }
      case 'charm': {   // a great beast fang, gold-capped, hung on a cord, a red rune burning in it
        ctx.strokeStyle = '#5a3a22'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(-26, -44); ctx.quadraticCurveTo(-18, -26, -4, -28); ctx.moveTo(26, -44); ctx.quadraticCurveTo(18, -26, 4, -28); ctx.stroke();
        const fang = () => { ctx.beginPath(); ctx.moveTo(-15, -16); ctx.bezierCurveTo(-16, 10, -6, 34, 10, 44); ctx.bezierCurveTo(4, 24, 8, 2, 15, -16); ctx.closePath(); };
        fang(); ctx.strokeStyle = 'rgba(255,140,60,0.55)'; ctx.lineWidth = 5; ctx.stroke();   // ember rim
        fang(); ctx.fillStyle = lg(-16, 44, '#fffaf0', '#d9c49a'); ctx.fill();
        ctx.save(); fang(); ctx.clip(); ctx.fillStyle = 'rgba(130,100,60,0.3)'; ctx.beginPath(); ctx.ellipse(14, 10, 7, 40, -0.2, 0, TAU); ctx.fill(); ctx.restore();
        shine(-8, -2, 2.5, 11, 0.15);
        ctx.strokeStyle = '#e23b2e'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(-3, 2); ctx.lineTo(3, 10); ctx.lineTo(-2, 16); ctx.lineTo(4, 22); ctx.stroke();   // rune
        ctx.fillStyle = lg(-30, -12, '#ffe58e', '#b77a16'); ctx.beginPath(); ctx.roundRect(-18, -24, 36, 11, 3); ctx.fill();   // cap
        ctx.fillStyle = '#8a5a12'; for (const x of [-10, 0, 10]) { ctx.beginPath(); ctx.arc(x, -18.5, 2, 0, TAU); ctx.fill(); }
        ctx.strokeStyle = '#c98a1c'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, -29, 4, 0, TAU); ctx.stroke();
        tassel(-16, -16, '#d8322e', 1.5);
        break;
      }
      case 'clover': {   // a jade luck coin: square hole, four carved leaves, a red cord knot
        ctx.strokeStyle = '#c4243e'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(-6, -46); ctx.moveTo(0, -34); ctx.lineTo(6, -46); ctx.stroke();
        ctx.fillStyle = '#c4243e'; ctx.beginPath(); ctx.arc(0, -35, 4, 0, TAU); ctx.fill();
        ctx.fillStyle = lg(-34, 34, '#c4f5d2', '#5cb880'); ctx.beginPath(); ctx.arc(0, 0, 34, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(10,60,30,0.45)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, 0, 28, 0, TAU); ctx.stroke();
        for (let k = 0; k < 4; k++) {   // carved heart leaves round the hole
          ctx.save(); ctx.rotate(k * Math.PI / 2 + Math.PI / 4);
          ctx.fillStyle = lg(-27, -10, '#4fd17c', '#1d8a4a');
          ctx.beginPath(); ctx.moveTo(0, -11); ctx.bezierCurveTo(-13, -15, -12, -28, -3, -26); ctx.quadraticCurveTo(0, -25, 0, -22); ctx.quadraticCurveTo(0, -25, 3, -26); ctx.bezierCurveTo(12, -28, 13, -15, 0, -11); ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = '#0f3a25'; ctx.fillRect(-7, -7, 14, 14);                                 // square hole
        ctx.strokeStyle = 'rgba(200,255,220,0.5)'; ctx.lineWidth = 1.5; ctx.strokeRect(-7, -7, 14, 14);
        shine(-17, -18, 6, 3);
        tassel(0, 32, '#d8322e', 2);
        break;
      }
      case 'boots': {   // a wrapped, split-toe runner's boot with a gust ribbon trailing behind
        ctx.strokeStyle = 'rgba(160,225,255,0.75)'; ctx.lineWidth = 3;                         // gust swirl
        const g = Math.sin(time * 3) * 2;
        ctx.beginPath(); ctx.moveTo(-14, -20); ctx.bezierCurveTo(-34, -24 + g, -46, -8, -36, 0); ctx.bezierCurveTo(-28, 6, -24, -6, -32, -6); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-22, 8); ctx.quadraticCurveTo(-36, 10 + g, -46, 6); ctx.moveTo(-22, 18); ctx.quadraticCurveTo(-32, 22 - g, -42, 20); ctx.stroke();
        const boot = () => { ctx.beginPath(); ctx.moveTo(-16, -32); ctx.lineTo(8, -32); ctx.lineTo(10, -2); ctx.bezierCurveTo(22, 0, 34, 6, 36, 16); ctx.lineTo(36, 26); ctx.quadraticCurveTo(36, 30, 32, 30); ctx.lineTo(-16, 30); ctx.quadraticCurveTo(-20, 30, -20, 26); ctx.lineTo(-20, -6); ctx.closePath(); };
        boot(); ctx.fillStyle = lg(-32, 30, '#4d6bd6', '#24316e'); ctx.fill();
        ctx.save(); boot(); ctx.clip();
        ctx.fillStyle = 'rgba(0,0,30,0.25)'; ctx.fillRect(-21, -34, 8, 66);
        ctx.strokeStyle = '#eef4ff'; ctx.lineWidth = 4;                                         // cross wraps
        for (let y = -26; y < 6; y += 9) { ctx.beginPath(); ctx.moveTo(-22, y + 6); ctx.lineTo(12, y); ctx.stroke(); }
        ctx.fillStyle = '#1a2250'; ctx.fillRect(-22, 23, 62, 8);                                // sole
        ctx.restore();
        ctx.strokeStyle = '#1a2250'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(26, 12); ctx.lineTo(24, 26); ctx.stroke();   // split toe
        ctx.fillStyle = lg(-40, -30, '#ffffff', '#cfe0ff'); ctx.beginPath(); ctx.roundRect(-19, -40, 30, 9, 3); ctx.fill();
        tassel(10, -36, '#59d0ff', 2);
        break;
      }
      case 'feather': {   // a long guardian plume with a gold eye-spot and a bead at the quill
        ctx.rotate(0.45);
        const vane = () => { ctx.beginPath(); ctx.moveTo(0, 30); ctx.bezierCurveTo(-20, 10, -24, -28, 2, -46); ctx.bezierCurveTo(22, -26, 20, 12, 0, 30); };
        vane(); ctx.fillStyle = lg(-46, 30, '#fff7ff', '#a98bff'); ctx.fill();
        ctx.save(); vane(); ctx.clip();
        ctx.strokeStyle = 'rgba(90,60,170,0.35)'; ctx.lineWidth = 1.4;
        for (let y = -36; y < 26; y += 5) { ctx.beginPath(); ctx.moveTo(1, y + 6); ctx.lineTo(-24, y - 6); ctx.moveTo(1, y + 6); ctx.lineTo(24, y - 6); ctx.stroke(); }
        ctx.fillStyle = 'rgba(255,255,255,0.0)';
        ctx.restore();
        ctx.fillStyle = '#ffd36b'; ctx.beginPath(); ctx.ellipse(1, -24, 9, 11, 0, 0, TAU); ctx.fill();   // eye-spot
        ctx.fillStyle = '#5b3ec8'; ctx.beginPath(); ctx.ellipse(1, -23, 5.5, 7, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#f2ecff'; ctx.beginPath(); ctx.arc(-1, -26, 1.8, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.moveTo(14, 4); ctx.lineTo(24, -2); ctx.lineTo(18, 10); ctx.closePath(); ctx.fill();   // split barb
        ctx.strokeStyle = '#e0b84a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, 46); ctx.lineTo(1, -12); ctx.stroke();
        ctx.fillStyle = '#d8322e'; ctx.beginPath(); ctx.arc(0, 36, 4, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.arc(-1.2, 34.8, 1.3, 0, TAU); ctx.fill();
        break;
      }
      case 'crystal': {   // a cluster of three focus shards on a rock, with a turning orbit ring
        const ring = (front) => { ctx.strokeStyle = front ? 'rgba(220,205,255,0.9)' : 'rgba(170,150,240,0.45)'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.ellipse(0, -4, 36, 10, -0.2, front ? 0 : Math.PI, front ? Math.PI : TAU); ctx.stroke(); };
        ring(false);
        ctx.fillStyle = lg(16, 40, '#6b5a7e', '#2c2238'); poly([[-30, 40], [-24, 22], [-8, 16], [12, 18], [28, 24], [32, 40]]); ctx.fill();   // rock
        ctx.fillStyle = 'rgba(255,255,255,0.12)'; poly([[-24, 22], [-8, 16], [-4, 22], [-20, 28]]); ctx.fill();
        const shard = (pts, a, b) => { ctx.fillStyle = lg(pts[0][1], pts[2][1], a, b); poly(pts); ctx.fill(); };
        shard([[-20, -6], [-11, 6], [-14, 24], [-26, 22], [-28, 8]], '#d6c8ff', '#5b3ec8');
        shard([[22, -2], [28, 12], [24, 24], [12, 22], [14, 8]], '#d6c8ff', '#5b3ec8');
        shard([[0, -44], [14, -16], [10, 22], [-10, 22], [-14, -16]], '#f1ebff', '#6a4fd8');
        ctx.fillStyle = 'rgba(255,255,255,0.45)'; poly([[0, -44], [-14, -16], [-3, -12]]); ctx.fill();
        ctx.fillStyle = 'rgba(50,20,140,0.3)'; poly([[0, -44], [14, -16], [10, 22], [3, -10]]); ctx.fill();
        ring(true);
        const tw = 0.5 + 0.5 * Math.sin(time * 4);
        ctx.fillStyle = `rgba(255,255,255,${0.6 + 0.4 * tw})`;
        for (const [x, y, r] of [[-30, -26, 3], [26, -30, 2.4], [20, -12, 1.6]]) { poly([[x, y - r * 2], [x + r * 0.6, y], [x, y + r * 2], [x - r * 0.6, y]]); ctx.fill(); poly([[x - r * 2, y], [x, y + r * 0.6], [x + r * 2, y], [x, y - r * 0.6]]); ctx.fill(); }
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
