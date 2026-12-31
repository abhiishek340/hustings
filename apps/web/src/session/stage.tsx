import { memo, type CSSProperties } from 'react';
import { CHAIR, Figure } from '../art/portrait.tsx';
import { letter } from '../lib/format.ts';
import {
  CHAIR_SPOT,
  paperSpots,
  pctX,
  pctY,
  ROOM,
  seatSpots,
  TABLE,
  type Spot,
} from './geometry.ts';
import {
  activeIssue,
  councilTask,
  isBlind,
  optionColor,
  optionIndex,
  seatViews,
  TASK_TEXT,
  useView,
} from './view.ts';

/** Timber hall, table and lamp. Static, so it never re-renders with the session. */
const Hall = memo(function Hall() {
  const { cx, cy } = ROOM;
  const posts = [-410, -290, -170, -50, 70, 190, 318, 682, 810, 930, 1050, 1170, 1290, 1410];
  return (
    <svg className="hall" viewBox={`-500 0 ${ROOM.w * 2} ${ROOM.h}`} aria-hidden="true">
      <defs>
        <radialGradient id="h-pool" cx=".5" cy=".42" r=".62">
          <stop offset="0" stopColor="var(--lamp)" stopOpacity=".62" />
          <stop offset=".45" stopColor="var(--lamp)" stopOpacity=".22" />
          <stop offset="1" stopColor="var(--lamp)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="h-cone" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--lamp)" stopOpacity=".34" />
          <stop offset="1" stopColor="var(--lamp)" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="h-shadow">
          <stop offset=".55" stopColor="#000" stopOpacity=".42" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="h-wall" cx=".5" cy=".3" r=".42">
          <stop offset="0" stopColor="var(--lamp)" stopOpacity=".2" />
          <stop offset="1" stopColor="var(--lamp)" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="h-wood" cx=".5" cy=".4" r=".7">
          <stop offset="0" stopColor="var(--wood-1)" />
          <stop offset="1" stopColor="var(--wood-2)" />
        </radialGradient>
        <clipPath id="h-top">
          <ellipse cx={cx} cy={cy} rx={TABLE.rx} ry={TABLE.ry} />
        </clipPath>
      </defs>
      <rect x="-500" width="2000" height="600" fill="var(--room)" />
      {/* Wall boards, posts and tie beam of a longhouse */}
      <g stroke="var(--timber-line)" strokeWidth="1" opacity=".55">
        {Array.from({ length: 49 }, (_, i) => (
          <path key={i} d={`M${i * 41.6 - 500} 58V350`} />
        ))}
      </g>
      {posts.map((x) => (
        <g key={x}>
          <rect x={x - 11} y="50" width="22" height="300" fill="var(--timber)" />
          <path
            d={`M${x - 11} 50v300M${x + 11} 50v300M${x + 4} 70v250`}
            stroke="var(--timber-line)"
            strokeWidth="1"
          />
          <path
            d={`M${x - 11} 96l-34-46M${x + 11} 96l34-46`}
            stroke="var(--timber)"
            strokeWidth="11"
          />
          <path
            d={`M${x - 11} 134h22M${x - 11} 139h22`}
            stroke="var(--timber-line)"
            strokeWidth="1.4"
          />
        </g>
      ))}
      <rect x="-500" y="26" width="2000" height="26" fill="var(--timber)" />
      <path d="M-500 26H1500M-500 52H1500" stroke="var(--timber-line)" strokeWidth="1" />
      <path
        d={Array.from(
          { length: 100 },
          (_, i) => `M${i * 20 - 496} 33l6 6-6 6M${i * 20 - 488} 33l6 6-6 6`,
        ).join('')}
        stroke="var(--timber-line)"
        fill="none"
        strokeWidth="1.1"
        opacity=".8"
      />
      <rect x="-500" y="52" width="2000" height="300" fill="url(#h-wall)" />
      <path d="M-500 350H1500V600H-500Z" fill="var(--floor)" />
      <g stroke="var(--timber-line)" strokeWidth="1" opacity=".4">
        {[-10, -9, -8, -7, -6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => (
          <path key={i} d={`M${500 + i * 96} 350L${500 + i * 190} 600`} />
        ))}
      </g>
      <ellipse cx={cx} cy={cy + 52} rx="480" ry="205" fill="url(#h-shadow)" />
      {/* Table: edge, top, inlay */}
      <path
        d={`M${cx - TABLE.rx} ${cy}a${TABLE.rx} ${TABLE.ry} 0 0 0 ${TABLE.rx * 2} 0v26a${TABLE.rx} ${TABLE.ry} 0 0 1 ${-TABLE.rx * 2} 0Z`}
        fill="var(--wood-edge)"
      />
      <ellipse cx={cx} cy={cy} rx={TABLE.rx} ry={TABLE.ry} fill="url(#h-wood)" />
      <g
        clipPath="url(#h-top)"
        stroke="var(--wood-grain)"
        fill="none"
        strokeWidth="1.2"
        opacity=".5"
      >
        {Array.from({ length: 21 }, (_, i) => {
          const y = cy - 150 + i * 15;
          return (
            <path
              key={i}
              d={`M${cx - 380} ${y}C${cx - 200} ${y + (i % 3) * 5 - 5} ${cx + 120} ${y - (i % 4) * 4 + 6} ${cx + 380} ${y + (i % 2) * 4}`}
            />
          );
        })}
      </g>
      <ellipse cx={cx} cy={cy - 2} rx={TABLE.rx - 34} ry={TABLE.ry - 20} fill="var(--inlay)" />
      <ellipse
        cx={cx}
        cy={cy - 2}
        rx={TABLE.rx - 34}
        ry={TABLE.ry - 20}
        fill="none"
        stroke="var(--brass)"
        strokeWidth="1.4"
        opacity=".7"
      />
      <ellipse
        cx={cx}
        cy={cy - 2}
        rx={TABLE.rx - 42}
        ry={TABLE.ry - 26}
        fill="none"
        stroke="var(--brass)"
        strokeWidth=".7"
        opacity=".45"
      />
      <ellipse cx={cx} cy={cy} rx={TABLE.rx} ry={TABLE.ry} fill="url(#h-pool)" />
      <ellipse
        cx={cx}
        cy={cy}
        rx={TABLE.rx}
        ry={TABLE.ry}
        fill="none"
        stroke="var(--wood-lip)"
        strokeWidth="1.4"
      />
      {/* Lamp */}
      <path d="M452 44L96 470H904L548 44Z" fill="url(#h-cone)" opacity=".5" />
      <path d="M500 0V22" stroke="var(--brass)" strokeWidth="2.5" />
      <path d="M486 20h28l5 7h-38Z" fill="var(--brass)" />
      <path d="M481 27h38c20 3 36 14 42 26H439c6-12 22-23 42-26Z" fill="var(--shade)" />
      <path
        d="M481 27h38c20 3 36 14 42 26H439c6-12 22-23 42-26ZM470 32l-18 21M485 29l-8 24M500 28v25M515 29l8 24M530 32l18 21"
        fill="none"
        stroke="#140c06"
        strokeOpacity=".5"
        strokeWidth="1.3"
      />
      <ellipse cx="500" cy="53.500" rx="61" ry="5.500" fill="var(--flame)" />
    </svg>
  );
});

const at = (p: Spot | { x: number; y: number }): CSSProperties => ({
  left: pctX(p.x),
  top: pctY(p.y),
});

export function Stage() {
  const { s, openAdvisor } = useView();
  const seats = seatViews(s);
  const spots = seatSpots(seats.length);
  const options = s.intake?.options ?? [];
  const papers = paperSpots(options.length);
  const blind = isBlind(s);
  const mainTask = councilTask(s);
  const issue =
    s.phase === 'DEBATING' || s.phase === 'DISAGREEMENT_ANALYSIS'
      ? s.issues?.find((i) => i.id === (activeIssue(s) ?? s.issues?.[0]?.id))
      : undefined;
  const spotOf = (id: string) => spots[seats.findIndex((x) => x.advisorId === id)];
  const votesOpen = s.scoreboard !== null;

  // Tokens stay with their owner until the count, then travel to the chosen paper.
  const note = (seat: (typeof seats)[number]) =>
    votesOpen && seat.hasBallot
      ? seat.changed
        ? `Moved ${letter(optionIndex(s, seat.initial))} to ${seat.vote ? letter(optionIndex(s, seat.vote)) : 'abstain'}`
        : seat.vote
          ? `Votes ${letter(optionIndex(s, seat.vote))}`
          : 'Abstains'
      : seat.changed && !blind
        ? 'Changed position'
        : seat.detail;
  const tokens = seats.map((seat, i) => {
    const own = spots[i] as Spot;
    const oi = optionIndex(s, seat.vote);
    const paper = papers[oi];
    if (!votesOpen || !seat.hasBallot || !paper) return { seat, x: own.x, y: own.y, placed: false };
    const mates = seats.filter((o) => o.hasBallot && o.vote === seat.vote);
    const k = mates.indexOf(seat);
    return {
      seat,
      x: paper.x + (k - (mates.length - 1) / 2) * Math.min(38, 180 / mates.length),
      y: paper.y,
      placed: true,
    };
  });
  const lines = (issue?.sides ?? []).flatMap((side, i, all) =>
    all
      .slice(i + 1)
      .flatMap((other) =>
        side.advisorIds.flatMap((a) =>
          other.advisorIds.map((b) => ({ a: spotOf(a), b: spotOf(b), id: `${a}-${b}` })),
        ),
      ),
  );

  return (
    <div className="stage" data-blind={blind || undefined}>
      <Hall />
      <svg
        className="threads"
        viewBox={`0 0 ${ROOM.w} ${ROOM.h}`}
        aria-hidden="true"
        preserveAspectRatio="xMidYMid slice"
      >
        {lines.map(
          (l) =>
            l.a &&
            l.b && (
              <path
                key={l.id}
                d={`M${l.a.x} ${l.a.y + 14}Q${(l.a.x + l.b.x) / 2} ${Math.max(l.a.y, l.b.y) + 70} ${l.b.x} ${l.b.y + 14}`}
              />
            ),
        )}
        {votesOpen &&
          seats.map((seat) => {
            if (!seat.changed) return null;
            const from = papers[optionIndex(s, seat.initial)];
            const to = tokens.find((t) => t.seat === seat);
            return from && to ? (
              <path
                key={seat.advisorId}
                className="shift"
                d={`M${from.x} ${from.y + 22}Q${(from.x + to.x) / 2} ${from.y + 104} ${to.x} ${to.y + 40}`}
              />
            ) : null;
          })}
      </svg>

      <div
        className="seat chair"
        style={{ ...at(CHAIR_SPOT), '--k': CHAIR_SPOT.scale } as CSSProperties}
        data-state={mainTask ? 'thinking' : 'waiting'}
      >
        <Figure advisor={CHAIR} />
        <span className="plate">
          <b>Chairman</b>
          <small>
            {mainTask ? TASK_TEXT[mainTask.spec.kind] : s.verdict ? 'Verdict given' : 'Presiding'}
          </small>
        </span>
      </div>
      {seats.map((seat, i) => {
        const spot = spots[i] as Spot;
        return (
          <button
            key={seat.advisorId}
            type="button"
            className="seat"
            style={{ ...at(spot), '--k': spot.scale } as CSSProperties}
            data-state={seat.state}
            disabled={blind}
            onClick={() => openAdvisor(seat.advisorId)}
            aria-label={`${seat.name} ${note(seat)}.${seat.detail === note(seat) ? '' : ` ${seat.detail}.`}${votesOpen && seat.hasBallot ? ` Votes ${seat.vote ? options[optionIndex(s, seat.vote)]?.label : 'to abstain'}.` : ''}`}
          >
            {seat.profile && <Figure advisor={seat.profile} />}
            <span className="plate">
              <b>{seat.name.replace(/^The /, '')}</b> <small>{note(seat)}</small>
            </span>
          </button>
        );
      })}

      <ol className="papers" aria-label="Options on the table">
        {options.map((o, i) => (
          <li
            key={o.id}
            style={
              {
                ...at(papers[i] as { x: number; y: number }),
                '--opt': optionColor(s, o.id),
              } as CSSProperties
            }
            data-win={s.verdict?.optionId === o.id || undefined}
            data-n={options.length > 3 ? 'many' : 'few'}
            data-wide={options.length < 3 || options.length === 4 || undefined}
            title={o.label}
          >
            <span>
              <i>{letter(i)}</i> {o.label}
            </span>
          </li>
        ))}
      </ol>
      {tokens.map(
        ({ seat, x, y, placed }) =>
          seat.hasBallot && (
            <span
              key={seat.advisorId}
              className="token"
              aria-hidden="true"
              data-many={options.length > 3 || undefined}
              data-placed={placed || undefined}
              data-changed={(seat.changed && placed) || undefined}
              style={
                {
                  ...at({ x, y }),
                  '--tone': `var(--tone-${seat.profile?.visual.tone ?? 'slate'})`,
                } as CSSProperties
              }
            >
              {blind ? '' : seat.profile?.visual.monogram}
            </span>
          ),
      )}
    </div>
  );
}
