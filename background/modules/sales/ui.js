// DOM layer, following the storyboard's minimal HUD (spec §1):
//   top-right   → meeting clock · view toggle · End Day (+ help, sound)
//   top-center  → live caption of whoever is speaking (+ repeat)
//   bottom      → "Say or type something…" + mic + send · Notes · Phone · Handbook
// Panels (laptop, phones, handbook, debrief) open on top; Esc or ✕ closes them.
import * as S from './scenario.js';

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'style' && typeof v === 'object') for (const [p, val] of Object.entries(v)) { if (p.startsWith('--')) el.style.setProperty(p, val); else el.style[p] = val; }
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}

const COLORS = { elena: '#7a4b8a', richard: '#2f4a6d', alex: '#a2683c', reception: '#3d8f6a', sarah: '#b0436e', meilin: '#c2703d', marcus: '#2f7a5a', tan: '#7a3b2f', mom: '#c24d7a', you: '#23443f', stranger: '#666', system: '#555' };
export function speakerInfo(id) {
  if (id === 'you') return { name: 'You', role: S.role.title, color: COLORS.you };
  if (id === 'stranger') return { name: 'Shop owner', role: 'Cold call', color: COLORS.stranger };
  if (id === 'system') return { name: 'Phone', role: '', color: COLORS.system };
  const c = S.cast[id];
  return { name: c?.name || id, role: c?.role || '', color: COLORS[id] || '#555' };
}
const initials = name => name.replace(/^(Manager|Boss|Sales|Agency Rep|Bakery Auntie|Cafe Owner|Furniture Boss)\s+/, '').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
export function avatar(id, size = 40) {
  const s = speakerInfo(id);
  return h('span', { class: 'sx-avatar', style: { background: s.color, width: size + 'px', height: size + 'px', fontSize: Math.round(size * 0.38) + 'px' }, 'aria-hidden': 'true' }, initials(s.name));
}

export function createUi(root, handlers) {
  root.classList.add('sx');
  const caption = h('section', { class: 'sx-caption', 'aria-live': 'polite', hidden: true });
  const top = h('nav', { class: 'sx-top', 'aria-label': 'Day controls' });
  const toasts = h('div', { class: 'sx-toasts', role: 'status', 'aria-live': 'polite' });
  const layer = h('div', { class: 'sx-layer' });
  const bottom = h('section', { class: 'sx-bottom', 'aria-label': 'Talk and tools' });
  root.append(top, toasts, layer, bottom);
  // Keep the office's interaction prompt clear of the bottom stack (captions + call banner + talk bar).
  new ResizeObserver(() => document.documentElement.style.setProperty('--sx-bottom-h', (bottom.hidden ? 0 : bottom.offsetHeight) + 'px')).observe(bottom);

  // ── Top-right ───────────────────────────────────────────────────────────
  const clockChip = h('div', { class: 'sx-clock', title: 'Time until the 20-minute meeting' });
  const viewBtn = h('button', { type: 'button', class: 'sx-top-btn', title: 'Switch view (V)', onclick: () => handlers.onView() }, 'Overview', h('kbd', {}, 'V'));
  const endBtn = h('button', { type: 'button', class: 'sx-top-btn sx-end', onclick: () => handlers.onEndDay() }, 'End Day');
  const helpBtn = h('button', { type: 'button', class: 'sx-top-btn sx-icon', title: 'Help (?)', 'aria-label': 'Help', onclick: () => handlers.onHelp() }, '?');
  const soundBtn = h('button', { type: 'button', class: 'sx-top-btn sx-icon', title: 'Sound and voices (M)', 'aria-label': 'Sound', 'aria-pressed': 'true', onclick: () => handlers.onSound() }, '🔊');
  top.append(clockChip, viewBtn, soundBtn, helpBtn, endBtn);

  // ── Caption (who is talking) ────────────────────────────────────────────
  let lastLine = null, capTimer = null;
  function showLine(line) {
    lastLine = line;
    const s = speakerInfo(line.speaker);
    caption.replaceChildren(
      avatar(line.speaker, 34),
      h('div', { class: 'sx-cap-text' }, h('strong', {}, s.name, line.channel === 'call' ? h('span', { class: 'sx-cap-tag' }, ' · on the phone') : null), h('p', {}, line.text)),
      h('button', { type: 'button', class: 'sx-cap-repeat', title: 'Hear it again', 'aria-label': 'Repeat', onclick: () => handlers.onRepeat(lastLine) }, '↻'));
    caption.hidden = false;
    caption.classList.toggle('is-call', line.channel === 'call');
    clearTimeout(capTimer);
    capTimer = setTimeout(() => { caption.hidden = true; }, Math.max(5000, line.text.length * 70));
  }

  // ── Bottom bar ──────────────────────────────────────────────────────────
  const banner = h('div', { class: 'sx-call-banner', hidden: true });
  const input = h('input', { type: 'text', class: 'sx-say', placeholder: 'Say or type something…', 'aria-label': 'Say something', maxlength: 300, autocomplete: 'off' });
  const mic = h('button', { type: 'button', class: 'sx-mic', title: 'Speak (hold Space while the box is empty, or click)', 'aria-label': 'Speak with the microphone', onclick: () => handlers.onMic() }, '🎤');
  const send = h('button', { type: 'button', class: 'sx-send', onclick: () => submit() }, 'Send');
  const tool = (label, key, fn) => h('button', { type: 'button', class: 'sx-tool', title: `${label} (${key})`, onclick: fn }, label, h('kbd', {}, key));
  const badge = h('span', { class: 'sx-badge', hidden: true });
  const phoneBtn = tool('Phone', 'P', () => handlers.onPhone());
  phoneBtn.append(badge);
  bottom.append(caption, banner,
    h('div', { class: 'sx-talkrow' },
      h('form', { class: 'sx-pill', onsubmit: e => { e.preventDefault(); submit(); } }, input, mic, send),
      tool('Notes', 'N', () => handlers.onNotes()), phoneBtn, tool('Handbook', 'B', () => handlers.onHandbook())));
  function submit() {
    const text = input.value.trim();
    if (!text || input.disabled) return;
    input.value = '';
    handlers.onSay(text);
  }
  input.addEventListener('keydown', e => { if (e.key === 'Escape') { input.blur(); handlers.onFocusWorld(); } });

  let bannerKey = '';
  function setTalk({ target, voiceOnly, onCall, callWith, listening }) {
    input.placeholder = voiceOnly ? 'Voice mode only — tap the mic to speak' : target ? `Say something to ${target}…` : 'Say or type something…';
    input.disabled = !!voiceOnly;
    send.disabled = !!voiceOnly;
    mic.classList.toggle('is-on', !!listening);
    mic.setAttribute('aria-pressed', String(!!listening));
    banner.hidden = !onCall;
    // Rebuild only when it changes, so the Hang up button stays put under the cursor.
    const key = onCall ? `${callWith}|${!!voiceOnly}` : '';
    if (key === bannerKey) return;
    bannerKey = key;
    if (onCall) banner.replaceChildren(
      h('span', { class: 'sx-dot', 'aria-hidden': 'true' }), h('strong', {}, `On a call with ${callWith}`),
      h('span', {}, voiceOnly ? ' · Voice mode only! Tap the 🎤 button to speak.' : ' · Speak or type your reply.'),
      h('button', { type: 'button', class: 'sx-btn sx-btn-danger sx-btn-sm', onclick: () => handlers.onHangup() }, 'Hang up'));
  }
  function setDraft(text) { input.value = text; }
  function focusSay() { if (!input.disabled) input.focus(); }

  function setClock(text, urgent) { clockChip.textContent = text; clockChip.classList.toggle('is-urgent', !!urgent); }
  function setBadge(n) { badge.hidden = !n; badge.textContent = n > 9 ? '9+' : String(n); }
  function setRinging(on) { phoneBtn.classList.toggle('is-ringing', !!on); }
  function setOverview(on) { viewBtn.firstChild.textContent = on ? 'Follow' : 'Overview'; }
  function setSound(on) { soundBtn.textContent = on ? '🔊' : '🔇'; soundBtn.setAttribute('aria-pressed', String(on)); }
  function setHudVisible(on) { top.hidden = !on; bottom.hidden = !on; }

  // ── Toasts ──────────────────────────────────────────────────────────────
  const KIND = { coach: ['Tip', '💡'], success: ['Nice', '✓'], info: ['Update', 'ℹ'], blocked: ['Not yet', '⚠'], warn: ['Heads up', '⚠'] };
  function feedback(fb, ms) {
    if (!fb?.text) return;
    const [title, icon] = KIND[fb.kind] || KIND.info;
    toast(h('div', { class: 'sx-toast sx-' + fb.kind }, h('span', { class: 'sx-toast-icon', 'aria-hidden': 'true' }, icon), h('div', {}, h('strong', {}, fb.title || title), h('p', {}, fb.text))), ms ?? 5500);
  }
  function chatToast(who, text, onOpen) {
    const s = speakerInfo(who);
    toast(h('button', { type: 'button', class: 'sx-toast sx-chat', onclick: onOpen }, avatar(who, 30), h('div', {}, h('strong', {}, `💬 ${s.name}`), h('p', {}, text))), 7000);
  }
  function learnToast(card) {
    toast(h('div', { class: 'sx-toast sx-learn' }, h('span', { class: 'sx-toast-icon', 'aria-hidden': 'true' }, '📘'),
      h('div', {}, h('strong', {}, `You just used: ${card.subject}`), h('p', {}, h('b', {}, card.title), ' — ', card.text))), 11000);
  }
  function toast(el, ms) {
    const x = h('button', { type: 'button', class: 'sx-toast-x', 'aria-label': 'Dismiss', onclick: () => el.remove() }, '✕');
    el.append(x);
    toasts.append(el);
    while (toasts.children.length > 4) toasts.firstChild.remove();
    setTimeout(() => el.classList.add('is-out'), ms);
    setTimeout(() => el.remove(), ms + 400);
  }
  const clearToasts = () => toasts.replaceChildren();

  // ── Panels ──────────────────────────────────────────────────────────────
  let panel = null;
  const listeners = new Set();
  function openPanel({ title, eyebrow, body, footer, size = 'md', closable = true, onClose, className = '', kind = '' }) {
    closePanel(true);
    const titleId = 'sx-t-' + Math.random().toString(36).slice(2, 8);
    const el = h('div', { class: `sx-panel sx-${size} ${className}`, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId },
      h('header', { class: 'sx-panel-head' },
        h('div', {}, eyebrow && h('div', { class: 'sx-eyebrow' }, eyebrow), h('h2', { id: titleId }, title)),
        closable && h('button', { type: 'button', class: 'sx-icon-btn sx-close', 'aria-label': 'Close (Esc)', title: 'Close (Esc)', onclick: () => closePanel() }, '✕')),
      h('div', { class: 'sx-panel-body' }, body),
      footer && h('footer', { class: 'sx-panel-foot' }, footer));
    const scrim = h('div', { class: 'sx-scrim' + (kind ? ' sx-scrim-' + kind : '') }, el);
    scrim.addEventListener('mousedown', e => { if (e.target === scrim && closable) closePanel(); });
    layer.replaceChildren(scrim);
    panel = { el: scrim, onClose, closable, kind };
    listeners.forEach(fn => fn(true));
    requestAnimationFrame(() => (el.querySelector('[data-autofocus]') || el.querySelector('input, textarea, button:not(.sx-close)') || el).focus?.({ preventScroll: true }));
    return el;
  }
  function closePanel(silent = false) {
    if (!panel) return;
    const p = panel; panel = null;
    p.el.remove();
    if (!silent) { p.onClose?.(); listeners.forEach(fn => fn(false)); }
  }
  const isOpen = (kind) => !!panel && (!kind || panel.kind === kind);
  const onPanelChange = fn => { listeners.add(fn); return () => listeners.delete(fn); };

  function confirm({ title, body, ok = 'Confirm', cancel = 'Go back', onOk, onCancel, danger }) {
    openPanel({ kind: 'confirm', title, eyebrow: 'Are you sure?', size: 'sm', className: 'sx-confirm', body,
      footer: [h('button', { type: 'button', class: 'sx-btn sx-btn-ghost', 'data-autofocus': true, onclick: () => { closePanel(true); listeners.forEach(fn => fn(false)); onCancel?.(); } }, cancel),
        h('button', { type: 'button', class: 'sx-btn ' + (danger ? 'sx-btn-danger' : 'sx-btn-primary'), onclick: () => { closePanel(true); listeners.forEach(fn => fn(false)); onOk(); } }, ok)],
      onClose: onCancel });
  }

  // ── Keyboard ────────────────────────────────────────────────────────────
  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const typing = e.target.closest?.('input, textarea, select, [contenteditable]');
    if (panel) {
      if (e.key === 'Escape' && panel.closable) { e.preventDefault(); closePanel(); }
      return;
    }
    if (typing) return;
    const k = e.key.toLowerCase();
    if (k === 't' || e.key === '/') { e.preventDefault(); focusSay(); }
    else if (k === 'n') { e.preventDefault(); handlers.onNotes(); }
    else if (k === 'p') { e.preventDefault(); handlers.onPhone(); }
    else if (k === 'b') { e.preventDefault(); handlers.onHandbook(); }
    else if (k === 'm') { e.preventDefault(); handlers.onSound(); }
    else if (e.key === '?' || e.key === 'F1') { e.preventDefault(); handlers.onHelp(); }
  });

  return { showLine, setTalk, setDraft, focusSay, setClock, setBadge, setRinging, setOverview, setSound, setHudVisible, feedback, chatToast, learnToast, clearToasts, openPanel, closePanel, isOpen, onPanelChange, confirm, layer, root };
}
