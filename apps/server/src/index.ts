import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { BRAND } from '@hustings/core';
import { Service, Worker, port, portFree, type Env } from '@hustings/engine';
import { buildApp } from './app.ts';

export { buildApp } from './app.ts';
export const VERSION = '0.1.0';

export interface RunningServer {
  url: string;
  service: Service;
  close(): Promise<void>;
}

export async function startServer(
  opts: { env?: Env; port?: number; devOrigin?: string } = {},
): Promise<RunningServer> {
  const env = opts.env ?? process.env;
  const wanted = opts.port ?? port(env);
  if (wanted !== 0 && !(await portFree(wanted)))
    throw new Error(
      `Port ${wanted} is already in use. If ${BRAND.name} is running, open http://localhost:${wanted}. Otherwise set ${BRAND.envPrefix}_PORT to another port.`,
    );
  const service = new Service({ env });
  service.loadExamples();
  const worker = new Worker(service);
  const webRoot =
    [join(service.root, 'apps/web/dist'), join(service.root, 'web')].find((d) =>
      existsSync(join(d, 'index.html')),
    ) ?? null;
  const app = buildApp({
    service,
    worker,
    version: VERSION,
    webRoot,
    ...(opts.devOrigin ? { devOrigin: opts.devOrigin } : {}),
  });
  await app.listen({ host: '127.0.0.1', port: wanted });
  const at = app.server.address();
  const actual = typeof at === 'object' && at ? at.port : wanted;
  // Pick up API sessions that were interrupted by a restart.
  for (const s of service.store.sessions())
    if (
      s.executor === 'api' &&
      !s.isExample &&
      !['COMPLETED', 'CANCELLED', 'FAILED', 'PAUSED'].includes(s.phase)
    ) {
      service.releaseRunning(s.id, 'The server restarted');
      void worker.start(s.id);
    }
  return {
    url: `http://localhost:${actual}`,
    service,
    close: async () => {
      await worker.stopAll();
      await app.close();
      service.close();
    },
  };
}
