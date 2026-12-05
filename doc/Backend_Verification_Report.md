# CareerSim backend and simulation verification

Verified on 6 December 2026. The existing frontend and procedural human characters were retained. Concurrent frontend work was preserved and coordinated in [Backend_Integration_Handoff.md](Backend_Integration_Handoff.md).

## Delivered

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

`AI_BACKEND_URL` and `ELEVENLABS_API_KEY` remain reserved. `ai/` contains local environment files but no actual server implementation. No separate service contract was available to verify, so no `/api/ai/*` proxy or new brain/voice contract was invented. Existing local endpoints remain functional.

## Verification results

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
- The repository contains no character-service implementation to verify. Its reserved URL does not activate a proxy. The integrated app serves the four documented local routes.

## Files changed in this verification pass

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

The current verification pass built on the shared scene and objective work. The existing procedural character assets were retained. Standalone Playwright output was directed to a temporary folder.

## Remaining 3D/model gaps

The scene uses the existing procedural humans. The asset audit lists rigged animation playback, richer sitting and speaking clips, and recorded office ambience as future work. The supplied floor plans depict open doorways. Closed-door blocking passed against a room fixture and the real API. A player-operated 3D door would require scene work. Low-end rendering and the large client bundle remain performance work.
