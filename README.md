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
| **Gryphon** | Talon Gust (melee) | Skyward Wing | Gryphon Gale | free |
| **Phoenix** | Phoenix Ember (ranged) | Rebirth Dash | Pyre Pillars | 60 gems |
| **Kraken** | Brine Bubbles (ranged) | Kraken Surge | Ink Shell | 90 gems |
| **Scorpion** | Stinger Blast (ranged) | Burrow | Sinking Pit | 110 gems |
| **Behemoth** | Horn Crush (melee) | Boulder Hurl | Behemoth Stomp | 130 gems |
| **Frost Wolf** | Fang Shards (ranged) | Howl of Winter | Rime Spear | 170 gems |
| **Thunderbird** | Storm Feather (ranged) | Thunderclap Dive | Stormcall | 220 gems |
| **Stag** | Antler Vine (ranged) | Bramble Snare | Heartwood Bloom | 270 gems |
| **Chameleon** | Tongue Jab (melee) | Fade Cloud | Camouflage Strike | 290 gems |
| **Mantis** | Scythe Arc (melee) | Iron Lure | Whirling Scythe | 320 gems |
| **Moth** | Moth Wisp (ranged) | Silk Link | Cocoon | 350 gems |
| **Frog** | Bog Glob (ranged) | Lily Pad | Gulp | 360 gems |
| **Viper** | Fang Spit (ranged) | Blight Mist | Serpent Swarm | 380 gems |
| **Bloodhound** | Crimson Fang (melee) | Blood Scent | Pack Pact | 400 gems |
| **Raven** | Raven Orb (ranged) | Black Feather Rift | Raven Step | 450 gems |
| **Kitsune** | Foxfire (ranged) | Nine-Tail Orbit | Starfall Rite | 520 gems |
| **Octopus** | Tentacle Punch (melee) | Slingshot | Suction Rebound | 540 gems |
| **Moon Hare** | Crescent Kick (melee) | Hare Swap | Moon Phases | 580 gems |
| **Sun Lion** | Mane Blade (melee) | Solar Roar | Sun Halo | 600 gems |
| **Panther** | Panther Claw (melee) | Night Grasp | Nightmare | 620 gems |
| **Tortoise** | Shell Shard (ranged) | Shell Wall | Geode Eggs | 680 gems |
| **Sky Whale** | Whale Tether (ranged) | Skyswim Field | Breach | 760 gems |
| **Lucky Cat** | Fortune Cards (ranged) | Roll the Dice | Jackpot | 777 gems |
| **Bat** | Screech (ranged) | Echolocate | Echo Rewind | 840 gems |
| **Scarab** | Scarab Fist (melee) | Golden Touch | Treasure Rain | 900 gems |
| **Spider** | Silk Needles (ranged) | Web Strings | Strings Attached | 1100 gems |
| **Owl** | Owl's Hour (melee) | Swift Wings | Still Hour | 1150 gems |
| **Beetle** | Horn Darts (ranged) | Grapple | Beetle Wings | 1300 gems |
| **Dragon** | Dragon's Breath (ranged) | Sky Dive | Call the Elder Dragon | 1500 gems |
| **Nightingale** | Night Song (ranged) | Grand Piano | Encore | 2500 gems |
| **Wyrm** | Bit Burst (ranged) | Cut & Paste | Fatal Error | 600 event tokens |

Each realm's warriors are bonded to one spirit. Hitting a spirit's weakness deals 160% damage and resisted hits deal 55%. The battle-prep screen marks which of your spirits are **strong** against the stage.

**Curse chains** (each spirit's chains are shown in the Spirits menu): **Shatter** (Frost Wolf → Behemoth), **Overload** (Kraken → Thunderbird), **Wildfire** (Stag → Phoenix), **Ignite** (Viper → Phoenix), **Firestorm** (Phoenix/Dragon → Gryphon), **Resonate** (Thunderbird/Bat → Mantis), **Starfall** (Sky Whale → Kitsune), **Prismatic** (Tortoise → Sun Lion), **Eclipse** (Sun Lion → Raven), **Singularity** (Raven → Sky Whale), **Inferno** (Phoenix → Dragon), **Thunderwing** (Thunderbird/Bat → Dragon), **Mudslide** (Kraken → Scorpion), **Harmony** (Bat/Beetle/Thunderbird → Nightingale), **Smokescreen** (Sun Lion/Kitsune, or any confused foe → Chameleon), **Haunt** (Moon Hare/Scorpion/Frost Wolf → Moth), **Bloodlust** (Stag/Scorpion → Bloodhound), **Blood Moon** (Bloodhound/Viper → Moon Hare), **Landslide** (Scorpion/Chameleon → Behemoth), **Frostbite** (Frost Wolf → Tortoise), **Sticky Situation** (Stag/Scorpion → Frog), **Ambush** (Chameleon/Panther → Panther), **Gold Rush** (Tortoise/Sun Lion → Scarab), **Paradox** (Bat/Beetle/Nightingale → Owl), **Overclock** (Thunderbird/Bat/Nightingale → Beetle), **Wild Card** (any foe with two curses → Lucky Cat), **Cut the Strings** (Stag/Scorpion/Panther → Spider) and **Snapback** (airborne foes → Octopus). Every spirit is part of at least two chains, and each spirit has a **Preview** in the Spirits menu that plays its whole kit. The Tortoise, Sun Lion and Raven leave a short mark (glint, dazzle, drain) that their partner cashes in.

## Campaign and progression

- Lantern Grove also has **stage 0**: the tutorial the first time, then a **Testing** ground with a dummy that respawns, to try spirits freely (no rewards).
- Ten spirit realms with eight stages each: Lantern Grove, Pyre Steppes, Sunken Shrine, Howling Tundra, Thunder Roost, Blight Fen, The Hollow Dark, Glimmer Deeps, Bone Dunes and Sky Sanctum. Each realm sits under its own spirit sigil, with floating isles, shrine gates and rune stones in the distance, and its own drifting particles (paper lanterns, cinders, snow, rain, spores and more). Each realm has its own arena layouts, and some have moving islands. Stage 8 is a Great Spirit boss: Old Mossback, The Ash Matron, Brinejaw, Wintermaw, Skyrender, Rotmother, The Pale Shepherd, The Gem Colossus, Ossuan or The Eclipse Sovereign. Bosses use their spirit's full kit and summon reinforcements.
- Your foes are **Hollows**, spirits gone dark behind cracked bone masks with glowing eyes. Hollows (horn nubs) fight up close, Wisp Callers (hooded, with a floating wisp) keep their distance and cast, Golems (ram horns, rune-carved chest stone) are heavy, hard to knock away and carry a spell, and Great Spirits (antler crowns, a flickering spectral mane, three eyes) are the bosses. Hurt enemies fly further when hit, and a defeated Hollow's mask cracks and its freed soul floats away.
- You fight as a spirit tamer in a beast-ear hood, with your bonded spirit floating beside you as a glowing orb bearing its emblem. It lunges to your hand whenever you cast. Every spell opens a rune circle (big spells also draw one on the ground), shots trail tapering spirit ribbons with a turning rune halo, and hits throw four-point spirit sparks.
- Stages have at most three waves; when a boss falls, its reinforcements fall with it. Stars come from the health you have left (3 stars also needs no falls). Gems come from kills, ring-outs, pickups and clears. They unlock new spirits and buy permanent upgrades: Vitality, Might, Ward, Focus, Swiftness and Anchor.
- Every campaign stage has a fixed twist so neighbouring stages never play alike (boss stages and the first two stages are classic): Hollow Swarm (more, frailer foes), Elite (a big glowing Golem), Spirit Gale (telegraphed gusts), Weightless Veil (low gravity), Drifting Shrines (moving side islands), Blood Frenzy (faster foes), Lanterns Out (only the area around you is lit) and Narrow Path (narrower islands). Twists show as a badge on the stage card and are announced when the stage starts. There are 12 arena layouts.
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
