'use client';

import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { addDays } from '@/lib/dates';

/** A date field with previous/next day buttons, kept in the URL as ?date=. */
export function DatePicker({ value, max }: { value: string; max: string }) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const go = (d: string) => {
    const q = new URLSearchParams(sp);
    q.set('date', d);
    router.replace(`${path}?${q}`);
  };
  const btn = 'grid size-9 place-items-center rounded-md border border-line-strong bg-white text-muted hover:bg-subtle hover:text-ink disabled:opacity-40';
  return (
    <div className="flex items-center gap-1">
      <button type="button" aria-label="Previous day" className={btn} onClick={() => go(addDays(value, -1))}><ChevronLeft className="size-4" /></button>
      <input type="date" value={value} max={max} aria-label="Date" onChange={(e) => { e.stopPropagation(); if (e.target.value) go(e.target.value); }} className="input w-auto" />
      <button type="button" aria-label="Next day" className={btn} disabled={value >= max} onClick={() => go(addDays(value, 1))}><ChevronRight className="size-4" /></button>
    </div>
  );
}
