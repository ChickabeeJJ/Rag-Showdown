'use strict';
/* =========================================================================
   Meta: daily quests, personal records and the Rift's rogue tamers.
   - Daily quests (reset at 00:00 UTC) are paid in gems, plus a chest for
     finishing all three.
   - Rogue tamers: the Rift's mid-bosses, built like a player (three spirits,
     upgrades, the same energy / ward / dash rules) and scaled to the floor.
   There are no ranks, seasons, trophies, events or leaderboards. Everything is
   stored in the regular save, and nothing about the player is shared.
   ========================================================================= */

const Meta = (() => {
  const DAY = 86400000;
  const today = () => Math.floor(Date.now() / DAY);
  const listeners = [];
  const notify = text => listeners.forEach(cb => { try { cb(text); } catch (e) { /* ignore */ } });

  /* ------------------------------------------------------ rogue tamers */
  // Hollow-touched tamers who kept their bond: a title, a name, three spirits and the
  // upgrades a player at that depth would have.
  const ROGUE_TITLE = ['Rogue Tamer', 'Oathbreaker', 'Hollow Warden', 'Masked Duelist', 'Rift Stalker', 'Ashen Pilgrim'];
  const ROGUE_NAME = ['Vesk', 'Maru', 'Ilse', 'Doran', 'Kaito', 'Sefa', 'Orrin', 'Tamsin', 'Yuro', 'Brannoch', 'Liesl', 'Corvin', 'Nadja', 'Ebbe'];
  const BODIES = ['#2b2d3a', '#3a2c35', '#2c3a36', '#36302a'];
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

  /* ---------------------------------------------------------- quests */
  // type: the counter it listens to. max: progress is the best single value, not a sum.
  const QUEST_POOL = [
    { type: 'kills', n: [25, 40], gems: [30, 45], text: q => `Defeat ${q.n} foes` },
    { type: 'ringouts', n: [8, 14], gems: [35, 50], text: q => `Ring out ${q.n} foes` },
    { type: 'stages', n: [2, 3], gems: [35, 50], text: q => `Clear ${q.n} campaign stages` },
    { type: 'stars3', n: [1, 2], gems: [40, 55], text: q => `Earn 3 stars on ${q.n} stage${q.n > 1 ? 's' : ''}` },
    { type: 'riftFloors', n: [4, 7], gems: [40, 55], text: q => `Clear ${q.n} Rift floors` },
    { type: 'endlessKills', n: [20, 35], gems: [35, 50], text: q => `Defeat ${q.n} foes in Endless` },
    { type: 'combo', n: [8, 12], gems: [30, 45], max: true, text: q => `Reach a ${q.n}× combo` },
    { type: 'parries', n: [4, 8], gems: [35, 50], text: q => `Land ${q.n} Perfect Wards` },
    { type: 'steps', n: [4, 8], gems: [35, 50], text: q => `Land ${q.n} Perfect Steps` },
    { type: 'breaks', n: [6, 10], gems: [30, 45], text: q => `Break ${q.n} foes` },
    { type: 'flowS', n: [1, 2], gems: [45, 60], text: q => `Reach Flow rank S ${q.n} time${q.n > 1 ? 's' : ''}` },
    { type: 'gems', n: [100, 160], gems: [30, 40], text: q => `Earn ${q.n} gems in battle` },
    { type: 'elKills', n: [12, 20], gems: [35, 50], el: true, text: q => `Defeat ${q.n} foes with ${(ELEMENT_BY_ID[q.el] || NEUTRAL).name}` },
  ];
  const POOL_BY_TYPE = Object.fromEntries(QUEST_POOL.map(q => [q.type, q]));
  const DAILY_BONUS = 60;
  const round5 = v => Math.max(1, Math.round(v / 5) * 5);

  function syncDaily() {
    const d = Save.data.daily, t = today();
    // a saved list from an older version can hold quest types that no longer exist
    if (d.day === t && d.list.length && d.list.every(q => POOL_BY_TYPE[q.type])) return d;
    const types = QUEST_POOL.slice().sort(() => Math.random() - 0.5).slice(0, 3);
    d.day = t; d.bonus = false;
    d.list = types.map(p => {
      const n = p.n[0] >= 20 ? round5(rand(p.n[0], p.n[1])) : randi(p.n[0], p.n[1]);
      const q = { type: p.type, n, gems: round5(rand(p.gems[0], p.gems[1])), prog: 0, claimed: false };
      if (p.el) q.el = pick(Save.unlockedElements()).id;
      return q;
    });
    Save.save();
    return d;
  }
  const questText = q => (POOL_BY_TYPE[q.type] || { text: () => q.type }).text(q);

  /* -------------------------------------------------------- tracking */
  function track(type, n = 1, ctx = {}) {
    if (!(n > 0)) return;
    const d = syncDaily();
    for (const q of d.list) {
      if (q.type !== type || q.claimed || q.prog >= q.n || (q.el && q.el !== ctx.el)) continue;
      const p = POOL_BY_TYPE[q.type];
      q.prog = Math.min(q.n, p && p.max ? Math.max(q.prog, n) : q.prog + n);
      if (q.prog >= q.n) notify('QUEST COMPLETE · ' + questText(q).toUpperCase());
    }
  }
  function claimDaily(i) {
    const d = syncDaily(), q = d.list[i];
    if (!q || q.claimed || q.prog < q.n) return 0;
    q.claimed = true; Save.data.essence += q.gems; Save.save();
    return q.gems;
  }
  function claimBonus() {
    const d = syncDaily();
    if (d.bonus || !d.list.every(q => q.claimed)) return 0;
    d.bonus = true; Save.data.essence += DAILY_BONUS; Save.save();
    return DAILY_BONUS;
  }
  function dailyState() {
    const d = syncDaily();
    return {
      list: d.list.map((q, i) => Object.assign({}, q, { i, text: questText(q), done: q.prog >= q.n })),
      bonus: d.bonus, bonusGems: DAILY_BONUS, bonusReady: !d.bonus && d.list.every(q => q.claimed),
      left: (today() + 1) * DAY - Date.now(),
    };
  }
  function claimable() {
    const d = dailyState();
    return { daily: d.list.filter(q => q.done && !q.claimed).length + (d.bonusReady ? 1 : 0) };
  }

  function fmtLeft(ms) {
    const m = Math.max(0, Math.floor(ms / 60000)), dd = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
    return dd > 0 ? `${dd}D ${h}H` : h > 0 ? `${h}H ${mm}M` : `${Math.max(1, mm)}M`;
  }

  return {
    makeRogue, track, claimDaily, claimBonus, dailyState, claimable, fmtLeft, questText,
    onNotify: cb => listeners.push(cb),
  };
})();
