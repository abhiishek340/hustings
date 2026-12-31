import { isTerminal, LABEL_TEXT, type EvidenceItem, type EvidenceLabel } from '@hustings/core';
import { useState } from 'react';
import { cap, plural } from '../lib/format.ts';
import { Button, Empty, SelectField } from '../ui/index.tsx';
import { EvidenceForm } from './composer.tsx';
import { CHECK_SHORT, EvidenceBody, strengthOf } from './pieces.tsx';
import { hasArguments, useView } from './view.ts';
import { analyses, advisorName } from '@hustings/core';

export default function Evidence() {
  const { s, readOnly } = useView();
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState<EvidenceLabel | ''>('');
  const [check, setCheck] = useState<EvidenceItem['verification'] | ''>('');
  const strength = strengthOf(s);
  const items = s.evidence.filter(
    (e) => (!label || e.label === label) && (!check || e.verification === check),
  );
  const usedBy = (id: string) =>
    analyses(s)
      .filter((a) => a.output.arguments.some((x) => x.evidenceIds.includes(id)))
      .map((a) => advisorName(s, a.advisorId));
  const add = !readOnly && !isTerminal(s.phase) && (
    <Button onClick={() => setAdding(true)}>Add evidence</Button>
  );
  return (
    <div className="page">
      {s.evidence.length === 0 ? (
        <Empty title="No evidence yet" action={add}>
          {s.config.stages.research
            ? 'Research adds sources here. You can add what you already know at any time.'
            : 'This session runs without research. Add what you know and the advisors will cite it.'}
        </Empty>
      ) : (
        <div className="split wide-left">
          <div>
            <ul className="evlist">
              {items.map((e) => {
                const by = hasArguments(s) ? usedBy(e.id) : [];
                return (
                  <li key={e.id} id={e.id}>
                    <span className="evid num">{e.id}</span>
                    <div className="stack" style={{ gap: 12 }}>
                      <h3>{e.claim}</h3>
                      <EvidenceBody e={e} />
                      {hasArguments(s) && (
                        <p className="muted sm">
                          {by.length ? `Cited by ${by.join(', ')}` : 'Not cited by any advisor'}
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
              {items.length === 0 && <li className="muted">Nothing matches these filters.</li>}
            </ul>
          </div>
          <aside className="stack sticky">
            <div>
              <h2>{cap(strength.level)} evidence</h2>
              <p className="muted" style={{ marginTop: 6 }}>
                {strength.reason}
              </p>
            </div>
            <p className="sm muted">
              {plural(s.evidence.length, 'item')}. This rates how well the claims are backed. It
              says nothing about whether the recommendation is right.
            </p>
            <SelectField
              label="Type of claim"
              value={label}
              onChange={setLabel}
              options={[
                ['', 'All'],
                ...[...new Set(s.evidence.map((e) => e.label))].map(
                  (l) => [l, LABEL_TEXT[l] ?? l] as const,
                ),
              ]}
            />
            <SelectField
              label="Source check"
              value={check}
              onChange={setCheck}
              options={[
                ['', 'All'],
                ...[...new Set(s.evidence.map((e) => e.verification))].map(
                  (l) => [l, CHECK_SHORT[l]] as const,
                ),
              ]}
            />
            <div>{add}</div>
          </aside>
        </div>
      )}
      {adding && <EvidenceForm onClose={() => setAdding(false)} />}
    </div>
  );
}
