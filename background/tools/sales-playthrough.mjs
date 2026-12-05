// Full playthrough of the sales day in a headless browser, through the real UI
// (title screen, Handbook, laptop sign-in, keypad dialling, talk bar, CRM,
// carry laptop, HDMI, meeting Q&A, End Day). Time jumps use window.sales.advance().
// Saves screenshots to screenshots/sales-*.png and exits non-zero on failure.
//   npm run dev   then   node tools/sales-playthrough.mjs [--url=...] [--shots]
import fs from 'node:fs';
import { launch } from './browser.mjs';

const arg = Object.fromEntries(process.argv.slice(2).map(a => a.replace(/^--/, '').split('=')));
const URL = arg.url || 'http://127.0.0.1:5180/sales.html?fresh&quality=low';
const SHOTS = 'shots' in arg;
fs.mkdirSync('screenshots', { recursive: true });

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error' && !/404|favicon|speech/i.test(m.text())) errors.push(m.text()); });
// Make the run deterministic: no real mic, use typing on calls.
await page.addInitScript(() => { localStorage.setItem('careersim.typeOnCalls', 'on'); localStorage.setItem('careersim.sound', 'off'); });

const results = [];
const assert = (c, m) => { if (!c) throw new Error(m); };
async function step(name, fn) {
  try { await fn(); results.push(['PASS', name]); console.log('PASS', name); }
  catch (e) {
    results.push(['FAIL', name, e.message]); console.log('FAIL', name, '—', process.env.FULL ? e.message : e.message.split(String.fromCharCode(10))[0]);
    const ctx = await page.evaluate(() => { const s = window.sales?.getState(); return s && { t: s.t, call: s.call, incoming: s.incoming, panel: document.querySelector('.sx-layer .sx-scrim')?.className, chats: (s.events || []).filter(e => e.type === 'chat').length }; }).catch(() => null);
    console.log('     context', JSON.stringify(ctx));
    await shot('fail-' + results.length);
  }
}
const shot = async name => { if (SHOTS || name.startsWith('fail')) { await page.waitForTimeout(500); await page.screenshot({ path: `screenshots/sales-${name}.png` }); } };
const st = () => page.evaluate(() => window.sales.getState());
const use = (spot, id) => page.evaluate(([s, i]) => { window.office.teleport(s); window.office.triggerInteraction(i); }, [spot, id]);
const panel = kind => page.waitForSelector(`.sx-panel${kind ? '.' + kind : ''}`, { timeout: 15000 });
const closePanel = async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(150); };
const say = async text => { await page.fill('.sx-say', text); await page.press('.sx-say', 'Enter'); await page.waitForTimeout(120); };
async function dialOnPad(number) {
  for (const d of number.replace(/\D/g, '')) await page.locator('.kp-key', { hasText: new RegExp('^' + d + '$') }).first().click();
  await page.locator('.kp .sx-btn-call').click();
  await page.waitForTimeout(150);
}
const advance = s => page.evaluate(n => window.sales.advance(n), s);
const near = async (id, dx = 0.9, dz = 0.9) => page.evaluate(([i, x, z]) => { const p = window.office.getNpc(i).position; window.office.teleport([p.x + x, p.z + z]); }, [id, dx, dz]);

await page.goto(URL);

await step('title screen shows CAREER SIM with both roles', async () => {
  await page.waitForFunction(() => document.body.classList.contains('is-ready'), null, { timeout: 90000 });
  await panel('sx-intro');
  assert(await page.isVisible('text=Become a Sales'), 'Sales role missing');
  assert(await page.isVisible('text=Become a Product Analyst'), 'Analyst role missing');
  await shot('01-title');
});

await step('start: spawn at desk, laptop OFF, Elena says hello', async () => {
  await page.click('text=Become a Sales');
  await page.waitForFunction(() => window.sales.getState().fired.includes('elena-hello'), null, { timeout: 15000 });
  const s = await st();
  assert(!s.laptop.unlocked, 'laptop should start locked');
  await page.waitForSelector('.sx-caption:not([hidden])', { timeout: 5000 });
  assert(/Manager Elena/.test(await page.textContent('.sx-caption')), 'Elena caption missing');
  assert(await page.isVisible('.sx-end') && await page.isVisible('.sx-pill'), 'minimal HUD missing');
  await shot('02-hello');
});

await step('Handbook shows tasks and passwords', async () => {
  await use('desk', 'documents-desk');
  await panel('sx-handbook');
  assert(/careersim2026/.test(await page.textContent('.hb-paper')), 'Password1 missing');
  await shot('03-handbook');
  await closePanel();
});

await step('laptop: wrong password refused, Password1 unlocks the directory', async () => {
  await use('desk', 'computer-1');
  await panel('sx-laptop');
  await page.fill('.os-pw', 'hunter2'); await page.press('.os-pw', 'Enter');
  await page.waitForFunction(() => /Handbook/.test(document.querySelector('.os-err')?.textContent || ''));
  await page.fill('.os-pw', 'careersim2026'); await page.press('.os-pw', 'Enter');
  await page.waitForSelector('.os-table');
  assert((await page.$$('.os-table tr.is-locked')).length === 25, 'Batch 2 should be locked');
  await shot('04-directory');
  await closePanel();
});

await step('Batch 1: dial by hand on the desk phone — all dead', async () => {
  await use('desk', 'telephone-1');
  await panel('sx-deskphone');
  for (let n = 1; n <= 10; n++) await dialOnPad('5550' + (200 + n));
  const s = await st();
  assert(s.dials.length === 10 && s.dials.every(d => ['silent', 'rejector'].includes(d.outcome)), 'dials not recorded as dead');
  await shot('05-keypad');
});

await step('Apex Agency: ask by voice (typed) → Batch 2 unlocks', async () => {
  await dialOnPad('5550100');
  assert((await st()).call?.with === 'sarah', 'not connected to Sarah');
  assert(await page.isVisible('.sx-call-banner'), 'call banner missing');
  await say('Hi Sarah, I’m from CareerSim. Could you send me 25 more numbers please?');
  assert((await st()).agencyUnlocked, 'Batch 2 not unlocked');
  await page.click('.sx-call-banner .sx-btn-danger');
  await shot('06-agency');
});

await step('Boss Richard checks in at 3:00 — answer with numbers', async () => {
  await advance(Math.max(0, 182 - await page.evaluate(() => window.sales.getClock())));
  await page.waitForFunction(() => window.sales.getState().checkin?.status === 'open');
  await near('manager', 0.8, 0.8);
  assert((await page.evaluate(() => window.sales.talkTarget()))?.to === 'richard', 'talk target should be Richard');
  await say('I made 10 calls, 0 buyers yet, and the agency gave me 25 more numbers.');
  assert((await st()).checkin.status === 'good', 'check-in not graded good');
});

await step('Mei Lin: polite + helpful on the phone → she walks into the office', async () => {
  await use('desk', 'telephone-1'); await panel('sx-deskphone');
  await dialOnPad('5550229');
  await say('Hello Auntie! I can help you sell your cakes online with posters and a simple website.');
  await say('What is your budget for this?');
  assert((await st()).buyers.meilin.status === 'coming', 'Mei Lin not coming');
  await advance(45);
  await page.waitForFunction(() => window.sales.getState().buyers.meilin.status === 'waiting', null, { timeout: 15000 });
  await page.evaluate(() => window.office.teleport('desk'));
  await page.waitForTimeout(400);
  assert((await page.evaluate(() => window.sales.talkTarget()))?.to === 'meilin', 'talk target should be Mei Lin');
  await shot('07-walkin');
  await say('Hi Auntie, welcome! When do you need it ready, and who decides?');
  await say('Our Shop Starter Pack is RM 2,200 for posters, ads and a website.');
  assert((await st()).buyers.meilin.objection === 'open', 'price objection did not open');
  await say('It will bring you more customers and more orders, so it pays for itself.');
  const s = await st();
  assert(s.buyers.meilin.deal?.kind === 'value', 'deal not closed on value: ' + JSON.stringify(s.buyers.meilin.deal));
});

await step('Tan: phone only — check first, ask Elena, answer the callback honestly', async () => {
  await use('desk', 'telephone-1'); await panel('sx-deskphone');
  await dialOnPad('5550244');
  await say('Understood Boss Tan. When do you need it, and who decides?');
  await say('Let me check with my team first and get back to you.');
  assert((await st()).buyers.tan.status === 'pending', 'Tan should be pending');
  await page.click('.sx-tool:has-text("Phone")'); await panel('sx-phone');
  await page.click('.ph-tab:has-text("Chats")');
  await page.fill('.chat-form input', 'How long would Tan’s lift size check take?'); await page.press('.chat-form input', 'Enter');
  await page.waitForFunction(() => window.sales.getState().flags.feasibility);
  await shot('08-chat');
  await closePanel();
  await advance(Math.max(0, 725 - await page.evaluate(() => window.sales.getClock())));
  await page.waitForSelector('.sx-panel.sx-phone >> text=Answer', { timeout: 15000 });
  await shot('09-incoming');
  await page.click('text=📞 Answer');
  await say('Team checked: about 4 weeks for the lift check and delivery booking.');
  assert((await st()).buyers.tan.outcome === 'checked', 'Tan outcome not checked');
});

await step('CRM: log the buyers with numbers', async () => {
  await use('desk', 'computer-1'); await panel('sx-laptop');
  await page.click('.os-tab:has-text("CRM")');
  const cards = page.locator('.crm-card');
  assert(await cards.count() === 2, 'expected 2 buyer cards, got ' + await cards.count());
  for (let i = 0; i < 2; i++) {
    await cards.nth(i).locator('select').selectOption('Hot Leads');
    await cards.nth(i).locator('textarea').fill('Budget RM 5,000 / 2,200 — 4 to 6 weeks');
    await cards.nth(i).locator('textarea').blur();
  }
  await shot('10-crm');
  const s = await st();
  assert(Object.values(s.crm).filter(c => c.folder === 'Hot Leads').length === 2, 'CRM not saved');
});

await step('carry the laptop to the meeting room and plug in HDMI', async () => {
  await page.click('.os-taskbar >> text=Carry laptop');
  assert((await st()).laptop.location === 'carrying', 'not carrying');
  assert(await page.isVisible('.sx-carry'), 'carry chip missing');
  await advance(Math.max(0, 1190 - await page.evaluate(() => window.sales.getClock())));
  await use('meetingRoom', 'documents-meeting');
  assert((await st()).laptop.location === 'meeting', 'not plugged in');
  await advance(30);
  await page.waitForFunction(() => window.sales.getState().meeting.phase === 'pitch', null, { timeout: 15000 });
  await shot('11-meeting');
});

await step('pitch and answer Richard & Elena', async () => {
  await say('Today I made 14 calls, found 2 real buyers and agreed deals worth RM 7,200.');
  await say('14 calls and 2 buyers.');
  await say('Tan closes first because the team checked it and his budget is ready.');
  await say('I will send Tan the quote tomorrow and follow up with Auntie on WhatsApp.');
  assert((await st()).meeting.phase === 'done', 'meeting not finished');
  assert(!(await st()).fired.includes('late-1'), 'should not have been scolded');
});

await step('End Day → finalize warning → debrief with honest score', async () => {
  await page.click('.sx-end');
  await page.waitForSelector('text=you have to start a new simulation');
  await page.click('.sx-panel-foot >> text=Finalize score');
  await panel('sx-debrief');
  const total = Number(await page.textContent('.sx-score-ring strong'));
  assert(total >= 70, 'expected a strong score, got ' + total);
  for (const t of ['What you did great', 'What to improve', 'Career fit', 'Moments that mattered']) assert(await page.isVisible(`text=${t}`), t + ' missing');
  await shot('12-debrief');
  console.log('   score', total);
});

await step('Retry starts a clean day; idle day scores 0', async () => {
  await Promise.all([page.waitForNavigation(), page.click('.sx-panel-foot >> text=Retry')]);
  await page.waitForFunction(() => document.body.classList.contains('is-ready'), null, { timeout: 90000 });
  await page.click('text=Become a Sales');
  await page.click('.sx-end');
  await page.click('.sx-panel-foot >> text=Finalize score');
  await panel('sx-debrief');
  assert(Number(await page.textContent('.sx-score-ring strong')) === 0, 'idle day should score 0');
});

await step('no console errors', async () => { assert(!errors.length, errors.slice(0, 5).join(' | ')); });

await browser.close();
const failed = results.filter(r => r[0] === 'FAIL');
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
