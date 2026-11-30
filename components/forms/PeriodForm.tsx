'use client';

import { FormDialog } from '@/components/Modal';
import { TextField } from '@/components/form';
import { savePeriodAction } from '@/app/actions';

export function PeriodDialog({ period, trigger, variant }: { period?: { id: number; label: string; startTime: string; endTime: string; isBreak: boolean }; trigger: React.ReactNode; variant?: 'primary' | 'secondary' | 'link' }) {
  return (
    <FormDialog trigger={trigger} variant={variant} title={period ? 'Edit period' : 'New period'} action={savePeriodAction}>
      {period && <input type="hidden" name="id" value={period.id} />}
      <TextField name="label" label="Label" required defaultValue={period?.label} placeholder="e.g. Period 1" />
      <div className="grid grid-cols-2 gap-4">
        <TextField name="startTime" label="Starts" type="time" required defaultValue={period?.startTime.slice(0, 5)} />
        <TextField name="endTime" label="Ends" type="time" required defaultValue={period?.endTime.slice(0, 5)} />
      </div>
      <label className="flex items-center gap-2 text-[13.5px] text-ink">
        <input type="checkbox" name="isBreak" defaultChecked={period?.isBreak} className="size-4 accent-black" /> This is a break (recess, lunch)
      </label>
    </FormDialog>
  );
}
