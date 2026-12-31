import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { BRAND } from '@hustings/core';
import { assetRoot, invalid } from '@hustings/engine';

interface InstallOptions {
  project: string | undefined;
  allow: boolean;
  yes: boolean;
  force: boolean;
  print: (s: string) => void;
  runClaude: (args: string[]) => { status: number | null; stderr: string };
}

const SKILL_FILES = ['SKILL.md', 'reference/create-advisor.md', 'reference/commands.md'];
const AGENTS = [`${BRAND.slug}-advisor.md`, `${BRAND.slug}-researcher.md`];
const TOOLS = [`mcp__${BRAND.slug}__brief`, `mcp__${BRAND.slug}__submit`];

/** Copies the skill, agents and MCP registration. Shows the plan first and never replaces a changed file without --force. */
export async function installSkill(o: InstallOptions): Promise<void> {
  const root = assetRoot();
  const source = [join(root, '.claude'), join(root, 'claude')].find((d) =>
    existsSync(join(d, 'skills', BRAND.slug)),
  );
  if (!source) throw invalid('The skill files are missing from this installation.');
  const project = o.project === undefined ? null : resolve(o.project);
  if (project && !existsSync(project)) throw invalid(`${project} does not exist`);
  if (project === root)
    throw invalid('This repository already has the skill. Open Claude Code here and use it.');
  const target = project ? join(project, '.claude') : join(homedir(), '.claude');
  const entry = [
    join(dirname(fileURLToPath(import.meta.url)), 'main.ts'),
    fileURLToPath(import.meta.url),
  ].find((p) => existsSync(p)) as string;
  const command = [process.execPath, entry];

  const files: { path: string; body: string; mode?: number }[] = [
    ...SKILL_FILES.map((f) => ({
      path: join(target, 'skills', BRAND.slug, f),
      body: readFileSync(join(source, 'skills', BRAND.slug, f), 'utf8'),
    })),
    {
      path: join(target, 'skills', BRAND.slug, 'scripts', BRAND.slug),
      body: `#!/bin/sh\nexec ${command.map((c) => `'${c.replaceAll("'", "'\\''")}'`).join(' ')} "$@"\n`,
      mode: 0o755,
    },
    ...AGENTS.map((f) => ({
      path: join(target, 'agents', f),
      body: readFileSync(join(source, 'agents', f), 'utf8'),
    })),
  ];
  const server = { command: command[0] as string, args: [...command.slice(1), 'mcp'] };
  const mcpPath = project ? join(project, '.mcp.json') : null;
  const settingsPath = join(target, 'settings.json');
  const readJson = (p: string): Record<string, unknown> => {
    if (!existsSync(p)) return {};
    try {
      return JSON.parse(readFileSync(p, 'utf8')) as Record<string, unknown>;
    } catch {
      throw invalid(`${p} is not valid JSON, so it was left alone. Fix it and run this again.`);
    }
  };
  const mcp = mcpPath ? readJson(mcpPath) : null;
  const existing = (mcp?.['mcpServers'] as Record<string, unknown> | undefined)?.[BRAND.slug];
  const settings = o.allow ? readJson(settingsPath) : null;

  const changed = files.filter(
    (f) => existsSync(f.path) && readFileSync(f.path, 'utf8') !== f.body,
  );
  if (existing && JSON.stringify(existing) !== JSON.stringify(server) && mcpPath)
    changed.push({ path: `${mcpPath} (server "${BRAND.slug}")`, body: '' });
  if (changed.length && !o.force)
    throw invalid(
      `These already exist and differ, so nothing was changed:\n${changed.map((f) => `  ${f.path}`).join('\n')}\nUse --force to replace them.`,
    );

  o.print(
    `This will write:\n${files.map((f) => `  ${f.path}`).join('\n')}\n${mcpPath ? `and add the "${BRAND.slug}" server to ${mcpPath}` : `and register a local MCP server by running: claude mcp add --scope user ${BRAND.slug}`}${o.allow ? `\nand allow ${TOOLS.join(', ')} in ${settingsPath}` : ''}`,
  );
  if (!o.yes) {
    if (!process.stdin.isTTY)
      throw invalid('Nothing was written. Add --yes to go ahead without a prompt.');
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const a = await rl.question('Continue? [y/N] ');
    rl.close();
    if (!/^y(es)?$/i.test(a.trim())) return o.print('Nothing was written.');
  }
  for (const f of files) {
    mkdirSync(dirname(f.path), { recursive: true });
    writeFileSync(f.path, f.body);
    if (f.mode) chmodSync(f.path, f.mode);
  }
  if (mcpPath && mcp) {
    mcp['mcpServers'] = { ...(mcp['mcpServers'] as object | undefined), [BRAND.slug]: server };
    writeFileSync(mcpPath, `${JSON.stringify(mcp, null, 2)}\n`);
  } else {
    if (o.force) o.runClaude(['mcp', 'remove', '--scope', 'user', BRAND.slug]);
    const r = o.runClaude([
      'mcp',
      'add',
      '--scope',
      'user',
      BRAND.slug,
      '--',
      server.command,
      ...server.args,
    ]);
    if (r.status !== 0)
      o.print(
        `Claude Code did not register the server (${(r.stderr || 'is the claude command installed?').trim()}).\nRun this yourself: claude mcp add --scope user ${BRAND.slug} -- ${[server.command, ...server.args].join(' ')}`,
      );
  }
  if (settings) {
    const p = (settings['permissions'] ?? {}) as { allow?: string[] };
    settings['permissions'] = { ...p, allow: [...new Set([...(p.allow ?? []), ...TOOLS])] };
    writeFileSync(settingsPath, `${JSON.stringify(settings, null, 2)}\n`);
  }
  o.print(
    `Installed. Start a new Claude Code session${project ? ` in ${relative(process.cwd(), project) || project}` : ''} and type /${BRAND.slug} followed by a decision.${o.allow ? '' : `\nClaude Code will ask before advisors use ${TOOLS.join(' and ')}. Approve them once, or re-run with --allow.`}`,
  );
}
