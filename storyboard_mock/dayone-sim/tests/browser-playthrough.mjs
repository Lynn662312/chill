// Real UI + real local API, using the existing WebGL recovery controls.
// This checks state/accessibility, while background/tools/dayone-playthrough.mjs checks physical 3D navigation.
import assert from 'node:assert/strict';
import { launch } from '../../../background/tools/browser.mjs';
import { createInitialLeads, createInitialMemory, computeActivityMetrics } from '../src/logic/simulationRules.ts';

const base = process.env.SHIFT_URL || 'http://127.0.0.1:3000';
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1366, height: 1000 } });
page.setDefaultTimeout(30000);
const errors = [];
page.on('pageerror', error => errors.push(error.message));
await page.addInitScript(() => {
  const original = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function(type, ...args) {
    return /webgl/i.test(type) ? null : original.call(this, type, ...args);
  };
  // Audio hardware is not needed for this typed accessibility run. No API responses are mocked.
  window.speechSynthesis.speak = utterance => {
    utterance.onstart?.(); setTimeout(() => utterance.onend?.(), 30);
  };
});
const button = name => page.getByRole('button', { name, exact: true });
const tool = name => page.getByRole('navigation', { name: 'Office tools' }).getByRole('button', { name, exact: true });
async function notes(text, enableTyping = false) {
  await button('Toggle notes').click();
  if (text !== undefined) await page.getByLabel('Your notes').fill(text);
  if (enableTyping) await page.getByRole('checkbox', { name: 'Allow typing during phone calls' }).check();
  const value = await page.getByLabel('Your notes').inputValue();
  await button('Close notes').click();
  return value;
}
async function dial(number, target, expectPickupRequest) {
  await tool('Desk phone').click();
  await page.getByLabel('Enter phone number to dial').fill(number);
  const pickup = expectPickupRequest ? page.waitForResponse(r => r.url().endsWith('/api/npc/respond')
    && r.request().postDataJSON()?.characterId === target && !r.request().postDataJSON()?.userMessage) : null;
  await button('Call').click();
  if (pickup) assert.equal((await pickup).status(), 200);
  else await page.waitForTimeout(2100);
  await button('Put down desk phone').click();
}
async function say(text, target) {
  const response = page.waitForResponse(r => r.url().endsWith('/api/npc/respond')
    && r.request().postDataJSON()?.userMessage === text);
  await page.getByLabel('Say or type something', { exact: true }).fill(text);
  await button('Send message').click();
  const r = await response;
  assert.equal(r.status(), 200);
  const result = await r.json();
  assert.equal(result.targetId, target);
  return result;
}
async function laptop() {
  await tool('Work laptop').click();
  await page.getByLabel('Windows password').fill('careersim2026');
  await button('Sign in').click();
}
async function finish() {
  await button('End Day').click();
  const response = page.waitForResponse(r => r.url().endsWith('/api/evaluate'));
  await button('Finalize Score').click();
  const r = await response;
  assert.equal(r.status(), 200);
  const memory = r.request().postDataJSON().memory;
  const report = await r.json();
  await page.getByTestId('overall-score').waitFor();
  assert.ok(report.overallScore <= computeActivityMetrics(memory).maxAllowedScore);
  assert.equal(Number(await page.getByTestId('overall-score').innerText()), report.overallScore);
  return { memory, report };
}
function assertFreshShift({ memory, report }, role, previous) {
  const fresh = createInitialMemory(role, memory.startedAt);
  assert.notEqual(memory.startedAt, previous.startedAt);
  assert.equal(report.overallScore, 0);
  assert.ok(Object.values(report.breakdown).every(score => score === 0));
  // A new shift can already have received its own scheduled greeting.
  for (const entry of memory.dialogueLog) {
    assert.equal(entry.channel, 'desk'); assert.notEqual(entry.speaker, 'student');
    assert.ok(!previous.dialogueLog.some(old => old.id === entry.id));
  }
  for (const field of Object.keys(fresh)) {
    if (!['elapsedSeconds', 'visitedBy', 'dialogueLog'].includes(field)) assert.deepEqual(memory[field], fresh[field], field);
  }
  assert.equal(memory.visitedBy.customer_handicraft, false); assert.equal(memory.visitedBy.customer_cafe, false);
}
try {
  await page.goto(base);
  await button('Become a Sales').click();
  await tool('Handbook').click(); await button('Close handbook').click();
  await notes('Bakery: 100 customers, posters and ads for RM 2,200. Cafe: RM 5,000, six weeks, Wi-Fi.', true);
  const rejector = createInitialLeads().find(l => l.kind === 'rejector');
  await dial(rejector.phone, rejector.id, false);
  assert.equal(await page.getByLabel('Say or type something', { exact: true }).isEnabled(), true);
  assert.equal((await say('Hello, I am calling about your shop.', rejector.id)).leadOutcome, 'rejected');
  await page.waitForTimeout(200);
  await dial('555-0100', 'agency', true);
  assert.equal((await say('Could I have 25 more phone numbers please?', 'agency')).unlockDirectory, true);
  await tool('Desk phone').click();
  if (await button('End call').count()) await button('End call').click();
  await button('Put down desk phone').click();
  await laptop();
  await button('CRM Tracker').dblclick();
  await page.getByPlaceholder('Shop or client name').fill('Bakery');
  await page.getByPlaceholder('Budget or timeline').fill('RM 2,200');
  await page.getByPlaceholder('What do they need?').fill('100 customers, posters and ads. Check what the owner needs before promising a website.');
  await button('Save').click();
  await page.getByPlaceholder('A few lines on who is worth following up, and why').fill('Follow up bakery first. Check the cafe network and six week deadline.');
  await button('Close laptop').click();
  const sales = await finish();
  assert.ok(sales.report.overallScore > 0);
  assert.equal(sales.memory.leads.find(l => l.id === rejector.id).status, 'rejected');
  assert.equal(sales.memory.agencyDirectoryUnlocked, true);
  assert.equal(sales.memory.crmEntries.length, 1);
  assert.ok(sales.memory.learnCardIds.includes('crm'));
  assert.ok(sales.memory.actionLog.length && sales.memory.eventLog.length);
  await page.getByLabel('Which part did you enjoy?').fill('Listening to customers.');
  const download = page.waitForEvent('download');
  await button('Download learning journal').click();
  const downloaded = await download;
  const stream = await downloaded.createReadStream();
  let content = ''; for await (const chunk of stream) content += chunk.toString();
  assert.equal(JSON.parse(content).reflection.enjoyed, 'Listening to customers.');
  assert.ok(await page.getByRole('region', {name:'Learn cards'}).getByRole('link').count());
  console.log('PASS Sales UI: typed rejection, agency, CRM, notes, events, debrief, reflection and journal export.');

  await button('Try another role (Product Analyst)').click();
  assertFreshShift(await finish(), 'analyst', sales.memory);
  await button('Play again').click();
  await laptop();
  await button('client_requests.txt').dblclick();
  await page.getByRole('button', {name:/^Close Notepad/}).click();
  await button('Pitch Slides').dblclick();
  await page.getByPlaceholder('1. What problem does each client have?').fill('Bakery needs 100 customers. Cafe Wi-Fi slows the counter. Tan needs sofa and lift sizes checked.');
  // Fill the remaining authored planning fields by their existing order.
  const fields = page.locator('textarea');
  await fields.nth(1).fill('Start with bakery posters and ads, then separate the cafe guest Wi-Fi network.');
  await fields.nth(2).fill('Check budget RM 2,200 and RM 5,000, six weeks, delivery times and lift dimensions.');
  await button('Close laptop').click();
  await notes('Choose two jobs this month. Keep loyalty rewards outside the first release.');
  const analyst = await finish();
  assert.ok(analyst.report.overallScore > 0);
  assert.equal(analyst.memory.clientRequestsRead, true);
  assert.equal(analyst.memory.crmEntries.length, 0);
  assert.equal(analyst.memory.agencyDirectoryUnlocked, false);
  assert.ok(analyst.memory.learnCardIds.includes('evidence'));
  assert.equal(analyst.memory.reflection, null);
  await button('Play again').click();
  const idle = await finish();
  assertFreshShift(idle, 'analyst', analyst.memory);
  await button('Try another role (Sales Executive)').click();
  assertFreshShift(await finish(), 'sales', idle.memory);
  assert.deepEqual(errors, []);
  console.log('PASS Product Analyst UI: requests, plan, notes, learning cards, debrief, clean role switch and zero-activity retry.');
} finally { await browser.close(); }
