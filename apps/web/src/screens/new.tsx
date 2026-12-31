import {
  DEPTHS,
  type Budget,
  type CouncilTemplate,
  type Depth,
  type DocumentInfo,
  type Intake,
  type MemoryEntry,
  type Meta,
  type SessionConfig,
  type Stages,
} from '@hustings/core';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { api, invalidate, paths, useApi } from '../lib/api.ts';
import { useStored, useTitle } from '../lib/hooks.ts';
import { useWorkspace } from '../lib/workspace.tsx';
import { EstimateLine } from '../session/council-picker.tsx';
import { blankIntake, IntakeForm } from '../session/intake-form.tsx';
import {
  Button,
  Check,
  Choices,
  NumberField,
  SelectField,
  TextField,
  useRun,
} from '../ui/index.tsx';
import '../styles/screens.css';
import '../styles/session.css';

type Exec = 'claude-code' | 'api';
export default function NewDecision() {
  useTitle('New decision');
  const { current } = useWorkspace();
  const navigate = useNavigate();
  const meta = useApi<Meta>(paths.meta);
  const councils = useApi<CouncilTemplate[]>(paths.councils);
  const memory = useApi<MemoryEntry[]>(current ? paths.memory(current.id) : null);
  const documents = useApi<DocumentInfo[]>(current ? paths.documents(current.id) : null);
  const [question, setQuestion] = useState('');
  const [depth, setDepth] = useState<Depth>('standard');
  const [seats, setSeats] = useState(DEPTHS.standard.seats);
  const [stages, setStages] = useState<Stages>(DEPTHS.standard.stages);
  const [budget, setBudget] = useState<Budget>(DEPTHS.standard.budget);
  const [stored, setExec] = useStored('executor', 'claude-code');
  const [councilId, setCouncil] = useState('');
  const [memoryMode, setMemoryMode] = useState<'auto' | 'pick'>('auto');
  const [memoryIds, setMemoryIds] = useState<string[]>([]);
  const [documentIds, setDocumentIds] = useState<string[]>([]);
  const [gates, setGates] = useState({ intake: true, council: true });
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState('');
  const [busy, run] = useRun();
  const ready = Boolean(meta.data?.readyProviders.length);
  const executor: Exec = stored === 'api' && ready ? 'api' : 'claude-code';

  const preset = (d: Depth) => {
    setDepth(d);
    if (d === 'custom') return;
    setSeats(DEPTHS[d].seats);
    setStages(DEPTHS[d].stages);
    setBudget(DEPTHS[d].budget);
  };
  // Attached documents are read in the research stage, so it cannot be switched off.
  const reads = documentIds.length > 0;
  const running: Stages = { ...stages, research: stages.research || reads };
  const stage = (p: Partial<Stages>) => {
    setDepth('custom');
    setStages({ ...stages, ...p });
  };
  const limit = (p: Partial<Budget>) => {
    setDepth('custom');
    setBudget({ ...budget, ...p });
  };
  const start = (intake?: Intake) => {
    if (question.trim().length < 8) {
      setError('Describe the decision in a sentence or two.');
      setWriting(false);
      document.querySelector<HTMLElement>('.in.big')?.focus();
      return;
    }
    void run(async () => {
      const s = await api.createSession({
        ...(current ? { workspaceId: current.id } : {}),
        question: question.trim(),
        depth,
        executor,
        councilId: councilId || null,
        seats,
        stages: running,
        budget,
        gates,
        documentIds,
        ...(intake ? { intake } : {}),
        ...(memoryMode === 'pick' ? { memoryIds } : {}),
      });
      invalidate('/sessions');
      void navigate(`/s/${s.id}`);
    });
  };
  const estimate: Pick<SessionConfig, 'depth' | 'seats' | 'stages' | 'budget'> & {
    hasIntake: boolean;
  } = { depth, seats, stages: running, budget, hasIntake: writing };
  const toggle = (list: string[], id: string, on: boolean) =>
    on ? [...list, id] : list.filter((x) => x !== id);
  if (writing)
    return (
      <div className="page narrow stack">
        <div>
          <Button small look="quiet" onClick={() => setWriting(false)}>
            Back
          </Button>
        </div>
        <h1>Write the brief</h1>
        <p className="lede">
          Two real options and what limits you is enough. The council sees exactly this.
        </p>
        <IntakeForm
          initial={blankIntake(question)}
          submitLabel="Assemble the council"
          busy={busy}
          onSubmit={start}
        />
      </div>
    );
  return (
    <form
      className="page"
      onSubmit={(e) => {
        e.preventDefault();
        start();
      }}
    >
      <h1 style={{ marginBottom: 28 }}>What are you deciding?</h1>
      <div className="split">
        <div className="stack l">
          <TextField
            area
            big
            required
            label={<span className="sr">The decision</span>}
            value={question}
            error={error || undefined}
            onChange={(v) => {
              setQuestion(v);
              setError('');
            }}
            placeholder="Should we raise prices for existing customers, or only for new ones? We have seven months of runway and 340 accounts."
            hint="Say what the choice is, what you know, and what worries you. Leave out names you would not want sent to a model."
          />
          <Choices<Depth>
            legend="How hard should they look?"
            value={depth}
            onChange={preset}
            options={[
              {
                value: 'quick',
                label: 'Quick',
                hint: 'Three advisors. They debate only if they split. Good for choices you can undo.',
              },
              {
                value: 'standard',
                label: 'Standard',
                hint: 'Five advisors, research, blind review, debate and a red team.',
              },
              {
                value: 'deep',
                label: 'Deep',
                hint: 'Seven advisors, longer debate, and every source checked. For choices you cannot take back.',
              },
              ...(depth === 'custom'
                ? [{ value: 'custom' as const, label: 'Custom', hint: 'Your own mix, set below.' }]
                : []),
            ]}
          />
          <Choices<Exec>
            legend="Who does the thinking?"
            value={executor}
            onChange={setExec}
            options={[
              {
                value: 'claude-code',
                label: 'Claude Code',
                hint: 'You will get a command to run in Claude Code. This page follows along.',
              },
              {
                value: 'api',
                label: 'An API provider',
                hint: ready
                  ? `Runs by itself with ${meta.data?.readyProviders.join(', ')}.`
                  : 'No provider is set up yet. Add one in Settings.',
                disabled: !ready,
              },
            ]}
          />
          <details className="more">
            <summary>Council, context and limits</summary>
            <div className="stack" style={{ paddingTop: 20, gap: 28 }}>
              <SelectField
                label="Council"
                value={councilId}
                onChange={setCouncil}
                options={[
                  ['', 'Choose for me, based on the decision'],
                  ...(councils.data ?? []).map((c) => [c.id, c.name] as const),
                ]}
                hint={councils.data?.find((c) => c.id === councilId)?.purpose}
              />
              <fieldset className="stack s">
                <legend className="lab">From your workspace</legend>
                <Check
                  type="radio"
                  name="mem"
                  label="Pick relevant memory for me"
                  hint="The session shows what was used and why"
                  checked={memoryMode === 'auto'}
                  onChange={() => setMemoryMode('auto')}
                />
                <Check
                  type="radio"
                  name="mem"
                  label="Let me choose"
                  checked={memoryMode === 'pick'}
                  onChange={() => setMemoryMode('pick')}
                />
                {memoryMode === 'pick' && (
                  <div className="indent">
                    {memory.data?.length ? (
                      memory.data.map((m) => (
                        <Check
                          key={m.id}
                          label={m.title}
                          hint={m.kind.replaceAll('-', ' ')}
                          checked={memoryIds.includes(m.id)}
                          onChange={(v) => setMemoryIds(toggle(memoryIds, m.id, v))}
                        />
                      ))
                    ) : (
                      <p className="muted sm">
                        No memory yet. <Link to="/workspace">Add some</Link>.
                      </p>
                    )}
                  </div>
                )}
              </fieldset>
              {Boolean(documents.data?.length) && (
                <fieldset className="stack s">
                  <legend className="lab">Documents to read</legend>
                  {documents.data?.map((d) => (
                    <Check
                      key={d.id}
                      label={d.name}
                      checked={documentIds.includes(d.id)}
                      onChange={(v) => setDocumentIds(toggle(documentIds, d.id, v))}
                    />
                  ))}
                </fieldset>
              )}
              <fieldset className="stack s">
                <legend className="lab">Stages</legend>
                <Check
                  label="Research first"
                  hint={reads ? 'Needed to read your documents' : undefined}
                  disabled={reads}
                  checked={running.research}
                  onChange={(v) => stage({ research: v })}
                />
                <Check
                  label="Blind review"
                  checked={stages.peerReview}
                  onChange={(v) => stage({ peerReview: v })}
                />
                <Check
                  label="Red team"
                  checked={stages.redTeam}
                  onChange={(v) => stage({ redTeam: v })}
                />
                <Check
                  label="Check evidence before the verdict"
                  checked={stages.verify}
                  onChange={(v) => stage({ verify: v })}
                />
              </fieldset>
              <div className="grid3">
                <SelectField
                  label="Debate"
                  value={stages.debate}
                  onChange={(v) => stage({ debate: v })}
                  options={[
                    ['on', 'Where it matters'],
                    ['if-split', 'Only if they split'],
                    ['off', 'Never'],
                  ]}
                />
                <NumberField
                  label="Advisors"
                  min={2}
                  max={9}
                  step={1}
                  value={seats}
                  onChange={(v) => {
                    setDepth('custom');
                    setSeats(Math.min(9, Math.max(2, Math.round(v ?? 5))));
                  }}
                />
                <NumberField
                  label="Most requests"
                  min={4}
                  max={500}
                  step={1}
                  value={budget.maxRequests}
                  onChange={(v) =>
                    limit({ maxRequests: Math.min(500, Math.max(1, Math.round(v ?? 30))) })
                  }
                />
                <NumberField
                  label="Most minutes"
                  hint="Blank for no limit"
                  min={1}
                  max={600}
                  value={budget.maxMinutes}
                  onChange={(v) => limit({ maxMinutes: v })}
                />
                {executor === 'api' && (
                  <NumberField
                    label="Most spend (USD)"
                    hint="Needs prices in Settings"
                    min={0}
                    value={budget.maxCostUsd}
                    onChange={(v) => limit({ maxCostUsd: v })}
                  />
                )}
              </div>
              <fieldset className="stack s">
                <legend className="lab">Stop and ask me</legend>
                <Check
                  label="Before the council sees the brief"
                  checked={gates.intake}
                  onChange={(v) => setGates({ ...gates, intake: v })}
                />
                <Check
                  label="Before the council is seated"
                  checked={gates.council}
                  onChange={(v) => setGates({ ...gates, council: v })}
                />
              </fieldset>
            </div>
          </details>
        </div>
        <aside className="stack sticky">
          <h2>What this will take</h2>
          <EstimateLine of={estimate} />
          <Button type="submit" look="primary" busy={busy}>
            Start
          </Button>
          <Button look="quiet" onClick={() => setWriting(true)}>
            Write the brief myself
          </Button>
          <p className="muted sm">
            Saved on this computer, in {current?.name ?? 'your workspace'}.
          </p>
        </aside>
      </div>
    </form>
  );
}
