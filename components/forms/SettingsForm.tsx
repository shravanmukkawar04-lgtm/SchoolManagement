'use client';

import { ActionForm, Submit, TextField, useFieldError } from '@/components/form';
import { saveSettingsAction } from '@/app/actions';
import { WEEKDAYS } from '@/lib/dates';
import type { Settings } from '@/lib/services/settings';

function WorkingDays({ value }: { value: number[] }) {
  const err = useFieldError('workingDays');
  return (
    <fieldset>
      <legend className="mb-1.5 text-[13px] font-medium text-ink">Working days</legend>
      <div className="flex flex-wrap gap-1.5">
        {WEEKDAYS.map((d, i) => (
          <label key={d} className="cursor-pointer">
            <input type="checkbox" name="workingDays" value={i + 1} defaultChecked={value.includes(i + 1)} className="peer sr-only" />
            <span className="inline-flex h-8 items-center rounded-md border border-line-strong bg-white px-3 text-[13px] text-muted transition-colors peer-checked:border-ink peer-checked:bg-ink peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-accent">{d.slice(0, 3)}</span>
          </label>
        ))}
      </div>
      {err ? <p className="mt-1 text-[12px] text-[#d93036]">{err}</p> : <p className="mt-1 text-[12px] text-muted">Use Holidays for one-off closures or extra working days.</p>}
    </fieldset>
  );
}

export function SettingsForm({ s }: { s: Settings }) {
  return (
    <ActionForm action={saveSettingsAction} className="space-y-8">
      <Section title="School" description="Shown in the sidebar and on reports.">
        <TextField name="schoolName" label="School name" required defaultValue={s.schoolName} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField name="academicYearStart" label="Academic year starts" type="date" defaultValue={s.academicYearStart ?? ''} />
          <TextField name="academicYearEnd" label="Academic year ends" type="date" defaultValue={s.academicYearEnd ?? ''} />
        </div>
      </Section>
      <Section title="Attendance" description="Rules for school days, percentages and late arrival.">
        <WorkingDays value={s.workingDays} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField name="minAttendancePct" label="Required attendance (%)" type="number" min={1} max={100} required defaultValue={s.minAttendancePct} hint="Students below this are flagged" />
          <TextField name="staffLateAfter" label="Staff late after" type="time" required defaultValue={s.staffLateAfter.slice(0, 5)} hint="Check-ins after this time are marked late" />
        </div>
      </Section>
      <div className="flex justify-end border-t border-line pt-5"><Submit>Save settings</Submit></div>
    </ActionForm>
  );
}

function Section({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-6 md:grid-cols-[220px_1fr]">
      <div><h2 className="text-[14px] font-semibold">{title}</h2><p className="mt-1 text-[13px] text-muted">{description}</p></div>
      <div className="space-y-4">{children}</div>
    </div>
  );
}
