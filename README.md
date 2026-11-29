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
- **Packs:** **Energy** (bigger tank, faster recharge, stronger jets; the JET bar visibly grows), **Shield** (tap PACK; damage drains energy instead of health), **Repair** (heals after a few seconds without taking hits), **Ammo** (double ammo), **Inventory Deployable** (tap PACK on flat ground to drop a supply station anywhere).
- **Supply stations:** two on your roof, one by the ramp, plus any you deploy. Step on one to fully heal, reload and refill energy. Tap **GEAR** to swap weapons and packs.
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
js/loadout.js         weapon + pack stats (tune damage/splash/knockback here)
js/combat.js          projectiles, splash, health, stations, turrets/gens/drones
js/loadoutUI.js       supply station menu
js/rushmap.js         Spine Valley terrain + bunkers, towers, fortress, spawns
js/rush.js            Rush rules (arm/disarm/tickets/sectors) + mission list
js/match.js           sets up teams of bots and runs a mission
js/bots.js            bot AI (navigation, skiing, jetting, aiming)
js/input.js           touch, keyboard/mouse, gamepad
js/hud.js             speed, energy, waypoint, minimap, banners
js/audio.js           synthesized wind / ski / jet / UI sounds
js/main.js            renderer, camera, loop
js/render/toon.js     3-band cel shading + screen-space outline shells
js/render/*.js        terrain mesh, structures, environment, flags/player, FX
js/render/combatView.js  projectiles, toon explosions, defenses, stations, first-person weapon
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
