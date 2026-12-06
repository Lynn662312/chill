# CareerSim — Shared 3D Office Environment

The interactive office that every career module runs inside: a modern Kuala Lumpur workplace (fictional **BeliFlow**, Level 18) with reception, open-plan desks, a meeting room, a manager's office and a planning area. You can walk around it, it has collision, and it has **22 interaction points with stable ids**.

**It contains no career logic.** It only reports *"the player used hotspot X"*. Your module decides what that means, for example opening a dialogue, a task or a document.

[Layout](#layout) · [Run it](#run-it) · [Sales module](#sales-module) · [Integrate](#integrate-into-the-app) · [Interaction ids](#interaction-ids) · [API](#api) · [Assets](#assets) · [Editing the layout](#editing-the-layout)

---

## Run it

```bash
cd background
npm install
npm run dev          # → http://127.0.0.1:5180  (office + integration panel)
```

| URL | What it is |
|---|---|
| `/` | The office plus a side panel with a live event log, every hotspot id (with **Go** buttons) and the asset status |
| `/?placeholders` | The same office with every GLB replaced by its procedural placeholder (fallback test) |
| `/?debug` | Shows collision boxes and interaction radii (also toggled with the <kbd>`</kbd> key) |
| `/?spawn=desk&quality=low` | Pick a spawn (`entrance`, `reception`, `desk`, `meetingRoom`, `managerOffice`, `planning`) and a quality level |
| `/sales.html` | **Sales module**, “50 Numbers, 3 Buyers”, the storyboard's Sales Executive day built on this office (`?fresh` starts over, `?speed=N` speeds up the clock) |
| `/asset-viewer.html` | Renders every optimized Hi3D model from four angles, to identify it and check its orientation. `?manifest=models/sales/manifest.json` shows the Blender sales props |

Requires Node 20+ (tested with Node 24).

### Controls

| Input | Action |
|---|---|
| <kbd>W A S D</kbd> / arrow keys | Move (relative to the camera). Hold <kbd>Shift</kbd> to walk faster |
| Drag / mouse wheel | Rotate / zoom the camera |
| Click the floor | Walk to that spot (in a straight line; there is no pathfinding) |
| <kbd>E</kbd> or click a highlighted object | Interact. Clicking a distant object walks there first |
| <kbd>Tab</kbd> | Cycle between objects in reach (for example a desk, its computer and its phone) |
| <kbd>V</kbd> | Overview camera (whole floor, ceiling hidden) |
| <kbd>R</kbd> | Reset position to the spawn point |
| <kbd>H</kbd> | Show or hide the controls guide |

Walls between the camera and the player drop to a low stub automatically, so the view is never blocked.

---

## Sales module

[modules/sales/](modules/sales/) is the first career module. It shows how a module uses the environment: the office files stay unchanged and the module talks to it only through the API below.

- **Play:** `npm run dev`, then open http://127.0.0.1:5180/sales.html (a 20-minute day that saves automatically). Add `?fresh` to start over, or `?speed=10` to run the clock 10 times faster.
- **Story:** follows [STORYLINE.md](../STORYLINE.md) §4: Handbook and passwords, a 50-number directory dialled by hand, Apex Agency for Batch 2, walk-in buyers with patience timers, Boss Tan's callback, Richard's check-in and the 20:00 meeting (carry your laptop, plug in HDMI, pitch).
- **Design doc:** [modules/sales/DESIGN.md](modules/sales/DESIGN.md) covers the timeline, the events (S-01…S-11), the rubric and how Nielsen's heuristics and Norman's principles map to features.
- **Content:** [modules/sales/scenario.js](modules/sales/scenario.js) holds all text, timing, prices and rules as data.
- **Rules and score:** [modules/sales/engine.js](modules/sales/engine.js) is a pure, event-sourced, unit-tested reducer. [modules/sales/talk.js](modules/sales/talk.js) understands what the player says or types, without AI.
- **3D props:** [tools/blender/sales_props.py](tools/blender/sales_props.py) builds the deal bell, brochure stand, coffee samples and contract folder in Blender, saved to `public/models/sales/`.

To add another career, copy this pattern: cast the NPCs with `setNpcInfo`, rename hotspots with `updateInteraction`, add props with `registerAsset` + `addObject`, and route the `interact` event by mission stage.

## Integrate into the app

The module is plain JavaScript (ES modules) on top of `three@0.180`. It works in React, Vue or a plain page.

```js
import { createOfficeEnvironment } from '../background/src/index.js';

const office = createOfficeEnvironment(document.getElementById('stage'), {
  assetBaseUrl: '/office/',   // where `models/optimized/*.glb` is served (see below)
});

// 1) Per-hotspot callbacks: the usual way to attach a career module
office.onInteract('manager', () => openDialogue('manager'));
office.onInteract('computer-1', () => openWorkstationTool());

// 2) Or listen to everything and route by id / type
office.on('interact', (e) => console.log(e.id, e.type, e.source));

await office.ready;   // models loaded, player spawned
```

**Serving the models:** copy `background/public/models/` into the app's `public/office/models/` and set `assetBaseUrl: '/office/'`. Alternatively, point `assetBaseUrl` at wherever `background/dist/` is hosted. Without it, paths resolve relative to the page (`./models/...`).

**While your UI is open** (dialogue, task panel), freeze the player so key presses don't walk them around:

```js
office.onInteract('manager', async () => {
  office.setInputEnabled(false);
  await showManagerDialogue();        // your module
  office.setInputEnabled(true);
  office.setInteractionState('manager', 'done');   // dims its marker
});
```

### React

```jsx
import { useEffect, useRef } from 'react';
import { createOfficeEnvironment } from '../../background/src/index.js';

export function Office({ onInteract }) {
  const ref = useRef(null);
  useEffect(() => {
    const office = createOfficeEnvironment(ref.current, { assetBaseUrl: '/office/', onInteract });
    return () => office.dispose();
  }, []);
  return <div ref={ref} style={{ width: '100%', height: '100vh' }} />;
}
```

To render your own HUD, pass `ui: false` (or `ui: { prompt: false }` and so on) and use the `focus`, `progress` and `ready` events. Types are in [`src/index.d.ts`](src/index.d.ts).

Events are also dispatched on the container as DOM events (`office:interact`, `office:focus`, …), for code that can't hold a reference to `office`.

---

## Interaction ids

These ids are the integration contract. They stay the same when objects move or models are swapped.

| id | type | where |
|---|---|---|
| `reception` | reception | Reception desk, by the entrance |
| `telephone-reception` | telephone | Reception desk |
| `workstation-1` … `workstation-6` | workstation | Open-plan desks. `workstation-1` is the player's desk (`data.assignedToPlayer: true`) |
| `computer-1` | computer | Monitor on workstation 1 |
| `telephone-1` | telephone | Workstation 1 |
| `documents-desk` | document | Workstation 1 |
| `meeting-table` | meeting-table | Meeting room |
| `presentation-screen` | presentation-screen | Meeting room wall screen |
| `documents-meeting` | document | Meeting table |
| `planning-board` | planning-board | Planning area (north wall) |
| `manager` | manager | Manager NPC, manager's office |
| `telephone-manager` | telephone | Manager's desk |
| `documents-manager` | document | Manager's desk |
| `npc-receptionist` | npc | Receptionist |
| `npc-colleague-a` | npc | "Team Lead", by the open-plan desks |
| `npc-colleague-b` | npc | "Colleague", open plan |
| `npc-colleague-c` | npc | "Colleague", planning area |

Each one exposes `id`, `type`, `label`, `position [x,y,z]`, `radius` and `data`. Need another one for your module? Add it to `src/config/layout.js`, or at runtime:

```js
office.addInteraction({ id: 'sales-whiteboard', type: 'planning-board', label: 'Pipeline board',
  position: [4, 1.4, -9.5], radius: 2, onInteract: openPipeline });
```

---

## API

| Method | Purpose |
|---|---|
| `ready` | Promise that resolves once the office is ready: `{ assets, quality, interactions }` |
| `on(event, fn)` / `off` | Events: `ready`, `progress`, `interact`, `focus`, `enter`, `leave`, `reset`, `camera`, `quality`, `error`. `on` returns an unsubscribe function |
| `onInteract(id, fn)` | Callback for one hotspot. Returns an unsubscribe function |
| `listInteractions()` / `getInteraction(id)` | Read the hotspots |
| `addInteraction(def)` / `removeInteraction(id)` | Add or remove hotspots at runtime |
| `setInteractionEnabled(id, bool)` | Hide or disable a hotspot (for example, before the mission unlocks it) |
| `setInteractionState(id, 'default'｜'active'｜'done'｜'hidden')` | Marker emphasis, for objectives. An `active` marker is larger, pulses, and can be seen from anywhere |
| `updateInteraction(id, { label, prompt, radius, priority, data })` | Rename a hotspot for your module (e.g. “Computer” → “CRM”) |
| `triggerInteraction(id)` | Fire a hotspot from code (for 2D task-list fallbacks) |
| `walkTo(id｜[x,z], { interact })` | Walk the player to a hotspot (A* pathfinding around furniture and walls), optionally using it on arrival |
| `teleport(spawnName｜[x,z], rotY?)` / `resetPlayer()` | Move the player |
| `setInputEnabled(bool)` | Freeze movement and interaction while your UI is open |
| `setCameraMode('follow'｜'overview')` | Switch cameras |
| `setNpcModel(id, object3D)` / `addNpc(def)` / `removeNpc(id)` / `getNpc(id)` | Swap in the character team's models (feet at y = 0, facing +Z) |
| `setNpcInfo(id, { name, role })` | Recast an NPC (name tag and hotspot label) |
| `moveNpc(id, [[x,z], …], { speed, rotationY })` / `placeNpc(id, [x,z], rotY?)` | Walk an NPC along waypoints (returns a Promise) or place it instantly |
| `registerAsset(id, entry)` / `addObject({ id, asset, position, rotationY, interactions })` / `removeObject(id)` | Add a module's own props at runtime, with the same GLB-or-placeholder fallback |
| `setPlayerModel(object3D)` | Replace the player avatar |
| `setSurface(objectId, 'screen'｜'board', canvas｜img｜texture)` | Show your content on the presentation screen or planning board, e.g. `setSurface('presentation-screen', 'screen', myCanvas)` |
| `getObject(objectId)` | The placed `THREE.Object3D` (ids from `layout.js`) |
| `getAssetReport()` | Which assets are GLB and which are placeholders, with the reason |
| `getStats()` / `setDebug(bool)` | Performance numbers; collider overlay |
| `pause()` / `resume()` / `dispose()` | Lifecycle |

---

## Assets

Source models stay untouched in the root `3d_assets/` folder. They are 15–155 MB each, about 2 million triangles, with 8K textures: far too heavy for a laptop. `npm run optimize-assets` makes lightweight copies in `public/models/optimized/` (4.8 MB total), using texture-aware mesh decimation and 512–1024 px textures.

Each model was **identified by rendering it**, not from its file name (the names are only Hi3D timestamps):

| Source file | What it actually is | Used as (`src/config/assets.js`) | Optimized |
|---|---|---|---|
| `Hi3D-2026-12-05.glb` | One workstation: desk, 2 monitors, partition, pedestal, mesh chair | `workstation`: 6 open-plan desks | 1.99 M → 38 k tris, 1.4 MB |
| `Hi3D-2026-12-05 (1).glb` | Row of 3 cubicle desks with chairs | `workstationRow`: team desks by the west windows | 1.98 M → 59 k tris, 2.1 MB |
| `Hi3D-2026-12-05 (4).glb` | Ergonomic mesh office chair | `officeChair`: meeting, manager and reception chairs (12×) | 655 k → 8 k tris, 0.2 MB |
| `Hi3D-2026-12-05 (3).glb` | Cluttered L-desk with **floating grey shard artefacts** | `clutteredDesk`: **disabled** (`enabled: false`) | 1.98 M → 29 k tris, 1.1 MB |

Everything else (reception desk, meeting table, screen, planning board, phones, documents, sofa, plants, pantry, printer…) is a **procedural placeholder** until a model exists.

### Replacing or adding a model (no code changes)

1. Put the `.glb` in root `3d_assets/`.
2. `npm run optimize-assets`. This processes only new or changed files. Set per-file triangle and texture budgets in `tools/optimize.config.json`.
3. Open `/asset-viewer.html` to see what it is and which way it faces.
4. In `src/config/assets.js`, set `file`, `fit` (e.g. `{ height: 0.75 }`) and `rotationY`, so the model's front faces +Z. Adjust `collider` if needed.

If a model fails to load, the office logs a warning and uses the placeholder, so it never breaks.

---

## Editing the layout

Everything spatial is data in [`src/config/layout.js`](src/config/layout.js): room size, walls and openings, floor finishes, objects, NPCs, spawn points and hotspots. Units are metres; +Z is south (towards the entrance); `rotationY` is in degrees. Interaction `offset`s are local to their object, so they move with it. `npm test` validates the config: unique ids, positions inside the room, referenced assets exist, and every required interaction type is present.

<a id="layout"></a>
```
                         NORTH (windows, city view)
 z=-10 ┌───────────────┬───────────────────┬──────────────┐
       │ MEETING ROOM  │  PLANNING AREA    │  MANAGER     │
       │ screen  table │  board  printer   │  OFFICE      │
 z=-3.5├──glass─door───┘                   └─door─glass───┤
  WEST │ team                                             │ EAST
       │ desk   OPEN-PLAN WORKSTATIONS 1–6     ┌─logo─┐   │
       │ row                                   │RECEPT│   │
       │        PANTRY                         └──────┘   │
 z=10  └──────────────────────────────────────[ENTRANCE]──┘   x: -14 … 14
```

---

## Performance (laptops without a dedicated GPU)

- **Quality auto-detect:** integrated GPUs get `medium` (pixel ratio ≤ 1.25, 1024 px shadows); software rendering gets `low` (no shadows). If the frame rate drops below about 28 fps, resolution steps down automatically.
- **Static shadows:** rendered once, not every frame. Call `refreshShadows()` after moving furniture.
- **Shared geometry:** repeated models are clones that share geometry and textures. Box-built placeholders and walls are merged per material.
- **Lights:** ceiling panels are emissive and instanced (no real-time light each). The scene uses one directional light, one hemisphere light and a pre-filtered environment map.
- **Picking:** clicks hit invisible proxy boxes, never the dense GLBs.
- **Collision:** simple 2D footprints, not a physics engine.
- **Measured:** about 380 k triangles, about 260 draw calls and 23 textures for the whole floor in overview.

## Tests

```bash
npm test                 # config, collision/pathfinding and sales engine unit tests (Node)
npm run dev              # then, in a second terminal:
npm run test:browser     # 18 end-to-end checks in headless Chromium
npm run test:sales       # full sales mission playthrough through the real UI (add -- --shots)
```

The browser test covers: GLBs load, all 10 interaction types exist, WASD movement, wall, desk and glass collision, door passage, E key, Tab cycling, click-to-walk-and-interact, `walkTo`, input lock, reset, runtime hotspots, placeholder fallback, the triangle and draw-call budget, and no page errors.

## Folder structure

```
background/
  index.html, src/demo/     standalone test harness (not part of the API)
  asset-viewer.html         model inspector
  src/index.js              createOfficeEnvironment(): public API
  src/index.d.ts            TypeScript declarations
  src/config/assets.js      asset registry (model → purpose, scale, collider)
  src/config/layout.js      floor plan, objects, NPCs, spawns, hotspots
  src/world/                architecture, placeholders, asset loader, collision,
                            interactions, player/camera, people, static merging
  src/ui/hud.js             loading screen, prompt, controls guide, toolbar
  public/models/optimized/  optimized GLBs + manifest.json
  tools/                    optimize-assets, asset viewer, screenshots, smoke test
  tests/                    node unit tests
  sales.html, modules/sales/  sales career module (scenario, engine, world, UI, DESIGN.md)
  public/models/sales/      Blender-made sales props + manifest.json
  tools/blender/            Blender scripts that generate module props
```

## Known limitations

- Click-to-move uses grid A* on the 2D collision boxes. NPC walks use hand-placed waypoints.
- The Hi3D workstation has a small crumpled-grey artefact at one end, and the decimated desk row looks rough up close. Both are fine at normal camera distance; regenerate them in Hi3D for hero shots.
- `Hi3D-2026-12-05 (3).glb` stays disabled until it is regenerated without the floating shards.
- NPCs and the player are placeholder figures until the character team supplies models (`setNpcModel` / `setPlayerModel`).
