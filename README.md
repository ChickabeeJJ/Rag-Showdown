# Rag Showdown

A ragdoll brawler set on floating islands, where you fight with **spirit beasts**. Every fighter is an **active ragdoll**: a verlet skeleton held upright by muscle springs, so bodies wobble, flinch and get flung around. Big hits make them go limp and tumble, and they pick themselves back up once they land. Knock a foe off the islands for an instant **ring-out**, but careful: if you fall into the void yourself, the run is over.

**The core idea: bond with spirit beasts, cast their spells, lay their curses.** Each of the **31 spirits** (Gryphon, Phoenix, Kraken, Thunderbird, Kitsune, Sky Whale, Lucky Cat and more) grants a **main attack** (melee or ranged) and **two spells**. Many also lay a **curse** on the foes they hit: the Phoenix's **Scorch** burns, the Kraken's **Drench** soaks, the Frost Wolf's **Frostbite** slows and freezes, the Thunderbird's **Jolt** stuns and jumps between foes, the Viper's **Blight** poisons, the Stag's **Bind** roots, the Scorpion's **Sink** drags foes down, the Chameleon's **Confuse** sends them wandering, the Panther's **Fear** makes them flee and the Scarab's **Gild** turns them to gold. Curse a foe with one spirit, then cash it in with its partner for a **curse chain**.

Thirty spirits are bonded with **gems** earned in battle, and the **Pixel Wyrm** is an event exclusive earned with event tokens. The campaign has **64 stages** across eight realms. Your bond of up to three spirits is saved. **Play** drops you straight into your next stage, and **Stage Select** lets you replay any cleared one. Change your spirits from the home screen, the map or the pause menu, and swap between the three mid-combo. There's also an **Endless** mode, an **Arena** (1v1 duels with trophies), **daily quests**, **events** and a **Ranks** page, plus a short, skippable tutorial on first launch.

**No ads.** Rag Showdown never shows or requests an ad of any kind: the CrazyGames SDK is used only for loading and gameplay events, saves, settings and the player's account.

It's pure HTML5 and vanilla JS, with no build step and no dependencies. All art is drawn procedurally (every spirit has its own beast emblem) and every sound is synthesized. Built on the code of Element Rag, re-themed from elements to spirit beasts.

To play, serve the folder (for example `python3 -m http.server`) and open `index.html`.

## Spirits

| Spirit | Main attack | Spell 1 | Spell 2 | Bond |
| --- | --- | --- | --- | --- |
| **Gryphon** | Gust Palm (melee) | Updraft | Cyclone | free |
| **Phoenix** | Fireball (ranged) | Flame Dash | Fire Pillars | 60 gems |
| **Kraken** | Bubble Beam (ranged) | Tidal Wave | Bubble Shield | 90 gems |
| **Scorpion** | Sand Blast (ranged) | Burrow | Quicksand | 110 gems |
| **Behemoth** | Stone Fist (melee) | Boulder | Quake | 130 gems |
| **Frost Wolf** | Ice Shards (ranged) | Frost Nova | Ice Lance | 170 gems |
| **Thunderbird** | Shock Bolt (ranged) | Blink Strike | Thunderstorm | 220 gems |
| **Stag** | Vine Swing (ranged) | Thorn Snare | Bloom | 270 gems |
| **Chameleon** | Smoke Jab (melee) | Smoke Bomb | Backstab | 290 gems |
| **Mantis** | Blade Arc (melee) | Magnetize | Saw Disc | 320 gems |
| **Moth** | Wisp (ranged) | Spirit Link | Second Life | 350 gems |
| **Frog** | Slime Ball (ranged) | Bounce Pad | Engulf | 360 gems |
| **Viper** | Venom Spit (ranged) | Toxic Cloud | Plague Swarm | 380 gems |
| **Bloodhound** | Crimson Lash (melee) | Transfusion | Blood Pact | 400 gems |
| **Raven** | Void Orb (ranged) | Rift | Shadow Step | 450 gems |
| **Kitsune** | Star Bolts (ranged) | Orbiting Stars | Meteor Fall | 520 gems |
| **Octopus** | Stretch Punch (melee) | Slingshot | Bounce Back | 540 gems |
| **Moon Hare** | Crescent Cut (melee) | Lunar Swap | Moon Phases | 580 gems |
| **Sun Lion** | Radiant Blade (melee) | Sunbeam | Halo | 600 gems |
| **Panther** | Shadow Claw (melee) | Umbral Grasp | Nightmare | 620 gems |
| **Tortoise** | Crystal Shot (ranged) | Prism Wall | Geode Mines | 680 gems |
| **Sky Whale** | Gravity Hook (ranged) | Anti-Grav Field | Collapse | 760 gems |
| **Lucky Cat** | Card Toss (ranged) | Roll the Dice | Jackpot | 777 gems |
| **Bat** | Sonic Clap (ranged) | Resonance | Rewind | 840 gems |
| **Scarab** | Gilded Fist (melee) | Golden Touch | Coin Rain | 900 gems |
| **Spider** | Needles (ranged) | Puppet Strings | Strings Attached | 1100 gems |
| **Owl** | Clock Hand (melee) | Haste | Time Stop | 1150 gems |
| **Beetle** | Nail Gun (ranged) | Grapple | Jetpack | 1300 gems |
| **Dragon** | Dragonfire (ranged) | Dragon Dive | Summon Dragon | 1500 gems |
| **Nightingale** | Sound Wave (ranged) | Grand Piano | Encore | 2500 gems |
| **Wyrm** | Bit Burst (ranged) | Cut & Paste | Fatal Error | 600 event tokens |

Each realm's warriors are bonded to one spirit. Hitting a spirit's weakness deals 160% damage and resisted hits deal 55%. The battle-prep screen marks which of your spirits are **strong** against the stage.

**Curse chains** (each spirit's chains are shown in the Spirits menu): **Shatter** (Frost Wolf → Behemoth), **Overload** (Kraken → Thunderbird), **Wildfire** (Stag → Phoenix), **Ignite** (Viper → Phoenix), **Firestorm** (Phoenix/Dragon → Gryphon), **Resonate** (Thunderbird/Bat → Mantis), **Starfall** (Sky Whale → Kitsune), **Prismatic** (Tortoise → Sun Lion), **Eclipse** (Sun Lion → Raven), **Singularity** (Raven → Sky Whale), **Inferno** (Phoenix → Dragon), **Thunderwing** (Thunderbird/Bat → Dragon), **Mudslide** (Kraken → Scorpion), **Harmony** (Bat/Beetle/Thunderbird → Nightingale), **Smokescreen** (Sun Lion/Kitsune, or any confused foe → Chameleon), **Haunt** (Moon Hare/Scorpion/Frost Wolf → Moth), **Bloodlust** (Stag/Scorpion → Bloodhound), **Blood Moon** (Bloodhound/Viper → Moon Hare), **Landslide** (Scorpion/Chameleon → Behemoth), **Frostbite** (Frost Wolf → Tortoise), **Sticky Situation** (Stag/Scorpion → Frog), **Ambush** (Chameleon/Panther → Panther), **Gold Rush** (Tortoise/Sun Lion → Scarab), **Paradox** (Bat/Beetle/Nightingale → Owl), **Overclock** (Thunderbird/Bat/Nightingale → Beetle), **Wild Card** (any foe with two curses → Lucky Cat), **Cut the Strings** (Stag/Scorpion/Panther → Spider) and **Snapback** (airborne foes → Octopus). Every spirit is part of at least two chains, and each spirit has a **Preview** in the Spirits menu that plays its whole kit. The Tortoise, Sun Lion and Raven leave a short mark (glint, dazzle, drain) that their partner cashes in.

## Campaign and progression

- Verdant Vale also has **stage 0**: the tutorial the first time, then a **Testing** ground with a dummy that respawns, to try spirits freely (no rewards).
- Ten realms with eight stages each: Verdant Vale, Ember Wastes, Tidal Reef, Frostpeak, Stormspire, Toxic Mire, The Void Rift, Crystal Caverns, Sunscorch Dunes and Radiant Citadel. Each realm has its own arena layouts, and some have moving islands. Stage 8 is a boss: Thornwarden, Cinder Tyrant, Tidecaller, Rimeheart, Storm Herald, Plaguebinder, The Starless Regent, The Shardmother, Dunemaw or Solaris Ascendant. Bosses use their spirit's full kit and summon reinforcements.
- Enemy types are Warriors, Casters (keep their distance and cast), Brutes (heavy, hard to knock away, carry a power) and Bosses. Hurt enemies fly further when hit.
- Stages have at most three waves; when a boss falls, its reinforcements fall with it. Stars come from the health you have left (3 stars also needs no falls). Gems come from kills, ring-outs, pickups and clears. They unlock new spirits and buy permanent upgrades: Vitality, Might, Ward, Focus, Swiftness and Anchor.
- Every campaign stage has a fixed twist so neighbouring stages never play alike (boss stages and the first two stages are classic): Swarm (more, frailer foes), Elite (a big glowing brute), Gale Force (telegraphed gusts), Low Gravity, Drifting Isles, Frenzy (faster foes), Nightfall (only the area around you is lit) and Tight Quarters (narrower islands). Twists show as a badge on the stage card and are announced when the stage starts. There are 12 arena layouts.
- The Shop (formerly Spirits) has four tabs: Spirits, Items (one-run boosts bought with gems: Health Tonic, Power Charm, Lucky Clover, Swift Boots, Guardian Feather; arm up to two, used up when the next stage, Endless run or Winterfest stage starts, never in the Arena), Accessories (hats worn on your hero) and Colours (your hero's body colour). Winterfest exclusives can't be bought with gems.
- Winterfest runs every year from 1 to 31 December (UTC). Stages gets a WINTERFEST button for its 20-stage chapter with its own modes: Gift Rush (grab the presents while Kramplings keep coming; gold arrows point to off-screen presents), Snowman Defence (keep the snowman standing until the timer runs out; raiders go for it), Brawl, and bosses Gloomgrump (stage 10) and Frostbeard (stage 20). Campaign twists layer on top. Stages 5/10/15/20 award exclusive hats (Elf Cap, Reindeer Antlers, Frosty Top Hat, Festive Hat). Daily Winterfest quests pay Snowflakes for its token shop (Holly Red, Evergreen, Gingerbread and Frostbite colours, the Pom Beanie, gem caches). The first time a player ever plays it, stage 1 is a guided how-to (never again, even next year). Stars in the chapter carry over between years; Snowflakes reset each year. The Pixel Wyrm event (November 2026) does not return.
- Arena seasons follow the calendar quarters (UTC; October-December 2026 is Season 1). When a season ends, trophies are halved, the season's best tier pays gems (40 Bronze up to 800 Legend), tier rewards can be earned again, and a season summary is shown on the next visit. The season and its countdown show in the Arena and on the Ranks tab.
- On CrazyGames, the profile chip opens the player's profile: avatar and name, current rank and season, best Arena rating (all-time peak trophies) with record, win rate and best streak, past seasons, and lifetime stats. It shows only the player's own data.
- During Winterfest about a third of regular foes (and many bosses) wear festive hats. Winterfest stars are kept separately and never count towards campaign stars.
- Falling into the void ends a stage. There are **no ads**: `ADS_ENABLED` in `js/platform.js` is `false`, so no midgame, rewarded or banner ad is ever requested, and every offer that used to need one (revive, double gems, double chest, gems when short, trying a locked spirit) simply isn't shown. gameplayStart is only sent when a run actually starts (a new player's tutorial starts from Play, not after loading).
- **Endless** sends waves forever. Realms and arenas rotate every 10 kills, and an elder champion appears every 8th wave.

## Spirits menu

The Spirits screen and the loadout picker share one browser built for a long roster. It has a search box (it matches spirit and spell names), filter chips with live counts (All, Owned, Locked, Event), a main-attack filter (Any, Melee, Ranged) and a Price / A-Z sort. Spirits show as a dense grid of tiles that scrolls inside its own panel, so the details and DONE button never move. Each tile shows the spirit's slot number when equipped, a lock and price when locked, and a star when it's an event exclusive. In the picker, owned spirits come first and locked ones sit under a divider.

## Arena, quests, events and ranks

- **Arena**: a best-of-three 1v1 duel (knock out or ring out the opponent). Pressing FIGHT goes straight into the match: no search and no waiting. The opponent is a computer fighter built like a player at your rank: a player-style name, rank-scaled upgrades, three spirits it swaps between, and AI that plays better the higher the rank. Matches move trophies through seven tiers (Bronze to Legend), the first promotion to each tier pays gems, and leaving a match is a forfeit. Pausing a duel pauses it like any other mode. (Live matchmaking is kept on the `multiplayer` branch.)
- **Daily quests**: three per day, resetting at 00:00 UTC, paid in gems, plus a daily chest for claiming all three. Training and Testing don't count.
- **Events**: added by hand in `EVENTS` in `js/meta.js`. Each has an id, its exclusive spirit and start and end dates (UTC, about a month). The first is **System Error** (Pixel Wyrm), from 2026-11-01 to 2026-12-01. The Event tab has three **daily event quests** (new each day at 00:00 UTC, 100-120 tokens in total), so the 600-token spirit takes several days. Event tokens come only from event quests; spare tokens buy gem caches. The spirit can only be unlocked while its event is live, and tokens expire when the event ends. With no live event, the Event tab shows an empty state and the home card is hidden.
- **Ranks**: your Arena rank card, a tier strip and personal records. A top-10 leaderboard appears only on CrazyGames and only with real entries from `Platform.fetchLeaderboard()`. The CrazyGames SDK documents score submission but no way to read entries, so the panel stays hidden until such a source exists. A small row in the bottom-right corner of the home screen shows the live event, quest progress and your rank, with a small dot in your theme colour when something can be claimed.

## Controls

| Desktop | Action |
| --- | --- |
| `A` / `D` (or arrows) | Move |
| `W` / `Space` | Jump (double jump in the air) |
| `S` | Drop through an island |
| Mouse + left click (or `J`) | Main attack toward the cursor |
| `Q` / right click (or `K`) | Spell 1 |
| `E` / middle click (or `L`) | Spell 2 |
| `1` `2` `3`, `Tab`, wheel | Swap spirit |
| `P` (or `Esc`) | Pause |

On touch screens, a floating joystick on the left handles movement (pull down to drop through). On the right, the attack, spell and jump buttons sit in a thumb arc around a big attack button and scale with the screen. Attacks auto-aim at the nearest foe, or you can drag off a button to aim it yourself. On small screens the camera zooms in and follows you, and edge arrows point to foes off screen.

Key labels follow the player's keyboard layout (for example, AZERTY shows Z Q S D), and `P` pauses so `Esc` can stay free for leaving fullscreen.

## Project layout

```
index.html
css/style.css     UI: ink panels with cut corners, square spirit tiles, skill badges, touch orbs
js/util.js        math, seeded RNG, glow sprite cache
js/platform.js    CrazyGames SDK v3 wrapper: events, accounts, data (ads switched off)
js/cosmetics.js   Shop catalogue: colours, hats (and how they're drawn), one-run items
js/winterfest.js  Winterfest: the yearly December event chapter (modes, stages, rewards)
js/titlefx.js     the animated title card on the home screen
js/audio.js       synthesized SFX + generative per-realm music
js/spirits.js    spirit kits (spells as data), weaknesses, curse chains, beast emblems
js/realms.js      realm themes, arenas, enemy archetypes, stages, endless waves
js/progress.js    save data, unlocks, loadout, upgrades
js/meta.js        Arena trophies and tiers, bots, daily quests, hand-scheduled events
js/ragdoll.js     Fighter: active ragdoll, poses, tumble/recover, hurtboxes
js/world.js       one-way floating islands (blocky tile pyramids), backdrop, weather
js/fx.js          particles, rings, arcs, beams, combat text
js/game.js        moves runtime, hits/knockback/ring-outs, enemy AI, waves, rendering
js/icons.js       UI and move icons
js/ui.js          home, stage select, spirit browser, forge, live hub, arena, pause, tutorial, HUD, touch
js/main.js        boot, loop, keyboard/mouse
assets/fonts/     Rubik (SIL Open Font License)
```

The CrazyGames SDK v3 script is always included. Every call is guarded, so the game also runs offline or on other hosts, and progress falls back to `localStorage`. 

**Leaderboard:** CrazyGames leaderboards are invite-only. Once your game is invited, put the encryption key from the developer portal in `LEADERBOARD_KEY` in `js/platform.js`. First check the payload format against the [leaderboard docs](https://docs.crazygames.com/sdk/leaderboards/). The game then submits Arena trophies (one number, logged-in players only) after each match. While the key is empty, nothing is sent.

**Live PvP:** the `multiplayer` branch keeps the matchmaking version (`Platform.findLiveMatch()` against your own backend, with an AI fallback). `main` always uses computer opponents.

## Credits

Font: [Rubik](https://fonts.google.com/specimen/Rubik) by Hubert and Fischer, under the SIL Open Font License 1.1.
