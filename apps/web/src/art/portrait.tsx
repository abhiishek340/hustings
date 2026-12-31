import { createRng, type AdvisorProfile } from '@hustings/core';
import { memo, useId, type CSSProperties, type ReactNode } from 'react';
import { emblemPath } from './emblems.tsx';

/**
 * Figures at the table, in the manner of a two-colour linocut: one ink, one tone, paper left bare for light.
 * Archetypes get an invented face chosen by hashing their id. Anyone "inspired by" a real person, and anything
 * a user writes, gets a medallion instead, so nothing here can be mistaken for a likeness.
 */

export type Sitter = Pick<AdvisorProfile, 'id' | 'kind' | 'visual'>;
export const hasFace = (a: Sitter): boolean => a.kind === 'archetype';

const INK = '#1b1817';
const LINEN = '#efe6d3';
const PAPERS = ['#efdcc0', '#e2bf98', '#c99a6e', '#a87450', '#80543a'];
const HAIRS = ['#1f1a18', '#2a211d', '#4a2f20', '#7a7670', '#cfc8ba', '#8d5527'];

interface Look {
  paper: number;
  hair: string;
  w: number;
  jaw: number;
  chin: number;
  style: number;
  collar: number;
  beard: number;
  glasses: number;
  brow: number;
  nose: number;
  slope: number;
}
function lookFor(id: string): Look {
  const r = createRng(`portrait|${id}`);
  const pick = (n: number) => Math.floor(r() * n);
  const style = pick(10);
  const longHair = [2, 3, 5, 7].includes(style);
  return {
    paper: pick(PAPERS.length),
    hair: HAIRS[pick(HAIRS.length)] as string,
    w: 19.5 + r() * 3.5,
    jaw: 13.5 + r() * 5,
    chin: 5 + r() * 5,
    style,
    collar: pick(7),
    beard: longHair ? 0 : ([0, 0, 1, 2, 3][pick(5)] as number),
    glasses: [0, 0, 1, 2, 3][pick(5)] as number,
    brow: r() * 2 - 1,
    nose: pick(3),
    slope: r() * 7,
  };
}

const HAIR_BACK: Partial<Record<number, ReactNode>> = {
  2: (
    <path d="M35 54C30 24 48 17 61 17s31 8 25 38c-1 9-1 17 1 25-8 4-16 4-20 2H53c-6 2-12 2-19-2 2-9 2-17 1-26Z" />
  ),
  3: (
    <>
      <path d="M37 52C34 30 45 22 60 22s27 9 23 30l-4 10H41Z" />
      <path d="M48 18c0-8 5-12 12-12s13 4 13 11-6 10-13 10-12-3-12-9Z" />
    </>
  ),
  4: (
    <path d="M60 11c7-2 12 1 15 5 6 0 10 5 11 10 5 4 6 11 3 16 2 7-1 13-6 16l-8 4H45l-8-4c-6-3-8-9-6-16-3-6-2-12 3-16 1-6 5-10 11-10 3-4 8-6 15-5Z" />
  ),
  5: (
    <path d="M36 50C32 26 46 17 61 17s29 10 25 34c0 20 4 34 9 45-9 7-19 6-24 2H50c-6 4-17 4-25-2 7-12 11-26 11-46Z" />
  ),
};
function hairFront(style: number, w: number): ReactNode {
  const l = 60 - w;
  const r = 60 + w;
  switch (style) {
    case 0:
      return (
        <path
          d={`M${l - 1.5} 54C${l - 5} 26 48 19 62 19C79 19 ${r + 5} 30 ${r + 1.5} 54l-2.5 1c0-8-2-13-5-16-9 1-21-1-27-6-4 4-8 10-9 21Z`}
        />
      );
    case 1:
      return (
        <>
          <path d={`M${l - 1} 58c-4-8-3-18 3-22 1 6 0 14 0 21Z`} />
          <path d={`M${r + 1} 58c4-8 3-18-3-22-1 6 0 14 0 21Z`} />
        </>
      );
    case 2:
      return (
        <path
          d={`M${l - 1} 58C${l - 1} 42 ${l + 6} 32 52 29c5 6 14 10 ${r - 54} 11L${r + 1} 58C${r + 5} 32 ${r - 4} 19 60 19S${l - 4} 32 ${l - 1} 58Z`}
        />
      );
    case 3:
      return (
        <path
          d={`M${l - 1} 53C${l - 2} 38 48 30 60 30S${r + 2} 38 ${r + 1} 53C${r + 6} 31 ${r - 6} 22 60 22S${l - 6} 31 ${l - 1} 53Z`}
        />
      );
    case 4:
      return (
        <path
          d={`M${l - 1} 50c4-3 5-7 6-12 5 2 9 0 11-3 4 3 9 3 12 0 2 4 6 5 9 4L${r + 1} 50l2-16-14-12H46l-14 13Z`}
        />
      );
    case 5:
      return (
        <path
          d={`M${l - 1} 58C${l} 43 48 34 62 28c4 9 ${r - 64} 15 ${r - 61} 30C${r + 6} 34 ${r - 5} 21 60 21S${l - 6} 33 ${l - 1} 58Z`}
        />
      );
    case 6:
      return (
        <path
          d={`M${l - 1.5} 52C${l - 5} 24 47 17 61 17S${r + 5} 26 ${r + 1.5} 52l-3 1c0-8-3-14-8-18-4 0-9-1-12 3-4-4-8-4-12-2-5 4-7 9-7 17Z`}
        />
      );
    case 7:
      return (
        <>
          <path d="M34 60C28 25 45 14 61 14s33 11 26 46c0 14 5 22 9 32-10 3-19 2-24-1l5-13c6-8 7-17 6-26-1-15-10-22-23-22S38 38 38 52c0 10 2 19 7 26l4 14c-6 3-15 3-25 0 5-9 10-18 10-32Z" />
          <path
            d="M42 33c10-9 27-9 37 1M39 41c3-6 6-9 10-11"
            fill="none"
            strokeWidth="1.2"
            opacity=".6"
          />
        </>
      );
    case 8:
      return (
        <path
          d={`M${l - 1} 49C${l - 2} 28 47 22 60 22S${r + 2} 28 ${r + 1} 49l-2 2c0-6-2-11-5-14-9-3-19-3-28 0-3 3-5 8-5 14Z`}
        />
      );
    default:
      return (
        <path
          d={`M${l - 1.5} 55C${l - 6} 30 42 14 58 20c5-6 16-4 20 2C${r + 6} 27 ${r + 5} 40 ${r + 1.5} 55l-3 1c0-9-1-14-4-19-7 4-13 4-19 1-5 4-9 3-13 1-2 4-3 9-3 16Z`}
        />
      );
  }
}
const BEARDS: ReactNode[] = [
  null,
  <path key="m" d="M50 70c4-3 8-3 10-1 2-2 6-2 10 1-3 3-7 3-10 1-3 2-7 2-10-1Z" />,
  <path
    key="f"
    d="M40.5 60c2 8 5 9 9 8.5 4-2.5 8-2.5 10.5-.8 2.5-1.7 6.5-1.7 10.500.8 4 .5 7-1.5 9-8.5 1 12-3 21-9 26-6 4-15 4-21 0-6-5-10-14-9-26ZM53 73c4 2.5 10 2.5 14 0-3-1.5-5-1.2-7-.4-2-.8-4-1.1-7 .4Z"
    fillRule="evenodd"
  />,
  <path
    key="g"
    d="M51 70c4-2 7-2 9-.6 2-1.4 5-1.4 9 .6 1 7-1 14-9 17-8-3-10-10-9-17ZM54 73.5c4 2 8 2 12 0-4-1.2-8-1.2-12 0Z"
    fillRule="evenodd"
  />,
];
const COLLARS: ReactNode[] = [
  // shirt and tie
  <>
    <path d="M47 96l13 16 13-16 5 4-9 40H51l-9-40Z" fill={LINEN} />
    <path d="M56.5 110h7l-1.5 6 4 24H54l4-24Z" fill={INK} />
    <path
      d="M47 96l-7 5 6 14 8-7ZM73 96l7 5-6 14-8-7Z"
      fill={LINEN}
      stroke={INK}
      strokeWidth="1.3"
    />
  </>,
  // roll neck
  <>
    <path
      d="M44 92c10 5 22 5 32 0l3 14c-11 7-27 7-38 0Z"
      fill="var(--tone)"
      stroke={INK}
      strokeWidth="1.5"
    />
    <path
      d="M48 95.5l-1 11M54 97.5l-.6 11.5M60 98v11.5M66 97.5l.6 11.5M72 95.5l1 11"
      stroke={INK}
      strokeWidth="1.1"
    />
  </>,
  // open collar, wide lapels
  <>
    <path d="M48 97l12 29 12-29 4 3-10 40H54l-10-40Z" fill={LINEN} />
    <path
      d="M46 96l-9 7 8 6-3 5 16 26ZM74 96l9 7-8 6 3 5-16 26Z"
      fill="var(--tone)"
      stroke={INK}
      strokeWidth="1.5"
    />
  </>,
  // crew neck
  <path
    d="M45 97c7 11 23 11 30 0l5 3c-8 15-32 15-40 0Z"
    fill={LINEN}
    stroke={INK}
    strokeWidth="1.3"
  />,
  // scarf
  <>
    <path
      d="M42 94c10 9 26 9 36 0 5 3 6 9 3 13-13 8-29 8-42 0-3-4-2-10 3-13Z"
      fill={LINEN}
      stroke={INK}
      strokeWidth="1.4"
    />
    <path
      d="M45 101c9 5 21 6 31 0M43 105c10 5 23 5 33 1"
      fill="none"
      stroke={INK}
      strokeWidth="1.3"
    />
    <path d="M66 110l8-1 6 31H68Z" fill={LINEN} stroke={INK} strokeWidth="1.4" />
  </>,
  // stand collar with placket
  <>
    <path
      d="M46 93l14 11 14-11 3 9-17 11-17-11Z"
      fill="var(--tone)"
      stroke={INK}
      strokeWidth="1.5"
    />
    <path d="M60 112v28" stroke={INK} strokeWidth="1.5" />
    <path d="M63.5 119h.01M63.5 129h.01" stroke={LINEN} strokeWidth="2.6" strokeLinecap="round" />
  </>,
  // round neck and beads
  <>
    <path d="M46 97c6 9 22 9 28 0l5 3-19 40-19-40Z" fill={LINEN} />
    <path
      d="M46 104c7 10 21 10 28 0"
      fill="none"
      stroke={INK}
      strokeWidth="3"
      strokeDasharray="0.1 4.2"
      strokeLinecap="round"
    />
    <path d="M41 100l19 40M79 100l-19 40" stroke={INK} strokeWidth="1.6" />
  </>,
];
const NOSES = [
  'M61 49c-.5 6-1.5 10-4 14.5 1.5 2 4.5 2.2 7 1',
  'M61.5 48c1 6 0 11-5.5 16 2.5 1.5 5 1.5 8 .4',
  'M60.5 51c0 5-1 8-3 11.500.5 2.5 5 3 6.500.5',
];

function Face({ id }: { id: string }) {
  const k = lookFor(id);
  const uid = useId().replace(/[^a-z0-9]/gi, '');
  const { w, jaw, chin } = k;
  const paper = PAPERS[k.paper];
  const face = `M${60 - w} 50C${60 - w} 27 ${60 + w} 27 ${60 + w} 50C${60 + w} 66 ${60 + jaw} 78 ${60 + chin} 84Q60 88.500 ${60 - chin} 84C${60 - jaw} 78 ${60 - w} 66 ${60 - w} 50Z`;
  const body = `M4 140C6 ${118 + k.slope} 24 ${105 + k.slope} 44 98L60 104 76 98C96 ${105 + k.slope} 114 ${118 + k.slope} 116 140Z`;
  // Modelling lines cut across the side away from the lamp; they shorten toward the light.
  const cuts = Array.from({ length: 17 }, (_, i) => {
    const y = 34 + i * 3.3;
    const from = 60 + w * (0.9 - 0.2 * Math.sin((i / 16) * Math.PI)) + (i % 2) * 1.2;
    return `M${from.toFixed(1)} ${y.toFixed(1)}q${(w * 0.35).toFixed(1)} 1.8 ${(w * 0.9).toFixed(1)} -1.5`;
  }).join('');
  const folds = Array.from(
    { length: 9 },
    (_, i) => `M${78 + i * 4.5} ${112 + i * 1.6 + k.slope}l${-7 + i * 0.5} 30`,
  ).join('');
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      <defs>
        <clipPath id={`f${uid}`}>
          <path d={face} />
        </clipPath>
        <clipPath id={`b${uid}`}>
          <path d={body} />
        </clipPath>
      </defs>
      {HAIR_BACK[k.style] && (
        <g fill={k.hair} stroke="var(--rim)" strokeWidth="1">
          {HAIR_BACK[k.style]}
        </g>
      )}
      <path d={body} fill="var(--tone)" stroke="var(--rim)" strokeWidth="1.2" />
      <g clipPath={`url(#b${uid})`} stroke={INK} fill="none">
        <path d={folds} strokeWidth="1.7" opacity=".8" />
        <path
          d={`M8 ${128 + k.slope}l14 14M16 ${119 + k.slope}l22 24`}
          strokeWidth="1.3"
          opacity=".55"
        />
      </g>
      <path d="M50 76v20c4 9 16 9 20 0V76Z" fill={paper} />
      <path d="M50 84c6 6 14 6 20 0v12c-1 3-4 5-7 6 2-6-6-10-13-12Z" fill={INK} opacity=".82" />
      {COLLARS[k.collar]}
      <g fill={paper} stroke={INK} strokeWidth="1">
        <ellipse cx={60 - w} cy="56" rx="3.2" ry="5.5" />
        <ellipse cx={60 + w} cy="56" rx="3.2" ry="5.5" />
      </g>
      <path d={face} fill={paper} />
      <g clipPath={`url(#f${uid})`}>
        <path
          d={cuts}
          stroke={INK}
          strokeWidth="1.15"
          fill="none"
          opacity={k.paper > 2 ? 0.5 : 0.4}
        />
        <path
          d="M44 45c3-2 8-2 11 1v4c-4-1-8-1-11 1ZM65 46c3-3 9-3 12-1v6c-4-2-8-2-12-1Z"
          fill={INK}
          opacity=".16"
        />
      </g>
      <g stroke={INK} fill="none">
        <path
          d={`M44.5 ${47 + k.brow}c3-2.6 7-2.6 10-.6M65.5 ${46.4 - k.brow * 0.4}c3-2 7-2 10 .6`}
          strokeWidth="2.5"
        />
        <path d="M45.5 53.5c2.5-2.3 6-2.3 8.5 0M66 53.5c2.5-2.3 6-2.3 8.5 0" strokeWidth="1.5" />
        <path d="M50 53.6v.6M70.3 53.6v.6" strokeWidth="2.9" />
        <path d={NOSES[k.nose]} strokeWidth="1.7" />
        {k.beard < 2 && (
          <>
            <path d="M53 74.5c4 1.7 9 1.7 14-.6" strokeWidth="1.9" />
            <path d="M56.5 79c2.500.8 5 .8 7 0" strokeWidth="1.2" />
          </>
        )}
        <path d="M46 63c.5 3 1.5 5 3 6.5" strokeWidth="1" opacity=".6" />
      </g>
      <g fill={k.hair}>{BEARDS[k.beard]}</g>
      <g fill={k.hair} stroke="var(--rim)" strokeWidth=".9">
        {hairFront(k.style, w)}
      </g>
      {k.glasses > 0 && (
        <g stroke={INK} strokeWidth="1.8" fill="#fff" fillOpacity=".16">
          {k.glasses === 1 && (
            <>
              <circle cx="50" cy="54" r="7" />
              <circle cx="70.5" cy="54" r="7" />
            </>
          )}
          {k.glasses === 2 && (
            <path d="M42.5 49.5h15v7c0 3-15 3-15 0ZM63 49.5h15v7c0 3-15 3-15 0Z" />
          )}
          {k.glasses === 3 && <path d="M43 55h14c0 6-14 6-14 0ZM63.5 55h14c0 6-14 6-14 0Z" />}
          <path
            d={`M57 ${k.glasses === 3 ? 55.5 : 53}q3.3-2 6.5 0M43 53L${61 - w} 53M77.5 53L${59 + w} 53`}
            fill="none"
            strokeWidth="1.4"
          />
        </g>
      )}
    </g>
  );
}

const TICKS = Array.from({ length: 60 }, (_, i) => {
  const t = (i / 60) * Math.PI * 2;
  const p = (r: number) =>
    `${(60 + r * Math.cos(t)).toFixed(2)} ${(62 + r * Math.sin(t)).toFixed(2)}`;
  return `M${p(45)}L${p(48.5)}`;
}).join('');
const GROUND = Array.from({ length: 22 }, (_, i) => {
  const y = 24 + i * 3.5;
  const half = Math.sqrt(Math.max(0, 40 ** 2 - (y - 62) ** 2));
  return `M${(60 - half).toFixed(1)} ${y}h${(half * 2).toFixed(1)}`;
}).join('');

function Medallion({ a }: { a: Sitter }) {
  const d = emblemPath(a.visual.emblem);
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      <path d="M40 140l7-26h26l7 26Z" fill="var(--stand)" stroke="var(--rim)" strokeWidth="1" />
      <circle cx="60" cy="62" r="50" fill="var(--tone)" stroke="var(--rim)" strokeWidth="1.2" />
      <path d={TICKS} stroke={INK} strokeWidth="1.3" opacity=".75" />
      <circle cx="60" cy="62" r="41.5" fill={INK} opacity=".78" />
      <path d={GROUND} stroke="var(--tone)" strokeWidth=".7" opacity=".55" />
      <circle cx="60" cy="62" r="41.5" fill="none" stroke="#f2e6cd" strokeWidth="1" opacity=".55" />
      <g transform="translate(32.4 32.4) scale(2.3)" fill="none">
        <path d={d} stroke={INK} strokeWidth="3" />
        <path d={d} stroke="#f7ecd6" strokeWidth="1.15" />
      </g>
      <path d="M38 104h44v18H38Z" fill="#efe3ca" stroke={INK} strokeWidth="1.3" />
      <text
        x="60"
        y="117.5"
        textAnchor="middle"
        fontFamily="var(--serif)"
        fontWeight="700"
        fontSize="13.5"
        fill={INK}
      >
        {a.visual.monogram}
      </text>
    </g>
  );
}

const tone = (a: Sitter) => ({ '--tone': `var(--tone-${a.visual.tone})` }) as CSSProperties;

/** Bare figure for the table. */
export const Figure = memo(function Figure({ advisor }: { advisor: Sitter }) {
  return (
    <svg viewBox="0 0 120 140" aria-hidden="true" className="figure" style={tone(advisor)}>
      {hasFace(advisor) ? <Face id={advisor.id} /> : <Medallion a={advisor} />}
    </svg>
  );
});

const HATCH = Array.from({ length: 23 }, (_, i) => `M0 ${i * 6 + 3}H120`).join('');
/** Framed print for lists and pages. */
export const Portrait = memo(function Portrait({
  advisor,
  size = 64,
}: {
  advisor: Sitter;
  size?: number;
}) {
  return (
    <svg
      viewBox="0 0 120 140"
      width={size}
      height={(size * 140) / 120}
      aria-hidden="true"
      className="print"
      style={tone(advisor)}
    >
      <rect width="120" height="140" fill="var(--print-ground)" />
      <path d={HATCH} stroke="var(--tone)" strokeWidth="1" opacity=".38" />
      {hasFace(advisor) ? <Face id={advisor.id} /> : <Medallion a={advisor} />}
    </svg>
  );
});

export const CHAIR: Sitter = {
  id: 'independent-chairman',
  kind: 'archetype',
  visual: { emblem: 'bell', tone: 'copper', monogram: 'C' },
};
