import { OutcomeHypothesis, type SessionState } from '@hustings/core';
import { useState } from 'react';
import { api, invalidate } from '../lib/api.ts';
import { today } from '../lib/format.ts';
import {
  Button,
  Check,
  Dialog,
  NumberField,
  SelectField,
  TextField,
  useDraft,
  useRun,
  useToast,
} from '../ui/index.tsx';

/** What you decided and what you expect, written down before the result can colour it. */
export function OutcomeForm({
  s,
  onClose,
  onSaved,
}: {
  s: SessionState;
  onClose: () => void;
  onSaved: () => void;
}) {
  const v = s.verdict;
  const picked = s.intake?.options.find((o) => o.id === v?.optionId)?.label;
  const [d, patch] = useDraft<OutcomeHypothesis>({
    actualDecision: picked ?? '',
    followedRecommendation: 'yes',
    expectedOutcome: s.intake?.desiredOutcome ?? '',
    metric: v?.successMetrics[0]?.metric ?? '',
    unit: '',
    baseline: null,
    target: null,
    higherIsBetter: true,
    forecast: null,
    reviewDate: today(v?.reviewInDays ?? 90),
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, run] = useRun();
  const toast = useToast();
  const save = () => {
    const r = OutcomeHypothesis.safeParse(d);
    if (!r.success)
      return setErrors(
        Object.fromEntries(
          r.error.issues.map((i) => [
            String(i.path[0]),
            i.code === 'too_small' ? 'Fill this in' : i.message,
          ]),
        ),
      );
    void run(async () => {
      await api.recordOutcome(s.id, r.data);
      invalidate('/outcomes', '/sessions');
      toast('Recorded. It will come up for review on the date you chose.');
      onSaved();
      onClose();
    });
  };
  return (
    <Dialog
      title="Record what you decided"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button look="primary" busy={busy} onClick={save}>
            Record decision
          </Button>
        </>
      }
    >
      <p className="muted">
        This is saved once and cannot be rewritten later. That is what makes the review honest.
      </p>
      <TextField
        area
        label="What did you decide?"
        value={d.actualDecision}
        error={errors['actualDecision']}
        onChange={(x) => patch({ actualDecision: x })}
      />
      <SelectField
        label="Did you follow the recommendation?"
        value={d.followedRecommendation}
        onChange={(x) => patch({ followedRecommendation: x })}
        options={[
          ['yes', 'Yes'],
          ['partly', 'Partly'],
          ['no', 'No'],
        ]}
      />
      <TextField
        area
        label="What do you expect to happen?"
        value={d.expectedOutcome}
        error={errors['expectedOutcome']}
        onChange={(x) => patch({ expectedOutcome: x })}
      />
      <div className="grid2">
        <TextField
          label="Measured by"
          value={d.metric}
          error={errors['metric']}
          onChange={(x) => patch({ metric: x })}
          placeholder="Monthly churn"
        />
        <TextField
          label="Unit"
          value={d.unit}
          onChange={(x) => patch({ unit: x })}
          placeholder="%"
        />
        <NumberField label="Today" value={d.baseline} onChange={(x) => patch({ baseline: x })} />
        <NumberField label="Target" value={d.target} onChange={(x) => patch({ target: x })} />
      </div>
      <Check
        label="Higher is better"
        checked={d.higherIsBetter}
        onChange={(x) => patch({ higherIsBetter: x })}
      />
      <div className="grid2">
        <NumberField
          label="How likely are you to hit the target? (%)"
          hint="Your own estimate. Optional, but it is how you learn your calibration."
          min={0}
          max={100}
          scale={100}
          value={d.forecast}
          error={errors['forecast'] && 'Use a number from 0 to 100'}
          onChange={(x) => patch({ forecast: x })}
        />
        <TextField
          label="Review on"
          type="date"
          min={today(1)}
          value={d.reviewDate}
          error={errors['reviewDate']}
          onChange={(x) => patch({ reviewDate: x })}
        />
      </div>
    </Dialog>
  );
}
