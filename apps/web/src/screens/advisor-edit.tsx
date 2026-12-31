import {
  AdvisorProfile,
  DOMAINS,
  EMBLEMS,
  TONES,
  type AdvisorSource,
  type Domain,
} from '@hustings/core';
import { useId, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Emblem } from '../art/emblems.tsx';
import { Portrait } from '../art/portrait.tsx';
import { api, invalidate, paths, useApi } from '../lib/api.ts';
import { cap, slugify, today } from '../lib/format.ts';
import { useTitle } from '../lib/hooks.ts';
import {
  Button,
  Check,
  LinesField,
  Load,
  NumberField,
  PageHead,
  Section,
  SelectField,
  TextField,
  useDraft,
  useRun,
  useToast,
} from '../ui/index.tsx';
import '../styles/screens.css';
import '../styles/session.css';

const blank = (): AdvisorProfile => ({
  id: '',
  version: 1,
  kind: 'custom',
  name: '',
  inspiredBy: null,
  title: '',
  domains: ['strategy'],
  summary: '',
  principles: [],
  mentalModels: [],
  heuristics: [],
  diagnosticQuestions: [],
  preferredEvidence: [],
  riskTolerance: 'moderate',
  timeHorizon: 'quarters',
  limitations: [],
  blindSpots: [],
  defaultAssumptions: [],
  disagreements: [],
  useWhen: [],
  avoidWhen: [],
  stance: 'analyst',
  sources: [],
  visual: { emblem: 'compass', tone: 'copper', monogram: 'A' },
  lastReviewed: today(),
  testScenarios: [{ decision: '', shouldRaise: [] }],
  enabled: true,
});
/** "Name: explanation" per line keeps paired lists editable as plain text. */
const pairs = (xs: string[]) =>
  xs.map((x) => {
    const i = x.indexOf(':');
    return i < 0 ? [x, ''] : [x.slice(0, i).trim(), x.slice(i + 1).trim()];
  }) as [string, string][];
const NAMES: Record<string, string> = {
  id: 'Short name',
  name: 'Name',
  title: 'Title',
  summary: 'Summary',
  principles: 'Principles',
  mentalModels: 'Mental models',
  heuristics: 'Rules of thumb',
  diagnosticQuestions: 'Questions',
  preferredEvidence: 'Evidence they trust',
  limitations: 'Limitations',
  blindSpots: 'Blind spots',
  defaultAssumptions: 'Default assumptions',
  disagreements: 'Who they clash with',
  useWhen: 'Seat them when',
  avoidWhen: 'Leave them out when',
  testScenarios: 'Test',
  sources: 'Sources',
  domains: 'Fields',
  visual: 'Appearance',
  inspiredBy: 'Whose work',
};

function Editor({ initial, isNew }: { initial: AdvisorProfile; isNew: boolean }) {
  const [d, patch, replace] = useDraft<AdvisorProfile>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [imported, setImported] = useState(0);
  const [busy, run] = useRun();
  const toast = useToast();
  const navigate = useNavigate();
  const group = useId();
  useTitle(isNew ? 'Add an advisor' : `Edit ${initial.name}`);
  const err = (k: string) => errors[k];
  const importFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const r = AdvisorProfile.safeParse(JSON.parse(await f.text()));
      if (!r.success)
        return toast(
          `This file is not a valid advisor. ${r.error.issues
            .slice(0, 2)
            .map((i) => `${i.path.join('.') || 'file'}: ${i.message}`)
            .join('. ')}`,
          true,
        );
      // An imported advisor is yours: only shipped ones can be restored to an original.
      replace(isNew && r.data.kind === 'archetype' ? { ...r.data, kind: 'custom' } : r.data);
      setErrors({});
      setImported((n) => n + 1);
      toast(`Read ${r.data.name}. Check it, then save.`);
    } catch {
      toast('This file is not JSON. Export an advisor to see the expected format.', true);
    }
  };
  const save = () => {
    const made = {
      ...d,
      id: isNew ? d.id || slugify(d.name) : d.id,
      visual: { ...d.visual, monogram: d.visual.monogram.toUpperCase() },
      lastReviewed: today(),
    };
    const r = AdvisorProfile.safeParse(made);
    if (!r.success) {
      const e: Record<string, string> = {};
      for (const i of r.error.issues) {
        const key = String(i.path[0] ?? (/source/.test(i.message) ? 'sources' : 'inspiredBy'));
        const n = typeof i.path[1] === 'number' ? `Line ${i.path[1] + 1}: ` : '';
        e[key] ??=
          i.code === 'too_small' && i.path.length === 1
            ? typeof i.minimum === 'number' && i.minimum > 1
              ? `Needs at least ${i.minimum}`
              : 'Fill this in'
            : `${n}${i.code === 'too_small' ? 'is missing its explanation' : i.message}`;
      }
      setErrors(e);
      requestAnimationFrame(() =>
        document.querySelector<HTMLElement>('[aria-invalid=true]')?.focus(),
      );
      return;
    }
    void run(async () => {
      const saved = isNew ? await api.createAdvisor(r.data) : await api.saveAdvisor(r.data);
      invalidate('/advisors');
      toast(isNew ? `${saved.name} can now be seated.` : `Saved as version ${saved.version}.`);
      void navigate(`/advisors/${saved.id}`);
    });
  };
  const setSource = (i: number, p: Partial<AdvisorSource>) =>
    patch({ sources: d.sources.map((s, j) => (j === i ? { ...s, ...p } : s)) });
  const lines = (
    k:
      | 'heuristics'
      | 'diagnosticQuestions'
      | 'preferredEvidence'
      | 'limitations'
      | 'blindSpots'
      | 'defaultAssumptions'
      | 'useWhen'
      | 'avoidWhen',
    hint?: string,
  ) => (
    <LinesField
      key={k + imported}
      label={NAMES[k]}
      hint={hint ?? 'One per line'}
      value={d[k]}
      error={err(k)}
      onChange={(v) => patch({ [k]: v })}
    />
  );
  const test = d.testScenarios[0] ?? { decision: '', shouldRaise: [] };
  return (
    <form
      className="page narrow"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <PageHead
        title={isNew ? 'Add an advisor' : `Edit ${initial.name}`}
        actions={
          isNew && (
            <label className="btn">
              Import a file
              <input
                className="sr"
                type="file"
                accept="application/json,.json"
                onChange={(e) => {
                  void importFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
          )
        }
      >
        {isNew
          ? 'A good advisor has a point of view, knows where it fails, and disagrees with someone.'
          : 'Saving makes a new version. Past sessions keep the version they used.'}
      </PageHead>
      <div className="stack l">
        <Section title="Who they are">
          <div className="grid2">
            <TextField
              label="Name"
              value={d.name}
              error={err('name')}
              onChange={(v) => patch({ name: v })}
              maxLength={80}
            />
            <TextField
              label="Title"
              value={d.title}
              error={err('title')}
              onChange={(v) => patch({ title: v })}
              placeholder="Argues for the smallest reversible step"
              maxLength={120}
            />
          </div>
          {isNew && (
            <TextField
              label="Short name for files and commands"
              hint={`Lower case with hyphens. Leave blank to use ${slugify(d.name) || 'the name'}.`}
              value={d.id}
              error={err('id')}
              onChange={(v) => patch({ id: v })}
            />
          )}
          <TextField
            area
            label="Summary"
            value={d.summary}
            error={err('summary')}
            onChange={(v) => patch({ summary: v })}
          />
          <SelectField
            label="Is this based on a real person’s published work?"
            value={d.kind === 'inspired' ? 'yes' : 'no'}
            onChange={(v) =>
              patch(
                v === 'yes'
                  ? { kind: 'inspired' }
                  : {
                      kind: initial.kind === 'archetype' ? 'archetype' : 'custom',
                      inspiredBy: null,
                    },
              )
            }
            options={[
              ['no', 'No'],
              ['yes', 'Yes'],
            ]}
          />
          {d.kind === 'inspired' && (
            <TextField
              label="Whose work"
              hint="Needs at least one primary source and one principle taken from it. The advisor is always labelled as a simulation."
              value={d.inspiredBy ?? ''}
              error={err('inspiredBy')}
              onChange={(v) => patch({ inspiredBy: v || null })}
            />
          )}
          <fieldset>
            <legend className="lab">Fields (one to five)</legend>
            {err('domains') && (
              <p className="err" role="alert">
                {err('domains')}
              </p>
            )}
            <div className="domains">
              {(Object.entries(DOMAINS) as [Domain, string][]).map(([k, l]) => (
                <Check
                  key={k}
                  label={l}
                  checked={d.domains.includes(k)}
                  disabled={!d.domains.includes(k) && d.domains.length >= 5}
                  onChange={(v) =>
                    patch({ domains: v ? [...d.domains, k] : d.domains.filter((x) => x !== k) })
                  }
                />
              ))}
            </div>
          </fieldset>
          <div className="grid2">
            <SelectField
              label="Role in a council"
              value={d.stance}
              onChange={(v) => patch({ stance: v })}
              options={[
                ['builder', 'Builder'],
                ['operator', 'Operator'],
                ['analyst', 'Analyst'],
                ['advocate', 'Advocate'],
                ['skeptic', 'Skeptic'],
                ['dissent', 'Argues the other side'],
              ]}
            />
            <SelectField
              label="Risk tolerance"
              value={d.riskTolerance}
              onChange={(v) => patch({ riskTolerance: v })}
              options={(['very-low', 'low', 'moderate', 'high', 'very-high'] as const).map(
                (x) => [x, cap(x)] as const,
              )}
            />
            <SelectField
              label="Thinks in"
              value={d.timeHorizon}
              onChange={(v) => patch({ timeHorizon: v })}
              options={(['weeks', 'quarters', 'years', 'decades'] as const).map(
                (x) => [x, cap(x)] as const,
              )}
            />
          </div>
        </Section>
        <Section title="Sources" aside="Needed only for principles you take from someone’s work">
          <ul className="stack">
            {d.sources.map((s, i) => (
              <li key={s.id} className="formbox">
                <div className="grid2">
                  <TextField
                    label={`${s.id} title`}
                    value={s.title}
                    onChange={(v) => setSource(i, { title: v })}
                  />
                  <TextField
                    label="Author"
                    value={s.author}
                    onChange={(v) => setSource(i, { author: v })}
                  />
                  <SelectField
                    label="Type"
                    value={s.kind}
                    onChange={(v) => setSource(i, { kind: v })}
                    options={(
                      [
                        'book',
                        'essay',
                        'letter',
                        'talk',
                        'interview',
                        'paper',
                        'documentation',
                        'user-notes',
                      ] as const
                    ).map((k) => [k, cap(k)] as const)}
                  />
                  <NumberField
                    label="Year"
                    value={s.year}
                    step={1}
                    onChange={(v) => setSource(i, { year: v })}
                  />
                </div>
                <TextField
                  label="Link"
                  type="url"
                  value={s.url ?? ''}
                  onChange={(v) =>
                    setSource(i, { url: v || null, verification: 'user-provided', checkedOn: null })
                  }
                />
                <div className="row apart">
                  <Check
                    label="Primary source"
                    hint="Written or said by the person"
                    checked={s.primary}
                    onChange={(v) => setSource(i, { primary: v })}
                  />
                  <Button
                    small
                    look="quiet"
                    onClick={() =>
                      patch({
                        sources: d.sources.filter((_, j) => j !== i),
                        principles: d.principles.map((p) => {
                          const ids = p.sourceIds.filter((x) => x !== s.id);
                          return {
                            ...p,
                            sourceIds: ids,
                            basis: ids.length ? p.basis : 'interpretation',
                          };
                        }),
                      })
                    }
                  >
                    Remove {s.id}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
          {err('sources') && (
            <p className="err" role="alert">
              {err('sources')}
            </p>
          )}
          <div>
            <Button
              small
              disabled={d.sources.length >= 12}
              onClick={() => {
                let n = 1;
                while (d.sources.some((s) => s.id === `S${n}`)) n++;
                patch({
                  sources: [
                    ...d.sources,
                    {
                      id: `S${n}`,
                      title: '',
                      author: d.inspiredBy ?? '',
                      kind: 'book',
                      year: null,
                      url: null,
                      primary: true,
                      verification: 'user-provided',
                      checkedOn: null,
                    },
                  ],
                });
              }}
            >
              Add a source
            </Button>
          </div>
        </Section>
        <Section title="What they hold to" aside="Three to ten">
          {err('principles') && (
            <p className="err" role="alert">
              {err('principles')}
            </p>
          )}
          <ul className="stack">
            {d.principles.map((p, i) => (
              <li
                key={i}
                className="setrow"
                style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(130px,220px) auto' }}
              >
                <TextField
                  label={`Principle ${i + 1}`}
                  value={p.text}
                  onChange={(v) =>
                    patch({
                      principles: d.principles.map((x, j) => (j === i ? { ...x, text: v } : x)),
                    })
                  }
                />
                <SelectField
                  label="Comes from"
                  value={p.sourceIds[0] ?? ''}
                  onChange={(v) =>
                    patch({
                      principles: d.principles.map((x, j) =>
                        j === i
                          ? {
                              ...x,
                              basis: v ? 'sourced' : 'interpretation',
                              sourceIds: v
                                ? [v, ...x.sourceIds.slice(1).filter((y) => y !== v)]
                                : [],
                            }
                          : x,
                      ),
                    })
                  }
                  options={[
                    ['', 'My reading'],
                    ...d.sources.map((s) => [s.id, `${s.id} ${s.title}`] as const),
                  ]}
                />
                <Button
                  small
                  look="quiet"
                  aria-label={`Remove principle ${i + 1}`}
                  onClick={() => patch({ principles: d.principles.filter((_, j) => j !== i) })}
                >
                  Remove
                </Button>
              </li>
            ))}
          </ul>
          <div>
            <Button
              small
              disabled={d.principles.length >= 10}
              onClick={() =>
                patch({
                  principles: [
                    ...d.principles,
                    { text: '', basis: 'interpretation', sourceIds: [] },
                  ],
                })
              }
            >
              Add a principle
            </Button>
          </div>
        </Section>
        <Section title="How they think">
          <LinesField
            key={`mm${imported}`}
            label={NAMES['mentalModels']}
            hint="Two to eight, one per line, as Name: how it is used"
            value={d.mentalModels.map((m) => `${m.name}: ${m.use}`)}
            error={err('mentalModels')}
            onChange={(v) =>
              patch({ mentalModels: pairs(v).map(([name, use]) => ({ name, use })) })
            }
          />
          <div className="grid2">
            {lines('heuristics', 'At least three, one per line')}
            {lines('diagnosticQuestions', 'At least three, one per line')}
            {lines('preferredEvidence')}
            {lines('defaultAssumptions')}
          </div>
        </Section>
        <Section title="Where they fail">
          <div className="grid2">
            {lines('limitations')}
            {lines('blindSpots')}
            {lines('useWhen')}
            {lines('avoidWhen')}
          </div>
          <LinesField
            key={`dg${imported}`}
            label={NAMES['disagreements']}
            hint="One per line, as Advisor: what about"
            value={d.disagreements.map((x) => `${x.with}: ${x.about}`)}
            error={err('disagreements')}
            onChange={(v) =>
              patch({ disagreements: pairs(v).map(([w, about]) => ({ with: w, about })) })
            }
          />
        </Section>
        <Section title="A test" aside="A decision they should have something to say about">
          <TextField
            area
            label="Decision"
            value={test.decision}
            error={err('testScenarios')}
            onChange={(v) =>
              patch({ testScenarios: [{ ...test, decision: v }, ...d.testScenarios.slice(1)] })
            }
          />
          <LinesField
            key={`ts${imported}`}
            label="What they should raise"
            value={test.shouldRaise}
            onChange={(v) =>
              patch({ testScenarios: [{ ...test, shouldRaise: v }, ...d.testScenarios.slice(1)] })
            }
          />
        </Section>
        <Section title="Appearance">
          <div className="row" style={{ alignItems: 'start', gap: 28, flexWrap: 'nowrap' }}>
            <Portrait advisor={{ ...d, id: d.id || slugify(d.name) || 'new' }} size={104} />
            <div className="stack">
              <fieldset>
                <legend className="lab">Emblem</legend>
                <div className="emblems">
                  {EMBLEMS.map((e) => (
                    <label key={e}>
                      <input
                        type="radio"
                        name={group}
                        checked={d.visual.emblem === e}
                        onChange={() => patch({ visual: { ...d.visual, emblem: e } })}
                        aria-label={e}
                      />
                      <Emblem name={e} size={26} />
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="grid2">
                <SelectField
                  label="Colour"
                  value={d.visual.tone}
                  onChange={(v) => patch({ visual: { ...d.visual, tone: v } })}
                  options={TONES.map((t) => [t, cap(t)] as const)}
                />
                <TextField
                  label="Initials"
                  hint="One to three letters"
                  maxLength={3}
                  value={d.visual.monogram}
                  error={err('visual')}
                  onChange={(v) => patch({ visual: { ...d.visual, monogram: v.toUpperCase() } })}
                />
              </div>
            </div>
          </div>
        </Section>
        {Object.keys(errors).length > 0 && (
          <div className="note bad" role="alert">
            <b>Not saved yet.</b> Check:{' '}
            {Object.entries(errors)
              .map(([k, v]) => `${NAMES[k] ?? k} (${v.charAt(0).toLowerCase() + v.slice(1)})`)
              .join('; ')}
            .
          </div>
        )}
        <div className="row">
          <Button type="submit" look="primary" busy={busy}>
            {isNew ? 'Add advisor' : 'Save new version'}
          </Button>
          <Link className="btn quiet" to={isNew ? '/advisors' : `/advisors/${d.id}`}>
            Cancel
          </Link>
        </div>
      </div>
    </form>
  );
}

export default function AdvisorEdit() {
  const { id } = useParams();
  const all = useApi<AdvisorProfile[]>(id ? paths.advisors : null);
  if (!id) return <Editor initial={blank()} isNew />;
  return (
    <Load of={all}>
      {(list) => {
        const a = list.find((x) => x.id === id);
        return a ? <Editor initial={a} isNew={false} /> : <p className="page">No such advisor.</p>;
      }}
    </Load>
  );
}
