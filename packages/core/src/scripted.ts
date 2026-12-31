import { acceptOutput, type Verifier } from './accept.ts';
import { parseEventInput, type EventInput, type SessionEvent } from './events.ts';
import { step, type MachineContext } from './machine.ts';
import { Usage, type TaskSpec } from './schema.ts';
import { fold, reduce, type SessionState } from './state.ts';

/**
 * Runs a whole session in memory from prepared answers. Uses the same step function,
 * acceptance gate and reducer as live sessions. Powers examples, evals and tests.
 */
export interface ScriptedRun {
  sessionId: string;
  createdAt: string;
  created: Extract<EventInput, { type: 'session.created' }>['payload'];
  /** Events placed right after creation, e.g. a ready intake or workspace evidence. */
  opening?: EventInput[];
  answer: (task: TaskSpec, state: SessionState) => unknown;
  assemble: MachineContext['assemble'];
  verify?: Verifier;
  executor?: string;
  /** Virtual seconds each task takes, for a natural replay rhythm. */
  secondsFor?: (task: TaskSpec) => number;
}

export function runScripted(run: ScriptedRun): SessionEvent[] {
  const events: SessionEvent[] = [];
  let clock = Date.parse(run.createdAt);
  let state: SessionState | null = null;
  const keys = new Set<string>();
  const push = (input: EventInput) => {
    if (input.key && keys.has(input.key)) return;
    if (input.key) keys.add(input.key);
    const e = {
      ...parseEventInput(input),
      sessionId: run.sessionId,
      seq: events.length + 1,
      at: new Date(clock).toISOString(),
    } as SessionEvent;
    events.push(e);
    state = reduce(state, e);
  };
  const ctx: MachineContext = { assemble: run.assemble, now: () => clock };
  push({ type: 'session.created', payload: run.created });
  for (const e of run.opening ?? []) push(e);

  for (let guard = 0; guard < 2000; guard++) {
    const s = state as unknown as SessionState;
    const next = step(s, ctx);
    if (next.length) {
      clock += 400;
      next.forEach(push);
      continue;
    }
    const pending = Object.values(s.tasks).filter((t) => t.status === 'pending');
    if (!pending.length) break;
    const base = clock;
    for (const t of pending)
      push({
        type: 'task.started',
        payload: {
          taskId: t.spec.id,
          attempt: t.attempts + 1,
          executor: run.executor ?? 'recording',
        },
      });
    let offset = 0;
    for (const t of pending) {
      offset += (run.secondsFor?.(t.spec) ?? 6) * 1000;
      clock = base + offset;
      const res = acceptOutput(
        state as unknown as SessionState,
        t.spec.id,
        run.answer(t.spec, state as unknown as SessionState),
        Usage.parse({}),
        {
          at: new Date(clock).toISOString(),
          ...(run.verify ? { verify: run.verify } : {}),
        },
      );
      if (res.ok) res.events.forEach(push);
      else
        push({
          type: 'task.failed',
          payload: {
            taskId: t.spec.id,
            attempt: t.attempts + 1,
            error: res.problems.join('; ').slice(0, 1900),
            willRetry: false,
            usage: null,
          },
        });
    }
  }
  fold(events); // the log must be self-sufficient
  return events;
}
