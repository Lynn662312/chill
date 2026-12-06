import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CareerSelect } from '../src/components/CareerSelect.tsx';
import { useGame } from '../src/doctor/procedure/store.ts';
import { STEPS } from '../src/doctor/procedure/steps.ts';
import { dialogFor, objectives } from '../src/doctor/hospital/script.ts';
import { ANESTHESIA_POINTS, SUTURE_POINTS } from '../src/doctor/patient/site.ts';
import { readBinaryModel } from '../scripts/verify-build.mjs';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import { createSimulationApp } from '../server.ts';

const game = () => useGame.getState();
const prepare = () => { game().reset(); game().setHospital({ checkedIn: true, scrubbed: true }); game().start(); };

test('career entry retains Sales and Product Analyst and offers Doctor', () => {
  const html = renderToStaticMarkup(createElement(CareerSelect, { onSelectRole() {}, onSelectDoctor() {} }));
  for (const label of ['Become a Sales', 'Become a Product Analyst', 'Become a Doctor']) assert.ok(html.includes(label));
  assert.equal((html.match(/<button/g) || []).length, 3);
});

test('hospital briefing requires nurse check-in and scrubbing before startup', () => {
  game().reset(); game().start(); assert.equal(game().phase, 'hospital');
  game().setHospital(dialogFor('nurse-aina', game().hospital).effect);
  game().start(); assert.equal(game().phase, 'hospital');
  game().setHospital({ scrubbed: true }); game().start();
  assert.equal(game().phase, 'surgery'); assert.equal(game().stepIndex, 0);
  assert.equal(objectives(game().hospital).filter(o => o.done).length, 2);
});

test('all seven procedure steps advance only after their own completion criteria', () => {
  prepare();
  const patches = [{ coverage: .85 }, { coverage: .9 }, { injections: ANESTHESIA_POINTS.length },
    { coverage: .92 }, { removed: true }, { stitched: SUTURE_POINTS.length }, { bandaged: true }];
  STEPS.forEach((step, i) => {
    assert.equal(game().stepIndex, i);
    game().updateMetrics({}); assert.equal(game().stepIndex, i);
    game().selectTool(step.tool); game().updateMetrics(patches[i]);
    if (i === 2) assert.equal(game().anesthetized, true);
    if (i === 3) assert.equal(game().bleedRate, 3);
    if (i === 5) assert.equal(game().bleedRate, 0);
  });
  assert.equal(game().phase, 'results'); assert.equal(game().outcome, 'success');
  assert.equal(game().hospital.operations, 1);
  game().finish('success'); assert.equal(game().hospital.operations, 1);
  game().toHospital(); assert.equal(game().phase, 'hospital');
  game().start(); assert.equal(game().score, 100); assert.equal(game().stepIndex, 0);
});

test('pause freezes time, vitals, instruments, mistakes and procedure progression', () => {
  prepare(); game().tickVitals(.1); game().setPaused(true);
  const before = game();
  game().tickVitals(50); game().updateMetrics({ coverage: 1 }); game().mistake('test', 5, 30); game().selectTool('scalpel');
  assert.equal(game().elapsedMs, before.elapsedMs); assert.deepEqual(game().vitals, before.vitals);
  assert.equal(game().stepIndex, 0); assert.equal(game().score, 100); assert.equal(game().tool, null);
  game().setPaused(false); game().tickVitals(.1); assert.ok(game().elapsedMs > before.elapsedMs);
});

test('blood loss fails the procedure, while reset clears all session progress', () => {
  prepare(); game().mistake('off target', 7, 800); game().tickVitals(.1);
  assert.equal(game().outcome, 'failed'); assert.equal(game().hospital.operations, 0);
  game().reset(); assert.equal(game().phase, 'hospital'); assert.equal(game().elapsedMs, 0);
  assert.equal(game().mistakes.length, 0); assert.equal(game().vitals.bloodLoss, 0);
  assert.deepEqual(game().hospital, { checkedIn: false, scrubbed: false, operations: 0 });
});

test('Doctor release assets are binary GLB/VRM/VRMA, never LFS pointer text', async () => {
  const files = ['operating-table.glb', 'or-suite.glb',
    ...['boss','manager','sales','product-analyst','customer-bakery','customer-cafe'].map(id => 'characters/' + id + '.vrm'),
    ...['Idle_Stand','Nod_Agree','Talk_Gesture','Walk','Walk_Fast','Wave_Greeting'].map(id => 'animations/' + id + '.vrma')];
  for (const file of files) readBinaryModel(await readFile(new URL('../public/doctor/models/' + file, import.meta.url)), file);
});

test('production health and Doctor assets preserve API and missing-model boundaries', async t => {
  const app = await createSimulationApp({ production: true, env: {} });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  const base = 'http://127.0.0.1:' + server.address().port;
  const health = await fetch(base + '/api/health');
  assert.equal(health.status, 200); assert.equal((await health.json()).ok, true);
  for (const url of ['/doctor/models/missing.glb', '/doctor/models/missing.vrm', '/api/doctor-unknown']) {
    assert.equal((await fetch(base + url)).status, 404, url);
  }
});
