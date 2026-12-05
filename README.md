# careersim

CareerSim is a browser-based 3D career simulation where learners experience a realistic first workday as a Sales Executive or Product Analyst before choosing a course or career.

## 1. Project structure

- `storyboard_mock/dayone-sim/` — main React, Three.js and Express application: role selection, 3D office, devices, simulated laptop/phone interfaces, NPC conversations, scoring and debrief.
- `background/` — shared office layouts, collision data, 3D asset preparation tools, runtime models and scene smoke tests.
- `ai/` — character assets, persona/brain experiments, voice/TTS integration work and AI service prototypes. Contracts must be verified before connecting it to the main app.
- `doc/` — product proposal, production specification, asset audits, integration notes and verification reports.
- `3d_assets/` — source 3D artwork and Hi3D-generated files used during asset preparation.

## 2. Run locally and configure API keys

Requirements: Node.js 24, Git and Git LFS.

```powershell
git lfs install
git clone --branch 3d-game https://github.com/Lynn662312/chill.git careersim
cd careersim
git lfs pull --include="background/public/models/**"
cd storyboard_mock/dayone-sim
npm.cmd install
if (!(Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
```

Set provider credentials only in the server-side `.env` file. Never use `VITE_*` variables for secrets.

```dotenv
AI_PROVIDER=gemini
GEMINI_API_KEY=your_gemini_key
GEMINI_MODEL=your_enabled_gemini_model

# Optional alternative provider
OPENAI_API_KEY=
OPENAI_MODEL=gpt-5.4-mini

# Optional voice service; keep the key local and rotate exposed keys
ELEVENLABS_API_KEY=
PORT=3000
```

Start the application:

```powershell
npm.cmd run dev
```

Open [http://localhost:3000](http://localhost:3000). Check [http://localhost:3000/api/health](http://localhost:3000/api/health) for provider status without exposing secrets.

Useful commands:

```powershell
npm.cmd test
npm.cmd run lint
npm.cmd run build
npm.cmd run test:playthrough
npm.cmd run test:browser-state
npm.cmd run test:gemini-live
```

If an AI provider is unavailable, the app uses scripted dialogue and deterministic scoring so the simulation remains playable.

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

See the [project proposal](doc/CareerSim_Project_Proposal.md), [production specification](PRODUCTION_SPEC.md), [asset audit](doc/Asset_Requirements_Audit.md), and [backend verification report](doc/Backend_Verification_Report.md) for detailed requirements and current limitations.
