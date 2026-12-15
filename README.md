# Ragdoll Spirits

**Everything in the world is pixel art.** The arena is drawn into a low-res buffer (about 540 rows, so one art pixel is about two screen pixels at 1080p) and scaled up with hard edges. A WebGL pass gives fighters and foes a gap-free 1 px outline (checked against all eight neighbours, with pinholes filled) that is never flat black: a dark, cool sel-out on the shadow side that warms toward the realm's light on the side facing the sun, turns glows into stepped, dithered pixel light, and in-world text uses a bitmap pixel font. Backdrops are painted at exactly two buffer pixels per art pixel and pan for parallax without ever being resampled; their glowing parts are palette-cycled on an 8 fps step (lava pulses, crystals catch a sweeping glint, stars twinkle, water glints shimmer). Floating islands are pixel tiles painted one art pixel at a time at the buffer's density: individually lit stone bricks on a brick bond (see Stone islands below), a realm-specific top lip (grass with tufts and flowers, snow caps, sand, ash with embers, crystal shards, marble with gold trim). Island blocks are clean: no glowing rune dots in the stone and nothing hanging off the undersides. Weather (snow, rain, leaves, cinders, lanterns, motes) is drawn from whole pixels snapped to the grid, and portals, the shrine and relic pickups get the same crisp edges and outlines as the fighters. Fighters are lit like pixel sprites, as rounded forms rather than flat strokes: across every limb, from the side facing the realm's sun, the shading is graduated in eight small steps rather than three hard bands: a soft highlight (only on the middle of the bone), a lit half-tone, the base tone, two cool half-tones, a gentle core shadow and a thin reflected light at the shadow edge that picks up the realm's rim colour. Every fighter also casts a soft, see-through ground shadow on the island below: nested ellipses in stepped alpha, shrinking and fading as the fighter rises. Faint actor pixels (shadows, ambient occlusion, soft shading bands) blend in as real translucency instead of being dithered into dots, so body shading and every shadow on the islands read as smooth gradients. Shadows shift cool and lights warm. The head gets the same rounded ramp, and a soft contact shadow sits under the chin. Limbs are shaded in four broad bands only (no thin highlight, core or bounce streaks along the limbs, no rim arc on the head), all clipped to the body's silhouette, so bodies read clean with no stray lines. Spirit tamers go bare apart from a hairband, and their look changes with the lead spirit: each of the 25 spirits gives its own hair (spikes, swept, long, crest, bun, mane, horns) and hairband style (knot, feather, gem, flame wisp, leaf). Body markings are switched off (`Fighter.MARKINGS = false`), so the body stays a clean silhouette. Faces are blank: no character has eyes, and the hair, hairband and stance show which way a fighter faces. The Great Spirit's mantle moves on twos (12 fps), swings open with a solid smear frame, hits throw directional pixel sparks and a one-beat impact star, and hard landings kick up pixel dust. The shop and profile mannequin uses the same look with your lead spirit. Invulnerability shows as a white shimmer rather than see-through flicker, so the outline never breaks up. Only the menus and buttons stay crisp.

A fast physics brawler on floating islands, where you fight with **spirit beasts**. Every fighter is an **active ragdoll**: a verlet skeleton held upright by muscle springs, so bodies wobble, flinch and get flung around. Big hits make them go limp and tumble. Knock a foe off the islands for an instant **ring-out**, but if you fall into the void yourself, the run is over.

**The core idea: dash, read, break.** You **Spirit Step** through attacks, **Ward** them at the last instant, crack your foes' seals open with your spirits' spells, and keep the pressure varied to fill your **Bond** faster. Each of the **25 spirits** has its own four-move kit: a **basic chain**, **two spells** and an **Unleash**, where the spirit itself manifests in the arena. Foes fight back smartly: they play footsies at the edge of their reach, pincer you and herd you toward the drop, read your jumps, guard, hop away from swings, jump bolts, punish whiffs, take turns pressing in and burst out of long strings.

Four ways to play:
- **Campaign**: 80 stages across ten realms, each realm ending in a Great Spirit.
- **Online 1v1**: a live best-of-3 duel against another player, peer-to-peer, with the same match on both screens (see below).
- **The Rift**: a roguelite dive. Floor after floor of rising danger, a relic choice between floors, a rogue tamer every 5th floor and a Great Spirit every 10th.
- **Endless**: waves forever, with elite foes appearing deeper in.

Twenty-four spirits are bonded with **gems** earned in battle (the Gryphon is free). Your team of up to three spirits is saved, and you can swap between them mid-combo. **Records** keeps your best Rift floor, favourite relics and lifetime stats. **How to fight** on the home screen's menu rail explains the whole combat system on one page.

**No ads, no tracking.** The game never shows an ad, on CrazyGames or anywhere else: the CrazyGames SDK is used for loading and gameplay events, the signed-in username, cloud saves and invites, and its ad module is never called. There is no leaderboard, no event calendar and no daily quests. Off CrazyGames, progress is saved in the browser's `localStorage` and never leaves the device.

It's pure HTML5 and vanilla JS, with no build step. The only third-party code is PeerJS for Online 1v1, which ships with the game in `js/vendor/`. All art is drawn procedurally and every sound is synthesized. To play, serve the folder (for example `python3 -m http.server`) and open `index.html`.

## Combat

- **Hit stun**: a hit takes control away for a short stagger (0.28 s) and, on heavy hits, a tumble of 0.28–0.88 s. Both are scaled by `HITSTUN = 0.8` in `js/ragdoll.js` (20% shorter than before), and the getting-up guard against stun-locks uses the same scaled time.
- **Spirit Step** (`Shift`, or the dash orb on touch): a burst dash with **2 charges** that refill (about 1 s each); one air step per jump. It has a short window of no-hit frames and cancels a basic attack's follow-through. Step through an attack as it lands for a **Perfect Step**: nearby foes drop into **Spirit Time** (they move and act at 30% speed for about 1.3 s), the charge is refunded, you gain energy and Bond, and your next hit is a **Counter** (+50% damage and Break).
- **Three meters, no hidden ranks**: Health, Spirit Energy and Bond. The old Flow rank is folded into Bond. Varied play fills Bond faster: switching between moves, Perfect Wards and Steps, Counters, Breaks, Purifies and ring-outs. Repeating one move does not.
- **Directional basics**: the basic attack changes with intent.
  - **Hold up** (`W`, or the stick up on touch) and attack to **Launch**: the foe pops into the air and you rise with it.
  - **Attack in the air** for an **Air String**: each swing holds the foe aloft and gives you a short hang.
  - **Hold down** in the air to **Spike**: the foe is driven into the ground and bounces once, open for a follow-up. Spiked off an edge, it just falls.
  - **Attack right after a Step** to **Lunge**: a fast thrust that hits 25% harder.
  - Aiming steeply up or down with the mouse works too.
- **Juggle decay**: every hit on an airborne foe lifts it less, and repeating the same hit decays faster than mixing launcher, air string and spells, so strings end on their own.
- **Cancels**: a basic that connects can be cut straight into a spell or Unleash. A spell that has gone off can be cut into a Spirit Step.
- **Hit feel**: hit-stop scales with the hit (light about 3 frames, heavy about 6, finishers longer), and the victim shudders during the freeze. Directional pixel sparks and a 4-point impact star mark each hit, with a dust burst on landings and spike bounces.
- **Foe tactics** (`meleeTactics` in `js/game.js`): a melee foe holding an attack token plays footsies instead of walking in. It hovers just outside its reach, weaving in and out. It commits on an opening: you whiff, your Ward shatters, you're Broken, you turn your back, you land from a jump, you walk into its reach, or its patience runs out. It never swings into a Ward you're holding; it waits it out. It closes the gap with a short lunge aimed where you're going, and sharper foes step back out of reach after swinging. Foes pick the side that puts you between them and the drop, two attackers split to pincer you, and a foe with the void at its back vaults over you instead of backing off the edge. They read jumps: they wait under your landing, and meet a low hop with a jumping swing. Foes knocked off the islands now use both jumps early to get back. Foes guard a little more often. Getting up next to you, a sharp foe rolls clear instead of standing into your next string. All of it scales with difficulty, so the first realm stays readable. Measured with a headless bot against fixed packs, foes land 2-3× more hits than before (a Veil Shade went from none to about 1.5 per fight).
- **Hollow Burst**: a foe caught in a long string (9 hits early on, down to 5 at high difficulty) flares, with dark-red motes rushing into its body for a third of a second, then bursts. The burst shoves you back (a small hit you can Ward), and the foe shrugs off knockback for 0.9 s and gets straight up. It recharges in 5.5-9 s and never fires from a Broken foe, a boss or a Rift Mite, so mix spells and Steps into long strings, and watch for the flare.
- **Shop price button**: the UNLOCK button keeps its full width on short phones, and the text beside it clamps to two lines instead of squeezing the button (it used to clip to 'UNLOCK · 3').
- **Touch Unleash orb**: the same size as the spell orbs and set slightly further right.
- **Basic attacks that move differently**: no two melee spirits share a swing. Each has its own motion, hit shape and silhouette, so you can tell them apart from the outline alone:
  - Gryphon: sideways talon rakes, three claw lines.
  - Thunderbird: straight jabs; a jagged bolt snaps from the fist and crackles at the tip, with no arc at all.
  - Stag: low antler hooks that scoop up from the ground and toss the foe, shedding leaves.
  - Mantis: slow, huge scythe reaps through 190° with a drawn crescent blade that scrapes sparks; the swing alternates direction.
  - Owl: a clock face opens in front of you and its hand ticks round in three snapping steps, leaving frozen after-images.
  - Bloodhound: claws come down from overhead and tear to the ground, flicking blood; the finisher is a slam.
  - Panther: a blink-dash straight through the foe that leaves one ink-black cut behind, and the shadow twin repeats it.
  - Dragon: a giant spectral claw rakes down then up, and the third hit lunges a horned dragon head out for a burning bite.
  - Sun Lion: palm shoves; a sun disc with rays flares at the paw, with a straight push instead of a swing.
- **Fixed:** a fighter knocked hard into an island's corner could end up wedged just under the lip and never stand up again. It now climbs out onto the top after a moment.
- **Fair pressure**: a fresh foe gets a beat before it may attack, and nothing shoots or casts until it has been on screen for half a second. Every foe attack has a wind-up of at least 0.35 s with a pixel **!** over its head (amber, then red and shaking just before it lands). A foe whose swing whiffs is left open, dimmed for half a second, and takes 25% more damage while open.
- **Spirit Energy** (0-100): every basic hit builds energy (about 6 per hit), and it also trickles back on its own (2.4/s). Each spell shows its cost; the skill bar dims spells you can't afford yet.
- **Spirit Frenzy**: when the bar first reaches 100, you burn it for 5 s: +25% damage, +15% speed and half-cost spells, while the bar drains from 100 to 40 and stops refilling. A small FRENZY tag fades out over your head, the meter shimmers, and the spirit erupts out of you (a flash, two rings and a column of sparks). For the whole Frenzy you wear a **translucent spirit mantle**: a see-through ghost body around your silhouette, three-tone flame tongues off the crown, shoulders, back, elbows and hips, two spiral wisps winding up the body, flames wrapping both fists and a turning sigil ring at your feet. The mantle is painted into its own buffer and laid over the fight at half opacity, so overlapping flames never stack into a solid block. Glowing hands, embers and after-images stay (after-images are off in Performance Mode). It re-arms once the bar falls and fills back up to 100. Arena rivals and rogue tamers can Frenzy too.
- **Weave**: the third hit of a basic chain is a finisher. Land it and the next spell within 1.5 s is **Woven**: 40% cheaper and 25% stronger. While the window is open, a WOVEN −40% tag takes the place of the SPIRIT ENERGY label on the energy plate, so the plate never changes size.
- **Ward**: hold to take a quarter of the damage while draining energy. Ward the instant a hit lands for a **Perfect Ward**: no damage, projectiles fly back, melee attackers stagger, and you gain energy and Bond.
- **Break**: every foe has a Break gauge of five pips under its health bar (bosses show theirs under the boss bar). Spells and Unleashes fill it fastest. A **Broken** foe is helpless and takes 50% more damage. Defeat it while Broken to **Purify** it for bonus energy, Bond and gems.
- **Bond & Unleash**: dealing and taking damage fills the Bond dial (varied play faster; on desktop the dial sits on its own in the bottom-left corner, on touch it's the Unleash button). When it's full, **Unleash**: your spirit manifests for a screen-wide set piece and you're untouchable while it acts.
  - **Summoning**: a rune circle turns open under your feet, a thin light pillar rises from it, and motes spiral in as your beast forms above and behind you (translucent, so you stay readable in front). It lunges out with a shock ring.
  - **Spirit Rupture**: every Unleash hit stacks a mark on the foe. About a second after the last hit, each marked foe bursts in a spirit-coloured detonation that scales with its stacks (up to 12), knocks it away and refunds a little energy. Every Unleash, including the multi-hit ones, ends on a clear payoff beat.
  - **Every Unleash is its own set piece** (`js/ults.js`): each one is built around a single mechanic rather than a buff stacked on top. They run 2 to 4 s, aim at your cursor or touch point (tamers and Awakened bosses aim at their target), and end on a payoff beat.

    | Spirit | Unleash | What it does |
    |---|---|---|
    | Gryphon | **Skyrider** | ride the gryphon toward your aim; foes you pass are dragged in the slipstream, then flung |
    | Phoenix | **Pyre Egg** | an egg of fire hatches round you into a nova that hits harder the lower your health, then heals you per foe burned |
    | Kraken | **Tentacle Crush** | up to six foes near your aim are lifted and slammed together; every extra foe adds damage |
    | Scorpion | **Quicksand** | a sinking pit; the tail strikes the deepest foe each beat and the fully sunk are crushed |
    | Behemoth | **Tectonic Slam** | three stomps: grounded foes are launched, airborne ones spiked down |
    | Frost Wolf | **Avalanche** | a snowball sweeps the arena, rolling up every foe it meets; damage grows with its load |
    | Thunderbird | **Storm Web** | lightning links you and every foe to its two nearest; after a charge each foe takes damage per link |
    | Stag | **Overgrowth** | vines race over the islands and cocoon grounded foes, which burst and drop healing petals |
    | Chameleon | **Hall of Mirrors** | you vanish and four prism decoys lure foes in, then explode |
    | Mantis | **Iaido Lines** | slow-motion: trace three dash lines, blink along them, and every foe crossed is cut |
    | Moth | **Soul Lanterns** | souls drift out into lanterns while the bodies hang limp; each lantern that reaches you hits its owner hard |
    | Frog | **Bounce House** | the islands turn to slime and foes bounce higher, and hurt more, every landing |
    | Viper | **Constrictor** | a serpent coils the largest group and squeezes three times; poisoned foes take double |
    | Bloodhound | **Blood Hunt** | five auto-dash mauls that Bleed; a kill earns another dash, then 10 s of Frenzy |
    | Raven | **Banishing Rift** | a rift at your aim swallows up to three foes and spits them into the abyss (tamers and bosses take heavy damage instead) |
    | Kitsune | **Foxfire Charm** | a fan of foxfire charms up to four foes into fighting each other, taking +30% from their friends |
    | Moon Hare | **Moonfall** | foes fall up into the sky, then crash down for damage that scales with the drop, in crescent shockwaves |
    | Sun Lion | **Solar Lens** | a sun beam you steer for 3 s; its heat ramps on whoever stays in it, ending in a flare |
    | Panther | **Shadow Bind** | your shadow pins every foe's shadow, hauls them in and finishes with one huge maul |
    | Tortoise | **Crystal Bastion** | a dome that reflects bolts and pushes foes away, then shatters for everything it absorbed |
    | Sky Whale | **Leviathan Orbit** | a detailed star whale crosses the sky; foes orbit it in two counter-rotating rings, collide, then are dived into the ground |
    | Bat | **Sonar Return** | a sonar wave marks every foe; the echo hits harder the farther away each was |
    | Scarab | **Midas Touch** | foes turn to gold statues; your hits chip gold (damage and gems) and break them |
    | Owl | **Hour Reversal** | mark the moment, fight for 3 s, then snap back with the health you had while every hit you landed replays |
    | Dragon | **Ring of the Wyrm** | a closing ring of fire herds foes to the centre, then erupts |

    The round-8 gimmick layer (timed rules after each Unleash) is gone. Midas, Owl and Tortoise reuse its hit/death hooks silently, with no banner. Everything an Unleash changes on a foe (hold, charm, gild, freeze) is undone when it ends or the caster dies.
- **Bosses Awaken** below half health: they get faster and use their own Unleash.
- **Statuses** come from the kits themselves: burn, poison, chill and freeze, soak, root, shock, confuse, fear, sink, gild, leech and dazzle. Many spells set up partners: **combos** fire when one spirit's status is cashed in by another.
- **Smarter foes**: foes watch your wind-ups and either raise a **Guard** (a bright arc on the side facing you: 35% damage and little knockback from the front, but their Break gauge fills 80% faster) or hop back; they jump or guard against incoming bolts, and they punish a whiffed swing or a shattered Ward at once. Only the two or three nearest melee foes press in at a time (attack tokens); the rest keep their distance and work round to your open side. Their reaction speed and odds scale with difficulty, and rogue tamers use Spirit Step themselves.
- **Elite affixes** appear in the Rift from floor 3 and late in Endless: **Warded** (a regenerating barrier), **Swift** (faster moves and attacks), **Volatile** (bursts after a delay when defeated), **Vampiric** (heals from its hits) and **Enraged** (stronger below half health). The affix is named above the foe's health bar.
- **M1 chains move the whole body**: every link of a basic chain coils on the wind-up, explodes through the strike with an overshoot and settles with a follow-through. Link 1 leans in high, link 2 drops into a low sweeping lunge and the finisher loads deep and drives up and through, stepping in further with each link. Afterimages in your spirit's colour trail every basic swing, Unleash and Spirit Step. Basic swings glow a little less than before (fainter afterimages, slash body and blade-head bloom), so spells and Unleashes stand out more.
- **Cinematic camera**: on top of each move's own effects, the camera punches toward hits (held through hit-stop) and kicks a small tilt. Basic punches grow through the chain, finishers add speed lines and a longer freeze, spells punch and streak, and the Unleash rolls letterbox bars and opens on an **impact frame**. It fires once per Unleash, on the first hit only, as a spirit-tinted duotone hold with ink spikes and a hot ring. It is not a full-screen white flash, and multi-hit Unleashes no longer strobe. Perfect Wards, Perfect Steps and the last foe of a wave get the same treatment. Punches, tilt and impact frames follow the Screen Shake setting and the system's reduced-motion preference.
- The results screen is kept lean so it fits without scrolling: stars with their three goals, one row of tiles (Grade S/A/B/C, foes defeated, best combo) and the gems earned, all centred, with the buttons beside it. The grade still scores style (combos, Perfect Wards and Steps, Breaks, Purifies, Unleashes).

## Spirits

| Spirit | Basic | Spell I | Spell II | Unleash | Bond |
| --- | --- | --- | --- | --- | --- |
| **Gryphon** | Talon Rake (melee) | Skyhook Dive | Feather Volley | Skyrider | free |
| **Phoenix** | Cinder Flick (ranged) | Ember Wreath | Ashen Rebirth | Pyre Egg | 60 gems |
| **Kraken** | Tide Slap (melee) | Ink Bomb | Grasping Deep | Tentacle Crush | 90 gems |
| **Scorpion** | Pincer Snap (melee) | Stinger Strike | Dune Trap | Quicksand | 110 gems |
| **Behemoth** | Horn Crush (melee) | Stone Hide | Fault Line | Tectonic Slam | 130 gems |
| **Frost Wolf** | Rime Fangs (melee) | Frozen Path | Pack Howl | Avalanche | 170 gems |
| **Thunderbird** | Static Talons (melee) | Thunderclap | Storm Rod | Storm Web | 220 gems |
| **Stag** | Antler Hook (melee) | Wild Growth | Briar Lance | Overgrowth | 270 gems |
| **Chameleon** | Tongue Lash (melee) | Vanish | Color Burst | Hall of Mirrors | 290 gems |
| **Mantis** | Scythe Reap (melee) | Mantis Stance | Razor Arc | Iaido Lines | 320 gems |
| **Moth** | Dust Wing (ranged) | Lantern Lure | Cocoon | Soul Lanterns | 350 gems |
| **Frog** | Bog Spit (ranged) | Leap Frog | Swamp Bloat | Bounce House | 360 gems |
| **Viper** | Fang Spit (ranged) | Coil Strike | Toxic Shed | Constrictor | 380 gems |
| **Bloodhound** | Rending Maul (melee, Bleed) | Blood Trail | Crimson Tether | Blood Hunt | 400 gems |
| **Raven** | Night Feathers (ranged) | Murder of Crows | Shadow Mantle | Banishing Rift | 450 gems |
| **Kitsune** | Foxfire Orbs (ranged) | Mirage Tails | Trickster Swap | Foxfire Charm | 520 gems |
| **Moon Hare** | Moon Kick (melee) | Lunar Hop | Mochi Mallet | Moonfall | 580 gems |
| **Sun Lion** | Solar Paw (melee) | Solar Mane | Halo Lance | Solar Lens | 600 gems |
| **Panther** | Twin Claw (melee) | Umbral Dive | Night Snare | Shadow Bind | 620 gems |
| **Tortoise** | Shell Roll (melee) | Prism Ward | Geode Ladder | Crystal Bastion | 680 gems |
| **Sky Whale** | Tidal Pulse (ranged) | Weightless Song | Breach | Leviathan Orbit | 760 gems |
| **Bat** | Sonar Ping (ranged) | Echo Burst | Screech | Sonar Return | 840 gems |
| **Scarab** | Coin Toss (ranged) | Sun Disk | Gilded Cage | Midas Touch | 900 gems |
| **Owl** | Hour Hand (melee) | Rewind | Slow Field | Hour Reversal | 1150 gems |
| **Dragon** | Wyrm Claw (melee) | Draconic Breath | Wyrmwing Dive | Ring of the Wyrm | 1500 gems |

**The reworked six** each have a mechanic no other spirit shares and their own animations (maul, howl, crouch-spring, coin-flip, raise, tuck-roll, brace, wingspread and mane-flare poses):
- **Bloodhound:** mauls stack **Bleed**, which ticks twice as hard while the foe moves or is airborne. The third maul pops every stack with lifesteal. Red Moon Frenzy powers the mauls up for six seconds.
- **Panther:** a shadow twin repeats every claw a beat later. Umbral Dive surfaces under the foe for a launcher, and the Eclipse blinks between up to six foes.
- **Scarab:** flicked coins ricochet between foes and drop where you can grab them for energy. Sun Disk is a boomerang, and the Golden Pyramid seals a crowd in gold before it blows.
- **Tortoise:** rolls through foes in its shell. Prism Ward reflects projectiles as split shards, Geode Ladder runs spikes along the ground, and the World Shell drops from the sky to trap foes.
- **Dragon:** all of the Dragon's creature art is real pixel art on one 3-unit pixel grid, drawn with smoothing off (js/dragon_px.js). The wings follow bat-wing anatomy: a short upper arm, a long forearm up to a hooked thumb claw, four finger bones fanning out with the second longest, and the membrane scalloped between the tips, in four shaded membrane tones with a backlit rim. Outlines are selective: each edge pixel is a dark shade of the material it wraps (maroon on membrane, rust on bone, umber on horn), never black, so the outline reads as shading. Wyrm Claw rakes twice with a pixel foreleg and talons, then lunges a horned pixel dragon head out for a burning bite. Wyrmwing Dive unfolds the wings, beats once to blast foes and shots away, folds them and falls as a molten comet that cracks the ground into a bubbling magma pool, an animated pixel crater with a rock rim, jagged glowing cracks, drifting crust and popping bubbles. With no foe in range the dive drops nearly straight down, and the landing stops all sideways momentum, so it never skids you off a ledge. In Ring of the Wyrm the Elder Wyrm, drawn at exactly double pixel size, swims the closing fire ring as a plated pixel serpent, pouring embers into the centre before it erupts.
- **Sun Lion:** Solar Mane is a parry flash that reflects bolts and counters any hit. Halo Lance pierces a whole line, and in High Noon every foe's shadow erupts three times.

Each realm's warriors are bonded to one spirit. Hitting a spirit's weakness deals 160% damage and resisted hits deal 55%. The battle-prep screen marks which of your spirits are **strong** against the stage. Every spirit has a **Preview** in the Shop that plays its whole kit, and its four ability cards show cost, cooldown and chain length.

**Combos** (each spirit's combos are shown in the Shop): **Shatter** (Frost Wolf/Scarab → Behemoth), **Overload** (Kraken → Thunderbird), **Wildfire** (Stag → Phoenix), **Ignite** (Viper → Phoenix), **Firestorm** (Phoenix/Dragon → Gryphon), **Resonate** (Thunderbird/Bat → Mantis), **Starfall** (Sky Whale/Gryphon → Kitsune), **Prismatic** (Tortoise → Sun Lion), **Eclipse** (Sun Lion/Kitsune → Raven), **Singularity** (Raven/Moth/Panther → Sky Whale), **Inferno** (Phoenix → Dragon), **Thunderwing** (Thunderbird/Bat/Mantis → Dragon), **Mudslide** (Kraken → Scorpion), **Smokescreen** (Sun Lion/Kitsune → Chameleon), **Haunt** (Moon Hare/Scorpion/Frost Wolf/Frog/Owl → Moth), **Bloodlust** (Stag/Scorpion → Bloodhound), **Blood Moon** (Bloodhound/Viper → Moon Hare), **Landslide** (Scorpion/Chameleon/Frog/Owl → Behemoth), **Frostbite** (Frost Wolf/Scarab → Tortoise), **Sticky Situation** (Stag/Scorpion → Frog), **Ambush** (Chameleon/Panther → Panther), **Gold Rush** (Tortoise/Sun Lion → Scarab), **Paradox** (Bat → Owl).

## Campaign and progression

- **Beacon and shrine stages guide you:** three small teal chevrons march from your hero toward the active beacon (or shrine) and fade as you arrive, and when it is off screen a teal edge arrow with a beacon gem points the way.
- Lantern Grove also has **stage 0**: a five-step tutorial the first time (move and jump, hit the dummy twice, cast a spell, Unleash your spirit with a pre-charged Bond, knock the dummy off; Skip is always there). On touch, the button for the current step is ringed in orange, pulses, gets a bouncing **TAP** tag, and the other buttons dim. Spirit Step and Ward are taught later by one-time tips in your first fights, the moment they matter (a foe winding up near you, your Unleash bar filling). After that it becomes a **Testing** ground with a dummy that respawns, to try spirits freely (no rewards). In Testing the Unleash is always fully charged, so every ultimate can be tried back to back.
- Ten spirit realms with eight stages each: Lantern Grove, Pyre Steppes, Sunken Shrine, Howling Tundra, Thunder Roost, Blight Fen, The Hollow Dark, Glimmer Deeps, Bone Dunes and Sky Sanctum. Every realm has its own **pixel-art backdrop** (`js/pixelscape.js`), painted pixel by pixel: terrain heightfields lit per pixel toward the realm's light, noise clouds lit toward the sun, sphere-shaded moons, god rays, auroras and nebulae, atmospheric fog, then reduced to a limited palette with ordered dithering and scaled up with hard edges. Lantern Grove has giant round-crowned trees strung with paper lanterns under a sunset sun, over forest-green and moss-green hills whose crests catch warm rim light, with sunlit grass tips along the near crest; it also drifts slow pollen and dust motes and the odd tumbling leaf between its rising paper lanterns. Pyre Steppes has a pixel-sprite volcano drawn on a coarse grid (twice the scene's art pixel, as chunky as the platforms): a broad dark-brown cone with a stepped black outline, rock in blotchy patches lit from the sun's side with a noisy terminator and a few shaded ridges (dark gully, lit lip) instead of radial stripes, and an overflowing lava cap below a jagged crater: dark basalt crags of uneven height (taller on the left lip) and basalt walls reaching down into the summit frame a ragged notch of glowing magma with bubbles welling up, so the peak never ends in a flat cut. Sparks spit over the rim and the ash laps over the crag tips into the plume. Five winding lava veins (two pouring from the crater, three breaking out of cracks part-way down) meander, branch, swell and pinch, with jagged red crust edges and cooled, broken ends; their core pixels keep sliding downhill. One wide plume of dark volcanic ash (charcoal, dark brown, orange-grey where the crater lights it from below) rises from the whole rim, billows and widens downwind, and fades out at the top in an ordered dither. Chunky ejecta clots fly above the vent. The lava river on the plain keeps its clean bands. Sunken Shrine is underwater, with light shafts, a drowned temple with its great bell, and kelp. Howling Tundra has an aurora over snow-capped peaks and snowy pines. Its sky has 15% fewer stars than before, and they twinkle on a calm, even pulse, so the sky stays neat. Thunder Roost has storm anvils lit from within, a frozen bolt and stone roost spires. Blight Fen is a toxic swamp at dusk. A bruised violet sky sits over an acid-green horizon, with a colossal dead tree in the haze as its landmark. Gnarled acid trees stand on buttress roots, with moonlit bark grain, glowing veins and puffy clumped canopies lit acid-green at the rim. Pods hang from the trees and drip. Below lies a luminous acid mire with glowing slicks and bubble rings, and reeds and glowing toadstools line the near bank. The Hollow Dark has nebulae, a black eclipse and shattered rock with glowing seams. Glimmer Deeps has a stalactite ceiling, light through its holes and giant crystals. Bone Dunes has sharp lit dunes and a buried king's skeleton. Sky Sanctum has a cloud sea, floating spires and a haloed sun. Ridges catch rim light toward the sun and fade into haze, a vignette keeps the eye on the fight, and each realm has its own drifting particles (paper lanterns, cinders, snow, rain, spores and more). Each realm has its own arena layouts, and some have moving islands. None of them is a wide centre slab with matching pads either side: no island is wider than 440, no layout is mirror-symmetric, and each spreads over at least three heights. Every island can be reached from the spawn with a jump and a double jump, and anything overhanging another island sits at least 240 above it. The layouts are Cliffside Steps (a stair climbing right with a ledge over the start), Scatterfall (seven small stones at scattered heights), Twin Towers (two stacked columns over a low valley stone), Overhang (a long high shelf roofing two low stones), Zigzag (a chain that dips and climbs), Crescent (an arc curling up the right side), Offset Bridges (two long thin bridges at different heights), Drifting Reef (stones that sway and bob), Lopsided Cliff (a heavy cliff on the left, loose stones on the right), Falling Roots (a root raft drifting off the low end), Descent (steps falling away to the right) and Pillars (stone pillars of different heights). Bosses fight on the Broken Altar: two big floor stones with off-balance ledges above. Stage 8 is a Great Spirit boss: Old Mossback, The Ash Matron, Brinejaw, Wintermaw, Skyrender, Rotmother, The Pale Shepherd, The Gem Colossus, Ossuan or The Eclipse Sovereign. Bosses use their spirit's full kit and fight in **three phases**. At two thirds health a banner calls Phase two and new escorts arrive (a Shaman and a Bulwark in later realms). At one third the Final phase brings Stalkers, and the boss becomes enraged: it hits harder, moves faster and casts more often. **Boss balance:** each Great Spirit has its own damage and health tuning (`BOSS_TUNE` in `js/realms.js`), measured with a headless benchmark (`tools/boss_bench.js`): a bot with upgrades matched to the chapter fights every boss several times. Its element kit no longer decides how hard a boss is; difficulty climbs steadily from Old Mossback to the Eclipse Sovereign. Skyrender (Thunder Roost) used to hit three times harder than its neighbours, and the last three bosses barely threatened. A boss's burns and poisons follow its damage tuning too. **Launch fix:** the Hollow Burst (the ring a foe lets off when you juggle it for a long string) passed a lift of 340 instead of 0.34, which could fling you roughly 70,000 units above the arena, where you hung off the top of the screen for minutes. It is fixed. No single hit can now launch anything faster than 4200, and if the hero ever hangs far above the arena for two seconds, normal gravity returns and the fall starts (`tools/fuzz_launch.js` checks every spirit). **Ring-outs on a Great Spirit** no longer end the fight: knocking one into the void tears off 25% of its maximum health and it claws back onto the widest stone. Only in its last quarter of health does the drop finish it.
- Your foes are the **Hollow Host**. Every role has one rule that changes how you fight it:
  - **Husk** (bone skull, open fanged jaw, one huge eye, spine spurs): pounces from mid-range and hunts in packs. When a Husk dies, every Husk near it goes into a 5 second **Frenzy** (faster, attacks more often, all press in at once).
  - **Lantern Hexer** (paper-lantern head, one burning eye, ragged cloak): never shoots. It curses the ground where you are about to be with a **Hex Sigil** that arms for about a second, then erupts in a pillar that launches you. Two sigils at most; it blinks to another island when cornered.
  - **Grave Ox** (hunched, a horned ox skull for a mask, a shaggy dark mane, huge stone fists, a rune glowing through the fur of its chest): its **stone fists** cut damage and almost all knockback until it is Broken, when they crack and fall off for good and leave bare hands. For its **Seismic Slam** it heaves both fists high overhead (the tell), then hammers the island, which lights up and sends a shockwave along the ground both ways: jump it.
  - **Veil Shade** (narrow blank mask split by a seam, horns swept back, smoke): **invisible** while it stalks, with no health bar, only the faint red flicker of its mask's seam. It circles to your back and lunges along a red line. Any hit pulls it out of the veil.
  - **Mirror Bulwark** (great-helm, silvered crest, tower mirror): its mirror blocks 85% of a hit from the front and **throws projectiles back**. It turns slowly, and its **Shield Bash** charges along a dashed line with huge knockback toward the edge.
  - **Soul Binder** (stag skull, antlers, bead chain, orbiting souls): chains itself to its two nearest packmates. Linked foes take half damage and the Binder takes the other half. When a linked foe dies, it channels for 2 seconds to **raise** it at half health (twice per life); a hit interrupts it.
  - **Rift Mite** (new; a spiked shell on legs with a burning core): rushes in and lights a **fuse**. The blast hits everyone in reach, its own side included, so knock a lit Mite into the pack. Killing one pops it in a smaller blast that only hurts foes.
  - **Skyfang** (new; membrane wings, beaked skull): **flies** above and to one side, through islands. Its hover is anchored 110-170 px above the ground under you (a single jump rises about 200 px), so it never climbs out of reach when you jump; if it stays high for over a second it sinks back into range, and hits barely lift it. It locks a red dive line, stoops through it and climbs away. Three hits, a heavy knock or a Break **grounds** it for a few seconds; grounded over the void, it falls.
  - **Chain Reaver** (new; iron cage helm with a caged ember, ragged shroud, chain coiled on the back and across the chest): it whirls a **hook** and aims a red dashed line at you, which tracks you for the first two thirds of the windup, then locks. The hook flies out on its chain; if it catches you it **reels you in**, holds you for about half a second and **flings you toward the nearer island edge**. Ward deflects the hook, Step through it, or mash to slip the chain. When you are out of reach it hooks the lip of a far island and **zips across** on its chain. From realm 2 (or late in realm 1), one per pack.
  - **Tollkeeper** (new; dark faceless head behind a veil of prayer strips, straw hat, a great bronze bell on a wooden yoke, rope-bound striker): slow to turn. It swings its striker into the bell and sends a **toll ring** rolling out along the ground. If the front of the ring catches you grounded you are **Silenced** for about 2 s: spells, Bond and the Unleash grey out, and only your basic attack and Step work. Jump over the ring, Step through it or Ward it. Foes the ring passes are **hastened** (faster, with shorter cooldowns). Hit it **from behind**, where the bell hangs: the bell bongs and you deal 1.4× damage and 1.8× Break. From realm 3 (more often from realm 5), one per pack.
  - **Spirit-Touched** (a variant, not a role): some Husks (22% rising to 38% with difficulty) and Grave Oxen (40%) keep a shard of their fallen spirit's power. A small wisp in the spirit's colour circles above the head. Besides their melee, they throw a long-range **Spirit Lance** (reaches about 1350 px, 10 damage, 3.4 s cooldown) whenever you're out of claw range. The lance has a long, readable charge: a glowing orb gathers in the hand for 0.62 s with a dashed aim line, so you can step through it, Ward it back or close in. It shares the shooters' volley rhythm, so lances come one at a time rather than as a hail.
  - **Great Spirit** (antler crown, spectral mane, an eyeless bone mask): the bosses. From phase two they open **Rift Sigils** across the altar; in the final phase they also use the Grave Ox's shockwave.

  The first time each role appears it wears a small NEW tag (no pop-up), The pause screen is just the stage name and its buttons. Role states (rage, plates, raise, grounding) show on the foe itself instead of floating words. New roles join as the campaign goes on. Hurt enemies fly further when hit, and a defeated Hollow's mask cracks and its freed soul floats away.
- **Enemy balance** (round 3, measured with a headless bot):
  - **Method:** the bot plays basic strings and spells, with no Ward and no Spirit Step. It was run in 1v1 duels per role at d 0.2, 0.7 and 1.0, and across whole stages in every realm with no upgrades and with mid upgrades.
  - **Targets:** each role's time-to-kill is within about 2.5× a Husk's, with the Grave Ox and Mirror Bulwark allowed more. Late realms with mid upgrades should cost roughly half your health.
  - **Role changes:**
    - Grave Ox: health 2.3 → 2.0, damage 1.5 → 1.4, and the Seismic Slam tell is 0.1 s longer (0.9 s). It was the slowest kill and the hardest hitter.
    - Lantern Hexer: health 0.8 → 0.74, since it kites and dragged fights out.
    - Mirror Bulwark: damage 1.0 → 0.92 (its reflect already punishes spell spam).
    - Veil Shade: health 0.72 → 0.78 and damage 1.05 → 1.15. It barely threatened anyone.
    - Skyfang: health 0.7 → 0.62, now that it stays in reach.
  - **Curves:** the foe damage curve over a stage's difficulty eases slightly (slope 1.3 → 1.2), and so does the late-realm damage step (+7% → +6% per chapter). Every stage after the first has at least three foes.
  - **Bug fix:** a Skyfang juggled in flight could keep its weightless flight gravity after being grounded and float off forever, which stalled the stage. Its real gravity is now restored. The off-arena safety net also catches foes still rising fast.
- You fight as a spirit tamer marked by your lead spirit, with your bonded spirit floating beside you as a glowing orb bearing its emblem. It lunges to your hand whenever you cast. Every spell opens a rune circle (big spells also draw one on the ground), shots trail tapering spirit ribbons with a turning rune halo, and hits throw four-point spirit sparks.
- **Stage goals.** Every stage has a goal, shown on its card (an icon and a name) and in the HUD:
  - **Purge**: defeat every wave (at most three).
  - **Hold the Shrine**: stand in the shrine circle to purify it. Foes keep arriving. It purifies in 25% less time than the stage's base figure (about 13.5 s of standing in the circle in Lantern Grove, up to about 21 s in the last realms; the time-bonus par allows for it), and a foe standing in the circle with you only slows it by 70% (the HUD reads FOE IN SHRINE · SLOWED) instead of stopping it. Left alone, it drains slowly.
  - **Onslaught**: hold out until the timer runs down. Foes pour out faster as it nears zero. A small **HOLD OUT** pill at the top centre shows the time left (m:ss) with a draining ring. In the last 10 s it turns red and ticks. It never takes input. It sits below the stage chip and energy plate in portrait, and drops below the boss bar when one is showing.
  - **Hunt**: get past a scouting pack, then defeat the realm's Champion. It is an Elite with a name, a boss bar and, from realm 3 on, an affix. Its pack scatters when it falls.
  - **Great Spirit**: the boss, in three phases.

  When a goal is met, the rest of the pack is purified. Each realm mixes these goals, and the first realm eases in with two Purges.
- **Stars**: one for the clear, one for a clean fight (40% health left and no falls), and one for the stage's bonus. The bonus is beating its par time, or purifying a target number of foes in an Onslaught. The result screen ticks off each one. Gems come from kills, ring-outs, pickups and clears. They unlock new spirits and buy permanent upgrades.
- **Upgrades screen**: your live spirit figure, a **Spirit Power** score (offence × defence, nudged by utility, so every rank raises it) and your key stats on the left. The nine upgrades sit in three groups:
  - **Offense**: Might, Impact, Focus
  - **Defense**: Vitality, Ward, Anchor, Recovery
  - **Utility**: Swiftness, Scavenger

  Each card shows its level and exactly what the next rank changes ("Max health 180 → 200"). The buy button says how many more gems you need when you're short. The cheapest upgrade you can afford wears a **Best value** tag. A purchase flashes the card, pops the new pip and counts the power score up.
- Campaign stages are classic fights; their variety comes from 12 arena layouts and foe mixes. Rift floors add **twists**: Hollow Swarm (more, frailer foes), Spirit Gale (telegraphed gusts), Weightless Veil (low gravity), Drifting Shrines (moving side islands), Blood Frenzy (faster foes), Lanterns Out (only the area around you is lit) and Narrow Path (narrower islands).
- The Shop has four tabs: Spirits, Items (one-run boosts bought with gems: Health Tonic, Power Charm, Lucky Clover, Swift Boots, Guardian Feather, Focus Crystal; each is drawn as its own spirit-world keepsake (`Cosmetics.drawItem`): a red lacquer gourd with a paper talisman, a gold-capped beast fang with a burning rune, a jade luck coin carved with four leaves, a wrapped split-toe boot trailing a gust, a guardian plume with a gold eye-spot, and a crystal cluster on rock inside a turning orbit ring, each with a knotted tassel or bead; arm up to two, used up when the next stage, Rift run or Endless run starts), Charms and Skins. **Charms** are small spirit companions and marks that float around your hero's head (Lantern Wisp, Leafling, Moon Chip, Star Shard, Frost Motes, Petal Drift, Sky Koi, Third Eye, Ember Wreath, Rune Sigil, Ink Wings, Twin Orbs, Dawn Ring); none of them is worn like a hat, so your spirit's hair and band always show. **Skins** recolour the bare body in spirit-world palettes (Moonpale is free; Ash Veil, Tidal, Mossborn, Emberkin, Blossom, Duskveil, Sunlit, Jadeheart, Cinder, Blood Moon and Grovekeeper, plus Starlit, Void-touched, Lantern and Glacier with a faint aura). Everything is bought with gems. Saves that bought the old colours or hats get those gems back once, at the old prices, with a note on the home screen.
- Falling into the void ends a stage or run. There is no revive and no ad of any kind.
- **Endless** sends waves forever. Realms and arenas rotate every 10 kills, an elder champion appears every 8th wave, and from 20 kills on some foes carry elite affixes.

## The Rift

- Each **floor** is a short fight (one to three waves) in a realm that changes every floor. Difficulty, foe count, toughness and the chance of elite affixes rise with depth.
- Every **5th floor** a **rogue tamer** waits: a fighter built like you, with three spirits it swaps between, upgrades scaled to the floor, energy, Ward, Spirit Step and an Unleash. Every **10th floor** holds a **Great Spirit**. Bosses (Great Spirits and rogue tamers) carry 15% less health than their base stats.
- Clearing a floor heals 15%, pays gems and offers **three relics**; pick one. Relics stack for the rest of the run, and owned relics show in the pause menu.
- **Relics** (common, rare, mythic): Keen Talon (+20% basic damage), Spellfire Coal (+20% spell damage), Deep Well (+35% energy from basics), Thrifty Sigil (spells cost 20% less), Echo Feather (+1 Step charge), Mirror Scale (Perfect Ward and Step windows +60%), Sealbreaker (Break 35% faster), Cleansing Bell (Purify heals 8%), Kindred Knot (Bond 35% faster), Hearty Root (+25% max health and a full heal), Gale Anklet (+12% speed, Step recharges 25% faster), Flowstone (varied play fills Bond 80% faster), Vampire Fang (4% lifesteal), Bramble Ward (Ward thorns), Moment Stone (Spirit Time +60%), Loom Thread (Weave lasts twice as long, Woven spells +45%), Glass Fang (+40% damage, -25% health), Gilded Purse (+40% gems) and Crescendo (+60% damage to Broken foes).
- The run ends when you fall or run out of health. Results show the floor reached, your relics and a depth bonus; your best floor and favourite relics are kept in the Journal's Records.
- **Suspend and resume**: **Quit to menu** mid-run saves the run exactly as it stands. That covers:
  - the floor, the seed, your relics, and a relic choice you hadn't made yet (the same three relics are offered again)
  - the wave, your health, energy, Bond and Step charges, your spirits, your position and momentum
  - every foe still standing, with its health, Break and boss phase, and rogue tamers rebuilt exactly; foes still coming through portals are re-queued

  Gems earned so far are paid out when you quit. The Rift card on the home screen then reads **CONTINUE · FLOOR N**. **The Rift button drops you straight into a dive**; there is no intro screen. Only when a run is saved does a small popup ask **CONTINUE PREVIOUS RUN?** with the saved floor, health and relics, and **CONTINUE** or **NEW RUN** (New Run asks once more before it abandons the save, then dives in). If the game goes to the background or the tab closes mid-run, the run is saved the same way, and that copy is dropped as soon as you come back.
  - **No rewinding**: the save is deleted the moment it is loaded, and dying deletes it. Quitting during the death beat saves nothing. A hero who quits while falling off the map is still falling when the run resumes. Saves are stored under the same save key as everything else.

## Online 1v1

A live duel between two players on two screens. Open **ONLINE 1V1** on the home screen.

**Setting up a match**
- Pick one of your owned spirits. There is no custom nickname: you play as your CrazyGames username when signed in there, otherwise as a fixed `Guest` number (for example Guest4821), made once and kept.
- **Quick Match** pairs you with anyone else searching.
- **Create Room** gives a 5-letter code and an invite link (`?room=CODE`) for a friend. The link opens the lobby and joins straight away.
- **CrazyGames Instant Multiplayer**: a party leader who launches the game this way lands straight in a private room (Create Room) with the CrazyGames invite button showing; the friend's invite link joins it. An invite link always wins over this, and both skip the first-run tutorial.

**Servers (`js/netconfig.js`, `server/`)**: see **[MULTIPLAYER_SETUP.md](MULTIPLAYER_SETUP.md)** for the click-by-click setup.
- `js/netconfig.js` is the only file to edit. `peerServer` points at your own PeerJS signalling server (`null` = the free public PeerJS cloud). `turnFetchUrl` (a Metered-style credentials URL, fetched with a 3 s timeout and cached 10 minutes) or `turn` (fixed entries) add a TURN relay for players behind strict NATs. Google and Cloudflare STUN are always on.
- `server/` is a deployable Node signalling server (Express + `peer`, Node 22; `render.yaml` deploys it as a Render Blueprint): `/peerjs` for PeerJS, `/health` for uptime pings, `/stats` for the online count; env `PEER_KEY`, optional `ALLOW_ORIGINS`.
- `Net.info()` in the console reports `{ server: 'own' | 'public', turn }`. The `?peerhost=&peerport=&peerpath=&peersecure=&peerkey=` test override now keeps STUN/TURN.

**The match**
- Best of 3 rounds, 90 seconds each.
- A round ends on a KO or a ring-out. If time runs out, the higher health % wins the round, and a draw replays it.
- Both players use base stats (no upgrades or relics) with 200 health, on one of three mirror-symmetric duel arenas (Twin Cliffs, Sky Steps, Broken Bridge).
- Afterwards, **Rematch** starts a new match when both players press it. **Leave** returns home and gives the win to the other player.

**On screen**
- Each screen follows its own fighter.
- The top-left chip shows the round, the clock and the win pips. The top bar shows the rival's name, spirit and health. A small badge shows ping.

**Netcode: deterministic lockstep, peer-to-peer.**
- Both browsers run the same simulation at a fixed 60 ticks per second. They exchange only each tick's inputs: movement, buttons and aim, about 4 numbers.
- Inputs are scheduled a few ticks ahead. The host picks this input delay from the measured ping: 3 ticks on a LAN, up to 9 on a slow link. Both players feel the same delay.
- **Determinism**
  - Gameplay randomness comes from a seeded generator used only inside the simulation.
  - Particles and sounds have their own generator, so drawing never changes the outcome.
  - Every rule that once depended on "who is the player" (hit-stop, slow-mo, Flow, pickups, on-screen culling) is now the same for both fighters.
- **Safety net**
  - Every second the guest sends a hash of the game state.
  - If the hashes ever differ, the host sends a full snapshot, and both sides apply it at the same future tick.
  - Long test matches between two browsers ended with zero corrections.
- **If a player stops sending**
  - If a player's inputs stop arriving, the game waits and shows "Waiting for opponent".
  - **Matches never pause.** Pause online is only a "Leave match?" sheet while the duel runs on.
  - A hidden tab (app switch, other tab) no longer freezes the other screen. The player who stayed keeps fighting live while the away tamer stands idle, with "Opponent away" and a countdown. When the away player returns, the other screen sends the live state (a snapshot plus its queued inputs), and the returning screen jumps straight back into the match ("Rejoining the duel…"). After 10 seconds away, the player who stayed wins by forfeit.
  - If nothing arrives for 6.5 seconds, the connection counts as lost, and the player still connected wins.
- **Leaving has a penalty**
  - Leaving a live duel, closing the page mid-match or being away too long counts as a loss on your online record (shown in the lobby as `RECORD nW · nL`).
  - It also locks Quick Match for 60 seconds.
  - The opponent gets the win.

**Connection and privacy**
- **Connection:** players connect directly over WebRTC data channels. A PeerJS signalling service (the public 0.peerjs.com, or your own `server/`) and Google/Cloudflare STUN help them find each other. No game state is stored on any server.
- **What the opponent sees:** your IP address (as with any direct connection), your nickname, spirit and look.
- **Limits:** with no TURN relay, some strict networks (certain mobile carriers and corporate firewalls) can't connect, and the game says so. For every network to connect, set `turnFetchUrl` (or `turn`) in `js/netconfig.js` (see MULTIPLAYER_SETUP.md, Part 3).
- **Versions:** peer IDs carry a protocol version, so mismatched builds never pair.

**Testing locally:** run your own PeerJS server (`npx peer --port 9000`) and open the game with `?peerhost=127.0.0.1&peerport=9000` (also `peerpath`, `peersecure=1`, `peerkey`). STUN/TURN stay on. `cd server && npm install && npm start` runs the bundled server on port 9000 (path `/peerjs`, key `ragspirits`). Two separate browser profiles can then play each other on one machine.

## Shop

The Shop's Spirits tab and the loadout picker share one browser built for a long roster. It has a search box (it matches spirit and spell names), filter chips with live counts (All, Owned, Locked), a main-attack filter (Any, Melee, Ranged) and a Price / A-Z sort.

## Records

Your best Rift floor, Rift runs and favourite relics, and lifetime stats. Open it from **Records** on the home screen's menu rail. On CrazyGames, the top of Records shows your account (avatar and username, or a **Sign in** button) on every device. The home header's account chip shows on desktop only; phones and tablets (touch or coarse pointer) hide it to keep the header row clear.

## Look and feel

- **Home screen (the Sanctum)**: the live arena fills the screen with your hero in it.
  - **Mode deck:** four big slanted cards along the bottom: **Campaign** (a wide hot-red PLAY card with the next stage and one pip per stage of the current realm), **The Rift**, **Endless** and **Online 1v1**. ←/→ walk the deck and Enter picks.
  - **Menu bar** beside the title: Stages, Spirits, Shop, Upgrades (a small pulsing gold square, upright rather than a diamond, when something is affordable), Records, Guide. It is a bevelled blade bar with a spirit-lit top edge. Each entry is a tile with a bare spirit-coloured icon (no background socket), and thin separators run between the tiles. On hover or focus a tile lifts, its icon turns white and an underline grows. Up to 1240 px wide (tablets such as iPad landscape, CrazyGames embeds) each tile stacks a small label under its icon, so the bar never runs into the stars, gems and buttons on the right.
  - **Duo plate** top right: your lead spirit, its kit and team, and CHANGE. On tablets it tightens (smaller kit chips and team slots) so it fits the screen edge.
  - **Landscape phones:** the rail becomes an icon column and the deck sits beside it.
  - **Portrait phones:** the title is centred, the PLAY card spans the width above the other three modes, the duo plate shrinks to a slim one-row chip (lead spirit and CHANGE) over the arena, and the rail becomes a bottom tab bar. On landscape phones the plate is the same slim chip.
- **Title card**: a blade streak cuts each letter of SPIRIT in, BREAK slams down with a camera kick and a shockwave, then splits along a diagonal seam. While idle, the seam glows, embers drift up, letters glitch now and then, and every few seconds a glint runs along the seam and the word is cut again (`js/titlefx.js`).
- **Graphics quality** (Settings → GRAPHICS: LOW / MEDIUM / HIGH, MEDIUM by default; older saves carry over: Performance Mode → LOW, Cinematic shaders on → HIGH, otherwise MEDIUM). Every level keeps the same art direction; quality never changes gameplay.
  - **LOW:** the biome's own light colour and grade, island materials, rim light on fighters, lighter weather and a 1× overlay canvas, upright grass.
  - **MEDIUM:** adds the occlusion halo and drop shadow behind actors, abyss fog, environmental bloom (4 taps), short god rays (4 steps), effect bloom, film grain and grass swaying in rolling gusts.
  - **HIGH:** adds the wide environmental bloom, full god rays, the lens flare and edge split, bounce light on fighters, a little spell light on the world, cool streaks and underwater caustics.
  - The settings switch updates in place (the sheet no longer reopens and replays its animation on every change).
  - **Automatic quality:** the main loop averages frame time during live fights (menus and pauses don't count). If a fight runs under about 42 fps on HIGH (30 on MEDIUM) for 5 s, it steps down one level, saves it and says so in a toast. It then waits 6 s before judging again, and never steps back up on its own.
- **Render layers kept apart** (`js/pixelpipe.js`): the world (backdrop, islands, ambient particles) draws into the scene buffer, fighters and solid props into the actor buffer, and everything drawn additively (attacks, projectiles, hit sparks) into the glow buffer. Each has its own controls in the final pass, and the HUD is DOM on top, untouched by any of it.
  - **World:** the biome's ambient light colour, environmental bloom that only blooms the world's own bright light (sun, lanterns, lava, crystals) above a per-biome threshold, and that light used as a bounce that tints nearby surfaces. Also fog, god rays and caustics.
  - **Fighters:** take 40% of the biome's ambient colour, so the white hero stays white.
  - **Combat effects:** keep their own gain and bloom, and never get the world's. Their glow is compressed per channel (a soft Reinhard curve), so overlapping flashes keep their hue instead of stacking into flat white. Effect bloom is roughly half its old strength and the streaks a third, so attacks are no brighter than before the environment work: lightning, fire and crystal spells were compared frame by frame against the previous build.
- **Biome lighting** (`LIGHTING` and `lightingOf()` in `js/realms.js`): one hand-tuned look per realm, not one shader with tints. Each sets the world's ambient light colour, exposure, S-curve contrast, saturation, vignette, shadow and highlight tints, god rays, fog density and colour, sun warmth, spell spill, environmental bloom gain and threshold, and the combat-effect gain.
  - **Lantern Grove:** a green-and-gold sunset with cool shadows, never a yellow wash.
  - **Pyre Steppes:** burgundy shadows, the lava doing the lighting.
  - **Sunken Shrine:** blue attenuation and drifting caustic ripples rather than a blue overlay. The ripples are pinned to the backdrop, so they pan with the camera's parallax like the rest of the scenery.
  - **Howling Tundra:** cool light, lavender-blue shadows, snow held below pure white.
  - **Thunder Roost:** a dark purple night, readable, with warm lights.
  - **Blight Fen:** lush, with the greens held back.
  - **The Hollow Dark:** deep violet-black.
  - **Glimmer Deeps:** dark wet stone lit by the crystals.
  - **Bone Dunes:** sandstone that keeps its colour, with cool shadows.
  - **Sky Sanctum:** exposure held down so the bright clouds keep their detail.
- **Stone islands** (`Island.renderSprite` in `js/world.js`, baked once per zoom level, so they cost nothing per frame): every brick is its own lit stone in a natural grey taken from the realm's rock. Each brick has a bevel lit toward the realm's sun, a turned-away far edge, fine grain, soft mottling, small tone and hue shifts, and the odd chipped corner. Sun-side faces of the island are brighter and warmer, and shaded faces cooler. Mortar seams are recessed. Ambient occlusion darkens the stone under the grass cap, under each overhanging tier and toward the underside. On grassy realms, moss gathers in the seams near the top and on the shaded side, and the grass bounces a little green light onto the stone below. The grass cap is layered turf with a ragged lower edge and strands hanging over the stone, casting a soft shadow. Above it, blade clusters grow denser in patches, darker at the root with sunlit tips that are warmest on the sun's side, and small flowers grow in three colours. Lantern Grove uses a charcoal grey-green stone with forest and moss greens. Each biome has its own stone too:
  - **Pyre Steppes:** charcoal volcanic stone with cracks, magma glowing in some seams, and warm lava bounce growing toward the underside.
  - **Sunken Shrine:** wet blue-grey stone with specular glints, teal sea-moss and cyan bounce.
  - **Howling Tundra:** frosted blue stone with frost crystals thickest near the top, and textured snow caps (soft blue hollows and sparkles, never one flat white).
  - **Thunder Roost:** dark slate with a purple underside.
  - **Blight Fen:** heavier moss.
  - **The Hollow Dark:** dark violet stone with faintly glowing fracture seams.
  - **Glimmer Deeps:** wet cave stone with cyan crystal veins.
  - **Bone Dunes:** wind-worn sandstone with light mortar and cracks.
  - **Sky Sanctum:** pale marble-like stone.
  - Outside the green realms, island tops lose a quarter of their chroma, so they read as moss, frost, ash or crystal instead of a neon strip.
  - The soft light under each island is now fitted inside its sprite. It used to run past the canvas edge and was cut off in a hard line, most visibly on Thunder Roost.
  - Grass blades are no longer baked into the island. They live in three wind frames (leaning left, upright, right), and the island draws them in 10-pixel strips picked by two rolling sine gusts, so waves of wind travel across the arena at almost no cost.
- **Cinematic shaders** (MEDIUM and HIGH): a full post pass in the WebGL compositor.
  - **White stays white:** the environment's bounce light fades out on pale, grey pixels, so the white hero keeps its own colour at sunset. Lit pixels get a warm highlight on the sun side and cool shade on the far side.
  - **Emissive light** (HIGH): spells, orbs and lanterns light the stone, grass and sky around them. The light is multiplied by the surface's own colour, so it reads as light falling on the surface.
  - **Bodies:** a lit rim on the sun side of every fighter and Hollow, cool shade on the far side, and a soft contact shadow and occlusion halo on whatever sits behind them.
  - **Spell light:** fire, lightning and other glows light the bodies near them, tinting the skin they fall on.
  - **Bounce:** the colours just above and below each body settle it into the realm's palette.
  - **Sunlight:** god rays march from each pixel toward the painted sun. Islands, trees and fighters in the way cut shafts through the light. When the sun is in frame and unblocked, a soft halo and three lens-flare ghosts line up through the frame.
  - **Light:** smooth glow with a three-ring bloom, cool anamorphic streaks on bright lights, and a filmic shoulder so stacked light rolls off to white instead of clipping.
  - **Atmosphere:** a mist in the realm's fog colour rises from the abyss at the bottom of the frame. Its density comes from the realm's lighting environment.
  - **Grade:** a punchier, deeper look: a stronger filmic S-curve, deeper cool blue-violet shadows, sun-coloured highlights, saturation lifted in the midtones but held back in deep shadows and bright highlights, a lighter vignette tinted toward the shadow colour, and 24 fps film grain strongest in the midtones.
  - **Never blown out:** the rim light fades on already-bright pixels, spell light on bodies, bloom, streaks and the glow layer were all turned down, and the filmic shoulder starts earlier, so move effects and fighters keep their colour instead of washing to white. Spirit Frenzy's mantle and halo are also softer.
  - **Lens:** a faint colour split at the frame edges that kicks hard on heavy hits, with a beat of extra contrast (both follow the Screen Shake setting).
  - **Backdrop:** every map's scenery is dimmed slightly (8%) so the fight reads first.
  - On LOW you get the flat pixel look; the dim stays either way.
  - The WebGL canvas is mounted on screen (`#stageGL`, scaled with crisp pixels) instead of being copied back into the 2D canvas every frame. Pixels far from the sun skip the god-ray march.
- **LOW graphics** (formerly Performance Mode): caps the render resolution at 1×, turns off bloom, streaks, god rays, the lens flare, bounce light and Frenzy after-images, halves particle bursts and ambient particles, lowers the particle cap from 460 to 150 and skips motion ghosts. Use it on older phones.
- **Hollows**: bodies are a deep, near-black ink (66% for Brutes, 72% for the rest) tinted by their realm, so they read on light and dark maps alike. The only light on them is a faceted soul core in the chest with two faint veins (to the collar and toward the hip). Both are see-through, so they glow under the skin instead of reading as painted lines. Dark translucent smoke curls off the head and neck. Wrists, wings and armour are plain: wrist bands are muted into the body tone, flyer wing bones are a darker shade of the membrane, and the Warden's pauldron trim is steel. Grunts keep a lit jaw that flares on the wind-up and Wardens a glowing visor slit, both as attack tells. The core turns red when a foe enrages.
- **Ranged basics**: all nine ranged M1 shots were redrawn with a shared kit: a translucent tapered ribbon along the flight path, a shaped head with a hot core, things shed along the path and a layered impact (a flash star, a ring and sparks thrown back).
  - **Phoenix:** all its fire uses one layered flame (`Spells.fire`): flickering tongues in four heat bands (ember-red rim, orange body, gold, white-hot core) that sway independently and shed licks off their tips. Cinder darts stream a comet tail of it, Ember Wreath circles six living fireballs that lean back along their orbit and shed sparks, Ashen Rebirth erupts as a roaring 300-unit column with side flames that gutters into smoke, and the Pyre Egg burns inside a flame shell, cracks white-hot and hatches in a crown of 14 outward flames. Flame particles cool to deep red as they fade. Ashen Rebirth also flares the body and streams it to the target as a comet of fire, cinder darts burst into a small flame where they land, and anything Scorched (by any spirit) shows a small, faint flame on its chest plus a few drifting embers, shrinking as the burn runs out, so burning foes stay readable.
  - **Viper:** a squash-and-stretch venom glob that drips.
  - **Kitsune:** a three-tongue foxfire with orbiting sparks.
  - **Raven:** ink feathers that shed barbs.
  - **Sky Whale:** a tidal singularity with orbiting stones.
  - **Bat:** sonar crescents that widen as they fly.
  - **Moth:** dust puffs with fluttering wings and glitter.
  - **Frog:** a bubbling jelly glob.
  - **Scarab:** a rolling gold coin with a glint.
  - **Balance:** ranged basics deal 90% of their listed damage (was 86%) at 1.05× their cooldown (minimum 0.42 s), with a 0.12 s minimum wind-up. Single-target damage is about 12 per second (Sonar Ping about 10, since it pierces and Marks), roughly 55% of a melee basic's 17 to 27, with range and safety paying for the rest.
- **Spirit theme**: your lead spirit themes the whole menu. Changing the lead spirit **fades** the theme over 0.7 s instead of cutting: every theme colour is a registered CSS colour property with a transition, and the home backdrop crossfades from a snapshot of the old scene (taken from the WebGL canvas when the pixel pipeline is on). Reduced-motion turns both off. Its colours tint every panel, rule line, muted label, accent, edge stripe and glow, and the home screen's backdrop becomes the realm that matches it: Phoenix and Dragon bring Pyre Steppes, Kraken brings Sunken Shrine, Frost Wolf and Moon Hare bring Howling Tundra, Viper and Frog bring Blight Fen, Raven and Kitsune bring The Hollow Dark, and so on. Changing the lead re-themes the menu at once.
- **Buttons**: standard blades carry a thin edge stripe in your spirit's colour and a lit top bevel. A glint sweeps across on hover or keyboard focus, and a focus ring shows for keyboard players. The sweep is skipped with reduced motion. On the Upgrades screen the quick-buy blade has two rows: UPGRADE and the gem cost on top, the upgrade's full name underneath. On short landscape phones the Spirit Altar compacts, so the blade is always fully on screen and its text is never cut off.
- **HUD**: the stage plate sits top left with the goal's progress (wave dots, or a bar for Shrine and Onslaught), and the Spirit Energy plate sits right under it, tinted with your lead spirit's colour.
- **UI**: violet-black ink, one hot red for anything that acts, gold for rewards and the lead spirit's colour as a live accent. Display type is Oxanium and body text is Rubik. Buttons, pills and chips are slanted blades with a real border, so the outline follows the slanted sides. Cards, sheets and HUD panels have two cut corners, and the diagonal edges carry the same outline as the straight ones.

## Terms and privacy

The Terms of Use and Privacy Policy open from **Settings** and from the small links along the bottom of the home screen. They are also standalone pages, `terms.html` and `privacy.html`, and all three share the text in `js/legal.js`. The privacy policy states what the game actually does: progress stays in `localStorage`, and there are no accounts, ads, analytics, cookies, real-money purchases or third-party scripts. Its Online 1v1 section explains that a match connects directly to the opponent, who can see your IP address. It also says the PeerJS signalling service, Google and Cloudflare STUN and (when needed) a TURN relay see your IP and a random match ID, what is shared (nickname, spirit, look, inputs), and that nothing is stored on any server. Set `LEGAL_CONTACT` in `js/legal.js` to a contact address before publishing. The text is a plain-language template, not legal advice.

## Controls

| Desktop | Action |
| --- | --- |
| `A` / `D` (or arrows) | Move |
| `W` / `Space` | Jump (double jump in the air) |
| `S` | Drop through an island |
| Mouse + left click (or `J`) | Basic chain toward the cursor |
| Hold `W` / `S` + attack | Launcher (ground) / Spike (in the air); attack in the air for an Air String, right after a Step for a Lunge |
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
js/cosmetics.js   Shop catalogue: skins, charms (and how they're drawn), one-run items
js/looks.js       Spirit looks: hair and hairband styles (per-spirit body markings kept but switched off) for the hero and rivals
js/titlefx.js     the blade-slice title card on the home screen
js/legal.js       Terms of Use and Privacy Policy text (shared by the game and the standalone pages)
js/audio.js       synthesized SFX; the soundtrack (assets/audio/Omen_of_the_Brass_Throne.mp3)
js/elements.js    spirit roster, weaknesses, combos, beast emblems
js/spells.js      the spell toolkit: casts, bolts, zones, dashes, statuses, the combat kernel
js/kits_a.js      kits: Gryphon, Phoenix, Kraken, Behemoth, Frost Wolf (+ shared art helpers)
js/kits_b.js      kits: Thunderbird, Stag, Mantis, Viper, Kitsune
js/kits_c.js      kits: Raven, Sky Whale, Bat, Scorpion
js/kits_d.js      kits: Chameleon, Moth, Moon Hare, Frog, Owl
js/dragon_px.js   the Dragon's pixel sprites (wings, claw, head, wyrm body) and a pixel-true rotation cache;
                  generated by tools/dragon_px_gen.py
js/kits_e.js      kits: Bloodhound, Panther, Scarab, Tortoise, Dragon, Sun Lion (the reworked six)
js/kits_link.js   attaches each kit to its spirit
js/ults.js        the 25 Unleash set pieces (one mechanic each), installed over each kit's fourth move
js/realms.js      realm themes, arenas, twists, enemy roles, stage goals, stages, endless waves
js/rift.js        the Rift: relics, elite affixes, floor generator
js/progress.js    save data, unlocks, loadout, upgrades
js/meta.js        the Rift's rogue tamers
js/ragdoll.js     Fighter: active ragdoll, poses, tumble/recover, hurtboxes
js/pixelscape.js  per-pixel procedural pixel-art backdrop for every realm (palette-quantized, Bayer dithered)
js/pixelpipe.js   the pixel pipeline: the world drawn into low-res buffers (scene / actors / light), composited by a
                  WebGL pass (solid sprites with translucent soft edges, lit gap-free 1 px outlines, dithered light) and scaled up; PixelFont for in-world text
js/world.js       one-way floating islands (blocky tile pyramids), backdrop renderer and cache, weather
js/fx.js          particles, rings, arcs, beams, combat text
js/game.js        combat core (step, flow, energy, weave, ward, break, bond), relics, affixes, hits/ring-outs, enemy AI, waves, rendering, cinematic camera layer, online lockstep (seeded sim, rounds, hash check, snapshots)
js/icons.js       UI and move icons
js/netconfig.js   Online 1v1 server settings (signalling host, TURN): the one file to edit, see MULTIPLAYER_SETUP.md
js/net.js         Online 1v1 transport: PeerJS quick-match slots, rooms and invite links, handshake, ping/heartbeat, leave
js/vendor/        peerjs.min.js 1.5.4 (MIT, licence in peerjs.LICENSE.txt)
js/ui.js          home, stage select, spirit browser, forge, records, terms/privacy, Rift screens, online lobby and duel HUD, pause, tutorial, HUD, touch
js/main.js        boot, loop, keyboard/mouse
assets/fonts/     Rubik and Oxanium (SIL Open Font License)
server/           the deployable PeerJS signalling server for Online 1v1 (Node; not part of the game upload)
crazygames/       store assets (pixel-art key art: one outlined Phoenix hero in a grounded flame-thrust lunge on an island, one flame stream leading to its sigil, calm violet night, limited dithered palette, no kicker over the logo (the home title has none either); trailers are captured in-engine with `Game.dev.cinematic`, and `Game.dev.plate = 'black'|'white'|'bg'` renders actors on a flat plate or the backdrop alone for matting): covers 1920x1080 / 800x1200 / 800x800 (with and without logo) and trailers (landscape 1920x1080 20.0 s, portrait 1080x1680 20.4 s; no end-card fade: the last gameplay shot dims and the in-game RAGDOLL SPIRITS title intro (blade cut, slam, split, from js/titlefx.js, captured with a transparent background) plays in the centre, and carry sleek burned-in captions (Inter Display Light with a SemiBold keyword, wide letter-spacing, soft dark halo, slow fade-and-rise, thin gold rule drawn under each line) via an ASS subtitle pass (the portrait cut's UNIQUE ULTIMATES beat is a fresh in-engine capture on Howling Tundra: Sun Lion's Unleash with its sun spirit and light pillars, recorded frame-by-frame with virtual time and spliced in place of the old snow shot): UNLEASH YOUR SPIRIT / 25 SPIRIT BEASTS / KNOCK THEM OFF THE MAP / 10 WILD REALMS / UNIQUE ULTIMATES / RAGDOLL CHAOS / CLIMB THE RIFT)
package.json      only for hosts that deploy the server from the repo root: installs express + peer, `npm start` runs server/index.js (the game needs no build)
render.yaml       Render Blueprint for server/ (root dir, npm install / npm start, Node 22, PEER_KEY)
MULTIPLAYER_SETUP.md  click-by-click guide: Render server, keep-alive, TURN, netconfig, CrazyGames upload and testing
```

Saves keep the storage key prefix `ragshowdown_spirits_`, so progress from earlier builds carries over (old Arena, event, quest and ad data is dropped on load).

## Credits

Ragdoll Spirits is developed and owned by **Vappy Games**. The Terms of Use, Privacy Policy and the home footer say so (`LEGAL_OWNER` in `js/legal.js`).

Font: [Rubik](https://fonts.google.com/specimen/Rubik) by Hubert and Fischer, under the SIL Open Font License 1.1.
Font: [Oxanium](https://fonts.google.com/specimen/Oxanium) by Severin Meyer, under the SIL Open Font License 1.1 (`assets/fonts/OXANIUM-OFL.txt`).

Networking: [PeerJS](https://peerjs.com) 1.5.4, MIT License (`js/vendor/peerjs.LICENSE.txt`).

Soundtrack: "Omen of the Brass Throne" (`assets/audio/Omen_of_the_Brass_Throne.mp3`), supplied with the project.
