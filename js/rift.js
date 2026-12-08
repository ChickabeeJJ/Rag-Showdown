'use strict';
/* =========================================================================
   The Rift: a run of floors that only gets deeper. Each floor is a short
   fight in a random realm; clearing it offers three relics (pick one), and
   relics stack for the rest of the run. Every 5th floor holds a rogue tamer
   (a fighter built like you) and every 10th a Great Spirit.

   Also here: elite affixes, which Rift floors, late Endless waves and late
   campaign stages put on their toughest foes.
   ========================================================================= */

// mods: the numbers game.js reads during a Rift run (all 1 / 0 when no relic)
const RIFT_BASE_MODS = {
  basicDmg: 1, spellDmg: 1, energyGain: 1, costMul: 1, steps: 0, parryWin: 1,
  brkMul: 1, purifyHeal: 0, bondGain: 1, flowKeep: 1, lifesteal: 0, thorns: 0, spiritTime: 1,
  weaveT: 1, weaveMul: 1.25, hpMul: 1, dmgMul: 1, speedMul: 1, stepCd: 1, gemMul: 1, brokenMul: 1,
};

// rarity sets how often a relic is offered: common 6, rare 3, mythic 1
const RELICS = [
  { id: 'keen', name: 'Keen Talon', rarity: 'common', icon: 'sword', desc: 'Basic attacks deal +20% damage', mod: m => { m.basicDmg *= 1.2; } },
  { id: 'spellfire', name: 'Spellfire Coal', rarity: 'common', icon: 'fireball', desc: 'Spells deal +20% damage', mod: m => { m.spellDmg *= 1.2; } },
  { id: 'well', name: 'Deep Well', rarity: 'common', icon: 'water', desc: 'Basic hits give +35% Spirit Energy', mod: m => { m.energyGain *= 1.35; } },
  { id: 'thrift', name: 'Thrifty Sigil', rarity: 'common', icon: 'prism', desc: 'Spells cost 20% less energy', mod: m => { m.costMul *= 0.8; } },
  { id: 'echo', name: 'Echo Feather', rarity: 'rare', icon: 'wing', desc: '+1 Spirit Step charge', mod: m => { m.steps += 1; } },
  { id: 'mirror', name: 'Mirror Scale', rarity: 'rare', icon: 'ward', desc: 'Perfect Ward and Perfect Step windows +60%', mod: m => { m.parryWin *= 1.6; } },
  { id: 'sealbreaker', name: 'Sealbreaker', rarity: 'common', icon: 'crush', desc: 'Fill Break gauges 35% faster', mod: m => { m.brkMul *= 1.35; } },
  { id: 'cleansing', name: 'Cleansing Bell', rarity: 'rare', icon: 'heal', desc: 'Purifying a foe heals 8% max health', mod: m => { m.purifyHeal += 0.08; } },
  { id: 'kindred', name: 'Kindred Knot', rarity: 'common', icon: 'star', desc: 'Bond fills 35% faster', mod: m => { m.bondGain *= 1.35; } },
  { id: 'root', name: 'Hearty Root', rarity: 'common', icon: 'heart', desc: '+25% max health, and heal to full now', mod: m => { m.hpMul *= 1.25; }, now: 'healFull' },
  { id: 'gale', name: 'Gale Anklet', rarity: 'common', icon: 'wind', desc: '+12% move speed; Spirit Step recharges 25% faster', mod: m => { m.speedMul *= 1.12; m.stepCd *= 0.75; } },
  { id: 'flowstone', name: 'Flowstone', rarity: 'rare', icon: 'swirl', desc: 'Flow rank fades 45% slower and is kept better when hit', mod: m => { m.flowKeep *= 1.8; } },
  { id: 'fang', name: 'Vampire Fang', rarity: 'rare', icon: 'claw', desc: 'Heal 4% of the damage you deal', mod: m => { m.lifesteal += 0.04; } },
  { id: 'bramble', name: 'Bramble Ward', rarity: 'common', icon: 'vine', desc: 'Foes that hit your Ward take 14 damage back', mod: m => { m.thorns += 14; } },
  { id: 'moment', name: 'Moment Stone', rarity: 'rare', icon: 'clock', desc: 'Spirit Time after a Perfect Step lasts 60% longer', mod: m => { m.spiritTime *= 1.6; } },
  { id: 'loom', name: 'Loom Thread', rarity: 'rare', icon: 'swirl', desc: 'Weave lasts twice as long and Woven spells deal +45%', mod: m => { m.weaveT *= 2; m.weaveMul = Math.max(m.weaveMul, 1.45); } },
  { id: 'glass', name: 'Glass Fang', rarity: 'mythic', icon: 'burst', desc: '+40% damage, but -25% max health', mod: m => { m.dmgMul *= 1.4; m.hpMul *= 0.75; } },
  { id: 'gilded', name: 'Gilded Purse', rarity: 'common', icon: 'gem', desc: '+40% gems for the rest of the run', mod: m => { m.gemMul *= 1.4; } },
  { id: 'crescendo', name: 'Crescendo', rarity: 'mythic', icon: 'bolt', desc: 'Broken foes take +60% more damage from you', mod: m => { m.brokenMul *= 1.6; } },
];
const RELIC_BY_ID = Object.fromEntries(RELICS.map(r => [r.id, r]));
const RARITY_W = { common: 6, rare: 3, mythic: 1 };
const RARITY_COL = { common: '#cfd8e6', rare: '#7fd4ff', mythic: '#ffb84a' };

function riftMods(ids) {
  const m = Object.assign({}, RIFT_BASE_MODS);
  for (const id of ids) { const r = RELIC_BY_ID[id]; if (r) r.mod(m); }
  return m;
}
// three different relics; repeats are allowed (they stack) but rarer
function rollRelics(owned, n = 3) {
  const pool = RELICS.map(r => ({ r, w: RARITY_W[r.rarity] * (owned.includes(r.id) ? 0.35 : 1) }));
  const out = [];
  while (out.length < n && pool.length) {
    let x = Math.random() * pool.reduce((t, p) => t + p.w, 0), k = 0;
    while (k < pool.length - 1 && (x -= pool[k].w) > 0) k++;
    out.push(pool.splice(k, 1)[0].r.id);
  }
  return out;
}

/* ------------------------------------------------------------ affixes */
const AFFIXES = {
  warded:   { name: 'Warded',   col: '#8fd0ff', desc: 'a regenerating barrier' },
  swift:    { name: 'Swift',    col: '#9dffb0', desc: 'moves and attacks faster' },
  volatile: { name: 'Volatile', col: '#ff8a5c', desc: 'explodes when defeated' },
  vampiric: { name: 'Vampiric', col: '#ff6b81', desc: 'heals from the hits it lands' },
  enraged:  { name: 'Enraged',  col: '#ff4d4d', desc: 'grows stronger when hurt' },
};
const AFFIX_IDS = Object.keys(AFFIXES);

/* -------------------------------------------------------------- floors */
const RIFT_TWISTS = ['none', 'none', 'swarm', 'frenzy', 'lowgrav', 'night', 'gale', 'tight', 'drift'];
function riftFloor(floor, seed) {
  const rng = mulberry32(seed * 131 + floor * 7907);
  const r = (seed + floor - 1) % REALMS.length, realm = REALMS[r];
  const d = Math.min(1.6, 0.32 + floor * 0.075);
  const tough = 1 + Math.max(0, floor - 6) * 0.06;
  const affixChance = clamp((floor - 2) * 0.08, 0, 0.6);
  const affix = () => (rng() < affixChance ? AFFIX_IDS[Math.floor(rng() * AFFIX_IDS.length)] : null);
  const waves = [];
  if (floor % 10 === 0) {
    waves.push([0, 1].map(() => ({ type: 'grunt', element: rollElement(rng, realm, 0.2), d, affix: affix() })));
    waves.push([{ type: 'boss', element: realm.element, d, boss: realm.boss, hpMul: (5.5 + floor * 0.35) * tough }]);
    return { realm: r, arena: BOSS_ARENA, waves, d, boss: true, twist: 'none', floor };
  }
  if (floor % 5 === 0) {
    const rogue = Meta.makeRogue(floor);
    rogue.hpMul = 1.5 + floor * 0.05;
    waves.push([{ rogue }, { type: 'caster', element: rollElement(rng, realm, 0.2), d, hpMul: tough }]);
    return { realm: r, arena: ARENAS[Math.floor(rng() * ARENAS.length)], waves, d, boss: true, twist: 'none', floor, rogue: true };
  }
  const twist = floor < 3 ? 'none' : RIFT_TWISTS[Math.floor(rng() * RIFT_TWISTS.length)];
  let ai = Math.floor(rng() * ARENAS.length);
  while ((TWIST_ARENA_SKIP[twist] || []).includes(ARENAS[ai].name) || (twist === 'drift' && ARENAS[ai].name === 'Drifting Lanterns')) ai = (ai + 1) % ARENAS.length;
  const total = Math.min(10, 3 + Math.floor(floor * 0.55));
  const nW = Math.min(3, 1 + Math.floor(floor / 3));
  for (let w = 0; w < nW; w++) {
    const n = Math.floor(total / nW) + (w < total % nW ? 1 : 0);
    const wave = [];
    for (let i = 0; i < n + (twist === 'swarm' ? 1 : 0); i++) {
      wave.push({ type: rollType(rng, Math.min(9, 1 + floor), Math.min(7, floor)), element: rollElement(rng, realm, 0.25), d, hpMul: tough * (twist === 'swarm' ? 0.65 : 1), dmgBoost: 1 + Math.max(0, floor - 4) * 0.04, affix: affix() });
    }
    if (twist === 'frenzy') for (const sp of wave) { sp.speedMul = 1.25; sp.cdMul = 0.8; }
    waves.push(capRoles(capElements(wave), realm));
  }
  return { realm: r, arena: twistArena(ARENAS[ai], twist), waves, d, boss: false, twist, floor };
}
