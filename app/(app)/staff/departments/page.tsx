import { Plus } from 'lucide-react';
import { requireManagerPage } from '@/lib/auth/current';
import { getDb } from '@/lib/db';
import { listDepartments } from '@/lib/services/staff';
import { Empty, PageHeader, TableCard, Tabs } from '@/components/ui';
import { DepartmentDialog } from '@/components/forms/StaffForms';
import { ConfirmButton } from '@/components/Modal';
import { deleteDepartmentAction } from '@/app/actions';

export const metadata = { title: 'Departments' };

export default async function DepartmentsPage() {
  await requireManagerPage();
  const depts = await listDepartments(await getDb());
  return (
    <>
      <PageHeader title="Staff" subtitle="Teaching and non-teaching staff, by department" actions={<DepartmentDialog trigger={<><Plus className="size-4" /> New department</>} />} />
      <Tabs active="departments" items={[{ key: 'staff', label: 'All staff', href: '/staff' }, { key: 'departments', label: 'Departments', href: '/staff/departments' }]} />
      <TableCard>
        {depts.length === 0 ? <Empty title="No departments yet">Group staff into departments such as Science, Languages or Administration.</Empty> : (
          <table className="table">
            <thead><tr><th>Department</th><th>Description</th><th className="text-right">Staff</th><th /></tr></thead>
            <tbody>
              {depts.map((d) => (
                <tr key={d.id}>
                  <td className="font-medium text-ink">{d.name}</td>
                  <td className="text-muted">{d.description ?? '—'}</td>
                  <td className="num text-right">{d.staffCount}</td>
                  <td className="text-right">
                    <div className="flex justify-end gap-3">
                      <DepartmentDialog dept={d} trigger="Edit" variant="link" />
                      <ConfirmButton action={deleteDepartmentAction} fields={{ id: d.id }} variant="link" danger label={<span className="text-muted">Delete</span>} title={`Delete ${d.name}?`} body="Staff in this department are kept, without a department." confirmLabel="Delete" />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </TableCard>
    </>
  );
}
