// Usage: serve the repo on :8123 (python3 -m http.server 8123), then: REPS=4 R=0,1,2 node tools/boss_bench.js
// boss benchmark: a bot (wind spirit, upgrades scaled to the chapter) fights each realm's Great Spirit.
// Reports time to kill and damage taken as a share of the player's real max health.
const { chromium } = require('playwright');
const REALMS = (process.env.R || '0,1,2,3,4,5,6,7,8,9').split(',').map(Number);
const REPS = +(process.env.REPS || 3);
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await p.addInitScript(() => { let vt = 1000, cbs = []; performance.now = () => vt; window.requestAnimationFrame = cb => { cbs.push(cb); return 1; };
    window.__step = n => { for (let i = 0; i < n; i++) { vt += 1000 / 60; const c = cbs; cbs = []; c.forEach(f => { try { f(vt); } catch (e) {} }); } }; });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8123/index.html'); await p.evaluate(() => __step(30)); await p.evaluate(() => { Save.data.tutorialDone = true; Save.save(); }); await p.reload(); await p.evaluate(() => __step(30));
  const rows = [];
  for (const r of REALMS) {
    const agg = { dmg: 0, t: 0, win: 0, bossHp: 0, falls: 0, hits: 0 };
    for (let rep = 0; rep < REPS; rep++) {
      const res = await p.evaluate(([r, rep]) => {
        Math.random = (() => { let s = 4321 + rep * 977 + r * 31; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
        const L = Math.min(8, Math.round(r * 0.8));
        Object.assign(Save.data.upgrades, { vitality: L, might: L, ward: Math.min(6, Math.round(r * 0.6)), focus: Math.min(6, Math.round(r * 0.5)) });
        UI.startStage(r, 7); __step(5);
        const D = Game.dev, pl = D.player(), realMax = pl.maxHp;
        pl.maxHp = pl.hp = 1e7;
        for (let i = 0; i < 400; i++) { pl.hp = 1e7; pl.secondLife = 1; Game.update(1 / 60); }
        // clear the escort, then wait for the Great Spirit to land
        let boss = null;
        for (let k = 0; k < 900 && !boss; k++) { pl.hp = 1e7; pl.secondLife = 1; for (const e of D.enemies()) if (e.kind !== 'boss') D.kill(e); Game.update(1 / 60); boss = D.enemies().find(e => e.kind === 'boss'); }
        if (!boss) return { err: 'noboss' };
        for (let k = 0; k < 90; k++) { pl.hp = 1e7; pl.secondLife = 1; Game.update(1 / 60); }
        pl.hp = 1e7; let ringN = 0, bPrev = boss.hp, stateEnd = '', prevHp = pl.hp, hits = 0, falls = 0, n = 0, atkT = 0;
        const bossMax = boss.maxHp;
        const isls = () => D.islands();
        while (n < 60 * 240 && boss.alive) {
          if (Game.state !== 'play') { stateEnd = Game.state; break; }
          const me = pl.root, low = Math.max(...isls().map(i => i.top));
          if (me.y > low + 120) { falls++; const ni = isls().slice().sort((a, b) => (b.right - b.left) - (a.right - a.left))[0]; D.tp(ni.x, ni.top - 40); pl.hp -= realMax * 0.25; }
          const foes = D.enemies().filter(e => !e.decor && e.alive);
          foes.sort((a, b) => Math.hypot(a.root.x - me.x, a.root.y - me.y) - Math.hypot(b.root.x - me.x, b.root.y - me.y));
          const f = foes[0]; if (!f) break;
          const dx = f.root.x - me.x, dy = f.root.y - me.y;
          let jx = Math.abs(dx) > 70 ? Math.sign(dx) : 0;
          const ahead = isls().some(i => me.x + jx * 60 > i.left && me.x + jx * 60 < i.right && Math.abs(i.top - me.y) < 14);
          if (me.grounded && !ahead && jx) { if (Math.abs(dy) < 200) Game.press('jump'); else jx = 0; }
          if (!me.grounded) { const below = isls().find(i => me.x > i.left && me.x < i.right && i.top > me.y); if (!below) { const ni = isls().slice().sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0]; jx = Math.sign(ni.x - me.x); if (me.vy > 0 && n % 20 === 0) Game.press('jump'); } }
          Game.setJoy(jx);
          if (dy < -120 && me.grounded && Math.abs(dx) < 260 && n % 30 === 0) Game.press('jump');
          atkT -= 1 / 60; const dd = Math.hypot(dx, dy);
          if (dd < 120 && atkT <= 0) { Game.press('attack'); atkT = 0.18; } else Game.release('attack');
          if (n % 90 === 45 && dd < 420) { const c = f.chest(); D.use(1 + (n / 90 | 0) % 2, c.x, c.y); }
          if (pl.bond >= 100 && n % 30 === 0 && dd < 500) { Game.press('ult'); }
          pl.secondLife = 1; Game.update(1 / 60); Game.release('ult');
          if (pl.secondLife === 0) { falls++; pl.hp = Math.min(pl.hp, prevHp) - realMax * 0.25; } Game.setKey('up', false); n++;
          if (bPrev - boss.hp >= bossMax * 0.2) ringN++; bPrev = boss.hp;
          if (pl.hp < prevHp) hits++;
          prevHp = pl.hp;
        }
        Game.setJoy(0); Game.release('attack');
        const lowest = Math.max(...isls().map(i => i.top)); const out = { ringN, bossFell: !boss.alive && boss.root.y > lowest + 100 ? 1 : 0, stateEnd, dmg: (1e7 - pl.hp) / realMax, t: n / 60, win: boss.alive ? 0 : 1, bossLeft: boss.alive ? boss.hp / bossMax : 0, bossHp: bossMax, falls, hits, realMax, el: boss.el };
        Game.quit(); UI.show('home');
        return out;
      }, [r, rep]);
      if (res.err) { console.log(r, res.err); continue; }
      if (process.env.V) console.log(r, rep, JSON.stringify(res));
      agg.dmg += res.dmg; agg.t += res.t; agg.win += res.win; agg.bossHp = res.bossHp; agg.falls += res.falls; agg.hits += res.hits; agg.left = (agg.left || 0) + res.bossLeft; agg.el = res.el; agg.bossFell = (agg.bossFell || 0) + res.bossFell; agg.ringN = (agg.ringN || 0) + res.ringN; agg.max = res.realMax;
    }
    const row = { r, el: agg.el, bossHp: agg.bossHp, plMax: agg.max, ttk: +(agg.t / REPS).toFixed(1), dmgTaken: +(agg.dmg / REPS).toFixed(2), dps: +((agg.dmg / agg.t) * agg.max).toFixed(1), kills: agg.win + '/' + REPS, bossLeft: +((agg.left || 0) / REPS).toFixed(2), falls: agg.falls, bossFell: agg.bossFell || 0, bossRingouts: agg.ringN || 0 };
    rows.push(row); console.log(JSON.stringify(row));
  }
  console.log('errors', errs.slice(0, 5)); await b.close();
})();
