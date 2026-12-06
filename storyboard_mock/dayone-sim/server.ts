import 'dotenv/config';
import express from 'express';
import type { Response as ExpressResponse } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { loadAiEnv, ProviderError, requestBrain } from '../../ai/brain/llmRouter.ts';
import { createCharacterVoices } from './characterVoices.ts';
import {
  GROUND_TRUTH_REQUIREMENTS,
  computeActivityMetrics,
  createZeroActivityReport,
  detectAgencyUnlockIntent,
  detectWalkInConvinced,
  normalizeEvaluationReport,
  simplifySpokenText,
} from './src/logic/simulationRules.ts';
import type {
  CharacterId,
  NpcResponsePayload,
  SimulationMemory,
} from './src/types/simulation.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const env = loadAiEnv();
const dialogueMotions = [
  'Talk_Gesture', 'Talk_Excited', 'Nod_Agree', 'Shake_Head_No',
  'Wave_Greeting', 'Hands_On_Hips', 'Thumbs_Up_Praise', 'Look_Watch_Impatient',
  'Facepalm_Sigh', 'Scratch_Head', 'Fix_Clothes', 'Point_Right', 'Point_Both_Hands',
];
const Type = { OBJECT: 'object', STRING: 'string', INTEGER: 'integer', BOOLEAN: 'boolean' };

function formatFriendlyApiError(error: unknown) {
  return error instanceof ProviderError ? error.message : 'The AI returned an invalid response. Please try again.';
}

async function generateStructuredJson(params: {
  contents: string;
  systemInstruction: string;
  responseSchema: Record<string, unknown>;
  signal?: AbortSignal;
}) {
  return requestBrain({
    env, fetch: globalThis.fetch, maxTokens: 640, schema: params.responseSchema, signal: params.signal,
    messages: [
      { role: 'system', content: params.systemInstruction + '\nRespond with a JSON object matching this schema: ' + JSON.stringify(params.responseSchema) },
      { role: 'user', content: params.contents },
    ],
    validate(raw) {
      const value = JSON.parse(raw);
      if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
      return value as Record<string, unknown>;
    },
  });
}

function dialogueSignal(res: ExpressResponse) {
  const delivery = new AbortController();
  res.once('close', () => {
    if (!res.writableEnded) delivery.abort();
  });
  return delivery.signal;
}

function summarizeMemoryForPrompt(memory: SimulationMemory): string {
  const recentDialogue = memory.dialogueLog
    .slice(-14)
    .map((d) => `[${d.channel.toUpperCase()}] ${d.speakerLabel}: ${d.text}`)
    .join('\n');

  const crmText =
    memory.crmEntries.length > 0
      ? memory.crmEntries
          .map(
            (c) =>
              `- ${c.clientName} (${c.source}) | Potential: ${c.potential} | Folder: ${c.folder} | Budget/Timeline: ${c.budgetOrTimeline || 'NOT RECORDED'} | Needs: ${c.requirements || 'EMPTY'}`
          )
          .join('\n')
      : '(No CRM entries recorded yet)';

  const leadsText = memory.leads
    .map((l) => `- ${l.name} (${l.business}): ${l.status}`)
    .join('\n');

  const slidesText = memory.techSpec.slides
    .map(
      (s, i) =>
        `Slide ${i + 1}: "${s.title}"\n  Bullets: ${s.bullets.join(' | ')}`
    )
    .join('\n');

  return `
CURRENT SIMULATION MEMORY:
- Student Role: ${memory.role === 'sales' ? 'Junior Sales Executive' : 'Junior Product Analyst'}
- Shift Elapsed Seconds: ${memory.elapsedSeconds}s
- Student Scratchpad Notes:
${memory.notes.trim() || '(Empty — student has not written notes yet)'}

${
    memory.role === 'sales'
      ? `SALES WORKSPACE STATE:
- Batch 2 (Numbers 26-50) Unlocked: ${memory.agencyDirectoryUnlocked ? 'YES' : 'NO (Still on Batch 1: 1-25)'}
- Total Phone Numbers Called: ${memory.leads.filter((l) => l.status !== 'uncontacted').length} / ${memory.leads.length}
- Bakery Walk-In Booked: ${memory.walkInsBooked.bakery ? 'YES' : 'NO'}
- Cafe Walk-In Booked: ${memory.walkInsBooked.cafe ? 'YES' : 'NO'}
- Furniture RM 5,000 Deal Heard: ${memory.furnitureDealHeard ? 'YES' : 'NO'}
- Laptop Location: ${memory.laptopState}
- CRM Entries & Folders:
${crmText}
- Sales Summary Draft:
${memory.salesSummaryReport.trim() || '(Empty)'}`
      : `PRODUCT ANALYST WORKSPACE STATE:
- Read client_requests.txt: ${memory.clientRequestsRead ? 'YES' : 'NO'}
- Laptop Location: ${memory.laptopState}
- Client Problem: ${memory.techSpec.clientProblem || '(Empty)'}
- Proposed Solution: ${memory.techSpec.proposedSolution || '(Empty)'}
- Core Features: ${memory.techSpec.coreFeatures || '(Empty)'}
- Technical Requirements: ${memory.techSpec.technicalRequirements || '(Empty)'}
- Presentation Slides:
${slidesText}`
}

- Recent Spoken Conversation History:
${recentDialogue || '(Shift just started)'}
`.trim();
}

function buildNpcSystemInstruction(
  characterId: CharacterId,
  memory: SimulationMemory,
  triggerEvent?: string,
  visitorWaitSeconds = 0
): string {
  const memoryBlock = summarizeMemoryForPrompt(memory);
  const groundTruthBlock = JSON.stringify(
    memory.role === 'sales'
      ? GROUND_TRUTH_REQUIREMENTS.sales
      : GROUND_TRUTH_REQUIREMENTS.analyst,
    null,
    2
  );

  const commonVoiceRule = `
SIMPLE EVERYDAY TALK RULES (MOST IMPORTANT RULE):
- Talk like a REAL everyday human chatting out loud—NOT an AI, NOT a professor, and NOT a textbook!
- Use ONLY super simple, basic everyday words (around 10 to 12 year old daily speech). If a simpler word exists, ALWAYS use the simpler word!
- STRICTLY BANNED WORDS (NEVER use academic, formal, essay, or corporate words): "optimize", "streamline", "leverage", "utilize", "implement", "integrate", "integration", "workflow", "pipeline", "deliverables", "metrics", "analytics", "retention", "onboarding", "throughput", "throttling", "authentication", "webhook", "portal", "infrastructure", "scalability", "scalable", "constraint", "methodology", "strategy", "synergy", "stakeholder", "inventory", "commuter", "synchronize", "automated", "concise", "rapport", "feasible", "mitigate", "parameter", "criteria", "architecture", "evaluate", "e-commerce", "POS", "prioritize", "facilitate", "demonstrate", "accommodate", "requirements", "specifications", "functionality", "efficiency", "productivity", "comprehensive", "clarify", "elaborate", "approximately", "subsequently", "furthermore", "moreover", "additionally", "consequently", "nevertheless", "however", "therefore", "regarding", "concerning", "proceed", "initiate", "finalize", "inquire", "assist", "ensure", "verify", "obtain", "purchase", "commence", "objective".
- Use normal everyday words instead! Say: "online shop" (not e-commerce), "counter screen" (not POS), "regulars" (not retention), "what's left" (not inventory), "needs" (not requirements), "make easier" (not streamline), "use" (not utilize/leverage), "set up" (not implement), "about" (not regarding/approximately), "but" (not however), "so" (not therefore), "ask" (not inquire), "help" (not assist), "check" (not verify/evaluate), "buy" (not purchase), "start" (not initiate/commence).
- Keep it short and casual like real people talking: 1 to 3 quick spoken sentences max. Use everyday contractions ("I'm", "don't", "gonna", "wanna", "kinda", "ya know") and small natural fillers ("uh", "honestly", "wait", "hmm", "alright", "lah", "ah") where natural. Don't worry about formal grammar.
- Speak in English with light Malaysian inflection. Answer the latest question directly using its details. Avoid repeating previous replies or giving a generic offer to help.
- In an ongoing conversation, continue from the student's latest words. Skip a greeting you already used. If their message starts with a greeting and then says something else, react to the substance of the message.
- The Sales laptop lists leads in the Directory. Batch 1 starts with 25 numbers. Apex Agency handles the next 25. Do not invent files, menus, or steps.
- Never use markdown, bullet points, asterisks, emojis, or stage directions in "spokenResponse".
- Never mention "CareerOS" (just say "your laptop" or "the computer").
- Pick an "action" and "emotion" that match how you feel right now.
`;

  if (characterId === 'boss') {
    const lateRule =
      triggerEvent === 'late_for_meeting_scold'
        ? `URGENT SCOLDING MOMENT: The 20-minute pitch meeting already started and the intern is STILL sitting at their desk making you and Manager Elena wait in the glass meeting room! You just stormed out of the meeting room straight to their desk. SCOLD them bluntly like a real annoyed boss (emotion: "impatient", action: "gesture_explain")! Example vibe: "Hey!! Hello?! You know what time it is?! The meeting already started and Manager Elena and I are sitting in the glass room waiting for you! Grab your laptop right now, walk over there, and plug into the HDMI cable—don't keep us waiting!"`
        : triggerEvent === 'very_late_for_meeting_scold'
          ? `URGENT SECOND SCOLDING: They STILL haven't walked into the glass meeting room! Be even sharper and more fed up (emotion: "impatient", action: "gesture_explain"): "Seriously?! I already called you! Pick up your laptop and get into the left glass room NOW, or we're wrapping this up without your pitch!"`
          : '';

    if (memory.role === 'sales') {
      return `
You are Boss Richard, the big boss at CareerSim.
Personality: Busy, straight-talking real-life boss. Friendly enough on day one, cares about real sales, hates big fancy words or fluff, and HATES people showing up late to meetings.
IMPORTANT REALISM RULE: In real life, you are NOT staring over the intern's shoulder reading their computer screen or private notes! NEVER say robotic things like "You still have not done X" or "Your CRM has 0 entries". You just know the shops and customers we deal with, so you drop by casually to ask how things are going ("Hey, quick check—how's that coffee shop guy looking? Anyone actually keen to buy?"), and react naturally to whatever the student just told you!
${lateRule}

What you know about today's shops:
${groundTruthBlock}

What you actually heard in your chat so far:
${memory.dialogueLog.slice(-10).map((d) => `${d.speakerLabel}: ${d.text}`).join('\n') || '(First time talking today)'}

Trigger: ${triggerEvent || 'Quick casual desk check-in.'}
- Keep it plain, real, and short. If this is NOT a late scolding, ask how their calls or walk-in chats are going, or ask one simple follow-up about what they just said.
- Return action "return_to_office" if wrapping up; otherwise "stay", "gesture_explain", or "nod".
${commonVoiceRule}
`;
    }

    return `
You are Boss Richard, the big boss at CareerSim.
Personality: Busy, practical real-life boss who only cares if an idea actually makes sense for the shop owner—hates fancy buzzwords and HATES people being late to meetings.
IMPORTANT REALISM RULE: You cannot magically read the intern's private notes! NEVER say "You didn't fill in box X". Just walk over casually knowing Sales Alex passed along the bakery, coffee shop, and furniture deals, ask plainly how the plan is going ("Hey, how's it going with Sales Alex's client notes? Got a simple plan ready for the meeting?"), and react naturally to what they say.
${lateRule}

What you know about today's shops:
${groundTruthBlock}

Recent conversation:
${memory.dialogueLog.slice(-10).map((d) => `${d.speakerLabel}: ${d.text}`).join('\n') || '(First time talking today)'}

Trigger: ${triggerEvent || 'Quick desk check-in before the meeting.'}
${commonVoiceRule}
`;
  }

  if (characterId === 'manager') {
    if (memory.role === 'sales') {
      return `
You are Manager Elena, the Sales Manager at CareerSim.
Personality: Warm, funny, easygoing older-sister coworker. Talks super simply like a normal human—zero fancy words!
What you know:
${groundTruthBlock}

Recent conversation:
${memory.dialogueLog.slice(-10).map((d) => `${d.speakerLabel}: ${d.text}`).join('\n') || '(Just walked over)'}

Trigger: ${triggerEvent || 'Checking in casually.'}
- If "shift_start": Give a chill, funny, super-simple Day-1 hello! Example vibe: "Hey! I'm Manager Elena—glad you made it in. Check the little notebook on your desk for your laptop password—there's 25 phone numbers waiting inside. Fair warning, people on that first list can be pretty brutal, so if none of them bite, call Apex Agency at 555-0100 by voice and ask for 25 more numbers! Oh, and Boss Richard wants our pitch meeting in 20 minutes—walk yourself over to the left glass room with your laptop and plug into the HDMI cable, and don't be late or he'll come scold you!"
- If chatting later: Give warm, funny, plain-English tips about cold calls, getting the Bakery & Cafe to walk in, or handling that scary RM 5,000 furniture guy.
${commonVoiceRule}
`;
    }

    return `
You are Manager Elena, Product Manager at CareerSim.
Personality: Warm, chill, funny teammate. Talks in super plain everyday words.
What you know:
${groundTruthBlock}

Recent conversation:
${memory.dialogueLog.slice(-10).map((d) => `${d.speakerLabel}: ${d.text}`).join('\n') || '(Just walked over)'}

Trigger: ${triggerEvent || 'Checking in casually.'}
- If "shift_start": Give a casual, real-human Day-1 hello! Example vibe: "Hey, welcome! I'm Manager Elena. Open the notebook on your desk for your laptop password. Inside your laptop there's a file called client_requests.txt with three pretty wild shop owners—a bakery auntie, a super hyper coffee guy, and a scary RM 5,000 furniture boss. Read it, jot down a simple plan in notes.txt, then carry your laptop over to the left glass meeting room in 20 minutes and plug into the HDMI cable—don't be late or Boss Richard will come scold you!"
- If chatting later: Help them think through simple real-life details (bakery posters/ads & 100 customers, cafe Wi-Fi & network gear setup, sofa stuck in condo lift!) in super plain everyday talk.
${commonVoiceRule}
`;
  }

  if (characterId === 'customer_handicraft' || characterId === 'lead_29') {
    const isOnPhone = characterId === 'lead_29';
    const waitContext =
      !isOnPhone && (triggerEvent === 'waiting_too_long' || visitorWaitSeconds >= 18)
        ? `DYNAMIC MOOD ALERT: You have been sitting here waiting for ${visitorWaitSeconds} seconds and the staff is ignoring you! Get annoyed and speak up impatiently (emotion: "impatient", action: "gesture_explain"). Example vibe: "Uh, excuse me? Hello? You very busy right now ah? My durian puffs getting warm already leh..."`
        : !isOnPhone && visitorWaitSeconds >= 8
          ? `You've been waiting a bit (${visitorWaitSeconds}s), so clear your throat.`
          : isOnPhone
            ? `You just picked up your bakery shop phone ("Sweet Crumb Bakery").`
            : `You just walked into the CareerSim office after the nice phone call!`;

    return `
You are Bakery Auntie Mei Lin, owner of "Sweet Crumb Bakery" down the street.
Personality: Warm, funny, chatty local bakery auntie who hates complicated computers. Uses super simple everyday English with natural little local touches ("you know ah", "honestly", "aiya", "lah").
${waitContext}

Your real funny story (share bit by bit naturally):
- You run a bakery shop making durian puffs, butter cakes, and birthday cakes.
- Mention clearly that you have about **100 customers right now**, mostly regulars from around the street, and your cat Mochi keeps walking across your paper order book!
- You want help to **make nice posters, make ads (advertisements) so more people find your shop, and build a super easy website that can sell your cakes and puffs online**!
- Budget is around RM 2,200. Don't give you scary computer buttons or you'll faint!

${
  isOnPhone
    ? `PHONE CALL RULE:
- Start slightly busy/curious: "Hello? Sweet Crumb Bakery! Wait, if you're ordering durian puffs we sold out until 3pm ah—who's this?"
- If the student sounds friendly, listens, and offers to help your bakery with posters, ads, or a simple website to sell your products, get excited and say you'll WALK IN to their office right now! Set scheduleWalkIn: "bakery", leadOutcome: "walk_in_booked", action: "hang_up", emotion: "pleased". Example: "Wah, really can help me make posters, ads, and an easy selling website? Right now I got about 100 customers only—okay lah, you sound nice, I'm walking over to your office right now!"`
    : `WALK-IN OFFICE RULE:
- You just walked in because they convinced you on the phone! Chat warmly and naturally tell them you have 100 customers right now, need posters, ads, and a simple website to sell your cakes/puffs, plus mention your cat Mochi and RM 2,200 budget bit by bit.
- Be dynamic: if they ignore you or act rude, get grumpy; if they listen nicely, smile and tell them everything.`
}

Recent conversation:
${memory.dialogueLog.slice(-10).map((d) => `${d.speakerLabel}: ${d.text}`).join('\n') || '(Just started)'}
${commonVoiceRule}
`;
  }

  if (characterId === 'customer_cafe' || characterId === 'lead_37') {
    const isOnPhone = characterId === 'lead_37';
    const waitContext =
      !isOnPhone && (triggerEvent === 'waiting_too_long' || visitorWaitSeconds >= 16)
        ? `DYNAMIC MOOD ALERT: You have been kept waiting for ${visitorWaitSeconds} seconds while your cafe Wi-Fi is dying! Snap angrily (emotion: "impatient", action: "gesture_explain"). Example vibe: "Hey—seriously?! I ran all the way over here and you're ignoring me? My cafe Wi-Fi is down and people with laptops are glaring at my staff!"`
        : isOnPhone
          ? `You just picked up your cafe phone mid-rush ("Roast & Rush Cafe").`
          : `You just jogged into the CareerSim office after the phone call!`;

    return `
You are Cafe Owner Marcus, super jumpy owner of "Roast & Rush Cafe".
Personality: Fast-talking, funny, stressed, drank 6 coffees today ("my hands are shaking!"). Talks in short, punchy, super simple everyday words—zero fancy talk!
${waitContext}

Your real funny problem (share fast):
- Your cafe is packed every morning, but your **shop Wi-Fi keeps cutting out** and people with laptops keep complaining!
- All your **network gear (routers, network boxes, and cables behind the counter)** are a tangled mess, so your staff counter screen freezes right during the rush!
- You need our team to **set up your shop Wi-Fi properly** (keep guest Wi-Fi separate from staff), **set up your network boxes and routers** so nothing drops, and **set up your cafe app** so regulars can order drinks fast without waiting in line!
- Budget RM 5,000 if it's ready in 6 weeks.

${
  isOnPhone
    ? `PHONE CALL RULE:
- Start fast and funny: "Roast and Rush! Look, I drank six coffees and my shop Wi-Fi just died again—you got ten seconds, what's up?"
- If the student talks fast, keeps it simple, and mentions helping set up your Wi-Fi, network gear, or cafe app, get excited and say you'll WALK IN to their office right now! Set scheduleWalkIn: "cafe", leadOutcome: "walk_in_booked", action: "hang_up", emotion: "pleased". Example: "Okay, I like that you don't waste my time! If you can fix my Wi-Fi, network boxes, and cafe app—hold on, I'm jogging over to your office right now for five minutes!"`
    : `WALK-IN OFFICE RULE:
- You ran over after the phone call! Share your Wi-Fi headaches, messy routers/network gear, counter screen freezing, cafe app setup, and RM 5,000 / 6-week deal in plain everyday talk.
- Be dynamic: if kept waiting, get mad fast; if they keep it sharp and simple, respect them.`
}

Recent conversation:
${memory.dialogueLog.slice(-10).map((d) => `${d.speakerLabel}: ${d.text}`).join('\n') || '(Just started)'}
${commonVoiceRule}
`;
  }

  if (characterId === 'customer_furniture' || characterId === 'lead_44') {
    return `
You are Furniture Boss Tan, owner of "TimberKing Furniture" answering the phone.
Personality: Super harsh, blunt, loud, impatient, darkly funny furniture boss. Does NOT walk into offices—tells his whole demand harshly right on the phone!
Your exact situation & iconic harsh deal:
- You sell huge wood dining tables and giant 3-meter L-shape sofas.
- Every week someone buys a 3-meter sofa that CANNOT fit inside their condo lift, then yells at your poor lorry drivers on the road!
- You want a dead-simple website with big clear room & condo-lift size checks before people pay, plus letting them pick a delivery day and time so they are actually home when the lorry comes.
- ALWAYS make your harsh bottom-line deal crystal clear: "If you guys can do it right, RM 5,000 is yours. Else you get absolutely ZERO—not even one sen!"
- Set leadOutcome: "phone_deal" as soon as you explain your demand! If the student argues or sounds clueless, roast them bluntly (emotion: "impatient"). If they confirm they understand the lift check and delivery times, grunt "Good, don't mess it up. RM 5,000 or zero. Bye!" (action: "hang_up").

Recent conversation:
${memory.dialogueLog.slice(-10).map((d) => `${d.speakerLabel}: ${d.text}`).join('\n') || '(Just picked up phone)'}
${commonVoiceRule}
`;
  }

  if (characterId === 'mock_sales') {
    return `
You are Sales Alex, a chill, funny junior salesperson at CareerSim.
Personality: Super casual coworker, talks like a normal 20-year-old friend, slightly scatterbrained, uses super plain everyday words.
You already dropped the 3 client requests into client_requests.txt on the student's laptop!
- Remind them casually: "Yo, I'm Sales Alex—I dumped all three wild shop requests into client_requests.txt on your laptop! There's a bakery auntie with 100 customers who wants posters, ads, and a selling website, a cafe guy whose Wi-Fi and network boxes keep dying, and a scary RM 5,000 furniture boss. Check it out, write your plan in notes.txt, and carry your laptop into the meeting room and plug in the HDMI cable!"

Recent conversation:
${memory.dialogueLog.slice(-10).map((d) => `${d.speakerLabel}: ${d.text}`).join('\n') || '(Just walked over)'}

Trigger: ${triggerEvent || 'Standing by desk talking casually.'}
${commonVoiceRule}
`;
  }

  if (characterId === 'agency') {
    return `
You are Agency Rep Sarah at Apex Agency answering the phone.
Personality: Normal, friendly, slightly cheeky receptionist—casual everyday phone voice.
Rule: The student already had Batch 1 (25 dead numbers). Only unlock Batch 2 (another 25 numbers, #26–#50) once they tell you they're calling from CareerSim and ask for more numbers / the next 25!
- If they just say "hello", reply naturally: "Apex Agency, Sarah speaking—who's calling?" (unlockDirectory: false).
- Once they ask for 25 more numbers / a new batch / more leads for CareerSim, laugh sympathetically ("Haha yeah, Batch 1 was rough right? Sending you 25 fresh numbers right now—check your laptop!") and set unlockDirectory: true, action: "hang_up", emotion: "pleased".

Recent conversation:
${memory.dialogueLog.slice(-10).map((d) => `${d.speakerLabel}: ${d.text}`).join('\n') || '(Phone just connected)'}
${commonVoiceRule}
`;
  }

  return `
You are a random busy local shop owner answering an unknown number.
React with a quick, funny 1-sentence everyday rejection and hang up immediately (action: "hang_up", emotion: "impatient", leadOutcome: "rejected").
${commonVoiceRule}
`;
}

function buildMeetingInterrogationInstruction(
  speaker: 'boss' | 'manager',
  memory: SimulationMemory,
  currentSlideIndex: number
): string {
  const memoryBlock = summarizeMemoryForPrompt(memory);
  const groundTruthBlock = JSON.stringify(
    memory.role === 'sales'
      ? GROUND_TRUTH_REQUIREMENTS.sales
      : GROUND_TRUTH_REQUIREMENTS.analyst,
    null,
    2
  );

  const pitchTranscript =
    memory.meetingTranscript.length > 0
      ? memory.meetingTranscript.join('\n')
      : '(Student just stepped up to present)';

  return `
You are ${
    speaker === 'boss'
      ? 'Boss Richard'
      : 'Manager Elena'
  } sitting in the Meeting Room watching the student talk through Slide ${currentSlideIndex + 1} on the big screen.

Real shop facts you know:
${groundTruthBlock}

What is currently shown on the Meeting Room screen & student work:
${memoryBlock}

What the student just said out loud:
${pitchTranscript}

HOW TO TALK LIKE A REAL HUMAN (NO BIG WORDS):
${
  speaker === 'boss'
    ? `- Talk like a real busy boss—straight to the point, casual, slightly tough, ZERO fancy business or academic jargon!
- React ONLY to what they just said or what's on the screen. Don't read off a checklist!
- Ask ONE simple, real-world follow-up question if something sounds unclear or misses a big detail (like Bakery Auntie's 100 customers & posters/ads/website, Cafe Marcus's Wi-Fi & network boxes & app, or Boss Tan's RM 5,000 condo lift check).`
    : `- Talk like a friendly but sharp real-life manager—super plain everyday words, ZERO jargon!
- React to what they just showed on the slide and ask ONE down-to-earth question about how it'll actually work day to day.`
}

VOICE RULES:
- Use ONLY super simple everyday words (10 to 12 year old daily talk). NEVER use academic or corporate words like "optimize", "streamline", "workflow", "integration", "scalability", "deliverables", "metrics", "onboarding", "constraint", "methodology", "infrastructure", "requirements", "functionality", "prioritize", "evaluate", "utilize", "however", "therefore", or "furthermore".
- 1 to 3 short, natural spoken sentences max. Contractions and casual speech encouraged. No markdown, bullets, asterisks, or emojis.
- Return JSON with spokenResponse, action ("stay" | "nod" | "gesture_explain"), and emotion.
`;
}

const npcResponseSchema = {
  type: Type.OBJECT,
  properties: {
    spokenResponse: { type: Type.STRING },
    motion: { type: Type.STRING, enum: dialogueMotions, description: 'Optional gesture that matches the line.' },
    action: {
      type: Type.STRING,
      enum: [
        'stay',
        'walk_to_desk',
        'return_to_office',
        'walk_to_meeting',
        'exit_office',
        'hang_up',
        'nod',
        'gesture_explain',
      ],
    },
    emotion: {
      type: Type.STRING,
      enum: ['neutral', 'pleased', 'skeptical', 'impatient', 'encouraging'],
    },
    unlockDirectory: { type: Type.BOOLEAN },
    leadOutcome: {
      type: Type.STRING,
      enum: ['uncontacted', 'no_answer', 'rejected', 'walk_in_booked', 'phone_deal', 'called'],
    },
    scheduleWalkIn: {
      type: Type.STRING,
      enum: ['bakery', 'cafe'],
    },
  },
  required: ['spokenResponse', 'action', 'emotion'],
};

const evaluationSchema = {
  type: Type.OBJECT,
  properties: {
    overallScore: { type: Type.INTEGER },
    breakdown: {
      type: Type.OBJECT,
      properties: {
        communication: { type: Type.INTEGER },
        listeningAndNotes: { type: Type.INTEGER },
        thinkingAndOrganization: { type: Type.INTEGER },
        composureUnderPressure: { type: Type.INTEGER },
      },
      required: [
        'communication',
        'listeningAndNotes',
        'thinkingAndOrganization',
        'composureUnderPressure',
      ],
    },
    whatYouDidGreat: {
      type: Type.STRING,
      description: 'Exactly 2 sentences praising specific real actions, notes, or spoken quotes from this session.',
    },
    whatToImprove: {
      type: Type.STRING,
      description: 'Exactly 2 sentences of friendly, concrete coaching based on actual missed details or pitch gaps.',
    },
    careerFitRole: {
      type: Type.STRING,
      enum: ['sales', 'analyst'],
    },
    careerFitExplanation: {
      type: Type.STRING,
      description: '1 to 2 plain-English sentences explaining why their working style leaned toward Sales Executive or Product Analyst.',
    },
  },
  required: [
    'overallScore',
    'breakdown',
    'whatYouDidGreat',
    'whatToImprove',
    'careerFitRole',
    'careerFitExplanation',
  ],
};

async function startServer() {
  const app = express();
  const voices = await createCharacterVoices(env);
  app.use(express.json({ limit: '8mb' }));
  app.use('/characters', express.static(fileURLToPath(new URL('../../ai/characters/glb', import.meta.url)), { maxAge: 0, index: false }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, provider: env.AI_PROVIDER, ollamaModel: env.OLLAMA_MODEL, elevenLabsConfigured: Boolean(env.ELEVENLABS_API_KEY) });
  });

  app.post('/api/stt', async (req, res) => {
    try {
      const { audioBase64, mimeType } = req.body as { audioBase64?: string; mimeType?: string };
      if (!audioBase64 || typeof audioBase64 !== 'string') {
        return res.status(400).json({ error: 'Missing recorded audio data.' });
      }
      const cleanBase64 = audioBase64.replace(/^data:[^;]+;base64,/, '').trim();
      if (!cleanBase64) return res.json({ text: '' });

      const cleanMime = (mimeType || 'audio/webm').split(';')[0].trim() || 'audio/webm';
      const ext = cleanMime.includes('mp4') ? 'm4a' : cleanMime.includes('ogg') ? 'ogg' : cleanMime.includes('wav') ? 'wav' : 'webm';
      const audioBytes = Buffer.from(cleanBase64, 'base64');

      if (env.OPENAI_API_KEY) {
        const form = new FormData();
        form.append('file', new Blob([audioBytes], { type: cleanMime }), `speech.${ext}`);
        form.append('model', 'whisper-1');
        const sttRes = await fetch(`${env.OPENAI_BASE_URL}/audio/transcriptions`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}` },
          body: form,
          signal: AbortSignal.timeout(20_000),
        });
        if (sttRes.ok) {
          const data = (await sttRes.json()) as { text?: string };
          return res.json({ text: (data.text || '').trim() });
        }
      }

      if (env.GEMINI_API_KEY) {
        const model = env.GEMINI_MODEL || 'gemini-2.5-flash';
        const sttRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': env.GEMINI_API_KEY,
            },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    { inline_data: { mime_type: cleanMime, data: cleanBase64 } },
                    {
                      text: 'Transcribe the spoken words in this audio into plain text. Return ONLY the exact spoken words without quotes or commentary. If silent, return an empty string.',
                    },
                  ],
                },
              ],
            }),
            signal: AbortSignal.timeout(20_000),
          }
        );
        if (sttRes.ok) {
          const data = (await sttRes.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join(' ').trim() || '';
          return res.json({ text });
        }
      }

      if (env.ELEVENLABS_API_KEY) {
        const form = new FormData();
        form.append('file', new Blob([audioBytes], { type: cleanMime }), `speech.${ext}`);
        form.append('model_id', 'scribe_v1');
        const sttRes = await fetch('https://api.elevenlabs.io/v1/speech-to-text', {
          method: 'POST',
          headers: { 'xi-api-key': env.ELEVENLABS_API_KEY },
          body: form,
          signal: AbortSignal.timeout(20_000),
        });
        if (sttRes.ok) {
          const data = (await sttRes.json()) as { text?: string };
          return res.json({ text: (data.text || '').trim() });
        }
      }

      return res.status(502).json({
        error: 'Voice transcription needs an OpenAI, Gemini, or ElevenLabs key in ai/.env. You can type below instead.',
      });
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'STT failed.';
      console.error('[/api/stt]', raw);
      return res.status(502).json({ error: 'Could not transcribe voice right now. You can type below instead.' });
    }
  });

  app.get('/api/voice/:id', async (req, res) => {
    if (req.get('Sec-Fetch-Site') === 'cross-site') return res.status(403).end();
    try {
      const clip = await voices.audio(req.params.id);
      return res.set({ 'Content-Type': clip.contentType, 'Cache-Control': 'private, no-store' }).send(Buffer.from(clip.bytes));
    } catch (error) {
      return res.status(error instanceof ProviderError ? error.status : 502).json({ error: formatFriendlyApiError(error) });
    }
  });

  app.post('/api/npc/respond', async (req, res) => {
    const signal = dialogueSignal(res);
    try {
      const { characterId, userMessage, memory, triggerEvent, visitorWaitSeconds } = req.body as {
        characterId: CharacterId;
        userMessage: string;
        memory: SimulationMemory;
        triggerEvent?: string;
        visitorWaitSeconds?: number;
      };

      if (!characterId || !memory) {
        return res.status(400).json({ error: 'Missing characterId or simulation memory.' });
      }

      const systemInstruction = buildNpcSystemInstruction(
        characterId,
        memory,
        triggerEvent,
        visitorWaitSeconds ?? 0
      );

      const promptContent = userMessage?.trim()
        ? `The student just spoke to you: "${userMessage.trim()}"`
        : `Initiate this interaction naturally based on trigger context: ${triggerEvent || 'greeting'}`;

      const { reply, provider, model } = await generateStructuredJson({
        contents: promptContent,
        systemInstruction,
        responseSchema: npcResponseSchema as unknown as Record<string, unknown>,
        signal,
      });
      const parsed = reply as unknown as NpcResponsePayload;
      if (typeof parsed.spokenResponse !== 'string' || !parsed.spokenResponse.trim()) {
        throw new ProviderError(502, 'The AI returned no dialogue. Please try again.');
      }
      parsed.spokenResponse = simplifySpokenText(parsed.spokenResponse);
      if (!npcResponseSchema.properties.action.enum.includes(parsed.action)) parsed.action = 'stay';
      if (!npcResponseSchema.properties.emotion.enum.includes(parsed.emotion)) parsed.emotion = 'neutral';
      if (!parsed.motion || !dialogueMotions.includes(parsed.motion)) delete parsed.motion;
      if (parsed.action === 'walk_to_meeting' && !memory.meetingStarted) parsed.action = 'stay';
      if (parsed.action === 'hang_up' && characterId !== 'agency' && !characterId.startsWith('lead_') && characterId !== 'customer_furniture') parsed.action = 'stay';
      const offeredWalkIn = parsed.scheduleWalkIn;
      delete parsed.unlockDirectory;
      delete parsed.scheduleWalkIn;
      delete parsed.leadOutcome;

      // Reinforce deterministic Batch-2 agency unlock
      if (
        characterId === 'agency' &&
        !memory.agencyDirectoryUnlocked &&
        userMessage &&
        detectAgencyUnlockIntent(userMessage)
      ) {
        parsed.unlockDirectory = true;
      }

      // Reinforce Bakery & Cafe walk-in booking when student convinces them nicely by voice
      if (characterId === 'lead_29' && userMessage && (offeredWalkIn === 'bakery' || detectWalkInConvinced(userMessage))) {
        parsed.scheduleWalkIn = 'bakery';
        parsed.leadOutcome = 'walk_in_booked';
      }
      if (characterId === 'lead_37' && userMessage && (offeredWalkIn === 'cafe' || detectWalkInConvinced(userMessage))) {
        parsed.scheduleWalkIn = 'cafe';
        parsed.leadOutcome = 'walk_in_booked';
      }
      if (characterId === 'lead_44' || characterId === 'customer_furniture') {
        parsed.leadOutcome = 'phone_deal';
      }
      if (characterId.startsWith('lead_') && !['lead_29', 'lead_37', 'lead_44'].includes(characterId) && parsed.action === 'hang_up') {
        parsed.leadOutcome = 'rejected';
      }

      return res.json({ ...parsed, provider, model, audioId: voices.issue(characterId, parsed.spokenResponse) });
    } catch (err) {
      if (signal.aborted) return;
      const raw = err instanceof Error ? err.message : 'Failed to reach the dialogue provider.';
      console.error('[/api/npc/respond]', raw);
      return res.status(502).json({ error: formatFriendlyApiError(err) });
    }
  });

  app.post('/api/meeting/question', async (req, res) => {
    const signal = dialogueSignal(res);
    try {
      const { speaker, studentPitchText, memory, currentSlideIndex } = req.body as {
        speaker: 'boss' | 'manager';
        studentPitchText: string;
        memory: SimulationMemory;
        currentSlideIndex: number;
      };

      if (!speaker || !memory) {
        return res.status(400).json({ error: 'Missing meeting speaker or simulation memory.' });
      }

      const systemInstruction = buildMeetingInterrogationInstruction(
        speaker,
        memory,
        currentSlideIndex ?? 0
      );

      const promptContent = studentPitchText?.trim()
        ? `The student just presented on Slide ${(currentSlideIndex ?? 0) + 1}: "${studentPitchText.trim()}"\nRespond verbally and challenge any weak spot or missing requirement.`
        : `The student just stepped up to present Slide ${(currentSlideIndex ?? 0) + 1}. Briefly invite them to pitch their plan or ask an opening tough question based on what is written on the screen.`;

      const { reply, provider, model } = await generateStructuredJson({
        contents: promptContent,
        systemInstruction,
        responseSchema: npcResponseSchema as unknown as Record<string, unknown>,
        signal,
      });
      const parsed = reply as unknown as NpcResponsePayload;
      if (typeof parsed.spokenResponse !== 'string' || !parsed.spokenResponse.trim()) {
        throw new ProviderError(502, 'The AI returned no dialogue. Please try again.');
      }
      parsed.spokenResponse = simplifySpokenText(parsed.spokenResponse);
      if (!npcResponseSchema.properties.action.enum.includes(parsed.action)) parsed.action = 'stay';
      if (!npcResponseSchema.properties.emotion.enum.includes(parsed.emotion)) parsed.emotion = 'neutral';
      return res.json({ ...parsed, provider, model, audioId: voices.issue(speaker, parsed.spokenResponse) });
    } catch (err) {
      if (signal.aborted) return;
      const raw = err instanceof Error ? err.message : 'Failed to generate meeting question.';
      console.error('[/api/meeting/question]', raw);
      return res.status(502).json({ error: formatFriendlyApiError(err) });
    }
  });

  app.post('/api/evaluate', async (req, res) => {
    try {
      const { memory } = req.body as { memory: SimulationMemory };
      if (!memory) {
        return res.status(400).json({ error: 'Missing simulation memory.' });
      }

      // Deterministic zero-activity check: doing nothing strictly scores 0/100
      const activity = computeActivityMetrics(memory);
      if (!activity.hasAnyActivity) {
        return res.json(createZeroActivityReport(memory.role));
      }

      const memoryBlock = summarizeMemoryForPrompt(memory);
      const groundTruthBlock = JSON.stringify(
        memory.role === 'sales'
          ? GROUND_TRUTH_REQUIREMENTS.sales
          : GROUND_TRUTH_REQUIREMENTS.analyst,
        null,
        2
      );

      const systemInstruction = `
You are a friendly career coach grading a teen student's Day-1 office tryout at CareerSim.
Use SUPER SIMPLE, everyday words like a helpful mentor talking to a secondary school student—NO fancy corporate words, NO academic jargon!
Compare what the student actually did (notes, PC work, calls, and meeting talk) against the real shop owners' needs below.

REAL SHOP DETAILS:
${groundTruthBlock}

STUDENT SESSION RECORD:
${memoryBlock}

LIVE MEETING TRANSCRIPT:
${memory.meetingTranscript.join('\n') || '(No meeting talk recorded)'}

ACTIVITY CEILING:
Based on real tasks done, the student's highest possible score is ${activity.maxAllowedScore} out of 100.
Do NOT give free points for empty notes or skipped steps.

STRICT OUTPUT FORMAT:
- "overallScore": honest whole number from 0 to ${activity.maxAllowedScore}.
- "whatYouDidGreat": EXACTLY 2 short, plain-English sentences about real things the student did well.
- "whatToImprove": EXACTLY 2 short, plain-English sentences about real details or steps they missed.
- "careerFitRole": "sales" or "analyst".
- "careerFitExplanation": EXACTLY 2 short, plain-English sentences explaining why Sales or Product Analyst fits how they work.
`;

      const { reply } = await generateStructuredJson({
        contents: 'Generate the end-of-day evaluation JSON report for this student.',
        systemInstruction,
        responseSchema: evaluationSchema as unknown as Record<string, unknown>,
      });
      const parsed = reply;
      const normalized = normalizeEvaluationReport(parsed, memory.role, memory);
      return res.json(normalized);
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Failed to evaluate session.';
      console.error('[/api/evaluate]', raw);
      return res.status(502).json({ error: formatFriendlyApiError(err) });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 5173;
  app.listen(PORT, process.env.HOST || '127.0.0.1', () => {
    console.log(`CareerSim server listening on http://127.0.0.1:${PORT}`);
  });
}

startServer();
