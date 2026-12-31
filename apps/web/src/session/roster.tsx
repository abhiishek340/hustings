import { CHAIR, Portrait } from '../art/portrait.tsx';
import { letter, plural, stop } from '../lib/format.ts';
import { Tag } from '../ui/index.tsx';
import {
  councilTask,
  isBlind,
  optionColor,
  optionIndex,
  seatViews,
  TASK_TEXT,
  useView,
} from './view.ts';

/** The same room as text: who is here, what they are doing, where they stand. */
export function Roster() {
  const { s, openAdvisor } = useView();
  const seats = seatViews(s);
  const blind = isBlind(s);
  const main = councilTask(s);
  const open = s.scoreboard !== null;
  const options = s.intake?.options ?? [];
  return (
    <div className="roster">
      {options.length > 0 && (
        <section aria-label="Options">
          <ol className="optlist">
            {options.map((o, i) => (
              <li key={o.id}>
                <i style={{ background: optionColor(s, o.id) }}>{letter(i)}</i>
                <span>
                  {o.label}
                  {s.verdict?.optionId === o.id && (
                    <>
                      {' '}
                      <Tag mood="copper">Recommended</Tag>
                    </>
                  )}
                </span>
                <span className="muted sm num">
                  {open ? plural(s.scoreboard?.votes.counts[o.id] ?? 0, 'vote') : ''}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
      <ul className="seatlist" aria-label="Council">
        <li className="seatrow">
          <Portrait advisor={CHAIR} size={40} />
          <div>
            <b>The chairman</b>
            <span className="muted sm">
              {main ? TASK_TEXT[main.spec.kind] : s.verdict ? 'Verdict given' : 'Presiding'}
            </span>
          </div>
        </li>
        {seats.map((x) => (
          <li key={x.advisorId}>
            <button
              type="button"
              className="seatrow"
              disabled={blind}
              data-state={x.state}
              onClick={() => openAdvisor(x.advisorId)}
            >
              {x.profile && !blind ? (
                <Portrait advisor={x.profile} size={40} />
              ) : (
                <span className="sealed" aria-hidden="true" />
              )}
              <div>
                <b>{x.name}</b>
                <span className="muted sm">
                  {blind ? 'Name sealed.' : stop(x.role)} {x.detail}
                  {x.changed && !blind ? ', changed position' : ''}
                </span>
              </div>
              {open && x.hasBallot && (
                <span className="ballot" style={{ background: optionColor(s, x.vote) }}>
                  <span className="sr">Votes </span>
                  {x.vote ? letter(optionIndex(s, x.vote)) : '–'}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
