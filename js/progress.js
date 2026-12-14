'use strict';
/* =========================================================================
   Progress: save data, stage/element unlocks, upgrade shop math.
   ========================================================================= */

const UPGRADES = [
  { id: 'vitality', name: 'Vitality', desc: '+20 max health', max: 8, base: 40, color: '#ff5d73', icon: 'heart' },
  { id: 'might', name: 'Might', desc: '+10% damage', max: 8, base: 55, color: '#ffb347', icon: 'sword' },
  { id: 'ward', name: 'Ward', desc: '-6% damage taken', max: 6, base: 50, color: '#a993ff', icon: 'shield' },
  { id: 'focus', name: 'Focus', desc: '-6% power cooldowns', max: 6, base: 60, color: '#59d0ff', icon: 'swirl' },
  { id: 'swift', name: 'Swiftness', desc: '+6% move speed and jump', max: 5, base: 35, color: '#7ee081', icon: 'wing' },
  { id: 'anchor', name: 'Anchor', desc: '-8% knockback taken', max: 5, base: 45, color: '#e0b98f', icon: 'anchor' },
  { id: 'recovery', name: 'Recovery', desc: '+8% healing received', max: 5, base: 45, color: '#68e0a3', icon: 'heal' },
  { id: 'impact', name: 'Impact', desc: '+6% knockback dealt', max: 6, base: 60, color: '#ff8b53', icon: 'burst' },
  { id: 'scavenger', name: 'Scavenger', desc: '+8% essence earned', max: 5, base: 65, color: '#ffd76a', icon: 'crystal' },
];

const Save = (() => {
  const KEY = 'save_v2';
  const fresh = () => ({
    essence: 0,
    stars: {},            // "r-s" -> 1..3
    upgrades: Object.fromEntries(UPGRADES.map(u => [u.id, 0])),
    endlessBest: 0,
    settings: { sfx: true, music: true, shake: true, numbers: true, shaders: false, shadersOptIn: true, perf: false, gfx: 'medium' },
    loadout: ['wind'],
    owned: ['wind'],
    tutorialDone: false,
    seenHelp: false,
    stats: { kills: 0, ringouts: 0, bosses: 0, parries: 0, steps: 0, breaks: 0, flowS: 0 },
    // the Rift (roguelite runs): deepest floor, runs, and how many times each relic was taken
    rift: { best: 0, runs: 0, relics: {} },
    // the Shop: owned / worn cosmetics, and one-run items (counts + the ones armed for the next run)
    cos: { colours: ['snow'], hats: [], colour: 'snow', hat: null, refund2: true },
    items: { n: {}, armed: [] },
  });
  let data = fresh();

  function load() {
    try {
      const raw = Platform.getItem(KEY);
      if (raw) {
        const d = JSON.parse(raw);
        data = Object.assign(fresh(), d);
        data.upgrades = Object.assign(fresh().upgrades, d.upgrades || {});
        data.settings = Object.assign(fresh().settings, d.settings || {});
        // shaders became opt-in: older saves (which stored the old "on" default) start with them off once
        if (!(d.settings && d.settings.shadersOptIn)) { data.settings.shaders = false; data.settings.shadersOptIn = true; }
        // graphics quality replaced the two shader/performance switches: carry the old choice over
        if (!(d.settings && d.settings.gfx)) data.settings.gfx = data.settings.perf ? 'low' : data.settings.shaders ? 'high' : 'medium';
        data.stats = Object.assign(fresh().stats, d.stats || {});
        data.rift = Object.assign(fresh().rift, d.rift || {});
        // older saves carried Arena, event, quest and ad data: none of it is used any more
        for (const k of ['arena', 'ads', 'streak', 'intros', 'event', 'winter', 'trial', 'daily', 'missions']) delete data[k];
        data.cos = Object.assign(fresh().cos, { refund2: false }, d.cos || {});
        refundRetired();
        data.items = Object.assign(fresh().items, d.items || {});
        if (!Array.isArray(data.owned)) data.owned = ['wind'];
      }
    } catch (e) { data = fresh(); }
    reportProgress();
  }
  // the old colours and hats were retired for spirit skins and charms: anything a save bought is
  // given back once as gems (at its old price), and anything worn falls back to the defaults
  function refundRetired() {
    const c = data.cos;
    if (c.refund2 || typeof RETIRED_COSMETICS === 'undefined') return;
    let back = 0;
    const keep = (list, old) => (Array.isArray(list) ? list : []).filter(id => { if (old[id] != null) { back += old[id]; return false; } return true; });
    c.colours = keep(c.colours, RETIRED_COSMETICS.colours);
    if (!c.colours.includes('snow')) c.colours.unshift('snow');
    c.hats = keep(c.hats, RETIRED_COSMETICS.hats);
    if (typeof COLOUR_BY_ID !== 'undefined' && !COLOUR_BY_ID[c.colour]) c.colour = 'snow';
    if (c.hat && typeof HAT_BY_ID !== 'undefined' && !HAT_BY_ID[c.hat]) c.hat = null;
    data.essence = (data.essence || 0) + back;
    c.refund2 = true;
    if (back > 0) c.refunded = back;   // the home screen says so once
    save();
  }
  function save() { try { Platform.setItem(KEY, JSON.stringify(data)); } catch (e) { /* ignore */ } }
  function reportProgress() {
    const completed = Object.values(data.stars || {}).filter(stars => Number(stars) > 0).length;
    Platform.reportProgress(Math.min(100, completed / TOTAL_STAGES * 100));
  }
  function reset() { data = fresh(); save(); reportProgress(); }

  const cleared = (r, s) => (data.stars[stageKey(r, s)] || 0) > 0;
  function stageOpen(r, s) {
    if (r === 0 && s === 0) return true;
    if (s === 0) return cleared(r - 1, STAGES_PER_REALM - 1);
    return cleared(r, s - 1);
  }
  function realmOpen(r) { return stageOpen(r, 0); }
  // elements are bought with gems (essence); Gale is free
  function elementOpen(id) {
    const e = ELEMENT_BY_ID[id];
    return !!e && (e.price === 0 || (data.owned || []).includes(id));
  }
  function grantElement(id) {
    if (!ELEMENT_BY_ID[id] || elementOpen(id)) return false;
    data.owned = (data.owned || []).concat(id);
    save();
    return true;
  }
  function buyElement(id) {
    const e = ELEMENT_BY_ID[id];
    if (!e || e.event || elementOpen(id) || data.essence < e.price) return false;
    data.essence -= e.price;
    data.owned = (data.owned || []).concat(id);
    save();
    return true;
  }
  function unlockedElements() { return ELEMENTS.filter(e => elementOpen(e.id)); }
  function loadout() {
    const l = (data.loadout || []).filter(id => ELEMENT_BY_ID[id] && elementOpen(id)).slice(0, 3);
    return l.length ? l : ['wind'];
  }
  function setLoadout(ids) { data.loadout = ids.slice(0, 3); save(); }
  function totalStars() { return Object.values(data.stars).reduce((a, b) => a + b, 0); }
  function nextStage() {
    for (let r = 0; r < REALMS.length; r++) for (let s = 0; s < STAGES_PER_REALM; s++) if (!cleared(r, s)) return [r, s];
    return [REALMS.length - 1, STAGES_PER_REALM - 1];
  }

  function upgradeCost(id) {
    const u = UPGRADES.find(x => x.id === id), lv = data.upgrades[id];
    if (lv >= u.max) return null;
    return Math.round(u.base * (1 + lv * 0.65 + lv * lv * 0.14));
  }
  function buy(id) {
    const c = upgradeCost(id);
    if (c == null || data.essence < c) return false;
    data.essence -= c;
    data.upgrades[id]++;
    save();
    return true;
  }

  /* derived player stats (from any set of levels, so the Upgrades screen can preview the next one) */
  function statsFor(u) {
    return {
      hp: 120 + u.vitality * 20,
      dmgMul: 1 + u.might * 0.1,
      armor: 1 - u.ward * 0.06,
      cdMul: 1 - u.focus * 0.06,
      speedMul: 1 + u.swift * 0.06,
      jumpMul: 1 + u.swift * 0.03,
      knockMul: 1 - u.anchor * 0.08,
      healMul: 1 + u.recovery * 0.08,
      knockDealtMul: 1 + u.impact * 0.06,
      essenceMul: 1 + u.scavenger * 0.08,
    };
  }
  function playerStats() { return statsFor(data.upgrades); }
  // one number that rises with every upgrade: offence x defence (geometric mean), nudged by utility
  function powerOf(u) {
    const s = statsFor(u);
    const off = s.dmgMul * (1 + (1 - s.cdMul) * 0.8) * (1 + (s.knockDealtMul - 1) * 0.5);
    const def = (s.hp / 120) / s.armor * (1 + (1 - s.knockMul) * 0.5) * (1 + (s.healMul - 1) * 0.5);
    const util = (1 + (s.speedMul - 1) * 0.5) * (1 + (s.essenceMul - 1) * 0.25);
    return Math.round(100 * Math.sqrt(off * def) * util);
  }

  /* records a stage clear; returns {newStars, firstClear} */
  function recordClear(r, s, stars) {
    const k = stageKey(r, s);
    const prev = data.stars[k] || 0;
    if (stars > prev) data.stars[k] = stars;
    save();
    reportProgress();
    return { newStars: Math.max(0, stars - prev), firstClear: prev === 0 };
  }

  return {
    load, save, reset, stageOpen, realmOpen, elementOpen, buyElement, grantElement, unlockedElements, loadout, setLoadout, totalStars, nextStage,
    upgradeCost, buy, playerStats, statsFor, powerOf, recordClear, cleared,
    get data() { return data; },
  };
})();
