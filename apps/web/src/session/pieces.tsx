import {
  evidenceStrength,
  LABEL_TEXT,
  optionLabel,
  VERIFICATION_TEXT,
  type EvidenceItem,
  type EvidenceLabel,
  type SessionState,
} from '@hustings/core';
import { Fragment, type ReactNode } from 'react';
import { cap, date, letter, stop, cap1 } from '../lib/format.ts';
import { Dialog, Tag, type Mood } from '../ui/index.tsx';
import { optionColor, optionIndex, useView } from './view.ts';

export const CHECK_MOOD: Record<EvidenceItem['verification'], Mood | undefined> = {
  'quote-matched': 'good',
  'user-attested': undefined,
  reported: 'warn',
  mismatch: 'bad',
  unavailable: 'warn',
};
export const CHECK_SHORT: Record<EvidenceItem['verification'], string> = {
  'quote-matched': 'Quote matched',
  'user-attested': 'Your word',
  reported: 'Reported only',
  mismatch: 'Quote not found',
  unavailable: 'Source unavailable',
};
export const LabelTag = ({ label }: { label: EvidenceLabel }) => (
  <Tag mood={label === 'verified-fact' ? 'good' : label === 'unverified' ? 'warn' : undefined}>
    {LABEL_TEXT[label] ?? label}
  </Tag>
);

export function Cites({ ids }: { ids: readonly string[] }) {
  const { cite, s } = useView();
  if (!ids.length) return null;
  return (
    <span className="cites">
      {' '}
      {ids.map((id) => (
        <button
          key={id}
          type="button"
          className="cite"
          aria-label={`Open evidence ${id}: ${s.evidence.find((e) => e.id === id)?.claim ?? ''}`}
          onClick={() => cite(id)}
        >
          {id}
        </button>
      ))}
    </span>
  );
}
/** Turns "[E3]" or bare E3 in model text into a link to the registered item. */
export function Prose({ text }: { text: string }) {
  const { cite, s } = useView();
  const known = new Set(s.evidence.map((e) => e.id));
  return (
    <>
      {text.split(/(\[?E\d{1,3}\]?)/).map((p, i): ReactNode => {
        const id = p.replace(/[[\]]/g, '');
        return i % 2 && known.has(id) ? (
          <button
            key={i}
            type="button"
            className="cite"
            aria-label={`Open evidence ${id}`}
            onClick={() => cite(id)}
          >
            {id}
          </button>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        );
      })}
    </>
  );
}

export function OptionMark({
  s,
  id,
  full = true,
}: {
  s: SessionState;
  id: string | null;
  full?: boolean;
}) {
  const i = optionIndex(s, id);
  return (
    <span className="optmark">
      <i style={{ background: optionColor(s, id) }}>{i < 0 ? '–' : letter(i)}</i>
      {full ? optionLabel(s, id) : <span className="sr">{optionLabel(s, id)}</span>}
    </span>
  );
}

export const safeUrl = (u: string): string | null => (/^https?:\/\//i.test(u) ? u : null);

export function EvidenceBody({ e }: { e: EvidenceItem }) {
  const { s } = useView();
  const check = Object.values(s.tasks).find((t) => t.spec.kind === 'verify' && t.status === 'done')
    ?.output as { checks: { evidenceId: string; verdict: string; note: string }[] } | undefined;
  const audit = check?.checks.find((c) => c.evidenceId === e.id);
  const url = safeUrl(e.source.ref);
  return (
    <div className="stack" style={{ gap: 14 }}>
      <div className="row tight">
        <LabelTag label={e.label} />
        <Tag mood={CHECK_MOOD[e.verification]}>{CHECK_SHORT[e.verification]}</Tag>
      </div>
      {e.excerpt && <blockquote className="excerpt">{e.excerpt}</blockquote>}
      <dl className="dl">
        <dt>Source</dt>
        <dd>
          {url ? (
            <a href={url} target="_blank" rel="noreferrer noopener">
              {e.sourceTitle}
            </a>
          ) : (
            e.sourceTitle
          )}
          {e.published && `, ${e.published}`}
        </dd>
        <dt>Retrieved</dt>
        <dd>{date(e.retrieved)}</dd>
        <dt>Source check</dt>
        <dd>
          {stop(cap1(VERIFICATION_TEXT[e.verification] ?? ''))}
          {e.verificationNote && ` ${cap1(e.verificationNote)}`}
        </dd>
        {audit && (
          <>
            <dt>Evidence review</dt>
            <dd>
              {cap(audit.verdict)}: {audit.note}
            </dd>
          </>
        )}
        {e.limitations && (
          <>
            <dt>Limitations</dt>
            <dd>{e.limitations}</dd>
          </>
        )}
        {e.supportsOptions.length > 0 && (
          <>
            <dt>Bears on</dt>
            <dd className="row">
              {e.supportsOptions.map((o) => (
                <OptionMark key={o} s={s} id={o} />
              ))}
            </dd>
          </>
        )}
        {e.contradicts.length > 0 && (
          <>
            <dt>Contradicts</dt>
            <dd>
              <Cites ids={e.contradicts.filter((c) => s.evidence.some((x) => x.id === c))} />
            </dd>
          </>
        )}
      </dl>
    </div>
  );
}
export function EvidenceDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const { s } = useView();
  const e = s.evidence.find((x) => x.id === id);
  if (!e) return null;
  return (
    <Dialog
      title={
        <>
          <span className="faint">{e.id}</span> {e.claim}
        </>
      }
      onClose={onClose}
    >
      <EvidenceBody e={e} />
    </Dialog>
  );
}
export const strengthOf = (s: SessionState) => evidenceStrength(s.evidence);
