// Understands what the player says (typed or spoken) — deterministically.
// No AI here: simple keyword patterns, so a run can be replayed and tested and
// the module still works offline. An AI provider can later replace `understand`
// behind the same return shape (see PRODUCTION_SPEC §5.1).

const NUMBER_WORDS = /\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|hundred)\b/;

const P = {
  greet: /\b(hi|hello|hey|morning|afternoon|evening|selamat|assalamualaikum|good day|yo)\b/,
  polite: /\b(please|thank|thanks|sorry|appreciate|auntie|aunty|uncle|sir|madam|encik|puan|kindly)\b/,
  intro: /\b(i'?m|i am|my name|this is|calling from|careersim)\b/,
  rude: /\b(stupid|idiot|shut up|bodoh|dumb|useless|whatever|damn|f+u+c+k\w*|hell no|go away)\b/,
  question: /\?|\b(how|what|why|which|who|when|where|tell me|can you|could you|do you|are you|is it)\b/,

  askBudget: /\b(budget|cost|price|how much|afford|spend|pay|money)\b/,
  askNeed: /\b(problem|issue|need|needs|want|looking for|trouble|headache|struggl\w*|happen\w*|wrong|tell me (more|about)|what do you)\b/,
  askTimeline: /\b(when|deadline|timeline|how (long|soon|fast)|by when|ready by|start date|rush)\b/,
  askDecider: /\b(who (else|decides|makes|will decide|is in charge|signs)|decision|decide\w*|anyone else|partner|your boss|wife|husband|owner)\b/,

  invite: /\b(come|visit|drop by|meet|meeting|walk (in|over)|our office|see you|appointment|pop by|in person)\b/,
  moreNumbers: /\b(numbers?|contacts?|leads?|list|batch|names)\b/,
  wantMore: /\b(more|another|extra|new|fresh|other|25|twenty|send|give|get|need|want|can i|could)\b/,

  bakery: /\b(posters?|ads?|advert\w*|website|web site|online|sell|selling|instagram|facebook|tiktok|social|customers?|orders?|marketing|cakes?|puffs?|shop)\b/,
  cafe: /\b(wi-?fi|wifi|internet|network|router|cables?|app|counter|screen|system|fix|connection)\b/,
  furniture: /\b(lift|sofa|size|measure\w*|room|deliver\w*|slot|booking|check)\b/,

  offer: /\b(starter pack|package|pack|price is|costs?|we charge|offer|rm\s?\d|ringgit|quote)\b/,
  value: /\b(more customers|more orders|worth|value|bring (in|more)|grow|sales|earn|pay (for )?itself|new buyers|reach|return|profit)\b/,
  smaller: /\b(smaller|small package|starter|basic|only (the )?posters?|just (the )?posters?|posters and ads|phase|step by step|start (with|small)|website later)\b/,
  check: /\b(check|ask (my|the|our)|manager|elena|confirm with|get back|let me (see|find|confirm|ask)|find out|my team|our team|my boss)\b/,
  promiseFast: /\b(tomorrow|tonight|today|this week|next week|(1|one|2|two|3|three) weeks?|few days|free|guarantee\w*|definitely|100%|no problem|sure can|can can|confirm can)\b/,
  realistic: /\b((4|four|5|five|6|six|7|seven|8|eight) weeks?|(1|one|2|two) months?)\b/,
  agree: /\b(yes|yeah|yep|can|sure|okay|ok|deal|no problem|done)\b/,
  admit: /\b(yes|yeah|yep|i did|promised|sorry|my bad|i said|told him|admit|honest\w*)\b/,
  deny: /\b(no|nope|didn'?t|did not|never)\b/,
  because: /\b(because|since|so that|budget|ready|already|paid|hot|agreed|deal|serious|cash|fast|deadline)\b/,
  nextStep: /\b(follow ?up|send|quote|proposal|call (him|her|them|back|again)|meet|visit|contract|invoice|tomorrow|next week|whatsapp|email|message)\b/,
  bye: /\b(bye|see you|talk later|have a good|goodbye|that'?s all)\b/,
  feasibility: /\b(tan|lift|sofa|furniture|timber|doable|feasible|how long|can we build|delivery)\b/,
  discount: /\b(discount|approve\w*|%|percent|cheaper|auntie|mei lin|bakery|1,?500)\b/,
  meetingWord: /\b(meeting|pitch|hdmi|glass room)\b/,
  numbersHelp: /\b(numbers?|agency|batch|dead|nobody|no one|list)\b/,
  leadMeilin: /\b(mei ?lin|auntie|aunty|bakery|sweet crumb)\b/,
  leadMarcus: /\b(marcus|cafe|café|roast)\b/,
  leadTan: /\b(tan|furniture|timber ?king|sofa)\b/,
};

/** Read a sentence and return what it contains. Pure. */
export function understand(raw = '') {
  const text = String(raw).trim();
  const t = ' ' + text.toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ') + ' ';
  const has = {};
  for (const [k, re] of Object.entries(P)) has[k] = re.test(t);
  const words = text ? text.split(/\s+/).length : 0;
  const pcts = [...t.matchAll(/(\d{1,3})\s*(%|percent|per cent)/g)].map(m => +m[1]);
  const amounts = [...t.matchAll(/\b(?:rm\s?)?(\d{1,2},?\d{3}|\d{3,4})(?!\s*(%|percent))\b/g)]
    .map(m => +m[1].replace(',', '')).filter(n => n >= 300 && n <= 9999);
  const hasNumbers = /\d/.test(t) || NUMBER_WORDS.test(t);
  return { text, words, has, pcts, amounts, hasNumbers, empty: words === 0 };
}

/** Did they ask about this discovery topic? A topic counts as asked when the
 *  sentence is a question about it (budget, need, timeline, decider). */
export function asked(u, topic) {
  const key = { budget: 'askBudget', need: 'askNeed', timeline: 'askTimeline', decider: 'askDecider' }[topic];
  return !!(u.has[key] && (u.has.question || /\b(your|you)\b/i.test(u.text)));
}
