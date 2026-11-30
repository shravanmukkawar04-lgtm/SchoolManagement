'use client';

import { useRouter, usePathname } from 'next/navigation';
import { useRef } from 'react';
import { Search } from 'lucide-react';

/** A GET form that updates the URL as soon as a field changes (search waits for a short pause). */
export function FilterBar({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const ref = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const go = () => {
    const fd = new FormData(ref.current!);
    const q = new URLSearchParams();
    for (const [k, v] of fd.entries()) if (typeof v === 'string' && v !== '') q.set(k, v);
    router.replace(`${path}${q.size ? `?${q}` : ''}`);
  };
  return (
    <form ref={ref} onSubmit={(e) => { e.preventDefault(); go(); }}
      onChange={(e) => {
        clearTimeout(timer.current);
        timer.current = setTimeout(go, (e.target as HTMLElement).getAttribute('type') === 'search' ? 300 : 0);
      }}
      className="mb-4 flex flex-wrap items-center gap-2">
      {children}
    </form>
  );
}

export function SearchInput({ defaultValue, placeholder }: { defaultValue?: string; placeholder: string }) {
  return (
    <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-faint" />
      <input type="search" name="q" defaultValue={defaultValue} placeholder={placeholder} aria-label="Search" className="input pl-8" />
    </div>
  );
}

export function FilterSelect({ name, defaultValue, options, all }: { name: string; defaultValue?: string; options: { value: string | number; label: string }[]; all: string }) {
  return (
    <select name={name} defaultValue={defaultValue ?? ''} aria-label={all} className="input w-auto min-w-[150px]">
      <option value="">{all}</option>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}
