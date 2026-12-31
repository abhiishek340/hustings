import { Intake, type Option } from '@hustings/core';
import { useState } from 'react';
import { letter } from '../lib/format.ts';
import { Button, Check, LinesField, SelectField, TextField, useDraft } from '../ui/index.tsx';

export const LEVELS = [
  ['low', 'Low'],
  ['medium', 'Medium'],
  ['high', 'High'],
] as const;
const REVERSIBLE = [
  ['reversible', 'Easy to undo'],
  ['partly-reversible', 'Costly to undo'],
  ['irreversible', 'Cannot be undone'],
] as const;
const NATURES = [
  ['strategic', 'Strategic'],
  ['operational', 'Operational'],
  ['technical', 'Technical'],
  ['financial', 'Financial'],
  ['people', 'People'],
  ['personal', 'Personal'],
] as const;

export const blankIntake = (statement: string): Intake =>
  Intake.parse({
    statement: statement.trim().slice(0, 600) || 'Decision',
    reversibility: 'partly-reversible',
    stakes: 'medium',
    nature: 'strategic',
    options: [
      { id: 'option-1', label: 'First option' },
      { id: 'option-2', label: 'Second option' },
    ],
  });

const nextId = (used: readonly { id: string }[], prefix: string) => {
  let n = used.length + 1;
  while (used.some((x) => x.id === `${prefix}-${n}`)) n++;
  return `${prefix}-${n}`;
};

/** Review what the council will be told. Everything here can be changed before anyone answers. */
export function IntakeForm({
  initial,
  submitLabel,
  busy,
  onSubmit,
}: {
  initial: Intake;
  submitLabel: string;
  busy?: boolean;
  onSubmit: (i: Intake) => void;
}) {
  const [d, patch] = useDraft<Intake>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const setOption = (i: number, o: Partial<Option>) =>
    patch({ options: d.options.map((x, j) => (j === i ? { ...x, ...o } : x)) });
  const submit = () => {
    const r = Intake.safeParse(d);
    if (r.success) {
      setErrors({});
      onSubmit(r.data);
      return;
    }
    const e: Record<string, string> = {};
    for (const i of r.error.issues)
      e[i.path.join('.')] ??= i.path.at(-1) === 'label' ? 'Give this option a name' : i.message;
    setErrors(e);
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>('[aria-invalid=true]')?.focus(),
    );
  };
  return (
    <form
      className="stack l"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {d.clarifyingQuestions.length > 0 && (
        <section className="stack">
          <div className="section-head">
            <h2>Questions worth answering</h2>
            <span className="muted sm">
              Leave one blank and the council uses the stated assumption, and says so.
            </span>
          </div>
          {d.clarifyingQuestions.map((q, i) => (
            <TextField
              key={q.id}
              area
              label={q.question}
              hint={
                <>
                  {q.why} If blank: {q.fallbackAssumption}
                </>
              }
              value={q.answer ?? ''}
              onChange={(v) =>
                patch({
                  clarifyingQuestions: d.clarifyingQuestions.map((x, j) =>
                    j === i ? { ...x, answer: v.trim() ? v : null } : x,
                  ),
                })
              }
            />
          ))}
        </section>
      )}
      <section className="stack">
        <div className="section-head">
          <h2>The decision</h2>
        </div>
        <TextField
          area
          label="In one sentence"
          value={d.statement}
          error={errors['statement']}
          onChange={(v) => patch({ statement: v })}
        />
        <TextField
          area
          label="Situation"
          hint="What a newcomer needs to know"
          value={d.situation}
          onChange={(v) => patch({ situation: v })}
        />
        <TextField
          area
          label="What a good outcome looks like"
          value={d.desiredOutcome}
          onChange={(v) => patch({ desiredOutcome: v })}
        />
      </section>
      <section className="stack">
        <div className="section-head">
          <h2>Options</h2>
          <span className="muted sm">
            Two to six. Include doing nothing if it is a real choice.
          </span>
        </div>
        <ol className="stack">
          {d.options.map((o, i) => (
            <li key={o.id} className="optedit">
              <i>{letter(i)}</i>
              <div className="grid2">
                <TextField
                  label={`Option ${letter(i)}`}
                  value={o.label}
                  maxLength={140}
                  error={errors[`options.${i}.label`]}
                  onChange={(v) => setOption(i, { label: v })}
                />
                <TextField
                  label="What it involves"
                  value={o.description}
                  onChange={(v) => setOption(i, { description: v })}
                />
              </div>
              <Button
                small
                look="quiet"
                disabled={d.options.length <= 2}
                aria-label={`Remove option ${letter(i)}`}
                onClick={() =>
                  patch({
                    options: d.options.filter((_, j) => j !== i),
                    ...(d.currentPreference === o.id ? { currentPreference: null } : {}),
                  })
                }
              >
                Remove
              </Button>
            </li>
          ))}
        </ol>
        <div>
          <Button
            small
            disabled={d.options.length >= 6}
            onClick={() =>
              patch({
                options: [
                  ...d.options,
                  { id: nextId(d.options, 'option'), label: '', description: '' },
                ],
              })
            }
          >
            Add an option
          </Button>
        </div>
        <SelectField
          label="Which way are you leaning?"
          hint="Kept from the advisors until they have each answered, so it does not sway them."
          value={d.currentPreference ?? ''}
          onChange={(v) => patch({ currentPreference: v || null })}
          options={[
            ['', 'No preference, or keep it to myself'],
            ...d.options.map((o, i) => [o.id, `${letter(i)}. ${o.label}`] as const),
          ]}
        />
      </section>
      <section className="stack">
        <div className="section-head">
          <h2>Limits</h2>
        </div>
        <ul className="stack s">
          {d.constraints.map((c, i) => (
            <li key={c.id} className="conedit">
              <TextField
                label={`Constraint ${i + 1}`}
                value={c.text}
                error={errors[`constraints.${i}.text`]}
                onChange={(v) =>
                  patch({
                    constraints: d.constraints.map((x, j) => (j === i ? { ...x, text: v } : x)),
                  })
                }
              />
              <Check
                label="Hard limit"
                hint="Rules an option out"
                checked={c.hard}
                onChange={(v) =>
                  patch({
                    constraints: d.constraints.map((x, j) => (j === i ? { ...x, hard: v } : x)),
                  })
                }
              />
              <Button
                small
                look="quiet"
                aria-label={`Remove constraint ${i + 1}`}
                onClick={() => patch({ constraints: d.constraints.filter((_, j) => j !== i) })}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
        <div>
          <Button
            small
            disabled={d.constraints.length >= 12}
            onClick={() =>
              patch({
                constraints: [
                  ...d.constraints,
                  { id: nextId(d.constraints, 'limit'), text: '', hard: false },
                ],
              })
            }
          >
            Add a constraint
          </Button>
        </div>
        <div className="grid2">
          <TextField
            label="Budget"
            value={d.budget ?? ''}
            onChange={(v) => patch({ budget: v || null })}
          />
          <TextField
            label="Timeline"
            value={d.timeline ?? ''}
            onChange={(v) => patch({ timeline: v || null })}
          />
        </div>
        <div className="grid2">
          <SelectField
            label="Stakes"
            value={d.stakes}
            onChange={(v) => patch({ stakes: v })}
            options={LEVELS}
          />
          <SelectField
            label="Can it be undone?"
            value={d.reversibility}
            onChange={(v) => patch({ reversibility: v })}
            options={REVERSIBLE}
          />
          <SelectField
            label="Your appetite for risk"
            value={d.riskTolerance}
            onChange={(v) => patch({ riskTolerance: v })}
            options={LEVELS}
          />
          <SelectField
            label="Kind of decision"
            value={d.nature}
            onChange={(v) => patch({ nature: v })}
            options={NATURES}
          />
        </div>
      </section>
      <details className="more">
        <summary>Assumptions, people, resources and measures</summary>
        <div className="grid2" style={{ paddingTop: 16 }}>
          <LinesField
            label="Assumptions you are making"
            value={d.assumptions}
            onChange={(v) => patch({ assumptions: v })}
          />
          <LinesField
            label="What you do not know yet"
            value={d.missingInformation}
            onChange={(v) => patch({ missingInformation: v })}
          />
          <LinesField
            label="Who is affected"
            value={d.stakeholders}
            onChange={(v) => patch({ stakeholders: v })}
          />
          <LinesField
            label="What you have to work with"
            value={d.resources}
            onChange={(v) => patch({ resources: v })}
          />
          <LinesField
            label="How you will measure success"
            value={d.successMetrics}
            onChange={(v) => patch({ successMetrics: v })}
          />
        </div>
      </details>
      <div className="row">
        <Button type="submit" look="primary" busy={busy ?? false}>
          {submitLabel}
        </Button>
        {Object.keys(errors).length > 0 && (
          <span className="err" role="alert">
            Fix the marked fields first.
          </span>
        )}
      </div>
    </form>
  );
}
