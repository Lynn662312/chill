// DOM layer of the sales module: HUD, panels, toasts, notebook, help, debrief.
// Design notes (see DESIGN.md): every panel says where you are and what to do
// next (visibility of status), uses the words of the job (match with the real
// world), can be closed with Esc or ✕ (user control), keeps the same layout
// everywhere (consistency), blocks impossible actions with a reason (error
// prevention), and shows options instead of asking you to remember them
// (recognition over recall).
import * as S from './scenario.js';

// ── tiny DOM helper ─────────────────────────────────────────────────────────
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'style' && typeof v === 'object') for (const [p, val] of Object.entries(v)) { if (p.startsWith('--')) el.style.setProperty(p, val); else el.style[p] = val; }
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}

const initials = name => name.replace(/^(Puan|Encik|Cik)\s+/, '').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
const AVATAR = { manager: '#7a4b8a', 'colleague-a': '#2f6f8f', 'colleague-b': '#8f6a2f', 'colleague-c': '#b0436e', receptionist: '#3d8f6a', customer: '#8a5a32', you: '#23443f', nurul: '#6a3d8f' };

export function speakerInfo(id) {
  if (id === 'customer') return { name: S.customer.name, role: S.customer.role, color: AVATAR.customer };
  if (id === 'nurul') return { name: 'Puan Nurul', role: 'Co-owner · Kopi Kita', color: AVATAR.nurul };
  if (id === 'you') return { name: 'You', role: S.role.title, color: AVATAR.you };
  const c = S.cast[id];
  return { name: c?.name || id, role: c?.role || '', color: AVATAR[id] || '#555' };
}

export function avatar(id, size = 44) {
  const s = speakerInfo(id);
  return h('span', { class: 'sx-avatar', style: { background: s.color, width: size + 'px', height: size + 'px', fontSize: Math.round(size * 0.38) + 'px' }, 'aria-hidden': 'true' }, initials(s.name));
}

export function createUi(root, { onGoTo, onHint, onToggleSound, onOverview, onReset, soundMuted }) {
  root.classList.add('sx');
  const hud = h('section', { class: 'sx-mission', 'aria-label': 'Mission' });
  const toolbar = h('nav', { class: 'sx-toolbar', 'aria-label': 'Tools' });
  const toasts = h('div', { class: 'sx-toasts', role: 'status', 'aria-live': 'polite' });
  const layer = h('div', { class: 'sx-layer' });
  const xpBadge = h('div', { class: 'sx-xp', 'aria-live': 'polite' });
  root.append(hud, toolbar, toasts, layer, xpBadge);

  // ── toolbar (labels + shortcut hints: flexibility & efficiency) ─────────
  const tb = (label, key, title, fn, extra = {}) => {
    const b = h('button', { type: 'button', class: 'sx-tool', title: `${title} (${key})`, 'aria-keyshortcuts': key, onclick: () => { fn(); b.blur(); }, ...extra },
      h('span', { class: 'sx-tool-label' }, label), h('kbd', {}, key));
    toolbar.append(b);
    return b;
  };
  const buttons = {
    notebook: tb('Notebook', 'N', 'Your notebook: facts, needs and numbers', () => toggleNotebook()),
    hint: tb('Ask Daniel', 'Q', 'Ask your mentor for a hint', () => onHint()),
    overview: tb('Overview', 'V', 'See the whole office', () => onOverview(), { 'aria-pressed': 'false' }),
    reset: tb('Reset', 'R', 'Back to the entrance', () => onReset()),
    sound: tb(soundMuted ? 'Sound off' : 'Sound on', 'M', 'Mute or unmute sounds', () => onToggleSound(), { 'aria-pressed': String(!soundMuted) }),
    help: tb('Help', '?', 'Controls and how the mission works', () => showHelp()),
  };

  // ── Mission HUD (visibility of system status) ───────────────────────────
  let collapsed = false;
  function renderMission(state, objectives, progress, xp) {
    hud.replaceChildren();
    if (state.stage === 'intro' || state.stage === 'debrief') { hud.hidden = true; return; }
    hud.hidden = false;
    const cur = objectives.find(o => o.status === 'current');
    const done = objectives.filter(o => o.status === 'done').length;
    hud.append(
      h('header', { class: 'sx-mission-head' },
        h('div', {},
          h('div', { class: 'sx-eyebrow' }, `${S.role.title} · BeliFlow`),
          h('div', { class: 'sx-mission-title' }, 'The Kopi Kita Deal')),
        h('button', { type: 'button', class: 'sx-icon-btn', 'aria-expanded': String(!collapsed), title: collapsed ? 'Show objectives' : 'Hide objectives',
          onclick: () => { collapsed = !collapsed; renderMission(state, objectives, progress, xp); } }, collapsed ? '▾' : '▴')),
      h('div', { class: 'sx-progress', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': objectives.length, 'aria-valuenow': done, 'aria-label': 'Mission progress' },
        h('span', { style: { width: Math.round(progress * 100) + '%' } })),
      cur && h('div', { class: 'sx-current' },
        h('div', { class: 'sx-step-count' }, `Step ${done + 1} of ${objectives.length} · ${cur.place}`),
        h('div', { class: 'sx-objective' }, cur.objective),
        cur.target && h('button', { type: 'button', class: 'sx-btn sx-btn-primary sx-go', onclick: () => onGoTo(cur.target) }, 'Walk there', h('span', { 'aria-hidden': 'true' }, ' →'))),
      !collapsed && h('ol', { class: 'sx-steps' }, objectives.map(o =>
        h('li', { class: 'sx-step is-' + o.status, 'aria-current': o.status === 'current' ? 'step' : null },
          h('span', { class: 'sx-step-dot', 'aria-hidden': 'true' }, o.status === 'done' ? '✓' : ''),
          h('span', {}, o.title, o.status === 'done' ? h('span', { class: 'sr-only' }, ' (done)') : null)))),
    );
    xpBadge.textContent = `★ ${xp} XP`;
  }

  // ── Toasts / feedback ───────────────────────────────────────────────────
  const KIND = { coach: ['Daniel’s tip', '💡'], success: ['Nice work', '✓'], info: ['Update', 'ℹ'], blocked: ['Not yet', '⚠'] };
  function feedback(fb, ms) {
    if (!fb?.text) return;
    const [title, icon] = KIND[fb.kind] || KIND.info;
    const t = h('div', { class: 'sx-toast sx-' + fb.kind },
      h('span', { class: 'sx-toast-icon', 'aria-hidden': 'true' }, icon),
      h('div', {}, h('strong', {}, title), h('p', {}, fb.text)),
      h('button', { type: 'button', class: 'sx-toast-x', 'aria-label': 'Dismiss', onclick: () => t.remove() }, '✕'));
    toasts.append(t);
    while (toasts.children.length > 3) toasts.firstChild.remove();
    const life = ms ?? (fb.kind === 'coach' ? 9000 : fb.kind === 'blocked' ? 6000 : 5000);
    setTimeout(() => t.classList.add('is-out'), life);
    setTimeout(() => t.remove(), life + 400);
  }
  function clearToasts() { toasts.replaceChildren(); }
  function xpPop(n) {
    if (!n) return;
    const p = h('div', { class: 'sx-xp-pop', 'aria-hidden': 'true' }, `+${n} XP`);
    root.append(p);
    setTimeout(() => p.remove(), 1400);
  }

  // ── Panels (one at a time; Esc / ✕ always closes if closable) ───────────
  let panel = null; // { el, onClose, closable, keys }
  const listeners = new Set();
  function openPanel({ title, eyebrow, body, footer, size = 'md', closable = true, onClose, keys, className = '', label }) {
    closePanel(true);
    const titleId = 'sx-t-' + Math.random().toString(36).slice(2, 8);
    const el = h('div', { class: `sx-panel sx-${size} ${className}`, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId, 'aria-label': label },
      h('header', { class: 'sx-panel-head' },
        h('div', {}, eyebrow && h('div', { class: 'sx-eyebrow' }, eyebrow), h('h2', { id: titleId }, title)),
        closable && h('button', { type: 'button', class: 'sx-icon-btn sx-close', 'aria-label': 'Close (Esc)', title: 'Close (Esc)', onclick: () => closePanel() }, '✕')),
      h('div', { class: 'sx-panel-body' }, body),
      footer && h('footer', { class: 'sx-panel-foot' }, footer));
    const scrim = h('div', { class: 'sx-scrim' }, el);
    layer.replaceChildren(scrim);
    panel = { el: scrim, onClose, closable, keys };
    listeners.forEach(fn => fn(true));
    requestAnimationFrame(() => (el.querySelector('[data-autofocus]') || el.querySelector('button:not(.sx-close), input, select, textarea') || el).focus?.({ preventScroll: true }));
    return el;
  }
  function closePanel(silent = false) {
    if (!panel) return;
    const p = panel; panel = null;
    p.el.remove();
    if (!silent) { p.onClose?.(); listeners.forEach(fn => fn(false)); }
  }
  const isOpen = () => !!panel;
  function onPanelChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

  // Numbered options (1–4 keys) — a consistent choice pattern everywhere.
  function optionList(options, onPick, { disabled = () => false } = {}) {
    const list = h('div', { class: 'sx-options', role: 'group' });
    options.forEach((o, i) => {
      const b = h('button', { type: 'button', class: 'sx-option', 'data-key': String(i + 1), disabled: disabled(o) || null, onclick: () => onPick(o, b) },
        h('kbd', { 'aria-hidden': 'true' }, String(i + 1)), h('span', {}, o.text));
      list.append(b);
    });
    return list;
  }

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const typing = e.target.closest?.('input, textarea, select');
    if (panel) {
      if (e.key === 'Escape' && panel.closable) { e.preventDefault(); closePanel(); return; }
      if (typing) return;
      if (/^[1-9]$/.test(e.key)) {
        const b = panel.el.querySelector(`.sx-option[data-key="${e.key}"]:not([disabled])`);
        if (b) { e.preventDefault(); b.click(); return; }
      }
      if ((e.key === 'Enter' || e.key === ' ') && e.target === document.body) {
        const next = panel.el.querySelector('[data-next]:not([disabled])');
        if (next) { e.preventDefault(); next.click(); }
      }
      panel.keys?.(e);
      return;
    }
    if (typing) return;
    if (e.key === 'n' || e.key === 'N') { e.preventDefault(); toggleNotebook(); }
    else if (e.key === 'q' || e.key === 'Q') { e.preventDefault(); onHint(); }
    else if (e.key === 'm' || e.key === 'M') { e.preventDefault(); onToggleSound(); }
    else if (e.key === '?' || e.key === 'F1') { e.preventDefault(); showHelp(); }
  });

  // ── Dialogue (a speaker line at a time) ─────────────────────────────────
  function dialogue({ speaker, lines, title, eyebrow, onDone, closable = true, after }) {
    let i = 0;
    const text = h('p', { class: 'sx-line', 'aria-live': 'polite' });
    const count = h('span', { class: 'sx-count' });
    const nextBtn = h('button', { type: 'button', class: 'sx-btn sx-btn-primary', 'data-next': true, 'data-autofocus': true, onclick: () => step(1) });
    const backBtn = h('button', { type: 'button', class: 'sx-btn sx-btn-ghost', onclick: () => step(-1) }, '← Back');
    const s = speakerInfo(speaker);
    function render() {
      text.textContent = lines[i];
      count.textContent = `${i + 1} / ${lines.length}`;
      nextBtn.textContent = i === lines.length - 1 ? (after ? 'Continue' : 'Done') : 'Next';
      backBtn.disabled = i === 0;
    }
    function step(d) {
      if (i + d >= lines.length) { closePanel(true); listeners.forEach(fn => fn(false)); onDone?.(); return; }
      i = Math.max(0, i + d); render();
    }
    openPanel({
      title: title || s.name, eyebrow: eyebrow || s.role, closable, size: 'sm', className: 'sx-dialogue',
      body: h('div', { class: 'sx-speech' }, avatar(speaker, 56), h('div', {}, h('div', { class: 'sx-speaker' }, s.name), text)),
      footer: [backBtn, count, nextBtn],
    });
    render();
  }

  // ── Learn card: theory linked to the moment it was used ─────────────────
  function learnCard(card, onDone) {
    openPanel({
      title: card.title, eyebrow: `Learn · ${card.subject}`, size: 'sm', className: 'sx-learn',
      body: h('div', {}, h('div', { class: 'sx-learn-art', 'aria-hidden': 'true' }, '📘'), h('p', {}, card.text)),
      footer: [h('span', { class: 'sx-muted' }, 'Saved to your notebook'), h('button', { type: 'button', class: 'sx-btn sx-btn-primary', 'data-next': true, 'data-autofocus': true, onclick: () => { closePanel(true); listeners.forEach(fn => fn(false)); onDone?.(); } }, 'Got it')],
      onClose: onDone,
    });
  }

  // ── Confirm (error prevention for consequential actions) ────────────────
  function confirm({ title, body, ok = 'Confirm', cancel = 'Go back', onOk, onCancel }) {
    openPanel({
      title, eyebrow: 'Check before sending', size: 'sm', className: 'sx-confirm', body,
      footer: [h('button', { type: 'button', class: 'sx-btn sx-btn-ghost', onclick: () => { closePanel(true); onCancel?.(); } }, cancel),
        h('button', { type: 'button', class: 'sx-btn sx-btn-primary', 'data-autofocus': true, onclick: () => { closePanel(true); listeners.forEach(fn => fn(false)); onOk(); } }, ok)],
      onClose: onCancel,
    });
  }

  // ── Notebook (recognition rather than recall) ───────────────────────────
  let notebookState = null, learned = [];
  function setNotebook(state, learnedCards) { notebookState = state; learned = learnedCards; }
  function toggleNotebook() {
    if (panel?.el.querySelector('.sx-notebook')) { closePanel(); return; }
    const st = notebookState;
    if (!st) return;
    const pins = st.pins.map(id => S.crm.facts.find(f => f.id === id)).filter(Boolean);
    const needs = st.call.revealed.map(id => ({ id, ...S.needs[id] }));
    const sec = (title, items, empty) => h('section', {}, h('h3', {}, title), items.length ? h('ul', {}, items) : h('p', { class: 'sx-muted' }, empty));
    openPanel({
      title: 'Notebook', eyebrow: 'Everything you’ve found so far', size: 'md', className: 'sx-notebook',
      body: h('div', { class: 'sx-notebook-grid' },
        sec('Pinned from the CRM', pins.map(f => h('li', {}, '📌 ', f.label)), 'Nothing pinned yet — research the lead in the CRM.'),
        sec('What the customer told you', needs.map(n => h('li', {}, h('span', { class: 'sx-chip sx-chip-' + n.bant }, n.bant.toUpperCase()), ' ', n.label)), 'Nothing yet — you’ll learn this on the discovery call.'),
        sec('Key numbers', [
          h('li', {}, `Orders / month: ${st.pins.includes('volume') ? S.customerNumbers.orders : '?'}`),
          h('li', {}, `Average order: ${st.pins.includes('volume') ? 'RM' + S.customerNumbers.aov : '?'}`),
          h('li', {}, `Your discount authority: up to ${S.negotiation.authority.maxDiscount}% for ${S.negotiation.authority.maxMonths} months`),
          st.plan && h('li', {}, `Recommended plan: ${S.plans.find(p => p.id === st.plan).name}`),
          st.discount && h('li', {}, `Agreed: ${st.discount.pct}% off for ${st.discount.months} months${st.discount.approved ? ' (approved by Puan Aisyah)' : ''}`),
        ].filter(Boolean), ''),
        sec('Learn cards', learned.map(c => h('li', {}, h('strong', {}, c.title), h('span', { class: 'sx-muted' }, ` · ${c.subject}`), h('br'), c.text)), 'Learn cards appear as you complete steps.'),
      ),
    });
  }

  // ── Help / playbook (help & documentation) ──────────────────────────────
  function showHelp() {
    if (panel?.el.querySelector('.sx-help')) { closePanel(); return; }
    const k = (keys, what) => h('tr', {}, h('td', {}, keys.map(x => h('kbd', {}, x))), h('td', {}, what));
    openPanel({
      title: 'How to play', eyebrow: 'Help', size: 'md', className: 'sx-help',
      body: h('div', { class: 'sx-help-grid' },
        h('section', {}, h('h3', {}, 'Moving around'), h('table', { class: 'sx-keys' }, h('tbody', {},
          k(['W', 'A', 'S', 'D'], 'Walk (or arrow keys) · hold Shift to hurry'),
          k(['Click'], 'Walk to a spot, or click a glowing object to use it'),
          k(['E'], 'Use the highlighted object · Tab picks another nearby'),
          k(['Drag'], 'Turn the camera · mouse wheel zooms'),
          k(['V'], 'Overview of the whole office'),
          k(['R'], 'Back to the entrance')))),
        h('section', {}, h('h3', {}, 'Mission tools'), h('table', { class: 'sx-keys' }, h('tbody', {},
          k(['N'], 'Notebook — everything you’ve learned'),
          k(['Q'], 'Ask Daniel (your mentor) for a hint'),
          k(['1', '2', '3'], 'Pick a numbered option in a conversation'),
          k(['Esc'], 'Close a window (your progress is kept)'),
          k(['M'], 'Sound on / off')))),
        h('section', { class: 'sx-help-wide' }, h('h3', {}, 'How this works'),
          h('ul', {},
            h('li', {}, 'Follow the objective at the top-left. “Walk there” takes you to the right place.'),
            h('li', {}, 'You can’t fail. A weak choice gets a tip from Daniel and you try again — but your first choices count towards the debrief.'),
            h('li', {}, 'The debrief uses a fixed rubric: Task accuracy 35 · Evidence 25 · Communication 20 · Process & ethics 20. It is a learning score for this scenario, not a judgement of your career fit.'),
            h('li', {}, 'Progress saves automatically in this browser. Everything here — company, people, prices — is fictional training content.'))),
      ),
    });
  }

  function setSoundLabel(muted) {
    buttons.sound.querySelector('.sx-tool-label').textContent = muted ? 'Sound off' : 'Sound on';
    buttons.sound.setAttribute('aria-pressed', String(!muted));
  }
  function setOverview(on) { buttons.overview.setAttribute('aria-pressed', String(on)); }

  return { renderMission, feedback, clearToasts, xpPop, openPanel, closePanel, isOpen, onPanelChange, optionList, dialogue, learnCard, confirm, setNotebook, toggleNotebook, showHelp, setSoundLabel, setOverview, layer, root };
}
