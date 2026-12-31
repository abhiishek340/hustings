import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  AdvisorProfile,
  BRAND,
  DEPTHS,
  DOMAINS,
  EMBLEMS,
  CouncilTemplate,
  estimateRequests,
  fold,
  parseEvent,
  renderHtml,
  type Domain,
} from '@hustings/core';

const root = resolve(import.meta.dirname, '../..');
const json = (dir: string) =>
  readdirSync(join(root, dir))
    .filter((f) => f.endsWith('.json'))
    .map((f) => [f, JSON.parse(readFileSync(join(root, dir, f), 'utf8')) as unknown] as const);

describe('advisor library', () => {
  const advisors = json('advisors/profiles').map(([f, x]) => [f, AdvisorProfile.parse(x)] as const);
  it('names files after ids', () => advisors.forEach(([f, a]) => expect(f).toBe(`${a.id}.json`)));
  it('covers every domain with an original archetype', () => {
    const covered = new Set(
      advisors.filter(([, a]) => a.kind === 'archetype').flatMap(([, a]) => a.domains),
    );
    expect((Object.keys(DOMAINS) as Domain[]).filter((d) => !covered.has(d))).toEqual([]);
  });
  it('labels every real-person profile as a simulation, without quotations', () => {
    for (const [f, a] of advisors.filter(([, x]) => x.kind === 'inspired')) {
      expect(a.summary, f).toMatch(/simulat/i);
      expect(JSON.stringify([a.principles, a.heuristics]), f).not.toMatch(/[“”]/);
    }
  });
  it('repeats no heuristic between advisors', () => {
    const all = advisors.flatMap(([, a]) => a.heuristics);
    expect(new Set(all).size).toBe(all.length);
  });
  it('gives checked sources a date and a link', () => {
    for (const [f, a] of advisors)
      for (const s of a.sources)
        expect(
          s.verification === 'url-checked' ? !!s.url && !!s.checkedOn : !s.checkedOn,
          `${f} ${s.id}`,
        ).toBe(true);
  });
  it('uses only emblems that exist', () =>
    advisors.forEach(([, a]) => expect(EMBLEMS).toContain(a.visual.emblem)));
});

describe('councils', () => {
  it('put a skeptic or dissenter in the first three seats', () => {
    const stance = new Map(
      json('advisors/profiles')
        .map(([, x]) => AdvisorProfile.parse(x))
        .map((a) => [a.id, a.stance]),
    );
    for (const [f, x] of json('councils')) {
      const c = CouncilTemplate.parse(x);
      expect(
        c.seats
          .slice(0, 3)
          .some((s) => ['skeptic', 'dissent'].includes(stance.get(s.candidates[0]!)!)),
        f,
      ).toBe(true);
    }
  });
});

describe('examples', () => {
  const sessions = json('examples/sessions').map(
    ([f, x]) => [f, fold((x as { events: unknown[] }).events.map(parseEvent))] as const,
  );
  it('ships five complete, marked recordings', () => {
    expect(sessions).toHaveLength(5);
    for (const [f, s] of sessions) {
      expect(s, f).toMatchObject({
        isExample: true,
        phase: 'COMPLETED',
        config: { executor: 'recorded' },
      });
      expect(renderHtml(s)).toContain('Recorded example');
      expect(Object.values(s.tasks).filter((t) => t.status !== 'done')).toEqual([]);
    }
  });
  it('puts no invented words in the mouths of real people', () => {
    for (const [f, s] of sessions)
      expect(
        Object.values(s.profiles).filter((p) => p.kind === 'inspired'),
        f,
      ).toEqual([]);
  });
});

describe('Claude Code integration', () => {
  const skill = readFileSync(join(root, '.claude/skills/hustings/SKILL.md'), 'utf8');
  it('keeps the description within the listing limit and states real request ranges', () => {
    expect(/^description: (.*)$/m.exec(skill)![1]!.length).toBeLessThan(1536);
    for (const d of ['quick', 'standard', 'deep'] as const) {
      const e = estimateRequests({ ...DEPTHS[d], strategy: 'council' });
      expect(skill).toContain(`${d} ${e.min} to ${e.max}`);
    }
  });
  it('gives the advisor agent nothing but the two council tools', () => {
    const agent = readFileSync(join(root, '.claude/agents/hustings-advisor.md'), 'utf8');
    expect(/^tools: (.*)$/m.exec(agent)![1]).toBe('mcp__hustings__brief, mcp__hustings__submit');
  });

  let dir: string;
  beforeEach(() => void (dir = mkdtempSync(join(tmpdir(), 'hustings-install-'))));
  afterEach(() => rmSync(dir, { recursive: true, force: true }));
  const install = (...args: string[]) =>
    spawnSync(
      process.execPath,
      [join(root, 'apps/cli/src/main.ts'), 'install-skill', '--project', dir, ...args],
      { encoding: 'utf8', env: { ...process.env, HUSTINGS_HOME: join(dir, 'home') } },
    );
  it('installs into another project, keeps its config, and will not overwrite edits', () => {
    writeFileSync(
      join(dir, '.mcp.json'),
      JSON.stringify({ mcpServers: { other: { command: 'x' } } }),
    );
    mkdirSync(join(dir, '.claude'));
    writeFileSync(
      join(dir, '.claude/settings.json'),
      JSON.stringify({ model: 'mine', permissions: { allow: ['Read'], deny: ['WebFetch'] } }),
    );
    expect(install().status).toBe(1); // no --yes, no terminal: nothing is written
    expect(existsSync(join(dir, '.claude/skills'))).toBe(false);
    expect(install('--yes', '--allow').status).toBe(0);
    const mcp = JSON.parse(readFileSync(join(dir, '.mcp.json'), 'utf8')) as {
      mcpServers: Record<string, { args: string[] }>;
    };
    expect(Object.keys(mcp.mcpServers)).toEqual(['other', 'hustings']);
    expect(JSON.parse(readFileSync(join(dir, '.claude/settings.json'), 'utf8'))).toMatchObject({
      model: 'mine',
      permissions: {
        allow: ['Read', 'mcp__hustings__brief', 'mcp__hustings__submit'],
        deny: ['WebFetch'],
      },
    });
    const wrapper = spawnSync(join(dir, '.claude/skills/hustings/scripts/hustings'), ['version'], {
      encoding: 'utf8',
      cwd: tmpdir(),
    });
    expect(wrapper.stdout.trim()).toBe('0.1.0');
    expect(install('--yes').status).toBe(0); // identical files are fine
    writeFileSync(join(dir, '.claude/skills/hustings/SKILL.md'), 'my edits');
    const again = install('--yes');
    expect(again.status).toBe(1);
    expect(again.stderr).toContain('--force');
    expect(readFileSync(join(dir, '.claude/skills/hustings/SKILL.md'), 'utf8')).toBe('my edits');
  });
});

describe('repository', () => {
  const tracked = spawnSync('git', ['ls-files', '-co', '--exclude-standard'], {
    cwd: root,
    encoding: 'utf8',
  })
    .stdout.split('\n')
    .filter((f) => f && existsSync(join(root, f)));
  it('contains no credentials or private data', () => {
    const secret =
      /\b(?:sk-(?:ant|proj|or)-[A-Za-z0-9_-]{20,}|AIza[0-9A-Za-z_-]{35}|gh[pousr]_[A-Za-z0-9]{36}|AKIA[0-9A-Z]{16})\b/;
    for (const f of tracked.filter((x) => !/\.(png|woff2?|gif|ico|pdf|lock)$/.test(x)))
      expect(secret.test(readFileSync(join(root, f), 'utf8')), f).toBe(false);
    expect(tracked.filter((f) => /(^|\/)\.env$|\.sqlite/.test(f))).toEqual([]);
  });
  it('has no broken relative links in Markdown', () => {
    const broken = tracked
      .filter((f) => f.endsWith('.md'))
      .flatMap((f) =>
        [
          ...readFileSync(join(root, f), 'utf8').matchAll(
            /\]\((?!https?:|mailto:|#)([^)\s#]+)(?:#[^)]*)?\)/g,
          ),
        ]
          .map((m) => decodeURIComponent(m[1]!))
          .filter((l) => !existsSync(resolve(root, dirname(f), l)))
          .map((l) => `${f} -> ${l}`),
      );
    expect(broken).toEqual([]);
  });
  it('keeps branding in one place', () => {
    expect(BRAND.slug).toBe('hustings');
    const code = tracked
      .filter((f) => /^apps\/web\/src\/.*\.tsx?$/.test(f))
      .filter((f) => />\s*Hustings\s*</.test(readFileSync(join(root, f), 'utf8')));
    expect(code).toEqual([]);
  });
});
