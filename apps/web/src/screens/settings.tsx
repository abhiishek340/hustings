import {
  PROVIDER_IDS,
  TASK_OUTPUTS,
  type AdvisorProfile,
  type ProviderId,
  type ProviderStatus,
  type Route,
  type Settings,
  type TaskKind,
  type Workspace,
} from '@hustings/core';
import { useState } from 'react';
import { api, invalidate, paths, useApi } from '../lib/api.ts';
import { date } from '../lib/format.ts';
import { setTheme, useTheme, useTitle } from '../lib/hooks.ts';
import { useWorkspace } from '../lib/workspace.tsx';
import {
  Button,
  Choices,
  Confirm,
  LinesField,
  Load,
  NumberField,
  PageHead,
  Section,
  SelectField,
  Tag,
  TextField,
  useDraft,
  useRun,
  useToast,
} from '../ui/index.tsx';
import { NewWorkspace } from '../app.tsx';
import '../styles/screens.css';

const KIND_LABEL: Record<TaskKind, string> = {
  intake: 'Writing the brief',
  research: 'Research',
  analysis: 'Advisor answers',
  'peer-review': 'Blind review',
  disagreement: 'Finding disagreements',
  debate: 'Debate',
  'red-team': 'Red team',
  verify: 'Evidence check',
  synthesis: 'Verdict',
  followup: 'Follow-up answers',
};
const NAMES: Record<ProviderId, string> = {
  anthropic: 'Anthropic',
  openai: 'OpenAI',
  gemini: 'Gemini',
  openrouter: 'OpenRouter',
  ollama: 'Ollama',
  'openai-compatible': 'OpenAI-compatible',
};

function RouteFields({
  label,
  value,
  onChange,
  models,
  optional = true,
}: {
  label: string;
  value: Route | null;
  onChange: (r: Route | null) => void;
  models: string[];
  optional?: boolean;
}) {
  const id = `m-${label.replaceAll(/\W/g, '')}`;
  return (
    <div className="setrow" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))' }}>
      <SelectField
        label={label}
        value={value?.provider ?? ''}
        onChange={(v) => onChange(v ? { provider: v, model: value?.model ?? '' } : null)}
        options={[
          ['', optional ? 'Use the default' : 'None: Claude Code only'],
          ...PROVIDER_IDS.map((p) => [p, NAMES[p]] as const),
        ]}
      />
      {value && (
        <div className="field">
          <label htmlFor={id}>
            Model<span className="sr"> for {label}</span>
          </label>
          <input
            id={id}
            className="in"
            list={`${id}-l`}
            value={value.model}
            onChange={(e) => onChange({ ...value, model: e.target.value })}
            placeholder="Model name, exactly as the provider spells it"
          />
          <datalist id={`${id}-l`}>
            {models.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </div>
      )}
    </div>
  );
}

function Providers({
  list,
  onModels,
}: {
  list: ProviderStatus[];
  onModels: (id: ProviderId, m: string[]) => void;
}) {
  const [testing, setTesting] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, { ok: boolean; message: string }>>({});
  const test = async (id: ProviderId) => {
    setTesting(id);
    try {
      const r = await api.testProvider(id);
      setResults((x) => ({ ...x, [id]: r }));
      onModels(id, r.models);
      invalidate('/providers');
    } catch (e) {
      setResults((x) => ({
        ...x,
        [id]: { ok: false, message: e instanceof Error ? e.message : String(e) },
      }));
    }
    setTesting(null);
  };
  return (
    <ul className="rows">
      {list.map((p) => (
        <li key={p.id} className="row apart" style={{ padding: '14px 0' }}>
          <div>
            <b>{p.label}</b>{' '}
            {p.local ? (
              <Tag>runs locally</Tag>
            ) : p.hasKey ? (
              <Tag mood="good">key found</Tag>
            ) : (
              <Tag>no key</Tag>
            )}
            <p className="muted sm">
              {p.local ? (
                `Expected at ${p.baseUrl}.`
              ) : p.hasKey ? (
                `Reads ${p.keyEnv}.`
              ) : p.keyEnv ? (
                <>
                  Set <code>{p.keyEnv}</code> in your environment and restart the server.
                </>
              ) : (
                p.baseUrl
              )}{' '}
              {p.lastVerifiedAt
                ? `Last worked ${date(p.lastVerifiedAt)}.`
                : 'Never tested on this computer.'}
            </p>
            {results[p.id] && (
              <p className="sm" role="status">
                <Tag mood={results[p.id]?.ok ? 'good' : 'bad'}>
                  {results[p.id]?.ok ? 'Works' : 'Failed'}
                </Tag>{' '}
                {results[p.id]?.message}
              </p>
            )}
          </div>
          <Button
            small
            busy={testing === p.id}
            disabled={!p.local && !p.hasKey && p.keyEnv !== null}
            onClick={() => test(p.id)}
          >
            Test<span className="sr"> {p.label}</span>
          </Button>
        </li>
      ))}
    </ul>
  );
}

function Form({
  initial,
  providers,
  advisors,
}: {
  initial: Settings;
  providers: ProviderStatus[];
  advisors: AdvisorProfile[];
}) {
  const [d, patch] = useDraft<Settings>(initial);
  const [models, setModels] = useState<Partial<Record<ProviderId, string[]>>>({});
  const [addAdvisor, setAddAdvisor] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [busy, run] = useRun();
  const toast = useToast();
  const known = (r: Route | null | undefined) => (r ? (models[r.provider] ?? []) : []);
  const routes = [
    d.defaultRoute,
    ...Object.values(d.routes),
    ...Object.values(d.advisorRoutes),
  ].filter((r): r is Route => Boolean(r));
  const incomplete = routes.some((r) => !r.model.trim());
  const dirty = JSON.stringify(d) !== JSON.stringify(initial);
  const without = <T,>(o: Record<string, T>, k: string) =>
    Object.fromEntries(Object.entries(o).filter(([x]) => x !== k)) as Record<string, T>;
  const used = [...new Set(routes.map((r) => r.model).filter((m) => m && !d.prices[m]))];
  return (
    <>
      <Section
        title="Providers"
        aside="Keys are read from the environment. They are never shown or stored here."
      >
        <Providers list={providers} onModels={(id, m) => setModels((x) => ({ ...x, [id]: m }))} />
        <p className="muted sm">Testing contacts the provider and may cost a fraction of a cent.</p>
      </Section>
      <form
        className="stack l"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            await api.saveSettings(d);
            invalidate('/settings', '/meta', '/providers');
            toast('Settings saved.');
          });
        }}
      >
        <Section title="Which model does what">
          <RouteFields
            optional={false}
            label="Default"
            value={d.defaultRoute}
            models={known(d.defaultRoute)}
            onChange={(r) => patch({ defaultRoute: r })}
          />
          <details className="more">
            <summary>By task</summary>
            <div>
              {(Object.keys(TASK_OUTPUTS) as TaskKind[]).map((k) => (
                <RouteFields
                  key={k}
                  label={KIND_LABEL[k]}
                  value={d.routes[k] ?? null}
                  models={known(d.routes[k])}
                  onChange={(r) =>
                    patch({
                      routes: r
                        ? { ...d.routes, [k]: r }
                        : without(d.routes as Record<string, Route>, k),
                    })
                  }
                />
              ))}
            </div>
          </details>
          <details className="more">
            <summary>By advisor</summary>
            <div className="stack" style={{ paddingTop: 12 }}>
              <p className="muted sm">
                Advisors on different models make different mistakes, which is worth more than more
                advisors on one.
              </p>
              {Object.entries(d.advisorRoutes).map(([id, r]) => (
                <RouteFields
                  key={id}
                  label={advisors.find((a) => a.id === id)?.name ?? id}
                  value={r}
                  models={known(r)}
                  onChange={(x) =>
                    patch({
                      advisorRoutes: x
                        ? { ...d.advisorRoutes, [id]: x }
                        : without(d.advisorRoutes, id),
                    })
                  }
                />
              ))}
              <div className="row" style={{ alignItems: 'end' }}>
                <div style={{ minWidth: 240 }}>
                  <SelectField
                    label="Give an advisor their own model"
                    value={addAdvisor}
                    onChange={setAddAdvisor}
                    options={[
                      ['', 'Choose an advisor'],
                      ...advisors
                        .filter((a) => !d.advisorRoutes[a.id])
                        .map((a) => [a.id, a.name] as const),
                    ]}
                  />
                </div>
                <Button
                  disabled={!addAdvisor}
                  onClick={() => {
                    patch({
                      advisorRoutes: {
                        ...d.advisorRoutes,
                        [addAdvisor]: d.defaultRoute ?? { provider: 'anthropic', model: '' },
                      },
                    });
                    setAddAdvisor('');
                  }}
                >
                  Add
                </Button>
              </div>
            </div>
          </details>
          <div style={{ maxWidth: 260 }}>
            <NumberField
              label="Requests at once"
              hint="One to eight"
              min={1}
              max={8}
              step={1}
              value={d.concurrency}
              onChange={(v) => patch({ concurrency: Math.min(8, Math.max(1, Math.round(v ?? 3))) })}
            />
          </div>
        </Section>
        <Section title="Prices" aside="US dollars per million tokens. Used for estimates only.">
          {Object.entries(d.prices).map(([m, p]) => (
            <div key={m} className="setrow">
              <b style={{ paddingBottom: 9, overflowWrap: 'anywhere' }}>{m}</b>
              <NumberField
                label="Input"
                min={0}
                value={p.input}
                onChange={(v) => patch({ prices: { ...d.prices, [m]: { ...p, input: v ?? 0 } } })}
              />
              <NumberField
                label="Output"
                min={0}
                value={p.output}
                onChange={(v) => patch({ prices: { ...d.prices, [m]: { ...p, output: v ?? 0 } } })}
              />
              <Button small look="quiet" onClick={() => patch({ prices: without(d.prices, m) })}>
                Remove<span className="sr"> {m}</span>
              </Button>
            </div>
          ))}
          <div className="row" style={{ alignItems: 'end' }}>
            <div style={{ minWidth: 240 }}>
              <TextField
                label="Model"
                value={newPrice}
                onChange={setNewPrice}
                placeholder={used[0] ?? 'Model name'}
              />
            </div>
            <Button
              disabled={!(newPrice.trim() || used[0])}
              onClick={() => {
                const m = newPrice.trim() || (used[0] as string);
                patch({ prices: { ...d.prices, [m]: { input: 0, output: 0 } } });
                setNewPrice('');
              }}
            >
              Add a price
            </Button>
          </div>
        </Section>
        <Section title="Research and reviews">
          <div className="grid2">
            <LinesField
              label="Sites research may open"
              hint="One host per line. Empty means any public site you give it."
              value={d.allowedHosts}
              onChange={(v) => patch({ allowedHosts: v })}
            />
            <LinesField
              label="Suggest reviews after (days)"
              hint="One number per line"
              value={d.reviewIntervals.map(String)}
              onChange={(v) =>
                patch({
                  reviewIntervals: v
                    .map(Number)
                    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 730),
                })
              }
            />
          </div>
        </Section>
        {(dirty || busy) && (
          <div className="row savebar">
            <Button type="submit" look="primary" busy={busy} disabled={!dirty || incomplete}>
              Save settings
            </Button>
            <span className="muted sm" role="status">
              {incomplete
                ? 'Every provider you chose needs a model name.'
                : 'You have unsaved changes.'}
            </span>
          </div>
        )}
      </form>
    </>
  );
}

function Workspaces() {
  const { list, current, choose } = useWorkspace();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Workspace | null>(null);
  const [removing, setRemoving] = useState<Workspace | null>(null);
  const [busy, run] = useRun();
  return (
    <Section
      title="Workspaces"
      id="workspaces"
      aside={
        <Button small onClick={() => setCreating(true)}>
          New workspace
        </Button>
      }
    >
      <ul className="rows">
        {(list.data ?? []).map((w) =>
          editing?.id === w.id ? (
            <li key={w.id}>
              <form
                className="formbox"
                style={{ margin: '12px 0' }}
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(async () => {
                    await api.updateWorkspace(w.id, {
                      name: editing.name,
                      description: editing.description,
                    });
                    invalidate('/workspaces');
                    setEditing(null);
                  });
                }}
              >
                <TextField
                  label="Name"
                  value={editing.name}
                  onChange={(v) => setEditing({ ...editing, name: v })}
                  maxLength={80}
                />
                <TextField
                  area
                  label="Description"
                  value={editing.description}
                  onChange={(v) => setEditing({ ...editing, description: v })}
                />
                <div className="row">
                  <Button type="submit" look="primary" busy={busy} disabled={!editing.name.trim()}>
                    Save
                  </Button>
                  <Button onClick={() => setEditing(null)}>Cancel</Button>
                </div>
              </form>
            </li>
          ) : (
            <li key={w.id} className="row apart" style={{ padding: '12px 0' }}>
              <div>
                <b>{w.name}</b> {w.id === current?.id && <Tag mood="copper">current</Tag>}
                <p className="muted sm">{w.description}</p>
              </div>
              <span className="row tight">
                {w.id !== current?.id && (
                  <Button small look="quiet" onClick={() => choose(w.id)}>
                    Switch to it
                  </Button>
                )}
                <Button small look="quiet" onClick={() => setEditing(w)}>
                  Rename<span className="sr"> {w.name}</span>
                </Button>
                {(list.data?.length ?? 0) > 1 && (
                  <Button small look="quiet" onClick={() => setRemoving(w)}>
                    Delete<span className="sr"> {w.name}</span>
                  </Button>
                )}
              </span>
            </li>
          ),
        )}
      </ul>
      {creating && <NewWorkspace onClose={() => setCreating(false)} />}
      {removing && (
        <Confirm
          title={`Delete ${removing.name}?`}
          body="Its decisions, memory, documents and outcomes are all removed from this computer. This cannot be undone."
          action="Delete workspace"
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            await api.deleteWorkspace(removing.id);
            invalidate('/workspaces', '/sessions', '/outcomes');
          }}
        />
      )}
    </Section>
  );
}

export default function SettingsPage() {
  useTitle('Settings');
  const settings = useApi<Settings>(paths.settings);
  const providers = useApi<ProviderStatus[]>(paths.providers);
  const advisors = useApi<AdvisorProfile[]>(paths.advisors);
  const theme = useTheme();
  return (
    <div className="page narrow stack l">
      <PageHead title="Settings" />
      <Load of={settings}>
        {(s) => (
          <Load of={providers}>
            {(p) => (
              <Form
                key={JSON.stringify(s)}
                initial={s}
                providers={p}
                advisors={advisors.data ?? []}
              />
            )}
          </Load>
        )}
      </Load>
      <Workspaces />
      <Section title="Appearance">
        <Choices
          legend="Theme"
          value={theme}
          onChange={setTheme}
          options={[
            { value: 'system', label: 'Match the system' },
            { value: 'dark', label: 'Dark' },
            { value: 'light', label: 'Light' },
          ]}
        />
      </Section>
    </div>
  );
}
