'use client';

import { FormDialog } from '@/components/Modal';
import { SelectField, TextArea, TextField } from '@/components/form';
import { saveStudentAction } from '@/app/actions';
import type { Student } from '@/lib/services/students';

type Opt = { value: number; label: string };

export function StudentDialog({ student, classes, parents, trigger, variant }: { student?: Student; classes: Opt[]; parents: Opt[]; trigger: React.ReactNode; variant?: 'primary' | 'secondary' }) {
  const s = student;
  return (
    <FormDialog trigger={trigger} variant={variant} title={s ? 'Edit student' : 'Add student'} wide action={saveStudentAction} submitLabel={s ? 'Save changes' : 'Add student'}>
      {s && <input type="hidden" name="id" value={s.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="name" label="Full name" required defaultValue={s?.name} className="sm:col-span-2" />
        <TextField name="admissionNo" label="Admission no." required defaultValue={s?.admissionNo} />
        <TextField name="rollNo" label="Roll no." inputMode="numeric" defaultValue={s?.rollNo ?? ''} />
        <SelectField name="classId" label="Class" placeholder="Not assigned" options={classes} defaultValue={s?.classId ?? ''} />
        <SelectField name="gender" label="Gender" placeholder="—" options={[{ value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }, { value: 'other', label: 'Other' }]} defaultValue={s?.gender ?? ''} />
        <TextField name="dob" label="Date of birth" type="date" defaultValue={s?.dob ?? ''} />
      </div>
      <div className="border-t border-line pt-4">
        <p className="mb-3 text-[13px] font-medium text-ink">Parent / guardian</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField name="guardianName" label="Name" defaultValue={s?.guardianName ?? ''} />
          <TextField name="guardianPhone" label="Phone" inputMode="tel" defaultValue={s?.guardianPhone ?? ''} />
          <TextField name="guardianEmail" label="Email" type="email" defaultValue={s?.guardianEmail ?? ''} />
          <SelectField name="parentUserId" label="Parent login" placeholder="None" options={parents} defaultValue={s?.parentUserId ?? ''} hint="Lets the parent see attendance and apply for leave" />
          <TextArea name="address" label="Address" rows={2} defaultValue={s?.address ?? ''} className="sm:col-span-2" />
        </div>
      </div>
    </FormDialog>
  );
}
