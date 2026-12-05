# CareerSim
## Experience the role before choosing the career

**Malaysia AI Hackathon 2026 | Product proposal and implementation specification | 5 December 2026 (rev. 2: Sales + Product Analyst)**

**Tracks:** Education, Skills & Employment × Hi3D — Imagine Beyond 3D.  
**Status:** Proposed four-person hackathon MVP; not a validated commercial product.  
**Foundation:** This revision follows the team storyboard ([STORYLINE.md](../STORYLINE.md)) and production spec ([PRODUCTION_SPEC.md](../PRODUCTION_SPEC.md)). It replaces the earlier Software Engineer / Business Operations modules with **Sales Executive** and **Product Analyst**, and adds a set of new in-world events for each role (marked **NEW** below).

## 1. Executive summary

CareerSim is a browser-based, AI-assisted 3D career simulation. A student spends **one simulated first day (about 20–25 minutes)** in a 3D office and does the real work of a junior role: dialling phone numbers by hand, talking to customers by voice, reading messy files on a simulated Windows laptop, writing notes, carrying the laptop to a glass meeting room, plugging in an HDMI cable and pitching to the boss.

Coworkers and customers are AI characters with distinct personalities. They talk in plain, everyday Malaysian English, react to what the player actually says, walk into the office and lose patience if ignored. At the end of the day, the player gets an honest score (doing nothing scores 0 / 100), two plain sentences each on what went well, what to improve and how the role felt, and links from each task to the university subjects behind it.

| Product decision | Proposal |
|---|---|
| Initial users | Secondary-school leavers, university students, internship candidates and early-career learners |
| Initial institutional customers | Universities, career centres and employers with recurring onboarding cohorts |
| Role 1 | **Sales Executive**: find real buyers in a 50-number call list, win them over by voice, handle walk-ins and a harsh phone-only client, log the pipeline and pitch it |
| Role 2 | **Product Analyst**: turn three messy client requests into evidence, priorities and a buildable plan, then defend it to the boss |
| Shared setting | One 3D office (CAREERSIM.CORP), one cast (Boss Richard, Manager Elena, Sales Alex), three fictional Malaysian shop owners shared by both roles |
| Why these two roles | Same three customers, seen from two sides: Sales *wins* the work, Product Analyst *decides how to deliver it*. A player who tries both sees how the two jobs depend on each other |
| Core promise | Try the job, feel its real pressures, see which school subjects it uses, reflect, and know what to learn next |
| Employer proposition | Rehearse approved workflows in a safe sandbox; test whether preparation reduces repeated training effort |

## 2. Problem statement and evidence

**Career choice without direct experience.** Some students select a major because of family expectations, teacher advice, prestige or limited exposure to actual work. They may understand course names and job descriptions yet struggle to imagine daily responsibilities, trade-offs and collaboration. Family or teacher influence is a plausible user hypothesis, not a claim about all Malaysian students.

**Sales and product roles are especially hard to picture.** A student can imagine "coding" or "accounting" from school subjects. "Sales executive" and "product analyst" have no school subject with the same name, so students rely on stereotypes (a pushy salesperson; someone who "makes apps"). Both jobs are mostly conversation, judgement and handling uncertainty, which a quiz cannot show but a simulation can.

**A gap between classroom and workplace.** Students learn statistics, business, marketing or IT without seeing where those skills appear in work. Internships provide valuable exposure but usually come after a learner has made initial educational choices. CareerSim brings a small, repeatable work sample earlier into that journey.

**Repeated onboarding effort.** Employers often need to explain policies, tools and workflows to each new cohort. A configurable practice environment could help learners arrive with a basic mental model of work. This is an expected benefit to evaluate; no cost reduction or learning improvement has yet been measured for CareerSim. Mandatory job-specific training should be scheduled and compensated appropriately, and reviewed against applicable employment requirements; pre-start access should not require productive unpaid work.

### Research and validation

| Evidence | Implication and limitation |
|---|---|
| OECD (2024): around two in five 15-year-olds across OECD countries had no clear career plans in PISA 2022. [1] | Career uncertainty is a documented problem. This is an OECD-wide figure, not a Malaysia-specific rate. |
| OECD (2025): participation in career development activities is associated with clearer plans and better later employment outcomes. [2] | Supports practical exposure; association does not prove CareerSim will improve employment. |
| DOSM: Malaysia had 5.98 million graduates in 2024; graduate unemployment was 3.2%. The report also records 1.60 million skill-related underemployed graduates (32.2% of employed graduates). [3][4] | Highlights the importance of skill alignment. Underemployment has multiple causes and is not evidence that poor career choices caused it. |
| US OPM describes realistic job previews as a way to show both positive and negative aspects of work, supporting candidate self-evaluation rather than selection. [5] | Show the hard parts honestly: 47 of 50 sales calls go nowhere; clients change their minds; the boss asks awkward questions. |
| A 2024 review of immersive procedural training found positive learning effects overall, but substantial variation across studies. [6] | Supports testing interactive simulation. The review studied head-mounted VR; benefits cannot be assumed for a browser-based 3D app. |

<!-- pagebreak -->

## 3. Product experience

### Two product modes, one simulation platform

| Mode | Learner experience | Intended value |
|---|---|---|
| Career Exploration | Pick Sales or Product Analyst, play one 20–25 minute first day, get an honest debrief, try the other role | Understand what the work feels like before making career decisions |
| Company Training (future) | Join an employer-approved scenario, follow its SOP, practise with fictional cases, receive feedback | Build familiarity with workflows before handling real work; repeat exercises safely |

Both use the same office and engine. For the hackathon, demonstrate Career Exploration and describe Company Training as a roadmap.

### The day at a glance

```mermaid
flowchart LR
  A[Title screen: pick Sales or Product Analyst] --> B[Spawn at desk, laptop OFF]
  B --> C[Manager Elena greets you]
  C --> D[Handbook: tasks + passwords]
  D --> E[Role work: calls / files / walk-ins / data]
  E --> F[Mid-day events: check-ins, curveballs, callbacks]
  F --> G[20 min: walk to meeting room, plug HDMI, pitch]
  G --> H[End Day: honest score + career-fit reflection]
  H --> A
```

### Shared office and tools (both roles)

| Element | What the player does | Status |
|---|---|---|
| Title screen | Live 3D office behind a semi-transparent **CAREER SIM** title; two buttons: *Become a Sales* / *Become a Product Analyst* | In mock |
| Movement and camera | **W A S D** / arrows to walk, drag or **Q / E** to look, **V** toggles 1st / 3rd person. Never teleported | In mock |
| Handbook (3D notebook) | Handwritten task list, `Password1`, `Password2`, Agency number, meeting instructions | In mock |
| Work laptop | Simulated Windows 11 with domain sign-in, File Explorer, Notepad (`notes.txt`), Teams, Edge, Calendar, Calculator, role apps. Its 3D screen mirrors the live state | In mock |
| Desk phone | VoIP phone with manual keypad only. The player reads numbers and dials them | In mock |
| Android phone | Dialler, WhatsApp-style chats, synced Notes, Clock with 20-minute meeting countdown, DND | In mock |
| Voice-only calls | During any call, typing is disabled and a banner asks the player to use the mic | In mock |
| Sales Alex's side PC | Walk over, unlock with `Password2`, read his files and tips | In mock |
| Notes sync | One `notes.txt` shared by the bottom Notes button, Windows Notepad and the phone | In mock |
| Meeting room + HDMI | *Carry Laptop*, walk into the left glass room, click the HDMI cable; the wall screen goes from `NO SIGNAL` to the player's slides | In mock |
| Late-for-meeting | Boss Richard walks out of the meeting room to the player's desk and scolds them (+30 s, then +75 s) | In mock |
| **NEW: Learn cards** | After a key moment (first objection handled, first chart made), a small card appears: *"You just used: Business Statistics — here is where it shows up at university."* Dismissable, saved to the debrief | New |
| **NEW: Water-cooler chat** | Optional. Walk to the water cooler when Manager Elena is there; ask her anything about the job (pay range in Malaysia, a normal week, what she studied, what she hates about it). Grounded answers only | New |

### Cast

| Character | Personality | Roles |
|---|---|---|
| Boss Richard | Busy, blunt, hates buzzwords. Only reacts to what you say or show on the meeting screen; never reads your private screen | Both |
| Manager Elena | Warm, funny team manager; greets you and helps if you are stuck | Both |
| Sales Alex | Chill, slightly messy junior salesperson; hands over client requests | Product Analyst |
| Agency Rep Sarah | Friendly receptionist at Apex Agency (`555-0100`) | Sales |
| Bakery Auntie Mei Lin | Sweet Crumb Bakery: durian puffs and birthday cakes, about 100 customers on a paper order book (and a cat, Mochi). Wants posters, ads and a simple selling website. Budget **RM 2,200** | Both |
| Cafe Owner Marcus | Roast & Rush Cafe: six coffees in, Wi-Fi keeps dropping, counter screen freezes. Wants Wi-Fi, network gear and a cafe app. **RM 5,000 if ready in 6 weeks** | Both |
| Furniture Boss Tan | TimberKing Furniture: 3 m sofas don't fit condo lifts and drivers get yelled at. Wants a room/lift size check plus delivery-slot booking. *"RM 5,000 is yours. Else you get absolutely zero!"* Phone only | Both |

**Speech rule (all characters):** short, everyday spoken English (1–3 sentences, contractions, light *lah / ah / leh*), no corporate or academic jargon. The backend replaces banned words (e.g., *optimize → make better*, *stakeholders → people involved*) before any line is spoken; see PRODUCTION_SPEC §3.

**Design principle:** the 3D office is not decoration. Information lives in places (the handbook on your desk, Alex's PC across the room, the agency on the phone), people physically arrive and wait, and the meeting requires you to carry the laptop and plug it in. Every task still has a keyboard path, captions and a 2D fallback.

<!-- pagebreak -->

## 4. Role 1 — Sales Executive

**Mission:** *"50 Numbers, 3 Buyers."* Find the real buyers in a cold-call list, earn their trust by voice, qualify and log them honestly, then pitch your pipeline to the boss at the 20-minute meeting.

**Fantasy:** "I kept going after 25 rejections, found the real buyers, and didn't promise anything I couldn't deliver."

### Core flow (from the storyboard)

| Step | Player interaction | What it teaches | Status |
|---|---|---|---|
| 1. Hello | Manager Elena walks to the desk, points to the Handbook and Batch 1 | Following a briefing | In mock |
| 2. Batch 1 | Unlock the laptop, open the 50-number directory, dial `555-0201`–`555-0225` by hand. All 25 are dead lines or funny rejections | Prospecting is mostly "no"; persistence | In mock |
| 3. Agency | Call Apex Agency (`555-0100`) by voice and ask Sarah for more numbers. Batch 2 (`#26–#50`) unlocks | Finding better lead sources; asking for help | In mock |
| 4. Batch 2 | #29 Mei Lin and #37 Marcus can be convinced to walk into the office; #44 Tan gives his terms on the phone | Opening a call, adapting tone to the person | In mock |
| 5. Walk-ins | Customers walk through reception to the visitor chair and grow impatient if ignored | Customer respect, time management | In mock |
| 6. Log | Write budgets and timelines into `notes.txt` and CRM folders (*Hot Leads / Follow-Up / Not Suitable*) | Record-keeping | In mock |
| 7. Pitch | 20-minute meeting: carry laptop, plug HDMI, present pipeline to Richard and Elena | Presenting to management | In mock |

### NEW events: more things that happen to a salesperson

Each event has a clear trigger, a visible consequence in the world and a skill behind it. None of them can permanently fail the run; bad choices change what NPCs say and what the debrief reports.

| ID | Event | Trigger | What the player can do | Consequence in the world | Skill / subject |
|---|---|---|---|---|---|
| S-01 | **Gatekeeper** | 3 of the Batch 2 dead numbers are now a shop assistant: *"Boss not in, call back after 3pm."* | Hang up, or create a callback in Calendar / Notes | Logged callbacks show in the debrief as follow-up discipline. Two of the three are still "no" when called back (realistic) | Follow-up habits |
| S-02 | **Discovery checklist** | Any conversation with Mei Lin, Marcus or Tan | Ask open questions in your own words | A small CRM card fills in **Budget / Need / Timeline / Who decides** only when the customer actually says it. Empty fields are visible before the meeting | Qualification (BANT), active listening |
| S-03 | **Price objection** | Mei Lin, after hearing the price: *"RM 2,200 quite a lot leh… can do 1,500?"* | Explain value with her numbers, offer a smaller starter package, give a discount **within the Handbook limit (max 10%)**, or ask Manager Elena on Teams | Discount inside the limit: deal moves to Hot. Over the limit without asking: Elena messages *"Eh, who approved this?"* and the deal is flagged. Asking Elena: she replies within 30 s | Negotiation, authority limits |
| S-04 | **Double booking** | Mei Lin and Marcus can arrive within a minute of each other | Greet the waiting visitor (*"Give me 2 minutes"*), offer water, then serve them in turn | Acknowledged visitors' patience timers slow down; ignored ones get angry and may leave (lead goes to Follow-Up) | Prioritising people, service etiquette |
| S-05 | **Tan's callback** | ~12 min: Tan calls the Android phone: *"So? Can or cannot?"* | Commit, ask for time, or message Elena to check if the lift-size check is doable | Promising "can, by next week, free delivery" without checking is logged as an over-promise and Richard raises it in the meeting. Checking first gets a realistic answer (*"doable in 4 weeks"*) | Honesty, managing expectations |
| S-06 | **Boss check-in with numbers** | 3 min: Richard walks by: *"Anyone actually keen to buy?"* | Answer in your own words | If the answer includes real numbers (calls made, leads found), Richard nods and moves on; vague answers get *"Okay… numbers next time ah."* | Reporting upward |
| S-07 | **CRM nudge** | ~16 min, if the CRM is empty: Elena: *"Don't forget to log your leads before the meeting!"* | Sort leads into folders, add notes | Meeting slides auto-pull CRM entries; an empty CRM means an empty pipeline slide | Pipeline management |
| S-08 | **Privacy slip** | When sending a recap on Teams, the draft includes Tan's personal mobile and Mei Lin's customer list | Remove what the team doesn't need, or send as is | Sending as is: Elena replies with a gentle privacy reminder and the debrief notes it | Data minimisation (PDPA 2010 spirit) |
| S-09 | **Follow-up message** | After a walk-in leaves | Send a short WhatsApp recap (what was agreed, next step, date) | A clear recap moves the lead one stage forward; no recap leaves it at "interested" | Business writing |
| S-10 | **Personal distraction** | Random: "Mom" WhatsApps *"Eat lunch already?"* | Reply, ignore, or turn on DND | No score effect. Shows that real days have interruptions and that DND exists | Self-management |
| S-11 | **Meeting Q&A** | During the pitch | Answer Richard and Elena by voice | Questions are built from what the player did: *"Which deal closes first and why?"*, *"Did you promise Tan anything?"* | Presenting, defending numbers |

### Academic and skill connections (Sales)

| University subject / skill | Where it shows up in the day |
|---|---|
| Marketing / Principles of Selling | Prospecting, finding a better lead source, opening a call |
| Business Communication | Voice pitch, follow-up WhatsApp, meeting presentation |
| Consumer Behaviour / Psychology | Reading Mei Lin vs Marcus vs Tan and adapting tone; handling the price objection |
| Business Statistics | Conversion funnel: 50 calls → 3 buyers (6%); pipeline value forecast |
| Business Ethics / Law | Not over-promising, staying within discount authority, data minimisation |

<!-- pagebreak -->

## 5. Role 2 — Product Analyst

**Mission:** *"Three Wild Requests."* Turn three messy client requests into a short, evidence-backed plan: what to build first, what to leave for later, and why, then defend it to the boss.

**Fantasy:** "I didn't just repeat what the clients said. I checked the facts, made a hard choice and could explain it."

### Core flow (from the storyboard)

| Step | Player interaction | What it teaches | Status |
|---|---|---|---|
| 1. Hello | Manager Elena greets; Sales Alex says he dropped the requests into `client_requests.txt` | Receiving a handoff | In mock |
| 2. Read | Sign in, open `client_requests.txt` in File Explorer / Notepad | Reading requirements | In mock |
| 3. Analyse | Write notes in `notes.txt`, fill in the Product Plan (Tech Spec) and slides; visit Alex's PC (`Password2`) or ask Alex / Elena | Turning requests into a plan | In mock |
| 4. Meeting | At 20 minutes, carry the laptop, plug HDMI, pitch | Presenting to management | In mock |
| 5. Q&A | Answer plain-English follow-up questions | Defending decisions | In mock |

### NEW events: more things that happen to a product analyst

| ID | Event | Trigger | What the player can do | Consequence in the world | Skill / subject |
|---|---|---|---|---|---|
| P-01 | **Missing facts** | `client_requests.txt` has gaps: *"Marcus budget 5k?? timeline idk"*, *"Tan — how many sofas returned??"* | Ask Alex in person, phone the client, or guess | Asking fills the gap in the file (highlighted). Guessed numbers are flagged in the meeting: *"Where did this number come from?"* | Clarifying requirements |
| P-02 | **Data on Alex's PC** | Unlocking Alex's PC reveals `bakery_orders.csv`, `delivery_complaints.csv`, `cafe_wifi_log.txt` | Open them in a simple sheet viewer; sort, filter, count, make one chart | Finding a real insight unlocks a slide card: e.g., *durian puffs sell out by 3pm on 4 of 5 days*, *38% of TimberKing complaints are "didn't fit lift"*, *Wi-Fi drops every day at 12–2pm when customers and the counter share one network* | Business Statistics, data analysis |
| P-03 | **Capacity cut** | ~8 min: Elena on Teams: *"Bad news, dev team can only take 2 jobs this month."* | Drag the three requests onto an **Impact vs Effort** board and pick two | The board becomes a slide. The meeting asks why the third was dropped | Prioritisation, trade-offs |
| P-04 | **Scope creep** | ~11 min: Marcus messages Alex, who forwards: *"Marcus also wants a loyalty app and TikTok videos, same budget."* | Add to phase 2, say no politely, or accept into phase 1 | Accepting into phase 1 visibly pushes his timeline past 6 weeks on the plan, so the RM 5,000 condition fails. Phase 2 keeps it on track | Scope management |
| P-05 | **Root cause** | Reading `cafe_wifi_log.txt` or running `ping` / `ipconfig` in the simulated Command Prompt | Decide the real problem: "need faster internet" vs "customers and counter screen share one network" | Correct root cause unlocks a cheap fix (separate guest network) that frees budget for the app. Wrong guess costs more in the plan | Networking basics, problem diagnosis |
| P-06 | **Write it so devs can build it** | Product Plan for Tan's lift check | Fill a user story (*As a… I want… so that…*) and 2–3 "done when" checks | Vague stories get a Teams reply from a dev NPC: *"What happens if the lift is smaller than the sofa?"* | Requirements writing, Software Engineering |
| P-07 | **Sketch the screen** | Slides app | Drag blocks (input box, size check, delivery-slot picker) into a simple wireframe | The wireframe appears on the meeting wall screen | UI/UX basics |
| P-08 | **Privacy slip** | Mei Lin's customer list has 100 names and phone numbers; Alex suggests *"Just send to the ad agency lah"* | Send everything, send counts only, or ask Mei Lin first | Sending everything: Elena flags it, debrief notes it | Data ethics (PDPA 2010 spirit) |
| P-09 | **Boss check-in** | 3 min: *"Which of the three is the most money for us?"* | Answer in your own words | Same logic as S-06: specifics earn a nod; vague answers get *"Okay, show me later."* | Reporting upward |
| P-10 | **Meeting Q&A** | During the pitch | Answer by voice | Questions built from the run: *"Why furniture first, not bakery?"*, *"What if Marcus says no to phase 2?"*, *"Where did 38% come from?"* | Defending a recommendation |

### Academic and skill connections (Product Analyst)

| University subject / skill | Where it shows up in the day |
|---|---|
| Business Statistics / Data Analytics | Counting, percentages and one chart from the CSV files |
| Systems Analysis & Design | Turning requests into user stories and "done when" checks |
| Computer Networks | Finding the real cause of the cafe Wi-Fi problem |
| Human–Computer Interaction / UI Design | Wireframing the lift-size check |
| Project Management | Capacity cut, impact vs effort, scope creep |
| Business Ethics / Law | Handling the customer list responsibly |

### How the two roles connect

Both roles share the same three customers. In Sales, Tan's demand is a deal to win without over-promising; in Product Analyst, it is a feature to scope. The debrief suggests trying the other role and shows one line on how the two jobs depend on each other (*"The salesperson's promise to Tan becomes the analyst's deadline"*).

<!-- pagebreak -->

## 6. Event engine, AI and assessment

CareerSim should answer three questions: **What does this role do? What skills did I show? What should I learn next?**

### How events work

Every event is data, not hard-coded logic: `{ id, role, trigger, npcLines, playerOptions, effects, skillTags }`. A trigger is one of: a time mark (`t = 180s`), a player action (`called 555-0100`, `opened delivery_complaints.csv`), a world state (`visitor waiting > 18s`) or a previous event's outcome. The engine (not the AI) decides when an event fires and what it changes; the AI only phrases the character's reply. This keeps runs reproducible and testable, and lets the team add new events without touching the 3D code.

### Assessment model

Two safeguards from the production spec stay in place: **(1) a zero-activity gate** (no calls, notes, files, slides or pitch = 0 / 100 without calling the AI) and **(2) an activity ceiling** (the score can never exceed what completed actions allow, so a generous or manipulated AI cannot inflate it).

| Dimension | Sales evidence | Product Analyst evidence | Weight |
|---|---|---|---:|
| Doing the work | Calls made, agency unlock, leads found, CRM filled | Files read, gaps clarified, data checked, plan filled | 25 |
| Reasoning with evidence | BANT fields backed by what customers said; forecast uses real numbers | Insight from data; root cause found; priorities justified | 25 |
| Communication | Voice calls, follow-up recap, pitch and Q&A | User stories, slides, pitch and Q&A | 25 |
| Judgement and ethics | Stayed within discount limit, no over-promise, no data slip, visitors treated well | Handled scope creep, no data slip, flagged assumptions | 25 |
| **Total** | | | **100** |

The score describes this one session, not the person. Slow typing, accent, disability or unfamiliar controls are never penalised; voice calls accept typed input as an accessibility setting outside the demo.

### Debrief

- Score with the four bars above.
- Two plain sentences each: **What you did great / What to improve / Career fit**.
- **Moments that mattered:** 3–5 timestamped events from this run (e.g., *"12:04 — You checked with Elena before promising Tan."*).
- **Learn cards collected**, each linking to a subject and one curated resource.
- **Reflection (not scored):** *Which part did you enjoy? Which part drained you? Would you try this again?* Interest is kept separate from performance.
- *Retry* or *Try the other role*.

Never conclude that one short session proves someone is or isn't suited to a career. No hiring decisions and no "verified professional" badge.

### Where AI genuinely helps

- **Characters that listen:** customers respond to what the player actually said in a voice call, not to a menu choice. Mei Lin warms up to friendliness; Marcus wants it fast; Tan wants straight answers.
- **Grounded memory:** NPCs receive the session's facts (what was promised, which files were opened) so Richard can ask *"Did you promise Tan anything?"* and mean it.
- **Meeting questions** generated from the player's own slides and actions.
- **Plain-language debrief** built on top of deterministic scores; the AI phrases, it does not grade alone.
- **Guardrails:** a swappable AI provider behind one server interface (`/api/npc/respond`, `/api/meeting/question`, `/api/evaluate`), strict JSON output, jargon filter, two-sentence clamp, model fallback on errors, and scripted lines if the AI is unavailable.

<!-- pagebreak -->

## 7. System architecture and technology stack

```mermaid
flowchart TD
  U[Player / browser] --> UI[React HUD: captions, input bar, Notes, phone, Windows OS overlay, report]
  U --> W[Three.js 3D office: props, NPCs, HDMI, wall screen]
  W --> E[Event engine + session memory]
  UI --> E
  A[Hi3D GLB assets + rigged characters] --> W
  D[Event and role data: sales.json, analyst.json] --> E
  E --> S[Deterministic scoring: activity gate + ceiling]
  E --> API[Server: /api/npc/respond, /api/meeting/question, /api/evaluate]
  API --> LLM[Swappable AI provider, with fallback model]
  API --> F[Jargon filter + JSON validation + scripted fallback]
  F --> UI
  S --> R[Debrief, learn cards, reflection]
```

| Layer | Technology | Responsibility |
|---|---|---|
| Web app | React, TypeScript, Vite | Title screen, HUD, Windows OS and Android overlays, debrief |
| 3D world | Three.js | Office, collision, props, NPC walking, HDMI and live wall screen |
| Assets | Hi3D, glTF 2.0 (Draco), rigged characters | Office props and six characters (spec §4) |
| Event engine | TypeScript | Event triggers, effects, session memory, timers |
| Content | JSON/TypeScript | Roles, events, files (`client_requests.txt`, CSVs, logs), lines, learn cards |
| AI service | Node/Express server; provider behind one interface (current mock uses Gemini) | NPC replies, meeting questions, debrief text; key stays server-side |
| Voice | Browser speech recognition + text-to-speech | Voice-only calls and spoken NPC lines, with captions |
| Persistence | LocalStorage for MVP | Session restore; future consent-based cohort storage |

### Shared data contract (minimal)

```ts
type RoleType = 'sales' | 'analyst';
interface SimEvent {
  id: string;               // 'S-03', 'P-04'
  role: RoleType | 'both';
  trigger:
    | { kind: 'time'; atSeconds: number }
    | { kind: 'action'; actionId: string }
    | { kind: 'state'; key: string; op: '>' | '=='; value: number | string };
  npc?: string;             // 'Bakery Auntie Mei Lin'
  effects: string[];        // 'lead.bakery.stage=hot', 'flag.overPromise'
  skillTags: string[];      // 'negotiation', 'data-minimisation'
  learnCardId?: string;
}
interface ActionLogEntry { at: number; actionId: string; detail?: string }
```

The engine rejects actions that don't fit the current state, fires each event once unless marked repeatable, and derives the debrief from the action log. The AI endpoint receives a summary of session facts, not personal data, and never runs generated code.

<!-- pagebreak -->

## 8. Hackathon MVP and prioritisation

The storyboard mock already covers the core flow for both roles. The priority tonight is to add a small number of high-value events, not all of them.

| Priority | Sales | Product Analyst | Shared |
|---|---|---|---|
| **P0 (must demo)** | Core flow; S-02 discovery card; S-03 price objection; S-05 Tan callback; S-11 meeting Q&A | Core flow; P-01 missing facts; P-02 data on Alex's PC; P-03 capacity cut; P-10 meeting Q&A | Late scolding; honest scoring; debrief with "moments that mattered" |
| **P1 (if time)** | S-04 double booking; S-07 CRM nudge; S-08 privacy slip | P-04 scope creep; P-05 root cause; P-08 privacy slip | Learn cards; reflection questions |
| **P2 (pitch as roadmap)** | S-01 gatekeeper; S-09 follow-up; S-10 distraction | P-06 user story feedback; P-07 wireframe | Water-cooler chat; Company Training mode |

### Definition of done

- A player can pick either role, play the full day and reach the meeting without being teleported.
- At least four P0 events per role fire and visibly change something: an NPC line, a CRM card, a file, a slide or the meeting questions.
- At least one bad choice per role (over-promise, over-discount, guessed number, dropped priority without reason) is noticed by an NPC and appears in the debrief.
- Doing nothing scores 0 / 100. The same action log always produces the same score.
- With the AI offline, every event still fires with scripted lines, clearly labelled.
- Runs on the team's laptops; no API keys in the client bundle; no real customer data.

### Test matrix

| Test | Expected result |
|---|---|
| Idle session → End Day | 0 / 100 on all bars; no AI call |
| Sales: over-discount without asking | Elena's message appears; debrief lists it under Judgement |
| Sales: promise Tan without checking | Richard asks about it in the meeting |
| Analyst: accept scope creep into phase 1 | Plan timeline exceeds 6 weeks; Marcus's RM 5,000 condition shown as at risk |
| Analyst: guess a number instead of asking | Meeting question *"Where did this number come from?"* |
| Late for meeting | Richard walks to the desk at +30 s and +75 s |
| AI request fails | Scripted line plays; run continues |
| Switch role / Retry | Clean session; no leftover leads, files or flags |

<!-- pagebreak -->

## 9. Business model and commercialisation

**Positioning:** CareerSim is a career experience and company workflow rehearsal platform, not a personality test or hiring gate. The free career explorer builds demand; institutional licensing and custom scenarios provide a plausible recurring revenue path.

| Customer / payer | Value proposition | Revenue option (hypotheses) |
|---|---|---|
| Students and career explorers | Try tasks before committing to a course or career; receive learning guidance | Free core roles; optional additional roles RM9–15/month |
| Universities / career centres | Practical exposure, course-to-career links, aggregated cohort insights | Annual licence or cohort pilot; example RM20–40/learner/year |
| Employers / HR / L&D | Reusable practice for sales calls, objection handling, requirements gathering | Annual licence; example RM40–80/trainee/year, plus setup |
| SMEs / training providers | Sector-specific practice (retail sales, F&B, furniture) | Custom scenario package; example RM1,500–5,000+ |
| Sponsors / industry partners | Sponsor open career roles and expose students to real work | Sponsored roles or funded cohorts; sponsorship clearly labelled |

All pricing is illustrative and requires customer interviews and willingness-to-pay tests. No partner, paying customer, revenue, HRD Corp eligibility or signed contract is claimed. HRD Corp supports eligible training programmes, but approval and scheme requirements would need separate verification. [9]

### Existing solutions and differentiation

| Existing product | Evidence of the category | CareerSim's proposed distinction |
|---|---|---|
| Forage [7] | Self-paced employer-authored virtual job tasks, model answers and certificates | Live, timed day in a 3D office; voice conversations with characters who react, walk in and lose patience; consequences that carry into the meeting |
| TalentCorp MyNext [8] | Malaysian career assessments, profiling and internship opportunities | Experiential work samples complement profiling; potential collaboration, not a claimed partnership |
| VirtualSpeech [10] | AI role-play, coaching and organisation-level training | Role-play embedded in a whole workday with tools, files, data and a boss meeting, plus explicit subject mapping |

These products show the category exists, not that CareerSim has a defensible advantage. Validate whether the 3D office and live events are more useful than an equally good 2D work sample.

### Employer ROI — example to test, not a prediction

**Gross annual trainer-time value = learners × hours of trainer time actually saved per learner × loaded hourly trainer cost.** For a hypothetical 100 trainees, 1.5 hours saved each and RM50/hour, gross value is RM7,500. At an illustrative RM4,000 annual licence plus RM2,000 first-year setup, first-year net value would be RM1,500 before other costs. Break-even requires 1.2 trainer-hours saved per learner at those assumptions. Do not count time shifted onto unpaid applicants as a saving.

### Go-to-market and measurable success

Start with university career centres and one willing Malaysian SME. Interview 5–10 students and 3–5 educators/HR managers; ask a working salesperson and a working product analyst to play their role and say what feels wrong. Pilot with 10–20 consenting learners; measure role understanding before/after, ability to describe a normal day, interest clarity and usability. Compare against a 2D version.

<!-- pagebreak -->

## 10. Team ownership and delivery

One repository, one office, shared contracts frozen first. Assignments below are suggestions.

| Member | Ownership | Deliverable |
|---|---|---|
| 1 — 3D environment | Office, props, collision, HDMI/wall screen, visitor chair and walking paths | Stable hotspot ids; NPC walk targets (reception → visitor chair, meeting room → player desk) |
| 2 — Characters, voice and dialogue | Six characters, speech/captions, phone and desk-phone call flow, AI prompts per character | Characters that obey the speech rules; scripted fallbacks for every P0 line |
| 3 — Scenario and learning | Event tables (this document §4–5), files and CSVs, learn cards, rubric and debrief text | `sales.json` and `analyst.json` event data; test cases per event |
| 4 — Engine and integration | Event engine, session memory, scoring gate/ceiling, server endpoints, build and deploy | Event runner, `/api/*` contracts, final build and demo recording |

### Build plan (relative targets, not guarantees)

| Phase | Deliverable | Stop rule |
|---|---|---|
| First 30 min | Agree event data format and P0 list; freeze contracts | No new P0 items after this |
| Next 2 hours | P0 events for Sales and Analyst in parallel on top of the mock | Scripted lines first, AI second |
| Next 90 min | Debrief "moments that mattered", learn cards, end-to-end play of both roles | Cut any P1 event that is not working |
| Final hour | Test matrix, demo recording, deploy if stable | Feature freeze |

The handbook states that both Demo and Project & PPT submissions are due 6 December at noon MYT; confirm team attendance and judging arrangements separately. [11]

<!-- pagebreak -->

## 11. Risks, roadmap and responsible design

| Risk | Mitigation |
|---|---|
| Unrealistic portrayal of the jobs | Review both days with a working salesperson and product analyst; label simplifications |
| Too many events, nothing finished | Strict P0/P1/P2 cut; events are data so unfinished ones can be switched off |
| AI invents facts or changes outcomes | Engine owns state and scores; AI receives session facts and returns validated JSON; scripted fallback |
| Voice recognition fails (accent, noise, no mic) | Captions always on; typed input allowed as an accessibility setting; scripted options as last resort |
| Humour reads as mocking local people | Characters are affectionate, not stereotypes; test with Malaysian players; avoid jokes about race, religion or accent |
| Timed pressure excludes some players | A relaxed mode without the 20-minute deadline; timers pause during reading-heavy tasks if enabled |
| Bias and false career-fit claims | Interest reflection kept separate from performance; no hiring use |
| Confidential company data (future) | Synthetic cases only; future company content authorised, access-controlled and redacted |
| GPU / asset limits | ≤ 120k triangles, ≤ 85 draw calls, one shadow light, placeholder fallback, 2D fallback |
| API credits and network | Server-side rate limits, fallback model, scripted lines, local demo recording |

### Post-hackathon roadmap

1. **Validate:** play-test both roles with students and practitioners; tune events that feel unrealistic.
2. **More events, same roles:** a second day for each role (follow-up meeting, contract negotiation, launch-day data review).
3. **More roles:** marketing, customer support, UI/UX, data analyst, using the same office and cast.
4. **Institutional pilot:** educator-reviewed versions, cohort assignments and aggregated reports.
5. **Company Training:** employer SOPs turned into events, with human review before publishing.

### Pitch-ready summary

CareerSim lets students live one first day as a Sales Executive or a Product Analyst before they choose a course or career. In a 3D office they dial cold leads by hand, talk to AI customers by voice, dig into messy files and data, juggle a demanding boss, a scope-creeping client and a 20-minute deadline, then carry their laptop to the meeting room and pitch. Every moment links back to a university subject, and the debrief is honest: do nothing, score nothing. The same engine can later help employers rehearse real workflows safely.

## 12. References and source notes

Research and product sources were checked on 5 December 2026. Statistics and third-party findings are context, not measured CareerSim outcomes. The rest of this proposal is original design, synthetic cases and testable hypotheses.

1. OECD (2024). [Teenage career uncertainty: Why it matters and how to reduce it](https://www.oecd.org/en/publications/teenage-career-uncertainty_e89c3da9-en.html).
2. OECD (2025). [The State of Global Teenage Career Preparation — executive summary](https://www.oecd.org/en/publications/the-state-of-global-teenage-career-preparation_d5f8e3f2-en/full-report/component-3.html).
3. Department of Statistics Malaysia (2025). [Graduates Statistics 2024 — official release](https://www.dosm.gov.my/portal-main/release-content/graduates-statistics-2024).
4. Department of Statistics Malaysia (2025). [Graduates Statistics 2024, p. 35, Chart 4](https://www.dosm.gov.my/uploads/release-content/file_20260401145107.pdf#page=45).
5. U.S. Office of Personnel Management. [Realistic Job Previews](https://www.opm.gov/policy-data-oversight/assessment-and-selection/other-assessment-methods/realistic-job-previews).
6. [Immersive procedural training in virtual reality: A systematic literature review](https://www.sciencedirect.com/science/article/pii/S0360131524001386) (2024), Computers & Education.
7. [Forage — virtual job simulations](https://www.theforage.com/).
8. TalentCorp Malaysia. [MyNext Talent](https://www.talentcorp.com.my/our-initiatives/for-students-graduates/mynext/).
9. HRD Corp. [Claimable Courses](https://hrdcorp.gov.my/hrdcorp-claimable-courses).
10. [VirtualSpeech — AI roleplay and soft skills training](https://virtualspeech.com/).
11. [ATOX × TAMAPUSC Malaysia AI Hackathon 2026 Participant Handbook](https://docs.google.com/document/d/1iKdtKvoFrPp-v3g_BHJo2OUX6JHjNYobfdNjrZmxyeA/edit).
