import { redirect } from 'next/navigation';
import { AuthShell } from '@/components/auth/AuthShell';
import { ActionForm, Submit, TextField } from '@/components/form';
import { hasUsers, loginAction } from '@/app/actions';
import { currentUser } from '@/lib/auth/current';

export const metadata = { title: 'Sign in' };
export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  if (!(await hasUsers())) redirect('/setup');
  if (await currentUser()) redirect('/');
  return (
    <AuthShell title="Sign in" subtitle="Admin, principal, teachers and parents" footer="Forgot your password? Ask the school admin to reset it.">
      <ActionForm action={loginAction} className="space-y-4">
        <TextField name="email" label="Email" type="email" autoComplete="username" autoFocus placeholder="you@school.edu" />
        <TextField name="password" label="Password" type="password" autoComplete="current-password" />
        <Submit className="w-full" pendingText="Signing in…">Continue</Submit>
      </ActionForm>
    </AuthShell>
  );
}
