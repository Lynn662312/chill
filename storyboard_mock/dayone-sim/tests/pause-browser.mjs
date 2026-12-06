import assert from 'node:assert/strict';
import { fallbackNpc } from '../src/logic/fallbacks.ts';

// Exercise the shipping UI and capture state at its API boundary. Deliberately ignore AbortSignal
// on held replies: generation checks must also protect against transports that finish after cancel.
export async function verifyPauseLifecycle(browser, base) {
  for (const role of ['sales', 'analyst']) {
    const page = await browser.newPage({ viewport: { width: 1200, height: 850 } });
    const errors = [], payloads = [], held = new Map();
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      const context = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(type, ...args) {
        return /webgl/i.test(type) ? null : context.call(this, type, ...args);
      };
      const fetchOriginal = window.fetch;
      window.fetch = (url, options) => fetchOriginal(url,
        String(url).endsWith('/api/npc/respond') ? { ...options, signal: undefined } : options);
      window.spokenLines = [];
      window.speechStops = 0;
      speechSynthesis.speak = utterance => { window.spokenLines.push(utterance.text); utterance.onstart?.(); };
      speechSynthesis.cancel = () => { window.speechStops++; };
      window.micStops = 0;
      window.SpeechRecognition = class {
        start() { this.onstart?.(); }
        stop() { window.micStops++; this.onend?.(); }
        abort() { window.micStops++; this.onend?.(); }
      };
    });
    await page.route('**/api/npc/respond', async route => {
      const input = route.request().postDataJSON();
      payloads.push(input);
      if (input.userMessage?.startsWith('held-')) await new Promise(resolve => held.set(input.userMessage, resolve));
      const target = input.characterId ?? 'manager';
      const response = { ...fallbackNpc(target, input.userMessage, input.memory, input.triggerEvent),
        spokenResponse: `Reply ${input.userMessage || 'greeting'}`, targetId: target, audioId: undefined };
      await route.fulfill({ json: response }).catch(() => {});
    });
    const button = name => page.getByRole('button', { name, exact: true });
    const tool = name => page.getByRole('navigation', { name: 'Office tools' }).getByRole('button', { name, exact: true });
    const send = async (text, wait = true) => {
      await page.getByLabel('Say or type something', { exact: true }).fill(text);
      // Intro replies may still be arriving; start the transport deadline only when input is ready.
      await page.waitForFunction(() => !document.querySelector('button[aria-label="Send message"]').disabled);
      const [request] = await Promise.all([
        page.waitForRequest(r => r.url().endsWith('/api/npc/respond') && r.postDataJSON().userMessage === text),
        button('Send message').click(),
      ]);
      const body = request.postDataJSON();
      if (wait) await page.getByTestId('live-caption-bar').getByText(`Reply ${text}`, { exact: true }).waitFor();
      return body.memory;
    };
    try {
      // Install before the app creates timers; mixing native timers with a later fake clock
      // would leave their start times in different performance.now() domains.
      await page.clock.install({ time: new Date('2026-12-06T01:00:00Z') });
      await page.goto(`${base}/?autostart=1&role=${role}`);
      await tool('Handbook').waitFor();
      // Freeze virtual time between actions so a busy host cannot charge unpaused test clicks
      // to the interval under test. Only explicit clock advancement may move this shift.
      await page.clock.pauseAt(new Date('2026-12-06T01:05:00Z'));
      await button('Toggle notes').click();
      await page.getByLabel('Your notes').fill(`Private ${role} notes`);
      await page.getByRole('checkbox', { name: 'Allow typing during phone calls' }).check();
      await page.keyboard.press('Escape');
      assert.equal(await page.getByRole('dialog', { name: 'Paused' }).count(), 0, 'Escape closes notes first');
      await tool('Work laptop').click();
      await page.keyboard.press('Escape');
      assert.equal(await page.getByRole('dialog', { name: 'Paused' }).count(), 0, 'Escape closes the laptop first');
      const before = await send('held-paused', false);
      await button('Pause and settings').click();
      await page.getByRole('dialog', { name: 'Paused' }).waitFor();
      assert.equal(await button('Resume').evaluate(el => el === document.activeElement), true);
      await page.keyboard.press('Shift+Tab');
      assert.equal(await button('Return to role selection').evaluate(el => el === document.activeElement), true, 'focus stays in menu');
      const frozenRequests = payloads.length;
      const frozenAudio = await page.evaluate(() => spokenLines.length);
      held.get('held-paused')();
      await page.clock.fastForward(21 * 60 * 1000);
      await page.waitForTimeout(150);
      assert.equal(payloads.length, frozenRequests, 'no scheduled reminders or arrivals during pause');
      assert.equal(await page.evaluate(() => spokenLines.length), frozenAudio, 'no stale audio while paused');
      await page.keyboard.press('Escape');
      const resumed = await send('resumed');
      assert.equal(resumed.elapsedSeconds, before.elapsedSeconds, 'paused wall time never advances the shift');
      assert.equal(resumed.dialogueLog.some(line => line.text.includes('held-paused')), false);
      assert.equal(resumed.notes, `Private ${role} notes`);
      assert.equal(resumed.eventLog.length, before.eventLog.length, 'no deadline catch-up');
      await page.clock.runFor(1000);
      const oneSecond = await send('one-second-after-resume');
      assert.equal(oneSecond.elapsedSeconds, resumed.elapsedSeconds + 1, 'resume advances only explicitly elapsed time');

      // A live call remains connected, but microphone and playback stop at pause.
      await tool('Desk phone').click();
      await page.getByLabel('Enter phone number to dial').fill('555-0100');
      await button('Call').click();
      await page.clock.runFor(800);
      await button('Put down desk phone').click();
      await button('Use mic').click();
      await button('Pause and settings').click();
      assert.ok(await page.evaluate(() => micStops > 0 && speechStops > 0));
      await button('Resume').click();
      const inCall = await send('call-resumed');
      assert.ok(inCall, 'call still accepts input after resume');
      assert.equal(payloads.at(-1).channel, 'phone');

      await send('held-restart', false);
      await button('Pause and settings').click();
      await button('Restart this role').click();
      await page.getByText('Your progress in this shift will be lost.', { exact: true }).waitFor();
      await button('Keep playing').click();
      assert.equal(await page.getByRole('dialog', { name: 'Paused' }).count(), 1);
      await button('Restart this role').click();
      await button('Confirm restart').click();
      held.get('held-restart')();
      const clean = await send('fresh');
      assert.equal(clean.role, role);
      assert.equal(clean.notes, '');
      assert.equal(clean.laptopState, 'desk');
      assert.deepEqual(clean.pcUnlocked, { desk: false, colleague: false });
      assert.equal(clean.dialogueLog.some(line => line.text.includes('held-') || line.channel === 'phone'), false);
      assert.deepEqual(clean.actionLog, []);
      assert.equal(payloads.at(-1).channel, 'desk', 'previous call cannot leak');
      assert.ok(clean.elapsedSeconds < 4);

      await send('held-select', false);
      await button('Pause and settings').click();
      await button('Return to role selection').click();
      await button('Confirm role selection').click();
      held.get('held-select')();
      const other = role === 'sales' ? 'analyst' : 'sales';
      await button(other === 'sales' ? 'Become a Sales' : 'Become a Product Analyst').click();
      const switched = await send('other-role');
      assert.equal(switched.role, other);
      assert.equal(switched.notes, '');
      assert.equal(switched.dialogueLog.some(line => line.speaker === 'student' || line.channel === 'phone'), false);
      assert.deepEqual(switched.actionLog, []);
      assert.equal(switched.laptopState, 'desk');
      assert.deepEqual(errors, []);
      console.log(`${role}: pause/resume, frozen 21-minute interval, call/microphone, focus, restart, role selection and stale replies passed`);
    } finally {
      for (const resolve of held.values()) resolve();
      await page.close();
    }
  }
}
