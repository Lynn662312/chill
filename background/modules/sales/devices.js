// The player's tools (storyboard §2): Handbook, work laptop (sign-in, Lead
// Directory, CRM, Notepad, Teams, Slides, Carry laptop), Sales Alex's PC, the
// desk phone with a manual keypad, and the Android phone (dialler, chats,
// notes, meeting clock, incoming calls). Each panel only sends actions; the
// engine decides what they mean. `update()` refreshes the open panel in place
// without stealing focus from what you are typing.
import * as S from './scenario.js';
import { tasks, funnel, clock } from './engine.js';
import { h, avatar, speakerInfo } from './ui.js';

const OUTCOME = { silent: 'No answer', rejector: 'Rejected', gatekeeper: 'Call back after 3pm', buyer: '★ Real buyer', unknown: 'Not in service', agency: 'Agency' };
const BUYER_OF = Object.fromEntries(Object.entries(S.buyerNo).map(([k, no]) => [no, k]));
const TOPIC_LABEL = { budget: 'Budget', need: 'Need', timeline: 'Timeline', decider: 'Who decides' };

export function createDevices({ ui, act, getState, sound, onCarry }) {
  let live = null; // { kind, update }
  let seen = null; // redraw only when the state changed, so buttons don't move under the cursor
  const set = (kind, update) => { live = { kind, update }; seen = getState(); };
  const update = () => {
    if (!live || !ui.isOpen(live.kind)) return;
    const st = getState();
    if (st === seen) return;
    seen = st; live.update();
  };

  // ── Handbook ────────────────────────────────────────────────────────────
  function handbook() {
    act({ type: 'open-handbook' }, { quiet: true });
    const H = S.handbook;
    const list = h('ul', { class: 'hb-tasks' });
    const draw = () => list.replaceChildren(...tasks(getState()).map(t => h('li', { class: t.done ? 'is-done' : '' },
      h('span', { class: 'hb-box', 'aria-hidden': 'true' }, t.done ? '✔' : ''), t.label, t.detail && !t.done ? h('span', { class: 'hb-detail' }, ` (${t.detail})`) : null)));
    draw();
    ui.openPanel({ kind: 'handbook', title: 'My Handbook', eyebrow: 'Day 1 · Sales Executive', size: 'md', className: 'sx-handbook',
      body: h('div', { class: 'hb-paper' },
        h('h3', {}, 'Today’s tasks'), list,
        h('h3', {}, 'Don’t lose these!'),
        h('p', {}, h('b', {}, 'Password1: '), H.password1, h('span', { class: 'hb-detail' }, '  (my laptop)')),
        h('p', {}, h('b', {}, 'Password2: '), H.password2, h('span', { class: 'hb-detail' }, '  (team PC)')),
        h('p', {}, h('b', {}, 'Agency: '), H.agency, h('span', { class: 'hb-detail' }, '  (Apex Agency — Sarah)')),
        h('p', {}, h('b', {}, 'Meeting: '), 'at 20:00 → carry laptop → left glass room → plug HDMI'),
        h('h3', {}, 'House rules'), h('ul', {}, H.rules.map(r => h('li', {}, r))),
        h('h3', {}, 'Price card'),
        h('table', { class: 'hb-prices' }, h('tbody', {}, H.priceCard.map(([a, b, c]) => h('tr', {}, h('td', {}, h('b', {}, a), h('br'), h('small', {}, b)), h('td', {}, c)))))) });
    set('handbook', draw);
  }

  // ── Work laptop ─────────────────────────────────────────────────────────
  let app = 'directory';
  function laptop() {
    const st = getState();
    if (!st.laptop.unlocked) return signIn('laptop');
    const body = h('div', { class: 'os' });
    const tabs = [['directory', '📇 Lead Directory'], ['crm', '🗂 CRM'], ['notepad', '📝 Notepad — notes.txt'], ['teams', '💬 Teams'], ['slides', '📊 Slides']];
    const appArea = h('div', { class: 'os-app' });
    const bar = h('div', { class: 'os-taskbar', role: 'tablist' });
    const drawBar = () => bar.replaceChildren(
      h('span', { class: 'os-start', 'aria-hidden': 'true' }, '⊞'),
      ...tabs.map(([id, label]) => {
        const unread = id === 'teams' ? ['elena', 'richard', 'alex'].reduce((a, w) => a + (getState().unread[w] || 0), 0) : 0;
        return h('button', { type: 'button', role: 'tab', class: 'os-tab', 'aria-selected': String(app === id), onclick: () => { app = id; drawBar(); drawApp(); } }, label, unread ? h('span', { class: 'sx-badge' }, unread) : null);
      }),
      h('span', { class: 'os-spacer' }),
      getState().laptop.location === 'desk' && h('button', { type: 'button', class: 'sx-btn sx-btn-primary sx-btn-sm', title: 'Pick up the laptop to take it to the meeting room', onclick: () => { act({ type: 'carry' }); ui.closePanel(); onCarry(); } }, '💼 Carry laptop'));
    let appUpdate = () => {};
    function drawApp() {
      appArea.replaceChildren();
      appUpdate = ({ directory, crm, notepad, teams: el => chatApp(['elena', 'richard', 'alex'], el), slides })[app](appArea) || (() => {});
    }
    body.append(appArea, bar);
    drawBar(); drawApp();
    ui.openPanel({ kind: 'laptop', title: 'Work laptop', eyebrow: `${S.handbook.domain}\\intern · signed in`, size: 'xl', className: 'sx-laptop', body });
    set('laptop', () => { drawBar(); appUpdate(); });
  }

  function signIn(device) {
    const isAlex = device === 'alex';
    const pw = h('input', { type: 'password', class: 'os-pw', 'aria-label': 'Password', placeholder: 'Password', 'data-autofocus': true, autocomplete: 'off' });
    const err = h('p', { class: 'os-err', 'aria-live': 'polite' });
    const go = () => {
      const r = act({ type: 'login', device, password: pw.value }, { quiet: true });
      if (r.accepted) { sound.success(); isAlex ? alexPc() : laptop(); }
      else { err.textContent = r.feedback?.text || 'Wrong password.'; pw.select(); sound.coach(); }
    };
    ui.openPanel({ kind: isAlex ? 'alex' : 'laptop', title: isAlex ? 'Sales Alex’s PC' : 'Work laptop', eyebrow: 'Windows sign-in', size: 'md', className: 'sx-laptop',
      body: h('form', { class: 'os-lock', onsubmit: e => { e.preventDefault(); go(); } },
        h('div', { class: 'os-user' }, h('div', { class: 'os-user-pic', 'aria-hidden': 'true' }, isAlex ? 'AR' : '👤'),
          h('strong', {}, isAlex ? 'CAREERSIM\\alex' : 'CAREERSIM\\intern'), h('span', {}, `Sign in to: ${S.handbook.domain}`)),
        pw, h('button', { type: 'submit', class: 'sx-btn sx-btn-primary' }, 'Sign in →'), err,
        h('p', { class: 'sx-muted sx-small' }, isAlex ? 'Hint: Alex shares his password with teammates who ask.' : 'Hint: the password is in the Handbook on your desk (B).')) });
    set(isAlex ? 'alex' : 'laptop', () => {});
  }

  function directory(el) {
    const tbody = h('tbody');
    const draw = () => {
      const st = getState();
      const last = {};
      for (const d of st.dials) if (d.no) last[d.no] = d.outcome;
      tbody.replaceChildren(...S.leads.map(l => {
        const locked = l.batch === 2 && !st.agencyUnlocked;
        return h('tr', { class: (locked ? 'is-locked ' : '') + (last[l.no] === 'buyer' ? 'is-buyer' : '') },
          h('td', {}, '#' + String(l.no).padStart(2, '0')), h('td', {}, locked ? '— locked —' : l.name),
          h('td', { class: 'os-mono' }, locked ? '555-0•••' : l.number),
          h('td', {}, locked ? '🔒 Batch 2' : last[l.no] ? OUTCOME[last[l.no]] : h('span', { class: 'sx-muted' }, 'Not called')));
      }));
    };
    const f = funnel(getState());
    el.append(h('div', { class: 'os-app-head' }, h('h3', {}, '50-Number Phone Directory'),
      h('span', { class: 'sx-muted sx-small' }, 'Dial the numbers yourself on the desk phone or your phone (P). No shortcuts — just like a real sales desk.'),
      h('span', { class: 'os-stat' }, `${f.dials} calls · ${f.buyers} buyers`)),
      h('div', { class: 'os-scroll' }, h('table', { class: 'os-table' }, h('thead', {}, h('tr', {}, h('th', {}, '#'), h('th', {}, 'Business'), h('th', {}, 'Number'), h('th', {}, 'Status'))), tbody)));
    draw();
    return draw;
  }

  function crm(el) {
    const wrap = h('div', { class: 'crm' });
    const draw = () => {
      if (wrap.contains(document.activeElement)) return; // don't wipe what you're typing
      const st = getState();
      const called = [...new Set(st.dials.filter(d => d.no).map(d => d.no))];
      const buyers = called.filter(no => BUYER_OF[no]);
      const others = called.filter(no => !BUYER_OF[no]);
      wrap.replaceChildren(
        h('p', { class: 'sx-muted sx-small' }, 'Sort every lead into a folder. For buyers, the card fills in only when they actually tell you something — ask about budget, need, timeline and who decides.'),
        buyers.length ? h('div', { class: 'crm-cards' }, buyers.map(no => card(no, st))) : h('p', { class: 'crm-empty' }, 'No buyers yet. Keep dialling!'),
        others.length ? h('details', { class: 'crm-others' }, h('summary', {}, `Other numbers called (${others.length})`),
          h('div', { class: 'crm-other-list' }, others.map(no => row(no, st)))) : null);
    };
    function folderSelect(no, st) {
      return h('select', { 'aria-label': 'CRM folder', onchange: e => act({ type: 'crm', no, folder: e.target.value || null }) },
        h('option', { value: '' }, 'Choose folder…'), S.crmFolders.map(f => h('option', { value: f, selected: st.crm[no]?.folder === f || null }, f)));
    }
    function card(no, st) {
      const key = BUYER_OF[no], b = st.buyers[key], lead = S.leads[no - 1];
      const note = h('textarea', { rows: 2, placeholder: 'Notes for the team (numbers help: RM, weeks…)', onchange: e => act({ type: 'crm', no, note: e.target.value }) }, st.crm[no]?.note || '');
      return h('article', { class: 'crm-card' },
        h('header', {}, avatar(key, 34), h('div', {}, h('strong', {}, lead.name), h('div', { class: 'sx-muted sx-small' }, `${speakerInfo(key).name} · ${lead.number}`)),
          h('span', { class: 'crm-status crm-' + b.status }, statusLabel(b))),
        h('dl', { class: 'crm-bant' }, Object.keys(TOPIC_LABEL).flatMap(k => [h('dt', {}, TOPIC_LABEL[k]), h('dd', { class: b.discovery[k] ? 'is-known' : '' }, b.discovery[k] ? S.facts[key][k] : '? not heard yet')])),
        h('div', { class: 'crm-row' }, folderSelect(no, st)), note);
    }
    function row(no, st) {
      const lead = S.leads[no - 1];
      return h('div', { class: 'crm-other' }, h('span', {}, `#${no} ${lead.name}`), folderSelect(no, st));
    }
    el.append(h('div', { class: 'os-app-head' }, h('h3', {}, 'CRM — My pipeline')), h('div', { class: 'os-scroll' }, wrap));
    draw();
    return draw;
  }

  function notepad(el) {
    const ta = h('textarea', { class: 'os-notepad', spellcheck: 'true', 'aria-label': 'notes.txt' }, getState().notes);
    let timer;
    ta.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => act({ type: 'notes', text: ta.value }, { quiet: true }), 500); });
    ta.addEventListener('blur', () => { clearTimeout(timer); if (ta.value !== getState().notes) act({ type: 'notes', text: ta.value }, { quiet: true }); });
    el.append(h('div', { class: 'os-app-head' }, h('h3', {}, 'notes.txt'), h('span', { class: 'sx-muted sx-small' }, 'Synced with the Notes button and your phone.')), ta);
    return () => { if (document.activeElement !== ta) ta.value = getState().notes; };
  }

  function slides(el) {
    const box = h('div', { class: 'os-slides' });
    const draw = () => box.replaceChildren(...slideOutline(getState()).map((s, i) => h('section', { class: 'os-slide' }, h('small', {}, `Slide ${i + 1}`), h('h4', {}, s.title), h('ul', {}, s.bullets.map(b => h('li', {}, b))))));
    el.append(h('div', { class: 'os-app-head' }, h('h3', {}, 'Pitch deck (auto-built from your CRM)'), h('span', { class: 'sx-muted sx-small' }, 'Plug into the HDMI cable in the left glass room to show this on the wall screen.')), h('div', { class: 'os-scroll' }, box));
    draw();
    return draw;
  }

  // ── Chats (Teams on the laptop, WhatsApp-style on the phone) ────────────
  function chatApp(people, el) {
    const host = el || h('div');
    let who = people.find(p => getState().unread[p]) || people[0];
    const list = h('div', { class: 'chat-list' });
    const thread = h('div', { class: 'chat-thread', 'aria-live': 'polite' });
    const input = h('input', { type: 'text', placeholder: 'Type a message…', 'aria-label': 'Message', maxlength: 300 });
    const form = h('form', { class: 'chat-form', onsubmit: e => { e.preventDefault(); const text = input.value.trim(); if (!text) return; input.value = ''; act({ type: 'chat', who, text }); } }, input, h('button', { type: 'submit', class: 'sx-btn sx-btn-primary sx-btn-sm' }, 'Send'));
    const draw = () => {
      const st = getState();
      if (st.unread[who]) act({ type: 'read-chat', who }, { quiet: true });
      list.replaceChildren(...people.map(p => h('button', { type: 'button', class: 'chat-person' + (p === who ? ' is-on' : ''), onclick: () => { who = p; draw(); } },
        avatar(p, 28), h('span', {}, speakerInfo(p).name), getState().unread[p] ? h('span', { class: 'sx-badge' }, getState().unread[p]) : null)));
      const msgs = st.chats[who];
      thread.replaceChildren(...(msgs.length ? msgs.map(m => h('div', { class: 'chat-msg ' + (m.from === 'you' ? 'is-me' : 'is-them') }, h('p', {}, m.text), h('small', {}, clock(m.t)))) : [h('p', { class: 'sx-muted sx-small' }, `Say hi to ${speakerInfo(who).name}.`)]));
      thread.scrollTop = thread.scrollHeight;
      form.hidden = who === 'tan';
    };
    host.append(h('div', { class: 'chat' }, list, h('div', { class: 'chat-main' }, thread, form)));
    draw();
    return draw;
  }

  // ── Sales Alex's PC ─────────────────────────────────────────────────────
  function alexPc() {
    const st = getState();
    if (!st.alexPc.unlocked) return signIn('alex');
    const view = h('pre', { class: 'os-file' }, 'Double-click a file to open it.');
    const files = Object.keys(S.alexFiles).map(name => h('button', { type: 'button', class: 'os-filebtn', onclick: () => { act({ type: 'read-file', name }, { quiet: true }); view.textContent = S.alexFiles[name]; } }, name.endsWith('.csv') ? '📊 ' : '📄 ', name));
    ui.openPanel({ kind: 'alex', title: 'Sales Alex’s PC', eyebrow: 'CAREERSIM\\alex · This PC › Documents', size: 'lg', className: 'sx-laptop', body: h('div', { class: 'os-files' }, h('div', { class: 'os-filelist' }, files), view) });
    set('alex', () => {});
  }

  // ── Desk phone (CAREERSIM IP-8840): manual keypad only ──────────────────
  let lastNumber = '';
  function keypad({ device, onLine }) {
    let digits = '';
    const lcd = h('div', { class: 'kp-lcd', 'aria-live': 'polite' });
    const status = h('div', { class: 'kp-status' });
    const draw = (msg) => { lcd.textContent = digits ? digits.replace(/^(\d{3})(\d)/, '$1-$2') : '— — —'; if (msg !== undefined) status.textContent = msg; };
    const press = d => { if (digits.length < 10) { digits += d; sound.key(); draw(); } };
    const dial = (num = digits) => {
      if (!num) { draw('Type a number first.'); return; }
      lastNumber = num;
      sound.dial();
      const r = act({ type: 'dial', number: num, device });
      digits = '';
      draw(r.accepted ? (getState().call ? 'Connected' : '') : r.feedback?.text || '');
      onLine?.(r);
    };
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'].map(k => h('button', { type: 'button', class: 'kp-key', onclick: () => press(k) }, k));
    const el = h('div', { class: 'kp', tabindex: '-1', onkeydown: e => {
      if (/^[0-9*#]$/.test(e.key)) { e.preventDefault(); press(e.key); }
      else if (e.key === 'Backspace') { digits = digits.slice(0, -1); draw(); }
      else if (e.key === 'Enter') { e.preventDefault(); dial(); }
    } },
      lcd, status, h('div', { class: 'kp-grid' }, keys),
      h('div', { class: 'kp-actions' },
        h('button', { type: 'button', class: 'sx-btn sx-btn-ghost sx-btn-sm', onclick: () => { digits = digits.slice(0, -1); draw(); } }, '⌫'),
        h('button', { type: 'button', class: 'sx-btn sx-btn-call', 'data-autofocus': true, onclick: () => dial() }, '📞 Call'),
        h('button', { type: 'button', class: 'sx-btn sx-btn-ghost sx-btn-sm', onclick: () => lastNumber && dial(lastNumber) }, 'Redial')));
    draw('');
    return { el, setStatus: draw };
  }

  function deskPhone() {
    if (getState().call) { ui.feedback({ kind: 'info', text: 'You’re on a call — talk with the bar at the bottom, or hang up.' }); return; }
    const pad = keypad({ device: 'desk', onLine: r => afterDial(r, pad) });
    ui.openPanel({ kind: 'deskphone', title: 'Desk phone', eyebrow: 'CAREERSIM IP-8840', size: 'sm', className: 'sx-deskphone',
      body: h('div', {}, pad.el, h('p', { class: 'sx-muted sx-small' }, 'Read numbers from the laptop’s Lead Directory or your Handbook, and dial them yourself. Type digits on your keyboard too.')) });
    requestAnimationFrame(() => pad.el.focus());
    set('deskphone', () => {});
  }

  function afterDial(r, pad) {
    const st = getState();
    if (st.call) { ui.closePanel(); return; }
    const line = r.lines?.[0];
    if (line) pad.setStatus(line.speaker === 'system' ? line.text : '“' + line.text + '” — they hung up.');
  }

  // ── Android phone ───────────────────────────────────────────────────────
  let phoneTab = 'phone';
  function phone(tab) {
    const st = getState();
    if (st.incoming) return incoming();
    if (tab) phoneTab = tab;
    const screen = h('div', { class: 'ph-screen' });
    const status = h('div', { class: 'ph-status' });
    const nav = h('nav', { class: 'ph-nav' });
    let screenUpdate = () => {};
    const drawStatus = () => {
      const s = getState(), left = S.T.meeting - s.t;
      status.replaceChildren(h('span', {}, left > 0 ? `Meeting in ${clock(left)}` : 'Meeting now!'), h('span', {}, '5G ▮▮▮ 🔋'));
    };
    const drawNav = () => nav.replaceChildren(...[['phone', '📞', 'Phone'], ['chats', '💬', 'Chats'], ['notes', '📝', 'Notes'], ['clock', '⏱', 'Clock']].map(([id, icon, label]) => {
      const unread = id === 'chats' ? Object.values(getState().unread).reduce((a, b) => a + b, 0) : 0;
      return h('button', { type: 'button', class: 'ph-tab', 'aria-pressed': String(phoneTab === id), onclick: () => { phoneTab = id; drawNav(); drawScreen(); } }, h('span', { 'aria-hidden': 'true' }, icon), label, unread ? h('span', { class: 'sx-badge' }, unread) : null);
    }));
    function drawScreen() {
      screen.replaceChildren();
      if (phoneTab === 'phone') {
        if (getState().call) { screen.append(h('p', { class: 'ph-note' }, 'You’re on a call. Talk using the bar at the bottom of the screen.')); screenUpdate = () => {}; return; }
        const pad = keypad({ device: 'mobile', onLine: r => afterDial(r, pad) });
        screen.append(pad.el);
        screenUpdate = () => {};
      } else if (phoneTab === 'chats') screenUpdate = chatApp(['elena', 'richard', 'alex', 'mom', 'tan'], screen);
      else if (phoneTab === 'notes') screenUpdate = notepad(screen);
      else {
        const big = h('div', { class: 'ph-clock' });
        const draw = () => { const left = S.T.meeting - getState().t; big.replaceChildren(h('small', {}, left > 0 ? 'Meeting countdown' : 'Meeting'), h('strong', {}, left > 0 ? clock(left) : 'NOW'), h('small', {}, 'Left glass room · bring your laptop')); };
        screen.append(big); draw(); screenUpdate = draw;
      }
    }
    drawStatus(); drawNav(); drawScreen();
    ui.openPanel({ kind: 'phone', title: 'My phone', eyebrow: 'Android 15', size: 'phone', className: 'sx-phone', body: h('div', { class: 'ph' }, status, screen, nav) });
    set('phone', () => { drawStatus(); drawNav(); screenUpdate(); });
  }

  function incoming() {
    sound.ring();
    ui.openPanel({ kind: 'incoming', title: 'Incoming call', eyebrow: 'Android 15', size: 'phone', className: 'sx-phone', closable: false,
      body: h('div', { class: 'ph ph-incoming' }, h('div', { class: 'ph-ring' }, avatar('tan', 84)), h('strong', {}, 'Furniture Boss Tan'), h('span', {}, '555-0244 · mobile'),
        h('div', { class: 'ph-answer' },
          h('button', { type: 'button', class: 'sx-btn sx-btn-danger', onclick: () => { ui.closePanel(); act({ type: 'decline' }); } }, 'Decline'),
          h('button', { type: 'button', class: 'sx-btn sx-btn-call', 'data-autofocus': true, onclick: () => { ui.closePanel(); act({ type: 'answer' }); } }, '📞 Answer'))) });
    set('incoming', () => { if (!getState().incoming) ui.closePanel(); });
  }

  function notes() {
    const box = h('div', {});
    const upd = notepad(box);
    ui.openPanel({ kind: 'notes', title: 'Notes', eyebrow: 'notes.txt — synced with your laptop and phone', size: 'md', className: 'sx-notes', body: box });
    set('notes', upd);
  }

  return { handbook, laptop, alexPc, deskPhone, phone, notes, update };
}

function statusLabel(b) {
  return { new: 'Talking', coming: 'On the way', walking: 'Arriving', waiting: 'Waiting at your desk', talking: 'In the office', won: b.deal ? `Agreed · RM ${b.deal.price.toLocaleString('en-MY')}` : 'Agreed', left: 'Walked out', lost: 'Lost', pending: 'You’re checking' }[b.status] || b.status;
}

/** Slide outline from the run (also drawn on the 3D wall screen). */
export function slideOutline(st) {
  const f = funnel(st);
  const won = Object.entries(st.buyers).filter(([, b]) => b.status === 'won');
  const hot = Object.entries(st.buyers).filter(([, b]) => b.reached);
  return [
    { title: 'Day 1 — Sales results', bullets: ['Sales Executive (intern)', `CareerSim Corp · ${clock(st.t)} into the day`] },
    { title: 'The funnel', bullets: [`${f.dials} calls made · ${f.distinct} different numbers`, `${f.dead} dead lines or “no”s`, `${f.buyers} real buyers found · ${f.deals} agreed`] },
    { title: 'Pipeline', bullets: hot.length ? hot.map(([k, b]) => `${speakerInfo(k).name}: ${b.status === 'won' ? 'agreed RM ' + b.deal.price.toLocaleString('en-MY') : statusLabel(b)}${st.crm[S.buyerNo[k]]?.folder ? ' · ' + st.crm[S.buyerNo[k]].folder : ''}`) : ['No buyers yet'] },
    { title: 'Next steps', bullets: won.length ? [`Total agreed: RM ${f.value.toLocaleString('en-MY')}`, 'Send quotes and follow up on WhatsApp', 'Check delivery dates with the team before promising'] : ['Keep calling Batch 2', 'Ask the agency for better numbers'] },
  ];
}
