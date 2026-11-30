'use client';

import { FormDialog } from '@/components/Modal';
import { SelectField, TextArea, TextField } from '@/components/form';
import { saveClassAction, saveDepartmentAction, saveStaffAction, saveSubjectAction } from '@/app/actions';
import type { Staff } from '@/lib/services/staff';

type Opt = { value: number; label: string };

export function StaffDialog({ staff: s, departments, trigger, variant }: { staff?: Staff; departments: Opt[]; trigger: React.ReactNode; variant?: 'primary' | 'secondary' }) {
  return (
    <FormDialog trigger={trigger} variant={variant} title={s ? 'Edit staff member' : 'Register staff member'} wide action={saveStaffAction} submitLabel={s ? 'Save changes' : 'Register'}>
      {s && <input type="hidden" name="id" value={s.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="name" label="Full name" required defaultValue={s?.name} className="sm:col-span-2" />
        <TextField name="empCode" label="Employee code" required defaultValue={s?.empCode} />
        <TextField name="designation" label="Designation" required defaultValue={s?.designation} placeholder="e.g. Senior Teacher" />
        <SelectField name="staffType" label="Type" options={[{ value: 'teaching', label: 'Teaching' }, { value: 'non_teaching', label: 'Non-teaching' }]} defaultValue={s?.staffType ?? 'teaching'} />
        <SelectField name="departmentId" label="Department" placeholder="None" options={departments} defaultValue={s?.departmentId ?? ''} />
        <TextField name="phone" label="Phone" inputMode="tel" defaultValue={s?.phone ?? ''} />
        <TextField name="email" label="Email" type="email" defaultValue={s?.email ?? ''} />
        <TextField name="joinDate" label="Joining date" type="date" defaultValue={s?.joinDate ?? ''} />
      </div>
    </FormDialog>
  );
}

export function DepartmentDialog({ dept, trigger, variant }: { dept?: { id: number; name: string; description: string | null }; trigger: React.ReactNode; variant?: 'primary' | 'secondary' | 'link' }) {
  return (
    <FormDialog trigger={trigger} variant={variant} title={dept ? 'Edit department' : 'New department'} action={saveDepartmentAction}>
      {dept && <input type="hidden" name="id" value={dept.id} />}
      <TextField name="name" label="Name" required defaultValue={dept?.name} placeholder="e.g. Science" />
      <TextArea name="description" label="Description" rows={2} defaultValue={dept?.description ?? ''} />
    </FormDialog>
  );
}

export function ClassDialog({ cls, teachers, trigger, variant }: { cls?: { id: number; name: string; section: string; room: string | null; classTeacherId: number | null }; teachers: Opt[]; trigger: React.ReactNode; variant?: 'primary' | 'secondary' | 'link' }) {
  return (
    <FormDialog trigger={trigger} variant={variant} title={cls ? 'Edit class' : 'New class'} action={saveClassAction}>
      {cls && <input type="hidden" name="id" value={cls.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="name" label="Class" required defaultValue={cls?.name} placeholder="e.g. Grade 5" />
        <TextField name="section" label="Section" defaultValue={cls?.section} placeholder="e.g. A" />
      </div>
      <TextField name="room" label="Room" defaultValue={cls?.room ?? ''} />
      <SelectField name="classTeacherId" label="Class teacher" placeholder="Not assigned" options={teachers} defaultValue={cls?.classTeacherId ?? ''} hint="The class teacher takes daily attendance and approves student leave" />
    </FormDialog>
  );
}

export function SubjectDialog({ subject, trigger, variant }: { subject?: { id: number; name: string; code: string }; trigger: React.ReactNode; variant?: 'primary' | 'secondary' | 'link' }) {
  return (
    <FormDialog trigger={trigger} variant={variant} title={subject ? 'Edit subject' : 'New subject'} action={saveSubjectAction}>
      {subject && <input type="hidden" name="id" value={subject.id} />}
      <TextField name="name" label="Name" required defaultValue={subject?.name} placeholder="e.g. Mathematics" />
      <TextField name="code" label="Code" required defaultValue={subject?.code} placeholder="e.g. MATH" />
    </FormDialog>
  );
}
