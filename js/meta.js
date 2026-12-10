'use strict';
/* =========================================================================
   Meta: the Rift's rogue tamers, its mid-bosses. Each is built like a player
   (three spirits, upgrades, the same energy / ward / dash rules) and scaled
   to the floor it guards.
   ========================================================================= */

const Meta = (() => {
  /* ------------------------------------------------------ rogue tamers */
  // Hollow-touched tamers who kept their bond: a title, a name, three spirits and the
  // upgrades a player at that depth would have.
  const ROGUE_TITLE = ['Rogue Tamer', 'Oathbreaker', 'Hollow Warden', 'Masked Duelist', 'Rift Stalker', 'Ashen Pilgrim'];
  const ROGUE_NAME = ['Vesk', 'Maru', 'Ilse', 'Doran', 'Kaito', 'Sefa', 'Orrin', 'Tamsin', 'Yuro', 'Brannoch', 'Liesl', 'Corvin', 'Nadja', 'Ebbe'];
  const BODIES = ['#948fa3', '#3d3553', '#c2394f', '#3f8a5c', '#6f85dc', '#d9714f'];   // rival skins, from the shop's spirit palettes
  function statsFrom(up) {
    return {
      hp: Math.round((120 + up.vitality * 20) * 1.2), dmgMul: 1 + up.might * 0.1, armor: 1 - up.ward * 0.06, cdMul: 1 - up.focus * 0.06,
      speedMul: 1 + up.swift * 0.06, jumpMul: 1 + up.swift * 0.03, knockMul: 1 - up.anchor * 0.08,
    };
  }
  function makeRogue(floor) {
    const frac = clamp(0.15 + floor / 30, 0, 1);
    const d = clamp(0.45 + floor * 0.06, 0.45, 1.5);
    const up = {};
    for (const u of UPGRADES) up[u.id] = clamp(Math.round(u.max * frac * rand(0.8, 1.1)), 0, u.max);
    const pool = ELEMENTS.slice();
    const loadout = [];
    while (loadout.length < 3 && pool.length) loadout.push(pool.splice(randi(0, pool.length - 1), 1)[0].id);
    return {
      name: pick(ROGUE_NAME), title: pick(ROGUE_TITLE), loadout, element: loadout[0], d,
      upgrades: up, stats: statsFrom(up), body: pick(BODIES), hat: null,
    };
  }

  return { makeRogue };
})();
