import { useId, useState, type ReactNode } from 'react';
import { useWidth } from '../lib/hooks.ts';
import { Button } from '../ui/index.tsx';

/** Shared frame: title, plain-language caption, and the same numbers as a table. */
export function Figure({
  title,
  caption,
  legend,
  table,
  children,
}: {
  title: string;
  caption?: ReactNode;
  legend?: ReactNode;
  table: ReactNode;
  children: ReactNode;
}) {
  const [asTable, setAsTable] = useState(false);
  const id = useId();
  return (
    <figure className="fig" aria-labelledby={id}>
      <div className="row apart">
        <h3 id={id}>{title}</h3>
        <Button small look="quiet" aria-pressed={asTable} onClick={() => setAsTable(!asTable)}>
          {asTable ? 'Show chart' : 'Show table'}
        </Button>
      </div>
      {!asTable && legend}
      {asTable ? table : children}
      {caption && <figcaption className="muted sm">{caption}</figcaption>}
    </figure>
  );
}

export const Swatch = ({
  color,
  children,
  dashed,
}: {
  color: string;
  children: ReactNode;
  dashed?: boolean;
}) => (
  <span className="swatch">
    <i
      style={{
        background: dashed ? 'none' : color,
        borderTop: dashed ? `2px dashed ${color}` : undefined,
      }}
    />
    {children}
  </span>
);

/** 0-10 score with the spread between the lowest and highest advisor. HTML, so labels wrap and never clip. */
export function ScoreBars({
  rows,
}: {
  rows: {
    id: string;
    label: ReactNode;
    value: number | null;
    lo: number | null;
    hi: number | null;
    color: string;
    note: string;
    muted?: boolean;
    points?: { label: string; value: number }[];
  }[];
}) {
  const [hover, setHover] = useState<string | null>(null);
  return (
    <div className="scorebars">
      {rows.map((r) => (
        <div key={r.id} className="scorebar" data-muted={r.muted || undefined}>
          <div className="sb-label">{r.label}</div>
          <div className="sb-track" aria-hidden="true">
            {r.value !== null && (
              <span
                className="sb-fill"
                style={{ width: `${r.value * 10}%`, background: r.color }}
              />
            )}
            {r.lo !== null && r.hi !== null && r.hi > r.lo && (
              <span
                className="sb-range"
                style={{ left: `${r.lo * 10}%`, width: `${(r.hi - r.lo) * 10}%` }}
              />
            )}
            {r.points?.map((p) => (
              <button
                key={p.label}
                type="button"
                tabIndex={-1}
                className="sb-dot"
                style={{ left: `${p.value * 10}%` }}
                onPointerEnter={() => setHover(`${r.id}: ${p.label}, ${p.value.toFixed(1)}`)}
                onPointerLeave={() => setHover(null)}
              />
            ))}
            {hover?.startsWith(`${r.id}: `) && (
              <span className="sb-tip">{hover.slice(r.id.length + 2)}</span>
            )}
          </div>
          <div className="sb-value num">{r.value === null ? 'Not scored' : r.value.toFixed(1)}</div>
          <div className="sb-note muted sm">{r.note}</div>
        </div>
      ))}
    </div>
  );
}

const nice = (lo: number, hi: number): number[] => {
  const span = hi - lo || 1;
  const raw = span / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((x) => x >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.floor(lo / step) * step; v <= hi + step * 0.999; v += step)
    out.push(Math.abs(v) < step / 1e6 ? 0 : v);
  return out;
};

export interface Line {
  id: string;
  label: string;
  color: string;
  values: (number | null)[];
  dash?: string;
}
/** Line chart with a crosshair. x is 1..n. */
export function LineChart({
  lines,
  format,
  xLabel,
  height = 300,
}: {
  lines: Line[];
  format: (v: number) => string;
  xLabel: (i: number) => string;
  height?: number;
}) {
  const [at, setAt] = useState<number | null>(null);
  const [box, W] = useWidth(1000);
  const m = { l: 68, r: 18, t: 12, b: 30 };
  const n = Math.max(1, ...lines.map((l) => l.values.length));
  const all = lines.flatMap((l) => l.values).filter((v): v is number => v !== null);
  const ticks = nice(Math.min(0, ...all), Math.max(0, ...all));
  const lo = ticks[0] ?? 0;
  const hi = ticks.at(-1) ?? 1;
  const x = (i: number) => m.l + (n === 1 ? 0 : (i / (n - 1)) * (W - m.l - m.r));
  const y = (v: number) => m.t + (1 - (v - lo) / (hi - lo || 1)) * (height - m.t - m.b);
  const every = Math.ceil(n / Math.max(4, Math.floor(W / 80)));
  const pick = (clientX: number, box: DOMRect) =>
    setAt(
      Math.max(
        0,
        Math.min(
          n - 1,
          Math.round(
            (((clientX - box.left) / box.width) * W - m.l) / ((W - m.l - m.r) / Math.max(1, n - 1)),
          ),
        ),
      ),
    );
  return (
    <div className="linechart" ref={box}>
      <svg
        width={W}
        height={height}
        role="img"
        aria-label={`Line chart. ${lines.map((l) => `${l.label} ends at ${format(l.values.at(-1) ?? 0)}`).join('. ')}`}
        onPointerMove={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())}
        onPointerLeave={() => setAt(null)}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={m.l} x2={W - m.r} y1={y(t)} y2={y(t)} className={t === 0 ? 'axis' : 'grid'} />
            <text x={m.l - 10} y={y(t) + 4} textAnchor="end">
              {format(t)}
            </text>
          </g>
        ))}
        {Array.from({ length: n }, (_, i) =>
          (i % every === 0 || i === n - 1) &&
          !(i === n - 1 && i % every !== 0 && i % every < every / 2) ? (
            <text key={i} x={x(i)} y={height - 8} textAnchor="middle">
              {i + 1}
            </text>
          ) : null,
        )}
        {at !== null && <line x1={x(at)} x2={x(at)} y1={m.t} y2={height - m.b} className="axis" />}
        {lines.map((l) => (
          <g key={l.id}>
            <path
              d={l.values
                .map((v, i) =>
                  v === null
                    ? ''
                    : `${i && l.values[i - 1] !== null ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`,
                )
                .join('')}
              fill="none"
              stroke={l.color}
              strokeWidth="2.2"
              strokeLinejoin="round"
              strokeDasharray={l.dash}
            />
            {(at === null ? [l.values.length - 1] : [at]).map((i) => {
              const v = l.values[i];
              return v === null || v === undefined ? null : (
                <circle key={i} cx={x(i)} cy={y(v)} r="4.5" fill={l.color} className="ring" />
              );
            })}
          </g>
        ))}
      </svg>
      <p className="readout num" aria-hidden="true">
        <span>{at === null ? 'At the end' : xLabel(at)}</span>
        {lines.map((l) => {
          const v = l.values[at ?? l.values.length - 1];
          return (
            <Swatch key={l.id} color={l.color} dashed={Boolean(l.dash)}>
              {l.label}: {v === null || v === undefined ? 'ended' : format(v)}
              {at === null &&
                l.values.length < n &&
                `, ${xLabel(l.values.length - 1).toLowerCase()}`}
            </Swatch>
          );
        })}
      </p>
    </div>
  );
}

/** Tornado: how far the total moves when one input moves by the same share either way. */
export function Tornado({
  bars,
  base,
  format,
}: {
  bars: { id: string; label: string; low: number; high: number }[];
  base: number;
  format: (v: number) => string;
}) {
  const lo = Math.min(base, ...bars.flatMap((b) => [b.low, b.high]));
  const hi = Math.max(base, ...bars.flatMap((b) => [b.low, b.high]));
  const x = (v: number) => ((v - lo) / (hi - lo || 1)) * 100;
  return (
    <div
      className="tornado"
      role="img"
      aria-label={`Sensitivity around ${format(base)}. ${bars
        .slice(0, 3)
        .map((b) => `${b.label}: ${format(b.low)} to ${format(b.high)}`)
        .join('. ')}`}
    >
      {bars.map((b) => (
        <div key={b.id} className="tn-row" aria-hidden="true">
          <span className="tn-label">{b.label}</span>
          <span className="tn-track">
            <i className="tn-base" style={{ left: `${x(base)}%` }} />
            <i
              className="tn-bar less"
              style={{
                left: `${Math.min(x(b.low), x(base))}%`,
                width: `${Math.abs(x(b.low) - x(base))}%`,
              }}
              title={`20% less: ${format(b.low)}`}
            />
            <i
              className="tn-bar more"
              style={{
                left: `${Math.min(x(b.high), x(base))}%`,
                width: `${Math.abs(x(b.high) - x(base))}%`,
              }}
              title={`20% more: ${format(b.high)}`}
            />
          </span>
          <span className="tn-val num sm muted">
            {format(b.low)} to {format(b.high)}
          </span>
        </div>
      ))}
    </div>
  );
}
