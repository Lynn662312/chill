# Running the integrated game

Use Node.js 24, Git and Git LFS. From the repository root, download the runtime models and start the app.

```sh
git lfs install
git lfs pull --include="background/public/models/**,storyboard_mock/dayone-sim/public/characters/*.glb,storyboard_mock/dayone-sim/public/models/**"
cd storyboard_mock/dayone-sim
npm install
npm run dev
```

Open [CareerSim on localhost](http://localhost:3000). On Windows PowerShell, use `npm.cmd` if script execution is restricted.

Both buttons launch the same simulation server. **Become a Sales** starts the Sales Executive shift on the BeliFlow sales floor. **Become a Product Analyst** starts the product planning shift in the Product Manager studio. Walk with WASD or the arrow keys, hold Shift to walk faster, drag to look, and use V to switch views. Click the handbook for the desk and colleague PC passwords. Carry the laptop to the glass meeting room to present.

Use the gear or Esc to pause. Esc closes an open device first and resumes an open pause menu. The menu also offers a confirmed restart or return to role selection. Pausing freezes the shift and stops microphone capture and speech; pending AI replies are cancelled. Resume preserves your progress. Restart clears the entire shift, including calls, notes, devices and typing preference.

Create `.env` in **this server directory**, preserving any existing file:

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
```

The template defaults to `AI_PROVIDER=gemini`. Set `GEMINI_API_KEY` and `GEMINI_MODEL` to an available model ID for your Google project. Gemini uses the [official Google GenAI SDK](https://github.com/googleapis/js-genai) with JSON schema output. Alternatively set `AI_PROVIDER=openai`, `OPENAI_API_KEY` and `OPENAI_MODEL`; the existing OpenAI Responses API adapter retains `gpt-5.4-mini` as its default when the model is blank. Restart after changing `.env`.

`config.ts` resolves `.env` relative to its own server directory, even if the process starts from the repository root. Host environment variables take precedence for text providers. Keep credentials server-side. Root and project ignore rules exclude local `.env*` files except the safe example.

The server uses the ElevenLabs bridge from `origin/feat/ai-characters` at `cf28a1a`. After replacing the retired key, put the new `ELEVENLABS_API_KEY` and `ELEVENLABS_KEY_ROTATED=true` together in this directory’s ignored `.env` and restart. Run `npm run test:tts-live` to verify MP3 delivery for one office, phone and meeting line. Captions arrive with each reply. An `audioId` allows the browser to play an approved line through `GET /api/speech/:audioId`. Browser speech handles missing credentials, unavailable audio and blocked playback. `AI_BACKEND_URL` remains reserved for a compatible external service.

The stable endpoints are `GET /api/health`, `POST /api/npc/respond`, `POST /api/meeting/question` and `POST /api/evaluate`. Health reports provider and boolean key availability, never credentials or URLs. Provider errors return HTTP 200 with a valid scripted payload and `fallback: true`; invalid requests return 400. Zero activity returns 0 without an AI call. All scores are deterministic and capped by completed activity; the model only phrases feedback.

For player speech, send `channel: "desk"` and `space: { userPos, npcs, wallOccluders }`. The API also accepts those three fields at the top level. Positions are `{x,y,z}` in metres. NPCs have `{id,position,active,hidden?}`. Walls, glass partitions and doors have `{id,min,max,kind?,open?,active?}` with 3D bounds. The nearest visible, active NPC within a clear line of speech and strictly below 15 m hears the utterance. Set `kind: "door", open: true` for an open doorway. The server returns the selected `targetId` even if the client previously selected someone else. When the player supplies no geometry or nobody can hear, the API returns `routing: "walk_closer"` without contacting a provider. Scheduled NPC greetings can still use a named character without geometry. Remote calls use `channel: "phone"` and `characterId`. Each student turn is recorded against the confirmed listener and channel.

For a new Gemini setup, create a key for your Google project in AI Studio. The verified model in this workspace is `gemini-3.5-flash-lite`, which Google lists with free-tier text input and output. Put the key and model ID in the server's local `.env`. [AI Studio keys](https://aistudio.google.com/api-keys) · [Google model pricing](https://aistudio.google.com/docs/pricing#gemini-3.5-flash-lite)

Run `npm.cmd run test:gemini-live` to verify the configured Google key and model. The smoke starts an isolated Gemini server and sends synthetic NPC, meeting and grading requests. Each must return `fallback=false`, and the score must match the simulation engine. The smoke works when the game itself selects OpenAI. A `network_access_denied` fallback means the server process needs outbound HTTPS to Google. The regular tests run offline. On Windows, an `EADDRINUSE` error means another server owns the port. Check the running provider before restarting the instance you own. [Local API health](http://localhost:3000/api/health)

The integrated Sales list has exactly **28 no-pickups, 19 two-step rejectors and 3 buyers** (#29, #37, #44). Rejectors answer, wait for your introduction, then reject and hang up. Batch 2 remains locked until the agency request. Notes contains an optional **Allow typing during phone calls** checkbox. Input method does not affect the score.

`simulationEvents.ts` defines role, time/action/state triggers, effects, skill tags, learn cards, fallback lines and debrief records. Action logs and learn cards are available in Notes; the report includes moments that mattered, subject/resource links and unscored reflection. Download the learning journal before retrying to retain it. Retry cancels pending requests, speech callbacks and delayed calls/arrivals and clears the session; accessibility preference remains selected.

`npm run build` packages the UI, character GLBs and VRMs, shared interiors, keyboard and model notices in `dist/`. The build checks binary structure, copied model bytes and credential exposure. Run `npm start` from this project to serve the build and the simulation API together using Node.js 24. Keep the repository layout for the server imports from `ai/` and `background/`.

The existing character loader reads `public/characters/<role>.glb` for the player, boss, manager and visitors. The Analyst office also loads Sales Alex. Each GLB includes its 21 animation clips. The corresponding VRMs ship alongside them. Sales visitors appear when the simulation schedules their arrival.

Run `npm test` for provider, API, spatial, event, score, asset and lifecycle tests. Run `npm run lint` and `npm run build` for TypeScript and production checks. The browser tooling also needs the dependencies in `background/`. After building, `npm run test:playthrough`, `npm run test:scene` and `npm run test:browser-state` each start an isolated production server on a free loopback port and close it on exit. Set `SHIFT_URL` only when deliberately testing an existing server.

`npm run test:browser-state` covers typed calls, CRM and planning work, debrief, reflection export and clean retry. The browser fixtures use scripted text and simulate cloud speech failure. The 3D playthrough covers movement, physical HDMI interactions and the meeting reminder. Run `npm run test:openai-live` and `npm run test:gemini-live` for real NPC, meeting and evaluation responses. Each sends synthetic shift data and exits with a failure if the provider falls back.

[Production spec](../../PRODUCTION_SPEC.md) · [Storyline](../../STORYLINE.md) · [Asset checklist](../../doc/Asset_Requirements_Audit.md)
