# Sales module: "The Kopi Kita Deal"

A 10–12 minute mission in which the player works one day as a **Junior Account Executive** at BeliFlow, a fictional Kuala Lumpur marketplace. They sign a small Ipoh coffee roaster as a seller. The module runs inside the shared office environment and uses only its public API, so the office stays free of career logic.

Run it with `npm run dev`, then open **http://127.0.0.1:5180/sales.html**. Add `?fresh` to clear saved progress.

---

## 1. Player fantasy and learning goals

**Fantasy:** "I closed my first real deal, and I did it honestly."

**Learning goals:** after one run, a student should be able to:

1. Name the stages of a sales pipeline and say where a deal is.
2. Ask open, customer-led discovery questions.
3. Qualify a deal with BANT, backing each letter with something the customer said.
4. Recommend a plan using the customer's own numbers: cost = fixed fee + commission × orders × average order.
5. Handle a price objection with value, not with a reflex discount.
6. Stay within their negotiating authority, and escalate with evidence when a request is above it.
7. Write a complete handoff that shares only the data the next team needs (data minimisation, in the spirit of PDPA 2010).

Each goal links to a university subject on a **learn card**. The learn card appears straight after the moment the player used the skill.

## 2. Core loop and beats

```
Objective → Walk (or press "Walk there") → Use a hotspot → Make a choice → Feedback → World changes → Next objective
```

| # | Beat | Place (shared hotspot) | Mechanic | What changes in the 3D world |
|---|---|---|---|---|
| 1 | Morning briefing | Manager's office (`manager`) | Dialogue | Goal marker moves to your desk |
| 2 | Research the lead | Your desk (`computer-1`) | CRM: pin facts; you need at least 3 to continue | The desk phone starts ringing (sound and shake) |
| 3 | Discovery call | Your desk (`telephone-1`) | Branching call; the needs list fills in as you hear them | — |
| 4 | Qualify and plan | Planning area (`planning-board`) | BANT matching → plan calculator → recommendation | The pipeline board shows the deal card moving stages |
| 5 | Customer arrives | Reception (`reception`) | Greet | Encik Hafiz appears at reception, then **walks** to the meeting room; coffee samples appear on the table |
| 6 | Proposal meeting | Meeting room (`presentation-screen`) | Opening → objection → negotiation, with an authority meter | Your slides appear on the room's screen; a contract folder appears on the table |
| 6b | Ask for approval *(only if you escalate)* | Manager's office | Choose your business reasons | — |
| 7 | Close and hand off | Your desk (`computer-1`) | Handoff form with a confirmation step | Hafiz leaves; the board shows Closed won |
| 8 | Ring the bell | Planning area (`deal-bell`, a Blender prop) | One press | Bell rings (animation and synthesized ding), confetti |
| 9 | Debrief | — | Rubric, timeline, reflection, resources | — |

**Difficulty curve:** low-stakes reading first, then a conversation under time pressure (the call), then maths, then a conversation with consequences (the meeting), then an ethics test (the handoff). Each beat adds one new skill.

**You can't fail.** A weak choice gets coaching from Daniel (the mentor) and the player tries again. The rubric still records the first attempt, so playing carefully pays off. This keeps the module safe for students who have never sold anything, while the score stays meaningful.

## 3. Scoring and architecture

- **Engine** ([engine.js](engine.js)): a pure, event-sourced reducer, `replay(events)`. The engine alone decides transitions and scores; dialogue never does. Saving means storing the action log, and the same log always gives the same score (tested).
- **Rubric `sales-rubric-1.0`:** Task accuracy 35 · Evidence-based reasoning 25 · Communication 20 · Process & ethics 20. Every item and its points are in `score()`, and the debrief shows the full breakdown. The score is labelled as a learning score for this scenario, **not** a career-fit judgement.
- **Content** ([scenario.js](scenario.js)): every line, option, price and rule is data. A writer can change it without touching code.
- **World** ([world.js](world.js)): casts the shared NPCs, renames hotspots, adds the Blender props, draws the pipeline board and slides onto canvas textures, and handles the ringing phone, bell and customer walk.
- **UI** ([ui.js](ui.js), [flows.js](flows.js)): the HUD, one panel pattern reused for every screen, the notebook and the help screen.

## 4. Nielsen's 10 heuristics: where each one is applied

| Heuristic | Concrete feature |
|---|---|
| **1. Visibility of system status** | The mission card always shows "Step n of 8 · place", the objective and a progress bar. A large pulsing marker over the current goal can be seen from anywhere in the office. The CRM shows the deal stage as a pipeline chevron. The call screen shows "Needs heard" filling in live. The planning tabs show ✓ when a tab is done. XP pops up after each success. |
| **2. Match between system and the real world** | Real tools and real words: a CRM with lead, source and stage; a ringing desk phone with an Answer button; a pipeline board on the wall; BANT; "Closed won". Money is in RM, the customer is in Ipoh, the deadline is the 11.11 sale. Hotspots are renamed from "Computer" to "CRM" and from "Planning board" to "Sales pipeline board". |
| **3. User control and freedom** | Esc or ✕ closes any panel and keeps progress. The dialogue has a Back button. Pins can be removed. The planning tabs can be revisited. The handoff has an "Edit handoff" exit. Resume and Start over appear when you come back. Reset (R) returns you to the entrance. |
| **4. Consistency and standards** | Every screen uses the same panel: eyebrow, title, body, footer with the main action on the right. Choices are always numbered option cards (keys 1–4). Feedback always uses four toast types (tip / success / update / not yet) with fixed colours. BANT colours are the same on the call, the board and the notebook. |
| **5. Error prevention** | "Ready to call" stays disabled until 3 facts are pinned, with the reason shown. The Recommend tab is locked (🔒) until BANT is correct. "Make the case" is disabled with nothing selected. Sending the handoff goes through a confirmation that lists exactly what will be sent. |
| **6. Recognition rather than recall** | The notebook (N) holds pinned facts, what the customer said, key numbers and your discount authority. BANT uses dropdowns of what you actually heard, so you never retype from memory. The calculator is pre-filled with the customer's numbers. The authority meter shows your limit next to the customer's request. |
| **7. Flexibility and efficiency of use** | Novices click "Walk there" (pathfinding to the goal) and buttons. Experts use WASD, E, Tab, number keys, and N, Q, V, R, M and ? shortcuts. Every shortcut is shown on its button. |
| **8. Aesthetic and minimalist design** | One objective at a time. The step list can be collapsed. Meeting choices sit in a right-hand sheet so the 3D slides stay visible. Toasts dismiss themselves. Calm neutral surfaces with a single brand accent. |
| **9. Help users recognize, diagnose and recover from errors** | Coaching says what went wrong, why it matters and what to try ("That's above your authority (max 10% for 3 months)… Defend the value first"). Wrong BANT slots are named ("Check BUDGET, NEED"). A wrong plan explains its own numbers. |
| **10. Help and documentation** | The help screen (?) covers controls, how the mission works and how scoring works. The sales playbook is on your desk (`documents-desk`), the discount policy on the manager's desk, the agenda in the meeting room. Daniel gives a hint for each stage (Q, or talk to him); hints are counted but not penalised. |

## 5. Norman's design principles

| Principle | Concrete feature |
|---|---|
| **Affordances** | Things that can be used look usable: a phone you answer, a bell you ring, a board you stand at. Option cards are large, raised and full-width; hovering highlights them. |
| **Signifiers** | Floating markers over usable objects (the current goal pulses and is larger), a hover outline and pointer cursor in 3D, the "E Talk to Encik Hafiz" prompt, keyboard badges on buttons, 🔒 on locked tabs. |
| **Mapping** | The deal card on the 3D pipeline board moves exactly as the CRM stage does. The 3D screen shows the slide for the opening you picked. Objective order follows the walking order of the office (manager → desk → board → reception → meeting room). |
| **Feedback** | Every action answers within one frame: toast, sound (ring, ding, tip tone, mutable), XP pop, NPC movement, board and slide updates, ✓ in the step list. |
| **Constraints** | Logical constraints (you can't recommend before qualifying; you can't send an empty handoff), the engine ignoring out-of-order actions, and input locking while a panel is open so you can't walk away mid-conversation. |
| **Conceptual model** | One model runs through everything: *a deal moves through a pipeline*. It is introduced in the briefing, visible on the board, in the CRM and in the step list, and it explains the debrief timeline. |

Accessibility also comes from these principles: dialogs use `role="dialog"` with `aria-modal`, focus moves to the main action, toasts are `aria-live`, progress uses `role="progressbar"`, everything works by keyboard, `prefers-reduced-motion` turns off confetti and animation, and colour is never the only signal (chips also carry text).

## 6. 3D assets made for this module (Blender)

[tools/blender/sales_props.py](../../tools/blender/sales_props.py) builds four props procedurally in Blender 4.2 (headless), with real-world dimensions and PBR materials. It exports them to `public/models/sales/`:

| Prop | Where | Why it exists |
|---|---|---|
| `deal_bell.glb` | On the cabinet by the planning board | Signifier and reward for the final step (a common sales-floor ritual); a brass PBR material |
| `brochure_stand.glb` | Reception ledge | Sets the scene as a sales office from the entrance |
| `product_samples.glb` | Meeting table, when Hafiz arrives | The customer "brought beans": the world reacts to the story |
| `contract_folder.glb` | Meeting table, during negotiation | Makes the stakes visible |

Rebuild them with:

```bash
blender -b --factory-startup -P tools/blender/sales_props.py -- "<abs path>/public/models/sales"
```

The props are registered with `office.registerAsset()` and placed with `office.addObject()`. If a GLB fails to load, the environment falls back to a placeholder, as it does for the shared assets. None of the shared Hi3D assets were modified.

## 7. References (inspiration, not copied code)

- **inkle/ink** and **YarnSpinner-Tool/YarnSpinner** (GitHub): node-and-option dialogue graphs kept as data that writers own. `scenario.call.nodes` follows this idea in plain JS objects.
- **pmndrs/zustand** and the Redux reducer pattern: state = reduce(actions). `engine.apply()` and `replay()` follow this, which gives saving, determinism and testability.
- **mrdoob/three.js examples** (CanvasTexture, PMREM RoomEnvironment): the board and slides are canvas textures on the existing `board` and `screen` meshes.
- **brunosimon/folio-2019**: a 3D world as the navigation and the interface. This inspired making the office the menu and giving the world itself the feedback.
- **Nielsen Norman Group**, *10 Usability Heuristics for User Interface Design*, and Don Norman, *The Design of Everyday Things* (rev. ed. 2013).

## 8. Tests

- `npm test`: engine unit tests (perfect run = 100, weights, gating, retries, authority, privacy, replay determinism, plan maths, all call paths) and pathfinding tests.
- `npm run test:sales` (with `npm run dev` running): a full 14-step playthrough in headless Chromium through the real UI. It includes "Walk there" pathfinding, coaching on deliberate mistakes, the confirmation step, the debrief score and persistence across reload. Add `--shots` to save screenshots to `screenshots/`.

## 9. Known limitations and next steps

- NPCs walk along hand-placed waypoints. The player uses grid A* pathfinding.
- The customer and colleagues are the office's placeholder figures until the character team supplies models (`setNpcModel`).
- Sounds are synthesized with Web Audio; there are no voice-overs.
- The scenario content is fictional and fixed. An AI layer could later vary the customer's dialogue, while the engine and rubric stay deterministic.
