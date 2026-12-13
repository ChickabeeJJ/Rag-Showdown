'use strict';
/* =========================================================================
   Terms of Use and Privacy Policy. One source for both places they appear:
   the in-game LEGAL sheet (ui.js) and the standalone terms.html and
   privacy.html pages.

   LEGAL_CONTACT: put a contact address or page here (for example an email
   address or a link) and it is shown in both documents. Left empty, the
   documents point players to the page where they found the game.
   ========================================================================= */

const LEGAL_CONTACT = '';
const LEGAL_UPDATED = 'December 11, 2026';
const LEGAL_OWNER = 'Vappy Games';   // the game's developer and owner

const LEGAL = (() => {
  const contact = () => (LEGAL_CONTACT
    ? `contact us at <b>${LEGAL_CONTACT}</b>`
    : `contact ${LEGAL_OWNER} through the page or store listing where you found the game`);

  const privacy = () => `
    <p class="lg-meta">Last updated ${LEGAL_UPDATED}</p>
    <p>Ragdoll Spirits ("the game") is a browser game developed and owned by <b>${LEGAL_OWNER}</b> ("we", "us"). This policy explains what happens to information when you play. The short version: <b>we do not collect, store or sell any personal information</b>. The only time anything leaves your device is when you choose to play an Online 1v1 match (section 3).</p>

    <h3>1. What the game stores</h3>
    <p>Your progress (stars, gems, spirits, upgrades, records, cosmetics and settings) is saved in your own browser's local storage on your device. It is never sent to us or to anyone else. You can erase it at any time with <b>Settings → Reset</b>, or by clearing your browser's site data.</p>

    <h3>2. What the game does not do</h3>
    <ul>
      <li>No accounts, logins or sign-ups.</li>
      <li>No advertising and no ad networks.</li>
      <li>No analytics, tracking pixels or fingerprinting.</li>
      <li>No cookies.</li>
      <li>No in-game purchases with real money: gems are earned only by playing.</li>
      <li>No chat or leaderboards. Online 1v1 (section 3) is the only feature that connects players, and only while you are in it.</li>
      <li>No third-party scripts or fonts are loaded: everything the game needs ships with it.</li>
    </ul>

    <h3>3. Online 1v1 matches</h3>
    <p>Online 1v1 is optional. Nothing below happens unless you open it and search for or create a match.</p>
    <ul>
      <li><b>Direct connection.</b> A match connects your browser directly to your opponent's browser (peer-to-peer, using WebRTC). As with any direct connection, <b>your opponent's device can see your IP address</b>, and you can see theirs. If that is a concern, do not play online, or play only with people you know through a room code.</li>
      <li><b>Finding each other.</b> To set up the connection, the game uses a PeerJS signalling service (the free public one at 0.peerjs.com, or the game's own server) and public STUN servers from Google and Cloudflare. If a direct connection is blocked by your network, the match may be relayed through a TURN relay server, which passes the match traffic along without storing it. These services see your IP address and a random, temporary match ID while the connection is being made, under their own policies. No name, account or save data is sent to them.</li>
      <li><b>What your opponent receives.</b> The nickname you type, your chosen spirit and its look (colour and charm), and your controller inputs during the match. Your nickname is saved only on your device. Pick a nickname that does not identify you.</li>
      <li><b>Nothing is kept.</b> We run no game server, so no match, nickname or result is stored or seen by us. When the match ends or you leave, the connection is closed.</li>
    </ul>

    <h3>4. Hosting</h3>
    <p>To deliver the game's files, the web server that hosts it may automatically record standard technical request data, such as IP address, browser type and the time of the request. This is done by the hosting provider for security and reliability, under its own privacy policy. The game itself does not read or use this data.</p>

    <h3>5. Children</h3>
    <p>The game is suitable for a general audience. Because we collect no personal information, we do not knowingly collect information from children under 13 (or the equivalent minimum age where you live). Online 1v1 shows your IP address to your opponent, so younger players should only play online with a parent's or guardian's permission, ideally with friends through a room code.</p>

    <h3>6. Your rights</h3>
    <p>Since your data stays on your device, you are in full control of it: you can view, keep or delete it yourself at any time. If you are in a region with data-protection laws (such as the GDPR or CCPA), please note that we hold no personal data about you to access, correct or delete.</p>

    <h3>7. Changes</h3>
    <p>If this policy changes, the new version will be posted here with a new "last updated" date. If the game ever starts collecting information, this policy will be updated before that happens.</p>

    <h3>8. Contact</h3>
    <p>For questions about this policy, ${contact()}.</p>`;

  const terms = () => `
    <p class="lg-meta">Last updated ${LEGAL_UPDATED}</p>
    <p>These Terms of Use ("Terms") apply to your use of Ragdoll Spirits ("the game"), developed and owned by <b>${LEGAL_OWNER}</b> ("we", "us"). By playing the game you agree to them. If you do not agree, please do not play.</p>

    <h3>1. Playing the game</h3>
    <p>We grant you a personal, non-exclusive, non-transferable, revocable licence to play the game for your own non-commercial entertainment. The game is free to play.</p>

    <h3>2. Ownership</h3>
    <p>The game, including its code, artwork, characters, names, music, sound and text, belongs to its developer and owner, <b>${LEGAL_OWNER}</b>, and is protected by copyright and other laws. Fonts included with the game are used under the SIL Open Font License. These Terms do not give you any rights in the game except the licence above.</p>

    <h3>3. Acceptable use</h3>
    <p>You agree not to:</p>
    <ul>
      <li>copy, sell, rent or redistribute the game, or host it elsewhere, without permission;</li>
      <li>reverse-engineer or modify the game in order to pass it off as your own work;</li>
      <li>harass, threaten or impersonate other players, or use an offensive nickname, in Online 1v1;</li>
      <li>cheat in Online 1v1 by modifying the game or its network traffic;</li>
      <li>use the game in any way that breaks the law or harms others.</li>
    </ul>

    <h3>4. Gems and other in-game items</h3>
    <p>Gems, spirits, upgrades, relics, cosmetics and items exist only inside the game. They are earned by playing, cannot be bought or sold for real money, have no monetary value and cannot be exchanged for anything outside the game. Your progress is stored only on your device, so it can be lost if your browser data is cleared. We cannot restore lost progress.</p>

    <h3>5. Changes to the game</h3>
    <p>We may update, change, rebalance or remove any part of the game, or stop offering it, at any time. Updates may change how existing progress works.</p>

    <h3>6. Health and safety</h3>
    <p>The game contains flashing lights, screen shake and fast motion. Screen shake can be turned off in Settings. If you have a history of epilepsy or seizures, consult a doctor before playing, and stop playing at once if you feel dizzy or unwell. Take regular breaks.</p>

    <h3>7. No warranty</h3>
    <p>The game is provided "as is" and "as available", without warranties of any kind, whether express or implied, including fitness for a particular purpose and non-infringement. We do not promise that the game will be error-free or always available.</p>

    <h3>8. Limitation of liability</h3>
    <p>To the fullest extent permitted by law, we are not liable for any indirect, incidental, special or consequential damages, or for any loss of data or progress, arising from your use of the game. Nothing in these Terms limits any rights you have under consumer-protection laws that cannot be excluded.</p>

    <h3>9. Privacy</h3>
    <p>How the game handles information is described in the Privacy Policy. In short, we collect none. Online 1v1 connects you directly to your opponent's browser, which lets them see your IP address.</p>

    <h3>10. Changes to these Terms</h3>
    <p>We may update these Terms from time to time. The new version will be posted here with a new "last updated" date, and continuing to play after that means you accept it.</p>

    <h3>11. Contact</h3>
    <p>For questions about these Terms, ${contact()}.</p>`;

  return { terms, privacy, updated: LEGAL_UPDATED };
})();
