# Backend integration notes

The server accepts `space: { userPos, npcs, wallOccluders }` or those three fields at the top level of `/api/npc/respond`. Use `src/logic/conversationRouting.ts` for the shared types. Always choose only the nearest active unblocked NPC (3D distance strictly less than 15 metres); no sticky previous-speaker override. Use the returned `targetId` and handle `routing: walk_closer`. Phone context bypasses office routing and must include `channel: phone`; student dialogue entries should tag `conversationWith`.

The server confirms the listener before the client records a student turn. A stale phone ID cannot override office geometry. Office and telephone transcripts are isolated even when a visitor and a lead represent the same person. Analyst bakery and cafe visitors follow up on Alex's existing client requests. Sales walk-in bookings use the existing phone funnel.

`ai/` has local environment files but no server source. No `/api/ai/*` proxy is enabled or assumed. `AI_BACKEND_URL` is reserved until that server's actual contract can be inspected.

Use `npm run test:gemini-live` for a real Google call. Use `npm run test:browser-state` and `npm run test:playthrough` against an offline local server for repeatable browser checks. Both browser suites send player actions to Express. The 3D suite uses the actual scene geometry and the recovery suite checks the saved work, report, replay and both directions of role switching. The verification report records the results and known gaps. [Backend verification report](Backend_Verification_Report.md)

Both physical paths passed with the real office API. The studio path follows the south wall around the plant, and the test waits for the rendered laptop before interacting with it. The game server on port 3000 returned a live Gemini reply to an in-office cafe follow-up.
