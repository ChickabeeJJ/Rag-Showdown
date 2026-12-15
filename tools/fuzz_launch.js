// Usage: serve the repo on :8123, then: node tools/fuzz_launch.js  (ELS=wind,fire to limit spirits). Flags the hero hanging far above the arena.
// fuzz: every spirit spams random moves in real fights; flag the player hanging far above the arena
const { chromium } = require('playwright');
const ELS = process.env.ELS ? process.env.ELS.split(',') : null;
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await p.addInitScript(() => { let vt = 1000, cbs = []; performance.now = () => vt; window.requestAnimationFrame = cb => { cbs.push(cb); return 1; };
    window.__step = n => { for (let i = 0; i < n; i++) { vt += 1000 / 60; const c = cbs; cbs = []; c.forEach(f => { try { f(vt); } catch (e) {} }); } }; });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8123/index.html'); await p.evaluate(() => __step(30)); await p.evaluate(() => { Save.data.tutorialDone = true; Save.save(); }); await p.reload(); await p.evaluate(() => __step(30));
  const els = ELS || await p.evaluate(() => ELEMENTS.map(e => e.id));
  for (const el of els) {
    const res = await p.evaluate(([el, seed]) => {
      Math.random = (() => { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
      const out = [];
      for (const r of [2, 5, 8]) {
        UI.startStage(r, 2); __step(5);
        const D = Game.dev, pl = D.player(); D.setEl(el);
        pl.maxHp = pl.hp = 1e7;
        let highT = 0, n = 0, lastMv = '', flagged = 0;
        const hist = [];
        while (n < 60 * 50 && Game.state === 'play') {
          pl.hp = 1e7; pl.secondLife = 1; pl.energy = 999; pl.bond = n % 900 === 0 ? 100 : pl.bond;
          const top = Math.min(...D.islands().map(i => i.top));
          const foes = D.enemies().filter(e => e.alive);
          const f = foes.sort((a, b) => Math.abs(a.root.x - pl.root.x) - Math.abs(b.root.x - pl.root.x))[0];
          const tx = f ? f.root.x : pl.root.x + 200, ty = f ? f.root.y - 40 : pl.root.y;
          Game.setJoy(f ? Math.sign(tx - pl.root.x) * (Math.random() < 0.7 ? 1 : 0) : 0);
          const roll = Math.random();
          if (roll < 0.05) { Game.press('attack'); lastMv = 'basic'; } else Game.release('attack');
          if (roll > 0.985) { const s = 1 + (Math.random() < 0.5 ? 1 : 0); for (const k in pl.cds) pl.cds[k] = 0; D.use(s, tx, ty); lastMv = 'p' + s; }
          if (roll > 0.975 && roll < 0.98) { Game.press('jump'); }
          if (roll > 0.97 && roll < 0.972 && pl.bond >= 100) { Game.press('ult'); lastMv = 'ult'; }
          if (roll > 0.96 && roll < 0.963) { Game.press('step'); }
          Game.update(1 / 60); Game.release('jump'); Game.release('ult'); Game.release('step'); n++;
          hist.push([n, Math.round(pl.root.y), Math.round(pl.root.vy), lastMv, pl.action ? pl.action.move.id : '-', +(pl.gMul || 1).toFixed(3), pl.mode, pl.dash ? 'dash' : '', pl.jugFloat > 0 ? 'jug' : ''].join(' '));
          if (hist.length > 240) hist.shift();
          if (pl.root.y < top - 500) highT += 1 / 60; else highT = 0;
          if (highT > 2.5 && !flagged) { flagged = 1; out.push({ r, n, top, y: pl.root.y, vy: pl.root.vy, gMul: pl.gMul, mode: pl.mode, action: pl.action && pl.action.move.id, dash: pl.dash, ghost: !!pl.root.ghostTo, hist: hist.filter((_, i) => i % 15 === 0 || i > hist.length - 5) }); }
        }
        Game.quit(); UI.show('home');
      }
      return out;
    }, [el, 777]);
    console.log(el, res.length ? JSON.stringify(res) : 'ok');
  }
  console.log('errors', errs.slice(0, 5)); await b.close();
})();
