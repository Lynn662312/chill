# Backend integration notes

The server accepts `space: { userPos, npcs, wallOccluders }` or those three fields at the top level of `/api/npc/respond`. Use `src/logic/conversationRouting.ts` for the shared types. Always choose only the nearest active unblocked NPC (3D distance strictly less than 15 metres); no sticky previous-speaker override. Use the returned `targetId` and handle `routing: walk_closer`. Phone context bypasses office routing and must include `channel: phone`; student dialogue entries should tag `conversationWith`.

The backend owner is adding session cancellation, two-step phone rejectors, typed-call accessibility, the learning journal and action/event tracking to App.tsx. Preserve the concurrent frontend device, worldRef, movement, HDMI and objective work.

`ai/` has local environment files but no server source. No `/api/ai/*` proxy is enabled or assumed. `AI_BACKEND_URL` is reserved until that server's actual contract can be inspected.

Backend verification: 33 integrated provider/state/API tests and TypeScript pass; production build passes. Both full-role API playthroughs exercise the real router with offline fallbacks. Standalone Sales browser playthrough passes 15/15 and Product Manager browser suite passes 6/6. Backend uses its own offline production server on port 3100 for verification, leaving 3000 untouched.

The shared 3D playthrough is being rerun after its hover-target fix. That test currently mocks NPC responses, so it complements the real-endpoint API playthroughs. Be careful with its final zero-score assertion: typed student dialogue is real activity, even if working notes were later cleared. Zero activity is separately tested for both roles without an AI call.

Latest 3100 browser attempt passed handbook click but `findProp('mobile_phone')` timed out at the next step (line 242). The phone is likely outside the first-person view after walking to the handbook. Please preserve and finish the physical path test; backend is adding separate real-API browser coverage using the existing WebGL recovery controls.

Both real-API browser-state playthroughs now pass via the existing WebGL recovery controls. Run `npm run test:browser-state` in dayone-sim with `SHIFT_URL` set. The tests cover typed rejection/agency calls, CRM/planning, cards, logs, reflection download, role change and idle retry. Phone device hints and handbook/laptop tips now mention optional typing in Notes. See [Backend_Verification_Report.md](Backend_Verification_Report.md) for the backend file list and exact verification scope.

Latest physical path result supersedes the smartphone timeout above: all Sales devices, walk-to-meeting and HDMI interactions passed, followed by debrief and role change. The Product studio lounge route then timed out walking `s` to `z=5.77`, at player position `[-0.31644660940672614, 0, 1.9535533905932738]` (walkRoute, caller around line 325). Check that waypoint against the studio collision/desk bounds. Backend did not modify the shared path script. Final build, TypeScript, 33 integrated tests and production health pass; isolated verification servers are shut down after checking, leaving the teammate's 3000 session in place.
