# CareerSim
## Experience the role before choosing the career

**Malaysia AI Hackathon 2026 | Product proposal and implementation specification | 5 December 2026**

**Tracks:** Education, Skills & Employment × Hi3D — Imagine Beyond 3D.  
**Status:** Proposed four-person hackathon MVP; not a validated commercial product.

## 1. Executive summary

CareerSim is a browser-based, AI-assisted 3D career simulation platform. Students and early-career users experience realistic, simplified workplace tasks before committing to a major, internship or career. Employers can adapt the same simulation engine into a preboarding and onboarding practice environment, helping incoming employees understand workflows before working with real systems or customers.

Unlike a static career quiz, CareerSim asks users to perform tasks, communicate with virtual coworkers, make decisions and observe consequences. After a mission, users receive a transparent performance report, a self-reflection on interest and an actionable learning roadmap linking tasks to academic subjects and learning resources. The goal is to support informed career exploration and practice, not to determine someone's career suitability or employability.

| Product decision | Proposal |
|---|---|
| Initial users | Secondary-school leavers, university students, internship candidates and early-career learners |
| Initial institutional customers | Universities, career centres and employers with recurring onboarding cohorts |
| Module A | Junior Software Engineer — investigate and fix a simulated order-status bug |
| Module B | Business Operations Executive — handle customer order exceptions and escalate an incident |
| Shared setting | Fictional Malaysian e-commerce SME; one compact 3D office, shared characters and tools |
| Core promise | Try the job, understand the academic connection, reflect and identify what to learn next |
| Employer proposition | Rehearse approved workflows in a safe sandbox; test whether preparation reduces repeated training effort |

## 2. Problem statement and evidence

**Career choice without direct experience.** Some students select a major because of family expectations, teacher advice, prestige or limited exposure to actual work. They may understand course names and job descriptions yet struggle to imagine daily responsibilities, trade-offs and collaboration. Family or teacher influence is a plausible user hypothesis, not a claim about all Malaysian students.

**A gap between classroom and workplace.** Students may learn SQL, programming or business processes without seeing where those skills appear in work. Internships provide valuable exposure but are usually available only after a learner has made initial educational choices. CareerSim brings a small, repeatable work sample earlier into that journey.

**Repeated onboarding effort.** Employers often need to explain policies, tools and workflows to each new cohort. A configurable practice environment could help learners arrive with a basic mental model of work. This is an expected benefit to evaluate; no cost reduction or learning improvement has yet been measured for CareerSim. Mandatory job-specific training should be scheduled and compensated appropriately, and reviewed against applicable employment requirements; pre-start access should not require productive unpaid work.

### Research and validation

| Evidence | Implication and limitation |
|---|---|
| OECD (2024): around two in five 15-year-olds across OECD countries had no clear career plans in PISA 2022. [1] | Career uncertainty is a documented problem. This is an OECD-wide figure, not a Malaysia-specific rate. |
| OECD (2025): participation in career development activities is associated with clearer plans and better later employment outcomes. [2] | Supports practical exposure; association does not prove CareerSim will improve employment. |
| DOSM: Malaysia had 5.98 million graduates in 2024; graduate unemployment was 3.2%. The report also records 1.60 million skill-related underemployed graduates (32.2% of employed graduates). [3][4] | Highlights the importance of skill alignment. Underemployment has multiple causes and is not evidence that poor career choices caused it. |
| US OPM describes realistic job previews as a way to show both positive and negative aspects of work, supporting candidate self-evaluation rather than selection. [5] | Model realistic tasks and pressures, not only an idealized job. Keep exploration separate from recruitment screening. |
| A 2024 review of immersive procedural training found positive learning effects overall, but substantial variation across studies. [6] | Supports testing interactive simulation. The review studied head-mounted VR; benefits cannot be assumed for a browser-based 3D app. |

<!-- pagebreak -->

## 3. Proposed solution and product experience

### Two product modes, one simulation platform

| Mode | Learner experience | Intended value |
|---|---|---|
| Career Exploration | Choose a role, read a briefing, play a 5–8 minute sample workday, then reflect | Understand what work feels like before making career decisions |
| Company Training (future) | Join an employer-approved scenario, follow its SOP, practise with fictional cases, receive feedback | Build familiarity with workflows before handling real work; repeat exercises safely |

Both use the same modules and engine. For the hackathon, demonstrate Career Exploration and describe Company Training as a roadmap; do not build a separate HR platform tonight.

### Story: First Day at BeliFlow

The player enters **BeliFlow**, a fictional Kuala Lumpur-based online retailer, on their first simulated day. A manager welcomes them and explains an urgent issue: some paid orders appear as pending in the customer portal. The learner chooses a department, receives a task, uses virtual tools and communicates with coworkers. Technical and business modules depict different sides of this same incident.

**NPCs:** Manager (assigns objective), Senior Engineer (technical guidance), Operations Lead (business SOP guidance), and Customer/Client (simulated customer message). Use existing or Hi3D-generated assets; static NPCs with text dialogue are enough for the MVP.

### User journey

```mermaid
flowchart LR
  A[Choose career] --> B[Enter shared 3D office]
  B --> C[Receive manager briefing]
  C --> D[Inspect evidence and tools]
  D --> E[Make decisions and ask NPCs]
  E --> F[Observe consequences]
  F --> G[Performance debrief]
  G --> H[Learning roadmap and reflection]
  H --> A
```

| Interface | Required content and interaction |
|---|---|
| Role selection | Role summary, typical responsibilities, duration estimate, expected challenges and Start button |
| 3D office | Walk or click hotspots at desks, meeting area and workstations; camera transitions are an acceptable fallback |
| Game HUD | Current role, mission objectives, 0–100% progress, XP, hint button and resource panel |
| NPC dialogue | Manager/Senior/Operations Lead/Customer context-aware chat; scripted fallback if API fails |
| Workstation | Mock issue tracker, logs and database/code panels, or order/customer operations board |
| Learning card | Explain why an academic subject matters; link to a curated resource; return to the mission |
| Debrief | Outcome, actions, strengths, improvements, recommended next steps, interest reflection and replay |

**Design principle:** 3D gives spatial and organizational context: different desks and coworkers own different tools and information; actions change visible status on a shared dashboard. The mission must still be accessible via a 2D task list or keyboard controls. XP rewards exploration and completion, not career worth.

<!-- pagebreak -->

## 4. Module A — Junior Software Engineer

**Mission:** “The Missing Order Status.” Several customers report that completed payments still display as pending. The player must identify a small defect, validate a safe fix in a sandbox and communicate the result. The exercise is fictional; it does not access a live service or execute arbitrary user code.

| Step | Player interaction | Expected outcome / learning |
|---|---|---|
| 1. Briefing | Manager assigns ticket CS-101. Read the expected vs actual behavior and clarify impact with Senior Engineer. | Understand requirements, ownership and reproduction steps. |
| 2. Investigate | Open a mock log viewer and read a seeded order record: payment_status = PAID, order_status = PENDING. Review a simulated status-mapping function. | Distinguish evidence from assumptions; connect API, database and application logic. |
| 3. Diagnose | Select the likely cause from three choices: incorrect status mapping, missing CSS, or a network failure. | Identify the mapping defect using the supplied evidence. |
| 4. Fix and test | Select a safe patch in a limited code workspace. Run prewritten cases for PAID, FAILED and PENDING using a fixed evaluator. | Learn regression testing and safe change validation. |
| 5. Handoff | Submit a short incident update to the manager: evidence, simulated fix, test results and next step. | Practise technical communication and team coordination. |

### Synthetic evidence and sample patch

The provided simplified `getOrderStatus(paymentStatus)` function incorrectly returns `PENDING` for `PAID`. The correct option maps `PAID` to `CONFIRMED`, `FAILED` to `PAYMENT_FAILED`, and `PENDING` to `PENDING`. Test fixtures cover all three values; only the authored patch candidates are evaluated. Do not execute arbitrary generated JavaScript or Python on the server.

| Evidence | Example | Interpretation |
|---|---|---|
| API response | HTTP 200; order ID CS-101; status PENDING | Request succeeded but business state is incorrect |
| Database record | Payment PAID; order PENDING | Payment exists; status mapping needs investigation |
| Test panel | PAID → expected CONFIRMED; current PENDING | Reproducible failed test |
| Safe action | Apply mapped-status patch and run all cases | Simulated status changes to CONFIRMED after tests pass |

### Academic and skill connections

| University subject / skill | How it appears in the mission | Curated resource |
|---|---|---|
| Database Systems | Inspect order and payment records; use a read-only SELECT example | PostgreSQL tutorial [11] |
| Web Development / Networking | Interpret API responses and distinguish HTTP success from business correctness | MDN HTTP status codes [10] |
| Software Engineering | Read the ticket, validate a small patch and hand off the change | Pro Git: recording changes [12] |
| Software Testing | Reproduce a bug, test normal and failure cases, check regression | Mission's built-in worked examples |
| Communication | Explain evidence, effect and next steps to a manager | CareerSim's authored handoff checklist |

**Branching:** Guessing a cause without checking evidence triggers a Senior Engineer hint and retry; selecting the wrong patch shows failed test cases; a passing patch and complete handoff resolve the simulated incident. No firing or permanent failure in exploration mode.

<!-- pagebreak -->

## 5. Module B — Business Operations Executive

**Mission:** “The Customer Queue.” At the same retailer, three customer cases arrive during the order-status issue. The player acts as a junior operations executive, reconciles synthetic order records, prioritizes cases, communicates respectfully and escalates technical problems. This role is understandable without coding and provides exposure to operations management, customer service and cross-functional collaboration.

| Step | Player interaction | Expected outcome / learning |
|---|---|---|
| 1. Briefing | Operations Lead introduces the order board and approved service SOP. | Learn the order lifecycle and decision authority. |
| 2. Inspect | Review three synthetic cases and compare payment, order and fulfillment status. | Identify exceptions using evidence instead of guessing. |
| 3. Prioritize | Sort cases by impact and urgency using the supplied SOP. | Understand queue management and service recovery. |
| 4. Respond | Select or draft a customer update; request missing details; escalate the system issue to engineering with evidence. | Practise empathy, clarity, escalation and data minimization. |
| 5. Follow up | Confirm the simulated engineering fix, update the queue and submit a short operations handoff. | Close the loop and understand how business and tech teams collaborate. |

### Example customer queue

| Case | Facts (synthetic) | Expected response |
|---|---|---|
| ORD-101 | Customer paid RM89; portal says PENDING; confirmation missing | Prioritize under the exercise SOP, verify record, acknowledge and escalate; do not ask for another payment |
| ORD-102 | Payment PENDING; customer asks when shipment will start | Explain pending status and next approved verification step; do not promise dispatch |
| ORD-103 | Order CONFIRMED; delivery estimate still within stated window | Provide accurate status and monitoring information; lower urgency under the exercise SOP |

The supplied SOP is an invented training policy, not legal advice or a real retailer's policy. No real customer contact, payment, refund or order action takes place. A correct escalation includes the case ID, evidence, customer impact and requested action, with no unnecessary personal data.

### Academic and skill connections

| Subject / skill | Workplace relevance | Resource |
|---|---|---|
| Business Operations / Management | Queue prioritization, handoff and service process | Shopify order-management overview [13] |
| Business Information Systems | Relationship between order, payment and fulfillment data | PostgreSQL tutorial [11] (optional background) |
| Customer Service / Business Communication | Empathetic response, accurate expectation setting and escalation | Built-in sample response and communication checklist |
| Data Analytics / Business Statistics | Count unresolved exceptions, identify a repeated pattern | Built-in synthetic order table and simple aggregation exercise |
| Business Ethics | Protect customer data; avoid unsupported promises | Built-in SOP and privacy checklist |

**Branching:** Asking customers to pay twice or making an unsupported promise triggers feedback and a safe retry. A well-supported escalation updates the shared incident board. The learner sees how the engineering resolution affects business operations. Both modules use the same initial case state but are independent sessions; players do not need a second participant.

<!-- pagebreak -->

## 6. Learning engine, AI and assessment

CareerSim should answer three questions: **What does this role do? What skills did I demonstrate? What should I learn next?** This is the bridge from classroom knowledge to work experience.

### Assessment model (illustrative)

| Dimension | Weight | Evidence from the scenario |
|---|---:|---|
| Task accuracy | 35 | Correct patch/tests or correct case handling |
| Evidence-based reasoning | 25 | Relevant evidence inspected and decisions justified |
| Communication | 20 | Includes required evidence, impact, next step and respectful language; objective checklist where possible |
| Process and safety | 20 | Follows sandbox/SOP, tests before handoff, avoids unsafe or unauthorized actions |
| Total | 100 | Scenario-specific learning score; not a hiring or career-fit score |

Record each action and objective's maximum points; use explicit, versioned rubric rules. Hints and retries remain available without shame; show initial vs final attempt if useful. Do not penalize slower typing, accent, disability, or unfamiliar controls. Free-text messages can receive qualitative AI suggestions; for the MVP, numerical scores use fixed task outcomes and checklist items, not opaque LLM judgment. Time-to-finish is informational only.

### Example debrief (fictional)

| Report item | Sample result |
|---|---|
| Role and mission | Junior Software Engineer / CS-101 |
| Task accuracy | 30 / 35 — selected correct patch; all fixed test cases passed |
| Reasoning | 20 / 25 — inspected logs and record; skipped one reproduction step |
| Communication | 15 / 20 — clear update; omitted next step |
| Process and safety | 20 / 20 — used sandbox and verified tests |
| Total | 85 / 100 — illustrative mission performance |
| Strength | Debugging with evidence; safe test-first workflow |
| Improve | Reproduce the issue and include a follow-up step in the handoff |
| Learn next | HTTP/API fundamentals; SQL SELECT; regression testing practice |
| Reflection | Did you enjoy debugging, communicating or investigating? What felt difficult? Would you like to try this role again? |

Separate performance from **self-reported interest**. Use a short reflection (enjoyment, curiosity, preferred activities, confidence) and optional comparison across modules. Never conclude that a single short session proves a learner is or is not suited to a profession. No automated hiring decisions or “verified professional” badge; a completion record may indicate only the scenario and version completed.

### Genuine AI contribution

- **Context-aware NPCs:** use the selected role, current mission stage, known case facts, learner's action history and permitted SOP to answer questions. A Senior Engineer can ask what evidence was checked; the Operations Lead can explain what can be promised to a customer.
- **Adaptive hints:** respond to actual missed steps and repeated errors. Do not simply reveal the answer immediately.
- **Personalized debrief:** turn deterministic scoring and action evidence into understandable strengths, improvement actions and curated learning-resource recommendations. Select resource IDs from an approved list; never invent URLs, scores or job outcomes.
- **Future scenario authoring:** transform company-approved SOPs or job descriptions into draft scenario definitions. Require human review of facts, tasks, rubric, permissions and learning objectives before publication.

The game engine, not the LLM, controls mission transitions, rewards, scoring and synthetic system state. Restrict AI to text and approved hints. Validate structured output and provide authored fallback dialogue and debrief if AI is unavailable. [14]

<!-- pagebreak -->

## 7. System architecture and technology stack

### Architecture — one engine, two role modules

```mermaid
flowchart TD
  U[Player / web browser] --> UI[React HUD, role selector, dialogue and report]
  U --> W[Three.js 3D office / NPC hotspots]
  W --> E[TypeScript mission engine + event log]
  UI --> E
  A[Hi3D generated GLB assets] --> W
  M[Versioned SWE and Operations JSON scenarios] --> E
  E --> S[Deterministic rules, score and progress]
  S --> L[LocalStorage session save]
  S --> R[Report and curated resources]
  E --> API[Server-side AI endpoint]
  API --> GPT[OpenAI model]
  GPT --> API
  API --> UI
  P[Optional phone controller later] -. WebSocket .-> E
```

| Layer | Proposed technology | Responsibility |
|---|---|---|
| Web application | React, TypeScript, Vite | Role selection, HUD, tools, lesson cards and reports |
| 3D world | Three.js / React Three Fiber, Drei | Reusable office, clickable stations, camera, NPC state and visual feedback [15] |
| Assets | Hi3D, GLB/glTF | Office props and characters; lightweight assets, validated export rights |
| Game state | TypeScript reducer or Zustand | Mission transitions, actions, scoring, XP, deterministic outcomes |
| Scenario content | JSON/TypeScript | Roles, synthetic records, SOPs, dialogue, objectives, resources and rubric |
| AI service | Node.js serverless endpoint (or FastAPI if already configured), OpenAI API | Grounded NPC responses and debrief; key stays server-side |
| Persistence | LocalStorage for MVP | Save current scenario, actions and learning summary; future PostgreSQL for consent-based cohorts |
| Deployment | Vercel or existing host | HTTPS, browser access; localhost + recording fallback |
| Optional phone | QR pairing + WebSocket server | Second-screen chat/controller only if core works; not required for MVP |

### Shared data contract (minimal)

```ts
type RoleId = 'software-engineer' | 'business-operations';
type MissionState = 'briefing' | 'investigate' | 'act' | 'review' | 'complete';
interface ActionEvent {
  sessionId: string; scenarioId: string; stepId: string;
  actionId: string; at: number; evidenceIds: string[];
}
interface Scenario {
  id: string; version: string; role: RoleId;
  steps: { id: string; objective: string; allowedActionIds: string[] }[];
  resourceIds: string[]; rubricVersion: string;
}
interface MentorReply {
  reply: string; hintIds: string[]; resourceIds: string[];
}
```

The reducer rejects invalid actions for the current stage, applies only authored state transitions, awards XP once per objective and derives the report from event history. The server-side AI endpoint accepts role/stage/evidence summaries, not raw personal information; validates `MentorReply`, caps length and rate, and uses a scripted reply on timeout or error. Never expose API keys or allow AI-generated code execution.

<!-- pagebreak -->

## 8. Hackathon MVP and feature prioritization

The supplied team feasibility matrix lists A–L and assumes three developers with 20 effective hours. The current team has four members but wants a Saturday-first build, so this proposal deliberately scopes lower. Exact work time, current repo state and asset readiness remain unknown.

| ID | Feature from team matrix | Decision for today's MVP |
|---|---|---|
| A | Freely walkable 3D office | P0: one compact shared office; click-to-interact fallback |
| B | Hi3D-generated workplace assets | P0: a few imported GLB props; use procedural placeholders if blocked |
| C | AI Senior, Manager and Client dialogue | P0: one role-aware mentor endpoint; scripted Manager/Client fallback |
| D | Phone chat page synced to computer | P2: optional; use desktop inbox first |
| E | Real coding workspace | P1: constrained mock code editor and fixed patch/test fixtures; no arbitrary execution |
| F | Dynamic storyline based on choices | P0: a few deterministic branches and retries, not unlimited narrative |
| G | Career experience score and reflection | P0: evidence-based debrief, subject mapping, resources and self-reflection |
| H | Promotion and firing mechanism | P2: milestone/XP only; no firing for beginner exploration |
| I | Multiple career modules | P0: exactly two short modules using the same engine |
| J | Verification badge | P2: optional scenario completion record only; no skill certification |
| K | AI auto-generates modules from real JD | Future: human-reviewed authoring, not required tonight |
| L | AI 3D character voice and expressions | P2: static models/text; optional simple idle animations |

### MVP acceptance criteria (definition of done)

- User can select either role, enter the shared office, trigger a briefing and complete three to five authored actions.
- SWE can inspect the seeded evidence, choose a patch, see test results, and submit a handoff. Operations can inspect three cases, prioritize, respond and escalate.
- At least one incorrect decision in each module leads to visible corrective feedback or a retry; correct actions visibly update the scene/workstation.
- XP/progress, task status and results stay consistent. Report scores are reproducible from the same action log; replay resets the session.
- Both modules show course/skill connections and working resource links. Learner can reflect and choose another role.
- Context-aware AI mentor responds to at least one real request if valid API access is available. If unavailable, clearly label the scripted fallback and do not claim live AI.
- Run on the team's actual laptops; if WebGL fails, provide a 2D task view. Verify no secrets in client bundle, no real customer data and no broken critical path.

### Test matrix

| Test | Expected result |
|---|---|
| Complete SWE with correct patch | Three fixtures pass; report and XP update once |
| Choose wrong patch / wrong priority | Feedback explains the error; safe retry |
| Switch role or restart | Separate session; no stale evidence or score |
| AI request fails | Authored hint; mission remains playable |
| GLB unavailable / slow rendering | Placeholder or accessible 2D workspace |
| Refresh or replay | Save/restore local session or intentional reset |

<!-- pagebreak -->

## 9. Business model and commercialization

**Positioning:** CareerSim is a career experience and company workflow rehearsal platform, not a personality-test service or hiring gate. The B2C career explorer builds demand; B2B/B2B2C institutional licensing and customized training provide a plausible recurring revenue path.

| Customer / payer | Value proposition | Revenue option (hypotheses) |
|---|---|---|
| Students and career explorers | Try tasks before committing to a course or career; receive learning guidance | Free core modules; optional additional scenarios RM9–15/month |
| Universities / career centres | Practical exposure, course-to-career connections, aggregated cohort insights | Annual license or cohort pilot; example RM20–40/learner/year |
| Employers / HR / L&D | Reusable, approved workflow practice; consistent preboarding and refresher exercises | Annual license; example RM40–80/trainee/year, plus setup |
| SMEs / training providers | Affordable scenario templates or sector-specific practice | Custom scenario package; example RM1,500–5,000+ depending on content |
| Sponsors / industry partners | Sponsor open career modules and expose students to authentic work | Sponsored modules or funded cohorts; label sponsorship clearly |

All pricing is illustrative and requires customer interviews and willingness-to-pay tests. No partner, paying customer, revenue, HRD Corp eligibility or signed contract is claimed. HRD Corp supports eligible training programs, but approval and scheme requirements would need separate verification. [9]

### Existing solutions and differentiation

| Existing product | Evidence of the category | CareerSim's proposed distinction |
|---|---|---|
| Forage [7] | Self-paced employer-authored virtual job tasks, model answers and certificates | Interactive 3D office, simulated cross-functional workflow, contextual NPCs and explicit academic subject mapping |
| TalentCorp MyNext [8] | Malaysian career assessments, profiling and internship opportunities | Experiential work samples complement profiling; potential institutional collaboration, not a claimed partnership |
| VirtualSpeech [16] | AI role-play, coaching and organization-level training | Combine technical workstation tasks and business process simulation in one shared company world |

These products validate that the category exists, not that CareerSim has a defensible market advantage. Validate whether 3D and the course links are more useful than an equally good 2D work sample.

### Employer ROI — example to test, not a prediction

**Gross annual trainer-time value = learners × hours of trainer time actually saved per learner × loaded hourly trainer cost.** For a hypothetical 100 trainees, 1.5 hours saved each and RM50/hour, gross trainer-time value is RM7,500. At an illustrative RM4,000 annual license plus RM2,000 first-year setup, first-year net value would be RM1,500 before other costs, equivalent to 25% on RM6,000 spend. Break-even requires 1.2 trainer-hours saved per learner at those assumptions. Include development, staff time, learner time, support and opportunity costs in a real pilot. Do not count time shifted onto unpaid applicants as a saving.

### Go-to-market and measurable success

Start with university career centres and one willing Malaysian SME. Interview 5–10 students and 3–5 educators/HR managers; validate task authenticity with role practitioners. Pilot with 10–20 consenting learners; compare role understanding before/after, ability to explain daily duties, task accuracy on repeat attempts, usability and interest clarity. Compare 3D with a 2D variant. For employers, track trainer time, repeated questions, readiness on a common task and learner experience against normal onboarding. Test paid pilot interest before building admin dashboards.

<!-- pagebreak -->

## 10. Team ownership, integration and delivery

Use one repository and one common UI/3D shell. Four independent feature branches; freeze shared interfaces first. The assignments below are suggestions based on the previous four-person team and current role split, not confirmed individual commitments.

| Member | Ownership | Deliverable / dependency |
|---|---|---|
| 1 — 3D environment | Shared office, furniture, Hi3D assets, hotspots, navigation/camera, low-poly fallbacks | Exposes stable hotspot IDs: manager, engineer desk, operations desk, dashboard |
| 2 — Characters & dialogue UI | NPC models, simple idle poses, avatar/dialogue panel, inbox and role transitions | Reuses characters across modules; emits dialogue and action events; text fallback |
| 3 — Scenario & learning experience | Two role storyboards, tasks, synthetic data, branch rules, course cards, rubric/report and UI flow | Owns scenario definitions and evidence-based learning logic; coordinates both content modules |
| 4 — Engineering & integration | App scaffold, state engine, API adapter, persistence, merge/test/deploy | Owns shared contracts and final build; provides mock mentor API and test fixtures |

Split module authoring further if needed: Member 2 can own the Operations scenario after dialogue shell; Member 3 owns SWE and shared learning/report. Do not start two unrelated codebases. Use `feature/world`, `feature/npc-ui`, `feature/scenarios`, `feature/engine` and a single integration owner. Reuse prior code only if the team has permission; disclose prior work.

### Repository structure

```text
careersim/
  public/models/             # lightweight GLB assets
  src/world/                 # office, camera, hotspots
  src/ui/                    # HUD, NPC dialogue, workstation, report
  src/scenarios/             # SWE and operations case definitions
  src/engine/                # state machine, scoring, events
  src/learning/              # resource registry, reflection, debrief
  src/services/              # AI adapter and local persistence
  src/types/                 # shared contracts
  api/mentor.ts              # server-side AI route (or existing backend)
  docs/PROJECT_PROPOSAL.md
```

### Saturday-first build plan (relative targets, not guarantees)

| Phase | Deliverable | Stop rule |
|---|---|---|
| First 20–30 min | Agree on scope, repo, event schema, two case fixtures and fallback | Freeze P0; no new features |
| Next 90–120 min | Parallel world, NPC UI, scenarios and engine | Use placeholders; finish one complete SWE route first |
| Next 60–90 min | Integrate SWE and Operations in same shell | If time tight, Operations uses 2D board within shared office |
| Final 45–60 min | Run acceptance tests, verify references, record demo, deploy if stable | Freeze features; save code and handoff to Sunday presenter |

Do not wait for every asset, real AI or phone pairing to start integration. If the second role is incomplete, present it as a clearly marked preview rather than a functional module. The handbook states that both Demo and Project & PPT submissions are due 6 December at noon MYT; confirm team attendance and judging arrangements separately. [17]

<!-- pagebreak -->

## 11. Risks, roadmap and responsible design

| Risk | Mitigation |
|---|---|
| Unrealistic work samples | Review missions with practitioners; label simplifications and fictional company/SOP |
| Scope creep | Exactly one office and two short scenarios; one shared engine; no full IDE/real production systems |
| AI invents facts or changes outcome | Approved scenario facts, validated output, deterministic scoring and scripted fallback |
| Bias and false career-fit claims | Separate interest reflection and task performance; no automated hiring or exclusion |
| Confidential company data | Use synthetic cases; future company content must be authorized, access-controlled and redacted |
| Employee surveillance or unpaid work | Voluntary exploration, minimal telemetry, consent and appropriate training arrangements; no productive labor |
| GPU/asset constraints | Low-poly GLB, limited shadows, low device pixel ratio, lazy-loading, 2D fallback |
| API credits and network | Verify credentials; server-side rate limits, authored hints and local demo recording |
| Accessibility | Keyboard navigation, readable contrast, captions, reduced motion, non-timed task paths and 2D alternative |

### Post-hackathon roadmap

1. **Validate:** test both missions with students, subject lecturers and practitioners; improve accessibility and learning measures.
2. **Expand:** add roles such as DevOps, UI/UX, data analysis, marketing, HR or logistics through versioned scenario packs.
3. **Institutional pilot:** educator-reviewed curricula, cohort assignments, learner-controlled progress and aggregated reports.
4. **Employer training:** authorized company SOP-based scenarios, onboarding checkpoints, instructor dashboard and optional supervised practice; separate tenant access.
5. **Authoring platform:** human-reviewed AI-assisted scenario creation from job descriptions and SOPs; multilingual content, custom environments, optional mobile companion.

### Pitch-ready summary

CareerSim helps learners experience what a job involves before they commit to it. In a Malaysian-inspired 3D workplace, users take on real-world-inspired tasks as a software engineer or business operations executive, consult AI coworkers, make decisions and see consequences. Each mission translates workplace tasks back into university subjects, learning resources and a practical debrief. Employers can later customize the same simulator to rehearse approved workflows before employees handle real work. CareerSim connects education, career exploration and job readiness in one reusable platform.

## 12. References and source notes

Research and product sources were checked on 5 December 2026. Statistics and third-party findings are context, not measured CareerSim outcomes. The rest of this proposal is original proposed design, synthetic cases and testable hypotheses.

1. OECD (2024). [Teenage career uncertainty: Why it matters and how to reduce it](https://www.oecd.org/en/publications/teenage-career-uncertainty_e89c3da9-en.html).
2. OECD (2025). [The State of Global Teenage Career Preparation — executive summary](https://www.oecd.org/en/publications/the-state-of-global-teenage-career-preparation_d5f8e3f2-en/full-report/component-3.html).
3. Department of Statistics Malaysia (2025). [Graduates Statistics 2024 — official release](https://www.dosm.gov.my/portal-main/release-content/graduates-statistics-2024).
4. Department of Statistics Malaysia (2025). [Graduates Statistics 2024, p. 35, Chart 4](https://www.dosm.gov.my/uploads/release-content/file_20260401145107.pdf#page=45). Source: Department of Statistics Malaysia. Figures checked against indexed official report text; screenshot retrieval unavailable.
5. U.S. Office of Personnel Management. [Realistic Job Previews](https://www.opm.gov/policy-data-oversight/assessment-and-selection/other-assessment-methods/realistic-job-previews).
6. [Immersive procedural training in virtual reality: A systematic literature review](https://www.sciencedirect.com/science/article/pii/S0360131524001386) (2024), Computers & Education.
7. [Forage — virtual job simulations](https://www.theforage.com/).
8. TalentCorp Malaysia. [MyNext Talent](https://www.talentcorp.com.my/our-initiatives/for-students-graduates/mynext/).
9. HRD Corp. [Claimable Courses](https://hrdcorp.gov.my/hrdcorp-claimable-courses).
10. MDN. [HTTP response status codes](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status).
11. PostgreSQL. [Querying a table](https://www.postgresql.org/docs/current/tutorial-select.html).
12. Pro Git. [Recording changes to the repository](https://git-scm.com/book/en/v2/Git-Basics-Recording-Changes-to-the-Repository).
13. Shopify Help Center. [Managing orders](https://help.shopify.com/en/manual/fulfillment/managing-orders).
14. OpenAI. [Structured model outputs](https://developers.openai.com/api/docs/guides/structured-outputs).
15. React Three Fiber. [Introduction](https://r3f.docs.pmnd.rs/getting-started/introduction).
16. [VirtualSpeech — AI roleplay and soft skills training](https://virtualspeech.com/).
17. [ATOX × TAMAPUSC Malaysia AI Hackathon 2026 Participant Handbook](https://docs.google.com/document/d/1iKdtKvoFrPp-v3g_BHJo2OUX6JHjNYobfdNjrZmxyeA/edit).
