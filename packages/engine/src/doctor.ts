import { accessSync, constants, existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { BRAND, type DoctorCheck } from '@hustings/core';
import { assetRoot, dataDir, loadEnv, port, type Env } from './config.ts';
import { findBrowser } from './pdf.ts';
import { providerCatalog } from './providers/index.ts';
import { Service } from './service.ts';

export async function portFree(p: number): Promise<boolean> {
  return new Promise((resolve) => {
    const s = createServer();
    s.once('error', () => resolve(false));
    s.listen(p, '127.0.0.1', () => s.close(() => resolve(true)));
  });
}

export async function doctor(
  env: Env = process.env,
  existing?: Service,
  servingOn?: number,
): Promise<DoctorCheck[]> {
  const out: DoctorCheck[] = [];
  const add = (
    id: string,
    label: string,
    status: DoctorCheck['status'],
    detail: string,
    fix?: string,
  ) => out.push({ id, label, status, detail, ...(fix ? { fix } : {}) });
  const major = Number(process.versions.node.split('.')[0]);
  if (major >= 24) add('node', 'Node.js', 'ok', `Version ${process.versions.node}`);
  else
    add(
      'node',
      'Node.js',
      'fail',
      `Version ${process.versions.node} is too old`,
      'Install Node.js 24 or newer.',
    );

  let root = '';
  try {
    root = assetRoot();
    add('assets', 'Installation', 'ok', root);
  } catch (e) {
    add('assets', 'Installation', 'fail', (e as Error).message);
  }
  try {
    const dir = dataDir(env);
    accessSync(dir, constants.R_OK | constants.W_OK);
    add('data', 'Data folder', 'ok', dir);
  } catch (e) {
    add(
      'data',
      'Data folder',
      'fail',
      (e as Error).message,
      `Set ${BRAND.envPrefix}_HOME to a folder you can write to.`,
    );
  }
  let svc = existing;
  try {
    svc ??= new Service({ env });
    const state = svc.store.integrity();
    if (state === 'ok') add('db', 'Database', 'ok', `${svc.store.path} passed its integrity check`);
    else
      add(
        'db',
        'Database',
        'fail',
        state,
        'Restore a backup of the database file, or move it aside to start fresh.',
      );
    const n = svc.library.advisors().length;
    const c = svc.library.councils().length;
    if (svc.library.errors.length)
      add(
        'library',
        'Advisor library',
        'fail',
        svc.library.errors.slice(0, 5).join('; '),
        'Fix or restore the listed files.',
      );
    else if (n < 2 || !c)
      add(
        'library',
        'Advisor library',
        'fail',
        `${n} advisors and ${c} councils found`,
        'Reinstall to restore the shipped library.',
      );
    else add('library', 'Advisor library', 'ok', `${n} advisors, ${c} councils`);
    const route = svc.store.settings().defaultRoute;
    const catalog = providerCatalog(loadEnv(env));
    const keyed = catalog.filter((p) => p.hasKey && !p.local);
    if (route && !catalog.find((p) => p.id === route.provider)?.hasKey)
      add(
        'providers',
        'API providers',
        'warn',
        `${route.provider} is selected but has no key`,
        'Add its key to .env, or choose another provider in Settings.',
      );
    else if (route)
      add('providers', 'API providers', 'ok', `Default is ${route.provider}, model ${route.model}`);
    else
      add(
        'providers',
        'API providers',
        'info',
        keyed.length
          ? `Keys found for ${keyed.map((k) => k.label).join(', ')}, but no default model is chosen`
          : 'None configured. Claude Code mode and the examples do not need one.',
      );
  } catch (e) {
    add(
      'db',
      'Database',
      'fail',
      (e as Error).message,
      'Check that no other program has the database open exclusively.',
    );
  } finally {
    if (!existing) svc?.close();
  }
  try {
    const p = port(env);
    if (existing) add('port', 'Port', 'ok', `Serving on ${servingOn ?? p}`);
    else if (await portFree(p)) add('port', 'Port', 'ok', `${p} is free`);
    else
      add(
        'port',
        'Port',
        'info',
        `${p} is in use. That is expected if ${BRAND.name} is already running.`,
        `Otherwise set ${BRAND.envPrefix}_PORT to another port.`,
      );
  } catch (e) {
    add('port', 'Port', 'fail', (e as Error).message);
  }
  if (root) {
    const built =
      existsSync(join(root, 'apps/web/dist/index.html')) ||
      existsSync(join(root, 'web/index.html'));
    add(
      'web',
      'Web app',
      built ? 'ok' : 'warn',
      built ? 'Built' : 'Not built yet',
      built ? undefined : 'Run pnpm build, or pnpm start, which builds it for you.',
    );
  }
  const browser = findBrowser(env);
  add(
    'pdf',
    'PDF export',
    browser ? 'ok' : 'warn',
    browser ?? 'No Chromium browser found',
    browser ? undefined : 'Install Chrome or Edge, or export HTML and print it.',
  );
  const claude = (env['PATH'] ?? '').split(':').some((d) => d && existsSync(join(d, 'claude')));
  add(
    'claude',
    'Claude Code',
    claude ? 'ok' : 'info',
    claude ? 'Found on PATH' : 'Not found on PATH. Only needed for Claude Code mode.',
  );
  return out;
}
