import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AdvisorProfile, CouncilTemplate } from '@hustings/core';
import { conflict, invalid, notFound } from './errors.ts';
import type { Store } from './store.ts';

function readDir<T>(dir: string, parse: (x: unknown) => T): { items: T[]; errors: string[] } {
  const items: T[] = [];
  const errors: string[] = [];
  if (!existsSync(dir)) return { items, errors: [`${dir} does not exist`] };
  for (const f of readdirSync(dir)
    .filter((x) => x.endsWith('.json'))
    .sort()) {
    try {
      items.push(parse(JSON.parse(readFileSync(join(dir, f), 'utf8'))));
    } catch (e) {
      errors.push(`${f}: ${(e as Error).message.slice(0, 300)}`);
    }
  }
  return { items, errors };
}

/** Shipped profiles are read-only files. User edits and custom advisors are versions in SQLite layered on top. */
export class Library {
  readonly builtIn: Map<string, AdvisorProfile>;
  readonly builtInCouncils: Map<string, CouncilTemplate>;
  readonly errors: string[];
  private readonly store: Store;

  constructor(store: Store, root: string) {
    this.store = store;
    const a = readDir(join(root, 'advisors', 'profiles'), (x) => AdvisorProfile.parse(x));
    const c = readDir(join(root, 'councils'), (x) => CouncilTemplate.parse(x));
    this.builtIn = new Map(a.items.map((x) => [x.id, x]));
    this.builtInCouncils = new Map(c.items.map((x) => [x.id, x]));
    this.errors = [...a.errors, ...c.errors];
  }

  advisors(): AdvisorProfile[] {
    const merged = new Map(this.builtIn);
    for (const a of this.store.latestAdvisors()) merged.set(a.id, a);
    const flags = this.store.advisorFlags();
    return [...merged.values()]
      .map((a) => ({ ...a, enabled: flags.get(a.id) ?? a.enabled }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }
  advisor(id: string): AdvisorProfile {
    const a = this.advisors().find((x) => x.id === id);
    if (!a) throw notFound(`Advisor "${id}"`);
    return a;
  }
  /** Accepts an id or a display name, case-insensitively. */
  find(q: string): AdvisorProfile {
    const n = q.trim().toLowerCase();
    const all = this.advisors();
    const strip = (x: string) => x.toLowerCase().replace(/^the /, '');
    const hit =
      all.find((a) => a.id === n) ??
      all.find((a) => strip(a.name) === strip(n)) ??
      (() => {
        const part = all.filter(
          (a) => a.name.toLowerCase().includes(n) || a.id.includes(n.replaceAll(' ', '-')),
        );
        if (part.length > 1)
          throw invalid(`"${q}" matches several advisors: ${part.map((a) => a.name).join(', ')}`);
        return part[0];
      })();
    if (!hit) throw notFound(`Advisor "${q}"`);
    return hit;
  }
  versions(id: string): AdvisorProfile[] {
    const base = this.builtIn.get(id);
    const out = [...this.store.advisorVersions(id), ...(base ? [base] : [])];
    if (!out.length) throw notFound(`Advisor "${id}"`);
    return out;
  }
  create(a: AdvisorProfile): AdvisorProfile {
    if (this.advisors().some((x) => x.id === a.id))
      throw conflict(`An advisor with id "${a.id}" already exists`);
    this.store.saveAdvisor({ ...a, version: 1 });
    return this.advisor(a.id);
  }
  update(id: string, a: AdvisorProfile): AdvisorProfile {
    const current = this.advisor(id);
    if (a.id !== id) throw invalid('An advisor id cannot be changed');
    this.store.saveAdvisor({ ...a, version: current.version + 1 });
    return this.advisor(id);
  }
  setEnabled(id: string, enabled: boolean): AdvisorProfile {
    this.advisor(id);
    this.store.setAdvisorEnabled(id, enabled);
    return this.advisor(id);
  }
  remove(id: string): void {
    this.advisor(id);
    if (!this.store.deleteAdvisor(id) && this.builtIn.has(id))
      throw conflict('Built-in advisors cannot be deleted. Disable it instead.');
  }

  councils(): CouncilTemplate[] {
    const merged = new Map(this.builtInCouncils);
    for (const c of this.store.councils()) merged.set(c.id, c);
    return [...merged.values()].sort((a, b) => a.name.localeCompare(b.name));
  }
  saveCouncil(c: CouncilTemplate): CouncilTemplate {
    if (c.minSeats > c.maxSeats) throw invalid('Minimum seats cannot exceed maximum seats');
    const ids = new Set(this.advisors().map((a) => a.id));
    const unknown = c.seats.flatMap((s) => s.candidates).filter((x) => !ids.has(x));
    if (unknown.length) throw invalid(`Unknown advisors: ${[...new Set(unknown)].join(', ')}`);
    this.store.saveCouncil({ ...c, custom: true });
    return { ...c, custom: true };
  }
  removeCouncil(id: string): void {
    if (!this.store.deleteCouncil(id))
      throw this.builtInCouncils.has(id)
        ? conflict('Built-in councils cannot be deleted')
        : notFound(`Council "${id}"`);
  }
}
