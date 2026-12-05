// Minimal environment HUD: loading indicator, interaction prompt, controls
// guide and a small toolbar. Every part can be switched off with
// createOfficeEnvironment(el, { ui: { prompt: false, ... } }) when the host
// app renders its own UI. Styles are scoped under .cs-office.

const CSS = `
.cs-office{position:relative;overflow:hidden;background:#dfe3df;font:14px/1.4 "Segoe UI",system-ui,-apple-system,sans-serif;color:#1f2b2a;user-select:none;-webkit-user-select:none}
.cs-office canvas{display:block;width:100%;height:100%;outline:none;touch-action:none}
.cs-office canvas:focus-visible{box-shadow:inset 0 0 0 3px #2fb38f}
.cs-ui{position:absolute;inset:0;pointer-events:none}
.cs-ui>*{pointer-events:auto}
.cs-loading{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:#eef0ec;transition:opacity .5s;z-index:5}
.cs-loading.cs-done{opacity:0;pointer-events:none}
.cs-loading h2{margin:0;font-size:20px;font-weight:600;letter-spacing:.2px}
.cs-bar{width:min(320px,70%);height:6px;background:#d3d8d2;border-radius:6px;overflow:hidden}
.cs-bar i{display:block;height:100%;width:0;background:#2f8f7a;transition:width .2s}
.cs-loading small{color:#5d6b67;min-height:1.4em}
.cs-prompt{position:absolute;left:50%;bottom:26px;transform:translate(-50%,8px);display:flex;align-items:center;gap:10px;padding:9px 16px 9px 9px;border-radius:999px;background:rgba(24,36,34,.86);color:#fff;font-weight:500;box-shadow:0 6px 24px rgba(0,0,0,.25);opacity:0;transition:opacity .15s,transform .15s;pointer-events:none;white-space:nowrap}
.cs-prompt.cs-show{opacity:1;transform:translate(-50%,0)}
.cs-key{display:inline-flex;align-items:center;justify-content:center;min-width:26px;height:26px;padding:0 6px;border-radius:6px;background:#fff;color:#1f2b2a;font-weight:700;font-size:13px;box-shadow:inset 0 -2px 0 #c7ccc8}
.cs-prompt .cs-sub{opacity:.7;font-size:12px;font-weight:400}
.cs-toolbar{position:absolute;top:12px;right:12px;display:flex;gap:6px}
.cs-toolbar button,.cs-help button{font:inherit;font-size:13px;border:0;border-radius:8px;padding:7px 11px;background:rgba(255,255,255,.92);color:#1f2b2a;box-shadow:0 2px 10px rgba(0,0,0,.12);cursor:pointer}
.cs-toolbar button:hover{background:#fff}
.cs-toolbar button:focus-visible,.cs-help button:focus-visible{outline:3px solid #2fb38f;outline-offset:1px}
.cs-toolbar button[aria-pressed=true]{background:#2f8f7a;color:#fff}
.cs-help{position:absolute;left:12px;top:12px;width:250px;padding:12px 14px;border-radius:12px;background:rgba(255,255,255,.94);box-shadow:0 4px 18px rgba(0,0,0,.14);font-size:13px}
.cs-help[hidden]{display:none}
.cs-help h3{margin:0 0 8px;font-size:14px}
.cs-help dl{display:grid;grid-template-columns:auto 1fr;gap:6px 10px;margin:0;align-items:center}
.cs-help dt{white-space:nowrap}
.cs-help dd{margin:0;color:#41504c}
.cs-help .cs-key{min-width:22px;height:22px;font-size:11px}
.cs-help button{margin-top:10px;width:100%}
.cs-toast{position:absolute;left:50%;top:14px;transform:translateX(-50%);padding:8px 14px;border-radius:8px;background:rgba(24,36,34,.88);color:#fff;font-size:13px;opacity:0;transition:opacity .25s;pointer-events:none}
.cs-toast.cs-show{opacity:1}
.cs-error{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;background:#eef0ec;z-index:6}
@media (prefers-reduced-motion:reduce){.cs-loading,.cs-prompt,.cs-toast,.cs-bar i{transition:none}}
`;

function injectStyles() {
  if (document.getElementById('cs-office-styles')) return;
  const style = document.createElement('style');
  style.id = 'cs-office-styles';
  style.textContent = CSS;
  document.head.append(style);
}

const el = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
};
const key = (k) => `<span class="cs-key">${k}</span>`;

export function createHud(container, options, actions) {
  injectStyles();
  const opts = { loading: true, prompt: true, controlsGuide: true, toolbar: true, ...(options === true ? {} : options) };
  const root = el('div', 'cs-ui');
  container.append(root);

  let loading, bar, loadingText;
  if (opts.loading) {
    loading = el('div', 'cs-loading', `<h2>Loading office…</h2><div class="cs-bar"><i></i></div><small aria-live="polite"></small>`);
    loading.setAttribute('role', 'status');
    bar = loading.querySelector('i');
    loadingText = loading.querySelector('small');
    root.append(loading);
  }

  let prompt;
  if (opts.prompt) {
    prompt = el('div', 'cs-prompt');
    prompt.setAttribute('aria-live', 'polite');
    root.append(prompt);
  }

  let help;
  if (opts.controlsGuide) {
    help = el('div', 'cs-help', `
      <h3>Controls</h3>
      <dl>
        <dt>${key('W')}${key('A')}${key('S')}${key('D')}</dt><dd>Move (or arrow keys)</dd>
        <dt>${key('Shift')}</dt><dd>Walk faster</dd>
        <dt>Drag / wheel</dt><dd>Rotate / zoom camera</dd>
        <dt>Click floor</dt><dd>Walk to a spot</dd>
        <dt>${key('E')} / click</dt><dd>Interact with highlighted object</dd>
        <dt>${key('Tab')}</dt><dd>Next object in reach</dd>
        <dt>${key('V')}</dt><dd>Overview camera</dd>
        <dt>${key('R')}</dt><dd>Reset position</dd>
        <dt>${key('H')}</dt><dd>Show / hide this guide</dd>
      </dl>
      <button type="button">Got it</button>`);
    help.setAttribute('role', 'dialog');
    help.setAttribute('aria-label', 'Controls guide');
    help.querySelector('button').addEventListener('click', () => toggleHelp(false));
    root.append(help);
  }

  const buttons = {};
  if (opts.toolbar) {
    const bar = el('div', 'cs-toolbar');
    const mk = (id, label, title, fn) => {
      const b = el('button', '', label);
      b.type = 'button'; b.title = title; b.setAttribute('aria-label', title);
      b.addEventListener('click', (e) => { fn(); e.currentTarget.blur(); actions.focusCanvas(); });
      bar.append(b); buttons[id] = b;
    };
    mk('overview', 'Overview', 'Toggle overview camera (V)', actions.toggleOverview);
    buttons.overview.setAttribute('aria-pressed', 'false');
    mk('reset', 'Reset', 'Reset position (R)', actions.reset);
    mk('help', '?', 'Controls guide (H)', () => toggleHelp());
    root.append(bar);
  }

  const toast = el('div', 'cs-toast');
  toast.setAttribute('role', 'status');
  root.append(toast);
  let toastTimer;

  function toggleHelp(force) {
    if (!help) return;
    help.hidden = force === undefined ? !help.hidden : !force;
  }

  return {
    progress(ratio, text) {
      if (!loading) return;
      bar.style.width = Math.round(ratio * 100) + '%';
      if (text) loadingText.textContent = text;
    },
    loaded() { loading?.classList.add('cs-done'); setTimeout(() => loading?.remove(), 600); },
    showPrompt(item, info) {
      if (!prompt) return;
      if (!item) { prompt.classList.remove('cs-show'); return; }
      const more = info && info.count > 1 ? `<span class="cs-sub">${key('Tab')} ${info.index}/${info.count}</span>` : '';
      prompt.innerHTML = `${key('E')}<span>${escapeHtml(item.prompt)}</span>${more}`;
      prompt.classList.add('cs-show');
    },
    toggleHelp,
    setOverview(on) { buttons.overview?.setAttribute('aria-pressed', String(on)); },
    toast(text, ms = 1800) {
      toast.textContent = text;
      toast.classList.add('cs-show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toast.classList.remove('cs-show'), ms);
    },
    error(message) {
      const e = el('div', 'cs-error', `<div><h2>3D view unavailable</h2><p>${escapeHtml(message)}</p></div>`);
      root.append(e);
      loading?.remove();
    },
    dispose() { root.remove(); },
  };
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
