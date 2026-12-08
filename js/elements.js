'use strict';
/* =========================================================================
   Elements. Each one is a fighting style: a main attack (melee or ranged)
   and two powers. Moves are data; js/combat.js knows how to run each kind.
   Order here is the order shown in menus.
   ========================================================================= */

const ELEMENTS = [
  {
    id: 'wind', name: 'Gryphon', color: '#bdf3e4', deep: '#2fb58f', price: 0,
    blurb: 'The Gryphon\'s sky spells: gusting palm strikes, an updraft that flings foes skyward and a cyclone that drags them off the islands.',
    moves: [
      { slot: 'main', id: 'gust_palm', name: 'Talon Gust', type: 'melee', icon: 'palm', kind: 'melee', pose: 'punch',
        desc: 'Quick palm strike that blasts foes back.', cd: 0.36, windup: 0.06, active: 0.1, recover: 0.12,
        reach: 66, radius: 30, dmg: 11, knock: 560, lift: 0.35 },
      { slot: 'p1', id: 'updraft', name: 'Skyward Wing', type: 'power', icon: 'updraft', kind: 'updraft', pose: 'raise',
        desc: 'Launch skyward on a whirlwind and fling nearby foes up.', cd: 5, windup: 0.04, active: 0.1, recover: 0.1,
        radius: 150, dmg: 10, knock: 760, lift: 1, selfJump: 1300 },
      { slot: 'p2', id: 'cyclone', name: 'Gryphon Gale', type: 'power', icon: 'tornado', kind: 'projectile', pose: 'cast',
        desc: 'Hurl a travelling tornado that drags foes along, then bursts.', cd: 8, windup: 0.16, active: 0.1, recover: 0.2,
        speed: 430, grav: 0, radius: 46, dmg: 5, tick: 0.14, pierce: true, ghost: true, life: 1.7, knock: 240, lift: 0.7, flat: true,
        endBlast: { r: 130, dmg: 12, knock: 760, lift: 0.8 }, style: 'cyclone' },
    ],
  },
  {
    id: 'fire', name: 'Phoenix', color: '#ffb347', deep: '#ff5a1f', price: 60,
    blurb: 'Pyromancy of the undying bird: fireballs, a blazing dash and pillars of flame that march across the ground. Its curse, Scorch, burns foes over time.',
    moves: [
      { slot: 'main', id: 'fireball', name: 'Phoenix Ember', type: 'ranged', icon: 'fireball', kind: 'projectile', pose: 'cast',
        desc: 'Throw a fireball that bursts and burns.', cd: 0.5, windup: 0.08, active: 0.05, recover: 0.16,
        speed: 950, grav: 500, radius: 14, dmg: 12, knock: 330, lift: 0.3, burn: { dps: 5, dur: 2.2 },
        explode: { r: 60, dmg: 5, knock: 260 }, style: 'fireball' },
      { slot: 'p1', id: 'flame_dash', name: 'Rebirth Dash', type: 'power', icon: 'dash', kind: 'dash', pose: 'dash',
        desc: 'Rocket forward in flames, scorching everything you pass.', cd: 4.5, windup: 0.04, active: 0.24, recover: 0.12,
        speed: 1350, dmg: 14, knock: 520, lift: 0.5, burn: { dps: 6, dur: 2.5 }, invuln: false, style: 'fire' },
      { slot: 'p2', id: 'pillars', name: 'Pyre Pillars', type: 'power', icon: 'pillars', kind: 'pillars', pose: 'heavy',
        desc: 'Four flame pillars burst from the ground one after another, marching forward.', cd: 8, windup: 0.2, active: 0.1, recover: 0.25,
        n: 4, gap: 120, delay: 0.13, radius: 58, dmg: 13, knock: 420, lift: 1.4, burn: { dps: 6, dur: 3 } },
    ],
  },
  {
    id: 'water', name: 'Kraken', color: '#7cc8ff', deep: '#2f7fe0', price: 90,
    blurb: 'Spells from the deep: bubble beams, a tidal wave that sweeps foes over the edge and a bubble shield. Its curse, Drench, leaves foes open to lightning.',
    moves: [
      { slot: 'main', id: 'water_whip', name: 'Brine Bubbles', type: 'ranged', icon: 'bubble', kind: 'projectile', pose: 'cast',
        desc: 'Fire a tight, focused stream of water bubbles toward your aim.', cd: 0.48, windup: 0.06, active: 0.05, recover: 0.14,
        speed: 520, grav: 0, radius: 11, dmg: 7, count: 3, spread: 0.018, knock: 210, lift: 0.12, soak: 2, life: 1.4, style: 'bubble' },
      { slot: 'p1', id: 'tidal_wave', name: 'Kraken Surge', type: 'power', icon: 'wave', kind: 'wave', pose: 'nova',
        desc: 'Send a wave rolling across the ground that sweeps foes away.', cd: 6, windup: 0.18, active: 0.1, recover: 0.2,
        speed: 720, height: 95, life: 1.2, dmg: 14, knock: 820, lift: 0.4, soak: 4, style: 'water' },
      { slot: 'p2', id: 'bubble', name: 'Ink Shell', type: 'power', icon: 'bubble', kind: 'shield', pose: 'raise',
        desc: 'Wrap yourself in water that absorbs 45 damage and heals a little.', cd: 12, windup: 0.08, active: 0.1, recover: 0.1,
        absorb: 45, dur: 4, heal: 12 },
    ],
  },
  {
    id: 'earth', name: 'Behemoth', color: '#e0b98f', deep: '#8a5a33', price: 130,
    blurb: 'The mountain beast lends crushing fists, hurled boulders and quakes that floor everyone.',
    moves: [
      { slot: 'main', id: 'stone_fist', name: 'Horn Crush', type: 'melee', icon: 'fist', kind: 'melee', pose: 'heavy',
        desc: 'A heavy horned charge-punch with huge knockback.', cd: 0.75, windup: 0.18, active: 0.1, recover: 0.2,
        reach: 74, radius: 34, dmg: 22, knock: 860, lift: 0.45, style: 'earth' },
      { slot: 'p1', id: 'boulder', name: 'Boulder Hurl', type: 'power', icon: 'boulder', kind: 'projectile', pose: 'heavy',
        desc: 'Heave a boulder in a high arc that shatters on impact.', cd: 5, windup: 0.22, active: 0.05, recover: 0.25,
        speed: 820, grav: 1500, radius: 26, dmg: 28, knock: 900, lift: 0.5, explode: { r: 80, dmg: 10, knock: 500 }, style: 'boulder' },
      { slot: 'p2', id: 'quake', name: 'Behemoth Stomp', type: 'power', icon: 'quake', kind: 'slam', pose: 'heavy',
        desc: 'Slam the ground (or plunge from the air) to send out stunning shockwaves.', cd: 9, windup: 0.12, active: 0.1, recover: 0.3,
        speed: 900, height: 60, life: 0.45, dmg: 18, knock: 520, lift: 1, stun: 1.0, style: 'earth' },
    ],
  },
  {
    id: 'frost', name: 'Frost Wolf', color: '#c9f2ff', deep: '#4fb6e0', price: 170,
    blurb: 'Winter howls: shards that chill, a freezing nova and lances that shatter ice. Its curse, Frostbite, slows foes and freezes them solid.',
    moves: [
      { slot: 'main', id: 'ice_shards', name: 'Fang Shards', type: 'ranged', icon: 'shards', kind: 'projectile', pose: 'cast',
        desc: 'Fire three fast shards that chill and slow.', cd: 0.55, windup: 0.07, active: 0.05, recover: 0.16,
        speed: 1150, grav: 220, radius: 9, dmg: 6, count: 3, spread: 0.12, knock: 170, lift: 0.15, chill: 1.6, style: 'shard' },
      { slot: 'p1', id: 'frost_nova', name: 'Howl of Winter', type: 'power', icon: 'snow', kind: 'nova', pose: 'nova',
        desc: 'Freeze everything around you solid.', cd: 8, windup: 0.15, active: 0.1, recover: 0.2,
        radius: 200, dmg: 10, knock: 150, lift: 0.2, freeze: 2.3, style: 'frost' },
      { slot: 'p2', id: 'ice_lance', name: 'Rime Spear', type: 'power', icon: 'lance', kind: 'projectile', pose: 'cast',
        desc: 'A piercing lance. Shatters frozen foes for double damage.', cd: 4, windup: 0.16, active: 0.05, recover: 0.2,
        speed: 1600, grav: 0, radius: 13, dmg: 24, pierce: true, knock: 650, lift: 0.3, shatter: 2, life: 1, style: 'lance' },
    ],
  },
  {
    id: 'lightning', name: 'Thunderbird', color: '#fff27a', deep: '#a77bff', price: 220,
    blurb: 'Instant bolts, teleport strikes and a sky full of thunder. Its curse, Jolt, stuns foes and jumps between them.',
    moves: [
      { slot: 'main', id: 'shock_bolt', name: 'Storm Feather', type: 'ranged', icon: 'bolt', kind: 'projectile', pose: 'cast',
        desc: 'A near-instant bolt that arcs to a second foe.', cd: 0.45, windup: 0.05, active: 0.05, recover: 0.14,
        speed: 2600, grav: 0, radius: 10, dmg: 13, knock: 260, lift: 0.2, chain: { n: 1, r: 280, mul: 0.7 }, shock: 0.2, life: 0.5, style: 'bolt' },
      { slot: 'p1', id: 'blink', name: 'Thunderclap Dive', type: 'power', icon: 'blink', kind: 'blink', pose: 'nova',
        desc: 'Teleport toward your aim and discharge on arrival.', cd: 5, windup: 0.05, active: 0.1, recover: 0.15,
        range: 380, radius: 115, dmg: 21, knock: 600, lift: 0.5, shock: 0.5, style: 'storm' },
      { slot: 'p2', id: 'thunderstorm', name: 'Stormcall', type: 'power', icon: 'storm', kind: 'strike', pose: 'raise',
        desc: 'Call lightning down on up to four foes.', cd: 10, windup: 0.25, active: 0.1, recover: 0.2,
        targets: 4, delay: 0.14, dmg: 29, knock: 480, lift: 0.8, shock: 0.7, style: 'bolt' },
    ],
  },
  {
    id: 'nature', name: 'Stag', color: '#9ae66e', deep: '#3f9b3a', price: 270,
    blurb: 'The forest stag\'s vines root and drain, its thorns snare and its blooms heal. Its curse, Bind, roots foes where they stand.',
    moves: [
      { slot: 'main', id: 'vine_lash', name: 'Antler Vine', type: 'ranged', icon: 'vine', kind: 'projectile', pose: 'cast',
        desc: 'Hold to cast a flexible vine. It flops between your hand and its hook point; moving away pulls hooked enemies.', cd: 0.18, windup: 0.05, active: 0.1, recover: 0.08,
        speed: 720, reach: 620, radius: 20, dmg: 8, knock: 160, lift: 0.1, style: 'nature', vineSwing: true },
      { slot: 'p1', id: 'thorn_snare', name: 'Bramble Snare', type: 'power', icon: 'snare', kind: 'projectile', pose: 'cast',
        desc: 'Lob a seed that bursts into a patch of rooting thorns.', cd: 6, windup: 0.12, active: 0.05, recover: 0.2,
        speed: 760, grav: 1300, radius: 12, dmg: 6, knock: 120, lift: 0.1,
        zone: { r: 115, dur: 3.2, dps: 11, root: 1.2, style: 'thorns' }, style: 'seed' },
      { slot: 'p2', id: 'bloom', name: 'Heartwood Bloom', type: 'power', icon: 'heal', kind: 'heal', pose: 'raise',
        desc: 'Heal 30% over 2.5s, cleanse effects, push foes back and leech half of Bloom damage as health.', cd: 14, windup: 0.12, active: 0.1, recover: 0.15,
        heal: 0.3, dur: 2.5, radius: 120, knock: 520, lift: 0.4, dmg: 6, leech: 0.5, style: 'nature' },
    ],
  },
  {
    id: 'steel', name: 'Mantis', color: '#cfd6e0', deep: '#6d7a8c', price: 320,
    blurb: 'Scything blade arcs, a magnet hex that drags foes in and buzzing saw discs.',
    moves: [
      { slot: 'main', id: 'blade_arc', name: 'Scythe Arc', type: 'melee', icon: 'blade', kind: 'melee', pose: 'swing',
        desc: 'A wide, heavy sweep that cuts everything in front of you.', cd: 0.55, windup: 0.1, active: 0.14, recover: 0.18,
        reach: 110, radius: 26, dmg: 15, knock: 540, lift: 0.3, style: 'steel' },
      { slot: 'p1', id: 'magnetize', name: 'Iron Lure', type: 'power', icon: 'magnet', kind: 'pull', pose: 'channel',
        desc: 'Yank every nearby foe toward you, setting up a blade combo.', cd: 8, windup: 0.18, active: 0.1, recover: 0.2,
        radius: 420, dmg: 6, pullV: 950, stun: 0.35 },
      { slot: 'p2', id: 'saw_disc', name: 'Whirling Scythe', type: 'power', icon: 'saw', kind: 'projectile', pose: 'cast',
        desc: 'Throw a spinning disc that grinds through every foe it passes.', cd: 6, windup: 0.12, active: 0.05, recover: 0.18,
        speed: 900, grav: 0, radius: 22, dmg: 7, tick: 0.12, pierce: true, life: 1.1, knock: 220, lift: 0.2, style: 'saw' },
    ],
  },
  {
    id: 'venom', name: 'Viper', color: '#a6e35b', deep: '#4f8a23', price: 380,
    blurb: 'Poison spit, choking clouds and a swarm of plague flies. Its curse, Blight, eats away at foes.',
    moves: [
      { slot: 'main', id: 'venom_spit', name: 'Fang Spit', type: 'ranged', icon: 'spit', kind: 'projectile', pose: 'cast',
        desc: 'Spit a glob of venom that poisons whoever it hits.', cd: 0.5, windup: 0.07, active: 0.05, recover: 0.16,
        speed: 880, grav: 900, radius: 12, dmg: 8, knock: 220, lift: 0.2, poison: { dps: 6, dur: 3.5 }, style: 'spit' },
      { slot: 'p1', id: 'toxic_cloud', name: 'Blight Mist', type: 'power', icon: 'cloud', kind: 'zone', pose: 'raise',
        desc: 'Release a cloud of poison at your aim that lingers.', cd: 8, windup: 0.18, active: 0.1, recover: 0.2,
        range: 600, zone: { r: 150, dur: 3.6, dps: 14, style: 'toxic' } },
      { slot: 'p2', id: 'swarm', name: 'Serpent Swarm', type: 'power', icon: 'swarm', kind: 'projectile', pose: 'cast',
        desc: 'Release five plague flies that hunt down separate foes and poison them.', cd: 8, windup: 0.12, active: 0.05, recover: 0.2,
        count: 5, spread: 0.5, speed: 520, grav: 0, radius: 9, dmg: 4, knock: 120, lift: 0.1, homing: 5, spreadTargets: true, life: 3, poison: { dps: 5, dur: 3 }, style: 'fly' },
    ],
  },
  {
    id: 'arcane', name: 'Kitsune', color: '#ff8ad8', deep: '#b0369a', price: 520,
    blurb: 'The fox spirit\'s star magic: homing star bolts, stars that orbit you and meteors from the sky.',
    moves: [
      { slot: 'main', id: 'star_bolt', name: 'Foxfire', type: 'ranged', icon: 'star', kind: 'projectile', pose: 'cast',
        desc: 'Two quick star bolts that curve toward the nearest foe.', cd: 0.5, windup: 0.06, active: 0.05, recover: 0.15,
        speed: 1250, grav: 0, radius: 10, dmg: 7, count: 2, spread: 0.1, homing: 1.8, life: 1.4, knock: 240, lift: 0.2, style: 'star' },
      { slot: 'p1', id: 'orbit', name: 'Nine-Tail Orbit', type: 'power', icon: 'orbit', kind: 'orbit', pose: 'raise',
        desc: 'Three stars circle you for 5 seconds, striking anything they pass through.', cd: 10, windup: 0.12, active: 0.1, recover: 0.15,
        n: 3, dur: 5, orbitR: 78, dmg: 6, tick: 0.45, knock: 300, lift: 0.3 },
      { slot: 'p2', id: 'meteor', name: 'Starfall Rite', type: 'power', icon: 'meteor', kind: 'strike', pose: 'raise',
        desc: 'Mark up to three foes and crush them with falling meteors.', cd: 11, windup: 0.3, active: 0.1, recover: 0.25,
        targets: 3, delay: 0.22, dmg: 28, knock: 700, lift: 0.7, style: 'meteor' },
    ],
  },
  {
    id: 'void', name: 'Raven', color: '#c08bff', deep: '#6a35d0', price: 450,
    blurb: 'The raven of the void: seeking orbs, rifts that swallow the battlefield and shadow steps. Its hits leave foes drained.',
    moves: [
      { slot: 'main', id: 'void_orb', name: 'Raven Orb', type: 'ranged', icon: 'orb', kind: 'projectile', pose: 'cast',
        desc: 'A slow orb that seeks out the nearest foe.', cd: 0.6, windup: 0.1, active: 0.05, recover: 0.16,
        speed: 560, grav: 0, radius: 15, dmg: 14, knock: 380, lift: 0.3, homing: 4.5, life: 2.4, style: 'voidorb' },
      { slot: 'p1', id: 'rift', name: 'Black Feather Rift', type: 'power', icon: 'rift', kind: 'zone', pose: 'raise',
        desc: 'Tear open a rift at your aim that drags in and grinds foes.', cd: 9, windup: 0.2, active: 0.1, recover: 0.2,
        range: 650, zone: { r: 240, dur: 2.4, dps: 15, pull: 2800, style: 'rift' } },
      { slot: 'p2', id: 'shadow_step', name: 'Raven Step', type: 'power', icon: 'shadowstep', kind: 'dash', pose: 'dash',
        desc: 'Phase through foes untouchable, cutting everything in your path.', cd: 4, windup: 0.03, active: 0.22, recover: 0.1,
        speed: 1650, dmg: 17, knock: 380, lift: 0.4, invuln: true, style: 'void' },
    ],
  },
  {
    id: 'light', name: 'Sun Lion', color: '#fff3b0', deep: '#f2b41c', price: 600,
    blurb: 'Blinding blade combos, a searing sunbeam and a halo that returns to your paw. Its hits leave foes dazzled.',
    moves: [
      { slot: 'main', id: 'radiant_blade', name: 'Mane Blade', type: 'melee', icon: 'sunblade', kind: 'melee', pose: 'swing',
        desc: 'Fast blade combo. Every third slash hits much harder.', cd: 0.3, windup: 0.05, active: 0.1, recover: 0.1,
        reach: 96, radius: 22, dmg: 9, knock: 300, lift: 0.25, combo: { n: 3, dmg: 2, knock: 3 }, style: 'light' },
      { slot: 'p1', id: 'sunbeam', name: 'Solar Roar', type: 'power', icon: 'beam', kind: 'beam', pose: 'channel',
        desc: 'Channel a searing beam that pushes foes away.', cd: 8, windup: 0.15, active: 1.0, recover: 0.2,
        dps: 42, push: 1100, length: 1000, width: 22, style: 'light' },
      { slot: 'p2', id: 'halo', name: 'Sun Halo', type: 'power', icon: 'halo', kind: 'projectile', pose: 'cast',
        desc: 'Throw a ring of light that slices through foes and returns to you.', cd: 6, windup: 0.1, active: 0.05, recover: 0.15,
        speed: 1050, grav: 0, radius: 30, dmg: 11, knock: 360, lift: 0.3, pierce: true, tick: 0.3, boomerang: 0.42, ghost: true, life: 2.2, style: 'halo' },
    ],
  },
  {
    id: 'crystal', name: 'Tortoise', color: '#9ff0e8', deep: '#2fb0a8', price: 680,
    blurb: 'The geode tortoise: ricocheting shards, a prism shell that turns shots around and hidden geode mines. Its hits leave foes glinting.',
    moves: [
      { slot: 'main', id: 'crystal_shot', name: 'Shell Shard', type: 'ranged', icon: 'crystal', kind: 'projectile', pose: 'cast',
        desc: 'A shard that ricochets off islands up to twice.', cd: 0.42, windup: 0.06, active: 0.05, recover: 0.12,
        speed: 1150, grav: 300, radius: 10, dmg: 10, knock: 300, lift: 0.25, bounce: 2, life: 1.8, style: 'crystal' },
      { slot: 'p1', id: 'prism', name: 'Shell Wall', type: 'power', icon: 'prism', kind: 'wall', pose: 'raise',
        desc: 'Raise a crystal wall in front of you. Enemy shots that hit it fly back at them.', cd: 9, windup: 0.15, active: 0.1, recover: 0.2,
        dur: 4, wallH: 170, dist: 90 },
      { slot: 'p2', id: 'geode', name: 'Geode Eggs', type: 'power', icon: 'mine', kind: 'mines', pose: 'cast',
        desc: 'Scatter three geodes that arm after a moment and burst when a foe comes close.', cd: 10, windup: 0.12, active: 0.05, recover: 0.2,
        n: 3, spreadX: 110, radius: 110, dmg: 18, knock: 700, lift: 0.9, dur: 10 },
    ],
  },
  {
    id: 'gravity', name: 'Sky Whale', color: '#b9a6ff', deep: '#5b45c9', price: 760,
    blurb: 'The sky whale\'s pull: hook foes in, float them helplessly, then crush them into the ground.',
    moves: [
      { slot: 'main', id: 'grav_hook', name: 'Whale Tether', type: 'ranged', icon: 'hook', kind: 'projectile', pose: 'cast',
        desc: 'Fire a hook that drags the foe it catches back to you.', cd: 0.75, windup: 0.08, active: 0.05, recover: 0.15,
        speed: 1300, grav: 0, radius: 12, dmg: 8, knock: 0, lift: 0, hook: 820, life: 0.55, style: 'hook' },
      { slot: 'p1', id: 'antigrav', name: 'Skyswim Field', type: 'power', icon: 'antigrav', kind: 'zone', pose: 'raise',
        desc: 'Open a field at your aim where foes float up, helpless.', cd: 9, windup: 0.2, active: 0.1, recover: 0.2,
        range: 650, zone: { r: 170, dur: 3, dps: 6, style: 'antigrav' } },
      { slot: 'p2', id: 'collapse', name: 'Breach', type: 'power', icon: 'crush', kind: 'crush', pose: 'heavy',
        desc: 'Slam every airborne foe nearby into the ground. Grounded foes are stunned.', cd: 8, windup: 0.22, active: 0.1, recover: 0.25,
        radius: 700, dmg: 10, airDmg: 22, slamV: 1900, stun: 0.6 },
    ],
  },
  {
    id: 'echo', name: 'Bat', color: '#ffc6a8', deep: '#e0734a', price: 840,
    blurb: 'Sonic claps that pass through everything, resonance that stuns and a rewind of time.',
    moves: [
      { slot: 'main', id: 'sonic', name: 'Screech', type: 'ranged', icon: 'sonic', kind: 'projectile', pose: 'punch',
        desc: 'A widening sound wave that passes through foes and walls.', cd: 0.55, windup: 0.06, active: 0.05, recover: 0.14,
        speed: 820, grav: 0, radius: 16, grow: 70, dmg: 8, knock: 420, lift: 0.3, pierce: true, ghost: true, life: 0.75, style: 'sonic' },
      { slot: 'p1', id: 'resonance', name: 'Echolocate', type: 'power', icon: 'resonance', kind: 'resonance', pose: 'channel',
        desc: 'Tag every foe in range. A moment later they shatter with sound and are stunned.', cd: 10, windup: 0.15, active: 0.1, recover: 0.2,
        radius: 560, delay: 0.75, dmg: 14, knock: 260, lift: 0.4, shock: 1.1 },
      { slot: 'p2', id: 'rewind', name: 'Echo Rewind', type: 'power', icon: 'rewind', kind: 'rewind', pose: 'raise',
        desc: 'Snap back to where you were 1.5 seconds ago, shaking off ailments. Saves you from falls.', cd: 12, windup: 0.05, active: 0.05, recover: 0.1,
        back: 1.5, heal: 0.08 },
    ],
  },
  {
    id: 'dragon', name: 'Dragon', color: '#ffcf5a', deep: '#e0532d', price: 1500,
    blurb: 'Breathe fire, dive from the sky and summon a great dragon that sweeps the whole arena.',
    moves: [
      { slot: 'main', id: 'dragonfire', name: 'Dragon\'s Breath', type: 'ranged', icon: 'breath', kind: 'projectile', pose: 'cast',
        desc: 'A short roaring burst of dragon flame that burns everything in front of you.', cd: 0.42, windup: 0.06, active: 0.05, recover: 0.12,
        count: 3, spread: 0.16, speed: 980, grav: 0, radius: 15, dmg: 6, knock: 260, lift: 0.2, pierce: true, life: 0.36, ghost: true, burn: { dps: 5, dur: 2.5 }, style: 'dragonfire' },
      { slot: 'p1', id: 'dragon_dive', name: 'Sky Dive', type: 'power', icon: 'dive', kind: 'dive', pose: 'heavy',
        desc: 'Leap into the sky and crash down at your aim, erupting in flame.', cd: 7, windup: 0.08, active: 0.1, recover: 0.25,
        dmg: 24, radius: 175, knock: 820, lift: 1.1, burn: { dps: 6, dur: 3 } },
      { slot: 'p2', id: 'summon_dragon', name: 'Call the Elder Dragon', type: 'power', icon: 'dragon', kind: 'dragon', pose: 'raise',
        desc: 'A great golden dragon sweeps across the whole arena, scorching and launching every foe it touches.', cd: 16, windup: 0.3, active: 0.1, recover: 0.3,
        dur: 2.6, dmg: 22, knock: 700, lift: 1.3, burn: { dps: 7, dur: 3 } },
    ],
  },
  /* ------------------------------------------------ twenty newer elements */
  {
    id: 'sand', name: 'Scorpion', color: '#f2d28b', deep: '#c2902f', price: 110,
    blurb: 'Gritty blasts, a burrow under the island and quicksand that swallows foes, then spits them skyward. Its curse, Sink, drags foes down.',
    moves: [
      { slot: 'main', id: 'sand_blast', name: 'Stinger Blast', type: 'ranged', icon: 'grit', kind: 'projectile', pose: 'cast',
        desc: 'Fling a spray of grit that slows what it hits.', cd: 0.5, windup: 0.07, active: 0.05, recover: 0.15,
        speed: 900, grav: 300, radius: 9, dmg: 5, count: 3, spread: 0.1, knock: 220, lift: 0.2, sink: 1.2, life: 0.9, style: 'grit' },
      { slot: 'p1', id: 'burrow', name: 'Burrow', type: 'power', icon: 'dune', kind: 'burrow', pose: 'dash',
        desc: 'Dive into the sand and tunnel along the island, untouchable, then burst up under your aim and launch foes.', cd: 6, windup: 0.08, active: 0.1, recover: 0.15,
        range: 520, speed: 900, radius: 130, dmg: 16, knock: 480, lift: 1.6 },
      { slot: 'p2', id: 'quicksand', name: 'Sinking Pit', type: 'power', icon: 'sandstorm', kind: 'zone', pose: 'raise',
        desc: 'Turn the ground at your aim to quicksand. Foes sink and get stuck, then a sand geyser launches them skyward.', cd: 9, windup: 0.18, active: 0.1, recover: 0.2,
        range: 620, zone: { r: 150, dur: 2.6, dps: 12, style: 'quicksand', fx: { sink: 0.6 }, endBlast: { dmg: 16, knock: 260, lift: 3.2 } } },
    ],
  },
  {
    id: 'smoke', name: 'Chameleon', color: '#c9c3d8', deep: '#5d566e', price: 290,
    blurb: 'Quick jabs from the haze, smoke bombs that leave foes lost and a vanishing backstab. Its curse, Confuse, sends foes wandering.',
    moves: [
      { slot: 'main', id: 'smoke_jab', name: 'Tongue Jab', type: 'melee', icon: 'jab', kind: 'melee', pose: 'punch',
        desc: 'Lightning-fast jabs.', cd: 0.28, windup: 0.04, active: 0.08, recover: 0.1,
        reach: 64, radius: 28, dmg: 8, knock: 380, lift: 0.25 },
      { slot: 'p1', id: 'smoke_bomb', name: 'Fade Cloud', type: 'power', icon: 'smokebomb', kind: 'zone', pose: 'cast',
        desc: 'Drop a thick cloud. Foes inside lose track of you and stumble around blindly.', cd: 8, windup: 0.12, active: 0.1, recover: 0.15,
        range: 560, zone: { r: 170, dur: 3.2, dps: 8, style: 'aura', fx: { confuse: 1.6 } } },
      { slot: 'p2', id: 'backstab', name: 'Camouflage Strike', type: 'power', icon: 'vanish', kind: 'backstab', pose: 'punch',
        desc: 'Vanish and reappear behind the nearest foe for a brutal critical strike.', cd: 6, windup: 0.04, active: 0.12, recover: 0.16,
        range: 620, dmg: 30, knock: 760, lift: 0.5 },
    ],
  },
  {
    id: 'spirit', name: 'Moth', color: '#b8f5ff', deep: '#4aa9c9', price: 350,
    blurb: 'The ghost moth: seeking wisps, a link that shares pain between foes, and a second life when you need it.',
    moves: [
      { slot: 'main', id: 'wisp', name: 'Moth Wisp', type: 'ranged', icon: 'wisp', kind: 'projectile', pose: 'cast',
        desc: 'Release a wisp that homes in on the nearest foe.', cd: 0.5, windup: 0.08, active: 0.05, recover: 0.14,
        speed: 620, grav: 0, radius: 12, dmg: 11, knock: 320, lift: 0.25, homing: 5, life: 2.2 },
      { slot: 'p1', id: 'spirit_link', name: 'Silk Link', type: 'power', icon: 'phase', kind: 'link', pose: 'channel',
        desc: 'Chain up to three foes together for 5s. Half of all damage one of them takes is shared with the others.', cd: 9, windup: 0.12, active: 0.1, recover: 0.15,
        range: 560, n: 3, dur: 5, share: 0.5, dmg: 6 },
      { slot: 'p2', id: 'second_life', name: 'Cocoon', type: 'power', icon: 'spiritbloom', kind: 'secondlife', pose: 'raise',
        desc: 'Bind your soul for 8s. If you are defeated or fall into the void in that time, you come back on the island with 35% health.', cd: 20, windup: 0.1, active: 0.1, recover: 0.12,
        dur: 8 },
    ],
  },
  {
    id: 'crimson', name: 'Bloodhound', color: '#ff6f86', deep: '#a3173a', price: 400,
    blurb: 'A life-stealing lash, a transfusion that drains every foe nearby and a blood pact for raw power.',
    moves: [
      { slot: 'main', id: 'crimson_lash', name: 'Crimson Fang', type: 'melee', icon: 'lash', kind: 'melee', pose: 'swing',
        desc: 'A long lash that heals you for a slice of the damage.', cd: 0.46, windup: 0.08, active: 0.12, recover: 0.14,
        reach: 112, radius: 22, dmg: 11, knock: 440, lift: 0.3, leech: 0.25 },
      { slot: 'p1', id: 'transfusion', name: 'Blood Scent', type: 'power', icon: 'thorns', kind: 'transfusion', pose: 'channel',
        desc: 'Rip 15% of the current health out of up to three nearby foes and pour it into yourself.', cd: 9, windup: 0.14, active: 0.1, recover: 0.15,
        range: 520, n: 3, pct: 0.15 },
      { slot: 'p2', id: 'blood_pact', name: 'Pack Pact', type: 'power', icon: 'bloodnova', kind: 'pact', pose: 'raise',
        desc: 'Spend 12% of your health. For 5s you deal +50% damage and heal 20% of every hit.', cd: 12, windup: 0.08, active: 0.1, recover: 0.1,
        cost: 0.12, dur: 5, mul: 1.5, leech: 0.2 },
    ],
  },
  {
    id: 'moon', name: 'Moon Hare', color: '#dfe1ff', deep: '#6b6fd6', price: 580,
    blurb: 'Crescent cuts, a swap that trades places with a foe, and moon phases that hide, heal or blast.',
    moves: [
      { slot: 'main', id: 'crescent_cut', name: 'Crescent Kick', type: 'melee', icon: 'crescent', kind: 'melee', pose: 'swing',
        desc: 'A sweeping crescent slash.', cd: 0.42, windup: 0.07, active: 0.12, recover: 0.14,
        reach: 98, radius: 26, dmg: 12, knock: 480, lift: 0.35 },
      { slot: 'p1', id: 'lunar_swap', name: 'Hare Swap', type: 'power', icon: 'moondisc', kind: 'swap', pose: 'nova',
        desc: 'Trade places with the foe nearest your aim. Great for dropping a foe right where you were standing, over the edge. Bosses can\'t be swapped.', cd: 7, windup: 0.08, active: 0.1, recover: 0.15,
        range: 700, dmg: 10, knock: 200, lift: 0.3, chill: 1.2 },
      { slot: 'p2', id: 'moon_phases', name: 'Moon Phases', type: 'power', icon: 'moonbeams', kind: 'phases', pose: 'raise',
        desc: 'Cycles each cast. New Moon: turn invisible, foes lose you for 2.5s. Half Moon: heal 15%. Full Moon: a huge lunar burst.', cd: 6, windup: 0.12, active: 0.1, recover: 0.15,
        radius: 240, dmg: 26, knock: 760, lift: 0.7 },
    ],
  },
  {
    id: 'tempo', name: 'Nightingale', color: '#b9a8ff', deep: '#ff3d9a', price: 2500,
    blurb: 'Songs as spells: sound waves, a grand piano dropped on foes and an encore you play as a rhythm game to unleash a song.',
    moves: [
      { slot: 'main', id: 'sound_wave', name: 'Night Song', type: 'ranged', icon: 'soundwave', kind: 'projectile', pose: 'cast',
        desc: 'Blast a ringing sound wave that passes through foes and staggers them.', cd: 0.45, windup: 0.06, active: 0.05, recover: 0.13,
        speed: 1050, grav: 0, radius: 22, dmg: 9, knock: 340, lift: 0.2, pierce: true, ghost: true, life: 0.75, shock: 0.15, style: 'soundwave' },
      { slot: 'p1', id: 'grand_piano', name: 'Grand Piano', type: 'power', icon: 'piano', kind: 'piano', pose: 'raise',
        desc: 'Drop a grand piano from the sky onto your aim. It crushes and stuns whatever it lands on.', cd: 9, windup: 0.2, active: 0.1, recover: 0.2,
        dmg: 34, radius: 90, knock: 520, lift: 0.4, stun: 1.2 },
      { slot: 'p2', id: 'encore', name: 'Encore', type: 'power', icon: 'rhythm', kind: 'rhythm', pose: 'raise',
        desc: 'Time stops and a 15s rhythm game begins (lanes 5 6 7 8, or tap). The share of notes you hit becomes a sound blast that damages every foe, and deals triple damage to bosses.', cd: 30, windup: 0.1, active: 0.1, recover: 0.2,
        dmg: 70, knock: 1050, lift: 0.6, dur: 15 },
    ],
  },
  {
    id: 'slime', name: 'Frog', color: '#8dfc9a', deep: '#1f9e5a', price: 360,
    blurb: 'The bog frog: splitting goo, bounce pads that fling foes sky-high and a bubble that swallows them whole.',
    moves: [
      { slot: 'main', id: 'slime_ball', name: 'Bog Glob', type: 'ranged', icon: 'slimeball', kind: 'projectile', pose: 'cast',
        desc: 'Lob a ball of goo that splits into two blobs on impact. Slows what it hits.', cd: 0.55, windup: 0.08, active: 0.05, recover: 0.15,
        speed: 880, grav: 900, radius: 15, dmg: 10, knock: 300, lift: 0.3, chill: 1, style: 'slime',
        split: { n: 2, speed: 520, radius: 9, dmg: 5, knock: 220, lift: 0.4, chill: 0.8, grav: 1200, life: 0.9, style: 'slime' } },
      { slot: 'p1', id: 'bounce_pad', name: 'Lily Pad', type: 'power', icon: 'bouncepad', kind: 'pad', pose: 'cast',
        desc: 'Splat a springy pad on the ground. Any foe that touches it is flung high into the air. You can bounce on it too.', cd: 7, windup: 0.12, active: 0.05, recover: 0.15,
        dur: 7, launch: 1750, dmg: 8 },
      { slot: 'p2', id: 'engulf', name: 'Gulp', type: 'power', icon: 'engulf', kind: 'engulf', pose: 'raise',
        desc: 'Trap the foe nearest your aim in a floating slime bubble. It is helpless for 2.5s, then the bubble bursts.', cd: 9, windup: 0.14, active: 0.1, recover: 0.2,
        range: 560, dur: 2.5, dps: 8, dmg: 14, knock: 620, lift: 0.8 },
    ],
  },
  {
    id: 'shadow', name: 'Panther', color: '#9b8cc4', deep: '#2b2140', price: 620,
    blurb: 'Draining claws, hands that rise from the dark to pin foes, and a nightmare that sends them running. Its curse, Fear, makes foes flee.',
    moves: [
      { slot: 'main', id: 'shadow_claw', name: 'Panther Claw', type: 'melee', icon: 'claw', kind: 'melee', pose: 'swing',
        desc: 'A raking claw that leaves foes drained.', cd: 0.4, windup: 0.06, active: 0.1, recover: 0.12,
        reach: 86, radius: 28, dmg: 12, knock: 440, lift: 0.3 },
      { slot: 'p1', id: 'umbral_grasp', name: 'Night Grasp', type: 'power', icon: 'grasp', kind: 'grasp', pose: 'channel',
        desc: 'Shadow hands burst from the ground under up to three foes, pinning them in place.', cd: 8, windup: 0.16, active: 0.1, recover: 0.2,
        range: 620, n: 3, dmg: 14, root: 1.8 },
      { slot: 'p2', id: 'nightmare', name: 'Nightmare', type: 'power', icon: 'nightmare', kind: 'nova', pose: 'nova',
        desc: 'Unleash a nightmare. Nearby foes panic and flee from you for 2.5s.', cd: 10, windup: 0.16, active: 0.1, recover: 0.2,
        radius: 260, dmg: 10, knock: 260, lift: 0.2, fear: 2.5 },
    ],
  },
  {
    id: 'midas', name: 'Scarab', color: '#ffd34d', deep: '#b07a10', price: 900,
    blurb: 'Gilded fists, a touch that turns foes to gold and a rain of heavy coins. Its curse, Gild, makes golden foes drop extra gems.',
    moves: [
      { slot: 'main', id: 'gilded_fist', name: 'Scarab Fist', type: 'melee', icon: 'goldfist', kind: 'melee', pose: 'heavy',
        desc: 'A heavy golden punch.', cd: 0.55, windup: 0.1, active: 0.1, recover: 0.18,
        reach: 74, radius: 32, dmg: 15, knock: 600, lift: 0.4 },
      { slot: 'p1', id: 'golden_touch', name: 'Golden Touch', type: 'power', icon: 'goldtouch', kind: 'gild', pose: 'cast',
        desc: 'Turn the foe nearest your aim into a gold statue for 2.5s. Defeat it while golden for +5 gems.', cd: 8, windup: 0.1, active: 0.1, recover: 0.15,
        range: 600, dur: 2.5, dmg: 12 },
      { slot: 'p2', id: 'coin_rain', name: 'Treasure Rain', type: 'power', icon: 'coins', kind: 'rain', pose: 'raise',
        desc: 'Heavy gold coins pour down over a wide area around your aim.', cd: 9, windup: 0.22, active: 0.1, recover: 0.2,
        n: 16, spread: 230, speed: 500, grav: 1600, radius: 10, dmg: 7, knock: 260, lift: 0.2, life: 2.2, style: 'coin' },
    ],
  },
  {
    id: 'time', name: 'Owl', color: '#ffe9a8', deep: '#8a6a2a', price: 1150,
    blurb: 'The clockwork owl: clock-hand strikes, a burst of haste and Time Stop: frozen foes soak up every hit and take it all at once.',
    moves: [
      { slot: 'main', id: 'clock_hand', name: 'Owl\'s Hour', type: 'melee', icon: 'clockhand', kind: 'melee', pose: 'swing',
        desc: 'A precise strike with the hand of a clock that slows foes.', cd: 0.4, windup: 0.06, active: 0.1, recover: 0.12,
        reach: 96, radius: 24, dmg: 12, knock: 460, lift: 0.3, chill: 0.8 },
      { slot: 'p1', id: 'haste', name: 'Swift Wings', type: 'power', icon: 'haste', kind: 'haste', pose: 'raise',
        desc: 'Speed up your own time for 5s: move 40% faster and every cooldown runs twice as fast.', cd: 13, windup: 0.05, active: 0.1, recover: 0.1,
        dur: 5, speed: 1.4 },
      { slot: 'p2', id: 'time_stop', name: 'Still Hour', type: 'power', icon: 'timestop', kind: 'timestop', pose: 'nova',
        desc: 'Stop time for foes around you for 1.9s. Damage you deal is stored and lands all at once, 25% stronger, when time resumes.', cd: 14, windup: 0.2, active: 0.1, recover: 0.25,
        radius: 420, dur: 1.9, bonus: 1.25 },
    ],
  },
  {
    id: 'rubber', name: 'Octopus', color: '#ffb3c7', deep: '#d1495b', price: 540,
    blurb: 'Stretchy arms that punch from across the island, a slingshot launch and a bouncy body that sends attackers flying.',
    moves: [
      { slot: 'main', id: 'stretch_punch', name: 'Tentacle Punch', type: 'melee', icon: 'stretch', kind: 'melee', pose: 'punch',
        desc: 'Your arm stretches out to punch foes up to three times further away than a normal punch.', cd: 0.5, windup: 0.1, active: 0.12, recover: 0.16,
        reach: 210, radius: 24, dmg: 11, knock: 520, lift: 0.3, stretch: true },
      { slot: 'p1', id: 'slingshot', name: 'Slingshot', type: 'power', icon: 'slingshot', kind: 'slingshot', pose: 'dash',
        desc: 'Fire yourself like a rubber band in an arc toward your aim, bowling over everyone you hit.', cd: 6, windup: 0.18, active: 0.6, recover: 0.12,
        speed: 1500, dmg: 16, knock: 700, lift: 0.6 },
      { slot: 'p2', id: 'bounce_back', name: 'Suction Rebound', type: 'power', icon: 'bounceback', kind: 'bouncy', pose: 'raise',
        desc: 'Go fully elastic for 5s: you take half damage and anyone who hits you is bounced away hard.', cd: 13, windup: 0.08, active: 0.1, recover: 0.1,
        dur: 5, reflect: 900 },
    ],
  },
  {
    id: 'joker', name: 'Lucky Cat', color: '#ff5c8a', deep: '#3a2d8f', price: 777,
    blurb: 'Fortune cards, a roll of the dice and a slot machine jackpot. Every fight is a gamble.',
    moves: [
      { slot: 'main', id: 'card_toss', name: 'Fortune Cards', type: 'ranged', icon: 'cards', kind: 'projectile', pose: 'cast',
        desc: 'Flick three cards. Each one is a random suit: hearts and diamonds hit twice as hard.', cd: 0.5, windup: 0.06, active: 0.05, recover: 0.14,
        speed: 1200, grav: 0, radius: 10, dmg: 6, count: 3, spread: 0.1, knock: 260, lift: 0.2, life: 0.8, cards: true, style: 'card' },
      { slot: 'p1', id: 'roll_dice', name: 'Roll the Dice', type: 'power', icon: 'dice', kind: 'dice', pose: 'cast',
        desc: 'Roll a die. 1: small heal. 2: +3 gems. 3: shock the nearest foe. 4: reset your cooldowns. 5: explode around you. 6: hit every foe.', cd: 7, windup: 0.08, active: 0.1, recover: 0.12 },
      { slot: 'p2', id: 'jackpot', name: 'Jackpot', type: 'power', icon: 'slots', kind: 'jackpot', pose: 'raise',
        desc: 'Spin a slot machine over your head. Two of a kind is a solid payout; three of a kind hits the jackpot.', cd: 14, windup: 0.1, active: 0.1, recover: 0.15 },
    ],
  },
  {
    id: 'puppet', name: 'Spider', color: '#f0d2a8', deep: '#8a4f2a', price: 1100,
    blurb: 'Stitching needles, silk strings that turn a foe into your puppet, and a tether that keeps you on the island.',
    moves: [
      { slot: 'main', id: 'needles', name: 'Silk Needles', type: 'ranged', icon: 'needles', kind: 'projectile', pose: 'cast',
        desc: 'Throw two needles. Every third stitch on the same foe sews its feet to the ground.', cd: 0.42, windup: 0.05, active: 0.05, recover: 0.12,
        speed: 1400, grav: 0, radius: 7, dmg: 6, count: 2, spread: 0.06, knock: 180, lift: 0.1, life: 0.8, stitch: 3, style: 'needle' },
      { slot: 'p1', id: 'puppet_strings', name: 'Web Strings', type: 'power', icon: 'strings', kind: 'puppet', pose: 'channel',
        desc: 'Take control of the foe nearest your aim for 5s. It turns on its friends and fights for you.', cd: 12, windup: 0.15, active: 0.1, recover: 0.2,
        range: 600, dur: 5 },
      { slot: 'p2', id: 'strings_attached', name: 'Strings Attached', type: 'power', icon: 'tether', kind: 'tether', pose: 'raise',
        desc: 'Tie yourself to the nearest foe for 5s. Knockback that would hit you is sent down the string to them instead.', cd: 12, windup: 0.08, active: 0.1, recover: 0.12,
        range: 520, dur: 5 },
    ],
  },
  {
    id: 'gadget', name: 'Beetle', color: '#9fd4ff', deep: '#3d5a80', price: 1300,
    blurb: 'The clockwork beetle: a rapid-fire nail gun, a grappling hook that zips you anywhere and a jetpack for endless jumps.',
    moves: [
      { slot: 'main', id: 'nail_gun', name: 'Horn Darts', type: 'ranged', icon: 'nailgun', kind: 'projectile', pose: 'cast',
        desc: 'Hold to spray nails very fast. Each nail is weak but they add up, and they jolt foes.', cd: 0.12, windup: 0.02, active: 0.03, recover: 0.04,
        speed: 1600, grav: 120, radius: 5, dmg: 3, spread: 0.05, knock: 40, lift: 0.02, life: 0.7, shock: 0.06, style: 'nail' },
      { slot: 'p1', id: 'grapple', name: 'Grapple', type: 'power', icon: 'grapple', kind: 'grapple', pose: 'cast',
        desc: 'Fire a hook at your aim. It zips you to the island or foe it catches, kicking the foe on arrival.', cd: 4, windup: 0.06, active: 0.1, recover: 0.1,
        range: 720, speed: 1700, dmg: 12, knock: 520, lift: 0.4 },
      { slot: 'p2', id: 'jetpack', name: 'Beetle Wings', type: 'power', icon: 'jetpack', kind: 'jetpack', pose: 'raise',
        desc: 'Strap on a jetpack for 4.5s: jump as many times as you like, and the exhaust scorches anything below you.', cd: 13, windup: 0.08, active: 0.1, recover: 0.1,
        dur: 4.5, dps: 26 },
    ],
  },
];

/* Event-exclusive elements: earned with event tokens while their event is live
   (see EVENTS in js/meta.js). They are only obtainable during their event. */
ELEMENTS.push({
  id: 'glitch', name: 'Wyrm', color: '#ff4fe1', deep: '#19d3ff', price: 0, event: 'syserror', tokenPrice: 600,
  blurb: 'The pixel wyrm, a spirit that broke out of the game\'s code. Its curse, Corruption, crashes foes; it cuts and pastes them anywhere (even off the map) and throws fatal errors. Error (Halloween) Event Exclusive.',
  moves: [
    { slot: 'main', id: 'bit_burst', name: 'Bit Burst', type: 'ranged', icon: 'bitburst', kind: 'projectile', pose: 'cast',
      desc: 'A packet of corrupted pixels that skips through space. Each hit adds Corruption; at 3 the foe CRASHES: frozen, then blasted.', cd: 0.42, windup: 0.05, active: 0.05, recover: 0.13,
      speed: 1150, grav: 0, radius: 12, dmg: 8, knock: 260, lift: 0.18, life: 0.85, corrupt: 1, style: 'glitch' },
    { slot: 'p1', id: 'cut_paste', name: 'Cut & Paste', type: 'power', icon: 'cutpaste', kind: 'cutpaste', pose: 'channel',
      desc: 'Select the foe nearest your aim, cut it out of the world and paste it wherever you are aiming. Pasting it over the void works too.', cd: 9, windup: 0.1, active: 0.1, recover: 0.2,
      range: 720, dmg: 10, bossRange: 240 },
    { slot: 'p2', id: 'fatal_error', name: 'Fatal Error', type: 'power', icon: 'fatal', kind: 'fatal', pose: 'raise',
      desc: 'Error windows pop up around up to four foes and trap them inside, then crash in a burst of pixels that launches them.', cd: 12, windup: 0.18, active: 0.1, recover: 0.2,
      radius: 620, n: 4, dur: 1.3, dmg: 24, knock: 720, lift: 1.1 },
  ],
});

// Apply the global combat balance pass once to the move data.
// Main ranged attacks gain 5%; non-Gale main melee attacks gain 15%.
// Every non-main ability gets an additional 5% multiplier on top of its
// attack-type multiplier. Damage-over-time and nested blast/zone damage scale too.
const DAMAGE_FIELDS = new Set(['dmg', 'dps', 'airDmg']);
function scaleMoveDamage(node, multiplier) {
  if (!node || typeof node !== 'object' || multiplier <= 1) return;
  for (const [key, value] of Object.entries(node)) {
    if (DAMAGE_FIELDS.has(key) && typeof value === 'number') {
      node[key] = Math.ceil(value * multiplier - 1e-9);
    } else if (value && typeof value === 'object') {
      scaleMoveDamage(value, multiplier);
    }
  }
}
for (const element of ELEMENTS) {
  for (const move of element.moves) {
    const attackMultiplier = move.type === 'ranged'
      ? 1.05
      : move.type === 'melee' && element.id !== 'wind'
        ? 1.15
        : 1;
    const abilityMultiplier = move.slot === 'main' ? 1 : 1.05;
    scaleMoveDamage(move, attackMultiplier * abilityMultiplier);
  }
}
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
  { id: 'resonate', name: 'Resonate', a: ['lightning', 'echo', 'gadget', 'tempo'], b: 'steel', mul: 1.5,
    desc: 'Foes jolted by the Thunderbird or the Bat ring like a bell: Mantis deals +50%.', when: (st, el) => el === 'steel' && st.shock > 0 },
  { id: 'starfall', name: 'Starfall', a: ['gravity', 'rubber', 'wind'], b: 'arcane', mul: 1.5,
    desc: 'Foes floating or flung by the Sky Whale are easy targets: Kitsune deals +50%.', when: (st, el, t) => el === 'arcane' && t && (!t.root.grounded || t.mode !== 'active') },
  { id: 'prismatic', name: 'Prismatic', a: ['crystal'], b: 'light', mul: 1.6,
    desc: 'The Tortoise leaves foes glinting: Sun Lion refracts through them for +60%.', when: (st, el) => el === 'light' && st.glint > 0 },
  { id: 'eclipse', name: 'Eclipse', a: ['light', 'arcane'], b: 'void', mul: 1.6,
    desc: 'Foes dazzled by the Sun Lion are swallowed by the Raven: +60%.', when: (st, el) => el === 'void' && st.dazzle > 0 },
  { id: 'singularity', name: 'Singularity', a: ['void', 'spirit', 'shadow'], b: 'gravity', mul: 1.6,
    desc: 'Foes drained by the Raven or the Moth collapse under the Sky Whale: +60%.', when: (st, el) => el === 'gravity' && st.drain > 0 },
  { id: 'inferno', name: 'Inferno', a: ['fire'], b: 'dragon', mul: 1.5,
    desc: 'Scorched foes feed the Dragon: every Dragon hit deals +50%.', when: (st, el) => el === 'dragon' && st.burn > 0 },
  { id: 'thunderwing', name: 'Thunderwing', a: ['lightning', 'echo', 'gadget', 'steel'], b: 'dragon', mul: 1.5,
    desc: 'Jolted foes cannot dodge the Dragon: +50%.', when: (st, el) => el === 'dragon' && st.shock > 0 },
  { id: 'mudslide', name: 'Mudslide', a: ['water'], b: 'sand', mul: 1.5,
    desc: 'Drenched foes turn to mud: every Scorpion hit deals +50%.', when: (st, el) => el === 'sand' && st.soak > 0 },
  { id: 'harmony', name: 'Harmony', a: ['echo', 'gadget', 'lightning'], b: 'tempo', mul: 1.5,
    desc: 'Jolted foes are in tune with the Nightingale: +50%.', when: (st, el) => el === 'tempo' && st.shock > 0 },
  { id: 'smokescreen', name: 'Smokescreen', a: ['light', 'arcane'], b: 'smoke', mul: 1.6,
    desc: 'Foes dazzled by the Sun Lion or the Kitsune never see Chameleon coming: +60%.', when: (st, el) => el === 'smoke' && (st.dazzle > 0 || st.confuse > 0) },
  { id: 'haunt', name: 'Haunt', a: ['moon', 'sand', 'frost', 'slime', 'time'], b: 'spirit', mul: 1.5,
    desc: 'Slowed or chilled foes are haunted: Moth deals +50%.', when: (st, el) => el === 'spirit' && (st.chill > 0 || st.sink > 0) },
  { id: 'bloodlust', name: 'Bloodlust', a: ['nature', 'sand', 'puppet'], b: 'crimson', mul: 1.5,
    desc: 'Bound or sinking foes cannot escape the lash: Bloodhound deals +50%.', when: (st, el) => el === 'crimson' && (st.root > 0 || st.sink > 0) },
  { id: 'bloodmoon', name: 'Blood Moon', a: ['crimson', 'venom'], b: 'moon', mul: 1.5,
    desc: 'Blighted or bleeding foes fall under the Moon Hare: +50%.', when: (st, el) => el === 'moon' && st.poison > 0 },
  { id: 'landslide', name: 'Landslide', a: ['sand', 'smoke', 'slime', 'time'], b: 'earth', mul: 1.4,
    desc: 'Slowed foes cannot dodge the rockfall: Behemoth deals +40%.', when: (st, el) => el === 'earth' && (st.chill > 0 || st.sink > 0) },
  { id: 'frostbite', name: 'Frostbite', a: ['frost', 'midas'], b: 'crystal', mul: 1.5, clear: 'freeze',
    desc: 'Frozen foes crystallise and crack: Tortoise deals +50%.', when: (st, el) => el === 'crystal' && st.freeze > 0 },
  { id: 'overclock', name: 'Overclock', a: ['lightning', 'echo', 'tempo'], b: 'gadget', mul: 1.5,
    desc: 'Jolted foes short-circuit: every Beetle hit deals +50%.', when: (st, el) => el === 'gadget' && st.shock > 0 },
  { id: 'wildcard', name: 'Wild Card', a: ['venom', 'frost', 'fire'], b: 'joker', mul: 1.6,
    desc: 'Foes suffering two or more effects at once are a sure bet: Lucky Cat deals +60%.', when: (st, el) => el === 'joker' && ['burn', 'poison', 'chill', 'soak', 'root', 'shock', 'freeze'].filter(k => st[k] > 0).length >= 2 },
  { id: 'cutstrings', name: 'Cut the Strings', a: ['nature', 'sand', 'shadow'], b: 'puppet', mul: 1.5,
    desc: 'Pinned foes are easy to string up: Spider deals +50%.', when: (st, el) => el === 'puppet' && (st.root > 0 || st.sink > 0) },
  { id: 'snapback', name: 'Snapback', a: ['wind', 'gravity', 'slime'], b: 'rubber', mul: 1.5,
    desc: 'Foes flung into the air snap right back into an Octopus punch: +50%.', when: (st, el, t) => el === 'rubber' && t && (!t.root.grounded || t.mode !== 'active') },
  { id: 'sticky', name: 'Sticky Situation', a: ['nature', 'sand', 'puppet'], b: 'slime', mul: 1.5,
    desc: 'Bound foes cannot wriggle free of the goo: Frog deals +50%.', when: (st, el) => el === 'slime' && (st.root > 0 || st.sink > 0) },
  { id: 'ambush', name: 'Ambush', a: ['smoke', 'shadow'], b: 'shadow', mul: 1.6,
    desc: 'Confused or terrified foes never see the claw coming: Panther deals +60%.', when: (st, el) => el === 'shadow' && (st.confuse > 0 || st.fear > 0) },
  { id: 'goldrush', name: 'Gold Rush', a: ['crystal', 'light', 'joker'], b: 'midas', mul: 1.5,
    desc: 'Glinting or dazzled foes are worth their weight in gold: Scarab deals +50%.', when: (st, el) => el === 'midas' && (st.glint > 0 || st.dazzle > 0) },
  { id: 'paradox', name: 'Paradox', a: ['echo', 'gadget', 'tempo'], b: 'time', mul: 1.5,
    desc: 'Jolted foes are stuck between moments: Owl deals +50%.', when: (st, el) => el === 'time' && st.shock > 0 },
  { id: 'exploit', name: 'Exploit', a: ['glitch'], b: 'gadget', mul: 1.5,
    desc: 'Corrupted foes are full of holes: Beetle deals +50% to them.', when: (st, el, t) => el === 'gadget' && t && t.glitch && t.glitch.n > 0 },
  { id: 'systemshock', name: 'System Shock', a: ['lightning', 'gadget', 'echo'], b: 'glitch', mul: 1.5,
    desc: 'Jolted foes short out: Wyrm deals +50%.', when: (st, el) => el === 'glitch' && st.shock > 0 },
];
// hitting with these elements leaves a short mark that their combo partner cashes in
const COMBO_MARKS = { crystal: 'glint', joker: 'dazzle', spirit: 'drain', shadow: 'drain', light: 'dazzle', arcane: 'dazzle', void: 'drain' };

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
