/** Builds the web app, then bundles CLI + server into dist/, a self-contained install folder. */
import { cpSync, chmodSync, mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const vite = join(root, 'apps/web/node_modules/vite/bin/vite.js');
const web = spawnSync(
  process.execPath,
  [vite, 'build', ...(process.argv.includes('--quiet') ? ['--logLevel', 'error'] : [])],
  { cwd: join(root, 'apps/web'), stdio: 'inherit' },
);
if (web.status !== 0) process.exit(web.status ?? 1);
if (process.argv.includes('--web-only')) process.exit(0);

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
await build({
  entryPoints: [join(root, 'apps/cli/src/main.ts')],
  outfile: join(dist, 'hustings.mjs'),
  bundle: true,
  platform: 'node',
  target: 'node24',
  format: 'esm',
  legalComments: 'linked',
  logLevel: 'warning',
  banner: {
    js: "import { createRequire as __cr } from 'node:module';\nconst require = __cr(import.meta.url);",
  },
});
chmodSync(join(dist, 'hustings.mjs'), 0o755);
for (const [from, to] of [
  ['apps/web/dist', 'web'],
  ['advisors/profiles', 'advisors/profiles'],
  ['councils', 'councils'],
  ['examples/sessions', 'examples/sessions'],
  ['.claude/skills', 'claude/skills'],
  ['.claude/agents', 'claude/agents'],
  ['licenses', 'licenses'],
  ['LICENSE', 'LICENSE'],
  ['THIRD_PARTY_NOTICES.md', 'THIRD_PARTY_NOTICES.md'],
] as const)
  cpSync(join(root, from), join(dist, to), { recursive: true });
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as Record<string, unknown>;
writeFileSync(
  join(dist, 'package.json'),
  `${JSON.stringify({ name: 'hustings', version: pkg['version'], description: pkg['description'], license: 'MIT', author: pkg['author'], type: 'module', bin: { hustings: './hustings.mjs' }, engines: pkg['engines'] }, null, 2)}\n`,
);
console.log('Built dist/');
