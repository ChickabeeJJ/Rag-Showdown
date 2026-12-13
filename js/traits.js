'use strict';
/* =========================================================================
   Traits: one passive per spirit that changes how its tamer plays. They
   apply to every tamer (the hero, rival tamers, online duelists) through a
   handful of seams in game.js: damage dealt / taken, knockback, after a hit
   lands, the beast's Assist, kills, lethal blows, the Step and the bond.
   Trait state lives on the fighter as plain numbers (trN, trT, trUsed) so
   online snapshots carry it. No Math.random here.
   ========================================================================= */

const TRAITS = {
  wind:      { name: 'Skyborne',    short: '+25% damage to foes in the air', out: (f, t) => (t.root && !t.root.grounded ? 1.25 : 1) },
  fire:      { name: 'Rekindle',    short: 'Once per fight, rise again at 30% health', cheat: f => { if (f.trUsed) return false; f.trUsed = true; return true; } },
  water:     { name: 'Undertow',    short: 'Your beast drags foes toward you', assist: (K, f, t) => { const d = Math.sign(f.root.x - t.root.x) || 1; if (t.mode === 'active') { t.root.vx = d * 520 / (t.weight || 1); t.root.vy = Math.min(t.root.vy, -160); } } },
  earth:     { name: 'Bulwark',     short: 'Take 15% less damage on the ground', inn: f => (f.root.grounded ? 0.85 : 1) },
  frost:     { name: 'Pack Hunter', short: 'Beast strikes hit 60% harder and chill', assistMul: 1.6, assist: (K, f, t) => { t.status.chill = Math.max(t.status.chill || 0, 1.6); } },
  lightning: { name: 'Static',      short: 'Every 5th hit arcs into a nearby foe', dealt: (K, f, t, o, dmg) => {
    if ((f.trN || 0) % 5 !== 0) return;
    const tc = t.center();
    for (const u of K.opponents(f)) {
      if (u === t || !u.alive || u.gone) continue;
      const uc = u.center(); if (Math.hypot(uc.x - tc.x, uc.y - tc.y) > 260) continue;
      K.fx.arc(tc.x, tc.y, uc.x, uc.y, '#fff27a', 0.2);
      K.applyHit(f, u, { mv: null, el: f.el, dmg: Math.max(3, dmg * 0.6), knock: 160, lift: 0.15, dirX: Math.sign(uc.x - tc.x) || 1, dirY: 0, idx: P.PELVIS, px: uc.x, py: uc.y, quiet: true, trait: true, noGain: true });
      break;
    }
  } },
  nature:    { name: 'Regrowth',    short: 'Each beast strike heals you 3', assist: (K, f) => K.heal(f, 3) },
  steel:     { name: 'Keen Edge',   short: 'Chain finishers deal +25%', out: (f, t, o, fin) => (fin ? 1.25 : 1) },
  venom:     { name: 'Lingering',   short: 'Beast strikes leave venom', assist: (K, f, t) => { t.status.poison = Math.max(t.status.poison || 0, 3); t.status.poisonDps = Math.max(t.status.poisonDps || 0, 3); } },
  arcane:    { name: 'Ninefold',    short: 'Every 9th hit deals triple damage', out: f => ((f.trN || 0) % 9 === 8 ? 3 : 1) },
  void:      { name: 'Devour',      short: 'Kills restore 12 spirit', kill: (K, f) => K.gainEnergy(f, 12) },
  light:     { name: 'Pride',       short: '+20% damage above 70% health', out: f => (f.hp > f.maxHp * 0.7 ? 1.2 : 1) },
  crystal:   { name: 'Shellguard',  short: 'The first hit every 8 s is halved', inn: f => { if ((f.trT || 0) > 0) return 1; f.trT = 8; return 0.5; }, tick: (f, dt) => { if (f.trT > 0) f.trT = Math.max(0, f.trT - dt); } },
  gravity:   { name: 'Leviathan',   short: 'Your hits knock foes 25% further', knockOut: 1.25 },
  echo:      { name: 'Resound',     short: 'Beast strikes echo into foes nearby', assist: (K, f, t) => {
    const tc = t.center();
    for (const u of K.opponents(f)) {
      if (u === t || !u.alive || u.gone) continue;
      const uc = u.center(); if (Math.hypot(uc.x - tc.x, uc.y - tc.y) > 170) continue;
      K.fx.ring(uc.x, uc.y, '#ffc6a8', 40, 0.2, 3);
      K.applyHit(f, u, { mv: null, el: f.el, dmg: Math.max(2, f.cdmg * 0.5), knock: 220, lift: 0.2, dirX: Math.sign(uc.x - tc.x) || 1, dirY: 0, idx: P.PELVIS, px: uc.x, py: uc.y, quiet: true, trait: true, noGain: true });
    }
  } },
  dragon:    { name: 'Hoard',       short: 'Your Unleash charges 25% faster', bondMul: 1.25 },
  sand:      { name: 'Sting',       short: 'Beast strikes sink foes into the sand', assist: (K, f, t) => { t.status.sink = Math.max(t.status.sink || 0, 1.5); } },
  smoke:     { name: 'Unseen',      short: '+40% damage from behind', out: (f, t) => (t.facing && Math.sign(f.root.x - t.root.x) === -t.facing ? 1.4 : 1) },
  spirit:    { name: 'Soulbind',    short: 'Heal 6% of the damage you deal', dealt: (K, f, t, o, dmg) => K.heal(f, dmg * 0.06) },
  crimson:   { name: 'Bloodscent',  short: '+25% damage to foes under 40% health', out: (f, t) => (t.hp < t.maxHp * 0.4 ? 1.25 : 1) },
  moon:      { name: 'Moonleap',    short: 'One extra jump in the air', on: f => { f.maxJumps = (f.maxJumps || 1) + 1; }, off: f => { f.maxJumps = Math.max(1, (f.maxJumps || 2) - 1); } },
  slime:     { name: 'Rubberhide',  short: 'You are knocked back 20% less', knockIn: 0.8 },
  shadow:    { name: 'Pounce',      short: 'After a perfect Step your next hit deals +60%', perfect: f => { f.trT = 3; }, out: f => { if ((f.trT || 0) <= 0) return 1; f.trT = 0; return 1.6; }, tick: (f, dt) => { if (f.trT > 0) f.trT = Math.max(0, f.trT - dt); } },
  midas:     { name: 'Gilded',      short: 'Every 4th beast strike turns a foe to gold', assist: (K, f, t) => {
    f.trN2 = (f.trN2 || 0) + 1; if (f.trN2 % 4) return;
    t.status.freeze = Math.max(t.status.freeze || 0, t.kind === 'boss' ? 0.4 : 1.1);
    const c = t.center(); K.fx.burst(c.x, c.y, '#ffd34d', 18, 260); K.fx.text(c.x, c.y - 90, 'GILDED', '#ffd34d', 20, { dur: 0.8 });
  } },
  time:      { name: 'Foresight',   short: 'Your perfect-Step window is 50% longer', stepMul: 1.5 },
};

const Traits = (() => {
  let K = null;
  const bind = k => { K = k; };
  // only tamers (fighters with a companion) carry a trait
  const of = f => (f && f.hasComp ? TRAITS[f.el] : null);
  function init(f) {
    f.trN = 0; f.trN2 = 0; f.trT = 0; f.trUsed = false;
    const T = of(f); if (T && T.on) T.on(f);
  }
  // the active spirit changed mid-fight (team swap): move the trait across
  function swap(f, from, to) {
    if (!f || !f.hasComp) return;
    const A = TRAITS[from], B = TRAITS[to];
    if (A && A.off) A.off(f);
    if (B && B.on) B.on(f);
  }
  const out = (f, t, o, fin) => { const T = of(f); return T && T.out ? T.out(f, t, o, fin) : 1; };
  const inn = (f, att, o) => { const T = of(f); return T && T.inn ? T.inn(f, att, o) : 1; };
  const knock = (att, t) => { const A = of(att), B = of(t); return (A && A.knockOut || 1) * (B && B.knockIn || 1); };
  function dealt(f, t, o, dmg) {
    const T = of(f); if (!T || o.trait || o.quiet || dmg <= 0) return;
    f.trN = (f.trN || 0) + 1;
    if (T.dealt) T.dealt(K, f, t, o, dmg);
  }
  const assist = (f, t) => { const T = of(f); if (T && T.assist && t.alive) T.assist(K, f, t); };
  const assistMul = f => { const T = of(f); return T && T.assistMul || 1; };
  const kill = (f, t) => { const T = of(f); if (T && T.kill) T.kill(K, f, t); };
  const cheat = f => { const T = of(f); return !!(T && T.cheat && T.cheat(f)); };
  const perfect = f => { const T = of(f); if (T && T.perfect) T.perfect(f); };
  const stepMul = f => { const T = of(f); return T && T.stepMul || 1; };
  const bondMul = f => { const T = of(f); return T && T.bondMul || 1; };
  const tick = (f, dt) => { const T = of(f); if (T && T.tick) T.tick(f, dt); };
  return { bind, init, swap, out, inn, knock, dealt, assist, assistMul, kill, cheat, perfect, stepMul, bondMul, tick, of };
})();
