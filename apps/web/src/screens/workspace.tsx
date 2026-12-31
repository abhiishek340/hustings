import { MemoryInput, MemoryKind, type DocumentInfo, type MemoryEntry } from '@hustings/core';
import { useDeferredValue, useState } from 'react';
import { Link } from 'react-router';
import type { z } from 'zod';
import { api, invalidate, paths, useApi } from '../lib/api.ts';
import { bytes, cap, date } from '../lib/format.ts';
import { useTitle } from '../lib/hooks.ts';
import { useWorkspace } from '../lib/workspace.tsx';
import {
  Button,
  Confirm,
  Dialog,
  Empty,
  Load,
  PageHead,
  Section,
  SelectField,
  Tag,
  TextField,
  useDraft,
  useRun,
  useToast,
} from '../ui/index.tsx';
import '../styles/screens.css';

type Kind = z.infer<typeof MemoryKind>;
const KINDS = MemoryKind.options.map((k) => [k, cap(k)] as const);

function MemoryForm({
  ws,
  entry,
  onClose,
}: {
  ws: string;
  entry: MemoryEntry | null;
  onClose: () => void;
}) {
  const [d, patch] = useDraft<{ kind: Kind; title: string; body: string }>({
    kind: entry?.kind ?? 'company',
    title: entry?.title ?? '',
    body: entry?.body ?? '',
  });
  const [busy, run] = useRun();
  const ok = MemoryInput.safeParse(d).success;
  return (
    <Dialog
      title={entry ? 'Edit memory' : 'Add to memory'}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            look="primary"
            busy={busy}
            disabled={!ok}
            onClick={() =>
              run(async () => {
                await (entry ? api.saveMemory(entry.id, d) : api.addMemory(ws, d));
                invalidate('/workspaces/');
                onClose();
              })
            }
          >
            Save
          </Button>
        </>
      }
    >
      <SelectField
        label="About"
        value={d.kind}
        onChange={(v) => patch({ kind: v })}
        options={KINDS}
      />
      <TextField
        label="Title"
        value={d.title}
        onChange={(v) => patch({ title: v })}
        maxLength={160}
      />
      <TextField
        area
        label="What the council should know"
        value={d.body}
        onChange={(v) => patch({ body: v })}
      />
    </Dialog>
  );
}

const toBase64 = async (f: File): Promise<string> => {
  const url = await new Promise<string>((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => no(new Error(`${f.name} could not be read.`));
    r.readAsDataURL(f);
  });
  return url.slice(url.indexOf(',') + 1);
};

export default function WorkspacePage() {
  useTitle('Workspace');
  const { current } = useWorkspace();
  const ws = current?.id ?? '';
  const [q, setQ] = useState('');
  const search = useDeferredValue(q.trim());
  const memory = useApi<MemoryEntry[]>(ws ? paths.memory(ws, search) : null);
  const docs = useApi<DocumentInfo[]>(ws ? paths.documents(ws) : null);
  const [edit, setEdit] = useState<MemoryEntry | 'new' | null>(null);
  const [remove, setRemove] = useState<{ what: string; run: () => Promise<unknown> } | null>(null);
  const [url, setUrl] = useState('');
  const [busy, run] = useRun();
  const toast = useToast();
  const upload = (files: FileList | null) =>
    run(async () => {
      for (const f of files ?? []) {
        if (f.size > 10 * 1024 * 1024)
          throw new Error(`${f.name} is larger than 10 MB. Split it or add the relevant pages.`);
        const d = await api.addDocument(ws, { name: f.name, contentBase64: await toBase64(f) });
        toast(`Read ${d.name}: ${d.characters.toLocaleString()} characters.`);
      }
      invalidate('/workspaces/');
    });
  return (
    <div className="page stack l">
      <PageHead
        title={current?.name ?? 'Workspace'}
        actions={
          <Button look="primary" onClick={() => setEdit('new')}>
            Add to memory
          </Button>
        }
      >
        {current?.description ||
          'What the council should already know, so you do not repeat it. It stays on this computer; the parts used in a session are sent to the model that runs it.'}
      </PageHead>
      <Section title="Memory" aside="Each session shows which entries it used and why">
        <div style={{ maxWidth: 420, paddingTop: 8 }}>
          <TextField type="search" label="Search memory" value={q} onChange={setQ} />
        </div>
        <Load of={memory}>
          {(list) =>
            list.length ? (
              <ul className="rows">
                {list.map((m) => (
                  <li
                    key={m.id}
                    className="row apart"
                    style={{ padding: '15px 0', alignItems: 'start', flexWrap: 'nowrap' }}
                  >
                    <div className="stack s">
                      <h3>
                        {m.title} <Tag>{cap(m.kind)}</Tag>
                      </h3>
                      <p className="measure pre">{m.body}</p>
                      <p className="faint sm">
                        Updated {date(m.updatedAt)}
                        {m.sourceSessionId && (
                          <>
                            , from <Link to={`/s/${m.sourceSessionId}`}>a decision</Link>
                          </>
                        )}
                      </p>
                    </div>
                    <span className="row tight" style={{ flexWrap: 'nowrap' }}>
                      <Button small look="quiet" onClick={() => setEdit(m)}>
                        Edit<span className="sr"> {m.title}</span>
                      </Button>
                      <Button
                        small
                        look="quiet"
                        onClick={() =>
                          setRemove({ what: `“${m.title}”`, run: () => api.deleteMemory(m.id) })
                        }
                      >
                        Delete<span className="sr"> {m.title}</span>
                      </Button>
                    </span>
                  </li>
                ))}
              </ul>
            ) : q ? (
              <p className="muted">No memory mentions “{q}”.</p>
            ) : (
              <Empty
                title="Nothing remembered yet"
                action={<Button onClick={() => setEdit('new')}>Add the first entry</Button>}
              >
                Start with what your company does, who pays you, and how long the money lasts.
                Lessons from reviewed decisions are added here too.
              </Empty>
            )
          }
        </Load>
      </Section>
      <Section title="Documents" aside="Quotes from these are checked word for word">
        <div className="two" style={{ gap: 24, paddingTop: 8 }}>
          <div className="field">
            <span className="lab">Add files</span>
            <span className="hint">Markdown, text, CSV, JSON, HTML or PDF</span>
            <div>
              <label className="btn">
                {busy ? 'Reading...' : 'Choose files'}
                <input
                  className="sr"
                  type="file"
                  multiple
                  disabled={busy}
                  accept=".md,.markdown,.txt,.csv,.json,.pdf,.html,.htm"
                  onChange={(e) => {
                    const input = e.currentTarget;
                    void upload(input.files).then(() => {
                      input.value = '';
                    });
                  }}
                />
              </label>
            </div>
          </div>
          <form
            className="row"
            style={{ alignItems: 'end', flexWrap: 'nowrap' }}
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                const d = await api.addDocument(ws, { url });
                toast(`Saved ${d.name}.`);
                setUrl('');
                invalidate('/workspaces/');
              });
            }}
          >
            <div style={{ flex: 1 }}>
              <TextField
                type="url"
                label="Save a web page"
                hint="Fetched once, by your computer"
                value={url}
                onChange={setUrl}
                placeholder="https://"
              />
            </div>
            <Button type="submit" busy={busy} disabled={!/^https?:\/\/.+/.test(url)}>
              Save page
            </Button>
          </form>
        </div>
        <Load of={docs}>
          {(list) =>
            list.length > 0 && (
              <ul className="rows">
                {list.map((d) => (
                  <li key={d.id} style={{ padding: '15px 0' }}>
                    <div className="row apart">
                      <b>{d.name}</b>
                      <span className="row tight">
                        <span className="muted sm num">
                          {bytes(d.bytes)}, {date(d.addedAt)}
                        </span>
                        <Button
                          small
                          look="quiet"
                          onClick={() =>
                            setRemove({ what: d.name, run: () => api.deleteDocument(d.id) })
                          }
                        >
                          Delete<span className="sr"> {d.name}</span>
                        </Button>
                      </span>
                    </div>
                    {d.sourceUrl && /^https?:/.test(d.sourceUrl) && (
                      <p className="sm">
                        <a href={d.sourceUrl} target="_blank" rel="noreferrer noopener">
                          {d.sourceUrl}
                        </a>
                      </p>
                    )}
                    <details className="sm">
                      <summary>What was read</summary>
                      <p className="pre muted measure">{d.preview}</p>
                    </details>
                  </li>
                ))}
              </ul>
            )
          }
        </Load>
      </Section>
      {edit && (
        <MemoryForm ws={ws} entry={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />
      )}
      {remove && (
        <Confirm
          title={`Delete ${remove.what}?`}
          body="Past sessions keep the excerpts they used. New sessions will not see it."
          action="Delete"
          onClose={() => setRemove(null)}
          onConfirm={async () => {
            await remove.run();
            invalidate('/workspaces/');
          }}
        />
      )}
    </div>
  );
}
