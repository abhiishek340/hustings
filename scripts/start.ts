/** `pnpm start`: builds the web app if it is missing or stale, then starts the app and opens it. */
import { existsSync, readdirSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
if (Number(process.versions.node.split('.')[0]) < 24) {
  console.error(`Node.js 24 or newer is required. You have ${process.versions.node}.`);
  process.exit(1);
}
const newest = (dir: string): number =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile() && !d.parentPath.includes('node_modules'))
    .reduce((m, d) => Math.max(m, statSync(join(d.parentPath, d.name)).mtimeMs), 0);
const built = join(root, 'apps/web/dist/index.html');
if (
  !existsSync(built) ||
  Math.max(newest(join(root, 'apps/web/src')), newest(join(root, 'packages/core/src'))) >
    statSync(built).mtimeMs
) {
  console.log('Building the web app (first run, or it changed)...');
  const r = spawnSync(process.execPath, [join(root, 'scripts/build.ts'), '--web-only', '--quiet'], {
    stdio: 'inherit',
  });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
process.argv.splice(2, 0, 'serve');
await import('../apps/cli/src/main.ts');
