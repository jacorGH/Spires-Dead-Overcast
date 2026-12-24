# Models (assets/)

The game looks in `manifest.json` for imported models. Anything that is missing,
broken or switched off falls back to the built-in, code-made model, so a bad file
can never break the game.

## Adding a model, step by step

1. Make or tidy the model (Meshy, Blockbench…), then open it in the **Asset Lab**
   (PolyForge, `polyforge.html`): check the size, set Team / Glow colours, add and name animations.
2. Tap **EXPORT GLB** and save the file.
3. Put the file in `assets/models/` (push it with GitMobile like any other file).
4. Tap **COPY MANIFEST ENTRY** in the Asset Lab and paste it into `manifest.json`,
   inside `"models"`. Remove `"disabled": true` from an entry to switch it on.
5. Add a line to `CREDITS.md` saying where the model came from and its licence.

## Manifest fields

| Field | Meaning |
|---|---|
| `file` | Path from this folder, e.g. `models/trooper.glb` |
| `kind` | `trooper` (used now), `weapon` or `prop` (ready for later) |
| `classes` | Troopers only: which classes use it, e.g. `["heavy"]`. Leave out = every class |
| `height` | Scale the model to this height in metres (troopers: 1.85) |
| `facing` | Which way the model faces in its file: `+z` (most), `-z`, `+x`, `-x` |
| `clips` | Only if your clip names differ from the game's: `{ "run": "Sprint_Loop" }` |
| `runSpeed` | Speed (m/s) at which the run clip looks right; default 9 |
| `flames` | Jet flame spots `[[x, y, z, radius, length, tilt], …]`; default fits the built-in trooper |
| `classScale` | Size per class, e.g. `{ "heavy": 1.1, "scout": 0.95 }` |
| `teamMaterials` / `glowMaterials` | Material names to treat as team colour / glow; default any name containing `team` / `glow` |
| `outline`, `outlinePx` | `false` to skip the ink outline; outline width in pixels (default 2) |
| `disabled` | `true` keeps the entry but doesn't load it |

## Animation names the game uses

`idle`, `run`, `back`, `strafe`, `ski`, `jet`, `fall`, `land`, `fire`, `throw`,
`deploy`, `death`, `victory`. Missing ones are covered sensibly (no `ski` → `idle`,
no `jet` → `fall`…). The Asset Lab renames clips to these for you.

## Budgets (phone-friendly)

- Trooper: about 4,000–8,000 triangles, one skeleton of roughly 20–30 bones,
  one texture of 256–512 px or vertex colours, under ~400 KB per GLB.
- Weapon: under ~2,000 triangles. Prop: under ~3,000.

# Story art and voices

The comic panels and portraits are drawn in code, so nothing here is needed. To
use your own pictures, put them in `assets/story/` and list them in
`assets/story/list.json`:

```json
{ "portraits": { "Varga": "varga.png" }, "panels": { "intro-0": "intro-0.jpg" } }
```

- Portraits (square, 256 px is plenty): `You`, `Varga`, `Wren`, `Bram`, `Moth`, `Halley`, `Tarn`, `Kase`, `Sela`.
- Panels (wide, about 1600 x 600): `intro-0` to `intro-5`, `light-0` to `light-3`, `dusk-0` to `dusk-2`, `candle-0` to `candle-2`, `ending-0` to `ending-5`.
- Voices: see `assets/voice/README.md`.
