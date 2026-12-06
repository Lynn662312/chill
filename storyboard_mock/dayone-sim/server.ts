import './config.ts';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer, type Server } from 'node:http';
import { once } from 'node:events';
import { simulationApi, type ApiOptions } from './api.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function createSimulationApp(options: ApiOptions & { serveFrontend?: boolean; production?: boolean; httpServer?: Server } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '8mb' }));
  app.use('/api', simulationApi(options));
  app.use((error: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (!error) return next();
    res.status(error.status === 413 ? 413 : 400).json({ error: 'Invalid JSON request.' });
  });
  if (options.serveFrontend === false) return app;
  const missingModel = /^\/(?:models|characters|doctor\/models)\/.*\.(?:glb|vrm|vrma)$/i;

  if (!(options.production ?? (process.env.NODE_ENV === 'production'))) {
    app.use('/models', express.static(path.resolve(__dirname, '../../background/public/models')));
    app.use('/models', express.static(path.resolve(__dirname, 'public/models')));
    app.use('/doctor/models', express.static(path.resolve(__dirname, 'public/doctor/models')));
    app.use('/characters', express.static(path.resolve(__dirname, 'public/characters')));
    app.get(missingModel, (_req, res) => res.sendStatus(404));
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      root: __dirname,
      server: {
        middlewareMode: true,
        hmr: options.httpServer && process.env.DISABLE_HMR !== 'true' ? { server: options.httpServer } : false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    app.locals.closeFrontend = () => vite.close();
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get(missingModel, (_req, res) => res.sendStatus(404));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  return app;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const port = Number(process.env.PORT || 3000);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('PORT must be a valid TCP port.');
  let app: Awaited<ReturnType<typeof createSimulationApp>> | undefined;
  const server = createServer((req, res) => {
    if (app) return app(req, res);
    res.writeHead(503, { 'Retry-After': '1' });
    res.end('CareerSim is starting.');
  });
  const production = process.argv.includes('--production') || process.env.NODE_ENV === 'production';
  let closing: Promise<void> | undefined;
  function shutdown() {
    return closing ??= (async () => {
      const closed = server.listening ? new Promise<void>(resolve => server.close(() => resolve())) : Promise.resolve();
      server.closeAllConnections();
      await app?.locals.closeFrontend?.();
      await closed;
      process.off('SIGINT', shutdown);
      process.off('SIGTERM', shutdown);
    })();
  }
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
  try {
    // Reserve the requested port before Vite creates filesystem watchers or a WebSocket handler.
    server.listen(port, '0.0.0.0');
    await once(server, 'listening');
    app = await createSimulationApp({ httpServer: server, production });
    const address = server.address();
    if (address && typeof address !== 'string') console.log('CareerSim server listening on http://0.0.0.0:' + address.port);
    else await app.locals.closeFrontend?.();
  } catch (error) {
    console.error('CareerSim could not start on port ' + port + ' (' + ((error as NodeJS.ErrnoException).code ?? 'initialization failed') + ').');
    process.exitCode = 1;
    await shutdown();
  }
}
