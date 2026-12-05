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

For office conversation requests, supply `space: { userPos, npcs, wallOccluders }` (or the three fields at top level). Positions use `{x,y,z}` in metres. Each NPC has `{id,position,active}`; each occluder has `{id,min,max,kind?,open?,active?}` with 3D bounds. Walls, partitions and closed doors block the line between speaker and listener. Only the nearest active unblocked NPC strictly under 15 m receives the speech. An open door does not block. The response adds `targetId` and `routing`; `walk_closer` contains a short hint without calling AI. Legacy requests without spatial data remain supported for scheduled NPC greetings. Phone requests use `channel: "phone"` and isolate that remote participant's history via `conversationWith`.

The integrated Sales list has exactly **28 no-pickups, 19 two-step rejectors and 3 buyers** (#29, #37, #44). Rejectors answer, wait for your introduction, then reject and hang up. Batch 2 remains locked until the agency request. Notes contains an optional **Allow typing during phone calls** checkbox. Input method does not affect the score.

`simulationEvents.ts` defines role, time/action/state triggers, effects, skill tags, learn cards, fallback lines and debrief records. Action logs and learn cards are available in Notes; the report includes moments that mattered, subject/resource links and unscored reflection. Download the learning journal before retrying to retain it. Retry cancels pending requests, speech callbacks and delayed calls/arrivals and clears the session; accessibility preference remains selected.

`npm run build` packages the UI, the updated Blender interiors, supplied Hi3D models and model library notices in `dist/`. Run the Express server with `NODE_ENV=production` to serve the build and the simulation API together.

Run `npm test` for provider, API, spatial, event, score, funnel, retry and both-role API playthrough tests. Run `npm run lint` and `npm run build` for TypeScript and production checks. The browser tooling lives in `background/`; its dependencies must also be installed. `npm run test:playthrough` runs the integrated 3D path checks against `SHIFT_URL` (default localhost:3000).

`npm run test:browser-state` uses the existing WebGL recovery controls to test both roles against the real local API, including typed phone calls, CRM/planning work, debrief, reflection export and clean retry. Audio completion is simulated; API calls are not mocked. Use an offline server with blank provider keys for a deterministic fallback run. The separate 3D path test covers movement and model interactions.

[Production spec](../../PRODUCTION_SPEC.md) · [Storyline](../../STORYLINE.md) · [Asset checklist](../../doc/Asset_Requirements_Audit.md)
