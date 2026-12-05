# CareerSim backend and simulation verification

Verified on 6 December 2026. The existing frontend and procedural human characters were retained. Concurrent frontend work was preserved and coordinated in [Backend_Integration_Handoff.md](Backend_Integration_Handoff.md).

## Delivered

- One server-only provider interface: official `@google/genai` SDK for Gemini and the existing OpenAI Responses adapter. Both validate structured JSON before use.
- Stable `/api/health`, `/api/npc/respond`, `/api/meeting/question`, `/api/evaluate` routes. Provider errors produce playable scripted responses and deterministic scores; zero activity bypasses AI entirely.
- Project-relative `.env` loading, blank safe template, ignored local secrets and boolean-only key health reporting.
- Nearest active unblocked NPC selection using 3D distance below 15 m and wall/partition/closed-door bounds. Remote phone history stays with its participant.
- Integrated 50-number funnel: 28 no-pickups, 19 two-step rejectors, three buyers, existing batch unlocks and memory retained.
- Data-driven events with triggers, effects, skill tags, fallback lines and debrief records; action log, learn cards, moments, unscored reflection and downloadable journal with subject/resource links.
- Typed-call accessibility and session cancellation for clean retries and role changes.

## Configuration

From `storyboard_mock/dayone-sim`, create the local file without overwriting an existing one:

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
npm.cmd run dev
```

For Gemini, set `AI_PROVIDER=gemini`, `GEMINI_API_KEY` and `GEMINI_MODEL`. For OpenAI, set `AI_PROVIDER=openai`, `OPENAI_API_KEY` and `OPENAI_MODEL` (blank model retains the existing `gpt-5.4-mini` default). Restart the server after changes. Process environment variables take precedence over `.env`. Keys never belong in `VITE_*` variables.

`AI_BACKEND_URL` and `ELEVENLABS_API_KEY` remain reserved. `ai/` contains local environment files but no actual server implementation. No separate service contract was available to verify, so no `/api/ai/*` proxy or new brain/voice contract was invented. Existing local endpoints remain functional.

## Verification results

| Check | Result |
| --- | --- |
| Integrated `npm test` | 33/33 passed: both providers, missing keys/model, switching, JSON validation, fallbacks, health, zero score, ceilings, spatial routing/occlusion, phone isolation/funnel, rosters, events and retry |
| Full Sales and Product Analyst API playthroughs | Passed, included in the 33 tests; actual Express router with offline fallbacks, meeting questions, score and reset |
| Integrated `npm run lint` | Passed TypeScript |
| Integrated `npm run build` | Passed; Vite reports the existing large client chunk (~1.14 MB minified, ~311 kB gzip) |
| Integrated `npm run test:browser-state` | Both roles passed through existing WebGL recovery controls and the real local API; typed rejection/agency call, CRM, file review, planning, notes, cards, debrief, reflection export, role change and zero-activity retry |
| Shared background `npm test` | 30/30 passed |
| Shared background `npm run test:browser` | 18/18 passed |
| Shared background `npm run test:sales` | 15/15 passed, including pitch, scored debrief and idle retry |
| Product Manager `npm test` | 5/5 passed |
| Product Manager `npx playwright test` | 6/6 passed, including WebGL failure and missing-model recovery |
| Archived mission prototype engine tests | 4/4 passed after fixing their stale relative import |
| Production bundle inspection | No provider SDK client, provider endpoint or API-key variable in emitted JavaScript |
| Secret ignore rules | `ai/.env`, `ai/.env_template` and project `.env` are ignored; no secret contents read or committed |
| Production API health | HTTP 200 on isolated port 3100; Gemini active, both key booleans false, character contract unverified |

The dedicated physical 3D path test was run and exposed test-target/camera assumptions while concurrent frontend changes were underway. The final run completed the Sales handbook, smartphone/notes, desk phone, laptop carry, walk to meeting, HDMI connection, debrief and role switch. It then failed on the Product studio lounge waypoint: walking south toward `z=5.77` stopped at `(-0.3164, 0, 1.9536)` for 60 seconds. This physical route remains unresolved in the shared frontend handoff. It is separate from the passing real-API browser/state playthroughs. NPC calls in the physical path test are mocked; API and browser-state tests cover the actual local endpoints.

Provider transport tests use the real SDK/adapters with mocked network responses. Live paid model calls were not made: verification explicitly blanked keys and exercised the supported offline behavior. Browser-state tests simulate speech completion and WebGL failure, so they do not certify microphone hardware or physical movement.

## Files changed by the backend work

Paths in the following list are relative to `storyboard_mock/dayone-sim` unless stated otherwise. Shared files also contain the teammate's frontend changes; those were retained.

- Configuration/dependencies: `.env.example`, `package.json`, `package-lock.json`; root `.gitignore`.
- Server/provider: `server.ts`, `config.ts`, `providers.ts`, `openai.ts`, `api.ts`, `prompts.ts`, `validation.ts`.
- Simulation: `src/types/simulation.ts`, `src/logic/simulationRules.ts`, `conversationRouting.ts`, `fallbacks.ts`, `simulationEvents.ts`, `sessionScope.ts` (the latter four under `src/logic/`).
- Shared UI integration: `src/App.tsx`; `src/components/LearningJournal.tsx`, `EvaluationReportView.tsx`, `AndroidPhone.tsx`, `DeskPhoneHUD.tsx`, `HandbookModal.tsx`, `WindowsOS.tsx`.
- Tests: `src/logic/session.test.ts`, `tests/providers.test.mjs`, `tests/simulation-api.test.mjs`, `tests/openai-routes.test.mjs`, `tests/browser-playthrough.mjs`; root `background/product-manager/reference/mission-prototype/engine.test.js`.
- Documentation: project `README.md`, root `README.md`, root `doc/Backend_Integration_Handoff.md`, this report.

The scene, character, objective, interaction and physical browser-path changes in the shared worktree belong to the concurrent frontend work. No human models were generated by this backend task. Test-generated tracked screenshots were restored to their clean pre-test contents.

## Remaining 3D/model gaps

The existing fake humans remain intentional. Finished rigged human assets, compatible animation playback and richer movement/sitting/speaking clips remain future art/integration work from the asset audit. Optional recorded office ambience is still absent. Low-end rendering and the large client chunk remain performance work; the backend does not replace the current scene or models.
