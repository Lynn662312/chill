# ATOX AI for Malaysia 2026 — Project & PPT Submission Content

Use this document as the copy-ready draft for the submission form. Replace every item marked `[FILL IN]` before submitting.

## 1. Team name

Chill Chill

## 2. Project title

**CareerSim — Experience the Role Before Choosing the Career**

## 3. Team contact name

1. Lim Jia Ying
2. Kok Ngin Hao
3. Lee Zhi Win
4. 


## 4. Team contact email

jiaying662312@gmail.com

## 5. WhatsApp number / Phone number

60124056204

## 6. Team members and roles

- `[FILL IN: name]` — Team lead; product direction, integration and presentation
- Lim Jia Ying — 3D environment, assets, collision and interaction design
- `[FILL IN: name]` — AI characters, dialogue, voice and backend integration
- `[FILL IN: name]` — Scenario design, testing, learning content and pitch deck

Remove unused lines. Include every member, including the team lead.

## 7. Track selection

Select:

- **Education, Skills & Employment**
- **Hi3D Special Track | Imagine Beyond 3D**

## 8. Project summary (100–200 words)

CareerSim is a browser-based 3D career simulation for Malaysian students and early-career learners who may know course names but have not experienced the daily work behind a career. Learners choose either Sales Executive or Product Analyst and spend one simulated first day in a fictional Malaysian office. They handle cold calls, customer conversations, messy client files, notes, prioritisation, a changing workload and a final presentation to a boss. The player must physically walk through the office, use workplace devices, carry a laptop and connect an HDMI cable before presenting.

AI characters respond to what the learner says, while deterministic simulation rules control tasks, consequences and scoring. The debrief explains what went well, what needs improvement, career fit and the university subjects used during the day. CareerSim makes career exploration more concrete than a quiz and gives universities, career centres and employers a reusable practice environment. The prototype uses synthetic scenarios and fictional Malaysian businesses, so no real customer data is required.

## 9. AI approach and data sources

AI is used for grounded NPC dialogue, meeting questions, voice/TTS playback and plain-language debrief wording. The simulation engine—not the model—controls task state, events, scoring, activity ceilings and the zero-activity score of 0/100. This prevents an AI response from inventing completed work or inflating a result.

Technology and sources:

- Gemini API through the official Google GenAI SDK for dialogue, meeting questions and evaluation wording.
- OpenAI server-side provider adapter as an alternative provider.
- ElevenLabs TTS bridge and clip cache, when a valid local API key is configured; browser speech is the fallback.
- React, TypeScript, Vite, Node.js, Express, Three.js and glTF/GLB assets.
- Hi3D-generated and prepared 3D workplace assets.
- Synthetic fictional customer cases, files, call lists and office events created for this prototype.

Limitations: provider availability, quota, model behaviour, speech recognition, TTS availability and GPU performance can affect the experience. API keys remain server-side and are not included in shared materials.

## 10. Working prototype or live demo

**Demo URL:** `[FILL IN: public demo URL, if deployed]`

**Local/on-site fallback:** run the project from the repository using the instructions in the root [README.md](../README.md).

```powershell
cd storyboard_mock/dayone-sim
npm.cmd install
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm.cmd run dev
```

Open `http://localhost:3000`.

Suggested reviewer flow:

1. Choose Sales or Product Analyst.
2. Open the handbook.
3. Walk to and use the laptop, phone and other devices.
4. Complete role tasks and speak or type to characters.
5. Carry the laptop to the meeting room and complete the HDMI presentation.
6. Select **End Day**, review the score and try replay or the other role.

No shared demo credentials or personal data should be included in this submission.

## 11. Pitch deck (.pptx)

`[FILL IN: share link to the final .pptx with reviewer access]`

The deck should cover the problem, users, solution, core demo, AI approach, validation, limitations and future impact. Keep the live pitch to three minutes.

## 12. Pitch deck PDF backup

`[FILL IN: share link to the PDF export]`

## 13. Recorded demo

`[FILL IN: share link to short playable demo video]`

Recommended recording sequence: role selection → handbook → one realistic task → NPC interaction → laptop/HDMI presentation → report and replay.

## 14. Source code or project files

Repository: `[FILL IN: repository URL]`

Primary entry point: `storyboard_mock/dayone-sim/`.

The repository contains the React/Three.js prototype, Express simulation server, tests, 3D assets, documentation and provider configuration templates. Secrets in `.env` files are excluded from the submission.

## 15. Existing work and hackathon contributions

Existing work included the initial CareerSim proposal, storyline, prototype structure, office asset experiments and early storyboard code. The team’s hackathon work expanded this into the Sales Executive and Product Analyst simulation with:

- a shared 3D office and role selection;
- workplace devices, simulated laptop/phone interfaces and handbook guidance;
- collision-aware movement, physical laptop/HDMI interaction and NPC arrival paths;
- a 50-number fictional sales funnel and three fictional buyers;
- Product Analyst client requests, files, prioritisation and planning tasks;
- provider-swappable Gemini/OpenAI dialogue with scripted fallback;
- spatial conversation routing with distance and wall/door occlusion;
- deterministic scoring, activity ceilings, learning cards, reflection and debrief;
- automated API, scene, browser and background tests;
- Hi3D-generated/prepared workplace assets and AI-generated character/voice experiments.

Third-party and AI-generated material is credited in the repository documentation. All customer cases and work files used in the demo are fictional.

## 16. Validation and next steps

Validation completed so far:

- 57 application tests passed after the AI-character integration.
- 31 background and simulation tests passed.
- TypeScript lint and production build passed.
- Sales and Product Analyst browser flows passed, including reports, replay and role switching.
- Spatial routing, nearest-NPC selection, wall blocking, device proximity and deterministic scoring were tested.
- Provider fallback and provider-switching behaviour were tested.

Limitations and next steps:

- Human character GLB validation and animation quality still need final GPU/manual review.
- ElevenLabs live audio requires a newly rotated local key; mocked voice tests are not a substitute for live testing.
- The scene audit and full 3D playthrough must finish cleanly before final deployment.
- The next validation round should include Malaysian students, a working salesperson, a product analyst and educators. The team should compare the 3D experience with an equivalent 2D work sample and measure career understanding, usability and interest clarity.

## 17. Final pitch presenter(s)

- Kok Ngin Hao — `[availability on 6 December 2026]`
- Lee Zhi Win — `[availability on 6 December 2026]`

## 18. Submission confirmation

`[FILL IN after checking all team details and links]`

Suggested confirmation text:

> I confirm that the team details are correct; the PPTX, PDF, prototype and video links work for reviewers; prior work and AI/data sources are disclosed; API keys and personal data are excluded from shared materials; and the submission follows the Participant Handbook.

## 19. Prototype or webpage submission

`[FILL IN: public prototype URL, or state that the repository/on-site local prototype is the technical backup]`

## Final pre-submit checklist

- [ ] Team name, contacts and all member roles filled in
- [ ] Presenter availability filled in
- [ ] Public demo link tested in a private browser window
- [ ] PPTX link opens/downloads without edit permission
- [ ] PDF backup link works
- [ ] Recorded demo link plays without login problems
- [ ] Repository link works for reviewers
- [ ] `.env`, API keys and personal data are excluded
- [ ] Demo starts from a clean session
- [ ] Both roles complete the core flow
- [ ] Final build and required tests pass
