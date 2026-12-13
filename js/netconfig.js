'use strict';
/* =========================================================================
   Online 1v1 network settings: the ONLY file you edit to point the game at
   your own servers. See MULTIPLAYER_SETUP.md for the click-by-click setup.

   Everything here is optional: with the defaults the game uses the free
   public PeerJS cloud for matchmaking and Google/Cloudflare STUN, which
   works for most players but has no uptime guarantee and can't connect a
   few strict networks (some mobile carriers, school/office firewalls).
   ========================================================================= */
const NETCONFIG = {
  // 1) Your own PeerJS signalling server (the `server/` folder, deployed to Render).
  //    null = the free public PeerJS cloud (0.peerjs.com).
  //    Example: { host: 'ragdoll-spirits-peer.onrender.com', port: 443, path: '/peerjs', secure: true, key: 'ragspirits' }
  peerServer: null,

  // 2) TURN relay for players behind strict firewalls. Use ONE of these:
  //    a) a credentials URL (Metered: "TURN Server" > your app > the API URL that returns the ICE servers array):
  //       turnFetchUrl: 'https://YOURAPP.metered.live/api/v1/turn/credentials?apiKey=YOUR_API_KEY',
  turnFetchUrl: '',
  //    b) or fixed entries copied from your provider:
  //       turn: [{ urls: 'turn:global.relay.metered.ca:443?transport=tcp', username: '...', credential: '...' }],
  turn: [],
};
