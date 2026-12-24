# Spires: Dead Overcast

A ski-and-jetpack shooter for iPhone, in the spirit of Tribes: Aerial Assault. Something lives in the clouds and has blotted out the sun. Anything that stands still gets hit from above, so the people left in the mountains never stop moving.

Three.js (r160) and plain ES modules. No build step, no accounts, works offline.

## Run it
- **GitHub Pages:** push this folder to a repo and turn on Pages (Settings → Pages → deploy from branch, root). Open it on your iPhone in **landscape**.
- **Full screen:** in Safari tap Share → *Add to Home Screen*.
- **Offline libraries:** the Action **Fetch offline libraries** puts three.js and PeerJS in `js/vendor/`. Without them the game uses the jsDelivr CDN.
- If something breaks while loading, the message shows on the loading screen.

## Controls
| | Touch | Keyboard / mouse | Controller |
|---|---|---|---|
| Move | left thumb, anywhere | WASD | left stick |
| Look | drag on the right side | mouse (click to lock) | right stick |
| **Ski** | **SKI** (toggle) or hold **JUMP** | hold Space, Q toggles | hold A, X toggles |
| Jump | tap JUMP | Space | A |
| **Jet** | hold **JET** (drag on it to steer) | Shift / E / right-click | LT / LB |
| Fire | hold **FIRE** (it steers too) | left click | RT |
| Swap weapon | WPN | C / wheel / 1-3 | RB |
| Class ability | the small button by SKI | F | B |
| Pack / throw what you carry | PACK | G | D-pad down |
| Change gear (on a station) | GEAR | I | D-pad up |
| Camera · put me back · pause | CAM · ⟲ · II | V · R · P / Esc | Y · Select · Start |

With **SKI** on, point downhill. You keep almost all your speed, and you leave the ground at the top of each rise. Light the jets when you are already fast.

## The campaign
Ten missions in three acts, told by radio while you play, with comic panels between chapters. Three stars each: finish it, finish it well, finish it on Hard. Losing part-way lets you carry on from there.

| | Mission | Where | What you do |
|---|---|---|---|
| 0 | Never Stop | The Long Slope | Training: ski, jet, shoot, arm a relay, ride a lift, outrun the sky |
| 1 | Ridgefall | Spine Valley | Break the relays, sector by sector |
| 2 | Hold the Spine | Spine Valley | Disarm their charges. The Harrow arrives |
| 3 | Anchor Break | Spine Valley | Destroy the reactor. First sunlight in eleven years |
| 4 | Sunbreak | Sunlit Ridge | Hold three relays inside the hole in the sky |
| 5 | Glass Road | The Glass Road | Chase a convoy on ice, then carry its core out |
| 6 | Kestrel Down | Kestrel's Fall | Hold a wreck, then get Wren to the lift |
| 7 | Defector | The Frozen Steps | Jammers, a rescue, and an avalanche behind you |
| 8 | Stillness | Candlemere | Keep a village's relays up until everyone has heard |
| 9 | Dead Overcast | The Spire | Climb through the cloud, break the root anchor, get out |

## Other ways to play
- **Last Light:** one lamp, endless waves, pick one of three cards after each wave. Three maps.
- **Ridge Trials:** six races through rings against the clock and your own ghost, with bronze, silver and gold times.
- **Contracts:** three jobs a day, the same for everybody, with odd rules (Feather Day, Black Ice, Glass Bones…).
- **Capture the Flag:** 4 on 4, with bots or friends.
- **Flag Run:** the original solo sandbox.
- **Map Editor:** build your own battlefields and play them with friends.
- **Friends:** open any mission, Capture the Flag or your own map and tap **INVITE FRIENDS**. The story is co-op. Last Light, Trials and Flag Run are solo.

## Gear
Beating missions unlocks gear (Settings → *Unlock everything* skips that). **Salvage** from missions, medals and contracts buys two mods for each weapon in the Armory.

**Weapons** (carry 3): Arc Crossbow · Shard Repeater · Spiral Glaive · Avalanche Drum · Thunderhead · Comet Lance · Lightning Rifle · Sonde Swarm · Gravity Cannon · Slipstream · Lifeline · Firebreak · Runaway Charge · Chord Rifle · Sunlance

**Classes:** Scout (skyhook) · Assault (shield) · Engineer (turret and crate) · Heavy (strike beacon) · Lamplighter (sunlamp: heals, and stops strikes) · Falconer (clockwork kestrel)

**Packs:** Energy · Repair · Ammo · Glide Wing · Supply Station · Booster · Decoy · Snow Cloak

**On the maps:** ski lifts you can ride, boost rings, warm vents that lift you, launch pads, and 25 signal logs to find.

**Flow:** speed, midairs, clean landings and close calls fill a bar. Fill it and you get a **Sunrun**: ten seconds of harder hits, stronger jets and energy that refills faster. Skiing into someone at speed knocks them out.

**The other side:** Wardens (plus Longsight snipers, Bulwark shields and Reaver chargers), Shrikes that dive, Burrs that roll after you, Lanterns that call strikes, the three-legged Harrow, a convoy sledge, Marshal Kase, and the Root Anchor.

## Map editor
**Tools:** Move, Place, Raise, Lower, Flatten, Smooth, and Map settings. One finger drags the ground; two fingers zoom, turn and pan.
**Things to place:** objectives, spawns, turrets, stations, **boost rings, warm vents, launch pads, ski lifts**, ramps, walls, platforms, towers, rocks and trees. Each sector (up to 4) needs 1 to 3 objectives and a spawn for each side; **CHECK** lists what is missing.
Maps save on the phone. ☰ exports a file or a text code to share.

## Your own art and sound
- **Models:** `assets/README.md` (made in PolyForge).
- **Portraits and comic panels:** `assets/story/`, also in `assets/README.md`.
- **Voices:** `assets/voice/README.md`. `script.json` there has every line.
- **Story text:** everything anyone says is in `js/story/en.js`. For another language, copy that file, translate it, keep the ids, and add it to `LANGS` in `js/story/index.js`.
- `CREDITS.md` tracks where each asset came from and its licence.

## Files
```
index.html, css/style.css      page, menus, HUD, touch buttons
editor.html, css/editor.css    the map editor (js/editor/editor.js)
js/main.js                     the loop: input, simulation, drawing, events
js/scenario.js                 reads the address and picks what to play

js/config.js                   how movement feels (tune here)
js/physics.js  js/fields.js    ski, jet, run, collide · lifts, rings, vents, pads
js/loadout.js                  every weapon, mod, class and pack (tune here)
js/combat.js  js/arsenal.js    shots, damage, stations · what the newer weapons do
js/units.js  js/bosses.js      machines · Harrow, sledge, Root Anchor
js/bots.js  js/match.js        how troopers think · who is in the match
js/rush.js  js/stages.js       arm / disarm rules · building blocks for missions
js/director.js                 lets a mission talk, spawn, change the sky, run a film
js/campaign.js                 the ten missions
js/modes.js                    Last Light, Trials, CTF, contracts
js/difficulty.js               Easy, Normal, Hard (tune here)
js/story/                      all the words
js/flow.js  js/save.js         Flow and medals · progress, stars, salvage

js/battlefield.js  js/maps.js  js/mapkit.js  js/rushmap.js  js/terrain.js  js/world.js   the maps
js/mapdata.js                  the custom map format
js/hub.js  js/screens.js  js/loadoutUI.js  js/lobby.js  js/hud.js                        menus and HUD
js/storyUI.js  js/portraits.js  js/comics.js  js/cine.js    radio, portraits, panels, film moments
js/audio.js  js/music.js       sounds and score, made live (no audio files)
js/net.js  js/netsync.js       friends over PeerJS; the host runs the match
js/render/                     everything drawn with three.js
```

Progress is saved on the phone under `spires.save` (older `ridgerunner.*` keys are still read).

---
Spires: Dead Overcast. Copyright (c) 2026 Jacob Cooper. All rights reserved.
