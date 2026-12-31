import type { UsageRow } from '@hustings/core';
import { Link } from 'react-router';
import { paths, useApi } from '../lib/api.ts';
import { date, duration, int, usd } from '../lib/format.ts';
import { useTitle } from '../lib/hooks.ts';
import { useWorkspace } from '../lib/workspace.tsx';
import { Empty, Load, PageHead, Table } from '../ui/index.tsx';
import '../styles/screens.css';

export default function Usage() {
  useTitle('Usage');
  const { current } = useWorkspace();
  const rows = useApi<UsageRow[]>(current ? paths.usage(current.id) : null);
  return (
    <div className="page">
      <PageHead title="Usage">
        What each session sent to a model. “Not reported” means the provider or Claude Code gave no
        figure; nothing is guessed. Estimated cost uses the prices you entered in{' '}
        <Link to="/settings">Settings</Link>.
      </PageHead>
      <Load of={rows}>
        {(list) => {
          if (!list.length)
            return (
              <Empty title="Nothing used yet">
                Recorded examples call no model, so they never appear here.
              </Empty>
            );
          const sum = (
            k: 'requests' | 'inputTokens' | 'outputTokens' | 'reportedCostUsd' | 'estimatedCostUsd',
          ) => {
            const xs = list.map((r) => r[k]).filter((x): x is number => x !== null);
            return xs.length ? xs.reduce((a, b) => a + b, 0) : null;
          };
          const gaps = list.filter((r) => r.inputTokens === null).length;
          return (
            <>
              <dl className="compare" style={{ marginBottom: 36 }}>
                <div>
                  <dt>Requests</dt>
                  <dd className="num">{int(sum('requests'))}</dd>
                </div>
                <div>
                  <dt>Tokens in</dt>
                  <dd className="num">{int(sum('inputTokens'))}</dd>
                </div>
                <div>
                  <dt>Tokens out</dt>
                  <dd className="num">{int(sum('outputTokens'))}</dd>
                </div>
                <div>
                  <dt>Cost, reported</dt>
                  <dd className="num">{usd(sum('reportedCostUsd'))}</dd>
                </div>
                <div>
                  <dt>Cost, estimated</dt>
                  <dd className="num">{usd(sum('estimatedCostUsd'))}</dd>
                </div>
              </dl>
              {gaps > 0 && (
                <p className="muted sm" style={{ marginBottom: 20 }}>
                  Token totals leave out {gaps} of {list.length} rows that reported none.
                </p>
              )}
              <Table
                caption="By session and model"
                numeric={[3, 4, 5, 6, 7]}
                head={[
                  'Session',
                  'Date',
                  'Model',
                  'Requests',
                  'In',
                  'Out',
                  'Cost',
                  'Time',
                  'Retries',
                ]}
                rows={list.map((r) => [
                  <Link key="l" to={`/s/${r.sessionId}`}>
                    {r.title}
                  </Link>,
                  date(r.at),
                  [r.provider, r.model].filter(Boolean).join(' / ') || 'Not reported',
                  r.requests,
                  int(r.inputTokens),
                  int(r.outputTokens),
                  r.reportedCostUsd !== null
                    ? usd(r.reportedCostUsd)
                    : r.estimatedCostUsd !== null
                      ? `${usd(r.estimatedCostUsd)} (estimate)`
                      : 'Not available',
                  r.durationMs === null ? 'Not reported' : duration(r.durationMs),
                  r.retries,
                ])}
              />
            </>
          );
        }}
      </Load>
    </div>
  );
}
