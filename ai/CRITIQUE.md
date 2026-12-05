# CareerSim AI integration critique

This is a baseline audit of `feat/ai-characters` at `5ce30ad`. Each numbered finding can be reviewed on its own. I checked the production spec, storyline, storyboard app, character files, and inob packages.

## Game and character integration

1. **The game uses the new AI characters. False.** The storyboard posts to `/api/npc/respond` and builds people from Three.js primitives. It has no caller for `/api/ai/chat` and no loader for these character files. The tracked `origin/3d-game` snapshot also has no reference to the new API or assets.
2. **The AI backend is ready to run. False.** `brain/serverRoute.ts` exports a factory. The inob server scripts run a different API and default to the inob sample folder. There is no entry point serving the CareerSim API and its character assets together.
3. **The characters are still static A-pose files. False for the current exports.** All six current GLBs have skins, 20 named clips, 11 morph targets, and about 15,700 triangles each. All six VRMs have a 55-bone humanoid mapping. The earlier asset measurements refer to raw inputs. File counts alone do not prove realistic poses, lip sync, or frame rate inside the office.
4. **The asset export performs GLB → VRM → GLB. False as written.** The script exports both formats from the same Blender rig. It reimports the VRM and one VRMA after the GLB export to check them. The reimported rig does not produce that GLB. Rebuilding also requires the untracked source GLBs in `.raw_models` and Blender's VRM extension.
5. **Every character has exactly 20 distinct VRM motion files. False.** The bakery object has 20 extra `.001.vrma` files. Its manifest advertises 40 clips. The VRM renderer loads them one request at a time during startup. The binary checks do not exercise a browser loader or actual playback.
6. **The AI chooses only motions its character can play. False on the CareerSim route.** The brain advertises the same 20 body clips even for phone-only proxies. It accepts unvalidated tags. The old test passes output through inob's validator after the API responds. The actual route skips that validator.
7. **Role switching and no-teleport are integrated. False.** A helper lists role rosters, but only the Sales exclusion is checked on one API path and only when progress includes a role. The backend cannot enforce avatar selection, active spawns, waypoints, or attachment to the laptop and HDMI plug. Those need the scene caller.

## Hearing, memory, and progress

8. **Blocked means no listen on every route. False.** `/chat` accepts a supplied target ahead of the nearest eligible NPC and accepts direct local chat without a scene snapshot. `/hear` can also redirect an utterance. Hearing decisions use rounded distances in one path, so a character just inside 15 m can be rejected.
9. **Conversation context is isolated per playthrough. False.** History and hearing logs are keyed only by character ID and shared across requests. A new player can inherit a previous player's context. Phone speech can be logged twice for a nearby buyer, and local listeners can see the wrong addressee on a phone utterance.
10. **Context and cache results prove token savings. False.** The builder recreates text before comparing hashes. It sends the same user utterance in the hearing log and as a history message. A repeated local hash measures prompt similarity. Only provider usage can confirm billed cached tokens.
11. **The manager and boss observe actual progress. Partly implemented.** The observer translates a supplied snapshot into qualitative lines. The game never supplies that snapshot to this API. Partial snapshots can throw, and staff impressions can imply knowledge of private notes or the far end of a phone call.

## Phone, voices, and providers

12. **The 50-number funnel runs through the AI API. False.** The 19 rejector records exist. The route accepts a requested step without tracking pickup, a user reply, or hang-up. The 28 no-pickups, 3 buyers, Batch 2 unlock, and call state are not routed by that API. The storyboard uses its own lead and outcome logic.
13. **Every rejector has a unique voice. False for the 19 answered numbers.** There are eight configured rejector voices shared across 19 lead records. The lines differ by lead. The 28 no-pickups should stay silent. The original descriptions support eight rejector archetypes and distinct lines, with per-number voice uniqueness a separate gap.
14. **ElevenLabs playback and caching are integrated. False.** The CareerSim handler returns voice metadata but never calls the bridge. The test synthesizes directly, so it cannot catch that gap. The in-memory cache neither deduplicates simultaneous misses nor survives a restart. Configured voice IDs alone do not prove how Malaysian the voices sound.
15. **The OpenAI-compatible path is verified end to end. False.** The original preview only builds a request. The actual route accepts provider URL and key overrides from the request, lacks a timeout and failover, and can return empty provider output as success. The public health response shows configuration flags, which do not prove connectivity.
16. **A clean checkout can install and reproduce the verification. False.** There is an inob npm lockfile, but no CareerSim setup guide or `requirements.txt`. The root ignore rule hides `ai/.env.example`. The existing tests reach into built package internals, and the so-called end-to-end test never starts an HTTP listener or a browser renderer. Its static asset and registry checks passed in this checkout. The sandbox blocked its first live Ollama connection, so it never reached ElevenLabs.

## Status after the fixes

| Finding | Status |
| --- | --- |
| 1 | The Day One office loads the approved character models and sends dialogue, meeting and evaluation requests through the shared provider router. |
| 2 | A single CareerSim server now hosts dialogue, phone calls, audio and assets. |
| 3 | The six exported GLBs have 21 motion clips, 55 skin joints and 11 morph targets each. The office frame rate and visual quality still need review in the office scene. |
| 4 | Blender reimports each exported VRM and its 21 VRMA clips before writing the final GLB. All six assets were rebuilt and compressed. |
| 5 | Removed the 20 duplicate bakery clips. VRMA loads now run in groups of four. |
| 6 | The HTTP route now validates actions and faces against the selected character's inob menu. Unbound facial presets are out of the menu. |
| 7 | The API returns the player GLB and allowed NPCs for the selected role. Physical paths, collision and prop anchors remain scene work. |
| 8 | Scene chat requires positions and resolves the nearest active, unblocked NPC at strictly less than 15 m. |
| 9 | The API isolates context per playthrough and per character. Nearby NPCs can retain both sides of a scene conversation when they have a clear line of sound to each speaker. They receive only the player's voiced half of a phone turn. |
| 10 | The prompt contains each past utterance once. Local cache hits track prefix reuse. Provider usage reports token caching separately. |
| 11 | The API tracks call outcomes and validates scene progress fields. The office still needs to supply its progress snapshots. |
| 12 | The server routes the 50 numbers and enforces call state, the two-step rejection, the Apex gate and buyer outcome events. |
| 13 | The 19 rejectors share eight premade voice IDs. Each lead has its own lines and a speed variation within its voice group. Unique underlying voices for all 19 are still absent. |
| 14 | The runtime fetches allowed audio through the CareerSim API. The in-memory cache deduplicates concurrent requests and resets when the server restarts. |
| 15 | The OpenAI-compatible route uses server configuration and has timeout and fallback coverage in the HTTP tests. Live Ollama passed. The OpenAI and Gemini request contracts passed against mocked endpoints. |
| 16 | The setup guide, requirements file and visible environment template are present. HTTP tests start the actual service and mock the provider responses. |

17. **Closing the tester partition always placed it between Manager and the player. False.** The partition stayed one metre from the player when Manager moved closer. The tester now places it halfway between their positions. At zero distance they share a point.
18. **The office used the approved carry animation. False in the original storyboard.** The Day One player now switches to the exported carry clips when the laptop is equipped.
19. **A successful TTS response always contained audio. False.** The bridge accepted an error message if the provider labelled it as MPEG audio. It now checks for an ID3 or MPEG frame header before caching. The route test sends a mislabelled response and verifies that the next request can recover.
