# CareerSim — remaining asset checklist

**Audit date:** 6 December 2026

**Basis:** current source code, asset registries, model manifests and GLB metadata in this repository.  
**Active game:** the storyboard career chooser runs Sales in the shared office and Product Analyst in the Product Manager studio. See the [current asset checklist](#8-integrated-game-asset-checklist) for delivered and pending items. The inventories below also describe the standalone design tools.

## 1. Original standalone environment inventory

Sections 1 through 6 describe the original standalone art inventory from 5 December. Section 8 records the current playable React game. The main desks, office chair, conference furniture and exterior building already exist. The list below covers additions for the **current PM background**.

1. **One finished player character**, rigged for idle and walking.
2. **A lounge furniture set:** sofa, coffee table and an optional armchair.
3. **An indoor plant set:** two or three reusable shapes, including a floor plant.
4. **A detailed planning-board frame**, with a separate editable board surface.
5. **A small coffee-point set:** counter, coffee machine and mugs.

These replace the most visible procedural shapes. There is **no missing external asset that must be purchased or generated just to keep the current PM scene working**. Its architecture, avatar and decorative props already render from code.

For the wider application, the largest additional gaps are **finished NPC characters, animation clips, an interactive desk telephone, and independent laptop/monitor models with editable screens**.

### Priority key

| Priority | Meaning |
|---|---|
| **P0 — reuse/integrate** | Use or adapt an asset that already exists before requesting a replacement. |
| **P1 — PM background next** | Recommended additions for the current immersive PM scene. These improve quality; they are not startup blockers. |
| **P2 — shared office / interactions** | Needed for a more finished shared office, Sales experience or adopted storyboard interactions. |
| **P3 — optional polish** | Decoration, sound or animation refinements after the environment is coherent. |

## 2. Existing assets — do not generate duplicates

### Supplied Hi3D models

There are **seven source GLBs** in [`3d_assets/`](../3d_assets/). The PM scene loads four selected derivatives; the shared office uses a different registry.

| Existing source file | What we have | Current use / next action |
|---|---|---|
| `Hi3D_Untitled_allparts_20261205_191207.glb` | Clean desk with dual monitors, laptop, keyboard/mouse and small accessories | **PM:** main workstation plus three team desks. **Integrated Sales:** player and team workstations. The standalone shared-office demo still shows the older set. |
| `Hi3D_Modern Conference Table Set 3D Model_allparts_20261205_192425.glb` | Conference table with upholstered chairs | **PM:** meeting and collaboration areas. **Integrated Sales:** meeting room. The standalone demo uses a procedural meeting table. |
| `Hi3D_Modern Office Building 3D Miniature Model_allparts_20261205_184735.glb` | Exterior office building with surrounding base | **PM:** courtyard view through the windows. A second building is unnecessary for the current background. |
| `Hi3D-2026-12-05 (4).glb` | Ergonomic office chair | Used by both office implementations. Reuse for desk/visitor seating where the style fits. |
| `Hi3D-2026-12-05.glb` | Older workstation with desk, monitors, partition and chair | Still used for six shared-office workstations. Superseded in PM by the cleaner desk. |
| `Hi3D-2026-12-05 (1).glb` | Older row of three workstations and chairs | Still used in the shared office. The clean desk can be instanced instead of generating another row. |
| `Hi3D-2026-12-05 (3).glb` | Cluttered L-shaped desk with scan artifacts | Disabled in the shared registry. A cropped derivative exists, but the active PM scene does not load it. Reuse the clean desk unless a distinct executive desk is necessary. |

**Important limitation:** metadata inspection found **one mesh, one material, no skin and no animation clips in each of these seven source GLBs**. Their scene nodes are generic (`world`, `geometry_0`). They are useful static scenery, but do not expose a separate laptop, monitor screen, handset, chair or door by name. Extraction, mesh editing or an added display plane is required before those parts can act independently.

For example, the laptop visible on the clean desk is **not already a portable laptop asset**. Likewise, putting a complete conference set over the shared office's existing meeting chairs would duplicate seating. Adapt the placement and collision layout together, or separate the table from its chairs first.

Evidence: [PM asset list](../background/product-manager/src/layout.js), [shared asset registry](../background/src/config/assets.js), [shared placements](../background/src/config/layout.js), [PM runtime manifest](../background/public/models/workplace/manifest.json), [shared runtime manifest](../background/public/models/optimized/manifest.json).

### Sales props already created in Blender

These four assets already exist under [`background/public/models/sales/`](../background/public/models/sales/) and are referenced by the Sales world. They do not need new Hi3D versions just to complete the current scenario.

| Existing asset | Purpose |
|---|---|
| `product_samples.glb` | Kopi Kita coffee pouches on a sample tray |
| `deal_bell.glb` | Closing/celebration bell |
| `contract_folder.glb` | Agreement folio, paper and pen |
| `brochure_stand.glb` | Reception brochures |

The original generator is [`sales_props.py`](../background/tools/blender/sales_props.py); provenance and sizes are recorded in the [Sales manifest](../background/public/models/sales/manifest.json). Generic documents can reuse parts of the folio, but a branded agreement should not be used unchanged as every office document.

## 3. P1 — additions for the PM background

Quantities below are **unique reusable assets**, not the number of copies placed in the room. Suggested file names describe new deliverables; they are not existing files.

| Asset / suggested file | Quantity | Current implementation | Required deliverable |
|---|---:|---|---|
| **Player avatar** — `char_player.glb` | 1 character | Capsule/box character with procedural limb movement in PM `world.js` | Original smart-casual character matching the office style. Rigged body, feet at origin, idle and walk clips. A faster locomotion clip is useful for Shift movement. Keep it hidden in first-person view. |
| **Lounge sofa** — `lounge_sofa.glb` | 1 | Block-built sage sofa in the research lounge; shared office has a similar placeholder | Finished upholstery, cushions, legs and a believable seat height. Approximately 2–2.4 m wide; fit to the actual lounge footprint. |
| **Coffee table** — `lounge_coffee_table.glb` | 1 | Box-built table beside the sofa | Low timber table, roughly 0.4–0.5 m high. Export separately from the sofa so paths and seating can be adjusted. |
| **Indoor plants** — `plant_floor_a.glb`, `plant_floor_b.glb`, optional `plant_small.glb` | 2–3 variants | Sphere/cylinder foliage and pots | Clean leaf silhouettes and reusable ceramic pots. Existing desk plants can remain part of the desk model. Avoid a unique model for every corner. |
| **Planning board** — `planning_board.glb` | 1 | Frame, colored notes and heading drawn from boxes/CanvasTexture | Frame, tray and optional markers. Keep the board face separate and UV mapped; text/cards should remain editable. Reuse across the PM planning area and shared Sales board. |
| **Coffee point** — `coffee_counter.glb`, `coffee_machine.glb`, `mug.glb` | 1 small set | Basic counter, machine and cup in PM; larger pantry placeholder in shared office | Matching timber/sage materials, separate countertop appliances and one reusable mug. A modular counter is more useful than an entire kitchen scene. |

**Optional within the lounge set:** one armchair for a more convincing customer-conversation arrangement. It is an enhancement; there is no missing armchair load request in the current code.

Implementation reference: [`background/product-manager/src/world.js`](../background/product-manager/src/world.js). The standalone PM scene has **one player and no NPC population**. The integrated Product Analyst shift adds the storyboard cast. NPC procurement belongs to the broader application work below.

## 4. P2 — shared-office and interaction assets

The shared registry contains **15 entries with `file: null`**. Fourteen of those types are placed in the current shared layout; `computer` is registered but is not a separate placed asset. This is **not a request for 15 new models**: the meeting set already exists, some objects can reuse current assets, and simple procedural surfaces remain suitable.

| Asset | Current evidence / usage | What is still needed | Reuse decision |
|---|---|---|---|
| **Reception counter** | `receptionDesk`; one shared-office placement; Sales customer arrival uses reception | A finished counter with staff-side opening, worktop and clear visitor approach | New model useful for shared office; not required for the current PM room. |
| **Desk VoIP telephone** | `telephone`; three shared placements; Sales call uses `telephone-1`; storyboard also has a phone | Recognizable base/keypad/display with a separate handset and pivot if lifting is required | One reusable model. Ringing feedback already exists in Sales; handset animation would need integration. |
| **Presentation display** | `presentationScreen`; shared meeting room and Sales slides | Finished frame/stand or wall screen with a separate `screen` mesh and readable UVs | Current procedural display works. Upgrade its frame; preserve the live display surface. |
| **Standalone monitor** | Shared `computer` type; storyboard coworker PC; existing desk monitors are fused into a static mesh | Screen plane with independent material, plus stand/frame | Extract a monitor or add a screen overlay to an existing model before requesting a whole new workstation. |
| **Portable laptop + dock** | Storyboard `pc_desk`, `desk_dock` and desk/carry/meeting-table states | Independently movable laptop, editable screen, separate dock; lid pivot if opening/closing is adopted | Existing bundled laptop is visual scenery only. Needed when porting this storyboard interaction, not for PM background exploration. |
| **Smartphone** | Procedural `mobile_phone` in the storyboard; phone OS is an HTML/React overlay | Separate phone mesh with front display and suitable hand/desk attachment origin | One model only; no need to bake the full phone UI into a texture. Conditional on adopting the phone flow. |
| **HDMI hub and cable** | Storyboard `meeting_hdmi`, loose/connected cable and laptop presentation flow | Separate connector/cable meshes, connected/disconnected variants or deformable cable | Conditional on adopting this interaction. Not used by the current PM scene or current shared Sales presentation flow. |
| **Documents / handbook** | `documents` at three shared hotspots; storyboard clickable handbook | Generic notebook, folders and paper stack; separate cover if opening is required | Reuse/adapt the Sales folio and pen. Keep readable document content in the UI rather than baking small text into geometry. |
| **Executive desk** | `executiveDesk`; shared manager office; broken `clutteredDesk` is disabled | Optional distinct executive desk with a usable work surface | Reuse the clean workstation first. Generate a new L-desk only if its silhouette is needed. |
| **Storage cabinet / bookcase** | `cabinet` at three shared placements; storyboard credenzas/bookshelf | One low cabinet and, optionally, one tall bookshelf | Reuse modular parts and material variants. Decorative, not an interaction blocker. |
| **Printer / copier** | `printer`; one shared-office placement | One finished copier model | Current placeholder is sufficient until close-up office dressing is prioritized. |
| **Water dispenser** | `waterDispenser`; shared pantry and storyboard | One dispenser with jug | Reuse one model across both implementations. |
| **Pantry counter and appliances** | `pantryCounter`; shared pantry includes basic coffee machine, kettle and mugs | Counter modules, machine, kettle and reusable cups | Extend the P1 coffee-point set instead of creating a second unrelated kitchen kit. |

The sofa, coffee table, plants and planning board in this registry are covered by the P1 list. The conference table is covered by existing supplied assets. The office chair and main desk do not belong on a new-asset shopping list.

Evidence: [registry](../background/src/config/assets.js), [layout](../background/src/config/layout.js), [procedural models](../background/src/world/placeholders.js), [Sales world](../background/modules/sales/world.js), [storyboard office](../storyboard_mock/dayone-sim/src/scene/officeBuilder.ts).

## 5. Characters and animations across the whole repository

No finished imported character model was found in the audited source/runtime asset folders. [`ai/`](../ai/) currently contains only `.gitkeep`. Character bodies in both the shared office and storyboard are generated by code; they are not missing at runtime, but their finished art assets are still outstanding.

| Implementation | Existing character slots | Asset implication |
|---|---|---|
| **PM background** | Player only | One player model is sufficient for the current scope. |
| **Shared office** | Player; Manager; Receptionist; Team Lead; two Colleagues | Six simultaneous bodies. Reuse one compatible rig with distinct clothing/hair/material variants. |
| **Standalone Kopi Kita Sales demo** | Shared roster becomes Puan Aisyah, Mei, Daniel, Arun and Siti; adds customer Encik Hafiz | Shared six bodies plus one visitor when present. These are role/name variants, not a requirement for an unrelated character pack. |
| **Integrated Day One shifts** | Player, Boss Richard, Manager Elena, Bakery Auntie Mei Lin, Cafe Owner Marcus and Sales Alex; spawning depends on role | Six authored looks described in `PRODUCTION_SPEC.md`, with a compatible shared rig. This cast is different from the current Sales module; do not commission both as one mandatory roster. |

Furniture Boss Tan, Agency Rep Sarah and generic phone leads are **voice/dialogue participants**, not scene-character slots in the current storyboard types. They do not require 3D bodies unless the story changes to show them physically.

### Animation delivery

| Priority / scope | Clips or rig support | Why |
|---|---|---|
| **P1 player** | `Idle_Stand`, `Walk`; optional faster walk/jog | Replace the current procedural locomotion without losing movement feedback. |
| **P2 NPCs** | `Idle_Sit`, `Talk_Gesture`, `Nod`, `CrossArms`; shared walk clip | Sitting, conversation, customer arrivals and reactions. These names align with the existing production brief. |
| **P2 speaking characters** | Jaw bone or `jawOpen` morph; controllable head | Storyboard already has procedural speech/head behavior; finished characters need compatible controls. |
| **P3 interactions** | Sit down/stand up, typing, phone pickup, laptop carry | Add only for adopted interactions. These are not implemented merely by supplying a static GLB. |

**Integration gap:** shared `setPlayerModel()` / `setNpcModel()` replace an `Object3D`, but the current placeholder animator expects its own `userData.parts`. The asset loader keeps `gltf.scene`, not an animation-controller setup. Rigged imports need a loader, skinned-instance handling and animation state/mixer integration. PM has its own procedural avatar and no equivalent public replacement method. Delivering a rigged file alone will not activate its clips.

Evidence: [shared people](../background/src/world/people.js), [player](../background/src/world/player.js), [asset loader](../background/src/world/assetLibrary.js), [public API](../background/src/index.js), [Sales cast](../background/modules/sales/scenario.js), [storyboard characters](../storyboard_mock/dayone-sim/src/scene/characterBuilder.ts), [storyboard types](../storyboard_mock/dayone-sim/src/types/simulation.ts), [production brief](../PRODUCTION_SPEC.md).

## 6. P3 — optional materials, audio and visual dressing

| Asset pack | Current state | Recommended additions |
|---|---|---|
| **Material textures** | PM wood grain and shared carpet/stone/timber textures are generated from canvas; model textures are embedded | A small consistent material library: timber, carpet, upholstery and painted metal. Normal/roughness maps can improve close views; external textures are not currently required to render the office. |
| **Architectural detail** | Walls, glass partitions, window frames, ceiling and lights are procedural | Optional door handles, acoustic panels, ceiling fixtures and trim. Retain the procedural shell for room dimensions and camera cutaway behavior. |
| **Small desk props** | Basic mugs, papers and accessories exist; some are fused into supplied desks | One desk lamp, notebook, reusable pen, carafe and generic folders. Extract or reuse existing accessories where practical. |
| **Wayfinding / artwork** | Text signs, HUD icons, mini-map and floor-plan are drawn in code; storyboard wall art is also generated | Optional original wall prints and a consistent BeliFlow sign/decal set. Keep location names editable and camera controls labeled. No sidebar or dashboard artwork is needed for the immersive PM design. |
| **Ambient sound / foley** | PM has no audio system; Sales synthesizes ring/bell/UI tones; storyboard synthesizes ambience/phone sounds | Optional office room-tone loop, timber/carpet footsteps, chair movement and keyboard sounds. Requires audio controls and movement/event integration. |
| **Voice assets** | Storyboard uses browser `speechSynthesis` voice profiles; current Sales dialogue is authored text | Optional consistent voice casting or recorded fallback lines if spoken dialogue becomes part of the production target. A complete recorded line library is not required by the current PM background. |
| **Exterior detail** | Supplied building and procedural courtyard already exist in PM; shared office has a procedural skyline | Optional shrubs/trees and distant context. No full city, road network or second office building is needed now. |

Evidence: [shared materials](../background/src/world/materials.js), [architecture](../background/src/world/architecture.js), [storyboard textures](../storyboard_mock/dayone-sim/src/scene/textures.ts), [storyboard audio](../storyboard_mock/dayone-sim/src/audio/voiceEngine.ts), [Sales sound](../background/modules/sales/world.js).

## 7. Asset handoff requirements

These are proposed project delivery targets, not measured performance guarantees.

- **Style:** contemporary office, warm timber, sage/ivory fabrics, restrained metal details. Maintain the PM scene's current palette; use original character and UI designs.
- **Format:** GLB with embedded textures, correct normals and clean geometry. Keep editable source files separately. No detached scan fragments or unintended floors/backgrounds bundled with small props.
- **Scale:** metres, Y up, base at Y = 0, front facing +Z. Preserve separate desk-height offsets in placement code. The three scene implementations have different layouts; do not copy storyboard world coordinates into PM unchanged.
- **Interactive parts:** separate named meshes for screens, handset, lid, cable and moving parts. Shared display replacement specifically looks for **`screen`** or **`board`**. The production brief's `mesh_monitor_screen` / `mesh_slide_canvas` names require an adapter or rename when used with that API.
- **Screens and boards:** upright UVs, independent material, blank replaceable display area. Keep scenario text and status in CanvasTexture/UI so content can change without re-exporting the model.
- **Characters:** use one consistent skeleton, feet at origin and in-place locomotion. The production brief targets roughly **10k–18k triangles per character**; verify that quality and animation still hold after optimization.
- **Static props:** aim for roughly **1k–10k triangles for small props** and **10k–30k for prominent furniture**, increasing only where close-view quality needs it. These are starting budgets. Current supplied PM assets are approximately 50k triangles per unique model.
- **Textures:** start with 512–1024 px for ordinary props; use higher resolution only for a visible need. Optimize runtime copies rather than loading the 15–155 MB source GLBs directly.
- **Reuse:** one mug, plant, chair or desk can have many instances. Do not commission unique models for every placement.
- **Provenance:** record source/creator, license or generation provenance, permitted redistribution, original filename, runtime path, dimensions, triangle count, texture size and any animation names.
- **Acceptance:** inspect from all three PM camera modes, check seating/desktop scale, update collision footprints and approach points, verify named display surfaces, and check the target laptop/mobile device after import.

## 8. Integrated game asset checklist

The React career chooser on port 3000 runs the Day One Sales Executive and Product Analyst stories, their original devices and the boss meeting. The Sales layout follows Claude's playable Sales demo. Product uses the team's Product Manager studio and courtyard. The proposal also describes future events beyond this art integration.

### Available in the playable offices

- [x] Original Hi3D workstations, ergonomic chairs, conference furniture and the Product courtyard building. The player uses a derivative of the supplied workstation with the baked laptop removed. The independent laptop can leave the desk.
- [x] Both room shells are Blender GLBs with modelled floors, glazing, mullions, meeting partitions, directional signs, lights and trim. The Sales floor is 28 m wide and its depth grew from 20 m to 24 m. The Product studio is 13.5 m deep and its width grew from 18.5 m to 23.5 m. Collision uses the same floor plans as the exports.
- [x] Reception counter, sofa, armchair, coffee table, cabinets, broadleaf and narrow-leaf plants, espresso machine, pantry counter, ceramic mug, printer, water cooler and reading lamp.
- [x] Framed planning board with a live face. The Sales board reads calls and CRM entries. The Product board reads file review, the draft solution and meeting progress.
- [x] Portable laptop with keyboard legends and an independent lid, desk dock, coworker monitor surfaces, research-lounge monitor and wall presentation display. The same laptop model appears on the desk, in the player's hand and at the meeting.
- [x] Keypad desk phone with liftable receiver, smartphone, stitched handbook, pen and documents. The Android phone and notes panel use the same simulation notes.
- [x] HDMI hub, loose cable and connected cable, with live connection indicator and presentation slides.
- [x] Existing Blender Sales props include the brochure stand at reception, deal bell, product sample tray and contract folio.

### Outstanding

- [ ] Finished human player and NPC assets with compatible movement, sitting and speaking animations. Current storyboard characters remain playable.
- [ ] Optional recorded office ambience.

### Art sources and rebuild

The 27 device and furniture files and two room shells are original Blender models. They use metre-scale dimensions and vertex-coloured PBR materials. Timber, upholstery and carpet also carry tiled colour and normal maps. A fitted desk insert restores the surface hidden by the original scanned laptop. The player workstation is derived from the supplied Hi3D desk. All 30 runtime GLBs in this set are in [interiors](../background/public/models/interiors). The [model manifest](../background/public/models/interiors/manifest.json) records the measured bounds, triangle counts, surface materials, texture sizes, byte sizes and moving nodes. Live screens and signs that depend on game state use texture overlays. The remaining supplied Hi3D and Sales assets retain their original locations.

Run the following from the repository root with Blender 4.2 LTS or newer on the path. The shell exporter also uses Node to read the shared room dimensions.

```sh
blender -b --python-exit-code 1 -P background/tools/blender/office_props.py
blender -b --python-exit-code 1 -P background/tools/blender/office_shells.py
cd background
npm install
node tools/prepare-interiors.mjs
```

The [floor plans and lounge placements](../background/src/config/dayOneRooms.js), [device and furniture source](../background/tools/blender/office_props.py), [architecture source](../background/tools/blender/office_shells.py) and [interactive devices](../storyboard_mock/dayone-sim/src/scene/officeBuilder.ts) reproduce the runtime placements.

## 9. Work that is not solved by new assets

Camera behavior, pathfinding, NPC logic, dialogue, mission state, live monitor content, collision, phone calls, animation playback and accessible controls are **code/content work**. The existing HUD and floor-plan do not require a new UI image pack. A finished asset can improve how an interaction looks, but does not implement the interaction.

The original proposal's Software Engineer and Business Operations modules are historical scope context. They are not a reason to request server racks, engineering equipment, warehouses or new career environments for this PM-background task. The earlier PM mission prototype under `reference/` is also not an active asset requirement.

The two integrated shifts share the storyboard mission state and use the authored layouts and runtime furniture listed above.
