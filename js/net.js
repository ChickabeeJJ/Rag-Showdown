'use strict';
/* =========================================================================
   Net: online 1v1 transport. Peer-to-peer WebRTC data channels through
   PeerJS (vendored in js/vendor). Only matchmaking goes through the PeerJS
   signalling service; the match itself runs browser to browser.

   Quick Match: a handful of well-known lobby slots (…-qm-0..5). A searcher
   knocks on each slot; a free host answers. Finding nobody, it claims the
   first free slot and waits as a host, re-checking lower slots now and then
   so two waiting hosts still find each other.
   Rooms: a 5-letter code (…-room-CODE) or an invite link (?room=CODE).

   The match itself is lockstep (see Game.startOnline): this layer only
   carries per-tick inputs, hashes and the round flow.
   ========================================================================= */

const Net = (() => {
  const VER = 1;                         // bump when the simulation or the messages change
  const PREFIX = 'ragspirits-v' + VER + '-';
  const SLOTS = 6;
  const CODE_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ';
  let peer = null, conn = null, role = null, h = {}, me = null, them = null;
  let state = 'idle';                    // idle | searching | hosting | joining | matched | closed
  let hbTimer = null, rescanTimer = null, lastRx = 0, rtt = 0, closing = false, gen = 0;
  let pending = null, pendingT = null;    // host: the guest we've offered a match to, until it says go

  // STUN finds each player's public address; TURN (set in js/netconfig.js) relays the match for the few networks
  // that block direct peer-to-peer. The signalling server (also in js/netconfig.js) only introduces the two peers.
  const CFG = typeof NETCONFIG !== 'undefined' ? NETCONFIG : {};
  const STUN = ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun.cloudflare.com:3478'].map(urls => ({ urls }));
  let turnList = Array.isArray(CFG.turn) ? CFG.turn.slice() : [], turnAt = 0;
  // fetch short-lived TURN credentials (cached 10 min; never blocks a match for more than 3 s)
  async function loadTurn() {
    if (!CFG.turnFetchUrl || Date.now() - turnAt < 600000) return;
    try {
      const ctl = typeof AbortController === 'function' ? new AbortController() : null;
      const to = setTimeout(() => ctl && ctl.abort(), 3000);
      const r = await fetch(CFG.turnFetchUrl, ctl ? { signal: ctl.signal } : {});
      clearTimeout(to);
      const j = await r.json();
      const list = Array.isArray(j) ? j : (j && (j.iceServers || j.ice_servers)) || [];
      if (list.length) { turnList = (Array.isArray(CFG.turn) ? CFG.turn : []).concat(list); turnAt = Date.now(); }
    } catch (e) { /* no TURN this time: STUN alone still connects most players */ }
  }

  const available = () => typeof Peer === 'function' && typeof RTCPeerConnection === 'function';
  function opts() {
    const u = new URLSearchParams(location.search);
    const o = { debug: 0, config: { iceServers: STUN.concat(turnList) } };
    const srv = CFG.peerServer;
    if (srv && srv.host) Object.assign(o, { host: srv.host, port: +(srv.port || 443), path: srv.path || '/', secure: srv.secure !== false, key: srv.key || 'peerjs' });
    // a test override: ?peerhost=localhost&peerport=9000&peerpath=/peerjs&peersecure=0
    const host = u.get('peerhost');
    if (host) Object.assign(o, { host, port: +(u.get('peerport') || 9000), path: u.get('peerpath') || '/', secure: u.get('peersecure') === '1', key: u.get('peerkey') || o.key || 'peerjs' });
    return o;
  }
  /** which signalling server and relay this build uses (shown in the online lobby's footer) */
  const info = () => ({ server: CFG.peerServer && CFG.peerServer.host ? 'own' : 'public', turn: turnList.length > 0 || !!CFG.turnFetchUrl });
  const emit = (ev, d) => { if (h[ev]) try { h[ev](d); } catch (e) { console.error(e); } };

  function cleanTimers() { clearInterval(hbTimer); clearTimeout(rescanTimer); hbTimer = rescanTimer = null; }
  function teardown() {
    cleanTimers(); release();
    const c = conn, p = peer;
    conn = null; peer = null; role = null; them = null;
    try { c && c.close(); } catch (e) { /* already gone */ }
    try { p && p.destroy(); } catch (e) { /* already gone */ }
  }
  function cancel() { gen++; closing = true; teardown(); state = 'idle'; closing = false; }

  // a Peer with the given id (or a random one); resolves once the signalling server knows it
  async function openPeer(id) {
    await loadTurn();
    return new Promise((res, rej) => {
      let p;
      try { p = id ? new Peer(id, opts()) : new Peer(opts()); } catch (e) { rej({ type: 'unsupported' }); return; }
      const to = setTimeout(() => { cleanup(); try { p.destroy(); } catch (e) { /* */ } rej({ type: 'server-timeout' }); }, 9000);
      const onOpen = () => { cleanup(); res(p); };
      const onErr = e => { cleanup(); try { p.destroy(); } catch (x) { /* */ } rej(e || { type: 'error' }); };
      function cleanup() { clearTimeout(to); p.off('open', onOpen); p.off('error', onErr); }
      p.on('open', onOpen); p.on('error', onErr);
    });
  }

  // knock on a host id: hello → accept / busy / ver; resolves with the open connection and the host's answer
  function knock(p, id, wait = 2600) {
    return new Promise(res => {
      let done = false, c = null;
      const finish = v => { if (done) return; done = true; clearTimeout(to); p.off('error', onPeerErr); if (!v && c) { try { c.close(); } catch (e) { /* */ } } res(v); };
      const to = setTimeout(() => finish(null), wait);
      const onPeerErr = e => { if (e && e.type === 'peer-unavailable' && String(e.message || '').includes(id)) finish(null); };
      p.on('error', onPeerErr);
      try { c = p.connect(id, { reliable: true, serialization: 'json' }); } catch (e) { finish(null); return; }
      if (!c) { finish(null); return; }
      c.on('open', () => { clearTimeout(to); setTimeout(() => finish(null), 4000); c.send({ t: 'hello', v: VER, p: me }); });
      c.on('data', m => {
        if (!m || done) return;
        if (m.t === 'ping') c.send({ t: 'pong', ts: m.ts });
        else if (m.t === 'accept') finish({ conn: c, m });
        else if (m.t === 'busy') finish(null);
        else if (m.t === 'ver') { finish(null); emit('error', { code: 'version', text: 'Your opponent is on a different version of the game. Refresh to update.' }); }
      });
      c.on('error', () => finish(null));
      c.on('close', () => finish(null));
    });
  }

  // as a host: answer the first good hello, turn everyone else away
  function listen(p, myGen) {
    p.on('connection', c => {
      c.on('data', m => {
        if (!m) return;
        if (myGen !== gen || conn || (pending && pending !== c)) { if (m.t === 'hello') { c.send({ t: 'busy' }); setTimeout(() => { try { c.close(); } catch (e) { /* */ } }, 300); } return; }
        if (m.t === 'hello') {
          if (m.v !== VER) { c.send({ t: 'ver', v: VER }); setTimeout(() => { try { c.close(); } catch (e) { /* */ } }, 300); return; }
          c._hello = m.p; hold(c); c.send({ t: 'ping', ts: performance.now() });
        } else if (m.t === 'pong' && pending === c && !c._setup) {
          rtt = performance.now() - m.ts;
          const D = Math.max(3, Math.min(9, Math.ceil(rtt / 2 / 16.7) + 2));
          c._setup = { seed: (Math.random() * 2147483647) | 0, arena: Math.floor(Math.random() * DUEL_ARENAS.length), realm: Math.floor(Math.random() * REALMS.length), D };
          c.send(Object.assign({ t: 'accept', v: VER, p: me }, c._setup));
        } else if (m.t === 'go' && pending === c && c._setup) {
          release(); matched(c, 'host', sanitize(c._hello), c._setup);
        } else if (m.t === 'nope' && pending === c) {
          release(); try { c.close(); } catch (e) { /* */ }
        }
      });
      c.on('close', () => { if (pending === c) release(); });
    });
  }
  // a guest we offered a match must confirm it (it may have been offered several at once and picked another)
  function hold(c) { pending = c; clearTimeout(pendingT); pendingT = setTimeout(() => { if (pending === c) { release(); try { c.close(); } catch (e) { /* */ } } }, 6000); }
  function release() { pending = null; clearTimeout(pendingT); }
  // as a guest: take an offer (or turn it down)
  function take(r, myGen) {
    if (myGen !== gen || conn || pending) { try { r.conn.send({ t: 'nope' }); } catch (e) { /* */ } setTimeout(() => { try { r.conn.close(); } catch (e) { /* */ } }, 300); return false; }
    try { r.conn.send({ t: 'go' }); } catch (e) { return false; }
    matched(r.conn, 'guest', sanitize(r.m.p), { seed: r.m.seed | 0, arena: r.m.arena | 0, realm: r.m.realm | 0, D: r.m.D | 0 });
    return true;
  }
  // knock on several hosts at once; keep the first that offers a match
  function knockAll(p, ids, myGen) {
    return new Promise(res => {
      let left = ids.length, won = false;
      if (!left) { res(false); return; }
      ids.forEach(id => knock(p, id).then(r => {
        left--;
        if (r && take(r, myGen) && !won) { won = true; res(true); }   // once matched, take() turns later offers down
        if (!left && !won) res(false);
      }));
    });
  }

  function sanitize(p) {
    p = p && typeof p === 'object' ? p : {};
    const name = String(p.name || 'Tamer').replace(/[^\w \-.']/g, '').trim().slice(0, 16) || 'Tamer';
    return { name, spirit: String(p.spirit || 'fire').slice(0, 20), body: /^#[0-9a-f]{6}$/i.test(p.body || '') ? p.body : '#e8e2d4', hat: typeof p.hat === 'string' && /^[a-z]{2,16}$/.test(p.hat) ? p.hat : null };
  }

  function matched(c, r, other, setup) {
    cleanTimers();
    conn = c; role = r; them = other; state = 'matched'; lastRx = performance.now();
    c.on('data', onData);
    c.on('close', () => lost('closed'));
    c.on('error', () => lost('error'));
    if (peer) peer.on('disconnected', () => { /* the match keeps running browser to browser */ });
    hbTimer = setInterval(() => {
      if (!conn) return;
      try { conn.send({ t: 'ping', ts: performance.now() }); } catch (e) { /* */ }
      if (performance.now() - lastRx > 6500) lost('timeout');
    }, 1000);
    emit('match', { role: r, me: r === 'host' ? 0 : 1, players: r === 'host' ? [me, other] : [other, me], setup });
  }
  function lost(why) {
    if (!conn || closing) return;
    const was = state;
    teardown(); state = 'closed';
    if (was === 'matched') emit('lost', { why });
  }
  function onData(m) {
    lastRx = performance.now();
    if (!m || typeof m.t !== 'string') return;
    if (m.t === 'ping') { send({ t: 'pong', ts: m.ts }); return; }
    if (m.t === 'pong') { if (typeof m.ts === 'number') { const r = performance.now() - m.ts; if (r >= 0 && r < 10000) rtt = rtt ? rtt * 0.7 + r * 0.3 : r; } return; }
    if (m.t === 'i' || m.t === 'h' || m.t === 'fix' || m.t === 'sync') { emit('sim', m); return; }
    emit('msg', m);
  }
  function send(m) { if (conn && conn.open) try { conn.send(m); } catch (e) { /* the close handler deals with it */ } }

  /* ---- Quick Match */
  async function quickMatch(profile) {
    cancel(); const myGen = gen;
    me = sanitize(profile); state = 'searching';
    if (!available()) { emit('error', { code: 'unsupported', text: 'This browser can’t make peer-to-peer connections.' }); return; }
    let p;
    try { p = await openPeer(null); } catch (e) { if (myGen === gen) failServer(e); return; }
    if (myGen !== gen) { p.destroy(); return; }
    peer = p;
    emit('status', 'Looking for an opponent…');
    const slots = Array.from({ length: SLOTS }, (_, i) => PREFIX + 'qm-' + i);
    if (await knockAll(p, slots, myGen)) return;
    if (myGen !== gen) return;
    // nobody waiting: take a slot and wait
    p.destroy(); peer = null;
    for (let i = 0; i < SLOTS; i++) {
      let hp;
      try { hp = await openPeer(PREFIX + 'qm-' + i); } catch (e) { if (myGen !== gen) return; if (e && e.type === 'unavailable-id') continue; failServer(e); return; }
      if (myGen !== gen) { hp.destroy(); return; }
      peer = hp; state = 'hosting';
      listen(hp, myGen);
      emit('status', 'Waiting for an opponent…');
      // a host in a higher slot keeps checking the lower ones, so two waiting players meet
      const rescan = async () => {
        if (myGen !== gen || conn || state !== 'hosting') return;
        if (!pending && await knockAll(hp, Array.from({ length: i }, (_, j) => PREFIX + 'qm-' + j), myGen)) return;
        if (myGen !== gen || conn) return;
        rescanTimer = setTimeout(rescan, 4000 + Math.random() * 3000);
      };
      if (i > 0) rescanTimer = setTimeout(rescan, 800 + Math.random() * 1200);
      return;
    }
    emit('error', { code: 'full', text: 'Matchmaking is busy right now. Try again in a moment, or play a friend with a room code.' });
  }

  /* ---- Rooms */
  const newCode = () => Array.from({ length: 5 }, () => CODE_ABC[Math.floor(Math.random() * CODE_ABC.length)]).join('');
  async function createRoom(profile) {
    cancel(); const myGen = gen;
    me = sanitize(profile); state = 'hosting';
    if (!available()) { emit('error', { code: 'unsupported', text: 'This browser can’t make peer-to-peer connections.' }); return; }
    for (let k = 0; k < 4; k++) {
      const code = newCode();
      let p;
      try { p = await openPeer(PREFIX + 'room-' + code); } catch (e) { if (myGen !== gen) return; if (e && e.type === 'unavailable-id') continue; failServer(e); return; }
      if (myGen !== gen) { p.destroy(); return; }
      peer = p; listen(p, myGen);
      emit('room', code);
      return;
    }
    emit('error', { code: 'server', text: 'Couldn’t open a room. Try again.' });
  }
  async function joinRoom(code, profile) {
    cancel(); const myGen = gen;
    me = sanitize(profile); state = 'joining';
    code = String(code || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5);
    if (code.length !== 5) { emit('error', { code: 'code', text: 'Room codes are 5 letters.' }); return; }
    if (!available()) { emit('error', { code: 'unsupported', text: 'This browser can’t make peer-to-peer connections.' }); return; }
    let p;
    try { p = await openPeer(null); } catch (e) { if (myGen === gen) failServer(e); return; }
    if (myGen !== gen) { p.destroy(); return; }
    peer = p;
    emit('status', 'Joining room ' + code + '…');
    const r = await knock(p, PREFIX + 'room-' + code, 9000);
    if (myGen !== gen) return;
    if (r && take(r, myGen)) return;
    else { teardown(); state = 'idle'; emit('error', { code: 'noroom', text: 'Couldn’t join room ' + code + '. Check the code, or the room is full, or your network blocks direct connections.' }); }
  }
  function failServer(e) {
    teardown(); state = 'idle';
    const t = e && e.type;
    emit('error', { code: t || 'server', text: t === 'browser-incompatible' || t === 'unsupported' ? 'This browser can’t make peer-to-peer connections.' : 'Couldn’t reach the matchmaking server. Check your connection and try again.' });
  }

  // leave the match: tell the other side first, then close
  function leave() {
    if (conn && conn.open) { send({ t: 'leave' }); const c = conn, p = peer; conn = null; peer = null; cleanTimers(); setTimeout(() => { try { c.close(); } catch (e) { /* */ } try { p && p.destroy(); } catch (e) { /* */ } }, 250); }
    else teardown();
    state = 'idle'; gen++;
  }

  return {
    VER, available, info, quickMatch, createRoom, joinRoom, cancel, leave, send,
    on(ev, fn) { h[ev] = fn; },
    get state() { return state; }, get role() { return role; }, get rtt() { return Math.round(rtt); }, get them() { return them; },
  };
})();
