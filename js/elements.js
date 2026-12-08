'use strict';
/* =========================================================================
   Spirits. Each one is a spirit beast you bond with. Its identity lives here
   (name, colours, bond price); its kit (a basic chain, two spells and an
   Unleash) is written in js/kits_*.js, which fills in .moves and .blurb.
   ========================================================================= */

const ELEMENTS = [
  { id: 'wind', name: 'Gryphon', color: '#bdf3e4', deep: '#2fb58f', price: 0, blurb: '', moves: [] },
  { id: 'fire', name: 'Phoenix', color: '#ffb347', deep: '#ff5a1f', price: 60, blurb: '', moves: [] },
  { id: 'water', name: 'Kraken', color: '#7cc8ff', deep: '#2f7fe0', price: 90, blurb: '', moves: [] },
  { id: 'earth', name: 'Behemoth', color: '#e0b98f', deep: '#8a5a33', price: 130, blurb: '', moves: [] },
  { id: 'frost', name: 'Frost Wolf', color: '#c9f2ff', deep: '#4fb6e0', price: 170, blurb: '', moves: [] },
  { id: 'lightning', name: 'Thunderbird', color: '#fff27a', deep: '#a77bff', price: 220, blurb: '', moves: [] },
  { id: 'nature', name: 'Stag', color: '#9ae66e', deep: '#3f9b3a', price: 270, blurb: '', moves: [] },
  { id: 'steel', name: 'Mantis', color: '#cfd6e0', deep: '#6d7a8c', price: 320, blurb: '', moves: [] },
  { id: 'venom', name: 'Viper', color: '#a6e35b', deep: '#4f8a23', price: 380, blurb: '', moves: [] },
  { id: 'arcane', name: 'Kitsune', color: '#ff8ad8', deep: '#b0369a', price: 520, blurb: '', moves: [] },
  { id: 'void', name: 'Raven', color: '#c08bff', deep: '#6a35d0', price: 450, blurb: '', moves: [] },
  { id: 'light', name: 'Sun Lion', color: '#fff3b0', deep: '#f2b41c', price: 600, blurb: '', moves: [] },
  { id: 'crystal', name: 'Tortoise', color: '#9ff0e8', deep: '#2fb0a8', price: 680, blurb: '', moves: [] },
  { id: 'gravity', name: 'Sky Whale', color: '#b9a6ff', deep: '#5b45c9', price: 760, blurb: '', moves: [] },
  { id: 'echo', name: 'Bat', color: '#ffc6a8', deep: '#e0734a', price: 840, blurb: '', moves: [] },
  { id: 'dragon', name: 'Dragon', color: '#ffcf5a', deep: '#e0532d', price: 1500, blurb: '', moves: [] },
  { id: 'sand', name: 'Scorpion', color: '#f2d28b', deep: '#c2902f', price: 110, blurb: '', moves: [] },
  { id: 'smoke', name: 'Chameleon', color: '#c9c3d8', deep: '#5d566e', price: 290, blurb: '', moves: [] },
  { id: 'spirit', name: 'Moth', color: '#b8f5ff', deep: '#4aa9c9', price: 350, blurb: '', moves: [] },
  { id: 'crimson', name: 'Bloodhound', color: '#ff6f86', deep: '#a3173a', price: 400, blurb: '', moves: [] },
  { id: 'moon', name: 'Moon Hare', color: '#dfe1ff', deep: '#6b6fd6', price: 580, blurb: '', moves: [] },
  { id: 'slime', name: 'Frog', color: '#8dfc9a', deep: '#1f9e5a', price: 360, blurb: '', moves: [] },
  { id: 'shadow', name: 'Panther', color: '#9b8cc4', deep: '#2b2140', price: 620, blurb: '', moves: [] },
  { id: 'midas', name: 'Scarab', color: '#ffd34d', deep: '#b07a10', price: 900, blurb: '', moves: [] },
  { id: 'time', name: 'Owl', color: '#ffe9a8', deep: '#8a6a2a', price: 1150, blurb: '', moves: [] },
];
const ELEMENT_BY_ID = Object.fromEntries(ELEMENTS.map(e => [e.id, e]));

/* plain brawlers and basic enemy strikes */
// listed cheapest first everywhere (codex, loadout picker)
// event exclusives sit after the gem-priced elements
ELEMENTS.sort((a, b) => (a.event ? 1e6 + a.tokenPrice : a.price) - (b.event ? 1e6 + b.tokenPrice : b.price));

const NEUTRAL = { id: 'none', name: 'Brawler', color: '#ece6da', deep: '#9a9184' };
const ENEMY_PUNCH = {
  id: 'punch', name: 'Strike', type: 'melee', kind: 'melee', pose: 'punch', icon: 'fist',
  cd: 1.0, windup: 0.1, active: 0.1, recover: 0.2, reach: 62, radius: 28, dmg: 9, knock: 430, lift: 0.3,
};
const ENEMY_ROCK = {
  id: 'rock', name: 'Rock Toss', type: 'ranged', kind: 'projectile', pose: 'cast', icon: 'boulder',
  cd: 2.2, windup: 0.15, active: 0.05, recover: 0.2, speed: 820, grav: 1100, radius: 13, dmg: 9, knock: 380, lift: 0.3, style: 'rock',
};

/* enemy affinities: damage multiplier for each incoming element */
const AFFINITY = {
  none:      { weak: [], resist: [] },
  nature:    { weak: ['fire', 'void'], resist: ['water', 'nature', 'earth'] },
  fire:      { weak: ['water', 'earth'], resist: ['fire', 'nature', 'wind'] },
  frost:     { weak: ['fire', 'earth'], resist: ['frost', 'water'] },
  lightning: { weak: ['earth', 'nature'], resist: ['lightning', 'water', 'wind'] },
  void:      { weak: ['light', 'arcane'], resist: ['void', 'wind', 'frost'] },
  water:     { weak: ['lightning', 'nature'], resist: ['water', 'fire', 'frost'] },
  venom:     { weak: ['fire', 'arcane'], resist: ['venom', 'nature', 'water'] },
  crystal:   { weak: ['earth', 'midas', 'echo'], resist: ['crystal', 'light', 'frost'] },
  sand:      { weak: ['water', 'wind'], resist: ['sand', 'fire', 'lightning'] },
  light:     { weak: ['void', 'shadow'], resist: ['light', 'arcane', 'fire'] },
};
/* curse chains: one spirit lays a curse (or a mark) on a foe, then its partner
   cashes it in. a: spirit(s) that lay the curse; b: the spirit that cashes it in. */
const COMBOS = [
  { id: 'shatter', name: 'Shatter', a: ['frost', 'midas'], b: 'earth', mul: 2, clear: 'freeze',
    desc: 'Frostbite a foe with the Frost Wolf (or gild it with the Scarab), then smash it with the Behemoth for double damage.', when: (st, el) => el === 'earth' && st.freeze > 0 },
  { id: 'overload', name: 'Overload', a: ['water'], b: 'lightning', mul: 1.6,
    desc: 'Drench foes with the Kraken and every Thunderbird hit deals +60%.', when: (st, el) => el === 'lightning' && st.soak > 0 },
  { id: 'wildfire', name: 'Wildfire', a: ['nature'], b: 'fire', mul: 1.5,
    desc: 'Foes bound by the Stag go up in flames: Phoenix deals +50%.', when: (st, el) => el === 'fire' && st.root > 0 },
  { id: 'ignite', name: 'Ignite', a: ['venom'], b: 'fire', mul: 1.5,
    desc: 'Blighted foes catch fire easily: Phoenix deals +50%.', when: (st, el) => el === 'fire' && st.poison > 0 },
  { id: 'firestorm', name: 'Firestorm', a: ['fire', 'dragon'], b: 'wind', mul: 1.4, knock: 1.3,
    desc: 'The Gryphon fans the flames: scorched foes take +40% and fly further.', when: (st, el) => el === 'wind' && st.burn > 0 },
  { id: 'resonate', name: 'Resonate', a: ['lightning', 'echo'], b: 'steel', mul: 1.5,
    desc: 'Foes jolted by the Thunderbird or the Bat ring like a bell: Mantis deals +50%.', when: (st, el) => el === 'steel' && st.shock > 0 },
  { id: 'starfall', name: 'Starfall', a: ['gravity', 'wind'], b: 'arcane', mul: 1.5,
    desc: 'Foes floating or flung by the Sky Whale are easy targets: Kitsune deals +50%.', when: (st, el, t) => el === 'arcane' && t && (!t.root.grounded || t.mode !== 'active') },
  { id: 'prismatic', name: 'Prismatic', a: ['crystal'], b: 'light', mul: 1.6,
    desc: 'The Tortoise leaves foes glinting: Sun Lion refracts through them for +60%.', when: (st, el) => el === 'light' && st.glint > 0 },
  { id: 'eclipse', name: 'Eclipse', a: ['light', 'arcane'], b: 'void', mul: 1.6,
    desc: 'Foes dazzled by the Sun Lion are swallowed by the Raven: +60%.', when: (st, el) => el === 'void' && st.dazzle > 0 },
  { id: 'singularity', name: 'Singularity', a: ['void', 'spirit', 'shadow'], b: 'gravity', mul: 1.6,
    desc: 'Foes drained by the Raven or the Moth collapse under the Sky Whale: +60%.', when: (st, el) => el === 'gravity' && st.drain > 0 },
  { id: 'inferno', name: 'Inferno', a: ['fire'], b: 'dragon', mul: 1.5,
    desc: 'Scorched foes feed the Dragon: every Dragon hit deals +50%.', when: (st, el) => el === 'dragon' && st.burn > 0 },
  { id: 'thunderwing', name: 'Thunderwing', a: ['lightning', 'echo', 'steel'], b: 'dragon', mul: 1.5,
    desc: 'Jolted foes cannot dodge the Dragon: +50%.', when: (st, el) => el === 'dragon' && st.shock > 0 },
  { id: 'mudslide', name: 'Mudslide', a: ['water'], b: 'sand', mul: 1.5,
    desc: 'Drenched foes turn to mud: every Scorpion hit deals +50%.', when: (st, el) => el === 'sand' && st.soak > 0 },
  { id: 'smokescreen', name: 'Smokescreen', a: ['light', 'arcane'], b: 'smoke', mul: 1.6,
    desc: 'Foes dazzled by the Sun Lion or the Kitsune never see Chameleon coming: +60%.', when: (st, el) => el === 'smoke' && (st.dazzle > 0 || st.confuse > 0) },
  { id: 'haunt', name: 'Haunt', a: ['moon', 'sand', 'frost', 'slime', 'time'], b: 'spirit', mul: 1.5,
    desc: 'Slowed or chilled foes are haunted: Moth deals +50%.', when: (st, el) => el === 'spirit' && (st.chill > 0 || st.sink > 0) },
  { id: 'bloodlust', name: 'Bloodlust', a: ['nature', 'sand'], b: 'crimson', mul: 1.5,
    desc: 'Bound or sinking foes cannot escape the lash: Bloodhound deals +50%.', when: (st, el) => el === 'crimson' && (st.root > 0 || st.sink > 0) },
  { id: 'bloodmoon', name: 'Blood Moon', a: ['crimson', 'venom'], b: 'moon', mul: 1.5,
    desc: 'Blighted or bleeding foes fall under the Moon Hare: +50%.', when: (st, el) => el === 'moon' && st.poison > 0 },
  { id: 'landslide', name: 'Landslide', a: ['sand', 'smoke', 'slime', 'time'], b: 'earth', mul: 1.4,
    desc: 'Slowed foes cannot dodge the rockfall: Behemoth deals +40%.', when: (st, el) => el === 'earth' && (st.chill > 0 || st.sink > 0) },
  { id: 'frostbite', name: 'Frostbite', a: ['frost', 'midas'], b: 'crystal', mul: 1.5, clear: 'freeze',
    desc: 'Frozen foes crystallise and crack: Tortoise deals +50%.', when: (st, el) => el === 'crystal' && st.freeze > 0 },
  { id: 'sticky', name: 'Sticky Situation', a: ['nature', 'sand'], b: 'slime', mul: 1.5,
    desc: 'Bound foes cannot wriggle free of the goo: Frog deals +50%.', when: (st, el) => el === 'slime' && (st.root > 0 || st.sink > 0) },
  { id: 'ambush', name: 'Ambush', a: ['smoke', 'shadow'], b: 'shadow', mul: 1.6,
    desc: 'Confused or terrified foes never see the claw coming: Panther deals +60%.', when: (st, el) => el === 'shadow' && (st.confuse > 0 || st.fear > 0) },
  { id: 'goldrush', name: 'Gold Rush', a: ['crystal', 'light'], b: 'midas', mul: 1.5,
    desc: 'Glinting or dazzled foes are worth their weight in gold: Scarab deals +50%.', when: (st, el) => el === 'midas' && (st.glint > 0 || st.dazzle > 0) },
  { id: 'paradox', name: 'Paradox', a: ['echo'], b: 'time', mul: 1.5,
    desc: 'Jolted foes are stuck between moments: Owl deals +50%.', when: (st, el) => el === 'time' && st.shock > 0 },
];
// hitting with these elements leaves a short mark that their combo partner cashes in
const COMBO_MARKS = { crystal: 'glint', spirit: 'drain', shadow: 'drain', light: 'dazzle', arcane: 'dazzle', void: 'drain' };

const WEAK_MUL = 1.6;
const RESIST_MUL = 0.55;

function affinityMul(enemyEl, atkEl) {
  const a = AFFINITY[enemyEl] || AFFINITY.none;
  if (a.weak.includes(atkEl)) return WEAK_MUL;
  if (a.resist.includes(atkEl)) return RESIST_MUL;
  return 1;
}

const AURA = {
  none: '#e6e1d6', dragon: '#ffcf5a', crystal: '#9ff0e8', gravity: '#b9a6ff', echo: '#ffc6a8', steel: '#cfd6e0', venom: '#a6e35b', arcane: '#ff8ad8', wind: '#bdf3e4', fire: '#ff8a3d', water: '#7cc8ff', earth: '#e0b98f',
  frost: '#9fe6ff', lightning: '#fff27a', nature: '#9ae66e', void: '#c08bff', light: '#fff3b0',
};

for (const e of ELEMENTS) if (!AURA[e.id]) AURA[e.id] = e.color;

function elementOf(id) { return ELEMENT_BY_ID[id] || NEUTRAL; }

/* 24x24 spirit beast emblems. currentColor so they tint with CSS. */
const ICON_PATHS = {   // one emblem per spirit beast (keyed by the kit's id)
  wind: '<path d="M4 20c0-7 3.5-12.5 9.5-13.5l1.5-3 1 3.2c2.6.6 4.6 2.4 5.5 4.8l-4 1.2c.4 1.3.2 2.6-.6 3.6L13.5 14c-1.5 1.5-2.2 3.5-2 6z" fill="currentColor"/><circle cx="15.2" cy="9.6" r="1.1" fill="rgba(0,0,0,.4)"/><path d="M7 12c1.5-1 3-1.4 4.5-1.3" stroke="rgba(0,0,0,.35)" stroke-width="1.4" fill="none" stroke-linecap="round"/>',
  fire: '<path d="M12 6.5a2 2 0 1 1 0 .1zM12 9c1.2 0 2 1 2 2.6V16l2.2 5.5L12 19l-4.2 2.5L10 16v-4.4C10 10 10.8 9 12 9z" fill="currentColor"/><path d="M10.5 11C8 10.5 5.5 8 4.5 3.5c2 2 4 2.3 4.5 1 .5 2 1.4 3.4 2.5 4.2zM13.5 11c2.5-.5 5-3 6-7.5-2 2-4 2.3-4.5 1-.5 2-1.4 3.4-2.5 4.2z" fill="currentColor"/>',
  water: '<path d="M12 2c3 2.4 4.6 5.3 4.6 8.6V13H7.4v-2.4C7.4 7.3 9 4.4 12 2z" fill="currentColor"/><circle cx="12" cy="9.6" r="1.6" fill="rgba(0,0,0,.4)"/><path d="M8 13c-.5 3-2.5 4.5-4 6.5M10.2 13c0 3.5-.8 6-2 8.5M13.8 13c0 3.5.8 6 2 8.5M16 13c.5 3 2.5 4.5 4 6.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  earth: '<path d="M6.5 8.5h11l-.8 7.5c-.3 3-2.4 5.5-4.7 5.5s-4.4-2.5-4.7-5.5z" fill="currentColor"/><path d="M6.5 9C4 8.5 2.5 6.5 2.5 3.5c1.2 1.8 2.8 2.6 4.8 2.6M17.5 9c2.5-.5 4-2.5 4-5.5-1.2 1.8-2.8 2.6-4.8 2.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2"/><circle cx="9.6" cy="12.4" r="1.1" fill="rgba(0,0,0,.4)"/><circle cx="14.4" cy="12.4" r="1.1" fill="rgba(0,0,0,.4)"/><ellipse cx="12" cy="18" rx="2.6" ry="1.6" fill="rgba(0,0,0,.4)"/>',
  frost: '<path d="M5 21.5c.5-5 1.5-8.5 3.5-11L8 4.5l3 3.2c1.8-.6 3.4-.6 4.6.2l4.9-4.4-1.3 5.6c.3 1.5-.2 3-1.4 4l-3.2 2.4c-1.6 1.2-2.4 3.3-2.3 6z" fill="currentColor"/><circle cx="14.3" cy="9.6" r="1" fill="rgba(0,0,0,.4)"/><path d="M3 4l1 1M4.5 2l.3 1.4M2 6.5l1.4.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"/>',
  lightning: '<path d="M12 4.5a1.8 1.8 0 1 1 0 .1z" fill="currentColor"/><path d="M11 7.5h3l-1.4 4.5h2.6L11 21.5l1.2-6.5H9.6z" fill="currentColor"/><path d="M10.4 9.5C7 9.5 4 7 2.5 3c2.2 1.6 4.4 2 6 1.3M13.8 9.5c3.4 0 6.4-2.5 7.9-6.5-2.2 1.6-4.4 2-6 1.3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.1"/>',
  nature: '<path d="M9.2 11.5h5.6l-.6 5.6c-.2 2.4-1 4.2-2.2 4.4-1.2-.2-2-2-2.2-4.4z" fill="currentColor"/><path d="M9.5 11.5C7 10 5.5 7.5 5.5 4.5M5.5 7.5 3 6M7.2 9.4 5 10M14.5 11.5c2.5-1.5 4-4 4-7M18.5 7.5 21 6M16.8 9.4 19 10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9"/><path d="M9 12.5 6.5 11.5M15 12.5l2.5-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6"/>',
  void: '<path d="M2 13.5 8 9.5l3 1.5 1.5-3.5c1.5-1 3.4-1 4.6.3l3.4-.6-2.4 2.4c0 3.6-2.4 6.6-6.1 7.4l-2.5 4.5-.6-4.4-3.9 2 1.3-3.6z" fill="currentColor"/><circle cx="15.8" cy="9.2" r=".9" fill="rgba(0,0,0,.4)"/>',
  light: '<path d="M12 1.5l1.8 2.6 3-1 .4 3.2 3.1 1-1.5 2.8 1.9 2.4-2.9 1.4.4 3.2-3.2-.2-1.2 3-2.3-2.2-2.3 2.2-1.2-3-3.2.2.4-3.2-2.9-1.4 1.9-2.4L4 7.3l3.1-1 .4-3.2 3 1z" fill="currentColor" opacity=".55"/><circle cx="12" cy="12" r="5.2" fill="currentColor"/><circle cx="10.2" cy="11" r=".9" fill="rgba(0,0,0,.4)"/><circle cx="13.8" cy="11" r=".9" fill="rgba(0,0,0,.4)"/><path d="M11 13.8h2l-1 1.1z" fill="rgba(0,0,0,.4)"/>',
  steel: '<path d="M7 5.5h10l-5 7.5z" fill="currentColor"/><circle cx="8.8" cy="6.6" r="1.4" fill="rgba(0,0,0,.4)"/><circle cx="15.2" cy="6.6" r="1.4" fill="rgba(0,0,0,.4)"/><path d="M11 13h2v8.5h-2z" fill="currentColor"/><path d="M11 14.5 6 12.5 3.5 16.5l2-.6M13 14.5l5-2 2.5 4-2-.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9"/>',
  venom: '<path d="M6 21.5c-1.5-3.5 1-6 4.5-6.5 3-.4 4.2-2 3.6-4.2l-1.2-1.6c-1.3-.4-2.4-1.6-2.4-3.1 0-2.2 2-3.6 4.5-3.6 3 0 5 2 5 4.8 0 1.2-.5 2.3-1.3 3.1.9 4-1.1 7.4-5.5 8.3-2.8.6-4.2 1.4-3.4 2.8z" fill="currentColor"/><circle cx="16" cy="5.6" r="1" fill="rgba(0,0,0,.4)"/><path d="M11 6.5l-1.5 1.8M12.4 7.6l-1 1.8" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>',
  arcane: '<path d="M3 20c1-3 3-5 5.5-5.5M2 15.5c2-1 4-1 6 .3M3.5 10.5c2 .2 3.6 1.2 4.6 2.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" opacity=".7"/><path d="M8 4l3.3 4h3.4L18 4l1 7.5-6 8.5-6-8.5z" fill="currentColor"/><circle cx="11" cy="12" r="1" fill="rgba(0,0,0,.4)"/><circle cx="15" cy="12" r="1" fill="rgba(0,0,0,.4)"/><path d="M13 16.6l-.7 1h1.4z" fill="rgba(0,0,0,.4)"/>',
  crystal: '<path d="M4 15.5c0-4.5 3.6-8 8-8s8 3.5 8 8z" fill="currentColor"/><path d="M8 15.5l1.6-4.2 2.4-1.8 2.4 1.8 1.6 4.2M9.6 11.3 6.5 12.5M14.4 11.3l3.1 1.2" stroke="rgba(0,0,0,.35)" stroke-width="1.4" fill="none" stroke-linecap="round"/><path d="M20 15.5h1.2a1.8 1.8 0 0 0 0-3.6H19.5" fill="currentColor"/><path d="M6 15.5v3M10 15.5v3M14 15.5v3M18 15.5v3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.4"/>',
  gravity: '<path d="M2.5 12.5c0-3.5 3.5-5.5 8-5.5 4 0 7 1.8 8.6 4.6l2.9-3.1-.4 4.4 1.9 2.6-3.8-.5c-1.8 2.8-5 4.5-9 4.5-4.6 0-8.2-2.8-8.2-7z" fill="currentColor"/><circle cx="6.8" cy="11.2" r="1" fill="rgba(0,0,0,.4)"/><path d="M4 14.5c2.5 1.3 6 1.5 9 .5" stroke="rgba(0,0,0,.35)" stroke-width="1.4" fill="none" stroke-linecap="round"/><path d="M10 4.5l-.5-2M12.5 4.6l.5-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"/>',
  echo: '<path d="M12 8.5l1-1.8.5 1.8a3 3 0 0 1 1.5 2.6l3-2.6 5 1.5c-2.5.8-3.4 2.4-3 4.5-1.6-1.2-3-1.2-4.2.3-.6-1.4-1.6-2-2.8-2s-2.2.6-2.8 2c-1.2-1.5-2.6-1.5-4.2-.3.4-2.1-.5-3.7-3-4.5l5-1.5 3 2.6a3 3 0 0 1 1.5-2.6l.5-1.8z" fill="currentColor"/><circle cx="11" cy="10.6" r=".6" fill="rgba(0,0,0,.4)"/><circle cx="13" cy="10.6" r=".6" fill="rgba(0,0,0,.4)"/>',
  dragon: '<path d="M3 13c2.5-1 4-3.5 4.5-6.5 1.5 1.8 2.6 2.4 4.5 2.3 2.4 0 4.5-1.5 6-3.8.4 2.6 0 5-1.3 7l3.3 1.5-3.8 1.4c-1.4 3.6-4.7 6.1-8.7 6.1-2.3 0-3.9-.6-5.5-1.8l2.7-.9z" fill="currentColor"/><circle cx="15.2" cy="11.2" r="1.2" fill="rgba(0,0,0,.4)"/>',
  sand: '<ellipse cx="12" cy="15" rx="3.2" ry="4.5" fill="currentColor"/><path d="M12 10.5c0-3 .6-5.5 2.6-6.8 1.6-1 3.4-.3 3.6 1.4l-1.8.9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2"/><path d="M9.5 13 5 10.5l-1.5-3M5 10.5 3 11.5M14.5 13l4.5-2.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"/><path d="M9 16H5.5M9 18.5l-3 1.5M15 16h3.5M15 18.5l3 1.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"/>',
  smoke: '<path d="M3 11.5c0-2.6 2.1-4.5 5-4.5 3.5 0 6.5 1.6 8 4.5.6 1.2.5 2.6-.4 3.6l-1.6-.6c.5 2.4 2.3 3 3.6 2.2 1.3-.8 1.3-2.7-.2-3.2" fill="currentColor"/><path d="M3 11.5c0 1.8 1.6 3.4 4 3.6l6 .4" fill="currentColor"/><circle cx="6.5" cy="10" r="1.6" fill="rgba(0,0,0,.4)"/><path d="M2 19h20M8 15.5 7 19M12 15.7 13 19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"/>',
  spirit: '<path d="M12 7.5c1 0 1.6 1 1.6 2.5v8c0 1.6-.7 3-1.6 3s-1.6-1.4-1.6-3v-8c0-1.5.6-2.5 1.6-2.5z" fill="currentColor"/><path d="M10.4 10C7 6 3 5.5 2 8c-.8 2.2 1.6 4.6 5.2 4.8-2.6 1.6-3.2 4.2-1.6 5.4 1.5 1.1 3.6-.6 4.8-3.6zM13.6 10C17 6 21 5.5 22 8c.8 2.2-1.6 4.6-5.2 4.8 2.6 1.6 3.2 4.2 1.6 5.4-1.5 1.1-3.6-.6-4.8-3.6z" fill="currentColor" opacity=".8"/><path d="M11.4 7.6 9.5 3.5M12.6 7.6l1.9-4.1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.4"/>',
  crimson: '<path d="M6 7c1.6-2.4 4.4-3.5 7.2-3.2 2.5.3 4.4 2 5.4 4.2l2.9 2.4-.5 2.6c-1 .9-2.4 1.1-3.6.6-.8 3.4-3.3 5.9-6.4 6.9L10 21.5l-2.5-3.2C5 16 4.6 10.5 6 7z" fill="currentColor"/><path d="M8.5 6.5C6 7.5 5 10.5 6 14.5c1.6-1 2.6-3.5 2.5-8z" fill="rgba(0,0,0,.3)"/><circle cx="14.6" cy="8.4" r="1" fill="rgba(0,0,0,.4)"/><circle cx="20.6" cy="10.8" r="1" fill="rgba(0,0,0,.4)"/>',
  moon: '<path d="M17.5 3.5a8.5 8.5 0 1 0 3 14.5A7 7 0 0 1 17.5 3.5z" fill="currentColor" opacity=".45"/><path d="M8.5 13c-1.5-1.5-2.5-5-2-9 1.5.8 2.6 3.6 3.3 7.2.2-3.8 1-6.6 2.4-7.5.6 3.6-.1 7.5-1.7 9.6 2 .8 3.2 2.7 3.2 4.7 0 2.6-2 4.5-4.6 4.5S4.5 20.6 4.5 18c0-2.3 1.6-4.3 4-5z" fill="currentColor"/><circle cx="7.8" cy="16.8" r=".9" fill="rgba(0,0,0,.4)"/>',
  tempo: '<path d="M3 15.5c1.2-3.6 3.5-6 6.4-6.6.8-1.6 2.4-2.6 4.1-2.4 1.4.2 2.4 1.1 2.8 2.4l2.2.9-2.1.9c-.2 4-3 7.2-7.2 7.8L5.5 22l1.3-4.7z" fill="currentColor"/><circle cx="13.4" cy="8.6" r=".9" fill="rgba(0,0,0,.4)"/><path d="M18.5 2.5v5.5" stroke="currentColor" stroke-width="1.6"/><ellipse cx="17.3" cy="8.2" rx="1.6" ry="1.2" fill="currentColor"/><path d="M18.5 2.5l3 1" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  slime: '<path d="M4 18c-1 0-1.5-1-.8-1.8L5 14c-.4-3.6 2.8-6.6 7-6.6s7.4 3 7 6.6l1.8 2.2c.7.8.2 1.8-.8 1.8z" fill="currentColor"/><circle cx="7.8" cy="7.8" r="2.8" fill="currentColor"/><circle cx="16.2" cy="7.8" r="2.8" fill="currentColor"/><circle cx="7.8" cy="7.6" r="1.2" fill="rgba(0,0,0,.4)"/><circle cx="16.2" cy="7.6" r="1.2" fill="rgba(0,0,0,.4)"/><path d="M8 13.6c2.6 1.2 5.4 1.2 8 0" stroke="rgba(0,0,0,.35)" stroke-width="1.4" fill="none" stroke-linecap="round"/>',
  shadow: '<path d="M5 4.5l3.5 3a8 8 0 0 1 7 0l3.5-3 .5 6.5c.4 4.6-2.8 9.5-7.5 9.5S4.1 15.6 4.5 11z" fill="currentColor"/><path d="M8 11.5l2.4.8M16 11.5l-2.4.8" stroke="rgba(255,255,255,.85)" stroke-width="1.6" stroke-linecap="round"/><path d="M10.6 15.2h2.8L12 16.8z" fill="rgba(0,0,0,.4)"/>',
  midas: '<circle cx="12" cy="4.5" r="2.6" fill="currentColor" opacity=".7"/><path d="M12 8.5c3.6 0 6 3 6 6.6 0 3.6-2.6 6.4-6 6.4s-6-2.8-6-6.4c0-3.6 2.4-6.6 6-6.6z" fill="currentColor"/><path d="M12 11v10.5M7.5 12.5 4 10.5M16.5 12.5l3.5-2M6.5 16H3M17.5 16H21M7.5 19.5l-2.5 2M16.5 19.5l2.5 2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="M12 11v10.5" stroke="rgba(0,0,0,.35)" stroke-width="1.4" fill="none" stroke-linecap="round"/>',
  time: '<path d="M5 5l3 2.5a8 8 0 0 1 8 0L19 5l.5 8c0 4.6-3.4 8.5-7.5 8.5S4.5 17.6 4.5 13z" fill="currentColor"/><circle cx="9" cy="12" r="3" fill="rgba(0,0,0,.35)"/><circle cx="15" cy="12" r="3" fill="rgba(0,0,0,.35)"/><path d="M15 10.4V12l1.2.8" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" fill="none"/><circle cx="9" cy="12" r="1.1" fill="currentColor"/><path d="M11.2 15.2h1.6L12 16.6z" fill="rgba(0,0,0,.4)"/>',
  rubber: '<path d="M12 3c3.8 0 6.5 2.8 6.5 6.4 0 2-.8 3.6-2 4.6H7.5c-1.2-1-2-2.6-2-4.6C5.5 5.8 8.2 3 12 3z" fill="currentColor"/><circle cx="9.6" cy="10" r="1.1" fill="rgba(0,0,0,.4)"/><circle cx="14.4" cy="10" r="1.1" fill="rgba(0,0,0,.4)"/><path d="M7.5 14c-1 2.5-3.5 3-4.5 1.5M10 14.5c0 3-1 5.5-3 6.2-1.2.4-2-.8-1-1.6M14 14.5c0 3 1 5.5 3 6.2 1.2.4 2-.8 1-1.6M16.5 14c1 2.5 3.5 3 4.5 1.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"/>',
  joker: '<path d="M7 9.5 6.5 4l3.3 2.5a7 7 0 0 1 4.4 0L17.5 4 17 9.5c1 1.2 1.5 2.6 1.5 4.2 0 4.2-2.9 7.8-6.5 7.8s-6.5-3.6-6.5-7.8c0-1.6.5-3 1.5-4.2z" fill="currentColor"/><path d="M18 11.5c1.6-.4 2.6-2 2.4-3.8l-.3-2.2c-.2-1.2-1.8-1.2-2 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2"/><circle cx="9.8" cy="11.4" r=".9" fill="rgba(0,0,0,.4)"/><circle cx="14.2" cy="11.4" r=".9" fill="rgba(0,0,0,.4)"/><circle cx="12" cy="17.6" r="2" fill="rgba(0,0,0,.3)"/>',
  puppet: '<path d="M12 1v7" stroke="currentColor" stroke-width="1.3"/><circle cx="12" cy="10" r="2.4" fill="currentColor"/><ellipse cx="12" cy="15.5" rx="3.4" ry="4" fill="currentColor"/><path d="M9.8 11.5 5.5 9 3.5 11M9.5 13.5 4.5 13l-1.5 3M9.5 15.5l-4 2.5L5 21.5M10 17.5l-2.5 3.5M14.2 11.5 18.5 9l2 2M14.5 13.5l5-.5 1.5 3M14.5 15.5l4 2.5.5 3.5M14 17.5l2.5 3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.4"/>',
  gadget: '<path d="M3 15c0-4 3.2-7 7.5-7 3 0 5.3 1.4 6.5 3.6l2.5-5.6 1.5 1-2.2 6.8c.2.4.2.8.2 1.2 0 3.6-3.4 6.5-8.2 6.5S3 18.6 3 15z" fill="currentColor"/><circle cx="9.5" cy="14.5" r="2.6" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="1.6" stroke-dasharray="1.4 1.1"/><path d="M5 19l-1.5 2.5M9 20.5l-.5 2M13.5 20.2l.8 2.1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6"/>',
  glitch: '<g fill="currentColor"><rect x="15" y="3" width="5" height="4"/><rect x="11" y="5" width="4" height="4" opacity=".85"/><rect x="7" y="8" width="4" height="4"/><rect x="9" y="12" width="4" height="4" opacity=".85"/><rect x="13" y="14" width="4" height="4"/><rect x="9" y="18" width="4" height="3.5" opacity=".7"/><rect x="5" y="18" width="4" height="2.5" opacity=".5"/></g><rect x="17.5" y="4" width="1.4" height="1.4" fill="rgba(0,0,0,.4)"/>',
  none: '<path d="M7 10.5V7a1.5 1.5 0 0 1 3 0v3M10 10V5.5a1.5 1.5 0 0 1 3 0V10M13 10V6.5a1.5 1.5 0 0 1 3 0v5M7 10.5a1.5 1.5 0 0 0-3 0V13a7 7 0 0 0 7 7h1a6 6 0 0 0 6-6v-2.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
};

function elementIcon(id, cls = '') {
  return `<svg class="eicon ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICON_PATHS[id] || ICON_PATHS.none}</svg>`;
}

/* canvas copies of the emblems for things drawn in-world */
const IconCanvas = (() => {
  const cache = new Map();
  function sprite(id, color) {
    const key = id + color;
    if (cache.has(key)) return cache.get(key);
    const c = document.createElement('canvas');
    c.width = c.height = 48;
    const img = new Image();
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="48" height="48">${(ICON_PATHS[id] || ICON_PATHS.none).replace(/currentColor/g, color)}</svg>`;
    img.onload = () => c.getContext('2d').drawImage(img, 0, 0, 48, 48);
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    cache.set(key, c);
    return c;
  }
  return { sprite };
})();
