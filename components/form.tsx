'use client';

import { createContext, startTransition, useActionState, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import clsx from 'clsx';
import { btnClass, type BtnVariant } from './btn';
import type { ActionState } from '@/app/actions/state';

type Ctx = { state: ActionState; pending: boolean; preparing: boolean; setPreparing: (key: string, on: boolean) => void };
const FormCtx = createContext<Ctx>({ state: undefined, pending: false, preparing: false, setPreparing: () => {} });

/** A field that is still getting its value ready (e.g. compressing photos) holds the form back until it is done. */
export function useHoldForm(key: string, on: boolean) {
  const { setPreparing } = useContext(FormCtx);
  useEffect(() => { setPreparing(key, on); return () => setPreparing(key, false); }, [key, on, setPreparing]);
}

/**
 * A form wired to a server action. Shows the error banner and each field's message,
 * keeps what was typed when validation fails, and can reset itself after success.
 */
export function ActionForm({ action, children, className, resetOnSuccess = false, onSuccess }: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  children: React.ReactNode; className?: string; resetOnSuccess?: boolean; onSuccess?: () => void;
}) {
  const [state, dispatch, pending] = useActionState(action, undefined);
  const ref = useRef<HTMLFormElement>(null);
  const [holds, setHolds] = useState<Set<string>>(new Set());
  const setPreparing = useCallback((key: string, on: boolean) => setHolds((h) => {
    if (h.has(key) === on) return h;
    const n = new Set(h);
    if (on) n.add(key); else n.delete(key);
    return n;
  }), []);
  const preparing = holds.size > 0;
  useEffect(() => {
    if (state?.ok) {
      if (resetOnSuccess) ref.current?.reset();
      onSuccess?.();
    }
    if (state?.fieldErrors) {
      const first = Object.keys(state.fieldErrors)[0];
      ref.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
    }
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <form
      ref={ref}
      noValidate
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        if (preparing) return;
        const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        startTransition(() => dispatch(fd));
      }}
    >
      <FormCtx.Provider value={{ state, pending, preparing, setPreparing }}>
        {state?.error && (
          <div role="alert" data-testid="form-error" className="mb-4 rounded-md border border-[#fbd5d6] bg-[#fff1f1] px-3 py-2.5 text-[13px] text-[#c4262c]">{state.error}</div>
        )}
        {state?.ok && state.message && (
          <div role="status" className="mb-4 rounded-md border border-[#d1fadf] bg-[#ecfdf3] px-3 py-2.5 text-[13px] text-[#067647]">{state.message}</div>
        )}
        {children}
      </FormCtx.Provider>
    </form>
  );
}

export function useFieldError(name: string) {
  return useContext(FormCtx).state?.fieldErrors?.[name];
}

type FieldProps = { name: string; label: string; hint?: React.ReactNode; required?: boolean; className?: string };

function FieldShell({ name, label, hint, required, className, id, children }: FieldProps & { id: string; children: React.ReactNode }) {
  const err = useFieldError(name);
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-ink">
        {label}{required && <span aria-hidden="true" className="ml-0.5 text-[#d93036]">*</span>}
      </label>
      {children}
      {err ? <p id={`${id}-err`} className="mt-1 text-[12px] text-[#d93036]">{err}</p> : hint ? <p className="mt-1 text-[12px] text-muted">{hint}</p> : null}
    </div>
  );
}

export function TextField({ name, label, hint, required, className, ...input }: FieldProps & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'name'>) {
  const id = useId();
  const err = useFieldError(name);
  return (
    <FieldShell {...{ name, label, hint, required, className, id }}>
      <input id={id} name={name} className="input" aria-invalid={!!err} aria-describedby={err ? `${id}-err` : undefined} {...input} />
    </FieldShell>
  );
}

export function TextArea({ name, label, hint, required, className, ...input }: FieldProps & Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'name'>) {
  const id = useId();
  const err = useFieldError(name);
  return (
    <FieldShell {...{ name, label, hint, required, className, id }}>
      <textarea id={id} name={name} className="input" rows={3} aria-invalid={!!err} {...input} />
    </FieldShell>
  );
}

export function SelectField({ name, label, hint, required, className, options, placeholder, ...input }: FieldProps & {
  options: { value: string | number; label: string }[]; placeholder?: string;
} & Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'name'>) {
  const id = useId();
  const err = useFieldError(name);
  return (
    <FieldShell {...{ name, label, hint, required, className, id }}>
      <select id={id} name={name} className="input" aria-invalid={!!err} {...input}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </FieldShell>
  );
}

export function Submit({ children, variant = 'primary', size = 'md', className, pendingText, name, value }: { children: React.ReactNode; variant?: BtnVariant; size?: 'sm' | 'md'; className?: string; pendingText?: string; name?: string; value?: string }) {
  const { pending, preparing } = useContext(FormCtx);
  const busy = pending || preparing;
  return (
    <button type="submit" name={name} value={value} disabled={busy} className={clsx(btnClass(variant, size), className)}>
      {busy && <span className="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      {preparing && !pending ? 'Please wait…' : pending ? pendingText ?? 'Saving…' : children}
    </button>
  );
}

export function FormError({ name }: { name: string }) {
  const err = useFieldError(name);
  return err ? <p className="mt-1 text-[12px] text-[#d93036]">{err}</p> : null;
}
