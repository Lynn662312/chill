import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createSimulationApp } from '../server.ts';

const scripts = {
  state: './browser-playthrough.mjs',
  doctor: './doctor-browser.mjs',
  playthrough: '../../../background/tools/dayone-playthrough.mjs',
  scene: './scene-audit.mjs',
};
const suite = process.argv[2];
if (!Object.hasOwn(scripts, suite)) throw new Error('Unknown browser suite.');
const project = fileURLToPath(new URL('../', import.meta.url));
const script = fileURLToPath(new URL(scripts[suite], import.meta.url));
let server;
let child;
const stop = () => child?.kill();
try {
  let url = process.env.SHIFT_URL;
  if (!url) {
    await access(new URL('../dist/index.html', import.meta.url)).catch(() => { throw new Error('Build the production client with npm run build before running browser tests.'); });
    const app = await createSimulationApp({ production: true, env: { ELEVENLABS_API_KEY: 'test-voice' },
      speechFetch: async () => new Response(null, { status: 503 }) });
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    url = 'http://127.0.0.1:' + server.address().port;
  }
  const env = { ...process.env, SHIFT_URL: url };
  if (server) env.SHIFT_MOCK_VOICE = '1';
  // The scene audit can explicitly request a longer observation window.
  const watchSeconds = suite === 'scene' ? Number(env.AUDIT_SALES_S ?? 200) + Number(env.AUDIT_ANALYST_S ?? 130) : 0;
  const timeout = (900 + Math.max(0, watchSeconds)) * 1000;
  child = spawn(process.execPath, ['--import', 'tsx', script], { cwd: project, env, stdio: 'inherit', timeout });
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  const [code, signal] = await once(child, 'close');
  if (signal) console.error(suite + ' stopped before completion (' + signal + ').');
  process.exitCode = code ?? 1;
} finally {
  process.off('SIGINT', stop);
  process.off('SIGTERM', stop);
  if (server) {
    const closed = new Promise(resolve => server.close(resolve));
    server.closeAllConnections();
    await closed;
  }
}
