# How the Surgery Sim Works · 模拟手术原理

This document explains how the prototype in `storyboard_mock/` works inside: what each part does, how a click on the patient becomes a finished step, and where to change things.

For setup and running, see [README.md](README.md).

---

## 1. The big picture

The app has three layers:

```
┌──────────────────────────────────────────────────────────────┐
│  UI (HTML overlay)        src/ui, src/vitals                  │
│  Briefing · step prompt · vitals monitor · toolbar · results  │
└───────────────▲──────────────────────────────────────────────┘
                │ reads state
┌───────────────┴──────────────────────────────────────────────┐
│  Game state (Zustand store)   src/procedure/store.ts          │
│  phase · current step · tool · score · mistakes · vitals      │
│        ▲ updateMetrics()   ▲ mistake()   ▲ selectTool()        │
└────────┼───────────────────┼──────────────┼──────────────────┘
         │                   │              │
┌────────┴───────────────────┴──────────────┴──────────────────┐
│  3D scene (React Three Fiber)   src/scene, src/patient, ...   │
│  Room · table · instrument tray · patient · skin · cursor     │
└──────────────────────────────────────────────────────────────┘
```

- The **3D scene** handles the mouse: what you click and drag on.
- The **store** is the single source of truth for game state. The scene reports what happened to it, and it decides what that means.
- The **UI** reads the store and shows it.

The procedure itself (the order of steps, which tool each needs and when each is done) is **plain data** in `src/procedure/steps.ts`. That's the file to read first.

---

## 2. Screens

`src/App.tsx` shows one of three screens, based on `phase` in the store:

| `phase` | Shown | How you get there |
|---|---|---|
| `hospital` | `HospitalWorld` (walkable hospital) | App start, or **Back to hospital** on results |
| `surgery` | `HUD` over the 3D operating view | **Begin surgery** in the briefing at the operating table, or **Operate again**; both call `start()` |
| `results` | `Results` (grade card) | Last step done (`success`) or blood loss ≥ 800 ml (`failed`) |

`HospitalWorld` stays mounted the whole time. During surgery it is hidden and the engine is paused (`pause()`, `setInputEnabled(false)`), so walking back in is instant and keeps your position. The R3F `<Canvas>` with `ORScene` is mounted only during surgery and results.

### The hospital (`src/hospital/`)

The hospital does **not** use React Three Fiber. It uses the team's shared environment engine, `../background/src/index.js` (`createOfficeEnvironment`, see `background/README.md`), the same plain-Three.js engine as the CareerSim office. That gives player movement, collision, the follow camera, `E` hotspots, NPC name tags and the controls guide. We only supply data:

| File | Role |
|---|---|
| `layout.ts` | The floor plan in the engine's layout format: walls with doors and windows, floor zones, objects with `interactions`, NPCs and spawn points. Enclosed rooms off a corridor: Ward 3A (4 beds), the supply room, the **scrub room** and **Operating Theatre 1**. The theatre has no corridor door and no windows; you can only enter it through the scrub room. The lobby (reception, waiting areas, entrance) is open, as lobbies are. `DOORS` lists the sliding doors, and wall openings are generated from it. |
| `doors.ts` | Sliding door leaves that open when you come near, and the hospital wall finish (a teal wipe-clean band and bumper rail, so walls stand out from the floor). It also adds waist-high cut-away walls: the engine hides any wall between the camera and the player, and these keep a hidden wall visible as a half-height section, so rooms still look enclosed. |
| `assets.ts` | `hospitalAssets`: asset registry. The Hi3D operating table plus fitting rules. `hospitalPlaceholders`: procedural builders for props that have no model yet: beds with blankets, ECG monitors, IV stands, curtains, scrub sinks, back table, steel cabinets, suction, X-ray viewer, signs… (The Hi3D building and hybrid-OR-suite models are whole buildings and rooms, so they aren't placed inside the hospital.) |
| `characters.ts` | Real people. It loads the character team's VRM models and their VRMA animation clips (`public/models/animations/`, from `ai/objects/*/animations` on `feat/ai-characters`) and retargets the clips onto each skeleton, with no extra libraries. `Person` blends Idle ↔ Walk ↔ Walk_Fast from each person's ground speed (smoothed, with hysteresis) and plays Talk/Nod gestures in dialogs. Staff wear scrubs: an inflated copy of the body mesh kept only over the torso, upper arms and legs, skinned to the same skeleton. Theatre staff (and you, once scrubbed) wear a cap and mask. |
| `patients.ts` | Loads the character team's VRM files (`public/models/characters/*.vrm`, from the `feat/ai-characters` branch) and poses their humanoid skeleton: arms down, feet relaxed, rotated to lie on the back under the bed's blanket, or on the operating table under a sterile drape. |
| `script.ts` | Who says what (`dialogFor(id, progress)`), the cast (`STAFF`, `PLAYER`: which model plays whom, in which scrubs), Nurse Ravi's ward round, the scrub steps and the three objectives. |
| `HospitalWorld.tsx` | Creates the engine and, once it's ready, recolours it in clinical colours and adds the patients and the visitor. It routes `onInteract` events to dialogs, the scrub sequence or the case briefing. |

**The day-one flow:** talk to **Nurse Aina** at the nurse station (`checkedIn`), then go through the corridor door into the **Scrub Room** and wash at the sink (`scrubbed`). Then go through the double doors into **OT 1** and press `E` at the **operating table**. That opens the `Briefing` and **Begin surgery** calls `start()`. Before you scrub, the table only gives Dr. Farah's warning. Progress lives in the store as `hospital: { checkedIn, scrubbed, operations }`, and `finish()` increments `operations` on success.

**Engine change:** to add custom placeholder props without editing the engine, `background/src` gained one optional option, `placeholderBuilders: { [assetType]: (group, materials) => void }`. It is additive and doesn't change the office.

**Adding a model later:** run `npm run assets` to put the optimized `.glb` (Meshopt, which is what the engine's loader supports) in `public/models/`, then give that asset entry in `assets.ts` a `file`. The placeholder builder is used only while the file is missing or fails to load.

`App.tsx` also does two other things:
- During surgery it runs the **vitals simulation** 10 times a second by calling `tickVitals(0.1)`.
- It handles the **keyboard**: `1`–`7` pick a tool, `Esc` puts it down, `H` turns hints on or off and `M` mutes.

---

## 3. The procedure as data (`steps.ts`)

Each step is an object:

```ts
{
  id: 'incision',
  title: 'Make the incision', titleZh: '切开',
  tool: 'scalpel',                         // the instrument this step needs
  instruction: 'Cut slowly along ...',     // text in the step panel
  check:    (m) => m.coverage >= 0.92,     // is the step finished?
  progress: (m) => m.coverage / 0.92,      // 0..1 for the progress bar
  onComplete: { bleedRate: 3 },            // what changes when it finishes
}
```

`m` is the step's **metrics**: a few numbers the interaction code reports, all reset to zero at the start of each step.

| Metric | Used by |
|---|---|
| `coverage` (0–1) | Scrub, mark, incision |
| `injections` | Anesthesia |
| `removed` | Remove cyst |
| `stitched` | Suture |
| `bandaged` | Bandage |

The 7 steps and their effects:

| # | Step | Tool | Done when | On complete |
|---|---|---|---|---|
| 1 | 消毒 Disinfect | Iodine sponge | 85% of the area scrubbed | — |
| 2 | 标记切口 Mark | Skin marker | 90% of the guide line traced | — |
| 3 | 局部麻醉 Anesthesia | Syringe | All 4 points injected | `anesthetized: true` (heart rate calms down) |
| 4 | 切开 Incision | Scalpel | 92% of the line cut | `bleedRate: 3` (wound bleeds 3 ml/s) |
| 5 | 摘除囊肿 Remove cyst | Forceps | Cyst lifted out | — |
| 6 | 缝合 Suture | Needle holder | All 5 stitches placed in order | `bleedRate: 0` (bleeding stops) |
| 7 | 包扎 Bandage | Gauze | Gauze placed on the wound | Surgery ends with `success` |

---

## 4. The loop: from a mouse drag to the next step

This is how one step completes, using the incision as the example:

```
mouse drag on the skin
   │
   ▼
Patient.tsx  onPointerDown / onPointerMove
   │  1. Is a tool held, and is it the right one for this step?
   │     If not: store.mistake('Wrong instrument…', 5)
   │  2. Convert the hit point to site coordinates (meters)
   │  3. Measure: how much of the guide is covered, how far off the line, how fast?
   │  4. Update the skin drawing and redraw the texture
   │  5. store.updateMetrics({ coverage })
   ▼
store.updateMetrics()
   │  merge the metrics, then run STEPS[current].check(metrics)
   │  ├─ false → save the metrics (the progress bar moves)
   │  └─ true  → success sound, apply onComplete, reset metrics,
   │             stepIndex + 1, show a "✓ done" toast
   │             (or finish('success') after the last step)
   ▼
React re-renders
   HUD shows the next step · tray glows on the next tool · skin redraws for the new step
```

Mistakes go through the same store in a separate call: `mistake(text, penalty, bloodLoss)`. It subtracts the penalty from the score, adds the blood loss, plays the error sound and shows a red toast.

---

## 5. The patient and the skin (`src/patient/`)

### Coordinates (`site.ts`)

- Units are **meters**. The patient lies along the **X axis** with the head at +X. The table top is at `y = 0.9`.
- The **surgical site** is a flat 40 × 26 cm patch on the abdomen. It's the only part of the patient you interact with.
- Positions on the site use their own 2D system, `P = { x, y }`: meters from the centre of the patch.

`site.ts` defines all the fixed geometry:

| Constant | What it is |
|---|---|
| `GUIDE` | The planned incision, a 16 cm line through the cyst |
| `GUIDE_SAMPLES` | 25 points along that line, used to measure coverage |
| `ANESTHESIA_POINTS` | 4 injection points |
| `SUTURE_POINTS` | 5 stitch points along the line |
| `SCRUB_AREA` | The rectangle to disinfect, split into a grid of 2 cm cells |

It also has the conversions between the three coordinate systems:

```
mouse hit (UV 0..1) ──toSite()──▶ site meters ──toPx()──▶ skin canvas pixels
                                       └──siteToWorld()──▶ 3D world (for blood drops)
```

### The skin is a drawing (`skin.ts`)

The skin isn't a sculpted 3D mesh. It's a flat plane with a **2D canvas as its texture** (1024 × 666 px).

Everything that happens to the skin is stored in a `SkinState` object: iodine dabs, marker strokes, injection points, cut strokes, whether the wound is open, the stitch count and the bandage.

After every change, `drawSkin()` repaints the **whole** canvas from that state, in this order:

1. Skin colour and the cyst bump
2. Iodine
3. Hint overlays for the current step (dashed box, dotted guide line, blue target circles)
4. Marker lines
5. Injection marks
6. The cut, the open wound or the closed wound
7. Stitches
8. The bandage

Because it always redraws from state, nothing can get out of sync. It's also cheap: one 2D canvas repaint per mouse move.

### The cyst

During step 5 a small 3D sphere (`Cyst` in `Patient.tsx`) appears in the open wound. Clicking it with forceps plays a 0.6-second "lift out" animation, then reports `removed: true`.

---

## 6. How each step is measured

All tuning values are constants at the top of `Patient.tsx`. Change them to make the game easier or harder.

| Step | Input | How it's measured | Mistakes |
|---|---|---|---|
| Disinfect | Drag | Each sponge dab (2.5 cm radius) marks the grid cells it touches. Coverage = cells marked ÷ all cells. | — |
| Mark | Drag | A guide sample counts as hit when a stroke passes within **8 mm** (`HIT_TOL`). Coverage = hit samples ÷ 25. | More than **14 mm** off the line: −2 (once per stroke) |
| Anesthesia | Click | A click within **12 mm** (`CLICK_TOL`) of an injection point counts. Any order is fine. | — |
| Incision | Drag | Same coverage rule as marking. | More than **10 mm** off the line: −8 and +60 ml blood. Faster than **0.35 m/s** (measured every 80 ms): −5 and +30 ml. Each counts once per stroke. |
| Remove | Click on the cyst | Must be forceps. | Wrong tool: −5 and +20 ml |
| Suture | Click | Must click the **next** stitch point (left to right) within 12 mm. | Clicking a later point first: −3 |
| Bandage | Click | Within 6 cm of the wound centre. | — |
| Any step | Any | Must use the step's tool. | Wrong tool: −5 |

**A drag belongs to the step it started in.** If a step completes in the middle of a drag (for example, the scrub reaches 85%), the rest of that drag is ignored. Otherwise it would spill into the next step as stray marker lines.

**While dragging on the skin, camera rotation is switched off.** It comes back on when you release the mouse.

---

## 7. Vitals (`store.ts` → `tickVitals`, `vitals/Monitor.tsx`)

Ten times a second, the store:

1. Adds `bleedRate × time` to blood loss (3 ml/s while the wound is open).
2. Works out **target** vitals:
   ```
   stress = 18 if not yet anesthetized, else 0
   shock  = max(0, bloodLoss − 150)

   HR   = 74  + stress       + shock × 0.12
   SYS  = 118 + stress × 0.9 − shock × 0.07
   DIA  = 76  + stress × 0.5 − shock × 0.04
   SpO₂ = 98  − max(0, bloodLoss − 400) × 0.02
   ```
3. Moves each value **smoothly** toward its target, so the numbers drift rather than jump.
4. Ends the surgery as `failed` if blood loss reaches **800 ml** (`FATAL_BLOOD_LOSS`).

**The monitor:**
- The ECG line is drawn on a small canvas. Each heartbeat is a sum of bell curves shaped like the P, QRS and T waves, and the beat speed follows the current heart rate.
- On every R peak it plays a beep, which is higher-pitched when an alarm is on.
- A value turns red and blinks at **HR > 120** or **SpO₂ < 92%**.

---

## 8. Score and grade (`ui/Screens.tsx`)

```
technique score = 100 − all mistake penalties
time penalty    = 1 point per 10 s beyond 2:30
blood penalty   = blood loss ÷ 25
final           = technique − time penalty − blood penalty
```

| Grade | Condition |
|---|---|
| **S** | final ≥ 90 |
| **A** | final ≥ 75 |
| **B** | final ≥ 60 |
| **C** | below 60 |
| **F** | patient lost (blood loss reached 800 ml) |

---

## 9. The 3D scene (`src/scene`, `src/tools`, `src/fx`)

`ORScene.tsx` puts the room together. The room itself is `OperatingRoom.tsx`:

- **Shell:** an 8 × 10.6 m room, 3.05 m high, with procedural textures (`textures.ts`): vinyl floor, wall panels with a bump rail, and ceiling tiles with light panels.
- **Fixtures:** double doors with portholes and an "in use" light, glass-front supply cabinets, an X-ray light box, a wall clock and a sterile-area sign.
- **Hi3D hybrid-OR suite** (`or-suite.glb`) in the back half of the room: ceiling-mounted C-arm, equipment booms, a second draped bed and a scrubbed-in team.
- **Reflections:** a procedural environment map (`RoomReflections`), so steel and glass look metallic.
- **Patient:** a rounded drape with side panels hanging over the real operating table, plus an anesthesia screen at the head.

`ORScene.tsx` also contains:

- **Lights:** ambient + hemisphere + a fill light, plus the **surgical light**, a shadow-casting spotlight aimed at the patient.
- **Objects:**
  - Room, table and IV stand (scenery).
  - **Instrument tray:** click a tool to pick it up. The current tool glows green, and the tool the step needs pulses blue when hints are on.
  - **Patient:** re-created on every new run (`key={runId}`), which resets the skin.
- **Camera:** `OrbitControls` rotates and zooms around the patient. It's limited so you can't go under the table.

**Tool cursor (`ToolCursor.tsx`).** Every frame, it casts a ray from the mouse into the scene and places the held tool's tip where the ray hits.

**Layers.** The cursor and the blood drops are put on a separate render layer (`FX_LAYER`). They're still drawn, but mouse picking ignores them, so the tool under your mouse never blocks your clicks on the skin.

**Blood (`BloodFX.tsx`).**
- `blood.spawn(position, count)` throws droplets up from a point.
- Gravity pulls them down, they flatten when they land on the skin, and they fade after 5–8 seconds.
- All drops share one instanced mesh (maximum 400), so they're cheap to draw.

**Sound (`fx/audio.ts`).** All sounds are made with the Web Audio API in code: heartbeat, click, success and error. There are no audio files to manage.

---

## 10. 3D models (`src/assets`)

Hi3D files are one dense mesh with one baked colour texture, **no normals**, and glTF's default metallic = 1. Loaded as-is they render nearly black and are slow. `Model.tsx` replaces each material:

- `shading: 'lit'`: computes normals and uses a non-metal standard material, so the model takes light and shadows.
- `shading: 'baked'`: an unlit material showing the texture exactly as generated (used for the hospital exterior).


Every object is wrapped in `<Model id="...">placeholder</Model>`.

- If its entry in `manifest.ts` has a `url`, the `.glb` model is loaded.
- Otherwise, or if loading fails, the placeholder shapes are shown.

When a model loads, `Model.tsx` automatically:
1. Applies `rotation`, then scales it so its **largest side equals `size`**, or its **height equals `height`** (in meters). Hi3D exports come in arbitrary scales.
2. Centres it and puts its **lowest point at y = 0**. For tools, that means the tip.
3. Turns on shadows.

`scripts/optimize-assets.mjs` (`npm run assets`) simplifies and compresses every `.glb` in `3d_assets/` and `ai/` (Draco geometry, WebP textures at 2048 px) into `public/models/`. Its `CONFIG` list gives files short names and a simplify ratio; the three Hi3D files went from 9–45 MB to 0.3–0.6 MB each.

---

## 11. Common changes

| I want to… | Change |
|---|---|
| Make cutting easier | Raise `CUT_STRAY` / `CUT_MAX_SPEED` in `Patient.tsx` |
| Make bleeding more dangerous | Raise `bleedRate` in `steps.ts`, or lower `FATAL_BLOOD_LOSS` in `store.ts` |
| Change the incision shape or position | `GUIDE` in `site.ts` (stitch and coverage points follow it) |
| Reword a step | `title` / `instruction` in `steps.ts` |
| Use a real scalpel model | Add the `.glb`, run `npm run assets`, set `url` for `scalpel` in `manifest.ts` |
| Add a new step | 1. Add it to `STEPS` · 2. Add a metric if needed · 3. Handle its `id` in `Patient.tsx` · 4. Draw its visuals in `skin.ts` |
| Add a new instrument | Add it to `ToolId`, `TOOL_ORDER` and `TOOL_LABEL` in `tools.ts` · add a placeholder in `ToolModels.tsx` · add a `manifest.ts` entry |
| Add a whole new procedure | A new step list plus its own site geometry. A procedure picker in the briefing would choose between lists. |

---

## 12. Current limitations

- **The skin is 2D.** Cuts are drawn on a texture, and the wound doesn't really open in 3D. A future version could blend to a pre-opened mesh using morph targets.
- **Placeholder art.** The patient body, instruments, surgical light and IV stand are still simple shapes until Hi3D models are added.
- **Hi3D meshes are approximate.** They are simplified and have baked lighting, so they look soft up close.
- **One procedure, mouse only.** No touch tuning and no VR yet.
- **Not medically accurate.** It's a game, not training material.
