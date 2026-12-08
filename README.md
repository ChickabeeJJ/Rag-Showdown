# Rag Showdown

A ragdoll brawler set on floating islands, where you fight with **spirit beasts**. Every fighter is an **active ragdoll**: a verlet skeleton held upright by muscle springs, so bodies wobble, flinch and get flung around. Big hits make them go limp and tumble, and they pick themselves back up once they land. Knock a foe off the islands for an instant **ring-out**, but careful: if you fall into the void yourself, the run is over.

**The core idea: bond with spirit beasts and fight with their kits.** Each of the **25 spirits** has its own four-move kit built from scratch: a **basic chain**, **two spells** and an **Unleash**, where the spirit itself manifests in the arena. No two abilities share an animation, an effect or an icon. A three-hit basic chain ends in a finisher, spells spend **Spirit Energy**, and **Ward** turns defence into a timing skill.

Twenty-four spirits are bonded with **gems** earned in battle (the Gryphon is free). The campaign has **80 stages** across ten realms. Your bond of up to three spirits is saved. **Play** drops you straight into your next stage, and **Stage Select** lets you replay any cleared one. Change your spirits from the home screen, the map or the pause menu, and swap between the three mid-combo. There's also an **Endless** mode, an **Arena** (1v1 duels with trophies), **daily quests** and a **Ranks** page, plus a short, skippable tutorial on first launch. **How to fight** on the home screen explains the whole combat system on one page.

**No ads.** Rag Showdown never shows or requests an ad of any kind: the CrazyGames SDK is used only for loading and gameplay events, saves, settings and the player's account.

It's pure HTML5 and vanilla JS, with no build step and no dependencies. All art is drawn procedurally (every spirit has its own beast emblem and every ability its own icon) and every sound is synthesized.

To play, serve the folder (for example `python3 -m http.server`) and open `index.html`.

## Combat

- **Spirit Energy** (0-100): every basic hit builds energy, and it also trickles back on its own. Each spell shows its cost; the skill bar dims spells you can't afford yet.
- **Weave**: the third hit of a basic chain is a finisher. Land it and the next spell within 1.5 s is **Woven**: half the cost and 25% stronger. The energy meter shows a WOVEN tag while the window is open.
- **Ward**: hold to take a quarter of the damage while draining energy. Ward the instant a hit lands for a **Perfect Ward**: no damage, projectiles fly back, melee attackers stagger, and you gain energy and Bond.
- **Break**: every foe has a Break gauge under its health bar (bosses show theirs under the boss bar). Spells and Unleashes fill it fastest. A **Broken** foe is helpless and takes 50% more damage. Defeat it while Broken to **Purify** it for bonus energy, Bond and gems.
- **Bond & Unleash**: dealing and taking damage fills the Bond dial. When it's full, **Unleash**: your spirit manifests for a screen-wide set piece and you're untouchable while it acts.
- **Bosses Awaken** below half health: they get faster and use their own Unleash.
- **Statuses** come from the kits themselves: burn, poison, chill and freeze, soak, root, shock, confuse, fear, sink, gild, leech and dazzle. Many spells set up partners: **combos** fire when one spirit's status is cashed in by another.
- The results screen grades each stage (S/A/B/C) and shows medals for Perfect Wards, Breaks, Purified foes and Unleashes.

## Spirits

| Spirit | Basic | Spell I | Spell II | Unleash | Bond |
| --- | --- | --- | --- | --- | --- |
| **Gryphon** | Talon Rake (melee) | Skyhook Dive | Feather Volley | Storm of Wings | free |
| **Phoenix** | Cinder Flick (ranged) | Ember Wreath | Ashen Rebirth | Sunfall Phoenix | 60 gems |
| **Kraken** | Tide Slap (melee) | Ink Bomb | Grasping Deep | Maelstrom | 90 gems |
| **Scorpion** | Pincer Snap (melee) | Stinger Strike | Dune Trap | Desert Tyrant | 110 gems |
| **Behemoth** | Horn Crush (melee) | Stone Hide | Fault Line | Titan's Wake | 130 gems |
| **Frost Wolf** | Rime Fangs (melee) | Frozen Path | Pack Howl | Endless Winter | 170 gems |
| **Thunderbird** | Static Talons (melee) | Thunderclap | Storm Rod | Sky Judgment | 220 gems |
| **Stag** | Antler Sweep (melee) | Wild Growth | Briar Lance | Forest Heart | 270 gems |
| **Chameleon** | Tongue Lash (melee) | Vanish | Color Burst | Prism Ambush | 290 gems |
| **Mantis** | Scythe Flurry (melee) | Mantis Stance | Razor Arc | Thousand Cuts | 320 gems |
| **Moth** | Dust Wing (ranged) | Lantern Lure | Cocoon | Soul Moon | 350 gems |
| **Frog** | Bog Spit (ranged) | Leap Frog | Swamp Bloat | Great Toad | 360 gems |
| **Viper** | Fang Spit (ranged) | Coil Strike | Toxic Shed | Hydra | 380 gems |
| **Bloodhound** | Hunter's Bite (melee) | Scent Mark | Pounce | Wild Hunt | 400 gems |
| **Raven** | Night Feathers (ranged) | Murder of Crows | Shadow Mantle | Event Horizon | 450 gems |
| **Kitsune** | Foxfire Orbs (ranged) | Mirage Tails | Trickster Swap | Nine-Tailed Night | 520 gems |
| **Moon Hare** | Moon Kick (melee) | Lunar Hop | Mochi Mallet | Full Moon | 580 gems |
| **Sun Lion** | Solar Paw (melee) | Mane of Dawn | Halo Lance | High Noon | 600 gems |
| **Panther** | Night Claw (melee) | Shadow Pounce | Shadow Pool | Eclipse Fang | 620 gems |
| **Tortoise** | Shell Bash (melee) | Crystal Bulwark | Geode Burst | World Shell | 680 gems |
| **Sky Whale** | Tidal Pulse (ranged) | Weightless Song | Breach | Whale Fall | 760 gems |
| **Bat** | Sonar Ping (ranged) | Echo Burst | Screech | Colony | 840 gems |
| **Scarab** | Golden Jab (melee) | Sun Disk | Gilded Cage | Pharaoh's Treasury | 900 gems |
| **Owl** | Hour Hand (melee) | Rewind | Slow Field | Clockwork Owl | 1150 gems |
| **Dragon** | Dragon Claw (melee) | Draconic Breath | Wing Burst | Elder Wyrm | 1500 gems |

Each realm's warriors are bonded to one spirit. Hitting a spirit's weakness deals 160% damage and resisted hits deal 55%. The battle-prep screen marks which of your spirits are **strong** against the stage. Every spirit has a **Preview** in the Shop that plays its whole kit, and its four ability cards show cost, cooldown and chain length.

**Combos** (each spirit's combos are shown in the Shop): **Shatter** (Frost Wolf/Scarab → Behemoth), **Overload** (Kraken → Thunderbird), **Wildfire** (Stag → Phoenix), **Ignite** (Viper → Phoenix), **Firestorm** (Phoenix/Dragon → Gryphon), **Resonate** (Thunderbird/Bat → Mantis), **Starfall** (Sky Whale/Gryphon → Kitsune), **Prismatic** (Tortoise → Sun Lion), **Eclipse** (Sun Lion/Kitsune → Raven), **Singularity** (Raven/Moth/Panther → Sky Whale), **Inferno** (Phoenix → Dragon), **Thunderwing** (Thunderbird/Bat/Mantis → Dragon), **Mudslide** (Kraken → Scorpion), **Smokescreen** (Sun Lion/Kitsune → Chameleon), **Haunt** (Moon Hare/Scorpion/Frost Wolf/Frog/Owl → Moth), **Bloodlust** (Stag/Scorpion → Bloodhound), **Blood Moon** (Bloodhound/Viper → Moon Hare), **Landslide** (Scorpion/Chameleon/Frog/Owl → Behemoth), **Frostbite** (Frost Wolf/Scarab → Tortoise), **Sticky Situation** (Stag/Scorpion → Frog), **Ambush** (Chameleon/Panther → Panther), **Gold Rush** (Tortoise/Sun Lion → Scarab), **Paradox** (Bat → Owl).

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

## Shop

The Shop's Spirits tab and the loadout picker share one browser built for a long roster. It has a search box (it matches spirit and spell names), filter chips with live counts (All, Owned, Locked, Event), a main-attack filter (Any, Melee, Ranged) and a Price / A-Z sort. Spirits show as a dense grid of tiles that scrolls inside its own panel, so the details and DONE button never move. Each tile shows the spirit's slot number when equipped, a lock and price when locked, and a star when it's an event exclusive. In the picker, owned spirits come first and locked ones sit under a divider.

## Arena, quests, events and ranks

- **Arena**: a best-of-three 1v1 duel (knock out or ring out the opponent). Pressing FIGHT goes straight into the match: no search and no waiting. The opponent is a computer fighter built like a player at your rank: a player-style name, rank-scaled upgrades, three spirits it swaps between, and AI that plays better the higher the rank. Matches move trophies through seven tiers (Bronze to Legend), the first promotion to each tier pays gems, and leaving a match is a forfeit. Pausing a duel pauses it like any other mode. (Live matchmaking is kept on the `multiplayer` branch.)
- **Daily quests**: three per day, resetting at 00:00 UTC, paid in gems, plus a daily chest for claiming all three. Training and Testing don't count.
- **Events**: added by hand in `EVENTS` in `js/meta.js` (currently empty; the December Winterfest chapter lives in `js/winterfest.js`). Each has an id, its exclusive spirit and start and end dates (UTC, about a month). The Event tab has three **daily event quests** (new each day at 00:00 UTC, 100-120 tokens in total), so the 600-token spirit takes several days. Event tokens come only from event quests; spare tokens buy gem caches. The spirit can only be unlocked while its event is live, and tokens expire when the event ends. With no live event, the Event tab shows an empty state and the home card is hidden.
- **Ranks**: your Arena rank card, a tier strip and personal records. A top-10 leaderboard appears only on CrazyGames and only with real entries from `Platform.fetchLeaderboard()`. The CrazyGames SDK documents score submission but no way to read entries, so the panel stays hidden until such a source exists. A small row in the bottom-right corner of the home screen shows the live event, quest progress and your rank, with a small dot in your theme colour when something can be claimed.

## Controls

| Desktop | Action |
| --- | --- |
| `A` / `D` (or arrows) | Move |
| `W` / `Space` | Jump (double jump in the air) |
| `S` | Drop through an island |
| Mouse + left click (or `J`) | Basic chain toward the cursor |
| `Q` (or `K`) | Spell I |
| `E` (or `L`) | Spell II |
| `R` / middle click (or `I`) | Unleash (when Bond is full) |
| Hold `Shift` / right click (or `F`, `U`) | Ward |
| `1` `2` `3`, `Tab`, wheel | Swap spirit |
| `P` (or `Esc`) | Pause |

On touch screens, a floating joystick on the left handles movement (pull down to drop through). On the right, the basic, spell, jump, Unleash and Ward orbs sit in a thumb arc around a big basic button and scale with the screen. Hold the shield orb to Ward. Attacks auto-aim at the nearest foe, or you can drag off a button to aim it yourself. On small screens the camera zooms in and follows you, and edge arrows point to foes off screen.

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
js/elements.js    spirit roster, weaknesses, combos, beast emblems
js/spells.js      the spell toolkit: casts, bolts, zones, dashes, statuses, the combat kernel
js/kits_a.js      kits: Gryphon, Phoenix, Kraken, Behemoth, Frost Wolf (+ shared art helpers)
js/kits_b.js      kits: Thunderbird, Stag, Mantis, Viper, Kitsune
js/kits_c.js      kits: Raven, Sun Lion, Tortoise, Sky Whale, Bat, Dragon, Scorpion
js/kits_d.js      kits: Chameleon, Moth, Bloodhound, Moon Hare, Frog, Panther, Scarab, Owl
js/kits_link.js   attaches each kit to its spirit
js/realms.js      realm themes, arenas, enemy archetypes, stages, endless waves
js/progress.js    save data, unlocks, loadout, upgrades
js/meta.js        Arena trophies and tiers, bots, daily quests, hand-scheduled events
js/ragdoll.js     Fighter: active ragdoll, poses, tumble/recover, hurtboxes
js/world.js       one-way floating islands (blocky tile pyramids), backdrop, weather
js/fx.js          particles, rings, arcs, beams, combat text
js/game.js        combat core (energy, weave, ward, break, bond), hits/ring-outs, enemy AI, waves, rendering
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
