'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import clsx from 'clsx';
import { btnClass, type BtnVariant } from './btn';
import { ActionForm, Submit } from './form';
import type { ActionState } from '@/app/actions/state';

/** A dialog over the page: a sheet from the bottom on phones, centred on larger screens. */
export function Modal({ title, subtitle, onClose, children, wide }: { title: string; subtitle?: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = prev; };
  }, [onClose]);
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label={title}
        className={clsx('flex max-h-[92dvh] w-full flex-col rounded-t-xl border border-line bg-white shadow-[0_16px_70px_rgba(0,0,0,0.2)] sm:rounded-xl', wide ? 'sm:max-w-2xl' : 'sm:max-w-md')}>
        <header className="flex items-start justify-between gap-3 px-6 pb-2 pt-5">
          <div>
            <h2 className="text-[17px] font-semibold">{title}</h2>
            {subtitle && <p className="mt-1 text-[13.5px] text-muted">{subtitle}</p>}
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="-m-1 rounded-md p-1 text-muted transition-colors hover:bg-subtle hover:text-ink"><X className="size-4" /></button>
        </header>
        <div className="overflow-y-auto px-6 pb-6 pt-3">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

/** Buttons pinned to the bottom of the dialog. */
export function ModalFooter({ children }: { children: React.ReactNode }) {
  return <div className="pb-safe sticky -bottom-6 -mx-6 -mb-6 mt-6 flex justify-end gap-2 border-t border-line bg-canvas px-6 pt-3.5 [padding-bottom:max(14px,env(safe-area-inset-bottom))]">{children}</div>;
}

/**
 * A button that opens a dialog with a form. The form's action runs a server action; on success the dialog closes.
 * `children` receives a `close` function for a Cancel button.
 */
export function FormDialog({ trigger, title, subtitle, action, children, wide, variant = 'primary', size = 'md', triggerClassName, submitLabel = 'Save', submitVariant = 'primary' }: {
  trigger: React.ReactNode; title: string; subtitle?: string; wide?: boolean;
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  children: React.ReactNode; variant?: BtnVariant | 'link'; size?: 'sm' | 'md'; triggerClassName?: string; submitLabel?: string; submitVariant?: BtnVariant;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}
        className={clsx(variant === 'link' ? 'text-[13px] font-medium text-ink underline-offset-4 hover:underline' : btnClass(variant, size), triggerClassName)}>
        {trigger}
      </button>
      {open && (
        <Modal title={title} subtitle={subtitle} wide={wide} onClose={() => setOpen(false)}>
          <ActionForm action={action} onSuccess={() => setOpen(false)}>
            <div className="space-y-4">{children}</div>
            <ModalFooter>
              <button type="button" className={btnClass('secondary')} onClick={() => setOpen(false)}>Cancel</button>
              <Submit variant={submitVariant}>{submitLabel}</Submit>
            </ModalFooter>
          </ActionForm>
        </Modal>
      )}
    </>
  );
}

/** A small action that asks for confirmation first (delete, deactivate…). Hidden fields go in `fields`. */
export function ConfirmButton({ action, fields, label, title, body, confirmLabel, variant = 'secondary', size = 'sm', danger = false }: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>; fields: Record<string, string | number>;
  label: React.ReactNode; title: string; body: React.ReactNode; confirmLabel: string; variant?: BtnVariant | 'link'; size?: 'sm' | 'md'; danger?: boolean;
}) {
  return (
    <FormDialog trigger={label} title={title} action={action} variant={variant} size={size} submitLabel={confirmLabel} submitVariant={danger ? 'danger' : 'primary'}>
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <p className="text-[14px] text-body">{body}</p>
    </FormDialog>
  );
}
