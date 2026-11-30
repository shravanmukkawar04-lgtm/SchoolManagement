'use client';

import { FormDialog } from '@/components/Modal';
import { SelectField } from '@/components/form';
import { allocateSubjectAction } from '@/app/actions';

type Opt = { value: number; label: string };

export function AllocateDialog({ classId, subjects, teachers, trigger, current, variant }: { classId: number; subjects: Opt[]; teachers: Opt[]; trigger: React.ReactNode; current?: { subjectId: number; teacherId: number | null }; variant?: 'primary' | 'secondary' | 'link' }) {
  return (
    <FormDialog trigger={trigger} variant={variant} title={current ? 'Change teacher' : 'Allocate subject'} action={allocateSubjectAction}>
      <input type="hidden" name="classId" value={classId} />
      {current ? <input type="hidden" name="subjectId" value={current.subjectId} /> : <SelectField name="subjectId" label="Subject" required placeholder="Choose…" options={subjects} />}
      <SelectField name="teacherId" label="Teacher" placeholder="Not assigned" options={teachers} defaultValue={current?.teacherId ?? ''} />
    </FormDialog>
  );
}
