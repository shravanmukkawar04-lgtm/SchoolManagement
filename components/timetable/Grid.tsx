'use client';

import { useState } from 'react';
import clsx from 'clsx';
import { Plus } from 'lucide-react';
import { Modal, ModalFooter } from '@/components/Modal';
import { ActionForm, SelectField, Submit } from '@/components/form';
import { btnClass } from '@/components/btn';
import { clearSlotAction, saveSlotAction } from '@/app/actions';
import { formatTime, WEEKDAYS } from '@/lib/dates';

type Period = { id: number; label: string; startTime: string; endTime: string; isBreak: boolean };
type Entry = { day: number; periodId: number; subjectId: number; subjectName: string; subjectCode: string; teacherId: number | null; teacherName: string | null; className: string; section: string };
type Opt = { value: number; label: string };

/**
 * The week as a grid: periods down, days across. In class mode a manager can click a cell to set the subject and teacher.
 * Subject choices come from the class's allocations, with the allocated teacher picked by default.
 */
export function TimetableGrid({ periods, entries, mode, days, edit }: {
  periods: Period[]; entries: Entry[]; mode: 'class' | 'teacher'; days: number[];
  edit?: { classId: number; subjects: (Opt & { teacherId: number | null })[]; teachers: Opt[] };
}) {
  const [slot, setSlot] = useState<{ day: number; period: Period; entry?: Entry } | null>(null);
  const todayIso = ((new Date().getDay() + 6) % 7) + 1;
  const [day, setDay] = useState(days.includes(todayIso) ? todayIso : days[0]);
  const [subjectId, setSubjectId] = useState<number | ''>('');
  const at = (d: number, p: number) => entries.find((e) => e.day === d && e.periodId === p);

  if (!periods.length) return <p className="px-5 py-10 text-center text-[13px] text-muted">No periods yet. Set up the bell schedule first.</p>;

  const openSlot = (d: number, p: Period, e?: Entry) => { setSlot({ day: d, period: p, entry: e }); setSubjectId(e?.subjectId ?? ''); };

  return (
    <div>
      {/* Phones: one day at a time */}
      <div className="sm:hidden">
        <div className="flex gap-1 overflow-x-auto border-b border-line px-3 py-2.5" role="tablist">
          {days.map((d) => (
            <button key={d} type="button" role="tab" aria-selected={d === day} onClick={() => setDay(d)}
              className={clsx('h-8 shrink-0 rounded-full px-3.5 text-[13px] font-medium transition-colors', d === day ? 'bg-ink text-white' : 'text-muted hover:bg-subtle')}>
              {WEEKDAYS[d - 1].slice(0, 3)}
            </button>
          ))}
        </div>
        <ul className="divide-y divide-line">
          {periods.map((p) => {
            const e = at(day, p.id);
            const body = (
              <div className="flex items-center gap-3 px-4 py-3">
                <div className="w-[88px] shrink-0">
                  <p className="text-[12.5px] font-medium text-ink">{p.label}</p>
                  <p className="num text-[11.5px] text-muted">{formatTime(p.startTime)}</p>
                </div>
                {p.isBreak ? <span className="text-[13px] text-faint">Break</span>
                  : e ? (
                    <div className="min-w-0 flex-1 rounded-md border border-[#d1e9ff] bg-[#f5faff] px-3 py-2">
                      <p className="truncate font-medium text-ink">{e.subjectName}</p>
                      <p className="truncate text-[12px] text-muted">{mode === 'class' ? e.teacherName ?? 'No teacher' : (e.section ? `${e.className} – ${e.section}` : e.className)}</p>
                    </div>
                  ) : <span className="flex-1 text-[13px] text-faint">{edit ? 'Tap to add' : 'Free'}</span>}
              </div>
            );
            return <li key={p.id} className={p.isBreak ? 'bg-canvas' : ''}>{edit && !p.isBreak ? <button type="button" className="block w-full text-left" onClick={() => openSlot(day, p, e)}>{body}</button> : body}</li>;
          })}
        </ul>
      </div>
      <div className="hidden overflow-x-auto sm:block">
      <table className="w-full min-w-[720px] border-collapse text-[13px]">
        <thead>
          <tr>
            <th className="w-40 border-b border-line bg-canvas px-4 py-2.5 text-left text-[12px] font-medium text-muted">Period</th>
            {days.map((d) => <th key={d} className="border-b border-l border-line bg-canvas px-3 py-2.5 text-left text-[12px] font-medium text-muted">{WEEKDAYS[d - 1]}</th>)}
          </tr>
        </thead>
        <tbody>
          {periods.map((p) => (
            <tr key={p.id}>
              <td className="border-b border-line px-4 py-2.5 align-top">
                <p className="font-medium text-ink">{p.label}</p>
                <p className="num whitespace-nowrap text-[11.5px] text-muted">{formatTime(p.startTime)} – {formatTime(p.endTime)}</p>
              </td>
              {p.isBreak ? (
                <td colSpan={days.length} className="border-b border-l border-line bg-[repeating-linear-gradient(135deg,#fafafa,#fafafa_6px,#f4f4f5_6px,#f4f4f5_12px)] px-3 text-center text-[12px] text-muted">{p.label}</td>
              ) : days.map((d) => {
                const e = at(d, p.id);
                const content = e ? (
                  <div className="rounded-md border border-line bg-white px-2.5 py-1.5 text-left">
                    <p className="truncate font-medium text-ink">{e.subjectName}</p>
                    <p className="truncate text-[11.5px] text-muted">{mode === 'class' ? e.teacherName ?? 'No teacher' : (e.section ? `${e.className} – ${e.section}` : e.className)}</p>
                  </div>
                ) : edit ? (
                  <div className="grid h-[46px] place-items-center rounded-md border border-dashed border-line text-faint opacity-0 transition-opacity group-hover:opacity-100"><Plus className="size-4" /></div>
                ) : <div className="h-[46px]" />;
                return (
                  <td key={d} className="border-b border-l border-line p-1.5 align-top">
                    {edit ? (
                      <button type="button" className={clsx('group block w-full rounded-md text-left', e && 'hover:opacity-80')} aria-label={`${WEEKDAYS[d - 1]} ${p.label}`}
                        onClick={() => openSlot(d, p, e)}>
                        {content}
                      </button>
                    ) : content}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      </div>

      {slot && edit && (
        <Modal title={`${WEEKDAYS[slot.day - 1]} · ${slot.period.label}`} subtitle={`${formatTime(slot.period.startTime)} – ${formatTime(slot.period.endTime)}`} onClose={() => setSlot(null)}>
          {edit.subjects.length === 0 ? (
            <p className="text-[13.5px] text-muted">Allocate subjects to this class first (Subjects tab).</p>
          ) : (
            <ActionForm action={saveSlotAction} onSuccess={() => setSlot(null)}>
              <input type="hidden" name="classId" value={edit.classId} />
              <input type="hidden" name="day" value={slot.day} />
              <input type="hidden" name="periodId" value={slot.period.id} />
              <div className="space-y-4">
                <SelectField name="subjectId" label="Subject" required placeholder="Choose…" options={edit.subjects} value={subjectId}
                  onChange={(e) => setSubjectId(Number(e.target.value) || '')} />
                <SelectField key={subjectId} name="teacherId" label="Teacher" placeholder="No teacher" options={edit.teachers}
                  defaultValue={slot.entry && slot.entry.subjectId === subjectId ? slot.entry.teacherId ?? '' : edit.subjects.find((s) => s.value === subjectId)?.teacherId ?? ''} />
              </div>
              <ModalFooter>
                {slot.entry && <ClearSlot classId={edit.classId} day={slot.day} periodId={slot.period.id} onDone={() => setSlot(null)} />}
                <button type="button" className={btnClass('secondary')} onClick={() => setSlot(null)}>Cancel</button>
                <Submit>Save</Submit>
              </ModalFooter>
            </ActionForm>
          )}
        </Modal>
      )}
    </div>
  );
}

function ClearSlot({ classId, day, periodId, onDone }: { classId: number; day: number; periodId: number; onDone: () => void }) {
  return (
    <button type="button" className={clsx(btnClass('danger'), 'mr-auto')} onClick={async () => {
      const fd = new FormData();
      fd.set('classId', String(classId)); fd.set('day', String(day)); fd.set('periodId', String(periodId));
      const r = await clearSlotAction(undefined, fd);
      if (r?.ok) onDone();
    }}>Clear</button>
  );
}
