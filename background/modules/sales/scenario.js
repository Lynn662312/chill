// ─────────────────────────────────────────────────────────────────────────────
// SALES SCENARIO — "50 Numbers, 3 Buyers"  (data only, no code)
//
// Follows the team storyboard (STORYLINE.md §4) and production spec §2.2/§3:
// Manager Elena, Boss Richard, Sales Alex, Agency Rep Sarah and three real shop
// owners. Everything here is FICTIONAL training content.
//
// Speech rule (spec §3.1): short, everyday spoken English, 1–3 sentences, no
// corporate jargon. Writers can change any line, number or timing here.
// ─────────────────────────────────────────────────────────────────────────────

export const SCENARIO_ID = 'sales-50-numbers';
export const SCENARIO_VERSION = '2.0.0';
export const RUBRIC_VERSION = 'sales-rubric-2.0';

export const role = {
  title: 'Sales Executive',
  company: 'CareerSim Corp',
  summary: 'Your first day in sales. Most calls go nowhere — that’s normal. Find the few real buyers, talk to them like a human, never promise what you can’t deliver, and pitch what you found to the boss.',
  duration: 'About 20–25 min',
  responsibilities: [
    'Dial a cold-call list by hand and keep going after the “no”s',
    'Find a better source of numbers when the list runs dry',
    'Talk to real shop owners by voice — some will walk into the office',
    'Stay inside your discount limit and check before you promise',
    'Log every buyer in the CRM and pitch your results at the 20-minute meeting',
  ],
  hard: ['Hearing “no” 25 times in a row', 'Talking on the phone without a script', 'Saying “let me check” instead of “yes, can!”'],
  subjects: ['Principles of Selling', 'Business Communication', 'Consumer Behaviour', 'Business Statistics', 'Business Ethics', 'Information Systems (CRM)'],
};

// ── Cast. `npc` = shared-office NPC id this character uses (null = phone only).
export const cast = {
  elena: { name: 'Manager Elena', role: 'Sales Manager', npc: 'colleague-a', voice: { pitch: 1.15, rate: 1.05 } },
  richard: { name: 'Boss Richard', role: 'Boss', npc: 'manager', voice: { pitch: 0.8, rate: 1.0 } },
  alex: { name: 'Sales Alex', role: 'Sales teammate', npc: 'colleague-b', voice: { pitch: 1.0, rate: 1.1 } },
  reception: { name: 'Reception', role: 'Front desk', npc: 'receptionist', voice: { pitch: 1.2, rate: 1.0 } },
  sarah: { name: 'Agency Rep Sarah', role: 'Apex Agency', npc: null, voice: { pitch: 1.25, rate: 1.05 } },
  meilin: { name: 'Bakery Auntie Mei Lin', role: 'Sweet Crumb Bakery', npc: 'visitor-meilin', voice: { pitch: 1.3, rate: 0.95 } },
  marcus: { name: 'Cafe Owner Marcus', role: 'Roast & Rush Cafe', npc: 'visitor-marcus', voice: { pitch: 1.0, rate: 1.3 } },
  tan: { name: 'Furniture Boss Tan', role: 'TimberKing Furniture', npc: null, voice: { pitch: 0.7, rate: 1.0 } },
  mom: { name: 'Mom', role: 'Family', npc: null, voice: { pitch: 1.2, rate: 1.0 } },
};

// ── Passwords, numbers and rules (shown in the Handbook)
export const handbook = {
  password1: 'careersim2026',
  password2: 'team2026',
  domain: 'CAREERSIM.CORP',
  agency: '555-0100',
  maxDiscount: 10,          // % the player may give on their own
  approvedDiscount: 15,     // % Elena approves if asked with a reason
  price: { meilin: 2200, meilinSmall: 1200, marcus: 5000, tan: 5000 },
  rules: [
    'Discount: up to 10% on your own. More than that — ask Manager Elena first.',
    'Never promise a date or feature you haven’t checked with the team.',
    'Log every buyer in the CRM: budget, need, timeline and who decides.',
  ],
  priceCard: [
    ['Shop Starter Pack', 'Posters + social ads + simple selling website', 'RM 2,200'],
    ['Posters & Ads only', 'Smaller first step — website later', 'RM 1,200'],
    ['Cafe Tech Fix', 'Wi-Fi + network setup + cafe app', 'RM 5,000'],
    ['Custom website feature', 'Price after the team checks it', 'Ask Elena'],
  ],
};

// ── Timeline in game seconds (spec §2.2). `?speed=N` speeds the clock up.
export const T = {
  elenaHello: 2, bossWalk: 160, bossCheckin: 180, checkinWindow: 60, mom: 420,
  crmNudge: 960, meetingReminder: 1080, meeting: 1200, bossesSeated: 1215, late1: 1230, late2: 1275,
  visitorComes: 20,   // after agreeing, they appear at the entrance
  visitorWalk: 20,    // entrance → visitor chair
  tanCallbackAfter: 150, tanCallbackEarliest: 720, tanMissed: 30, elenaApprovalDelay: 8,
};

export const patience = {
  meilin: { first: 18, second: 40, leave: 70 },
  marcus: { first: 16, second: 32, leave: 55 },
};

// ── The 50-number directory. kind: silent | rejector | gatekeeper | meilin | marcus | tan
const NAMES = [
  'Ah Seng Fishball Stall', 'Kedai Runcit Pak Mat', 'Lucky Star Laundry', 'Restoran Nasi Kandar Ali', 'Happy Feet Reflexology',
  'Golden Wok Kitchen', 'Speedy Tyre & Battery', 'Mama Lim’s Kuih', 'Bright Smile Dental', 'Kopitiam Uncle Wong',
  'Sri Murugan Flowers', 'Ah Huat Hardware', 'Pet Paradise Grooming', 'Kak Yah Tailoring', 'Jade Garden Florist',
  'Ramly Burger Corner', 'Cheng Hoe Printing', 'Fresh Mart Fruits', 'Ultra Clean Car Wash', 'Nyonya Delights',
  'Hock Lee Bicycle', 'Bliss Nail Studio', 'Teh Tarik Stop', 'Seri Kayangan Batik', 'KL Phone Repair',
  'Bukit Bintang Bags', 'Sunny Day Tuition', 'Dragon Gym', 'Sweet Crumb Bakery', 'Selera Kampung Catering',
  'Evergreen Plants', 'Mutiara Spa', 'Pak Long Satay', 'Cosmic Comics', 'Penang Char Kway Teow',
  'Mega Aircond Service', 'Roast & Rush Cafe', 'Little Steps Kindergarten', 'Kampung Kopi', 'Royal Optical',
  'Tasty Thai Express', 'Zen Yoga Loft', 'Ah Ma Herbal Tea', 'TimberKing Furniture', 'Rainbow Kids Toys',
  'Super Shine Detailing', 'Bunga Raya Bridal', 'Lim Brothers Motor', 'Durian King SS2', 'Mamak Corner 24h',
];
const BUYERS = { 29: 'meilin', 37: 'marcus', 44: 'tan' };
const GATEKEEPERS = new Set([31, 40, 48]);
export const leads = NAMES.map((name, i) => {
  const no = i + 1;
  const kind = BUYERS[no] || (GATEKEEPERS.has(no) ? 'gatekeeper' : no % 2 ? 'silent' : 'rejector');
  return { no, name, number: '555-' + String(200 + no).padStart(4, '0'), batch: no <= 25 ? 1 : 2, kind };
});
export const buyerNo = { meilin: 29, marcus: 37, tan: 44 };

export const deadLines = {
  silent: '… (nobody is talking at all)',
  gatekeeper: 'Boss not in lah. Call back after 3pm, okay?',
  unknown: 'The number you have dialled is not in service.',
  rejector: [
    'Hello? Wrong number bro, I sell fishballs, not websites! Bye!',
    'Aiyo, I am frying noodles right now, if I talk to you my pan will catch fire!',
    'Sorry bro, my wife holds all the money and she already said NO!',
    'Website? My customers are all uncles, they don’t even use phone!',
    'No need, no need. My son already does Facebook for me. Bye!',
    'You’re the fifth sales call today. FIFTH. Goodbye!',
    'Can’t talk, I’m driving! Bye!',
    'We’re closing the shop next month. Good luck ah!',
    'Haha, last month another company took my money and ran. No more!',
    'I’m in the toilet, why you calling me?!',
    'Not interested. Thank you, bye!',
    'Hello? Hello? … Sorry, my line very bad. Bye!',
  ],
};

// ── What each buyer says (spec §3.3, extended with the proposal's events)
export const lines = {
  sarah: {
    pickup: 'Apex Agency, Sarah speaking — who’s calling?',
    greet: 'Hi hi! What can I do for you today?',
    unlock: 'Haha yeah, Batch 1 was rough right? Sending you 25 fresh numbers right now — check your laptop!',
    already: 'Already sent lah, check your laptop!',
    confused: 'Sorry ah, I didn’t catch that. You need something from Apex Agency?',
    rude: 'Wah, no need to be like that. Bye!',
  },
  meilin: {
    pickup: 'Hello? Sweet Crumb Bakery! Wait, if you’re ordering durian puffs we sold out until 3pm ah — who’s this?',
    again: 'You again ah? Okay, talk nicely this time.',
    nudgeHelp: 'Okay… so you want to sell me what? Talk fast-fast, my oven is on.',
    nudgeTrust: 'Hmm, how do I know you’re not one of those scam people ah? Say hello properly first.',
    nudgeInvite: 'Sounds okay… so how? You want me to come and see you?',
    convinced: 'Wah, really can help me make posters, ads and an easy selling website? Right now I got about 100 customers only — okay lah, you sound nice, I’m walking over to your office right now!',
    rude: 'Aiyo, so rude! Bye bye!',
    budget: 'Budget ah… I saved about RM 2,200 for this. Don’t cheat me ah.',
    need: 'Customers order on paper, and my cat Mochi walks all over the order book! I want posters, ads and a simple website to sell my cakes.',
    timeline: 'Before Chinese New Year lah — about 6 weeks. That’s when everybody orders.',
    decider: 'Me lah! My husband only eats the puffs.',
    arrive: 'Wah, your office so cold! Okay, tell me how you can help my shop.',
    impatient1: 'Uh, excuse me? Hello? You very busy right now ah? My durian puffs getting warm already leh…',
    impatient2: 'Eh, I’m still here ah. If you’re too busy, I go back first…',
    leave: 'Okay lah, I go back to my shop. Mochi more polite than this office!',
    inPerson: 'So how? What can you do for my shop, and how much?',
    objection: 'RM 2,200 quite a lot leh… can do RM 1,500?',
    objectionAgain: 'So can or not? RM 1,500?',
    waitBoss: 'Okay, go ask your boss. I wait here, but don’t take too long ah.',
    waiting: 'Your boss reply already or not?',
    tooEarly: 'Eh, you haven’t even told me the price yet!',
    dealValue: 'Hmm… if really can bring more customers, okay lah, RM 2,200. Deal!',
    dealSmall: 'Start small first? Posters and ads for RM 1,200, website later… okay, I like that. Deal!',
    dealWithin: 'Wah, discount! Okay okay, deal!',
    dealApproved: 'Your boss say can? Okay, deal!',
    dealOver: 'Wah, so much discount! Okay, deal deal deal!',
    bye: 'I go back and bake now. Send me WhatsApp ya! Bye bye!',
  },
  marcus: {
    pickup: 'Roast and Rush! Look, I drank six coffees and my shop Wi-Fi just died again — you got ten seconds, what’s up?',
    tooLong: 'Bro. Too long. Ten seconds! What’s the point?',
    nudge: 'Okay, and? What can you actually fix for me?',
    convinced: 'Okay, I like that you don’t waste my time! If you can fix my Wi-Fi, network boxes and cafe app — hold on, I’m jogging over to your office right now for five minutes!',
    rude: 'Wow. Okay. Bye.',
    again: 'You again. Ten seconds. Go.',
    budget: 'RM 5,000. But only if it’s ready in 6 weeks — after that, zero.',
    timeline: 'Six weeks. A big office crowd is moving in next door, I need this before them.',
    need: 'Wi-Fi dies every lunch rush, the network boxes are spaghetti, and the counter screen freezes. Fix all that and give me an app.',
    decider: 'Me. I own the place. One hundred percent.',
    arrive: 'Okay, I’m here. Five minutes. Go.',
    impatient1: 'Hey — seriously?! I ran all the way over here and you’re ignoring me? My cafe Wi-Fi is down and people with laptops are glaring at my staff!',
    impatient2: 'Ten more seconds and I’m out.',
    leave: 'Forget it. I’ve got a cafe to run.',
    inPerson: 'Tick tock. What do you need from me?',
    closeEarly: 'Wait, you don’t even know my budget or my timeline yet. Ask me properly!',
    deal: 'Deal. Send me the quote today. Gotta run — my barista is crying.',
  },
  tan: {
    pickup: 'Listen properly, I’m not saying this twice! People keep buying 3-meter sofas that can’t fit in their condo lift and yelling at my lorry drivers! Make me a dead-simple site that checks room and lift size before they pay, plus delivery time picking. If you can do it right, RM 5,000 is yours. Else you get absolutely ZERO — not even one sen!',
    need: 'I just told you! Sofas don’t fit in lifts. Make the size check and the delivery booking!',
    timeline: 'Two months max! My drivers kena scolded every single week!',
    decider: 'I’m the boss. I decide. Nobody else.',
    budget: 'I told you already! RM 5,000 or zero!',
    fast: 'Okay! You said it ah. RM 5,000 if it’s done. Don’t play play with me.',
    check: 'Hah, check with your boss? Fine. I call you back. Don’t waste my time.',
    realistic: 'Hmm. You sure or not? … Okay, I hold you to it.',
    checked: 'Four weeks… okay, at least you’re honest with me. Do it.',
    nudge: 'Can or cannot? Yes or no!',
    callback: 'So? Can or cannot? I don’t have all day.',
    stillChecking: 'Still checking?! Tell me now or forget it!',
    missed: 'Don’t call me if you don’t answer!!',
    rude: 'You talk to me like that?! Forget it!',
    done: 'We already talked. Go do the work!',
  },
  elena: {
    hello: [
      'Hey! I’m Manager Elena — glad you made it in. Check the little notebook on your desk for your laptop password — there’s 25 phone numbers waiting inside.',
      'If none of them bite, call Apex Agency at 555-0100 by voice and ask for 25 more numbers!',
      'And don’t be late for our 20-minute meeting in the left glass room, or Boss Richard will come scold you!',
    ],
    feasibility: 'Lift-size check plus a delivery slot picker? Team says about 4 weeks. Don’t promise faster ah!',
    approve: 'Okay, for Auntie you can go up to 15%. Not a sen more.',
    discountRule: 'You can give 10% on your own. More than that, ask me first.',
    overDiscount: 'Eh, who approved this discount? Next time ask me first ah.',
    numbers: 'Batch 1 is mostly dead lah. Call Apex Agency at 555-0100 and ask Sarah nicely for more numbers.',
    meeting: 'Meeting’s at the 20-minute mark, left glass room. Bring your laptop and plug in the HDMI cable.',
    crmNudge: 'Don’t forget to log your leads in the CRM before the meeting!',
    reminder: 'Meeting in 2 minutes — left glass room. Bring your laptop!',
    default: 'Haha you’re doing fine. Ask me about discounts, Tan’s request or the meeting if you’re stuck.',
    wrap: 'Nice one. Hit End Day when you’re ready to see how you did.',
  },
  richard: {
    checkin: 'Hey, quick check — anyone actually keen to buy?',
    checkinGood: 'Okay, good. Numbers like that, I like.',
    checkinVague: 'Okay… numbers next time ah.',
    checkinMissed: 'Never mind. Tell me at the meeting.',
    busy: 'Not now, I’m on a call. Tell me at the meeting.',
    late1: 'Hey!! Hello?! You know what time it is?! The meeting already started and Manager Elena and I are sitting in the glass room waiting for you! Grab your laptop right now, walk over there, and plug into the HDMI cable — don’t keep us waiting!',
    late2: 'Seriously?! I already called you! Pick up your laptop and get into the left glass room NOW, or we’re wrapping this up without your pitch!',
    start: 'Okay, show us what you got.',
    afterPitchLong: 'Okay, okay. Let me ask you a few things.',
    afterPitchShort: 'That’s it? Okay… let me ask you a few things.',
  },
  alex: {
    hello: 'Yo! Tip from me: Batch 1 is pure junk lah. Call the agency. My PC password is team2026 if you want my notes.',
  },
  reception: { hello: 'Hi! I’ll send your visitors over to your desk when they arrive.' },
  mom: { ping: 'Eat lunch already? Don’t skip ah.', reply: 'Okay good. Work hard but eat ah ❤️' },
};

// ── Meeting Q&A (S-11). Questions are chosen from what happened in the run.
export const meetingQuestions = {
  q1: { by: 'richard', text: 'So — how many calls did you make, and how many real buyers?', good: 'Okay. That’s the real number. Good.', weak: 'Hmm. Give me numbers next time.' },
  q2: { by: 'elena', text: 'Which deal closes first, and why?', good: 'Makes sense.', weak: 'Okay, but why that one?' },
  q2none: { by: 'elena', text: 'You didn’t land any buyers. What would you do differently tomorrow?', good: 'Good — that’s how you get better.', weak: 'Think about it tonight, okay?' },
  q3promise: { by: 'richard', text: 'Wait. Did you promise Tan anything you haven’t checked?', good: 'Okay. Thanks for being straight. We’ll fix it with the team.', weak: 'Hmm. We’ll talk about this later.' },
  q3discount: { by: 'richard', text: 'And who approved Auntie’s discount?', good: 'Okay. Next time ask first, yeah?', weak: 'Hmm. We’ll talk about this later.' },
  q3next: { by: 'richard', text: 'What’s your next step with each buyer?', good: 'Good. Go do it.', weak: 'Be more specific next time.' },
};

// ── Alex's side PC (Password2)
export const alexFiles = {
  'tips.txt': 'ALEX’S SURVIVAL TIPS lol\n\n- Batch 1 = dead numbers. Don’t cry.\n- Apex Agency 555-0100 → ask Sarah nicely for more numbers.\n- Bakery aunties like polite talk. Say hi first!\n- Cafe guys are always rushing. Keep it SHORT.\n- Big bosses test you. Never promise a date you didn’t check with Elena.\n- Discount max 10% unless Elena says ok.\n- Log everything in the CRM or Richard gets grumpy.',
  'last_week_calls.csv': 'day,calls,answered,interested,closed\nMon,14,5,0,0\nTue,12,4,1,0\nWed,16,6,0,0\nThu,10,3,1,1\nFri,8,3,0,0\nTOTAL,60,21,2,1',
};

// ── Learn cards (shown right after the moment the skill was used)
export const learnCards = {
  persistence: { title: 'Most calls are a “no”', subject: 'Principles of Selling', text: 'Cold calling is a numbers game: in real teams, only a few calls in a hundred turn into a buyer. Salespeople track their numbers so a bad hour doesn’t feel personal.' },
  'lead-sources': { title: 'Better lists beat more calls', subject: 'Principles of Marketing', text: 'Where your numbers come from matters. Buying or asking for a better-targeted list (a “lead source”) can turn 0 buyers in 25 calls into 3.' },
  discovery: { title: 'Ask before you pitch', subject: 'Business Communication', text: 'Sales teams check four things: Budget, Need, Timeline and who decides (often called BANT). You only know them when the customer actually tells you.' },
  'people-differ': { title: 'Every buyer is different', subject: 'Consumer Behaviour', text: 'Auntie Mei Lin needed trust and politeness; Marcus needed you to be fast. Reading the person and adjusting how you talk is a core sales skill.' },
  objection: { title: 'Handling a price push', subject: 'Negotiation', text: 'When a customer asks for a lower price, first show the value or offer a smaller package. Discounts have limits — going over yours without asking costs the company money.' },
  honesty: { title: 'Don’t over-promise', subject: 'Business Ethics', text: 'Promising a date you haven’t checked can win the call but lose the customer. “Let me check with my team” is a professional answer, not a weak one.' },
  crm: { title: 'If it’s not in the CRM, it didn’t happen', subject: 'Information Systems', text: 'A CRM keeps every lead, number and promise in one place, so your manager and teammates can see the whole pipeline — not just what’s in your head.' },
  pitch: { title: 'Report with numbers', subject: 'Business Communication', text: 'Managers want: how many calls, how many buyers, which deal closes first and why. Clear numbers make you easy to trust.' },
  funnel: { title: 'Your sales funnel', subject: 'Business Statistics', text: 'Calls → answered → interested → closed. Dividing each step by the one before (a conversion rate) shows where the funnel leaks.' },
};

export const resources = [
  { id: 'process', title: 'Sales process (overview)', subject: 'Principles of Selling', url: 'https://en.wikipedia.org/wiki/Sales_process' },
  { id: 'cold', title: 'Cold calling', subject: 'Principles of Selling', url: 'https://en.wikipedia.org/wiki/Cold_calling' },
  { id: 'spin', title: 'SPIN selling — question-led conversations', subject: 'Business Communication', url: 'https://en.wikipedia.org/wiki/SPIN_selling' },
  { id: 'listening', title: 'Active listening', subject: 'Business Communication', url: 'https://en.wikipedia.org/wiki/Active_listening' },
  { id: 'funnel', title: 'Purchase funnel', subject: 'Business Statistics', url: 'https://en.wikipedia.org/wiki/Purchase_funnel' },
  { id: 'crm', title: 'Customer relationship management', subject: 'Information Systems', url: 'https://en.wikipedia.org/wiki/Customer_relationship_management' },
  { id: 'batna', title: 'BATNA — preparing for negotiation', subject: 'Negotiation', url: 'https://en.wikipedia.org/wiki/Best_alternative_to_a_negotiated_agreement' },
  { id: 'pdpa', title: 'Malaysia Personal Data Protection Act 2010', subject: 'Business Ethics', url: 'https://en.wikipedia.org/wiki/Personal_Data_Protection_Act_2010' },
];

export const crmFolders = ['Hot Leads', 'Follow-Up', 'Not Suitable'];

// What the discovery card shows once a buyer has actually said it (S-02).
export const facts = {
  meilin: { budget: 'About RM 2,200', need: 'Posters, ads + a simple selling website (100 customers, paper orders)', timeline: 'Before Chinese New Year (~6 weeks)', decider: 'Herself' },
  marcus: { budget: 'RM 5,000 — only if ready in 6 weeks', need: 'Shop Wi-Fi, network gear, frozen counter screen, cafe app', timeline: '6 weeks, hard deadline', decider: 'Marcus (sole owner)' },
  tan: { budget: 'RM 5,000 or zero', need: 'Room/lift size check before paying + delivery slot booking', timeline: 'Two months max', decider: 'Tan himself' },
};
