import {
  PHASE_LABELS,
  type EventPayload,
  type EvidenceItem,
  type Issue,
  type Phase,
  type SessionEvent,
  type SessionState,
  type TaskKind,
  type TaskSpec,
  type Verdict,
} from '@hustings/core';

export type Entry = { seq: number; at: string } & (
  | { kind: 'phase'; phase: Phase; text: string; reason: string }
  | { kind: 'output'; task: TaskSpec; output: unknown; taskKind: TaskKind }
  | { kind: 'failed'; task: TaskSpec; error: string; willRetry: boolean }
  | { kind: 'user'; text: string }
  | { kind: 'asked'; advisorId: string; text: string }
  | { kind: 'evidence'; items: EvidenceItem[] }
  | { kind: 'memory'; entries: EventPayload<'memory.selected'>['entries'] }
  | { kind: 'issues'; issues: Issue[]; commonGround: string[] }
  | { kind: 'concluded'; issueId: string; status: string; reason: string }
  | { kind: 'note'; text: string }
  | { kind: 'verdict'; verdict: Verdict }
);

/** The room's record, one entry per event a person would want to read. */
export function transcript(events: readonly SessionEvent[], s: SessionState): Entry[] {
  const out: Entry[] = [];
  for (const e of events) {
    const base = { seq: e.seq, at: e.at };
    switch (e.type) {
      case 'phase.changed':
        out.push({
          ...base,
          kind: 'phase',
          phase: e.payload.to,
          text: PHASE_LABELS[e.payload.to],
          reason: e.payload.reason,
        });
        break;
      case 'task.scheduled':
        if (e.payload.task.kind === 'followup' && e.payload.task.advisorId)
          out.push({
            ...base,
            kind: 'asked',
            advisorId: e.payload.task.advisorId,
            text: e.payload.task.question ?? '',
          });
        break;
      case 'task.completed': {
        const task = s.tasks[e.payload.taskId]?.spec;
        if (task && !['intake', 'disagreement', 'synthesis'].includes(task.kind))
          out.push({
            ...base,
            kind: 'output',
            task,
            taskKind: task.kind,
            output: e.payload.output,
          });
        break;
      }
      case 'task.failed': {
        const task = s.tasks[e.payload.taskId]?.spec;
        if (task)
          out.push({
            ...base,
            kind: 'failed',
            task,
            error: e.payload.error,
            willRetry: e.payload.willRetry,
          });
        break;
      }
      case 'evidence.added': {
        const last = out.at(-1);
        if (last?.kind === 'evidence') last.items.push(e.payload.item);
        else out.push({ ...base, kind: 'evidence', items: [e.payload.item] });
        break;
      }
      case 'memory.selected':
        if (e.payload.entries.length)
          out.push({ ...base, kind: 'memory', entries: e.payload.entries });
        break;
      case 'issues.identified':
        out.push({
          ...base,
          kind: 'issues',
          issues: e.payload.issues,
          commonGround: e.payload.commonGround,
        });
        break;
      case 'issue.concluded':
        out.push({
          ...base,
          kind: 'concluded',
          issueId: e.payload.issueId,
          status: e.payload.status,
          reason: e.payload.reason,
        });
        break;
      case 'warning.raised':
        out.push({ ...base, kind: 'note', text: e.payload.text });
        break;
      case 'user.intervened':
        out.push({ ...base, kind: 'user', text: e.payload.text });
        break;
      case 'verdict.finalized':
        out.push({ ...base, kind: 'verdict', verdict: e.payload.verdict });
        break;
    }
  }
  return out;
}
