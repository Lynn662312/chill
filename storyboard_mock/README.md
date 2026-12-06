# Surgery Sim · 模拟手术 (storyboard_mock)

3D surgery simulator prototype: **cyst excision (表皮囊肿切除术)** in 7 steps.
React Three Fiber + Three.js + Zustand, built with Vite.

**First page: a walkable hospital** (Seri Medika Hospital, Surgical Wing). It is built on the team's shared plain-Three.js
environment engine in `../background` (`createOfficeEnvironment`, the same engine as the CareerSim office). Enclosed rooms open off a
corridor through sliding doors: Ward 3A with patients lying in their beds (the character team's VRM models), the supply room, and the scrub
room, which is the only way into Operating Theatre 1. Reception and the waiting areas are in the lobby. Talk to Nurse Aina, scrub in,
then go into the theatre and step up to the operating table to start the surgery. After the results screen,
**Back to hospital** returns you to the hospital.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build into dist/
```

**Developer camera:** add `?free` to the URL to orbit the whole room, or `?cam=x,y,z&look=x,y,z` to start from an exact viewpoint
(e.g. `http://localhost:5173/?cam=3.6,2.6,2.8&look=-1,0.8,-3` for an overview of the operating room).

**Hospital controls:** `W A S D` walk · click the floor to walk there · drag to look · `E` (or click) to talk or interact · `V` overview.
Add `?debug` to expose the engine as `window.hospitalEnv` (`teleport([x,z], rotY)`, `triggerInteraction(id)`, `getAssetReport()`).

**Surgery controls:** pick instruments from the tray or press `1`–`7` · `Esc` puts the tool down ·
drag on the patient to use the tool · drag elsewhere to orbit, scroll to zoom · `H` hints · `M` sound.

## How it fits together

| Folder | What lives there |
|---|---|
| `src/hospital/` | The walkable first page. `layout.ts`: walls, rooms, doors, objects, NPCs and spawns as data (the engine's layout format). `doors.ts`: sliding doors and half-height cut-away walls. `assets.ts`: asset registry (Hi3D GLBs) plus procedural props (beds, monitors, IV stands, curtains, sinks…). `characters.ts`: animated VRM people (VRMA walk/idle/talk clips retargeted, scrubs, caps and masks). `patients.ts`: poses patients lying in bed or on the table. `script.ts`: dialog lines and objectives. `HospitalWorld.tsx`: creates the engine and handles interactions, dialogs, the scrub sequence and the briefing. |
| `src/procedure/` | `steps.ts` is the procedure as data (tool, instruction, success check, effects). `store.ts` is game state: current step, score, mistakes, vitals simulation. |
| `src/patient/` | `site.ts`: geometry of the surgical site (guide line, stitch points…). `skin.ts`: draws the skin texture (iodine, marks, cut, stitches). `Patient.tsx`: pointer interaction for every step. |
| `src/scene/` | `OperatingRoom` (room shell, doors, cabinets, Hi3D OR suite), table, surgical light, IV stand, instrument tray. |
| `src/tools/` | Instrument placeholders + the 3D cursor that follows the pointer. |
| `src/vitals/` | ECG / HR / NIBP / SpO₂ monitor. |
| `src/fx/` | Blood droplets, synthesized sounds. |
| `src/ui/` | HUD, case briefing, results screen. |
| `src/assets/` | `manifest.ts` maps each object to a `.glb` (or placeholder); `Model.tsx` loads and auto-scales it. |

**The procedure loop:** interactions in `Patient.tsx` report progress with `updateMetrics()`. The store runs the
current step's `check()` and advances when it passes. Mistakes call `mistake(text, penalty, bloodLoss)`, which feeds the vitals.

## Swapping in real 3D models (Hi3D)

Models in use now:

| Model (`public/models/`) | From `3d_assets/` | Used as |
|---|---|---|
| `operating-table.glb` | Realistic 3D Operating Table | The table under the patient |
| `or-suite.glb` | Untitled 2026-12-06 (hybrid OR: C-arm, booms, team) | Equipment in the back of the close-up surgery view (not in the walkable hospital) |
| `hospital-building.glb` | Realistic Modern Hospital Building | Not used (it's a whole building, so it doesn't belong inside the hospital) |

To add or replace one:

1. Generate one object per prompt in Hi3D and save the `.glb` in `../3d_assets/` (patient/people go in `../ai/`).
2. Optional: add it to `CONFIG` in `scripts/optimize-assets.mjs` to give it a short name and a simplify ratio
   (Hi3D meshes have 0.4M–2M triangles; keep about 10–25%).
3. `npm run assets` writes optimized copies (simplified, Draco + WebP) to `public/models/` (`npm run assets -- table` does matching files only).
4. Set the `url` in `src/assets/manifest.ts`, e.g. `scalpel: { url: '/models/scalpel.glb', size: 0.15 }`.
   - Fit by `size` (largest side, meters) or `height`; `rotation` turns it before fitting.
   - `shading: 'lit'` reacts to the scene lights (Hi3D files have no normals, so they are computed);
     `'baked'` shows the texture unlit, as generated.
   - For tools, the **tip should be the lowest point**. If a file fails to load, the placeholder stays.

## Adding a procedure

Write a new `Step[]` like `STEPS` in `steps.ts`, add site geometry in `site.ts`, add drawing in `skin.ts`,
and handle the new step ids in `Patient.tsx`. Ideas for next steps: retraction, clamping vessels (止血), a procedure select menu,
difficulty levels, VR with `@react-three/xr`.

*A game, not medical training.*

For a walkthrough of how it all works inside, see [HOW_IT_WORKS.md](HOW_IT_WORKS.md).
