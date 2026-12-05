# Product Manager workplace — BeliFlow HQ

**Module:** PM-101, The Confirmation Conundrum  
**Version:** pm-1.0  
**Playable source:** [product-manager/](product-manager/)  
**Run instructions:** [README](product-manager/README.md)  
**Basis:** [CareerSim project proposal](CareerSim_Project_Proposal.md)

This implementation follows the latest scope: Product Manager is the first and only playable role. It retains the proposal's fictional Malaysian retailer, customer order-status incident, spatial coworker interactions, learning feedback and accessible fallback. The original proposal is preserved as background; its two-module delivery scope does not describe this PM prototype.

## Workplace background

BeliFlow is a growing online retailer in Kuala Lumpur. A weekend promotion increased activity. At Monday stand-up, support reports customers seeing “pending” after payment. Meanwhile, marketing wants more loyalty visibility, and another team wants improved delivery tracking. The Associate Product Manager must make a defensible, small decision under a three-point sprint constraint.

The PM does not implement a patch. Their responsibilities are to understand the customer problem, distinguish facts from assumptions, negotiate scope, select success criteria, communicate ownership and plan a staged rollout.

## Spatial environment

An open-front 3D office provides an overview of who owns information. Timber flooring, daylight, glazing, meeting furniture, plants, monitors, notes, a coffee station and a stylized city skyline establish a recognizable small-company workspace.

| Zone | Stable hotspot | Coworker | Interaction |
|---|---|---|---|
| Meeting room, back left | `manager` | Aisha, Head of Product | Accept the brief and understand constraints |
| Research lounge, front left | `research` | Mei, Customer Experience | Read three customer excerpts and record evidence |
| Central workstations | `analytics` | Arun, Data Analyst | Inspect checkout, payment and status data |
| Whiteboard, back right | `roadmap` | Daniel, Engineering Lead | Record capacity, compare three backlog candidates, prioritize |
| Collaboration table, front right | `launch` | Product team | Define metrics, compose the handoff, review results |

```text
BACK / WINDOWS / CITY SKYLINE
┌─────────────────────────────────────────────────────┐
│ Meeting room           Plants       Sprint board    │
│ Aisha / briefing       Glass         Daniel / scope  │
│                                                     │
│ Coffee corner         Workstations                  │
│                       Arun / analytics              │
│                                                     │
│ Research lounge                     Team table      │
│ Mei / customers       Player        Handoff         │
└─────────────────────────────────────────────────────┘
FRONT / OPEN CUTAWAY
```

Walk with WASD/arrows; orbit and zoom the camera; click floor destinations or station labels; press E near a station. Objects block avatar movement. Direct station buttons provide full access on touch devices, through keyboard navigation, and when WebGL is unavailable.

## Scenario evidence and constraints

All records are synthetic, using a single illustrative seven-day period:

- 1,200 checkout starts; 930 successful payments.
- 744 paid orders show confirmed; 186 incorrectly show pending: 20% of paid orders.
- 62 payment-status support contacts and 4 reported duplicate payments.
- Three customer excerpts show uncertainty, support dependence and the need to preserve truthful pending states.
- Daniel confirms capacity of 3 effort points, including testing.

| Candidate | Effort | Reach | Exercise judgment |
|---|---:|---:|---|
| Clear payment confirmation | 3 | 186 | Directly addresses the current customer problem and fits capacity |
| Delivery tracking refresh | 5 | 95 | Useful later; exceeds current capacity and solves another problem |
| Rewards banner | 3 | 420 | High reach but weak relevance to payment confusion |

Impact labels are authored qualitative assumptions, not measured effect sizes. Learners should avoid prioritizing only by reach.

## Authored progression

1. **Briefing:** Aisha gives PM-101. Accepting advances to discovery.
2. **Discovery:** Collect customer, analytics and capacity evidence in any order. All three are needed before prioritization.
3. **Prioritization:** Select payment confirmation. Other choices produce explanatory feedback and a safe retry.
4. **Definition:** Target fewer than 31 weekly payment-status contacts from a baseline of 62; use duplicate payments not rising above 4/week as a guardrail. Traffic and feature counts are distractors. Targets are hypotheses, not predicted outcomes.
5. **Alignment:** Include problem/evidence, scope/trade-off, measurement, and ownership/rollout. Daniel owns implementation and tests; Mei support guidance; Arun measurement. Pilot to 10%, review after 24 hours, roll back on incorrect statuses or rising duplicates, and review at one week against comparable traffic.
6. **Debrief:** Show rubric, final decision, subject connections, self-reported interest, report download and replay.

Acceptance criteria cover paid, processing and failed payments. Never imply a pending payment has succeeded or ask a paid customer to pay twice. No real messages, orders or payments are sent or modified.

## Feedback, scoring and persistence

| Dimension | Points | Explicit rule |
|---|---:|---|
| Task accuracy | 35 | Correct priority 20; correct success metric 15 |
| Evidence-based reasoning | 25 | All three evidence cards 25; partial discovery 8 per card |
| Communication | 20 | Four required handoff components, 5 each |
| Process and safety | 20 | Accepted brief 5; guardrail 5; complete handoff with rollout 10 |

Stage progression awards 40 XP per stage; each distinct evidence card adds 10 XP, for 230 XP on completion. Repeated visits do not add points. Retries and hints do not deduct points. Completing the coached workflow gives 100/100, so this is a learning-completion rubric, not a rigorous independent skill assessment.

Local storage holds versioned events and reflection. Restore replays accepted authored transitions rather than trusting a stored stage number. No server or learner analytics backend is connected. A downloaded JSON report contains the scenario, rubric values, evidence, decision and action history.

## Learning and extension points

User research connects to observation and synthesis; analytics connects to ratios and baselines; prioritization connects to business strategy and capacity; handoff connects to communication and operational planning. Interest reflection is separate from task score.

The office currently uses procedural geometry. Future asset integration should normalize model scale, reduce polygon count and texture resolution, verify provenance, and keep stable hotspot IDs and collision bounds. The existing large Hi3D GLBs remain untouched.

NPC dialogue is scripted. Future AI can explain the current evidence and offer hints, but the mission engine should continue to control stage transitions and scoring. Future realistic extensions include interviewing with follow-up questions, richer prioritization rationale, additional valid decisions, a PRD editor and uncertain post-launch outcomes. Those features are not claimed by this version.
