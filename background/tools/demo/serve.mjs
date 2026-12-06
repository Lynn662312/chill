// Serves a snapshot of the dayone-sim production build with the real simulation API, on its own port,
// so other sessions rebuilding dist/ or restarting the dev server cannot disturb a recording.
// Run from storyboard_mock/dayone-sim: node --import tsx ../../background/tools/demo/serve.mjs <distDir> [port]
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const sim = path.resolve(process.cwd());
const require = createRequire(path.join(sim, 'package.json'));
const express = require('express');
const { createSimulationApp } = await import(pathToFileURL(path.join(sim, 'server.ts')).href);
const dist = path.resolve(process.argv[2]);
const port = Number(process.argv[3] || 3123);
const app = await createSimulationApp({ serveFrontend: false });
app.use(express.static(dist));
app.get(/^\/(?:models|characters)\/.*\.(?:glb|vrm|vrma)$/i, (_req, res) => res.sendStatus(404));
app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
app.listen(port, '127.0.0.1', () => console.log('demo server on http://127.0.0.1:' + port));
