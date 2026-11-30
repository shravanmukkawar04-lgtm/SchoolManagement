'use client';

import { FormDialog } from '@/components/Modal';
import { SelectField, TextField } from '@/components/form';
import { saveHolidayAction } from '@/app/actions';

export function HolidayDialog({ holiday: h, trigger, variant }: { holiday?: { id: number; name: string; kind: string; startDate: string; endDate: string }; trigger: React.ReactNode; variant?: 'primary' | 'secondary' | 'link' }) {
  return (
    <FormDialog trigger={trigger} variant={variant} title={h ? 'Edit holiday' : 'Add holiday'} action={saveHolidayAction}>
      {h && <input type="hidden" name="id" value={h.id} />}
      <TextField name="name" label="Name" required defaultValue={h?.name} placeholder="e.g. Diwali vacation" />
      <SelectField name="kind" label="Type" options={[{ value: 'holiday', label: 'Holiday' }, { value: 'vacation', label: 'Vacation' }, { value: 'working_day', label: 'Extra working day' }]} defaultValue={h?.kind ?? 'holiday'} />
      <div className="grid grid-cols-2 gap-4">
        <TextField name="startDate" label="From" type="date" required defaultValue={h?.startDate} />
        <TextField name="endDate" label="To" type="date" defaultValue={h?.endDate} hint="Leave empty for one day" />
      </div>
    </FormDialog>
  );
}
