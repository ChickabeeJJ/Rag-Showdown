# SPIRITBREAK

A fast physics brawler on floating islands, where you fight with **spirit beasts**. Every fighter is an **active ragdoll**: a verlet skeleton held upright by muscle springs, so bodies wobble, flinch and get flung around. Big hits make them go limp and tumble. Knock a foe off the islands for an instant **ring-out**, but if you fall into the void yourself, the run is over.

**The core idea: dash, read, break.** You **Spirit Step** through attacks, **Ward** them at the last instant, crack your foes' seals open with your spirits' spells, and keep the pressure varied to climb the **Flow** rank. Each of the **25 spirits** has its own four-move kit: a **basic chain**, **two spells** and an **Unleash**, where the spirit itself manifests in the arena. Foes fight back smartly: they guard, hop away from swings, jump bolts, punish whiffs and take turns pressing in.

Three ways to play:
- **Campaign**: 80 stages across ten realms, each realm ending in a Great Spirit.
- **The Rift**: a roguelite dive. Floor after floor of rising danger, a relic choice between floors, a rogue tamer every 5th floor and a Great Spirit every 10th.
- **Endless**: waves forever, with elite foes appearing deeper in.

Twenty-four spirits are bonded with **gems** earned in battle (the Gryphon is free). Your team of up to three spirits is saved, and you can swap between them mid-combo. **Records** keeps your best Rift floor, favourite relics and lifetime stats. **How to fight** on the home screen explains the whole combat system on one page.

**No ads, no accounts, no tracking.** There is no ad code, no portal SDK, no leaderboard, no event calendar and no daily quests. Progress is saved in the browser's `localStorage` and never leaves the device.

It's pure HTML5 and vanilla JS, with no build step and no dependencies. All art is drawn procedurally and every sound is synthesized. To play, serve the folder (for example `python3 -m http.server`) and open `index.html`.

## Combat

- **Spirit Step** (`Shift`, or the dash orb on touch): a burst dash with **2 charges** that refill (about 1 s each); one air step per jump. It has a short window of no-hit frames and cancels a basic attack's follow-through. Step through an attack as it lands for a **Perfect Step**: nearby foes drop into **Spirit Time** (they move and act at 30% speed for about 1.3 s), the charge is refunded, you gain energy and Bond, and your next hit is a **Counter** (+50% damage and Break).
- **Flow**: a style rank from **D (DRIFT)** through **C (CLASH)**, **B (BLAZE)** and **A (AWAKEN)** to **S (SPIRITBREAK)**. Hits build it (spells and Unleashes more than basics, and switching between moves more than repeating one), and so do Perfect Wards, Perfect Steps, Counters, Breaks, Purifies, kills and ring-outs. It fades after 1.4 s without action and drops sharply when you're hit. Each rank adds 3% damage, 15% energy regeneration and 12% gems.
- **Spirit Energy** (0-100): every basic hit builds energy, and it also trickles back on its own. Each spell shows its cost; the skill bar dims spells you can't afford yet.
- **Weave**: the third hit of a basic chain is a finisher. Land it and the next spell within 1.5 s is **Woven**: half the cost and 25% stronger. The energy meter shows a WOVEN tag while the window is open.
- **Ward**: hold to take a quarter of the damage while draining energy. Ward the instant a hit lands for a **Perfect Ward**: no damage, projectiles fly back, melee attackers stagger, and you gain energy and Bond.
- **Break**: every foe has a Break gauge under its health bar (bosses show theirs under the boss bar). Spells and Unleashes fill it fastest. A **Broken** foe is helpless and takes 50% more damage. Defeat it while Broken to **Purify** it for bonus energy, Bond and gems.
- **Bond & Unleash**: dealing and taking damage fills the Bond dial. When it's full, **Unleash**: your spirit manifests for a screen-wide set piece and you're untouchable while it acts.
- **Bosses Awaken** below half health: they get faster and use their own Unleash.
- **Statuses** come from the kits themselves: burn, poison, chill and freeze, soak, root, shock, confuse, fear, sink, gild, leech and dazzle. Many spells set up partners: **combos** fire when one spirit's status is cashed in by another.
- **Smarter foes**: foes watch your wind-ups and either raise a **Guard** (a bright arc on the side facing you: 35% damage and little knockback from the front, but their Break gauge fills 80% faster) or hop back; they jump or guard against incoming bolts, and they punish a whiffed swing or a shattered Ward at once. Only the two or three nearest melee foes press in at a time (attack tokens); the rest keep their distance and work round to your open side. Their reaction speed and odds scale with difficulty, and rogue tamers use Spirit Step themselves.
- **Elite affixes** appear in the Rift from floor 3 and late in Endless: **Warded** (a regenerating barrier), **Swift** (faster moves and attacks), **Volatile** (bursts after a delay when defeated), **Vampiric** (heals from its hits) and **Enraged** (stronger below half health). The affix is named above the foe's health bar.
- **M1 chains move the whole body**: every link of a basic chain coils on the wind-up, explodes through the strike with an overshoot and settles with a follow-through. Link 1 leans in high, link 2 drops into a low sweeping lunge and the finisher loads deep and drives up and through, stepping in further with each link. Afterimages in your spirit's colour trail every basic swing, Unleash and Spirit Step.
- **Cinematic camera**: on top of each move's own effects, the camera punches toward hits (held through hit-stop) and kicks a small tilt. Basic punches grow through the chain, finishers add speed lines and a longer freeze, spells punch and streak, and the Unleash rolls letterbox bars and opens on an **impact frame** (the screen inverts for a few frames). Perfect Wards, Perfect Steps and the last foe of a wave get the same treatment. Punches, tilt and impact frames follow the Screen Shake setting and the system's reduced-motion preference.
- The results screen grades each run (S/A/B/C), shows your best Flow rank and medals for Perfect Wards, Perfect Steps, Breaks and Purified foes.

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
- Campaign stages are classic fights; their variety comes from 12 arena layouts and foe mixes. Rift floors add **twists**: Hollow Swarm (more, frailer foes), Spirit Gale (telegraphed gusts), Weightless Veil (low gravity), Drifting Shrines (moving side islands), Blood Frenzy (faster foes), Lanterns Out (only the area around you is lit) and Narrow Path (narrower islands).
- The Shop has four tabs: Spirits, Items (one-run boosts bought with gems: Health Tonic, Power Charm, Lucky Clover, Swift Boots, Guardian Feather; arm up to two, used up when the next stage, Rift run or Endless run starts), Accessories (hats worn on your hero) and Colours (your hero's body colour). Everything is bought with gems.
- Falling into the void ends a stage or run. There is no revive and no ad of any kind.
- **Endless** sends waves forever. Realms and arenas rotate every 10 kills, an elder champion appears every 8th wave, and from 20 kills on some foes carry elite affixes.

## The Rift

- Each **floor** is a short fight (one to three waves) in a realm that changes every floor. Difficulty, foe count, toughness and the chance of elite affixes rise with depth.
- Every **5th floor** a **rogue tamer** waits: a fighter built like you, with three spirits it swaps between, upgrades scaled to the floor, energy, Ward, Spirit Step and an Unleash. Every **10th floor** holds a **Great Spirit**.
- Clearing a floor heals 15%, pays gems and offers **three relics**; pick one. Relics stack for the rest of the run, and owned relics show in the pause menu.
- **Relics** (common, rare, mythic): Keen Talon (+20% basic damage), Spellfire Coal (+20% spell damage), Deep Well (+35% energy from basics), Thrifty Sigil (spells cost 20% less), Echo Feather (+1 Step charge), Mirror Scale (Perfect Ward and Step windows +60%), Sealbreaker (Break 35% faster), Cleansing Bell (Purify heals 8%), Kindred Knot (Bond 35% faster), Hearty Root (+25% max health and a full heal), Gale Anklet (+12% speed, Step recharges 25% faster), Flowstone (Flow fades slower and survives hits better), Vampire Fang (4% lifesteal), Bramble Ward (Ward thorns), Moment Stone (Spirit Time +60%), Loom Thread (Weave lasts twice as long, Woven spells +45%), Glass Fang (+40% damage, -25% health), Gilded Purse (+40% gems) and Crescendo (+60% damage to Broken foes).
- The run ends when you fall or run out of health. Results show the floor reached, your relics and a depth bonus; your best floor and favourite relics are kept in the Journal's Records.

## Shop

The Shop's Spirits tab and the loadout picker share one browser built for a long roster. It has a search box (it matches spirit and spell names), filter chips with live counts (All, Owned, Locked), a main-attack filter (Any, Melee, Ranged) and a Price / A-Z sort.

## Records

Your best Rift floor, Rift runs and favourite relics, and lifetime stats. A small card in the bottom-right corner of the home screen shows your best Rift floor and Endless run and opens Records.

## Look and feel

- **Title card**: a blade streak cuts each letter of SPIRIT in, BREAK slams down with a camera kick and a shockwave, then splits along a diagonal seam. While idle, the seam glows, embers drift up, letters glitch now and then, and every few seconds a glint runs along the seam and the word is cut again (`js/titlefx.js`).
- **UI**: violet-black ink, one hot red for anything that acts, gold for rewards and the lead spirit's colour as a live accent. Display type is Oxanium and body text is Rubik. Buttons, pills and chips are slanted blades with a real border, so the outline follows the slanted sides. Cards, sheets and HUD panels have two cut corners, and the diagonal edges carry the same outline as the straight ones.

## Terms and privacy

The Terms of Use and Privacy Policy open from **Settings** and from the links under the home menu. They are also standalone pages, `terms.html` and `privacy.html`, and all three share the text in `js/legal.js`. The privacy policy states what the game actually does: progress stays in `localStorage`, and there are no accounts, ads, analytics, cookies, real-money purchases or third-party scripts. Set `LEGAL_CONTACT` in `js/legal.js` to a contact address before publishing. The text is a plain-language template, not legal advice.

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
| `Shift` (or `O`) | Spirit Step (dash) in the direction you're holding |
| Hold `F` / right click (or `U`) | Ward |
| `1` `2` `3`, `Tab`, wheel | Swap spirit |
| `P` (or `Esc`) | Pause |

On touch screens, a floating joystick on the left handles movement (pull down to drop through). On the right, the basic, spell, jump, Unleash, Ward and Step orbs sit around a big basic button and scale with the screen. Tap the dash orb to Spirit Step (pips under it show charges); hold the shield orb to Ward. Attacks auto-aim at the nearest foe, or you can drag off a button to aim it yourself. On small screens the camera zooms in and follows you, and edge arrows point to foes off screen.

Key labels follow the player's keyboard layout (for example, AZERTY shows Z Q S D), and `P` pauses so `Esc` can stay free for leaving fullscreen.

## Project layout

```
index.html
css/style.css     UI: slanted blade buttons, outlined cut-corner panels, spirit tiles, skill badges, touch orbs
css/legal.css     the standalone terms.html / privacy.html pages
js/util.js        math, seeded RNG, glow sprite cache
js/platform.js    browser wrapper: localStorage saves, gameplay flags, device type
js/cosmetics.js   Shop catalogue: colours, hats (and how they're drawn), one-run items
js/titlefx.js     the blade-slice title card on the home screen
js/legal.js       Terms of Use and Privacy Policy text (shared by the game and the standalone pages)
js/audio.js       synthesized SFX + generative per-realm music
js/elements.js    spirit roster, weaknesses, combos, beast emblems
js/spells.js      the spell toolkit: casts, bolts, zones, dashes, statuses, the combat kernel
js/kits_a.js      kits: Gryphon, Phoenix, Kraken, Behemoth, Frost Wolf (+ shared art helpers)
js/kits_b.js      kits: Thunderbird, Stag, Mantis, Viper, Kitsune
js/kits_c.js      kits: Raven, Sun Lion, Tortoise, Sky Whale, Bat, Dragon, Scorpion
js/kits_d.js      kits: Chameleon, Moth, Bloodhound, Moon Hare, Frog, Panther, Scarab, Owl
js/kits_link.js   attaches each kit to its spirit
js/realms.js      realm themes, arenas, twists, enemy archetypes, stages, endless waves
js/rift.js        the Rift: relics, elite affixes, floor generator
js/progress.js    save data, unlocks, loadout, upgrades
js/meta.js        the Rift's rogue tamers
js/ragdoll.js     Fighter: active ragdoll, poses, tumble/recover, hurtboxes
js/world.js       one-way floating islands (blocky tile pyramids), backdrop, weather
js/fx.js          particles, rings, arcs, beams, combat text
js/game.js        combat core (step, flow, energy, weave, ward, break, bond), relics, affixes, hits/ring-outs, enemy AI, waves, rendering, cinematic camera layer
js/icons.js       UI and move icons
js/ui.js          home, stage select, spirit browser, forge, records, terms/privacy, Rift screens, pause, tutorial, HUD, touch
js/main.js        boot, loop, keyboard/mouse
assets/fonts/     Rubik and Oxanium (SIL Open Font License)
```

Saves keep the storage key prefix `ragshowdown_spirits_`, so progress from earlier builds carries over (old Arena, event, quest and ad data is dropped on load).

## Credits

Font: [Rubik](https://fonts.google.com/specimen/Rubik) by Hubert and Fischer, under the SIL Open Font License 1.1.
Font: [Oxanium](https://fonts.google.com/specimen/Oxanium) by Severin Meyer, under the SIL Open Font License 1.1 (`assets/fonts/OXANIUM-OFL.txt`).
