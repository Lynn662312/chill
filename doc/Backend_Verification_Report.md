# CareerSim backend and simulation verification

This report records earlier verification. The release candidate subsequently passed live checks with both text providers and activated the six authored models after correcting the skinned geometry measurement. The latest results and remaining live speech check are in the [release candidate report](Release_Candidate_Verification.md).

Verified on 6 December 2026. The existing frontend and procedural human characters were retained. Concurrent frontend work was preserved and coordinated in [Backend_Integration_Handoff.md](Backend_Integration_Handoff.md).

## Provider, grading and speech integration

The official Gemini SDK returned `fetch failed` with an underlying socket error of `EACCES` when outbound HTTPS was blocked. The same configured key and `gemini-3.5-flash-lite` model worked with outbound access. During verification the shared project configuration changed to OpenAI. The Gemini-specific smoke now selects Gemini inside its own server process. The game still reads its provider from its own environment at startup.

The live smoke checked health, an in-office Analyst visitor, a meeting question and an evaluation. All three generated responses returned `fallback=false`. The live score and four component scores matched the deterministic evaluation. The OpenAI suite exercised the Responses API request and structured response through a mocked HTTP transport.

The game on port 3000 also answered one live OpenAI question from a synthetic Analyst shift. The nearest bakery visitor received the question and returned a caption in 1,532 ms with HTTP 200 and `fallback=false`. This check requested no audio.

Grading receives the current role’s task checklist, work products, event and action history, displayed slides and complete student-facing conversations. NPC-to-NPC dialogue and post-shift reflections are excluded. Both providers select evidence-backed, two-sentence feedback for each of the three sections. The engine supplies every number and the career role. An empty shift returns 0/100 before a provider call.

The following two modules came from `origin/feat/ai-characters` at `cf28a1aa7cba2fb3ff515d4824ebc03cfb15abb5`.

| Branch source | Local file |
| --- | --- |
| `ai/brain/ttsBridge.ts` | Same path, adapted to the game's server environment and speech error type |
| `ai/inob/skeleton-tools/packages/inob-tools/src/tts/clip-cache.ts` | Same path, identical to the branch file, with its license in `ai/inob/LICENSE` |

For each of the following directories, `ai/voices.json` carries the voice ID, model and speed from the branch's `ai/objects/<directory>/object.yaml`. The game maps its own cast and telephone contacts to those settings in `speech/dialogueAudio.ts`. Its existing speech module paths re-export the bridge and cache.

- `agency`, `boss`, `manager`, `sales`, `customer-bakery`, `customer-cafe`, `customer-furniture`
- `rejector-ah-seng`, `rejector-auntie-bee`, `rejector-bro-kevin`, `rejector-kak-siti`, `rejector-boss-danny`, `rejector-uncle-muthu`, `rejector-miss-wendy`, `rejector-abang-farid`

The branch router uses authenticated session and utterance identifiers, a different Analyst roster, other rejector indices, and replies with `spokenText`, `actions` and `faces`. Its sound traversal distributes speech to nearby NPC memories, including during calls. Its speech route accepts a session-approved sentence. The integrated game uses a single confirmed listener and private phone channels. Its four existing JSON routes retain their contracts. An optional `audioId` identifies one approved line for same-origin playback through `GET /api/speech/:audioId`. It expires, belongs to the browser that received it, and is revoked on evaluation. `serverRoute.ts`, `soundTraversal.ts` and `promptCache.ts` were reviewed. The external character service remains disconnected.

Voice verification used a synthetic key and a mocked ElevenLabs transport for NPC, phone and meeting lines. Tests checked the voice settings, MP3 response, caching, failed synthesis, caption delivery, native speech fallback, repeat and cancellation. A live ElevenLabs account was outside this verification. Use a newly rotated key in the ignored project `.env` before enabling cloud speech.

### Current verification results

| Check | Result |
| --- | --- |
| `npm.cmd test` | 57 tests passed, including both adapters, request cancellation, the 50-number funnel and buyer voice mapping, spatial routing, evidence-based grading, voice playback, the studio carpet threshold and role resets |
| Shared background `npm.cmd test` | 31 tests passed, including collision-safe paths, timed meeting reminders and replay |
| `npm.cmd run lint` and `npm.cmd run build` | TypeScript and the Vite production build passed. Vite reported a size warning for the 1.17 MB client chunk (323 kB gzip) |
| `npm.cmd run test:gemini-live` | Health returned Gemini with a configured key and model. Live NPC, meeting and evaluation requests took 757 ms, 730 ms and 861 ms respectively. Each returned `fallback=false` |
| `npm.cmd run test:browser-state` | Both roles passed. Coverage included typed calls, captions with a simulated cloud voice outage, work products, reports, replay and role switches |
| `npm.cmd run test:scene` | Each role passed 55 collision-safe routes with the existing cast during the timed scene audit |
| `npm.cmd run test:playthrough` | Both 3D shifts passed on the production build, including room entry, cable setup, panel questions, reports, role switches and speech in the lounge. Richard's visit, return and meeting reminder also passed the frame-by-frame movement check |
| Standalone workplaces | All 18 shared-office browser checks, 15 Sales steps, 5 Product Manager unit tests and 6 Product Manager browser tests passed |
| Historical mission prototype | Its four engine tests passed. Its archived browser spec has no runnable app or renderer in the reference directory |
| Production browser bundle | No configured provider key value, provider API hostname or key variable name appeared in the client JavaScript |

With the laptop in hand, the Analyst can stand on the front of the marked meeting carpet while the table prevents another step north. The previous room trigger missed that position by 8 mm. It now begins at the carpet edge, and both role playthroughs reached the live presentation controls. The browser driver lines up with the studio hub in the open aisle, waits for the rendered avatar to finish each turn and holds short keypresses through a game frame. A separate visit check observed Richard approach a player away from their desk, return to his office and later deliver the late meeting reminder. It sampled the characters' movement every rendered frame.

### Files changed for this integration

Paths below are relative to `storyboard_mock/dayone-sim` unless otherwise indicated.

- Server and configuration — `.env.example`, `api.ts`, `config.ts`, `grading.ts`, `openai.ts`, `prompts.ts`, `providers.ts`, `validation.ts`, `speech/clip-cache.ts`, `speech/dialogueAudio.ts`, `speech/ttsBridge.ts`
- Game integration — `src/App.tsx`, `src/audio/voiceEngine.ts`, `src/logic/colleagueVisit.ts`, `src/logic/conversationRouting.ts`, `src/scene/OfficeViewport.tsx`, `src/scene/workplace.ts`, `src/types/simulation.ts`
- Tests — `src/logic/interaction.test.ts`, `tests/browser-playthrough.mjs`, `tests/gemini-live.mjs`, `tests/openai-routes.test.mjs`, `tests/simulation-api.test.mjs`, `tests/speech.test.mjs` and repository-root `background/tools/browser.mjs` and `background/tools/dayone-playthrough.mjs`
- Setup and handoff — `README.md` and repository-root `doc/Backend_Integration_Handoff.md` and `doc/Backend_Verification_Report.md`

## Earlier simulation delivery

- One server-only provider interface: official `@google/genai` SDK for Gemini and the existing OpenAI Responses adapter. Both validate structured JSON before use.
- Stable `/api/health`, `/api/npc/respond`, `/api/meeting/question`, `/api/evaluate` routes. Provider errors produce playable scripted responses and deterministic scores; zero activity bypasses AI entirely.
- Project-relative `.env` loading, blank safe template, ignored local secrets and boolean-only key health reporting.
- Nearest active unblocked NPC selection using 3D distance below 15 m and wall/partition/closed-door bounds. Remote phone history stays with its participant.
- Integrated 50-number funnel: 28 no-pickups, 19 two-step rejectors, three buyers, existing batch unlocks and memory retained.
- Data-driven events with triggers, effects, skill tags, fallback lines and debrief records; action log, learn cards, moments, unscored reflection and downloadable journal with subject/resource links.
- Retry and role changes create fresh simulation memory and cancel callbacks from the previous session. The optional typed-call accessibility setting is a player preference and carries across shifts on the same page.

## Configuration

From `storyboard_mock/dayone-sim`, create the local file without overwriting an existing one:

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
npm.cmd run dev
```

For Gemini, set `AI_PROVIDER=gemini`, `GEMINI_API_KEY` and `GEMINI_MODEL`. For OpenAI, set `AI_PROVIDER=openai`, `OPENAI_API_KEY` and `OPENAI_MODEL` (blank model retains the existing `gpt-5.4-mini` default). Restart the server after changes. Process environment variables take precedence over `.env`. Keys never belong in `VITE_*` variables.

The external character router at `origin/feat/ai-characters@cf28a1a` has different session, role and hearing contracts. The integrated server uses the reviewed ElevenLabs bridge, clip cache and voice settings locally. `AI_BACKEND_URL` stays reserved. A newly rotated `ELEVENLABS_API_KEY` enables optional same-origin audio. Browser speech provides the fallback.

## Earlier baseline verification results

| Check | Result |
| --- | --- |
| Integrated `npm test` | 39/39 passed, covering both providers, JSON validation, health, failure recovery, scoring, routing, privacy, rosters, funnel and state |
| Full Sales and Product Analyst API playthroughs | Both passed against Express, including meeting questions, scored debriefs and clean retries |
| `npm run test:gemini-live` | The official SDK returned a structured bakery visitor response in 893 ms with `fallback: false` |
| Integrated `npm run lint` | Passed TypeScript |
| Integrated `npm run build` | Passed. Vite reports a large client chunk of 1.14 MB minified and 313 kB gzip |
| Integrated `npm run test:playthrough` | Both physical 3D shifts passed. Each carried the laptop, connected HDMI, earned an idle report, switched roles and sent a lounge utterance using the rendered room geometry |
| Integrated `npm run test:browser-state` | Both roles passed through the recovery controls and Express. Coverage includes typed calls, CRM, planning, event cards, reflection export, replay, both role changes and fresh zero-score reports |
| Shared background `npm test` | 30/30 passed |
| Shared background `npm run test:browser` | 18/18 passed |
| Shared background `npm run test:sales` | 15/15 passed, including pitch, scored debrief and idle retry |
| Product Manager `npm test` | 5/5 passed |
| Product Manager `npx playwright test` | 6/6 passed, including WebGL failure and missing-model recovery |
| Archived mission prototype engine tests | 4/4 passed after fixing their stale relative import |
| Production bundle inspection | The built client contained zero configured key values, provider API URLs or key variable names |
| Secret ignore rules | The project `.env` and `ai/.env` are ignored. The server loaded its existing environment. No secret file was edited |
| Local API health | HTTP 200 on port 3000, provider `gemini`, key and model present, OpenAI key absent. Offline QA on 3100 had both keys absent |

In the physical 3D test, the Sales lounge utterance reached Elena and the Product studio lounge utterance reached Richard. Both selections matched the room geometry. The Sales API boundary test also verified zero provider calls with a target at exactly 15 m, beyond 15 m, or behind a closed barrier. The browser-state suite exercises the WebGL recovery controls and simulates audio completion. Microphone hardware is outside the scope of these checks.

A second live check used the running game on port 3000. An empty room returned `walk_closer`. The cafe visitor six metres away answered the question about his request with RM 5,000 and six weeks, with `fallback: false`. The OpenAI verification exercised the real Responses adapter with a mocked upstream transport. Its API key was absent.

## Contract differences

- The production specification lives at the repository root under `PRODUCTION_SPEC.md`. Its character asset table marks Mei Lin and Marcus as Sales-only. The current Product Analyst brief includes both as office visitors following up on the requests Alex supplied. Tan remains a remote contact.
- The older phone table describes immediate rejections. The requested funnel has 28 unanswered numbers, 19 two-step rejections and three buyers. Voice is the default input and the accessibility setting permits typed calls.
- Section 5.1 shows a named character per NPC request. Player speech now uses scene geometry, can omit the suggested character and returns the confirmed listener. A named, NPC-initiated greeting remains supported without geometry.
- Section 5.3 describes automatic secondary-model failover. The configured provider handles the request and its failure selects the deterministic game fallback. OpenAI retains its bounded transient retry.
- The production interaction table connects the display with one HDMI click. The shared frontend now models picking up the cable, placing the laptop, and plugging the cable into it. Both 3D playthroughs exercised that sequence.
- The earlier checkout had no character server in its working tree. The branch contract comparison above records the subsequently inspected implementation.

## Files changed during earlier simulation verification

- Server and prompts — `api.ts`, `config.ts`, `validation.ts`, `prompts.ts`.
- Routing, scoring and scene inputs — `src/logic/conversationRouting.ts`, `interactionRules.ts`, `simulationRules.ts`, `fallbacks.ts`, `src/App.tsx`, `src/scene/OfficeViewport.tsx`, `src/scene/workplace.ts`.
- Verification — `package.json`, `src/logic/interaction.test.ts`, `tests/gemini-live.mjs`, `tests/openai-routes.test.mjs`, `tests/simulation-api.test.mjs`, `tests/browser-playthrough.mjs`, plus `background/tools/dayone-playthrough.mjs` and `background/tools/smoke-test.mjs` at the repository root.
- Documentation — the server project's `README.md`, `doc/Backend_Integration_Handoff.md` and this report.

## Earlier backend implementation

Paths in the following list are relative to `storyboard_mock/dayone-sim` unless stated otherwise. Shared files also contain the teammate's frontend changes; those were retained.

- Configuration/dependencies: `.env.example`, `package.json`, `package-lock.json`; root `.gitignore`.
- Server/provider: `server.ts`, `config.ts`, `providers.ts`, `openai.ts`, `api.ts`, `prompts.ts`, `validation.ts`.
- Simulation: `src/types/simulation.ts`, `src/logic/simulationRules.ts`, `conversationRouting.ts`, `fallbacks.ts`, `simulationEvents.ts`, `sessionScope.ts` (the latter four under `src/logic/`).
- Shared UI integration: `src/App.tsx`; `src/components/LearningJournal.tsx`, `EvaluationReportView.tsx`, `AndroidPhone.tsx`, `DeskPhoneHUD.tsx`, `HandbookModal.tsx`, `WindowsOS.tsx`.
- Tests: `src/logic/session.test.ts`, `tests/providers.test.mjs`, `tests/simulation-api.test.mjs`, `tests/openai-routes.test.mjs`, `tests/browser-playthrough.mjs`; root `background/product-manager/reference/mission-prototype/engine.test.js`.
- Documentation: project `README.md`, root `README.md`, root `doc/Backend_Integration_Handoff.md`, this report.

The earlier verification used the shared scene and objectives. Standalone Playwright output went to a temporary folder.

## Remaining 3D/model gaps

The scene uses the existing procedural humans. The role-model loader expects approved `sales.glb` and `product_analyst.glb` files under `public/models/characters/`. The feature branch supplied two models. Both measured about 1.05 m below the required foot origin, and the Sales model measured 2.081 m against the 2.05 m height limit. Both source assets are available in feature commit `cf28a1a`. The asset audit also lists richer sitting and speaking clips and recorded office ambience. The supplied floor plans depict open doorways. Closed-door blocking passed against a room fixture and the real API. A player-operated 3D door would require scene work. The main client bundle was 1.17 MB minified in the verified build.
