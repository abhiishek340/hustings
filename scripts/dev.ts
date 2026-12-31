/** `pnpm dev`: API server with restart on change, plus Vite with hot reload. */
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const kids = [
  spawn(
    process.execPath,
    ['--watch', join(root, 'apps/cli/src/main.ts'), 'serve', '--no-open', '--dev'],
    { stdio: 'inherit', cwd: root },
  ),
  spawn(process.execPath, [join(root, 'apps/web/node_modules/vite/bin/vite.js')], {
    stdio: 'inherit',
    cwd: join(root, 'apps/web'),
  }),
];
const stop = () => kids.forEach((k) => k.kill());
process.on('SIGINT', stop).on('SIGTERM', stop);
kids.forEach((k) => k.on('exit', stop));
