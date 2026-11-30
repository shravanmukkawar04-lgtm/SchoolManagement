'use client';

import { useState } from 'react';
import { FormDialog } from '@/components/Modal';
import { SelectField, TextField } from '@/components/form';
import { resetUserPasswordAction, saveUserAction } from '@/app/actions';
import type { Role } from '@/lib/db/schema';

type StaffOpt = { id: number; name: string; empCode: string; userId: number | null };

const ROLES = [
  { value: 'admin', label: 'Admin — everything, including logins and settings' },
  { value: 'principal', label: 'Principal — runs the school, approves leave' },
  { value: 'teacher', label: 'Teacher — own classes, own attendance' },
  { value: 'parent', label: 'Parent — their children only' },
];

export function UserDialog({ user, staff, trigger, variant }: { user?: { id: number; name: string; email: string; role: Role; staffId: number | null }; staff: StaffOpt[]; trigger: React.ReactNode; variant?: 'primary' | 'link' }) {
  const [role, setRole] = useState<string>(user?.role ?? 'teacher');
  const staffOpts = staff.filter((s) => !s.userId || s.userId === user?.id).map((s) => ({ value: s.id, label: `${s.name} · ${s.empCode}` }));
  return (
    <FormDialog trigger={trigger} variant={variant} title={user ? 'Edit user' : 'New user'} action={saveUserAction} submitLabel={user ? 'Save' : 'Create user'}>
      {user && <input type="hidden" name="id" value={user.id} />}
      <TextField name="name" label="Name" required defaultValue={user?.name} />
      <TextField name="email" label="Email" type="email" required defaultValue={user?.email} autoComplete="off" />
      {!user && <TextField name="password" label="Password" type="password" required autoComplete="new-password" hint="At least 8 characters. Share it with the user." />}
      <SelectField name="role" label="Role" required options={ROLES} value={role} onChange={(e) => setRole(e.target.value)} />
      {role !== 'parent' && (
        <SelectField name="staffId" label="Staff record" placeholder="Not linked" options={staffOpts} defaultValue={user?.staffId ?? ''}
          hint="Links the login to a staff member: needed for check-in, own leave and class-teacher access" />
      )}
    </FormDialog>
  );
}

export function ResetPasswordDialog({ id, name }: { id: number; name: string }) {
  return (
    <FormDialog trigger="Reset password" variant="link" title={`Reset password for ${name}`} subtitle="They are signed out everywhere." action={resetUserPasswordAction} submitLabel="Reset password">
      <input type="hidden" name="id" value={id} />
      <TextField name="password" label="New password" type="password" required autoComplete="new-password" hint="At least 8 characters" />
    </FormDialog>
  );
}
