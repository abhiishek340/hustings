import { BRAND, type DoctorCheck, type Meta } from '@hustings/core';
import { Link } from 'react-router';
import { SHORTCUTS } from '../app.tsx';
import { paths, useApi } from '../lib/api.ts';
import { useTitle } from '../lib/hooks.ts';
import { Button, Command, Load, PageHead, Section, Tag, type Mood } from '../ui/index.tsx';
import '../styles/screens.css';

const STATUS: Record<DoctorCheck['status'], [string, Mood | undefined]> = {
  ok: ['OK', 'good'],
  warn: ['Check', 'warn'],
  fail: ['Problem', 'bad'],
  info: ['Note', undefined],
};
const FAQ: [string, React.ReactNode][] = [
  [
    'A session says it is waiting for Claude Code',
    <>
      This page cannot start Claude Code. Open Claude Code in the project folder and run the command
      shown in the session. It picks up where it stopped, even after a restart.
    </>,
  ],
  [
    'An advisor could not finish',
    <>
      Failed steps show the reason in the transcript, with a button to try again. If too few
      advisors answer, the session stops instead of giving a verdict from half a council.
    </>,
  ],
  [
    'Why is confidence lower than the chairman claimed?',
    <>
      The app caps confidence by what the record supports: how well sources were checked, how close
      the scores are, and which disagreements stay open. The verdict lists the limits applied.
    </>,
  ],
  [
    'What leaves my computer?',
    <>
      What is sent to the model that runs a session: your brief, the memory and documents used, and
      the advisors’ answers. Research also sends requests to the web pages it reads. Examples send
      nothing.
    </>,
  ],
];
export default function Help() {
  useTitle('Help');
  const doctor = useApi<{ checks: DoctorCheck[] }>(paths.doctor);
  const meta = useApi<Meta>(paths.meta);
  return (
    <div className="page narrow stack l">
      <PageHead title="Help">
        <Link to="/welcome">How a session works</Link>
      </PageHead>
      <Section
        title="Is everything working?"
        aside={
          <Button small onClick={doctor.reload}>
            Check again
          </Button>
        }
      >
        <Load of={doctor} what="Checking">
          {(d) => (
            <ul className="rows">
              {d.checks.map((c) => (
                <li
                  key={c.id}
                  style={{
                    padding: '12px 0',
                    display: 'grid',
                    gridTemplateColumns: '84px minmax(0,1fr)',
                  }}
                >
                  <span>
                    <Tag mood={STATUS[c.status][1]}>{STATUS[c.status][0]}</Tag>
                  </span>
                  <div>
                    <b>{c.label}</b>
                    <p className="muted">{c.detail}</p>
                    {c.fix && <p>{c.fix}</p>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Load>
        {meta.data && (
          <p className="muted sm">
            Version {meta.data.version}. Your data is in <code>{meta.data.dataDir}</code>.
          </p>
        )}
      </Section>
      <Section title="Common questions">
        <dl className="stack">
          {FAQ.map(([q, a]) => (
            <div key={q}>
              <dt>
                <h3>{q}</h3>
              </dt>
              <dd className="muted measure">{a}</dd>
            </div>
          ))}
        </dl>
      </Section>
      <Section title="From Claude Code">
        <p>Start a decision, or carry on with one:</p>
        <Command text="/hustings" />
      </Section>
      <Section title="Keyboard">
        <dl className="dl keys">
          {SHORTCUTS.map(([k, v]) => (
            <div key={k} style={{ display: 'contents' }}>
              <dt>
                <kbd>{k}</kbd>
              </dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </Section>
      <p className="muted sm">
        {BRAND.name} is open source, by {BRAND.author}.{' '}
        <a href={BRAND.repository} target="_blank" rel="noreferrer noopener">
          Source and issues
        </a>
      </p>
    </div>
  );
}
