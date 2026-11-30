'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';

/**
 * The phone menu. The drawer is rendered into <body>: inside the blurred header,
 * `position: fixed` would be relative to the header and the page would cover the links.
 */
export function MobileNav({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', k);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', k); };
  }, [open]);
  return (
    <>
      <button type="button" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)} className="-ml-1 grid size-9 place-items-center rounded-md text-muted hover:bg-subtle lg:hidden">
        <Menu className="size-5" />
      </button>
      {open && createPortal(
        <div className="fixed inset-0 z-50 lg:hidden" onClick={(e) => { if ((e.target as HTMLElement).closest('a')) setOpen(false); }}>
          <div className="absolute inset-0 bg-black/30" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-line bg-white p-3 [padding-bottom:max(12px,env(safe-area-inset-bottom))] [padding-top:max(12px,env(safe-area-inset-top))]">
            <button type="button" aria-label="Close menu" onClick={() => setOpen(false)} className="mb-2 self-end rounded-md p-1.5 text-muted hover:bg-subtle"><X className="size-5" /></button>
            {children}
          </aside>
        </div>,
        document.body,
      )}
    </>
  );
}
