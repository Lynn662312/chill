# Doctor career integration

Based on main `05def68`, with Doctor scene, procedure, character and animation code recovered from Zhiwin's `cdaa1e2`. The standalone prototype remains intact.

## Architecture

- `src/App.tsx` lazily mounts `src/doctor/DoctorModule.tsx` from the existing career chooser. The office application unmounts cleanly, cancelling its session/audio work. Doctor does not extend the Sales/Analyst server memory schema or change their API behavior.
- `src/doctor/hospital` uses the existing shared `background/src` engine, including its additive custom placeholder support. The hospital retains Ward 3A, supplies, scrub room, sliding doors, staff rounds and animated VRM patients/staff. Ceilings remain cut away so the follow camera can see enclosed rooms.
- `src/doctor/procedure`, `patient`, `tools`, `scene`, `vitals` and `fx` retain the seven interactive steps, skin painting, instruments, blood loss, monitoring and scoring. Check-in and scrubbing gate surgery. Pause freezes progress, time and sound; leaving/resetting clears session state.
- `doctor.css` is scoped beneath `.doctor-module`. Typography inherits the current font tokens; panels, buttons, modals and navigation use CareerSim's stone/white/amber styling. The existing PauseMenu is reused. The instrument tray scrolls on small screens.
- `public/doctor/models` contains the two optimized GLBs, six VRMs and six VRMA clips. Their textures are embedded. All are Git LFS tracked. Sound effects and other textures are synthesized at runtime. No external asset service is required.
- Assets use `/doctor/models/...`; the existing Vite public-directory build handles copying them. The production verifier checks real binary contents, copies and secret leakage. Missing Doctor model URLs return 404 rather than the SPA HTML.

## Validation

Run in `storyboard_mock/dayone-sim`:

```sh
npm ci
npm run lint
npm test
npm run build
npm run test:doctor
npm run test:browser-state
npm run test:playthrough
```

The browser suites use the existing Playwright installation in `background` (`npm ci` there if needed). `test:doctor` starts the real production Express app, checks health, walks in the hospital, uses nurse/scrub/table interactions and completes surgery with pointer input. Its debug helper repositions the player between hospital stations; surgery progression never mutates the store from the test. Screenshots are ignored under `test-results`. Set `SHIFT_URL` to test a deployment. The existing suites cover full Sales and Analyst work, debriefs, restart, pause and 3D movement.

## Deployment

Create a **new** Render web service named `careersim-doctor` on `feature/doctor-module-integration`, in Singapore on the free plan. Use the build/start commands and `/api/health` check from the existing root `render.yaml`. That file is intentionally unchanged: do not apply it to a new Blueprint, because it still names the existing `careersim` service.

Doctor requires no new environment variables. Configure server variables from `ai/.env_template` on the new service only. Preserve `AI_PROVIDER`, `OPENAI_API_KEY`/`OPENAI_MODEL`, `GEMINI_API_KEY`/`GEMINI_MODEL` and optional `AI_BACKEND_URL`. Keep secrets out of Vite variables. `NODE_ENV=production` is host configuration. Existing voice handling additionally requires `ELEVENLABS_KEY_ROTATED=true` with a confirmed rotated `ELEVENLABS_API_KEY`; without that confirmation the app keeps its browser voice fallback.

Doctor is a scripted educational game, not medical training. WebGL is required. It has one authored cyst-excision case; progress is local to the current session.
