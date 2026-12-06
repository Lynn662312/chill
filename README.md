# careersim

CareerSim is a browser-based 3D career simulation where learners experience a realistic first workday as a Sales Executive or Product Analyst before choosing a course or career.

## 1. Run CareerSim locally

### First-time setup

Install Node.js 24.x with npm, Git and Git LFS. The commands below use Windows PowerShell. On macOS or Linux, use `npm` wherever you see `npm.cmd`. [Node.js 24 downloads](https://nodejs.org/en/download/archive/v24) · [Git downloads](https://git-scm.com/downloads) · [Git LFS](https://git-lfs.com/)

From the directory where you keep your projects, clone the release candidate. This branch contains both playable roles and the six character models. The Git LFS filter downloads the models used by the game.

```powershell
git lfs install
git clone --depth 1 --single-branch --branch backup/deploy-rc --config "lfs.fetchinclude=background/public/models/**,storyboard_mock/dayone-sim/public/characters/**,storyboard_mock/dayone-sim/public/models/**" https://github.com/Lynn662312/chill.git careersim
cd careersim/storyboard_mock/dayone-sim
npm.cmd ci
npm.cmd run dev
```

Open the game and choose **Become a Sales** or **Become a Product Analyst**. One server runs the 3D game and its API. Both roles work immediately with scripted dialogue, browser speech and deterministic scoring. Keep the terminal open while playing and press `Ctrl+C` there to stop. [Play on localhost:3000](http://localhost:3000)

### Run an existing checkout

From the repository root, run the following commands. If your terminal is already in `dayone-sim`, use just the second line. Run `npm.cmd ci` in that folder on first use or after the package lock changes.

```powershell
cd storyboard_mock/dayone-sim
npm.cmd run dev
```

### Enable live AI or cloud speech

API keys are optional. For live NPC replies, meeting questions and debrief wording, create a local `.env` in **`storyboard_mock/dayone-sim/`** and choose one text provider. These PowerShell commands preserve an existing file.

```powershell
if (!(Test-Path -LiteralPath .env)) { Copy-Item -LiteralPath .env.example -Destination .env }
notepad .env
```

On macOS or Linux, run `test -f .env || cp .env.example .env` from the same directory and open `.env` in your editor.

| Provider | Set in `.env` | Where to get the key |
| --- | --- | --- |
| Gemini | `AI_PROVIDER=gemini`, `GEMINI_MODEL=gemini-3.5-flash-lite` and your `GEMINI_API_KEY` | [Google AI Studio](https://aistudio.google.com/api-keys) |
| OpenAI | `AI_PROVIDER=openai`, `OPENAI_MODEL=gpt-5.4-mini` and your `OPENAI_API_KEY` | [OpenAI API keys](https://platform.openai.com/api-keys) |

Put each setting on its own line. Keep keys in this ignored server file under the exact names above. Vite exposes variables prefixed with `VITE_` to browser code. Leave `AI_BACKEND_URL` blank and restart the server after editing `.env`.

The health endpoint shows the selected `provider` and whether it sees a key (`hasApiKey`). To verify a real reply, run `npm.cmd run test:gemini-live` or `npm.cmd run test:openai-live` for the provider you configured. A successful run reports `fallback=false` for all three AI routes. [Local API health](http://localhost:3000/api/health)

For ElevenLabs playback, put a newly rotated `ELEVENLABS_API_KEY` and `ELEVENLABS_KEY_ROTATED=true` together in the same `.env`. Restart the server and run `npm.cmd run test:tts-live` to check office, phone and meeting speech. Leaving voice settings at their defaults uses browser speech and captions.

### Production and tests

To serve the production build locally, stop the development server and run both commands from `storyboard_mock/dayone-sim/`. Open the same game URL.

```powershell
npm.cmd run build
npm.cmd start
```

To run the automated tests, install the shared office test dependencies once. Start these commands in `storyboard_mock/dayone-sim/`.

```powershell
npm.cmd --prefix ../../background ci
npm.cmd test
npm.cmd run lint
```

For browser tests, install Chromium once and build the client. The suites start and stop their own local servers.

```powershell
npm.cmd --prefix ../../background exec -- playwright install chromium
npm.cmd run build
npm.cmd run test:browser-state
npm.cmd run test:playthrough
npm.cmd run test:scene
```

### Common startup issues

- **`EADDRINUSE` on port 3000.** Check the health endpoint first. If CareerSim is already running, open that instance or stop it with `Ctrl+C` in its terminal. To use another port, set `PORT=3001` in the local `.env`, restart, and open the new URL. [Check port 3000](http://localhost:3000/api/health) · [Play on port 3001](http://localhost:3001)
- **`Missing script: "de"` or a missing `package.json`.** Run `npm.cmd run dev` from `storyboard_mock/dayone-sim/`.
- **A model is missing or the build reports an invalid GLB.** From the repository root, run `git lfs pull --include="background/public/models/**,storyboard_mock/dayone-sim/public/characters/**,storyboard_mock/dayone-sim/public/models/**"`, then restart the game or rebuild.

## 2. Project structure

- `storyboard_mock/dayone-sim/` — main React, Three.js and Express application: role selection, 3D office, devices, simulated laptop/phone interfaces, NPC conversations, scoring and debrief.
- `background/` — shared office layouts, collision data, 3D asset preparation tools, runtime models and scene smoke tests.
- `ai/` — the server-side character voice catalog, ElevenLabs speech bridge and audio clip cache used by the main app. [Character integration notes](ai/README.md)
- `doc/` — product proposal, production specification, asset audits, integration notes and verification reports.
- `3d_assets/` — source 3D artwork and Hi3D-generated files used during asset preparation.

## 3. Supported and used technology

- React and TypeScript for the application UI and simulation state.
- Three.js for the 3D office, camera, collision, props, characters and movement.
- Vite for the frontend build and development server.
- Node.js and Express for server-side provider calls and simulation APIs.
- Gemini and OpenAI for optional server-side NPC dialogue, meeting questions and debrief wording.
- Browser speech recognition and speech synthesis, with optional ElevenLabs integration for higher-quality TTS.
- glTF/GLB assets for runtime 3D models.
- **Hi3D is used for 3D asset generation** and office/prop preparation.

## 4. Expansion and future impact

CareerSim is designed as a reusable simulation platform. New career modules can reuse the same office, device system, event engine, scoring safeguards and debrief while adding new roles, tasks, files, customers and workplace decisions.

Future versions will add more career simulations, richer face-expression-aware context, better character animation, more realistic voice conversations and practitioner-reviewed workplace scenarios.

The intended impact is:

- Secondary-school students can experience a career before choosing a course.
- University students can practise hands-on job tasks instead of relying only on lectures.
- Companies can let people experience workflows and job tasks without requiring physical attendance.
- Educators and employers can review deterministic learning evidence without treating the simulation as a hiring test.

## 5. Special thanks

Special thanks to:

- **Hi3D** for 3D asset generation and workplace visualization support.
- **ElevenLabs** for voice and text-to-speech experimentation.
- The Gemini and OpenAI platform teams for server-side AI provider tooling.
- The project teammates and reviewers who tested the office flow, dialogue, devices and career scenarios.

Project requirements and verification results are in the [project proposal](doc/CareerSim_Project_Proposal.md), [production specification](PRODUCTION_SPEC.md), [asset audit](doc/Asset_Requirements_Audit.md), [backend verification report](doc/Backend_Verification_Report.md), and [release candidate report](doc/Release_Candidate_Verification.md).
