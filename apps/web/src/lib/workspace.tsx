import type { Workspace } from '@hustings/core';
import { createContext, use, useCallback, useMemo, useState, type ReactNode } from 'react';
import { paths, useApi, type Loaded } from './api.ts';
import { recall, remember } from './storage.ts';

interface WorkspaceContext {
  list: Loaded<Workspace[]>;
  current: Workspace | null;
  choose: (id: string) => void;
}
const Ctx = createContext<WorkspaceContext | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const list = useApi<Workspace[]>(paths.workspaces);
  const [id, setId] = useState(() => recall('workspace'));
  const choose = useCallback((next: string) => {
    remember('workspace', next);
    setId(next);
  }, []);
  const current = list.data?.find((w) => w.id === id) ?? list.data?.[0] ?? null;
  const value = useMemo(() => ({ list, current, choose }), [list, current, choose]);
  return <Ctx value={value}>{children}</Ctx>;
}
export function useWorkspace(): WorkspaceContext {
  const c = use(Ctx);
  if (!c) throw new Error('useWorkspace needs WorkspaceProvider');
  return c;
}
