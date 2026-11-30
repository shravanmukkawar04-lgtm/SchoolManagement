import { Plus } from 'lucide-react';
import { requireAdminPage } from '@/lib/auth/current';
import { getDb } from '@/lib/db';
import { listUsers } from '@/lib/services/users';
import { linkableStaff } from '@/lib/services/staff';
import { ROLE_LABEL } from '@/lib/services/access';
import { formatDate } from '@/lib/dates';
import { Avatar, Badge, PageHeader, TableCard, Tabs } from '@/components/ui';
import { ResetPasswordDialog, UserDialog } from '@/components/forms/UserForms';
import { ConfirmButton } from '@/components/Modal';
import { setUserActiveAction } from '@/app/actions';
import type { Role } from '@/lib/db/schema';

export const metadata = { title: 'Users & roles' };

const TONE = { admin: 'violet', principal: 'blue', teacher: 'green', parent: 'gray' } as const;

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ role?: string }> }) {
  const sp = await searchParams;
  const me = await requireAdminPage();
  const db = await getDb();
  const [users, staff] = await Promise.all([listUsers(db), linkableStaff(db)]);
  const role = (['admin', 'principal', 'teacher', 'parent'] as Role[]).find((r) => r === sp.role);
  const shown = role ? users.filter((u) => u.role === role) : users;
  return (
    <>
      <PageHeader title="Users & roles" subtitle="Who can sign in, and what they can do" actions={<UserDialog staff={staff} trigger={<><Plus className="size-4" /> New user</>} />} />
      <Tabs active={role ?? 'all'} items={[{ key: 'all', label: `All (${users.length})`, href: '/users' }, ...(['admin', 'principal', 'teacher', 'parent'] as Role[]).map((r) => ({ key: r, label: `${ROLE_LABEL[r]}s (${users.filter((u) => u.role === r).length})`, href: `/users?role=${r}` }))]} />
      <TableCard>
        <table className="table">
          <thead><tr><th>User</th><th>Role</th><th>Staff record</th><th>Added</th><th>Status</th><th /></tr></thead>
          <tbody>{shown.map((u) => (
            <tr key={u.id}>
              <td><span className="flex items-center gap-2.5"><Avatar name={u.name} size="sm" /><span><span className="block font-medium text-ink">{u.name}{u.id === me.id && <span className="ml-1.5 text-[12px] font-normal text-muted">(you)</span>}</span><span className="block text-[12px] text-muted">{u.email}</span></span></span></td>
              <td><Badge tone={TONE[u.role]}>{ROLE_LABEL[u.role]}</Badge></td>
              <td className="text-muted">{u.staffName ?? '—'}</td>
              <td className="num text-muted">{formatDate(u.createdAt)}</td>
              <td>{u.active ? <Badge tone="green" dot>Active</Badge> : <Badge>Deactivated</Badge>}</td>
              <td className="text-right"><div className="flex justify-end gap-3">
                <UserDialog user={u} staff={staff} trigger="Edit" variant="link" />
                <ResetPasswordDialog id={u.id} name={u.name} />
                {u.id !== me.id && <ConfirmButton action={setUserActiveAction} fields={{ id: u.id, active: String(!u.active) }} variant="link" danger={u.active}
                  label={<span className="text-muted">{u.active ? 'Deactivate' : 'Activate'}</span>} title={u.active ? `Deactivate ${u.name}?` : `Activate ${u.name}?`}
                  body={u.active ? 'They are signed out and can no longer sign in.' : 'They can sign in again.'} confirmLabel={u.active ? 'Deactivate' : 'Activate'} />}
              </div></td>
            </tr>
          ))}</tbody>
        </table>
      </TableCard>
      <div className="mt-6 grid gap-4 text-[13px] text-muted sm:grid-cols-2 lg:grid-cols-4">
        {[
          ['Admin', 'Everything, including users, roles and school settings.'],
          ['Principal', 'Students, staff, classes, timetable, holidays, all attendance and all leave approvals.'],
          ['Teacher', 'Own check-in and leave. As class teacher: take attendance, approve student leave and see reports for that class.'],
          ['Parent', "Their children's attendance, percentage and timetable, and leave requests for them."],
        ].map(([t, d]) => <div key={t} className="rounded-lg border border-line bg-white p-4"><p className="mb-1 font-medium text-ink">{t}</p>{d}</div>)}
      </div>
    </>
  );
}
