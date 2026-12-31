import {
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { Link } from 'react-router';
import type { ApiFailure, Loaded } from '../lib/api.ts';

/* ---------------------------------------------------------------- button */

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  look?: 'primary' | 'quiet' | 'danger';
  small?: boolean;
  busy?: boolean;
};
export function Button({
  look,
  small,
  busy,
  className = '',
  children,
  disabled,
  ...rest
}: BtnProps) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={['btn', look, small && 'small', className].filter(Boolean).join(' ')}
    >
      {children}
    </button>
  );
}

/* ---------------------------------------------------------------- fields */

export interface FieldIds {
  id: string;
  'aria-describedby'?: string;
  'aria-invalid'?: true;
}
interface FieldProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | undefined;
}
export function Field({
  label,
  hint,
  error,
  children,
}: FieldProps & { children: (p: FieldIds) => ReactNode }) {
  const id = useId();
  const described = [hint ? `${id}-h` : '', error ? `${id}-e` : ''].filter(Boolean).join(' ');
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {hint && (
        <span className="hint" id={`${id}-h`}>
          {hint}
        </span>
      )}
      {children({
        id,
        ...(described ? { 'aria-describedby': described } : {}),
        ...(error ? { 'aria-invalid': true as const } : {}),
      })}
      {error && (
        <span className="err" id={`${id}-e`}>
          {error}
        </span>
      )}
    </div>
  );
}

type TextProps = FieldProps & {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string | undefined;
  area?: boolean;
  type?: string;
  required?: boolean;
  big?: boolean;
  min?: string;
  maxLength?: number;
};
export function TextField({
  label,
  hint,
  error,
  area,
  big,
  value,
  onChange,
  type,
  min,
  ...rest
}: TextProps) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(p) =>
        area ? (
          <textarea
            {...p}
            {...rest}
            className={big ? 'in big' : 'in'}
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
        ) : (
          <input
            {...p}
            {...rest}
            type={type}
            min={min}
            className="in"
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
        )
      }
    </Field>
  );
}

export function SelectField<T extends string>({
  label,
  hint,
  value,
  onChange,
  options,
}: FieldProps & {
  value: T;
  onChange: (v: T) => void;
  options: readonly (readonly [T, string])[];
}) {
  return (
    <Field label={label} hint={hint}>
      {(p) => (
        <select {...p} className="in" value={value} onChange={(e) => onChange(e.target.value as T)}>
          {options.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}

/** Empty means null: "unknown" stays different from zero. `scale` lets a 0-1 value be edited as a percentage. */
export function NumberField({
  label,
  hint,
  value,
  onChange,
  step = 'any',
  min,
  max,
  scale = 1,
  error,
}: FieldProps & {
  value: number | null;
  onChange: (v: number | null) => void;
  step?: number | 'any';
  min?: number;
  max?: number;
  scale?: number;
}) {
  const show = (v: number | null) => (v === null ? '' : String(+(v * scale).toFixed(6)));
  const [text, setText] = useState(show(value));
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    if ((text === '' ? null : Number(text) / scale) !== value) setText(show(value));
  }
  return (
    <Field label={label} hint={hint} error={error}>
      {(p) => (
        <input
          {...p}
          className="in num"
          type="number"
          inputMode="decimal"
          step={step}
          min={min}
          max={max}
          value={text}
          onBlur={() => setText(show(value))}
          onChange={(e) => {
            setText(e.target.value);
            const n = Number(e.target.value);
            const next = e.target.value.trim() === '' || Number.isNaN(n) ? null : n / scale;
            setSeen(next);
            onChange(next);
          }}
        />
      )}
    </Field>
  );
}

/** One item per line; the plainest list editor that works with a keyboard and a screen reader. */
export function LinesField({
  label,
  hint = 'One per line',
  value,
  onChange,
  error,
}: FieldProps & { value: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState(value.join('\n'));
  return (
    <Field label={label} hint={hint} error={error}>
      {(p) => (
        <textarea
          {...p}
          className="in"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            onChange(
              e.target.value
                .split('\n')
                .map((x) => x.trim())
                .filter(Boolean),
            );
          }}
        />
      )}
    </Field>
  );
}

export function Check({
  label,
  hint,
  checked,
  onChange,
  disabled,
  type = 'checkbox',
  name,
}: {
  label: ReactNode;
  hint?: ReactNode;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  type?: 'checkbox' | 'radio';
  name?: string;
}) {
  return (
    <label className="check">
      <input
        type={type}
        name={name}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>
        {label}
        {hint && <small>{hint}</small>}
      </span>
    </label>
  );
}
export function Choices<T extends string>({
  legend,
  value,
  onChange,
  options,
}: {
  legend: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode; hint?: ReactNode; disabled?: boolean }[];
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="legend-text">{legend}</legend>
      <div className="choices">
        {options.map((o) => (
          <Check
            key={o.value}
            type="radio"
            name={name}
            label={o.label}
            hint={o.hint}
            checked={o.value === value}
            disabled={o.disabled ?? false}
            onChange={() => onChange(o.value)}
          />
        ))}
      </div>
    </fieldset>
  );
}

/* ---------------------------------------------------------------- dialog */

export function Dialog({
  title,
  onClose,
  children,
  footer,
  wide,
}: {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    const back = document.activeElement as HTMLElement | null;
    if (d && !d.open) d.showModal();
    return () => {
      d?.close();
      back?.focus();
    };
  }, []);
  // Browsers let Tab leave a modal for the toolbar; keep it inside.
  const trap = (e: KeyboardEvent) => {
    if (e.key !== 'Tab' || !ref.current) return;
    const items = [
      ...ref.current.querySelectorAll<HTMLElement>(
        'a[href],button:not(:disabled),input:not(:disabled),select,textarea,summary,[tabindex="0"]',
      ),
    ].filter((x) => x.offsetParent !== null);
    const first = items[0];
    const last = items.at(-1);
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last?.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first?.focus();
    }
  };
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : ''}
      aria-labelledby={id}
      onKeyDown={trap}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => e.target === ref.current && onClose()}
    >
      <div className="dlg-head">
        <h2 id={id}>{title}</h2>
        <Button small look="quiet" onClick={onClose}>
          Close
        </Button>
      </div>
      <div className="dlg-body">{children}</div>
      {footer && <div className="dlg-foot">{footer}</div>}
    </dialog>
  );
}

export function Confirm({
  title,
  body,
  action,
  onConfirm,
  onClose,
}: {
  title: string;
  body: ReactNode;
  action: string;
  onConfirm: () => Promise<unknown>;
  onClose: () => void;
}) {
  const [busy, run] = useRun();
  return (
    <Dialog
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Keep it</Button>
          <Button
            look="danger"
            busy={busy}
            onClick={() =>
              run(async () => {
                await onConfirm();
                onClose();
              })
            }
          >
            {action}
          </Button>
        </>
      }
    >
      <p>{body}</p>
    </Dialog>
  );
}

/* ---------------------------------------------------------------- toast */

interface Toast {
  id: number;
  text: string;
  bad: boolean;
}
const ToastCtx = createContext<(text: string, bad?: boolean) => void>(() => {});
export const useToast = () => use(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const next = useRef(0);
  const box = useRef<HTMLDivElement>(null);
  const drop = useCallback((id: number) => setItems((x) => x.filter((t) => t.id !== id)), []);
  const show = useCallback(
    (text: string, bad = false) => {
      const id = ++next.current;
      setItems((x) => [...x.slice(-2), { id, text, bad }]);
      if (!bad) setTimeout(() => drop(id), 6000);
    },
    [drop],
  );
  // The popover top layer keeps messages above an open modal dialog.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    if (el.matches(':popover-open')) el.hidePopover();
    if (items.length) el.showPopover();
  }, [items]);
  return (
    <ToastCtx value={show}>
      {children}
      <div className="toasts" role="status" aria-live="polite" popover="manual" ref={box}>
        {items.map((t) => (
          <div key={t.id} className={t.bad ? 'toast bad' : 'toast'}>
            <span>{t.text}</span>
            <Button small look="quiet" onClick={() => drop(t.id)}>
              Dismiss
            </Button>
          </div>
        ))}
      </div>
    </ToastCtx>
  );
}

/** Runs an async action with a busy flag; failures become a message that says what happened. */
export function useRun(): [boolean, (fn: () => Promise<unknown>) => Promise<void>] {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const run = useCallback(
    async (fn: () => Promise<unknown>) => {
      setBusy(true);
      try {
        await fn();
      } catch (e) {
        toast(e instanceof Error ? e.message : String(e), true);
      } finally {
        setBusy(false);
      }
    },
    [toast],
  );
  return [busy, run];
}

/* ---------------------------------------------------------------- tabs and menu */

export function Tabs<T extends string>({
  label,
  value,
  onChange,
  tabs,
}: {
  label: string;
  value: NoInfer<T> | string;
  onChange: (v: T) => void;
  tabs: readonly (readonly [T, string])[];
}) {
  const move = (e: KeyboardEvent, i: number) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    const j = (i + d + tabs.length) % tabs.length;
    const t = tabs[j];
    if (!d || !t) return;
    e.preventDefault();
    e.stopPropagation();
    onChange(t[0]);
    (e.currentTarget.parentElement?.children[j] as HTMLElement | undefined)?.focus();
  };
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {tabs.map(([v, l], i) => (
        <button
          key={v}
          type="button"
          role="tab"
          aria-selected={v === value}
          tabIndex={v === value ? 0 : -1}
          onKeyDown={(e) => move(e, i)}
          onClick={() => onChange(v)}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

export type MenuItem =
  { label: string; onSelect?: () => void; to?: string; checked?: boolean; note?: string } | 'line';
export function Menu({
  label,
  items,
  className = '',
  ariaLabel,
}: {
  label: ReactNode;
  items: MenuItem[];
  className?: string;
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const id = useId();
  const options = () => [
    ...(root.current?.querySelectorAll<HTMLElement>('[role^=menuitem]') ?? []),
  ];
  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLElement>('[role^=menuitem]')?.focus();
    const away = (e: Event) => !root.current?.contains(e.target as Node) && setOpen(false);
    addEventListener('pointerdown', away);
    return () => removeEventListener('pointerdown', away);
  }, [open]);
  const close = () => {
    setOpen(false);
    root.current?.querySelector('button')?.focus();
  };
  const key = (e: KeyboardEvent) => {
    if (!open) return;
    const all = options();
    const i = all.indexOf(document.activeElement as HTMLElement);
    const go = (n: number) => {
      e.preventDefault();
      all[(n + all.length) % all.length]?.focus();
    };
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowUp') go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(-1);
    else if (e.key === 'Tab') setOpen(false);
  };
  return (
    <div className="menu" ref={root} onKeyDown={key}>
      <button
        type="button"
        className={`btn ${className}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={ariaLabel}
        onClick={() => setOpen(!open)}
      >
        {label}
        <span className="caret" aria-hidden="true" />
      </button>
      {open && (
        <div role="menu" id={id}>
          {items.map((it, i) => {
            if (it === 'line') return <div key={i} role="separator" />;
            const body = (
              <>
                <span>{it.label}</span>
                {it.note && <span className="faint">{it.note}</span>}
                {it.checked && <span aria-hidden="true">✓</span>}
              </>
            );
            const common = {
              role: it.checked === undefined ? 'menuitem' : 'menuitemradio',
              tabIndex: -1,
              ...(it.checked === undefined ? {} : { 'aria-checked': it.checked }),
            };
            const pick = () => {
              close();
              it.onSelect?.();
            };
            return it.to ? (
              <Link key={i} {...common} to={it.to} onClick={pick}>
                {body}
              </Link>
            ) : (
              <button key={i} {...common} type="button" onClick={pick}>
                {body}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- small pieces */

export type Mood = 'good' | 'warn' | 'bad' | 'copper';
export const Tag = ({ mood, children }: { mood?: Mood | undefined; children: ReactNode }) => (
  <span className={mood ? `tag ${mood}` : 'tag'}>{children}</span>
);

export function Command({ text }: { text: string }) {
  const [state, setState] = useState('Copy');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState('Copied');
    } catch {
      setState('Select it instead');
    }
    setTimeout(() => setState('Copy'), 2000);
  };
  return (
    <div className="command">
      <code tabIndex={0}>{text}</code>
      <Button small onClick={copy}>
        <span aria-live="polite">{state}</span>
      </Button>
    </div>
  );
}

export function Empty({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <h2>{title}</h2>
      <p>{children}</p>
      {action}
    </div>
  );
}
export function ErrorState({ error, retry }: { error: ApiFailure | Error; retry?: () => void }) {
  return (
    <div className="empty" role="alert">
      <h2>{'status' in error && error.status === 404 ? 'Not found' : 'That did not load'}</h2>
      <p>{error.message}</p>
      <div className="row">
        {retry && <Button onClick={retry}>Try again</Button>}
        <Link className="btn quiet" to="/help">
          Troubleshooting
        </Link>
      </div>
    </div>
  );
}
export const Loading = ({ what = 'Loading' }: { what?: string }) => (
  <p className="loading" role="status">
    {what}...
  </p>
);

export function Load<T>({
  of,
  what,
  children,
}: {
  of: Loaded<T>;
  what?: string;
  children: (d: T) => ReactNode;
}) {
  if (of.error) return <ErrorState error={of.error} retry={of.reload} />;
  if (of.data === null) return <Loading {...(what ? { what } : {})} />;
  return <>{children(of.data)}</>;
}

export function PageHead({
  title,
  children,
  actions,
}: {
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="page-head">
      <div>
        <h1>{title}</h1>
        {children && <p>{children}</p>}
      </div>
      {actions && <div className="row">{actions}</div>}
    </header>
  );
}
export function Section({
  title,
  aside,
  children,
  id,
}: {
  title: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
  id?: string;
}) {
  return (
    <section className="stack section" id={id}>
      <div className="section-head">
        <h2>{title}</h2>
        {aside && <div className="muted sm">{aside}</div>}
      </div>
      {children}
    </section>
  );
}
export const Bullets = ({ items }: { items: readonly ReactNode[] }) => (
  <ul className="bullets">
    {items.map((x, i) => (
      <li key={i}>{x}</li>
    ))}
  </ul>
);

export function Table({
  caption,
  head,
  rows,
  numeric = [],
}: {
  caption?: string;
  head: ReactNode[];
  rows: ReactNode[][];
  numeric?: number[];
}) {
  const cls = (i: number) => (numeric.includes(i) ? 'n' : undefined);
  return (
    <div className="table-wrap" tabIndex={0} role="region" aria-label={caption ?? 'Table'}>
      <table>
        {caption && <caption>{caption}</caption>}
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i} scope="col" className={cls(i)}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) =>
                j === 0 ? (
                  <th key={j} scope="row">
                    {c}
                  </th>
                ) : (
                  <td key={j} className={cls(j)}>
                    {c}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A form's working copy. */
export function useDraft<T extends object>(
  initial: T,
): [T, (patch: Partial<T>) => void, (t: T) => void] {
  const [d, set] = useState(initial);
  const patch = useCallback((p: Partial<T>) => set((x) => ({ ...x, ...p })), []);
  return [d, patch, set];
}
