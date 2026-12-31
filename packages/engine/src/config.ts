import { chmodSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BRAND } from '@hustings/core';

export type Env = Record<string, string | undefined>;

/** Repo root in development, install root when bundled. Found by looking for the advisor library. */
export function assetRoot(): string {
  let dir = dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 8; i++) {
    if (existsSync(join(dir, 'advisors', 'profiles')) && existsSync(join(dir, 'councils')))
      return dir;
    dir = dirname(dir);
  }
  throw new Error(
    'Could not find the advisor library next to this installation. Reinstall, or run from the repository.',
  );
}

export function dataDir(env: Env = process.env): string {
  const dir = resolve(env[`${BRAND.envPrefix}_HOME`] ?? join(homedir(), BRAND.dataDirName));
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  try {
    chmodSync(dir, 0o700);
  } catch {
    // Not fatal on filesystems without POSIX modes.
  }
  return dir;
}

/** Reads KEY=value lines. Real environment variables win. */
export function loadEnv(base: Env = process.env, files?: string[]): Env {
  const out: Env = {};
  const read = (file: string) => {
    if (!existsSync(file)) return;
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      const m = /^\s*(?:export\s+)?([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
      if (m?.[1] && m[2]) out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
    }
  };
  if (files) files.forEach(read);
  else {
    // The first file may say where the data folder is, and that folder has a file of its own.
    read(join(assetRoot(), '.env'));
    const set = Object.entries(base).filter(([, v]) => v);
    read(join(dataDir({ ...out, ...Object.fromEntries(set) }), '.env'));
  }
  for (const [k, v] of Object.entries(base)) if (v !== undefined && v !== '') out[k] = v;
  return out;
}

export function port(env: Env = process.env): number {
  const raw = env[`${BRAND.envPrefix}_PORT`];
  if (!raw) return BRAND.defaultPort;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > 65535)
    throw new Error(`${BRAND.envPrefix}_PORT must be a port number, got "${raw}"`);
  return n;
}
