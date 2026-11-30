import { requireAdminPage } from '@/lib/auth/current';
import { getDb } from '@/lib/db';
import { getSettings } from '@/lib/services/settings';
import { Card, PageHeader } from '@/components/ui';
import { SettingsForm } from '@/components/forms/SettingsForm';

export const metadata = { title: 'Settings' };

export default async function SettingsPage() {
  await requireAdminPage();
  const s = await getSettings(await getDb());
  return (
    <>
      <PageHeader title="Settings" subtitle="School details and attendance rules" />
      <Card><SettingsForm s={s} /></Card>
    </>
  );
}
