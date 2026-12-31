import { BRAND } from '@hustings/core';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { recall, remember } from './storage.ts';

export function useMedia(q: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = matchMedia(q);
      m.addEventListener('change', cb);
      return () => m.removeEventListener('change', cb);
    },
    () => matchMedia(q).matches,
  );
}

export type Theme = 'system' | 'dark' | 'light';
const themeListeners = new Set<() => void>();
export const getTheme = (): Theme =>
  (document.documentElement.dataset['theme'] as Theme | undefined) ?? 'system';
export function setTheme(t: Theme): void {
  if (t === 'system') delete document.documentElement.dataset['theme'];
  else document.documentElement.dataset['theme'] = t;
  remember('theme', t === 'system' ? null : t);
  themeListeners.forEach((l) => l());
}
export const useTheme = (): Theme =>
  useSyncExternalStore(
    (cb) => (themeListeners.add(cb), () => void themeListeners.delete(cb)),
    getTheme,
  );

export function useTitle(title: string): void {
  useEffect(() => {
    document.title = title === BRAND.name ? title : `${title} · ${BRAND.name}`;
  }, [title]);
}

/** Current time, ticking only while `active`. */
export function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

export function useStored(key: string, initial: string): [string, (v: string) => void] {
  const [v, set] = useState(() => recall(key) ?? initial);
  return [v, (next) => (remember(key, next), set(next))];
}

/** Single-key shortcuts; ignored while typing or when a dialog is open. */
export function useKeys(map: Record<string, () => void>): void {
  const ref = useRef(map);
  useEffect(() => {
    ref.current = map;
  });
  useEffect(() => {
    let prefix = '';
    let timer: ReturnType<typeof setTimeout> | undefined;
    const on = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        el?.closest('input,textarea,select,[contenteditable],[role=menu],dialog') ||
        document.querySelector('dialog[open]')
      )
        return;
      const key = prefix ? `${prefix} ${e.key}` : e.key;
      prefix = '';
      clearTimeout(timer);
      const fn = ref.current[key];
      if (fn) {
        e.preventDefault();
        fn();
      } else if (Object.keys(ref.current).some((k) => k.startsWith(`${e.key} `))) {
        prefix = e.key;
        timer = setTimeout(() => (prefix = ''), 1200);
      }
    };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, []);
}

/** Rendered width of an element, so drawings can use real pixels instead of scaling their text. */
export function useWidth(
  initial: number,
): [(el: HTMLElement | null) => (() => void) | undefined, number] {
  const [w, setW] = useState(initial);
  const [ref] = useState(() => (el: HTMLElement | null) => {
    if (!el) return undefined;
    const o = new ResizeObserver(
      ([e]) => e && e.contentRect.width > 0 && setW(Math.round(e.contentRect.width)),
    );
    o.observe(el);
    return () => o.disconnect();
  });
  return [ref, w];
}

/** Keeps the current tab in view and marks which side has more to scroll to. */
export function useTabEdges(key: string): (el: HTMLElement | null) => (() => void) | undefined {
  return useCallback(
    (el: HTMLElement | null) => {
      if (!el) return undefined;
      const mark = () => {
        el.toggleAttribute('data-left', el.scrollLeft > 4);
        el.toggleAttribute('data-right', el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
      };
      const now =
        el.querySelector<HTMLElement>(`a[href^="${key}"][aria-current]`) ??
        el.querySelector<HTMLElement>('[aria-current]');
      if (now)
        el.scrollLeft +=
          now.getBoundingClientRect().left -
          el.getBoundingClientRect().left -
          (el.clientWidth - now.offsetWidth) / 2;
      mark();
      el.addEventListener('scroll', mark, { passive: true });
      const watch = new ResizeObserver(mark);
      watch.observe(el);
      return () => {
        el.removeEventListener('scroll', mark);
        watch.disconnect();
      };
    },
    [key],
  );
}
