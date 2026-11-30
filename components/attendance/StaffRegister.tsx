'use client';

import { useState } from 'react';
import clsx from 'clsx';
import { ActionForm, Submit } from '@/components/form';
import { Avatar } from '@/components/ui';
import { markStaffAttendanceAction } from '@/app/actions';
import type { StaffStatus } from '@/lib/db/schema';

const OPTIONS: { value: StaffStatus; label: string }[] = [
  { value: 'present', label: 'Present' }, { value: 'late', label: 'Late' }, { value: 'half_day', label: 'Half day' }, { value: 'absent', label: 'Absent' }, { value: 'on_leave', label: 'On leave' },
];

type Row = { id: number; name: string; designation: string; department: string | null; status: StaffStatus | null; checkIn: string | null; checkOut: string | null; onLeave: boolean };

/** Principal/admin view: mark or correct every staff member's status and times for one day. */
export function StaffRegister({ date, rows }: { date: string; rows: Row[] }) {
  const [state, setState] = useState(() => new Map(rows.map((r) => [r.id, { status: r.status ?? (r.onLeave ? 'on_leave' : null), checkIn: r.checkIn?.slice(0, 5) ?? '', checkOut: r.checkOut?.slice(0, 5) ?? '' }])));
  const set = (id: number, patch: Partial<{ status: StaffStatus | null; checkIn: string; checkOut: string }>) => setState((m) => new Map(m).set(id, { ...m.get(id)!, ...patch }));
  const entries = JSON.stringify([...state.entries()].filter(([, v]) => v.status).map(([staffId, v]) => ({ staffId, status: v.status, checkIn: v.checkIn || null, checkOut: v.checkOut || null })));
  const unmarked = [...state.values()].filter((v) => !v.status).length;
  return (
    <ActionForm action={markStaffAttendanceAction}>
      <input type="hidden" name="date" value={date} />
      <input type="hidden" name="entries" value={entries} />
      <div className="overflow-hidden rounded-lg border border-line bg-white">
        {/* Phones: one card per person */}
        <ul className="divide-y divide-line sm:hidden">
          {rows.map((r) => {
            const v = state.get(r.id)!;
            const noTimes = v.status === 'absent' || v.status === 'on_leave';
            return (
              <li key={r.id} className="space-y-2.5 px-4 py-3.5">
                <span className="flex items-center gap-2.5">
                  <Avatar name={r.name} size="sm" />
                  <span className="min-w-0"><span className="block truncate font-medium text-ink">{r.name}</span><span className="block truncate text-[12px] text-muted">{r.designation}{r.onLeave ? ' · approved leave' : ''}</span></span>
                </span>
                <select aria-label={`Status for ${r.name}`} value={v.status ?? ''} onChange={(e) => set(r.id, { status: (e.target.value || null) as StaffStatus | null })} className={clsx('input', !v.status && 'text-faint')}>
                  <option value="">Not marked</option>
                  {OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
                {!noTimes && (
                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-[12px] text-muted">Check-in<input type="time" value={v.checkIn} onChange={(e) => set(r.id, { checkIn: e.target.value })} className="input mt-1" /></label>
                    <label className="text-[12px] text-muted">Check-out<input type="time" value={v.checkOut} onChange={(e) => set(r.id, { checkOut: e.target.value })} className="input mt-1" /></label>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <div className="hidden overflow-x-auto sm:block">
          <table className="table">
            <thead><tr><th>Staff member</th><th>Status</th><th>Check-in</th><th>Check-out</th></tr></thead>
            <tbody>{rows.map((r) => {
              const v = state.get(r.id)!;
              const noTimes = v.status === 'absent' || v.status === 'on_leave';
              return (
                <tr key={r.id}>
                  <td>
                    <span className="flex items-center gap-2.5">
                      <Avatar name={r.name} size="sm" />
                      <span><span className="block font-medium text-ink">{r.name}</span><span className="block text-[12px] text-muted">{r.designation}{r.department ? ` · ${r.department}` : ''}{r.onLeave ? ' · approved leave' : ''}</span></span>
                    </span>
                  </td>
                  <td>
                    <select aria-label={`Status for ${r.name}`} value={v.status ?? ''} onChange={(e) => set(r.id, { status: (e.target.value || null) as StaffStatus | null })}
                      className={clsx('input h-8 w-36 text-[13px]', !v.status && 'text-faint')}>
                      <option value="">Not marked</option>
                      {OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </td>
                  <td><input type="time" aria-label={`Check-in for ${r.name}`} value={noTimes ? '' : v.checkIn} disabled={noTimes} onChange={(e) => set(r.id, { checkIn: e.target.value })} className="input h-8 w-32 text-[13px]" /></td>
                  <td><input type="time" aria-label={`Check-out for ${r.name}`} value={noTimes ? '' : v.checkOut} disabled={noTimes} onChange={(e) => set(r.id, { checkOut: e.target.value })} className="input h-8 w-32 text-[13px]" /></td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
        <div className="pb-safe sticky bottom-0 z-[5] flex items-center justify-between gap-3 border-t border-line bg-canvas/95 px-4 py-3 backdrop-blur sm:static sm:px-5">
          <p className="text-[12.5px] text-muted">{unmarked ? `${unmarked} not marked — they are left as they are` : 'Everyone marked'}</p>
          <Submit pendingText="Saving…">Save</Submit>
        </div>
      </div>
    </ActionForm>
  );
}
