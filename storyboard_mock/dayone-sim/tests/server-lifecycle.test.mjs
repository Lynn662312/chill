import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { createSimulationApp } from '../server.ts';

test('production preserves the API boundary when a standalone character route is requested', async t => {
  const app = await createSimulationApp({ production: true, env: {} });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    const closed = new Promise(resolve => server.close(resolve));
    server.closeAllConnections();
    return closed;
  });
  const result = await fetch('http://127.0.0.1:' + server.address().port + '/api/ai/health');
  assert.equal(result.status, 404);
  assert.deepEqual(await result.json(), { error: 'Unknown simulation endpoint.' });
});

test('a busy development port exits with a failure code and releases Vite', { timeout: 30000 }, async t => {
  const occupied = createServer();
  occupied.listen(0, '0.0.0.0');
  await once(occupied, 'listening');
  t.after(() => new Promise(resolve => occupied.close(resolve)));
  const port = occupied.address().port;
  const child = spawn(process.execPath, [fileURLToPath(new URL('../server.ts', import.meta.url))], {
    env: { ...process.env, NODE_ENV: 'development', PORT: String(port) },
    stdio: ['ignore', 'ignore', 'pipe'], timeout: 20000,
  });
  t.after(() => { if (child.exitCode === null && child.signalCode === null) child.kill(); });
  let error = '';
  child.stderr.setEncoding('utf8').on('data', chunk => { error += chunk; });
  const [code, signal] = await once(child, 'close');
  assert.equal(signal, null, 'The server must exit on its own after a bind failure.');
  assert.equal(code, 1);
  assert.ok(error.includes('EADDRINUSE') && error.includes(String(port)), 'Expected the occupied port diagnostic.');
});
