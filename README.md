# Spires: Dead Overcast

A Tribes: Aerial Assault–style ski-and-jetpack game for iPhone, and the first chapter of the **Spires** universe. You ski down long slopes, launch off the crests, jet across the valley, snatch the red flag off its pedestal on the enemy roof, and bring it home. Built with Three.js (r160) and plain ES modules, with no build step.

## Run it
- **GitHub Pages:** push this folder to a repo, then turn on Pages (Settings → Pages → deploy from branch, root). Open the URL on your iPhone in **landscape**.
- **Full screen on iPhone:** in Safari tap Share → *Add to Home Screen*. It launches without the browser bars.
- Three.js loads from the jsDelivr CDN through the import map in `index.html`, so the phone needs a connection on first load.
- If something breaks while loading, the error message shows on the loading screen. That helps because Safari on the phone has no console.

## How to play
| | Touch | Keyboard / mouse | Controller |
|---|---|---|---|
| Move | left-thumb floating stick | WASD | left stick |
| Look | drag on the right side | mouse (click to lock) | right stick |
| **Ski** | **SKI** button (toggle) or hold **JUMP** | hold Space · Q toggles | hold A · X toggles |
| Jump | tap JUMP | Space | A |
| **Jet** | hold **JET** (drag on it to steer while flying) | Shift / E / right-click | LT / LB |
| Camera | CAM | V | Y |
| Fire | hold **FIRE** (it steers the view too) | left click | RT |
| Swap weapon | WPN | C / wheel / 1-3 | RB |
| Use pack | PACK | F | B |
| Change gear (on a station) | GEAR | I | D-pad up |
| Respawn | ⟲ | R | Select |

The core loop: with **SKI** on, point downhill. Gravity pulls you along the slope with almost no friction, and you leave the ground at the top of each rise. Light the jets when you're already fast so the thrust adds to your speed instead of fighting gravity from a standstill. The run timer starts when you leave your roof and stops when you touch your own flag stand while carrying the red flag. Your best run is saved, and its **ghost** races you on later runs.

## Combat & gear (v0.2)
- **Weapons** (carry 3, all original to Spires):
  - **Arc Crossbow:** hold to draw, release to fire. A full draw is fast and hard-hitting, and the wide crescent tip forgives near misses.
  - **Spiral Glaive:** a blade that corkscrews in to the point you aim at, cutting everyone it passes, then bursts.
  - **Thunderhead:** a lobbed canister that turns into a small storm cloud and calls down 7 lightning strikes.
  - **Shard Repeater:** rapid crystal shards that ricochet once and hit 25% harder after the bounce.
  - **Lightning Rifle** and **Gravity Cannon** (see below).
- **Splash knocks you around**, your own blasts included. Jump, then shoot a charged bolt at your feet for a **bolt jump**. Most projectiles carry 40% of your speed, so lead your shots while skiing.
- **Packs** (one slot, on top of your class): **Energy** (bigger tank, faster recharge, stronger jets), **Repair** (heals after a few seconds without taking hits), **Ammo** (double ammo), or the **Supply Station**: tap the gold **PACK** button (G on keyboard, D-pad down on a controller) on flat ground to drop your own station anywhere. Step on it to heal, reload and change class, weapons and pack; drop it again to move it. Teammates can use it too. The old Shield pack is now the Assault ability.
- **Supply stations:** two on your roof, one by the ramp, plus the one you drop with the Supply Station pack. Step on one to fully heal, reload and refill energy. Tap **GEAR** to change class, weapons and pack.
- **Red base defenses:** 3 turrets powered by 2 generators. Destroy both generators to switch the turrets off. Generators come back after 60 s and turrets after 40 s. **4 sentry drones** patrol the midfield and the red base and shoot discs at you. A direct non-chaingun hit on a drone scores a **MIDAIR!**
- Turn off **Base defenses** in the menu for pure free skiing.

## The Dead Overcast (v0.4)
An enemy fleet has settled into the cloud layer and blotted out the sun. From that grey lid it drives colossal **Spires** into the land as beachheads and rains strikes on anything that stands still. The survivors fight on the ridges and survive by never stopping: skiing, jetting, always moving.
- **Campaign weather:** the campaign plays under a low storm ceiling, with sheet lightning flickering in the cloud. Flag Run keeps the clear sky as the sandbox.
- **Overcast strikes:** every few seconds a **red ring** marks a spot near someone, usually where they're heading. The inner ring closes as the strike comes in, then it lands with splash damage on **both teams**. An "INCOMING STRIKE" warning appears when you're inside a ring. Bots try to dodge too.
- **The enemy Spire:** a huge black spike with red seams stands beyond the north end of Spine Valley. It gets bigger as you push sector by sector toward the anchor.

## Campaign: Rush in Spine Valley
Bad Company 2's Rush mode on a Tribes map. Open the menu and choose a mission, or go straight to `?mode=rush&m=1`. Missions unlock as you win them.
- **Map:** a long valley in three sectors. Attackers start on a snowy hill and push north. Each sector has two objectives: an uplink inside a bunker (go in through the open front), an uplink on top of a tower (jet up or ski up the long ramp), and at the end a **reactor** inside a walled fortress that can also be shot down.
- **Attack:** stand on an objective to **arm** it (2.5 s, blocked if defenders are close), then keep defenders off it for 18 s until it blows. Destroying both objectives unlocks a forward spawn and adds tickets. Each attacker death costs a ticket.
- **Defend:** stand on an armed objective to **disarm** it (3 s). Drain the attackers' tickets to zero.
- **Missions:** 1 Ridgefall (attack, easy), 2 Hold the Spine (defend), 3 Anchor Break (attack with elite defenders, some carrying lightning rifles).
- **Bots on both sides** use the same physics you do: they ski downhill, jet up slopes and onto towers, lead their disc shots, and switch to the chaingun up close. Turrets guard each sector.

## New weapons
- **Lightning Rifle:** an instant beam that arcs to up to 2 more enemies within 15 m. It uses **24 jet energy per shot** instead of ammo, and does **+50% damage while you're airborne**. Firing costs you flight time.
- **Gravity Cannon:** the black hole opens **right where you aim**, up to 160 m away (or on whatever it hits first). It pulls in everyone within 18 m for about a second, bends projectiles flying past, then bursts outward. It pulls you too, so aim it ahead of you to slingshot, or into a crowd on an objective to drag them off and blow them up.

## v0.7: classes, weather, lead indicator, multiplayer
- **Classes** (pick at a supply station; the **ABILITY** button uses it, F / B on keyboard / controller):
  - **Scout** 75 hp, fastest run and jets. **Skyhook:** fires a grapple up to 140 m that yanks you to the spot, with a hop at the end to clear roof edges and ridges. Under the crosshair it says `HOOK 64 m` (cyan) when it will bite, or `OUT OF RANGE`. Tap again to let go early.
  - **Assault** 100 hp. **Shield:** toggle; damage drains energy instead of health.
  - **Engineer** 100 hp. **Deploy:** first a **Sentry Turret** (fast cyan darts at enemy troopers within 110 m, and at enemy drones, turrets and generators when there are none; always on, even with base defenses off; you get its kills), then an **Ammo Crate** that heals and reloads your whole team, bots included. After that, Deploy moves the turret. 5 s cooldown, flat ground only.
  - **Heavy** 160 hp, slow, takes 40% less knockback. **Strike Beacon:** throw it and an orange Overcast strike lands there. Watch your own footing. 25 s cooldown.
  - Bots pick classes too: bot engineers build near objectives, bot heavies throw beacons, scouts hook up towers.
- **Weather** (menu picker; Flag Run remembers it, each mission has its own): **Clear**, **Dead Overcast** (light rain, sheet lightning, the only weather with Overcast strikes), **Snowstorm** (flurries, a crosswind that pushes you while airborne, snow to the valley floor, bots and turrets see about half as far), **Valley Fog** (thick fog; bots see under half as far), **Dusk** (low warm sun, violet sky). `?w=snow` in the URL works too.
- **Lead indicator:** a gold diamond, joined by a thin line to the enemy closest to your crosshair (troopers, and the patrol drones in Flag Run), shows where to aim so the shot meets them. It accounts for projectile speed, the crossbow's draw, the speed you pass to the shot, their movement and drop. It lights up when your crosshair is on it. No diamond for the Lightning Rifle, Glaive or Gravity Cannon, which land where you aim.
- **Multiplayer (campaign missions):** open a mission, pause, type a call sign, choose **Co-op vs bots** or **Versus**, and tap **INVITE FRIENDS**. The share sheet opens with a link (or tap **TEXT IT** / Copy). Friends tap the link, the game loads the same mission and weather, and they take over a bot's trooper. Up to 12 troopers in total, and bots fill the rest. If a friend leaves, a bot takes their trooper back. If the host leaves, the match ends.
  - The host's phone runs the match and must keep the app open. The game keeps running for friends while the host is in the menu.
  - Each friend's phone runs its own movement, so skiing feels the same as solo. Shots and abilities are requests the host carries out. Knockback, pulls and drains come back as corrections.
  - It uses PeerJS (WebRTC) loaded from jsDelivr and the free public PeerJS broker for now. Phones on strict mobile networks may need a TURN relay (see `NET_CONFIG` in `js/net.js`). For the store build we run our own PeerServer + TURN and bundle PeerJS.

## v0.8: Map editor
Open it from the game menu (**MAP EDITOR**) or go straight to `editor.html`.
- **Tools** (left): **Move** (tap a label to select; drag the label to move; rotate, change sector or team, copy, delete in the bottom bar), **Place**, **Raise**, **Lower**, **Flatten**, **Smooth** (size and strength sliders), **Map** settings.
- **Camera:** one finger drags the ground; two fingers pinch to zoom, twist to turn and drag to pan. The right-side buttons zoom, go to **TOP** view or **FIT** the whole map; the slider tilts. On a computer: right-drag orbits, the wheel zooms, WASD pans and Q/E turn.
- **Things to place:** Bunker, Tower and Fortress objectives; Attacker and Defender spawns (one per side per sector; sector 1's attacker spawn is the HQ); Turrets (live with their sector); Supply stations (attacker or defender); Ski ramps, Walls, Platforms and Jump towers; Boulders and Tree groves. The ground levels itself under structures.
- **Rush rules:** each sector needs 1 to 3 objectives, an attacker spawn and a defender spawn. Up to 4 sectors. **CHECK** lists anything missing. Dashed lines join each sector's spawns to its objectives.
- **Map settings:** name, author, briefing, terrain preset (Rolling hills, Open plains, Canyon run, Spine Valley, Highland Valley) with a **NEW SEED** button (your sculpting stays), weather, tickets, ally and enemy bot counts, bot skill, trees, rocks and snow line.
- **PLAY** saves and opens the map as **Attacker** or **Defender**. Maps also appear under **CUSTOM MAPS** in the game menu with ATTACK / DEFEND / EDIT. After a match you can swap sides or go back to the editor.
- **Friends:** start your map, pause, **INVITE FRIENDS**. The link tells their phone to download the map from yours first, so they don't need it. They keep a copy afterwards.
- **Sharing files:** ☰ → **EXPORT FILE** (share sheet: Files, AirDrop, Messages), **IMPORT FILE**, **COPY MAP CODE** (a text code to paste in a message) and **PASTE MAP CODE**.
- Maps autosave on the phone (localStorage). Undo / redo keep the last 30 steps.
- The format lives in `js/mapdata.js`: plain JSON, with the sculpting stored as run-length-encoded height changes, so maps stay small (a few KB).

## v0.9: Model pipeline (Asset Lab, imported models, offline libraries)
- **Offline libraries:** pages now start through `js/boot.js`, which uses the copies of three.js and PeerJS in `js/vendor/` when they're there (needed for the App Store / Play Store builds, which must work with no internet) and the jsDelivr CDN otherwise. The GitHub Action **Fetch offline libraries** (`.github/workflows/offline-libs.yml`) downloads and commits those copies by itself the first time it's pushed; run it again from the repo's Actions tab any time.
- **Imported models:** `assets/manifest.json` lists GLB models for the game to use (see `assets/README.md`). Troopers are wired in now: an imported trooper replaces the built-in one, picks run / ski / jet / fall / idle animations from what the trooper is doing, plays its `fire` move when shooting, gets the team colour on parts whose material is named `team`, keeps the ink outline (it bends with the skeleton) and keeps the jet flames. Anything missing or broken falls back to the built-in models.
- **Asset Lab** (now **PolyForge**, `polyforge.html`): open a GLB, glTF, FBX (Mixamo) or OBJ (Meshy) and see it in the game's toon look next to a 1.85 m pole and the game's forward arrow. Set height and facing, mark materials as Team or Glow, copy animations from another rig (Quaternius Universal Animation Library, Mixamo…) with automatic bone matching, name clips with the game's names, reduce triangles on still models, then **EXPORT GLB** and **COPY MANIFEST ENTRY**. Nothing is uploaded.
- `CREDITS.md` tracks where every model and animation came from and its licence.

### v0.9.2: PolyForge (the Asset Lab, grown up)
`polyforge.html` (the old `assetlab.html` link forwards to it). It takes a raw Meshy download and a Quaternius animation pack all the way to a game-ready trooper, on the phone:

1. **Open** the Meshy GLB (texture and all).
2. **3 · Fewer triangles:** tap *Trooper 8k* and **REDUCE**. A quadric-error reducer takes Meshy's ~170k triangles to 8k in a few seconds. Every vertex it keeps keeps its UVs, so the texture still fits; texture seams only fold along themselves. It works on rigged models too (skin weights are kept).
3. **4 · Paint parts** (optional for textured models): brush, fill-to-edge, whole piece; Team and Glow colours.
4. **5 · Auto-rig:** **CHOOSE RIG FILE** (any Quaternius Universal Animation Library GLB), **PLACE MARKERS** (the view turns to face the model; dots for neck, hips, shoulders, elbows, wrists and knees are guessed from its outline: drag any that are off, left/right mirror on), then **RIG IT**. The template skeleton is bent to fit (so an A-pose Meshy model works with the T-pose library), and skin weights are measured through the body in voxels. Upper arms and thighs can't reach back into the torso, and the head and limbs only reach along their own skin, so a fist resting on a hip pouch or an antenna beside the helmet stays put.
5. **6 · Animations:** after rigging, the pack's clip list opens with the likely game clips ticked. Clips from the same skeleton family (all Quaternius UAL packs) are **copied exactly**; others (Mixamo…) are retargeted. **Keep in place** removes root motion (the "_RM" packs walk forwards). Set game names (idle, run, ski, jet, fall, land, fire, throw, deploy, death, victory).
6. **8 · Export:** texture size (1024 recommended) and *colour texture only* (the toon look ignores normal and roughness maps), so a 12 MB Meshy file comes out at a few hundred KB plus animations. **EXPORT GLB**, then **COPY MANIFEST ENTRY**.

Which Quaternius pack has what: **UAL1 (Standard)** has the locomotion the game needs most (Idle, Jog/Sprint, Jump loop and land, Death, Pistol shoot). **UAL2** adds the jump-idle (good for fall/jet), Overhand Throw (throw), Plant Seed (deploy), Yes (victory), sword, zombie and farm moves. Rig with either; then add clips from both.

Paint, OBJ + MTL export (for Blockbench: New → Generic Model, then File → Import → OBJ) and colour roles work as before.

### Making a trooper from Meshy
1. **Meshy:** generate the trooper with the shape prompt from the design doc (Pose: T-pose or A-pose both work). Download the **GLB**.
2. **PolyForge:** open it → Fewer triangles (8k) → Auto-rig with a Quaternius UAL file → tick animations (add UAL1 for run and idle) → set game names → Export GLB (1024 texture).
3. Put it in `assets/models/`, paste the manifest entry, add credit lines (Meshy free-plan models are CC BY 4.0; Quaternius is CC0).
4. **Reshape (optional, before rigging):** EXPORT OBJ + MTL, edit in Blockbench, export glTF, and open that in PolyForge.

## Tuning the feel
Everything that shapes the movement is in **`js/config.js`**:
- `ski.friction` / `ski.stick`: how slippery skiing is, and how easily you launch off crests (lower `stick` gives more air)
- `jet.up`, `jet.side`, `jet.drain`, `jet.regen`: thrust, and how long a tank of energy lasts
- `gravity`, `jump.speed`, `run.speed`, `run.fastFriction` (how quickly you lose speed when you land without skiing)
- `camera.fov`, `camera.fovBoost`: the field-of-view kick at speed

The map shape is `rawHeight()` in **`js/terrain.js`**. Base layout is `basePieces()` in **`js/world.js`**. Pieces are boxes, slabs (ramps) and cylinders, and the same list drives both rendering and collision.

## Files
```
index.html            page, HUD, touch buttons, menu
css/style.css         HUD + controls styling (safe-area aware)
js/config.js          all tuning numbers
js/terrain.js         heightfield (physics samples the exact rendered triangles)
js/world.js           bases, kicker ramps, midfield gate, rocks, trees, colliders
js/physics.js         run / ski / jump / jet + collision (pure JS, no Three)
js/game.js            flag run timer, best time, ghost recording
js/loadout.js         weapons, classes, mods (tune damage/splash/knockback here)
js/lead.js            lead-indicator math
js/boot.js            picks bundled or CDN libraries, then starts the page
js/assets.js          imported models: manifest, loading, toon conversion, animated troopers
js/retarget.js        copies animations between skeletons (bone matching + baking)
js/assetlab/assetlab.js  PolyForge (polyforge.html, css/assetlab.css)
js/assetlab/decimate.js  triangle reducer (quadric edge collapse, keeps UVs and skin)
js/assetlab/autorig.js   auto-rig: voxels, marker guesses, skeleton fitting, skin weights
js/assetlab/rigui.js     auto-rig panel, markers, copying clips onto the rig
js/assetlab/paint.js     part painting (fill, brush, triangle order per colour)
js/assetlab/objexport.js OBJ + MTL writer
assets/               manifest.json + models/ (see assets/README.md)
js/mapdata.js         custom map format, terrain presets, world builder, storage, share codes
js/editor/editor.js   the map editor (editor.html, css/editor.css)
js/weather.js         weather presets (look + visibility, wind, strikes)
js/combat.js          projectiles, splash, health, stations, turrets/gens/drones
js/loadoutUI.js       supply station menu
js/rushmap.js         Spine Valley terrain + bunkers, towers, fortress, spawns
js/rush.js            Rush rules (arm/disarm/tickets/sectors) + mission list
js/match.js           sets up teams of bots and runs a mission (friends replace bots)
js/net.js             PeerJS transport, game codes, invite links / share sheet
js/netsync.js         host snapshots + friend's mirror of the match
js/bots.js            bot AI (navigation, skiing, jetting, aiming)
js/input.js           touch, keyboard/mouse, gamepad
js/hud.js             speed, energy, waypoint, minimap, banners
js/audio.js           synthesized wind / ski / jet / UI sounds
js/main.js            renderer, camera, loop
js/render/toon.js     3-band cel shading + screen-space outline shells
js/render/*.js        terrain mesh, structures, environment, flags/player, FX
js/render/combatView.js  projectiles, toon explosions, defenses, sentries, crates, grapples, first-person weapon
js/render/precip.js   GPU snow and rain around the camera
```

## Look
- **Key art:** the app icon, favicon and loading screen use Jacob's drafted key art (`icons/`; `icon-1024.png` is the size the App Store needs). The game's look borrows from the rest of the concept sheet: armored jet troopers in team red or blue with white trim and twin-thruster packs, jet boots on ski plates, red chevron flags, hanging team banners, snowy highlands under a big pale moon.
- Three-band toon shading with hard steps and hard-edged shadow maps (`BasicShadowMap`).
- Constant-width "shell" outlines drawn with the inverted hull method. The vertices are pushed out in screen space, so the lines stay the same width at any distance. The outlines fade out far away.
- The terrain is coloured in the shader: meadow, a dry valley floor, rock on steep faces and snow on the peaks. Faint contour lines every 12 m help you read the slopes at speed.
- Speed streaks, an FOV kick, ski spray and jet exhaust sell the speed.
- Render resolution drops automatically if the phone can't hold about 50 fps.

Saves (best times, loadout, campaign progress) still use the old `ridgerunner.*` storage keys, so nothing resets after the rename.

---
Spires: Dead Overcast. Copyright (c) 2026 Jacob Cooper. All rights reserved.
