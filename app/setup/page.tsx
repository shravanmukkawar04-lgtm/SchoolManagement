import { redirect } from 'next/navigation';
import { AuthShell } from '@/components/auth/AuthShell';
import { ActionForm, Submit, TextField } from '@/components/form';
import { hasUsers, setupAction } from '@/app/actions';

export const metadata = { title: 'Set up' };
export const dynamic = 'force-dynamic';

export default async function SetupPage() {
  if (await hasUsers()) redirect('/login');
  return (
    <AuthShell title="Create the admin account" subtitle="This is the first account. It can add staff, teachers and parents.">
      <ActionForm action={setupAction} className="space-y-4">
        <TextField name="name" label="Your name" autoFocus />
        <TextField name="email" label="Email" type="email" autoComplete="username" />
        <TextField name="password" label="Password" type="password" autoComplete="new-password" hint="At least 8 characters" />
        <Submit className="w-full" pendingText="Creating…">Create account</Submit>
      </ActionForm>
    </AuthShell>
  );
}
