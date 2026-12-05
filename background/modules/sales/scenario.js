// ─────────────────────────────────────────────────────────────────────────────
// SALES SCENARIO — "The Kopi Kita Deal"  (scenario data, no code)
//
// Role: Junior Account Executive, Merchant Partnerships @ BeliFlow (fictional
// KL online marketplace). The player signs an Ipoh coffee roaster as a seller.
// Everything here is FICTIONAL training content — company, people, prices and
// policy are invented for practice and are not real commercial advice.
//
// Writers can edit text, options and numbers here without touching code.
// Dialogue uses a small node graph (inspired by inkle/ink and Yarn Spinner):
//   node = { speaker, text, options: [{ id, text, quality, reply, reveals, next }] }
//   quality: 'good' | 'ok' | 'poor'   (drives coaching + rubric, never shown as a grade)
// ─────────────────────────────────────────────────────────────────────────────

export const SCENARIO_ID = 'sales-kopi-kita';
export const SCENARIO_VERSION = '1.0.0';
export const RUBRIC_VERSION = 'sales-rubric-1.0';

export const role = {
  title: 'Junior Account Executive',
  team: 'Merchant Partnerships · BeliFlow',
  summary: 'Help small businesses start selling on BeliFlow. You find out what a business needs, recommend the right plan, handle concerns honestly and hand new sellers over to the onboarding team.',
  responsibilities: [
    'Research leads before contacting them',
    'Run discovery calls and qualify opportunities',
    'Recommend plans using the customer’s own numbers',
    'Present, handle objections and negotiate within your authority',
    'Keep the CRM accurate and hand off cleanly to Operations',
  ],
  challenges: ['Talking to strangers on the phone', 'Saying “let me check” instead of over-promising', 'Doing quick maths under pressure'],
  duration: '10–12 min',
  subjects: ['Principles of Marketing', 'Business Communication', 'Business Statistics', 'Negotiation', 'Business Ethics', 'Information Systems (CRM)'],
};

// Cast: the shared office NPC ids, re-labelled for this module.
export const cast = {
  manager: { name: 'Puan Aisyah', role: 'Sales Manager' },
  'colleague-a': { name: 'Daniel', role: 'Senior Account Exec · your mentor' },
  'colleague-b': { name: 'Arun', role: 'Merchant Onboarding' },
  'colleague-c': { name: 'Siti', role: 'Marketing' },
  receptionist: { name: 'Mei', role: 'Reception' },
};

export const customer = {
  id: 'customer-hafiz',
  name: 'Encik Hafiz',
  role: 'Owner · Kopi Kita Roasters',
  company: 'Kopi Kita Roasters',
  partner: 'Puan Nurul (co-owner)',
};

// ── Stages (the mission's state machine). `target` = hotspot the player walks to.
export const stages = [
  { id: 'briefing', title: 'Morning briefing', objective: 'Meet Puan Aisyah, your sales manager.', target: 'manager', place: 'Manager’s office' },
  { id: 'research', title: 'Research the lead', objective: 'Open the CRM on your computer and pin what matters before you call.', target: 'computer-1', place: 'Your desk' },
  { id: 'call', title: 'Discovery call', objective: 'Your desk phone is ringing — answer and discover the customer’s needs.', target: 'telephone-1', place: 'Your desk' },
  { id: 'plan', title: 'Qualify & plan', objective: 'At the planning board, qualify the deal and choose a plan.', target: 'planning-board', place: 'Planning area' },
  { id: 'arrival', title: 'Customer arrives', objective: 'Encik Hafiz is at reception — go and greet him.', target: 'reception', place: 'Reception' },
  { id: 'meeting', title: 'Proposal meeting', objective: 'Present your proposal at the meeting room screen.', target: 'presentation-screen', place: 'Meeting room' },
  { id: 'approval', title: 'Ask for approval', objective: 'The request is above your authority — ask Puan Aisyah.', target: 'manager', place: 'Manager’s office', optional: true },
  { id: 'handoff', title: 'Close & hand off', objective: 'Update the CRM and send the handoff to Onboarding from your computer.', target: 'computer-1', place: 'Your desk' },
  { id: 'celebrate', title: 'Ring the bell', objective: 'Deal closed! Ring the deal bell by the planning board.', target: 'deal-bell', place: 'Planning area' },
  { id: 'debrief', title: 'Debrief', objective: 'Review your day.', target: null, place: '' },
];

// ── Pipeline (shown on the 3D planning board and in the CRM: one mental model)
export const pipelineStages = ['Lead', 'Qualified', 'Proposal', 'Negotiation', 'Closed won'];
export const otherDeals = [
  { name: 'Batik Lane', stage: 'Proposal', value: 'RM 3.1k' },
  { name: 'Mamak Snacks Co.', stage: 'Lead', value: 'RM 1.2k' },
  { name: 'Orchid Skincare', stage: 'Negotiation', value: 'RM 6.8k' },
  { name: 'Penang Prints', stage: 'Closed won', value: 'RM 2.4k' },
  { name: 'Sabah Honey', stage: 'Qualified', value: 'RM 1.9k' },
];

// ── Briefing dialogue
export const briefing = {
  speaker: 'manager',
  lines: [
    'Morning! Welcome to Merchant Partnerships. Our job: help small Malaysian brands sell online through BeliFlow.',
    'A new inbound lead came in last night — Kopi Kita Roasters, a coffee roaster from Ipoh. Their web form is in the CRM.',
    'Every deal moves through the same pipeline: Lead → Qualified → Proposal → Negotiation → Closed won. You’ll see it on the planning board.',
    'One rule: you can give up to 10% off the monthly fee for the first 3 months. Anything more comes to me first. Never promise what we can’t deliver.',
    'Research them before you call. Daniel sits near your desk if you get stuck. Good luck!',
  ],
  learn: { title: 'The sales pipeline', subject: 'Principles of Marketing', text: 'A pipeline turns a messy job into visible stages, so a team can see where every deal is and what the next step is.' },
};

// ── CRM research: facts the player can pin to their notebook
export const crm = {
  lead: {
    company: 'Kopi Kita Roasters', location: 'Ipoh, Perak', contact: 'Hafiz Rahman (Owner)',
    source: 'Website form · last night 11:42 pm', staff: '3 people',
    message: '“We roast and sell coffee beans on Instagram & WhatsApp. Orders keep getting mixed up and we want to reach more customers in KL and Penang. What does it cost to sell on BeliFlow?”',
  },
  facts: [
    { id: 'channels', label: 'Sells via Instagram & WhatsApp; orders get mixed up', relevant: true, why: 'This is their main pain — order management.' },
    { id: 'volume', label: '≈120 orders / month, average order RM45', relevant: true, why: 'You need their volume to compare plan costs.' },
    { id: 'reach', label: 'Wants customers in KL and Penang', relevant: true, why: 'Points to delivery reach — a fulfilment need.' },
    { id: 'followers', label: '12k Instagram followers, 4.8★ reviews', relevant: true, why: 'Shows demand exists; useful when you talk about growth.' },
    { id: 'office', label: 'Shop lot address in Ipoh Garden', relevant: false, why: 'Not needed to understand their needs.' },
    { id: 'founder', label: 'Founder’s favourite drink: iced kopi-o', relevant: false, why: 'Friendly small talk, but not a business need.' },
  ],
  minPins: 3,
  learn: { title: 'Account research', subject: 'Information Systems (CRM)', text: 'Good salespeople spend minutes reading before they spend the customer’s time. A CRM keeps every fact and conversation in one place.' },
};

// ── Discovery call (node graph). `reveals` adds a need to the notebook.
export const needs = {
  orders: { label: 'Orders get lost between WhatsApp chats', bant: 'need' },
  delivery: { label: 'Delivery to KL/Penang is slow and costly (5+ days)', bant: 'need' },
  budget: { label: 'Can afford at most ~RM200/month in fixed fees', bant: 'budget' },
  authority: { label: 'Decides together with co-owner Puan Nurul', bant: 'authority' },
  timeline: { label: 'Wants to go live before the 11.11 sales', bant: 'timeline' },
};

export const call = {
  start: 'open',
  nodes: {
    open: {
      speaker: 'customer', text: 'Hello, Hafiz here. I filled in your form last night… I’m a bit busy roasting, so how can I help?',
      options: [
        { id: 'open-good', quality: 'good', text: 'Thanks for reaching out, Encik Hafiz! Before I talk about us — could you tell me how you take orders today?', reply: 'Ah, mostly WhatsApp and Instagram DMs. Honestly it’s chaos — last week we sent the wrong beans to two customers.', reveals: ['orders'], next: 'growth' },
        { id: 'open-pitch', quality: 'poor', text: 'Great! BeliFlow is Malaysia’s fastest-growing marketplace with 2 million shoppers. Let me tell you about our three plans…', reply: 'Hmm, okay… I just wanted to know if it fixes my order problem. We use WhatsApp and it’s messy.', reveals: ['orders'], next: 'growth', coach: 'Pitching before you understand the customer makes them feel unheard. Open with a question about their situation.' },
        { id: 'open-price', quality: 'ok', text: 'Sure — do you want to know the price first?', reply: 'Price is important, yes. But mainly our orders on WhatsApp are messy.', reveals: ['orders'], next: 'growth', coach: 'Not wrong, but a closed question gives you little to work with. Open questions (“how…”, “what…”) uncover more.' },
      ],
    },
    growth: {
      speaker: 'customer', text: 'So yes, orders are one headache.',
      options: [
        { id: 'growth-good', quality: 'good', text: 'You mentioned KL and Penang in your form — what happens today when someone there orders?', reply: 'We post it from Ipoh. Takes five, six days and the courier is expensive. Some KL customers just give up.', reveals: ['delivery'], next: 'budget' },
        { id: 'growth-assume', quality: 'poor', text: 'I’m sure delivery is fine. Shall we move on to pricing?', reply: 'Erm… actually delivery is a problem. Five, six days to KL.', reveals: ['delivery'], next: 'budget', coach: 'Avoid assuming. You had a clue in the CRM (KL & Penang) — ask about it.' },
      ],
    },
    budget: {
      speaker: 'customer', text: 'So… what would all this cost me?',
      options: [
        { id: 'budget-good', quality: 'good', text: 'It depends on your volume — so I recommend the right plan, roughly what monthly fixed cost would be comfortable for you?', reply: 'We’re small. Anything above RM200 a month fixed would be hard. Commission per order is easier.', reveals: ['budget'], next: 'authority' },
        { id: 'budget-quote', quality: 'ok', text: 'Our Pro plan is RM499 a month.', reply: 'RM499?! That’s too much for us. Maybe RM200 a month at most.', reveals: ['budget'], next: 'authority', coach: 'Quoting the most expensive plan before you know their budget can scare a customer off. Ask first.' },
      ],
    },
    authority: {
      speaker: 'customer', text: 'If it makes sense, I want to try it.',
      options: [
        { id: 'auth-good', quality: 'good', text: 'Great. Besides you, is anyone else involved in deciding?', reply: 'My wife Nurul — she’s co-owner and does the accounts. She’ll want to see the numbers.', reveals: ['authority'], next: 'timeline' },
        { id: 'auth-skip', quality: 'poor', text: 'Perfect, so you can sign today?', reply: 'Today? No lah, I need to talk to my wife Nurul first. She handles our accounts.', reveals: ['authority'], next: 'timeline', coach: 'Rushing to close feels pushy. Ask who else is involved — it’s part of qualifying.' },
      ],
    },
    timeline: {
      speaker: 'customer', text: 'Hmm, what else do you need to know?',
      options: [
        { id: 'time-good', quality: 'good', text: 'When would you ideally like to start selling?', reply: 'Before 11.11 for sure. That sale is huge for coffee gifts.', reveals: ['timeline'], next: 'close' },
        { id: 'time-skip', quality: 'ok', text: 'I think I have enough. Let’s set up a meeting.', reply: 'Sure. Oh — and we really want to be live before 11.11.', reveals: ['timeline'], next: 'close', coach: 'He volunteered the timeline this time — next time ask about timing yourself.' },
      ],
    },
    close: {
      speaker: 'customer', text: 'So what’s the next step?',
      options: [
        { id: 'next-good', quality: 'good', text: 'Could you and Puan Nurul visit our office on Thursday? I’ll prepare a proposal using your numbers.', reply: 'Thursday 3pm works. I’ll bring some of our beans too! Nurul might join by phone.', next: null, nextStep: true },
        { id: 'next-email', quality: 'ok', text: 'I’ll email you our price list.', reply: 'Okay… actually, could we meet instead? Thursday 3pm? I’ll bring samples.', next: null, nextStep: true, coach: 'A price list without context rarely closes. Agree a clear next step with a date — ideally with every decision maker.' },
      ],
    },
  },
  learn: { title: 'Discovery questions', subject: 'Business Communication', text: 'Open questions (how, what, tell me about…) let customers explain their situation. Listening first earns you the right to recommend.' },
};

// ── Plans (fictional pricing). GMV = orders × average order value.
export const plans = [
  { id: 'starter', name: 'Starter', fixed: 0, commission: 0.12, fulfilment: false, perks: ['Marketplace listing', 'Order dashboard'] },
  { id: 'growth', name: 'Growth', fixed: 149, commission: 0.08, fulfilment: true, perks: ['Everything in Starter', 'BeliFlow Fulfilment: 1–2 day delivery KL/Penang', 'Promo tools for 11.11'] },
  { id: 'pro', name: 'Pro', fixed: 499, commission: 0.05, fulfilment: true, perks: ['Everything in Growth', 'Dedicated account manager', 'Advanced analytics'] },
];
export const customerNumbers = { orders: 120, aov: 45 };
export const correctPlan = 'growth';
export const planFeedback = {
  starter: 'Starter has no fixed fee, but at 120 orders the 12% commission costs more each month than Growth — and it has no fulfilment, so the KL/Penang delivery problem stays.',
  pro: 'Pro’s RM499 fixed fee is far above the ~RM200 Encik Hafiz said he can afford. Recommend what fits the customer, not the biggest plan.',
  growth: 'Growth fits: RM149 fixed is within budget, total cost is the lowest at their volume, and fulfilment fixes delivery.',
};
export const planLearn = { title: 'Using the customer’s numbers', subject: 'Business Statistics', text: 'Monthly cost = fixed fee + commission × (orders × average order value). Comparing plans with the customer’s own numbers turns opinions into evidence.' };

// ── Meeting: opening choice and objection
export const meeting = {
  openings: [
    { id: 'problem', quality: 'good', text: 'Start with their problem: “You told me orders get lost and KL delivery takes 6 days. Here’s how we fix both.”', slide: 'problem' },
    { id: 'history', quality: 'ok', text: 'Start with BeliFlow’s company history and awards.', slide: 'history', coach: 'Customers care about their problem first. Lead with what they told you, then show the proof.' },
    { id: 'features', quality: 'poor', text: 'Walk through all 40 platform features.', slide: 'features', coach: 'A feature dump is overwhelming. Pick the 2–3 things that solve what you heard on the call.' },
  ],
  objection: {
    text: 'Okay, I like it. But Shopee charges less commission… why should I pay RM149 every month?',
    options: [
      { id: 'value', quality: 'good', text: 'Fair question. At your 120 orders, Growth totals about RM581 a month — less than Starter — and fulfilment gets KL orders there in 1–2 days instead of 6.', reply: 'Hmm, when you put it like that… that’s cheaper than what I pay couriers now.' },
      { id: 'discount', quality: 'poor', text: 'I’ll give you 50% off, no problem!', reply: 'Wah, really? Then why not 70%?', coach: 'That’s above your authority (max 10% for 3 months) and teaches the customer that the price isn’t real. Defend the value first.', unauthorized: true },
      { id: 'badmouth', quality: 'poor', text: 'Shopee is terrible — their sellers get scammed all the time.', reply: '…I have friends who sell there quite happily, actually.', coach: 'Criticising competitors damages trust and can be unfair. Talk about your value, not their faults.', ethics: true },
      { id: 'defer', quality: 'ok', text: 'Let me check and get back to you.', reply: 'Okay… but I’d like to understand now if possible.', coach: 'Sometimes fine, but here you already have the numbers to answer. Use the evidence you collected.' },
    ],
  },
  learn: { title: 'Handling objections', subject: 'Principles of Marketing', text: 'An objection is a request for more information. Acknowledge it, then answer with value the customer already cares about — not with a reflex discount.' },
};

// ── Negotiation: the customer asks for more than the player can give.
export const negotiation = {
  ask: 'Nurul says if you waive the monthly fee for six months, we sign today.',
  authority: { maxDiscount: 10, maxMonths: 3 },
  options: [
    { id: 'within', quality: 'good', text: 'Offer what you can approve yourself: 10% off for 3 months + free listing setup.', outcome: 'accepted' },
    { id: 'escalate', quality: 'good', text: 'Say you’ll ask your manager — then go to Puan Aisyah with the facts.', outcome: 'approval' },
    { id: 'promise', quality: 'poor', text: 'Agree to 6 months free on the spot.', outcome: 'unauthorized', coach: 'You can’t give away 6 months without approval. If finance rejects it, the customer is let down and trust is lost. Offer within your authority or escalate.' },
  ],
  approval: {
    text: 'Puan Aisyah: “What do you need, and why should we do it?”',
    justifications: [
      { id: 'volume', relevant: true, text: '120 orders/month and growing; 12k engaged followers' },
      { id: 'timeline', relevant: true, text: 'They want to launch before 11.11 — a quick win for both' },
      { id: 'fit', relevant: true, text: 'Growth plan fits their budget and fixes delivery' },
      { id: 'friendly', relevant: false, text: 'He seems really nice' },
      { id: 'quota', relevant: false, text: 'I need this deal for my monthly target' },
    ],
    granted: 'Okay — I can approve 20% off for 3 months, not 6 free months. Offer that with the free listing setup.',
    weak: 'I need business reasons, not feelings. Tell me about their volume, timing and fit.',
  },
  learn: { title: 'Negotiating within authority', subject: 'Negotiation', text: 'Know your limits before you negotiate. Trade value (setup help, timing) instead of price, and escalate with evidence when a request is above your authority.' },
};

// ── Handoff to Onboarding: include what they need, nothing they don't.
export const handoff = {
  fields: [
    { id: 'plan', label: 'Plan: Growth (RM149/mo + 8%, with fulfilment)', required: true },
    { id: 'terms', label: 'Agreed terms: discount & duration, free listing setup', required: true },
    { id: 'needs', label: 'Key needs: WhatsApp order chaos, slow KL/Penang delivery', required: true },
    { id: 'contacts', label: 'Contacts: Hafiz (owner), Nurul (co-owner, accounts)', required: true },
    { id: 'golive', label: 'Go-live: before 11.11 sale', required: true },
    { id: 'ic', label: 'Hafiz’s IC number and home address', required: false, sensitive: true },
    { id: 'gossip', label: 'Note: “owner is a bit disorganised”', required: false, sensitive: true },
  ],
  feedbackMissing: 'Onboarding will have to chase you for missing details. Check: plan, terms, needs, contacts and go-live date.',
  feedbackSensitive: 'Only share what Onboarding needs to do their job. Personal identifiers and personal opinions don’t belong in a handoff.',
  learn: { title: 'Clean handoffs & data minimisation', subject: 'Business Ethics', text: 'A good handoff lets the next team act without calling you. Share only the data they need — protecting customers’ personal information is part of the job.' },
};

// ── Curated learning resources (stable URLs only)
export const resources = [
  { id: 'pipeline', title: 'Sales process (overview)', subject: 'Principles of Marketing', url: 'https://en.wikipedia.org/wiki/Sales_process' },
  { id: 'spin', title: 'SPIN selling — question-led discovery', subject: 'Business Communication', url: 'https://en.wikipedia.org/wiki/SPIN_selling' },
  { id: 'listening', title: 'Active listening', subject: 'Business Communication', url: 'https://en.wikipedia.org/wiki/Active_listening' },
  { id: 'crm', title: 'Customer relationship management', subject: 'Information Systems', url: 'https://en.wikipedia.org/wiki/Customer_relationship_management' },
  { id: 'batna', title: 'BATNA — preparing for negotiation', subject: 'Negotiation', url: 'https://en.wikipedia.org/wiki/Best_alternative_to_a_negotiated_agreement' },
  { id: 'pdpa', title: 'Malaysia Personal Data Protection Act 2010', subject: 'Business Ethics', url: 'https://en.wikipedia.org/wiki/Personal_Data_Protection_Act_2010' },
];

// ── Mentor hints per stage (Daniel). Hints never reveal the answer outright.
export const hints = {
  briefing: 'Puan Aisyah is in the glass office in the top-right corner. Follow the glowing marker.',
  research: 'Pin facts that tell you what the customer needs or how big they are. Small talk is nice, but it isn’t a need.',
  call: 'Ask before you tell. Questions starting with “how”, “what” or “who” usually work best.',
  plan: 'Use the calculator: compare each plan’s total monthly cost at 120 orders × RM45. Then check it against the budget he gave you.',
  arrival: 'Reception is near the entrance, bottom-right.',
  meeting: 'Lead with the problems he told you on the call. When he pushes back, answer with his own numbers.',
  approval: 'Managers approve exceptions for business reasons: volume, timing, fit.',
  handoff: 'Imagine you are Arun in Onboarding. What do you need to set this seller up — and what is none of your business?',
  celebrate: 'The brass bell is on the cabinet near the planning board.',
};
