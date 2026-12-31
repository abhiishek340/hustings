import { analyses, isTerminal, type SessionAction } from '@hustings/core';
import { useState } from 'react';
import { Button, Dialog, Field, SelectField, TextField, useRun, useToast } from '../ui/index.tsx';
import { useView } from './view.ts';

export function EvidenceForm({ onClose }: { onClose: () => void }) {
  const { feed } = useView();
  const [claim, setClaim] = useState('');
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [excerpt, setExcerpt] = useState('');
  const [label, setLabel] = useState<'user-provided' | 'estimate' | 'assumption' | 'opinion'>(
    'user-provided',
  );
  const [busy, run] = useRun();
  const toast = useToast();
  const save = () =>
    run(async () => {
      await feed.act({
        type: 'add-evidence',
        claim,
        ...(title.trim() ? { sourceTitle: title } : {}),
        url,
        excerpt,
        label,
      });
      toast('Evidence added. Advisors who have not answered yet will see it.');
      onClose();
    });
  return (
    <Dialog
      title="Add evidence"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button look="primary" busy={busy} disabled={claim.trim().length < 3} onClick={save}>
            Add evidence
          </Button>
        </>
      }
    >
      <TextField
        area
        label="What it shows"
        hint="One claim, in a sentence"
        value={claim}
        onChange={setClaim}
      />
      <SelectField
        label="What kind of claim is it?"
        value={label}
        onChange={setLabel}
        options={[
          ['user-provided', 'A fact I know'],
          ['estimate', 'An estimate'],
          ['assumption', 'An assumption'],
          ['opinion', 'An opinion'],
        ]}
      />
      <TextField
        label="Where it comes from"
        value={title}
        onChange={setTitle}
        placeholder="Q3 churn report"
      />
      <TextField
        label="Link"
        hint="Optional. Recorded, not opened."
        value={url}
        onChange={setUrl}
        type="url"
      />
      <TextField
        area
        label="Quote or figures"
        hint="Optional"
        value={excerpt}
        onChange={setExcerpt}
      />
    </Dialog>
  );
}

/** One place to speak: a note to everyone, a question for one advisor, or a demand to be challenged. */
export function Composer({ to, setTo }: { to: string; setTo: (v: string) => void }) {
  const { s, readOnly, feed } = useView();
  const [text, setText] = useState('');
  const [adding, setAdding] = useState(false);
  const [busy, run] = useRun();
  if (readOnly) return null;
  const done = isTerminal(s.phase);
  const canAsk = analyses(s).length > 0 && s.phase !== 'CANCELLED';
  if (done && !canAsk) return null;
  const options: [string, string][] = [
    ...(done ? [] : [['note', 'Tell the whole council'] as [string, string]]),
    ...(canAsk
      ? [
          ['challenge', 'Ask for a challenge'] as [string, string],
          ...(s.council?.seats ?? []).map((x): [string, string] => [
            x.advisorId,
            `Ask ${s.profiles[x.advisorId]?.name ?? x.advisorId}`,
          ]),
        ]
      : []),
  ];
  const mode = options.some(([v]) => v === to) ? to : (options[0]?.[0] ?? 'note');
  const min = mode === 'challenge' ? 0 : mode === 'note' ? 1 : 3;
  const send = () =>
    run(async () => {
      const t = text.trim();
      const a: SessionAction =
        mode === 'note'
          ? { type: 'intervene', text: t }
          : mode === 'challenge'
            ? { type: 'challenge', question: t }
            : { type: 'ask', advisorId: mode, question: t };
      await feed.act(a);
      setText('');
    });
  return (
    <form
      className="composer"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <SelectField
        label={<span className="sr">Who to address</span>}
        value={mode}
        onChange={setTo}
        options={options}
      />
      <Field label={<span className="sr">Message</span>}>
        {(p) => (
          <textarea
            {...p}
            data-composer=""
            className="in"
            rows={2}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              mode === 'note'
                ? 'A fact, a correction, a limit they missed'
                : mode === 'challenge'
                  ? 'Optional: what to attack'
                  : 'Your question'
            }
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && text.trim().length >= min) {
                e.preventDefault();
                void send();
              }
            }}
          />
        )}
      </Field>
      <div className="row apart">
        {done ? (
          <span className="muted sm">The verdict will not change. Branch to redo it.</span>
        ) : (
          <Button small look="quiet" onClick={() => setAdding(true)}>
            Add evidence
          </Button>
        )}
        <Button type="submit" small look="primary" busy={busy} disabled={text.trim().length < min}>
          Send
        </Button>
      </div>
      {adding && <EvidenceForm onClose={() => setAdding(false)} />}
    </form>
  );
}
