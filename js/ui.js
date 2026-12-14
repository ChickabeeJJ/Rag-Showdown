'use strict';
/* =========================================================================
   UI: home, campaign, loadout editor, elements, upgrades, settings/pause/
   results, the battle HUD and touch controls. Stages start immediately
   with the saved loadout; the loadout is edited only when the player
   wants to (home card, map bar or pause menu).
   ========================================================================= */

const UI = (() => {
  const $ = id => document.getElementById(id);
  let current = 'home';
  let mapRealm = 0;
  let codexSel = 'wind';
  let lastStart = null;
  let hudCache = {};
  let coachStep = 0;
  let rotateDismissed = false;
  let returnTo = 'home';

  const colorOf = id => (ELEMENT_BY_ID[id] || NEUTRAL).color;
  // Spirit theme: the lead spirit colours the whole menu (panels, rules, muted text, accent and glow)
  // and picks the home backdrop, the way equipping a new lead should feel like a new world
  const SPIRIT_REALM = { wind: 9, fire: 1, water: 2, earth: 7, frost: 3, lightning: 4, nature: 0, steel: 7, venom: 5, arcane: 6, void: 6, light: 9, crystal: 7, gravity: 6, echo: 7, dragon: 1, sand: 8, smoke: 5, spirit: 0, crimson: 1, moon: 3, slime: 5, shadow: 6, midas: 8, time: 9 };
  const homeRealm = () => SPIRIT_REALM[Save.loadout()[0]] ?? 0;
  function applyAccentTheme(id = Save.loadout()[0]) {
    const el = ELEMENT_BY_ID[id] || NEUTRAL, R = document.documentElement.style;
    const acc = mixHex(el.color, el.deep, 0.3), deep = el.deep;
    const ink = (base, k) => mixHex(base, deep, k);
    const vars = {
      '--acc': acc, '--acc-hi': mixHex(el.color, '#ffffff', 0.35), '--acc-deep': deep, '--acc-glow': rgba(acc, 0.35),
      '--bg': ink('#050c12', 0.08), '--ink': ink('#071119', 0.1), '--ink-1': ink('#0b1823', 0.12), '--ink-2': ink('#102130', 0.14),
      '--ink-3': ink('#172d40', 0.16), '--ink-4': ink('#213c54', 0.18), '--line': ink('#2a4b66', 0.3), '--line-2': ink('#437294', 0.38),
      '--muted': mixHex('#8fb0c7', el.color, 0.22), '--dim': ink('#56778f', 0.25), '--panel': rgba(ink('#09141e', 0.14), 0.9),
    };
    for (const k in vars) R.setProperty(k, vars[k]);
    document.body.dataset.spirit = el.id;
  }
  const hex = (id, cls = '') => `<span class="hex ${cls}" style="--c:${colorOf(id)}">${elementIcon(id)}</span>`;
  const NAME = id => (ELEMENT_BY_ID[id] || NEUTRAL).name.toUpperCase();
  const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ic = (name, cls = '') => `<span class="ic ${cls}" data-icon="${name}"></span>`;
  // key labels follow the player's keyboard layout (AZERTY shows Z/Q/S/D, etc.)
  const keyNames = { KeyW: 'W', KeyA: 'A', KeyS: 'S', KeyD: 'D', KeyQ: 'Q', KeyE: 'E', KeyP: 'P' };
  const key = code => keyNames[code] || code;
  const KEYS = ['CLICK', 'Q', 'E', 'R'];
  const SLOT_LABEL = ['BASIC', 'SPELL I', 'SPELL II', 'UNLEASH'];
  async function loadKeyLayout() {
    try {
      const map = await navigator.keyboard.getLayoutMap();
      for (const c of Object.keys(keyNames)) { const v = map.get(c); if (v && /^\S$/.test(v)) keyNames[c] = v.toUpperCase(); }
      KEYS[1] = key('KeyQ'); KEYS[2] = key('KeyE');
      document.querySelector('.orb-p1 kbd').textContent = KEYS[1];
      document.querySelector('.orb-p2 kbd').textContent = KEYS[2];
      document.querySelectorAll('.sk-key').forEach((k, i) => { k.textContent = KEYS[i + 1]; });
    } catch (e) { /* layout API not available: keep QWERTY labels */ }
  }
  const TIPS = [
    'Knock foes off the islands for an instant ring-out. Hurt foes fly further.',
    'Hitting a spirit\'s weakness deals 160% damage.',
    'A "!" over an enemy means an attack is coming. Jump or dash away.',
    'Careful near edges: falling into the void ends the run.',
    'Frozen foes shatter under the Behemoth and the Rime Spear.',
    'Drench foes with the Kraken, then hit them with the Thunderbird.',
    'Swap spirits mid-fight with 1, 2 and 3 to chain their spells.',
    'Upgrades are permanent. Spend gems between stages.',
  ];

  /* ----------------------------------------------------------- screens */
  function show(name) {
    if (document.body.classList.contains('previewing')) {   // leaving mid-preview
      Game.stopPreview(); Game.hooks.onPreviewMove = null;
      document.body.classList.remove('previewing'); $('previewBar').classList.add('hidden');
    }
    current = name;
    for (const id of ['home', 'map', 'codex', 'forge', 'hub']) $(id).classList.toggle('hidden', id !== name);
    $('hud').classList.toggle('hidden', name !== null);
    document.body.classList.toggle('playing', name === null);
    // the soundtrack plays on the menus and in play alike (it only stops on a defeat screen)
    if (name === 'home') refreshHome();
    Sfx.setMusicPaused(false);
    homeShift();
    fitScreen();
    if (name) Platform.gameplayStop();   // no-op unless gameplay was on
    document.querySelectorAll('.essence-val').forEach(el => { el.textContent = fmt(Save.data.essence); });
  }

  function refreshHome() {
    applyAccentTheme();
    if (Game.state === 'idle' && Game.realmIdx !== homeRealm() && !Game.previewing) Game.idleScene(homeRealm());
    const cos = Save.data.cos;
    if (cos.refunded) { toast(`NEW SHOP: OLD LOOKS REFUNDED +${cos.refunded} GEMS`); delete cos.refunded; Save.save(); }
    const [r, s] = Save.nextStage();
    const all = Object.keys(Save.data.stars).length >= TOTAL_STAGES;
    $('playSub').textContent = all ? 'ALL STAGES CLEAR' : `STAGE ${stageLabel(r, s)} · ${REALMS[r].name.toUpperCase()}`;
    $('endlessSub').textContent = 'BEST ' + Save.data.endlessBest;
    { const sv = Game.riftSave; $('riftSub').textContent = sv ? 'CONTINUE · FLOOR ' + sv.rift.floor : Save.data.rift.best ? 'BEST FLOOR ' + Save.data.rift.best : 'ROGUELITE DIVE'; }
    refreshRail();
    $('homeStars').textContent = Save.totalStars() + '/' + TOTAL_STAGES * 3;
    const cheapest = Math.min(...UPGRADES.map(u => Save.upgradeCost(u.id) ?? Infinity));
    $('homeForge').classList.toggle('hidden', !(cheapest <= Save.data.essence));
    // campaign card: one pip per stage of the current realm
    $('playProg').innerHTML = all ? '' : Array.from({ length: STAGES_PER_REALM }, (_, i) => `<i class="${(Save.data.stars[stageKey(r, i)] || 0) > 0 ? 'on' : i === s ? 'next' : ''}"></i>`).join('');
    const team = Save.loadout().slice(0, 3);
    const lead = ELEMENT_BY_ID[team[0]] || ELEMENTS[0];
    const plate = $('homeLoadout');
    plate.style.setProperty('--c', lead.color); plate.style.setProperty('--d', lead.deep);
    const trait = typeof TRAITS !== 'undefined' && TRAITS[lead.id];
    plate.innerHTML = `<span class="lbl">YOUR DUO</span>
      <div class="lead">${hex(lead.id)}<div class="lead-txt"><b>${(lead.title || lead.name).toUpperCase()}</b><small>${lead.title ? lead.name.toUpperCase() + ' · ' : ''}LEAD SPIRIT</small></div></div>
      ${trait ? `<p class="dp-trait"><b>${trait.name.toUpperCase()}</b> ${trait.short}</p>` : ''}
      <div class="lead-kit">${lead.moves.map((mv, i) => `<span class="lk${i === 3 ? ' ult' : ''}" title="${SLOT_LABEL[i]} · ${mv.name}">${Icons.svg(mv.icon)}</span>`).join('')}</div>
      <div class="dp-foot"><span class="dp-team">${team.length < 2 ? '' : team.map((id, i) => `<span class="dp-mem${i ? '' : ' first'}" title="${(ELEMENT_BY_ID[id] || {}).name || ''}">${hex(id)}</span>`).join('')}</span><button class="btn small" id="homeChange"><b>CHANGE</b></button></div>`;
    Icons.hydrate(plate);
    $('homeChange').onclick = () => { Sfx.ensure(); Sfx.click(); openLoadout(); };
  }

  // Menus that must fit the game frame without a scrollbar: if the content is a little
  // taller than the frame (small windows, banner strip), scale it down to fit.
  const FIT_SCREENS = ['map', 'forge', 'hub'];
  function fitScreen() {
    for (const id of FIT_SCREENS) {
      const el = $(id);
      el.style.setProperty('--fit', 1);
      if (id !== current) continue;
      for (let i = 0; i < 3; i++) {
        const over = el.scrollHeight - el.clientHeight;
        if (over <= 1) break;
        const k = parseFloat(el.style.getPropertyValue('--fit')) || 1;
        el.style.setProperty('--fit', Math.max(0.72, k * el.clientHeight / el.scrollHeight).toFixed(3));
      }
    }
    // the Elements detail pane: scale its content down a little rather than scroll
    const det = $('codexDetail');
    det.style.setProperty('--fit', 1);
    // phones scroll the pane at full size instead: scaling made text and buttons too small to read or tap
    if (current === 'codex' && !document.body.classList.contains('touch')) for (let i = 0; i < 3; i++) {
      if (det.scrollHeight - det.clientHeight <= 1) break;
      const k = parseFloat(det.style.getPropertyValue('--fit')) || 1;
      det.style.setProperty('--fit', Math.max(0.72, k * det.clientHeight / det.scrollHeight).toFixed(3));
    }
  }


  function needGems(short) { Sfx.denied(); toast(`NEED ${short} MORE GEMS`); }



  /* --------------------------------------------------------------- map */
  function openMap(r) {
    const [nr] = Save.nextStage();
    mapRealm = r != null ? r : nr;
    tabPage = null;
    Game.idleScene(mapRealm);
    show('map');
    renderMap();
  }

  // chapter tabs: one row of four, with arrows that page to the next / previous four
  const TAB_PAGE = 4;
  let tabPage = null, tabSlide = '';
  function renderTabs() {
    const tabs = $('realmTabs');
    const pages = Math.ceil(REALMS.length / TAB_PAGE);
    if (tabPage == null) tabPage = Math.floor(mapRealm / TAB_PAGE);
    tabPage = Math.max(0, Math.min(pages - 1, tabPage));
    const first = tabPage * TAB_PAGE;
    const arrow = (dir, label) => `<button type="button" class="tab-arrow ${dir}" aria-label="${label}" ${dir === 'prev' ? (tabPage === 0 ? 'disabled' : '') : (tabPage === pages - 1 ? 'disabled' : '')}>${ic('back')}</button>`;
    const oldRow = tabSlide && tabs.querySelector('.tab-page');
    const ghost = oldRow ? oldRow.cloneNode(true) : null;
    tabs.innerHTML = `${arrow('prev', 'Previous chapters')}<div class="tab-view"><div class="tab-page"></div></div>${arrow('next', 'Next chapters')}`;
    const row = tabs.querySelector('.tab-page');
    REALMS.slice(first, first + TAB_PAGE).forEach((realm, j) => {
      const i = first + j, open = Save.realmOpen(i);
      const b = document.createElement('button');
      b.className = (i === mapRealm ? 'active' : '') + (open ? '' : ' locked');
      b.style.setProperty('--c', realm.tint);
      b.innerHTML = `<small>${i + 1}</small>${realm.name.toUpperCase()}${open ? '' : '<span class="ic" data-icon="lock"></span>'}`;
      b.title = realm.name;
      b.onclick = () => {
        if (!open) { Sfx.denied(); toast(`DEFEAT ${REALMS[i - 1].boss.name.toUpperCase()} FIRST`); return; }
        Sfx.click(); mapRealm = i; Game.idleScene(i); renderMap();
      };
      row.appendChild(b);
    });
    // slide: the old page leaves one way while the new one comes in from the other side
    if (ghost && row.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const d = tabSlide === 'from-right' ? 1 : -1, opt = { duration: 340, easing: 'cubic-bezier(.25,.8,.25,1)' };
      ghost.classList.add('ghost'); ghost.setAttribute('aria-hidden', 'true');
      ghost.querySelectorAll('button').forEach(x => { x.tabIndex = -1; });
      row.parentNode.appendChild(ghost);
      ghost.animate([{ transform: 'translateX(0)', opacity: 1 }, { transform: `translateX(${-d * 100}%)`, opacity: 0 }], opt).onfinish = () => ghost.remove();
      row.animate([{ transform: `translateX(${d * 100}%)`, opacity: 0 }, { transform: 'translateX(0)', opacity: 1 }], opt);
    }
    tabSlide = '';
    tabs.querySelector('.tab-arrow.prev').onclick = () => { Sfx.click(); tabPage--; tabSlide = 'from-left'; renderTabs(); };
    tabs.querySelector('.tab-arrow.next').onclick = () => { Sfx.click(); tabPage++; tabSlide = 'from-right'; renderTabs(); };
    Icons.hydrate(tabs);
  }

  function renderMap() {
    if (tabPage != null && Math.floor(mapRealm / TAB_PAGE) !== tabPage && !$('realmTabs').contains(document.activeElement)) tabPage = null;
    renderTabs();
    const realm = REALMS[mapRealm];
    const aff = AFFINITY[realm.element];
    const stars = Array.from({ length: STAGES_PER_REALM }, (_, s) => Save.data.stars[stageKey(mapRealm, s)] || 0).reduce((a, b) => a + b, 0);
    $('realmHead').innerHTML = `<h3>${realm.name.toUpperCase()}</h3>
      <span class="tag">${hex(realm.element)} ${NAME(realm.element)} FOES</span>
      <span class="tag">${aff.weak.map(w => hex(w)).join('')} WEAK TO</span>
      <span class="tag"><span class="ic star" data-icon="star"></span> ${stars}/${STAGES_PER_REALM * 3}</span>`;
    const [nr, ns] = Save.nextStage();
    const grid = $('stageGrid');
    grid.innerHTML = '';
    grid.className = 'stage-grid';
    grid.classList.toggle('nine', mapRealm === 0);
    if (mapRealm === 0) {
      // stage 0: the tutorial the first time, afterwards a sandbox to try elements on a dummy
      const done = Save.data.tutorialDone;
      const z = document.createElement('button');
      z.className = 'stage-card zero';
      z.style.setProperty('--c', realm.tint);
      z.innerHTML = `<span class="n">0</span><span class="ic zero-ic" data-icon="${done ? 'target' : 'book'}"></span><small>${done ? 'TESTING' : 'TUTORIAL'}</small>`;
      z.onclick = () => { Sfx.click(); done ? startTesting() : startTutorial(); };
      grid.appendChild(z);
    }
    for (let s = 0; s < STAGES_PER_REALM; s++) {
      const open = Save.stageOpen(mapRealm, s);
      const st = Save.data.stars[stageKey(mapRealm, s)] || 0;
      const boss = s === STAGES_PER_REALM - 1;
      const unlock = elementUnlockedBy(mapRealm, s);
      const cur = mapRealm === nr && s === ns && !st;
      const el = document.createElement('button');
      el.title = boss ? realm.boss.name : GOALS[stageGoal(mapRealm, s)].name + ': ' + GOALS[stageGoal(mapRealm, s)].desc;
      el.className = 'stage-card' + (boss ? ' boss' : '') + (!open ? ' locked' : cur ? ' current' : '');
      el.style.setProperty('--c', realm.tint);
      el.innerHTML = `<span class="n">${open ? (boss ? '<span class="ic" data-icon="crown"></span>' : s + 1) : '<span class="ic" data-icon="lock"></span>'}</span>
        <span class="stars">${[1, 2, 3].map(k => `<span class="ic${k <= st ? ' on' : ''}" data-icon="star"></span>`).join('')}</span>
        <small>${boss ? 'BOSS' : stageLabel(mapRealm, s) + ' · ' + GOAL_SHORT[stageGoal(mapRealm, s)]}</small>
        ${open && !boss ? `<span class="goal-ic" data-icon="${GOALS[stageGoal(mapRealm, s)].icon}"></span>` : ''}
        ${unlock && !st ? `<span class="reward" title="Unlocks ${unlock.name}">${hex(unlock.id)}</span>` : ''}`;
      el.onclick = () => {
        if (!open) { Sfx.denied(); toast('CLEAR THE PREVIOUS STAGE FIRST'); return; }
        Sfx.click(); const r = mapRealm; startStage(r, s);
      };
      grid.appendChild(el);
    }
    Icons.hydrate($('realmHead')); Icons.hydrate(grid);
    fitScreen();
  }

  /* --------------------------------------------------- element browser */
  // Shared by the Elements screen and the loadout picker. Built to stay readable with
  // any number of elements: a search box, filter chips with live counts, an A-Z sort and
  // a dense auto-filling grid of tiles that scrolls on its own while the rest stays put.
  const SHOWS = [['all', 'ALL'], ['owned', 'OWNED'], ['locked', 'LOCKED']];
  const TYPES = [['all', 'ANY'], ['melee', 'MELEE'], ['ranged', 'RANGED']];
  const mainType = e => (e.moves[0].type === 'melee' ? 'melee' : 'ranged');
  function elMatch(e, f, skipShow) {
    const open = Save.elementOpen(e.id);
    if (!skipShow && ((f.show === 'owned' && !open) || (f.show === 'locked' && open))) return false;
    if (f.type !== 'all' && mainType(e) !== f.type) return false;
    const q = f.q.trim().toLowerCase();
    if (q && !(e.name.toLowerCase().includes(q) || e.moves.some(m => m.name.toLowerCase().includes(q)))) return false;
    return true;
  }
  function elList(f) {
    const list = ELEMENTS.filter(e => elMatch(e, f));
    if (f.sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
    return list;
  }
  function chipsHtml(f) {
    const pool = ELEMENTS.filter(e => elMatch(e, f, true));
    const n = { all: pool.length, owned: pool.filter(e => Save.elementOpen(e.id)).length };
    n.locked = n.all - n.owned;
    return `<div class="chips show" role="group" aria-label="Show">${SHOWS.map(([k, l]) => `<button type="button" class="chip${f.show === k ? ' on' : ''}" data-show="${k}" aria-pressed="${f.show === k}">${l}<i>${n[k]}</i></button>`).join('')}</div>
      <div class="chips tail"><button type="button" class="chip${f.type !== 'all' ? ' on' : ''}" data-type title="Main attack: tap to cycle">${ic(f.type === 'melee' ? 'fist' : f.type === 'ranged' ? 'fireball' : 'swirl')}${TYPES.find(t => t[0] === f.type)[1]}</button><button type="button" class="chip" data-sort title="Sort order: tap to switch">${ic('ranks')}${f.sort === 'name' ? 'A–Z' : 'PRICE'}</button></div>`;
  }
  function mountTools(root, f, onChange) {
    root.innerHTML = `<label class="search">${ic('search')}<input type="search" placeholder="Search spirits or spells" value="${esc(f.q)}" autocomplete="off" spellcheck="false" maxlength="24" aria-label="Search elements"><button type="button" class="clear${f.q ? '' : ' hidden'}" aria-label="Clear search">${ic('close')}</button></label><div class="tool-chips"></div>`;
    const inp = root.querySelector('input'), clr = root.querySelector('.clear'), chips = root.querySelector('.tool-chips');
    const drawChips = () => {
      chips.innerHTML = chipsHtml(f);
      Icons.hydrate(chips);
      chips.querySelectorAll('[data-show]').forEach(b => b.onclick = () => { Sfx.click(); f.show = b.dataset.show; update(); });
      chips.querySelector('[data-type]').onclick = () => { Sfx.click(); f.type = TYPES[(TYPES.findIndex(t => t[0] === f.type) + 1) % TYPES.length][0]; update(); };
      chips.querySelector('[data-sort]').onclick = () => { Sfx.click(); f.sort = f.sort === 'name' ? 'price' : 'name'; update(); };
    };
    const update = () => { clr.classList.toggle('hidden', !f.q); drawChips(); onChange(); };
    inp.oninput = () => { f.q = inp.value; update(); };
    inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape' && f.q) { e.preventDefault(); inp.value = ''; f.q = ''; update(); } };
    clr.onclick = () => { Sfx.click(); inp.value = ''; f.q = ''; update(); inp.focus(); };
    Icons.hydrate(root);
    drawChips();
  }
  function tileHtml(e, { on = false, slot = 0 } = {}) {
    const open = Save.elementOpen(e.id);
    const cost = open ? '' : `<i class="et-cost">${ic('gem', 'gem')}${fmt(e.price)}</i>`;
    return `<button type="button" class="et${on ? ' on' : ''}${open ? '' : ' locked'}" data-el="${e.id}" style="--c:${e.color}" title="${e.name}" aria-label="${e.name}${open ? '' : ', locked'}${slot ? ', equipped in slot ' + slot : ''}">
      ${hex(e.id, open ? '' : 'locked')}<b${e.name.length > 9 ? ' class="long"' : ''}>${e.name.toUpperCase()}</b>${cost}${slot ? `<i class="et-slot">${slot}</i>` : ''}${open ? '' : `<span class="et-lock">${ic('lock')}</span>`}</button>`;
  }
  const emptyHtml = f => `<div class="et-empty">${ic('search')}<b>NO MATCHES</b><small>${f.q ? `Nothing called "${esc(f.q)}"` : 'Nothing fits these filters'}</small></div>`;

  /* ---------------------------------------------------- loadout editor */
  const loFilter = { q: '', show: 'all', type: 'all', sort: 'price' };
  function openLoadout(after, back) {
    let sel = Save.loadout().slice();
    const inFight = Game.state === 'play';
    applyAccentTheme(sel[0]);
    modal(`
      <div class="lo-head">
        <button type="button" class="round sheet-back" id="loBack" aria-label="Back">${ic('back')}</button>
        <h2>YOUR SPIRITS</h2>
        <div class="lo-slots" id="loSlots"></div>
      </div>
      <div class="el-tools compact" id="loTools"></div>
      <div class="el-grid lo-grid" id="loGrid"></div>
      <div class="lo-foot"><button class="btn primary" id="loDone"><b>DONE</b></button></div>`, sh => {
      const slots = sh.querySelector('#loSlots'), grid = sh.querySelector('#loGrid');
      const drawSlots = () => {
        slots.innerHTML = [0, 1, 2].map(i => `<button type="button" class="lo-slot" data-slot="${i}" aria-label="${sel[i] ? `Remove ${NAME(sel[i])} from slot ${i + 1}` : `Slot ${i + 1} empty`}" ${sel[i] ? '' : 'disabled'}>${sel[i] ? hex(sel[i]) : '<span class="empty"></span>'}<small>${sel[i] ? `${i + 1} · ${NAME(sel[i])}` : `${i + 1} · EMPTY`}</small></button>`).join('');
        Icons.hydrate(slots);
        slots.querySelectorAll('.lo-slot:not(:disabled)').forEach(slot => slot.onclick = () => {
          Sfx.click();
          sel.splice(Number(slot.dataset.slot), 1);
          refresh();
        });
      };
      const drawGrid = () => {
        const list = elList(loFilter);
        const own = list.filter(e => Save.elementOpen(e.id)), locked = list.filter(e => !Save.elementOpen(e.id));
        grid.innerHTML = !list.length ? emptyHtml(loFilter)
          : own.map(e => tileHtml(e, { on: sel.includes(e.id), slot: sel.indexOf(e.id) + 1 })).join('')
            + (locked.length ? `<div class="et-divider"><span>${ic('lock')}LOCKED · ${locked.length}</span><small>${inFight ? 'Unlock them from the Spirits menu' : 'Tap one to see how to unlock it'}</small></div>${locked.map(e => tileHtml(e)).join('')}` : '');
        Icons.hydrate(grid);
        grid.querySelectorAll('.et').forEach(b => b.onclick = () => {
          const id = b.dataset.el;
          if (!Save.elementOpen(id)) {
            if (inFight) { Sfx.denied(); toast('UNLOCK IT FROM THE SPIRITS MENU'); return; }
            Sfx.click(); closeModal(); codexSel = id; openCodex(); return;
          }
          Sfx.click();
          if (sel.includes(id)) sel = sel.filter(x => x !== id);
          else if (sel.length < 3) sel.push(id);
          else { sel.shift(); sel.push(id); }
          refresh();
        });
      };
      // nothing equipped: DONE greys out, and only explains itself when pressed
      const refresh = () => { applyAccentTheme(sel[0]); drawSlots(); drawGrid(); sh.querySelector('#loDone').classList.toggle('is-off', !sel.length); };
      mountTools(sh.querySelector('#loTools'), loFilter, drawGrid);
      refresh();
      // the back arrow saves like DONE, but with nothing equipped it discards the edits
      sh.querySelector('#loBack').onclick = () => {
        if (sel.length) { sh.querySelector('#loDone').click(); return; }
        Sfx.click(); applyAccentTheme();
        toast('CHANGES DISCARDED');
        back ? back() : (after ? after() : closeModal());
      };
      sh.querySelector('#loDone').onclick = () => {
        if (!sel.length) { Sfx.denied(); toast('BOND WITH AT LEAST ONE SPIRIT'); return; }
        Sfx.click(); Save.setLoadout(sel);
        applyAccentTheme();
        if (current === 'home') refreshHome();
        if (current === 'codex') renderCodex();
        after ? after() : closeModal();
      };
    }, 'wide loadout');
  }

  /* -------------------------------------------------------------- codex */
  const cxFilter = { q: '', show: 'all', type: 'all', sort: 'price' };
  function openCodex(tab) {
    show('codex');
    mountTools($('codexTools'), cxFilter, renderCodexList);
    renderCodex();
    setShopTab(tab || 'elements');
    const on = $('codexList').querySelector('.et.on');
    if (on) on.scrollIntoView({ block: 'nearest' });
  }

  /* --------------------------------------------------------------- shop */
  // the Shop: Elements (the element browser above) plus Items, Accessories and Colours
  let shopTab = 'elements';
  const shopSel = { items: ITEMS[0].id, hats: HATS[0].id, colours: 'snow' };
  function setShopTab(t) {
    shopTab = t;
    $('shopTabs').querySelectorAll('button').forEach(b => {
      b.classList.toggle('active', b.dataset.shop === t);
      b.onclick = () => { if (shopTab !== b.dataset.shop) { Sfx.click(); setShopTab(b.dataset.shop); } };
    });
    Icons.hydrate($('shopTabs'));
    const els = t === 'elements';
    $('codex').querySelector('.codex').classList.toggle('hidden', !els);
    $('shopPane').classList.toggle('hidden', els);
    $('codexCountPill').classList.toggle('ghost', !els);   // keeps its space, so the bar doesn't shift
    if (!els) renderShop();
    fitScreen();
  }
  function shopStatus(kind, def) {
    const owned = kind === 'hat' ? Cosmetics.ownsHat(def.id) : Cosmetics.ownsColour(def.id);
    const worn = kind === 'hat' ? Cosmetics.hat() === def.id : Cosmetics.colour().id === def.id;
    if (worn) return `<span class="sh-st worn">${ic('check')}WORN</span>`;
    if (owned) return '<span class="sh-st owned">OWNED</span>';
    return `<span class="sh-st price${Save.data.essence >= def.price ? ' can' : ''}">${ic('gem', 'gem')}${def.price}</span>`;
  }
  // shop item art: static on the cards and slots, gently animated in the detail panel
  function sizeCanvas(cv) {
    const w = cv.clientWidth || 40, h = cv.clientHeight || 40;
    return [PixelPipe.pixCanvas(cv, w, h), w, h];
  }
  function paintItems(root) {
    root.querySelectorAll('canvas[data-item]').forEach(cv => { const [g, w, h] = sizeCanvas(cv); Cosmetics.drawItem(g, cv.dataset.item, w / 2, h / 2, Math.min(w, h) * 0.42); });
  }
  function liveItem(cv, id) {
    if (!cv) return;
    const [g, w, h] = sizeCanvas(cv), t0 = performance.now();
    const tick = now => {
      if (!cv.isConnected) return;
      const t = (now - t0) / 1000;
      g.clearRect(0, 0, w, h);
      Cosmetics.drawItem(g, id, w / 2, h / 2 + Math.sin(t * 1.6) * h * 0.02, Math.min(w, h) * 0.4, t);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  function renderShop() {
    const grid = $('shopGrid');
    if (shopTab === 'items') {
      const armed = Cosmetics.armed();
      grid.className = 'shop-grid items';
      grid.innerHTML = ITEMS.map(it => `<button type="button" class="sh-card item${shopSel.items === it.id ? ' on' : ''}${armed.includes(it.id) ? ' armed' : ''}" data-id="${it.id}" style="--c:${it.color}">
        <span class="sh-item-ic"><canvas data-item="${it.id}"></canvas></span><b>${it.name.toUpperCase()}</b>
        <span class="sh-count">×${Cosmetics.count(it.id)}</span>${armed.includes(it.id) ? '<span class="sh-armed">ARMED</span>' : ''}
        <span class="sh-st price${Save.data.essence >= it.price ? ' can' : ''}">${ic('gem', 'gem')}${it.price}</span></button>`).join('');
    } else {
      const kind = shopTab === 'hats' ? 'hat' : 'colour', list = shopTab === 'hats' ? HATS : COLOURS;
      grid.className = 'shop-grid ' + shopTab;
      grid.innerHTML = (kind === 'hat' ? [`<button type="button" class="sh-card none${!Cosmetics.hat() ? ' worn-c' : ''}${shopSel.hats === null ? ' on' : ''}" data-id=""><canvas class="sh-thumb" data-thumb="hat:"></canvas><b>NONE</b>${!Cosmetics.hat() ? `<span class="sh-st worn">${ic('check')}WORN</span>` : '<span class="sh-st owned">TAKE OFF</span>'}</button>`] : []).concat(list.map(d => `<button type="button" class="sh-card${(shopTab === 'hats' ? shopSel.hats : shopSel.colours) === d.id ? ' on' : ''}" data-id="${d.id}">
        <canvas class="sh-thumb" data-thumb="${kind}:${d.id}"></canvas><b>${d.name.toUpperCase()}</b>${shopStatus(kind, d)}</button>`)).join('');
      // static thumbnails: charms close up on the hero's head, skins on the whole body
      grid.querySelectorAll('canvas[data-thumb]').forEach(cv => {
        const [k, id] = cv.dataset.thumb.split(':');
        const w = 76, h = 76, g = PixelPipe.pixCanvas(cv, w, h);
        if (k === 'hat') Cosmetics.drawMannequin(g, w / 2 - 2, h * 2.2, 1.25, Cosmetics.colour().id, id || null, 0.6, (ELEMENT_BY_ID[Save.loadout()[0]] || NEUTRAL).color, Save.loadout()[0]);
        else Cosmetics.drawMannequin(g, w / 2 - 2, h * 0.98, 0.5, id, Cosmetics.hat(), 0, (ELEMENT_BY_ID[Save.loadout()[0]] || NEUTRAL).color, Save.loadout()[0]);
      });
    }
    Icons.hydrate(grid); paintItems(grid);
    grid.querySelectorAll('.sh-card').forEach(b => b.onclick = () => {
      Sfx.click();
      const id = b.dataset.id || null;
      shopSel[shopTab] = id;
      grid.querySelectorAll('.sh-card.on').forEach(x => x.classList.remove('on'));
      b.classList.add('on');
      renderShopDetail();
    });
    renderShopDetail();
    document.querySelectorAll('.essence-val').forEach(el => { el.textContent = fmt(Save.data.essence); });
  }
  function renderShopDetail() {
    const det = $('shopDetail');
    if (shopTab === 'items') {
      const it = ITEM_BY_ID[shopSel.items], n = Cosmetics.count(it.id), armed = Cosmetics.armed();
      const isArmed = armed.includes(it.id);
      det.innerHTML = `<div class="sd-item" style="--c:${it.color}"><span class="sh-item-ic big"><canvas id="sdItem"></canvas></span></div>
        <div class="sd-body"><small class="kicker">ONE-RUN BOOST</small><h3>${it.name.toUpperCase()}</h3><p>${it.desc}.</p>
          <div class="sd-own">YOU HAVE <b>${n}</b></div>
          <div class="sd-btns">
            <button class="btn${Save.data.essence >= it.price ? ' primary' : ''}" id="sdBuy">${ic('gem')}<b>BUY · ${it.price}</b></button>
            <button class="btn${isArmed ? ' primary' : ''}" id="sdArm" ${!n && !isArmed ? 'disabled' : ''}><b>${isArmed ? 'ARMED · TAP TO DISARM' : 'ARM FOR NEXT RUN'}</b></button>
          </div>
          <div class="sd-slots"><small>ARMED FOR YOUR NEXT RUN (${armed.length}/${ITEM_ARM_MAX})</small><div>${[0, 1].map(k => armed[k] ? `<span class="slot" style="--c:${ITEM_BY_ID[armed[k]].color}"><canvas data-item="${armed[k]}"></canvas>${ITEM_BY_ID[armed[k]].name.toUpperCase()}</span>` : '<span class="slot empty">EMPTY</span>').join('')}</div>
          <p class="fine">Armed items are used up when your next stage, Endless run or Rift run starts.</p></div>
        </div>`;
      Icons.hydrate(det); paintItems(det); liveItem(det.querySelector('#sdItem'), it.id);
      det.querySelector('#sdBuy').onclick = () => {
        if (Cosmetics.buyItem(it.id)) { Sfx.pickup(); toast(`PURCHASED ${it.name.toUpperCase()}`); renderShop(); }
        else needGems(it.price - Save.data.essence, () => renderShop());
      };
      det.querySelector('#sdArm').onclick = () => {
        if (Cosmetics.toggleArm(it.id)) { Sfx.click(); renderShop(); }
        else { Sfx.denied(); toast(n ? `ONLY ${ITEM_ARM_MAX} ITEMS CAN BE ARMED` : 'BUY ONE FIRST'); }
      };
      return;
    }
    const kind = shopTab === 'hats' ? 'hat' : 'colour';
    const id = shopTab === 'hats' ? shopSel.hats : shopSel.colours;
    const def = id ? (kind === 'hat' ? HAT_BY_ID[id] : COLOUR_BY_ID[id]) : null;
    const owned = !def || (kind === 'hat' ? Cosmetics.ownsHat(id) : Cosmetics.ownsColour(id));
    const worn = kind === 'hat' ? Cosmetics.hat() === id : Cosmetics.colour().id === id;
    let btns = '';
    if (!def) btns = `<button class="btn${Cosmetics.hat() ? ' primary' : ''}" id="sdEquip" ${Cosmetics.hat() ? '' : 'disabled'}><b>${Cosmetics.hat() ? 'REMOVE YOUR CHARM' : 'NO CHARM SET'}</b></button>`;
    else if (owned) btns = worn ? (kind === 'hat' ? '<button class="btn" id="sdUnequip"><b>REMOVE</b></button>' : '<button class="btn" disabled><b>WORN</b></button>') : '<button class="btn primary" id="sdEquip"><b>WEAR IT</b></button>';
    else btns = `<button class="btn${Save.data.essence >= def.price ? ' primary' : ''}" id="sdBuy">${ic('gem')}<b>BUY · ${def.price}</b></button>`;
    det.innerHTML = `<div class="sd-preview"><canvas id="sdCanvas"></canvas></div>
      <div class="sd-body">
        <small class="kicker">${kind === 'hat' ? 'CHARM' : 'SKIN'}</small>
        <h3>${def ? def.name.toUpperCase() : 'NO CHARM'}</h3>
        <p>${kind === 'hat' ? (def ? 'Floats with your hero in every fight.' : 'No charm: just your spirit\'s hair and band.') : 'Your hero\'s skin in every fight. Your spirit paints its markings on top.'}</p>
        <div class="sd-btns">${btns}</div>
      </div>`;
    Icons.hydrate(det);
    const look = () => ({ colour: kind === 'colour' && def ? def.id : Cosmetics.colour().id, hat: kind === 'hat' ? id : Cosmetics.hat(), accent: (ELEMENT_BY_ID[Save.loadout()[0]] || NEUTRAL).color, el: Save.loadout()[0] });
    Cosmetics.liveMannequin(det.querySelector('#sdCanvas'), look);
    const on = (sel, fn) => { const b = det.querySelector(sel); if (b) b.onclick = fn; };
    on('#sdBuy', () => {
      if (Cosmetics.buy(kind, id)) { Sfx.unlock(); Cosmetics.equip(kind, id); toast(`PURCHASED ${def.name.toUpperCase()}`); renderShop(); }
      else needGems(def.price - Save.data.essence, () => renderShop());
    });
    on('#sdEquip', () => { Sfx.click(); Cosmetics.equip(kind, def ? id : null); renderShop(); });
    on('#sdUnequip', () => { Sfx.click(); Cosmetics.equip('hat', null); renderShop(); });
  }
  function renderCodex() { renderCodexList(); renderCodexDetail(); }
  function renderCodexList() {
    const list = $('codexList');
    const els = elList(cxFilter), lo = Save.loadout();
    list.innerHTML = els.length ? els.map(e => tileHtml(e, { on: e.id === codexSel, slot: lo.indexOf(e.id) + 1 })).join('') : emptyHtml(cxFilter);
    Icons.hydrate(list);
    list.querySelectorAll('.et').forEach(b => b.onclick = () => {
      Sfx.click(); codexSel = b.dataset.el;
      list.querySelectorAll('.et.on').forEach(x => x.classList.remove('on'));
      b.classList.add('on');
      renderCodexDetail();
      // stacked layout: bring the details into view
      if (getComputedStyle($('codex').querySelector('.codex')).gridTemplateColumns.split(' ').length < 2) $('codexDetail').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    $('codexCount').textContent = Save.unlockedElements().length + '/' + ELEMENTS.length;
  }
  function renderCodexDetail() {
    const e = ELEMENT_BY_ID[codexSel] || ELEMENTS[0];
    const open = Save.elementOpen(e.id);
    const lo = Save.loadout(), slot = lo.indexOf(e.id) + 1;
    if (open) Game.setPreviewElement(e.id);
    const det = $('codexDetail');
    det.style.setProperty('--c', e.color);
    let unlock = '';
    if (!open) {
      unlock = `<div class="buy-row"><p>Unlock ${e.name} with gems from battles, pickups and stage clears.</p><button class="btn${Save.data.essence >= e.price ? ' primary' : ''}" id="buyEl">${ic('gem')}<b>UNLOCK · ${e.price}</b></button></div>`;
    }
    const tags = [mainType(e) === 'melee' ? '<span class="melee">MELEE</span>' : '<span class="ranged">RANGED</span>', slot ? `<span class="eq">EQUIPPED · SLOT ${slot}</span>` : ''].join('');
    det.innerHTML = `
      <div class="cd-head">${hex(e.id, open ? '' : 'locked')}<div class="cd-title"><h3>${e.name.toUpperCase()}</h3><div class="cd-tags">${tags}</div><p>${e.blurb}</p></div>
        <div class="cd-btns"><button class="btn small preview-btn" id="previewEl">${ic('play')}<b>PREVIEW</b></button>${open ? `<button class="btn small${slot ? '' : ' primary'}" id="equipEl"><b>${slot ? 'UNEQUIP' : 'EQUIP'}</b></button>` : ''}</div></div>
      ${unlock}
      <div class="kit">${e.moves.map((mv, i) => `
        <div class="kit-card k${i}${open ? '' : ' locked'}">
          <div class="kit-top"><span class="move-ic" style="--c:${e.color};--d:${e.deep}">${ic(mv.icon)}</span>
            <div class="kit-name"><small>${SLOT_LABEL[i]}</small><h4>${mv.name.toUpperCase()}</h4></div><kbd>${KEYS[i]}</kbd></div>
          <p>${mv.desc}</p>
          <div class="kit-meta">${i === 0 ? `<span class="chain"><i></i><i></i><i class="fin"></i>3-HIT CHAIN</span><span>+${mv.gain || 7} ENERGY / HIT</span>`
            : i === 3 ? '<span class="bondreq">NEEDS FULL BOND</span><span>MANIFESTS YOUR SPIRIT</span>'
            : `<span class="cost">${mv.cost || 0} ENERGY</span><span>${mv.cd}S COOLDOWN</span>`}${mv.type === 'melee' || (i === 0 && mv.melee) ? '<span class="melee">CLOSE</span>' : i === 0 ? '<span class="ranged">RANGED</span>' : ''}</div>
        </div>`).join('')}</div>
      ${(() => {
        const mine = COMBOS.filter(cb => cb.b === e.id || cb.a.includes(e.id));
        if (!mine.length) return '';
        return `<div class="combos"><h4>COMBOS · ${mine.length}</h4><div class="combo-grid">${mine.map(cb => `
          <div class="combo-card">
            ${(() => { const alts = cb.b === e.id ? cb.a.filter(id => ELEMENT_BY_ID[id]).slice(0, 3) : [e.id];
              // alternatives overlap in one short row ("any of these + that"), so the card never wraps
              return `<div class="pair" title="${alts.map(NAME).join(' or ')} + ${NAME(cb.b)}"><span class="alts${alts.length > 1 ? ' many' : ''}">${alts.map(id => hex(id)).join('')}</span><span class="plus">+</span>${hex(cb.b)}</div>`; })()}
            <div><b>${cb.name.toUpperCase()}</b><p>${cb.desc}</p></div>
          </div>`).join('')}</div></div>`;
      })()}`;
    Icons.hydrate(det);
    requestAnimationFrame(fitScreen);
    det.scrollTop = 0;
    det.querySelector('#previewEl').onclick = () => { Sfx.click(); previewFrom = 'codex'; openPreview(e); };
    const eq = det.querySelector('#equipEl');
    if (eq) eq.onclick = () => {
      let l = Save.loadout();
      if (l.includes(e.id)) {
        if (l.length <= 1) { Sfx.denied(); toast('KEEP AT LEAST ONE SPIRIT BONDED'); return; }
        l = l.filter(x => x !== e.id);
      } else { if (l.length >= 3) l.shift(); l.push(e.id); }
      Sfx.click(); Save.setLoadout(l); applyAccentTheme(); renderCodex();
      toast(l.includes(e.id) ? `${e.name.toUpperCase()} EQUIPPED` : `${e.name.toUpperCase()} UNEQUIPPED`);
    };
    const buy = det.querySelector('#buyEl');
    if (buy) buy.onclick = () => {
      if (Save.buyElement(e.id)) {
        Sfx.unlock();
        const l = Save.loadout(); if (l.length < 3 && !l.includes(e.id)) Save.setLoadout(l.concat(e.id));
        toast(`PURCHASED ${e.name.toUpperCase()}`);
        show('codex'); renderCodex();
      } else needGems(e.price - Save.data.essence, () => renderCodexDetail());
    };
  }

  /* ------------------------------------------------------------ preview */
  // watch an element's whole kit in action before buying or equipping it
  let previewFrom = 'codex';
  function openPreview(e) {
    if (current !== 'hub') previewFrom = 'codex';
    const bar = $('previewBar');
    bar.style.setProperty('--c', e.color);
    bar.innerHTML = `<div class="pv-head">${hex(e.id)}<div><small>PREVIEW</small><b>${e.name.toUpperCase()}</b></div></div>
      <div class="pv-moves">${e.moves.map((mv, i) => `<div class="pv-move" data-i="${i}"><span class="move-ic" style="--c:${e.color};--d:${e.deep}">${Icons.svg(mv.icon)}</span><div><b>${mv.name.toUpperCase()}</b><small>${SLOT_LABEL[i]}</small></div></div>`).join('')}</div>
      <button class="btn primary small" id="pvBack"><b>BACK</b></button>`;
    Icons.hydrate(bar);
    document.body.classList.add('previewing');
    $(previewFrom).classList.add('hidden');
    bar.classList.remove('hidden');
    Game.hooks.onPreviewMove = slot => bar.querySelectorAll('.pv-move').forEach(m => m.classList.toggle('on', +m.dataset.i === slot));
    Game.startPreview(e.id);
    $('pvBack').onclick = () => { Sfx.click(); closePreview(); };
  }
  function closePreview() {
    if (!document.body.classList.contains('previewing')) return;
    Game.stopPreview();
    Game.hooks.onPreviewMove = null;
    document.body.classList.remove('previewing');
    $('previewBar').classList.add('hidden');
    $(previewFrom).classList.remove('hidden');
    if (previewFrom === 'hub') renderHub(); else renderCodex();
  }

  /* ----------------------------------------------------------- records */
  // your own records (nothing here is shared with anyone)
  function openHub() { show('hub'); renderHub(); }
  function renderHub() {
    const body = $('hubBody');
    body.innerHTML = recordsTab();
    Icons.hydrate(body);
    document.querySelectorAll('.essence-val').forEach(el => { el.textContent = fmt(Save.data.essence); });
    bindHub(body);
    fitScreen();
  }

  function recordsTab() {
    const d = Save.data, S = d.stats, R = d.rift;
    const cleared = Object.values(d.stars).filter(v => v > 0).length;
    const fav = Object.entries(R.relics || {}).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => RELIC_BY_ID[id]).filter(Boolean);
    const stats = [
      ['rift', 'RIFT BEST FLOOR', fmt(R.best)], ['infinity', 'ENDLESS BEST', fmt(d.endlessBest)], ['star', 'CAMPAIGN STARS', `${Save.totalStars()}/${TOTAL_STAGES * 3}`],
      ['map', 'STAGES CLEARED', `${cleared}/${TOTAL_STAGES}`], ['sword', 'FOES DEFEATED', fmt(S.kills)], ['burst', 'RING OUTS', fmt(S.ringouts)],
      ['crown', 'BOSSES BEATEN', fmt(S.bosses)], ['ward', 'PERFECT WARDS', fmt(S.parries || 0)], ['dash', 'PERFECT STEPS', fmt(S.steps || 0)],
      ['crush', 'BREAKS', fmt(S.breaks || 0)], ['star', 'UNLEASHES', fmt(S.unleashes || 0)], ['paw', 'SPIRITS', `${Save.unlockedElements().length}/${ELEMENTS.length}`],
    ];
    return `<div class="hub-grid records-tab">
      <div class="card panel rec-hero">
        ${accountRow()}
        <div class="rec-hero-ol"><canvas id="recCanvas"></canvas><div class="pf-lo">${Save.loadout().map(id => hex(id)).join('')}</div></div>
        <div class="rec-rift">
          <small>THE RIFT</small><b>${ic('rift')}FLOOR ${fmt(R.best)}</b><span>${fmt(R.runs)} RUN${R.runs === 1 ? '' : 'S'}</span>
          ${fav.length ? `<div class="rec-relics"><small>FAVOURITE RELICS</small>${fav.map(r => `<span class="relic-chip" style="--c:${RARITY_COL[r.rarity]}">${ic(r.icon)}${r.name.toUpperCase()}</span>`).join('')}</div>` : ''}
          <button class="btn primary" id="recRift">${ic('play')}<b>ENTER THE RIFT</b></button>
        </div>
      </div>
      <div class="card panel">
        <div class="panel-head"><h4>${ic('trophy')}LIFETIME</h4></div>
        <div class="pf-stats">${stats.map(([i, l, v]) => `<div class="ol">${ic(i)}<b>${v}</b><small>${l}</small></div>`).join('')}</div>
      </div>
    </div>`;
  }

  function bindHub(body) {
    const on = (sel, fn) => body.querySelectorAll(sel).forEach(b => { b.onclick = () => fn(b); });
    on('#recAcct', () => accountTap());
    on('#recRift', () => { Sfx.click(); openRift(); });
    const cv = body.querySelector('#recCanvas');
    if (cv) Cosmetics.liveMannequin(cv, () => ({ colour: Cosmetics.colour().id, hat: Cosmetics.hat(), accent: (ELEMENT_BY_ID[Save.loadout()[0]] || NEUTRAL).color, el: Save.loadout()[0] }));
  }

  // home: the records card in the bottom-right corner
  function refreshRail() {
    $('railRecords').title = `Records · Rift ${Save.data.rift.best} · Endless ${Save.data.endlessBest}`;
  }

  /* -------------------------------------------------------------- rift */
  // The Rift button drops straight into a dive. Only a suspended run asks first: continue it or start over.
  function openRift() {
    const R = Save.data.rift, sv = Game.riftSave;
    if (!sv) { closeModal(); barWipe(() => launch({ mode: 'rift' })); return; }
    modal(`<div class="rift-intro rift-cont">
        <div class="ri-head"><small>THE RIFT · BEST FLOOR ${R.best}</small><h2>CONTINUE PREVIOUS RUN?</h2></div>
        <div class="ri-saved ol"><div class="ri-floor"><small>FLOOR</small><b>${sv.rift.floor}</b></div><div><small>RUN IN PROGRESS</small><div class="ri-chips"><span>${Math.round(sv.p.hp)} HP</span><span>${sv.rift.relics.length} RELIC${sv.rift.relics.length === 1 ? '' : 'S'}</span></div></div></div>
        <div class="actions"><button class="btn" id="riNew"><b>NEW RUN</b></button><button class="btn primary" id="riCont">${ic('play')}<b>CONTINUE</b></button></div>
      </div>`, sh => {
      Icons.hydrate(sh);
      const cont = sh.querySelector('#riCont'), nw = sh.querySelector('#riNew');
      cont.onclick = () => { Sfx.click(); closeModal(); barWipe(() => resumeRift()); };
      nw.onclick = () => {
        Sfx.click();
        if (nw.dataset.armed) { Save.data.riftRun = null; Save.save(); refreshHome(); closeModal(); barWipe(() => launch({ mode: 'rift' })); return; }
        nw.dataset.armed = 1; nw.classList.add('danger'); nw.querySelector('b').textContent = 'ABANDON FLOOR ' + sv.rift.floor + '?';
      };
    }, 'rift');
  }
  // three relics after each floor; the run waits until one is taken
  function riftPick(choices, floor) {
    const owned = (Game.run && Game.run.rift) ? Game.run.rift.relics : [];
    const count = id => owned.filter(x => x === id).length;
    modal(`<div class="relic-pick">
        <small class="rp-sub">FLOOR ${floor} CLEARED · CHOOSE A RELIC</small>
        <h2>RELICS</h2>
        <div class="relic-row">${choices.map(r => `<button class="relic ol r-${r.rarity}" data-relic="${r.id}" style="--c:${RARITY_COL[r.rarity]}">
          <span class="rl-rar">${r.rarity.toUpperCase()}${count(r.id) ? ` · OWNED ×${count(r.id)}` : ''}</span>
          <span class="rl-ic">${ic(r.icon)}</span><b>${r.name.toUpperCase()}</b><p>${r.desc}</p></button>`).join('')}</div>
        ${owned.length ? `<div class="rp-owned">${owned.map(id => RELIC_BY_ID[id]).map(r => `<span class="relic-chip sm" style="--c:${RARITY_COL[r.rarity]}" title="${r.name}">${ic(r.icon)}</span>`).join('')}</div>` : ''}
      </div>`, sh => {
      Icons.hydrate(sh);
      sh.querySelectorAll('[data-relic]').forEach(b => b.onclick = () => {
        Sfx.unlock(); closeModal();
        // the next floor is a new realm: cover the swap with the bar wipe
        const id = b.dataset.relic;
        barWipe(() => Game.riftChoose(id));
      });
    }, 'relics', true);
  }

  // a black-bar wipe that covers a scene change
  function barWipe(mid) {
    const b = $('bars');
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { mid(); return; }
    b.className = 'in';
    Sfx.whoosh();
    setTimeout(() => {
      mid();
      // hold the cover a beat so the arena is built before the bars lift
      setTimeout(() => { b.className = 'out'; setTimeout(() => { b.className = ''; }, 1500); }, 220);
    }, 1300);
  }

  /* -------------------------------------------------------------- forge */
  // Upgrades: a hero summary (live figure, Spirit Power, key stats) and the nine upgrades in three
  // groups, each showing exactly what the next level changes (current -> next, from Save.statsFor)
  const FORGE_GROUPS = [
    { id: 'off', name: 'OFFENSE', icon: 'sword', ids: ['might', 'impact', 'focus'] },
    { id: 'def', name: 'DEFENSE', icon: 'shieldUi', ids: ['vitality', 'ward', 'anchor', 'recovery'] },
    { id: 'util', name: 'UTILITY', icon: 'wing', ids: ['swift', 'scavenger'] },
  ];
  const pct = (v, sign) => { const n = Math.round(Math.abs(v) * 100); return `${n ? sign : ''}${n}%`; };
  const UP_STAT = {
    vitality: ['Max health', s => `${s.hp}`],
    might: ['Damage', s => pct(s.dmgMul - 1, '+')],
    ward: ['Damage taken', s => pct(1 - s.armor, '-')],
    focus: ['Cooldowns', s => pct(1 - s.cdMul, '-')],
    swift: ['Speed', s => pct(s.speedMul - 1, '+')],
    anchor: ['Knockback taken', s => pct(1 - s.knockMul, '-')],
    recovery: ['Healing', s => pct(s.healMul - 1, '+')],
    impact: ['Knockback dealt', s => pct(s.knockDealtMul - 1, '+')],
    scavenger: ['Gems earned', s => pct(s.essenceMul - 1, '+')],
  };
  let forgeShown = null;   // the Spirit Power last drawn, so a purchase can tick it up
  const FORGE_TIERS = [[0, 'INITIATE'], [6, 'ADEPT'], [14, 'WARDEN'], [24, 'CHAMPION'], [36, 'ASCENDANT'], [48, 'SOVEREIGN']];
  const forgeTier = r => { let t = FORGE_TIERS[0][1]; for (const [req, name] of FORGE_TIERS) if (r >= req) t = name; return t; };
  function openForge() { forgeShown = null; show('forge'); renderForge(); }
  function renderForge(boughtId) {
    const grid = $('forgeGrid');
    const lv = Save.data.upgrades, gems = Save.data.essence;
    const st = Save.playerStats(), power = Save.powerOf(lv);
    const ranks = UPGRADES.reduce((a, u) => a + lv[u.id], 0), maxRanks = UPGRADES.reduce((a, u) => a + u.max, 0);
    // the cheapest upgrade you can buy right now gets a BEST VALUE tag + Quick Upgrade button
    let best = null, bestCost = Infinity;
    for (const u of UPGRADES) { const c = Save.upgradeCost(u.id); if (c != null && c <= gems && c < bestCost) { best = u.id; bestCost = c; } }
    const bestUp = best ? UPGRADES.find(u => u.id === best) : null;
    const chips = [
      ['heart', 'HEALTH', st.hp],
      ['sword', 'DAMAGE', pct(st.dmgMul - 1, '+')],
      ['shieldUi', 'ARMOR', pct(1 - st.armor, '')],
      ['swirl', 'COOLDOWN', pct(1 - st.cdMul, '-')],
      ['wing', 'SPEED', pct(st.speedMul - 1, '+')],
      ['crystal', 'GEMS', pct(st.essenceMul - 1, '+')],
    ];
    const head = `<div class="card fg-hero">
        <div class="fg-fig"><span class="fg-tier">${forgeTier(ranks)}</span><canvas id="forgeCanvas"></canvas></div>
        <div class="fg-sum">
          <div class="fg-sum-top"><small>SPIRIT POWER</small><span>${Math.round(ranks / maxRanks * 100)}%</span></div>
          <div class="fg-pw"><b class="fg-power" id="forgePower">${forgeShown != null ? forgeShown : power}</b></div>
          <div class="fg-rank"><div class="fg-rbar"><i style="width:${(ranks / maxRanks * 100).toFixed(1)}%"></i></div><span>${ranks}/${maxRanks} RANKS</span></div>
          <div class="fg-chips">${chips.map(([i, l, v]) => `<span>${ic(i)}<b>${v}</b><small>${l}</small></span>`).join('')}</div>
          ${bestUp ? `<button class="btn primary fg-quick" data-buy="${bestUp.id}" aria-label="Upgrade ${bestUp.name} for ${fmt(bestCost)} gems">${ic('bolt')}<small class="fq-k">UPGRADE</small><span class="fq-cost">${ic('gem', 'gem')}<b>${fmt(bestCost)}</b></span><b class="fq-n">${bestUp.name.toUpperCase()}</b></button>` : ''}
        </div>
      </div>`;
    const card = u => {
      const n = lv[u.id], cost = Save.upgradeCost(u.id), maxed = cost == null, can = !maxed && gems >= cost;
      const [label, fmtV] = UP_STAT[u.id];
      const nextLv = maxed ? null : { ...lv, [u.id]: n + 1 };
      const cur = fmtV(st), next = maxed ? '' : fmtV(Save.statsFor(nextLv));
      const pwrDelta = maxed ? 0 : Math.max(1, Save.powerOf(nextLv) - power);
      const btn = maxed ? `<span class="up-max">${ic('crown')}<b>MAX</b></span>`
        : `<button class="btn up-buy${can ? ' primary' : ' short'}" data-buy="${u.id}" aria-label="Upgrade ${u.name} for ${cost} gems">
            <span class="up-cost">${ic('gem')}<b>${fmt(cost)}</b></span>${can ? '' : `<small>NEED ${fmt(cost - gems)}</small>`}</button>`;
      return `<div class="card up${maxed ? ' maxed' : ''}${can ? ' can' : ''}${boughtId === u.id ? ' bought' : ''}" data-up="${u.id}" style="--c:${u.color}">
          <span class="up-ic">${ic(u.icon === 'shield' ? 'shieldUi' : u.icon)}<em>${n}</em></span>
          <div class="up-body">
            <div class="up-name"><h4>${u.name.toUpperCase()}</h4>${best === u.id ? '<span class="up-best">BEST VALUE</span>' : (!maxed ? `<span class="up-pwr">+${pwrDelta} PWR</span>` : '')}<span class="up-lv">LV ${n}/${u.max}</span></div>
            <p>${label} <b>${cur}</b>${maxed ? '' : `<i class="up-arr">${ic('next')}</i><b class="up-next">${next}</b>`}</p>
            <div class="meter">${Array.from({ length: u.max }, (_, i) => `<i class="${i < n ? 'on' : ''}${boughtId === u.id && i === n - 1 ? ' new' : ''}"></i>`).join('')}</div>
          </div>
          ${btn}
        </div>`;
    };
    grid.innerHTML = head + FORGE_GROUPS.map(g => `<section class="fg-group fg-${g.id}">
        <h3>${ic(g.icon)}${g.name}</h3>${g.ids.map(id => card(UPGRADES.find(u => u.id === id))).join('')}</section>`).join('');
    grid.querySelectorAll('[data-buy]').forEach(b => {
      b.onclick = () => {
        const id = b.dataset.buy, cost = Save.upgradeCost(id);
        if (cost == null) return;
        const before = Save.powerOf(Save.data.upgrades);
        if (Save.buy(id)) {
          (Sfx.upgrade || Sfx.unlock)();
          forgeShown = before; show('forge'); renderForge(id);
          tickPower(before, Save.powerOf(Save.data.upgrades));
        }
        else needGems(cost - Save.data.essence);
      };
    });
    Icons.hydrate(grid);
    const cv = grid.querySelector('#forgeCanvas');
    if (cv) Cosmetics.liveMannequin(cv, () => ({ colour: Cosmetics.colour().id, hat: Cosmetics.hat(), accent: (ELEMENT_BY_ID[Save.loadout()[0]] || NEUTRAL).color, el: Save.loadout()[0] }));
    fitScreen();
  }
  // the Spirit Power number counts up to its new value, with a small +N that floats off
  function tickPower(from, to) {
    const el = $('forgePower');
    forgeShown = null;
    if (!el || to <= from) { if (el) el.textContent = to; return; }
    const pop = document.createElement('span');
    pop.className = 'fg-gain'; pop.textContent = `+${to - from}`;
    el.parentNode.appendChild(pop);
    setTimeout(() => pop.remove(), 1100);
    const t0 = performance.now(), dur = 600;
    const step = now => {
      if (!el.isConnected) return;
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = Math.round(from + (to - from) * e);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /* -------------------------------------------------------------- modal */
  // keep: re-render the open sheet in place (no pop animation, scroll kept)
  function modal(html, onOpen, cls = '', keep = false) {
    const m = $('modal'), s = $('sheet');
    const top = s.scrollTop;
    s.className = 'sheet ' + cls;
    s.innerHTML = html;
    Icons.hydrate(s);
    m.classList.remove('hidden');
    if (keep) s.scrollTop = top;
    else { s.scrollTop = 0; s.style.animation = 'none'; void s.offsetWidth; s.style.animation = ''; }
    onOpen && onOpen(s);
  }

  function closeModal() { $('modal').classList.add('hidden'); }

  // the combat guide: the ideas the fight is built on
  function openGuide() {
    const touch = document.body.classList.contains('touch');
    const k = (desk, tch) => touch ? tch : desk;
    const rows = [
      ['bolt', 'SPIRIT ENERGY', `Every basic hit builds energy (it also trickles back over time). Spells spend it: the cost is on each spell. ${k('Q / E', 'The small orbs')} cast them.`],
      ['swirl', 'WEAVE', 'The third hit of your basic chain is a finisher. Land it and your next spell within 1.5s is Woven: 40% cheaper and 25% stronger.'],
      ['dash', 'SPIRIT STEP', `${k('SHIFT', 'The dash orb')} bursts you sideways through attacks (2 charges that refill). Step through a hit as it lands for a Perfect Step: nearby foes slow to a crawl (Spirit Time) and your next hit is a +50% Counter. A step also cancels a basic attack's follow-through.`],
      ['ward', 'WARD', `${k('Hold F or right-click', 'Hold the shield orb')} to Ward: you take a quarter of the damage, but it drains energy. Ward the instant a hit lands for a Perfect Ward: no damage, projectiles fly back, attackers stagger, and you gain energy and Bond.`],
      ['crush', 'BREAK', 'Foes carry a Break gauge under their health. Spells and Unleashes fill it fastest. A Broken foe is helpless and takes 50% more damage; defeat it while Broken to Purify it for bonus energy, Bond and gems.'],
      ['swords', 'DIRECTIONAL BASICS', `${k('Hold W', 'Push the stick up')} and attack to LAUNCH a foe (you rise with it). Attack in the air for an AIR STRING that keeps it up; ${k('hold S', 'pull the stick down')} in the air to SPIKE it into the ground for a bounce. Attack right after a Step to LUNGE. Each repeat lifts less, so mix them up.`],
      ['bolt', 'CANCELS', 'A basic that connects can be cut straight into a spell or Unleash. A spell that has gone off can be cut into a Step.'],
      ['star', 'BOND & UNLEASH', `Dealing and taking damage fills your Bond, and varied play (mixing basics, spells, launchers, perfect wards and steps) fills it faster. When it is full, ${k('press R', 'tap the glowing orb')} to Unleash: your spirit manifests and you are untouchable while it acts.`],
    ];
    modal(`<h2>HOW TO FIGHT</h2>
      <div class="guide">${rows.map(([icn, t, d], i) => `<div class="g-row" style="--i:${i}"><span class="g-ic">${ic(icn)}</span><div><b>${t}</b><p>${d}</p></div></div>`).join('')}</div>
      <p class="fine center">Foes read you now: they guard, hop back and punish whiffs. Break a guard by hitting it hard, or step behind it. Knocking anyone off the islands still wins the fight.</p>
      <div class="actions"><button class="btn primary" id="gBack"><b>GOT IT</b></button></div>`, sh => { sh.querySelector('#gBack').onclick = () => { Sfx.click(); closeModal(); }; }, 'guide-sheet');
  }
  const modalOpen = () => !$('modal').classList.contains('hidden');

  const GFX_NOTE = {
    low: 'Biome lighting and grade, lighter weather. Best for older phones.',
    medium: 'Adds soft shadows, fog, short god rays and world bloom.',
    high: 'Adds full god rays, wide bloom, bounce light, swaying grass and caustics.',
  };
  function openSettings(fromPause) {
    const st = Save.data.settings;
    const rows = [['sfx', 'SOUND'], ['music', 'MUSIC'], ['shake', 'SCREEN SHAKE'], ['numbers', 'DAMAGE NUMBERS']];
    const GFX = [['low', 'LOW'], ['medium', 'MEDIUM'], ['high', 'HIGH']];
    modal(`
      <h2>SETTINGS</h2>
      <div class="toggles">${rows.map(([k, label]) => `<button class="toggle${st[k] ? ' on' : ''}" data-k="${k}">${label}<span class="sw"></span></button>`).join('')}</div>
      <div class="gfx-row"><span>GRAPHICS</span><nav class="seg gfx-seg">${GFX.map(([k, l]) => `<button data-gfx="${k}" class="${st.gfx === k ? 'active' : ''}">${l}</button>`).join('')}</nav></div>
      <p class="fine center gfx-note">${GFX_NOTE[st.gfx]}</p>
      ${document.body.classList.contains('touch') ? '' : `<div class="keys">
        <span><kbd>${key('KeyA')}</kbd><kbd>${key('KeyD')}</kbd></span><span>Move, <kbd>${key('KeyS')}</kbd> to drop through</span>
        <span><kbd>${key('KeyW')}</kbd><kbd>SPACE</kbd></span><span>Jump, again in the air</span>
        <span><kbd>CLICK</kbd></span><span>Main attack toward the cursor</span>
        <span><kbd>${KEYS[1]}</kbd><kbd>${KEYS[2]}</kbd></span><span>Spells (cost spirit energy)</span>
        <span><kbd>SHIFT</kbd></span><span>Spirit Step: dash through attacks (2 charges)</span>
        <span><kbd>F</kbd><kbd>RIGHT-CLICK</kbd></span><span>Hold to Ward · tap as a hit lands to deflect it</span>
        <span><kbd>R</kbd></span><span>Unleash (when your Bond is full)</span>
        <span><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd></span><span>Swap spirit</span>
        <span><kbd>${key('KeyP')}</kbd></span><span>Pause</span>
      </div>`}
      <div class="actions"><button class="btn primary" id="setBack"><b>${fromPause ? 'BACK' : 'DONE'}</b></button><button class="btn danger" id="setReset"><b>RESET</b></button></div>
      <div class="legal-links"><button data-legal="terms">TERMS OF USE</button><i></i><button data-legal="privacy">PRIVACY POLICY</button></div>`, s => {
      s.querySelectorAll('.toggle').forEach(t => t.onclick = () => {
        const k = t.dataset.k;
        if ((k === 'sfx' || k === 'music') && Platform.muteAudio) { toast('MUTED BY PLATFORM SETTINGS'); return; }
        st[k] = !st[k];
        t.classList.toggle('on', st[k]);
        applySettings(); Save.save(); refreshMuteBtn(); Sfx.click();
      });
      s.querySelectorAll('[data-gfx]').forEach(b => b.onclick = () => {
        if (st.gfx === b.dataset.gfx) return;
        // update the switch in place: re-opening the sheet would replay its entrance animation
        st.gfx = b.dataset.gfx; applySettings(); Save.save(); Sfx.click();
        s.querySelectorAll('[data-gfx]').forEach(x => x.classList.toggle('active', x === b));
        s.querySelector('.gfx-note').textContent = GFX_NOTE[st.gfx];
      });
      s.querySelector('#setBack').onclick = () => { Sfx.click(); fromPause ? openPause() : closeModal(); };
      s.querySelector('#setReset').onclick = () => confirmReset(fromPause);
      s.querySelectorAll('[data-legal]').forEach(b => b.onclick = () => { Sfx.click(); openLegal(b.dataset.legal, () => openSettings(fromPause)); });
    });
  }

  // Terms of Use / Privacy Policy (text in js/legal.js, also served as terms.html and privacy.html)
  function openLegal(kind = 'terms', back = closeModal) {
    const tab = (k, label) => `<button data-lk="${k}" class="${k === kind ? 'active' : ''}">${label}</button>`;
    modal(`
      <h2>${kind === 'terms' ? 'TERMS OF USE' : 'PRIVACY POLICY'}</h2>
      <nav class="seg legal-tabs">${tab('terms', 'TERMS')}${tab('privacy', 'PRIVACY')}</nav>
      <article class="legal-doc">${LEGAL[kind]()}</article>
      <div class="actions"><button class="btn primary" id="lgBack"><b>BACK</b></button></div>`, s => {
      s.querySelectorAll('[data-lk]').forEach(b => b.onclick = () => { if (b.dataset.lk !== kind) { Sfx.click(); openLegal(b.dataset.lk, back); } });
      s.querySelector('#lgBack').onclick = () => { Sfx.click(); back(); };
    }, 'legal');
  }

  function confirmReset(fromPause) {
    modal(`<h2 class="lose">RESET PROGRESS?</h2><p class="tip">Stars, gems, upgrades and spirits will be erased.</p>
      <div class="actions"><button class="btn" id="rsNo"><b>CANCEL</b></button><button class="btn danger" id="rsYes"><b>ERASE</b></button></div>`, s => {
      s.querySelector('#rsNo').onclick = () => openSettings(fromPause);
      s.querySelector('#rsYes').onclick = () => { Save.reset(); applySettings(); closeModal(); Game.idleScene(homeRealm()); show('home'); toast('PROGRESS RESET'); };
    });
  }

  function applySettings() {
    const st = Save.data.settings;
    Sfx.setSfx(st.sfx); Sfx.setMusic(st.music);
    // Cinematic shaders: rim light, depth, bloom, grade and vignette in the final pass (off by default).
    // Performance mode: no bloom, fewer particles and weather, a 1x overlay canvas.
    // Graphics quality: LOW = flat light, lighter weather and a 1x overlay; MEDIUM = the cinematic
    // pass (light, shadow, fog, grade); HIGH adds bloom, god rays, light spill and lens effects
    const q = st.gfx || 'medium';
    st.shaders = true; st.perf = q === 'low';
    if (typeof PixelPipe !== 'undefined') { PixelPipe.cinematic = true; PixelPipe.bloom = q === 'high'; PixelPipe.quality = { low: 0, medium: 1, high: 2 }[q] ?? 1; }
    if (typeof Island !== 'undefined') Island.wind = q !== 'low';
    if (typeof FX !== 'undefined') FX.lite = !!st.perf;
    document.body.classList.toggle('lite', !!st.perf);
    if (applySettings.perf !== !!st.perf) { const first = applySettings.perf === undefined; applySettings.perf = !!st.perf; if (!first) Game.resize(); }
  }

  // automatic quality: if a fight runs well under frame rate for a few seconds, step graphics down once
  function lowerGfx() {
    const st = Save.data.settings, next = { high: 'medium', medium: 'low' }[st.gfx];
    if (!next) return;
    st.gfx = next; applySettings(); Save.save();
    toast(`GRAPHICS SET TO ${next.toUpperCase()} FOR SMOOTHER PLAY`);
  }

  function openPause() {
    if (Game.online) { if (NET.match && !NET.ended) netPause(); return; }
    if (Game.state !== 'play' || (Game.run && Game.run.rift && Game.run.rift.picking)) return;
    Game.paused = true; Platform.gameplayStop();
    const R = Game.run && Game.run.rift;
    const label = Game.mode === 'stage' ? `${REALMS[lastStart.r].name.toUpperCase()} · ${stageLabel(lastStart.r, lastStart.s)}` : Game.mode === 'tutorial' ? 'TRAINING' : Game.mode === 'test' ? 'TESTING' : Game.mode === 'rift' ? `THE RIFT · FLOOR ${R ? R.floor : 1}` : 'ENDLESS';
    const relics = R && R.relics.length ? `<div class="rp-owned center">${R.relics.map(id => RELIC_BY_ID[id]).map(r => `<span class="relic-chip sm" style="--c:${RARITY_COL[r.rarity]}" title="${r.name}: ${r.desc}">${ic(r.icon)}</span>`).join('')}</div>` : '';
    modal(`
      <h2>PAUSED</h2>
      <p class="sub">${label}</p>
      ${relics}
      <div class="pause-stack">
        <button class="btn primary" id="pResume"><b>RESUME</b></button>
        <button class="btn" id="pRestart"><b>RESTART</b></button>
        <button class="btn" id="pLoadout"><b>CHANGE SPIRITS</b></button>
        <button class="btn" id="pSettings"><b>SETTINGS</b></button>
        <button class="btn danger" id="pQuit"><b>QUIT TO MENU</b></button>
      </div>`, s => {
      s.querySelector('#pResume').onclick = resume;
      s.querySelector('#pRestart').onclick = () => { Sfx.click(); closeModal(); Game.quit(); relaunch(); };
      s.querySelector('#pLoadout').onclick = () => { Sfx.click(); openLoadout(() => { closeModal(); Game.quit(); relaunch(); toast('RESTARTED WITH NEW SPIRITS'); }, openPause); };
      s.querySelector('#pSettings').onclick = () => openSettings(true);
      s.querySelector('#pQuit').onclick = () => {
        Sfx.click(); closeModal();
        Game.quit();
        Game.idleScene(homeRealm());
        show('home');
      };
    }, 'pause');
  }
  function resume() {
    Sfx.click(); closeModal();
    if (!Game.paused) return;
    Game.paused = false;
    if (Game.state === 'play') Platform.gameplayStart();
  }

  /* ------------------------------------------------------------ results */
  function resultActions(secondary, primary) { return `<div class="actions result-actions">${secondary}${primary}</div>`; }
  function showResult(res) {
    $('bossBar').classList.add('hidden');
    renderResult(res);
  }
  function renderResult(res) {
    // combat grade: rewards style (combos, perfect wards and steps, breaks, Unleashes), not just survival
    const score = res.bestCombo + res.parries * 4 + res.steps * 4 + res.purified * 3 + res.breaks * 2 + res.unleashes * 3 + res.ringouts + res.flowBest * 6 + res.flowS * 8;
    const grade = !res.won && res.mode === 'stage' ? '' : score >= 80 ? 'S' : score >= 45 ? 'A' : score >= 22 ? 'B' : 'C';
    // lean summary: grade + two headline numbers (the detailed style stats live in the profile)
    const tiles = `<div class="stat-tiles">${grade ? `<div class="grade g${grade}"><b>${grade}</b><small>GRADE</small></div>` : `<div><b>${res.unleashes || 0}</b><small>UNLEASHES</small></div>`}<div><b>${res.kills}</b><small>DEFEATED</small></div><div><b>${res.bestCombo}</b><small>BEST COMBO</small></div></div>`;
    const reward = `<div class="payout"><span class="ic" data-icon="gem"></span><span id="payoutNum">+${res.essence}</span></div>`;
    // no ads anywhere: no ad-for-reward offers
    const bonusOffer = '';
    const bindBonus = () => {};
    if (res.mode === 'rift') {
      const relics = res.relics.length ? `<div class="rp-owned center">${res.relics.map(id => RELIC_BY_ID[id]).map(r => `<span class="relic-chip sm" style="--c:${RARITY_COL[r.rarity]}" title="${r.name}">${ic(r.icon)}</span>`).join('')}</div>` : '';
      modal(`
        <h2 class="${res.best ? 'win' : 'lose'}">${res.best ? 'NEW DEPTH!' : 'THE RIFT CLAIMS YOU'}</h2>
        <div class="result-content">
          <p class="sub">REACHED FLOOR ${res.floor} · BEST ${res.bestFloor}</p>
          ${relics}${tiles}${reward}
          <p class="tip">${pick(TIPS)}</p>
        </div>
        ${resultActions(bonusOffer + '<button class="btn" id="rMenu"><b>HOME</b></button><button class="btn" id="rForge"><b>UPGRADES</b></button>', '<button class="btn primary" id="rAgain"><b>DIVE AGAIN</b></button>')}`, s => {
        bindBonus(s);
        s.querySelector('#rMenu').onclick = toMenu;
        s.querySelector('#rForge').onclick = () => { Sfx.click(); closeModal(); Game.idleScene(homeRealm()); returnTo = 'home'; openForge(); };
        s.querySelector('#rAgain').onclick = () => { Sfx.click(); closeModal(); Platform.maybeMidgame(() => startRift(), { kind: 'retry' }); };
      }, 'result');
      return;
    }
    if (res.mode === 'endless') {
      modal(`
        <h2 class="${res.best ? 'win' : ''}">${res.best ? 'NEW RECORD!' : 'RUN OVER'}</h2>
        <div class="result-content">
          <p class="sub">${res.kills} DEFEATED · BEST ${res.bestKills}</p>
          ${tiles}${reward}
        </div>
        ${resultActions(bonusOffer + '<button class="btn" id="rMenu"><b>HOME</b></button>', '<button class="btn primary" id="rAgain"><b>AGAIN</b></button>')}`, s => {
        bindBonus(s);
        s.querySelector('#rMenu').onclick = () => { Sfx.click(); closeModal(); Game.idleScene(homeRealm()); show('home'); };
        s.querySelector('#rAgain').onclick = () => { Sfx.click(); closeModal(); Platform.maybeMidgame(() => startEndless(), { kind: 'retry' }); };
      }, 'result');
      return;
    }
    const { r, s } = res;
    const boss = s === STAGES_PER_REALM - 1;
    if (res.won) {
      const nextR = s + 1 < STAGES_PER_REALM ? r : r + 1;
      const nextS = s + 1 < STAGES_PER_REALM ? s + 1 : 0;
      const hasNext = nextR < REALMS.length;
      const u = res.unlocked;
      modal(`
        <h2 class="win">${boss ? 'REALM CONQUERED!' : 'VICTORY!'}</h2>
        <div class="result-content">
          <div class="big-stars">${[1, 2, 3].map(k => `<span class="ic${k <= res.stars ? ' on' : ''}" data-icon="star"></span>`).join('')}</div>
          ${res.bonusText ? `<ul class="star-goals">
            <li class="on">${ic('check')}${GOALS[res.goal].name.toUpperCase()}</li>
            <li class="${res.cleanMet ? 'on' : ''}">${ic(res.cleanMet ? 'check' : 'close')}CLEAN FIGHT · 40% HEALTH, NO FALLS</li>
            <li class="${res.bonusMet ? 'on' : ''}">${ic(res.bonusMet ? 'check' : 'close')}${esc(res.bonusText.toUpperCase())}</li></ul>` : ''}
          ${tiles}${reward}
          ${u ? `<div class="unlock" style="--c:${u.color}">${hex(u.id)}<div><small>NEW SPIRIT BONDED</small><b>${u.name.toUpperCase()}</b><p>${u.blurb}</p></div></div>` : ''}
          ${boss && res.firstClear && hasNext ? `<p class="sub">${REALMS[nextR].name.toUpperCase()} IS NOW OPEN</p>` : ''}
        </div>
        ${hasNext
          ? resultActions(bonusOffer + '<button class="btn" id="rMenu"><b>MENU</b></button><button class="btn" id="rRetry"><b>RETRY</b></button>', '<button class="btn primary" id="rNext"><b>NEXT</b></button>')
          : resultActions(bonusOffer + '<button class="btn" id="rMenu"><b>MENU</b></button>', '<button class="btn primary" id="rRetry"><b>RETRY</b></button>')}`, sh => {
        bindBonus(sh);
        sh.querySelector('#rMenu').onclick = () => toMenu();
        sh.querySelector('#rRetry').onclick = () => { Sfx.click(); closeModal(); Platform.maybeMidgame(() => startStage(r, s), { kind: 'retry', light: r === 0 }); };
        const nb = sh.querySelector('#rNext');
        if (nb) nb.onclick = () => { Sfx.click(); closeModal(); Platform.maybeMidgame(() => startStage(nextR, nextS), { kind: boss ? 'boss' : 'next', grace: !boss, light: r === 0 }); };
      }, 'result');
    } else {
      modal(`
        <h2 class="lose">DEFEATED</h2>
        <div class="result-content">
          <p class="sub">${REALMS[r].name.toUpperCase()} · STAGE ${stageLabel(r, s)}</p>
          ${tiles}${reward}
          <p class="tip">${pick(TIPS)}</p>
        </div>
        ${resultActions(bonusOffer + '<button class="btn" id="rMenu"><b>MENU</b></button><button class="btn" id="rForge"><b>UPGRADES</b></button>', '<button class="btn primary" id="rRetry"><b>RETRY</b></button>')}`, sh => {
        bindBonus(sh);
        sh.querySelector('#rMenu').onclick = toMenu;
        sh.querySelector('#rForge').onclick = () => { Sfx.click(); closeModal(); Game.idleScene(r); returnTo = 'map'; openForge(); };
        sh.querySelector('#rRetry').onclick = () => { Sfx.click(); closeModal(); Platform.maybeMidgame(() => startStage(r, s), { kind: 'retry', light: r === 0 }); };
      }, 'result');
    }
  }

  /* --------------------------------------------------------------- run */
  function startStage(r, s) {
    lastStart = { mode: 'stage', r, s };
    closeModal(); show(null);
    Game.start({ mode: 'stage', r, s });
    hudCache = {};
    buildHud();
    const realm = REALMS[r];
    setChip(realm.element, `${realm.name.toUpperCase()} ${stageLabel(r, s)}`);
    const G = GOALS[stageGoal(r, s)];
    banner(s === STAGES_PER_REALM - 1 ? 'BOSS STAGE' : `${stageLabel(r, s)} · ${G.name.toUpperCase()}`, s === STAGES_PER_REALM - 1 ? 'boss' : '');
    if (s !== STAGES_PER_REALM - 1) setTimeout(() => { if (Game.state === 'play') toast(G.desc.toUpperCase()); }, 1200);
  }
  const GOAL_SHORT = { purge: 'PURGE', beacons: 'BEACONS', shrine: 'SHRINE', survive: 'SURVIVE', hunt: 'HUNT', boss: 'BOSS' };
  function startRift() {
    lastStart = { mode: 'rift' };
    closeModal(); show(null);
    Game.start({ mode: 'rift' });
    hudCache = {};
    buildHud();
    riftChip();
    banner('FLOOR 1');
  }
  // pick a suspended Rift run back up exactly where it was left
  function resumeRift() {
    const sv = Game.riftSave;
    if (!sv) { startRift(); return; }
    lastStart = { mode: 'rift' };
    closeModal(); show(null);
    if (!Game.resumeRift(sv)) { startRift(); return; }
    hudCache = {};
    buildHud();
    riftChip();
    banner('FLOOR ' + sv.rift.floor);
  }
  function riftChip() {
    const h = Game.hud(), R = h && h.rift;
    if (!R) return;
    const realm = REALMS[Game.realmIdx];
    setChip(realm.element, `THE RIFT · FLOOR ${R.floor}`);
  }
  // one entry point for the mode buttons
  function launch(o) { if (o.mode === 'rift') startRift(); else if (o.mode === 'endless') startEndless(); else if (o.mode === 'stage') startStage(o.r, o.s); }
  function startEndless() {
    lastStart = { mode: 'endless' };
    closeModal(); show(null);
    Game.start({ mode: 'endless' });
    hudCache = {};
    buildHud();
    setChip('none', 'ENDLESS');
    banner('ENDLESS');
  }
  /* ----------------------------------------------------------- tutorial */
  /* ---------------------------------------------------------- tutorial */
  // one action per step, shown as a picture of the input (keycaps / mouse on desktop,
  // the real on-screen button pulsing on touch) plus a two- or three-word label
  const cap = k => `<span class="cap${k.length > 2 ? ' wide' : ''}">${k}</span>`;
  const MOUSE = '<svg class="mouse" viewBox="0 0 26 36"><rect x="2" y="2" width="22" height="32" rx="11" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M13 2.6V15H2.6v-2A10.4 10.4 0 0 1 13 2.6z" fill="var(--acc)"/><path d="M13 3v12M2.5 15h21" stroke="currentColor" stroke-width="2"/></svg>';
  const GOAL = '<svg class="goal" viewBox="0 0 80 44"><g fill="#8fd46b"><rect x="2" y="22" width="9" height="9"/><rect x="12" y="22" width="9" height="9"/><rect x="22" y="22" width="9" height="9"/><rect x="32" y="22" width="9" height="9"/></g><g fill="#6b5848"><rect x="12" y="32" width="9" height="9"/><rect x="22" y="32" width="9" height="9"/></g><g stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none"><circle cx="14" cy="5" r="3.2" fill="#fff"/><path d="M14 8v7M14 15l-3 6M14 15l3 6M14 11l6-2"/></g><g stroke="#ff5a6a" stroke-width="3" stroke-linecap="round" fill="none"><circle cx="58" cy="14" r="3.2" fill="#ff5a6a"/><path d="M56 17l-4 6M52 23l-5 3M52 23l1 6M55 19l5-4"/></g><path d="M66 20q10 6 8 20" stroke="#fff" stroke-width="2.4" fill="none" stroke-dasharray="3 3"/><path d="M69 37l5 5 4-6" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg>';
  const JOY = '<svg class="joyv" viewBox="0 0 64 44"><circle cx="32" cy="22" r="19" fill="rgba(255,255,255,.08)" stroke="currentColor" stroke-width="2.4"/><circle class="k" cx="32" cy="22" r="9" fill="var(--acc)"/><path d="M8 22H2m4-4-4 4 4 4M56 22h6m-4-4 4 4-4 4" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  // five quick steps; Step and Ward are taught later by one-time tips in the first fights
  const TUT = [
    { label: 'MOVE & JUMP', key: () => cap(key('KeyA')) + cap(key('KeyD')) + cap('SPACE'), touchKey: () => JOY, focus: '.joy, .orb-jump', done: t => t.moved > 0.25 && t.jumped >= 1 },
    { label: 'HIT THE DUMMY', key: () => MOUSE, focus: '.orb-main', icon: 'palm', count: t => `${Math.min(2, t.hits)}/2`, done: t => t.hits >= 2 },
    { label: 'CAST A SPELL', key: () => cap(KEYS[1]) + cap(KEYS[2]), focus: '.orb-p1, .orb-p2', icon: 'burst', done: t => t.powers >= 1 },
    { label: 'UNLEASH YOUR SPIRIT', key: () => cap(KEYS[3]), focus: '.orb-ult', icon: 'star', prep: () => { const p = Game.dev.player(); if (p) p.bond = p.bondMax || 100; }, done: t => (t.unleashes || 0) >= 1 },
    { label: 'KNOCK THE DUMMY OFF', key: () => GOAL, touchKey: () => GOAL, prep: () => { const p = Game.dev.player(); if (p) p.bond = p.bondMax || 100; }, done: t => (t.ringouts || 0) >= 1 },
  ];

  let tutIdx = 0, tutLast = 0, tutWait = 0;
  function startTutorial() {
    lastStart = { mode: 'tutorial' };
    closeModal(); show(null);
    Game.start({ mode: 'tutorial' });
    hudCache = {};
    buildHud();
    setChip('wind', 'TRAINING');
    $('waveDots').innerHTML = ''; $('chipSub').textContent = 'LEARN THE BASICS';
    tutIdx = 0; tutWait = 0; tutLast = performance.now();
    $('tutDots').innerHTML = TUT.map(() => '<i></i>').join('');
    $('tut').classList.remove('hidden', 'done', 'ok');
    $('tutSkip').onclick = () => { Sfx.click(); endTutorial(); };
    renderTut();
  }
  function renderTut() {
    const touch = document.body.classList.contains('touch');
    const step = TUT[Math.min(tutIdx, TUT.length - 1)];
    if (step.prep) step.prep();
    $('tutVis').innerHTML = touch ? (step.touchKey ? step.touchKey() : `<span class="tut-btn">${Icons.svg(step.icon)}</span>`) : step.key();
    $('tutText').textContent = step.label;
    $('tutCount').textContent = '';
    $('tutDots').querySelectorAll('i').forEach((d, i) => { d.className = i < tutIdx ? 'on' : i === tutIdx ? 'cur' : ''; });
    document.querySelectorAll('.tut-focus').forEach(el => el.classList.remove('tut-focus'));
    if (touch && step.focus) document.querySelectorAll(step.focus).forEach(el => el.classList.add('tut-focus'));
    document.body.classList.toggle('tut-on', touch && !!step.focus);   // dims the other buttons so the one to press stands out
  }
  function tutTick() {
    const run = Game.run;
    if (!run || !run.tut) return;
    const now = performance.now(), dt = (now - tutLast) / 1000; tutLast = now;
    if (tutWait > 0) { tutWait -= dt; if (tutWait <= 0) { $('tut').classList.remove('ok'); renderTut(); } return; }
    const step = TUT[tutIdx];
    if (!step) return;
    if (step.count) $('tutCount').textContent = step.count(run.tut);
    if (step.done(run.tut, dt)) {
      tutIdx++; Sfx.pickup();
      $('tut').classList.add('ok');
      $('tutDots').querySelectorAll('i').forEach((d, i) => { if (i < tutIdx) d.className = 'on'; });
      if (tutIdx >= TUT.length) {
        document.querySelectorAll('.tut-focus').forEach(el => el.classList.remove('tut-focus'));
        document.body.classList.remove('tut-on');
        $('tut').classList.add('done');
        $('tutVis').innerHTML = `<span class="tut-btn go">${Icons.svg('check')}</span>`;
        $('tutText').textContent = 'READY! FIRST BATTLE';
        $('tutCount').textContent = '';
        setTimeout(endTutorial, 1300);
        return;
      }
      tutWait = 0.3;
    }
  }
  function endTutorial() {
    if (lastStart && lastStart.mode !== 'tutorial') return;
    $('tut').classList.add('hidden');
    document.querySelectorAll('.tut-focus').forEach(el => el.classList.remove('tut-focus'));
    document.body.classList.remove('tut-on');
    Save.data.tutorialDone = true; Save.data.seenHelp = true; Save.save();
    Game.quit();
    const [r, s] = Save.nextStage();
    startStage(r, s);
  }

  function relaunch() { if (!lastStart) return; const m = lastStart.mode; m === 'stage' ? startStage(lastStart.r, lastStart.s) : m === 'tutorial' ? startTutorial() : m === 'test' ? startTesting() : m === 'rift' ? startRift() : startEndless(); }

  // Testing ground: the tutorial island with a dummy that respawns; no waves, no rewards
  function startTesting() {
    lastStart = { mode: 'test' };
    closeModal(); show(null);
    Game.start({ mode: 'test' });
    hudCache = {};
    buildHud();
    setChip('wind', 'TESTING');
    $('waveDots').innerHTML = ''; $('chipSub').textContent = 'TRY YOUR SPIRITS';
    $('tut').classList.add('hidden');
  }

  function fadeEmblem(e, el) {
    clearTimeout(e._fade);
    e.classList.add('em-out');
    e._fade = setTimeout(() => { e.style.setProperty('--c', colorOf(el)); e.innerHTML = elementIcon(el); e.classList.remove('em-out'); }, 160);
  }
  function setChip(el, title) {
    const e = $('chipEmblem');
    e.style.setProperty('--c', colorOf(el));
    e.innerHTML = elementIcon(el);
    $('chipTitle').textContent = title;
  }

  /* --------------------------------------------------------------- HUD */
  function buildHud() {
    const h = Game.hud();
    const dock = $('dock');
    dock.innerHTML = h.loadout.map((id, i) => `<div class="dock-slot" data-i="${i}">${hex(id)}<kbd>${i + 1}</kbd></div>`).join('');
    dock.querySelectorAll('.dock-slot').forEach(d => d.addEventListener('pointerdown', e => {
      e.stopPropagation(); e.preventDefault();
      if (Game.selectSlot(+d.dataset.i)) Sfx.click();
    }));
    dock.classList.toggle('hidden', h.loadout.length < 2);
    refreshAbilities(h);
  }

  const ORB_SEL = ['.orb-main', '.orb-p1', '.orb-p2', '.orb-ult'];
  function refreshAbilities(h) {
    const el = ELEMENT_BY_ID[h.el];
    $('dock').querySelectorAll('.dock-slot').forEach(d => d.classList.toggle('on', +d.dataset.i === h.elIdx));
    ORB_SEL.forEach((sel, i) => {
      const b = document.querySelector(sel), mv = h.moves[i] && h.moves[i].mv;
      if (!b || !mv) return;
      b.style.setProperty('--c', el.color);
      b.querySelector('.orb-icon').style.setProperty('--d', el.deep);
      b.querySelector('.orb-icon').innerHTML = Icons.svg(mv.icon);
      b.title = mv.name;
    });
    const ow = document.querySelector('.orb-ward'); if (ow) ow.style.setProperty('--c', el.color);
    // desktop console: the two spells with name, cost and hotkey; the Unleash dial between them
    document.querySelectorAll('.skill').forEach(sk => {
      const mv = h.moves[+sk.dataset.i].mv;
      sk.style.setProperty('--c', el.color);
      sk.style.setProperty('--d', el.deep);
      sk.querySelector('.sk-icon').innerHTML = Icons.svg(mv.icon);
      sk.querySelector('.sk-name').textContent = mv.name.toUpperCase();
      sk.title = mv.desc || '';
    });
    const bd = $('bondDial'), ult = h.moves[3] && h.moves[3].mv;
    bd.style.setProperty('--c', el.color); bd.style.setProperty('--d', el.deep);
    if (ult) { bd.querySelector('.bond-icon').innerHTML = Icons.svg(ult.icon); bd.title = 'UNLEASH: ' + ult.name.toUpperCase() + (ult.desc ? ' · ' + ult.desc : ''); }
    $('console').style.setProperty('--c', el.color); $('console').style.setProperty('--d', el.deep);
    $('spiritMeter').style.setProperty('--ec', el.color); $('spiritMeter').style.setProperty('--ed', el.deep);
  }

  function tickSpirit(h, set) {
    // energy gauge
    const en = Math.round(h.energy || 0);
    set('en', en, v => { $('enNum').textContent = v; $('enFill').style.width = (v / (h.energyMax || 100) * 100) + '%'; });
    // the cheaper spell cost, ghosted on the gauge so you can read "can I afford it?"
    set('weave', h.weave > 0 ? 1 : 0, w => { $('weaveTag').classList.toggle('hidden', !w); $('console').classList.toggle('woven', !!w); $('spiritMeter').classList.toggle('woven', !!w); document.querySelector('.abilities').classList.toggle('woven', !!w); });
    set('frenzy', h.frenzy ? 1 : 0, f => $('spiritMeter').classList.toggle('frenzy', !!f));
    set('silence', h.silence ? 1 : 0, v => document.body.classList.toggle('silenced', !!v));
    // Soul Echo: the purified foe's move, held for one use (desktop chip + touch orb)
    set('echo', h.echo ? h.echo.name : '', n => {
      const chip = $('echoChip'), orb = document.querySelector('.orb-echo');
      for (const el of [chip, orb]) { if (!el) continue; el.classList.toggle('hidden', !n); if (n) { el.style.setProperty('--c', h.echo.col); el.title = 'SOUL ECHO: ' + n.toUpperCase(); } }
      if (n && chip) { chip.querySelector('.ic').innerHTML = Icons.svg(h.echo.icon); chip.querySelector('.ec-name').textContent = n.toUpperCase(); chip.classList.remove('pop'); void chip.offsetWidth; chip.classList.add('pop'); }
      if (n && orb) orb.querySelector('.orb-icon').innerHTML = Icons.svg(h.echo.icon);
    });   // the Tollkeeper's ring seals spells and the Unleash
    for (const i of [1, 2]) {
      const m = h.moves[i]; if (!m) continue;
      const poor = m.cost > 0 && (h.energy || 0) < m.cost - 0.01;
      set('cost' + i, Math.round(m.cost) + ':' + (poor ? 1 : 0), () => {
        const sk = document.querySelector(`.skill[data-i="${i}"]`);
        if (sk) { sk.querySelector('.sk-cost').textContent = m.cost ? Math.round(m.cost) + ' ENERGY' : 'FREE'; sk.classList.toggle('poor', poor); }
        const ob = document.querySelector(ORB_SEL[i]); if (ob) ob.classList.toggle('poor', poor);
      });
    }
    // bond: fills the Unleash dial; full = ready
    const bp = Math.floor((h.bond || 0) / (h.bondMax || 100) * 100);
    set('bond', bp, v => {
      const bd = $('bondDial'), ob = document.querySelector('.orb-ult');
      bd.style.setProperty('--b', v / 100); $('bondPct').textContent = v >= 100 ? 'UNLEASH' : v + '%';
      const was = bd.classList.contains('ready');
      bd.classList.toggle('ready', v >= 100);
      if (ob) { ob.style.setProperty('--p', 1 - v / 100); ob.classList.toggle('cooling', v < 100); ob.classList.toggle('ready', v >= 100); }
      if (!was && v >= 100) { bd.classList.remove('ready-flash'); void bd.offsetWidth; bd.classList.add('ready-flash'); }
    });
    // ward state: 2 perfect, 1 holding, -1 locked out, 0 idle
    set('ward', h.ward | 0, w => {
      const wc = $('wardChip'), ow = document.querySelector('.orb-ward');
      for (const el of [wc, ow]) if (el) { el.classList.toggle('on', w > 0); el.classList.toggle('perfect', w === 2); el.classList.toggle('locked', w < 0); }
    });
    // Spirit Step charges: a pip per charge, the next one filling as it recharges
    set('steps', h.steps + ':' + h.stepMax + ':' + Math.round(h.stepCharge * 10) + ':' + h.counter, () => {
      const pips = Array.from({ length: h.stepMax }, (_, i) => `<i class="${i < h.steps ? 'on' : i === h.steps ? 'fill' : ''}" style="--p:${i === h.steps ? h.stepCharge.toFixed(2) : 0}"></i>`).join('');
      for (const id of ['stepPips', 'stepPipsTouch']) { const el = $(id); if (el) el.innerHTML = pips; }
      const sc = $('stepChip'), so = document.querySelector('.orb-step');
      for (const el of [sc, so]) if (el) { el.classList.toggle('empty', h.steps <= 0); el.classList.toggle('counter', !!h.counter); }
    });
    // (the Flow rank meter is gone: style now feeds the Bond orb instead)
  }

  function tick() {
    if (current !== null) return;
    const h = Game.hud();
    if (!h) return;
    if (h.duel) netTick(h);
    if (Game.mode === 'tutorial') tutTick();
    else if (!$('tut').classList.contains('hidden')) $('tut').classList.add('hidden');
    const set = (k, v, fn) => { if (hudCache[k] !== v) { hudCache[k] = v; fn(v); } };
    set('el', h.el + h.elIdx, () => refreshAbilities(h));
    const orbs = ORB_SEL.map(q => document.querySelector(q));
    tickSpirit(h, set);
    h.moves.forEach((m, i) => {
      if (i > 2) return;
      const p = m.left > 0 ? Math.round(m.left / m.full * 50) / 50 : 0;
      const num = i > 0 && m.left > 0.95 ? Math.ceil(m.left) : '';
      set('cd' + i, p + ':' + num, () => {
        orbs[i].style.setProperty('--p', p);
        orbs[i].classList.toggle('cooling', p > 0);
        orbs[i].querySelector('.cd-num').textContent = num;
        if (p === 0 && i > 0 && hudCache['was' + i]) { orbs[i].classList.remove('ready-flash'); void orbs[i].offsetWidth; orbs[i].classList.add('ready-flash'); }
        const sk = i > 0 && document.querySelector(`.skill[data-i="${i}"]`);
        if (sk) {
          sk.style.setProperty('--p', p);
          sk.classList.toggle('cooling', p > 0);
          if (p === 0 && hudCache['was' + i]) { sk.classList.remove('ready-flash'); void sk.offsetWidth; sk.classList.add('ready-flash'); }
        }
        hudCache['was' + i] = p > 0;
      });
    });
    h.moves.forEach((m, i) => {
      if (!i || i > 2) return;
      const t = m.left > 0.05 ? (m.left >= 1 ? Math.ceil(m.left) : m.left.toFixed(1)) : '';
      set('skt' + i, t, v => { document.querySelector(`.skill[data-i="${i}"] .sk-cd`).textContent = v; });
    });
    const G = h.goal;
    // Onslaught countdown: its own pill at top centre (ring drains, red and pulsing in the last 10 s)
    const holding = Game.mode === 'stage' && !!G && G.kind === 'survive' && G.t > 0;
    set('holdVis', holding, v => $('holdTimer').classList.toggle('hidden', !v));
    if (holding) {
      const sec = Math.ceil(G.t);
      set('holdSec', sec, s => {
        const el = $('holdTimer'), urgent = s <= 10;
        $('htNum').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
        // the ring shows time left, eased toward where it will be in a second (CSS runs the second)
        $('htRing').style.strokeDashoffset = String(Math.round((1 - clamp((s - 1) / Math.max(1, G.total), 0, 1)) * 1000) / 10);
        el.classList.toggle('urgent', urgent);
        if (urgent) { el.classList.remove('tick'); void el.offsetWidth; el.classList.add('tick'); }
      });
    }
    if (Game.mode === 'stage' && G && (G.kind === 'shrine' || G.kind === 'survive' || G.kind === 'beacons')) {
      // streaming goals: a progress bar in the wave-dot row, and the goal's own readout
      const pct = G.kind === 'beacons' ? (G.lit || 0) : G.kind === 'shrine' ? Math.round(G.k * 100) : Math.ceil(G.t);
      set('goal', G.kind + pct + ':' + G.contested + ':' + G.inside, () => {
        const frac = G.kind === 'survive' ? 1 - G.t / Math.max(1, G.total) : G.k;
        $('waveDots').innerHTML = `<span class="goal-bar${G.contested ? ' contested' : ''}"><i style="width:${Math.round(clamp(frac, 0, 1) * 100)}%"></i></span>`;
        $('chipSub').textContent = G.kind === 'beacons'
          ? `LIGHT BEACONS · ${G.lit || 0}/${G.need || 4}`
          : G.kind === 'shrine'
          ? (G.contested ? `FOE IN SHRINE · SLOWED ${pct}%` : G.inside ? `PURIFYING ${pct}%` : `STAND IN THE SHRINE · ${pct}%`)
          : `HOLD OUT · ${Math.floor(pct / 60)}:${String(pct % 60).padStart(2, '0')}`;
      });
    } else if (Game.mode === 'stage') {
      set('wave', h.wave + ':' + h.waves + ':' + h.left, () => {
        $('waveDots').innerHTML = Array.from({ length: h.waves }, (_, i) => `<i class="${i < h.wave || (i === h.wave && h.left === 0) ? 'done' : i === h.wave ? 'now' : ''}"></i>`).join('');
        $('chipSub').textContent = G && G.kind === 'hunt' ? (h.wave >= h.waves - 1 ? 'SLAY THE CHAMPION' : `HUNT · ${h.left} FOE${h.left === 1 ? '' : 'S'} AHEAD`) : `${h.left} FOE${h.left === 1 ? '' : 'S'} REMAIN`;
      });
    } else if (Game.mode === 'endless') {
      set('endless', h.kills, k => { $('waveDots').innerHTML = ''; $('chipSub').textContent = `${k} DEFEATED · BEST ${Save.data.endlessBest}`; });
    }
    else if (Game.mode === 'rift' && h.rift) {
      const R = h.rift;
      set('rift', R.floor + ':' + h.wave + ':' + h.waves + ':' + h.left + ':' + R.picking, () => {
        riftChip();
        $('waveDots').innerHTML = R.picking ? '' : Array.from({ length: h.waves }, (_, i) => `<i class="${i < h.wave || (i === h.wave && h.left === 0) ? 'done' : i === h.wave ? 'now' : ''}"></i>`).join('');
        $('chipSub').textContent = R.picking ? 'CHOOSE A RELIC' : `${h.left} FOE${h.left === 1 ? '' : 'S'} REMAIN${R.relics.length ? ` · ${R.relics.length} RELIC${R.relics.length === 1 ? '' : 'S'}` : ''}`;
      });
    }
    const bb = $('bossBar');
    if (h.boss) {
      if (bb.classList.contains('hidden')) {
        bb.classList.remove('hidden');
        $('bossName').textContent = h.boss.name.toUpperCase();
        $('bossTitle').textContent = h.boss.title.toUpperCase();
        const em = $('bossEmblem'); em.style.setProperty('--c', colorOf(h.boss.el)); em.innerHTML = elementIcon(h.boss.el);
        hudCache.rivalEl = h.boss.el;
      }
      // Arena: the emblems show the opponent's equipped element and fade when it swaps
      if (Game.mode === 'rift' && h.rift && h.rift.rogue) set('rivalEl', h.boss.el, el => { fadeEmblem($('chipEmblem'), el); fadeEmblem($('bossEmblem'), el); });
      set('boss', Math.round(h.boss.ratio * 300), () => {
        const w = (h.boss.ratio * 100) + '%';
        $('bossFill').style.width = w;
        const bg = $('bossGhost'); if (bg) bg.style.width = w;
      });
      set('bossBrk', Math.round((h.boss.brk || 0) * 60) + ':' + (h.boss.broken ? 1 : 0), () => { $('bossBrk').style.width = (h.boss.brk || 0) * 100 + '%'; bb.classList.toggle('broken', !!h.boss.broken); });
    } else if (!h.duel && !bb.classList.contains('hidden')) bb.classList.add('hidden');
  }

  function onCombo(n) {
    const c = $('combo');
    if (n < 3) { c.classList.add('hidden'); return; }
    c.classList.remove('hidden');
    $('comboNum').textContent = n + '×';
    c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop');
  }

  let bannerTimer = null;
  function banner(text, cls = '') {
    const b = $('banner');
    b.className = 'banner ' + cls;
    const span = $('bannerText');
    span.textContent = text;
    span.style.animation = 'none'; void span.offsetWidth; span.style.animation = '';
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => b.classList.add('hidden'), 1850);
  }

  /* ------------------------------------------------------------- coach */
  function maybeCoach() {
    const c = $('coach');
    if (Save.data.seenHelp) { c.classList.add('hidden'); return; }
    const touch = document.body.classList.contains('touch');
    const steps = touch
      ? ['DRAG ON THE LEFT TO MOVE · TAP THE BIG ORB TO ATTACK', 'ATTACKS BUILD ENERGY · SPELLS SPEND IT', 'HOLD THE SHIELD TO WARD · WARD JUST AS A HIT LANDS TO DEFLECT IT', 'FILL YOUR BOND, THEN TAP THE GLOWING ORB TO UNLEASH YOUR SPIRIT']
      : ['A / D MOVE · SPACE JUMP · CLICK TO ATTACK', 'ATTACKS BUILD ENERGY · Q / E SPELLS SPEND IT · A FINISHER WEAVES THE NEXT SPELL', 'HOLD SHIFT OR RIGHT-CLICK TO WARD · WARD AS A HIT LANDS TO DEFLECT IT', 'FILL YOUR BOND, THEN PRESS R TO UNLEASH YOUR SPIRIT'];
    coachStep = 0;
    const next = () => {
      if (coachStep >= steps.length) { c.classList.add('hidden'); Save.data.seenHelp = true; Save.save(); return; }
      $('coachText').textContent = steps[coachStep++];
      c.classList.remove('hidden');
      setTimeout(next, 4800);
    };
    next();
  }

  /* ------------------------------------------------------------ toasts */
  function toast(text) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = text;
    $('toasts').appendChild(t);
    setTimeout(() => t.remove(), 2700);
  }

  /* ----------------------------------------------------- touch controls */
  function bindTouch() {
    const joy = $('joy'), knob = $('joyKnob'), base = joy.querySelector('.joy-base');
    let jp = null, ox = 0, oy = 0, dropped = false;
    joy.addEventListener('pointerdown', e => {
      if (jp != null) return;
      e.preventDefault();
      jp = e.pointerId; ox = e.clientX; oy = e.clientY; dropped = false;
      const r = joy.getBoundingClientRect();
      for (const el of [base, knob]) { el.style.left = (ox - r.left) + 'px'; el.style.top = (oy - r.top) + 'px'; }
      joy.classList.add('on');
      try { joy.setPointerCapture(jp); } catch (err) { /* ignore */ }
    });
    joy.addEventListener('pointermove', e => {
      if (e.pointerId !== jp) return;
      const r = joy.getBoundingClientRect();
      let dx = e.clientX - ox, dy = e.clientY - oy;
      const max = base.offsetWidth * 0.45 || 54, l = Math.hypot(dx, dy);
      if (l > max) { dx = dx / l * max; dy = dy / l * max; }
      knob.style.left = (ox - r.left + dx) + 'px'; knob.style.top = (oy - r.top + dy) + 'px';
      Game.setJoy(Math.abs(dx) > max * 0.18 ? clamp(dx / (max * 0.78), -1, 1) : 0);
      Game.setKey('up', dy < -max * 0.5); Game.setKey('down', dy > max * 0.5);   // stick up / down shapes the basic attack
      // drop-through needs a deliberate, mostly vertical pull
      if (dy > max * 0.85 && Math.abs(dx) < max * 0.45 && !dropped) { dropped = true; Game.press('drop'); }
      if (dy < 20) dropped = false;
    });
    const end = e => { if (e.pointerId !== jp) return; jp = null; joy.classList.remove('on'); Game.setJoy(0); Game.setKey('up', false); Game.setKey('down', false); for (const el of [base, knob]) { el.style.left = ''; el.style.top = ''; } };
    joy.addEventListener('pointerup', end);
    joy.addEventListener('pointercancel', end);

    document.querySelectorAll('.orb').forEach(b => {
      const act = b.dataset.act;
      let pid = null, sx = 0, sy = 0;
      b.addEventListener('pointerdown', e => {
        e.preventDefault(); e.stopPropagation();
        Sfx.ensure();
        pid = e.pointerId; sx = e.clientX; sy = e.clientY;
        try { b.setPointerCapture(pid); } catch (err) { /* ignore */ }
        if (act !== 'p1' && act !== 'p2') Game.press(act);
      });
      b.addEventListener('pointermove', e => {
        if (e.pointerId !== pid || act === 'jump') return;
        const dx = e.clientX - sx, dy = e.clientY - sy;
        if (Math.hypot(dx, dy) > 22) Game.setDirAim(Math.atan2(dy, dx));
      });
      const up = e => {
        if (e.pointerId !== pid) return;
        pid = null;
        if (act === 'p1' || act === 'p2') Game.press(act);
        Game.release(act);
        setTimeout(() => Game.setDirAim(null), 60);
      };
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
    });
  }

  /* -------------------------------------------------------------- init */
  /* ------------------------------------------------------- online 1v1 */
  // live duels against another player (peer to peer, best of 3). Net carries the messages,
  // Game.startOnline runs the shared simulation; Platform syncs room state & invites with CrazyGames SDK v3.
  const NET = { match: null, ended: false, wantRe: false, theyRe: false, awayAt: 0, searchT: 0, timer: null, profile: null };
  const cleanName = s => String(s || '').replace(/[^\w \-.']/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  const netName = () => {
    const d = Save.data;
    if (!d.net || typeof d.net !== 'object') d.net = {};
    const cgName = Platform.user && cleanName(Platform.user.username);
    if (cgName) return cgName;
    // no custom names: the CrazyGames username when signed in, otherwise a fixed Guest number
    if (!/^Guest\d{4}$/.test(d.net.guest || '')) { d.net.guest = 'Guest' + String(1000 + Math.floor(Math.random() * 9000)); Save.save(); }
    if (d.net.name) { delete d.net.name; Save.save(); }
    return d.net.guest;
  };
  function netProfile() {
    const d = Save.data, own = Save.unlockedElements().map(e => e.id);
    const spirit = own.includes(d.net && d.net.spirit) ? d.net.spirit : (own.includes(Save.loadout()[0]) ? Save.loadout()[0] : own[0]);
    return { name: netName(), spirit, body: Cosmetics.colour().body, hat: Cosmetics.hat() };
  }
  function openOnline(joinCode) {
    Sfx.ensure();
    if (Platform.isOfflineMode) { toast('ONLINE 1V1 IS UNAVAILABLE IN OFFLINE MODE'); return; }
    if (!Net.available()) { modal(`<h2>ONLINE 1V1</h2><p class="tip">This browser can't make the direct connections online duels need. Try an up-to-date Chrome, Edge, Firefox or Safari.</p><div class="actions"><button class="btn primary" id="oClose"><b>OK</b></button></div>`, s => { s.querySelector('#oClose').onclick = () => { Sfx.click(); closeModal(); }; }); return; }
    const P = netProfile(), own = Save.unlockedElements();
    const cgUser = !!(Platform.user && Platform.user.username);
    modal(`
      <h2>ONLINE 1V1</h2>
      <p class="sub">BEST OF 3 · NO UPGRADES, EVEN FOOTING</p>
      <div class="on-field"><small>PLAYING AS${cgUser ? ' <em>CRAZYGAMES</em>' : ''}</small><div class="on-name" id="oName">${P.name.replace(/[<>&"]/g, '')}</div><small class="on-rec">RECORD ${netRec().w}W · ${netRec().l}L</small></div>
      <div class="on-field"><small>YOUR SPIRIT <em id="oSpName">${ELEMENT_BY_ID[P.spirit].name.toUpperCase()}</em></small>
        <div class="on-spirits" id="oSpirits">${own.map(e => `<button class="on-sp${e.id === P.spirit ? ' on' : ''}" data-id="${e.id}" title="${e.name}" style="--c:${e.color}">${hex(e.id)}</button>`).join('')}</div></div>
      <div class="on-actions">
        <button class="btn primary big" id="oQuick">${ic('swords')}<span class="bt"><b>QUICK MATCH</b><small>ANYONE ONLINE NOW</small></span></button>
        <div class="on-row">
          <button class="btn" id="oCreate">${ic('plus')}<b>CREATE ROOM</b></button>
          <div class="on-join"><input id="oCode" maxlength="5" placeholder="CODE" autocomplete="off" spellcheck="false" value="${joinCode || ''}"><button class="btn" id="oJoin"><b>JOIN</b></button></div>
        </div>
      </div>
      <p class="on-note">Matches connect you directly to your opponent's browser. <button class="linkish" id="oPriv">Privacy</button></p>
      <div class="actions"><button class="btn ghost" id="oBack"><b>BACK</b></button></div>`, s => {
      const save = () => {};
      s.querySelectorAll('.on-sp').forEach(b => b.onclick = () => {
        Sfx.click();
        s.querySelectorAll('.on-sp').forEach(x => x.classList.toggle('on', x === b));
        Save.data.net = Save.data.net || {}; Save.data.net.spirit = b.dataset.id; Save.save();
        s.querySelector('#oSpName').textContent = ELEMENT_BY_ID[b.dataset.id].name.toUpperCase();
      });
      s.querySelector('#oQuick').onclick = () => {
        const wait = netCooldown();
        if (wait > 0) { Sfx.denied(); toast(`YOU LEFT A MATCH · QUICK MATCH IN ${wait}s`); return; }
        save(); Sfx.click(); netSearch('quick');
      };
      s.querySelector('#oCreate').onclick = () => { save(); Sfx.click(); netSearch('room'); };
      const join = () => { save(); const c = s.querySelector('#oCode').value.toUpperCase().replace(/[^A-Z]/g, ''); if (c.length !== 5) { Sfx.denied(); toast('ROOM CODES ARE 5 LETTERS'); return; } Sfx.click(); netSearch('join', c); };
      s.querySelector('#oJoin').onclick = join;
      s.querySelector('#oCode').onkeydown = e => { if (e.key === 'Enter') join(); };
      s.querySelector('#oPriv').onclick = () => { Sfx.click(); openLegal('privacy', () => openOnline()); };
      s.querySelector('#oBack').onclick = () => { Sfx.click(); closeModal(); };
      if (joinCode && joinCode.length === 5) setTimeout(join, 250);
    }, 'online on-lobby');
  }
  // online record, and the penalty for walking out of a live duel: a loss plus a short quick-match lockout
  const LEAVE_COOLDOWN = 60;
  function netRec() { const n = Save.data.net = Save.data.net || {}; n.rec = n.rec || { w: 0, l: 0 }; return n.rec; }
  function netCooldown() { const u = (Save.data.net && Save.data.net.ban) || 0; return Math.max(0, Math.ceil((u - Date.now()) / 1000)); }
  function netScore(won) { const r = netRec(); if (won) r.w++; else r.l++; Save.save(); }
  function netPenalty() {
    if (!NET.match || NET.ended) return;
    NET.ended = true;
    netScore(false);
    Save.data.net.ban = Date.now() + LEAVE_COOLDOWN * 1000;
    Save.save();
  }
  // the searching / room panel: elapsed time and a way out
  function netSearch(kind, code) {
    NET.profile = netProfile();
    NET.searchT = performance.now();
    const title = kind === 'quick' ? 'FINDING A MATCH' : kind === 'room' ? 'YOUR ROOM' : 'JOINING ROOM';
    modal(`
      <h2>${title}</h2>
      <div class="on-search">
        <div class="on-spin" aria-hidden="true"><i></i><i></i><i></i></div>
        <div class="on-room hidden" id="oRoom"><small>ROOM CODE</small><b id="oRoomCode">-----</b><button class="btn small" id="oCopy">${ic('check')}<b>COPY INVITE LINK</b></button></div>
        <p class="on-status" id="oStatus">${kind === 'join' ? 'Joining room ' + code + '…' : 'Connecting…'}</p>
        <p class="on-time" id="oTime">0:00</p>
      </div>
      <div class="actions"><button class="btn" id="oCancel"><b>CANCEL</b></button></div>`, s => {
      s.querySelector('#oCancel').onclick = () => { Sfx.click(); Net.cancel(); Platform.leftRoom(); clearInterval(NET.timer); openOnline(); };
      s.querySelector('#oCopy').onclick = () => {
        const roomCode = $('oRoomCode').textContent;
        const link = Platform.inviteLink(roomCode);
        const done = () => { Sfx.click(); toast('INVITE LINK COPIED'); };
        if (navigator.clipboard) navigator.clipboard.writeText(link).then(done, () => toast(link)); else toast(link);
      };
    }, 'online');
    clearInterval(NET.timer);
    NET.timer = setInterval(() => {
      const el = $('oTime'); if (!el) { clearInterval(NET.timer); return; }
      const t = Math.floor((performance.now() - NET.searchT) / 1000);
      el.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    }, 500);
    if (kind === 'quick') { Platform.updateRoom('quick-match', false); Net.quickMatch(NET.profile); }
    else if (kind === 'room') Net.createRoom(NET.profile);
    else { Platform.updateRoom('room-' + code, false); Net.joinRoom(code, NET.profile); }
  }
  function netStatus(t) { const el = $('oStatus'); if (el) el.textContent = t; }

  // both sides call this with the same setup: the duel starts at once (lockstep keeps them together)
  function netBegin(m) {
    clearInterval(NET.timer);
    Platform.hideInviteButton();
    Platform.updateRoom('duel-' + (m.setup && m.setup.seed ? m.setup.seed : 0), false);
    NET.match = m; NET.ended = false; NET.wantRe = false; NET.theyRe = false; NET.awayAt = 0;
    closeModal(); show(null);
    lastStart = { mode: 'online' };
    Game.startOnline({ role: m.role, me: m.me, seed: m.setup.seed, arena: m.setup.arena, realm: m.setup.realm, D: m.setup.D, players: m.players.map(p => Object.assign({}, p)), send: msg => Net.send(msg) });
    hudCache = {};
    buildHud();
    const foe = m.players[1 - m.me];
    setChip(m.players[m.me].spirit, 'ONLINE 1V1');
    const bb = $('bossBar');
    bb.classList.remove('hidden'); bb.classList.add('duel');
    $('bossName').textContent = foe.name.toUpperCase();
    $('bossTitle').textContent = (ELEMENT_BY_ID[foe.spirit] || NEUTRAL).name.toUpperCase();
    const em = $('bossEmblem'); em.style.setProperty('--c', colorOf(foe.spirit)); em.innerHTML = elementIcon(foe.spirit);
    $('netPing').classList.remove('hidden');
    document.body.classList.add('online');
    banner(`VS ${foe.name.toUpperCase()}`, 'boss');
  }
  function onOnline(ev, d) {
    const m = NET.match; if (!m) return;
    const mine = m.me;
    if (ev === 'round') { if (d.round > 1) banner(d.wins[0] === 1 && d.wins[1] === 1 ? 'FINAL ROUND' : `ROUND ${d.round}`); }
    else if (ev === 'ko') {
      const txt = d.winner < 0 ? 'DRAW · REPLAY' : d.winner === mine ? 'ROUND WON' : 'ROUND LOST';
      setTimeout(() => banner(txt, d.winner === mine ? '' : 'boss'), 600);
      if (d.winner >= 0) (d.winner === mine ? Sfx.unlock : Sfx.denied)();
    } else if (ev === 'over') netResult(d.winner === mine ? 'win' : 'lose', d.wins);
  }
  function netResult(kind, wins, why) {
    if (NET.ended && kind !== 'rematch-update') return;
    NET.ended = true;
    netScore(kind === 'win' || kind === 'left' || kind === 'away');
    if (kind === 'forfeit') { Save.data.net.ban = Date.now() + LEAVE_COOLDOWN * 1000; Save.save(); }
    Game.setOnlineHalt(true);
    const m = NET.match, foe = m ? m.players[1 - m.me].name : 'Opponent';
    const score = wins && m ? `${wins[m.me]} – ${wins[1 - m.me]}` : '';
    const head = kind === 'win' ? 'VICTORY' : kind === 'lose' ? 'DEFEAT' : (kind === 'left' || kind === 'away') ? 'YOU WIN' : 'MATCH FORFEITED';
    const sub = kind === 'left' ? `${foe.toUpperCase()} LEFT THE MATCH` : kind === 'away' ? `${foe.toUpperCase()} WAS AWAY TOO LONG` : kind === 'forfeit' ? `YOU WERE AWAY TOO LONG · COUNTS AS A LOSS` : `${score} · VS ${foe.toUpperCase()}`;
    const canRe = (kind === 'win' || kind === 'lose') && Net.state === 'matched';
    if (kind === 'win') { Sfx.unlock(); Platform.happytime(); }
    $('bossBar').classList.add('hidden');
    modal(`
      <h2 class="${kind === 'win' || kind === 'left' || kind === 'away' ? 'win' : 'lose'}">${head}</h2>
      <div class="result-content">
        <p class="sub">${sub}</p>
        ${why ? `<p class="tip">${why}</p>` : ''}
        <p class="tip on-re" id="oReTxt">${canRe ? 'Run it back?' : ''}</p>
      </div>
      ${resultActions('<button class="btn" id="rLeave"><b>LEAVE</b></button>', canRe ? '<button class="btn primary" id="rRe"><b>REMATCH</b></button>' : '<button class="btn primary" id="rNew"><b>FIND ANOTHER</b></button>')}`, s => {
      s.querySelector('#rLeave').onclick = () => { Sfx.click(); netLeave(); };
      const re = s.querySelector('#rRe');
      if (re) re.onclick = () => {
        Sfx.click(); NET.wantRe = true; Net.send({ t: 'rematch' });
        re.classList.add('is-off'); re.disabled = true;
        $('oReTxt').textContent = NET.theyRe ? 'Starting…' : `Waiting for ${foe}…`;
        netMaybeRematch();
      };
      const nw = s.querySelector('#rNew');
      if (nw) nw.onclick = () => { Sfx.click(); netLeave(true); netSearch('quick'); };
    }, 'result');
  }
  function netMaybeRematch() {
    const m = NET.match;
    if (!m || m.role !== 'host' || !NET.wantRe || !NET.theyRe) return;
    const setup = { seed: (Math.random() * 2147483647) | 0, arena: Math.floor(Math.random() * DUEL_ARENAS.length), realm: Math.floor(Math.random() * REALMS.length), D: m.setup.D };
    Net.send(Object.assign({ t: 'start' }, setup));
    netBegin(Object.assign({}, m, { setup }));
  }
  function onNetMsg(msg) {
    const m = NET.match;
    if (!m) return;
    if (msg.t === 'leave') { if (!NET.ended) netResult('left'); else { $('oReTxt') && ($('oReTxt').textContent = 'Your opponent left.'); const re = $('rRe'); if (re) { re.classList.add('is-off'); re.disabled = true; } } }
    else if (msg.t === 'forfeit') { if (!NET.ended) netResult('forfeit'); }
    else if (msg.t === 'away') { NET.awayAt = performance.now(); Game.onlineAway(true); }
    else if (msg.t === 'back') { NET.awayAt = 0; if (!NET.ended) Game.onlineAway(false); }
    else if (msg.t === 'rematch') { NET.theyRe = true; const t = $('oReTxt'); if (t && NET.ended) t.textContent = NET.wantRe ? 'Starting…' : `${m.players[1 - m.me].name} wants a rematch!`; netMaybeRematch(); }
    else if (msg.t === 'start' && m.role === 'guest' && NET.ended) netBegin(Object.assign({}, m, { setup: { seed: msg.seed | 0, arena: msg.arena | 0, realm: msg.realm | 0, D: msg.D | 0 } }));
  }
  function onNetLost() {
    if (!NET.match) return;
    if (!NET.ended) netResult('left', null);
    else { const t = $('oReTxt'); if (t) t.textContent = 'Your opponent left.'; const re = $('rRe'); if (re) { re.classList.add('is-off'); re.disabled = true; } }
  }
  function netLeave(stay) {
    netPenalty();                    // walking out of a live duel is a loss
    Net.leave();
    Platform.leftRoom();
    NET.match = null; NET.ended = true;
    document.body.classList.remove('online');
    $('netPing').classList.add('hidden'); $('netWait').classList.add('hidden');
    $('bossBar').classList.remove('duel');
    closeModal();
    Game.quit(); Game.idleScene(homeRealm());
    if (!stay) show('home');
  }
  // pause online: the match can't stop, so it's only a way out
  function netPause() {
    modal(`<h2>LEAVE MATCH?</h2><p class="sub">THE DUEL KEEPS RUNNING · LEAVING COUNTS AS A LOSS<br>AND LOCKS QUICK MATCH FOR ${LEAVE_COOLDOWN}s</p>
      <div class="pause-stack"><button class="btn primary" id="pStay"><b>KEEP FIGHTING</b></button><button class="btn" id="pSettings"><b>SETTINGS</b></button><button class="btn danger" id="pLeave"><b>LEAVE MATCH</b></button></div>`, s => {
      s.querySelector('#pStay').onclick = () => { Sfx.click(); closeModal(); };
      s.querySelector('#pSettings').onclick = () => openSettings(true);
      s.querySelector('#pLeave').onclick = () => { Sfx.click(); netLeave(); };
    }, 'pause');
  }
  // the duel never pauses: a hidden tab's tamer stands idle while the match runs on the other screen,
  // and on return it jumps to the live state. Away too long (or closing the page) is a loss.
  function netVisibility(hidden) {
    if (!NET.match || NET.ended) return;
    if (!hidden) Game.onlineReturn();
    Net.send({ t: hidden ? 'away' : 'back' });
  }
  const AWAY_LIMIT = 10;
  addEventListener('pagehide', () => { if (NET.match && !NET.ended) { netPenalty(); Net.send({ t: 'leave' }); } });
  function netTick(h) {
    const d = h.duel; if (!d) return;
    const mine = d.me, foe = d.foe;
    const t = Math.ceil(d.timeLeft), clock = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    $('chipTitle').textContent = `ROUND ${d.round} · ${clock}`;
    const pips = w => `<span class="on-pips">${[0, 1].map(i => `<i class="${i < w ? 'on' : ''}"></i>`).join('')}</span>`;
    const key = `${d.wins}:${d.round}`;
    if (hudCache.duelKey !== key) {
      hudCache.duelKey = key;
      $('waveDots').innerHTML = '';
      $('chipSub').innerHTML = `<b class="on-me">YOU</b>${pips(d.wins[mine])}<span class="on-vs">VS</span>${pips(d.wins[1 - mine])}<b class="on-them">${d.names[1 - mine].toUpperCase()}</b>`;
    }
    if (foe) {
      const w = Math.max(0, foe.hp / foe.maxHp * 100) + '%';
      $('bossFill').style.width = w;
      const bg = $('bossGhost'); if (bg) bg.style.width = w;
    }
    const ping = $('netPing'), r = Net.rtt;
    ping.textContent = r ? r + ' MS' : '—';
    ping.className = 'net-ping' + (r > 180 ? ' bad' : r > 90 ? ' meh' : '');
    // waiting: a slow link, or the other tab is hidden (they forfeit after 15 s)
    const w = $('netWait');
    let txt = '';
    if (!NET.ended && NET.awayAt) {
      const left = Math.max(0, AWAY_LIMIT - (performance.now() - NET.awayAt) / 1000);
      txt = `OPPONENT AWAY · ${Math.ceil(left)}`;
      if (left <= 0) { Net.send({ t: 'forfeit' }); netResult('away'); }
    } else if (!NET.ended && d.resync) txt = 'REJOINING THE DUEL…';
    else if (!NET.ended && d.waitT > 0.6) txt = 'WAITING FOR OPPONENT…';
    w.classList.toggle('hidden', !txt);
    if (txt) $('netWaitText').textContent = txt;
  }

  // the CrazyGames account: a row at the top of Records (every device), and the home header chip (desktop only)
  function accountRow() {
    if (!Platform.accountsAvailable) return '';
    const u = Platform.user;
    if (u && u.username) return `<div class="rec-acct">${u.profilePictureUrl ? `<img src="${esc(u.profilePictureUrl)}" alt="">` : ic('user')}<div><small>SIGNED IN</small><b>${esc(u.username.toUpperCase())}</b></div></div>`;
    return `<div class="rec-acct">${ic('user')}<div><small>CRAZYGAMES ACCOUNT</small><b>NOT SIGNED IN</b></div><button class="btn small primary" id="recAcct"><b>SIGN IN</b></button></div>`;
  }
  async function accountTap() {
    Sfx.ensure(); Sfx.click();
    if (Platform.user) { toast(`SIGNED IN AS ${Platform.user.username.toUpperCase()}`); return; }
    await Platform.login();
    refreshUserChip();
    if (current === 'hub') renderHub();
  }
  function refreshUserChip() {
    const chip = $('userChip');
    if (!chip) return;
    if (!Platform.accountsAvailable) { chip.classList.add('hidden'); return; }
    chip.classList.remove('hidden');
    const u = Platform.user;
    if (u && u.username) {
      chip.innerHTML = `${u.profilePictureUrl ? `<img src="${esc(u.profilePictureUrl)}" alt="">` : ic('user')}<b>${esc(u.username.slice(0, 12).toUpperCase())}</b>`;
      chip.title = u.username;
    } else {
      chip.innerHTML = `${ic('user')}<b>SIGN IN</b>`;
      chip.title = 'Sign in with CrazyGames';
    }
    Icons.hydrate(chip);
  }
  function refreshMuteBtn() {
    const b = $('btnQuickMute');
    if (!b) return;
    const st = Save.data.settings;
    const isMuted = Platform.muteAudio || (!st.sfx && !st.music);
    b.classList.toggle('muted', isMuted);
    b.innerHTML = ic(isMuted ? 'soundOff' : 'sound');
    b.title = Platform.muteAudio ? 'Muted by CrazyGames' : (isMuted ? 'Unmute Audio' : 'Mute Audio');
    Icons.hydrate(b);
  }

  function init() {
    Icons.hydrate();
    applyUiScale();
    loadKeyLayout();
    if (matchMedia('(pointer: coarse)').matches || /mobile|tablet/.test(Platform.device())) document.body.classList.add('touch');
    if (Platform.isOfflineMode && $('btnOnline')) $('btnOnline').classList.add('hidden');
    $('btnPlay').onclick = () => {
      Sfx.ensure(); Sfx.click();
      if (!Save.data.tutorialDone) { startTutorial(); return; }
      const [r, s] = Save.nextStage();
      Platform.maybeMidgame(() => startStage(r, s), { grace: true, light: r === 0 });
    };
    $('btnEndless').onclick = () => { Sfx.ensure(); Sfx.click(); Platform.maybeMidgame(() => startEndless(), { grace: true }); };
    $('btnRift').onclick = () => { Sfx.ensure(); Sfx.click(); openRift(); };
    $('btnOnline').onclick = () => { Sfx.ensure(); Sfx.click(); openOnline(); };
    const qm = $('btnQuickMute');
    if (qm) qm.onclick = () => {
      if (Platform.muteAudio) { toast('MUTED BY PLATFORM SETTINGS'); return; }
      const st = Save.data.settings;
      const turnOn = !st.sfx && !st.music;
      st.sfx = turnOn; st.music = turnOn;
      applySettings(); Save.save(); refreshMuteBtn();
      if (turnOn) { Sfx.ensure(); Sfx.click(); }
    };
    const uc = $('userChip');
    if (uc) uc.onclick = accountTap;
    Platform.onAuth(() => { Save.load(); refreshHome(); refreshUserChip(); if (current === 'hub') renderHub(); });
    Platform.onSettings(() => { refreshMuteBtn(); });
    Platform.onJoinRoom(code => {
      if (!code) return;
      if (Game.online) netLeave(true);
      else if (Game.state === 'play') { Game.quit(); Game.idleScene(homeRealm()); }
      show('home');
      openOnline(code);
    });
    window.addEventListener('keydown', homeKeys);
    document.querySelectorAll('[data-hub]').forEach(b => b.onclick = () => { Sfx.ensure(); Sfx.click(); openHub(); });
    document.querySelectorAll('[data-home-legal]').forEach(b => b.onclick = () => { Sfx.ensure(); Sfx.click(); openLegal(b.dataset.homeLegal); });
    document.querySelectorAll('[data-open]').forEach(b => b.onclick = () => {
      Sfx.ensure(); Sfx.click();
      const k = b.dataset.open;
      if (k === 'settings') openSettings(false);
      else if (k === 'loadout') openLoadout();
      else if (k === 'stages') openMap();
      else if (k === 'codex') { codexSel = Save.loadout()[0]; openCodex(); }
      else if (k === 'shop') { codexSel = Save.loadout()[0]; openCodex('items'); }
      else if (k === 'guide') openGuide();
      else if (k === 'forge') { returnTo = 'home'; openForge(); }
    });
    document.querySelectorAll('[data-back]').forEach(b => b.onclick = () => {
      Sfx.click();
      if (b.closest('#forge') && returnTo === 'map') { returnTo = 'home'; openMap(Game.realmIdx); return; }
      Game.idleScene(b.closest('#map') ? Game.realmIdx : 0);
      show('home');
    });
    $('btnPause').addEventListener('pointerdown', e => { e.stopPropagation(); Sfx.click(); openPause(); });
    $('modal').addEventListener('pointerdown', e => e.stopPropagation());
    $('btnRotateOk').onclick = () => { Sfx.click(); $('rotate').classList.add('hidden'); rotateDismissed = true; };
    $('rotate').onclick = e => { if (e.target === $('rotate')) $('btnRotateOk').click(); };
    bindTouch();

    Game.hooks.onEnd = res => showResult(res);
    // arena countdown: 3 · 2 · 1 · FIGHT, each slammed in over the frozen arena
    let countTimer = 0;
    Game.hooks.onCount = n => {
      const c = $('count'), t = $('countText');
      if (n === 3) { $('banner').classList.add('hidden'); clearTimeout(bannerTimer); }
      t.textContent = n > 0 ? n : 'FIGHT!';
      c.className = 'count' + (n > 0 ? '' : ' go');
      t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
      centreRing(t);
      clearTimeout(countTimer);
      countTimer = setTimeout(() => c.classList.add('hidden'), n > 0 ? 760 : 950);
    };
    // the ring sits on the glyphs' ink, not the text box (side bearings and line metrics shift it)
    const ringCtx = document.createElement('canvas').getContext('2d');
    function centreRing(t) {
      const cs = getComputedStyle(t), fs = parseFloat(cs.fontSize), ls = parseFloat(cs.letterSpacing) || 0;
      ringCtx.font = `${cs.fontWeight} ${fs}px ${cs.fontFamily}`;
      const m = ringCtx.measureText(t.textContent);
      const boxW = t.offsetWidth, boxH = t.offsetHeight;
      const textW = m.width + ls * t.textContent.length;
      const startX = (boxW - textW) / 2;
      const inkCx = startX + (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2;
      const fa = m.fontBoundingBoxAscent || fs * 0.935, fd = m.fontBoundingBoxDescent || fs * 0.25;
      const base = (boxH - (fa + fd)) / 2 + fa;
      const inkCy = base - (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
      t.style.setProperty('--rx', (inkCx - boxW / 2).toFixed(1) + 'px');
      t.style.setProperty('--ry', (inkCy - boxH / 2).toFixed(1) + 'px');
    }
    Game.hooks.onCombo = n => onCombo(n);
    Game.hooks.onOnline = (ev, d) => onOnline(ev, d);
    Net.on('status', t => netStatus(t));
    Net.on('room', code => {
      const r = $('oRoom'); if (!r) return;
      r.classList.remove('hidden'); $('oRoomCode').textContent = code;
      Platform.updateRoom('room-' + code, true, { room: code });
      Platform.showInviteButton(code);
      netStatus('Share the code or invite link. Waiting for your friend\u2026');
    });
    Net.on('error', e => {
      clearInterval(NET.timer); Platform.leftRoom();
      if (NET.match && !NET.ended) return;
      modal(`<h2>COULDN'T CONNECT</h2><p class="tip">${e.text}</p><div class="actions"><button class="btn" id="oErrBack"><b>BACK</b></button></div>`, s => { s.querySelector('#oErrBack').onclick = () => { Sfx.click(); openOnline(); }; }, 'online');
    });
    Net.on('match', m => netBegin(m));
    Net.on('sim', m => Game.onlineMessage(m));
    Net.on('msg', m => onNetMsg(m));
    Net.on('lost', () => onNetLost());
    Game.hooks.onRhythm = (mv, o = {}) => Rhythm.start(mv, pct => Game.endRhythm(pct, o.owner), o);
    Game.hooks.onBoss = e => banner(e.ai.boss.name.toUpperCase(), 'boss');
    // the moves the short tutorial skips are taught once, in the first fights, when they matter
    const tip = (id, text) => {
      if (Game.mode !== 'stage') return;
      const T = Save.data.tips || (Save.data.tips = {});
      if (T[id]) return;
      T[id] = 1; Save.save();
      setTimeout(() => toast(text), 400);
    };
    const touchUI = () => document.body.classList.contains('touch');
    Game.hooks.onBondFull = () => tip('unleash', touchUI() ? 'UNLEASH READY: TAP THE STAR' : 'UNLEASH READY: PRESS R');
    Game.hooks.onEcho = () => tip('echo', touchUI() ? 'SOUL ECHO: TAP THE GLOWING ORB TO USE ITS MOVE' : 'SOUL ECHO: PRESS G TO USE ITS MOVE');
    Game.hooks.onThreat = () => tip('dodge', touchUI() ? 'FOE WINDING UP: TAP STEP OR HOLD WARD' : 'FOE WINDING UP: SHIFT TO STEP, HOLD F TO WARD');
    Game.hooks.onToast = (t, big) => (big ? banner(t.toUpperCase()) : toast(t.toUpperCase()));
    Game.hooks.onWave = (i, n, boss) => { if (!boss && (Game.mode === 'stage' || Game.mode === 'rift') && i > 0) banner(i === n - 1 ? 'FINAL WAVE' : `WAVE ${i + 1}`); };
    Game.hooks.onKill = (e, ringout) => { if (ringout) toast('RING OUT! +2'); };
    Game.hooks.onItemUsed = () => {};
    Game.hooks.onFlowRank = (r, up) => { const el = $('flow'); if (el && up && r >= 0) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); } };
    Game.hooks.onRiftPick = (choices, floor) => riftPick(choices, floor);
    Game.hooks.onRiftFloor = (floor, def) => {
      hudCache = {}; riftChip();
      const tw = def.twist && def.twist !== 'none' ? TWISTS[def.twist] : null;
      banner(def.boss && !def.rogue ? `FLOOR ${floor} · GREAT SPIRIT` : def.rogue ? `FLOOR ${floor} · ROGUE TAMER` : `FLOOR ${floor}`, def.boss ? 'boss' : '');
      if (tw) setTimeout(() => toast(`${tw.name.toUpperCase()}: ${tw.desc.toUpperCase()}`), 900);
    };

    applySettings();
    refreshUserChip();
    refreshMuteBtn();
    Game.idleScene(homeRealm());
    show('home');
    document.body.classList.add('ui-ready');   // starts the title's CSS slam-in together with TitleFx
    TitleFx.init();
    checkRotate();

    // CrazyGames Instant Multiplayer or Invite Link takes priority over tutorial
    const inv = Platform.getInviteRoom();
    if (inv && !Platform.isOfflineMode) {
      setTimeout(() => openOnline(inv), 250);
    } else if (Platform.isInstantMultiplayer && !Platform.isOfflineMode) {
      // the party leader lands straight in a private room: the invite button and link bring the friend in
      setTimeout(() => netSearch('room'), 250);
    } else if (!Save.data.tutorialDone) {
      startTutorial();
    }
  }

  // menus and HUD scale smoothly across CrazyGames embeds (800x450..2560x1440) and mobile portrait/landscape
  function applyUiScale() {
    const touch = document.body.classList.contains('touch');
    const portrait = document.body.classList.contains('portrait');
    const k = portrait ? clamp(innerWidth / 410, 0.86, 1.08)
      : touch ? clamp(Math.min(innerWidth / 960, innerHeight / 540), 0.82, 1.25)
      : clamp(Math.min(innerWidth / 1280, innerHeight / 720), 0.80, 1.45);
    document.documentElement.style.setProperty('--ui', k.toFixed(3));
    homeShift();
  }

  // the home menu frames the arena from all sides now (rail left, duo plate right, deck below): no shift
  function homeShift() { Game.setShift(0); }

  // home: ←/→ walk the mode deck, Enter picks (buttons already handle Enter/Space)
  function homeKeys(e) {
    if (current !== 'home' || modalOpen() || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const cards = [...document.querySelectorAll('#home .deck-card')];
    let i = cards.indexOf(document.activeElement);
    i = i < 0 ? 0 : (i + (e.key === 'ArrowRight' ? 1 : -1) + cards.length) % cards.length;
    cards[i].focus(); e.preventDefault();
  }


  function toMenu() { Sfx.click(); closeModal(); Game.quit(); Game.idleScene(homeRealm()); show('home'); }

  // Portrait phones and narrow portrait frames get their own layout (body.portrait). Landscape still gives the widest view of the
  // arena, so the first time a touch session is in portrait a small card suggests turning sideways. It never
  // blocks play, and it appears at most once per session.
  function checkRotate() {
    const touch = document.body.classList.contains('touch');
    const portrait = window.innerHeight > window.innerWidth * 1.1 && (touch || window.innerWidth <= 760);
    const was = document.body.classList.contains('portrait');
    document.body.classList.toggle('portrait', portrait);
    // in portrait the boss bar joins the top-left stack (under the energy meter), so nothing overlaps
    const bb = $('bossBar'), stack = $('hudStack');
    if (bb && stack) {
      if (portrait && bb.parentNode !== stack) stack.insertBefore(bb, $('combo'));
      else if (!portrait && bb.parentNode === stack) $('hud').insertBefore(bb, stack.nextSibling);
    }
    if (was !== portrait) { applyUiScale(); Game.resize(); homeShift(); }
    let seen = rotateDismissed;
    try { seen = seen || sessionStorage.getItem('er_rotate_hint') === '1'; } catch (e) {}
    const show = portrait && touch && !seen;
    if (show && $('rotate').classList.contains('hidden')) {
      rotateDismissed = true;
      try { sessionStorage.setItem('er_rotate_hint', '1'); } catch (e) {}
    }
    if (!portrait) $('rotate').classList.add('hidden');
    else if (show) $('rotate').classList.remove('hidden');
  }

  return {
    netVisibility, applySettings, openSettings,
    init, tick, show, openPause, lowerGfx, resume, toast, checkRotate, applyUiScale, modalOpen, closeModal, startStage,
    get screen() { return current; },
  };
})();
