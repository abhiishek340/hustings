import type { Meta, SessionSummary } from '@hustings/core';
import { Link } from 'react-router';
import { Faces } from '../art/faces.tsx';
import { paths, useApi } from '../lib/api.ts';
import { useTitle } from '../lib/hooks.ts';
import { Command, Section } from '../ui/index.tsx';
import '../styles/screens.css';

const STEPS: [string, string][] = [
  [
    'Your decision is written down',
    'Options, limits, what you do not know. You correct it before anyone answers.',
  ],
  [
    'Advisors answer alone',
    'None of them sees another answer, and none is told which way you lean.',
  ],
  ['They grade each other blind', 'Answers are lettered and shuffled, so nobody defers to a name.'],
  [
    'They argue only where it matters',
    'A debate happens when the disagreement could change the choice. It stops when nothing new is said.',
  ],
  [
    'Someone attacks the favourite',
    'What breaks it, what it depends on, what would tell you early.',
  ],
  [
    'The chairman decides',
    'A recommendation, the strongest case against it, and a 90-day plan. Scores are computed by code, not by a model.',
  ],
];

export default function Welcome() {
  useTitle('How it works');
  const meta = useApi<Meta>(paths.meta);
  const sessions = useApi<SessionSummary[]>(paths.sessions());
  const example = sessions.data?.find((x) => x.isExample);
  const ready = meta.data?.readyProviders ?? [];
  return (
    <div className="page narrow stack l">
      <header className="stack">
        <Faces />
        <h1>A house assembly, held at your table</h1>
        <p className="lede">
          The word hustings comes from the Old Norse hús-þing: a meeting a leader called with their
          own advisors. This is one for your decisions. Every record is stored on this computer. The
          question itself goes to the model you choose.
        </p>
      </header>
      <Section title="What happens">
        <ol className="steps">
          {STEPS.map(([t, d]) => (
            <li key={t}>
              <h3>{t}</h3>
              <p className="muted">{d}</p>
            </li>
          ))}
        </ol>
      </Section>
      <Section title="Three ways to run it">
        <div className="modes">
          <div>
            <h3>With Claude Code</h3>
            <p>
              Uses the Claude plan you already have. Claude Code does the thinking; this page shows
              it. Start here with New decision, or in Claude Code:
            </p>
            <Command text="/hustings" />
          </div>
          <div>
            <h3>With an API key</h3>
            <p>
              {ready.length ? (
                <>Ready with {ready.join(', ')}. Choose it when you start a decision.</>
              ) : (
                <>
                  Runs by itself, with Anthropic, OpenAI, Gemini, OpenRouter or a local model. You
                  pay the provider directly. <Link to="/settings">Set up a provider</Link>.
                </>
              )}
            </p>
          </div>
          <div>
            <h3>Just look</h3>
            <p>
              Recorded examples need no key and call no model.
              {example && (
                <>
                  {' '}
                  <Link to={`/s/${example.id}?replay=1`}>Watch “{example.title}”</Link>.
                </>
              )}
            </p>
          </div>
        </div>
      </Section>
      <Section title="What it is not">
        <p className="measure">
          Advisors are simulations. Some draw on the published work of real people, who are not
          involved. Several simulated advisors agreeing is weak evidence, so the app says when they
          do. Nothing here is legal, financial or medical advice.
        </p>
      </Section>
      <div className="row">
        <Link className="btn primary" to="/new">
          New decision
        </Link>
      </div>
    </div>
  );
}
