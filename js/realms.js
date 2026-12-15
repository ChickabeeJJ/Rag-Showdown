'use strict';
/* =========================================================================
   Realms (themes + enemy affinity), handcrafted-by-seed stage layouts, and
   the endless-mode wave generator.
   ========================================================================= */

/* Biome lighting (one hand-tuned look per realm, not one shader with tints). The renderer reads
   them through lightingOf() and feeds them to the final shader pass (PixelPipe.setEnv):
     amb      ambient light colour on the WORLD only (fighters take 40% of it, effects none)
     exp/con/sat/vig  exposure, S-curve contrast, saturation, vignette
     shadow/hi  split-tone tints added to shadows / highlights
     rays     god-ray strength          fog / fogCol  abyss haze density and colour
     warm     how far the sun colour tints highlights      spill  how much spells light the world
     bloom/thr  environmental bloom (sun, lanterns, lava, crystals) gain and luminance threshold
     fx/fxBloom  combat-effect gain and bloom: kept low and separate so attacks never get brighter
                 because the world got better lighting
     caustics underwater light ripples on the world */
const LIGHTING = {
  // Lantern Forest at sunset: green and gold, cool shadows, never a yellow wash
  verdant: { amb: '#fff4e6', exp: 1.0, con: 0.4, sat: 1.06, vig: 0.7, shadow: [-0.022, 0.002, 0.04], hi: [0.012, 0.006, -0.012], rays: 0.95, fog: 0.2, fogCol: '#b7b2c6', warm: 0.6, spill: 1, bloom: 0.45, thr: 0.82 },
  // volcano: charcoal rock with texture, burgundy shadows, lava does the lighting
  ember:   { amb: '#f2dcd4', exp: 0.97, con: 0.44, sat: 1.04, vig: 0.78, shadow: [0.012, -0.014, 0.004], hi: [0.02, 0.004, -0.02], rays: 0.55, fog: 0.26, fogCol: '#6a2a24', warm: 0.6, spill: 1, bloom: 0.55, thr: 0.72 },
  // underwater ruins: blue attenuation and caustics, not a blue overlay
  reef:    { amb: '#d6eef4', exp: 1.0, con: 0.36, sat: 1.02, vig: 0.76, shadow: [-0.03, 0.004, 0.045], hi: [-0.012, 0.018, 0.026], rays: 1.0, fog: 0.32, fogCol: '#2a7f8f', warm: 0.3, spill: 1, bloom: 0.4, thr: 0.78, caustics: 0.16 },
  // snow: cool light, lavender-blue shadows, snow held below pure white
  frost:   { amb: '#e8eef8', exp: 0.94, con: 0.36, sat: 0.96, vig: 0.66, shadow: [-0.012, -0.004, 0.05], hi: [0, 0.004, 0.014], rays: 0.45, fog: 0.24, fogCol: '#c8d6f0', warm: 0.3, spill: 1, bloom: 0.3, thr: 0.9 },
  // night storm roost: deep purple, warm lights at the spires, dark but readable
  storm:   { amb: '#e2dcf2', exp: 1.0, con: 0.44, sat: 1.0, vig: 0.8, shadow: [0.004, -0.012, 0.05], hi: [0.026, 0.012, -0.012], rays: 0.35, fog: 0.3, fogCol: '#4a3c7a', warm: 0.4, spill: 1.1, bloom: 0.5, thr: 0.72 },
  // acid forest: lush emerald, filtered light, greens held back from neon
  mire:    { amb: '#eef2e2', exp: 1.0, con: 0.4, sat: 0.98, vig: 0.74, shadow: [-0.012, 0.004, 0.034], hi: [0.014, 0.012, -0.012], rays: 0.75, fog: 0.24, fogCol: '#5a7040', warm: 0.4, spill: 1, bloom: 0.45, thr: 0.74 },
  // cosmic void: deep black-violet, light only from the anomaly and the seams
  void:    { amb: '#e6dcf4', exp: 1.0, con: 0.46, sat: 1.04, vig: 0.82, shadow: [0.006, -0.012, 0.05], hi: [0.01, 0.004, 0.02], rays: 0.3, fog: 0.2, fogCol: '#34245e', warm: 0.3, spill: 1.1, bloom: 0.5, thr: 0.72 },
  // crystal caverns: dark wet stone lit by the crystals themselves
  caverns: { amb: '#d6e8ea', exp: 1.0, con: 0.44, sat: 1.04, vig: 0.8, shadow: [-0.02, 0.004, 0.04], hi: [-0.008, 0.016, 0.02], rays: 0.6, fog: 0.22, fogCol: '#1f5a60', warm: 0.3, spill: 1.1, bloom: 0.55, thr: 0.72 },
  // desert ruins: sandstone keeps its colour, shadows stay cool, sun is pale gold
  dunes:   { amb: '#fbf1e6', exp: 0.96, con: 0.38, sat: 0.92, vig: 0.66, shadow: [-0.018, -0.004, 0.04], hi: [0.012, 0.006, -0.008], rays: 0.7, fog: 0.2, fogCol: '#e0c6a4', warm: 0.45, spill: 1, bloom: 0.35, thr: 0.86 },
  // cloud realm: bright but detailed clouds, exposure held down, lavender shade
  citadel: { amb: '#f6f0fa', exp: 0.92, con: 0.34, sat: 1.0, vig: 0.6, shadow: [0.008, -0.008, 0.04], hi: [0.008, 0.004, 0.0], rays: 1.0, fog: 0.18, fogCol: '#cbb8e4', warm: 0.5, spill: 1, bloom: 0.35, thr: 0.9 },
};
function lightingOf(realm) {
  return Object.assign({ fogCol: realm.fog, fx: 0.72, fxBloom: 0.55 }, LIGHTING[realm.id] || LIGHTING.verdant);
}

const REALMS = [
  {
    id: 'verdant', name: 'Lantern Grove', element: 'nature', decor: 'spirit',
    sky: ['#1e2a4a', '#4a5f8a', '#e7b98a'], sun: '#ffe2b0', sunPos: [0.78, 0.22], showSun: true,
    hills: ['#3f6b6a', '#2b4d55', '#1b3340'], fog: '#b9d8c8',
    top: '#7fd39a', topDark: '#3f9a74', rock: '#5a787c', rockDark: '#3f5c64',
    ambient: 'lantern', tint: '#ffcf7a',
    boss: { name: 'Old Mossback', title: 'Warden of the Lanterns' },
  },
  {
    id: 'ember', name: 'Pyre Steppes', element: 'fire', decor: 'spirit',
    sky: ['#1a0a14', '#6b1f2a', '#e8743a'], sun: '#ffd08a', sunPos: [0.3, 0.34], glowTop: true,
    hills: ['#7a2a2a', '#4d1a22', '#2a0e16'], fog: '#ff7a4a',
    top: '#b85438', topDark: '#873624', rock: '#7c463c', rockDark: '#592e2a',
    ambient: 'ember', tint: '#ff8a3d',
    boss: { name: 'The Ash Matron', title: 'Mother of Cinders' },
  },
  {
    id: 'reef', name: 'Sunken Shrine', element: 'water', decor: 'spirit',
    sky: ['#06243a', '#13587a', '#5fc1c9'], sun: '#dffcff', sunPos: [0.7, 0.16],
    hills: ['#2a7f8f', '#175a6d', '#0c3a4d'], fog: '#9ce6e6',
    top: '#9ee8d8', topDark: '#4fb8aa', rock: '#3a7e8f', rockDark: '#265c6e',
    ambient: 'bubble', tint: '#7cc8ff',
    boss: { name: 'Brinejaw', title: 'Keeper of the Drowned Bells' },
  },
  {
    id: 'frost', name: 'Howling Tundra', element: 'frost', decor: 'spirit',
    sky: ['#141c3a', '#3d5a96', '#b9d4f0'], sun: '#ffffff', sunPos: [0.68, 0.18], clouds: true,
    hills: ['#9fbadb', '#6b8cb8', '#405f8c'], fog: '#dde9ff',
    top: '#eef6ff', topDark: '#a9c8e8', rock: '#6c84ab', rockDark: '#4d648c',
    ambient: 'snow', tint: '#9fe6ff',
    boss: { name: 'Wintermaw', title: 'The White Hunger' },
  },
  {
    id: 'storm', name: 'Thunder Roost', element: 'lightning', decor: 'spirit',
    sky: ['#0c0d22', '#262a5c', '#5a4f96'], sun: '#d7d2ff', sunPos: [0.32, 0.14], flashes: true,
    hills: ['#3d3f7a', '#282a55', '#181938'], fog: '#8078c4',
    top: '#9a8fe8', topDark: '#6158b8', rock: '#585699', rockDark: '#3f3d78',
    ambient: 'rain', tint: '#fff27a',
    boss: { name: 'Skyrender', title: 'Lord of the Roost' },
  },
  {
    id: 'mire', name: 'Blight Fen', element: 'venom', decor: 'spirit',
    sky: ['#12180f', '#3a4a22', '#8fa04a'], sun: '#e9ff9e', sunPos: [0.3, 0.22],
    hills: ['#4a5f2a', '#30421c', '#1c2a10'], fog: '#b8d070',
    top: '#94c44a', topDark: '#5f8f28', rock: '#5e6b46', rockDark: '#424e30',
    ambient: 'spore', tint: '#a6e35b',
    boss: { name: 'Rotmother', title: 'Queen of the Fen' },
  },
  {
    id: 'void', name: 'The Hollow Dark', element: 'void', decor: 'spirit',
    sky: ['#030208', '#160a2a', '#3a1a5c'], sun: '#e0b8ff', sunPos: [0.62, 0.26], glowTop: true,
    hills: ['#26163f', '#180e2c', '#0d0718'], fog: '#4f2580',
    top: '#c49bff', topDark: '#7a48cc', rock: '#5a4288', rockDark: '#3e2c66',
    ambient: 'mote', tint: '#c08bff',
    boss: { name: 'The Pale Shepherd', title: 'Herder of Lost Souls' },
  },
  {
    id: 'caverns', name: 'Glimmer Deeps', element: 'crystal', decor: 'spirit',
    sky: ['#06141f', '#0f3a4a', '#2f7f88'], sun: '#c9fff7', sunPos: [0.7, 0.2],
    hills: ['#225f6a', '#16414c', '#0b2a32'], fog: '#6fd6cc',
    top: '#a8f5ec', topDark: '#52c2b6', rock: '#3c7885', rockDark: '#275866',
    ambient: 'shard', tint: '#9ff0e8',
    boss: { name: 'The Gem Colossus', title: 'Heart of the Deeps' },
  },
  {
    id: 'dunes', name: 'Bone Dunes', element: 'sand', decor: 'spirit',
    sky: ['#3a1e3a', '#c46a4a', '#f6c27a'], sun: '#fff2c8', sunPos: [0.66, 0.24], showSun: true,
    hills: ['#c98a5a', '#9a6040', '#6a3e2a'], fog: '#f2c890',
    top: '#ecc88a', topDark: '#c89a58', rock: '#b58050', rockDark: '#875a36',
    ambient: 'grit', tint: '#f2c46b',
    boss: { name: 'Ossuan', title: 'The Buried King' },
  },
  {
    id: 'citadel', name: 'Sky Sanctum', element: 'light', decor: 'spirit',
    sky: ['#1c1446', '#6a4aa8', '#f0b8c8'], sun: '#fff3d6', sunPos: [0.5, 0.26], showSun: true, sunAlpha: 0.7, glowTop: true,
    hills: ['#9a86c8', '#6f5c9e', '#4a3a72'], fog: '#f4d8ff',
    top: '#fff0d0', topDark: '#e2c08a', rock: '#9482bd', rockDark: '#6b5b96',
    ambient: 'glimmer', tint: '#fff3b0',
    boss: { name: 'The Eclipse Sovereign', title: 'Last Light of the Spirits' },
  },
];
// the first seven realms keep the difficulty curve they launched with
const CLASSIC_STAGES = 56;
const STAGES_PER_REALM = 8;
const TOTAL_STAGES = REALMS.length * STAGES_PER_REALM;

/* arena layouts: [x, top y, width, motion?, opts?]. Widths are multiples of the 40-unit tile.
   The first island is where the hero spawns. None of them is a wide centre slab with matching pads
   either side: no island is wider than 440, none is mirror-symmetric, and each spreads over at
   least three heights. Every island can be reached from the spawn with a jump and a double jump
   (gaps up to 300 across, rises up to 230), and anything overhanging another island sits at least
   240 above it, so there is always room to stand and fight beneath. */
const ARENAS = [
  { name: 'Cliffside Steps', isl: [[320, 720, 400], [720, 640, 280], [1060, 560, 280], [1390, 470, 240], [400, 460, 200]] },   // a stair climbing to the right, a ledge over the start
  { name: 'Scatterfall', isl: [[620, 700, 280], [220, 640, 200], [980, 740, 240], [1330, 660, 240], [420, 440, 200], [1060, 450, 200], [780, 440, 120]] },   // seven small stones at scattered heights
  { name: 'Twin Towers', isl: [[300, 720, 320], [1200, 690, 320], [760, 780, 240], [300, 470, 240], [1250, 440, 200], [560, 580, 160], [960, 560, 160]] },   // two stacked columns over a low valley stone
  { name: 'Overhang', isl: [[400, 720, 320], [980, 740, 360], [700, 470, 440], [160, 560, 160], [1300, 560, 200], [1260, 320, 160]] },   // a long high shelf roofing two low stones
  { name: 'Zigzag', isl: [[260, 700, 280], [600, 590, 240], [920, 720, 280], [1240, 600, 240], [1460, 470, 160], [860, 400, 200]] },   // a chain that dips and climbs
  { name: 'Crescent', isl: [[480, 720, 400], [880, 740, 240], [1180, 670, 200], [1400, 560, 200], [1120, 420, 160], [1360, 310, 160], [140, 590, 160]] },   // an arc curling up the right side
  { name: 'Offset Bridges', isl: [[480, 700, 440], [1100, 570, 440], [1440, 720, 160], [760, 440, 200], [340, 460, 200]] },   // two long thin bridges at different heights
  { name: 'Drifting Reef', isl: [[700, 710, 360], [1180, 660, 240, { ax: 40, ay: 0, speed: 0.6, phase: 0 }], [400, 600, 200, { ax: 0, ay: 50, speed: 0.8, phase: 1 }], [860, 470, 200, { ax: 40, ay: 0, speed: 0.5, phase: 2 }], [1440, 520, 160]] },   // stones that sway and bob
  { name: 'Lopsided Cliff', isl: [[360, 700, 440, null, { rows: 4 }], [320, 460, 200], [700, 560, 160], [940, 740, 200], [1180, 640, 200], [1420, 720, 200], [1360, 430, 160]] },   // a heavy cliff on the left, loose stones on the right
  { name: 'Falling Roots', isl: [[620, 720, 400], [1160, 770, 240, { ax: 50, ay: 0, speed: 0.5, phase: 0 }], [240, 580, 240], [920, 500, 200], [1420, 560, 160], [600, 380, 160]] },   // a root raft drifts off the low end
  { name: 'Descent', isl: [[1180, 720, 400], [780, 640, 280], [440, 560, 280], [160, 430, 160], [1040, 450, 200], [1460, 560, 160]] },   // steps falling away to the right
  { name: 'Pillars', isl: [[800, 700, 320], [420, 640, 200, null, { rows: 4 }], [1180, 600, 200, null, { rows: 4 }], [1450, 700, 160], [160, 720, 160], [620, 420, 160], [980, 380, 160]] },   // stone pillars of different heights
];
// arenas a twist can't use (Tight trims every island, so it skips the ones that are already small)
const TWIST_ARENA_SKIP = { tight: ['Scatterfall', 'Pillars', 'Zigzag', 'Crescent', 'Twin Towers'] };

/* Twists (special rules for a fight). Rift floors use them; campaign stages are
   classic fights, with their variety coming from arenas and foe mixes. */
const TWISTS = {
  none:    { name: 'Plain Rite', desc: 'A straight fight.', icon: 'swords' },
  swarm:   { name: 'Hollow Swarm', desc: 'More foes, each a little frailer.', icon: 'skull' },
  elite:   { name: 'Elite', desc: 'One foe is an Elite Hollow: bigger, tougher and glowing.', icon: 'crown' },
  gale:    { name: 'Spirit Gale', desc: 'Gusts sweep the arena every few seconds. Watch the arrows.', icon: 'cyclone' },
  lowgrav: { name: 'Weightless Veil', desc: 'Everyone floats: higher jumps, longer flights.', icon: 'antigrav' },
  drift:   { name: 'Drifting Shrines', desc: 'The side islands move.', icon: 'map' },
  frenzy:  { name: 'Blood Frenzy', desc: 'Foes move and attack faster.', icon: 'burst' },
  night:   { name: 'Lanterns Out', desc: 'The lanterns go dark: only the area around you is lit.', icon: 'moondisc' },
  tight:   { name: 'Narrow Path', desc: 'Every island is narrower.', icon: 'crush' },
};
function stageTwist() { return 'none'; }   // campaign stages have no twists

// apply an arena-shaping twist to a layout (returns a new layout)
function twistArena(a, twist) {
  if (twist === 'drift') return { name: a.name, isl: a.isl.map((d, i) => i === 0 || d[3] ? d : [d[0], d[1], d[2], { ax: i % 2 ? 90 : 0, ay: i % 2 ? 0 : 50, speed: 0.55 + i * 0.08, phase: i * 1.7 }]) };
  if (twist === 'tight') return { name: a.name, isl: a.isl.map(d => [d[0], d[1], Math.max(200, Math.round(d[2] * 0.72 / 40) * 40), d[3]]) };
  return a;
}
// the boss altar: two big broken floor stones (room for a Great Spirit) with ledges off-balance above
/* Online duels: mirror-symmetric arenas (fair for both sides), still built from stones rather
   than one wide slab. Island 0 is the host's spawn (left), island 1 the guest's (right). */
const DUEL_ARENAS = [
  { name: 'Twin Cliffs', isl: [[420, 720, 400], [1180, 720, 400], [800, 600, 200], [180, 470, 200], [1420, 470, 200], [560, 430, 200], [1040, 430, 200]] },
  { name: 'Sky Steps', isl: [[300, 700, 320], [1300, 700, 320], [600, 600, 200], [1000, 600, 200], [800, 400, 200], [270, 440, 200], [1330, 440, 200]] },
  { name: 'Broken Bridge', isl: [[470, 700, 400], [1130, 700, 400], [800, 560, 240], [170, 560, 200], [1430, 560, 200], [560, 400, 200], [1040, 400, 200]] },
];
const BOSS_ARENA = { name: 'Broken Altar', isl: [[560, 705, 440], [1040, 720, 440], [1440, 560, 200], [190, 560, 200], [1100, 470, 160], [480, 460, 160]] };

/* The Hollow Host. Every foe has one rule that changes how you fight it:
   grunt   Husk            hunts in packs and pounces; when a Husk falls, the rest near it Frenzy
   caster  Lantern Hexer   never shoots: it curses the ground under you with sigils that erupt
   brute   Grave Ox        stone fists stop it flinching until Broken (then they fall off); its overhead slam sends a shockwave along the island
   stalker Veil Shade      invisible while it stalks; a red glint gives its lunge away
   warden  Mirror Bulwark  its shield throws your shots back, and it bashes you toward the edge
   shaman  Soul Binder     soul-links two packmates (it takes half their pain) and raises the fallen
   mite    Rift Mite       rushes in and lights a fuse; hit it away and it blows up its own side
   flyer   Skyfang         hovers out of reach and dives along a telegraphed line; knock it down
   reaver  Chain Reaver    hooks you along a locked line, reels you in and flings you at the drop; zips across gaps
   toller  Tollkeeper      its bell's ring silences your spells if it catches you on the ground; strike the bell from behind */
const ENEMY_TYPES = {
  // the Hollow Host. Every role has one rule that changes how you fight it (see FOE_RULES).
  grunt:   { hp: 0.9, dmg: 1, cd: 1, scale: 1, weight: 1, speed: 270, label: 'Husk' },
  caster:  { hp: 0.74, dmg: 1.1, cd: 0.9, scale: 0.95, weight: 0.85, speed: 230, label: 'Lantern Hexer' },
  brute:   { hp: 2.0, dmg: 1.4, cd: 1.3, scale: 1.3, weight: 2.4, speed: 175, label: 'Grave Ox' },
  stalker: { hp: 0.78, dmg: 1.15, cd: 0.95, scale: 0.92, weight: 0.8, speed: 330, label: 'Veil Shade' },
  warden:  { hp: 1.5, dmg: 0.92, cd: 1.2, scale: 1.12, weight: 1.6, speed: 190, label: 'Mirror Bulwark' },
  shaman:  { hp: 0.95, dmg: 0.8, cd: 1.1, scale: 0.98, weight: 0.85, speed: 220, label: 'Soul Binder' },
  mite:    { hp: 0.34, dmg: 1, cd: 1, scale: 0.62, weight: 0.55, speed: 335, label: 'Rift Mite' },
  flyer:   { hp: 0.58, dmg: 1, cd: 1, scale: 0.86, weight: 0.7, speed: 295, label: 'Skyfang' },
  reaver:  { hp: 1.0, dmg: 1.05, cd: 1, scale: 1.08, weight: 1.15, speed: 250, label: 'Chain Reaver' },
  toller:  { hp: 1.35, dmg: 0.95, cd: 1.1, scale: 1.12, weight: 1.7, speed: 180, label: 'Tollkeeper' },
  boss:    { hp: 1, dmg: 1, cd: 1.25, scale: 1.75, weight: 3.2, speed: 200, label: 'Great Spirit' },
  rival:   { hp: 1, dmg: 1, cd: 1, scale: 1.05, weight: 1, speed: 380, label: 'Rival Tamer' },   // Arena opponent: built like a player
};
// shown once, the first time each new role takes the field
const FOE_TIPS = {
  grunt: 'Hunts in packs. When one dies the rest go into a Frenzy',
  caster: 'Curses the ground under you. Move off the glowing sigil',
  brute: 'Its stone fists shrug off flinching. Jump its shockwave, Break the fists off',
  stalker: 'Invisible until it strikes. Watch for the red glint, then Ward',
  warden: 'Its mirror shield throws shots back. Get behind it',
  shaman: 'Soul-links its pack and takes their pain. Kill it first',
  mite: 'Lights its fuse up close. Hit it away and it blows up its friends',
  flyer: 'Dives from the sky. Sidestep the red line, then knock it down',
  reaver: 'Its hook reels you in and flings you at the drop. Step off the red line, Ward it, or Step to slip free',
  toller: 'Its bell silences your spells. Jump the ring, and strike the bell on its back',
};
// the one rule per role, as shown on the bestiary sheet
const FOE_RULES = {
  grunt: 'Pack Frenzy', caster: 'Hex Sigils', brute: 'Stone Fists + Shockwave', stalker: 'Veil',
  warden: 'Mirror Shield + Bash', shaman: 'Soul Link + Raise', mite: 'Fuse', flyer: 'Dive', reaver: 'Chain Hook', toller: 'Toll + Silence',
};

/* Stage goals. Every campaign stage has one; the stage card and the HUD show it. */
const GOALS = {
  purge:   { name: 'Purge', desc: 'Defeat every wave of Hollows.', icon: 'swords' },
  beacons: { name: 'Ignite the Beacons', desc: 'Leap across the floating islands to light Spirit Beacons. Each lit beacon unleashes a Sanctum Pulse that blasts and breaks nearby Hollows.', icon: 'sun' },
  shrine:  { name: 'Hold the Shrine', desc: 'Stand in the shrine circle to purify it. Foes keep coming, and a foe standing inside it slows the purifying down.', icon: 'halo' },
  survive: { name: 'Onslaught', desc: 'Hold out until the timer runs down. The rift keeps pouring out foes.', icon: 'clock' },
  hunt:    { name: 'Hunt', desc: 'Track down the Champion. Its pack scatters when it falls.', icon: 'target' },
  boss:    { name: 'Great Spirit', desc: 'Defeat the realm\'s Great Spirit. It changes as it weakens.', icon: 'crown' },
};
// the goal of each stage in a realm (index = stage): rich variety of Beacon Relays, Shrines, Hunts, Onslaughts & Bosses
function stageGoal(r, s) {
  if (s === STAGES_PER_REALM - 1) return 'boss';
  const plan = r === 0 ? ['purge', 'beacons', 'shrine', 'hunt', 'beacons', 'survive', 'shrine']
    : ['beacons', 'shrine', 'hunt', 'beacons', 'survive', 'purge', r % 2 ? 'hunt' : 'shrine'];
  return plan[s];
}
const CHAMPION_NAMES = {
  grunt: ['Gnashfang', 'the Hollow Captain'], brute: ['Gravehorn', 'the Unmoving'], caster: ['Hexwhisper', 'the Far Voice'],
  stalker: ['Nightfang', 'the Unseen'], warden: ['Ironveil', 'the Wall'], shaman: ['Old Smoke', 'the Mender'],
  mite: ['Tick', 'the Lit Fuse'], flyer: ['Galeclaw', 'the Stooping Wind'],
  reaver: ['Gallowmaw', 'the Hanging Chain'], toller: ['Old Bronze', 'the Last Toll'],
};

/* stat curve shared by campaign and endless; d runs 0..1 (and past 1 in endless) */
function enemyStats(type, d) {
  const t = ENEMY_TYPES[type];
  const regular = type !== 'boss' && type !== 'brute';
  return {
    hp: Math.round(37 * (1 + d * 2.55) * t.hp * (type === 'boss' ? 1.3 : 0.8) * (regular ? 1.08 : 1)),
    dmgMul: (0.68 + d * 1.18) * t.dmg * (type === 'caster' || type === 'brute' ? 0.75 : 1) * (regular ? 1.08 : 1),
    cdMul: lerp(1.32, 0.8, Math.min(d, 1.2)) * t.cd * 0.86,
    think: lerp(0.26, 0.09, Math.min(d, 1.3)) * 0.85,
    aimErr: lerp(0.15, 0.04, Math.min(d, 1.1)),
    windupMul: lerp(2.35, 1.32, Math.min(d, 1.2)),
  };
}

function rollType(rng, r, s) {
  const opts = ['grunt', 'grunt', 'grunt'];
  if (s >= 2 || r >= 1) opts.push('mite');
  if (s >= 1 || r >= 1) opts.push('caster');
  if (r >= 1) opts.push('flyer');
  if (r >= 3) opts.push('mite', 'flyer');
  if (s >= 3 || r >= 1) opts.push('brute');
  if (s >= 4 || r >= 1) opts.push('stalker');
  if (r >= 2 || (r >= 1 && s >= 2)) opts.push('warden');
  if (r >= 2) opts.push('caster', 'brute', 'shaman');
  if (r >= 4) opts.push('stalker', 'warden');
  if (r >= 2 || (r >= 1 && s >= 3)) opts.push('reaver');
  if (r >= 3) opts.push('toller', 'reaver');
  if (r >= 5) opts.push('toller');
  return opts[Math.floor(rng() * opts.length)];
}

function rollElement(rng, realm, mixChance) {
  if (rng() < mixChance) return pick(Object.keys(AFFINITY));
  return rng() < 0.8 ? realm.element : 'none';
}

// no wave fields more than two foes of the same element (three Void users at once was brutal)
const SAME_ELEMENT_CAP = 2;
function capElements(wave) {
  const seen = {};
  for (const spec of wave) {
    if (spec.element === 'none' || spec.type === 'boss') continue;
    seen[spec.element] = (seen[spec.element] || 0) + 1;
    if (seen[spec.element] > SAME_ELEMENT_CAP) spec.element = 'none';
  }
  return wave;
}

// Stormspire (lightning brutes) and the Void Rift (ranged void orbs) stack up badly:
// one brute and one caster per wave at most there, and one fewer foe overall.
// Everywhere: one Shaman and one Bulwark per wave (two shield-wall foes behind one healer is a slog).
const TOUGH_REALMS = { lightning: 1, void: 1 };
function capRoles(wave, realm) {
  let brutes = 0, casters = 0, shamans = 0, wardens = 0, flyers = 0, mites = 0, reavers = 0, tollers = 0;
  const tough = TOUGH_REALMS[realm.element];
  for (const spec of wave) {
    if (spec.type === 'shaman' && (++shamans > 1 || wave.length < 2)) spec.type = 'caster';
    if (spec.type === 'warden' && ++wardens > 1) spec.type = 'grunt';
    if (spec.type === 'flyer' && ++flyers > 2) spec.type = 'grunt';
    if (spec.type === 'reaver' && ++reavers > 1) spec.type = 'grunt';
    if (spec.type === 'toller' && ++tollers > 1) spec.type = 'grunt';
    if (spec.type === 'mite' && ++mites > 2) spec.type = 'grunt';
    if (spec.champion && spec.type === 'mite') spec.type = 'grunt';
    if (tough && spec.type === 'brute' && ++brutes > 1) spec.type = 'grunt';
    if (tough && spec.type === 'caster' && ++casters > 1) spec.type = 'grunt';
  }
  return wave;
}

// hand-tuned stages that played far harder than their neighbours
// d: difficulty override, noBrutes: brutes become regular warriors
const STAGE_EASE = {
  '6-5': { d: 0.88, noBrutes: true },   // Void Rift 7-6
};
// Great Spirit tuning, measured with a headless boss benchmark (a bot with chapter-appropriate
// upgrades fights each boss several times). Each boss's element kit hits very differently, so a
// single curve left Stormspire's boss far too punishing and the last chapters' bosses toothless.
// dmg scales the boss's hits, hp its health; the aim is a steady climb to the final boss.
const BOSS_TUNE = {
  0: { dmg: 1.05, hp: 1.1 },    // Old Mossback
  1: { dmg: 0.45, hp: 0.7 },     // The Ash Matron: burn stacked up and the fight dragged
  2: { dmg: 0.9, hp: 1.0 },     // Brinejaw
  3: { dmg: 0.75, hp: 0.95 },   // Wintermaw
  4: { dmg: 0.4, hp: 0.7 },    // Skyrender: hit far harder than anything near it
  5: { dmg: 0.7, hp: 0.9 },     // Rotmother
  6: { dmg: 0.8, hp: 0.6 },     // The Pale Shepherd: fights ran long (its pull throws you off a lot)
  7: { dmg: 1.25, hp: 0.7 },    // The Gem Colossus: fights ran long
  8: { dmg: 2.0, hp: 1.3 },     // Ossuan: barely threatening
  9: { dmg: 1.45, hp: 1.35 },    // The Eclipse Sovereign: the finale should be the hardest fight
};
// whole chapters that played far harder than intended: lower difficulty, softer and fewer foes, a lighter boss
const CHAPTER_EASE = {
  9: { d: -0.14, hp: 0.78, dmg: 0.78, foes: -1, boss: 0.8 },   // Radiant Citadel (chapter 10)
};

/* Campaign stage: deterministic arena, a goal, and the foes that serve it.
   purge   waves fought in order
   hunt    a pack, then the Champion with its guard; the stage ends when the Champion falls
   shrine  a circle to stand in while foes keep arriving (pool + cap)
   survive a timer to outlast while foes keep arriving, faster as it runs down
   boss    an escort, then the Great Spirit, who fights in three phases
   Every stage has a par time; beating it earns the third star (Onslaught: a purify target). */
function buildStage(r, s) {
  const realm = REALMS[r];
  const g = r * STAGES_PER_REALM + s;
  const ease = STAGE_EASE[r + '-' + s];
  // from Crystal Caverns on, each chapter starts and ends a little harder than the last
  const late = Math.max(0, r - 7) * 0.06;
  const ce = CHAPTER_EASE[r] || null;
  const d = ease && ease.d != null ? ease.d : (r < 7 ? g / (CLASSIC_STAGES - 1) : lerp(0.72 + late, 0.92 + late * 0.7, s / (STAGES_PER_REALM - 1))) + (ce ? ce.d : 0);
  const rng = mulberry32(9137 + g * 7919);
  const mix = r === 6 ? 0.3 : 0;   // the Void Rift mixes in other elements
  const goal = stageGoal(r, s);
  const waves = [];
  if (goal === 'boss') {
    waves.push([0, 1].map(() => ({ type: 'grunt', element: rollElement(rng, realm, mix), d })));
    waves.push([{ type: 'boss', element: realm.element, d, boss: realm.boss, phases: true, hpMul: (6 + Math.min(r, 5) * 1.1) * 0.95 * 1.05 * (r >= 4 && r <= 7 ? 0.9 : 1) * (ce ? ce.boss : 1) * (BOSS_TUNE[r] ? BOSS_TUNE[r].hp : 1), dmgBoost: BOSS_TUNE[r] ? BOSS_TUNE[r].dmg : 1 }]);   // all bosses +5%; Stormspire..Crystal Caverns bosses -10%; then per-boss tuning
    return { realm: r, stage: s, arena: BOSS_ARENA, waves, d, boss: true, twist: 'none', goal, bonus: { kind: 'time', par: 110 + r * 6 } };
  }
  const twist = stageTwist(r, s);
  let ai = (g * 3 + r) % ARENAS.length;
  while ((TWIST_ARENA_SKIP[twist] || []).includes(ARENAS[ai].name) || (twist === 'drift' && ARENAS[ai].name === 'Drifting Reef')) ai = (ai + 1) % ARENAS.length;
  // shrine and beacon stages need multiple islands away from where the hero lands
  if (goal === 'shrine' || goal === 'beacons') while (ARENAS[ai].isl.length < 3) ai = (ai + 1) % ARENAS.length;
  const arena = twistArena(ARENAS[ai], twist);
  const tier = Math.max(0, r - 4);   // from Toxic Mire on, foes get sturdier and hit harder chapter by chapter
  const foe = () => ({ type: ease && ease.noBrutes ? rollType(rng, r, s).replace('brute', 'grunt') : rollType(rng, r, s), element: rollElement(rng, realm, mix), d, hpMul: (1 + tier * 0.08) * (ce ? ce.hp : 1), dmgBoost: (1 + tier * 0.06) * (ce ? ce.dmg : 1) });
  const base = { realm: r, stage: s, arena, d, boss: false, twist, goal };

  if (goal === 'shrine' || goal === 'survive' || goal === 'beacons') {
    // a pool the rift draws from; never more than `cap` alive at once
    const pool = Array.from({ length: 12 }, foe);
    capRoles(pool, realm);
    const cap = Math.min(4, 2 + Math.floor((r + s / 4) / 3)) + (ce ? Math.min(0, ce.foes) : 0);
    if (goal === 'shrine') return Object.assign(base, { waves: [], pool, cap, need: 15 + Math.min(r, 8), bonus: { kind: 'time', par: Math.round(45 + Math.min(r, 8) * 3) } });
    if (goal === 'beacons') {
      const need = 4 + Math.min(3, Math.floor(r / 3));
      return Object.assign(base, { waves: [], pool, cap, need, bonus: { kind: 'time', par: Math.round(34 + need * 7) } });
    }
    const time = Math.min(56, 36 + r * 2);
    return Object.assign(base, { waves: [], pool, cap, time, bonus: { kind: 'kills', n: Math.round(time / 3.6) + Math.min(r, 6) } });
  }

  // purge and hunt: at most three waves of at most three foes; individual foes carry the difficulty
  const total = Math.max(r || s ? 3 : 2, Math.min(TOUGH_REALMS[realm.element] ? 8 : 9, 2 + Math.floor(s * 0.7) + Math.floor(Math.min(r, 5) * 0.8)) + (ce ? ce.foes : 0));
  if (goal === 'hunt') {
    // a scouting pack, then the Champion: an Elite of a role the realm has unlocked, with an affix from realm 3 on
    const pack = Array.from({ length: Math.max(2, Math.min(3, total - 3)) }, foe);
    const roles = ['brute', 'stalker', 'warden', 'caster', 'flyer', 'reaver', 'toller', 'grunt'].filter(t => r >= 1 || t === 'brute' || t === 'grunt');
    const ct = roles[(r + s) % roles.length], [cn, ctl] = CHAMPION_NAMES[ct];
    const champ = Object.assign(foe(), { type: ct, element: realm.element, elite: true, champion: true, hpMul: ((ct === 'brute' ? 1.9 : 2.6) + Math.min(r, 6) * 0.12) * (ce ? ce.hp : 1),
      boss: { name: cn, title: ctl.toUpperCase() } });
    if (r >= 2 && typeof AFFIX_IDS !== 'undefined') champ.affix = AFFIX_IDS[(r * 3 + s) % AFFIX_IDS.length];
    const guard = Array.from({ length: Math.min(2, total - pack.length) }, foe);
    waves.push(capRoles(capElements(pack), realm), capRoles(capElements([champ, ...guard]), realm));
    return Object.assign(base, { waves, bonus: { kind: 'time', par: 40 + (pack.length + guard.length) * 9 } });
  }
  const nW = Math.min(3, Math.ceil(total / 3));
  for (let w = 0; w < nW; w++) {
    const n = Math.floor(total / nW) + (w < total % nW ? 1 : 0);
    const wave = [];
    const extra = twist === 'swarm' ? 1 + (w < 2 ? 1 : 0) : 0;      // Swarm: one or two more per wave, each frailer
    for (let i = 0; i < n + extra; i++) { const sp = foe(); if (twist === 'swarm') sp.hpMul *= 0.62; wave.push(sp); }
    if (twist === 'frenzy') for (const sp of wave) { sp.speedMul = 1.28; sp.cdMul = 0.78; }
    waves.push(capRoles(capElements(wave), realm));
  }
  // Elite: the last wave's first foe becomes a big glowing brute
  if (twist === 'elite') { const last = waves[waves.length - 1]; last[0] = Object.assign(last[0], { type: 'brute', elite: true, hpMul: (last[0].hpMul || 1) * 2.1, element: realm.element }); }
  return Object.assign(base, { waves, bonus: { kind: 'time', par: 22 + total * 8 } });
}

/* Endless: infinite waves; realm (and arena) rotates every 10 kills, champions every 8th wave. */
function endlessWave(kills, waveNo) {
  const d = Math.min(1.4, kills / 45);
  const r = Math.floor(kills / 10) % REALMS.length;
  const realm = REALMS[r];
  if (waveNo > 0 && waveNo % 8 === 0) {
    return { realm: r, d, wave: [{ type: 'boss', element: realm.element, d, boss: { name: 'Elder ' + realm.boss.name.split(' ').pop(), title: 'Spirit of the Long Night' }, hpMul: 6 + d * 5, scale: 1.5 }] };
  }
  const conc = kills < 4 ? 1 : kills < 14 ? 2 : 3;
  const n = 1 + Math.floor(Math.random() * conc);
  const wave = [];
  for (let i = 0; i < n; i++) wave.push({ type: rollType(Math.random, Math.min(4, 1 + Math.floor(kills / 8)), 3), element: rollElement(Math.random, realm, 0.25), d });
  // deep into a run some foes come with an elite affix (see rift.js)
  if (kills >= 20) for (const sp of wave) if (Math.random() < Math.min(0.4, (kills - 15) / 100)) sp.affix = pick(AFFIX_IDS);
  return { realm: r, d, wave: capRoles(capElements(wave), realm) };
}

function stageKey(r, s) { return r + '-' + s; }
function stageLabel(r, s) { return (r + 1) + '-' + (s + 1); }

// elements are bought with gems now; stages no longer award them
function elementUnlockedBy() { return null; }
