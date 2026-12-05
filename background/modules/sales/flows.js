// Start screen, help, End Day and the honest debrief (storyboard §1 and §6).
import * as S from './scenario.js';
import { score, moments, clock, funnel } from './engine.js';
import { h } from './ui.js';

export function createFlows({ ui, act, getState, onRestart, voice, settings }) {
  // ── Title screen: CAREER SIM + pick a role ──────────────────────────────
  function intro() {
    const r = S.role;
    ui.openPanel({ kind: 'intro', title: 'CAREER SIM', eyebrow: 'Try your first day before you choose a career', size: 'lg', closable: false, className: 'sx-intro',
      body: h('div', { class: 'sx-intro-grid' },
        h('div', {},
          h('p', { class: 'sx-lead' }, r.summary),
          h('h3', {}, 'Today you will'), h('ul', { class: 'sx-ticks' }, r.responsibilities.map(x => h('li', {}, x))),
          h('h3', {}, 'What people find hard'), h('ul', {}, r.hard.map(x => h('li', {}, x)))),
        h('aside', { class: 'sx-intro-side' },
          h('button', { type: 'button', class: 'sx-role sx-role-on', 'data-autofocus': true, onclick: () => { ui.closePanel(); act({ type: 'start' }); } },
            h('strong', {}, 'Become a Sales →'), h('span', {}, `Sales Executive · ${r.duration}`)),
          h('button', { type: 'button', class: 'sx-role', disabled: true, title: 'The Product Analyst day is being built in the same office' }, h('strong', {}, 'Become a Product Analyst'), h('span', {}, 'Coming soon')),
          h('h3', {}, 'Connects to your subjects'), h('div', { class: 'sx-tags' }, r.subjects.map(x => h('span', { class: 'sx-tag' }, x))),
          h('p', { class: 'sx-small sx-muted' }, voice.canListen ? '🎤 Calls are voice-only: allow your microphone when asked. You can switch to typing in Help.' : '⌨ Your browser can’t use the microphone here, so you’ll type on calls instead.'),
          h('p', { class: 'sx-small sx-muted' }, 'Fictional company, people and prices. Every character speaks plain, everyday English.'))),
      footer: [h('span', { class: 'sx-muted sx-small' }, 'W A S D to walk · drag to look · E to use · V overview · ? help')] });
  }

  function resume() {
    const st = getState();
    ui.openPanel({ kind: 'resume', title: 'Welcome back', eyebrow: 'Day 1 · Sales Executive', size: 'sm',
      body: h('div', {}, h('p', {}, `Your day is saved at ${clock(st.t)}. The clock starts again when you continue.`)),
      footer: [h('button', { type: 'button', class: 'sx-btn sx-btn-ghost', onclick: () => ui.confirm({ title: 'Start a new day?', body: h('p', {}, 'This clears your saved day.'), ok: 'Start over', danger: true, onOk: onRestart, onCancel: resume }) }, 'Start over'),
        h('button', { type: 'button', class: 'sx-btn sx-btn-primary', 'data-autofocus': true, onclick: () => ui.closePanel() }, 'Continue')] });
  }

  // ── Help ────────────────────────────────────────────────────────────────
  function help() {
    if (ui.isOpen('help')) { ui.closePanel(); return; }
    const k = (keys, what) => h('tr', {}, h('td', {}, keys.map(x => h('kbd', {}, x))), h('td', {}, what));
    const typeToggle = h('input', { type: 'checkbox', checked: settings.typeOnCalls || null, disabled: !voice.canListen || null, onchange: e => settings.setTypeOnCalls(e.target.checked) });
    ui.openPanel({ kind: 'help', title: 'How to play', eyebrow: 'Help · the clock is paused', size: 'md', className: 'sx-help',
      body: h('div', { class: 'sx-help-grid' },
        h('section', {}, h('h3', {}, 'Moving & using things'), h('table', { class: 'sx-keys' }, h('tbody', {},
          k(['W', 'A', 'S', 'D'], 'Walk · Shift to hurry'), k(['Drag'], 'Look around · wheel to zoom'),
          k(['E'], 'Use what’s highlighted (laptop, phone, Handbook, HDMI…)'), k(['V'], 'Overview / follow camera'), k(['R'], 'Back to the entrance')))),
        h('section', {}, h('h3', {}, 'Talking & tools'), h('table', { class: 'sx-keys' }, h('tbody', {},
          k(['T'], 'Type to the nearest person (or your call)'), k(['🎤'], 'Speak instead of typing'),
          k(['B'], 'Handbook — tasks & passwords'), k(['N'], 'Notes (notes.txt)'), k(['P'], 'Your phone'), k(['Esc'], 'Close a window')))),
        h('section', { class: 'sx-help-wide' }, h('h3', {}, 'How the day works'), h('ul', {},
          h('li', {}, 'Nobody tells you which button to press. Read your Handbook, use the laptop and phone, and talk to people like you would at work.'),
          h('li', {}, 'People only hear you when you’re close to them, or on the phone. Talk in your own words.'),
          h('li', {}, 'At 20:00 the meeting starts in the left glass room. Nobody teleports you — carry your laptop there and plug into the HDMI cable.'),
          h('li', {}, 'End Day whenever you like. Doing nothing scores 0 — the score only counts what you actually did.'))),
        h('section', { class: 'sx-help-wide' }, h('h3', {}, 'Accessibility'),
          h('label', { class: 'sx-check' }, typeToggle, h('span', {}, 'Let me type during phone calls instead of speaking')),
          !voice.canListen && h('p', { class: 'sx-muted sx-small' }, 'Typing is on because this browser has no speech recognition.'))) });
  }

  // ── End Day (storyboard §6: finalize warning) ───────────────────────────
  function endDay() {
    ui.confirm({ title: 'Finalize score?', danger: true, ok: 'Finalize score', cancel: 'Keep working',
      body: h('p', {}, 'If you choose to finalize score, this session will end and you have to start a new simulation!'),
      onOk: () => act({ type: 'end-day' }) });
  }

  // ── Debrief ─────────────────────────────────────────────────────────────
  function debrief() {
    ui.clearToasts();
    const st = getState();
    const rep = score(st);
    const pct = rep.total / rep.max;
    const f = funnel(st);
    const ring = h('div', { class: 'sx-score-ring', style: { '--p': pct }, role: 'img', 'aria-label': `Score ${rep.total} out of ${rep.max}` }, h('strong', {}, rep.total), h('span', {}, `/ ${rep.max}`));
    const card = (title, text, cls) => h('section', { class: 'sx-fb ' + cls }, h('h3', {}, title), h('p', {}, text));
    const reflect = ['Which part did you enjoy?', 'Which part drained you?', 'Would you try this again?'];
    const answers = st.reflection || {};
    const areas = reflect.map((q, i) => h('label', { class: 'sx-reflect' }, h('span', {}, q), h('textarea', { rows: 2 }, answers[i] || '')));
    const saved = h('span', { class: 'sx-muted sx-small', 'aria-live': 'polite' });
    const ms = moments(st);
    ui.openPanel({ kind: 'debrief', title: 'Your first day in sales', eyebrow: `End of day · ${clock(st.endedAt ?? st.t)} · rubric ${rep.rubric}`, size: 'xl', closable: false, className: 'sx-debrief',
      body: h('div', { class: 'sx-debrief-grid' },
        h('section', { class: 'sx-debrief-hero' }, ring, h('div', {},
          h('h3', {}, rep.hasActivity ? `${f.dials} calls · ${f.buyers} buyers · RM ${f.value.toLocaleString('en-MY')} agreed` : 'No work recorded today'),
          h('div', { class: 'sx-dims' }, rep.dimensions.map(d => h('div', { class: 'sx-dim' },
            h('div', { class: 'sx-dim-head' }, h('span', {}, d.label), h('span', {}, `${d.got} / ${d.max}`)),
            h('div', { class: 'sx-bar' }, h('span', { style: { width: (d.got / d.max * 100) + '%' } }))))),
          h('p', { class: 'sx-muted sx-small' }, 'This score only describes this one session — not you, and not whether you’ll be good at sales.'))),
        card('What you did great', rep.feedback.great, 'is-great'),
        card('What to improve', rep.feedback.improve, 'is-improve'),
        card('Career fit', rep.feedback.fit, 'is-fit'),
        h('section', {}, h('h3', {}, 'Moments that mattered'), ms.length
          ? h('ol', { class: 'sx-timeline' }, ms.map(m => h('li', { class: 'is-' + m.tone }, h('span', { class: 'sx-time' }, clock(m.t)), m.text)))
          : h('p', { class: 'sx-muted' }, 'Nothing happened yet.')),
        h('section', {}, h('h3', {}, 'Your funnel'), h('table', { class: 'sx-table' }, h('tbody', {},
          [['Calls made', f.dials], ['Different numbers', f.distinct], ['Dead lines / “no”', f.dead], ['Real buyers reached', f.buyers], ['Deals agreed', f.deals]].map(([a, b]) => h('tr', {}, h('td', {}, a), h('td', { class: 'sx-num' }, b))))),
          f.distinct ? h('p', { class: 'sx-muted sx-small' }, `Conversion: ${f.buyers} buyers ÷ ${f.distinct} numbers = ${Math.round(f.buyers / f.distinct * 100)}%. Alex’s last week: 1 deal from 60 calls.`) : null),
        h('section', {}, h('h3', {}, 'Learn cards you collected'), st.learn.length
          ? h('ul', { class: 'sx-learned' }, st.learn.map(id => S.learnCards[id]).filter(Boolean).map(c => h('li', {}, h('strong', {}, c.title), h('span', { class: 'sx-tag' }, c.subject), h('p', {}, c.text))))
          : h('p', { class: 'sx-muted' }, 'You collect these as you use real sales skills.')),
        h('section', {}, h('h3', {}, 'Keep learning'), h('ul', { class: 'sx-links' }, S.resources.map(r => h('li', {}, h('a', { href: r.url, target: '_blank', rel: 'noopener' }, r.title), h('span', { class: 'sx-muted sx-small' }, ' · ' + r.subject))))),
        h('section', { class: 'sx-wide' }, h('details', {}, h('summary', {}, 'Full score breakdown'),
          h('table', { class: 'sx-table' }, h('tbody', {}, rep.items.map(i => h('tr', {}, h('td', {}, i.label), h('td', { class: 'sx-muted' }, i.note || ''), h('td', { class: 'sx-num' }, `${i.got}/${i.max}`))))))),
        h('section', { class: 'sx-wide' }, h('h3', {}, 'Reflect (not scored)'), h('div', { class: 'sx-reflect-grid' }, areas),
          h('div', { class: 'sx-row-end' }, saved, h('button', { type: 'button', class: 'sx-btn sx-btn-ghost', onclick: () => {
            const a = {}; areas.forEach((l, i) => { a[i] = l.querySelector('textarea').value; });
            act({ type: 'reflect', answers: a }, { quiet: true }); saved.textContent = 'Saved ✓';
          } }, 'Save reflection')))),
      footer: [
        h('button', { type: 'button', class: 'sx-btn sx-btn-ghost', onclick: () => download(st, rep) }, 'Download report (JSON)'),
        h('button', { type: 'button', class: 'sx-btn sx-btn-primary', onclick: onRestart }, 'Retry')] });
  }

  function download(st, rep) {
    const blob = new Blob([JSON.stringify({ scenario: S.SCENARIO_ID, version: S.SCENARIO_VERSION, report: rep, events: st.events, reflection: st.reflection }, null, 2)], { type: 'application/json' });
    const a = h('a', { href: URL.createObjectURL(blob), download: 'careersim-sales-day.json' });
    document.body.append(a); a.click(); a.remove();
  }

  return { intro, resume, help, endDay, debrief };
}
