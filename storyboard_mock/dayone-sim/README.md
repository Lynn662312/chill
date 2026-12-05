# Running the integrated game

Use Node.js 24, Git and Git LFS. From the repository root, download the runtime models and start the app.

```sh
git lfs install
git lfs pull --include="background/public/models/**"
cd storyboard_mock/dayone-sim
npm install
npm run dev
```

Open [CareerSim on localhost](http://localhost:3000). On Windows PowerShell, use `npm.cmd` if script execution is restricted.

Both buttons launch the same simulation server. **Become a Sales** starts the Sales Executive shift on the BeliFlow sales floor. **Become a Product Analyst** starts the product planning shift in the Product Manager studio. Walk with WASD or the arrow keys, drag to look, and use V to switch views. Click the handbook for the desk and colleague PC passwords. Carry the laptop to the glass meeting room to present.

Create `.env` in **this server directory**, preserving any existing file:

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
```

The template defaults to `AI_PROVIDER=gemini`. Set `GEMINI_API_KEY` and `GEMINI_MODEL` to an available model ID for your Google project. Gemini uses the [official Google GenAI SDK](https://github.com/googleapis/js-genai) with JSON schema output. Alternatively set `AI_PROVIDER=openai`, `OPENAI_API_KEY` and `OPENAI_MODEL`; the existing OpenAI Responses API adapter retains `gpt-5.4-mini` as its default when the model is blank. Restart after changing `.env`.

`config.ts` resolves `.env` relative to its own server directory, even if the process starts from the repository root. Existing process environment variables take precedence. Never put keys in `VITE_*` variables or browser code. Root and project ignore rules exclude local `.env*` files except the safe example.

`AI_BACKEND_URL` and `ELEVENLABS_API_KEY` are reserved. The repository's `ai/` folder has no actual service implementation; its local environment files are not proof of a running external project. No `/api/ai/hear`, `/api/ai/chat`, `/api/ai/phone-reject` or `/api/ai/health` contract is guessed or connected. Inspect the teammate's server before enabling a compatibility proxy. Browser voice contracts are unchanged.

The stable endpoints are `GET /api/health`, `POST /api/npc/respond`, `POST /api/meeting/question` and `POST /api/evaluate`. Health reports provider and boolean key availability, never credentials or URLs. Provider errors return HTTP 200 with a valid scripted payload and `fallback: true`; invalid requests return 400. Zero activity returns 0 without an AI call. All scores are deterministic and capped by completed activity; the model only phrases feedback.

For player speech, send `channel: "desk"` and `space: { userPos, npcs, wallOccluders }`. The API also accepts those three fields at the top level. Positions are `{x,y,z}` in metres. NPCs have `{id,position,active,hidden?}`. Walls, glass partitions and doors have `{id,min,max,kind?,open?,active?}` with 3D bounds. The nearest visible, active NPC within a clear line of speech and strictly below 15 m hears the utterance. Set `kind: "door", open: true` for an open doorway. The server returns the selected `targetId` even if the client previously selected someone else. When the player supplies no geometry or nobody can hear, the API returns `routing: "walk_closer"` without contacting a provider. Scheduled NPC greetings can still use a named character without geometry. Remote calls use `channel: "phone"` and `characterId`. Each student turn is recorded against the confirmed listener and channel.

For a new Gemini setup, create a key for your Google project in AI Studio. The verified model in this workspace is `gemini-3.5-flash-lite`, which Google lists with free-tier text input and output. Put the key and model ID in the server's local `.env`. [AI Studio keys](https://aistudio.google.com/api-keys) · [Google model pricing](https://aistudio.google.com/docs/pricing#gemini-3.5-flash-lite)

Run `npm run test:gemini-live` from this directory to check the configured Google project. It starts an isolated local API and sends one synthetic Analyst visitor question to Gemini. A pass requires a structured reply with `fallback: false`. The regular test suite runs offline. Health shows whether the server found the key and model. If starting the game reports `EADDRINUSE`, check [the running server](http://localhost:3000/api/health). Restart that instance after changing its environment.

The integrated Sales list has exactly **28 no-pickups, 19 two-step rejectors and 3 buyers** (#29, #37, #44). Rejectors answer, wait for your introduction, then reject and hang up. Batch 2 remains locked until the agency request. Notes contains an optional **Allow typing during phone calls** checkbox. Input method does not affect the score.

`simulationEvents.ts` defines role, time/action/state triggers, effects, skill tags, learn cards, fallback lines and debrief records. Action logs and learn cards are available in Notes; the report includes moments that mattered, subject/resource links and unscored reflection. Download the learning journal before retrying to retain it. Retry cancels pending requests, speech callbacks and delayed calls/arrivals and clears the session; accessibility preference remains selected.

`npm run build` packages the UI, the updated Blender interiors, supplied Hi3D models and model library notices in `dist/`. Run the Express server with `NODE_ENV=production` to serve the build and the simulation API together.

Run `npm test` for provider, API, spatial, event, score, funnel, retry and both-role API playthrough tests. Run `npm run lint` and `npm run build` for TypeScript and production checks. The browser tooling lives in `background/`; its dependencies must also be installed. `npm run test:playthrough` runs the integrated 3D path checks against `SHIFT_URL` (default localhost:3000).

`npm run test:browser-state` uses the existing WebGL recovery controls to test both roles against the real local API, including typed phone calls, CRM/planning work, debrief, reflection export and clean retry. Audio completion is simulated; API calls are not mocked. Use an offline server with blank provider keys for a deterministic fallback run. The separate 3D path test covers movement and model interactions.

[Production spec](../../PRODUCTION_SPEC.md) · [Storyline](../../STORYLINE.md) · [Asset checklist](../../doc/Asset_Requirements_Audit.md)
