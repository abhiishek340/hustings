import { reduce, type SessionAction, type SessionEvent, type SessionState } from '@hustings/core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, invalidate, type ApiFailure } from './api.ts';

/** What the event stream is really doing. Never inferred from anything but the connection itself. */
export type Link = 'static' | 'connecting' | 'open' | 'retrying';

export interface SessionFeed {
  events: SessionEvent[];
  /** states[i] is the fold of events[0..i]; replay reads any prefix without refolding. */
  states: SessionState[];
  state: SessionState | null;
  error: ApiFailure | null;
  link: Link;
  reload: () => void;
  act: (a: SessionAction) => Promise<string>;
}

interface Log {
  events: SessionEvent[];
  states: SessionState[];
}
const EMPTY: Log = { events: [], states: [] };
function append(log: Log, more: SessionEvent[]): Log {
  let last = log.states.at(-1) ?? null;
  const events = [...log.events];
  const states = [...log.states];
  for (const e of more) {
    if (last && e.seq <= last.lastSeq) continue;
    last = reduce(last, e);
    events.push(e);
    states.push(last);
  }
  return events.length === log.events.length ? log : { events, states };
}

export function useSession(id: string): SessionFeed {
  const [log, setLog] = useState<Log>(EMPTY);
  const [error, setError] = useState<ApiFailure | null>(null);
  const [link, setLink] = useState<Link>('connecting');
  const [tick, setTick] = useState(0);
  const seq = useRef(0);

  useEffect(() => {
    let live = true;
    let source: EventSource | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let wait = 1000;
    seq.current = 0;

    const take = (more: SessionEvent[]) => {
      if (!live || !more.length) return;
      seq.current = Math.max(seq.current, more.at(-1)?.seq ?? 0);
      setLog((l) => append(l, more));
    };
    const connect = () => {
      if (!live) return;
      source = new EventSource(
        `/api/sessions/${encodeURIComponent(id)}/stream?after=${seq.current}`,
      );
      source.onopen = () => {
        wait = 1000;
        if (live) setLink('open');
      };
      source.addEventListener('session', (m) =>
        take([JSON.parse((m as MessageEvent<string>).data) as SessionEvent]),
      );
      // Reconnect ourselves so the URL always carries the last sequence we actually hold.
      source.onerror = () => {
        source?.close();
        if (!live) return;
        setLink('retrying');
        timer = setTimeout(connect, wait);
        wait = Math.min(wait * 2, 15_000);
      };
    };

    api.events(id).then(
      (all) => {
        if (!live) return;
        setError(null);
        setLog(EMPTY);
        take(all);
        const first = all[0];
        if (first?.type === 'session.created' && first.payload.isExample) setLink('static');
        // Examples accept saved scenarios, so they stream too; they are simply never shown as live.
        connect();
      },
      (e: ApiFailure) => live && setError(e),
    );
    return () => {
      live = false;
      source?.close();
      clearTimeout(timer);
    };
  }, [id, tick]);

  const act = useCallback(
    async (a: SessionAction) => {
      const r = await api.act(id, a);
      // Do not wait for the stream to show the effect of the user's own action.
      if (r.sessionId === id) {
        const more = await api.events(id, seq.current).catch(() => []);
        if (more.length) {
          seq.current = Math.max(seq.current, more.at(-1)?.seq ?? 0);
          setLog((l) => append(l, more));
        }
      }
      invalidate('/sessions');
      return r.sessionId;
    },
    [id],
  );
  const reload = useCallback(() => setTick((t) => t + 1), []);

  return useMemo(
    () => ({ ...log, state: log.states.at(-1) ?? null, error, link, reload, act }),
    [log, error, link, reload, act],
  );
}
