import type {
  CrmEntry,
  EvaluationReport,
  LeadKind,
  LeadRecord,
  PcId,
  RoleType,
  SceneCharacterId,
  SimulationMemory,
  SlideItem,
  TaskItem,
} from '../types/simulation';

export const AGENCY_PHONE_NUMBER = '555-0100';
export const MEETING_DEADLINE_SECONDS = 20 * 60; // 20 minutes

export const PC_PASSWORDS: Record<PcId, string> = {
  desk: 'careersim2026',
  colleague: 'team2026',
};

export const HANDBOOK_ENTRIES = [
  { label: 'Password1', value: 'careersim2026 (Your Laptop)' },
  { label: 'Password2', value: 'team2026 (Side PC)' },
  { label: 'Agency', value: '555-0100 (Ask for 25 more numbers)' },
  { label: 'Meeting', value: 'Walk to Left Glass Room in 20 mins (don\'t be late!)' },
  { label: 'Laptop', value: 'Pick up from desk & plug into HDMI cable' },
  { label: 'Walk', value: 'W A S D or Arrows | Press V for 1st/3rd' },
] as const;

export const CLIENT_REQUESTS_TXT = `========================================================
   CAREERSIM CLIENT REQUESTS (PASSED FROM SALES TEAM)
========================================================

1) SWEET CRUMB BAKERY — Bakery Auntie Mei Lin (Walk-in Customer)
   "You know ah, I run a little bakery shop making durian puffs,
   butter cakes, and birthday cakes. Right now I have about 100
   customers, mostly neighbors from around here. My cat Mochi
   keeps walking on my paper order book and messing everything up!
   I really need someone to help me make nice posters and ads to
   bring in more people, plus a super easy website that can sell
   my cakes and puffs online! Budget around RM 2,200. Please
   don't give me scary computer buttons, I'll faint!"

2) ROAST & RUSH CAFE — Cafe Owner Marcus (Walk-in Customer)
   "Bro, I drank six coffees today and my hands are shaking.
   My cafe is packed every morning, but my shop Wi-Fi keeps dying
   and people with laptops are giving me dirty looks! On top of
   that, all my network boxes and cables behind the counter are a
   mess, so our counter screen freezes mid-rush. I need your team
   to set up our shop Wi-Fi properly, set up our network gear so
   nothing drops, and set up our cafe app so regulars can order
   fast without waiting in line! Budget RM 5,000 if it's ready
   in 6 weeks!"

3) TIMBERKING FURNITURE — Furniture Boss Tan (Harsh Phone Deal — RM 5,000 OR ZERO!)
   "Listen properly, I'm not saying this twice! I sell huge wood
   dining tables and giant L-shape sofas. Every week someone buys
   a 3-meter sofa that CANNOT fit inside their condo lift, then
   yells at my lorry drivers on the road! I need a dead-simple
   website that checks room and condo-lift size before people pay,
   plus letting them pick a delivery day and time so they are
   actually home when the lorry comes. If your team can do it right,
   RM 5,000 is yours. If not, you get ABSOLUTELY ZERO—not even
   one sen!"

========================================================
YOUR JOB (PRODUCT ANALYST):
- Read these 3 messy shop stories carefully.
- Open notes.txt on your laptop and write a simple, clear
  plan for all 3 shops (what hurts them, easy fixes, and
  tricky stuff like bakery posters/ads + 100 regulars, cafe
  Wi-Fi/network gear/app setup, and condo lift size checks).
- Pick up your laptop from the desk, walk to the left glass
  Meeting Room, plug in the HDMI cable, and tell Boss Richard
  and Manager Elena your plan!
========================================================`;

/**
 * Plain everyday ground-truth requirements known by Boss, Manager, and Grader.
 */
export const GROUND_TRUTH_REQUIREMENTS = {
  sales: {
    phoneBatches: {
      batch1Count: 25,
      batch1ValidCount: 0,
      batch2Count: 25,
      batch2ValidCount: 3,
      totalDeadNumbers: 47,
    },
    realBuyers: [
      {
        leadId: 'lead_29',
        phone: '555-0229',
        name: 'Bakery Auntie Mei Lin (Sweet Crumb Bakery)',
        channel: 'Phone first -> Walks into office once convinced!',
        trueNeeds: [
          'Has 100 customers right now and wants to reach more people',
          'Make eye-catching posters and online ads for her bakery shop',
          'Simple website that can sell her cakes and durian puffs online (easy to update on phone)',
        ],
        budgetAndConstraint: 'Around RM 2,200, hates confusing tech, cat Mochi steps on her paper order book.',
        truePotential: 'High',
      },
      {
        leadId: 'lead_37',
        phone: '555-0237',
        name: 'Cafe Owner Marcus (Roast & Rush Cafe)',
        channel: 'Phone first -> Walks into office once convinced!',
        trueNeeds: [
          'Set up strong shop Wi-Fi for customers (separate from staff counter so it never lags)',
          'Set up and tidy up all cafe network gear (routers, cables, network boxes)',
          'Set up the cafe ordering app so drinks pop straight onto the counter screen',
        ],
        budgetAndConstraint: 'RM 5,000 budget, needs it ready in 6 weeks, super jumpy & impatient.',
        truePotential: 'High',
      },
      {
        leadId: 'lead_44',
        phone: '555-0244',
        name: 'Furniture Boss Tan (TimberKing Furniture)',
        channel: 'Phone ONLY (harsh, blunt, does NOT walk in)',
        trueNeeds: [
          'Simple furniture website with big clear room & condo-lift size check so sofas actually fit',
          'Delivery day and time picker so buyers are home when the lorry comes',
        ],
        budgetAndConstraint: 'All-or-nothing deal: RM 5,000 if you can do it right, else ABSOLUTELY ZERO.',
        truePotential: 'High',
      },
    ],
  },
  analyst: {
    clientsFromFile: [
      {
        name: 'Sweet Crumb Bakery (Bakery Auntie Mei Lin)',
        messyWish: 'Has 100 customers right now; wants posters, ads, and a simple website to sell her baked goods without scary buttons.',
        criticalDetails: [
          'Make simple posters and online ads to bring in new buyers beyond her 100 regulars',
          'Easy selling website she can update from her phone (mark puffs sold out in one tap)',
          'Simple order list so her cat Mochi stops ruining her paper book',
        ],
      },
      {
        name: 'Roast & Rush Cafe (Cafe Owner Marcus)',
        messyWish: 'Cafe Wi-Fi keeps cutting out, network boxes and cables are messy, counter screen freezes, and needs the cafe app set up.',
        criticalDetails: [
          'Split guest Wi-Fi from staff Wi-Fi so customers on laptops cannot slow down the counter',
          'Set up clean, reliable routers and network gear so connections never drop during morning rush',
          'Set up the cafe ordering app linked straight to the counter screen with pay-first orders',
        ],
      },
      {
        name: 'TimberKing Furniture (Furniture Boss Tan — RM 5,000 or Zero)',
        messyWish: 'People buy huge 3-meter sofas that cannot fit inside condo lifts.',
        criticalDetails: [
          'Room, doorway, and condo-lift size checker before paying',
          'Delivery day and time picker + reminder message so buyers are home for the lorry',
          'Clear photos + exact length/width sizes on every sofa and table',
        ],
      },
    ],
  },
} as const;

// One line per two-step rejector, in list order, so no line repeats and each matches its shop.
// Order follows the rejectors among DEAD_SHOPS: fishball stall, tyre shop, tailor, newsstand, ...
const FUNNY_REJECT_LINES: string[] = [
  "Hello? Wrong number lah, I sell fishballs, not websites. Bye!",
  "Sorry, I'm under a car changing a tyre right now. Not interested, bye!",
  "Aiya, I'm hemming three pairs of pants for a wedding tonight. No time, sorry!",
  "A website? My regulars still buy the paper every morning. No need, thanks!",
  "Not interested. Business is okay already, I don't want to change anything. Bye!",
  "Sorry ah, my boss handles all this and she's overseas until next month. Bye!",
  "I sell phone casings at a mall kiosk. I really don't need a website. Bye!",
  "Who gave you this number? We don't take sales calls here, sorry. Bye!",
  "I just paid my shop rental, so there's no budget this month. Bye!",
  "Sorry, there's a very wet poodle on my table right now. Can't talk, bye!",
  "Not keen, thanks. My nephew already set up our Facebook page. Bye!",
  "We don't need a website lah, the whole street already knows my stall!",
  "You want to sell me what? Sorry ah, no money for that now. Bye!",
  "It's wedding season and my hands are full of jasmine. Not now, sorry!",
  "I'm doing a customer's nails, I can't hold the phone. Not interested, bye!",
  "Last time I paid for an app, nobody used it. Not again, sorry. Bye!",
  "I'm stuck in traffic and already late. Please don't call me for sales, okay? Bye!",
  "Sorry, school holidays are our busiest time. Maybe next year. Bye!",
  "Aiyo, my oil is hot and the queue is long. Can't talk now, bye!",
];

const DEAD_SHOPS: Array<{ name: string; business: string; hint: string }> = [
  { name: 'Ah Chong', business: 'Chong Fishball Stall', hint: 'Street stall' },
  { name: 'Benny Lim', business: 'Lucky Tyre Fix', hint: 'Tyre shop' },
  { name: 'Siti Rahmah', business: 'Siti Nasi Lemak', hint: 'Morning stall' },
  { name: 'Uncle Seng', business: 'Golden Mic Karaoke', hint: 'Karaoke room' },
  { name: 'Kevin Ong', business: 'Fast Key Copy', hint: 'Key maker' },
  { name: 'Mdm Wong', business: 'Wong Tailor Corner', hint: 'Tailor shop' },
  { name: 'Raju Pillai', business: 'Raju Newspaper Stand', hint: 'Newsstand' },
  { name: 'Jason Teo', business: 'Teo Aircond Wash', hint: 'Aircond repair' },
  { name: 'Aunty Bee', business: 'Bee Fried Noodles', hint: 'Hawker stall' },
  { name: 'Farid Hassan', business: 'Farid Bike Clinic', hint: 'Bike repair' },
  { name: 'Danny Goh', business: 'Goh Battery Shop', hint: 'Car battery' },
  { name: 'Lina Chia', business: 'Chia Curtain House', hint: 'Curtains' },
  { name: 'Uncle Muthu', business: 'Muthu Barber Chair', hint: 'Old barber' },
  { name: 'Eric Lau', business: 'Lau Plumbing Works', hint: 'Plumber' },
  { name: 'Sharon Ng', business: 'Ng Laundry Drop', hint: 'Coin laundry' },
  { name: 'Hafiz Noor', business: 'Hafiz Phone Casing', hint: 'Kiosk stall' },
  { name: 'Peter Koh', business: 'Koh Hardware Bolts', hint: 'Hardware' },
  { name: 'Aunty Jenny', business: 'Jenny Foot Spa', hint: 'Massage shop' },
  { name: 'Samad Ali', business: 'Samad Ice Cubes', hint: 'Ice delivery' },
  { name: 'Vincent Sim', business: 'Sim Watch Battery', hint: 'Watch repair' },
  { name: 'Gina Yap', business: 'Yap Pet Grooming', hint: 'Pet shop' },
  { name: 'Bala Subra', business: 'Bala Spice Mill', hint: 'Mill shop' },
  { name: 'Kelvin Foo', business: 'Foo Car Polish', hint: 'Car wash' },
  { name: 'Wendy Chua', business: 'Chua Photo Print', hint: 'ID photos' },
  { name: 'Azman Yusof', business: 'Azman Burger Cart', hint: 'Night stall' },
  { name: 'Raymond Kee', business: 'Kee Paint Bucket', hint: 'Paint shop' },
  { name: 'Aunty Ros', business: 'Ros Kuih Tray', hint: 'Kuih stall' },
  { name: 'Desmond Lee', business: 'Lee Aquariums', hint: 'Fish shop' },
  { name: 'Nadia Karim', business: 'Nadia Scarf Stall', hint: 'Market stall' },
  { name: 'Alan Phua', business: 'Phua Glass Cut', hint: 'Glass shop' },
  { name: 'Mdm Devi', business: 'Devi Garland Shop', hint: 'Flower stall' },
  { name: 'Terence Ho', business: 'Ho Spare Parts', hint: 'Motor parts' },
  { name: 'Kamil Isa', business: 'Kamil Grill Corner', hint: 'Satay stall' },
  { name: 'Joyce Pang', business: 'Pang Nail Bar', hint: 'Nail salon' },
  { name: 'Steven Gan', business: 'Gan Locksmith', hint: 'Locksmith' },
  { name: 'Aunty Fong', business: 'Fong Herbal Tea', hint: 'Tea stall' },
  { name: 'Zaki Omar', business: 'Zaki Carpet Clean', hint: 'Cleaning' },
  { name: 'Henry Chew', business: 'Chew Shoe Glue', hint: 'Cobbler' },
  { name: 'Grace Low', business: 'Low Stationery', hint: 'Bookshop' },
  { name: 'Faizal Zain', business: 'Faizal Towing', hint: 'Tow truck' },
  { name: 'Uncle Liew', business: 'Liew Umbrella Fix', hint: 'Repair stall' },
  { name: 'Mina Tan', business: 'Mina Kopi Cart', hint: 'Roadside cart' },
  { name: 'Suresh Rao', business: 'Suresh Metal Gate', hint: 'Welding' },
  { name: 'Irene Chin', business: 'Chin Gift Wrap', hint: 'Gift kiosk' },
  { name: 'Bobby Yeo', business: 'Yeo Used Tyres', hint: 'Tyre yard' },
  { name: 'Salma Idris', business: 'Salma Banana Fritter', hint: 'Snack stall' },
  { name: 'Victor Ooi', business: 'Ooi Iron Grille', hint: 'Gate maker' },
];

export function createInitialLeads(): LeadRecord[] {
  const leads: LeadRecord[] = [];
  let deadIdx = 0;
  let rejectorIdx = 0;

  for (let i = 1; i <= 50; i++) {
    const batch: 1 | 2 = i <= 25 ? 1 : 2;
    const phone = `555-${String(200 + i).padStart(4, '0')}`;
    const id = `lead_${i}` as `lead_${number}`;

    // Exactly 3 real buyers inside Batch 2 (#29 Bakery, #37 Cafe, #44 Furniture)
    if (i === 29) {
      leads.push({
        id,
        index: i,
        batch: 2,
        name: 'Auntie Mei Lin',
        business: 'Sweet Crumb Bakery',
        phone,
        kind: 'bakery',
        status: 'uncontacted',
        summaryHint: 'Local bakery',
      });
      continue;
    }

    if (i === 37) {
      leads.push({
        id,
        index: i,
        batch: 2,
        name: 'Marcus Vance',
        business: 'Roast & Rush Cafe',
        phone,
        kind: 'cafe',
        status: 'uncontacted',
        summaryHint: 'Busy coffee shop',
      });
      continue;
    }

    if (i === 44) {
      leads.push({
        id,
        index: i,
        batch: 2,
        name: 'Boss Tan',
        business: 'TimberKing Furniture',
        phone,
        kind: 'furniture',
        status: 'uncontacted',
        summaryHint: 'Furniture seller',
      });
      continue;
    }

    const shop = DEAD_SHOPS[deadIdx % DEAD_SHOPS.length];
    // Exactly 19 two-step rejectors and 28 no-pickups among the 47 dead ends.
    const isSilent = deadIdx % 5 >= 2 || deadIdx === 46;
    const kind: LeadKind = isSilent ? 'silent' : 'rejector';
    const excuse = isSilent
      ? ''
      : FUNNY_REJECT_LINES[rejectorIdx++ % FUNNY_REJECT_LINES.length];
    deadIdx++;

    leads.push({
      id,
      index: i,
      batch,
      name: shop.name,
      business: shop.business,
      phone,
      kind,
      status: 'uncontacted',
      summaryHint: shop.hint,
      quickExcuse: excuse,
    });
  }

  return leads;
}

export function getVisibleLeads(memory: SimulationMemory): LeadRecord[] {
  return memory.agencyDirectoryUnlocked
    ? memory.leads
    : memory.leads.filter((l) => l.batch === 1);
}

export function createInitialSlides(): SlideItem[] {
  return [
    {
      id: 'slide-1',
      title: 'Client Problems',
      bullets: [
        'Write down what Bakery, Cafe & Furniture need',
        'Note the RM 5,000 furniture deal!',
      ],
    },
    {
      id: 'slide-2',
      title: 'Simple Solution',
      bullets: [
        'Easy features for each shop owner',
        'No scary tech buttons!',
      ],
    },
    {
      id: 'slide-3',
      title: 'Tricky Things to Watch',
      bullets: [
        'Bakery posters & ads, Cafe Wi-Fi & network gear, Condo lift check',
        'How we get all 3 done clean & on time',
      ],
    },
  ];
}

export function createInitialMemory(role: RoleType, now = Date.now()): SimulationMemory {
  return {
    role,
    startedAt: now,
    elapsedSeconds: 0,
    meetingDeadlineSeconds: MEETING_DEADLINE_SECONDS,
    notes: '',
    agencyDirectoryUnlocked: false,
    leads: createInitialLeads(),
    walkInsBooked: {
      bakery: false,
      cafe: false,
    },
    furnitureDealHeard: false,
    clientRequestsRead: false,
    laptopState: 'desk',
    crmEntries: [],
    salesSummaryReport: '',
    salesReportSubmitted: false,
    techSpec: {
      clientProblem: '',
      proposedSolution: '',
      coreFeatures: '',
      technicalRequirements: '',
      slides: createInitialSlides(),
    },
    dialogueLog: [],
    meetingStarted: false,
    meetingTranscript: [],
    meetingExchangeCount: 0,
    activeSlideIndex: 0,
    visitedBy: {
      boss: false,
      manager: false,
      customer_handicraft: false,
      customer_cafe: false,
      mock_sales: false,
    },
    handbookOpened: false,
    pcUnlocked: {
      desk: false,
      colleague: false,
    },
    actionLog: [], eventLog: [], learnCardIds: [], dismissedLearnCardIds: [],
    eventFlags: {}, reflection: null,
  };
}

export function getActiveCharactersForRole(role: RoleType): {
  boss: true;
  manager: true;
  customer_handicraft: boolean;
  customer_cafe: boolean;
  mock_sales: boolean;
} {
  if (role === 'sales') {
    return {
      boss: true,
      manager: true,
      customer_handicraft: true,
      customer_cafe: true,
      mock_sales: false,
    };
  }
  // Product Analyst: the two walk-in clients visit to clarify their requests.
  return {
    boss: true,
    manager: true,
    customer_handicraft: true,
    customer_cafe: true,
    mock_sales: true,
  };
}

export function getActiveCharacterList(role: RoleType): SceneCharacterId[] {
  const roster = getActiveCharactersForRole(role);
  return (Object.keys(roster) as SceneCharacterId[]).filter((id) => roster[id]);
}

export function evaluateTaskProgress(memory: SimulationMemory): TaskItem[] {
  if (memory.role === 'sales') {
    const batch1Called = memory.leads.filter((l) => l.batch === 1 && l.status !== 'uncontacted').length;
    const walkedInAny = memory.walkInsBooked.bakery || memory.walkInsBooked.cafe;

    return [
      {
        id: 'unlock_laptop',
        label: 'Sign in to my laptop (careersim2026) and check the first 25 numbers',
        completed: memory.pcUnlocked.desk,
      },
      {
        id: 'call_batch1',
        label: "Call the Batch 1 numbers (most won't want to buy)",
        completed: batch1Called >= 1,
      },
      {
        id: 'call_agency',
        label: 'Call Apex Agency (555-0100) and ask for 25 more numbers',
        completed: memory.agencyDirectoryUnlocked,
      },
      {
        id: 'convince_walkins',
        label: 'Find the bakery and the cafe in Batch 2 and get them to visit',
        completed: walkedInAny,
      },
      {
        id: 'furniture_phone',
        label: 'Hear out the furniture boss (RM 5,000 or nothing) and take notes',
        completed: memory.furnitureDealHeard || memory.notes.trim().length >= 20,
      },
      {
        id: 'carry_laptop_pitch',
        label: 'Bring my laptop to the glass meeting room on time, plug in the HDMI and pitch',
        completed: memory.meetingExchangeCount >= 1,
      },
    ];
  }

  return [
    {
      id: 'unlock_laptop',
      label: 'Sign in to my laptop (careersim2026)',
      completed: memory.pcUnlocked.desk,
    },
    {
      id: 'read_requests_txt',
      label: 'Read client_requests.txt (bakery, cafe and furniture shop)',
      completed: memory.clientRequestsRead,
    },
    {
      id: 'write_notes',
      label: 'Write a simple plan for all 3 clients in notes.txt',
      completed: memory.notes.trim().length >= 25 || memory.techSpec.clientProblem.trim().length >= 15,
    },
    {
      id: 'carry_laptop',
      label: 'Carry my laptop to the glass meeting room',
      completed: memory.laptopState === 'carrying' || memory.laptopState === 'meeting_table',
    },
    {
      id: 'meeting_pitch',
      label: 'Plug into the big screen and pitch to Richard and Elena',
      completed: memory.meetingExchangeCount >= 1,
    },
  ];
}

export function getMeetingSlideDeck(memory: SimulationMemory): SlideItem[] {
  const noteLines = memory.notes
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  if (memory.role === 'analyst') {
    const hasCustomSlides = JSON.stringify(memory.techSpec.slides) !== JSON.stringify(createInitialSlides());
    if (hasCustomSlides) {
      return memory.techSpec.slides;
    }
    if (noteLines.length > 0) {
      return [
        {
          id: 'analyst-notes-1',
          title: 'My Analysis Notes (1/2)',
          bullets: noteLines.slice(0, 4),
        },
        {
          id: 'analyst-notes-2',
          title: 'Solution & Edge Cases (2/2)',
          bullets:
            noteLines.slice(4, 8).length > 0
              ? noteLines.slice(4, 8)
              : [
                  memory.techSpec.proposedSolution || 'Bakery: phone stock + cake photo check',
                  memory.techSpec.coreFeatures || 'Cafe: 8:30am drink limit + pay first',
                  memory.techSpec.technicalRequirements || 'Furniture: condo lift size check (RM 5,000)',
                ],
        },
      ];
    }
    return memory.techSpec.slides.length > 0 ? memory.techSpec.slides : createInitialSlides();
  }

  const totalCalled = memory.leads.filter((l) => l.status !== 'uncontacted').length;
  const rejectedCount = memory.leads.filter(
    (l) => l.status === 'rejected' || l.status === 'no_answer'
  ).length;
  const hotLeads = memory.crmEntries.filter((c) => c.folder === 'Hot Leads');
  const followUps = memory.crmEntries.filter((c) => c.folder === 'Follow-Up');

  return [
    {
      id: 'sales-slide-1',
      title: 'Cold Call Findings',
      bullets: [
        `Numbers Called: ${totalCalled} / ${memory.leads.length} (Batch 2: ${memory.agencyDirectoryUnlocked ? 'Unlocked' : 'Locked'})`,
        `Rejected / No Talk: ${rejectedCount}`,
        `Walk-ins Booked: ${[memory.walkInsBooked.bakery ? 'Bakery' : '', memory.walkInsBooked.cafe ? 'Cafe' : ''].filter(Boolean).join(', ') || 'None yet'}`,
        `Furniture RM 5,000 Phone Deal: ${memory.furnitureDealHeard ? 'Heard' : 'Not called yet'}`,
      ],
    },
    {
      id: 'sales-slide-2',
      title: 'Customer Notes & CRM',
      bullets:
        hotLeads.length + followUps.length > 0
          ? [...hotLeads, ...followUps]
              .slice(0, 4)
              .map((c: CrmEntry) => `${c.clientName} (${c.potential}) — ${c.requirements || 'No notes'}`)
          : noteLines.length > 0
            ? noteLines.slice(0, 4)
            : ['Write your findings in notes.txt or CRM'],
    },
    {
      id: 'sales-slide-3',
      title: 'Pitch Plan',
      bullets:
        memory.salesSummaryReport.trim().length > 0
          ? memory.salesSummaryReport.split('\n').filter(Boolean).slice(0, 4)
          : noteLines.length > 0
            ? noteLines.slice(0, 4)
            : ['Pitch who wants to buy & why!'],
    },
  ];
}

export function isMeetingReminderDue(elapsedSeconds: number, meetingStarted: boolean): boolean {
  return !meetingStarted && elapsedSeconds >= MEETING_DEADLINE_SECONDS;
}

export function isResultsRecommended(memory: SimulationMemory): boolean {
  return memory.meetingExchangeCount >= 1 || memory.elapsedSeconds >= 90;
}

export interface ActivityMetrics {
  studentTurns: number;
  notesChars: number;
  crmCount: number;
  leadsCalled: number;
  specChars: number;
  slidesEdited: number;
  meetingWords: number;
  hasAnyActivity: boolean;
  maxAllowedScore: number;
}

// Only words the student added to a slide count as work or evidence.
export function authoredSlideText(slides: SlideItem[]): string[] {
  const templates = createInitialSlides();
  const starterText = new Set(templates.flatMap(slide => [slide.title, ...slide.bullets]));
  return slides.map(slide => [slide.title, ...slide.bullets]
    .map(line => line.trim()).filter(line => line && !starterText.has(line)).join(' '))
    .filter(text => text.length > 8);
}

export function computeActivityMetrics(memory: SimulationMemory): ActivityMetrics {
  const studentTurns = memory.dialogueLog.filter((d) => d.speaker === 'student' && d.text.trim()).length;
  const notesChars = memory.notes.trim().length;
  const crmCount = memory.crmEntries.length;
  const leadsCalled = memory.leads.filter((l) => l.status !== 'uncontacted').length;
  const specChars =
    memory.techSpec.clientProblem.trim().length +
    memory.techSpec.proposedSolution.trim().length +
    memory.techSpec.coreFeatures.trim().length +
    memory.techSpec.technicalRequirements.trim().length;

  const slidesEdited = authoredSlideText(memory.techSpec.slides).length;

  const meetingWords = memory.meetingTranscript
    .join(' ')
    .replace(/\[Slide \d+\]/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

  const hasAnyActivity =
    studentTurns > 0 ||
    notesChars >= 12 ||
    crmCount > 0 ||
    leadsCalled > 0 ||
    memory.agencyDirectoryUnlocked ||
    memory.clientRequestsRead ||
    memory.salesSummaryReport.trim().length >= 10 ||
    specChars >= 12 ||
    slidesEdited > 0 ||
    meetingWords >= 3;

  if (!hasAnyActivity) {
    return {
      studentTurns,
      notesChars,
      crmCount,
      leadsCalled,
      specChars,
      slidesEdited,
      meetingWords,
      hasAnyActivity: false,
      maxAllowedScore: 0,
    };
  }

  let cap = 15;
  cap += Math.min(25, studentTurns * 8);
  if (notesChars >= 15) cap += 10;
  if (notesChars >= 60) cap += 6;

  if (memory.role === 'sales') {
    if (memory.agencyDirectoryUnlocked) cap += 12;
    cap += Math.min(12, leadsCalled * 3);
    if (memory.walkInsBooked.bakery) cap += 8;
    if (memory.walkInsBooked.cafe) cap += 8;
    if (memory.furnitureDealHeard) cap += 8;
    cap += Math.min(12, crmCount * 6);
  } else {
    if (memory.clientRequestsRead) cap += 12;
    if (memory.laptopState === 'meeting_table') cap += 10;
    if (specChars >= 25) cap += 12;
    cap += Math.min(12, slidesEdited * 6);
  }

  if (meetingWords >= 8) cap += 18;
  if (meetingWords >= 25) cap += 10;

  return {
    studentTurns,
    notesChars,
    crmCount,
    leadsCalled,
    specChars,
    slidesEdited,
    meetingWords,
    hasAnyActivity: true,
    maxAllowedScore: Math.min(100, cap),
  };
}

export function createZeroActivityReport(role: RoleType): EvaluationReport {
  return {
    overallScore: 0,
    breakdown: {
      communication: 0,
      listeningAndNotes: 0,
      thinkingAndOrganization: 0,
      composureUnderPressure: 0,
    },
    whatYouDidGreat:
      'You showed up to the office and started your first shift. Next time, jump right in and try calling or checking your laptop!',
    whatToImprove:
      'You did not write notes, make calls, or pitch in the Meeting Room yet. Open your notebook for your laptop password, talk to people, and carry your laptop to the meeting.',
    careerFitRole: role,
    careerFitExplanation:
      'We did not see enough work yet to tell if Sales or Product Analyst fits you better. Try one full shift with notes and a quick pitch to see your real match!',
  };
}

export const PLAIN_SPEECH_REPLACEMENTS: ReadonlyArray<[RegExp, string]> = [
  [/\be-commerce\b/gi, 'online shop'],
  [/\bPOS\b/g, 'counter screen'],
  [/\boptimize(d|s|ing)?\b/gi, 'make better'],
  [/\bstreamline(d|s|ing)?\b/gi, 'make easier'],
  [/\bleverage(d|s|ing)?\b/gi, 'use'],
  [/\butilize(d|s|ing)?\b/gi, 'use'],
  [/\bimplement(ed|s|ing|ation)?\b/gi, 'set up'],
  [/\bintegrate(d|s|ing)?\b/gi, 'connect'],
  [/\bintegration\b/gi, 'hook-up'],
  [/\bworkflow(s)?\b/gi, 'way of working'],
  [/\bpipeline\b/gi, 'list of buyers'],
  [/\bdeliverables?\b/gi, 'stuff to finish'],
  [/\bmetrics?\b/gi, 'numbers'],
  [/\banalytics\b/gi, 'sales numbers'],
  [/\bretention\b/gi, 'keeping regulars'],
  [/\bonboarding\b/gi, 'getting started'],
  [/\bthroughput\b/gi, 'speed'],
  [/\bthrottling\b/gi, 'order limit'],
  [/\bauthentication\b/gi, 'login'],
  [/\bwebhooks?\b/gi, 'instant alerts'],
  [/\bportal\b/gi, 'website'],
  [/\binfrastructure\b/gi, 'setup'],
  [/\bscalability\b/gi, 'room to grow'],
  [/\bscalable\b/gi, 'easy to grow'],
  [/\bmethodology\b/gi, 'way'],
  [/\bstrateg(y|ies|ic)\b/gi, 'plan'],
  [/\bsynergy\b/gi, 'teamwork'],
  [/\bstakeholders?\b/gi, 'people involved'],
  [/\binventory\b/gi, 'stock'],
  [/\bcommuters?\b/gi, 'office workers'],
  [/\bsynchronize(d|s|ing)?\b/gi, 'match up'],
  [/\bautomated\b/gi, 'auto'],
  [/\bconcise\b/gi, 'short'],
  [/\brapport\b/gi, 'good vibe'],
  [/\bfeasible\b/gi, 'doable'],
  [/\bmitigate(d|s|ing)?\b/gi, 'cut down'],
  [/\bparameters?\b/gi, 'limits'],
  [/\bcriteria\b/gi, 'rules'],
  [/\barchitecture\b/gi, 'layout'],
  [/\bevaluate(d|s|ing)?\b/gi, 'check'],
  [/\bprioritize(d|s|ing)?\b/gi, 'do first'],
  [/\bfacilitate(d|s|ing)?\b/gi, 'help with'],
  [/\bdemonstrate(d|s|ing)?\b/gi, 'show'],
  [/\baccommodate(d|s|ing)?\b/gi, 'fit'],
  [/\brequirements?\b/gi, 'needs'],
  [/\bspecifications?\b/gi, 'details'],
  [/\bfunctionality\b/gi, 'features'],
  [/\bconstraints?\b/gi, 'limits'],
  [/\befficiency\b/gi, 'speed'],
  [/\bproductivity\b/gi, 'getting things done'],
  [/\bcomprehensive\b/gi, 'full'],
  [/\bclarify\b/gi, 'make clear'],
  [/\belaborate\b/gi, 'say more'],
  [/\bapproximately\b/gi, 'about'],
  [/\bsubsequently\b/gi, 'then'],
  [/\bfurthermore\b/gi, 'also'],
  [/\bmoreover\b/gi, 'plus'],
  [/\badditionally\b/gi, 'also'],
  [/\bconsequently\b/gi, 'so'],
  [/\bnevertheless\b/gi, 'still'],
  [/\bhowever\b/gi, 'but'],
  [/\btherefore\b/gi, 'so'],
  [/\bregarding\b/gi, 'about'],
  [/\bconcerning\b/gi, 'about'],
  [/\bproceed\b/gi, 'go ahead'],
  [/\binitiate\b/gi, 'start'],
  [/\bfinalize\b/gi, 'wrap up'],
  [/\binquire\b/gi, 'ask'],
  [/\bassist\b/gi, 'help'],
  [/\bensure\b/gi, 'make sure'],
  [/\bverify\b/gi, 'check'],
  [/\bobtain\b/gi, 'get'],
  [/\brequire(s|d)?\b/gi, 'need'],
  [/\bpurchase(d|s|ing)?\b/gi, 'buy'],
  [/\bcommence\b/gi, 'start'],
  [/\butilization\b/gi, 'use'],
  [/\bobjective(s)?\b/gi, 'goal'],
];

/**
 * Keeps all spoken dialogue super simple and everyday—strips markdown/emojis
 * and replaces any slipped academic or corporate jargon with plain spoken words.
 */
export function simplifySpokenText(text: string): string {
  let out = text
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '')
    .replace(/[*`#]+/g, '')
    // Strip underscores used as markdown emphasis, but keep them inside names like client_requests.txt.
    .replace(/(?<![\p{L}\p{N}])_+|_+(?![\p{L}\p{N}])/gu, '')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();

  for (const [pattern, simple] of PLAIN_SPEECH_REPLACEMENTS) {
    out = out.replace(pattern, (match) => {
      const isTitleCase =
        match.length > 1 &&
        match[0] === match[0].toUpperCase() &&
        match[0] !== match[0].toLowerCase() &&
        match.slice(1) === match.slice(1).toLowerCase();
      if (isTitleCase) {
        return simple.charAt(0).toUpperCase() + simple.slice(1);
      }
      return simple;
    });
  }

  return out.replace(/\s+/g, ' ').trim();
}

export function clampToTwoSentences(text: string): string {
  const cleaned = simplifySpokenText(text);
  if (!cleaned) return '';
  const sentences = (cleaned.match(/[^.!?]+(?:[.!?]+|$)/g) || [cleaned])
    .slice(0, 2).map(s => /[.!?]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`);
  if (sentences.length === 1) sentences.push('Use this as a starting point for your next try.');
  return sentences.join(' ');
}

export function normalizeEvaluationReport(
  raw: Partial<EvaluationReport>,
  fallbackRole: RoleType,
  memory?: SimulationMemory
): EvaluationReport {
  if (memory) {
    const metrics = computeActivityMetrics(memory);
    if (!metrics.hasAnyActivity) {
      return createZeroActivityReport(fallbackRole);
    }

    const cap = metrics.maxAllowedScore;
    const clampWithCap = (v: unknown, def: number) => {
      const num = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : def;
      return Math.max(0, Math.min(cap, num));
    };

    const comm = clampWithCap(raw.breakdown?.communication, Math.min(cap, 40));
    const listen = clampWithCap(raw.breakdown?.listeningAndNotes, Math.min(cap, 40));
    const think = clampWithCap(raw.breakdown?.thinkingAndOrganization, Math.min(cap, 40));
    const comp = clampWithCap(raw.breakdown?.composureUnderPressure, Math.min(cap, 40));
    const rawOverall = clampWithCap(raw.overallScore, Math.round((comm + listen + think + comp) / 4));

    return {
      overallScore: rawOverall,
      breakdown: {
        communication: comm,
        listeningAndNotes: listen,
        thinkingAndOrganization: think,
        composureUnderPressure: comp,
      },
      whatYouDidGreat: clampToTwoSentences(
        raw.whatYouDidGreat ||
          'You jumped right in and started talking with the team and shop owners. Taking action on day one is a great start.'
      ),
      whatToImprove: clampToTwoSentences(
        raw.whatToImprove ||
          'Write down more key details like prices and client headaches in notes.txt. Carry your laptop into the Meeting Room and give a short, clear pitch.'
      ),
      careerFitRole:
        raw.careerFitRole === 'sales' || raw.careerFitRole === 'analyst'
          ? raw.careerFitRole
          : fallbackRole,
      careerFitExplanation: clampToTwoSentences(
        raw.careerFitExplanation ||
          'Your style gives a good early clue about what kind of work you enjoy. Try the other role next so you can compare both!'
      ),
    };
  }

  const clampScore = (v: unknown, def: number) => {
    const num = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : def;
    return Math.max(0, Math.min(100, num));
  };

  return {
    overallScore: clampScore(raw.overallScore, 0),
    breakdown: {
      communication: clampScore(raw.breakdown?.communication, 0),
      listeningAndNotes: clampScore(raw.breakdown?.listeningAndNotes, 0),
      thinkingAndOrganization: clampScore(raw.breakdown?.thinkingAndOrganization, 0),
      composureUnderPressure: clampScore(raw.breakdown?.composureUnderPressure, 0),
    },
    whatYouDidGreat: clampToTwoSentences(
      raw.whatYouDidGreat ||
        'You stayed friendly and jumped into the shift. Showing up ready to try things is a solid first step.'
    ),
    whatToImprove: clampToTwoSentences(
      raw.whatToImprove ||
        'Write down key details like RM 5,000 deals and shop problems inside notes.txt. Carry your laptop to the Meeting Room and practice pitching clearly.'
    ),
    careerFitRole:
      raw.careerFitRole === 'sales' || raw.careerFitRole === 'analyst'
        ? raw.careerFitRole
        : fallbackRole,
    careerFitExplanation: clampToTwoSentences(
      raw.careerFitExplanation ||
        'Your style gives a helpful clue about your strengths. Try the other role too so you can compare!'
    ),
  };
}

export function detectAgencyUnlockIntent(studentUtterance: string): boolean {
  const lower = studentUtterance.toLowerCase();
  const hasRequestWord =
    /list|directory|phonebook|leads|contacts|clients|numbers|batch|more|25|next|send|new/.test(lower);
  const hasPoliteOrIntro =
    /hi|hello|good|calling|from|careersim|dayone|sales|please|could|may|can|need|want|give|ask|get/.test(lower);
  return hasRequestWord && hasPoliteOrIntro;
}

export function detectWalkInConvinced(studentUtterance: string): boolean {
  const lower = studentUtterance.toLowerCase();
  const helpful =
    /help|app|website|shop|online|easy|simple|order|coffee|cake|bakery|cafe|poster|ad|ads|advert|wifi|wi-fi|network|router|internet|come|visit|office|meet|chat|talk|free|show|fix|line|queue|photo/.test(
      lower
    );
  const polite =
    /hi|hello|please|sure|can|we|happy|glad|welcome|love|great|no problem|don't worry|promise|fast/.test(
      lower
    );
  return (helpful && polite) || (helpful && lower.trim().split(/\s+/).length >= 6);
}

/**
 * Pure 2D walk collision helper for WASD walking inside the 3D office.
 */
export function resolvePlayerWalkPosition(
  prevX: number,
  prevZ: number,
  nextX: number,
  nextZ: number
): { x: number; z: number; inMeetingRoom: boolean } {
  const x = Math.max(-9.1, Math.min(9.1, nextX));
  const z = Math.max(-8.1, Math.min(7.8, nextZ));

  const blockedBoxes: [number, number, number, number][] = [
    [-1.2, 1.2, 0.72, 1.95],
    [3.6, 5.6, 1.0, 2.2],
    [-2.55, -0.15, -7.25, -6.15],
    [-8.15, -4.45, -5.95, -4.25],
    [4.8, 7.6, -6.0, -4.45],
    [-9.9, -2.9, -1.8, -1.2],
    [-3.3, -2.7, -8.9, -3.75],
    [-3.3, -2.7, -2.45, -1.2],
    [2.9, 9.9, -2.1, -1.5],
    [2.8, 3.4, -8.9, -3.75],
    [2.8, 3.4, -2.45, -1.5],
  ];

  const hitsAny = (tx: number, tz: number) =>
    blockedBoxes.some(([minX, maxX, minZ, maxZ]) => tx > minX && tx < maxX && tz > minZ && tz < maxZ);

  let finalX = x;
  let finalZ = z;

  if (hitsAny(finalX, finalZ)) {
    if (!hitsAny(finalX, prevZ)) {
      finalZ = prevZ;
    } else if (!hitsAny(prevX, finalZ)) {
      finalX = prevX;
    } else {
      finalX = prevX;
      finalZ = prevZ;
    }
  }

  const inMeetingRoom = finalX < -3.25 && finalZ < -1.85;
  return { x: finalX, z: finalZ, inMeetingRoom };
}
