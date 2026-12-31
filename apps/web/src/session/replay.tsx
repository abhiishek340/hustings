import { PHASE_LABELS, type SessionEvent, type SessionState } from '@hustings/core';
import { useEffect, useMemo } from 'react';
import { time } from '../lib/format.ts';
import { useKeys } from '../lib/hooks.ts';
import { Button } from '../ui/index.tsx';

export interface Player {
  cursor: number;
  playing: boolean;
  speed: number;
}

/** Replays recorded events by folding a prefix of the log. Gaps are shortened, order is untouched. */
export function ReplayBar({
  events,
  states,
  player,
  set,
  onExit,
}: {
  events: SessionEvent[];
  states: SessionState[];
  player: Player;
  set: (p: Partial<Player>) => void;
  onExit: () => void;
}) {
  const { cursor, playing, speed } = player;
  const n = events.length;
  const end = cursor >= n - 1;
  useEffect(() => {
    if (!playing || end) return;
    const a = events[cursor];
    const b = events[cursor + 1];
    const gap = a && b ? Date.parse(b.at) - Date.parse(a.at) : 0;
    const t = setTimeout(
      () => set({ cursor: cursor + 1, ...(cursor + 1 >= n - 1 ? { playing: false } : {}) }),
      Math.min(4200, Math.max(gap ? 260 : 45, gap)) / speed,
    );
    return () => clearTimeout(t);
  }, [playing, end, cursor, speed, events, n, set]);
  const marks = useMemo(
    () =>
      events.flatMap((e, i) => (e.type === 'phase.changed' ? [{ i, phase: e.payload.to }] : [])),
    [events],
  );
  const s = states[cursor];
  const jump = (d: 1 | -1) => {
    const next = d > 0 ? marks.find((m) => m.i > cursor) : marks.findLast((m) => m.i < cursor);
    set({ cursor: next?.i ?? (d > 0 ? n - 1 : 0), playing: false });
  };
  const toggle = () => set(end ? { cursor: 0, playing: true } : { playing: !playing });
  useKeys({
    ' ': toggle,
    k: toggle,
    ArrowRight: () => set({ cursor: Math.min(n - 1, cursor + 1), playing: false }),
    ArrowLeft: () => set({ cursor: Math.max(0, cursor - 1), playing: false }),
    '.': () => jump(1),
    ',': () => jump(-1),
  });
  if (!s) return null;
  return (
    <section className="replay" aria-label="Replay">
      <div className="row tight">
        <Button small look="primary" onClick={toggle}>
          {end ? 'Play again' : playing ? 'Pause' : 'Play'}
        </Button>
        <Button small onClick={() => jump(-1)} disabled={cursor === 0}>
          Previous stage
        </Button>
        <Button small onClick={() => jump(1)} disabled={end}>
          Next stage
        </Button>
      </div>
      <div className="scrub">
        <input
          type="range"
          min={0}
          max={n - 1}
          value={cursor}
          aria-label="Position in the recording"
          aria-valuetext={`${PHASE_LABELS[s.phase]}, event ${cursor + 1} of ${n}`}
          onChange={(e) => set({ cursor: Number(e.target.value), playing: false })}
        />
        <div className="marks" aria-hidden="true">
          {marks.map((m) => (
            <i key={m.i} style={{ left: `${(m.i / Math.max(1, n - 1)) * 100}%` }} />
          ))}
        </div>
        <p className="sm">
          <b>{PHASE_LABELS[s.phase]}</b>{' '}
          <span className="muted num">
            {time(events[cursor]?.at ?? s.createdAt)}, event {cursor + 1} of {n}
          </span>
        </p>
      </div>
      <div className="row tight">
        <label className="sm row tight">
          Speed{' '}
          <select
            className="in slim"
            value={speed}
            onChange={(e) => set({ speed: Number(e.target.value) })}
          >
            {[0.5, 1, 2, 4, 8].map((x) => (
              <option key={x} value={x}>
                {x}x
              </option>
            ))}
          </select>
        </label>
        <Button small look="quiet" onClick={onExit}>
          Exit replay
        </Button>
      </div>
    </section>
  );
}
