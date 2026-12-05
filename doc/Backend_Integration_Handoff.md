# Backend integration notes

The server accepts `space: { userPos, npcs, wallOccluders }` or those three fields at the top level of `/api/npc/respond`. Use `src/logic/conversationRouting.ts` for the shared types. Always choose only the nearest active unblocked NPC (3D distance strictly less than 15 metres); no sticky previous-speaker override. Use the returned `targetId` and handle `routing: walk_closer`. Phone context bypasses office routing and must include `channel: phone`; student dialogue entries should tag `conversationWith`.

The server confirms the listener before the client records a student turn. A stale phone ID cannot override office geometry. Office and telephone transcripts are isolated even when a visitor and a lead represent the same person. Analyst bakery and cafe visitors follow up on Alex's existing client requests. Sales walk-in bookings use the existing phone funnel.

The external character branch at `cf28a1a` uses a session token, multiple acoustic listeners and a different Analyst roster. CareerSim keeps its four simulation routes and its own role memory. The local voice route reuses the reviewed ElevenLabs bridge and clip cache. Set a newly rotated server-side `ELEVENLABS_API_KEY` to enable cloud playback. `AI_BACKEND_URL` remains reserved.

Use `npm run test:gemini-live` for a real Google call. Use `npm run test:browser-state` and `npm run test:playthrough` against an offline local server for repeatable browser checks. Both browser suites send player actions to Express. The 3D suite uses the actual scene geometry and the recovery suite checks the saved work, report, replay and both directions of role switching. The verification report records the results and known gaps. [Backend verification report](Backend_Verification_Report.md)

The studio test follows the south wall around the plant. Both physical paths wait for the rendered laptop before interacting with it. On 6 December the Gemini smoke generated a live visitor reply, a panel question and report feedback. The game server on port 3000 was configured for OpenAI and returned a live bakery visitor reply.

The selective merge of `feat/ai-characters@cf28a1a` places the reviewed speech bridge and clip cache under `ai/`. The server module paths under `speech/` still export them. The 15 character voice settings live in `ai/voices.json`. Abandoning a game request cancels its provider transport, including any pending OpenAI retry. The feature branch's location, hearing, lead-index and grading contracts differ from the integrated simulation.

The current role-model validator rejected both incoming player GLBs. It measured the feet below its 5 cm origin tolerance and the Sales model above its 2.05 m height limit. The existing character renderer continues to own poses, collision and laptop carry. The original assets and authoring tools are available in the feature parent commit.
