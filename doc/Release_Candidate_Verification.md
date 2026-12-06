# CareerSim final hackathon release verification

6 December 2026, Malaysia time. Branch: `backup/deploy-rc`; work began at `8515474`. During verification, another process committed `ad929c0`, including the game changes, video work and two small UI edits. That history was preserved. This report is included in the final release commit; `git log -1` identifies it. This agent performed no merge, push or deployment and did not modify, stage or commit demo-video files.

## Movement and physical scene

The baseline was reproduced and inspected in rendered views. Movement ran at 3.1 m/s while the short authored walk cycle played at its original rate. Movement and animation also used different frame-delta caps, amplifying sliding on slow WebGL frames. Third-person strafing kept the body facing the camera heading. Exact idle selection was already correct for the supplied GLBs; an unsafe broad-name fallback was removed rather than blamed for the observed motion.

All six approved rigs remain. Embedded animations, humanoid bones, bind pose, scale and forward orientation were inspected. Explicit clip selection is:

| State | Clip |
| --- | --- |
| Standing | `Idle_Stand` |
| Walking / fast walking | `Walk` / `Walk_Fast` |
| Talking | `Talk_Gesture` |
| Sitting | `Idle_Sit` |
| Holding laptop | `Carry_Laptop` |
| Walking / fast walking with laptop | `Walk_Carry_Laptop` / `Walk_Fast_Carry_Laptop` |

No seated idle or excited talking fallback substitutes for standing or ordinary conversation. Gait rate follows actual collision-resolved travel and measured foot excursion. Normal walking is 1.05 m/s; Shift selects 1.65 m/s. Starts, stops and rotations are damped; walking clips retain cycle phase when switching and cross-fade over 0.25 seconds. NPCs slow through turns and brake at destinations. Movement and animation share one bounded delta.

The authored seated hip translation is compensated to align hips with the measured chair cushion. Laptop clearance checks both edges and sides, including intermediate turn angles. Hand and first-person prop offsets bring the underside into contact. A new playthrough assertion measures underside-to-wrist clearance. Collisions, role rosters and walkable routes remain enabled.

The prepared keyboard is mounted at the workstation facing the player, about 44 cm wide and 3.5 cm high. Its bottom rests 1 mm above the desk inlay. The office design and existing furniture heights remain. Devices retain the inclusive 2.2 m reach limit. Speech selects the nearest eligible NPC strictly below 15 m in 3D, with walls and closed doors blocking speech.

## Pause and reset

The compact labelled gear sits with the existing top-right controls. The dialog offers Resume, Restart this role and Return to role selection, traps keyboard focus, shows focus outlines and confirms loss of progress. Gameplay behind it is inert. Esc closes an existing device/modal first; otherwise it pauses, or resumes an open menu.

Pause preserves timer remainders and freezes the clock, deadlines, arrivals, reminders, NPC animation/locomotion, player input and phone counters. The render loop samples paused wall time without advancing the simulation. Held keys are cleared. Microphone capture, speech and queued audio stop. Request generations reject late replies even if a transport ignores abort; cancelled replies are not replayed.

Restart and role selection invalidate pending work, remount the scene and reset tasks, score, conversations, NPC directives, objectives, calls, notes, devices, laptop/HDMI state and typing preference. Role selection returns to the existing first page.

## Automated results

Commands run from `storyboard_mock/dayone-sim`. Browser suites own isolated production servers on ephemeral loopback ports and close them on exit. They use controlled AI/speech transports; this is not fresh live-provider verification.

| Exact command | Final result |
| --- | --- |
| `npm.cmd test` | PASS: 66/66, including paused deadlines, timer remainders, late aborted replies, reset isolation, clip selection, API/providers, scoring, routing, assets and audio fallback. |
| `npm.cmd run lint` | PASS: TypeScript exited 0. |
| `npm.cmd run build` | PASS: 52 binary models, six GLBs and six VRMs verified; 62 output files scanned for credential exposure. Keyboard packaged. |
| `npm.cmd run test:browser-state` | PASS: both role workflows, positive scored reports, replay/reset, and all pause lifecycle cases. Rerun after the concurrent UI edits; paused time advances by exactly zero, then resumed time by exactly one explicitly elapsed second. |
| `npm.cmd run test:scene` | PASS: 55 routes per office; 240 Sales and 180 Analyst frames, zero navigation-volume furniture intersections or player crowding. Keyboard/desk/table resting offsets all 1 mm. |
| `npm.cmd run test:playthrough` | PASS: both 3D shifts, both camera views, measured wrist/laptop contact, pause mid-stride with no resume jump, HDMI, report/role switch, spatial speech and Richard's visit/return/reminder. |

Pause regressions exercise a 21-minute paused interval in both roles, active call/microphone, focus trapping, Esc priority, confirmation/cancellation, restart, role selection and late replies. Unit tests pause immediately before a deadline and verify no paused time is charged. The 3D playthrough freezes the head matrix and player position mid-stride, then checks no resume jump or retained key. No collisions or assertions were disabled. The Sales path uses the wider aisle required by full laptop clearance. The scene audit's route/footprint assertions do not establish clearance of every animated vertex; seating, arms and hand contact were also visually reviewed.

## Visual review

Rendered Sales and Analyst first- and third-person views were inspected separately from automated assertions: ordinary walking/turning/stopping, workstation keyboard, seated boss/cushion alignment, carrying, first-person forearms and pause while moving. Side views exposed a wrist/laptop gap, corrected before the final run. An interactive local review also paused a live call and a held AI request, resumed without applying the stale reply, confirmed restart cleared the call, and returned to the existing role chooser. Optional captures in `CAREERSIM_REVIEW_DIR` are local review artifacts, not demo-video inputs.

Walking was evaluated from sampled rendered motion and pose changes, not inferred from route success. Final carrying views, HDMI/presentation controls and positive scored reports for both roles were reviewed; the Analyst view also showed the connected presentation on the room display. Replay and role switching returned clean state. These checks support the improvements but do not establish visual perfection.

The final production bundle is `index-BaDu2fIK.js` with `index-cK2BXI7Q.css`. It includes the concurrent role-selection copy removal and report scrolling correction. Unit, TypeScript and browser-state checks were repeated for that tree. The scene audit covers the unchanged final scene code. The local review server on port 3107 was stopped after inspection.

## Existing Render settings

Read-only inspection found `careersim-backup` (`srv-dcab8068bjmc739h99og`), a Node web service in Singapore, repository `https://github.com/Lynn662312/chill`, branch `backup/deploy-rc`, empty root directory and auto-deploy off.

| Setting | Existing value |
| --- | --- |
| Build | `cd storyboard_mock/dayone-sim && npm ci && npm run build` |
| Start | `cd storyboard_mock/dayone-sim && npm start -- --production` |
| Runtime | Node.js 24; uses `PORT` and binds `0.0.0.0` |
| Address | `https://careersim-backup.onrender.com` |

Requested address: **`caresim.onrender.com`**. Rename was not completed: connected Render tools lack service rename and browser control was unavailable. [Service settings](https://dashboard.render.com/web/srv-dcab8068bjmc739h99og) remain unchanged. No deploy was triggered. Existing text-AI configuration was preserved; no secret values were read out, overwritten or committed.

## Remaining limitations

- Render rename remains blocked by available management capabilities. Public deployment is outside this task.
- Local Chromium software WebGL can run at only a few frames per second. Check motion on the actual hackathon presentation machine at its normal graphics performance.
- Approved clips use in-place gaits without foot-plant IK. Small residual foot/contact sliding and simplified first-person forearms remain; this is not motion-capture-quality animation.
- ElevenLabs is excluded from this release. Captions and browser-speech fallback remain covered; no live ElevenLabs check or credential change was attempted.
- Existing text-AI adapters/fallbacks passed regression tests. Live Render AI was not retested; previous provider timings are not claimed as current results.
- Vite retains a large main-chunk warning: about 1.18 MB minified / 325 kB gzip. No late architecture or bundle rewrite was added.
