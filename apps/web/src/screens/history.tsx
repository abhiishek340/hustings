import { isTerminal, type SessionSummary } from '@hustings/core';
import { useDeferredValue, useState } from 'react';
import { Link } from 'react-router';
import { paths, useApi } from '../lib/api.ts';
import { useTitle } from '../lib/hooks.ts';
import { useWorkspace } from '../lib/workspace.tsx';
import { Empty, Load, PageHead, SelectField, TextField } from '../ui/index.tsx';
import { SessionRow } from './session-row.tsx';
import '../styles/screens.css';

export default function History() {
  useTitle('History');
  const { current } = useWorkspace();
  const [q, setQ] = useState('');
  const search = useDeferredValue(q.trim());
  const [show, setShow] = useState<'mine' | 'open' | 'done' | 'examples'>('mine');
  const list = useApi<SessionSummary[]>(current ? paths.sessions(current.id, search) : null);
  return (
    <div className="page">
      <PageHead title="History" />
      <div className="filters" role="search">
        <TextField type="search" label="Search decisions" value={q} onChange={setQ} />
        <SelectField
          label="Show"
          value={show}
          onChange={setShow}
          options={[
            ['mine', 'All of mine'],
            ['open', 'Open'],
            ['done', 'Finished'],
            ['examples', 'Examples'],
          ]}
        />
      </div>
      <Load of={list}>
        {(all) => {
          const found = all
            .filter((x) =>
              show === 'examples'
                ? x.isExample
                : !x.isExample && (show === 'mine' || isTerminal(x.phase) === (show === 'done')),
            )
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          return found.length ? (
            <ul className="rows">
              {found.map((x) => (
                <SessionRow key={x.id} x={x} />
              ))}
            </ul>
          ) : (
            <Empty
              title={q ? 'No decision matches' : 'No decisions here yet'}
              action={
                <Link className="btn" to="/new">
                  New decision
                </Link>
              }
            >
              {q
                ? 'Search looks at titles and questions.'
                : 'Every session you start is kept here until you delete it.'}
            </Empty>
          );
        }}
      </Load>
    </div>
  );
}
