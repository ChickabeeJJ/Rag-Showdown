'use strict';
/* Ragdoll Spirits signalling server (PeerJS).
   Deploy this folder as a Node web service (e.g. Render: Root Directory = server, Build = npm install,
   Start = npm start). Then set NETCONFIG.peerServer in js/netconfig.js to this service's host.

   Env vars (all optional):
     PORT          set by the host automatically
     PEER_KEY      must match NETCONFIG.peerServer.key (default 'ragspirits')
     ALLOW_ORIGINS comma-separated list of page origins allowed to connect (default: any)
*/
const express = require('express');
const { ExpressPeerServer } = require('peer');

const PORT = +process.env.PORT || 9000;
const KEY = process.env.PEER_KEY || 'ragspirits';
const ORIGINS = (process.env.ALLOW_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);

const app = express();
app.set('trust proxy', 1);
app.use((req, res, next) => {
  const o = req.headers.origin;
  if (o && (!ORIGINS.length || ORIGINS.includes(o))) res.setHeader('Access-Control-Allow-Origin', o);
  next();
});
// a health check for the host and for uptime pings: GET /health -> ok
app.get('/', (req, res) => res.type('text').send('Ragdoll Spirits signalling server is running.'));
app.get('/health', (req, res) => res.type('text').send('ok'));

const server = app.listen(PORT, () => console.log(`signalling server on :${PORT} (key ${KEY})`));
const peer = ExpressPeerServer(server, {
  path: '/',
  key: KEY,
  proxied: true,              // behind the host's HTTPS proxy
  allow_discovery: false,     // nobody can list connected players
  alive_timeout: 60000,
  concurrent_limit: 5000,
});
app.use('/peerjs', peer);

let online = 0;
peer.on('connection', () => { online++; });
peer.on('disconnect', () => { online = Math.max(0, online - 1); });
app.get('/stats', (req, res) => res.json({ online }));
