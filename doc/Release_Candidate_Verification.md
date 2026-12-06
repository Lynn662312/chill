# CareerSim release candidate verification

6 December 2026, Malaysia time. Tested the working tree of `3d-game` at merge `6956c11`. The remote AI-character tip was `cf28a1a`, already the second parent of that merge.

**Release sign-off is pending live ElevenLabs verification.** The owner confirmed that a rotated key is unavailable. The production server selected browser speech. All voice requests in automated game tests used a synthetic transport. Live text-provider tests sent synthetic game turns only.

## Text providers and grading

| Server selection | NPC reply | Meeting question | Evaluation |
| --- | ---: | ---: | ---: |
| OpenAI · `gpt-5.4-mini` | 3,234 ms | 1,006 ms | 1,243 ms |
| Gemini · `gemini-3.5-flash-lite` | 967 ms | 644 ms | 811 ms |

Both health checks reported the selected provider and an available key. Each of the six generated responses returned HTTP 200 and `fallback=false`. Timings are individual requests. The NPC request reached the in-office Analyst bakery visitor. Each meeting returned a structured panel question. Each evaluation matched the engine's total and component scores and produced two sentences each for strengths, improvements and career fit.

OpenAI is the configured provider for this checkout. The Gemini smoke selects Gemini for its own server process. Earlier diagnostics identified outbound HTTPS denial (`EACCES`) and a smoke test that could inherit the active OpenAI selection. The verified Gemini path uses the official SDK, a configured model, structured JSON and a 12-second upstream deadline inside the 18-second game deadline. On a provider outage the game returns a scripted line or deterministic report with an explicit fallback flag.

The grading input includes role tasks, work products, displayed slides, notes, meeting progress and the complete student-facing transcript. The regression test passes 23 dialogue entries and checks the oldest entry, a private aside, unrelated role history and reflection. Only eligible student-facing turns reach the grader. The engine supplies the /100 score, component scores and activity ceiling. An idle shift returns 0/100 before any provider call. Retry and role switching clear the prior work, history, timers and pending audio.

## Character, speech and interaction contracts

| Source on `origin/feat/ai-characters` | Release use |
| --- | --- |
| `ai/characters/glb/<id>.glb` | Six authored GLBs, hydrated and matched to the size and SHA-256 in each Git LFS pointer. The existing renderer loads them at `/characters/<id>.glb`. |
| `ai/objects/<id>/model.vrm` | Six binary VRM humanoids copied byte-for-byte to `/characters/<id>.vrm`. |
| `ai/objects/<id>/animations/*.vrma` | Checked all 126 binary source animations. Every actor GLB embeds the 21 authored clips. The renderer reads the embedded tracks. |
| `ai/brain/ttsBridge.ts`, `ai/inob/skeleton-tools/packages/inob-tools/src/tts/clip-cache.ts`, `ai/voices.json` | Existing integrated bridge, clip cache and 15 voice profiles. Office, phone and meeting playback use the same-origin `GET /api/speech/:audioId` route. |

The six asset IDs are `boss`, `manager`, `sales`, `product-analyst`, `customer-bakery` and `customer-cafe`. The geometry check now measures the skinned body in world space with the original scale and foot-origin tolerances. The earlier rejection used raw vertex bounds. Chrome confirmed attached, visible skinned meshes on the intended rigs in both offices. Sales starts with the boss and manager visible. Its visitors keep their scheduled arrivals. The Analyst shift begins with both follow-up visitors and Sales Alex.

Physical devices accept distances up to and including 2.2 m. Speech requires a 3D distance strictly below 15 m and selects the nearest eligible listener along a clear head-height segment. API tests cover exact range, hidden and inactive actors, walls, glass, closed doors, open doorways and private phone context. The Sales funnel has 28 unanswered numbers, 19 two-step rejectors and three buyers.

The standalone branch router expects session and utterance identifiers, supports multiple listeners and uses different response fields, role rosters and lead indices. CareerSim continues to use `GET /api/health`, `POST /api/npc/respond`, `POST /api/meeting/question` and `POST /api/evaluate`. `AI_BACKEND_URL` is reserved. A production regression check confirms that `GET /api/ai/health` returns the game's JSON 404.

## Build and voice verification

The production build validated 52 binary models. It compared every public character model and the shared keyboard with their sources and scanned all 62 output files for configured private values, recognizable provider credentials and environment files. The independent HTTP smoke served the game, its health result, all 12 character binaries and `/models/interiors/keyboard.glb`. A missing character model returned 404. The isolated server released its port.

Mocked speech passed for office, phone and meeting voices, valid MP3 responses, caption retention during upstream failure, browser speech fallback and cancellation across screen or role changes. A live test is available for all three channels. After rotation, save the replacement key and `ELEVENLABS_KEY_ROTATED=true` together in the game server's ignored `.env`, then run `npm.cmd run test:tts-live`. That check requires all three genuine MP3 responses and captions.

## Server setup

From the repository root in PowerShell, create the project environment file only on first use.

```powershell
cd storyboard_mock/dayone-sim
if (!(Test-Path -LiteralPath .env)) { Copy-Item -LiteralPath .env.example -Destination .env }
notepad .env
```

For OpenAI, set `AI_PROVIDER=openai`, `OPENAI_MODEL=gpt-5.4-mini` and the server-side `OPENAI_API_KEY`. For Gemini, set `AI_PROVIDER=gemini`, `GEMINI_MODEL=gemini-3.5-flash-lite` and `GEMINI_API_KEY`. Google lists free-tier text input and output for this model. Create the key for your project in Google AI Studio. [AI Studio keys](https://aistudio.google.com/api-keys) · [Google model pricing](https://aistudio.google.com/docs/pricing#gemini-3.5-flash-lite)

Restart the server after changing configuration. For production, run `npm.cmd run build` and `npm.cmd start` with Node.js 24 and the repository layout in place. For development, run one instance of `npm.cmd run dev`. The default port is 3000. The server resolves `.env` relative to its project directory. Browser clients only use the game API.

## Test results

| Command or suite | Result |
| --- | --- |
| Integrated `npm.cmd test` | 63 of 63 passed, including API, provider switching and failures, scoring, privacy, routing, funnel, assets, audio and server lifecycle. |
| `npm.cmd run lint` and `npm.cmd run build` | Both exited 0. The 62-file output matched the build used for the browser runs byte-for-byte. |
| `npm.cmd run test:openai-live` and `npm.cmd run test:gemini-live` | Both exited 0. Health, dialogue, meeting and evaluation passed for each provider. |
| `npm.cmd run test:browser-state` | Both roles passed, including typed calls, role work, reflection export, report, replay and clean role switching. |
| `npm.cmd run test:playthrough` | Both 3D shifts passed with the authored models, laptop carry, HDMI and spatial speech. Richard walked to the player, returned to his office and gave the meeting reminder. |
| `npm.cmd run test:scene` | Both offices passed 55 collision-safe routes each. Across 411 Sales and 245 Analyst frames, the audit recorded zero characters walking into furniture or crowding the player. |
| Background office and Sales | 31 of 31 unit tests, 18 of 18 office browser checks and 15 of 15 Sales playthrough checks passed. |
| Background Product Manager | Five of five unit tests and six of six Playwright tests passed. The archived mission engine passed four of four tests. |
| Live ElevenLabs | Awaiting a newly rotated credential. Office, phone, meeting, browser fallback and cancellation passed with a mocked transport. |

The integrated browser commands own a production HTTP server on an ephemeral loopback port and close it after each run. An occupied development port now produces a clear `EADDRINUSE` and exits 1. A separate development smoke served the Vite client on the HTTP port, verified that port 24678 was free and confirmed the HTTP port closed on exit.

After the suites exited, the Windows listener check found ports 3000, 24678, 5175 and 5180 free and found no CareerSim game or Vite test server listening on another port. Cleanup included the workspace development servers on 3000 and 5180. The port-3000 server had no connected clients when stopped.

## Remaining limitations

- Cloud voice still needs one live MP3 and caption in each of the three channels. Browser speech and captions are available now.
- The scene uses the authored full-body GLBs with its existing first-person laptop and forearms. The supplied floors have open doorways. Closed-door speech was exercised through the API and geometry fixtures.
- The branch designates the agency, furniture buyer and rejectors as phone contacts. Its phone proxy meshes have no humanoid rig. Players can reach these offscreen contacts by speech or through the typed-call accessibility setting.
- The standalone keyboard passed packaging and HTTP delivery. Its final placement at the workstation belongs to the shared scene work.
- Vite reports a 1.17 MB minified main JavaScript chunk (323 kB gzip). Verification used the local production server. External hosting and public rollout remain pending.

## Files changed for this verification

Paths in this table are relative to `storyboard_mock/dayone-sim/`.

| Area | Files |
| --- | --- |
| Local configuration and server | `.env.example`, `config.ts`, `api.ts`, `server.ts`, `package.json`, `README.md` |
| Asset loading and packaging | `vite.config.ts`, `scripts/verify-build.mjs`, `src/scene/characterModels.ts`, `src/scene/characterBuilder.ts`, `src/scene/OfficeViewport.tsx` |
| Automated verification | `tests/character-scene.test.mjs`, `tests/release-assets.test.mjs`, `tests/run-browser-suite.mjs`, `tests/scene-audit.mjs`, `tests/server-lifecycle.test.mjs`, `tests/speech.test.mjs`, `tests/speech-live.mjs` |
| Live provider smoke | `tests/gemini-live.mjs` renamed and generalized as `tests/provider-live.mjs`. Both named npm commands are available. |
| Character binaries | `public/characters/boss.glb`, `public/characters/boss.vrm`, `public/characters/manager.glb`, `public/characters/manager.vrm`, `public/characters/sales.glb`, `public/characters/sales.vrm` |
| Character binaries | `public/characters/product-analyst.glb`, `public/characters/product-analyst.vrm`, `public/characters/customer-bakery.glb`, `public/characters/customer-bakery.vrm`, `public/characters/customer-cafe.glb`, `public/characters/customer-cafe.vrm` |

Repository-relative changes also include `background/tools/smoke-test.mjs` and `background/tools/sales-playthrough.mjs` for fixture URLs with query strings, and `doc/Backend_Integration_Handoff.md`, `doc/Backend_Verification_Report.md` and this report, `doc/Release_Candidate_Verification.md`.

Concurrent workspace changes observed during testing belong to the shared keyboard and workstation work in `background/public/models/interiors/manifest.json`, `background/public/models/interiors/player-workstation.glb`, `background/public/models/interiors/keyboard.glb`, `background/tools/prepare-interiors.mjs` and `background/tools/prepare-keyboard.mjs`. The shared workspace also contained `doc/ATOX_Project_PPT_Submission_Content.md` and a temporary `background/tools/_gpu-probe.mjs`. The build used the shared model inputs as found.
