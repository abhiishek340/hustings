import { BRAND } from '@hustings/core';
import { Suspense, useEffect, useRef, useState } from 'react';
import {
  createBrowserRouter,
  Link,
  NavLink,
  Outlet,
  ScrollRestoration,
  useLocation,
  useNavigate,
  useRouteError,
  type RouteObject,
} from 'react-router';
import { Mark } from './art/logo.tsx';
import { api, invalidate } from './lib/api.ts';
import { getTheme, setTheme, useKeys, useTheme } from './lib/hooks.ts';
import { WorkspaceProvider, useWorkspace } from './lib/workspace.tsx';
import {
  Button,
  Dialog,
  Empty,
  Loading,
  Menu,
  SelectField,
  TextField,
  ToastProvider,
  useRun,
  type MenuItem,
} from './ui/index.tsx';

const NAV = [
  ['/', 'Decisions'],
  ['/advisors', 'Advisors'],
  ['/workspace', 'Workspace'],
  ['/journal', 'Journal'],
  ['/history', 'History'],
] as const;
export const SHORTCUTS: [string, string][] = [
  ['?', 'Show this list'],
  ['n', 'New decision'],
  ['g then d', 'Decisions'],
  ['g then a', 'Advisors'],
  ['g then w', 'Workspace'],
  ['g then j', 'Journal'],
  ['g then h', 'History'],
  ['t', 'Switch between dark and light'],
  ['v', 'In a session: table or text view'],
  ['m', 'In a session: write a message'],
  ['Space', 'In a replay: play or pause'],
  ['Left and right', 'In a replay: one event back or forward'],
  [', and .', 'In a replay: previous or next stage'],
];

export function NewWorkspace({ onClose }: { onClose: () => void }) {
  const { choose } = useWorkspace();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [busy, run] = useRun();
  const save = () =>
    run(async () => {
      const w = await api.createWorkspace({ name: name.trim(), description });
      invalidate('/workspaces');
      choose(w.id);
      onClose();
    });
  return (
    <Dialog
      title="New workspace"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button look="primary" busy={busy} disabled={!name.trim()} onClick={save}>
            Create workspace
          </Button>
        </>
      }
    >
      <p className="muted">Memory, documents and decisions stay inside their workspace.</p>
      <TextField label="Name" value={name} onChange={setName} maxLength={80} />
      <TextField area label="Description" value={description} onChange={setDescription} />
    </Dialog>
  );
}

function Shell() {
  const { list, current, choose } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [help, setHelp] = useState(false);
  const [creating, setCreating] = useState(false);
  const theme = useTheme();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const main = useRef<HTMLElement>(null);
  const [seen, setSeen] = useState(pathname);
  if (seen !== pathname) {
    setSeen(pathname);
    setOpen(false);
  }
  const focused = useRef(pathname);
  useEffect(() => {
    // Move focus with the page so keyboard and screen reader users start at the new content.
    if (focused.current === pathname) return;
    focused.current = pathname;
    if (!main.current?.contains(document.activeElement))
      main.current?.focus({ preventScroll: true });
  }, [pathname]);
  const go = (to: string) => () => void navigate(to);
  const flip = () =>
    setTheme(
      (
        getTheme() === 'system'
          ? matchMedia('(prefers-color-scheme: dark)').matches
          : getTheme() === 'dark'
      )
        ? 'light'
        : 'dark',
    );
  useKeys({
    '?': () => setHelp(true),
    n: go('/new'),
    t: flip,
    'g d': go('/'),
    'g a': go('/advisors'),
    'g w': go('/workspace'),
    'g j': go('/journal'),
    'g h': go('/history'),
  });
  const items: MenuItem[] = [
    { label: 'Usage', to: '/usage' },
    { label: 'Settings', to: '/settings' },
    { label: 'Help', to: '/help' },
    { label: 'Keyboard shortcuts', note: '?', onSelect: () => setHelp(true) },
    'line',
    ...(['system', 'dark', 'light'] as const).map((t) => ({
      label: t === 'system' ? 'Match the system' : t === 'dark' ? 'Dark' : 'Light',
      checked: theme === t,
      onSelect: () => setTheme(t),
    })),
  ];
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="bar">
        <Link className="mark" to="/" aria-label={`${BRAND.name}, home`}>
          <Mark />
          <b>{BRAND.name}</b>
        </Link>
        <nav aria-label="Main" data-open={open} id="nav">
          {NAV.map(([to, l]) => (
            <NavLink key={to} to={to} end={to === '/'}>
              {l}
            </NavLink>
          ))}
          <div className="nav-more">
            <NavLink to="/usage">Usage</NavLink>
            <NavLink to="/settings">Settings</NavLink>
            <NavLink to="/help">Help</NavLink>
            <div className="nav-pair">
              <SelectField
                label="Workspace"
                value={current?.id ?? ''}
                onChange={(v) => (v === '+' ? setCreating(true) : choose(v))}
                options={[
                  ...(list.data ?? []).map((w) => [w.id, w.name] as const),
                  ['+', 'New workspace...'] as const,
                ]}
              />
              <SelectField
                label="Theme"
                value={theme}
                onChange={setTheme}
                options={[
                  ['system', 'System'],
                  ['dark', 'Dark'],
                  ['light', 'Light'],
                ]}
              />
            </div>
            <Link className="btn primary" to="/new">
              New decision
            </Link>
          </div>
        </nav>
        <div className="end">
          <Menu
            className="quiet"
            ariaLabel={`Workspace: ${current?.name ?? 'none'}`}
            label={<span className="ws">{current?.name ?? 'Workspace'}</span>}
            items={[
              ...(list.data ?? []).map((w) => ({
                label: w.name,
                checked: w.id === current?.id,
                onSelect: () => choose(w.id),
              })),
              'line',
              { label: 'New workspace', onSelect: () => setCreating(true) },
              { label: 'Manage workspaces', to: '/settings#workspaces' },
            ]}
          />
          <Menu className="quiet" label="More" items={items} />
          <Link className="btn primary" to="/new">
            New decision
          </Link>
          <button
            type="button"
            className="btn burger"
            aria-expanded={open}
            aria-controls="nav"
            onClick={() => setOpen(!open)}
          >
            Menu
          </button>
        </div>
      </header>
      <main id="main" ref={main} tabIndex={-1}>
        <Suspense
          fallback={
            <div className="page">
              <Loading />
            </div>
          }
        >
          <Outlet />
        </Suspense>
      </main>
      {help && (
        <Dialog title="Keyboard shortcuts" onClose={() => setHelp(false)}>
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
        </Dialog>
      )}
      {creating && <NewWorkspace onClose={() => setCreating(false)} />}
      <ScrollRestoration />
    </>
  );
}

const Root = () => (
  <ToastProvider>
    <WorkspaceProvider>
      <Shell />
    </WorkspaceProvider>
  </ToastProvider>
);

function Broken() {
  const e = useRouteError();
  return (
    <main className="page" role="alert">
      <Empty
        title="This page stopped working"
        action={
          <div className="row">
            <button type="button" className="btn primary" onClick={() => location.reload()}>
              Reload
            </button>
            <a className="btn" href="/">
              Go to your decisions
            </a>
          </div>
        }
      >
        Your sessions are safe: they are stored by the server, not by this page.{' '}
        {e instanceof Error ? e.message : ''}
      </Empty>
    </main>
  );
}
const NotFound = () => (
  <div className="page">
    <Empty
      title="There is nothing here"
      action={
        <Link className="btn" to="/">
          Go to your decisions
        </Link>
      }
    >
      The link may be old, or the session was deleted.
    </Empty>
  </div>
);

const lazy =
  (load: () => Promise<{ default: React.ComponentType }>): RouteObject['lazy'] =>
  async () => ({ Component: (await load()).default });
export const router = createBrowserRouter([
  {
    Component: Root,
    ErrorBoundary: Broken,
    HydrateFallback: () => null,
    children: [
      { index: true, lazy: lazy(() => import('./screens/home.tsx')) },
      { path: 'welcome', lazy: lazy(() => import('./screens/welcome.tsx')) },
      { path: 'new', lazy: lazy(() => import('./screens/new.tsx')) },
      {
        path: 's/:id',
        lazy: lazy(() => import('./session/layout.tsx')),
        children: [
          { index: true, lazy: lazy(() => import('./session/boardroom.tsx')) },
          { path: 'brief', lazy: lazy(() => import('./session/brief.tsx')) },
          { path: 'evidence', lazy: lazy(() => import('./session/evidence.tsx')) },
          { path: 'arguments', lazy: lazy(() => import('./session/arguments.tsx')) },
          { path: 'votes', lazy: lazy(() => import('./session/votes.tsx')) },
          { path: 'verdict', lazy: lazy(() => import('./session/verdict.tsx')) },
          { path: 'scenarios', lazy: lazy(() => import('./session/scenarios.tsx')) },
        ],
      },
      { path: 'advisors', lazy: lazy(() => import('./screens/advisors.tsx')) },
      { path: 'advisors/new', lazy: lazy(() => import('./screens/advisor-edit.tsx')) },
      { path: 'advisors/:id', lazy: lazy(() => import('./screens/advisor.tsx')) },
      { path: 'advisors/:id/edit', lazy: lazy(() => import('./screens/advisor-edit.tsx')) },
      { path: 'councils', lazy: lazy(() => import('./screens/councils.tsx')) },
      { path: 'workspace', lazy: lazy(() => import('./screens/workspace.tsx')) },
      { path: 'history', lazy: lazy(() => import('./screens/history.tsx')) },
      { path: 'journal', lazy: lazy(() => import('./screens/journal.tsx')) },
      { path: 'journal/:id', lazy: lazy(() => import('./screens/outcome.tsx')) },
      { path: 'usage', lazy: lazy(() => import('./screens/usage.tsx')) },
      { path: 'settings', lazy: lazy(() => import('./screens/settings.tsx')) },
      { path: 'help', lazy: lazy(() => import('./screens/help.tsx')) },
      { path: '*', Component: NotFound },
    ],
  },
]);
