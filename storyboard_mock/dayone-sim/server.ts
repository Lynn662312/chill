import './config.ts';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { simulationApi, type ApiOptions } from './api.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function createSimulationApp(options: ApiOptions & { serveFrontend?: boolean } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));
  app.use('/api', simulationApi(options));
  app.use((error: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (!error) return next();
    res.status(error.status === 413 ? 413 : 400).json({ error: 'Invalid JSON request.' });
  });
  if (options.serveFrontend === false) return app;

  if (process.env.NODE_ENV !== 'production') {
    app.use('/models', express.static(path.resolve(__dirname, '../../background/public/models')));
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      root: __dirname,
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  return app;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const app = await createSimulationApp();
  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CareerSim server listening on http://0.0.0.0:${PORT}`);
  });
}
