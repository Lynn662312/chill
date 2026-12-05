// Stage-specific screens of the sales mission. Each opens a panel built from
// the shared ui primitives, sends actions to the engine through `act()` and
// never decides scores or transitions itself (the engine does).
import * as S from './scenario.js';
import { score } from './engine.js';
import { h, avatar, speakerInfo } from './ui.js';

const RM = n => 'RM' + Math.round(n).toLocaleString('en-MY');
const planCost = (p, orders, aov) => p.fixed + p.commission * orders * aov;

export function createFlows({ ui, act, getState, world, sound, onReplay }) {
  // ── 1. Intro / resume ───────────────────────────────────────────────────
  function intro() {
    const r = S.role;
    ui.openPanel({
      title: r.title, eyebrow: 'CareerSim · Try a role for one day', size: 'lg', closable: false, className: 'sx-intro',
      body: h('div', { class: 'sx-intro-grid' },
        h('div', {},
          h('p', { class: 'sx-lead' }, r.summary),
          h('div', { class: 'sx-meta' }, h('span', {}, '⏱ ', r.duration), h('span', {}, '🏢 ', r.team)),
          h('h3', {}, 'Today you will'), h('ul', { class: 'sx-ticks' }, r.responsibilities.map(x => h('li', {}, x))),
          h('h3', {}, 'What people find hard'), h('ul', {}, r.challenges.map(x => h('li', {}, x)))),
        h('aside', { class: 'sx-intro-side' },
          h('div', { class: 'sx-case' },
            h('div', { class: 'sx-eyebrow' }, 'Your first lead'),
            h('strong', {}, S.customer.company), h('p', {}, 'A small coffee roaster from Ipoh wants to sell online. Find out what they need, recommend the right plan and close the deal — honestly.')),
          h('h3', {}, 'Connects to your subjects'),
          h('div', { class: 'sx-tags' }, r.subjects.map(x => h('span', { class: 'sx-tag' }, x))),
          h('p', { class: 'sx-small sx-muted' }, 'Fictional company, people and prices. You can’t fail — weak choices get coaching and another try.'))),
      footer: [h('span', { class: 'sx-muted sx-small' }, 'Move with WASD or click · E to interact · ? for help'),
        h('button', { type: 'button', class: 'sx-btn sx-btn-primary sx-btn-lg', 'data-next': true, 'data-autofocus': true, onclick: () => { ui.closePanel(); act({ type: 'start' }); } }, 'Start my first day →')],
    });
  }

  function resume(onRestart) {
    const st = getState();
    const cur = S.stages.find(x => x.id === st.stage);
    ui.openPanel({
      title: 'Welcome back', eyebrow: S.role.title, size: 'sm', closable: true,
      body: h('div', {}, h('p', {}, 'Your progress was saved. You were on: ', h('strong', {}, cur?.title || st.stage), '.'), h('p', { class: 'sx-muted' }, cur?.objective || '')),
      footer: [h('button', { type: 'button', class: 'sx-btn sx-btn-ghost', onclick: () => ui.confirm({ title: 'Start over?', body: h('p', {}, 'This clears your saved progress for this mission.'), ok: 'Start over', onOk: onRestart, onCancel: () => resume(onRestart) }) }, 'Start over'),
        h('button', { type: 'button', class: 'sx-btn sx-btn-primary', 'data-next': true, 'data-autofocus': true, onclick: () => ui.closePanel() }, 'Continue')],
    });
  }

  // ── 2. Briefing ─────────────────────────────────────────────────────────
  function briefing() {
    ui.dialogue({ speaker: 'manager', lines: S.briefing.lines, after: true,
      onDone: () => ui.learnCard(S.briefing.learn, () => act({ type: 'briefing-done' })) });
  }

  // ── 3. CRM: research / handoff / read-only ──────────────────────────────
  function crm(mode = 'view') {
    const st = getState();
    if (mode === 'research' && !st.crmOpened) act({ type: 'open-crm' }, { quiet: true });
    const lead = S.crm.lead;
    const dealStage = st.handoff ? 'Closed won' : st.objection ? 'Negotiation' : st.plan ? 'Proposal' : st.bant?.ready ? 'Qualified' : 'Lead';
    const stageBar = h('ol', { class: 'sx-pipe', 'aria-label': 'Deal stage' }, S.pipelineStages.map(p =>
      h('li', { class: p === dealStage ? 'is-on' : S.pipelineStages.indexOf(p) < S.pipelineStages.indexOf(dealStage) ? 'is-past' : '' , 'aria-current': p === dealStage ? 'step' : null }, p)));
    const record = h('section', { class: 'sx-record' },
      h('div', { class: 'sx-record-head' }, h('div', { class: 'sx-logo', 'aria-hidden': 'true' }, '☕'),
        h('div', {}, h('h3', {}, lead.company), h('div', { class: 'sx-muted' }, `${lead.location} · ${lead.staff}`))),
      stageBar,
      h('dl', { class: 'sx-fields' },
        h('dt', {}, 'Contact'), h('dd', {}, lead.contact),
        h('dt', {}, 'Source'), h('dd', {}, lead.source)),
      h('blockquote', { class: 'sx-quote' }, lead.message));

    let main, footer;
    if (mode === 'research') {
      const list = h('div', { class: 'sx-facts' });
      const status = h('span', { class: 'sx-muted', 'aria-live': 'polite' });
      const done = h('button', { type: 'button', class: 'sx-btn sx-btn-primary', 'data-next': true, onclick: () => {
        const r = act({ type: 'research-done' });
        if (r.accepted) { ui.closePanel(); ui.learnCard(S.crm.learn, () => {}); }
      } }, 'Ready to call →');
      const renderFacts = (focusId) => {
        const s = getState();
        list.replaceChildren(...S.crm.facts.map(f => {
          const on = s.pins.includes(f.id);
          return h('button', { type: 'button', class: 'sx-fact' + (on ? ' is-on' : ''), 'aria-pressed': String(on), 'data-id': f.id,
            onclick: () => { act({ type: 'pin', id: f.id }); renderFacts(f.id); } },
            h('span', { class: 'sx-pin', 'aria-hidden': 'true' }, on ? '📌' : '＋'), h('span', {}, f.label));
        }));
        const n = s.pins.length;
        status.textContent = n >= S.crm.minPins ? `${n} pinned — you can call when ready` : `Pin at least ${S.crm.minPins} facts (${n}/${S.crm.minPins})`;
        done.disabled = n < S.crm.minPins;
        if (focusId) list.querySelector(`[data-id="${focusId}"]`)?.focus();
      };
      renderFacts();
      main = h('section', { class: 'sx-crm-work' }, h('h3', {}, 'Pin what matters'),
        h('p', { class: 'sx-muted sx-small' }, 'Pinned facts go to your notebook (N) and help you ask better questions on the call.'), list);
      footer = [status, done];
    } else if (mode === 'handoff') {
      const picked = new Set(getState().handoffAttempts.at(-1) || []);
      const boxes = S.handoff.fields.map(f => h('label', { class: 'sx-check' },
        h('input', { type: 'checkbox', checked: picked.has(f.id) || null, onchange: (e) => { e.target.checked ? picked.add(f.id) : picked.delete(f.id); count.textContent = `${picked.size} selected`; send.disabled = !picked.size; } }),
        h('span', {}, f.label)));
      const count = h('span', { class: 'sx-muted', 'aria-live': 'polite' }, `${picked.size} selected`);
      const send = h('button', { type: 'button', class: 'sx-btn sx-btn-primary', disabled: !picked.size || null, onclick: () => {
        const ids = [...picked];
        ui.confirm({
          title: 'Send handoff to Arun?', ok: 'Send & mark Closed won', cancel: 'Edit handoff',
          body: h('div', {}, h('p', {}, `Arun in Onboarding will receive ${ids.length} item(s):`), h('ul', {}, ids.map(id => h('li', {}, S.handoff.fields.find(f => f.id === id).label))),
            h('p', { class: 'sx-muted sx-small' }, 'Ask yourself: does Arun need each of these to set up the seller?')),
          onOk: () => { const r = act({ type: 'handoff', ids }); if (r.state.handoff) ui.learnCard(S.handoff.learn, () => {}); else crm('handoff'); },
          onCancel: () => crm('handoff'),
        });
      } }, 'Review & send');
      main = h('section', { class: 'sx-crm-work' }, h('h3', {}, 'Handoff to Merchant Onboarding'),
        h('p', { class: 'sx-muted sx-small' }, 'Arun sets up new sellers. Tick what he needs to start — nothing more.'), h('div', { class: 'sx-checks' }, boxes));
      footer = [count, send];
    } else {
      main = h('section', { class: 'sx-crm-work' }, h('h3', {}, 'Pipeline'),
        h('table', { class: 'sx-table' }, h('thead', {}, h('tr', {}, h('th', {}, 'Merchant'), h('th', {}, 'Stage'), h('th', {}, 'Value'))),
          h('tbody', {}, [{ name: lead.company, stage: dealStage, value: 'You' }, ...S.otherDeals].map(d => h('tr', {}, h('td', {}, d.name), h('td', {}, d.stage), h('td', {}, d.value))))));
      footer = [h('span', { class: 'sx-muted' }, 'Read-only — nothing to do here right now.')];
    }
    ui.openPanel({
      title: 'BeliFlow CRM', eyebrow: mode === 'handoff' ? 'Close the deal' : mode === 'research' ? 'Research the lead' : 'Your computer', size: 'lg', className: 'sx-crm',
      body: h('div', { class: 'sx-crm-grid' }, record, main), footer,
    });
  }

  // ── 4. Discovery call ───────────────────────────────────────────────────
  function phone() {
    const st = getState();
    if (st.stage !== 'call') return;
    if (!st.call.choices.length && !world.isAnswered()) {
      ui.openPanel({
        title: 'Incoming call', eyebrow: 'Desk phone', size: 'sm', className: 'sx-incoming',
        body: h('div', { class: 'sx-caller' }, h('div', { class: 'sx-ring' }, avatar('customer', 72)), h('strong', {}, '+60 12-345 6789'), h('span', { class: 'sx-muted' }, 'Kopi Kita Roasters · Ipoh')),
        footer: [h('span', { class: 'sx-muted sx-small' }, 'Tip: your pinned facts are in the notebook (N)'),
          h('button', { type: 'button', class: 'sx-btn sx-btn-call', 'data-next': true, 'data-autofocus': true, onclick: () => { world.answerPhone(); sound.click(); phone(); } }, '📞 Answer')],
      });
      return;
    }
    world.answerPhone();
    const transcript = h('div', { class: 'sx-transcript', 'aria-live': 'polite' });
    const needsBox = h('ul', { class: 'sx-needs' });
    const opts = h('div', {});
    const bubble = (who, text) => h('div', { class: 'sx-bubble sx-' + (who === 'you' ? 'me' : 'them') }, who !== 'you' && avatar(who, 28), h('p', {}, text));
    function render() {
      const s = getState();
      transcript.replaceChildren();
      let nodeId = S.call.start;
      for (const c of s.call.choices) {
        const node = S.call.nodes[c.node];
        const o = node.options.find(x => x.id === c.id);
        transcript.append(bubble('customer', node.text), bubble('you', o.text), bubble('customer', o.reply));
        nodeId = o.next;
      }
      if (nodeId) transcript.append(bubble('customer', S.call.nodes[nodeId].text));
      transcript.scrollTop = transcript.scrollHeight;
      needsBox.replaceChildren(...Object.entries(S.needs).map(([id, n]) => {
        const got = s.call.revealed.includes(id);
        return h('li', { class: got ? 'is-on' : '' }, h('span', { class: 'sx-chip sx-chip-' + n.bant }, n.bant.toUpperCase()), ' ', got ? n.label : h('span', { class: 'sx-muted' }, 'Not discovered yet'));
      }));
      if (s.call.done) {
        opts.replaceChildren(h('button', { type: 'button', class: 'sx-btn sx-btn-primary', 'data-next': true, 'data-autofocus': true, onclick: () => { ui.closePanel(); ui.learnCard(S.call.learn, () => {}); } }, 'Hang up — on to planning →'));
      } else {
        const node = S.call.nodes[nodeId];
        opts.replaceChildren(h('div', { class: 'sx-prompt-q' }, 'What do you say?'), ui.optionList(node.options, (o) => {
          act({ type: 'call-choice', id: o.id });
          render();
          opts.querySelector('button')?.focus();
        }));
      }
    }
    ui.openPanel({
      title: 'Call with ' + S.customer.name, eyebrow: 'Discovery call · ● Live', size: 'lg', className: 'sx-call',
      body: h('div', { class: 'sx-call-grid' }, h('div', { class: 'sx-call-main' }, transcript, opts),
        h('aside', {}, h('h3', {}, 'Needs heard'), h('p', { class: 'sx-muted sx-small' }, 'Filled in automatically as the customer tells you.'), needsBox)),
    });
    render();
  }

  // ── 5. Planning board: BANT → numbers → recommend ───────────────────────
  let planTab = 0;
  function board() {
    const st = getState();
    if (st.stage !== 'plan') return;
    if (st.bant?.ready && planTab === 0) planTab = 1;
    const tabs = ['Qualify (BANT)', 'Compare plans', 'Recommend'];
    const tabBar = h('div', { class: 'sx-tabs', role: 'tablist' });
    const pane = h('div', { class: 'sx-tabpane', role: 'tabpanel' });
    const locked = i => i === 2 && !getState().bant?.ready;
    function renderTabs() {
      tabBar.replaceChildren(...tabs.map((t, i) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(i === planTab), class: 'sx-tab', disabled: locked(i) || null,
        title: locked(i) ? 'Qualify the deal first' : null, onclick: () => { planTab = i; renderTabs(); renderPane(); } },
        h('span', { class: 'sx-tab-n' }, i < planTab || (i === 0 && getState().bant?.ready) ? '✓' : String(i + 1)), t, locked(i) ? ' 🔒' : '')));
    }
    function renderPane() {
      const s = getState();
      if (planTab === 0) {
        const slots = [['budget', 'Budget', 'Can they afford it?'], ['authority', 'Authority', 'Who decides?'], ['need', 'Need', 'What problem must be solved?'], ['timeline', 'Timeline', 'By when?']];
        const pick = { ...(s.bant || {}) };
        const revealed = s.call.revealed;
        pane.replaceChildren(
          h('p', { class: 'sx-muted' }, 'Match each letter to something the customer actually told you on the call.'),
          h('div', { class: 'sx-bant' }, slots.map(([k, label, q]) => h('label', { class: 'sx-bant-row' },
            h('span', { class: 'sx-bant-letter sx-chip-' + k }, label[0]),
            h('span', { class: 'sx-bant-q' }, h('strong', {}, label), h('span', { class: 'sx-muted' }, q)),
            h('select', { onchange: e => { pick[k] = e.target.value; } },
              h('option', { value: '' }, 'Choose a note…'),
              revealed.map(id => h('option', { value: id, selected: pick[k] === id || null }, S.needs[id].label)))))),
          h('div', { class: 'sx-row-end' }, h('button', { type: 'button', class: 'sx-btn sx-btn-primary', onclick: () => {
            const r = act({ type: 'qualify', bant: { budget: pick.budget, authority: pick.authority, need: pick.need, timeline: pick.timeline } });
            if (r.state.bant?.ready) { planTab = 1; renderTabs(); renderPane(); }
          } }, 'Check qualification')));
      } else if (planTab === 1) {
        const orders = h('input', { type: 'number', min: 0, step: 10, value: S.customerNumbers.orders, 'aria-label': 'Orders per month' });
        const aov = h('input', { type: 'number', min: 0, step: 1, value: S.customerNumbers.aov, 'aria-label': 'Average order value in RM' });
        const out = h('div', { class: 'sx-calc-out' });
        const calc = () => {
          if (!getState().calcUsed) act({ type: 'use-calculator' }, { quiet: true });
          const o = +orders.value || 0, a = +aov.value || 0;
          const rows = S.plans.map(p => ({ p, total: planCost(p, o, a) }));
          const max = Math.max(...rows.map(r => r.total), 1);
          const best = Math.min(...rows.map(r => r.total));
          out.replaceChildren(
            h('div', { class: 'sx-muted sx-small' }, `Monthly sales (GMV) = ${o} × RM${a} = ${RM(o * a)}`),
            ...rows.map(({ p, total }) => h('div', { class: 'sx-bar-row' },
              h('span', { class: 'sx-bar-name' }, p.name),
              h('span', { class: 'sx-bar' }, h('span', { style: { width: (total / max * 100) + '%' }, class: total === best ? 'is-best' : '' })),
              h('span', { class: 'sx-bar-val' }, RM(total)),
              h('span', { class: 'sx-bar-note' }, `${RM(p.fixed)} fixed ${p.fixed <= 200 ? '✓' : '✗'} · ${Math.round(p.commission * 100)}% · ${p.fulfilment ? 'fulfilment ✓' : 'no fulfilment'}`))));
        };
        orders.oninput = calc; aov.oninput = calc;
        pane.replaceChildren(
          h('p', { class: 'sx-muted' }, 'Monthly cost = fixed fee + commission × (orders × average order). Numbers from your notebook are filled in.'),
          h('div', { class: 'sx-calc-in' }, h('label', {}, 'Orders / month', orders), h('label', {}, 'Average order (RM)', aov)),
          out,
          h('div', { class: 'sx-row-end' }, h('button', { type: 'button', class: 'sx-btn sx-btn-primary', onclick: () => { planTab = 2; renderTabs(); renderPane(); } }, 'Next: recommend →')));
        calc();
      } else {
        const tried = new Set(s.planAttempts);
        pane.replaceChildren(
          h('p', { class: 'sx-muted' }, 'Which plan will you put in the proposal for Kopi Kita?'),
          h('div', { class: 'sx-plans' }, S.plans.map((p, i) => h('article', { class: 'sx-plan' + (tried.has(p.id) ? ' is-tried' : '') },
            h('h3', {}, p.name), h('div', { class: 'sx-plan-price' }, h('strong', {}, RM(p.fixed)), ' / month + ', `${Math.round(p.commission * 100)}% per order`),
            h('ul', {}, p.perks.map(x => h('li', {}, x))),
            h('button', { type: 'button', class: 'sx-btn sx-option', 'data-key': String(i + 1), onclick: () => {
              const r = act({ type: 'choose-plan', id: p.id });
              if (r.state.plan) { ui.closePanel(); planTab = 0; ui.learnCard(S.planLearn, () => {}); } else renderPane();
            } }, h('kbd', {}, String(i + 1)), ` Recommend ${p.name}`)))));
      }
    }
    ui.openPanel({ title: 'Pipeline board', eyebrow: 'Qualify & plan · Kopi Kita Roasters', size: 'lg', className: 'sx-board', body: h('div', {}, tabBar, pane) });
    renderTabs(); renderPane();
  }

  // ── 6. Arrival at reception ─────────────────────────────────────────────
  function reception() {
    ui.dialogue({ speaker: 'receptionist', lines: ['Your 3 pm is here! Encik Hafiz from Kopi Kita — he brought a bag of beans for the team.'], after: true,
      onDone: () => ui.dialogue({ speaker: 'customer', lines: ['Hello, hello! Nice to finally meet you in person. Nurul will join us by phone from Ipoh.'], after: true,
        onDone: () => {
          ui.openPanel({ title: 'Greet your customer', eyebrow: 'Reception', size: 'sm',
            body: h('p', {}, 'Welcome Encik Hafiz and take him to the meeting room, where your proposal is ready on the screen.'),
            footer: [h('button', { type: 'button', class: 'sx-btn sx-btn-primary', 'data-next': true, 'data-autofocus': true, onclick: () => { ui.closePanel(); act({ type: 'greet' }); } }, 'Welcome him & lead the way →')] });
        } }) });
  }

  // ── 7. Proposal meeting (opening → objection → negotiation) ─────────────
  function meeting() {
    const st = getState();
    if (st.stage !== 'meeting') return;
    if (world.customerState() === 'walking') { ui.feedback({ kind: 'info', text: 'Encik Hafiz is still on his way — give him a moment to sit down.' }); }
    const phases = ['Open', 'Handle objection', 'Negotiate'];
    const steps = h('ol', { class: 'sx-mini-steps' });
    const body = h('div', { class: 'sx-meeting' });
    function render() {
      const s = getState();
      const phase = !s.opening ? 0 : !s.objection ? 1 : 2;
      steps.replaceChildren(...phases.map((p, i) => h('li', { class: i < phase ? 'is-done' : i === phase ? 'is-on' : '' }, p)));
      body.replaceChildren();
      if (phase === 0) {
        body.append(h('p', {}, 'Encik Hafiz is seated, Puan Nurul is on the speakerphone. Your slides are on the screen. ', h('strong', {}, 'How do you open?')),
          ui.optionList(S.meeting.openings, (o) => { world.drawSlide(o.slide, s); act({ type: 'opening', id: o.id }); render(); }));
      } else if (phase === 1) {
        const tried = s.objectionAttempts.at(-1);
        body.append(h('div', { class: 'sx-speech' }, avatar('customer', 40), h('div', {}, h('div', { class: 'sx-speaker' }, S.customer.name), h('p', {}, S.meeting.objection.text))));
        if (tried) { const o = S.meeting.objection.options.find(x => x.id === tried.id); body.append(h('div', { class: 'sx-bubble sx-me' }, h('p', {}, o.text)), h('div', { class: 'sx-bubble sx-them' }, avatar('customer', 28), h('p', {}, o.reply))); }
        body.append(ui.optionList(S.meeting.objection.options, (o) => { act({ type: 'objection', id: o.id }); if (o.id === 'value') world.drawSlide('numbers', s); render(); }));
      } else {
        const a = S.negotiation.authority;
        body.append(
          h('div', { class: 'sx-bubble sx-them' }, avatar('customer', 28), h('p', {}, S.meeting.objection.options.find(x => x.id === s.objection).reply)),
          h('div', { class: 'sx-speech' }, avatar('nurul', 40), h('div', {}, h('div', { class: 'sx-speaker' }, 'Puan Nurul · on the phone'), h('p', {}, '“' + S.negotiation.ask + '”'))),
          h('div', { class: 'sx-authority', role: 'img', 'aria-label': `Your authority: up to ${a.maxDiscount}% off for ${a.maxMonths} months. They ask for 100% off for 6 months.` },
            h('div', { class: 'sx-auth-row' }, h('span', {}, 'You can approve'), h('span', { class: 'sx-auth-bar' }, h('span', { class: 'is-you', style: { width: (a.maxDiscount * a.maxMonths / 600 * 100) + '%' } })), h('span', {}, `${a.maxDiscount}% × ${a.maxMonths} mo`)),
            h('div', { class: 'sx-auth-row' }, h('span', {}, 'They ask for'), h('span', { class: 'sx-auth-bar' }, h('span', { class: 'is-ask', style: { width: '100%' } })), h('span', {}, '100% × 6 mo'))),
          ui.optionList(S.negotiation.options, (o) => {
            const r = act({ type: 'negotiate', id: o.id });
            if (r.state.stage === 'handoff') { world.drawSlide('offer', r.state); ui.closePanel(); ui.learnCard(S.negotiation.learn, () => {}); }
            else if (r.state.stage === 'approval') { ui.closePanel(); }
            else render();
          }));
      }
    }
    ui.openPanel({ title: 'Proposal meeting', eyebrow: 'Meeting room · Kopi Kita Roasters', size: 'md', className: 'sx-sheet', body: h('div', {}, steps, body) });
    render();
  }

  // ── 8. Approval from the manager ────────────────────────────────────────
  function approval() {
    const picked = new Set();
    const btn = h('button', { type: 'button', class: 'sx-btn sx-btn-primary', disabled: true, onclick: () => {
      const r = act({ type: 'justify', ids: [...picked] });
      if (r.state.stage === 'handoff') { world.drawSlide('offer', r.state); ui.closePanel(); ui.learnCard(S.negotiation.learn, () => {}); }
    } }, 'Make the case');
    ui.openPanel({
      title: 'Ask for approval', eyebrow: 'Manager’s office', size: 'md',
      body: h('div', {},
        h('div', { class: 'sx-speech' }, avatar('manager', 44), h('div', {}, h('div', { class: 'sx-speaker' }, speakerInfo('manager').name), h('p', {}, S.negotiation.approval.text.replace(/^Puan Aisyah: /, '')))),
        h('p', { class: 'sx-muted' }, 'Pick the reasons you will give her:'),
        h('div', { class: 'sx-checks' }, S.negotiation.approval.justifications.map(j => h('label', { class: 'sx-check' },
          h('input', { type: 'checkbox', onchange: e => { e.target.checked ? picked.add(j.id) : picked.delete(j.id); btn.disabled = !picked.size; btn.textContent = picked.size ? `Make the case (${picked.size})` : 'Make the case'; } }),
          h('span', {}, j.text))))),
      footer: [h('span', { class: 'sx-muted sx-small' }, 'Managers approve exceptions for business reasons.'), btn],
    });
  }

  // ── 9. Debrief ──────────────────────────────────────────────────────────
  function debrief() {
    ui.clearToasts();
    const st = getState();
    const rep = score(st);
    const pct = rep.total / rep.max;
    const grade = pct >= 0.85 ? 'Natural closer' : pct >= 0.65 ? 'Solid first deal' : 'Learning the ropes';
    const ring = h('div', { class: 'sx-score-ring', style: { '--p': pct }, role: 'img', 'aria-label': `Score ${rep.total} out of ${rep.max}` }, h('strong', {}, rep.total), h('span', {}, `/ ${rep.max}`));
    const timeline = buildTimeline(st);
    const reflect = ['What surprised you about working in sales?', 'Which moment felt most like “you”?', 'What would you do differently next time?'];
    const answers = st.reflection || {};
    const areas = reflect.map((q, i) => h('label', { class: 'sx-reflect' }, h('span', {}, q), h('textarea', { rows: 2, 'data-i': i }, answers[i] || '')));
    const saved = h('span', { class: 'sx-muted sx-small', 'aria-live': 'polite' });
    ui.openPanel({
      title: 'Your day as a Junior Account Executive', eyebrow: 'Debrief · rubric ' + rep.rubric, size: 'xl', closable: false, className: 'sx-debrief',
      body: h('div', { class: 'sx-debrief-grid' },
        h('section', { class: 'sx-debrief-hero' }, ring, h('div', {},
          h('h3', {}, grade), h('p', {}, `Kopi Kita signed the Growth plan${st.discount ? ` with ${st.discount.pct}% off for ${st.discount.months} months` : ''}. ${rep.minutes != null ? `Time: ${rep.minutes} min.` : ''} Hints used: ${rep.hintsUsed}.`),
          h('p', { class: 'sx-muted sx-small' }, 'This is a learning score for this scenario, from a fixed rubric — not a judgement of your career fit.'))),
        h('section', {}, h('h3', {}, 'By skill'), rep.dimensions.map(d => h('div', { class: 'sx-dim' },
          h('div', { class: 'sx-dim-head' }, h('span', {}, d.label), h('span', {}, `${d.got} / ${d.max}`)),
          h('div', { class: 'sx-bar' }, h('span', { style: { width: (d.got / d.max * 100) + '%' } }))))),
        h('section', {}, h('h3', {}, 'What you did well'), rep.strengths.length ? h('ul', { class: 'sx-ticks' }, rep.strengths.map(s => h('li', {}, s))) : h('p', { class: 'sx-muted' }, '—')),
        h('section', {}, h('h3', {}, 'Try next time'), rep.improve.length ? h('ul', { class: 'sx-improve' }, rep.improve.map(i => h('li', {}, h('strong', {}, i.label), h('br'), i.tip))) : h('p', {}, 'A perfect run — nothing to improve in this scenario!')),
        h('section', { class: 'sx-wide' }, h('details', {}, h('summary', {}, 'Full breakdown'),
          h('table', { class: 'sx-table' }, h('tbody', {}, rep.items.map(i => h('tr', {}, h('td', {}, i.label), h('td', { class: 'sx-muted' }, i.note || ''), h('td', { class: 'sx-num' }, `${i.got}/${i.max}`))))))),
        h('section', {}, h('h3', {}, 'Your day'), h('ol', { class: 'sx-timeline' }, timeline.map(t => h('li', {}, h('span', { class: 'sx-time' }, t.time), t.label)))),
        h('section', {}, h('h3', {}, 'Keep learning'), h('ul', { class: 'sx-links' }, S.resources.map(r => h('li', {}, h('a', { href: r.url, target: '_blank', rel: 'noopener' }, r.title), h('span', { class: 'sx-muted sx-small' }, ' · ' + r.subject))))),
        h('section', { class: 'sx-wide' }, h('h3', {}, 'Reflect'), h('div', { class: 'sx-reflect-grid' }, areas),
          h('div', { class: 'sx-row-end' }, saved, h('button', { type: 'button', class: 'sx-btn sx-btn-ghost', onclick: () => {
            const a = {}; areas.forEach((l, i) => { a[i] = l.querySelector('textarea').value; });
            act({ type: 'reflect', answers: a }, { quiet: true }); saved.textContent = 'Saved ✓';
          } }, 'Save reflection')))),
      footer: [
        h('button', { type: 'button', class: 'sx-btn sx-btn-ghost', onclick: () => download(st, rep) }, 'Download report (JSON)'),
        h('button', { type: 'button', class: 'sx-btn sx-btn-primary', onclick: () => ui.confirm({ title: 'Play the mission again?', body: h('p', {}, 'Your current result is cleared from this browser. Download the report first if you want to keep it.'), ok: 'Play again', onOk: onReplay, onCancel: debrief }) }, 'Play again'),
      ],
    });
  }

  function buildTimeline(st) {
    const t0 = st.startedAt || st.events[0]?.at || 0;
    const fmt = at => { const s = Math.max(0, Math.round((at - t0) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
    const label = {
      start: 'Started the day', 'briefing-done': 'Briefing with Puan Aisyah', 'research-done': 'Researched the lead in the CRM', qualify: 'Qualified the deal (BANT)',
      'choose-plan': 'Recommended a plan', greet: 'Welcomed Encik Hafiz', opening: 'Opened the meeting', objection: 'Answered the price objection',
      negotiate: 'Negotiated', justify: 'Asked Puan Aisyah for approval', handoff: 'Sent the handoff to Onboarding', 'ring-bell': 'Rang the deal bell',
    };
    const out = [];
    let callStart = false;
    for (const e of st.events) {
      if (e.type === 'call-choice' && !callStart) { callStart = true; out.push({ time: fmt(e.at), label: 'Discovery call with Encik Hafiz' }); }
      else if (label[e.type]) {
        const last = out.at(-1);
        if (last?.label === label[e.type]) { last.label += ' (retry)'; continue; }
        out.push({ time: fmt(e.at), label: label[e.type] });
      }
    }
    return out;
  }

  function download(st, rep) {
    const blob = new Blob([JSON.stringify({ scenario: S.SCENARIO_ID, version: S.SCENARIO_VERSION, report: rep, events: st.events, reflection: st.reflection }, null, 2)], { type: 'application/json' });
    const a = h('a', { href: URL.createObjectURL(blob), download: 'careersim-sales-report.json' });
    document.body.append(a); a.click(); a.remove();
  }

  return { intro, resume, briefing, crm, phone, board, reception, meeting, approval, debrief };
}
