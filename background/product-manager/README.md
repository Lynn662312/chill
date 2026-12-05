# Product Manager workplace background

The active PM scene is now in `background/product-manager/`. It contains the 3D workplace, navigation, locations and lighting. Mission UI and scoring are preserved only as historical source in `reference/mission-prototype/` and are not imported.

## Run

```powershell
cd background/product-manager
npm.cmd ci
npm.cmd run dev
```

Open **http://127.0.0.1:5175**. Requires Node.js 22.12+; verified with Node 24.13.1. Use `npm` instead of `npm.cmd` in non-Windows shells. This separate port preserves the existing shared background app and its tooling.

```powershell
npm.cmd test
npx.cmd playwright test
npm.cmd run build
npm.cmd run preview
```

Build output is `dist/`; preview uses port 4175. Browser tests use installed Windows Chrome, `CHROME_PATH`, or Playwright Chromium. Install Chromium with `npx playwright install chromium` if needed.

## Immersive game view

The world fills the viewport. A compact top HUD holds location, camera modes and utility controls. There are no persistent sidebars, workplace information cards or mission panels. The art direction uses soft ivory, sage and gold with restrained game-style framing; it does not copy Genshin assets or characters.

| Camera | Key | Behavior |
|---|---|---|
| Bird's-eye / 鸟瞰 | 1 | Office cutaway; drag to orbit, scroll/pinch to zoom, click open floor to move |
| First-person / 第一视角 | 2 | Eye-level walking; avatar hidden; drag to look or enable optional mouse lock |
| Third-person / 第三视角 | 3 | Visible original player character, walking animation and a following camera |

- WASD/arrows move relative to the camera; Shift moves faster. Movement is constrained by furniture and room bounds.
- E inspects a nearby place; M opens a spatial floor-plan map with a player marker. Choosing a location moves the player to a collision-checked approach point while preserving the camera mode.
- H hides/restores the interface. Settings offers the same action; Escape or the visible Show interface button restores it. Touch movement remains available while the HUD is hidden.
- R or the top reset button restores camera orientation without moving the player. Settings also provides Return to entrance.
- Escape releases mouse lock and dismisses dialogs. Dialogs pause movement; losing window focus clears held inputs.
- The top lighting button switches daylight/evening. Settings toggles markers and offers optional mouse lock.
- Touch screens provide a movement pad. Drag the scene to look; all camera modes also have visible buttons.
- Reduced-motion preferences disable secondary animation/damping. There is no head bob, forced camera shake or timer.
- If WebGL fails, the interface explains the failure, offers retry, and preserves location exploration.

The supplied GLBs remain the furniture. A procedural player character, indoor boundary walls and ceiling support the new first/third-person modes. Third-person camera collision pulls the camera in when scenery would obstruct it.

See [GAME_DESIGN.md](GAME_DESIGN.md) for the Nielsen/Norman HCI rationale and limitations.

## Supplied models

| Source in `3d_assets/` | Placement |
|---|---|
| `Hi3D_Untitled_allparts_20261205_191207.glb` | Clean dual-monitor PM workstation and three matching team desks |
| `Hi3D_Modern Conference Table Set 3D Model_allparts_20261205_192425.glb` | Meeting room and collaboration tables with upholstered chairs |
| `Hi3D_Modern Office Building 3D Miniature Model_allparts_20261205_184735.glb` | Exterior building across the courtyard, visible through the windows |
| `Hi3D-2026-12-05 (4).glb` | Four desk chairs |

Originals are unchanged. Runtime copies are in `../public/models/workplace/`, with source provenance in `manifest.json`. These four active downloads total **1.63 MB**, down from **13.15 MB** in the previous scene (about 88% smaller). Each source model has approximately 50,000 triangles; repeated furniture instances reuse geometry and materials. Textures are resized to at most 1024px and meshes compressed with Meshopt. Older derivatives remain available but are not requested by this scene. The shared public directory is copied into production output, so total build-directory size exceeds the active model download size. Performance on physical mobile GPUs has not been established.

The shell, timber floor texture, lounge, plants, coffee station, courtyard and planning board are procedural. The newer supplied models replace the rougher workstation scans and procedural conference furniture. No new paid models were generated.

To rebuild runtime copies directly from the source GLBs:

```powershell
cd background
npm.cmd ci
node tools/prepare-workplace-assets.mjs
```

Append `--new` to prepare only source files not already recorded in the manifest. This separate tool writes only `public/models/workplace/`; the existing optimizer and shared optimized models are preserved.

## Integration

`src/world.js` exports `createWorld(host, callbacks)`. `src/layout.js` defines stable hotspots: `manager`, `research`, `analytics`, `roadmap`, `launch`. They identify places, not mission progress.

The standalone UI dispatches `careersim:location-selected` on `window`, with `{ id, name }` in `event.detail`. After initialization, `window.careerSimEnvironment` provides `selectLocation(id)`, `focus(id)`, `setMode(mode)`, and `getSnapshot()`. The snapshot contains model source names, loading status, player position, camera position, mode, avatar visibility, pause/lock state and selection.

Three.js GLTFLoader and MeshoptDecoder load the supplied assets. No backend, API key or AI service is needed. Google Fonts is optional, with system-font fallback.

## Verification

Five asset/layout/navigation tests and six browser tests cover all three views, position preservation, collision rules, keyboard/touch movement, dialog pausing, mouse-lock recovery, mobile overflow, WebGL failure, missing-model feedback, the exact active GLB requests, all five map destinations and HUD restoration. The production build passed. Vite emits its standard large-chunk advisory for the lazy 3D JavaScript bundle.

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for code and asset provenance.
