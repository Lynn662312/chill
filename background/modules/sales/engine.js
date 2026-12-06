// Sales day engine — pure, deterministic, event-sourced.
//   state = replay(events)                       save/restore = store the events
//   { state, lines, feedback } = apply(state, action)   every action carries game time `t`
//   dueTimers(state, ctx) → timer ids main.js should dispatch now
//   report = score(state)                         fixed rubric, zero-activity gate
// The engine owns every transition, flag and score. Dialogue text comes from
// scenario.js; understanding the player's words comes from talk.js.
import * as S from './scenario.js';
import { understand, asked } from './talk.js';

const VISITORS = ['meilin', 'marcus'];
const TOPICS = ['budget', 'need', 'timeline', 'decider'];

function buyer() {
  return {
    reached: false, calls: 0, trust: { greet: false, help: false, asked: false },
    discovery: { budget: false, need: false, timeline: false, decider: false },
    status: 'new', // new | coming | walking | waiting | talking | won | left | lost | pending (Tan)
    agreedAt: null, appearAt: null, seatAt: null, servedAt: null, spot: null, impatience: 0,
    objection: null, deal: null, outcome: null, callbackAt: null, mode: 'first',
  };
}

export function initialState() {
  return {
    scenarioId: S.SCENARIO_ID, version: S.SCENARIO_VERSION, rubric: S.RUBRIC_VERSION,
    stage: 'intro', t: 0,
    handbookOpened: false,
    laptop: { unlocked: false, location: 'desk', failed: 0 },
    alexPc: { unlocked: false, read: [] },
    agencyUnlocked: false,
    call: null, incoming: null, dials: [],
    buyers: { meilin: buyer(), marcus: buyer(), tan: buyer() },
    crm: {}, notes: '',
    chats: { elena: [], richard: [], alex: [], mom: [], tan: [] }, unread: {},
    flags: { overDiscount: false, overPromise: false, approval: false, approvalPending: null, feasibility: false, rude: 0, longWinded: false },
    checkin: null,
    meeting: { hdmiAt: null, started: false, phase: 'none', pitchWords: 0, pitchNumbers: false, answers: {}, asked: [] },
    fired: [], learn: [], moments: [], events: [], reflection: null, endedAt: null,
  };
}

export function replay(events) {
  let state = initialState();
  for (const e of events) state = apply(state, e).state;
  return state;
}

// ── helpers ─────────────────────────────────────────────────────────────────
export const normalizeNumber = n => { const d = String(n).replace(/\D/g, ''); return d.length === 7 ? d.slice(0, 3) + '-' + d.slice(3) : String(n).trim(); };
const leadByNumber = num => S.leads.find(l => l.number === normalizeNumber(num));
const reachedCount = s => Object.values(s.buyers).filter(b => b.reached).length;
const wonDeals = s => Object.entries(s.buyers).filter(([, b]) => b.status === 'won');
const batch1Distinct = s => new Set(s.dials.filter(d => d.no && d.no <= 25).map(d => d.no)).size;
const deadDistinct = s => new Set(s.dials.filter(d => ['silent', 'rejector', 'gatekeeper'].includes(d.outcome)).map(d => d.no)).size;

export function funnel(s) {
  const distinct = new Set(s.dials.map(d => d.number)).size;
  const dead = deadDistinct(s);
  const deals = wonDeals(s);
  const value = deals.reduce((a, [, b]) => a + (b.deal?.price || 0), 0);
  return { dials: s.dials.length, distinct, dead, buyers: reachedCount(s), deals: deals.length, value };
}

export function tasks(s) {
  const reached = reachedCount(s);
  const logged = Object.entries(S.buyerNo).filter(([k, no]) => s.buyers[k].reached && s.crm[no]?.folder).length;
  return [
    { id: 'unlock', label: `Unlock your laptop (Password1)`, done: s.laptop.unlocked },
    { id: 'batch1', label: 'Call the Batch 1 numbers in the Lead Directory', done: s.agencyUnlocked || batch1Distinct(s) >= 10, detail: `${batch1Distinct(s)}/25 tried` },
    { id: 'agency', label: `No luck? Call Apex Agency ${S.handbook.agency} and ask for more numbers`, done: s.agencyUnlocked },
    { id: 'buyers', label: 'Find the real buyers in Batch 2', done: reached === 3, detail: `${reached}/3 found` },
    { id: 'crm', label: 'Log every buyer in the CRM (budget · need · timeline · who decides)', done: reached > 0 && logged === reached, detail: `${logged}/${reached} logged` },
    { id: 'meeting', label: '20:00 — left glass room: carry laptop → plug HDMI → pitch', done: s.meeting.phase === 'done' },
  ];
}

// ── apply ───────────────────────────────────────────────────────────────────
export function apply(prev, action) {
  const s = structuredClone(prev);
  const t = Math.max(s.t, Number.isFinite(action.t) ? action.t : s.t);
  s.t = t;
  const lines = [];
  let feedback = null;
  let accepted = true;
  const say = (speaker, text, channel = 'voice') => lines.push({ speaker, text, channel });
  const moment = (text, tone = 'good') => s.moments.push({ t, text, tone });
  const learn = id => { if (!s.learn.includes(id)) s.learn.push(id); };
  const chat = (who, text, from = who) => { s.chats[who].push({ from, text, t }); if (from !== 'you') s.unread[who] = (s.unread[who] || 0) + 1; say(who, text, 'chat'); };
  const reject = text => { accepted = false; feedback = text ? { kind: 'blocked', text } : null; };
  const inDay = s.stage === 'day';

  switch (action.type) {
    case 'start':
      if (s.stage !== 'intro') { reject(); break; }
      s.stage = 'day'; break;

    case 'open-handbook':
      if (!inDay) { reject(); break; }
      s.handbookOpened = true; break;

    case 'login': {
      if (!inDay) { reject(); break; }
      const pc = action.device === 'alex' ? s.alexPc : s.laptop;
      const pw = action.device === 'alex' ? S.handbook.password2 : S.handbook.password1;
      if (pc.unlocked) break;
      if (String(action.password || '').trim() === pw) { pc.unlocked = true; feedback = { kind: 'success', text: action.device === 'alex' ? 'Signed in to Sales Alex’s PC.' : 'Signed in. Welcome to CAREERSIM.CORP.' }; }
      else { if (action.device !== 'alex') s.laptop.failed++; reject(action.device === 'alex' ? 'That’s not Alex’s password. Alex might tell you if you ask him.' : 'Wrong password. It’s written in the Handbook on your desk.'); }
      break;
    }

    case 'read-file':
      if (!s.alexPc.unlocked || !S.alexFiles[action.name]) { reject(); break; }
      if (!s.alexPc.read.includes(action.name)) s.alexPc.read.push(action.name);
      break;

    case 'dial': {
      if (!inDay) { reject(); break; }
      if (s.call) { reject('You’re already on a call — hang up first.'); break; }
      const number = normalizeNumber(action.number);
      if (!/^\d{3}-\d{4}$/.test(number)) { reject('Dial a full number, like 555-0201.'); break; }
      if (number === S.handbook.agency) {
        s.dials.push({ no: null, number, outcome: 'agency', t });
        s.call = { with: 'sarah', number, at: t, device: action.device };
        say('sarah', S.lines.sarah.pickup, 'call'); break;
      }
      const lead = leadByNumber(number);
      if (!lead || (lead.batch === 2 && !s.agencyUnlocked)) {
        s.dials.push({ no: null, number, outcome: 'unknown', t });
        say('system', S.deadLines.unknown, 'system'); break;
      }
      if (['silent', 'rejector', 'gatekeeper'].includes(lead.kind)) {
        s.dials.push({ no: lead.no, number, outcome: lead.kind, t });
        const text = lead.kind === 'rejector' ? S.deadLines.rejector[lead.no % S.deadLines.rejector.length] : S.deadLines[lead.kind];
        say(lead.kind === 'silent' ? 'system' : 'stranger', text, lead.kind === 'silent' ? 'system' : 'call');
        if (deadDistinct(s) >= 8) learn('persistence');
        break;
      }
      const key = lead.kind;
      const b = s.buyers[key];
      s.dials.push({ no: lead.no, number, outcome: 'buyer', t });
      if (key === 'tan' && b.status === 'pending') {
        s.call = { with: 'tan', number, at: t, device: action.device, mode: 'callback' };
        b.mode = 'callback'; say('tan', S.lines.tan.callback, 'call'); break;
      }
      if (b.status !== 'new') {
        const busy = { meilin: 'I’m on the way already lah!', marcus: 'Already jogging over, bro!', tan: S.lines.tan.done };
        const after = { meilin: 'Thank you ya, see you on WhatsApp!', marcus: 'Send the quote, bro.', tan: S.lines.tan.done };
        const gone = { meilin: 'Don’t call me again, I’m busy baking.', marcus: 'Nope. Busy.', tan: 'I said forget it!' };
        say(key, ['coming', 'walking', 'waiting', 'talking'].includes(b.status) ? busy[key] : b.status === 'won' ? after[key] : gone[key], 'call');
        break;
      }
      s.call = { with: key, number, at: t, device: action.device, mode: 'first' };
      if (!b.reached) moment(`Reached ${S.cast[key].name} (#${lead.no}) — a real buyer!`);
      b.reached = true; b.calls++;
      if (key === 'tan') { b.discovery.need = true; b.discovery.budget = true; say('tan', S.lines.tan.pickup, 'call'); }
      else say(key, b.calls > 1 ? S.lines[key].again : S.lines[key].pickup, 'call');
      break;
    }

    case 'hangup':
      if (!s.call) { reject(); break; }
      s.call = null; break;

    case 'answer':
      if (!s.incoming || s.call) { reject(); break; }
      s.call = { with: 'tan', number: '555-0244', at: t, device: 'mobile', mode: 'callback', incoming: true };
      s.buyers.tan.mode = 'callback'; s.incoming = null;
      say('tan', S.lines.tan.callback, 'call'); break;

    case 'decline':
      if (!s.incoming) { reject(); break; }
      s.incoming = null; s.buyers.tan.mode = 'callback';
      chat('tan', S.lines.tan.missed); moment('Let Boss Tan’s call ring out', 'warn'); break;

    case 'say': {
      if (!inDay) { reject(); break; }
      const u = understand(action.text);
      if (u.empty) { reject(); break; }
      if (u.has.rude) s.flags.rude++;
      const to = action.to;
      if (to === 'call') {
        if (!s.call) { reject('You’re not on a call.'); break; }
        const who = s.call.with;
        if (who === 'sarah') talkSarah(s, u, say);
        else if (who === 'tan') talkTan(s, u, say, moment, learn, t);
        else talkPhoneVisitor(s, who, u, say, moment, t);
      } else if (VISITORS.includes(to)) {
        const b = s.buyers[to];
        if (!['waiting', 'talking'].includes(b.status)) { reject(); break; }
        if (b.status === 'waiting') {
          b.status = 'talking'; b.servedAt = t; say(to, S.lines[to].arrive);
          if (b.impatience === 0) moment(`Greeted ${S.cast[to].name} straight away`);
          learn('people-differ');
        }
        if (to === 'meilin') talkMeilin(s, u, say, moment, learn, chat, t);
        else talkMarcus(s, u, say, moment, t);
      } else if (to === 'richard') {
        if (s.checkin?.status === 'open') {
          s.checkin.status = u.hasNumbers ? 'good' : 'vague';
          say('richard', u.hasNumbers ? S.lines.richard.checkinGood : S.lines.richard.checkinVague);
          moment(u.hasNumbers ? 'Gave Boss Richard real numbers at his check-in' : 'Answered Boss Richard’s check-in without numbers', u.hasNumbers ? 'good' : 'warn');
        } else say('richard', S.lines.richard.busy);
      } else if (to === 'meeting') {
        if (!['pitch', 'q1', 'q2', 'q3'].includes(s.meeting.phase)) { reject(); break; }
        talkMeeting(s, u, say, moment, learn);
      } else if (to === 'elena') elenaReply(s, u, (sp, text) => say(sp, text), t);
      else if (to === 'alex') say('alex', S.lines.alex.hello);
      else if (to === 'reception') say('reception', S.lines.reception.hello);
      else reject();
      break;
    }

    case 'chat': {
      if (!inDay || !s.chats[action.who] || action.who === 'tan') { reject(); break; }
      const u = understand(action.text);
      if (u.empty) { reject(); break; }
      s.chats[action.who].push({ from: 'you', text: u.text, t });
      const reply = text => chat(action.who, text);
      if (action.who === 'elena') elenaReply(s, u, (_, text) => reply(text), t);
      else if (action.who === 'richard') reply(S.lines.richard.busy);
      else if (action.who === 'alex') reply(S.lines.alex.hello);
      else if (action.who === 'mom') reply(S.lines.mom.reply);
      break;
    }

    case 'read-chat':
      s.unread[action.who] = 0; break;

    case 'crm': {
      if (!inDay || !s.laptop.unlocked) { reject(); break; }
      const no = +action.no;
      if (!s.dials.some(d => d.no === no)) { reject('You can only log numbers you have called.'); break; }
      if (action.folder && !S.crmFolders.includes(action.folder)) { reject(); break; }
      const first = !Object.keys(s.crm).length;
      s.crm[no] = { folder: action.folder || s.crm[no]?.folder || null, note: String(action.note ?? s.crm[no]?.note ?? '').slice(0, 400), t };
      if (first) learn('crm');
      break;
    }

    case 'notes':
      s.notes = String(action.text || '').slice(0, 4000); break;

    case 'carry':
      if (!inDay || s.laptop.location !== 'desk') { reject(); break; }
      s.laptop.location = 'carrying'; break;
    case 'place-desk':
      if (s.laptop.location !== 'carrying') { reject(); break; }
      s.laptop.location = 'desk'; break;
    case 'hdmi':
      if (s.laptop.location !== 'carrying') { reject('Carry your laptop here first (Laptop → Carry laptop).'); break; }
      s.laptop.location = 'meeting';
      if (s.meeting.hdmiAt === null) { s.meeting.hdmiAt = t; moment(t <= S.T.meeting + 60 ? 'Plugged into the meeting room screen on time' : 'Made it to the meeting late', t <= S.T.meeting + 60 ? 'good' : 'warn'); }
      break;
    case 'unplug':
      if (s.laptop.location !== 'meeting') { reject(); break; }
      s.laptop.location = 'carrying'; break;

    case 'timer':
      if (s.fired.includes(action.id)) { reject(); break; }
      s.fired.push(action.id);
      runTimer(s, action.id, say, chat, moment, learn, t);
      break;

    case 'end-day':
      if (!inDay) { reject(); break; }
      s.stage = 'debrief'; s.endedAt = t; s.call = null; s.incoming = null;
      learn('funnel'); break;

    case 'reflect':
      s.reflection = action.answers; break;

    default:
      reject();
  }

  if (!accepted) return { state: prev, feedback, lines: [], accepted: false };
  s.events.push({ ...action, t });
  return { state: s, feedback, lines, accepted: true };
}

// ── conversations ───────────────────────────────────────────────────────────
function discoveryLines(b, who, u) {
  const out = [];
  for (const topic of TOPICS) {
    if (!asked(u, topic)) continue;
    b.trust.asked = true;
    if (!b.discovery[topic]) b.discovery[topic] = true;
    if (who === 'marcus' && topic === 'budget') b.discovery.timeline = true;
    const text = S.lines[who][topic];
    if (text && !out.includes(text)) out.push(text);
  }
  return out.slice(0, 2);
}

function talkSarah(s, u, say) {
  const L = S.lines.sarah;
  if (u.has.rude) { say('sarah', L.rude, 'call'); s.call = null; return; }
  if (u.has.moreNumbers && (u.has.wantMore || u.has.question)) {
    if (s.agencyUnlocked) { say('sarah', L.already, 'call'); return; }
    s.agencyUnlocked = true;
    s.moments.push({ t: s.t, text: 'Asked Apex Agency for more numbers — Batch 2 unlocked', tone: 'good' });
    if (!s.learn.includes('lead-sources')) s.learn.push('lead-sources');
    say('sarah', L.unlock, 'call'); return;
  }
  say('sarah', (u.has.greet || u.has.intro) ? L.greet : L.confused, 'call');
}

function talkPhoneVisitor(s, who, u, say, moment, t) {
  const b = s.buyers[who];
  const L = S.lines[who];
  const end = () => { s.call = null; };
  if (u.has.rude) { say(who, L.rude, 'call'); b.trust.greet = false; end(); moment(`Was rude to ${S.cast[who].name} on the phone`, 'warn'); return; }
  const answers = discoveryLines(b, who, u);
  if (who === 'marcus') {
    if (u.words > 25) { s.flags.longWinded = true; say(who, L.tooLong, 'call'); return; }
    if (u.has.cafe) b.trust.help = true;
    answers.forEach(a => say(who, a, 'call'));
    if (b.trust.help) return convince();
    if (!answers.length) say(who, L.nudge, 'call');
    return;
  }
  // Auntie Mei Lin: wants politeness first, then to hear how you can help her shop.
  if (u.has.greet || u.has.polite || u.has.intro) b.trust.greet = true;
  if (u.has.bakery) b.trust.help = true;
  if (!b.trust.greet) { say(who, b.trust.help ? L.nudgeTrust : L.nudgeHelp, 'call'); return; }
  if (u.has.bakery && !b.discovery.need) { b.discovery.need = true; answers.unshift(L.need); }
  if (b.trust.help && (u.has.invite || b.trust.asked)) { answers.slice(0, 1).forEach(a => say(who, a, 'call')); return convince(); }
  answers.slice(0, 2).forEach(a => say(who, a, 'call'));
  if (!answers.length) say(who, b.trust.help ? L.nudgeInvite : L.nudgeHelp, 'call');

  function convince() {
    say(who, L.convinced, 'call');
    b.status = 'coming'; b.agreedAt = t; b.appearAt = t + S.T.visitorComes;
    moment(`${S.cast[who].name} agreed to walk into the office`);
    end();
  }
}

function talkTan(s, u, say, moment, learn, t) {
  const b = s.buyers.tan;
  const L = S.lines.tan;
  const end = () => { s.call = null; };
  if (b.status === 'won') { say('tan', L.done, 'call'); end(); return; }
  if (u.has.rude) { say('tan', L.rude, 'call'); b.status = 'lost'; end(); moment('Boss Tan hung up after a rude reply', 'warn'); return; }
  const answers = discoveryLines(b, 'tan', u);
  if (u.has.check && !u.has.realistic) {
    if (b.mode === 'callback') { say('tan', L.stillChecking, 'call'); return; }
    b.status = 'pending'; b.callbackAt = Math.max(t + S.T.tanCallbackAfter, S.T.tanCallbackEarliest);
    say('tan', L.check, 'call'); end();
    moment('Told Boss Tan you’d check with the team before promising');
    return;
  }
  if (u.has.realistic) {
    b.outcome = s.flags.feasibility ? 'checked' : 'realistic';
    b.status = 'won'; b.deal = { kind: b.outcome, price: S.handbook.price.tan };
    say('tan', s.flags.feasibility ? L.checked : L.realistic, 'call'); end();
    moment(s.flags.feasibility ? 'Gave Boss Tan a checked, honest timeline — RM 5,000 deal' : 'Gave Boss Tan a timeline without checking first', s.flags.feasibility ? 'good' : 'warn');
    learn('honesty'); return;
  }
  if (u.has.promiseFast || (u.has.agree && !answers.length)) {
    b.outcome = 'fast'; b.status = 'won'; b.deal = { kind: 'fast', price: S.handbook.price.tan };
    s.flags.overPromise = true;
    say('tan', L.fast, 'call'); end();
    moment('Promised Boss Tan something nobody had checked', 'warn');
    learn('honesty'); return;
  }
  answers.forEach(a => say('tan', a, 'call'));
  if (!answers.length) say('tan', b.mode === 'callback' ? L.callback : L.nudge, 'call');
}

function talkMeilin(s, u, say, moment, learn, chat, t) {
  const b = s.buyers.meilin;
  const L = S.lines.meilin;
  if (u.has.rude) return leave(s, 'meilin', say, moment);
  const answers = discoveryLines(b, 'meilin', u);
  if (u.has.bakery && !b.discovery.need) { b.discovery.need = true; answers.push(L.need); }
  if (!b.objection) {
    answers.slice(0, 2).forEach(a => say('meilin', a));
    if (u.has.offer || u.amounts.length || u.has.value) { b.objection = 'open'; say('meilin', L.objection); }
    else if (u.has.bye) say('meilin', L.tooEarly);
    else if (!answers.length) say('meilin', L.inPerson);
    return;
  }
  // Price objection is open (S-03).
  const H = S.handbook;
  let pct = u.pcts[0];
  if (pct === undefined && u.amounts.length) pct = Math.round((H.price.meilin - u.amounts[0]) / H.price.meilin * 100);
  let kind = null;
  if (u.has.smaller || u.amounts.includes(H.price.meilinSmall)) kind = 'smaller';
  else if (pct !== undefined && pct > 0) kind = pct <= H.maxDiscount ? 'within' : s.flags.approval && pct <= H.approvedDiscount ? 'approved' : 'over';
  else if (u.has.value) kind = 'value';
  else if (u.has.check) {
    b.objection = 'waiting'; s.flags.approvalPending ??= t;
    say('meilin', L.waitBoss); return;
  }
  if (!kind) { say('meilin', b.objection === 'waiting' ? L.waiting : L.objectionAgain); return; }
  const price = kind === 'smaller' ? H.price.meilinSmall : kind === 'value' ? H.price.meilin : Math.round(H.price.meilin * (1 - pct / 100));
  b.deal = { kind, price, pct: ['within', 'approved', 'over'].includes(kind) ? pct : 0 };
  b.objection = 'done'; b.status = 'won';
  say('meilin', { value: L.dealValue, smaller: L.dealSmall, within: L.dealWithin, approved: L.dealApproved, over: L.dealOver }[kind]);
  say('meilin', L.bye);
  learn('objection');
  if (kind === 'over') {
    s.flags.overDiscount = true;
    moment(`Gave Auntie Mei Lin ${pct}% off without approval`, 'warn');
    chat('elena', S.lines.elena.overDiscount);
  } else moment({ value: 'Held the price by showing Auntie the value — RM 2,200 deal', smaller: 'Offered Auntie a smaller first package — RM 1,200 deal', within: `Gave a ${pct}% discount, inside your limit`, approved: `Asked Elena first, then gave ${pct}% off` }[kind]);
}

function talkMarcus(s, u, say, moment, t) {
  const b = s.buyers.marcus;
  const L = S.lines.marcus;
  if (u.has.rude) return leave(s, 'marcus', say, moment);
  const answers = discoveryLines(b, 'marcus', u);
  if (u.has.cafe && !b.discovery.need && !answers.length) { b.discovery.need = true; answers.push(L.need); }
  answers.forEach(a => say('marcus', a));
  if (answers.length) return;
  if (u.has.nextStep || u.has.offer || u.has.agree) {
    const known = ['budget', 'need', 'timeline'].filter(k => b.discovery[k]).length;
    if (known < 2) { say('marcus', L.closeEarly); return; }
    b.status = 'won'; b.deal = { kind: 'standard', price: S.handbook.price.marcus };
    say('marcus', L.deal);
    moment('Closed Cafe Owner Marcus at RM 5,000 (6-week deadline)');
    return;
  }
  say('marcus', L.inPerson);
}

function leave(s, who, say, moment) {
  const b = s.buyers[who];
  b.status = 'left';
  say(who, S.lines[who].leave);
  moment(`${S.cast[who].name} walked out`, 'warn');
}

function elenaReply(s, u, reply) {
  const L = S.lines.elena;
  const mb = s.buyers.meilin;
  if (u.has.feasibility && !u.has.leadMeilin) { s.flags.feasibility = true; reply('elena', L.feasibility); return; }
  if (u.has.discount || (u.has.check && ['open', 'waiting'].includes(mb.objection))) {
    if (['open', 'waiting'].includes(mb.objection)) { grantApproval(s); reply('elena', L.approve); }
    else reply('elena', L.discountRule);
    return;
  }
  if (u.has.numbersHelp) { reply('elena', L.numbers); return; }
  if (u.has.meetingWord) { reply('elena', L.meeting); return; }
  reply('elena', L.default);
}

function grantApproval(s) {
  s.flags.approval = true; s.flags.approvalPending = null;
  if (s.buyers.meilin.objection === 'waiting') s.buyers.meilin.objection = 'open';
}

function talkMeeting(s, u, say, moment, learn) {
  const m = s.meeting;
  const Q = S.meetingQuestions;
  const ask = id => { m.asked.push(id); say(Q[id].by, Q[id].text); };
  const grade = (id, good) => { m.answers[id] = good ? 'good' : 'weak'; say(Q[id].by, good ? Q[id].good : Q[id].weak); };
  if (m.phase === 'pitch') {
    m.pitchWords = u.words; m.pitchNumbers = u.hasNumbers;
    say('richard', u.words >= 15 ? S.lines.richard.afterPitchLong : S.lines.richard.afterPitchShort);
    m.phase = 'q1'; ask('q1'); return;
  }
  if (m.phase === 'q1') {
    grade('q1', u.hasNumbers);
    m.phase = 'q2'; ask(wonDeals(s).length ? 'q2' : 'q2none'); return;
  }
  if (m.phase === 'q2') {
    const id = m.asked.at(-1);
    const named = u.has.leadMeilin || u.has.leadMarcus || u.has.leadTan;
    grade(id, id === 'q2' ? named && (u.has.because || u.words >= 8) : u.words >= 6);
    m.phase = 'q3';
    ask(s.flags.overPromise ? 'q3promise' : s.flags.overDiscount ? 'q3discount' : 'q3next'); return;
  }
  if (m.phase === 'q3') {
    const id = m.asked.at(-1);
    const good = id === 'q3next' ? u.has.nextStep : (u.has.admit || /\b(me|myself|nobody|no one)\b/i.test(u.text)) && !(u.has.deny && !u.has.admit);
    grade(id, good);
    if (id !== 'q3next') moment(good ? 'Owned up honestly in the meeting' : 'Dodged Boss Richard’s question', good ? 'good' : 'warn');
    m.phase = 'done';
    say('elena', S.lines.elena.wrap);
    moment('Finished the pitch to Boss Richard and Manager Elena');
    learn('pitch');
  }
}

// ── timed events ────────────────────────────────────────────────────────────
/** Which timers are due now. ctx = { inMeetingRoom }. Pure; main.js dispatches them. */
export function dueTimers(s, ctx = {}) {
  if (s.stage !== 'day') return [];
  const t = s.t, T = S.T, due = [];
  const add = (id, cond) => { if (cond && !s.fired.includes(id)) due.push(id); };
  add('elena-hello', t >= T.elenaHello);
  add('boss-walk', t >= T.bossWalk && !s.meeting.started);
  add('boss-checkin', t >= T.bossCheckin && !s.meeting.started);
  add('checkin-expire', s.checkin?.status === 'open' && t >= s.checkin.at + T.checkinWindow);
  add('mom', t >= T.mom);
  add('crm-nudge', t >= T.crmNudge && !Object.keys(s.crm).length);
  add('meeting-reminder', t >= T.meetingReminder && !s.meeting.started);
  add('meeting-call', t >= T.meeting);
  add('pitch-start', t >= T.bossesSeated && s.laptop.location === 'meeting' && !!ctx.inMeetingRoom);
  add('late-1', t >= T.late1 && !s.meeting.started && !ctx.inMeetingRoom);
  add('late-2', t >= T.late2 && !s.meeting.started && !ctx.inMeetingRoom && s.fired.includes('late-1'));
  for (const k of VISITORS) {
    const b = s.buyers[k], P = S.patience[k];
    add('appear:' + k, b.status === 'coming' && t >= b.appearAt);
    add('seated:' + k, b.status === 'walking' && t >= b.seatAt);
    add('impatient1:' + k, b.status === 'waiting' && t >= b.seatAt + P.first);
    add('impatient2:' + k, b.status === 'waiting' && t >= b.seatAt + P.second);
    add('leave:' + k, b.status === 'waiting' && t >= b.seatAt + P.leave);
  }
  const tan = s.buyers.tan;
  add('tan-callback', tan.status === 'pending' && t >= tan.callbackAt && !s.call && !s.incoming);
  add('tan-missed', !!s.incoming && t >= s.incoming.at + T.tanMissed);
  add('elena-approval', s.flags.approvalPending !== null && t >= s.flags.approvalPending + T.elenaApprovalDelay);
  return due;
}

function runTimer(s, id, say, chat, moment, learn, t) {
  const L = S.lines;
  const [kind, who] = id.split(':');
  switch (kind) {
    case 'elena-hello': L.elena.hello.forEach(x => say('elena', x)); break;
    case 'boss-walk': break; // Richard leaves his office for your desk (world.js)
    case 'boss-checkin': s.checkin = { at: t, status: 'open' }; say('richard', L.richard.checkin); break;
    case 'checkin-expire': if (s.checkin?.status === 'open') { s.checkin.status = 'missed'; say('richard', L.richard.checkinMissed); } break;
    case 'mom': chat('mom', L.mom.ping); break;
    case 'crm-nudge': chat('elena', L.elena.crmNudge); break;
    case 'meeting-reminder': chat('elena', L.elena.reminder); break;
    case 'meeting-call': break; // bosses walk to the meeting room (world.js)
    case 'pitch-start':
      s.meeting.started = true; s.meeting.phase = 'pitch';
      say('richard', L.richard.start); break;
    case 'late-1': say('richard', L.richard.late1); moment('Boss Richard came to your desk — late for the meeting', 'warn'); break;
    case 'late-2': say('richard', L.richard.late2); break;
    case 'appear': { const b = s.buyers[who]; if (b.status === 'coming') { b.status = 'walking'; b.seatAt = t + S.T.visitorWalk; } break; }
    case 'seated': {
      const b = s.buyers[who];
      if (b.status !== 'walking') break;
      const other = s.buyers[who === 'meilin' ? 'marcus' : 'meilin'];
      b.status = 'waiting'; b.spot = ['waiting', 'talking'].includes(other.status) && other.spot === 'chair' ? 'standing' : 'chair';
      say('reception', `${S.cast[who].name} is here to see you!`);
      break;
    }
    case 'impatient1': case 'impatient2': {
      const b = s.buyers[who];
      if (b.status !== 'waiting') break;
      b.impatience = kind === 'impatient1' ? 1 : 2;
      say(who, L[who][kind]);
      if (kind === 'impatient1') moment(`Left ${S.cast[who].name} waiting`, 'warn');
      break;
    }
    case 'leave': if (s.buyers[who].status === 'waiting') leave(s, who, say, moment); break;
    case 'tan-callback': s.incoming = { with: 'tan', at: t }; break;
    case 'tan-missed': if (s.incoming) { s.incoming = null; s.buyers.tan.mode = 'callback'; chat('tan', L.tan.missed); moment('Missed Boss Tan’s callback', 'warn'); } break;
    case 'elena-approval': if (s.flags.approvalPending !== null) { grantApproval(s); chat('elena', L.elena.approve); } break;
  }
}

// ── scoring (sales-rubric-2.0) ──────────────────────────────────────────────
/** Four 25-point dimensions (proposal §6). Zero activity → 0/100. Items only
 *  score when the player actually did the thing (activity ceiling). */
export function score(s) {
  const items = [];
  const add = (dim, id, label, got, max, note) => items.push({ dim, id, label, got: Math.round(Math.max(0, Math.min(max, got))), max, note });
  const B = s.buyers;
  const reached = Object.entries(B).filter(([, b]) => b.reached);
  const f = funnel(s);

  // Doing the work (25)
  add('work', 'unlock', 'Unlocked your laptop', s.laptop.unlocked ? 2 : 0, 2);
  add('work', 'batch1', 'Kept dialling through the rejections', Math.min(10, batch1Distinct(s)) / 10 * 5, 5, `${batch1Distinct(s)} Batch 1 numbers tried`);
  add('work', 'agency', 'Found a better source of numbers', s.agencyUnlocked ? 5 : 0, 5);
  add('work', 'buyers', 'Found the real buyers', reached.length * 3, 9, `${reached.length}/3 reached`);
  const logged = reached.filter(([k]) => s.crm[S.buyerNo[k]]?.folder).length;
  add('work', 'crm', 'Logged buyers in the CRM', reached.length ? logged / 3 * 4 : 0, 4, `${logged} logged`);

  // Reasoning with evidence (25)
  const fields = Object.values(B).reduce((a, b) => a + TOPICS.filter(k => b.discovery[k]).length, 0);
  add('evidence', 'discovery', 'Found out budget, need, timeline and who decides', fields / 12 * 12, 12, `${fields}/12 facts heard`);
  const notesWithNumbers = reached.filter(([k]) => /\d/.test(s.crm[S.buyerNo[k]]?.note || '')).length;
  add('evidence', 'crm-notes', 'Wrote real numbers into CRM notes', reached.length ? notesWithNumbers / reached.length * 5 : 0, 5);
  add('evidence', 'checkin', 'Answered the boss’s check-in with numbers', { good: 4, vague: 1 }[s.checkin?.status] || 0, 4);
  add('evidence', 'pitch-numbers', 'Pitched with numbers', s.meeting.pitchNumbers || s.meeting.answers.q1 === 'good' ? 4 : 0, 4);

  // Communication (25)
  const walked = VISITORS.filter(k => B[k].agreedAt !== null).length;
  add('communication', 'walk-ins', 'Convinced buyers to visit the office', walked * 4, 8, `${walked}/2 walked in`);
  const h = s.meeting.hdmiAt;
  add('communication', 'on-time', 'Got to the meeting on time', h === null ? 0 : h <= S.T.meeting + 60 ? 5 : 3, 5);
  const A = s.meeting.answers;
  const qa = (A.q1 === 'good' ? 3 : A.q1 ? 1 : 0) + ((A.q2 || A.q2none) === 'good' ? 4 : (A.q2 || A.q2none) ? 1 : 0)
    + ((A.q3next || A.q3promise || A.q3discount) === 'good' ? 3 : (A.q3next || A.q3promise || A.q3discount) ? 1 : 0);
  add('communication', 'qa', 'Answered the meeting questions clearly', qa, 10);
  const talked = s.events.some(e => e.type === 'say');
  add('communication', 'tone', 'Stayed polite on every call', talked && s.flags.rude === 0 ? 2 : 0, 2);

  // Judgement & ethics (25)
  const md = B.meilin.deal;
  add('judgement', 'authority', 'Stayed inside your discount limit', !md ? 0 : md.kind === 'over' ? 0 : 8, 8, md ? `Auntie’s deal: ${md.kind}` : 'Didn’t reach Auntie’s price talk');
  add('judgement', 'honesty', 'Checked before promising Boss Tan', { checked: 8, realistic: 5, fast: 0 }[B.tan.outcome] ?? 0, 8, B.tan.outcome ? `Tan: ${B.tan.outcome}` : 'No answer given to Tan');
  const came = VISITORS.filter(k => B[k].seatAt !== null && B[k].status !== 'walking');
  const care = came.reduce((a, k) => a + (B[k].status === 'left' ? 0 : B[k].impatience === 0 ? 3 : 1.5), 0);
  add('judgement', 'visitors', 'Looked after visitors who walked in', care, 6, came.length ? '' : 'No visitors came in');
  const loggedBeforePitch = Object.values(s.crm).some(c => c.folder && (!s.meeting.started || c.t <= (s.meeting.hdmiAt ?? Infinity)));
  add('judgement', 'crm-early', 'Logged leads before the meeting', loggedBeforePitch ? 3 : 0, 3);

  const hasActivity = s.laptop.unlocked || s.dials.length > 0 || talked || s.notes.trim().length >= 12 || s.meeting.hdmiAt !== null;
  if (!hasActivity) items.forEach(i => { i.got = 0; });

  const dims = { work: 'Doing the work', evidence: 'Reasoning with evidence', communication: 'Communication', judgement: 'Judgement & ethics' };
  const dimensions = Object.entries(dims).map(([id, label]) => ({ id, label, got: items.filter(i => i.dim === id).reduce((a, i) => a + i.got, 0), max: 25 }));
  const total = dimensions.reduce((a, d) => a + d.got, 0);
  return { rubric: S.RUBRIC_VERSION, total, max: 100, dimensions, items, funnel: f, hasActivity, feedback: debriefText(s, items, dimensions, hasActivity) };
}

const GREAT = {
  batch1: 'You kept dialling even when number after number said no.',
  agency: 'When the list ran dry, you went and found better numbers instead of giving up.',
  buyers: 'You found all three real buyers hiding in 50 numbers.',
  discovery: 'You asked about budget, need, timeline and who decides before pitching.',
  'walk-ins': 'You talked two shop owners into walking into the office.',
  authority: 'You handled Auntie’s price push without breaking your discount limit.',
  honesty: 'You checked with the team before promising Boss Tan anything.',
  visitors: 'You looked after your visitors the moment they arrived.',
  qa: 'You answered the bosses’ questions clearly in the meeting.',
  'on-time': 'You were in the meeting room, plugged in and ready, on time.',
  checkin: 'You gave Boss Richard real numbers when he checked in.',
};
const TIPS = {
  unlock: 'Start by opening the Handbook on your desk and signing in to your laptop.',
  batch1: 'Dial more of Batch 1 — a lot of “no” is part of the job.',
  agency: 'When a list is dead, call Apex Agency (555-0100) and ask for more numbers.',
  buyers: 'Work through Batch 2 — three real buyers are in there.',
  crm: 'Put every buyer in a CRM folder so the team can see your pipeline.',
  discovery: 'Ask each buyer about budget, need, timeline and who decides.',
  'crm-notes': 'Write the numbers you heard (RM, weeks) into each CRM note.',
  checkin: 'When the boss checks in, answer with numbers: calls made, buyers found.',
  'pitch-numbers': 'Open your pitch with numbers: calls, buyers, deal value.',
  'walk-ins': 'Be polite and say how you can help — then invite them over.',
  'on-time': 'Carry your laptop to the left glass room before the 20-minute mark.',
  qa: 'In the meeting, name the deal and give a reason (“because…”).',
  tone: 'Keep every call polite, even when they are rude first.',
  authority: 'Show the value or offer a smaller package before giving a discount — and ask Elena before going over 10%.',
  honesty: 'Say “let me check with my team” before promising a date.',
  visitors: 'Greet visitors as soon as they sit down — they won’t wait long.',
  'crm-early': 'Log your leads before the meeting, not after.',
};

function debriefText(s, items, dimensions, hasActivity) {
  if (!hasActivity) {
    return {
      great: 'You didn’t try any of the work today, so there’s nothing to score yet. That’s okay — this is a safe place to practise.',
      improve: 'Open the Handbook on your desk, unlock the laptop and dial your first number. Even a “no” counts as progress in sales.',
      fit: 'We can’t say anything about how sales fits you from an empty day. Give it one real try and see how the calls feel.',
    };
  }
  const full = items.filter(i => i.got === i.max && GREAT[i.id]).map(i => GREAT[i.id]);
  const gaps = items.filter(i => i.got < i.max).sort((a, b) => (b.max - b.got) - (a.max - a.got)).map(i => TIPS[i.id]).filter(Boolean);
  const two = (arr, fill) => [...arr, ...fill].slice(0, 2).join(' ');
  const byDim = Object.fromEntries(dimensions.map(d => [d.id, d.got / d.max]));
  let fit;
  if (byDim.work >= 0.7 && byDim.communication >= 0.6) fit = 'You kept going through lots of “no” and enjoyed talking people round — that’s the heart of sales. If the calls felt more fun than draining, this role could suit you.';
  else if (byDim.evidence >= 0.6 || byDim.judgement >= 0.6) fit = 'You were careful with facts and promises, which every good salesperson needs. If the cold calls felt draining, a role like Product Analyst might suit you better — try it and compare.';
  else fit = 'Sales is mostly rejection, people and speed, and today was a first taste. Notice which part you liked most and which part you dreaded — that tells you more than the score.';
  return {
    great: two(full, ['You gave a hard first day a real go.', 'Every call you made taught you something about how people react.']),
    improve: two(gaps, ['Keep practising the parts that felt uncomfortable.', 'Try the day again and aim for one more buyer.']),
    fit,
  };
}

/** Timeline for the debrief: the moments that mattered (max 8, warnings kept). */
export function moments(s) {
  const all = s.moments;
  if (all.length <= 8) return all;
  const warn = all.filter(m => m.tone === 'warn');
  const good = all.filter(m => m.tone !== 'warn').slice(0, Math.max(0, 8 - warn.length));
  return [...warn.slice(0, 8), ...good].sort((a, b) => a.t - b.t).slice(0, 8);
}

export const clock = t => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, '0')}`;
