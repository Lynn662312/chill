// Full playthrough of the sales module in a headless browser, through the real
// UI (buttons, number keys, confirm dialogs). Saves screenshots to
// screenshots/sales-*.png and exits non-zero on any failure.
//   npm run dev   then   node tools/sales-playthrough.mjs [--url=...] [--shots]
import fs from 'node:fs';
import { launch } from './browser.mjs';

const arg = Object.fromEntries(process.argv.slice(2).map(a => a.replace(/^--/, '').split('=')));
const URL = arg.url || 'http://127.0.0.1:5180/sales.html?fresh&quality=low';
const SHOTS = 'shots' in arg;
fs.mkdirSync('screenshots', { recursive: true });

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1366, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error' && !/404|favicon/.test(m.text())) errors.push(m.text()); });

const results = [];
const assert = (c, m) => { if (!c) throw new Error(m); };
async function step(name, fn) {
  try { await fn(); results.push(['PASS', name]); console.log('PASS', name); }
  catch (e) { results.push(['FAIL', name, e.message]); console.log('FAIL', name, '—', e.message); await shot('fail-' + results.length); }
}
const shot = async (name) => { if (SHOTS || name.startsWith('fail')) await page.waitForTimeout(700), await page.screenshot({ path: `screenshots/sales-${name}.png` }); };
const stage = () => page.evaluate(() => window.sales.getState().stage);
const waitStage = (id, timeout = 15000) => page.waitForFunction(s => window.sales.getState().stage === s, id, { timeout, polling: 100 });
const panel = (sel = '.sx-panel') => page.waitForSelector(sel, { timeout: 15000 });
const click = async (text, scope = '.sx-panel') => { await page.locator(scope).getByRole('button', { name: text }).first().click(); };
const use = async (spawnOrXZ, id) => {
  await page.evaluate(([s, i]) => { window.office.teleport(s); window.office.triggerInteraction(i); }, [spawnOrXZ, id]);
};
const key = async (k) => { await page.keyboard.press(k); await page.waitForTimeout(120); };
const nextUntilGone = async (sel = '.sx-dialogue') => {
  for (let i = 0; i < 10 && await page.$(sel); i++) { await page.locator(`${sel} [data-next]`).click(); await page.waitForTimeout(80); }
};

await page.goto(URL);
await step('page boots and shows the role intro', async () => {
  await page.waitForFunction(() => document.body.classList.contains('is-ready'), null, { timeout: 90000 });
  await panel('.sx-intro');
  await shot('01-intro');
});

await step('start → briefing objective with “Walk there”', async () => {
  await click(/Start my first day/);
  await waitStage('briefing');
  assert(await page.isVisible('.sx-go'), 'Walk there button missing');
  assert(await page.evaluate(() => window.office.getInteraction('manager').state === 'active'), 'manager marker not active');
  await page.waitForTimeout(400);
  await shot('02-hud');
});

await step('“Walk there” walks to the manager and opens the briefing', async () => {
  await page.click('.sx-go');
  await page.waitForSelector('.sx-dialogue', { timeout: 90000 });
  await shot('03-briefing');
  await nextUntilGone();
  await panel('.sx-learn'); await click('Got it');
  await waitStage('research');
});

await step('CRM research: pin facts, coaching on trivia, gated “Ready to call”', async () => {
  await use('desk', 'computer-1');
  await panel('.sx-crm');
  assert(await page.locator('.sx-crm [data-next]').isDisabled(), 'Ready to call should start disabled');
  for (const id of ['channels', 'volume', 'founder']) await page.click(`.sx-fact[data-id="${id}"]`);
  await page.waitForSelector('.sx-toast.sx-coach');
  await page.click('.sx-fact[data-id="founder"]'); // unpin
  await page.click('.sx-fact[data-id="reach"]');
  await shot('04-crm');
  await page.click('.sx-crm [data-next]');
  await panel('.sx-learn'); await click('Got it');
  await waitStage('call');
});

await step('Discovery call: answer, choose with number keys, needs fill in', async () => {
  await use('desk', 'telephone-1');
  await panel('.sx-incoming'); await shot('05-incoming');
  await click(/Answer/);
  await panel('.sx-call');
  for (let i = 0; i < 3; i++) await key('1');
  await shot('06-call');
  for (let i = 0; i < 3; i++) await key('1');
  const revealed = await page.evaluate(() => window.sales.getState().call.revealed.length);
  assert(revealed === 5, 'expected 5 needs, got ' + revealed);
  await click(/Hang up/);
  await panel('.sx-learn'); await click('Got it');
  await waitStage('plan');
});

await step('Planning board: BANT, calculator, wrong plan coached, right plan accepted', async () => {
  await use('planning', 'planning-board');
  await panel('.sx-board');
  assert(await page.locator('.sx-tab').nth(2).isDisabled(), 'Recommend tab should be locked before BANT');
  const sel = page.locator('.sx-bant select');
  await sel.nth(0).selectOption('budget'); await sel.nth(1).selectOption('authority');
  await sel.nth(2).selectOption('orders'); await sel.nth(3).selectOption('timeline');
  await click('Check qualification');
  await page.waitForSelector('.sx-calc-out .sx-bar-row');
  await shot('07-calculator');
  await click(/Next: recommend/);
  await click(/Recommend Pro/);
  await page.waitForSelector('.sx-toast.sx-coach');
  await shot('08-plans');
  await click(/Recommend Growth/);
  await panel('.sx-learn'); await click('Got it');
  await waitStage('arrival');
});

await step('3D pipeline board shows Kopi Kita in Proposal', async () => {
  await page.evaluate(() => { window.office.teleport([1.0, -6.2], 180); });
  await page.waitForTimeout(800);
  await shot('09-board-3d');
  const stageName = await page.evaluate(() => window.sales.world.dealStage(window.sales.getState()));
  assert(stageName === 'Proposal', 'deal stage ' + stageName);
});

await step('Customer at reception → greet → he walks to the meeting room', async () => {
  assert(await page.evaluate(() => !!window.office.getNpc('customer-hafiz')), 'Hafiz not spawned');
  await page.evaluate(() => window.office.teleport([9.6, 8.0], 180));
  await page.waitForTimeout(500);
  await shot('10-reception');
  await page.evaluate(() => window.office.triggerInteraction('reception'));
  await nextUntilGone(); // Mei
  await nextUntilGone(); // Hafiz
  await click(/Welcome him/);
  await waitStage('meeting');
  await page.waitForFunction(() => window.sales.world.customerState() === 'seated', null, { timeout: 120000, polling: 250 });
});

await step('Meeting: opening, poor objection coached, escalate negotiation', async () => {
  await use('meetingRoom', 'presentation-screen');
  await panel('.sx-sheet');
  await key('1'); // open with their problem
  await page.waitForSelector('.sx-mini-steps li.is-on:nth-child(2)');
  await key('2'); // 50% discount → coached
  await page.waitForSelector('.sx-toast.sx-coach');
  await key('1'); // answer with value
  await page.waitForSelector('.sx-authority');
  await shot('11-meeting');
  await key('2'); // escalate
  await waitStage('approval');
});

await step('Approval: weak reasons coached, business reasons granted', async () => {
  await use('managerOffice', 'manager');
  await panel();
  const boxes = page.locator('.sx-check input');
  await boxes.nth(3).check(); // "he seems nice"
  await click(/Make the case/);
  await page.waitForSelector('.sx-toast.sx-coach');
  await boxes.nth(3).uncheck();
  for (const i of [0, 1, 2]) await boxes.nth(i).check();
  await click(/Make the case/);
  await panel('.sx-learn'); await click('Got it');
  await waitStage('handoff');
});

await step('Handoff: sensitive data coached, confirm dialog, clean handoff', async () => {
  await use('desk', 'computer-1');
  await panel('.sx-crm');
  const boxes = page.locator('.sx-check input');
  for (const i of [0, 1, 2, 3, 4, 5]) await boxes.nth(i).check(); // includes IC number
  await click(/Review & send/);
  await panel('.sx-confirm'); await click(/Send & mark Closed won/);
  await page.waitForSelector('.sx-toast.sx-coach');
  await panel('.sx-crm');
  await page.locator('.sx-check input').nth(5).uncheck();
  await click(/Review & send/);
  await panel('.sx-confirm'); await click(/Send & mark Closed won/);
  await panel('.sx-learn'); await click('Got it');
  await waitStage('celebrate');
});

await step('Ring the deal bell → debrief with rubric', async () => {
  await use([-3.2, -8.6], 'deal-bell');
  await waitStage('debrief');
  await panel('.sx-debrief');
  await page.waitForTimeout(600);
  await shot('12-debrief');
  const total = await page.locator('.sx-score-ring strong').innerText();
  console.log('   score', total, '/ 100');
  assert(+total > 60 && +total < 100, 'unexpected score ' + total);
});

await step('Progress persists across reload', async () => {
  await page.goto(URL.replace('fresh&', ''));
  await page.waitForFunction(() => document.body.classList.contains('is-ready'), null, { timeout: 90000 });
  assert(await stage() === 'debrief', 'stage after reload: ' + await stage());
  await panel('.sx-debrief');
});

await step('no console errors', async () => { assert(!errors.length, errors.join(' | ')); });

await browser.close();
const failed = results.filter(r => r[0] === 'FAIL');
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
