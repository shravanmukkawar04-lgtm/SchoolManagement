'use client';

import { useState } from 'react';
import { Menu, X } from 'lucide-react';

export function MobileNav({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" aria-label="Open menu" onClick={() => setOpen(true)} className="grid size-8 place-items-center rounded-md text-muted hover:bg-subtle lg:hidden">
        <Menu className="size-[18px]" />
      </button>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" onClick={(e) => { if ((e.target as HTMLElement).closest('a')) setOpen(false); }}>
          <div className="absolute inset-0 bg-black/30" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-64 flex-col border-r border-line bg-white p-3">
            <button type="button" aria-label="Close menu" onClick={() => setOpen(false)} className="mb-2 self-end rounded-md p-1 text-muted hover:bg-subtle"><X className="size-4" /></button>
            {children}
          </aside>
        </div>
      )}
    </>
  );
}
