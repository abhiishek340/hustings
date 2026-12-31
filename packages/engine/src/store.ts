import { chmodSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import {
  AdvisorProfile,
  CouncilTemplate,
  Settings,
  fold,
  parseEvent,
  parseEventInput,
  type DocumentInfo,
  type EventInput,
  type MemoryEntry,
  type OutcomeRecord,
  type SessionEvent,
  type SessionState,
  type SessionSummary,
  type Workspace,
} from '@hustings/core';
import { conflict, notFound } from './errors.ts';

const MIGRATIONS = [
  `
  CREATE TABLE workspaces (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL, created_at TEXT NOT NULL);
  CREATE TABLE sessions (
    id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, title TEXT NOT NULL, question TEXT NOT NULL, phase TEXT NOT NULL,
    is_example INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, summary TEXT NOT NULL);
  CREATE INDEX sessions_by_workspace ON sessions (workspace_id, updated_at DESC);
  CREATE TABLE events (
    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE, seq INTEGER NOT NULL, at TEXT NOT NULL,
    type TEXT NOT NULL, payload TEXT NOT NULL, key TEXT, PRIMARY KEY (session_id, seq)) WITHOUT ROWID;
  CREATE UNIQUE INDEX events_once ON events (session_id, key) WHERE key IS NOT NULL;
  CREATE TABLE sources (
    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE, ref TEXT NOT NULL, title TEXT NOT NULL, text TEXT,
    note TEXT NOT NULL DEFAULT '', PRIMARY KEY (session_id, ref));
  CREATE TABLE advisors (id TEXT NOT NULL, version INTEGER NOT NULL, json TEXT NOT NULL, PRIMARY KEY (id, version));
  CREATE TABLE advisor_flags (id TEXT PRIMARY KEY, enabled INTEGER NOT NULL);
  CREATE TABLE councils (id TEXT PRIMARY KEY, json TEXT NOT NULL);
  CREATE TABLE memory (
    n INTEGER PRIMARY KEY, id TEXT UNIQUE NOT NULL, workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, kind TEXT NOT NULL, title TEXT NOT NULL,
    body TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, source_session_id TEXT);
  CREATE VIRTUAL TABLE memory_fts USING fts5(title, body, content='memory', content_rowid='n', tokenize='porter unicode61');
  CREATE TRIGGER memory_ai AFTER INSERT ON memory BEGIN INSERT INTO memory_fts(rowid,title,body) VALUES (new.n,new.title,new.body); END;
  CREATE TRIGGER memory_ad AFTER DELETE ON memory BEGIN INSERT INTO memory_fts(memory_fts,rowid,title,body) VALUES ('delete',old.n,old.title,old.body); END;
  CREATE TRIGGER memory_au AFTER UPDATE ON memory BEGIN
    INSERT INTO memory_fts(memory_fts,rowid,title,body) VALUES ('delete',old.n,old.title,old.body);
    INSERT INTO memory_fts(rowid,title,body) VALUES (new.n,new.title,new.body); END;
  CREATE TABLE documents (
    id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, name TEXT NOT NULL, kind TEXT NOT NULL,
    source_url TEXT, bytes INTEGER NOT NULL, text TEXT NOT NULL, added_at TEXT NOT NULL);
  CREATE TABLE outcomes (session_id TEXT PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE, workspace_id TEXT NOT NULL, json TEXT NOT NULL, recorded_at TEXT NOT NULL);
  CREATE TABLE outcome_reviews (session_id TEXT NOT NULL REFERENCES outcomes(session_id) ON DELETE CASCADE, at TEXT NOT NULL, json TEXT NOT NULL);
  CREATE TABLE kv (key TEXT PRIMARY KEY, json TEXT NOT NULL);
  `,
];

export const newId = (prefix: string): string => `${prefix}_${randomBytes(8).toString('hex')}`;

type Row = Record<string, SQLInputValue>;
const J = <T>(s: unknown): T => JSON.parse(String(s)) as T;

/** Turns user text into a safe FTS5 query: quoted terms joined with OR. */
export function ftsQuery(q: string): string {
  const stop = new Set([
    'the',
    'and',
    'for',
    'should',
    'with',
    'our',
    'that',
    'this',
    'are',
    'from',
    'what',
    'into',
    'whether',
  ]);
  const terms = [...new Set(q.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [])]
    .filter((t) => !stop.has(t))
    .slice(0, 24);
  return terms.map((t) => `"${t}"`).join(' OR ');
}

export class Store {
  readonly db: DatabaseSync;
  readonly path: string;

  constructor(path: string) {
    this.path = path;
    this.db = new DatabaseSync(path, { timeout: 5000 });
    this.db.exec(
      'PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON;',
    );
    if (path !== ':memory:') {
      try {
        chmodSync(path, 0o600);
      } catch {
        // Best effort on filesystems without POSIX modes.
      }
    }
    this.migrate();
  }

  close(): void {
    this.db.close();
  }

  private migrate(): void {
    this.tx(() => {
      const have = Number((this.db.prepare('PRAGMA user_version').get() as Row)['user_version']);
      if (have > MIGRATIONS.length)
        throw new Error('This database was written by a newer version. Update before opening it.');
      for (const sql of MIGRATIONS.slice(have)) this.db.exec(sql);
      this.db.exec(`PRAGMA user_version = ${MIGRATIONS.length}`);
      if (!this.all('SELECT id FROM workspaces LIMIT 1').length)
        this.createWorkspace('Personal', 'Your default workspace');
    });
  }

  private depth = 0;
  tx<T>(fn: () => T): T {
    if (this.depth > 0) return fn();
    this.db.exec('BEGIN IMMEDIATE');
    this.depth++;
    try {
      const out = fn();
      this.db.exec('COMMIT');
      return out;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    } finally {
      this.depth--;
    }
  }
  private all(sql: string, ...args: SQLInputValue[]): Row[] {
    return this.db.prepare(sql).all(...args) as Row[];
  }
  private one(sql: string, ...args: SQLInputValue[]): Row | undefined {
    return this.db.prepare(sql).get(...args) as Row | undefined;
  }
  private run(sql: string, ...args: SQLInputValue[]): number {
    return Number(this.db.prepare(sql).run(...args).changes);
  }

  /* ---------------------------------------------------------------- events */

  /**
   * Appends events atomically. `expectedSeq` gives optimistic concurrency between the server and
   * Claude Code's CLI/MCP processes. Events whose key already exists are dropped, which makes retries safe.
   */
  append(
    sessionId: string,
    inputs: readonly EventInput[],
    expectedSeq?: number,
    at = new Date().toISOString(),
  ): SessionEvent[] {
    const parsed = inputs.map(parseEventInput);
    return this.tx(() => {
      const row = this.one('SELECT MAX(seq) AS seq FROM events WHERE session_id = ?', sessionId);
      let seq = Number(row?.['seq'] ?? 0);
      if (expectedSeq !== undefined && seq !== expectedSeq)
        throw conflict('The session moved on while this was being prepared');
      const out: SessionEvent[] = [];
      for (const e of parsed) {
        if (e.type === 'session.created') {
          if (seq !== 0) throw conflict('Session already exists');
          this.run(
            'INSERT INTO sessions (id, workspace_id, title, question, phase, is_example, created_at, updated_at, summary) VALUES (?,?,?,?,?,?,?,?,?)',
            sessionId,
            e.payload.workspaceId,
            e.payload.title,
            e.payload.question,
            'CREATED',
            e.payload.isExample ? 1 : 0,
            at,
            at,
            '{}',
          );
        } else if (seq === 0) throw notFound(`Session ${sessionId}`);
        if (
          e.key &&
          this.one('SELECT 1 FROM events WHERE session_id = ? AND key = ?', sessionId, e.key)
        )
          continue;
        seq++;
        this.run(
          'INSERT INTO events (session_id, seq, at, type, payload, key) VALUES (?,?,?,?,?,?)',
          sessionId,
          seq,
          at,
          e.type,
          JSON.stringify(e.payload),
          e.key ?? null,
        );
        out.push({ ...e, sessionId, seq, at } as SessionEvent);
      }
      if (out.length) this.refresh(sessionId);
      return out;
    });
  }

  /** Imports a recorded session verbatim, keeping its timestamps. */
  importSession(events: readonly unknown[]): string {
    const parsed = events.map(parseEvent);
    const state = fold(parsed);
    this.tx(() => {
      this.run('DELETE FROM sessions WHERE id = ?', state.id);
      this.run(
        'INSERT INTO sessions (id, workspace_id, title, question, phase, is_example, created_at, updated_at, summary) VALUES (?,?,?,?,?,?,?,?,?)',
        state.id,
        state.workspaceId,
        state.title,
        state.question,
        state.phase,
        state.isExample ? 1 : 0,
        state.createdAt,
        state.updatedAt,
        '{}',
      );
      const ins = this.db.prepare(
        'INSERT INTO events (session_id, seq, at, type, payload, key) VALUES (?,?,?,?,?,?)',
      );
      for (const e of parsed)
        ins.run(e.sessionId, e.seq, e.at, e.type, JSON.stringify(e.payload), e.key ?? null);
      this.refresh(state.id);
    });
    return state.id;
  }

  private refresh(id: string): void {
    const s = this.state(id);
    const summary: Pick<
      SessionSummary,
      'depth' | 'executor' | 'parentId' | 'advisorIds' | 'verdict'
    > = {
      depth: s.config.depth,
      executor: s.config.executor,
      parentId: s.parentId,
      advisorIds: s.council?.seats.map((x) => x.advisorId) ?? [],
      verdict: s.verdict
        ? { headline: s.verdict.headline, confidence: s.verdict.confidence, kind: s.verdict.kind }
        : null,
    };
    this.run(
      'UPDATE sessions SET phase = ?, updated_at = ?, summary = ? WHERE id = ?',
      s.phase,
      s.updatedAt,
      JSON.stringify(summary),
      id,
    );
  }

  events(id: string, after = 0): SessionEvent[] {
    return this.all(
      'SELECT seq, at, type, payload, key FROM events WHERE session_id = ? AND seq > ? ORDER BY seq',
      id,
      after,
    ).map(
      (r) =>
        ({
          sessionId: id,
          seq: Number(r['seq']),
          at: r['at'],
          type: r['type'],
          payload: J(r['payload']),
          ...(r['key'] ? { key: r['key'] } : {}),
        }) as SessionEvent,
    );
  }
  lastSeq(id: string): number {
    return Number(
      this.one('SELECT MAX(seq) AS seq FROM events WHERE session_id = ?', id)?.['seq'] ?? 0,
    );
  }
  hasSession(id: string): boolean {
    return !!this.one('SELECT 1 FROM sessions WHERE id = ?', id);
  }
  state(id: string): SessionState {
    const events = this.events(id);
    if (!events.length) throw notFound(`Session ${id}`);
    return fold(events);
  }

  private toSummary = (r: Row): SessionSummary => ({
    id: String(r['id']),
    workspaceId: String(r['workspace_id']),
    title: String(r['title']),
    question: String(r['question']),
    phase: r['phase'] as SessionSummary['phase'],
    isExample: r['is_example'] === 1,
    createdAt: String(r['created_at']),
    updatedAt: String(r['updated_at']),
    hasOutcome: r['has_outcome'] === 1,
    ...J<Pick<SessionSummary, 'depth' | 'executor' | 'parentId' | 'advisorIds' | 'verdict'>>(
      r['summary'],
    ),
  });
  sessions(filter: { workspaceId?: string; q?: string } = {}): SessionSummary[] {
    const like = filter.q ? `%${filter.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
    return this.all(
      `SELECT s.*, EXISTS (SELECT 1 FROM outcomes o WHERE o.session_id = s.id) AS has_outcome FROM sessions s
       WHERE (?1 IS NULL OR s.workspace_id = ?1 OR s.is_example = 1)
         AND (?2 IS NULL OR s.title LIKE ?2 ESCAPE '\\' OR s.question LIKE ?2 ESCAPE '\\' OR s.summary LIKE ?2 ESCAPE '\\')
       ORDER BY s.is_example, s.created_at DESC`,
      filter.workspaceId ?? null,
      like,
    ).map(this.toSummary);
  }
  summary(id: string): SessionSummary {
    const r = this.one(
      'SELECT s.*, EXISTS (SELECT 1 FROM outcomes o WHERE o.session_id = s.id) AS has_outcome FROM sessions s WHERE id = ?',
      id,
    );
    if (!r) throw notFound(`Session ${id}`);
    return this.toSummary(r);
  }
  deleteSession(id: string): void {
    if (!this.run('DELETE FROM sessions WHERE id = ?', id)) throw notFound(`Session ${id}`);
  }

  /* ---------------------------------------------------------------- session sources */

  putSource(
    sessionId: string,
    s: { ref: string; title: string; text: string | null; note?: string },
  ): void {
    this.run(
      'INSERT OR REPLACE INTO sources (session_id, ref, title, text, note) VALUES (?,?,?,?,?)',
      sessionId,
      s.ref,
      s.title,
      s.text,
      s.note ?? '',
    );
  }
  sources(sessionId: string): { ref: string; title: string; text: string | null; note: string }[] {
    return this.all(
      'SELECT ref, title, text, note FROM sources WHERE session_id = ? ORDER BY ref',
      sessionId,
    ).map((r) => ({
      ref: String(r['ref']),
      title: String(r['title']),
      text: r['text'] === null ? null : String(r['text']),
      note: String(r['note']),
    }));
  }

  /* ---------------------------------------------------------------- workspaces and memory */

  workspaces(): Workspace[] {
    return this.all('SELECT * FROM workspaces ORDER BY created_at, id').map((r) => ({
      id: String(r['id']),
      name: String(r['name']),
      description: String(r['description']),
      createdAt: String(r['created_at']),
    }));
  }
  workspace(id: string): Workspace {
    const w = this.workspaces().find((x) => x.id === id);
    if (!w) throw notFound(`Workspace ${id}`);
    return w;
  }
  defaultWorkspace(): Workspace {
    return this.workspaces()[0] as Workspace;
  }
  createWorkspace(name: string, description = ''): Workspace {
    const w = { id: newId('ws'), name, description, createdAt: new Date().toISOString() };
    this.run(
      'INSERT INTO workspaces (id, name, description, created_at) VALUES (?,?,?,?)',
      w.id,
      name,
      description,
      w.createdAt,
    );
    return w;
  }
  updateWorkspace(
    id: string,
    patch: { name?: string | undefined; description?: string | undefined },
  ): Workspace {
    const w = this.workspace(id);
    this.run(
      'UPDATE workspaces SET name = ?, description = ? WHERE id = ?',
      patch.name ?? w.name,
      patch.description ?? w.description,
      id,
    );
    return this.workspace(id);
  }
  deleteWorkspace(id: string): void {
    this.tx(() => {
      this.workspace(id);
      if (this.workspaces().length === 1) throw conflict('The last workspace cannot be deleted');
      this.run('DELETE FROM sessions WHERE workspace_id = ?', id);
      this.run('DELETE FROM workspaces WHERE id = ?', id);
    });
  }

  private toMemory = (r: Row): MemoryEntry => ({
    id: String(r['id']),
    workspaceId: String(r['workspace_id']),
    kind: r['kind'] as MemoryEntry['kind'],
    title: String(r['title']),
    body: String(r['body']),
    createdAt: String(r['created_at']),
    updatedAt: String(r['updated_at']),
    sourceSessionId: r['source_session_id'] === null ? null : String(r['source_session_id']),
  });
  memory(workspaceId: string, q?: string, limit = 200): MemoryEntry[] {
    if (q?.trim()) {
      const match = ftsQuery(q);
      if (!match) return [];
      return this.all(
        'SELECT m.* FROM memory_fts f JOIN memory m ON m.n = f.rowid WHERE memory_fts MATCH ? AND m.workspace_id = ? ORDER BY bm25(memory_fts) LIMIT ?',
        match,
        workspaceId,
        limit,
      ).map(this.toMemory);
    }
    return this.all(
      'SELECT * FROM memory WHERE workspace_id = ? ORDER BY updated_at DESC LIMIT ?',
      workspaceId,
      limit,
    ).map(this.toMemory);
  }
  memoryEntry(id: string): MemoryEntry {
    const r = this.one('SELECT * FROM memory WHERE id = ?', id);
    if (!r) throw notFound('Memory entry');
    return this.toMemory(r);
  }
  addMemory(
    workspaceId: string,
    m: Pick<MemoryEntry, 'kind' | 'title' | 'body'>,
    sourceSessionId: string | null = null,
  ): MemoryEntry {
    this.workspace(workspaceId);
    const id = newId('mem');
    const now = new Date().toISOString();
    this.run(
      'INSERT INTO memory (id, workspace_id, kind, title, body, created_at, updated_at, source_session_id) VALUES (?,?,?,?,?,?,?,?)',
      id,
      workspaceId,
      m.kind,
      m.title,
      m.body,
      now,
      now,
      sourceSessionId,
    );
    return this.memoryEntry(id);
  }
  updateMemory(id: string, m: Pick<MemoryEntry, 'kind' | 'title' | 'body'>): MemoryEntry {
    this.run(
      'UPDATE memory SET kind = ?, title = ?, body = ?, updated_at = ? WHERE id = ?',
      m.kind,
      m.title,
      m.body,
      new Date().toISOString(),
      id,
    );
    return this.memoryEntry(id);
  }
  deleteMemory(id: string): void {
    if (!this.run('DELETE FROM memory WHERE id = ?', id)) throw notFound('Memory entry');
  }

  addDocument(
    workspaceId: string,
    d: {
      name: string;
      kind: DocumentInfo['kind'];
      sourceUrl: string | null;
      bytes: number;
      text: string;
    },
  ): DocumentInfo {
    this.workspace(workspaceId);
    const id = newId('doc');
    this.run(
      'INSERT INTO documents (id, workspace_id, name, kind, source_url, bytes, text, added_at) VALUES (?,?,?,?,?,?,?,?)',
      id,
      workspaceId,
      d.name,
      d.kind,
      d.sourceUrl,
      d.bytes,
      d.text,
      new Date().toISOString(),
    );
    return this.documents(workspaceId).find((x) => x.id === id) as DocumentInfo;
  }
  documents(workspaceId: string): DocumentInfo[] {
    return this.all(
      'SELECT id, workspace_id, name, kind, source_url, bytes, length(text) AS chars, substr(text,1,400) AS preview, added_at FROM documents WHERE workspace_id = ? ORDER BY added_at DESC',
      workspaceId,
    ).map((r) => ({
      id: String(r['id']),
      workspaceId: String(r['workspace_id']),
      name: String(r['name']),
      kind: r['kind'] as DocumentInfo['kind'],
      sourceUrl: r['source_url'] === null ? null : String(r['source_url']),
      bytes: Number(r['bytes']),
      characters: Number(r['chars']),
      addedAt: String(r['added_at']),
      preview: String(r['preview']),
    }));
  }
  documentText(id: string): {
    id: string;
    workspaceId: string;
    name: string;
    sourceUrl: string | null;
    text: string;
  } {
    const r = this.one(
      'SELECT id, workspace_id, name, source_url, text FROM documents WHERE id = ?',
      id,
    );
    if (!r) throw notFound('Document');
    return {
      id: String(r['id']),
      workspaceId: String(r['workspace_id']),
      name: String(r['name']),
      sourceUrl: r['source_url'] === null ? null : String(r['source_url']),
      text: String(r['text']),
    };
  }
  deleteDocument(id: string): void {
    if (!this.run('DELETE FROM documents WHERE id = ?', id)) throw notFound('Document');
  }

  /* ---------------------------------------------------------------- advisors and councils */

  advisorVersions(id: string): AdvisorProfile[] {
    return this.all('SELECT json FROM advisors WHERE id = ? ORDER BY version DESC', id).map((r) =>
      AdvisorProfile.parse(J(r['json'])),
    );
  }
  latestAdvisors(): AdvisorProfile[] {
    return this.all(
      'SELECT json FROM advisors a WHERE version = (SELECT MAX(version) FROM advisors b WHERE b.id = a.id)',
    ).map((r) => AdvisorProfile.parse(J(r['json'])));
  }
  saveAdvisor(a: AdvisorProfile): void {
    this.run(
      'INSERT INTO advisors (id, version, json) VALUES (?,?,?)',
      a.id,
      a.version,
      JSON.stringify(a),
    );
  }
  deleteAdvisor(id: string): number {
    this.run('DELETE FROM advisor_flags WHERE id = ?', id);
    return this.run('DELETE FROM advisors WHERE id = ?', id);
  }
  advisorFlags(): Map<string, boolean> {
    return new Map(
      this.all('SELECT id, enabled FROM advisor_flags').map((r) => [
        String(r['id']),
        r['enabled'] === 1,
      ]),
    );
  }
  setAdvisorEnabled(id: string, enabled: boolean): void {
    this.run(
      'INSERT OR REPLACE INTO advisor_flags (id, enabled) VALUES (?,?)',
      id,
      enabled ? 1 : 0,
    );
  }
  councils(): CouncilTemplate[] {
    return this.all('SELECT json FROM councils ORDER BY id').map((r) =>
      CouncilTemplate.parse(J(r['json'])),
    );
  }
  saveCouncil(c: CouncilTemplate): void {
    this.run('INSERT OR REPLACE INTO councils (id, json) VALUES (?,?)', c.id, JSON.stringify(c));
  }
  deleteCouncil(id: string): number {
    return this.run('DELETE FROM councils WHERE id = ?', id);
  }

  /* ---------------------------------------------------------------- outcomes, settings */

  outcomes(workspaceId?: string): OutcomeRecord[] {
    return this.all(
      'SELECT session_id, json FROM outcomes WHERE ?1 IS NULL OR workspace_id = ?1 ORDER BY recorded_at DESC',
      workspaceId ?? null,
    ).map((r) => ({
      ...J<Omit<OutcomeRecord, 'reviews'>>(r['json']),
      reviews: this.all(
        'SELECT at, json FROM outcome_reviews WHERE session_id = ? ORDER BY at, rowid',
        String(r['session_id']),
      ).map((x) => ({ ...J<OutcomeRecord['reviews'][number]>(x['json']), at: String(x['at']) })),
    }));
  }
  outcome(sessionId: string): OutcomeRecord | null {
    return this.outcomes().find((o) => o.sessionId === sessionId) ?? null;
  }
  addOutcome(o: Omit<OutcomeRecord, 'reviews'>): void {
    if (this.one('SELECT 1 FROM outcomes WHERE session_id = ?', o.sessionId))
      throw conflict(
        'This decision is already recorded. Add a review instead; the original record is never rewritten.',
      );
    this.run(
      'INSERT INTO outcomes (session_id, workspace_id, json, recorded_at) VALUES (?,?,?,?)',
      o.sessionId,
      o.workspaceId,
      JSON.stringify(o),
      o.recordedAt,
    );
  }
  addOutcomeReview(sessionId: string, review: unknown, at = new Date().toISOString()): void {
    if (!this.outcome(sessionId)) throw notFound('Outcome record');
    this.run(
      'INSERT INTO outcome_reviews (session_id, at, json) VALUES (?,?,?)',
      sessionId,
      at,
      JSON.stringify(review),
    );
  }

  get<T>(key: string, fallback: T): T {
    const r = this.one('SELECT json FROM kv WHERE key = ?', key);
    return r ? J<T>(r['json']) : fallback;
  }
  set(key: string, value: unknown): void {
    this.run('INSERT OR REPLACE INTO kv (key, json) VALUES (?,?)', key, JSON.stringify(value));
  }
  settings(): Settings {
    return Settings.parse(this.get('settings', {}));
  }
  saveSettings(s: Settings): Settings {
    this.set('settings', s);
    return this.settings();
  }
  integrity(): string {
    return String((this.one('PRAGMA quick_check') as Row)['quick_check']);
  }
}
