'use client';

import { useMemo, useState } from 'react';
import clsx from 'clsx';
import { CheckCheck } from 'lucide-react';
import { ActionForm, Submit } from '@/components/form';
import { btnClass } from '@/components/btn';
import { Avatar } from '@/components/ui';
import { markClassAttendanceAction } from '@/app/actions';
import type { StudentStatus } from '@/lib/db/schema';

const OPTIONS: { value: StudentStatus; short: string; label: string; on: string }[] = [
  { value: 'present', short: 'P', label: 'Present', on: 'bg-[#ecfdf3] text-[#067647] border-[#75e0a7]' },
  { value: 'absent', short: 'A', label: 'Absent', on: 'bg-[#fef3f2] text-[#b42318] border-[#fda29b]' },
  { value: 'late', short: 'L', label: 'Late', on: 'bg-[#fffaeb] text-[#b54708] border-[#fec84b]' },
  { value: 'half_day', short: 'H', label: 'Half day', on: 'bg-[#eff8ff] text-[#175cd3] border-[#84caff]' },
  { value: 'leave', short: 'LV', label: 'Leave', on: 'bg-[#f4f3ff] text-[#5925dc] border-[#bdb4fe]' },
];

type Row = { id: number; name: string; rollNo: number | null; admissionNo: string; status: StudentStatus | null; remark: string | null; onLeave: boolean };

/** The daily register: one row per student, a status for each, an optional remark. Saves the whole class at once. */
export function Register({ classId, date, rows, readOnly }: { classId: number; date: string; rows: Row[]; readOnly?: boolean }) {
  const [state, setState] = useState(() => new Map(rows.map((r) => [r.id, { status: r.status ?? (r.onLeave ? 'leave' : null), remark: r.remark ?? '' }])));
  const set = (id: number, patch: Partial<{ status: StudentStatus | null; remark: string }>) =>
    setState((m) => new Map(m).set(id, { ...m.get(id)!, ...patch }));
  const counts = useMemo(() => {
    const c: Record<string, number> = { present: 0, absent: 0, late: 0, half_day: 0, leave: 0, none: 0 };
    for (const v of state.values()) c[v.status ?? 'none']++;
    return c;
  }, [state]);
  const entries = JSON.stringify([...state.entries()].filter(([, v]) => v.status).map(([studentId, v]) => ({ studentId, status: v.status, remark: v.remark || null })));

  return (
    <ActionForm action={markClassAttendanceAction}>
      <input type="hidden" name="classId" value={classId} />
      <input type="hidden" name="date" value={date} />
      <input type="hidden" name="entries" value={entries} />
      <div className="overflow-hidden rounded-lg border border-line bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-muted">
            {OPTIONS.map((o) => <span key={o.value}>{o.label} <span className="num font-medium text-ink">{counts[o.value]}</span></span>)}
            <span>Unmarked <span className={clsx('num font-medium', counts.none ? 'text-[#d93036]' : 'text-ink')}>{counts.none}</span></span>
          </div>
          {!readOnly && (
            <button type="button" className={btnClass('secondary', 'sm')}
              onClick={() => setState((m) => new Map([...m].map(([id, v]) => [id, v.status ? v : { ...v, status: 'present' }])))}>
              <CheckCheck className="size-4" /> Mark rest present
            </button>
          )}
        </div>
        <ul className="divide-y divide-line">
          {rows.map((r) => {
            const v = state.get(r.id)!;
            return (
              <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-5 sm:py-2.5">
                <span className="num w-7 text-[12.5px] text-muted">{r.rollNo ?? '—'}</span>
                <span className="flex min-w-[180px] flex-1 items-center gap-2.5">
                  <Avatar name={r.name} size="sm" />
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-ink">{r.name}</span>
                    {r.onLeave && <span className="block text-[11.5px] text-[#6938ef]">On approved leave</span>}
                  </span>
                </span>
                <div role="radiogroup" aria-label={`Status for ${r.name}`} className="grid w-full grid-cols-5 gap-1 sm:flex sm:w-auto">
                  {OPTIONS.map((o) => (
                    <button key={o.value} type="button" role="radio" aria-checked={v.status === o.value} title={o.label} disabled={readOnly}
                      onClick={() => set(r.id, { status: o.value })}
                      className={clsx('h-10 min-w-9 rounded-md border px-2 text-[13px] font-medium transition-colors sm:h-8 sm:text-[12.5px]',
                        v.status === o.value ? o.on : 'border-line bg-white text-muted hover:border-line-strong hover:text-ink')}>
                      {o.short}
                    </button>
                  ))}
                </div>
                <input value={v.remark} onChange={(e) => set(r.id, { remark: e.target.value })} disabled={readOnly} placeholder="Remark"
                  aria-label={`Remark for ${r.name}`} maxLength={200} className="input h-9 w-full text-[13px] sm:h-8 sm:w-44" />
              </li>
            );
          })}
        </ul>
        {!readOnly && (
          <div className="pb-safe sticky bottom-0 z-[5] flex items-center justify-between gap-3 border-t border-line bg-canvas/95 px-4 py-3 backdrop-blur sm:static sm:px-5">
            <p className="text-[12.5px] text-muted">{counts.none ? `${counts.none} student${counts.none === 1 ? '' : 's'} still unmarked` : 'All students marked'}</p>
            <Submit pendingText="Saving…">Save attendance</Submit>
          </div>
        )}
      </div>
    </ActionForm>
  );
}
