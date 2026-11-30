import { requireUser } from '@/lib/auth/current';
import { ROLE_LABEL } from '@/lib/services/access';
import { Avatar, Card, DL, PageHeader } from '@/components/ui';
import { ActionForm, Submit, TextField } from '@/components/form';
import { changeOwnPasswordAction } from '@/app/actions';

export const metadata = { title: 'Account' };

export default async function AccountPage() {
  const u = await requireUser();
  return (
    <>
      <PageHeader title="Account" subtitle="Your profile and password" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Profile">
          <div className="mb-5 flex items-center gap-3"><Avatar name={u.name} size="lg" /><div><p className="text-[16px] font-semibold text-ink">{u.name}</p><p className="text-muted">{u.email}</p></div></div>
          <DL items={[['Role', ROLE_LABEL[u.role]], ['Staff record', u.staffId ? 'Linked' : 'Not linked']]} />
        </Card>
        <Card title="Change password" description="You will stay signed in here; other devices are signed out.">
          <ActionForm action={changeOwnPasswordAction} resetOnSuccess className="space-y-4">
            <TextField name="password" label="New password" type="password" required autoComplete="new-password" hint="At least 8 characters" />
            <TextField name="confirm" label="Confirm new password" type="password" required autoComplete="new-password" />
            <div className="flex justify-end"><Submit>Update password</Submit></div>
          </ActionForm>
        </Card>
      </div>
    </>
  );
}
