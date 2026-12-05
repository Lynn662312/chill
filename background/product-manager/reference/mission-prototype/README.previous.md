# CareerSim — Product Manager workplace

A playable browser prototype based on [the CareerSim proposal](../CareerSim_Project_Proposal.md), adapted to **Product Manager first**, as requested. The office, mission and source code are contained in this folder. There is no software engineer career module.

## Run locally

Requires Node.js 22.12+ (verified with Node 24.13.1).

```powershell
cd doc/product-manager
npm.cmd ci
npm.cmd run dev
```

Open **http://127.0.0.1:5173**. In shells other than Windows PowerShell, `npm` also works. Use the terminal URL if that port is occupied. Serve the app through Vite; opening `index.html` directly with `file://` will not work.

```powershell
npm.cmd test
npm.cmd run build
npm.cmd run preview
npx.cmd playwright test
```

The browser test configuration uses installed Windows Chrome if available, or Playwright's Chromium elsewhere (`npx playwright install chromium`). You can set `CHROME_PATH` to an installed browser. The browser tests start a local server automatically when one is not already running. `dist/` is the static production output. No backend or API key is required.

## Explore the office

- Drag to orbit; scroll or pinch to zoom. Reset view restores the original camera.
- Click open floor to move the avatar toward that point. Movement stops at furniture; click intermediate waypoints to go around obstacles.
- WASD or arrow keys move along office axes; E opens a nearby station. Click the canvas first if a button has keyboard focus.
- Click a floating station label or one of the five station cards to open the workspace directly.
- Task view exposes every mission action without requiring WebGL or spatial movement. Tab, Enter and Escape operate the UI; dialogs contain keyboard focus.
- Progress saves in local storage on this browser. Restart day asks before clearing this module's progress. Private browsing or blocked storage may prevent saving.

## The PM workday

You are an Associate Product Manager at BeliFlow, a fictional Kuala Lumpur e-commerce SME. Paid orders still show pending. Gather customer, analytics and team-capacity evidence; prioritize one change; define a measurable outcome and guardrail; and share an authored decision memo with the simulated team.

The five stations are the morning briefing, customer discovery corner, analytics desk, sprint whiteboard and collaboration table. The environment includes a glass meeting-room partition, desks and monitors, seated work areas, whiteboard, plants, coffee counter, coworkers, player avatar, daylight shadows and a stylized skyline.

Completion updates station markers and the physical sprint-board title. Incorrect decisions produce contextual feedback and allow retry. Progress, XP, deterministic rubric, reflection and JSON report export are included. The learning journal maps tasks to user research, statistics, product strategy and communication.

See [the workplace specification](../Product_Manager_Workplace.md) for narrative, floor plan, task rules and integration notes.

## Implementation

| File | Responsibility |
|---|---|
| `src/world.js` | Procedural Three.js office, avatar, collision bounds, camera, raycast interaction, station labels and scene updates |
| `src/main.js` | Responsive UI, coworker dialogue, evidence, planning forms, notebook, persistence and report export |
| `src/engine.js` | Versioned mission state, stage guards, events, fixed rubric and saved-session restoration |
| `src/style.css` | Desktop/mobile layouts, modal workspaces and reduced-motion behavior |
| `tests/engine.test.js` | Prerequisites, retries, duplicate evidence, scoring, restoration and invalid saves |
| `tests/browser.spec.js` | Full browser journey, download, refresh, replay, mobile overflow and forced WebGL failure |

Three.js is loaded dynamically so the task UI can still run if 3D initialization fails. The scene caps device pixel ratio at 1.6 and uses one shadow-casting light. No external 3D models or texture downloads are needed. Google Fonts is optional and falls back to system sans-serif; learning resources require internet access.

## Scope and limitations

- Coworker dialogue is authored and explicitly labeled **Scripted coworker**. There is no connected LLM, voice service or live messaging.
- This is a stylized, low-poly office and a simplified PM work sample, not a photorealistic asset or a full company simulator.
- Click movement uses collision checks rather than pathfinding. Spatial actions have direct button equivalents.
- All data, people and business targets are fictional. The score rewards completing the authored workflow; it is not a hiring or career-fit assessment.
- The report describes the plan, not measured post-launch business outcomes. No live deployment, payment or customer action occurs.
- Existing `3d_assets/` GLBs were not imported: the three inspected files were about 51–155 MB each. Optimize and identify these assets before substituting them for procedural props. No paid Hi3D generation was requested or performed.

## Verification

Verified on 5 December 2026:

- Four Node mission-engine tests passed.
- Two Playwright browser tests passed in local headless Chrome, including the entire scenario and forced WebGL fallback.
- Production build passed; Vite reports the approximately 510 kB uncompressed 3D chunk (about 129 kB gzip), loaded separately from the UI.
- Dependency installation reported zero known audit vulnerabilities after updating Vite to 6.4.6.
- Desktop and mobile screenshots were inspected for layout and overflow. These checks do not establish performance on all physical phones or GPUs.

Screenshots: [Office](artifacts/office-desktop.png), [Debrief](artifacts/debrief-desktop.png), [Mobile task view](artifacts/office-mobile.png).

Open-source provenance and licensing: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
