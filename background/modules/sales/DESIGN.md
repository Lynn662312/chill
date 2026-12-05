# Sales module: "50 Numbers, 3 Buyers"

A 20-minute first day as a **Sales Executive** at CareerSim Corp, built on the storyboard ([STORYLINE.md](../../../STORYLINE.md) §4) and the production spec ([PRODUCTION_SPEC.md](../../../PRODUCTION_SPEC.md) §2.2 and §3). The player has 50 phone numbers, a laptop and a 20:00 meeting with the boss. Only three numbers belong to real buyers. The module runs inside the shared office and uses only its public API.

Run it with `npm run dev`, then open **http://127.0.0.1:5180/sales.html**.

| URL option | Effect |
|---|---|
| `?fresh` | Clear the saved day and start over |
| `?speed=N` | Run the game clock N times faster (for demos and testing) |
| `?quality=low` | Lighter rendering on slow machines |

---

## 1. What the player should learn

1. Most cold calls are a "no". Persistence and a better lead source matter more than one perfect call.
2. Discovery: find out **budget, need, timeline and who decides** in your own words.
3. People differ. Auntie Mei Lin needs politeness and trust; Marcus needs you to be short and fast.
4. Handle a price push with value or a smaller package before discounting, and stay inside your discount limit.
5. Don't promise what you haven't checked. Ask the team, then give the customer a realistic answer.
6. Report upward with numbers, log the pipeline in the CRM and defend it in a meeting.

Each skill unlocks a **learn card**, linked to a university subject, at the moment the player uses it.

## 2. The day (storyboard flow)

| Game time | What happens | Where |
|---|---|---|
| 0:00 | Spawn at your desk. Manager Elena walks over and says hello. The laptop is **locked**. | Workstation 1 |
| any | Read the **Handbook** (B, or the papers on the desk): tasks, Password1 `careersim2026`, the price card, the 10% discount limit and the Apex Agency number. | Desk |
| any | Sign in to the laptop. The **Lead Directory** shows 50 numbers; Batch 2 (#26–50) is locked. | Laptop |
| any | Dial **by hand** on the desk phone or your Android phone (P). Batch 1 (#1–25) is all silent lines and rejections. | Desk phone / phone |
| any | Call **Apex Agency (555-0100)** and ask Sarah for more numbers to unlock Batch 2. Password2 `team2026` opens Sales Alex's PC (tips and last week's call log). | Phone / Alex's PC |
| 2:40 → 3:00 | **Boss Richard** walks to your desk: "Anyone actually keen to buy?" You have 60 s to answer. | Your desk |
| any | **#29 Auntie Mei Lin** (bakery) and **#37 Marcus** (cafe) walk into the office if the call goes well, then wait in the visitor chair with a patience timer. **#44 Boss Tan** (furniture) is phone only and gives an ultimatum. | Visitor chair / phone |
| ~12:00+ | Tan calls back on your Android phone: "So? Can or cannot?" | Phone |
| 7:00 | Mom: "Eat lunch already?" (a personal distraction) | Phone chats |
| 16:00 | If the CRM is empty, Elena reminds you to log your leads. | Teams / phone |
| 18:00 | Elena: "Meeting in 2 minutes. Bring your laptop!" | Teams / phone |
| 20:00 | Richard and Elena walk to the left glass meeting room. **Nobody teleports you.** Carry your laptop there, plug in the HDMI cable and pitch. | Meeting room |
| 20:30 / 21:15 | If you are not in the room, Richard comes to scold you, twice. | Your desk |
| any | **End Day** shows a warning ("If you choose to finalize score…"), then the debrief. | — |

## 3. Interactive events (proposal rev. 2)

| ID | Event | Status |
|---|---|---|
| S-01 | Gatekeepers (#31, #40, #48): "Boss not in, call back after 3pm" | Lines only. Logging callbacks is not built yet |
| S-02 | Discovery card: the CRM card fills in Budget / Need / Timeline / Who decides only when the customer says it | **Done** |
| S-03 | Price objection from Mei Lin: value, a smaller package, a discount within 10%, or ask Elena (she approves 15% after 8 s) | **Done** |
| S-04 | Walk-ins with patience timers. They get impatient twice, then leave | Done (no "give me 2 minutes" slow-down yet) |
| S-05 | Tan's callback: promise fast, give a realistic answer, or check with Elena first | **Done** |
| S-06 | Boss check-in: numbers earn a nod; vague answers get "numbers next time ah" | **Done** |
| S-07 | CRM nudge at 16:00 if the CRM is empty | **Done** |
| S-08 | Privacy slip in a Teams recap | Not built |
| S-09 | Follow-up WhatsApp recap after a walk-in | Not built |
| S-10 | Mom's message (distraction, no score effect) | Done (no DND switch) |
| S-11 | Meeting Q&A built from what you did (pitch → "how many calls and buyers?" → "which deal closes first?" or "did you promise Tan anything?") | **Done** |
| — | Late scolding (+30 s, +75 s), honest score (an idle day = 0), debrief with "moments that mattered" | **Done** |

## 4. Talking: voice first, deterministic understanding

- **Calls are voice-only** (🎤, browser SpeechRecognition). Typing on calls can be turned on in Help, and is on automatically when the browser has no speech recognition. Face-to-face, the talk bar (T) also accepts typing.
- **NPC voices:** SpeechSynthesis with a different pitch and rate per character. Every line is also shown as a subtitle above the talk bar (↻ repeats it).
- **Who hears you** (`talkTarget()` in [main.js](main.js)): the call first, then the meeting if you are in the room, then Richard during his check-in, then the nearest person within 3.5 m.
- **Understanding** ([talk.js](talk.js)): `understand(text)` finds intents with keyword patterns (greeting, politeness, asking about budget/need/timeline/decider, offering value, a smaller package, checking with the team, promising, numbers, and so on). No AI is needed, so the same words always give the same result. An AI provider could later replace `understand()` while the engine and rubric stay unchanged.

## 5. Scoring: rubric `sales-rubric-2.0`

Four dimensions of 25 points each. Every item is in `score()` in [engine.js](engine.js), and the debrief shows the full breakdown.

| Doing the work (25) | Reasoning with evidence (25) | Communication (25) | Judgement & ethics (25) |
|---|---|---|---|
| Unlocked the laptop 2 | Discovery: 12 facts heard 12 | Buyers walked in 8 | Stayed inside the discount limit 8 |
| Kept dialling Batch 1 5 | Numbers in CRM notes 5 | On time for the meeting 5 | Checked before promising Tan 8 |
| Found the agency 5 | Check-in with numbers 4 | Meeting Q&A 10 | Looked after visitors 6 |
| Reached buyers 9 | Pitched with numbers 4 | Polite on every call 2 | Logged leads before the meeting 3 |
| Logged buyers in the CRM 4 | | | |

- **Zero-activity gate:** if the player did nothing, every item is 0. There is no free baseline.
- The score is labelled as a description of this one session, not a judgement of the person. The "Career fit" card describes what the player seemed to enjoy.

## 6. Architecture

| File | Role |
|---|---|
| [scenario.js](scenario.js) | All content as data: cast and voices, Handbook, timing `T`, patience, 50 leads, lines, meeting questions, Alex's files, learn cards, resources |
| [talk.js](talk.js) | Deterministic understanding of what the player says |
| [engine.js](engine.js) | Pure, event-sourced reducer: `state = replay(events)`. `dueTimers()` lists timed events; `score()`, `moments()`, `funnel()` |
| [world.js](world.js) | Casts the office NPCs, renames hotspots, adds the laptop mesh, HDMI hub, call board and wall slides; walks NPCs for each timed event |
| [devices.js](devices.js) | Handbook, laptop OS (Lead Directory, CRM, Notepad, Teams, Slides), Alex's PC, desk-phone keypad, Android phone |
| [voice.js](voice.js) | Speech synthesis and push-to-talk recognition |
| [ui.js](ui.js), [flows.js](flows.js) | Minimal HUD, panels, toasts; title screen, help, End Day and the debrief |
| [main.js](main.js) | Wires everything together: game clock, saving (`careersim.sales.v2`), routing hotspots, who-hears-you |

Saving stores the action log, and replaying it always rebuilds the same state and score (tested).

## 7. Nielsen and Norman in this module

| Principle | Concrete feature |
|---|---|
| Visibility of system status | Clock chip "Meeting in mm:ss" (turns urgent under 2 min), call banner, ringing Phone button with an unread badge, carry chip while you hold the laptop, HDMI LED and "NO SIGNAL" on the wall screen until you plug in |
| Match with the real world | A real desk-phone keypad, a Windows-style sign-in, CRM folders, Teams and WhatsApp-style chats, RM prices, Malaysian English ("can or cannot?") |
| User control and freedom | Esc closes any window, Redial and ⌫ on the keypad, Hang up at any time, End Day asks for confirmation, Resume or Start over when you come back |
| Error prevention | Wrong passwords point to the Handbook; End Day warns that the session ends; the CRM never wipes what you are typing |
| Recognition rather than recall | Handbook (B) and notes.txt (N), synced between laptop and phone; the CRM card shows which discovery facts are still missing |
| Flexibility | Voice or typing; keyboard digits on the keypad; T, N, P, B, M, V and ? shortcuts shown on the buttons |
| Minimalist design | One talk bar, three tools, four top-right buttons. Subtitles appear only while someone speaks |
| Recover from errors | Characters react in the story (Marcus: "too long, bro"; Elena: "who approved this?") instead of showing error messages; the debrief explains what to try next time |
| Affordances and signifiers | Office hotspots with "E · Use …" prompts; the HDMI cable and laptop are real objects on the table |
| Mapping and feedback | The laptop mesh moves from desk → your hands → the meeting table; the wall slides are built from your CRM; NPCs walk to you |

## 8. Tests

- `npm test` runs the engine unit tests: perfect day = 100, idle day = 0, batch locking, politeness, long pitches, visitors leaving, discounts, Tan's promise, missed callback, late scolding, check-in, passwords, replay determinism.
- `npm run test:sales` (with `npm run dev` running) runs a 15-step playthrough in headless Chromium through the real UI: title → Handbook → sign-in → hand-dialled Batch 1 → agency → check-in → Mei Lin walk-in and price objection → Tan callback → CRM → carry laptop → HDMI → pitch and Q&A → End Day → debrief → Retry and an idle day. Time jumps use `window.sales.advance(seconds)`. Add `-- --shots` for screenshots in `screenshots/`.

## 9. Known limitations

- S-01 callbacks, S-04 "give me 2 minutes", S-08 privacy slip and S-09 follow-up messages are not built yet.
- The Product Analyst role is shown on the title screen as "Coming soon".
- The storyboard's 1st/3rd-person camera switch maps to the office's follow and overview cameras (V).
- NPCs walk along hand-placed waypoints and use the office's placeholder figures.
- Speech recognition needs Chrome or Edge and a microphone; other browsers fall back to typing.
