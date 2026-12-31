import { analyses, isTerminal, PHASE_LABELS, waitingOn, type Meta } from '@hustings/core';
import { Suspense, useCallback, useMemo, useState } from 'react';
import {
  Link,
  NavLink,
  Outlet,
  useNavigate,
  useParams,
  useSearchParams,
  useLocation,
} from 'react-router';
import { Portrait } from '../art/portrait.tsx';
import { api, paths, useApi } from '../lib/api.ts';
import { date, stop } from '../lib/format.ts';
import { useNow, useTitle, useTabEdges } from '../lib/hooks.ts';
import { useSession } from '../lib/session.ts';
import {
  Button,
  Check,
  Confirm,
  Dialog,
  ErrorState,
  Loading,
  Menu,
  Tag,
  TextField,
  useRun,
  useToast,
  type MenuItem,
} from '../ui/index.tsx';
import { AnalysisDetail } from './log.tsx';
import { EvidenceDialog, OptionMark } from './pieces.tsx';
import { ReplayBar, type Player } from './replay.tsx';
import { isBlind, seatViews, SessionCtx, turnsFor, useView, type SessionView } from './view.ts';
import '../styles/session.css';

function SeatSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { s, readOnly } = useView();
  const navigate = useNavigate();
  const seat = seatViews(s).find((x) => x.advisorId === id);
  const p = s.profiles[id];
  const a = analyses(s).find((x) => x.advisorId === id);
  if (!seat || isBlind(s)) return null;
  const ask = () => {
    onClose();
    void navigate(`/s/${s.id}`);
    setTimeout(() => dispatchEvent(new CustomEvent('hustings:ask', { detail: id })), 60);
  };
  const turns = turnsFor(s).filter((t) => t.advisorId === id);
  return (
    <Dialog
      wide
      title={seat.name}
      onClose={onClose}
      footer={
        <>
          <Link className="btn" to={`/advisors/${id}`}>
            Full profile
          </Link>
          {a && !readOnly && s.phase !== 'CANCELLED' && (
            <Button look="primary" onClick={ask}>
              Ask a question
            </Button>
          )}
        </>
      }
    >
      <div className="row" style={{ alignItems: 'start', flexWrap: 'nowrap', gap: 20 }}>
        {p && <Portrait advisor={p} size={84} />}
        <div className="stack s">
          <p className="muted">
            {stop(seat.role)}{' '}
            {!(s?.isExample && seat.reason === 'You picked this advisor.') && seat.reason}
          </p>
          {p?.kind === 'inspired' && (
            <p className="sm muted">
              A simulation drawn from published work. {p.inspiredBy} is not involved and has not
              endorsed it.
            </p>
          )}
          <p>
            {seat.detail}
            {seat.hasBallot && (
              <>
                . First view: <OptionMark s={s} id={seat.initial} />
                {seat.changed && (
                  <>
                    . Now: <OptionMark s={s} id={seat.vote} />
                  </>
                )}
              </>
            )}
          </p>
          {seat.changed && (
            <p className="note copper">
              {seat.changeReason ?? 'Changed position without naming a reason.'}
            </p>
          )}
        </div>
      </div>
      {a ? (
        <>
          <p className="lede">{a.output.headline}</p>
          <p>{a.output.summary}</p>
          <AnalysisDetail o={a.output} />
        </>
      ) : (
        <p className="muted">Has not answered yet.</p>
      )}
      {turns.length > 0 && (
        <div>
          <h3 style={{ marginBottom: 8 }}>In debate</h3>
          <ul className="stack s">
            {turns.map((t) => (
              <li key={`${t.issueId}${t.round}`}>
                <span className="muted sm">
                  Round {t.round}, {t.output.move.replaceAll('-', ' ')}
                </span>
                <p>{t.output.statement}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Dialog>
  );
}

export function ExportDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const meta = useApi<Meta>(paths.meta);
  const [redact, setRedact] = useState(false);
  const [money, setMoney] = useState(false);
  const [terms, setTerms] = useState('');
  const o = {
    redact: redact || money || terms.trim() !== '',
    money,
    terms: terms
      .split(/[,\n]/)
      .map((x) => x.trim())
      .filter(Boolean)
      .join(','),
  };
  const pdf = meta.data?.pdf;
  return (
    <Dialog title="Export this decision" onClose={onClose}>
      <fieldset className="stack s">
        <Check
          label="Remove private details"
          hint="Emails, phone numbers, links with tokens and similar"
          checked={o.redact}
          onChange={(v) => {
            setRedact(v);
            if (!v) {
              setMoney(false);
              setTerms('');
            }
          }}
        />
        <Check label="Remove amounts of money" checked={money} onChange={setMoney} />
        <TextField
          label="Also remove these words"
          hint="Separate with commas, for example a company or client name"
          value={terms}
          onChange={setTerms}
        />
      </fieldset>
      <p className="muted sm">
        Read the file before you share it. Redaction catches patterns, not meaning.
      </p>
      <ul className="rows">
        {(
          [
            ['pdf', 'PDF', 'For printing and sharing'],
            ['html', 'Web page', 'One self-contained file'],
            ['md', 'Markdown', 'For notes and repositories'],
            ['json', 'JSON', 'The full record, to import or analyse'],
          ] as const
        ).map(([f, label, hint]) => {
          const off = f === 'pdf' && pdf && !pdf.available;
          return (
            <li key={f} className="pickrow">
              <div>
                <b>{label}</b>
                <span className="muted sm">{off ? pdf.reason : hint}</span>
              </div>
              {off ? (
                <Button small disabled>
                  Download
                </Button>
              ) : (
                <a className="btn small" href={api.exportUrl(id, f, o)} download>
                  Download<span className="sr"> {label}</span>
                </a>
              )}
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}

export function BranchDialog({ onClose }: { onClose: () => void }) {
  const { s, feed } = useView();
  const [text, setText] = useState('');
  const [busy, run] = useRun();
  const navigate = useNavigate();
  return (
    <Dialog
      title="What if something changed?"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            look="primary"
            busy={busy}
            disabled={text.trim().length < 3}
            onClick={() =>
              run(async () => {
                const id = await feed.act({ type: 'branch', changes: text });
                onClose();
                void navigate(`/s/${id}`);
              })
            }
          >
            Start the branch
          </Button>
        </>
      }
    >
      <p>
        A branch copies the brief and evidence into a new session. You can edit both before a new
        council sits. This session stays as it is.
      </p>
      <TextField
        area
        label="What is different?"
        value={text}
        onChange={setText}
        placeholder="We raised a bridge round, so runway is 18 months instead of 7"
      />
      {s.isExample && (
        <p className="muted sm">
          The branch goes into your own workspace and runs with Claude Code.
        </p>
      )}
    </Dialog>
  );
}

const VIEWS = [
  ['', 'Boardroom'],
  ['brief', 'Brief'],
  ['evidence', 'Evidence'],
  ['arguments', 'Arguments'],
  ['votes', 'Votes'],
  ['verdict', 'Verdict'],
  ['scenarios', 'Scenarios'],
] as const;

export default function SessionLayout() {
  const { id = '' } = useParams();
  return <SessionPage key={id} id={id} />;
}
function SessionPage({ id }: { id: string }) {
  const feed = useSession(id);
  const [params, setParams] = useSearchParams();
  const [player, setPlayer] = useState<Player | null>(() =>
    params.has('replay') ? { cursor: 0, playing: true, speed: 2 } : null,
  );
  const [cited, setCited] = useState<string | null>(null);
  const [sheet, setSheet] = useState<string | null>(null);
  const [dialog, setDialog] = useState<'export' | 'branch' | 'delete' | 'cancel' | null>(null);
  const [busy, run] = useRun();
  const toast = useToast();
  const navigate = useNavigate();
  const tabs = useTabEdges(useLocation().pathname);
  const patchPlayer = useCallback(
    (p: Partial<Player>) => setPlayer((x) => (x ? { ...x, ...p } : x)),
    [],
  );

  const full = feed.state;
  const cursor = player ? Math.min(player.cursor, Math.max(0, feed.states.length - 1)) : null;
  const s = cursor === null ? full : (feed.states[cursor] ?? null);
  const ticking = Boolean(
    full &&
    !full.isExample &&
    !player &&
    !isTerminal(full.phase) &&
    !['PAUSED', 'FAILED'].includes(full.phase),
  );
  const clock = useNow(ticking);
  useTitle(full?.title ?? 'Session');

  const view = useMemo<SessionView | null>(
    () =>
      s && {
        s,
        feed,
        cursor,
        events: cursor === null ? feed.events : feed.events.slice(0, cursor + 1),
        readOnly: s.isExample || cursor !== null,
        now: ticking ? clock : Date.parse(s.updatedAt),
        cite: setCited,
        openAdvisor: setSheet,
      },
    [s, feed, cursor, ticking, clock],
  );

  if (feed.error)
    return (
      <div className="page">
        <ErrorState error={feed.error} retry={feed.reload} />
      </div>
    );
  if (!view || !s || !full)
    return (
      <div className="page">
        <Loading what="Opening the session" />
      </div>
    );

  const replay = () => {
    setPlayer({ cursor: 0, playing: true, speed: 2 });
    void navigate(`/s/${id}?replay=1`);
  };
  const leave = () => {
    setPlayer(null);
    setParams({}, { replace: true });
  };
  const live = !s.isExample && !player && !isTerminal(full.phase);
  const gate = live ? waitingOn(full) : 'nothing';
  const status =
    gate === 'intake-confirmation'
      ? 'Waiting for you: check the brief'
      : gate === 'council-confirmation'
        ? 'Waiting for you: check the council'
        : PHASE_LABELS[s.phase];
  const act = (type: 'pause' | 'resume') => run(() => feed.act({ type }));
  const menu: MenuItem[] = [
    { label: 'Export', onSelect: () => setDialog('export') },
    { label: 'Branch: what if?', onSelect: () => setDialog('branch') },
    ...(full.parentId ? [{ label: 'Open the original', to: `/s/${full.parentId}` }] : []),
    ...(live
      ? ['line' as const, { label: 'Cancel this session', onSelect: () => setDialog('cancel') }]
      : []),
    ...(full.isExample
      ? []
      : ['line' as const, { label: 'Delete', onSelect: () => setDialog('delete') }]),
  ];
  const hold =
    live &&
    gate !== 'intake-confirmation' &&
    gate !== 'council-confirmation' &&
    !['PAUSED', 'FAILED'].includes(full.phase);

  return (
    <SessionCtx value={view}>
      <header className="sess-head">
        <div className="sess-title">
          <h1>{full.title}</h1>
          <p className="row tight sm">
            {full.isExample && <Tag mood="copper">Recorded example</Tag>}
            <span aria-live="polite">{player ? '' : status}</span>
            <span className="muted">{date(full.createdAt)}</span>
            {live && feed.link === 'retrying' && <Tag mood="warn">Connection lost, retrying</Tag>}
          </p>
        </div>
        <div className="row tight">
          {!player && feed.events.length > 4 && (isTerminal(full.phase) || full.isExample) && (
            <Button onClick={replay}>Replay</Button>
          )}
          {hold && (
            <Button busy={busy} onClick={() => act('pause')}>
              Pause
            </Button>
          )}
          <Menu label="More" items={menu} />
        </div>
        <nav className="tabs" aria-label="Session views" ref={tabs}>
          {VIEWS.map(([to, label]) => (
            <NavLink
              key={to}
              end={to === ''}
              to={{ pathname: `/s/${id}${to && `/${to}`}`, search: player ? '?replay=1' : '' }}
            >
              {label}
            </NavLink>
          ))}
        </nav>
      </header>
      <Suspense
        fallback={
          <div className="page">
            <Loading />
          </div>
        }
      >
        <Outlet />
      </Suspense>
      {player && cursor !== null && (
        <ReplayBar
          events={feed.events}
          states={feed.states}
          player={{ ...player, cursor }}
          set={patchPlayer}
          onExit={leave}
        />
      )}
      {cited && <EvidenceDialog id={cited} onClose={() => setCited(null)} />}
      {sheet && <SeatSheet id={sheet} onClose={() => setSheet(null)} />}
      {dialog === 'export' && <ExportDialog id={id} onClose={() => setDialog(null)} />}
      {dialog === 'branch' && <BranchDialog onClose={() => setDialog(null)} />}
      {dialog === 'cancel' && (
        <Confirm
          title="Cancel this session?"
          body="Work in progress stops and the session cannot be resumed. What is already recorded is kept."
          action="Cancel the session"
          onClose={() => setDialog(null)}
          onConfirm={() => feed.act({ type: 'cancel' })}
        />
      )}
      {dialog === 'delete' && (
        <Confirm
          title="Delete this session?"
          body="The transcript, evidence, verdict and any recorded outcome are removed from this computer. This cannot be undone."
          action="Delete the session"
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            await api.deleteSession(id);
            toast('Session deleted.');
            void navigate('/');
          }}
        />
      )}
    </SessionCtx>
  );
}
