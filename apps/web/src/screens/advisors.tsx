import { DOMAINS, type AdvisorProfile, type Domain } from '@hustings/core';
import { useDeferredValue, useState } from 'react';
import { Link } from 'react-router';
import { Portrait } from '../art/portrait.tsx';
import { paths, useApi } from '../lib/api.ts';
import { plural } from '../lib/format.ts';
import { useTitle } from '../lib/hooks.ts';
import { Button, Empty, Load, PageHead, SelectField, TextField } from '../ui/index.tsx';
import '../styles/screens.css';

export default function Advisors() {
  useTitle('Advisors');
  const all = useApi<AdvisorProfile[]>(paths.advisors);
  const [q, setQ] = useState('');
  const [domain, setDomain] = useState<Domain | ''>('');
  const [kind, setKind] = useState<AdvisorProfile['kind'] | ''>('');
  const needle = useDeferredValue(q.trim().toLowerCase());
  return (
    <div className="page">
      <PageHead
        title="Advisors"
        actions={
          <>
            <Link className="btn" to="/councils">
              Councils
            </Link>
            <Link className="btn primary" to="/advisors/new">
              Add an advisor
            </Link>
          </>
        }
      >
        Faces belong to invented specialists. Medallions mark simulations that draw on a real
        person’s published work; they are not portraits, and the people are not involved.
      </PageHead>
      <Load of={all} what="Loading advisors">
        {(list) => {
          const found = list
            .filter(
              (a) =>
                (!domain || a.domains.includes(domain)) &&
                (!kind || a.kind === kind) &&
                (!needle ||
                  [a.name, a.title, a.inspiredBy, a.summary, ...a.domains.map((d) => DOMAINS[d])]
                    .join(' ')
                    .toLowerCase()
                    .includes(needle)),
            )
            .sort(
              (a, b) =>
                Number(b.enabled) - Number(a.enabled) ||
                a.kind.localeCompare(b.kind) ||
                a.name.localeCompare(b.name),
            );
          return (
            <>
              <div className="filters" role="search">
                <TextField
                  type="search"
                  label="Search"
                  value={q}
                  onChange={setQ}
                  placeholder="pricing, risk, a name"
                />
                <SelectField
                  label="Field"
                  value={domain}
                  onChange={setDomain}
                  options={[['', 'Any field'], ...(Object.entries(DOMAINS) as [Domain, string][])]}
                />
                <SelectField
                  label="Kind"
                  value={kind}
                  onChange={setKind}
                  options={[
                    ['', 'Everyone'],
                    ['archetype', 'Specialists'],
                    ['inspired', 'Drawn from published work'],
                    ['custom', 'Yours'],
                  ]}
                />
              </div>
              <p className="muted sm" role="status" style={{ marginBottom: 14 }}>
                {plural(found.length, 'advisor')}
              </p>
              {found.length ? (
                <ul className="gallery">
                  {found.map((a) => (
                    <li key={a.id} className={a.enabled ? '' : 'off'}>
                      <Link to={`/advisors/${a.id}`}>
                        <Portrait advisor={a} size={76} />
                        <div className="stack" style={{ gap: 3 }}>
                          <h3>{a.name}</h3>
                          <p className="muted">
                            {a.title}
                            {!a.enabled && ' (off)'}
                          </p>
                          <p className="faint sm">{a.domains.map((d) => DOMAINS[d]).join(', ')}</p>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty
                  title="Nobody matches"
                  action={
                    <Button
                      onClick={() => {
                        setQ('');
                        setDomain('');
                        setKind('');
                      }}
                    >
                      Clear filters
                    </Button>
                  }
                >
                  Try a broader field, or write your own advisor.
                </Empty>
              )}
            </>
          );
        }}
      </Load>
    </div>
  );
}
